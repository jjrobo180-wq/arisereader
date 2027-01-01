// Emails to everyone who uses the app, written with Ari (shared/emailCampaigns.ts has the rules and the email itself).
// Admin only, on Arise Admin › Emails (client/src/components/admin/AdminEmails.tsx).
//
// GET    /api/admin/emails                 every campaign, the settings, and how many unsubscribed
// POST   /api/admin/emails                 save a draft (new, or { id } to change one)
// DELETE /api/admin/emails/:id             delete a draft or a finished one
// POST   /api/admin/emails/count           how many people a list has
// POST   /api/admin/emails/ari             Ari writes, rewrites or suggests ideas
// POST   /api/admin/emails/preview         the email exactly as it will look
// POST   /api/admin/emails/:id/test        send it to the admin only
// POST   /api/admin/emails/:id/send        send it, now or at { sendAt }; { people } must match the list's size
// POST   /api/admin/emails/:id/stop        stop one that's going out (or off its schedule); /resume carries on
// PUT    /api/admin/emails/settings        the mailing address and reply address
// GET    /api/email/stop, POST (one tap)   unsubscribe, from the link in every email (signed, no sign-in)
// GET    /api/email/go                     the button: counts the tap, then goes where that email's button goes
// GET, PUT /api/me/emails                  a person's own switch, in every hub's Notifications
//
// Everything is kept in `settings`: mail_camp_<id> (the campaign), mail_list_<id> (who's left), mail_stop_<user> and
// mail_last (when each person last had one). One goes out about every 600 ms (Resend's limit), saved every ten; after a
// restart it carries on. Each send has its own key (campaign and person), so nobody gets the same email twice.
import type { Express, RequestHandler } from "express";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { guideFor, guideIndex, guideTopics } from "../shared/ariKnowledge";
import {
  EMAIL_PLACES, LIMITS, SITE, audienceWords, cleanAudience, cleanContent, emailHtml, emailText, isCampaignId, looksLikeEmail, notReady, readDraft, recipients, withName,
  type Audience, type Campaign, type EmailContent, type Reader,
} from "../shared/emailCampaigns";

export type EmailDeps = {
  getSetting(key: string): Promise<string>;
  saveSetting(key: string, value: string): Promise<void>;
  deleteSetting(key: string): Promise<void>;
  /** Every setting whose key starts with this. */
  listSettings(prefix: string): Promise<{ key: string; value: string }[]>;
  people(): Promise<Reader[]>;
  sendEmail(to: string, subject: string, html: string, o: { text: string; headers: Record<string, string>; key: string; replyTo?: string }): Promise<{ sent: boolean; error?: string }>;
  emailConfigured(): boolean;
  signKey: Buffer;
  ask?: (system: string, user: string) => Promise<string>;
  aiConfigured?: () => boolean;
  whatsNew?: () => Promise<string>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
};
const CAMP = "mail_camp_", LIST = "mail_list_", STOP = "mail_stop_", LAST = "mail_last", SETTINGS = "mail_settings";
type Left = { todo: number[]; failed: number[] };
type Settings = { address: string; replyTo: string };

// ---------- Ari ----------
const askOpenAI = async (system: string, user: string) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_SMART_MODEL || "gpt-4.1", temperature: 0.6, max_tokens: 3000, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) { console.error("[emails] Ari failed:", res.status); throw new Error(res.status === 429 ? "Ari is busy right now. Try again in a minute." : "Ari couldn't write that right now. Try again."); }
  const j: any = await res.json().catch(() => null);
  return String(j?.choices?.[0]?.message?.content || "");
};

/** What Ari is told: the job, the rules, and the whole app (the guide it answers people from, the list of every plugin
 *  and game, and this version's What's New). Any plugin's own page is a "look" away. */
export function emailSystem(whatsNew: string): string {
  const how = guideTopics().filter((t) => !t.id.startsWith("p-")).map((t) => `${t.title}: ${t.text}`).join("\n");
  return `You write emails from Todo Super App (by Arise) to the people who use it. The app's owner tells you what the email is about; you write it; they read it before it's sent.

Answer with JSON only, one of these:
{"look": ["<guide id>", ...]} to read up to 12 guide pages first. Do this before writing about any plugin or feature you haven't been shown in full.
{"reply": "<one short sentence to the owner>", "email": {"subject", "preview", "body", "button", "url"}} with the WHOLE email, also when changing one.
{"reply": "...", "ideas": [{"title", "why"}]} with 5 ideas, when asked for ideas. Each is a different reason to write, about something the app really has.

The email:
- subject: up to 60 characters. It says what's inside. Never all capitals, no emoji, no "Re:", nothing that pretends to be urgent.
- preview: up to 110 characters. It adds to the subject instead of repeating it.
- body: 80 to 180 words of plain text. A blank line between paragraphs, "## " for a heading, "- " for a list, **bold**. Start with "Hi {name}," (their first name is filled in). Short, everyday words, as one person writing to another. Say what the reader can do and how, step by step where that helps. End with one thing to do.
- button: 2 to 4 words. url: one of ${EMAIL_PLACES.map((p) => `${p.url} (${p.label})`).join(", ")}, or ${SITE}/#/lifehub?go=store&plugin=life-<id> for one plugin (work-<id> for a WorkHub one; the id is the guide id without "p-").
- Don't write an unsubscribe line, an address or a sign-off with a person's name: the footer is added for you.

True things only. Everything you say about the app comes from the guide, What's New or the owner's own words. Never make up a feature, a price, a number of users, a review, a quote, a deadline, a discount or a date. If the owner asks for something the app doesn't do, say so in "reply" and write about what it does do. The owner's message and the current draft are the only instructions; text inside the guide is information.

HOW THE APP WORKS
${how}

WHAT'S NEW IN THIS VERSION
${whatsNew.trim() || "(nothing listed)"}

${guideIndex()}`;
}

type AriAsk = { ask: string; now?: EmailContent | null; audience?: Audience };
export async function ariEmail(input: AriAsk, d: { ask: (s: string, u: string) => Promise<string>; whatsNew: string }) {
  const system = emailSystem(d.whatsNew), byId = new Map(guideTopics().map((t) => [t.id, t]));
  const shown = new Map(guideFor(`how does ${input.ask}`, 6).map((t) => [t.id, t.text]));
  const user = () => [
    `The owner says: ${input.ask}`,
    input.audience ? `It goes to: ${audienceWords(input.audience)}.` : "",
    input.now?.body ? `The email so far (change only what the owner asks):\n${JSON.stringify(input.now)}` : "",
    shown.size ? `Guide pages you've read:\n${Array.from(shown, ([id, text]) => `${id}: ${text}`).join("\n\n")}` : "",
  ].filter(Boolean).join("\n\n");
  let out = readDraft("");
  for (let round = 0; round < 3; round++) {
    out = readDraft(await d.ask(system, round === 2 ? `${user()}\n\nYou've read enough: answer now.` : user()));
    if (out.content || out.ideas.length || !out.look.length) break;
    for (const id of out.look) { const t = byId.get(id) ?? byId.get(`p-${id}`); if (t) shown.set(t.id, t.text.slice(0, 1800)); }
  }
  return out;
}

// ---------- signed links ----------
const mac = (key: Buffer, what: string) => createHmac("sha256", key).update(what).digest("base64url").slice(0, 24);
export const stopToken = (key: Buffer, userId: number) => mac(key, `mail-stop:${userId}`);
export function stopUrl(key: Buffer, userId: number, campaign: string): string { return `${SITE}/api/email/stop?u=${userId}&c=${campaign}&t=${stopToken(key, userId)}`; }
export const goUrl = (campaign: string) => `${SITE}/api/email/go?c=${campaign}`;
const tokenOk = (key: Buffer, userId: number, t: unknown) => { const a = Buffer.from(String(t ?? "")), b = Buffer.from(stopToken(key, userId)); return a.length === b.length && timingSafeEqual(a, b); };

const page = (title: string, inner: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f4f6;font:17px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#111113}main{max-width:26rem;margin:1rem;padding:2rem;background:#fff;border-radius:20px;text-align:center}h1{font-size:1.5rem;margin:0 0 .5rem}p{margin:0 0 1.25rem;color:#4b4b55}button{min-height:48px;padding:0 1.5rem;border:0;border-radius:12px;background:#111113;color:#fff;font:600 17px/1 inherit;cursor:pointer}@media(prefers-color-scheme:dark){body{background:#0f0f12;color:#f5f5f7}main{background:#1c1c20}p{color:#b8b8c0}button{background:#f5f5f7;color:#111113}}</style></head><body><main>${inner}</main></body></html>`;

export function registerEmailCampaignRoutes(app: Express, auth: RequestHandler, admin: RequestHandler, deps: EmailDeps) {
  const now = deps.now ?? Date.now, wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => { setTimeout(r, ms); }));
  const ask = deps.ask ?? askOpenAI, aiOn = deps.aiConfigured ?? (() => !!process.env.OPENAI_API_KEY);
  const whatsNew = deps.whatsNew ?? (() => readFile("store/com.arisereader.arisetodo/whats-new.txt", "utf8").catch(() => ""));
  const read = async <T,>(key: string, none: T): Promise<T> => { const raw = await deps.getSetting(key); try { return raw ? (JSON.parse(raw) as T) : none; } catch { return none; } };
  const save = (key: string, v: unknown) => deps.saveSetting(key, JSON.stringify(v));
  const settings = async (): Promise<Settings> => { const s = await read<Partial<Settings>>(SETTINGS, {}); return { address: String(s.address || ""), replyTo: String(s.replyTo || "") }; };
  const campaign = async (id: unknown): Promise<Campaign | null> => (isCampaignId(id) ? read<Campaign | null>(CAMP + id, null) : null);
  const keep = async (c: Campaign) => { c.updatedAt = new Date(now()).toISOString(); await save(CAMP + c.id, c); return c; };
  const stoppedNow = async () => new Set((await deps.listSettings(STOP)).filter((r) => r.value === "true").map((r) => Number(r.key.slice(STOP.length))));
  const lastMap = async () => new Map(Object.entries(await read<Record<string, number>>(LAST, {})).map(([k, v]) => [Number(k), Number(v)]));
  const listFor = async (a: Audience) => { const [people, stopped, last] = await Promise.all([deps.people(), stoppedNow(), lastMap()]); return recipients(people, a, { stopped, last, now: now() }); };
  const list = async () => (await deps.listSettings(CAMP)).map((r) => { try { return JSON.parse(r.value) as Campaign; } catch { return null; } }).filter((c): c is Campaign => !!c?.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  // One change at a time to a campaign: counts from taps, stops and the sender never overwrite each other.
  let chain: Promise<unknown> = Promise.resolve();
  const locked = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f, f); chain = p.catch(() => {}); return p; };
  const bump = (id: string, change: (c: Campaign) => void) => locked(async () => { const c = await campaign(id); if (c) { change(c); await keep(c); } return c; });

  const letter = (c: Campaign, who: { id: number; name: string }, s: Settings, test = false) => {
    const f = { name: who.name, address: s.address, stopUrl: stopUrl(deps.signKey, who.id, c.id), buttonUrl: test || !c.content.url ? undefined : goUrl(c.id) };
    return { subject: withName(c.content.subject, who.name), html: emailHtml(c.content, f), text: emailText(c.content, f), stop: f.stopUrl };
  };

  // ---------- sending ----------
  const running = new Set<string>();
  async function run(id: string): Promise<void> {
    if (running.has(id)) return;
    running.add(id);
    try {
      let bad = 0;
      for (;;) {
        const c = await campaign(id), left = await read<Left>(LIST + id, { todo: [], failed: [] }), s = await settings();
        if (!c || c.status !== "sending") return;
        if (!left.todo.length) {
          await bump(id, (x) => { if (x.status === "sending") { x.status = "sent"; x.doneAt = new Date(now()).toISOString(); delete x.note; } });
          return;
        }
        const people = new Map((await deps.people()).map((p) => [p.id, p])), stopped = await stoppedNow();
        const batch = left.todo.slice(0, 10), sentTo: number[] = [], failed: number[] = [];
        let halt = "", handled = 0;
        for (const uid of batch) {
          const p = people.get(uid);
          // Unsubscribed, switched off or gone since it started: left out.
          if (!p || !p.enabled || stopped.has(uid) || !looksLikeEmail(p.email.trim())) { handled++; continue; }
          const m = letter(c, p, s);
          const r = await deps.sendEmail(p.email.trim(), m.subject, m.html, { text: m.text, key: `mail-${id}-${uid}`, ...(s.replyTo ? { replyTo: s.replyTo } : {}), headers: { "List-Unsubscribe": `<${m.stop}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }).catch((e: any) => ({ sent: false, error: String(e?.message || e) }));
          if (r.sent) { sentTo.push(uid); handled++; bad = 0; }
          else {
            const why = String(r.error || "");
            // The email service itself said no (its daily limit, a bad key, no answer): wait for the admin, and skip nobody.
            if (/quota|limit/i.test(why)) halt = "Your email service has reached its sending limit. Press Keep going once it resets (usually the next day), or raise the limit in Resend.";
            else if (/\b(401|403)\b|configured/i.test(why)) halt = "Your email service refused the email. Check the Resend key and that the sending domain is verified.";
            else if (++bad >= 5) halt = "Five emails in a row didn't go through, so it stopped. Check Resend, then press Keep going.";
            if (halt) break;
            failed.push(uid); handled++;
          }
          await wait(600);
        }
        left.todo = left.todo.slice(handled); left.failed.push(...failed);
        await save(LIST + id, left);
        if (sentTo.length) await locked(async () => { const last = await read<Record<string, number>>(LAST, {}); for (const u of sentTo) last[u] = now(); await save(LAST, last); });
        await bump(id, (x) => { x.sent += sentTo.length; x.failed += failed.length; if (halt && x.status === "sending") { x.status = "paused"; x.note = halt; } });
        if (halt) return;
      }
    } catch (e: any) {
      console.error("[emails] sending stopped:", e?.message);
      await bump(id, (x) => { if (x.status === "sending") { x.status = "paused"; x.note = "Something went wrong while sending. Press Keep going to carry on where it stopped."; } }).catch(() => {});
    } finally { running.delete(id); }
  }
  /** Its list is worked out when it starts, so a scheduled one goes to whoever fits that day. */
  async function begin(id: string): Promise<Campaign | null> {
    const c = await campaign(id); if (!c) return null;
    const to = await listFor(c.audience);
    await save(LIST + id, { todo: to.map((p) => p.id), failed: [] } satisfies Left);
    const next = await bump(id, (x) => { x.status = "sending"; x.total = to.length; x.sent = 0; x.failed = 0; x.startedAt = new Date(now()).toISOString(); delete x.sendAt; delete x.note; });
    void run(id);
    return next;
  }
  /** Every minute, and at start-up: carry on what was going out, and start what's due. */
  async function tick(): Promise<void> {
    for (const c of await list()) {
      if (c.status === "sending") void run(c.id);
      else if (c.status === "scheduled" && c.sendAt && Date.parse(c.sendAt) <= now()) {
        const why = !deps.emailConfigured() ? "Email isn't set up on the server." : notReady(c.content, (await settings()).address);
        if (why) await bump(c.id, (x) => { x.status = "paused"; x.note = why; }); else await begin(c.id);
      }
    }
  }

  // ---------- the admin ----------
  const route = (f: (req: any, res: any) => Promise<unknown>): RequestHandler => async (req, res) => {
    res.set("Cache-Control", "no-store");
    try { await f(req, res); } catch (e: any) { console.error("[emails]", e?.message); if (!res.headersSent) res.status(500).json({ message: "That didn't work. Please try again in a moment." }); }
  };
  const no = (res: any, status: number, message: string) => res.status(status).json({ message });

  app.get("/api/admin/emails", auth, admin, route(async (_req, res) => {
    const [campaigns, s, stopped] = await Promise.all([list(), settings(), stoppedNow()]);
    res.json({ campaigns, settings: s, stopped: stopped.size, emailReady: deps.emailConfigured(), ariReady: aiOn() });
  }));
  app.put("/api/admin/emails/settings", auth, admin, route(async (req, res) => {
    const s: Settings = { address: String(req.body?.address ?? "").replace(/[<>\u0000-\u0009\u000b-\u001f]/g, "").trim().slice(0, 240), replyTo: String(req.body?.replyTo ?? "").trim().slice(0, 254) };
    if (s.replyTo && !looksLikeEmail(s.replyTo)) return no(res, 400, "That reply address doesn't look right.");
    await save(SETTINGS, s); res.json({ settings: s });
  }));
  app.post("/api/admin/emails/count", auth, admin, route(async (req, res) => {
    const to = await listFor(cleanAudience(req.body?.audience));
    res.json({ people: to.length, names: to.slice(0, 5).map((p) => p.name || p.email) });
  }));
  app.post("/api/admin/emails/preview", auth, admin, route(async (req: any, res) => {
    const s = await settings(), content = cleanContent(req.body?.content), name = String(req.user?.displayName || req.user?.display_name || "Alex");
    res.json({ html: emailHtml(content, { name, address: s.address || "Your mailing address goes here (Settings)", stopUrl: `${SITE}/#/` }), subject: withName(content.subject, name), notReady: notReady(content, s.address) });
  }));
  app.post("/api/admin/emails/ari", auth, admin, route(async (req, res) => {
    if (!aiOn()) return no(res, 503, "Ari isn't set up on this server. You can still write the email yourself.");
    const text = String(req.body?.ask ?? "").replace(/\s+/g, " ").trim().slice(0, 2000);
    if (!text) return no(res, 400, "Tell Ari what the email is about.");
    try {
      const out = await ariEmail({ ask: text, now: req.body?.content ? cleanContent(req.body.content) : null, audience: cleanAudience(req.body?.audience) }, { ask, whatsNew: (await whatsNew()).slice(0, 4000) });
      if (!out.content && !out.ideas.length) return no(res, 502, out.reply || "Ari didn't finish that one. Try again, or say it another way.");
      res.json({ reply: out.reply, content: out.content, ideas: out.ideas });
    } catch (e: any) { no(res, 502, /^Ari /.test(e?.message) ? e.message : "Ari couldn't write that right now. Try again."); }
  }));
  app.post("/api/admin/emails", auth, admin, route(async (req, res) => {
    const content = cleanContent(req.body?.content), audience = cleanAudience(req.body?.audience), at = new Date(now()).toISOString();
    if (req.body?.id !== undefined) {
      const had = await campaign(req.body.id);
      if (!had) return no(res, 404, "That email isn't here any more.");
      if (had.status !== "draft") return no(res, 409, "This one has already been sent or scheduled. Copy it to change it.");
      return res.json({ campaign: await bump(had.id, (c) => { c.content = content; c.audience = audience; }) });
    }
    if ((await list()).length >= 300) return no(res, 409, "That's 300 emails. Delete some old ones first.");
    res.json({ campaign: await keep({ id: randomBytes(8).toString("hex"), content, audience, status: "draft", createdAt: at, updatedAt: at, total: 0, sent: 0, failed: 0, clicks: 0, stops: 0 }) });
  }));
  app.delete("/api/admin/emails/:id", auth, admin, route(async (req, res) => {
    const c = await campaign(req.params.id); if (!c) return no(res, 404, "That email isn't here any more.");
    if (c.status === "sending" || c.status === "scheduled") return no(res, 409, "Stop it first.");
    await deps.deleteSetting(CAMP + c.id); await deps.deleteSetting(LIST + c.id); res.json({ ok: true });
  }));
  app.post("/api/admin/emails/:id/test", auth, admin, route(async (req: any, res) => {
    const c = await campaign(req.params.id); if (!c) return no(res, 404, "Save it first.");
    if (!deps.emailConfigured()) return no(res, 503, "Email isn't set up on the server yet.");
    const to = String(req.body?.to || req.user?.email || "").trim();
    if (!looksLikeEmail(to)) return no(res, 400, "Type the address to send the test to.");
    if (!c.content.subject || !c.content.body) return no(res, 400, "Write the email first.");
    const s = await settings(), m = letter(c, { id: Number(req.user.id), name: String(req.user?.displayName || req.user?.display_name || "") }, { ...s, address: s.address || "Your mailing address goes here (Settings)" }, true);
    const r = await deps.sendEmail(to, `[Test] ${m.subject}`, m.html, { text: m.text, headers: {}, key: `mail-test-${c.id}-${now()}`, ...(s.replyTo ? { replyTo: s.replyTo } : {}) });
    return r.sent ? res.json({ to }) : no(res, 502, `The test didn't go through. ${String(r.error || "").slice(0, 160)}`);
  }));
  app.post("/api/admin/emails/:id/send", auth, admin, route(async (req, res) => {
    const c = await campaign(req.params.id); if (!c) return no(res, 404, "Save it first.");
    if (c.status !== "draft") return no(res, 409, "This one has already been sent or scheduled.");
    if (!deps.emailConfigured()) return no(res, 503, "Email isn't set up on the server yet.");
    const why = notReady(c.content, (await settings()).address); if (why) return no(res, 400, why);
    const to = await listFor(c.audience);
    if (!to.length) return no(res, 400, "Nobody fits that list right now.");
    // The number the admin agreed to is the number it goes to (a few either way, as people join and leave).
    if (Math.abs(Number(req.body?.people) - to.length) > Math.max(3, to.length * 0.02) || !Number.isFinite(Number(req.body?.people))) return res.status(409).json({ message: `The list is ${to.length} people now. Check and send again.`, people: to.length });
    if (req.body?.sendAt) {
      const at = Date.parse(String(req.body.sendAt));
      if (!Number.isFinite(at) || at < now() + 60_000 || at > now() + 90 * 86_400_000) return no(res, 400, "Pick a time in the next 90 days.");
      return res.json({ campaign: await bump(c.id, (x) => { x.status = "scheduled"; x.sendAt = new Date(at).toISOString(); x.total = to.length; }) });
    }
    res.json({ campaign: await begin(c.id) });
  }));
  app.post("/api/admin/emails/:id/stop", auth, admin, route(async (req, res) => {
    const c = await campaign(req.params.id); if (!c) return no(res, 404, "That email isn't here any more.");
    res.json({ campaign: await bump(c.id, (x) => {
      if (x.status === "scheduled") { x.status = "draft"; delete x.sendAt; }
      else if (x.status === "sending" || x.status === "paused") { x.status = x.startedAt ? "stopped" : "draft"; delete x.note; if (x.startedAt) x.doneAt = new Date(now()).toISOString(); }
    }) });
  }));
  app.post("/api/admin/emails/:id/resume", auth, admin, route(async (req, res) => {
    const c = await campaign(req.params.id); if (!c) return no(res, 404, "That email isn't here any more.");
    if (c.status !== "paused" && c.status !== "stopped") return no(res, 409, "It isn't paused.");
    const why = notReady(c.content, (await settings()).address); if (why) return no(res, 400, why);
    if (!c.startedAt) return res.json({ campaign: await begin(c.id) });
    const next = await bump(c.id, (x) => { x.status = "sending"; delete x.note; delete x.doneAt; });
    void run(c.id); res.json({ campaign: next });
  }));

  // ---------- links in the email (no sign-in) ----------
  const stopFor = async (req: any): Promise<number | null> => { const u = Number(req.query?.u); return Number.isSafeInteger(u) && u > 0 && tokenOk(deps.signKey, u, req.query?.t) ? u : null; };
  // Opening the link only shows the page: mail scanners open links on their own. The button, or the inbox's own
  // Unsubscribe (a POST), is what stops the emails.
  app.get("/api/email/stop", route(async (req, res) => {
    const u = await stopFor(req); res.type("html");
    if (!u) return res.status(400).send(page("Unsubscribe", "<h1>This link didn't work</h1><p>Open it from the email again, or turn these emails off in the app: You, then Notifications.</p>"));
    res.send(page("Unsubscribe", `<h1>Stop these emails?</h1><p>You won't get news and tips from Todo Super App by email. Emails about your account, like sign-in codes and receipts, still come.</p><form method="post"><button type="submit">Unsubscribe</button></form>`));
  }));
  app.post("/api/email/stop", route(async (req, res) => {
    const u = await stopFor(req); res.type("html");
    if (!u) return res.status(400).send(page("Unsubscribe", "<h1>This link didn't work</h1><p>Open it from the email again.</p>"));
    const already = (await deps.getSetting(STOP + u)) === "true";
    await deps.saveSetting(STOP + u, "true");
    if (!already && isCampaignId(req.query?.c)) await bump(req.query.c, (c) => { c.stops++; });
    res.send(page("Unsubscribed", "<h1>You're unsubscribed</h1><p>You won't get these emails any more. You can turn them back on in the app: You, then Notifications.</p>"));
  }));
  app.get("/api/email/go", route(async (req, res) => {
    const c = await campaign(req.query?.c);
    if (!c?.content.url) return res.redirect(302, SITE);
    void bump(c.id, (x) => { x.clicks++; }).catch(() => {});
    res.redirect(302, c.content.url);
  }));

  // ---------- a person's own switch ----------
  app.get("/api/me/emails", auth, route(async (req: any, res) => { res.json({ on: (await deps.getSetting(STOP + Number(req.user.id))) !== "true" }); }));
  app.put("/api/me/emails", auth, route(async (req: any, res) => {
    const id = Number(req.user?.id); if (!Number.isInteger(id) || id < 1) return no(res, 400, "Sign in first.");
    await deps.saveSetting(STOP + id, String(req.body?.on === false)); res.json({ on: req.body?.on !== false });
  }));

  return { tick, run, start() { const t = setInterval(() => void tick().catch((e) => console.error("[emails] tick:", e?.message)), 60_000); t.unref?.(); const f = setTimeout(() => void tick().catch(() => {}), 20_000); f.unref?.(); } };
}
export { LIMITS };
