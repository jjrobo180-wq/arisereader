// "Use your own OpenAI key" for Ari (server/ownAiKey.ts, server/lifeAssistant.ts, components/ari/OwnAiKey.tsx).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keyHint, looksLikeKey, ownKeyOf, ownKeyTrouble, registerOwnKeyRoutes, type OwnKeyDeps } from "../server/ownAiKey";

// Built here so no key-shaped text sits in the repository (GitHub turns those pushes away).
const KEY = ["sk", "test", "only", "not", "a", "real", "key", "WXYZ"].join("-");
const env = { SUPABASE_SERVICE_ROLE_KEY: "test-secret-for-the-lock" };

function setup(check: OwnKeyDeps["check"] = async () => "ok") {
  const settings = new Map<string, string>();
  const deps: OwnKeyDeps = { getSetting: async (k) => settings.get(k) ?? "", setSetting: async (k, v) => { settings.set(k, v); }, check, env };
  const routes: Record<string, any> = {};
  const app: any = { get: (p: string, _a: any, h: any) => { routes[`GET ${p}`] = h; }, put: (p: string, _a: any, h: any) => { routes[`PUT ${p}`] = h; }, delete: (p: string, _a: any, h: any) => { routes[`DELETE ${p}`] = h; } };
  registerOwnKeyRoutes(app, (_q: any, _r: any, n: any) => n(), deps);
  const call = async (method: string, body?: any) => {
    let status = 200, out: any = null;
    const res: any = { status(s: number) { status = s; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
    await routes[`${method} /api/assistant/own-key`]({ user: { id: 7 }, body }, res);
    return { status, out };
  };
  return { deps, settings, call };
}

test("only an OpenAI API key is accepted, and only its last 4 ever come back", () => {
  assert.ok(looksLikeKey(KEY));
  assert.ok(looksLikeKey(["sk", "x".repeat(24)].join("-")));
  assert.ok(!looksLikeKey("my chatgpt password"));
  assert.ok(!looksLikeKey("sk-short"));
  assert.equal(keyHint(KEY), "sk-…WXYZ");
});

test("connect, read back (locked), and remove a key", async () => {
  const { deps, settings, call } = setup();
  assert.deepEqual((await call("GET")).out, { connected: false });
  assert.equal((await call("PUT", { key: "hello" })).status, 400);
  const put = await call("PUT", { key: ` ${KEY} ` });
  assert.equal(put.status, 200);
  assert.deepEqual(put.out, { connected: true, hint: "sk-…WXYZ", model: "gpt-4.1" });
  const stored = settings.get("own_ai_key_u7")!;
  assert.ok(stored.startsWith("v1.") && !stored.includes(KEY), "kept locked, never in plain text");
  assert.equal(await ownKeyOf(deps, 7), KEY);
  assert.equal(JSON.stringify((await call("GET")).out).includes(KEY), false);
  assert.deepEqual((await call("DELETE")).out, { connected: false });
  assert.equal(await ownKeyOf(deps, 7), null);
});

test("a key OpenAI turns down isn't saved, and says why", async () => {
  for (const [why, words] of [["bad", /doesn't work/], ["no-credit", /no credit/], ["down", /Couldn't reach OpenAI/]] as const) {
    const { settings, call } = setup(async () => why);
    const r = await call("PUT", { key: KEY });
    assert.ok(r.status >= 400);
    assert.match(r.out.message, words);
    assert.equal(settings.get("own_ai_key_u7"), undefined);
  }
  assert.match(ownKeyTrouble(new Error("own-key-credit"))!, /out of credit/);
  assert.match(ownKeyTrouble(new Error("own-key-bad"))!, /stopped working/);
  assert.equal(ownKeyTrouble(new Error("busy")), null);
});

test("Ari answers with the person's own key, past the daily limit, without counting it", async () => {
  const { registerAssistantRoutes, ASSISTANT_DAILY_LIMIT } = await import("../server/lifeAssistant");
  const routes: Record<string, any> = {};
  const app: any = { post: (p: string, _a: any, h: any) => { routes[p] = h; }, get: () => {} };
  const settings = new Map<string, string>([["assistant_usage_u7", JSON.stringify({ day: "2026-12-18", count: ASSISTANT_DAILY_LIMIT })]]);
  const used: string[] = [];
  const reply = (who: string) => async (messages: any[]) => { used.push(who); return String(messages[0].content).startsWith("You check an assistant's answer") ? '{"ok": true}' : '{"reply":"Hi Jay!"}'; };
  registerAssistantRoutes(app, (_q: any, _r: any, n: any) => n(), {
    getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, configured: () => true,
    ask: reply("site"), ownAsk: async (id) => (id === 7 ? reply("own") : null), ownTrouble: ownKeyTrouble,
  });
  let out: any = null, status = 200;
  const res: any = { status(s: number) { status = s; return res; }, json(b: any) { out = b; return res; }, set() { return res; } };
  await routes["/api/assistant"]({ user: { id: 7 }, body: { today: "2026-12-18", about: "Name: Jay", messages: [{ role: "user", content: "hi" }] } }, res);
  assert.equal(status, 200);
  assert.ok(out.ownKey);
  assert.ok(used.length && used.every((u) => u === "own"), "the site's AI isn't used");
  assert.equal(JSON.parse(settings.get("assistant_usage_u7")!).count, ASSISTANT_DAILY_LIMIT, "not counted");
  // Someone without a key at the limit is still turned away.
  await routes["/api/assistant"]({ user: { id: 8 }, body: { today: "2026-12-18", messages: [{ role: "user", content: "hi" }] } }, res);
  settings.set("assistant_usage_u8", JSON.stringify({ day: "2026-12-18", count: ASSISTANT_DAILY_LIMIT }));
  await routes["/api/assistant"]({ user: { id: 8 }, body: { today: "2026-12-18", messages: [{ role: "user", content: "hi" }] } }, res);
  assert.equal(status, 429);
});

test("wired on the site and in Ari's settings, and Arise's AI uses aren't counted with a key", () => {
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /registerOwnKeyRoutes\(app, authMiddleware, ownKeyDeps\)/);
  assert.match(routes, /if \(await ownKeyOf\(ownKeyDeps, Number\(req\.user\?\.id\)\)\.catch\(\(\) => null\)\) return next\(\);\n    return plans\.aiMeter\(req, res, next\);/);
  assert.match(routes, /ownAsk: async \(userId\) => \{ const key = await ownKeyOf\(ownKeyDeps, userId\); return key \? ownAsk\(key\) : null; \}/);
  const ari = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.match(ari, /<OwnAiKeySettings token=\{token\} state=\{ownKey\} setState=\{setOwnKey\} \/>/);
  // The site's AI router never gets the person's key: the request goes around it.
  assert.match(readFileSync(new URL("../server/ownAiKey.ts", import.meta.url), "utf8"), /await directFetch\(`\$\{OPENAI\}\/chat\/completions`/);
});
