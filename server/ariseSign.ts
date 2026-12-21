// Arise Sign (shared/ariseSign.ts): envelopes to sign, the private link each signer opens, the emails, reminders and
// the audit trail. Everything is kept in a private Supabase Storage bucket ("arise-sign"), as small JSON files and the
// document's files, so no database table is needed:
//   env/<id>.json          the envelope (with each signer's private link token, never sent to anyone else)
//   tok/<token>.json       which envelope and person a link is for
//   own/<userId>.json      the envelopes someone made
//   inbox/<sha(email)>.json envelopes sent to an email address (shown in that person's Arise Sign, if they have it)
//   active.json            envelopes out for signing (for reminders and expiry)
//   doc/<id>.pdf           the original document; page/<id>/<n>.jpg each page as a picture (what's shown and signed)
import { createHash, randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  SIGN_LIMITS, checkValues, cleanFields, cleanOwnerValues, cleanRecipients, isEmail, readyToSend, signDate, signId, signersOf, statusLine, whoseTurn,
  type AuditEvent, type Envelope, type SignPage, type SignRecipient,
} from "../shared/ariseSign";

export const SIGN_BUCKET = "arise-sign";

/** Where envelopes are kept. */
export interface SignStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
}

export function memorySignStore(): SignStore {
  const m = new Map<string, { data: Buffer; type: string }>();
  return {
    async getJson(p) { const f = m.get(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { m.set(p, { data: Buffer.from(JSON.stringify(v)), type: "application/json" }); },
    async getFile(p) { return m.get(p) ?? null; },
    async putFile(p, data, type) { m.set(p, { data, type }); },
    async remove(paths) { for (const p of paths) m.delete(p); },
  };
}

export function supabaseSignStore(getDb: () => any): SignStore {
  let ready: Promise<void> | null = null;
  const bucket = () => {
    ready ??= Promise.resolve(getDb().storage.createBucket?.(SIGN_BUCKET, { public: false, fileSizeLimit: "30MB" }))
      .then((r: any) => { if (r?.error && !/already exists|duplicate/i.test(r.error.message || "")) console.error("[arise-sign] bucket:", r.error.message); })
      .catch((e: any) => console.error("[arise-sign] bucket check:", e?.message));
    return ready;
  };
  const from = async () => { await bucket(); return getDb().storage.from(SIGN_BUCKET); };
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
    async remove(paths) { if (paths.length) await (await from()).remove(paths); },
  };
}

type Stored = Envelope & { tokens: Record<string, string> };
export type SignDeps = {
  store: SignStore;
  /** The signed-in person: their name and email (for "From" and their inbox). */
  me: (userId: number) => Promise<{ name: string; email: string } | null>;
  sendEmail: (to: string | string[], subject: string, html: string, options?: { replyTo?: string; fromName?: string }) => Promise<{ sent: boolean; error?: string }>;
  siteUrl: string;
  /** Who may send (anyone signed in who isn't a student). */
  canSend?: (user: any) => boolean;
  now?: () => Date;
};

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/;
const ID = /^[a-z0-9]{6,30}$/;
const emailKey = (email: string) => createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
const esc = (s: string) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** What the owner sees: everything but the private tokens. */
const forOwner = (e: Stored, site: string) => {
  const { tokens, ...rest } = e;
  return { ...rest, links: Object.fromEntries(Object.entries(tokens || {}).map(([rid, t]) => [rid, `${site}/sign/${t}`])) };
};

export function registerAriseSignRoutes(app: Express, authMiddleware: RequestHandler, raw: (opts: { type: string[]; limit: string }) => RequestHandler, deps: SignDeps) {
  const { store } = deps;
  const now = () => (deps.now ? deps.now() : new Date());
  const iso = () => now().toISOString();
  const canSend = deps.canSend ?? ((u: any) => !!u && u.role !== "student");
  const views = createAttemptLimiter({ max: 240, windowMs: 10 * 60_000 });
  const sends = createAttemptLimiter({ max: 60, windowMs: 60 * 60_000 });
  const link = (token: string) => `${deps.siteUrl}/sign/${token}`;

  const getEnv = (id: string) => (ID.test(id) ? store.getJson<Stored>(`env/${id}.json`) : Promise.resolve(null));
  const saveEnv = (e: Stored) => { e.updatedAt = iso(); return store.putJson(`env/${e.id}.json`, e); };
  const listOf = async (path: string) => (await store.getJson<string[]>(path)) ?? [];
  const addTo = async (path: string, id: string) => { const l = await listOf(path); if (!l.includes(id)) await store.putJson(path, [id, ...l].slice(0, 2000)); };
  const dropFrom = async (path: string, id: string) => { const l = await listOf(path); if (l.includes(id)) await store.putJson(path, l.filter((x) => x !== id)); };
  const audit = (e: Stored, what: AuditEvent["what"], who: string, extra: Partial<AuditEvent> = {}) => { e.audit.push({ at: iso(), what, who, ...extra }); if (e.audit.length > 400) e.audit = e.audit.slice(-400); };
  const owned = async (req: any, res: any): Promise<Stored | null> => {
    const e = await getEnv(String(req.params.id || ""));
    if (!e || e.ownerId !== Number(req.user?.id)) { res.status(404).json({ message: "That document wasn't found." }); return null; }
    return e;
  };
  const gate = (req: any, res: any) => { if (!canSend(req.user)) { res.status(403).json({ message: "Sign in with a teacher or parent account to send documents." }); return false; } return true; };

  // ── Emails ──
  const mail = async (e: Stored, r: SignRecipient, kind: "request" | "reminder" | "completed" | "voided" | "declined", extra = "") => {
    if (!isEmail(r.email)) return false;
    const url = e.tokens[r.id] ? link(e.tokens[r.id]) : deps.siteUrl;
    const head = kind === "completed" ? `Completed: ${e.title}` : kind === "voided" ? `Voided: ${e.title}` : kind === "declined" ? `Declined: ${e.title}` : `${kind === "reminder" ? "Reminder: " : ""}${e.senderName} sent you a document to sign`;
    const lead = kind === "completed" ? `Everyone has signed <b>${esc(e.title)}</b>. You can view and download the signed document.`
      : kind === "voided" ? `${esc(e.senderName)} voided <b>${esc(e.title)}</b>. It no longer needs your signature.${extra ? `<br><br>Reason: ${esc(extra)}` : ""}`
      : kind === "declined" ? `${esc(extra)} declined to sign <b>${esc(e.title)}</b>.`
      : `${esc(e.senderName)} sent you <b>${esc(e.title)}</b> to ${r.role === "cc" ? "look over" : "review and sign"}.${e.message ? `<br><br><i>${esc(e.message).replace(/\n/g, "<br>")}</i>` : ""}`;
    const button = kind === "voided" ? "" : `<p style="margin:26px 0"><a href="${url}" style="background:#4b2a8a;color:#fff;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:700;display:inline-block">${kind === "completed" ? "View the signed document" : kind === "declined" ? "Open the document" : "Review and sign"}</a></p>`;
    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111827"><p style="font-size:13px;color:#6b7280;margin:0 0 6px">Arise Document Sign</p><h2 style="margin:0 0 14px;font-size:20px">${esc(head)}</h2><p style="font-size:15px;line-height:1.55">${lead}</p>${button}<p style="font-size:12px;color:#6b7280;line-height:1.5">This link is just for you${r.email ? ` (${esc(r.email)})` : ""}, so please don't forward this email. ${e.expiresAt && kind !== "completed" ? `It can be signed until ${new Date(e.expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}.` : ""}</p></div>`;
    const res = await deps.sendEmail(r.email, head, html, { replyTo: isEmail(e.senderEmail) ? e.senderEmail : undefined, fromName: e.senderName }).catch(() => ({ sent: false }));
    return res.sent;
  };
  /** Emails everyone whose turn it is and hasn't been sent their link yet. */
  const sendTurn = async (e: Stored) => {
    for (const r of whoseTurn(e)) {
      if (r.status !== "waiting") continue;
      r.status = "sent"; r.sentAt = iso();
      if (r.role === "inperson") continue;
      const ok = await mail(e, r, "request");
      audit(e, "emailed", r.name, { detail: ok ? `Sent to ${r.email}` : `Couldn't email ${r.email}` });
    }
  };
  const finish = async (e: Stored) => {
    e.status = "completed"; e.completedAt = iso();
    audit(e, "completed", "Arise Document Sign", { detail: "Everyone signed" });
    await dropFrom("active.json", e.id);
    const owner = { id: "owner", name: e.senderName, email: e.senderEmail, role: "cc", order: 99, status: "signed" } as SignRecipient;
    const people = [...e.recipients.filter((r) => isEmail(r.email)), ...(e.recipients.some((r) => r.email === e.senderEmail) ? [] : [owner])];
    for (const r of people) await mail(e, r, "completed");
  };

  // ── Reminders and expiry ──
  const sweep = async () => {
    const ids = await listOf("active.json");
    for (const id of ids) {
      const e = await getEnv(id).catch(() => null);
      if (!e || e.status !== "sent") { await dropFrom("active.json", id); continue; }
      const t = now();
      if (e.expiresAt && t > new Date(e.expiresAt)) { e.status = "expired"; audit(e, "expired", "Arise Document Sign"); await saveEnv(e); await dropFrom("active.json", id); continue; }
      if (!e.reminderDays) continue;
      let changed = false;
      for (const r of whoseTurn(e)) {
        if (r.role === "inperson" || !isEmail(r.email)) continue;
        const last = new Date(r.lastReminded || r.sentAt || e.sentAt || 0).getTime();
        if (t.getTime() - last < e.reminderDays * 86_400_000) continue;
        if (await mail(e, r, "reminder")) { r.lastReminded = t.toISOString(); audit(e, "reminded", r.name, { detail: "Automatic reminder" }); changed = true; }
      }
      if (changed) await saveEnv(e);
    }
  };
  if (!deps.now) setInterval(() => { void sweep().catch((err) => console.error("[arise-sign] sweep:", err?.message)); }, 60 * 60_000).unref?.();

  // ── The sender (signed in) ──
  app.get("/api/sign/envelopes", authMiddleware, async (req: any, res) => {
    const uid = Number(req.user?.id);
    const ids = await listOf(`own/${uid}.json`);
    const mine = (await Promise.all(ids.slice(0, 300).map((id) => getEnv(id).catch(() => null)))).filter((e): e is Stored => !!e && e.ownerId === uid);
    const me = await deps.me(uid).catch(() => null);
    const inbox: { id: string; title: string; sender: string; status: string; line: string; at: string; url: string; yourTurn: boolean }[] = [];
    if (me?.email) {
      for (const ref of ((await store.getJson<{ env: string; rec: string }[]>(`inbox/${emailKey(me.email)}.json`)) ?? []).slice(0, 200)) {
        const e = await getEnv(ref.env).catch(() => null);
        const r = e?.recipients.find((x) => x.id === ref.rec);
        if (!e || !r || e.status === "draft" || !e.tokens[r.id]) continue;
        inbox.push({ id: e.id, title: e.title, sender: e.senderName, status: e.status, line: statusLine(e), at: e.sentAt || e.createdAt, url: link(e.tokens[r.id]), yourTurn: whoseTurn(e).some((x) => x.id === r.id) });
      }
    }
    void sweep().catch(() => {});
    res.json({ envelopes: mine.map((e) => forOwner(e, deps.siteUrl)), inbox, me });
  });

  app.post("/api/sign/envelopes", authMiddleware, async (req: any, res) => {
    if (!gate(req, res)) return;
    const uid = Number(req.user?.id);
    const me = await deps.me(uid).catch(() => null);
    const b = req.body || {};
    const pages: SignPage[] = (Array.isArray(b.pages) ? b.pages : []).slice(0, SIGN_LIMITS.pages).map((p: any) => ({ w: Math.max(50, Math.min(6000, Math.round(Number(p?.w) || 0))), h: Math.max(50, Math.min(9000, Math.round(Number(p?.h) || 0))) }));
    if (!pages.length) return res.status(400).json({ message: "Add the document's pages." });
    const t = iso();
    const e: Stored = {
      id: signId(), ownerId: uid, senderName: String(me?.name || req.user?.displayName || req.user?.username || "Someone").slice(0, 80), senderEmail: String(me?.email || "").slice(0, 160),
      title: String(b.title || "Document").trim().slice(0, SIGN_LIMITS.title) || "Document", message: "", status: "draft", createdAt: t, updatedAt: t,
      sequential: false, reminderDays: 2, expireDays: 30, docName: String(b.docName || "document.pdf").slice(0, 120), docType: b.docType === "images" ? "images" : "pdf", docHash: "",
      pages, recipients: [], fields: [], audit: [], tokens: {},
    };
    audit(e, "created", e.senderName, { ip: clientAddress(req) });
    await saveEnv(e);
    await addTo(`own/${uid}.json`, e.id);
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });

  // The document itself and each page as a picture, sent as they are (not JSON).
  app.post("/api/sign/envelopes/:id/doc", authMiddleware, raw({ type: ["application/pdf", "application/octet-stream"], limit: "26mb" }), async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    if (e.status !== "draft" && e.status !== "template") return res.status(409).json({ message: "It's already been sent." });
    const data: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (!data.length || data.length > SIGN_LIMITS.docBytes) return res.status(400).json({ message: "That file is empty or too big (25 MB at most)." });
    if (e.docType === "pdf" && data.subarray(0, 5).toString("latin1") !== "%PDF-") return res.status(400).json({ message: "That isn't a PDF." });
    await store.putFile(`doc/${e.id}.pdf`, data, "application/pdf");
    e.docHash = createHash("sha256").update(data).digest("hex");
    await saveEnv(e);
    res.json({ docHash: e.docHash });
  });
  app.post("/api/sign/envelopes/:id/page/:n", authMiddleware, raw({ type: ["image/jpeg", "application/octet-stream"], limit: "4mb" }), async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    const n = Math.round(Number(req.params.n));
    if (!(n >= 0 && n < e.pages.length)) return res.status(400).json({ message: "No such page." });
    if (e.status !== "draft" && e.status !== "template") return res.status(409).json({ message: "It's already been sent." });
    const data: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (data.length < 100 || data.length > SIGN_LIMITS.pageBytes || data[0] !== 0xff || data[1] !== 0xd8) return res.status(400).json({ message: "That page picture didn't come through. Try again." });
    await store.putFile(`page/${e.id}/${n}.jpg`, data, "image/jpeg");
    // A document made of photos: the pictures are the document, so they're its fingerprint.
    if (e.docType === "images" && n === e.pages.length - 1) {
      const all = await Promise.all(e.pages.map((_, i) => store.getFile(`page/${e.id}/${i}.jpg`)));
      if (all.every(Boolean)) { const h = createHash("sha256"); for (const f of all) h.update(f!.data); e.docHash = h.digest("hex"); await saveEnv(e); }
    }
    res.json({ ok: true });
  });

  app.get("/api/sign/envelopes/:id", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });
  app.get("/api/sign/envelopes/:id/page/:n", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    const f = await store.getFile(`page/${e.id}/${Math.round(Number(req.params.n))}.jpg`);
    if (!f) return res.status(404).end();
    res.set("Content-Type", "image/jpeg").set("Cache-Control", "private, max-age=3600").send(f.data);
  });
  app.get("/api/sign/envelopes/:id/doc", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    const f = await store.getFile(`doc/${e.id}.pdf`);
    if (!f) return res.status(404).json({ message: "This one was made from photos; there's no original PDF." });
    res.set("Content-Type", "application/pdf").set("Content-Disposition", `attachment; filename="${e.docName.replace(/[^\w .-]+/g, "")}"`).send(f.data);
  });

  /** Saves a draft or template: its name, message, people, fields and settings. */
  app.put("/api/sign/envelopes/:id", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    if (e.status !== "draft" && e.status !== "template") return res.status(409).json({ message: "It's already been sent. Void it and send a corrected copy instead." });
    const b = req.body || {};
    if (typeof b.title === "string") e.title = b.title.trim().slice(0, SIGN_LIMITS.title) || e.title;
    if (typeof b.message === "string") e.message = b.message.slice(0, SIGN_LIMITS.message);
    if (b.recipients !== undefined) e.recipients = cleanRecipients(b.recipients);
    if (b.fields !== undefined || b.recipients !== undefined) e.fields = cleanFields(b.fields ?? e.fields, e.recipients, e.pages.length);
    // The sender's own answers (their signature, the date…), kept only for fields still theirs.
    e.ownerValues = cleanOwnerValues(e.fields, b.ownerValues !== undefined ? b.ownerValues : e.ownerValues);
    if (b.sequential !== undefined) e.sequential = b.sequential === true;
    if (b.reminderDays !== undefined) e.reminderDays = Math.max(0, Math.min(30, Math.round(Number(b.reminderDays) || 0)));
    if (b.expireDays !== undefined) e.expireDays = Math.max(1, Math.min(365, Math.round(Number(b.expireDays) || 30)));
    await saveEnv(e);
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });

  app.post("/api/sign/envelopes/:id/send", authMiddleware, async (req: any, res) => {
    if (!gate(req, res)) return;
    const e = await owned(req, res); if (!e) return;
    if (e.status !== "draft") return res.status(409).json({ message: "It's already been sent." });
    const who = String(req.user?.id);
    const wait = sends.retryAfter(who);
    if (wait > 0) return res.status(429).json({ message: `That's a lot sent in a short time. Try again in ${waitWords(wait)}.` });
    const problems = readyToSend(e);
    const pics = await Promise.all(e.pages.map((_, i) => store.getFile(`page/${e.id}/${i}.jpg`)));
    if (pics.some((p) => !p)) problems.unshift("The document's pages didn't all upload. Open it again and send.");
    if (problems.length) return res.status(400).json({ message: problems[0], problems });
    sends.fail(who);
    e.status = "sent"; e.sentAt = iso();
    e.expiresAt = new Date(now().getTime() + e.expireDays * 86_400_000).toISOString();
    for (const r of e.recipients) {
      r.status = "waiting";
      e.tokens[r.id] = randomBytes(24).toString("base64url");
      await store.putJson(`tok/${e.tokens[r.id]}.json`, { env: e.id, rec: r.id });
      if (isEmail(r.email)) {
        const key = `inbox/${emailKey(r.email)}.json`;
        const list = (await store.getJson<{ env: string; rec: string }[]>(key)) ?? [];
        await store.putJson(key, [{ env: e.id, rec: r.id }, ...list.filter((x) => x.env !== e.id)].slice(0, 500));
      }
    }
    if (Object.keys(e.ownerValues ?? {}).length) audit(e, "signed", e.senderName, { ip: clientAddress(req), detail: "Filled in by the sender before sending" });
    audit(e, "sent", e.senderName, { ip: clientAddress(req), detail: signersOf(e).length ? `To ${signersOf(e).map((r) => r.name).join(", ")}${e.sequential ? " (in order)" : ""}` : "Signed by the sender; copies to the others" });
    await sendTurn(e);
    // People who only get a copy hear about it now, with their link.
    for (const r of signersOf(e).length ? e.recipients.filter((x) => x.role === "cc") : []) { if (await mail(e, r, "request")) audit(e, "emailed", r.name, { detail: `Copy sent to ${r.email}` }); }
    // Nobody else signs (the sender filled it all in): it's done now, and the copies go out signed.
    if (!signersOf(e).length) await finish(e);
    await saveEnv(e);
    if (e.status === "sent") await addTo("active.json", e.id);
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });

  app.post("/api/sign/envelopes/:id/remind", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    if (e.status !== "sent") return res.status(409).json({ message: "Only a document out for signing can be reminded." });
    let n = 0;
    for (const r of whoseTurn(e)) {
      if (req.body?.recipient && req.body.recipient !== r.id) continue;
      if (r.role === "inperson") continue;
      if (await mail(e, r, "reminder")) { r.lastReminded = iso(); audit(e, "reminded", r.name, { detail: `By ${e.senderName}` }); n++; }
    }
    await saveEnv(e);
    res.json({ reminded: n, envelope: forOwner(e, deps.siteUrl) });
  });

  app.post("/api/sign/envelopes/:id/void", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    if (e.status !== "sent") return res.status(409).json({ message: "Only a document out for signing can be voided." });
    const reason = String(req.body?.reason || "").slice(0, SIGN_LIMITS.reasons);
    e.status = "voided";
    audit(e, "voided", e.senderName, { detail: reason || undefined, ip: clientAddress(req) });
    for (const r of e.recipients.filter((x) => x.status !== "signed" && x.role !== "inperson")) await mail(e, r, "voided", reason);
    await saveEnv(e); await dropFrom("active.json", e.id);
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });

  /** A copy: a new draft from a template or an old envelope (its document, people and fields), or a template from it. */
  app.post("/api/sign/envelopes/:id/copy", authMiddleware, async (req: any, res) => {
    if (!gate(req, res)) return;
    const src = await owned(req, res); if (!src) return;
    const asTemplate = req.body?.as === "template";
    const t = iso();
    const e: Stored = {
      ...src, id: signId(), status: asTemplate ? "template" : "draft", createdAt: t, updatedAt: t, sentAt: undefined, completedAt: undefined, expiresAt: undefined,
      title: asTemplate ? `${src.title}`.slice(0, SIGN_LIMITS.title) : src.title, tokens: {}, audit: [],
      recipients: src.recipients.map((r) => ({ id: r.id, name: r.name, email: asTemplate ? "" : r.email, role: r.role, order: r.order, status: "waiting" })),
      ...(src.status === "template" ? { fromTemplate: src.title } : {}),
    };
    audit(e, "created", e.senderName, { detail: src.status === "template" ? `From the template "${src.title}"` : `Copied from "${src.title}"` });
    const doc = await store.getFile(`doc/${src.id}.pdf`);
    if (doc) await store.putFile(`doc/${e.id}.pdf`, doc.data, doc.type);
    for (let i = 0; i < src.pages.length; i++) { const p = await store.getFile(`page/${src.id}/${i}.jpg`); if (p) await store.putFile(`page/${e.id}/${i}.jpg`, p.data, p.type); }
    await saveEnv(e); await addTo(`own/${e.ownerId}.json`, e.id);
    res.json({ envelope: forOwner(e, deps.siteUrl) });
  });

  app.delete("/api/sign/envelopes/:id", authMiddleware, async (req: any, res) => {
    const e = await owned(req, res); if (!e) return;
    if (e.status === "sent") return res.status(409).json({ message: "Void it first: people are still signing it." });
    await store.remove([`env/${e.id}.json`, `doc/${e.id}.pdf`, ...e.pages.map((_, i) => `page/${e.id}/${i}.jpg`), ...Object.values(e.tokens).map((t) => `tok/${t}.json`)]).catch(() => {});
    await dropFrom(`own/${e.ownerId}.json`, e.id);
    res.json({ ok: true });
  });

  // ── The person signing (their private link, no account) ──
  app.get("/sign/:token", (req, res) => { const t = String(req.params.token || ""); res.redirect(302, TOKEN.test(t) ? `/#/sign/${t}` : "/"); });

  const byToken = async (req: any, res: any): Promise<{ e: Stored; r: SignRecipient } | null> => {
    const token = String(req.params.token || "");
    const ip = clientAddress(req);
    if (views.retryAfter(ip)) { res.status(429).json({ message: "Too many tries. Wait a few minutes." }); return null; }
    views.fail(ip);
    const ref = TOKEN.test(token) ? await store.getJson<{ env: string; rec: string }>(`tok/${token}.json`) : null;
    const e = ref ? await getEnv(ref.env) : null;
    const r = e?.recipients.find((x) => x.id === ref!.rec);
    if (!e || !r || e.tokens[r.id] !== token) { res.status(404).json({ message: "This signing link isn't valid. Ask the sender for a new one." }); return null; }
    return { e, r };
  };
  /** What a signer sees: the document, their fields, what others have filled in, and where it stands. Never others' links. */
  const forSigner = (e: Stored, r: SignRecipient) => ({
    id: e.id, title: e.title, message: e.message, senderName: e.senderName, senderEmail: e.senderEmail, status: e.status, statusLine: statusLine(e),
    sentAt: e.sentAt, completedAt: e.completedAt, expiresAt: e.expiresAt, pages: e.pages, docHash: e.docHash, docName: e.docName,
    me: { id: r.id, name: r.name, email: r.email, role: r.role, status: r.status, signedAt: r.signedAt },
    yourTurn: whoseTurn(e).some((x) => x.id === r.id),
    fields: e.fields,
    // Others' answers show once they've signed (and everyone's when it's done).
    recipients: e.recipients.map((x) => ({ id: x.id, name: x.name, role: x.role, status: x.status, signedAt: x.signedAt, ...(x.status === "signed" || x.id === r.id ? { values: x.values ?? {} } : {}) })),
    ownerValues: e.ownerValues ?? {},
    ...(e.status === "completed" ? { audit: e.audit, recipientsFull: e.recipients.map(({ values: _v, ...x }) => x) } : {}),
  });

  app.get("/api/sign/r/:token", async (req: any, res) => {
    const got = await byToken(req, res); if (!got) return;
    const { e, r } = got;
    if (e.status === "sent" && r.status !== "signed" && !r.viewedAt) {
      r.viewedAt = iso();
      if (r.status === "sent" || r.status === "waiting") r.status = "viewed";
      audit(e, "viewed", r.name, { ip: clientAddress(req) });
      await saveEnv(e);
    }
    res.set("Cache-Control", "no-store").json({ envelope: forSigner(e, r) });
  });
  app.get("/api/sign/r/:token/page/:n", async (req: any, res) => {
    const got = await byToken(req, res); if (!got) return;
    if (got.e.status === "voided") return res.status(410).end();
    const f = await store.getFile(`page/${got.e.id}/${Math.round(Number(req.params.n))}.jpg`);
    if (!f) return res.status(404).end();
    res.set("Content-Type", "image/jpeg").set("Cache-Control", "private, max-age=3600").send(f.data);
  });

  app.post("/api/sign/r/:token/sign", async (req: any, res) => {
    const got = await byToken(req, res); if (!got) return;
    const { e, r } = got;
    if (e.status !== "sent") return res.status(409).json({ message: e.status === "completed" ? "This document is already signed by everyone." : `This document can't be signed now (${statusLine(e).toLowerCase()}).` });
    if (r.role === "cc") return res.status(403).json({ message: "You get a copy of this document; you don't sign it." });
    if (r.status === "signed") return res.status(409).json({ message: "You've already signed this." });
    if (!whoseTurn(e).some((x) => x.id === r.id)) return res.status(409).json({ message: "It isn't your turn yet: someone before you still needs to sign." });
    if (req.body?.consent !== true) return res.status(400).json({ message: "Agree to sign electronically first." });
    const typedName = String(req.body?.name || "").trim().slice(0, SIGN_LIMITS.name);
    const { values, missing } = checkValues(e.fields, r.id, req.body?.values, { name: typedName || r.name, email: r.email, today: signDate(now()) });
    if (missing.length) return res.status(400).json({ message: `Fill in: ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? "…" : ""}`, missing });
    const ip = clientAddress(req);
    audit(e, "consented", r.name, { ip, detail: "Agreed to use electronic records and signatures" });
    r.values = values; r.status = "signed"; r.signedAt = iso(); r.ip = ip; r.device = String(req.headers["user-agent"] || "").slice(0, 200);
    if (typedName && typedName !== r.name) r.name = typedName;
    audit(e, "signed", r.name, { ip, detail: r.role === "inperson" ? `In person, with ${e.senderName}` : r.email });
    if (signersOf(e).every((x) => x.status === "signed")) await finish(e);
    else await sendTurn(e);
    await saveEnv(e);
    res.json({ envelope: forSigner(e, r) });
  });

  app.post("/api/sign/r/:token/decline", async (req: any, res) => {
    const got = await byToken(req, res); if (!got) return;
    const { e, r } = got;
    if (e.status !== "sent" || r.role === "cc" || r.status === "signed") return res.status(409).json({ message: "This can't be declined now." });
    const reason = String(req.body?.reason || "").trim().slice(0, SIGN_LIMITS.reasons);
    r.status = "declined"; r.declinedAt = iso(); r.declineReason = reason;
    e.status = "declined";
    audit(e, "declined", r.name, { ip: clientAddress(req), detail: reason || undefined });
    const owner = { id: "owner", name: e.senderName, email: e.senderEmail, role: "cc", order: 99, status: "sent" } as SignRecipient;
    await mail(e, owner, "declined", `${r.name}${reason ? ` (“${reason}”)` : ""}`);
    await saveEnv(e); await dropFrom("active.json", e.id);
    res.json({ envelope: forSigner(e, r) });
  });

  return { sweep };
}
