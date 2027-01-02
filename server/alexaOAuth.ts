// Alexa account linking (the owner, Jan 2, 2027: an Alexa skill for Arise To Do). Amazon's Alexa app sends people to
// GET /oauth/alexa/authorize; they sign in (a code approved in the app at arisetodo.com/tv, like the Apple TV and the
// Kindle, or email and password), pick LifeHub or FamilyHub, and are sent back to Amazon with a one-time code. Amazon
// trades that code at POST /oauth/alexa/token for an access token (1 hour) and a refresh token (rotated on every use).
// The skill (server/alexaSkill.ts) finds the person from the access token.
//
// Everything is kept in the settings store (the same key-value store the Kindle Connect devices use), by the SHA-256 of
// each code and token, never the code or token itself. Pages are plain server-made HTML with a strict CSP.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Express } from "express";

export type OAuthStore = { get(key: string): Promise<string>; set(key: string, value: string): Promise<void> };
export type AlexaHub = "life" | "family";
export type AlexaOAuthDeps = {
  store: OAuthStore;
  /** The website's own sign-in (/api/login), with its limits on wrong passwords. */
  signIn(req: any, username: string, password: string): Promise<{ status: number; body: any }>;
  session(token: string): Promise<{ user: any } | null>;
  endSession(token: string): Promise<unknown>;
  /** The Apple TV's code sign-in (server/tvLink.ts). */
  link: { start(app: string): { code: string; poll: string } | null; poll(secret: string): { status: "expired" | "waiting" } | { status: "done"; token: string } };
  clientId: string;
  clientSecret: string;
  /** More allowed redirect addresses (ALEXA_REDIRECT_URIS, comma separated), on top of Amazon's own. */
  extraRedirects?: string[];
  now?: () => number;
};

export const ACCESS_SECONDS = 3600;
const REQUEST_MS = 15 * 60_000, CODE_MS = 5 * 60_000, REFRESH_MS = 365 * 24 * 3600_000;
/** Amazon's account-linking redirect hosts (the Alexa app shows the exact addresses in the skill's Account Linking page). */
const AMAZON_REDIRECT = /^https:\/\/(pitangui\.amazon\.com|layla\.amazon\.com|alexa\.amazon\.co\.jp)\/api\/skill\/link\/[A-Z0-9]{8,20}$/;

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("base64url");
const same = (a: string, b: string) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return a.length > 0 && b.length > 0 && timingSafeEqual(x, y); };
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function redirectAllowed(uri: string, extra: string[] = []): boolean {
  if (typeof uri !== "string" || uri.length > 500) return false;
  return AMAZON_REDIRECT.test(uri) || extra.some((e) => e && e === uri);
}

/** The client's id and secret, from HTTP Basic or the form body (RFC 6749 2.3.1). */
export function clientFrom(req: any): { id: string; secret: string } {
  const h = String(req.headers?.authorization || "");
  if (/^Basic /i.test(h)) {
    try {
      const raw = Buffer.from(h.slice(6).trim(), "base64").toString("utf8"), i = raw.indexOf(":");
      if (i > 0) return { id: decodeURIComponent(raw.slice(0, i)), secret: decodeURIComponent(raw.slice(i + 1)) };
    } catch { /* fall through */ }
  }
  return { id: String(req.body?.client_id || ""), secret: String(req.body?.client_secret || "") };
}

type Pending = { redirect: string; state: string; exp: number; poll?: string; code?: string; userId?: number; name?: string; csrf: string };
type Grant = { userId: number; hub: AlexaHub; exp: number };

export function alexaOAuth(deps: AlexaOAuthDeps) {
  const now = deps.now ?? Date.now;
  const K = { req: (id: string) => `alexa_req:${sha(id)}`, code: (c: string) => `alexa_code:${sha(c)}`, at: (t: string) => `alexa_at:${sha(t)}`, rt: (t: string) => `alexa_rt:${sha(t)}`, user: (u: number) => `alexa_user:${u}` };
  const read = async <T>(key: string): Promise<T | null> => { try { const s = await deps.store.get(key); return s ? (JSON.parse(s) as T) : null; } catch { return null; } };
  const write = (key: string, v: unknown) => deps.store.set(key, v === null ? "" : JSON.stringify(v));
  const listOf = async (userId: number) => ((await read<{ at: string[]; rt: string[] }>(K.user(userId))) || { at: [], rt: [] });

  async function issue(userId: number, hub: AlexaHub) {
    const at = token(), rt = token(), t = now();
    await write(K.at(at), { userId, hub, exp: t + ACCESS_SECONDS * 1000 } satisfies Grant);
    await write(K.rt(rt), { userId, hub, exp: t + REFRESH_MS } satisfies Grant);
    const l = await listOf(userId);
    await write(K.user(userId), { at: [sha(at), ...l.at].slice(0, 40), rt: [sha(rt), ...l.rt].slice(0, 20) });
    return { access_token: at, refresh_token: rt, token_type: "bearer", expires_in: ACCESS_SECONDS };
  }

  /** The person and hub an access token belongs to, or null (unknown, expired or taken away). */
  async function resolve(accessToken: string): Promise<{ userId: number; hub: AlexaHub } | null> {
    if (!accessToken || accessToken.length > 200) return null;
    const g = await read<Grant>(K.at(accessToken));
    return g && g.exp > now() && Number.isInteger(g.userId) ? { userId: g.userId, hub: g.hub === "family" ? "family" : "life" } : null;
  }

  /** Takes away every Alexa token this person has (they'll need to link again in the Alexa app). */
  async function revoke(userId: number): Promise<void> {
    const l = await listOf(userId);
    for (const h of l.at) await deps.store.set(`alexa_at:${h}`, "");
    for (const h of l.rt) await deps.store.set(`alexa_rt:${h}`, "");
    await write(K.user(userId), { at: [], rt: [] });
  }

  async function linked(userId: number): Promise<boolean> {
    const l = await listOf(userId);
    for (const h of l.rt) { const s = await deps.store.get(`alexa_rt:${h}`).catch(() => ""); if (s) return true; }
    return false;
  }

  /* ---------------- the token endpoint ---------------- */
  async function tokenAnswer(req: any): Promise<{ status: number; body: any }> {
    const c = clientFrom(req);
    if (!deps.clientId || !deps.clientSecret || !same(c.id, deps.clientId) || !same(c.secret, deps.clientSecret)) return { status: 401, body: { error: "invalid_client" } };
    const grant = String(req.body?.grant_type || "");
    if (grant === "authorization_code") {
      const code = String(req.body?.code || "");
      const g = code ? await read<Grant & { redirect: string }>(K.code(code)) : null;
      if (code) await write(K.code(code), null); // one use, even when it's wrong
      if (!g || g.exp <= now()) return { status: 400, body: { error: "invalid_grant" } };
      const redirect = String(req.body?.redirect_uri || "");
      if (redirect && redirect !== g.redirect) return { status: 400, body: { error: "invalid_grant" } };
      return { status: 200, body: await issue(g.userId, g.hub) };
    }
    if (grant === "refresh_token") {
      const rt = String(req.body?.refresh_token || "");
      const g = rt ? await read<Grant>(K.rt(rt)) : null;
      if (!g || g.exp <= now()) return { status: 400, body: { error: "invalid_grant" } };
      await write(K.rt(rt), null); // rotated: the old one stops working
      const l = await listOf(g.userId);
      await write(K.user(g.userId), { at: l.at, rt: l.rt.filter((h) => h !== sha(rt)) });
      return { status: 200, body: await issue(g.userId, g.hub) };
    }
    return { status: 400, body: { error: "unsupported_grant_type" } };
  }

  /* ---------------- the sign-in pages ---------------- */
  const page = (title: string, body: string, refresh = 0) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ""}<title>${esc(title)} - Arise To Do</title><style>
body{margin:0;background:#f5f5f7;color:#111;font:17px/1.4 -apple-system,system-ui,Helvetica,Arial,sans-serif}
main{max-width:420px;margin:0 auto;padding:28px 18px}
h1{font-size:26px;margin:0 0 6px}p{margin:8px 0;color:#444}
.card{background:#fff;border-radius:18px;padding:18px;margin:14px 0;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.code{font:700 34px/1 ui-monospace,Menlo,monospace;letter-spacing:.18em;text-align:center;margin:14px 0}
label{display:block;font-weight:600;margin:10px 0 4px}input[type=text],input[type=password]{width:100%;box-sizing:border-box;font-size:17px;padding:12px;border:1px solid #ccc;border-radius:12px}
button{width:100%;font:600 17px/1 inherit;padding:14px;border-radius:14px;border:0;background:#111;color:#fff;margin-top:12px}
button.no{background:#e5e5ea;color:#111}.hub{display:block;border:1px solid #ddd;border-radius:14px;padding:12px;margin:8px 0}
.err{color:#b00020;font-weight:600}.sm{font-size:14px;color:#666}
</style></head><body><main>${body}</main></body></html>`;
  const send = (res: any, status: number, html: string) => {
    res.status(status).set({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store, private", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://pitangui.amazon.com https://layla.amazon.com https://alexa.amazon.co.jp; base-uri 'none'; frame-ancestors 'none'" }).send(html);
  };
  const back = (p: Pending, q: Record<string, string>) => `${p.redirect}${p.redirect.includes("?") ? "&" : "?"}${new URLSearchParams({ ...q, state: p.state }).toString()}`;

  function signInPage(rid: string, p: Pending, error = ""): string {
    return page("Link Alexa", `<h1>Link Alexa</h1><p>Sign in to let Alexa use your Arise To Do.</p>${error ? `<p class="err">${esc(error)}</p>` : ""}
<div class="card"><b>Easiest: with your phone</b><p>On your phone, open <b>arisetodo.com/tv</b> (or Arise To Do), sign in, and type this code:</p><div class="code">${esc(p.code || "")}</div>
<form method="get" action="/oauth/alexa/authorize/wait"><input type="hidden" name="r" value="${esc(rid)}"><button>I typed it</button></form><p class="sm">This page also checks by itself every few seconds.</p></div>
<div class="card"><form method="post" action="/oauth/alexa/authorize/signin"><input type="hidden" name="r" value="${esc(rid)}">
<label for="u">Email or username</label><input id="u" type="text" name="username" autocomplete="username" autocapitalize="off">
<label for="p">Password</label><input id="p" type="password" name="password" autocomplete="current-password"><button>Sign in</button></form></div>
<form method="post" action="/oauth/alexa/authorize/deny"><input type="hidden" name="r" value="${esc(rid)}"><button class="no">Cancel</button></form>`);
  }
  function consentPage(rid: string, p: Pending): string {
    return page("Allow Alexa", `<h1>Let Alexa use your Arise To Do?</h1><p>Signed in as <b>${esc(p.name || "you")}</b>. Alexa will be able to read and add to your lists, tell you what's next, log water and potty trips, start Kindle timers, announce on your Kindle and press your Home buttons.</p>
<form method="post" action="/oauth/alexa/authorize/allow"><input type="hidden" name="r" value="${esc(rid)}"><input type="hidden" name="csrf" value="${esc(p.csrf)}">
<div class="card"><b>Which hub should Alexa use?</b><label class="hub"><input type="radio" name="hub" value="family" checked> FamilyHub: the family's shared lists</label><label class="hub"><input type="radio" name="hub" value="life"> LifeHub: just yours</label></div>
<button>Allow</button></form><form method="post" action="/oauth/alexa/authorize/deny"><input type="hidden" name="r" value="${esc(rid)}"><button class="no">Don't allow</button></form>
<p class="sm">You can take this away any time in the Alexa app (Disable skill) or in Arise To Do.</p>`);
  }

  function register(app: Express, auth: any): void {
    app.get("/oauth/alexa/authorize", async (req: any, res) => {
      const q = req.query || {};
      const redirect = String(q.redirect_uri || ""), state = String(q.state || "").slice(0, 500);
      if (!deps.clientId || !same(String(q.client_id || ""), deps.clientId) || !redirectAllowed(redirect, deps.extraRedirects)) return send(res, 400, page("Can't link", "<h1>This link isn't right</h1><p>Start again from the Alexa app.</p>"));
      const p: Pending = { redirect, state, exp: now() + REQUEST_MS, csrf: token() };
      if (String(q.response_type || "") !== "code") return res.redirect(302, back(p, { error: "unsupported_response_type" }));
      const made = deps.link.start("alexa");
      if (made) { p.poll = made.poll; p.code = made.code; }
      const rid = token();
      await write(K.req(rid), p);
      send(res, 200, signInPage(rid, p));
    });
    const pendingOf = async (rid: unknown): Promise<Pending | null> => {
      const id = typeof rid === "string" ? rid : "";
      const p = id && id.length < 100 ? await read<Pending>(K.req(id)) : null;
      return p && p.exp > now() ? p : null;
    };
    const expired = (res: any) => send(res, 400, page("Start again", "<h1>That took too long</h1><p>Start again from the Alexa app.</p>"));
    const signedIn = async (rid: string, p: Pending, user: any, res: any) => {
      const next = { ...p, userId: Number(user.id), name: String(user.displayName || user.username || "").split(" ")[0].slice(0, 40), poll: undefined, code: undefined };
      await write(K.req(rid), next);
      send(res, 200, consentPage(rid, next));
    };
    app.get("/oauth/alexa/authorize/wait", async (req: any, res) => {
      const rid = String(req.query?.r || ""), p = await pendingOf(rid);
      if (!p) return expired(res);
      if (p.userId) return send(res, 200, consentPage(rid, p));
      const a = p.poll ? deps.link.poll(p.poll) : { status: "expired" as const };
      if (a.status === "done") {
        const s = await deps.session(a.token).catch(() => null);
        void Promise.resolve(deps.endSession(a.token)).catch(() => {}); // only who it is was needed
        if (s?.user) return signedIn(rid, p, s.user, res);
      }
      if (a.status === "expired") {
        const made = deps.link.start("alexa");
        const next = { ...p, poll: made?.poll, code: made?.code };
        await write(K.req(rid), next);
        return send(res, 200, signInPage(rid, next, "That code ran out. Here's a new one."));
      }
      res.setHeader("Refresh", `4; url=/oauth/alexa/authorize/wait?r=${encodeURIComponent(rid)}`);
      send(res, 200, page("Waiting", `<h1>Waiting for your phone</h1><p>Type this code at <b>arisetodo.com/tv</b>:</p><div class="code">${esc(p.code || "")}</div><p class="sm">This page moves on by itself once it's approved.</p>`, 4));
    });
    app.post("/oauth/alexa/authorize/signin", async (req: any, res) => {
      const rid = String(req.body?.r || ""), p = await pendingOf(rid);
      if (!p) return expired(res);
      const u = String(req.body?.username || "").trim().slice(0, 200), pw = String(req.body?.password || "").slice(0, 500);
      if (!u || !pw) return send(res, 200, signInPage(rid, p, "Type your email or username and your password."));
      const out = await deps.signIn(req, u, pw).catch(() => ({ status: 500, body: {} as any }));
      const tok = out.body?.token;
      if (out.status !== 200 || !tok || !out.body?.user) return send(res, 200, signInPage(rid, p, out.body?.message || "That didn't work. Check your email or username and password."));
      void Promise.resolve(deps.endSession(tok)).catch(() => {});
      return signedIn(rid, p, out.body.user, res);
    });
    app.post("/oauth/alexa/authorize/allow", async (req: any, res) => {
      const rid = String(req.body?.r || ""), p = await pendingOf(rid);
      if (!p || !p.userId) return expired(res);
      if (!same(String(req.body?.csrf || ""), p.csrf)) return expired(res);
      const hub: AlexaHub = req.body?.hub === "life" ? "life" : "family";
      const code = token();
      await write(K.code(code), { userId: p.userId, hub, exp: now() + CODE_MS, redirect: p.redirect });
      await write(K.req(rid), null);
      res.redirect(302, back(p, { code }));
    });
    app.post("/oauth/alexa/authorize/deny", async (req: any, res) => {
      const rid = String(req.body?.r || ""), p = await pendingOf(rid);
      if (!p) return expired(res);
      await write(K.req(rid), null);
      res.redirect(302, back(p, { error: "access_denied" }));
    });
    app.post("/oauth/alexa/token", async (req: any, res) => {
      const out = await tokenAnswer(req);
      res.status(out.status).set({ "Cache-Control": "no-store", Pragma: "no-cache" }).json(out.body);
    });
    // In the app: is Alexa linked, and take it away.
    app.get("/api/alexa/link", auth, async (req: any, res) => res.json({ linked: await linked(Number((req.realUser || req.user)?.id)) }));
    app.post("/api/alexa/revoke", auth, async (req: any, res) => { await revoke(Number((req.realUser || req.user)?.id)); res.json({ ok: true }); });
  }

  return { register, resolve, revoke, linked, tokenAnswer, issue };
}
