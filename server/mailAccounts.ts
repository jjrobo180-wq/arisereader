// Arise Mail: logging in to the email accounts people already have, so their mail comes in without forwarding.
//
// Gmail, iCloud, Yahoo, AOL, Zoho, Fastmail and school or work email log in with IMAP (to read) and SMTP (to send),
// using the address and an app password. Outlook, Hotmail and Microsoft 365 log in with Microsoft's sign-in
// screen and are read and sent through Microsoft Graph. New mail is brought in every few minutes (the newest 100
// emails the first time) and kept with the rest of Arise Mail (server/ariseMail.ts), marked with the account.
//
// Passwords and Microsoft's refresh tokens are kept only encrypted (AES-256-GCM), in the person's own folder of the
// private mail bucket (u/<id>/accounts.json), and never sent back to the app.
import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import type { Express, RequestHandler } from "express";
import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser";
import nodemailer from "nodemailer";
import { MAIL_LIMITS, MICROSOFT_MAIL, isEmail, presetFor, usesCid, type MailAccountView, type MailFile } from "../shared/ariseMail";
import { serial, storeIncoming, type IncomingMail, type MailDeps, type OutgoingMail } from "./ariseMail";
import { decryptSecret, encryptSecret } from "./teacherMailbox";

export type StoredAccount = {
  id: string; kind: "imap" | "microsoft"; email: string; name: string; added: string;
  imap?: { host: string; port: number }; smtp?: { host: string; port: number }; user?: string;
  /** Encrypted: the app password, or Microsoft's refresh token. */
  secret: string;
  uidValidity?: string; lastUid?: number; since?: string; lastSync?: string; error?: string; reconnect?: boolean; canSend: boolean;
};

const accountsPath = (u: number) => `u/${u}/accounts.json`;
const USERS = "acct-users.json";
const FIRST_SYNC = 100;
const MAX_MESSAGE = 30 * 1024 * 1024;
const MAX_FILE = 15 * 1024 * 1024;

export type AccountDeps = {
  mail: MailDeps;
  key: Buffer;
  microsoft?: { clientId: string; clientSecret: string };
  appUrl: string;
  /** Opens an IMAP session (swapped in tests). */
  imap?: (cfg: { host: string; port: number; user: string; pass: string }) => ImapLike;
  /** Sends through SMTP (swapped in tests). */
  smtp?: (cfg: { host: string; port: number; user: string; pass: string }, mail: OutgoingMail & { from: string }) => Promise<void>;
  /** Checks an SMTP login (swapped in tests). */
  smtpCheck?: (cfg: { host: string; port: number; user: string; pass: string }) => Promise<void>;
  fetch?: typeof fetch;
  /** Refuses servers on private networks (off in tests). */
  checkHost?: (host: string) => Promise<string | null>;
};

/** The few IMAP calls used, so tests can stand in for a server. */
export type ImapLike = {
  connect(): Promise<void>;
  logout(): Promise<void>;
  openInbox(): Promise<{ uidValidity: string; exists: number; uidNext: number }>;
  fetch(range: string, byUid: boolean): AsyncIterable<{ uid: number; seen: boolean; source: Buffer; size?: number }>;
};

export function accountKey(env: Record<string, string | undefined> = process.env): Buffer {
  const source = env.MAILBOX_ENCRYPTION_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!source) throw new Error("No secret available to protect mail account passwords");
  return Buffer.from(crypto.hkdfSync("sha256", source, "arise-mail", "mail-accounts-v1", 32));
}

function realImap(cfg: { host: string; port: number; user: string; pass: string }): ImapLike {
  const client = new ImapFlow({ host: cfg.host, port: cfg.port, secure: cfg.port === 993, auth: { user: cfg.user, pass: cfg.pass }, logger: false, socketTimeout: 90_000, greetingTimeout: 20_000, connectionTimeout: 20_000, tls: { servername: cfg.host } } as any);
  let lock: { release(): void } | null = null;
  return {
    connect: () => client.connect(),
    async logout() { lock?.release(); lock = null; await client.logout().catch(() => client.close()); },
    async openInbox() {
      lock = await client.getMailboxLock("INBOX");
      const mb: any = client.mailbox;
      return { uidValidity: String(mb?.uidValidity ?? ""), exists: Number(mb?.exists ?? 0), uidNext: Number(mb?.uidNext ?? 0) };
    },
    async *fetch(range, byUid) {
      for await (const m of client.fetch(range, { uid: true, flags: true, size: true, source: { maxLength: MAX_MESSAGE } } as any, { uid: byUid })) {
        yield { uid: Number(m.uid), seen: !!(m.flags && (m.flags as Set<string>).has("\\Seen")), source: Buffer.from(m.source ?? []), size: m.size };
      }
    },
  };
}

async function realSmtp(cfg: { host: string; port: number; user: string; pass: string }, mail: OutgoingMail & { from: string }) {
  const t = nodemailer.createTransport({ host: cfg.host, port: cfg.port, secure: cfg.port === 465, requireTLS: cfg.port !== 465, auth: { user: cfg.user, pass: cfg.pass }, connectionTimeout: 20_000, socketTimeout: 60_000 });
  await t.sendMail({
    from: mail.from, to: mail.to, cc: mail.cc.length ? mail.cc : undefined, bcc: mail.bcc.length ? mail.bcc : undefined, subject: mail.subject, html: mail.html, text: mail.text,
    headers: Object.fromEntries(Object.entries(mail.headers).filter(([k]) => k.toLowerCase() !== "message-id")), messageId: mail.headers["Message-ID"],
    attachments: mail.attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "base64"), contentType: a.contentType })),
  });
}
async function realSmtpCheck(cfg: { host: string; port: number; user: string; pass: string }) {
  const t = nodemailer.createTransport({ host: cfg.host, port: cfg.port, secure: cfg.port === 465, requireTLS: cfg.port !== 465, auth: { user: cfg.user, pass: cfg.pass }, connectionTimeout: 20_000 });
  await t.verify();
}

/** A server someone typed must be on the internet, not inside the site's own network. */
export async function publicHost(host: string): Promise<string | null> {
  if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(host)) return "That server name doesn't look right, like imap.school.org.";
  const addrs = await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) return `Couldn't find ${host}.`;
  const bad = (ip: string): boolean => {
    if (net.isIPv6(ip)) { const l = ip.toLowerCase(); return l === "::1" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:") && bad(l.slice(7)); }
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  };
  return addrs.some((x) => bad(x.address)) ? "That server isn't on the public internet." : null;
}

// ─── Keeping the list ──────────────────────────────────────────────────────

async function readAccounts(deps: AccountDeps, u: number): Promise<StoredAccount[]> {
  const list = await deps.mail.store.getJson<StoredAccount[]>(accountsPath(u));
  return Array.isArray(list) ? list : [];
}
async function writeAccounts(deps: AccountDeps, u: number, list: StoredAccount[]) {
  await deps.mail.store.putJson(accountsPath(u), list);
  await serial("acct-users", async () => {
    const users = new Set((await deps.mail.store.getJson<number[]>(USERS)) ?? []);
    if (list.length) users.add(u); else users.delete(u);
    await deps.mail.store.putJson(USERS, Array.from(users));
  });
}
async function changeAccount(deps: AccountDeps, u: number, id: string, fn: (a: StoredAccount) => void) {
  await serial(`acct${u}`, async () => {
    const list = await readAccounts(deps, u);
    const a = list.find((x) => x.id === id);
    if (!a) return;
    fn(a);
    await writeAccounts(deps, u, list);
  });
}
export const viewOf = (a: StoredAccount): MailAccountView => ({ id: a.id, kind: a.kind, email: a.email, name: a.name, added: a.added, ...(a.lastSync ? { lastSync: a.lastSync } : {}), ...(a.error ? { error: a.error } : {}), ...(a.reconnect ? { reconnect: true } : {}), canSend: a.canSend });

/** What a failed login means, in plain words. */
function loginProblem(e: any, email: string): { message: string; reconnect: boolean } {
  const text = `${e?.responseText || ""} ${e?.response || ""} ${e?.message || ""} ${e?.code || ""}`;
  if (/AUTHENTICATIONFAILED|Invalid credentials|authentication failed|LOGIN failed|535|534|Username and Password not accepted|EAUTH|Web login required|Application-specific password required/i.test(text)) {
    const p = presetFor(email);
    return { message: p ? `${p.name} didn't accept that password. Use an app password (not your normal password); the steps are just below.` : "The server didn't accept that email and password. Many services need an app password here, not your normal one.", reconnect: true };
  }
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(text)) return { message: "Couldn't find that mail server.", reconnect: false };
  if (/ETIMEDOUT|timeout|ECONNREFUSED|ECONNRESET/i.test(text)) return { message: "The mail server didn't answer. Try again in a minute.", reconnect: false };
  if (/IMAP.*(disabled|not enabled)|enable IMAP/i.test(text)) return { message: "IMAP is turned off for this account. Turn it on in that email's settings, then try again.", reconnect: true };
  return { message: "Couldn't log in to that account. Check the address and password and try again.", reconnect: false };
}

// ─── Reading mail ──────────────────────────────────────────────────────────

const addrs = (x: AddressObject | AddressObject[] | undefined) => (Array.isArray(x) ? x : x ? [x] : []).flatMap((a) => a.value ?? []).map((v) => v.address || "").filter(Boolean);
const person = (x: AddressObject | AddressObject[] | undefined) => { const v = (Array.isArray(x) ? x[0] : x)?.value?.[0]; return v ? `${(v.name || "").replace(/[<>"]/g, "")} <${v.address || ""}>` : ""; };

/** One raw email (from IMAP) as Arise Mail keeps it. */
export async function fromSource(source: Buffer, id: string, account: string, seen: boolean, quiet: boolean): Promise<IncomingMail> {
  const p: ParsedMail = await simpleParser(source, { skipImageLinks: true, skipTextToHtml: true });
  const headers: Record<string, string> = {};
  for (const h of p.headerLines ?? []) if (!(h.key in headers)) headers[h.key] = h.line.slice(h.line.indexOf(":") + 1).trim();
  const refs = Array.isArray(p.references) ? p.references : p.references ? String(p.references).split(/\s+/) : [];
  let n = 0;
  return {
    id, from: person(p.from), to: addrs(p.to), cc: addrs(p.cc), replyTo: addrs(p.replyTo), subject: p.subject ?? "", html: typeof p.html === "string" ? p.html : "", text: p.text ?? "", headers,
    messageId: p.messageId ?? "", inReplyTo: typeof p.inReplyTo === "string" ? p.inReplyTo : "", references: refs.filter(Boolean),
    files: (p.attachments ?? []).slice(0, 50).filter((a) => a.size <= MAX_FILE).map((a) => ({
      id: `f${n++}`, name: (a.filename || "file").slice(0, 200), type: (a.contentType || "application/octet-stream").slice(0, 100), size: a.size,
      // A picture the email shows by its Content-ID keeps it, even when the sender also marked it as an attachment.
      ...(a.contentId && (a.contentDisposition !== "attachment" || usesCid(p.html, a.contentId)) ? { inline: true, cid: a.contentId.replace(/[<>]/g, "") } : {}), data: a.content,
    })),
    at: p.date ? p.date.toISOString() : undefined, account, read: seen, quiet,
  };
}

async function syncImap(deps: AccountDeps, u: number, a: StoredAccount): Promise<number> {
  const pass = decryptSecret(a.secret, deps.key);
  const client = (deps.imap ?? realImap)({ host: a.imap!.host, port: a.imap!.port, user: a.user || a.email, pass });
  await client.connect();
  let kept = 0;
  try {
    const box = await client.openInbox();
    const first = !a.lastUid || a.uidValidity !== box.uidValidity;
    if (!box.exists) { await changeAccount(deps, u, a.id, (x) => { x.uidValidity = box.uidValidity; x.lastUid = Math.max(0, box.uidNext - 1); }); return 0; }
    const range = first ? `${Math.max(1, box.exists - FIRST_SYNC + 1)}:*` : `${a.lastUid! + 1}:*`;
    let top = first ? 0 : a.lastUid!;
    const tag = crypto.createHash("sha1").update(`${a.id}:${box.uidValidity}`).digest("hex").slice(0, 8);
    for await (const m of client.fetch(range, !first)) {
      if (!first && m.uid <= a.lastUid!) continue;
      top = Math.max(top, m.uid);
      if (!m.source.length) continue;
      try {
        const mail = await fromSource(m.source, `i${a.id}${tag}${m.uid}`, a.email, m.seen, first);
        if (await storeIncoming(deps.mail, u, mail)) kept++;
      } catch (e: any) { console.error("[mail-accounts] one email couldn't be read:", e?.message); }
    }
    await changeAccount(deps, u, a.id, (x) => { x.uidValidity = box.uidValidity; x.lastUid = top; });
  } finally { await client.logout().catch(() => undefined); }
  return kept;
}

// ─── Microsoft ─────────────────────────────────────────────────────────────

const MS = {
  auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
  scope: "offline_access openid email profile User.Read Mail.Read Mail.Send",
  graph: "https://graph.microsoft.com/v1.0",
};
/** Microsoft sends people back to the same address the Hub's mailbox uses (it's the one registered with Microsoft). */
export const msRedirect = (appUrl: string) => `${appUrl.replace(/\/+$/, "")}/api/mailbox/callback/microsoft`;
export const MAIL_STATE_PREFIX = "am.";

export function signMailState(u: number, key: Buffer, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ u, e: now + 15 * 60_000, n: crypto.randomBytes(8).toString("hex") })).toString("base64url");
  return `${MAIL_STATE_PREFIX}${body}.${crypto.createHmac("sha256", key).update(body).digest("base64url")}`;
}
export function readMailState(state: string, key: Buffer, now = Date.now()): number | null {
  if (!state.startsWith(MAIL_STATE_PREFIX)) return null;
  const [body, mac] = state.slice(MAIL_STATE_PREFIX.length).split(".");
  if (!body || !mac) return null;
  // Compared as written: base64url decoding ignores a last letter's spare bits, so a changed letter could decode
  // to the same bytes and pass (Dec 5, 2026).
  const want = Buffer.from(crypto.createHmac("sha256", key).update(body).digest("base64url"));
  const got = Buffer.from(mac);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { const d = JSON.parse(Buffer.from(body, "base64url").toString()); return d.e > now && Number.isSafeInteger(d.u) && d.u > 0 ? d.u : null; } catch { return null; }
}

const form = (data: Record<string, string>) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString(), signal: AbortSignal.timeout(20_000) });

async function msToken(deps: AccountDeps, u: number, a: StoredAccount): Promise<string> {
  const cfg = deps.microsoft;
  if (!cfg) throw Object.assign(new Error("Microsoft sign-in isn't set up on the site."), { reconnect: false });
  const res = await (deps.fetch ?? fetch)(MS.token, form({ client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: decryptSecret(a.secret, deps.key), grant_type: "refresh_token", scope: MS.scope }));
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw Object.assign(new Error("Microsoft asks you to log in again."), { reconnect: true });
  if (j.refresh_token) await changeAccount(deps, u, a.id, (x) => { x.secret = encryptSecret(String(j.refresh_token), deps.key); });
  return String(j.access_token);
}

async function syncMicrosoft(deps: AccountDeps, u: number, a: StoredAccount): Promise<number> {
  const token = await msToken(deps, u, a);
  const get = async (url: string) => {
    const r = await (deps.fetch ?? fetch)(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
    if (r.status === 401) throw Object.assign(new Error("Microsoft asks you to log in again."), { reconnect: true });
    if (!r.ok) throw new Error(`Microsoft said ${r.status}`);
    return r.json() as Promise<any>;
  };
  const first = !a.since;
  const select = "id,subject,from,toRecipients,ccRecipients,replyTo,body,receivedDateTime,isRead,internetMessageId,hasAttachments,internetMessageHeaders,conversationId";
  const filter = first ? "" : `&$filter=${encodeURIComponent(`receivedDateTime gt ${a.since}`)}`;
  let url: string | null = `${MS.graph}/me/mailFolders/inbox/messages?$top=50&$orderby=receivedDateTime desc&$select=${select}${filter}`;
  const items: any[] = [];
  while (url && items.length < FIRST_SYNC) { const page = await get(url); items.push(...(page.value ?? [])); url = first ? null : page["@odata.nextLink"] ?? null; }
  let since = a.since || "";
  let kept = 0;
  for (const m of items.reverse()) {
    if (m.receivedDateTime > since) since = m.receivedDateTime;
    const headers: Record<string, string> = {};
    for (const h of m.internetMessageHeaders ?? []) if (h?.name && !(h.name in headers)) headers[h.name] = String(h.value ?? "");
    const files: (MailFile & { data?: Buffer })[] = [];
    if (m.hasAttachments) {
      const at = await get(`${MS.graph}/me/messages/${encodeURIComponent(m.id)}/attachments?$top=30`).catch(() => ({ value: [] }));
      let n = 0;
      for (const f of at.value ?? []) {
        if (f["@odata.type"] !== "#microsoft.graph.fileAttachment" || !f.contentBytes || f.size > MAX_FILE) continue;
        files.push({ id: `f${n++}`, name: String(f.name || "file").slice(0, 200), type: String(f.contentType || "application/octet-stream").slice(0, 100), size: Number(f.size) || 0, ...(f.isInline && f.contentId ? { inline: true, cid: String(f.contentId).replace(/[<>]/g, "") } : {}), data: Buffer.from(f.contentBytes, "base64") });
      }
    }
    const who = (r: any) => r?.emailAddress ? `${String(r.emailAddress.name || "").replace(/[<>"]/g, "")} <${r.emailAddress.address || ""}>` : "";
    const html = m.body?.contentType === "html" ? String(m.body.content || "") : "";
    const mail: IncomingMail = {
      id: `m${a.id}${crypto.createHash("sha1").update(String(m.id)).digest("hex").slice(0, 16)}`, from: who(m.from), to: (m.toRecipients ?? []).map(who), cc: (m.ccRecipients ?? []).map(who), replyTo: (m.replyTo ?? []).map(who),
      subject: m.subject ?? "", html, text: html ? "" : String(m.body?.content || ""), headers, messageId: String(m.internetMessageId || ""),
      inReplyTo: (headers["In-Reply-To"] || "").trim(), references: (headers.References || "").split(/\s+/).filter(Boolean),
      files, at: m.receivedDateTime, account: a.email, read: !!m.isRead, quiet: first,
    };
    if (await storeIncoming(deps.mail, u, mail)) kept++;
  }
  await changeAccount(deps, u, a.id, (x) => { x.since = since || new Date().toISOString(); });
  return kept;
}

// ─── Doing it ──────────────────────────────────────────────────────────────

/** Brings in new mail for one account, and notes how it went. */
export async function syncAccount(deps: AccountDeps, u: number, id: string): Promise<{ kept: number; error?: string }> {
  return serial(`sync${u}:${id}`, async () => {
    const a = (await readAccounts(deps, u)).find((x) => x.id === id);
    if (!a) return { kept: 0, error: "That account is gone." };
    try {
      const kept = a.kind === "microsoft" ? await syncMicrosoft(deps, u, a) : await syncImap(deps, u, a);
      await changeAccount(deps, u, id, (x) => { x.lastSync = new Date(deps.mail.now()).toISOString(); delete x.error; delete x.reconnect; });
      return { kept };
    } catch (e: any) {
      const p = a.kind === "microsoft" ? { message: String(e?.message || "Couldn't reach Microsoft."), reconnect: !!e?.reconnect } : loginProblem(e, a.email);
      await changeAccount(deps, u, id, (x) => { x.error = p.message; if (p.reconnect) x.reconnect = true; });
      return { kept: 0, error: p.message };
    }
  });
}

/** Every account of every person, a few at a time (the server does this every few minutes). */
export async function syncAll(deps: AccountDeps): Promise<number> {
  const users = (await deps.mail.store.getJson<number[]>(USERS)) ?? [];
  let n = 0;
  const jobs: (() => Promise<void>)[] = [];
  for (const u of users) for (const a of await readAccounts(deps, u)) if (!a.reconnect) jobs.push(async () => { n += (await syncAccount(deps, u, a.id)).kept; });
  for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((j) => j().catch(() => undefined)));
  return n;
}

/** Logs in to an account with its address and (app) password, saves it, and starts bringing its mail in. */
export async function addImapAccount(deps: AccountDeps, u: number, input: { email?: unknown; password?: unknown; imapHost?: unknown; imapPort?: unknown; smtpHost?: unknown; smtpPort?: unknown; user?: unknown }): Promise<{ ok: true; account: MailAccountView } | { ok: false; message: string }> {
  const email = String(input.email ?? "").trim().toLowerCase();
  const pass = String(input.password ?? "").replace(/\s+/g, "");
  if (!isEmail(email)) return { ok: false, message: "Type the email address, like you@gmail.com." };
  if (MICROSOFT_MAIL.test(email)) return { ok: false, message: "Outlook and Hotmail log in with Microsoft: use the Log in with Microsoft button." };
  if (!pass) return { ok: false, message: "Type the app password." };
  const preset = presetFor(email);
  const port = (v: unknown, d: number) => { const n = Number(v); return [993, 143, 465, 587].includes(n) ? n : d; };
  const imap = preset?.imap ?? { host: String(input.imapHost ?? "").trim().toLowerCase(), port: port(input.imapPort, 993) };
  const smtp = preset?.smtp ?? { host: String(input.smtpHost ?? "").trim().toLowerCase() || imap.host.replace(/^imap\./, "smtp."), port: port(input.smtpPort, 465) };
  if (!imap.host) return { ok: false, message: "Type your email's IMAP server (it's in your email's help pages, like imap.school.org)." };
  if (!preset) {
    for (const h of [imap.host, smtp.host]) { const bad = await (deps.checkHost ?? publicHost)(h); if (bad) return { ok: false, message: bad }; }
  }
  const list = await readAccounts(deps, u);
  if (list.some((a) => a.email === email)) return { ok: false, message: "That account is already here." };
  if (list.length >= MAIL_LIMITS.accounts) return { ok: false, message: `You can add up to ${MAIL_LIMITS.accounts} accounts.` };
  const user = String(input.user ?? "").trim() || email;
  const client = (deps.imap ?? realImap)({ ...imap, user, pass });
  try { await client.connect(); await client.openInbox(); }
  catch (e) { return { ok: false, message: loginProblem(e, email).message }; }
  finally { await client.logout().catch(() => undefined); }
  let canSend = true;
  try { await (deps.smtpCheck ?? realSmtpCheck)({ ...smtp, user, pass }); } catch { canSend = false; }
  const account: StoredAccount = { id: crypto.randomBytes(5).toString("hex"), kind: "imap", email, name: preset?.name || email.split("@")[1], added: new Date(deps.mail.now()).toISOString(), imap, smtp, user, secret: encryptSecret(pass, deps.key), canSend };
  await serial(`acct${u}`, async () => { const l = await readAccounts(deps, u); l.push(account); await writeAccounts(deps, u, l); });
  void syncAccount(deps, u, account.id);
  return { ok: true, account: viewOf(account) };
}

/** Sends one email from an account the person logged in to. */
export async function sendFromAccount(deps: AccountDeps, u: number, id: string, mail: OutgoingMail): Promise<{ sent: boolean; error?: string }> {
  const a = (await readAccounts(deps, u)).find((x) => x.id === id);
  if (!a) return { sent: false, error: "That account is gone." };
  const from = `"${(a.name && a.kind === "microsoft" ? a.name : mail.from.replace(/^"([^"]*)".*$/, "$1")).replace(/["\\]/g, "")}" <${a.email}>`;
  try {
    if (a.kind === "imap") {
      await (deps.smtp ?? realSmtp)({ ...a.smtp!, user: a.user || a.email, pass: decryptSecret(a.secret, deps.key) }, { ...mail, from });
      return { sent: true };
    }
    const token = await msToken(deps, u, a);
    const rec = (list: string[]) => list.map((address) => ({ emailAddress: { address } }));
    const r = await (deps.fetch ?? fetch)(`${MS.graph}/me/sendMail`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ saveToSentItems: true, message: { subject: mail.subject, body: { contentType: "HTML", content: mail.html }, toRecipients: rec(mail.to), ccRecipients: rec(mail.cc), bccRecipients: rec(mail.bcc),
        attachments: mail.attachments.map((f) => ({ "@odata.type": "#microsoft.graph.fileAttachment", name: f.filename, contentType: f.contentType, contentBytes: f.content })) } }) });
    return r.ok ? { sent: true } : { sent: false, error: `Microsoft said ${r.status}` };
  } catch (e: any) {
    const p = a.kind === "imap" ? loginProblem(e, a.email) : { message: String(e?.message || "Microsoft didn't send it."), reconnect: !!e?.reconnect };
    if (p.reconnect) await changeAccount(deps, u, id, (x) => { x.reconnect = true; x.error = p.message; });
    return { sent: false, error: p.message };
  }
}

export async function accountFor(deps: AccountDeps, u: number, id: string): Promise<{ email: string; name: string; canSend: boolean } | null> {
  const a = (await readAccounts(deps, u)).find((x) => x.id === id);
  return a ? { email: a.email, name: a.name, canSend: a.canSend && !a.reconnect } : null;
}

/** Microsoft's screen sent the person back: keep the account and bring its mail in. */
export async function finishMicrosoft(deps: AccountDeps, state: string, code: string): Promise<string> {
  const u = readMailState(state, deps.key);
  if (!u) return "expired";
  const cfg = deps.microsoft;
  if (!cfg || !code) return "failed";
  const res = await (deps.fetch ?? fetch)(MS.token, form({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: msRedirect(deps.appUrl), grant_type: "authorization_code", scope: MS.scope }));
  const tokens: any = await res.json().catch(() => ({}));
  if (!res.ok || !tokens.access_token || !tokens.refresh_token) return "failed";
  const me: any = await (await (deps.fetch ?? fetch)(`${MS.graph}/me`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(15_000) })).json().catch(() => ({}));
  const email = String(me.mail || me.userPrincipalName || "").trim().toLowerCase();
  if (!isEmail(email)) return "failed";
  const account: StoredAccount = { id: crypto.randomBytes(5).toString("hex"), kind: "microsoft", email, name: String(me.displayName || "Outlook").slice(0, 80), added: new Date(deps.mail.now()).toISOString(), secret: encryptSecret(String(tokens.refresh_token), deps.key), canSend: true };
  let id = account.id;
  await serial(`acct${u}`, async () => {
    const list = await readAccounts(deps, u);
    const old = list.find((a) => a.email === email && a.kind === "microsoft");
    if (old) { old.secret = account.secret; delete old.reconnect; delete old.error; id = old.id; } else list.push(account);
    await writeAccounts(deps, u, list);
  });
  void syncAccount(deps, u, id);
  return "connected";
}

// ─── Routes ────────────────────────────────────────────────────────────────

export function registerMailAccountRoutes(app: Express, auth: RequestHandler, deps: AccountDeps & { sweep?: boolean }): void {
  const tries = new Map<number, number[]>();
  const who = (req: any, res: any) => {
    const u = Number(req.user?.id);
    if (!Number.isSafeInteger(u) || u <= 0 || req.adminPreview) { res.status(403).json({ message: "Sign in to your own account to use Arise Email." }); return 0; }
    return u;
  };
  app.get("/api/mail/accounts", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    try { res.set("Cache-Control", "no-store").json({ accounts: (await readAccounts(deps, u)).map(viewOf), microsoft: !!deps.microsoft }); }
    catch (e: any) { console.error("[mail-accounts] list:", e?.message); res.status(500).json({ message: "Couldn't load your accounts." }); }
  });
  app.post("/api/mail/accounts/imap", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const now = Date.now();
    const recent = (tries.get(u) ?? []).filter((t) => t > now - 10 * 60_000);
    if (recent.length >= 8) return res.status(429).json({ message: "Too many tries. Wait a few minutes and try again." });
    tries.set(u, [...recent, now]);
    try {
      const r = await addImapAccount(deps, u, req.body || {});
      if (!r.ok) return res.status(400).json({ message: r.message });
      res.json({ account: r.account });
    } catch (e: any) { console.error("[mail-accounts] add:", e?.message); res.status(500).json({ message: "Couldn't add that account. Try again." }); }
  });
  app.post("/api/mail/accounts/microsoft", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    if (!deps.microsoft) return res.status(503).json({ message: "Log in with Microsoft isn't set up on the site yet." });
    const p = new URLSearchParams({ client_id: deps.microsoft.clientId, redirect_uri: msRedirect(deps.appUrl), response_type: "code", response_mode: "query", scope: MS.scope, state: signMailState(u, deps.key), prompt: "select_account" });
    res.json({ url: `${MS.auth}?${p}` });
  });
  app.post("/api/mail/accounts/:id/sync", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const r = await syncAccount(deps, u, String(req.params.id));
    res.status(r.error ? 502 : 200).json(r.error ? { message: r.error } : { kept: r.kept });
  });
  app.post("/api/mail/accounts/:id/password", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    const id = String(req.params.id);
    const a = (await readAccounts(deps, u)).find((x) => x.id === id && x.kind === "imap");
    if (!a) return res.status(404).json({ message: "That account is gone." });
    const pass = String(req.body?.password ?? "").replace(/\s+/g, "");
    const client = (deps.imap ?? realImap)({ ...a.imap!, user: a.user || a.email, pass });
    try { await client.connect(); await client.openInbox(); } catch (e) { return res.status(400).json({ message: loginProblem(e, a.email).message }); } finally { await client.logout().catch(() => undefined); }
    await changeAccount(deps, u, id, (x) => { x.secret = encryptSecret(pass, deps.key); delete x.reconnect; delete x.error; x.canSend = true; });
    void syncAccount(deps, u, id);
    res.json({ ok: true });
  });
  app.delete("/api/mail/accounts/:id", auth, async (req: any, res) => {
    const u = who(req, res); if (!u) return;
    await serial(`acct${u}`, async () => { const l = await readAccounts(deps, u); await writeAccounts(deps, u, l.filter((a) => a.id !== String(req.params.id))); });
    res.json({ ok: true });
  });
  if (deps.sweep) {
    let running = false;
    const timer = setInterval(() => {
      if (running) return;
      running = true;
      void syncAll(deps).catch((e) => console.error("[mail-accounts] sync:", e?.message)).finally(() => { running = false; });
    }, 3 * 60_000);
    timer.unref?.();
  }
}
