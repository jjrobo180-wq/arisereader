// Arise To Do in ChatGPT and Claude (Dec 18, 2026): a connector (an MCP server) people add to ChatGPT or Claude, so their
// own ChatGPT or Claude plan can read and change their Arise To Do. Nothing is charged to Arise's AI: the person's own
// AI does the talking. Anthropic doesn't let other apps use a Claude plan, and OpenAI's "Sign in with ChatGPT" is for
// approved partners, so this is the way in that both allow.
//
//   https://arisetodo.com/mcp                         the connector: MCP over HTTP (JSON-RPC 2.0, one POST per message)
//   /.well-known/oauth-protected-resource            where to sign in (RFC 9728)
//   /.well-known/oauth-authorization-server          the sign-in's endpoints (RFC 8414)
//   /oauth/register                                  ChatGPT and Claude register themselves (RFC 7591)
//   /oauth/authorize                                 the person signs in and says Allow (a page)
//   /oauth/token                                     the code (with PKCE, S256 only) becomes an Arise sign-in
//
// The access token is an ordinary Arise session (the sessions table), so signing out everywhere or archiving an
// account ends it too. Tools: today's view, the to-do list, add and check off to-dos, chores and groceries, in
// LifeHub, FamilyHub and WorkHub, through the same code the Apple TV uses (shared/tvActions.ts, server/tvLink.ts).
import type { Express, Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { applyLifeTv, applyWorkTv, type TvAction } from "../shared/tvActions";
import { tvSummary, tvWorkSummary } from "./tvLink";

export type Hub = "life" | "family" | "work";
type Copy = { workspace: any } | null;
type Change = { ok: true; message: string } | { ok: false; message: string };

export type McpDeps = {
  /** The signed-in account for a session token, or null. Throws when the database can't be reached. */
  userFor: (token: string) => Promise<{ id: number; name: string; archived?: boolean } | null>;
  createSession: (userId: number) => Promise<{ token: string }>;
  read: (hub: Hub, userId: number) => Promise<Copy>;
  change: (hub: Hub, userId: number, a: TvAction, day: string) => Promise<Change | null>;
  /** Registered clients, kept in the settings table. */
  getSetting: (key: string) => Promise<string>;
  setSetting: (key: string, value: string) => Promise<void>;
  now?: () => number;
};

export const MCP_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const CODE_MS = 5 * 60_000;
const SCOPE = "todo";

// ── Helpers ─────────────────────────────────────────────────────────────────────────

/** This site's address as the caller sees it (Render sits in front: x-forwarded-proto). */
export function baseUrl(req: Request): string {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() || (req.secure ? "https" : "http");
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "arisetodo.com").split(",")[0].trim();
  return `${proto === "http" && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "https" : proto}://${host}`;
}

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A redirect URI a client may register: https anywhere, or http on this computer (for testing). */
export function okRedirect(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length > 500) return false;
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    return u.protocol === "https:" || (u.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname));
  } catch { return false; }
}

type Client = { id: string; name: string; redirects: string[]; created: string };
const clientKey = (id: string) => `mcp_client:${id}`;
async function getClient(deps: McpDeps, id: unknown): Promise<Client | null> {
  if (typeof id !== "string" || !/^[a-z0-9_-]{8,64}$/i.test(id)) return null;
  try { const raw = await deps.getSetting(clientKey(id)); const c = raw ? JSON.parse(raw) : null; return c && Array.isArray(c.redirects) ? c : null; }
  catch { return null; }
}

// ── The tools ───────────────────────────────────────────────────────────────────────

const HUB = { type: "string", enum: ["life", "family", "work"], description: "Which hub: life (LifeHub, their own), family (FamilyHub, shared with their family) or work (WorkHub). Use life unless they name another." };
const TODAY = { type: "string", description: "The person's local date today, YYYY-MM-DD. Always send it: Arise can't see their clock." };

export const MCP_TOOLS = [
  { name: "get_today", title: "Today in Arise To Do", description: "What's on the person's plate: open to-dos due this week, the next 7 days of calendar events, today's chores, bills due soon and the grocery list. Use it first for 'what do I have today/this week'.",
    inputSchema: { type: "object", properties: { hub: HUB, today: TODAY }, required: ["today"] }, annotations: { readOnlyHint: true } },
  { name: "list_tasks", title: "To-do list", description: "Every to-do in a hub, with its id, due date and whether it's done. Use the id to check one off.",
    inputSchema: { type: "object", properties: { hub: HUB, include_done: { type: "boolean", description: "Include finished to-dos (default false)." } } }, annotations: { readOnlyHint: true } },
  { name: "add_task", title: "Add a to-do", description: "Adds a to-do to the person's list.",
    inputSchema: { type: "object", properties: { hub: HUB, title: { type: "string", description: "The to-do, as they'd write it." }, due: { type: "string", description: "Due date, YYYY-MM-DD (optional)." }, today: TODAY }, required: ["title"] } },
  { name: "complete_task", title: "Check off a to-do", description: "Checks off a to-do by its id (from list_tasks or get_today). Called on a finished one, it puts it back on the list.",
    inputSchema: { type: "object", properties: { hub: HUB, task_id: { type: "string" }, today: TODAY }, required: ["task_id"] } },
  { name: "check_chore", title: "Check off a chore", description: "Checks off one of today's chores (LifeHub or FamilyHub) by its id from get_today.",
    inputSchema: { type: "object", properties: { hub: { ...HUB, enum: ["life", "family"] }, chore_id: { type: "string" }, today: TODAY }, required: ["chore_id", "today"] } },
  { name: "check_grocery", title: "Check off a grocery", description: "Marks a grocery as bought (or back on the list when called again), by its id from get_today.",
    inputSchema: { type: "object", properties: { hub: { ...HUB, enum: ["life", "family"] }, item_id: { type: "string" }, today: TODAY }, required: ["item_id"] } },
] as const;

const text = (t: string, isError = false) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
const hubOf = (v: unknown): Hub => (v === "family" || v === "work" ? v : "life");
const HUB_NAME: Record<Hub, string> = { life: "LifeHub", family: "FamilyHub", work: "WorkHub" };
const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

function groceriesOf(ws: any) {
  const g = Array.isArray(ws?.family?.groceries) ? ws.family.groceries : [];
  return g.filter((x: any) => x && x.id && typeof x.name === "string").slice(0, 100).map((x: any) => ({ id: String(x.id), name: String(x.name).slice(0, 80), bought: !!x.checked }));
}

export async function callTool(deps: McpDeps, userId: number, name: string, args: Record<string, any>) {
  const hub = hubOf(args.hub);
  const day = isDay(args.today) ? args.today : utcDay(deps.now?.() ?? Date.now());
  const missing = () => text(hub === "family" ? "This person isn't in a FamilyHub yet." : hub === "work" ? "Their WorkHub isn't set up yet." : "Their LifeHub isn't set up yet. They can open Arise To Do once to start it.", true);
  const act = async (a: TvAction) => {
    const r = await deps.change(hub, userId, a, day);
    if (!r) return text(`Couldn't save to ${HUB_NAME[hub]} just now. Try again.`, true);
    return text(r.message, !r.ok);
  };
  switch (name) {
    case "get_today": {
      const row = await deps.read(hub, userId);
      if (!row?.workspace) return missing();
      const s: any = hub === "work" ? tvWorkSummary(row.workspace, day) : tvSummary(row.workspace, day);
      const out = { hub: HUB_NAME[hub], today: day, tasks: s.tasks?.map(({ id, title, due, time, list, who }: any) => ({ id, title, due, time, list, who })),
        events: s.events?.map(({ date, title, time, endTime, location, who }: any) => ({ date, title, time, endTime, location, who })),
        ...(hub === "work" ? { meetings: s.meetings } : { chores: s.chores?.map(({ id, title, who, done }: any) => ({ id, title, who, done })), bills: s.bills, groceries: groceriesOf(row.workspace).filter((g: any) => !g.bought) }) };
      return { ...text(JSON.stringify(out)), structuredContent: out };
    }
    case "list_tasks": {
      const row = await deps.read(hub, userId);
      if (!row?.workspace) return missing();
      const all = (Array.isArray(row.workspace.tasks) ? row.workspace.tasks : []).filter((t: any) => t && typeof t.title === "string" && !t.archived && (args.include_done || !t.done));
      const tasks = all.slice(0, 300).map((t: any) => ({ id: String(t.id), title: t.title.slice(0, 200), due: String(t.due ?? t.dueDate ?? ""), done: !!t.done }));
      const out = { hub: HUB_NAME[hub], count: tasks.length, tasks };
      return { ...text(JSON.stringify(out)), structuredContent: out };
    }
    case "add_task": {
      const title = typeof args.title === "string" ? args.title.trim().replace(/\s+/g, " ").slice(0, 300) : "";
      if (!title) return text("Give the to-do a title.", true);
      return act({ action: "add", title, due: isDay(args.due) ? args.due : "" });
    }
    case "complete_task": return typeof args.task_id === "string" && args.task_id ? act({ action: "toggle", id: args.task_id.slice(0, 120) }) : text("Which to-do? Send its task_id.", true);
    case "check_chore": return hub === "work" ? text("WorkHub has no chores.", true) : typeof args.chore_id === "string" && args.chore_id ? act({ action: "chore", id: args.chore_id.slice(0, 120) }) : text("Which chore? Send its chore_id.", true);
    case "check_grocery": return hub === "work" ? text("WorkHub has no grocery list.", true) : typeof args.item_id === "string" && args.item_id ? act({ action: "grocery", id: args.item_id.slice(0, 120) }) : text("Which item? Send its item_id.", true);
    default: return null;
  }
}

// ── JSON-RPC ───────────────────────────────────────────────────────────────────────

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const rpcError = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** One message to the connector. Null for a notification (nothing to answer). */
export async function handleRpc(deps: McpDeps, userId: number, msg: Rpc): Promise<Record<string, unknown> | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg?.id, -32600, "Invalid request");
  const notification = !("id" in msg) || msg.id === undefined;
  if (notification) return null;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion || "");
      return ok({ protocolVersion: MCP_PROTOCOLS.includes(asked) ? asked : MCP_PROTOCOLS[0], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "arise-to-do", title: "Arise To Do", version: "1.0.0" },
        instructions: "Arise To Do is the person's to-do list, calendar, chores and groceries, in LifeHub (theirs), FamilyHub (their family's) and WorkHub. Send today's date in their time zone with each call. Read before you change: get the id from get_today or list_tasks." });
    }
    case "ping": return ok({});
    case "tools/list": return ok({ tools: MCP_TOOLS });
    case "tools/call": {
      const name = String(msg.params?.name || ""), args = msg.params?.arguments && typeof msg.params.arguments === "object" ? msg.params.arguments : {};
      try {
        const r = await callTool(deps, userId, name, args);
        return r ? ok(r) : rpcError(msg.id, -32602, `No tool named ${name}`);
      } catch (e: any) {
        console.error("[mcp] tool", name, e?.message);
        return ok(text("Arise To Do couldn't be reached just now. Try again in a moment.", true));
      }
    }
    case "resources/list": return ok({ resources: [] });
    case "prompts/list": return ok({ prompts: [] });
    default: return rpcError(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

// ── Sign-in (OAuth 2.1) ─────────────────────────────────────────────────────────────

type Pending = { client: string; redirect: string; challenge: string; userId: number; until: number };

export function registerMcpRoutes(app: Express, deps: McpDeps) {
  const now = () => deps.now?.() ?? Date.now();
  const codes = new Map<string, Pending>();
  const sweep = () => { for (const [k, v] of codes) if (v.until < now()) codes.delete(k); };

  const metadata = (req: Request) => {
    const base = baseUrl(req);
    return { issuer: base, authorization_endpoint: `${base}/oauth/authorize`, token_endpoint: `${base}/oauth/token`, registration_endpoint: `${base}/oauth/register`,
      response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"], scopes_supported: [SCOPE], service_documentation: `${base}/connect-ai` };
  };
  const cors = (res: Response) => { res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id"); res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS"); };
  const resourceMeta = (req: Request) => ({ resource: `${baseUrl(req)}/mcp`, authorization_servers: [baseUrl(req)], scopes_supported: [SCOPE], bearer_methods_supported: ["header"], resource_name: "Arise To Do" });

  for (const path of ["/.well-known/oauth-authorization-server", "/.well-known/openid-configuration"]) app.get(path, (req, res) => { cors(res); res.json(metadata(req)); });
  for (const path of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) app.get(path, (req, res) => { cors(res); res.json(resourceMeta(req)); });
  for (const path of ["/mcp", "/oauth/token", "/oauth/register", "/.well-known/oauth-authorization-server", "/.well-known/openid-configuration", "/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) app.options(path, (_req, res) => { cors(res); res.sendStatus(204); });

  // ChatGPT and Claude register themselves: a name and where to send the person back.
  app.post("/oauth/register", async (req, res) => {
    cors(res);
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const redirects: string[] = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter(okRedirect).slice(0, 10) : [];
    if (!redirects.length) return res.status(400).json({ error: "invalid_redirect_uri", error_description: "redirect_uris must be https addresses." });
    const client: Client = { id: `c_${randomBytes(12).toString("base64url")}`, name: String(body.client_name || "An AI app").replace(/[^\p{L}\p{N} .,'()&-]/gu, "").slice(0, 60) || "An AI app", redirects, created: new Date(now()).toISOString() };
    try { await deps.setSetting(clientKey(client.id), JSON.stringify(client)); }
    catch { return res.status(503).json({ error: "temporarily_unavailable" }); }
    res.status(201).json({ client_id: client.id, client_name: client.name, redirect_uris: client.redirects, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", client_id_issued_at: Math.floor(now() / 1000) });
  });

  // The page where the person signs in and allows it.
  app.get("/oauth/authorize", async (req, res) => {
    const q = req.query as Record<string, string>;
    const client = await getClient(deps, q.client_id);
    const bad = (why: string) => res.status(400).type("html").send(page("Can't connect", `<p>${esc(why)}</p>`));
    if (!client) return bad("This AI app isn't registered with Arise To Do. Remove the connector and add it again.");
    if (!okRedirect(q.redirect_uri) || !client.redirects.includes(q.redirect_uri)) return bad("The address to return to doesn't match this AI app.");
    if (q.response_type !== "code") return bad("Only response_type=code is supported.");
    if (!q.code_challenge || q.code_challenge_method !== "S256") return bad("This AI app must use PKCE (S256).");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    res.type("html").send(consentPage(client.name, { client_id: client.id, redirect_uri: q.redirect_uri, code_challenge: q.code_challenge, state: q.state || "" }));
  });

  // The page's Allow: the person's own Arise sign-in (Bearer) makes a one-time code for the AI app.
  app.post("/oauth/approve", async (req, res) => {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const body = req.body && typeof req.body === "object" ? req.body : {};
    let user: Awaited<ReturnType<McpDeps["userFor"]>> = null;
    try { user = token ? await deps.userFor(token) : null; } catch { return res.status(503).json({ message: "Couldn't check your sign-in just now. Try again." }); }
    if (!user) return res.status(401).json({ message: "Sign in to Arise To Do first." });
    const client = await getClient(deps, body.client_id);
    if (!client || !okRedirect(body.redirect_uri) || !client.redirects.includes(body.redirect_uri) || typeof body.code_challenge !== "string" || !body.code_challenge) return res.status(400).json({ message: "This connection request isn't valid. Start again from the AI app." });
    const back = new URL(body.redirect_uri);
    if (body.deny) { back.searchParams.set("error", "access_denied"); }
    else {
      sweep();
      const code = randomBytes(24).toString("base64url");
      codes.set(code, { client: client.id, redirect: body.redirect_uri, challenge: body.code_challenge, userId: user.id, until: now() + CODE_MS });
      back.searchParams.set("code", code);
    }
    if (typeof body.state === "string" && body.state) back.searchParams.set("state", body.state.slice(0, 500));
    res.json({ redirect: back.toString() });
  });

  // The AI app trades the code for a sign-in.
  app.post("/oauth/token", async (req, res) => {
    cors(res);
    res.setHeader("Cache-Control", "no-store");
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const fail = (status: number, error: string, error_description: string) => res.status(status).json({ error, error_description });
    if (b.grant_type === "authorization_code") {
      const p = typeof b.code === "string" ? codes.get(b.code) : undefined;
      if (p) codes.delete(b.code);
      if (!p || p.until < now()) return fail(400, "invalid_grant", "The code is wrong or has run out. Connect again.");
      if (p.client !== b.client_id || p.redirect !== b.redirect_uri) return fail(400, "invalid_grant", "The code was made for another app.");
      if (typeof b.code_verifier !== "string" || s256(b.code_verifier) !== p.challenge) return fail(400, "invalid_grant", "PKCE check failed.");
      try {
        const s = await deps.createSession(p.userId);
        return res.json({ access_token: s.token, token_type: "Bearer", expires_in: 90 * 86400, refresh_token: s.token, scope: SCOPE });
      } catch { return fail(503, "temporarily_unavailable", "Try again in a moment."); }
    }
    if (b.grant_type === "refresh_token") {
      // The sign-in itself is the refresh: still good, it's handed back; signed out or archived, connect again.
      const t = typeof b.refresh_token === "string" ? b.refresh_token : "";
      let user = null;
      try { user = t ? await deps.userFor(t) : null; } catch { return fail(503, "temporarily_unavailable", "Try again in a moment."); }
      if (!user) return fail(400, "invalid_grant", "This connection was signed out. Connect again.");
      return res.json({ access_token: t, token_type: "Bearer", expires_in: 90 * 86400, refresh_token: t, scope: SCOPE });
    }
    return fail(400, "unsupported_grant_type", "Use authorization_code or refresh_token.");
  });

  // How to add it (the sign-in's service_documentation).
  app.get("/connect-ai", (req, res) => {
    const url = `${baseUrl(req)}/mcp`;
    res.type("html").send(page("Use Arise To Do in ChatGPT or Claude", `
<h1>Use Arise To Do in ChatGPT or Claude</h1>
<p class="muted">Ask your own ChatGPT or Claude what's on your list, add to-dos and check things off. It uses your AI plan, not Arise's.</p>
<p><b>The connector's address</b></p>
<input readonly value="${esc(url)}" onclick="this.select()" aria-label="Connector address">
<p style="margin-top:18px"><b>Claude</b>: in Settings, open Connectors, add a custom connector, and paste the address.</p>
<p><b>ChatGPT</b>: in Settings, open Apps &amp; Connectors, create a connector (you may need to turn on developer mode in Advanced settings), and paste the address.</p>
<p class="muted">Then sign in to Arise To Do and tap Allow. To stop it, remove the connector, or sign out of Arise everywhere.</p>`));
  });

  // The connector itself.
  const unauthorized = (req: Request, res: Response) => {
    res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${baseUrl(req)}/.well-known/oauth-protected-resource"`);
    res.status(401).json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in to Arise To Do." } });
  };
  app.get("/mcp", (req, res) => {
    cors(res);
    if (!req.headers.authorization) return unauthorized(req, res);
    res.status(405).setHeader("Allow", "POST").json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Use POST." } });
  });
  app.delete("/mcp", (_req, res) => { cors(res); res.sendStatus(405); });
  app.post("/mcp", async (req, res) => {
    cors(res);
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    let user: Awaited<ReturnType<McpDeps["userFor"]>> = null;
    try { user = token ? await deps.userFor(token) : null; }
    catch { return res.status(503).json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Arise To Do couldn't check the sign-in just now. Try again." } }); }
    if (!user) return unauthorized(req, res);
    const body = req.body;
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.slice(0, 20).map((m) => handleRpc(deps, user!.id, m)))).filter(Boolean);
      return out.length ? res.json(out) : res.sendStatus(202);
    }
    const out = await handleRpc(deps, user.id, body);
    if (!out) return res.sendStatus(202);
    res.json(out);
  });
}

// ── Pages ─────────────────────────────────────────────────────────────────────────

function page(title: string, body: string, script = "") {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)} · Arise To Do</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f4f2fb; font: 15px/1.5 Inter, ui-sans-serif, system-ui, -apple-system, sans-serif; color: #18181b; }
  @media (prefers-color-scheme: dark) { body { background: #141414; color: #f4f4f5; } .card { background: #1f1f1f !important; border-color: #2f2f2f !important; } input { background: #262626 !important; border-color: #3a3a3a !important; color: inherit; } .muted { color: #a1a1aa !important; } .ghost { color: #f4f4f5 !important; border-color: #3a3a3a !important; } }
  .card { width: min(420px, calc(100vw - 32px)); background: #fff; border: 1px solid #e9e9eb; border-radius: 16px; padding: 28px; box-sizing: border-box; box-shadow: 0 10px 30px rgba(24,24,27,.06); }
  .logo { width: 44px; height: 44px; border-radius: 12px; background: #6d5bd0; color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 20px; margin-bottom: 14px; }
  h1 { font-size: 21px; margin: 0 0 6px; letter-spacing: -.01em; }
  .muted { color: #6b6b73; margin: 0 0 16px; }
  ul { padding-left: 18px; margin: 0 0 18px; } li { margin: 3px 0; }
  label { display: block; font-size: 13px; font-weight: 600; margin: 10px 0 4px; }
  input { width: 100%; box-sizing: border-box; height: 42px; border: 1px solid #e4e4e7; border-radius: 10px; padding: 0 12px; font: inherit; }
  button { height: 44px; border-radius: 10px; border: 0; font: inherit; font-weight: 600; cursor: pointer; padding: 0 18px; }
  .main { background: #18181b; color: #fff; width: 100%; margin-top: 16px; }
  .row { display: flex; gap: 10px; margin-top: 8px; } .row button { flex: 1; }
  .ghost { background: transparent; border: 1px solid #e4e4e7; color: #18181b; }
  .err { color: #dc2626; font-size: 13px; min-height: 18px; margin: 8px 0 0; }
  [hidden] { display: none !important; }
</style></head><body><main class="card"><div class="logo" aria-hidden="true">A</div>${body}</main>${script ? `<script>${script}</script>` : ""}</body></html>`;
}

function consentPage(app: string, req: { client_id: string; redirect_uri: string; code_challenge: string; state: string }) {
  const body = `
<h1>Connect ${esc(app)} to Arise To Do</h1>
<p class="muted">${esc(app)} will use your own AI plan to work with your Arise To Do.</p>
<div id="signin" hidden>
  <p class="muted">Sign in to Arise To Do first.</p>
  <form id="f"><label for="u">Username or email</label><input id="u" autocomplete="username" required>
  <label for="p">Password</label><input id="p" type="password" autocomplete="current-password" required>
  <button class="main" type="submit">Sign in</button></form>
  <p class="muted" style="margin-top:12px;font-size:13px">Signed up with Apple or Google? Sign in at <a href="/" target="_blank" rel="noopener">arisetodo.com</a> in this browser first, then reload this page.</p>
</div>
<div id="allow" hidden>
  <p>Signed in as <b id="who"></b>. ${esc(app)} will be able to:</p>
  <ul><li>See your to-dos, calendar, chores, bills and groceries in LifeHub, FamilyHub and WorkHub</li><li>Add to-dos, and check off to-dos, chores and groceries</li></ul>
  <p class="muted" style="font-size:13px">It can't delete anything or see your passwords. To stop it, remove the connector in ${esc(app)}, or sign out of Arise everywhere.</p>
  <div class="row"><button class="ghost" id="no" type="button">Cancel</button><button class="main" id="yes" type="button" style="margin-top:0">Allow</button></div>
</div>
<p class="err" id="err" role="alert"></p>`;
  const script = `
const REQ = ${JSON.stringify(req).replace(/</g, "\\u003c")};
const $ = (id) => document.getElementById(id);
function saved() {
  try {
    const c = /(?:^|;\\s*)arise_session=([^;]+)/.exec(document.cookie);
    const raw = (c && decodeURIComponent(c[1])) || localStorage.getItem("arise_session_backup");
    if (!raw) return null;
    const s = JSON.parse(atob(raw));
    return s && s.token ? s : null;
  } catch { return null; }
}
let token = null;
function show(s) { token = s.token; $("who").textContent = (s.user && (s.user.displayName || s.user.username)) || "you"; $("signin").hidden = true; $("allow").hidden = false; }
async function check(s) {
  const r = await fetch("/api/me", { headers: { Authorization: "Bearer " + s.token } }).catch(() => null);
  if (r && r.ok) { const me = await r.json().catch(() => ({})); show({ token: s.token, user: me.user || me || s.user }); } else $("signin").hidden = false;
}
const s = saved(); if (s) check(s); else $("signin").hidden = false;
$("f").onsubmit = async (e) => {
  e.preventDefault(); $("err").textContent = "";
  const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: $("u").value, password: $("p").value }) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (!r || !r.ok || !d.token) { $("err").textContent = d.message || "Couldn't sign in. Check your connection."; return; }
  show(d);
};
async function answer(deny) {
  $("err").textContent = ""; $("yes").disabled = $("no").disabled = true;
  const r = await fetch("/oauth/approve", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: JSON.stringify({ ...REQ, deny }) }).catch(() => null);
  const d = r ? await r.json().catch(() => ({})) : {};
  if (r && r.ok && d.redirect) { location.replace(d.redirect); return; }
  $("err").textContent = d.message || "Couldn't connect. Try again."; $("yes").disabled = $("no").disabled = false;
}
$("yes").onclick = () => answer(false);
$("no").onclick = () => answer(true);`;
  return page(`Connect ${app}`, body, script);
}
