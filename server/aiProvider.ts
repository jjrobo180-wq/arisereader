// The site's AI: ONE main AI and ONE backup.
//
//   Main:   OpenAI: gpt-4o-mini (OPENAI_MODEL) for everyday chat; gpt-5-mini (OPENAI_SMART_MODEL) for the work where
//           mistakes matter: anything with a photo or document, long writing (worksheets, lesson plans) and
//           very long reading.
//   Backup: Groq, one model (GROQ_MODEL, default openai/gpt-oss-120b), only when OpenAI fails or is down.
//   AI_MAIN=groq swaps them (Groq main, OpenAI backup), e.g. once Groq's paid plan is open again.
//
// Every AI feature calls OpenAI's chat endpoint (https://api.openai.com/v1/chat/completions). Instead of
// changing each feature, this wraps fetch once at startup and sends those requests to the main AI, then the
// backup. Requests with pictures go to OpenAI (Groq's main model can't see), or to Groq's vision model
// (GROQ_VISION_MODEL) when there's no OpenAI key. Everything else (voice, transcription, images, other
// sites) is untouched.
//
// Web look-ups (news, scores, prices, hours: webAsk) go to Google's Gemini with Google Search (free tier), then
// OpenAI's web search. Perplexity is never used: any feature that still calls Perplexity's address is answered
// by those two instead.
const OPENAI_CHAT = "https://api.openai.com/v1/chat/completions";
const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";
const PLACEHOLDER = "routed-to-grok"; // the name other features check for

type Fetch = typeof fetch;
const PPLX_CHAT = "https://api.perplexity.ai/chat/completions";

/** One web look-up: Google's Gemini with Google Search (GEMINI_API_KEY, free tier), then OpenAI's web search.
 *  `system` says how to answer; `json` asks for a JSON object only. "" when neither could answer. */
export async function webAsk(system: string, user: string, opts: { json?: boolean; fetch?: Fetch; env?: Record<string, string | undefined>; timeoutMs?: number } = {}): Promise<string> {
  const f = opts.fetch ?? fetch, env = opts.env ?? process.env;
  const how = `${system}${opts.json ? "\nReply with the JSON object only: no markdown, no citation numbers like [1]." : "\nDon't add citation numbers like [1]."}`;
  const timeout = opts.timeoutMs ?? 40_000;
  const clean = (t: string) => t.replace(/\s*\[\d+\](?:\[\d+\])*/g, "").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "").trim();
  // Google first (free tier). Only the question goes to it, never the info from their app.
  const gkey = (env.GEMINI_API_KEY || env.GOOGLE_AI_KEY || "").trim();
  if (gkey) {
    try {
      const model = env.GEMINI_SEARCH_MODEL || "gemini-2.5-flash-lite";
      const res = await f(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST", headers: { "x-goog-api-key": gkey, "Content-Type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: how }] }, contents: [{ role: "user", parts: [{ text: user }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 2000, temperature: 0.2 } }),
        signal: AbortSignal.timeout(timeout),
      });
      if (res.ok) {
        const j: any = await res.json();
        const text = clean((j?.candidates?.[0]?.content?.parts ?? []).map((p: any) => String(p?.text ?? "")).join(""));
        if (text) return text;
      } else console.error("[ai] Google search failed:", res.status, (await res.text().catch(() => "")).slice(0, 200));
    } catch (e: any) { console.error("[ai] Google search failed:", e?.message); }
  }
  const okey = realOpenAiKey(env.OPENAI_API_KEY);
  if (okey) {
    try {
      const res = await f("https://api.openai.com/v1/responses", {
        method: "POST", headers: { Authorization: `Bearer ${okey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: env.OPENAI_SEARCH_MODEL || "gpt-4o-mini", tools: [{ type: "web_search" }], instructions: how, input: user, max_output_tokens: 2000 }),
        signal: AbortSignal.timeout(timeout),
      });
      if (res.ok) {
        const j: any = await res.json();
        const text = clean(typeof j?.output_text === "string" ? j.output_text : (Array.isArray(j?.output) ? j.output : []).flatMap((o: any) => o?.content || []).filter((c: any) => c?.type === "output_text").map((c: any) => String(c.text || "")).join("\n"));
        if (text) return text;
      } else console.error("[ai] OpenAI web search failed:", res.status, (await res.text().catch(() => "")).slice(0, 200));
    } catch (e: any) { console.error("[ai] OpenAI web search failed:", e?.message); }
  }
  return "";
}

/** A chat request that was meant for Perplexity, answered by webAsk instead, in the same reply shape. */
async function insteadOfPerplexity(base: Fetch, init: RequestInit | undefined): Promise<Response> {
  let j: any;
  try { j = JSON.parse(String(init?.body ?? "")); } catch { j = null; }
  const msgs: any[] = Array.isArray(j?.messages) ? j.messages : [];
  const text = (m: any) => (typeof m?.content === "string" ? m.content : Array.isArray(m?.content) ? m.content.filter((p: any) => p?.type === "text").map((p: any) => p.text).join("\n") : "");
  const system = msgs.filter((m) => m?.role === "system" || m?.role === "developer").map(text).join("\n\n");
  const user = msgs.filter((m) => m?.role !== "system" && m?.role !== "developer").map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${text(m)}`).join("\n\n");
  const wantsJson = j?.response_format?.type === "json_object" || j?.response_format?.type === "json_schema";
  const answer = user ? await webAsk(system, user, { json: wantsJson, fetch: base }) : "";
  if (!answer) return new Response(JSON.stringify({ error: { message: "Web look-up unavailable", type: "unavailable" } }), { status: 503, headers: { "Content-Type": "application/json" } });
  return new Response(JSON.stringify({ id: "web", object: "chat.completion", model: "web", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: answer } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
}

export type AiRoute = { groqKey: string; groqModel: string; groqVisionModel: string; openaiKey: string; openaiModel: string; /** Photos, documents and long writing (worksheets): the smarter model. */ openaiSmartModel?: string; /** Arise Intelligence's chat. */ openaiAssistantModel?: string; /** Which answers first. */ main?: "openai" | "groq" };

/** Work that goes to the smarter model: a photo or document, a long answer (a worksheet, a lesson plan), or a lot
 *  to read (a long document pasted in). Everyday chat, Arise Intelligence included, stays on the everyday model. */
export function needsSmart(j: any): boolean {
  if (hasImages(j) || (Array.isArray(j?.messages) && j.messages.some((m: any) => Array.isArray(m?.content) && m.content.some((p: any) => p?.type === "file" || p?.type === "input_file")))) return true;
  const out = Number(j?.max_tokens ?? j?.max_completion_tokens ?? 0);
  if (out >= 2500) return true;
  let chars = 0;
  for (const m of Array.isArray(j?.messages) ? j.messages : []) chars += typeof m?.content === "string" ? m.content.length : Array.isArray(m?.content) ? m.content.reduce((n: number, p: any) => n + String(p?.text ?? "").length, 0) : 0;
  return chars > 40_000;
}

/** Keys the site may have saved, under the names people use. (Grok is kept only so an old key is recognized.) */
export const BACKUPS = {
  grok: { name: "Grok", url: "https://api.x.ai/v1/chat/completions", model: "grok-latest", keys: ["XAI_API_KEY", "GROK_API_KEY", "XAI_KEY", "GROK_KEY", "X_AI_API_KEY", "GROK_API", "XAI_TOKEN"], prefix: /^xai-/ },
  groq: { name: "Groq", url: GROQ_CHAT, model: "openai/gpt-oss-120b", keys: ["GROQ_API_KEY", "GROQ_KEY", "GROQ_API", "GROQ_TOKEN"], prefix: /^gsk_/ },
} as const;

const urlOf = (input: Parameters<Fetch>[0]) => (typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url);

/** Should a failed reply go to the backup? Bad key, out of credit, rate limit, too big, or a server error. */
export function shouldFallBack(status: number, body: string): boolean {
  return status === 401 || status === 402 || status === 403 || status === 404 || status === 413 || status === 429 || status >= 500
    || /credit_balance_exhausted|insufficient_quota|billing|context_length|json_validate_failed|model_not_found|decommissioned/i.test(body);
}

/** A real OpenAI key (not the placeholder features see when only Groq is set). */
export const realOpenAiKey = (k: string | undefined) => { const v = (k || "").trim(); return v && v !== PLACEHOLDER && v !== "routed-to-grok" ? v : ""; };

const hasImages = (j: any) => Array.isArray(j?.messages) && j.messages.some((m: any) => Array.isArray(m?.content) && m.content.some((p: any) => p?.type === "image_url" || p?.type === "input_image"));

/** The request for Groq: its model and key. JSON mode can be dropped (some answers fail Groq's JSON check). */
export function forGroq(j: any, model: string, key: string, init: RequestInit | undefined, plain = false): RequestInit {
  const body = { ...j, model };
  if (plain) delete body.response_format;
  if (body.max_completion_tokens && !body.max_tokens) { body.max_tokens = body.max_completion_tokens; delete body.max_completion_tokens; }
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  return { ...init, headers, body: JSON.stringify(body) };
}

/** The request for OpenAI's backup model. gpt-5 models take max_completion_tokens and no temperature, and
 *  think briefly ("minimal") so the reply's allowance goes to the answer. */
export function forOpenAi(j: any, model: string, key: string, init: RequestInit | undefined): RequestInit {
  const body: any = { ...j, model };
  if (/^(gpt-5|o\d)/.test(model)) {
    if (body.max_tokens && !body.max_completion_tokens) body.max_completion_tokens = body.max_tokens;
    delete body.max_tokens; delete body.temperature; delete body.top_p; delete body.presence_penalty; delete body.frequency_penalty;
    if (/^gpt-5/.test(model) && !body.reasoning_effort) body.reasoning_effort = "minimal";
  }
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${key}`);
  headers.set("Content-Type", "application/json");
  return { ...init, headers, body: JSON.stringify(body) };
}

/** OpenAI saying this account can't use a model (not verified, no access, no such model). */
export function modelUnavailable(status: number, body: string): boolean {
  return (status === 403 || status === 404 || status === 400) && /must be verified|model_not_found|does not exist|do not have access|not have access to model|unsupported model/i.test(body);
}
const blocked = new Map<string, number>();
export const modelBlocked = (m: string | undefined, now = Date.now()) => !!m && (blocked.get(m) ?? 0) > now;
export const blockModel = (m: string, now = Date.now()) => { blocked.set(m, now + 3_600_000); };

/** A fetch that sends OpenAI chat requests to Groq, then OpenAI as the backup; everything else untouched. */
export function aiRouter(base: Fetch, r: AiRoute): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: RequestInit) => {
    // Perplexity is off for this site: those requests are answered by Google, then OpenAI.
    if (urlOf(input).startsWith(PPLX_CHAT)) return insteadOfPerplexity(base, init);
    if (!urlOf(input).startsWith(OPENAI_CHAT)) return base(input, init);
    let j: any;
    try { j = JSON.parse(String(init?.body ?? "")); } catch { return base(input, init); }
    // Arise Intelligence asks by name ("arise-ai"): its own model (OPENAI_ASSISTANT_MODEL, default gpt-4.1-mini, sharper at
    // following its many rules than gpt-4o-mini, with no thinking pause); with a photo or document, the smart model.
    const plainModel = j.model === "arise-ai" ? (r.openaiAssistantModel || r.openaiModel) : r.openaiModel;
    const wantSmart = !!r.openaiSmartModel && needsSmart(j) && !modelBlocked(r.openaiSmartModel);
    const model = wantSmart ? r.openaiSmartModel! : modelBlocked(plainModel) ? r.openaiModel : plainModel;
    // A model this OpenAI account can't use (Nov 29, 2026: gpt-5-mini needs a verified organization, so every big
    // Arise Intelligence question failed over to Groq, which was over its limit: "busy"): the account's everyday
    // model answers instead, and the blocked one is skipped for an hour.
    const openai = async () => {
      const res = await base(OPENAI_CHAT, forOpenAi(j, model, r.openaiKey, init));
      if (res.ok || model === r.openaiModel) return res;
      const why = await res.clone().text().catch(() => "");
      if (!modelUnavailable(res.status, why)) return res;
      blockModel(model);
      console.error(`[ai] OpenAI can't use ${model} (${res.status}); using ${r.openaiModel} for the next hour`);
      return base(OPENAI_CHAT, forOpenAi(j, r.openaiModel, r.openaiKey, init));
    };
    const pictures = hasImages(j);
    // OpenAI main: it answers; Groq only when OpenAI fails (pictures stay on OpenAI, Groq's main model can't see).
    if ((r.main ?? "openai") === "openai" && r.openaiKey && (!pictures || !r.groqKey)) {
      const first = await openai().catch((e) => { console.error("[ai] OpenAI unreachable:", e?.message); return null; });
      if (first?.ok || !r.groqKey) return first ?? new Response(JSON.stringify({ error: { message: "AI unreachable" } }), { status: 503 });
      const why = first ? await first.clone().text().catch(() => "") : "unreachable";
      if (first && !shouldFallBack(first.status, why) && first.status !== 400) return first;
      console.error(`[ai] OpenAI failed${first ? ` ${first.status}` : ""}: ${why.slice(0, 200)} — using Groq`);
      let g: Response | null = await base(GROQ_CHAT, forGroq(j, r.groqModel, r.groqKey, init)).catch(() => null);
      if (g && !g.ok && g.status === 400 && j.response_format) g = await base(GROQ_CHAT, forGroq(j, r.groqModel, r.groqKey, init, true)).catch(() => null);
      if (g && !g.ok) console.error("[ai] Groq backup failed:", g.status, (await g.clone().text().catch(() => "")).slice(0, 200));
      return g ?? first ?? new Response(JSON.stringify({ error: { message: "AI unreachable" } }), { status: 503 });
    }
    // Pictures: OpenAI sees them best; without an OpenAI key, Groq's vision model.
    if (pictures && r.openaiKey) {
      const res = await openai().catch(() => null);
      if (res && (res.ok || !r.groqKey)) return res;
      if (res) console.error("[ai] OpenAI failed on a picture:", res.status);
    }
    if (!r.groqKey) return r.openaiKey ? openai() : base(input, init);
    const gModel = pictures ? r.groqVisionModel : r.groqModel;
    let res: Response | null = await base(GROQ_CHAT, forGroq(j, gModel, r.groqKey, init)).catch((e) => { console.error("[ai] Groq unreachable:", e?.message); return null; });
    if (res && !res.ok && res.status === 400 && j.response_format) {
      // Groq's JSON check sometimes rejects an answer; the prompts ask for JSON anyway, so try once without it.
      const why = await res.clone().text().catch(() => "");
      if (/json_validate_failed|response_format|json/i.test(why)) res = await base(GROQ_CHAT, forGroq(j, gModel, r.groqKey, init, true)).catch(() => null);
    }
    if (res?.ok) return res;
    const why = res ? await res.clone().text().catch(() => "") : "unreachable";
    console.error(`[ai] Groq failed${res ? ` ${res.status}` : ""}: ${why.slice(0, 200)}${r.openaiKey ? " — using OpenAI" : ""}`);
    if (!r.openaiKey || (res && !shouldFallBack(res.status, why) && res.status !== 400)) return res ?? new Response(JSON.stringify({ error: { message: "AI unreachable" } }), { status: 503 });
    const backup = await openai().catch((e) => { console.error("[ai] OpenAI unreachable:", e?.message); return null; });
    if (backup && !backup.ok) console.error("[ai] OpenAI backup failed:", backup.status, (await backup.clone().text().catch(() => "")).slice(0, 200));
    return backup ?? res ?? new Response(JSON.stringify({ error: { message: "AI unreachable" } }), { status: 503 });
  }) as Fetch;
}

/** The Groq key under whichever name it was saved (or anything that looks like a Groq or Grok key). */
export function findBackup(env: Record<string, string | undefined>): { kind: keyof typeof BACKUPS; key: string } | undefined {
  for (const kind of ["groq", "grok"] as const) {
    for (const name of BACKUPS[kind].keys) if (env[name]?.trim()) return { kind, key: env[name]!.trim() };
  }
  for (const kind of ["groq", "grok"] as const) {
    const hit = Object.entries(env).find(([k, v]) => /grok|xai|groq/i.test(k) && BACKUPS[kind].prefix.test(v || ""));
    if (hit) return { kind, key: hit[1]! };
  }
  return undefined;
}
const groqKeyIn = (env: Record<string, string | undefined>) => {
  for (const name of BACKUPS.groq.keys) if (env[name]?.trim()) return env[name]!.trim();
  return Object.entries(env).find(([k, v]) => /groq/i.test(k) && BACKUPS.groq.prefix.test(v || ""))?.[1]?.trim() || "";
};

/** Called once when the server starts. */
/** fetch before the AI router: a request that must go to OpenAI as written, with its own key (a person's own key,
 *  server/ownAiKey.ts), never swapped for the site's. */
export let directFetch: Fetch = (...args: Parameters<Fetch>) => fetch(...args);
export function installAi(source: Record<string, string | undefined> = process.env) {
  const route: AiRoute = {
    groqKey: groqKeyIn(source),
    groqModel: source.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    groqVisionModel: source.GROQ_VISION_MODEL?.trim() || "meta-llama/llama-4-scout-17b-16e-instruct",
    openaiKey: realOpenAiKey(source.OPENAI_API_KEY),
    openaiModel: source.OPENAI_MODEL?.trim() || source.OPENAI_BACKUP_MODEL?.trim() || "gpt-4o-mini",
    openaiSmartModel: source.OPENAI_SMART_MODEL?.trim() || "gpt-5-mini",
    openaiAssistantModel: source.OPENAI_ASSISTANT_MODEL?.trim() || "gpt-4.1-mini",
    main: /^groq$/i.test(source.AI_MAIN?.trim() || "") ? "groq" : "openai",
  };
  if (!route.groqKey && !route.openaiKey) { console.log("[ai] No AI key found (GROQ_API_KEY or OPENAI_API_KEY)"); return false; }
  directFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = aiRouter(globalThis.fetch.bind(globalThis), route);
  // Features check for an OpenAI key before offering AI; with only Groq they should still work.
  if (!route.openaiKey) process.env.OPENAI_API_KEY = PLACEHOLDER;
  const groq = route.groqKey ? `Groq (${route.groqModel})` : "none";
  const openai = route.openaiKey ? `OpenAI (${route.openaiModel}; ${route.openaiSmartModel} for photos, documents and worksheets)` : "none (set OPENAI_API_KEY)";
  const openaiMain = route.main === "openai" && !!route.openaiKey;
  console.log(`[ai] Main: ${openaiMain ? openai : groq} · Backup: ${openaiMain ? groq : openai}`);
  return true;
}
/** Old name, kept for callers. */
export const installGrok = installAi;

// ---- Perplexity: live web lookups only (weather, news, scores, Podster's ad reading) ----
const PPLX_URL = "https://api.perplexity.ai/chat/completions";
let pplxKey: () => Promise<string> = async () => process.env.PERPLEXITY_API_KEY || "";
/** Where the Perplexity key comes from (the admin settings, then PERPLEXITY_API_KEY). */
export function setPerplexityKey(get: () => Promise<string>) { pplxKey = get; }
/** The site's Perplexity key ("" when there is none). */
export const perplexityKey = () => pplxKey().catch(() => "");
export function toPerplexity(init: RequestInit | undefined, model = process.env.PERPLEXITY_BACKUP_MODEL || "sonar"): string | null {
  let j: any;
  try { j = JSON.parse(String(init?.body ?? "")); } catch { return null; }
  if (!Array.isArray(j?.messages) || j.stream) return null;
  const wantsJson = j.response_format?.type === "json_object" || j.response_format?.type === "json_schema";
  // Plain text messages only, and Perplexity wants user/assistant turns to alternate after the system ones.
  const msgs: { role: string; content: string }[] = [];
  for (const m of j.messages) {
    const content = typeof m?.content === "string" ? m.content : Array.isArray(m?.content) ? m.content.filter((p: any) => p?.type === "text").map((p: any) => p.text).join("\n") : "";
    if (!content) continue;
    const role = m.role === "system" || m.role === "developer" ? "system" : m.role === "assistant" ? "assistant" : "user";
    const last = msgs[msgs.length - 1];
    if (last && last.role === role) last.content += `\n\n${content}`;
    else if (role === "system" && msgs.some((x) => x.role !== "system")) msgs.push({ role: "user", content });
    else msgs.push({ role, content });
  }
  if (!msgs.some((m) => m.role === "user")) return null;
  const note = wantsJson ? " Reply with the JSON object only: no markdown, no citation numbers like [1]." : " Don't add citation numbers like [1].";
  const sys = msgs.find((m) => m.role === "system");
  if (sys) sys.content += note; else msgs.unshift({ role: "system", content: note.trim() });
  return JSON.stringify({ model, messages: msgs, temperature: typeof j.temperature === "number" ? Math.min(1, j.temperature) : 0.2, max_tokens: Math.min(4000, Number(j.max_tokens || j.max_completion_tokens) || 2000) });
}
/** Perplexity's text cleaned up (citation numbers, code fences) and put back in an OpenAI-style reply. */
export function fromPerplexity(body: any): any {
  const text = String(body?.choices?.[0]?.message?.content ?? "").replace(/\[\d+\](?:\[\d+\])*/g, "").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "").trim();
  return { id: body?.id ?? "pplx", object: "chat.completion", model: body?.model ?? "sonar", choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: text } }], usage: body?.usage };
}
/** One JSON answer straight from Perplexity (used when Groq is out for Podster's ad reading). Throws
 *  "busy" when there's no key or it fails, so callers handle it like Groq being busy. */
export async function perplexityChat(system: string, user: string, timeoutMs = 45_000): Promise<string> {
  // The name stays for its callers; Perplexity itself is no longer used (see webAsk).
  const text = await webAsk(system, user, { json: true, timeoutMs });
  if (!text) throw new Error("busy");
  return text;
}
