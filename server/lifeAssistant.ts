// Arise AI (shared/lifeAssistant.ts): POST /api/assistant. The app sends the chat and a short picture of the person
// (only the areas they share); the AI answers with a reply and changes for the app to make. When it needs current
// facts it asks for one look-up, then answers again: the weather from Open-Meteo (free), anything else from the
// web: Google's Gemini with Google Search (free tier), then OpenAI's web search, then Perplexity. Only the
// question goes to the search, never the picture of the person.
// Nothing about the person is stored here: only a count of messages per day, to keep the cost in check.
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { cleanTurns, type ChatTurn } from "./hubChat";
import { perplexityChat, perplexityKey, realOpenAiKey } from "./aiProvider";
import { weatherFacts } from "./askLookup";
import { WEATHER_ASK } from "@shared/ariseAsks";
import { ASSISTANT_SYSTEM, readAnswer, type Action } from "@shared/lifeAssistant";

export const ASSISTANT_DAILY_LIMIT = 100;
const limiter = createAttemptLimiter({ max: 40, windowMs: 10 * 60_000 });

export type AssistantAsk = (messages: { role: "system" | "user" | "assistant"; content: string }[], json: boolean) => Promise<string>;

/** The site's AI (OpenAI's chat endpoint; server/aiProvider.ts sends it on to the backup when OpenAI is off). */
export const assistantAsk: AssistantAsk = async (messages, json) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.4, max_tokens: 1000, messages, ...(json ? { response_format: { type: "json_object" } } : {}) }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // A model that can't do JSON mode: the caller tries once more without it.
    if (json && res.status === 400 && /response_format|json/i.test(body)) throw new Error("no-json");
    console.error("[assistant] AI failed:", res.status);
    throw new Error(res.status === 429 ? "busy" : "failed");
  }
  const payload: any = await res.json().catch(() => null);
  return String(payload?.choices?.[0]?.message?.content || "").trim();
};

export type AssistantDeps = {
  getSetting: (key: string) => Promise<string>;
  upsertSetting: (key: string, value: string) => Promise<void>;
  ask?: AssistantAsk;
  search?: (query: string, where: { tz?: string; place?: string }) => Promise<string>;
  configured?: () => boolean;
};

/** Google's Gemini with Google Search (free tier: about 500 searches a day). Only the question is sent, never
 *  the picture of the person. GEMINI_API_KEY (or GOOGLE_AI_KEY), from aistudio.google.com. */
async function geminiWeb(q: string): Promise<string> {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_KEY || "").trim();
  if (!key) return "";
  const model = process.env.GEMINI_SEARCH_MODEL || "gemini-2.5-flash-lite";
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: `Look this up on the web and answer briefly with the current facts and where they're from: ${q}` }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 700, temperature: 0.2 } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) { console.error("[assistant] Google search failed:", res.status, (await res.text().catch(() => "")).slice(0, 200)); return ""; }
    const j: any = await res.json();
    const text = (j?.candidates?.[0]?.content?.parts ?? []).map((p: any) => String(p?.text ?? "")).join("").trim();
    const sites = (j?.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []).map((c: any) => c?.web?.title).filter(Boolean).slice(0, 4);
    return text ? `${text}${sites.length ? `\n(Sources: ${sites.join(", ")})` : ""}` : "";
  } catch (e: any) { console.error("[assistant] Google search failed:", e?.message); return ""; }
}

/** OpenAI's web search (the Responses API's web_search tool): current facts, with where they're from. */
async function openAiWeb(q: string): Promise<string> {
  const key = realOpenAiKey(process.env.OPENAI_API_KEY);
  if (!key) return "";
  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OPENAI_SEARCH_MODEL || "gpt-4o-mini", tools: [{ type: "web_search" }], input: `Look this up on the web and answer briefly with the current facts and where they're from: ${q}`, max_output_tokens: 700 }),
      signal: AbortSignal.timeout(40_000),
    });
    if (!res.ok) { console.error("[assistant] web search failed:", res.status, (await res.text().catch(() => "")).slice(0, 200)); return ""; }
    const j: any = await res.json();
    if (typeof j?.output_text === "string") return j.output_text;
    return (Array.isArray(j?.output) ? j.output : []).flatMap((o: any) => o?.content || []).filter((c: any) => c?.type === "output_text").map((c: any) => String(c.text || "")).join("\n");
  } catch (e: any) { console.error("[assistant] web search failed:", e?.message); return ""; }
}

/** One look-up: the weather from Open-Meteo (free, no key) for the place named or the one in their Weather
 *  plugin, else their time zone's city; anything else from OpenAI's web search, then Perplexity. */
const webSearch = async (q: string, where: { tz?: string; place?: string }) => {
  if (WEATHER_ASK.test(q)) {
    const ask = /\b(in|for|at|near|around)\s+[A-Z]/.test(q) || !where.place ? q : `${q} in ${where.place}`;
    const w = await weatherFacts(ask, where.tz).catch(() => null);
    if (w) return `${w.facts}\n(${w.source})`;
  }
  // Google first (free), then OpenAI (about a cent a search), then Perplexity.
  const google = await geminiWeb(q);
  if (google.trim()) return google;
  const web = await openAiWeb(q);
  if (web.trim()) return web;
  if (!(await perplexityKey())) return "";
  return perplexityChat("Answer briefly with the current facts and name your sources. Plain text.", q, 30_000).catch(() => "");
};

export function registerAssistantRoutes(app: Express, auth: RequestHandler, deps: AssistantDeps) {
  const ask = deps.ask ?? assistantAsk;
  const search = deps.search ?? webSearch;
  const configured = deps.configured ?? (() => !!process.env.OPENAI_API_KEY);
  const usageKey = (id: number) => `assistant_usage_u${id}`;

  app.post("/api/assistant", auth, async (req: any, res) => {
    if (!configured()) return res.status(503).json({ message: "Arise AI isn't set up on this site yet." });
    const userId = Number(req.user?.id);
    if (!userId) return res.status(401).json({ message: "Sign in to use Arise AI." });
    const turns: ChatTurn[] = cleanTurns(req.body?.messages);
    if (!turns.length) return res.status(400).json({ message: "Type a message first." });
    const who = `asst-u${userId}`;
    const wait = limiter.retryAfter(who);
    if (wait > 0) { res.set("Retry-After", String(Math.ceil(wait / 1000))); return res.status(429).json({ message: `You've sent a lot of messages. Try again in ${waitWords(wait)}.` }); }

    const day = typeof req.body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.body.today) ? req.body.today : new Date().toISOString().slice(0, 10);
    let used = 0;
    try { const u = JSON.parse((await deps.getSetting(usageKey(userId))) || "null"); used = u?.day === day ? Number(u.count) || 0 : 0; } catch { used = 0; }
    if (used >= ASSISTANT_DAILY_LIMIT) return res.status(429).json({ message: `You've sent ${ASSISTANT_DAILY_LIMIT} messages to Arise AI today. It's ready again tomorrow.`, code: "assistant_limit" });
    limiter.fail(who);

    // Kept small: the backup AI allows about 8,000 words a minute, and every message carries the picture.
    const about = typeof req.body?.about === "string" ? req.body.about.replace(/\u0000/g, "").slice(0, 10000) : "";
    // Each plugin's detail, sent only when the AI asks to look at it (keeps every message small and fast).
    const more: Record<string, string> = {};
    if (req.body?.more && typeof req.body.more === "object") for (const [k, v] of Object.entries(req.body.more).slice(0, 200)) if (typeof v === "string" && /^[\w.]{1,40}$/.test(k)) more[k] = v.slice(0, 30000);
    const system = `${ASSISTANT_SYSTEM}\n\nAbout them (from their Arise app, right now):\n${about || "(they chose not to share anything)"}`;
    // No JSON mode: some AIs fail outright when their JSON doesn't parse; readAnswer finds the JSON in the text.
    // If a call fails, it's tried once more with less: the start of the picture and only the last few messages.
    const recent = turns.slice(-8);
    const call = async (extra: string) => {
      try { return await ask([{ role: "system" as const, content: system + extra }, ...recent], false); }
      catch (e: any) {
        if (e?.message === "busy") throw e;
        const small = `${ASSISTANT_SYSTEM}\n\nAbout them (shortened):\n${about.slice(0, 4000)}${extra.slice(0, 3000)}`;
        return ask([{ role: "system" as const, content: small }, ...recent.slice(-3)], false);
      }
    };
    try {
      let extra = "";
      let answer = readAnswer(await call(extra));
      let searched = "";
      const looked: string[] = [];
      // Up to two more rounds: looking at plugin data and/or one web search, then the real answer.
      for (let round = 0; round < 2 && (answer.look.length || answer.search); round++) {
        const parts: string[] = [];
        const want = answer.look.filter((k) => !looked.includes(k));
        for (const k of want) { looked.push(k); parts.push(more[k] ? `Their ${k}:\n${more[k].slice(0, Math.floor(7000 / want.length))}` : `There is no "${k}" data.`); }
        if (answer.search && !searched) {
          searched = answer.search;
          const found = await search(answer.search, { tz: typeof req.body?.tz === "string" ? req.body.tz.slice(0, 60) : undefined, place: typeof req.body?.place === "string" ? req.body.place.slice(0, 80) : undefined });
          parts.push(found ? `Web search results for "${answer.search}":\n${found.slice(0, 3000)}` : "A web search wasn't possible right now; answer from what you know and say it may not be current.");
        }
        if (!parts.length) break;
        extra += `\n\n${parts.join("\n\n")}`.slice(0, 9000);
        answer = readAnswer(await call(`${extra}\n\nNow answer them${round === 1 ? "; don't ask to look or search again" : ""}.`));
      }
      if (!answer.reply && !answer.actions.length) return res.status(503).json({ message: "No answer came back. Try again." });
      await deps.upsertSetting(usageKey(userId), JSON.stringify({ day, count: used + 1 })).catch(() => {});
      const actions: Action[] = answer.actions;
      return res.json({ reply: answer.reply, actions, searched, looked, left: Math.max(0, ASSISTANT_DAILY_LIMIT - used - 1) });
    } catch (e: any) {
      return res.status(503).json({ message: e?.message === "busy" ? "Arise AI is busy. Try again in a minute." : "Arise AI couldn't answer right now. Try again." });
    }
  });
}
