// Arise Mail (shared/ariseMail.ts): everyone's own Arise address, the mail that comes to it, and the mail sent from it.
//
// Mail arrives through the same email-service webhook as the Hub's forwarding addresses (server/hubInbox.ts hands
// anything for an Arise Mail address here). Everything is kept in a private Supabase Storage bucket ("arise-mail"),
// as small JSON files, so no database table is needed:
//   addr.json                  which person each address name belongs to
//   sched.json                 emails waiting to be sent later
//   u/<id>/box.json            the person's address and the list of their emails (summaries)
//   u/<id>/settings.json       their name, signature, labels, rules, blocked senders, templates, auto-reply
//   u/<id>/m/<mail>.json       one email in full
//   u/<id>/f/<mail>/<file>     a file sent with an email from here (received files stay with the email service)
import { mailNotification } from "../shared/notifyPreview";
import { randomBytes, randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import {
  DEFAULT_SETTINGS, MAIL_FOLDERS, MAIL_LIMITS, applyRules, baseSubject, categorize, cleanLocal, cleanSettings, escapeHtml, forwardSubject, gmailConfirmation,
  headerOf, htmlToText, isEmail, localProblem, parsePerson, snippetOf, splitAddresses, subjectThread, textToHtml, threadOf, trimToLimit, unsubscribeOf, usesCid,
  type MailCategory, type MailFile, type MailFolder, type MailMessage, type MailSettings, type MailSummary,
  mailShouldNotify,
} from "../shared/ariseMail";

export const MAIL_BUCKET = "arise-mail";
export const MAIL_DOMAIN_KEY = "arise_mail_domain";

export interface MailStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
}

export function memoryMailStore(): MailStore & { files: Map<string, { data: Buffer; type: string }> } {
  const files = new Map<string, { data: Buffer; type: string }>();
  return {
    files,
    async getJson(p) { const f = files.get(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { files.set(p, { data: Buffer.from(JSON.stringify(v)), type: "application/json" }); },
    async getFile(p) { return files.get(p) ?? null; },
    async putFile(p, data, type) { files.set(p, { data, type }); },
    async remove(paths) { for (const p of paths) files.delete(p); },
  };
}

export function supabaseMailStore(getDb: () => any, bucketName = MAIL_BUCKET): MailStore {
  let ready: Promise<void> | null = null;
  const bucket = () => {
    ready ??= Promise.resolve(getDb().storage.createBucket?.(bucketName, { public: false, fileSizeLimit: "30MB" }))
      .then((r: any) => { if (r?.error && !/already exists|duplicate/i.test(r.error.message || "")) console.error(`[${bucketName}] bucket:`, r.error.message); })
      .catch((e: any) => console.error(`[${bucketName}] bucket check:`, e?.message));
    return ready;
  };
  const from = async () => { await bucket(); return getDb().storage.from(bucketName); };
  const read = async (p: string) => {
    const { data, error } = await (await from()).download(p);
    if (error || !data) { if (error && !/not found|404|object not found/i.test(String(error.message || error))) throw error; return null; }
    return { data: Buffer.from(await data.arrayBuffer()), type: data.type || "application/octet-stream" };
  };
  const write = async (p: string, data: Buffer, type: string) => {
    const { error } = await (await from()).upload(p, data, { contentType: type, upsert: true, cacheControl: "0" });
    if (error) throw error;
  };
  return {
    async getJson(p) { const f = await read(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { await write(p, Buffer.from(JSON.stringify(v)), "application/json"); },
    getFile: read,
    putFile: write,
    async remove(paths) {
      for (let i = 0; i < paths.length; i += 500) {
        const { error } = await (await from()).remove(paths.slice(i, i + 500));
        if (error) throw error;
      }
    },
  };
}

/** What the email service needs to send one email. */
export type OutgoingMail = {
  from: string; to: string[]; cc: string[]; bcc: string[]; subject: string; html: string; text: string;
  replyTo?: string; headers: Record<string, string>; attachments: { filename: string; content: string; contentType: string }[];
};

export type MailDeps = {
  store: MailStore;
  getSetting(key: string): Promise<string | null | undefined>;
  saveSetting(key: string, value: string): Promise<unknown>;
  /** The Hub's receiving domain: Arise addresses use it until the admin sets one of their own. */
  inboxDomain(): Promise<string>;
  /** A received email in full, from the email service. Throws with the reason when it can't. */
  fetchReceived(emailId: string, apiKey?: string): Promise<any>;
  /** A received email's file: where to download it. */
  fetchAttachment(emailId: string, fileId: string, apiKey?: string): Promise<{ url: string; type?: string; name?: string }>;
  send(mail: OutgoingMail): Promise<{ sent: boolean; error?: string }>;
  me(userId: number): Promise<{ name: string; email: string } | null>;
  /** `mail`: the email's id, so tapping the notification opens that exact email (the owner, Dec 16, 2026). */
  notify?(userId: number, message: { title: string; subtitle?: string; body: string; mail?: string }): Promise<unknown>;
  /** Accounts the person logged in to (server/mailAccounts.ts): mail can go out from them. */
  accounts?: {
    find(userId: number, id: string): Promise<{ email: string; name: string; canSend: boolean } | null>;
    send(userId: number, id: string, mail: OutgoingMail): Promise<{ sent: boolean; error?: string }>;
  };
  /** The AI, asked for a JSON answer. */
  ai?(system: string, content: string): Promise<string>;
  fetch?: typeof fetch;
  now(): number;
};

type Box = { local: string; list: MailSummary[]; mids: Record<string, string>; away?: Record<string, string> };
const boxPath = (u: number) => `u/${u}/box.json`;
const setPath = (u: number) => `u/${u}/settings.json`;
const msgPath = (u: number, id: string) => `u/${u}/m/${id}.json`;
const filePath = (u: number, id: string, f: string) => `u/${u}/f/${id}/${f}`;
const ADDR = "addr.json";
const SCHED = "sched.json";
const MIDS_KEEP = 30000;

// One change at a time per person (and for the shared files), so a webhook and the app never overwrite each other.
const queues = new Map<string, Promise<unknown>>();
export function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  queues.set(key, next);
  void next.finally(() => { if (queues.get(key) === next) queues.delete(key); }).catch(() => undefined);
  return next;
}

async function readBox(deps: MailDeps, u: number): Promise<Box> {
  const b = await deps.store.getJson<Box>(boxPath(u));
  return { local: b?.local || "", list: Array.isArray(b?.list) ? b!.list : [], mids: b?.mids && typeof b.mids === "object" ? b.mids : {}, ...(b?.away ? { away: b.away } : {}) };
}
async function writeBox(deps: MailDeps, u: number, box: Box): Promise<void> {
  const { keep, drop } = trimToLimit(box.list);
  box.list = keep;
  const mids = Object.entries(box.mids);
  if (mids.length > MIDS_KEEP) box.mids = Object.fromEntries(mids.slice(mids.length - MIDS_KEEP));
  await deps.store.putJson(boxPath(u), box);
  if (drop.length) await deps.store.remove(drop.map((id) => msgPath(u, id))).catch(() => undefined);
}
export async function readSettings(deps: MailDeps, u: number): Promise<MailSettings> {
  return cleanSettings((await deps.store.getJson(setPath(u))) ?? DEFAULT_SETTINGS);
}
export async function mailDomain(deps: MailDeps): Promise<string> {
  const own = String((await deps.getSetting(MAIL_DOMAIN_KEY)) || "").trim().toLowerCase();
  return own || (await deps.inboxDomain()) || "";
}
const addresses = async (deps: MailDeps) => (await deps.store.getJson<Record<string, number>>(ADDR)) ?? {};

/** Gives a person an address name. Their old one, if any, stops working. */
export async function claimAddress(deps: MailDeps, u: number, wanted: unknown): Promise<{ ok: true; local: string } | { ok: false; message: string }> {
  const local = cleanLocal(wanted);
  const problem = localProblem(local);
  if (problem) return { ok: false, message: problem };
  return serial(ADDR, async () => {
    const map = await addresses(deps);
    if (map[local] && map[local] !== u) return { ok: false as const, message: "Someone already has that address. Try another." };
    for (const [k, v] of Object.entries(map)) if (v === u && k !== local) delete map[k];
    map[local] = u;
    await deps.store.putJson(ADDR, map);
    await serial(`u${u}`, async () => { const box = await readBox(deps, u); box.local = local; await writeBox(deps, u, box); });
    return { ok: true as const, local };
  });
}

// ─── Mail coming in ────────────────────────────────────────────────────────

const newId = () => randomBytes(9).toString("base64url");
const iso = (deps: MailDeps) => new Date(deps.now()).toISOString();
const msgIds = (v: unknown) => String(v ?? "").match(/<[^<>\s]+>/g) ?? [];

/**
 * One received email, from the webhook. null when none of its addresses is an Arise address (it may be the Hub's).
 * Throws when the email itself can't be fetched, so the email service tries again later.
 */
export async function receiveMail(deps: MailDeps, data: any, emailId: string, apiKey?: string): Promise<{ kept: number } | null> {
  const domain = await mailDomain(deps);
  if (!domain) return null;
  const all = splitAddresses([...(Array.isArray(data?.to) ? data.to : [data?.to]), ...(Array.isArray(data?.cc) ? data.cc : []), ...(Array.isArray(data?.received_for) ? data.received_for : []), ...(Array.isArray(data?.bcc) ? data.bcc : [])]);
  const mine = all.filter((a) => a.endsWith(`@${domain}`)).map((a) => a.slice(0, -domain.length - 1));
  if (!mine.length) return null;
  const map = await addresses(deps);
  const people = Array.from(new Set(mine.map((l) => map[l]).filter((u): u is number => !!u)));
  if (!people.length) return { kept: 0 };
  const full = await deps.fetchReceived(emailId, apiKey);
  if (!full) throw new Error("the email service sent nothing");
  let kept = 0;
  for (const u of people) if (await keepReceived(deps, u, full, emailId, domain)) kept++;
  return { kept };
}

/** An email arriving from anywhere: the Arise address (through the email service) or an account the person logged in to. */
export type IncomingMail = {
  id: string;
  from: unknown; to: unknown; cc: unknown; replyTo?: unknown;
  subject: unknown; html?: unknown; text?: unknown; headers?: Record<string, unknown> | null;
  messageId?: string; inReplyTo?: string; references?: string[];
  /** Files: received through the email service (fetched from there when opened), or with their bytes (kept here). */
  files: (MailFile & { data?: Buffer })[];
  receivedId?: string;
  /** When it was sent (mail brought in from another account keeps its own date). */
  at?: string;
  /** The account it belongs to (an account the person logged in to). */
  account?: string;
  read?: boolean;
  /** Brought in with the first sync of an account: no notification and no auto-reply. */
  quiet?: boolean;
  dmarcFail?: boolean;
};

async function keepReceived(deps: MailDeps, u: number, full: any, emailId: string, domain: string): Promise<boolean> {
  const headers = full.headers && typeof full.headers === "object" ? full.headers : {};
  return storeIncoming(deps, u, {
    id: `r${emailId.replace(/[^\w-]/g, "").slice(0, 60)}`, from: full.from, to: full.to, cc: full.cc, replyTo: full.reply_to, subject: full.subject, html: full.html, text: full.text, headers,
    messageId: String(full.message_id || headerOf(headers, "message-id") || "").trim().slice(0, 300),
    inReplyTo: msgIds(headerOf(headers, "in-reply-to"))[0] || "", references: msgIds(headerOf(headers, "references")).slice(-30),
    files: (Array.isArray(full.attachments) ? full.attachments : []).slice(0, 100).map((a: any) => ({
      id: String(a?.id || "").slice(0, 100), name: String(a?.filename || "file").slice(0, 200), type: String(a?.content_type || "application/octet-stream").slice(0, 100),
      size: Number(a?.size) || 0, ...(a?.content_id && (String(a?.content_disposition || "inline").toLowerCase() !== "attachment" || usesCid(full.html, String(a.content_id))) ? { inline: true, cid: String(a.content_id).replace(/[<>]/g, "") } : {}),
    })).filter((f: MailFile) => f.id),
    receivedId: emailId, dmarcFail: String(full.authentication?.dmarc || "").toLowerCase() === "fail",
  }, domain);
}

/** Keeps one incoming email for a person: rules, blocked senders, Gmail's code, the auto-reply and the notification. */
export async function storeIncoming(deps: MailDeps, u: number, m: IncomingMail, domain?: string): Promise<boolean> {
  const settings = await readSettings(deps, u);
  domain ??= await mailDomain(deps);
  return serial(`u${u}`, async () => {
    const box = await readBox(deps, u);
    const id = m.id;
    if (box.list.some((s) => s.id === id)) return false;
    const me = `${box.local}@${domain}`;
    const from = parsePerson(m.from);
    const to = splitAddresses(m.to), cc = splitAddresses(m.cc);
    const headers = m.headers && typeof m.headers === "object" ? m.headers : {};
    const html = String(m.html || "").slice(0, MAIL_LIMITS.html);
    const text = String(m.text || "").slice(0, MAIL_LIMITS.text) || htmlToText(html).slice(0, MAIL_LIMITS.text);
    const subject = String(m.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 500) || "(no subject)";
    const messageId = String(m.messageId || "").slice(0, 300);
    const inReplyTo = m.inReplyTo || "";
    const references = (m.references || []).slice(-30);
    const fileList: MailFile[] = m.files.map(({ data: _d, ...f }) => f);
    // Forwarded in from another account: it was sent to that account, not to the Arise address.
    const toMe = [...to, ...cc].includes(me);
    const account = m.account || (toMe ? undefined : ([...to, ...cc].find((a) => settings.accounts.includes(a)) || [...to, ...cc].find((a) => !a.endsWith(`@${domain}`)) || undefined));
    const unsub = unsubscribeOf(headers);
    const confirm = gmailConfirmation(from.email, subject, text);
    const now = iso(deps);
    const at = m.at && !isNaN(Date.parse(m.at)) && Date.parse(m.at) <= deps.now() + 60000 ? new Date(m.at).toISOString() : now;
    const dmarcFail = !!m.dmarcFail;
    const thread = threadOf({ messageId, inReplyTo, references, subject }, new Map(Object.entries(box.mids)));
    const summary: MailSummary = {
      id, thread, folder: dmarcFail ? "spam" : "inbox", from, to, cc, subject, snippet: snippetOf(text), at, read: !!m.read, starred: false, labels: [],
      ...(account ? { account } : {}), files: fileList.filter((f) => !f.inline).length,
      category: confirm ? "primary" : categorize({ from, subject, text, headers, unsub: unsub.unsub }), ...unsub,
      size: html.length + text.length + fileList.reduce((n, f) => n + f.size, 0),
      ...(confirm?.code ? { confirmCode: confirm.code } : {}), ...(dmarcFail ? { movedAt: now } : {}),
    };
    const ruled = applyRules(summary, settings);
    if (ruled === "blocked") return false;
    if ((ruled.folder === "trash" || ruled.folder === "spam") && !ruled.movedAt) ruled.movedAt = now;
    for (const f of m.files) if (f.data) await deps.store.putFile(filePath(u, id, f.id), f.data, f.type);
    const message: MailMessage = {
      ...ruled, html, text, bcc: [], replyTo: splitAddresses(m.replyTo), messageId, inReplyTo, references, fileList, ...(m.receivedId ? { receivedId: m.receivedId } : {}),
      ...(confirm?.link ? { confirmLink: confirm.link } : {}),
    };
    await deps.store.putJson(msgPath(u, id), message);
    // Newest first in the list, wherever its own date puts it.
    const pos = box.list.findIndex((s) => Date.parse(s.at) <= Date.parse(at));
    if (pos < 0) box.list.push(ruled); else box.list.splice(pos, 0, ruled);
    if (messageId) box.mids[messageId] = thread;
    // The auto-reply: once per sender every 4 days, to real people writing to the main inbox.
    let away: { to: string; subject: string; html: string } | null = null;
    const v = settings.vacation;
    if (!m.quiet && v.on && (!v.until || Date.parse(v.until) > deps.now()) && ruled.folder === "inbox" && ruled.category === "primary" && from.email && from.email !== me && !m.account
      && !/no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounce/i.test(from.email) && !headerOf(headers, "auto-submitted").match(/auto/i)) {
      box.away ??= {};
      const last = Date.parse(box.away[from.email] || "");
      if (!(last > deps.now() - 4 * 864e5)) { box.away[from.email] = now; away = { to: from.email, subject: v.subject || `Re: ${subject}`, html: textToHtml(v.message) }; }
    }
    await writeBox(deps, u, box);
    // New mail rings only as the person chose (Mail's Settings or the hub's Notifications page, the same settings).
    if (!m.quiet && !m.read && ruled.folder === "inbox" && deps.notify && mailShouldNotify(settings.notify, { from: from.email, category: ruled.category })) {
      const n = settings.notify;
      // With previews on: the sender, the subject, and what the email says (shared/notifyPreview.ts, Dec 31, 2026).
      void deps.notify(u, { ...(n.preview ? mailNotification({ fromName: from.name, fromEmail: from.email, subject, text: text || htmlToText(html || "") }) : { title: "Arise Email", body: "New email" }), mail: id }).catch(() => undefined);
    }
    if (away) {
      const name = settings.name || (await deps.me(u))?.name || box.local;
      void deps.send({ from: `"${name.replace(/["\\]/g, "")}" <${me}>`, to: [away.to], cc: [], bcc: [], subject: away.subject, html: away.html, text: htmlToText(away.html),
        headers: { "Auto-Submitted": "auto-replied", ...(messageId ? { "In-Reply-To": messageId, References: messageId } : {}) }, attachments: [] }).catch(() => undefined);
    }
    return true;
  });
}

// ─── Mail going out ────────────────────────────────────────────────────────

export type DraftInput = {
  id?: string; to?: unknown; cc?: unknown; bcc?: unknown; subject?: unknown; html?: unknown;
  /** The email this answers (for threading). */
  replyOf?: unknown;
  /** The email this forwards (its files go along when listed in keep). */
  forwardOf?: unknown;
  /** New files: { name, type, data (base64) }. */
  files?: unknown;
  /** Files already on the draft (or on the forwarded email) to keep. */
  keep?: unknown;
  /** Send from an account the person logged in to (its id) instead of the Arise address. */
  via?: unknown;
  sendAt?: unknown;
};

type Stored = MailMessage & { fileFrom?: Record<string, string> };

const cleanHtml = (v: unknown) => String(v ?? "").slice(0, MAIL_LIMITS.html);

/** Saves a draft (new or changed) and returns it. */
export async function saveDraft(deps: MailDeps, u: number, input: DraftInput, folder: MailFolder = "drafts"): Promise<{ ok: true; message: Stored } | { ok: false; message: string; status: number }> {
  const box0 = await readBox(deps, u);
  const domain = await mailDomain(deps);
  if (!box0.local || !domain) return { ok: false, message: "Pick your Arise address first.", status: 409 };
  const to = splitAddresses(input.to), cc = splitAddresses(input.cc), bcc = splitAddresses(input.bcc);
  if (to.length + cc.length + bcc.length > MAIL_LIMITS.recipients) return { ok: false, message: `Send to ${MAIL_LIMITS.recipients} people or fewer at once.`, status: 400 };
  const id = typeof input.id === "string" && /^d[\w-]{6,40}$/.test(input.id) ? input.id : `d${newId()}`;
  const old = (await deps.store.getJson<Stored>(msgPath(u, id))) ?? null;
  if (old && old.folder !== "drafts" && old.folder !== "scheduled") return { ok: false, message: "That email was already sent.", status: 409 };
  const replyOf = typeof input.replyOf === "string" ? await deps.store.getJson<Stored>(msgPath(u, input.replyOf)) : null;
  const forwardOf = typeof input.forwardOf === "string" ? await deps.store.getJson<Stored>(msgPath(u, input.forwardOf)) : null;
  // Files: the ones kept (from this draft or the email forwarded) and new ones.
  const keep = new Set(Array.isArray(input.keep) ? input.keep.map(String) : []);
  const fileList: MailFile[] = [];
  const fileFrom: Record<string, string> = {};
  for (const f of old?.fileList ?? []) if (keep.has(f.id)) { fileList.push(f); if (old?.fileFrom?.[f.id]) fileFrom[f.id] = old.fileFrom[f.id]; }
  for (const f of forwardOf?.fileList ?? []) if (keep.has(f.id) && !fileList.some((x) => x.id === f.id)) { fileList.push(f); fileFrom[f.id] = forwardOf!.id; }
  let total = 0;
  const news: { f: MailFile; data: Buffer }[] = [];
  for (const raw of Array.isArray(input.files) ? input.files.slice(0, 20) : []) {
    const data = Buffer.from(String((raw as any)?.data || "").replace(/^data:[^,]*,/, ""), "base64");
    if (!data.length) continue;
    const f: MailFile = { id: `f${newId()}`, name: String((raw as any)?.name || "file").replace(/[\\/\r\n"]/g, "_").slice(0, 200), type: String((raw as any)?.type || "application/octet-stream").slice(0, 100), size: data.length };
    news.push({ f, data });
    fileList.push(f);
  }
  total = fileList.reduce((n, f) => n + f.size, 0);
  if (total > MAIL_LIMITS.sendBytes) return { ok: false, message: "Files together can be up to 15 MB.", status: 400 };
  for (const { f, data } of news) await deps.store.putFile(filePath(u, id, f.id), data, f.type);
  const html = cleanHtml(input.html);
  const text = htmlToText(html);
  const subject = String(input.subject ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, 500);
  const sendAt = typeof input.sendAt === "string" && !isNaN(Date.parse(input.sendAt)) && Date.parse(input.sendAt) > deps.now() ? new Date(input.sendAt).toISOString() : undefined;
  const settings = await readSettings(deps, u);
  const via = typeof input.via === "string" && input.via && deps.accounts ? await deps.accounts.find(u, input.via) : null;
  if (typeof input.via === "string" && input.via && !via) return { ok: false, message: "That account isn't connected any more.", status: 409 };
  const me = via ? via.email : `${box0.local}@${domain}`;
  const references = replyOf ? [...replyOf.references, ...(replyOf.messageId ? [replyOf.messageId] : [])].slice(-30) : [];
  const message: Stored = {
    id, thread: replyOf?.thread || forwardOf?.thread || subjectThread(subject), folder: sendAt && folder === "scheduled" ? "scheduled" : folder,
    from: { name: settings.name || (await deps.me(u))?.name || box0.local, email: me }, ...(via ? { via: String(input.via) } : {}), to, cc, subject, snippet: snippetOf(text), at: iso(deps), read: true, starred: old?.starred ?? false,
    labels: old?.labels ?? [], files: fileList.length, category: "primary", size: html.length + total, ...(sendAt ? { sendAt } : {}),
    html, text, bcc, replyTo: [], messageId: old?.messageId || `<${randomUUID()}@${domain}>`, inReplyTo: replyOf?.messageId || "", references, fileList,
    ...(Object.keys(fileFrom).length ? { fileFrom } : {}),
  };
  // Files dropped from the draft go.
  const gone = (old?.fileList ?? []).filter((f) => !fileList.some((x) => x.id === f.id) && !old?.fileFrom?.[f.id]).map((f) => filePath(u, id, f.id));
  if (gone.length) await deps.store.remove(gone).catch(() => undefined);
  await deps.store.putJson(msgPath(u, id), message);
  await serial(`u${u}`, async () => {
    const box = await readBox(deps, u);
    const { html: _h, text: _t, bcc: _b, replyTo: _r, messageId: _m, inReplyTo: _i, references: _x, fileList: _f, fileFrom: _ff, ...summary } = message;
    box.list = [summary, ...box.list.filter((s) => s.id !== id)];
    await writeBox(deps, u, box);
  });
  return { ok: true, message };
}

/** Sends a saved draft now. */
export async function sendDraft(deps: MailDeps, u: number, id: string): Promise<{ ok: true; summary: MailSummary } | { ok: false; message: string; status: number }> {
  const m = await deps.store.getJson<Stored>(msgPath(u, id));
  if (!m || (m.folder !== "drafts" && m.folder !== "scheduled")) return { ok: false, message: "That email isn't waiting to be sent.", status: 404 };
  if (!m.to.length && !m.cc.length && !m.bcc.length) return { ok: false, message: "Add who it's to.", status: 400 };
  const bad = [...m.to, ...m.cc, ...m.bcc].find((a) => !isEmail(a));
  if (bad) return { ok: false, message: `${bad} isn't an email address.`, status: 400 };
  const attachments: OutgoingMail["attachments"] = [];
  for (const f of m.fileList) {
    const file = m.fileFrom?.[f.id]
      ? await readAnyFile(deps, u, m.fileFrom[f.id], f.id)
      : await deps.store.getFile(filePath(u, id, f.id));
    if (!file) return { ok: false, message: `${f.name} couldn't be attached. Remove it and add it again.`, status: 409 };
    attachments.push({ filename: f.name, content: file.data.toString("base64"), contentType: f.type });
  }
  const settings = await readSettings(deps, u);
  const name = (m.from.name || settings.name).replace(/["\\]/g, "");
  const headers: Record<string, string> = { "Message-ID": m.messageId };
  if (m.inReplyTo) headers["In-Reply-To"] = m.inReplyTo;
  if (m.references.length) headers.References = m.references.join(" ");
  const out: OutgoingMail = { from: `"${name}" <${m.from.email}>`, to: m.to, cc: m.cc, bcc: m.bcc, subject: m.subject || "(no subject)", html: m.html || "<p></p>", text: m.text, headers, attachments };
  const r = m.via ? (deps.accounts ? await deps.accounts.send(u, m.via, out) : { sent: false, error: "That account isn't connected any more." }) : await deps.send(out);
  if (!r.sent) return { ok: false, message: m.via ? `That didn't send from ${m.from.email}: ${r.error || "try again in a moment"}.` : "That didn't send. Try again in a moment.", status: 502 };
  const at = iso(deps);
  const sent: Stored = { ...m, folder: "sent", at, sendAt: undefined };
  delete (sent as any).sendAt;
  await deps.store.putJson(msgPath(u, id), sent);
  return serial(`u${u}`, async () => {
    const box = await readBox(deps, u);
    const s = box.list.find((x) => x.id === id);
    const summary: MailSummary = { ...(s ?? (sent as MailSummary)), folder: "sent", at };
    delete summary.sendAt;
    box.list = [summary, ...box.list.filter((x) => x.id !== id)];
    box.mids[m.messageId] = m.thread;
    await writeBox(deps, u, box);
    return { ok: true as const, summary };
  });
}

async function readAnyFile(deps: MailDeps, u: number, mailId: string, fileId: string): Promise<{ data: Buffer; type: string } | null> {
  const own = await deps.store.getFile(filePath(u, mailId, fileId));
  if (own) return own;
  const m = await deps.store.getJson<Stored>(msgPath(u, mailId));
  if (!m?.receivedId) return null;
  const at = await deps.fetchAttachment(m.receivedId, fileId).catch(() => null);
  if (!at?.url) return null;
  const res = await (deps.fetch ?? fetch)(at.url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
  if (!res?.ok) return null;
  return { data: Buffer.from(await res.arrayBuffer()), type: at.type || res.headers.get("content-type") || "application/octet-stream" };
}

/** Emails scheduled for now or earlier go out. */
/** A reply typed right on the notification (hold it down, Reply; the owner, Dec 31, 2026): sent to whoever wrote,
 *  "Re:" on the subject and threaded under the email, like a reply written in Mail. */
export async function quickReply(deps: MailDeps, u: number, id: string, text: string): Promise<{ ok: true } | { ok: false; message: string; status: number }> {
  const body = String(text || "").trim().slice(0, 5000);
  if (!body) return { ok: false, message: "Type a reply first.", status: 400 };
  if (!/^[\w-]{4,60}$/.test(id)) return { ok: false, message: "That email wasn't found.", status: 404 };
  const orig = await deps.store.getJson<Stored>(msgPath(u, id));
  if (!orig) return { ok: false, message: "That email wasn't found.", status: 404 };
  const to = orig.replyTo?.length ? orig.replyTo : [orig.from.email];
  const subject = /^re:/i.test(orig.subject) ? orig.subject : `Re: ${orig.subject}`;
  const saved = await saveDraft(deps, u, { to: to.join(", "), subject, html: textToHtml(body), replyOf: id });
  if (!saved.ok) return saved;
  const sent = await sendDraft(deps, u, saved.message.id);
  return sent.ok ? { ok: true } : { ok: false, message: sent.message, status: sent.status };
}

export async function sendDue(deps: MailDeps): Promise<number> {
  const due = await serial(SCHED, async () => {
    const list = (await deps.store.getJson<{ u: number; id: string; at: string }[]>(SCHED)) ?? [];
    const now = deps.now();
    const ready = list.filter((x) => Date.parse(x.at) <= now);
    if (ready.length) await deps.store.putJson(SCHED, list.filter((x) => Date.parse(x.at) > now));
    return ready;
  });
  let n = 0;
  for (const x of due) {
    const r = await sendDraft(deps, x.u, x.id).catch((e) => ({ ok: false as const, message: String(e?.message), status: 500 }));
    if (r.ok) n++;
    else if (r.status >= 500) await schedule(deps, x.u, x.id, new Date(deps.now() + 10 * 60000).toISOString()); // the service was down: try again soon
  }
  return n;
}
async function schedule(deps: MailDeps, u: number, id: string, at: string | null) {
  await serial(SCHED, async () => {
    const list = ((await deps.store.getJson<{ u: number; id: string; at: string }[]>(SCHED)) ?? []).filter((x) => !(x.u === u && x.id === id));
    if (at) list.push({ u, id, at });
    await deps.store.putJson(SCHED, list);
  });
}

// ─── Changing and removing ─────────────────────────────────────────────────

export type MailChange = { read?: boolean; starred?: boolean; pinned?: boolean; folder?: MailFolder; addLabels?: string[]; removeLabels?: string[]; snoozeUntil?: string | null; category?: MailCategory };

export async function changeMail(deps: MailDeps, u: number, ids: string[], change: MailChange): Promise<number> {
  const want = new Set(ids);
  const at = iso(deps);
  return serial(`u${u}`, async () => {
    const box = await readBox(deps, u);
    let n = 0;
    const touched: MailSummary[] = [];
    for (const s of box.list) {
      if (!want.has(s.id)) continue;
      if (typeof change.read === "boolean") s.read = change.read;
      if (typeof change.starred === "boolean") s.starred = change.starred;
      if (typeof change.pinned === "boolean") { if (change.pinned) s.pinned = true; else delete s.pinned; }
      if (change.folder && change.folder !== s.folder) {
        // Drafts only go to Trash; sent mail never goes into the Inbox or Spam; out of Trash, mail goes back where it was.
        let f = change.folder;
        if ((s.folder === "trash" || s.folder === "spam") && f === "inbox" && s.was && s.was !== "inbox" && s.was !== "spam") f = s.was;
        const from = s.folder === "trash" || s.folder === "spam" ? s.was ?? "inbox" : s.folder;
        const allowed = from === "drafts" || from === "scheduled" ? f === "trash" || f === from : from === "sent" ? f !== "inbox" && f !== "spam" : true;
        if (allowed) {
          if (s.folder === "scheduled") await schedule(deps, u, s.id, null);
          if (f === "trash" || f === "spam") { if (s.folder !== "trash" && s.folder !== "spam") s.was = s.folder; s.movedAt = at; }
          else { delete s.movedAt; delete s.was; }
          if (f === "inbox" && s.folder !== "inbox" && s.category === "promotions" && change.folder === "inbox") { /* kept in its tab */ }
          s.folder = f;
        }
      }
      for (const l of change.addLabels ?? []) if (!s.labels.includes(l)) s.labels.push(l);
      if (change.removeLabels?.length) s.labels = s.labels.filter((l) => !change.removeLabels!.includes(l));
      if (change.snoozeUntil === null) delete s.snoozeUntil;
      else if (typeof change.snoozeUntil === "string" && Date.parse(change.snoozeUntil) > deps.now()) { s.snoozeUntil = new Date(change.snoozeUntil).toISOString(); if (s.folder === "archive") s.folder = "inbox"; }
      if (change.category) s.category = change.category;
      touched.push(s);
      n++;
    }
    if (n) await writeBox(deps, u, box);
    // Keep each full email in step (folder, read, labels), a few at a time.
    for (let i = 0; i < touched.length; i += 20) {
      await Promise.all(touched.slice(i, i + 20).map(async (s) => {
        const m = await deps.store.getJson<Stored>(msgPath(u, s.id));
        if (m) await deps.store.putJson(msgPath(u, s.id), { ...m, ...s, ...(s.snoozeUntil ? {} : { snoozeUntil: undefined }), ...(s.pinned ? {} : { pinned: undefined }) });
      }));
    }
    return n;
  });
}

/** Deletes for good. */
export async function deleteMail(deps: MailDeps, u: number, ids: string[]): Promise<number> {
  const want = new Set(ids);
  const gone = await serial(`u${u}`, async () => {
    const box = await readBox(deps, u);
    const out = box.list.filter((s) => want.has(s.id));
    box.list = box.list.filter((s) => !want.has(s.id));
    if (out.length) await writeBox(deps, u, box);
    return out;
  });
  for (const s of gone) {
    if (s.folder === "scheduled") await schedule(deps, u, s.id, null);
    const m = await deps.store.getJson<Stored>(msgPath(u, s.id)).catch(() => null);
    const own = (m?.fileList ?? []).filter((f) => !m?.fileFrom?.[f.id] && !m?.receivedId).map((f) => filePath(u, s.id, f.id));
    await deps.store.remove([msgPath(u, s.id), ...own]).catch(() => undefined);
  }
  return gone.length;
}

/** Trash and Spam older than 30 days go, and snoozes that are over come back as new. */
async function tidy(deps: MailDeps, u: number): Promise<void> {
  const cut = deps.now() - MAIL_LIMITS.trashDays * 864e5;
  const box = await readBox(deps, u);
  const old = box.list.filter((s) => (s.folder === "trash" || s.folder === "spam") && Date.parse(s.movedAt || s.at) < cut).map((s) => s.id);
  const woke = box.list.some((s) => s.snoozeUntil && Date.parse(s.snoozeUntil) <= deps.now());
  if (woke) await serial(`u${u}`, async () => {
    const b = await readBox(deps, u);
    for (const s of b.list) if (s.snoozeUntil && Date.parse(s.snoozeUntil) <= deps.now()) { s.at = s.snoozeUntil; delete s.snoozeUntil; s.read = false; if (s.folder === "archive") s.folder = "inbox"; }
    await writeBox(deps, u, b);
  });
  if (old.length) await deleteMail(deps, u, old);
}

// ─── Routes ────────────────────────────────────────────────────────────────

export function registerAriseMailRoutes(app: Express, auth: RequestHandler, deps: MailDeps & { sweep?: boolean }): void {
  const fail = (res: any, error: any) => { console.error("[arise-mail] failed:", error?.message); res.status(500).json({ message: "That didn't work. Try again." }); };
  const who = (req: any, res: any): number => {
    const u = Number(req.user?.id);
    if (!Number.isSafeInteger(u) || u <= 0 || req.adminPreview) { res.status(403).json({ message: "Sign in to your own account to use Arise Email." }); return 0; }
    return u;
  };
  const route = (fn: (req: any, res: any, u: number) => Promise<unknown>) => async (req: any, res: any) => {
    const u = who(req, res);
    if (!u) return;
    try { await fn(req, res, u); } catch (error) { fail(res, error); }
  };
  const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).filter((x) => /^[a-z][\w-]{1,80}$/i.test(x)).slice(0, MAIL_LIMITS.keep) : []);

  /** Everything the app opens with: the address, settings and the list of emails. */
  app.get("/api/mail", auth, route(async (req, res, u) => {
    await tidy(deps, u).catch((e) => console.error("[arise-mail] tidy:", e?.message));
    const [box, settings, domain, me] = await Promise.all([readBox(deps, u), readSettings(deps, u), mailDomain(deps), deps.me(u)]);
    res.set("Cache-Control", "no-store").json({
      ready: !!domain, domain, address: box.local && domain ? `${box.local}@${domain}` : null, settings: { ...settings, name: settings.name || me?.name || "" },
      list: box.list, accountEmail: me?.email || "", admin: !!req.user?.isAdmin,
    });
  }));

  /** Only the settings (for the notification choices on each hub's Notifications page): no tidying, no mailbox,
   *  so the card shows at once (Dec 13, 2026: "the email and text settings load for seconds"). */
  app.get("/api/mail/settings", auth, route(async (_req, res, u) => {
    const [settings, domain] = await Promise.all([readSettings(deps, u), mailDomain(deps)]);
    res.set("Cache-Control", "no-store").json({ ready: !!domain, settings });
  }));

  app.get("/api/mail/check", auth, route(async (req, res, u) => {
    const local = cleanLocal(req.query.local);
    const problem = localProblem(local);
    if (problem) return res.json({ local, free: false, message: problem });
    const owner = (await addresses(deps))[local];
    res.json({ local, free: !owner || owner === u, message: owner && owner !== u ? "Someone already has that address." : "" });
  }));

  app.post("/api/mail/address", auth, route(async (req, res, u) => {
    const domain = await mailDomain(deps);
    if (!domain) return res.status(503).json({ message: "Arise Email isn't set up on the site yet." });
    const r = await claimAddress(deps, u, req.body?.local);
    if (!r.ok) return res.status(409).json({ message: r.message });
    res.json({ address: `${r.local}@${domain}` });
  }));

  app.get("/api/mail/m/:id", auth, route(async (req, res, u) => {
    const id = String(req.params.id);
    // An id is one name, never a path: "%2F.." in the address must not reach another account's mail.
    if (!ids([id]).length) return res.status(404).json({ message: "That email is gone." });
    const m = await deps.store.getJson<Stored>(msgPath(u, id));
    if (!m) return res.status(404).json({ message: "That email is gone." });
    if (!m.read) await changeMail(deps, u, [id], { read: true });
    const { fileFrom: _f, ...out } = m;
    res.set("Cache-Control", "no-store").json({ message: { ...out, read: true } });
  }));

  app.post("/api/mail/update", auth, route(async (req, res, u) => {
    const b = req.body || {};
    const change: MailChange = {};
    if (typeof b.read === "boolean") change.read = b.read;
    if (typeof b.starred === "boolean") change.starred = b.starred;
    if (typeof b.pinned === "boolean") change.pinned = b.pinned;
    if (MAIL_FOLDERS.includes(b.folder) && b.folder !== "drafts" && b.folder !== "scheduled" && b.folder !== "sent") change.folder = b.folder;
    if (Array.isArray(b.addLabels)) change.addLabels = b.addLabels.map(String).slice(0, 20);
    if (Array.isArray(b.removeLabels)) change.removeLabels = b.removeLabels.map(String).slice(0, 20);
    if (b.snoozeUntil === null || typeof b.snoozeUntil === "string") change.snoozeUntil = b.snoozeUntil;
    if (["primary", "updates", "promotions"].includes(b.category)) change.category = b.category;
    res.json({ changed: await changeMail(deps, u, ids(b.ids), change) });
  }));

  app.post("/api/mail/delete", auth, route(async (req, res, u) => {
    res.json({ deleted: await deleteMail(deps, u, ids(req.body?.ids)) });
  }));

  app.post("/api/mail/empty", auth, route(async (req, res, u) => {
    const folder = req.body?.folder === "spam" ? "spam" : "trash";
    const box = await readBox(deps, u);
    res.json({ deleted: await deleteMail(deps, u, box.list.filter((s) => s.folder === folder).map((s) => s.id)) });
  }));

  app.put("/api/mail/draft", auth, route(async (req, res, u) => {
    const r = await saveDraft(deps, u, req.body || {});
    if (!r.ok) return res.status(r.status).json({ message: r.message });
    const { fileFrom: _f, ...message } = r.message;
    res.json({ message });
  }));

  /** Saves and sends (or schedules) in one go. */
  // A reply from the notification itself (client/src/lib/applePush.ts).
  app.post("/api/mail/quick-reply", auth, route(async (req, res, u) => {
    const r = await quickReply(deps, u, String(req.body?.id || ""), String(req.body?.text || ""));
    if (!r.ok) return res.status(r.status).json({ message: r.message });
    res.json({ sent: true });
  }));
  app.post("/api/mail/send", auth, route(async (req, res, u) => {
    const later = typeof req.body?.sendAt === "string" && Date.parse(req.body.sendAt) > deps.now() + 30000;
    const saved = await saveDraft(deps, u, req.body || {}, later ? "scheduled" : "drafts");
    if (!saved.ok) return res.status(saved.status).json({ message: saved.message });
    const m = saved.message;
    if (!m.to.length && !m.cc.length && !m.bcc.length) return res.status(400).json({ message: "Add who it's to.", id: m.id });
    if (later && m.sendAt) {
      await schedule(deps, u, m.id, m.sendAt);
      return res.json({ scheduled: true, id: m.id, sendAt: m.sendAt });
    }
    const r = await sendDraft(deps, u, m.id);
    if (!r.ok) return res.status(r.status).json({ message: r.message, id: m.id });
    res.json({ sent: true, summary: r.summary });
  }));

  /** A scheduled email goes back to Drafts. */
  app.post("/api/mail/unschedule", auth, route(async (req, res, u) => {
    const id = String(req.body?.id || "");
    await schedule(deps, u, id, null);
    const m = await deps.store.getJson<Stored>(msgPath(u, id));
    if (!m || m.folder !== "scheduled") return res.status(404).json({ message: "That email isn't scheduled." });
    await deps.store.putJson(msgPath(u, id), { ...m, folder: "drafts", sendAt: undefined });
    await serial(`u${u}`, async () => { const box = await readBox(deps, u); const s = box.list.find((x) => x.id === id); if (s) { s.folder = "drafts"; delete s.sendAt; } await writeBox(deps, u, box); });
    res.json({ ok: true });
  }));

  /** One file of an email. */
  app.get("/api/mail/file/:id/:file", auth, route(async (req, res, u) => {
    const id = String(req.params.id), fileId = String(req.params.file);
    if (!ids([id]).length || !ids([fileId]).length) return res.status(404).json({ message: "That file is gone." });
    const m = await deps.store.getJson<Stored>(msgPath(u, id));
    const f = m?.fileList.find((x) => x.id === fileId);
    if (!m || !f) return res.status(404).json({ message: "That file is gone." });
    const file = m.fileFrom?.[fileId] ? await readAnyFile(deps, u, m.fileFrom[fileId], fileId) : m.receivedId ? await readAnyFile(deps, u, id, fileId) : await deps.store.getFile(filePath(u, id, fileId));
    if (!file) return res.status(502).json({ message: "That file couldn't be fetched. Try again." });
    res.set({ "Content-Type": f.type || file.type, "Content-Disposition": `${req.query.download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(f.name)}`, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" });
    res.send(file.data);
  }));

  app.put("/api/mail/settings", auth, route(async (req, res, u) => {
    const settings = cleanSettings(req.body);
    await deps.store.putJson(setPath(u), settings);
    res.json({ settings });
  }));

  /** Arise Intelligence on one email: a summary, or three replies to pick from. */
  app.post("/api/mail/ai", auth, route(async (req, res, u) => {
    if (!deps.ai) return res.status(503).json({ message: "Arise Intelligence isn't available right now." });
    const m = await deps.store.getJson<Stored>(msgPath(u, String(req.body?.id || "")));
    if (!m) return res.status(404).json({ message: "That email is gone." });
    const settings = await readSettings(deps, u);
    const body = `From: ${m.from.name} <${m.from.email}>\nTo: ${m.to.join(", ")}\nSubject: ${m.subject}\n\n${(m.text || htmlToText(m.html)).slice(0, 12000)}`;
    if (req.body?.kind === "reply") {
      const tone = String(req.body?.tone || "").slice(0, 60);
      const raw = await deps.ai(`You write short email replies for ${settings.name || "the reader"}. Give three different replies they could send: one that says yes or agrees, one that asks a question or needs more, and one that politely declines or says not now (when that fits; otherwise another useful reply). ${tone ? `Tone: ${tone}.` : "Warm and plain."} No subject line, no signature, no placeholders in brackets. Reply as JSON: {"replies":[{"label":"two or three words","text":"the reply"}]}`, body);
      const replies = (JSON.parse(raw)?.replies ?? []).slice(0, 3).map((r: any) => ({ label: String(r?.label || "").slice(0, 40), text: String(r?.text || "").slice(0, 3000) })).filter((r: any) => r.text);
      return res.json({ replies });
    }
    const raw = await deps.ai(`Summarize this email for the person who got it, in plain words. Give the gist in one or two sentences, then up to four short points worth knowing, any dates or deadlines, and what (if anything) they need to do. Reply as JSON: {"gist":"…","points":["…"],"dates":["…"],"todo":["…"]}`, body);
    const j = JSON.parse(raw) || {};
    const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 5).map((x) => String(x).slice(0, 300)).filter(Boolean) : []);
    res.json({ summary: { gist: String(j.gist || "").slice(0, 600), points: list(j.points), dates: list(j.dates), todo: list(j.todo) } });
  }));

  /** Unsubscribe from a mailing list: a one-click link is used for you; otherwise the link to open, or an email sent for you. */
  app.post("/api/mail/unsubscribe", auth, route(async (req, res, u) => {
    const box = await readBox(deps, u);
    const s = box.list.find((x) => x.id === String(req.body?.id || ""));
    if (!s?.unsub) return res.status(404).json({ message: "That email has no unsubscribe link." });
    if (/^https:/i.test(s.unsub) && s.unsubOneClick) {
      const r = await (deps.fetch ?? fetch)(s.unsub, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "List-Unsubscribe=One-Click", redirect: "manual", signal: AbortSignal.timeout(15000) }).catch(() => null);
      if (r && r.status < 400) return res.json({ done: true });
      return res.json({ open: s.unsub });
    }
    if (/^mailto:/i.test(s.unsub)) {
      const domain = await mailDomain(deps);
      const [addr, query] = s.unsub.slice(7).split("?");
      const to = decodeURIComponent(addr || "").trim().toLowerCase();
      if (!isEmail(to) || !box.local) return res.status(400).json({ message: "That unsubscribe address doesn't look right." });
      const subject = new URLSearchParams(query || "").get("subject") || "unsubscribe";
      const r = await deps.send({ from: `<${box.local}@${domain}>`, to: [to], cc: [], bcc: [], subject, html: "<p>unsubscribe</p>", text: "unsubscribe", headers: {}, attachments: [] });
      return r.sent ? res.json({ done: true }) : res.status(502).json({ message: "That didn't go through. Try again." });
    }
    res.json({ open: s.unsub });
  }));

  // The admin picks the domain Arise addresses use (the email service must receive and send for it).
  app.get("/api/admin/arise-mail", auth, async (req: any, res) => {
    if (!req.user?.isAdmin) return res.status(403).json({ message: "Admin access required." });
    try { res.json({ domain: String((await deps.getSetting(MAIL_DOMAIN_KEY)) || ""), inboxDomain: await deps.inboxDomain() }); } catch (e) { fail(res, e); }
  });
  app.put("/api/admin/arise-mail", auth, async (req: any, res) => {
    if (!req.user?.isAdmin) return res.status(403).json({ message: "Admin access required." });
    try {
      const domain = String(req.body?.domain || "").trim().toLowerCase().replace(/^.*@/, "");
      if (domain && !/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) return res.status(400).json({ message: "That doesn't look like a domain, like mail.arisetodo.com." });
      await deps.saveSetting(MAIL_DOMAIN_KEY, domain);
      res.json({ domain, message: "Saved." });
    } catch (e) { fail(res, e); }
  });

  if (deps.sweep) {
    const timer = setInterval(() => { void sendDue(deps).catch((e) => console.error("[arise-mail] scheduled:", e?.message)); }, 60_000);
    timer.unref?.();
  }
}

// Kept here so callers and tests share one way of writing a quoted reply.
export function quoted(m: Pick<MailMessage, "from" | "at" | "html" | "text">): string {
  const when = new Date(m.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
  return `<br><br><div>On ${escapeHtml(when)}, ${escapeHtml(m.from.name || m.from.email)} &lt;${escapeHtml(m.from.email)}&gt; wrote:</div><blockquote style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">${m.html || textToHtml(m.text)}</blockquote>`;
}
export { baseSubject, forwardSubject };
