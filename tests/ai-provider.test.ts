// The site's AI: Groq is the main AI (one model), OpenAI the one backup (server/aiProvider.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { aiRouter, findBackup, forOpenAi, realOpenAiKey, shouldFallBack, type AiRoute } from "../server/aiProvider";

const OPENAI = "https://api.openai.com/v1/chat/completions";
const GROQ = "https://api.groq.com/openai/v1/chat/completions";
const route: AiRoute = { groqKey: "gsk_x", groqModel: "openai/gpt-oss-120b", groqVisionModel: "groq-vision", openaiKey: "sk-real", openaiModel: "gpt-5-mini", main: "groq" };
const ok = (text = "hi") => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
type Call = { url: string; body: any; auth: string };
function fake(answers: ((c: Call) => Response)[]) {
  const calls: Call[] = [];
  const base = (async (input: any, init?: RequestInit) => {
    const c = { url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null, auth: new Headers(init?.headers).get("Authorization") || "" };
    calls.push(c);
    return (answers.shift() ?? (() => ok()))(c);
  }) as typeof fetch;
  return { calls, base };
}
const chat = (extra: any = {}) => ({ method: "POST", headers: { Authorization: "Bearer routed-to-grok" }, body: JSON.stringify({ model: "gpt-4.1", temperature: 0.4, max_tokens: 900, messages: [{ role: "user", content: "hello" }], ...extra }) });

test("chat goes to Groq on its one model with Groq's key; OpenAI isn't called", async () => {
  const f = fake([() => ok("from groq")]);
  const res = await aiRouter(f.base, route)(OPENAI, chat());
  assert.equal((await res.json()).choices[0].message.content, "from groq");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, GROQ);
  assert.equal(f.calls[0].body.model, "openai/gpt-oss-120b");
  assert.equal(f.calls[0].auth, "Bearer gsk_x");
});

test("Groq fails (down, over its limit, too long): the same chat goes to OpenAI's backup model", async () => {
  for (const status of [500, 429, 413, 401]) {
    const f = fake([() => new Response("{\"error\":{\"message\":\"nope\"}}", { status }), () => ok("from openai")]);
    const res = await aiRouter(f.base, route)(OPENAI, chat());
    assert.equal((await res.json()).choices[0].message.content, "from openai", String(status));
    assert.equal(f.calls[1].url, OPENAI);
    assert.equal(f.calls[1].body.model, "gpt-5-mini");
    assert.equal(f.calls[1].auth, "Bearer sk-real");
    // gpt-5 models: max_completion_tokens, no temperature, brief thinking.
    assert.equal(f.calls[1].body.max_completion_tokens, 900);
    assert.equal(f.calls[1].body.max_tokens, undefined);
    assert.equal(f.calls[1].body.temperature, undefined);
    assert.equal(f.calls[1].body.reasoning_effort, "minimal");
  }
  // Groq unreachable altogether.
  const f = fake([() => { throw new Error("ECONNRESET"); }, () => ok("from openai")]);
  assert.equal((await (await aiRouter(f.base, route)(OPENAI, chat())).json()).choices[0].message.content, "from openai");
});

test("Groq's JSON check fails: tried once more on Groq without JSON mode, then OpenAI", async () => {
  const bad = () => new Response('{"error":{"code":"json_validate_failed"}}', { status: 400 });
  const f = fake([bad, () => ok("plain")]);
  const res = await aiRouter(f.base, route)(OPENAI, chat({ response_format: { type: "json_object" } }));
  assert.equal((await res.json()).choices[0].message.content, "plain");
  assert.equal(f.calls[1].url, GROQ);
  assert.equal(f.calls[1].body.response_format, undefined);
  const g = fake([bad, bad, () => ok("openai")]);
  assert.equal((await (await aiRouter(g.base, route)(OPENAI, chat({ response_format: { type: "json_object" } }))).json()).choices[0].message.content, "openai");
  assert.equal(g.calls[2].url, OPENAI);
});

test("pictures go to OpenAI first; with no OpenAI key, to Groq's vision model", async () => {
  const pic = chat({ messages: [{ role: "user", content: [{ type: "text", text: "what is this" }, { type: "image_url", image_url: { url: "data:image/png;base64,x" } }] }] });
  const f = fake([() => ok("a cat")]);
  await aiRouter(f.base, route)(OPENAI, pic);
  assert.equal(f.calls[0].url, OPENAI);
  const g = fake([() => ok("a cat")]);
  await aiRouter(g.base, { ...route, openaiKey: "" })(OPENAI, pic);
  assert.equal(g.calls[0].url, GROQ);
  assert.equal(g.calls[0].body.model, "groq-vision");
});

test("no OpenAI key: Groq's failure is returned as is; other addresses are never touched", async () => {
  const f = fake([() => new Response("busy", { status: 429 })]);
  const res = await aiRouter(f.base, { ...route, openaiKey: "" })(OPENAI, chat());
  assert.equal(res.status, 429);
  assert.equal(f.calls.length, 1);
  const g = fake([() => ok()]);
  await aiRouter(g.base, route)("https://api.openai.com/v1/audio/speech", { method: "POST", body: "{}" });
  assert.equal(g.calls[0].url, "https://api.openai.com/v1/audio/speech");
});

test("keys: the placeholder isn't a real OpenAI key; the Groq key is found under its usual names", () => {
  assert.equal(realOpenAiKey("routed-to-grok"), "");
  assert.equal(realOpenAiKey(" sk-1 "), "sk-1");
  assert.deepEqual(findBackup({ GROQ_API_KEY: "gsk_1" }), { kind: "groq", key: "gsk_1" });
  assert.deepEqual(findBackup({ MY_GROQ: "gsk_2" }), { kind: "groq", key: "gsk_2" });
  assert.equal(shouldFallBack(400, "context_length_exceeded"), true);
  assert.equal(forOpenAi({ max_tokens: 5, temperature: 1 }, "gpt-4.1-mini", "k", undefined).body, JSON.stringify({ max_tokens: 5, temperature: 1, model: "gpt-4.1-mini" }));
});

test("OpenAI main (the default): gpt-4o-mini answers; Groq only when OpenAI fails", async () => {
  const main: AiRoute = { ...route, main: "openai", openaiModel: "gpt-4o-mini" };
  const f = fake([() => ok("from openai")]);
  const res = await aiRouter(f.base, main)(OPENAI, chat());
  assert.equal((await res.json()).choices[0].message.content, "from openai");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].body.model, "gpt-4o-mini");
  assert.equal(f.calls[0].body.max_tokens, 900); // gpt-4o-mini keeps max_tokens and temperature
  assert.equal(f.calls[0].body.temperature, 0.4);
  const g = fake([() => new Response('{"error":{"code":"insufficient_quota"}}', { status: 429 }), () => ok("from groq")]);
  assert.equal((await (await aiRouter(g.base, main)(OPENAI, chat())).json()).choices[0].message.content, "from groq");
  assert.equal(g.calls[1].url, GROQ);
  assert.equal(g.calls[1].body.model, "openai/gpt-oss-120b");
});

test("photos, documents and long writing go to the smarter OpenAI model; everyday chat stays on gpt-4o-mini", async () => {
  const main: AiRoute = { ...route, main: "openai", openaiModel: "gpt-4o-mini", openaiSmartModel: "gpt-5-mini" };
  const models: string[] = [];
  const f = fake(Array.from({ length: 4 }, () => (c: Call) => { models.push(c.body.model); return ok(); }));
  const r = aiRouter(f.base, main);
  await r(OPENAI, chat());
  await r(OPENAI, chat({ max_tokens: 4000 }));
  await r(OPENAI, chat({ messages: [{ role: "user", content: [{ type: "text", text: "read this" }, { type: "image_url", image_url: { url: "data:x" } }] }] }));
  await r(OPENAI, chat({ messages: [{ role: "user", content: "x".repeat(50_000) }] }));
  assert.deepEqual(models, ["gpt-4o-mini", "gpt-5-mini", "gpt-5-mini", "gpt-5-mini"]);
});

test("Perplexity is never called: its requests are answered by Google's search, then OpenAI's", async () => {
  const { webAsk } = await import("../server/aiProvider");
  const calls: string[] = [];
  const base = (async (u: any) => {
    calls.push(String(u));
    if (String(u).includes("generativelanguage")) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"facts":"Broncos won 24-17 [1]"}' }] } }] }));
    return new Response(JSON.stringify({ output_text: "from openai" }));
  }) as typeof fetch;
  const r = aiRouter(base, route);
  const was = process.env.GEMINI_API_KEY, wasPaid = process.env.GEMINI_PAID; process.env.GEMINI_API_KEY = "g-key"; process.env.GEMINI_PAID = "1";
  const res = await r("https://api.perplexity.ai/chat/completions", { method: "POST", body: JSON.stringify({ model: "sonar", messages: [{ role: "system", content: "Facts as JSON" }, { role: "user", content: "Broncos score" }], response_format: { type: "json_object" } }) });
  if (was === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = was;
  if (wasPaid === undefined) delete process.env.GEMINI_PAID; else process.env.GEMINI_PAID = wasPaid;
  assert.equal((await res.json()).choices[0].message.content, '{"facts":"Broncos won 24-17"}');
  assert.ok(!calls.some((u) => u.includes("perplexity")));
  // No Google key: OpenAI's web search.
  const t = await webAsk("x", "y", { fetch: base, env: { OPENAI_API_KEY: "sk-1" } });
  assert.equal(t, "from openai");
  assert.ok(calls.at(-1)!.includes("api.openai.com/v1/responses"));
  // Neither: nothing (no Perplexity).
  assert.equal(await webAsk("x", "y", { fetch: base, env: {} }), "");
});

test("a model the OpenAI account can't use (gpt-5-mini before verification): the everyday model answers, not Groq, and it's skipped for an hour", async () => {
  const r: AiRoute = { groqKey: "gsk_x", groqModel: "openai/gpt-oss-120b", groqVisionModel: "groq-vision", openaiKey: "sk-real", openaiModel: "gpt-4o-mini", openaiSmartModel: "gpt-5-mini-test", main: "openai" } as AiRoute;
  const big = chat({ messages: [{ role: "user", content: "x".repeat(50_000) }] });
  const denied = () => new Response(JSON.stringify({ error: { message: "Your organization must be verified to use the model `gpt-5-mini`." } }), { status: 404 });
  const f = fake([denied, () => ok("from 4o-mini")]);
  const res = await aiRouter(f.base, r)(OPENAI, big);
  assert.equal((await res.json()).choices[0].message.content, "from 4o-mini");
  assert.deepEqual(f.calls.map((c) => [c.url, c.body.model]), [[OPENAI, "gpt-5-mini-test"], [OPENAI, "gpt-4o-mini"]]);
  const g = fake([() => ok("again")]);
  await aiRouter(g.base, r)(OPENAI, big);
  assert.deepEqual(g.calls.map((c) => c.body.model), ["gpt-4o-mini"], "straight to the model that works");
});
