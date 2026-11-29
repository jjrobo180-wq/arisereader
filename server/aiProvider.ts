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
// sites) is untouched. Perplexity is used only for live web lookups (perplexityChat), never as a fallback.
const OPENAI_CHAT = "https://api.openai.com/v1/chat/completions";
const GROQ_CHAT = "https://api.groq.com/openai/v1/chat/completions";
const PLACEHOLDER = "routed-to-grok"; // the name other features check for

type Fetch = typeof fetch;
export type AiRoute = { groqKey: string; groqModel: string; groqVisionModel: string; openaiKey: string; openaiModel: string; /** Photos, documents and long writing (worksheets): the smarter model. */ openaiSmartModel?: string; /** Which answers first. */ main?: "openai" | "groq" };

/** Work that goes to the smarter model: a photo or document, a long answer (a worksheet, a lesson plan), or a lot
 *  to read (a long document pasted in). Everyday chat, Arise AI included, stays on the everyday model. */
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

/** A fetch that sends OpenAI chat requests to Groq, then OpenAI as the backup; everything else untouched. */
export function aiRouter(base: Fetch, r: AiRoute): Fetch {
  return (async (input: Parameters<Fetch>[0], init?: RequestInit) => {
    if (!urlOf(input).startsWith(OPENAI_CHAT)) return base(input, init);
    let j: any;
    try { j = JSON.parse(String(init?.body ?? "")); } catch { return base(input, init); }
    const openai = () => base(OPENAI_CHAT, forOpenAi(j, r.openaiSmartModel && needsSmart(j) ? r.openaiSmartModel : r.openaiModel, r.openaiKey, init));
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
    const model = pictures ? r.groqVisionModel : r.groqModel;
    let res: Response | null = await base(GROQ_CHAT, forGroq(j, model, r.groqKey, init)).catch((e) => { console.error("[ai] Groq unreachable:", e?.message); return null; });
    if (res && !res.ok && res.status === 400 && j.response_format) {
      // Groq's JSON check sometimes rejects an answer; the prompts ask for JSON anyway, so try once without it.
      const why = await res.clone().text().catch(() => "");
      if (/json_validate_failed|response_format|json/i.test(why)) res = await base(GROQ_CHAT, forGroq(j, model, r.groqKey, init, true)).catch(() => null);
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
export function installAi(source: Record<string, string | undefined> = process.env) {
  const route: AiRoute = {
    groqKey: groqKeyIn(source),
    groqModel: source.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    groqVisionModel: source.GROQ_VISION_MODEL?.trim() || "meta-llama/llama-4-scout-17b-16e-instruct",
    openaiKey: realOpenAiKey(source.OPENAI_API_KEY),
    openaiModel: source.OPENAI_MODEL?.trim() || source.OPENAI_BACKUP_MODEL?.trim() || "gpt-4o-mini",
    openaiSmartModel: source.OPENAI_SMART_MODEL?.trim() || "gpt-5-mini",
    main: /^groq$/i.test(source.AI_MAIN?.trim() || "") ? "groq" : "openai",
  };
  if (!route.groqKey && !route.openaiKey) { console.log("[ai] No AI key found (GROQ_API_KEY or OPENAI_API_KEY)"); return false; }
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
  const key = await pplxKey().catch(() => "");
  if (!key) throw new Error("busy");
  const body = toPerplexity({ body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], response_format: { type: "json_object" }, temperature: 0, max_tokens: 4000 }) });
  const res = await fetch(PPLX_URL, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: body!, signal: AbortSignal.timeout(timeoutMs) }).catch(() => null);
  if (!res || !res.ok) { if (res) console.error("[ai] backup failed:", res.status, (await res.text().catch(() => "")).slice(0, 200)); throw new Error("busy"); }
  const text = fromPerplexity(await res.json().catch(() => null)).choices[0].message.content;
  if (!text) throw new Error("busy");
  return text;
}
