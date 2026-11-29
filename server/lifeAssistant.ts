// Arise AI (shared/lifeAssistant.ts): POST /api/assistant. The app sends the chat and a short picture of the person
// (only the areas they share); the AI answers with a reply and changes for the app to make. When it needs current
// facts it asks for one look-up, then answers again: the weather from Open-Meteo (free), anything else from the
// web: Google's Gemini with Google Search (free tier), then OpenAI's web search. Only the question goes to the
// search, never the picture of the person.
// Nothing about the person is stored here: only a count of messages per day, to keep the cost in check.
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { cleanTurns, type ChatTurn } from "./hubChat";
import { webAsk } from "./aiProvider";
import { weatherFacts } from "./askLookup";
import { WEATHER_ASK } from "@shared/ariseAsks";
import { ASSISTANT_SYSTEM, claimsWithoutDoing, readAnswer, type Action } from "@shared/lifeAssistant";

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

/** One look-up: the weather from Open-Meteo (free, no key) for the place named or the one in their Weather
 *  plugin, else their time zone's city; anything else from Google, then OpenAI (webAsk). */
const webSearch = async (q: string, where: { tz?: string; place?: string }) => {
  if (WEATHER_ASK.test(q)) {
    const ask = /\b(in|for|at|near|around)\s+[A-Z]/.test(q) || !where.place ? q : `${q} in ${where.place}`;
    const w = await weatherFacts(ask, where.tz).catch(() => null);
    if (w) return `${w.facts}\n(${w.source})`;
  }
  // Google first (free tier), then OpenAI (about a cent a search). Only the question is sent.
  return webAsk("You look up current facts on the web. Answer briefly with the facts and where they're from. Plain text.", q, { timeoutMs: 30_000 });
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
    const hub = req.body?.hub === "work" ? "work" : req.body?.hub === "family" ? "family" : "life";
    const where = hub === "work"
      ? "\n\nYou're in their WorkHub (work and school). Its to-dos and notes work like LifeHub's. Its other lists use keys like \"work.meetings\", \"work.lessons\", \"work.emails\" with data_add/data_update/data_remove (look first to see their fields). Don't bring up their personal life here."
      : hub === "family" ? "\n\nYou're in their FamilyHub, shared with their family: to-dos, calendar, groceries and plugins here are the family's. Anything you remember here, the family can see." : "";
    const system = `${ASSISTANT_SYSTEM}${where}\n\nAbout them (from their Arise app, right now):\n${about || "(they chose not to share anything)"}`;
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
      // It said it did something but sent no change, or said nothing at all: asked once more, plainly.
      if (claimsWithoutDoing(answer.reply, answer.actions) || (!answer.reply && !answer.actions.length)) {
        const again = readAnswer(await call(`${extra}\n\nIMPORTANT: your last answer ${answer.reply ? "said you did something but had no actions. If they asked for a change, include the action(s) now" : "was empty"}. Reply with the JSON object only.`).catch(() => ""));
        if (again.reply || again.actions.length) answer = { ...again, search: "", look: [] };
      }
      if (!answer.reply && !answer.actions.length) { console.error("[assistant] empty answer"); return res.json({ reply: "Sorry, I didn't catch that. Could you say it another way?", actions: [], searched, looked }); }
      await deps.upsertSetting(usageKey(userId), JSON.stringify({ day, count: used + 1 })).catch(() => {});
      const actions: Action[] = answer.actions;
      return res.json({ reply: answer.reply, actions, searched, looked, left: Math.max(0, ASSISTANT_DAILY_LIMIT - used - 1) });
    } catch (e: any) {
      return res.status(503).json({ message: e?.message === "busy" ? "Arise AI is busy. Try again in a minute." : "Arise AI couldn't answer right now. Try again." });
    }
  });
}
