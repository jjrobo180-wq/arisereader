// Arise To Do in ChatGPT and Claude (server/mcpConnector.ts): the connector, its tools, and its OAuth sign-in.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { MCP_TOOLS, callTool, handleRpc, okRedirect, registerMcpRoutes, type McpDeps } from "../server/mcpConnector";
import { applyLifeTv } from "../shared/tvActions";

function fakeDeps() {
  const settings = new Map<string, string>();
  const sessions = new Map<string, number>([["good", 7]]);
  let life: any = { version: 2, tasks: [{ id: "t1", title: "Call the dentist", due: "2026-12-18", done: false }], lists: [], family: {} };
  let n = 0;
  const deps: McpDeps = {
    userFor: async (t) => (sessions.has(t) ? { id: sessions.get(t)!, name: "Jermaine" } : null),
    createSession: async (id) => { const token = `s${++n}`; sessions.set(token, id); return { token }; },
    read: async (hub) => (hub === "life" ? { workspace: life } : null),
    change: async (hub, _id, a, day) => {
      if (hub !== "life") return { ok: false, message: "Start or join a family first." };
      const out = applyLifeTv(life, a, day, "2026-12-18T12:00:00Z", () => `new${++n}`);
      if ("error" in out) return { ok: false, message: out.error };
      life = out.workspace; return { ok: true, message: out.message };
    },
    getSetting: async (k) => settings.get(k) ?? "",
    setSetting: async (k, v) => { settings.set(k, v); },
    now: () => Date.parse("2026-12-18T19:00:00Z"),
  };
  return { deps, life: () => life, sessions };
}

/** A tiny stand-in for Express: records the routes, and calls them with a request and a response. */
function fakeApp() {
  const routes = new Map<string, (req: any, res: any) => any>();
  const add = (m: string) => (path: string, h: any) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), options: add("OPTIONS"), delete: add("DELETE") };
  async function call(method: string, path: string, opts: { body?: any; query?: any; headers?: Record<string, string> } = {}) {
    const h = routes.get(`${method} ${path}`);
    assert.ok(h, `${method} ${path} is a route`);
    const out: any = { status: 200, headers: {} as Record<string, string>, body: undefined };
    const res: any = {
      status(c: number) { out.status = c; return res; }, setHeader(k: string, v: string) { out.headers[k.toLowerCase()] = v; return res; },
      json(b: any) { out.body = b; return res; }, type() { return res; }, send(b: any) { out.body = b; return res; }, sendStatus(c: number) { out.status = c; return res; },
    };
    await h({ method, body: opts.body, query: opts.query ?? {}, headers: { host: "arisetodo.com", "x-forwarded-proto": "https", ...(opts.headers ?? {}) }, secure: true }, res);
    return out;
  }
  return { app, call, routes };
}

test("only https redirect addresses (or this computer's) are accepted", () => {
  assert.ok(okRedirect("https://claude.ai/api/mcp/auth_callback"));
  assert.ok(okRedirect("https://chatgpt.com/connector_platform_oauth_redirect"));
  assert.ok(okRedirect("http://localhost:6274/oauth/callback"));
  assert.ok(!okRedirect("http://evil.example/cb"));
  assert.ok(!okRedirect("javascript:alert(1)"));
  assert.ok(!okRedirect("https://x.example/cb#frag"));
});

test("the whole sign-in: register, allow, trade the code with PKCE, then use the connector", async () => {
  const { deps, life } = fakeDeps();
  const { app, call } = fakeApp();
  registerMcpRoutes(app, deps);

  const meta = await call("GET", "/.well-known/oauth-authorization-server");
  assert.equal(meta.body.authorization_endpoint, "https://arisetodo.com/oauth/authorize");
  assert.deepEqual(meta.body.code_challenge_methods_supported, ["S256"]);
  const pr = await call("GET", "/.well-known/oauth-protected-resource");
  assert.equal(pr.body.resource, "https://arisetodo.com/mcp");

  // Without a sign-in, the connector says where to sign in.
  const anon = await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: 1, method: "initialize", params: {} } });
  assert.equal(anon.status, 401);
  assert.match(anon.headers["www-authenticate"], /resource_metadata="https:\/\/arisetodo\.com\/\.well-known\/oauth-protected-resource"/);

  const bad = await call("POST", "/oauth/register", { body: { client_name: "X", redirect_uris: ["http://evil.example/cb"] } });
  assert.equal(bad.status, 400);
  const reg = await call("POST", "/oauth/register", { body: { client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] } });
  assert.equal(reg.status, 201);
  const clientId = reg.body.client_id;

  const verifier = "a-long-random-verifier-string-for-pkce-0123456789";
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const pageOk = await call("GET", "/oauth/authorize", { query: { client_id: clientId, redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "xyz" } });
  assert.equal(pageOk.status, 200);
  assert.match(pageOk.body, /Connect Claude to Arise To Do/);
  const wrongBack = await call("GET", "/oauth/authorize", { query: { client_id: clientId, redirect_uri: "https://elsewhere.example/cb", response_type: "code", code_challenge: challenge, code_challenge_method: "S256" } });
  assert.equal(wrongBack.status, 400);

  const req = { client_id: clientId, redirect_uri: "https://claude.ai/api/mcp/auth_callback", code_challenge: challenge, state: "xyz" };
  assert.equal((await call("POST", "/oauth/approve", { body: req })).status, 401, "Allow needs the person's own sign-in");
  const ok = await call("POST", "/oauth/approve", { body: req, headers: { authorization: "Bearer good" } });
  const back = new URL(ok.body.redirect);
  assert.equal(back.origin + back.pathname, "https://claude.ai/api/mcp/auth_callback");
  assert.equal(back.searchParams.get("state"), "xyz");
  const code = back.searchParams.get("code")!;

  const wrongVerifier = await call("POST", "/oauth/token", { body: { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: req.redirect_uri, code_verifier: "nope" } });
  assert.equal(wrongVerifier.body.error, "invalid_grant");
  // A code is used once: the failed try above spent it, so get another.
  const again = new URL((await call("POST", "/oauth/approve", { body: req, headers: { authorization: "Bearer good" } })).body.redirect).searchParams.get("code")!;
  const tok = await call("POST", "/oauth/token", { body: { grant_type: "authorization_code", code: again, client_id: clientId, redirect_uri: req.redirect_uri, code_verifier: verifier } });
  assert.equal(tok.body.token_type, "Bearer");
  const access = tok.body.access_token;
  assert.equal((await call("POST", "/oauth/token", { body: { grant_type: "authorization_code", code: again, client_id: clientId, redirect_uri: req.redirect_uri, code_verifier: verifier } })).body.error, "invalid_grant", "not twice");
  assert.equal((await call("POST", "/oauth/token", { body: { grant_type: "refresh_token", refresh_token: access } })).body.access_token, access);

  const auth = { authorization: `Bearer ${access}` };
  const init = await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, headers: auth });
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  assert.equal(init.body.result.serverInfo.name, "arise-to-do");
  assert.equal((await call("POST", "/mcp", { body: { jsonrpc: "2.0", method: "notifications/initialized" }, headers: auth })).status, 202);
  const list = await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: 2, method: "tools/list" }, headers: auth });
  assert.deepEqual(list.body.result.tools.map((t: any) => t.name), ["get_today", "list_tasks", "add_task", "complete_task", "check_chore", "check_grocery"]);
  const add = await call("POST", "/mcp", { body: { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "add_task", arguments: { title: "Buy milk", due: "2026-12-19", today: "2026-12-18" } } }, headers: auth });
  assert.equal(add.body.result.content[0].text, "Added: Buy milk");
  assert.ok(life().tasks.some((t: any) => t.title === "Buy milk" && t.due === "2026-12-19"));
});

test("the tools read and change the right hub", async () => {
  const { deps, life } = fakeDeps();
  const today: any = await callTool(deps, 7, "get_today", { today: "2026-12-18" });
  assert.equal(today.structuredContent.tasks[0].title, "Call the dentist");
  const done: any = await callTool(deps, 7, "complete_task", { task_id: "t1", today: "2026-12-18" });
  assert.equal(done.content[0].text, "Done: Call the dentist");
  assert.ok(life().tasks[0].done);
  const all: any = await callTool(deps, 7, "list_tasks", { include_done: true });
  assert.equal(all.structuredContent.count, 1);
  const fam: any = await callTool(deps, 7, "get_today", { hub: "family", today: "2026-12-18" });
  assert.ok(fam.isError);
  assert.match(fam.content[0].text, /FamilyHub/);
  const chore: any = await callTool(deps, 7, "check_chore", { hub: "work", chore_id: "x" });
  assert.ok(chore.isError);
  assert.equal(await callTool(deps, 7, "nope", {}), null);
  const err: any = await handleRpc(deps, 7, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "nope" } });
  assert.equal(err.error.code, -32602);
  assert.equal(((await handleRpc(deps, 7, { jsonrpc: "2.0", id: 10, method: "what" })) as any).error.code, -32601);
  for (const t of MCP_TOOLS) assert.ok(t.description.length > 20 && t.inputSchema.type === "object", t.name);
});

test("the connector is registered on the site, and the Apple TV still uses the same changes", () => {
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /registerMcpRoutes\(app, \{/);
  assert.match(routes, /\.\.\.outsideChanges,/);
  assert.match(routes, /changeLife: async \(userId: number, a: TvAction, day: string\) =>/);
});

test("a page says how to add the connector", async () => {
  const { deps } = fakeDeps();
  const { app, call } = fakeApp();
  registerMcpRoutes(app, deps);
  const page = await call("GET", "/connect-ai");
  assert.match(page.body, /https:\/\/arisetodo\.com\/mcp/);
  assert.match(page.body, /Claude/);
  assert.match(page.body, /ChatGPT/);
});
