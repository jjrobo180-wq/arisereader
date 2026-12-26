// Arise Intelligence (shared/lifeAssistant.ts): POST /api/assistant. The app sends the chat and a short picture of the person
// (only the areas they share); the AI answers with a reply and changes for the app to make. When it needs current
// facts it asks for one look-up, then answers again: the weather from Open-Meteo (free), anything else from the
// web: Google's Gemini with Google Search (free tier), then OpenAI's web search. Only the question goes to the
// search, never the picture of the person.
// Nothing about the person is stored here: only a count of messages per day, to keep the cost in check.
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { cleanTurns, type ChatTurn } from "./hubChat";
import { webAsk } from "./aiProvider";
import { HubFileError, hubFileText } from "./hubFiles";
import { fetchPageText } from "./pageText";
import { htmlToText } from "../shared/hubInbox";
import { weatherFacts } from "./askLookup";
import { WEATHER_ASK } from "@shared/ariseAsks";
import { guideFor, guideLooks } from "../shared/ariKnowledge";
import { ASSISTANT_SYSTEM, isRemoval, removalAsked, aboutPlugins, agreedReminder, claimsWithoutDoing, galleryEntries, isKnowledgeQuestion, isQuestion, readAnswer, unknownPlugins, type Action } from "@shared/lifeAssistant";
import { isAiApp } from "@shared/appActions";
import { FACT_CHECK_SYSTEM, aboutTheirData, knownFacts, madeUpFacts, readVerdict } from "./factCheck";

export const ASSISTANT_DAILY_LIMIT = 100;
const limiter = createAttemptLimiter({ max: 40, windowMs: 10 * 60_000 });

export type AssistantAsk = (messages: { role: "system" | "user" | "assistant"; content: string | any[] }[], json: boolean, opts?: { careful?: boolean }) => Promise<string>;

/** Questions where a wrong number hurts (money, totals, health numbers, "how much / how many") and corrections
 *  ("that's wrong"): answered by the smarter model, so it gets them right. */
export const needsCareful = (text: string) =>
  // Any factual question (about their things or the world) gets the careful model: a wrong fact is never cheap.
  (isQuestion(text) && (isKnowledgeQuestion(text) || aboutTheirData(text) || /^\s*(who|whom|whose|what|when|where|which|how (many|much|long|old|far|big|tall|fast|often))\b/i.test(text)))
  || /\b(money|budget|budgets|bills?|spend|spent|spending|income|paycheck|pay ?day|salary|save|saving|savings|debt|owe|loan|rent|mortgage|expenses?|afford|left|over-?planned|calorie|calories|protein|macros|weight|steps|how (much|many)|total|average|percent|%|\$)/i.test(text)
  || /\b(that'?s|thats|this is|you'?re|your|it'?s|its) (false|wrong|not (right|true|correct)|incorrect|off)\b|\bwrong\b|\bnot true\b/i.test(text);

const norm = (raw: string) => { const n = Number(raw.replace(/[,$\s]/g, "")); return Number.isFinite(n) ? n.toFixed(2) : ""; };
/** Every number in a text, so the dollar amounts in an answer can be checked against them. */
export const numbersIn = (text: string): Set<string> => new Set((text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(norm).filter(Boolean));
/** Dollar amounts in an answer that aren't anywhere in what the AI was given (their data, what it looked at, their own
 *  messages): made up, or worked out wrong. */
export function madeUpAmounts(reply: string, known: Set<string>): string[] {
  const out: string[] = [];
  for (const m of reply.match(/\$\s?\d[\d,]*(?:\.\d+)?/g) ?? []) { const v = norm(m); if (v && !known.has(v) && !out.includes(m.replace(/\s/g, ""))) out.push(m.replace(/\s/g, "")); }
  return out;
}

/** Files sent with a message: photos and screenshots (as pictures), PDFs (as files the AI reads), and Word,
 *  Excel, CSV, text, Markdown, JSON and web pages (their text). Up to 6, 15 MB each. */
export type AssistantFile = { name: string; type: string; data: string };
const IMAGE = /^data:image\/(png|jpe?g|webp|gif);base64,/i;
const PDF = /^data:application\/pdf;base64,/i;
export function readFiles(raw: unknown): { parts: any[]; text: string; names: string[]; problems: string[] } {
  const parts: any[] = []; const texts: string[] = []; const names: string[] = []; const problems: string[] = [];
  for (const f of (Array.isArray(raw) ? raw : []).slice(0, 6) as AssistantFile[]) {
    const name = String(f?.name || "file").replace(/[^\w .()-]/g, "").slice(0, 80) || "file";
    const data = typeof f?.data === "string" ? f.data : "";
    if (!data || data.length > 21_000_000) { problems.push(`${name}: too big (15 MB at most)`); continue; }
    if (IMAGE.test(data)) { parts.push({ type: "image_url", image_url: { url: data, detail: "high" } }); names.push(name); continue; }
    if (PDF.test(data)) { parts.push({ type: "file", file: { filename: /\.pdf$/i.test(name) ? name : `${name}.pdf`, file_data: data } }); names.push(name); continue; }
    const comma = data.indexOf(",");
    const buf = Buffer.from(comma >= 0 ? data.slice(comma + 1) : data, "base64");
    try {
      const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
      const asText = ["json", "html", "htm", "xml", "log", "rtf", "js", "ts", "py"].includes(ext) ? hubFileText({ name: `${name}.txt`, data: buf }, 40_000) : hubFileText({ name, data: buf }, 40_000);
      const t = ext === "html" || ext === "htm" ? htmlToText(asText) : asText;
      texts.push(`--- ${name} ---\n${t.slice(0, 40_000)}`); names.push(name);
    } catch (e: any) { problems.push(`${name}: ${e instanceof HubFileError ? e.message : "couldn't be read"}`); }
  }
  return { parts, text: texts.join("\n\n"), names, problems };
}

/** Links in what they typed (up to 2), so the AI can read the page. */
export const linksIn = (text: string) => [...new Set((text.match(/https?:\/\/[^\s<>"')]+/g) ?? []).map((u) => u.replace(/[.,;:!?]+$/, "")))].slice(0, 2);

/** The site's AI (OpenAI's chat endpoint; server/aiProvider.ts sends it on to the backup when OpenAI is off). */
export const assistantAsk: AssistantAsk = async (messages, json, opts) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    // Careful answers ask for room to think (max_tokens 4000), which server/aiProvider.ts needsSmart sends to the
    // smarter model; everyday ones stay fast. Low temperature: fewer guesses.
    body: JSON.stringify({ model: "arise-ai", temperature: 0.2, max_tokens: opts?.careful ? 4000 : 1200, messages, ...(json ? { response_format: { type: "json_object" } } : {}) }),
    signal: AbortSignal.timeout(opts?.careful ? 90_000 : 60_000),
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
  /** A premium plugin's saved data ({ data, updatedAt } as saved by /api/app-data), and which apps they have. */
  readAppData?: (userId: number, app: string) => Promise<string | null>;
  listApps?: (userId: number) => Promise<string[]>;
  /** Their own OpenAI key's ask (server/ownAiKey.ts), or null to use the site's AI. */
  ownAsk?: (userId: number) => Promise<AssistantAsk | null>;
  /** What to tell them when their own key failed (deleted, out of credit), or null. */
  ownTrouble?: (e: unknown) => string | null;
};

/** Where a web answer came from: the first site or source named in the search results ("weather.gov", "(Open-Meteo)"). */
export function sourceOf(found: string): string {
  const url = found.match(/https?:\/\/(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/i);
  if (url) return url[1];
  const domain = found.match(/\b(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|gov|net|edu|io|co|us|uk|news|tv))\b/i);
  if (domain) return domain[1];
  const paren = found.trim().split("\n").pop()?.match(/^\(([^()]{3,80})\)$/);
  if (paren) return paren[1];
  const named = found.match(/\b(?:according to|source:|from|per|reported by)\s+([A-Z][\w&.' -]{2,40})/);
  return named ? named[1].trim().replace(/[.,;:]+$/, "") : "";
}
/** A reply with web facts names where they're from: if it doesn't already, the source is added at the end. */
export function withSource(reply: string, found: string): string {
  if (!found || !reply) return reply;
  const src = sourceOf(found);
  if (src && reply.toLowerCase().includes(src.toLowerCase())) return reply;
  if (/\b(source|according to|per [A-Z]|reported by)\b/i.test(reply) && !src) return reply;
  return `${reply}\n\nSource: ${src || "a web search (it may not be current)"}`;
}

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
  const askSite = deps.ask ?? assistantAsk;
  const search = deps.search ?? webSearch;
  const configured = deps.configured ?? (() => !!process.env.OPENAI_API_KEY);
  const usageKey = (id: number) => `assistant_usage_u${id}`;

  app.post("/api/assistant", auth, async (req: any, res) => {
    if (!configured()) return res.status(503).json({ message: "Arise Intelligence isn't set up on this site yet." });
    const userId = Number(req.user?.id);
    if (!userId) return res.status(401).json({ message: "Sign in to use Arise Intelligence." });
    // Their own OpenAI key (server/ownAiKey.ts): Ari answers with it, and the daily limit doesn't apply (OpenAI bills them).
    const own = deps.ownAsk ? await deps.ownAsk(userId).catch(() => null) : null;
    const ask = own ?? askSite;
    const turns: ChatTurn[] = cleanTurns(req.body?.messages);
    if (!turns.length) return res.status(400).json({ message: "Type a message first." });
    const who = `asst-u${userId}`;
    const wait = limiter.retryAfter(who);
    if (wait > 0) { res.set("Retry-After", String(Math.ceil(wait / 1000))); return res.status(429).json({ message: `You've sent a lot of messages. Try again in ${waitWords(wait)}.` }); }

    const day = typeof req.body?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.body.today) ? req.body.today : new Date().toISOString().slice(0, 10);
    let used = 0;
    try { const u = JSON.parse((await deps.getSetting(usageKey(userId))) || "null"); used = u?.day === day ? Number(u.count) || 0 : 0; } catch { used = 0; }
    if (!own && used >= ASSISTANT_DAILY_LIMIT) return res.status(429).json({ message: `You've sent ${ASSISTANT_DAILY_LIMIT} messages to Arise Intelligence today. It's ready again tomorrow.`, code: "assistant_limit" });
    limiter.fail(who);

    // Room for everything about them (30,000 characters): a cut-off picture meant answers missing what came last.
    const about = typeof req.body?.about === "string" ? req.body.about.replace(/\u0000/g, "").slice(0, 30000) : "";
    // Each plugin's detail, sent only when the AI asks to look at it (keeps every message small and fast).
    const more: Record<string, string> = {};
    if (req.body?.more && typeof req.body.more === "object") for (const [k, v] of Object.entries(req.body.more).slice(0, 200)) if (typeof v === "string" && /^[\w.]{1,40}$/.test(k) && !k.startsWith("guide")) more[k] = v.slice(0, 30000);
    // Ari's knowledge base (shared/ariKnowledge.ts), from the server only: "guide" and "guide.<topic>".
    Object.assign(more, guideLooks());
    const hub = req.body?.hub === "work" ? "work" : req.body?.hub === "family" ? "family" : "life";
    const where = hub === "work"
      ? "\n\nYou're in their WorkHub (work and school). Its to-dos and notes work like LifeHub's. Its other lists use keys like \"work.meetings\", \"work.lessons\", \"work.emails\" with data_add/data_update/data_remove (look first to see their fields). Don't bring up their personal life here."
      : hub === "family" ? "\n\nYou're in their FamilyHub, shared with their family: to-dos, calendar, groceries and plugins here are the family's. Anything you remember here, the family can see." : "";
    // Their premium plugins (Potty Training and the rest): named here so the AI knows it can act in them, with
    // Potty Training's children and its running reminder, since "she just ate" needs no look first.
    const appData = async (id: string): Promise<any> => { try { const raw = await deps.readAppData?.(userId, id); return raw ? JSON.parse(raw).data ?? null : null; } catch { return null; } };
    let apps: string[] = [];
    try { apps = ((await deps.listApps?.(userId)) || []).filter(isAiApp); } catch { apps = []; }
    // Plus the ones they've added that have nothing saved yet (sent by the app).
    if (Array.isArray(req.body?.apps)) for (const a of req.body.apps.slice(0, 80)) if (typeof a === "string" && isAiApp(a) && !apps.includes(a)) apps.push(a);
    apps = apps.slice(0, 80);
    let appsLine = "";
    if (apps.length) {
      const bits: string[] = [];
      for (const id of apps) {
        if (id !== "pro-potty") { bits.push(id); continue; }
        const d = await appData(id);
        const kids = Array.isArray(d?.kids) ? d.kids.map((k: any) => `${String(k?.name || "").slice(0, 30)}${k?.id === d.cur ? " (current)" : ""}`).filter(Boolean) : [];
        const t = d?.timer && Number(d.timer.endAt) > Date.now() ? `reminder running, ${Math.max(1, Math.round((Number(d.timer.endAt) - Date.now()) / 60_000))} min left` : "no reminder running";
        bits.push(`pro-potty (Potty Training: ${kids.length ? `children ${kids.join(", ")}` : "no child set up yet"}; ${t})`);
      }
      appsLine = `\n\nTheir premium plugins: ${bits.join("; ")}. Look at ["app:<id>"] to see one's data.`;
    }
    const system = `${ASSISTANT_SYSTEM}${where}\n\nAbout them (from their Arise app, right now):\n${about || "(they chose not to share anything)"}${appsLine}`;
    // No JSON mode: some AIs fail outright when their JSON doesn't parse; readAnswer finds the JSON in the text.
    // If a call fails, it's tried once more with less: the start of the picture and only the last few messages.
    // What they attached and linked, with their newest message: pictures and PDFs for the AI to see, the rest as text.
    const files = readFiles(req.body?.files);
    const last = turns[turns.length - 1];
    const pages: string[] = [];
    for (const url of last?.role === "user" ? linksIn(last.content) : []) {
      try { const pg = await fetchPageText(url); pages.push(`--- ${pg.title || url} (${url}) ---\n${pg.text.slice(0, 15_000)}`); }
      catch (e: any) { pages.push(`--- ${url} ---\n(The page couldn't be opened: ${String(e?.message || "unreachable").slice(0, 120)})`); }
    }
    const attached = [files.text, ...pages].filter(Boolean).join("\n\n");
    const withFiles = (t: ChatTurn[]) => {
      if (!files.parts.length && !attached && !files.problems.length) return t;
      const lastUser = t[t.length - 1];
      const note = `${lastUser.content}${attached ? `\n\n[What they attached or linked]\n${attached}` : ""}${files.problems.length ? `\n\n[Couldn't read: ${files.problems.join("; ")}]` : ""}`;
      return [...t.slice(0, -1), { role: "user" as const, content: files.parts.length ? [{ type: "text", text: note }, ...files.parts] : note }];
    };
    const recent = withFiles(turns.slice(-8)) as any[];
    const lastText = typeof last?.content === "string" ? last.content : "";
    const careful = last?.role === "user" && needsCareful(lastText);
    const call = async (extra: string) => {
      try { return await ask([{ role: "system" as const, content: system + extra }, ...recent], false, { careful }); }
      catch (e: any) {
        if (e?.message === "busy") throw e;
        const small = `${ASSISTANT_SYSTEM}\n\nAbout them (shortened):\n${about.slice(0, 4000)}${extra.slice(0, 3000)}`;
        return ask([{ role: "system" as const, content: small }, ...recent.slice(-3)], false, { careful });
      }
    };
    try {
      let extra = "";
      const looked: string[] = [];
      // About plugins: the real Plugin Store list goes in from the start, so it never suggests or adds one that
      // doesn't exist (it skipped looking and made names and ids up, Dec 12, 2026).
      const beforeTurn = turns[turns.length - 2];
      const lastReply = beforeTurn?.role === "assistant" && typeof beforeTurn.content === "string" ? beforeTurn.content : "";
      const gallery = galleryEntries(more.gallery);
      if (more.gallery && last?.role === "user" && aboutPlugins(lastText, lastReply)) { extra = `\n\nTheir gallery:\n${more.gallery.slice(0, 30000)}\nIf you suggest or add any plugin, use ONLY plugins from this list, by these exact names and ids.`; looked.push("gallery"); }
      // About Arise itself: the guide's topics for this question go in from the start, so answers about plans,
      // prices, plugins and settings come from the app's own facts, not a guess (Dec 13, 2026).
      const topics = last?.role === "user" ? guideFor(lastText) : [];
      if (topics.length) { extra += `\n\nFrom the Arise guide (facts about the app; answer questions about Arise only from these or other guide topics):\n${topics.map((t) => `[guide.${t.id}] ${t.text}`).join("\n")}`; }
      let answer = readAnswer(await call(extra));
      let searched = "";
      let found = "";
      // Up to two more rounds: looking at plugin data and/or one web search, then the real answer.
      for (let round = 0; round < 2 && (answer.look.length || answer.search); round++) {
        const parts: string[] = [];
        const want = answer.look.filter((k) => !looked.includes(k));
        for (const k of want) {
          looked.push(k);
          // A premium plugin's data, read here on the server: "app:pro-potty".
          if (k.startsWith("app:") && isAiApp(k.slice(4))) {
            const d = await appData(k.slice(4));
            parts.push(d !== null ? `Their ${k.slice(4)} data (JSON):\n${JSON.stringify(d).slice(0, Math.floor(30000 / want.length))}` : `They have no "${k.slice(4)}" data yet.`);
            continue;
          }
          if (k === "guide" || k.startsWith("guide.")) { parts.push(more[k] ? `The Arise guide${k === "guide" ? "" : ` (${k})`}:\n${more[k].slice(0, Math.floor(30000 / want.length))}` : `The guide has no "${k}" topic. If nothing in the guide covers it, say you're not sure.`); continue; }
          parts.push(more[k] ? `Their ${k}:\n${more[k].slice(0, Math.floor(30000 / want.length))}` : `There is no "${k}" data.`);
        }
        if (answer.search && !searched) {
          searched = answer.search;
          found = await search(answer.search, { tz: typeof req.body?.tz === "string" ? req.body.tz.slice(0, 60) : undefined, place: typeof req.body?.place === "string" ? req.body.place.slice(0, 80) : undefined });
          parts.push(found ? `Web search results for "${answer.search}":\n${found.slice(0, 3000)}\nSay where these facts are from (name the site or source) in your reply.` : "A web search wasn't possible right now; answer from what you know and say it may not be current.");
        }
        if (!parts.length) break;
        extra += `\n\n${parts.join("\n\n")}`.slice(0, 40000);
        answer = readAnswer(await call(`${extra}\n\nNow answer them${round === 1 ? "; don't ask to look or search again" : ""}.`));
      }
      // The fact check (server/factCheck.ts), up to two rounds: every dollar amount, time and date must be in what it
      // was given, and for a question about their own things a second AI reads their data and the answer and lists any
      // claim the data doesn't back. Anything flagged is written again from their data only.
      const given = `${about}\n${extra}\n${turns.filter((t) => t.role === "user").map((t) => (typeof t.content === "string" ? t.content : "")).join("\n")}\n${attached}`;
      const known = knownFacts(given, day);
      const checkAbout = last?.role === "user" && aboutTheirData(lastText);
      const problems = async (reply: string): Promise<string[]> => {
        if (!reply) return [];
        const exact = madeUpFacts(reply, known).map((x) => `"${x}" isn't anywhere in their data`);
        if (exact.length || !checkAbout) return exact;
        const verdict = await ask([{ role: "system" as const, content: FACT_CHECK_SYSTEM },
          { role: "user" as const, content: `Their data (today is ${day}):\n${given.slice(0, 80_000)}\n\nTheir question: ${lastText.slice(0, 2000)}\n\nThe answer to check:\n${reply}` }], true, { careful }).catch(() => "");
        return readVerdict(verdict);
      };
      for (let round = 0; round < 2; round++) {
        const wrong = await problems(answer.reply);
        if (!wrong.length) break;
        console.error(`[assistant] fact check round ${round + 1}: ${wrong.join(" | ").slice(0, 400)}`);
        const fixed = readAnswer(await call(`${extra}\n\nIMPORTANT: your answer had things their data doesn't back:\n${wrong.map((w) => `- ${w}`).join("\n")}\nAnswer again using ONLY what's written above about them (copy numbers, dates, times and names exactly; don't add, subtract or estimate). If what they want isn't there, look at the right data or say you don't have it. Reply with the JSON object only.`).catch(() => ""));
        if (!fixed.reply && !fixed.actions.length) break;
        answer = { ...fixed, search: "", look: [] };
      }
      // A plugin it tried to add or remove that isn't in the Plugin Store: asked once more with the real list, and anything
      // still made up is dropped, so it never says "I'll add X" for something that doesn't exist.
      if (gallery.length && unknownPlugins(answer.actions, gallery).length) {
        const bad = unknownPlugins(answer.actions, gallery);
        console.error(`[assistant] made-up plugin ids: ${bad.join(", ").slice(0, 200)}`);
        const withList = looked.includes("gallery") ? extra : `${extra}\n\nTheir gallery:\n${more.gallery.slice(0, 30000)}`;
        const again = readAnswer(await call(`${withList}\n\nIMPORTANT: these plugin ids aren't in the Plugin Store: ${bad.join(", ")}. Answer again: add only plugins from the gallery above, by their exact id, and only name plugins that are in it. If nothing there fits, say so.`).catch(() => ""));
        if (again.reply || again.actions.length) answer = { ...again, search: "", look: [] };
        const still = unknownPlugins(answer.actions, gallery);
        if (still.length) answer = { ...answer, actions: answer.actions.filter((x) => !((x.type === "add_plugin" || x.type === "remove_plugin") && still.includes(x.id))) };
      }
      // It said it did something but sent no change, or said nothing at all: asked once more, plainly.
      if (claimsWithoutDoing(answer.reply, answer.actions) || (!answer.reply && !answer.actions.length)) {
        const again = readAnswer(await call(`${extra}\n\nIMPORTANT: your last answer ${answer.reply ? "said you did something but had no actions. If they asked for a change, include the action(s) now" : "was empty"}. Reply with the JSON object only.`).catch(() => ""));
        if (again.reply || again.actions.length) answer = { ...again, search: "", look: [] };
      }
      // "Sure" to its own offer to remind them, and still no reminder: made here, so a yes is never met with "I can't".
      if (!answer.actions.some((x) => x.type === "add_task")) {
        const before = turns[turns.length - 2];
        const r = agreedReminder(lastText, before?.role === "assistant" && typeof before.content === "string" ? before.content : "", about);
        if (r) answer = { ...answer, actions: [...answer.actions, r.action], reply: `Done. "${r.action.title}" is on your list ${r.when}, and you'll get a reminder then.` };
      }
      if (!answer.reply && !answer.actions.length) { console.error("[assistant] empty answer"); return res.json({ reply: "Sorry, I didn't catch that. Could you say it another way?", actions: [], searched, looked, show: [] }); }
      if (!own) await deps.upsertSetting(usageKey(userId), JSON.stringify({ day, count: used + 1 })).catch(() => {});
      // Still promising something with nothing behind it: say so plainly instead of pretending.
      if (claimsWithoutDoing(answer.reply, answer.actions)) answer = { ...answer, reply: "I can't do that from here yet, so nothing changed. You can do it in the app itself, and I'll tell the team it's something you want me to do." };
      let actions: Action[] = answer.actions;
      let said = answer.reply;
      // Nothing is taken away unless they asked: a removal they didn't ask for is held back, and Ari asks first.
      if (actions.some(isRemoval) && !removalAsked(lastText, lastReply)) {
        const kept = actions.filter((x) => !isRemoval(x));
        console.error(`[assistant] held back ${actions.length - kept.length} removal(s) nobody asked for`);
        actions = kept;
        said = `${kept.length ? "I did the rest. " : ""}Before I remove anything: do you want me to go ahead and remove it? Say yes and I will.`;
      }
      // Web facts always say where they're from.
      const reply = searched && found ? withSource(said, found) : said;
      return res.json({ reply, actions, searched, looked, show: answer.show, ...(own ? { ownKey: true } : { left: Math.max(0, ASSISTANT_DAILY_LIMIT - used - 1) }) });
    } catch (e: any) {
      const trouble = deps.ownTrouble?.(e);
      if (trouble) return res.status(400).json({ message: trouble, code: "own_key" });
      return res.status(503).json({ message: e?.message === "busy" ? "Arise Intelligence is busy. Try again in a minute." : "Arise Intelligence couldn't answer right now. Try again." });
    }
  });

  // "That's wrong": the question, the answer and the picture it was given, kept so the cause can be found and fixed.
  // Newest 80 kept (settings key assistant_reports); an admin reads them at GET /api/assistant/reports.
  const reportsToday = new Map<string, number>();
  app.post("/api/assistant/report", auth, async (req: any, res) => {
    const userId = Number(req.user?.id);
    if (!userId) return res.status(401).json({ message: "Sign in first." });
    const day = new Date().toISOString().slice(0, 10), k = `${userId}:${day}`;
    if ((reportsToday.get(k) ?? 0) >= 30) return res.status(429).json({ message: "Thanks, that's plenty of reports for today." });
    const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max) : "");
    const report = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, userId, at: new Date().toISOString(),
      hub: text(req.body?.hub, 20), question: text(req.body?.question, 4000), answer: text(req.body?.answer, 8000), note: text(req.body?.note, 1000),
      show: Array.isArray(req.body?.show) ? req.body.show.slice(0, 8).map((x: unknown) => text(x, 20)) : [],
      cards: text(JSON.stringify(Array.isArray(req.body?.cards) ? req.body.cards.slice(0, 8) : []), 6000),
      picture: text(req.body?.picture, 30_000),
    };
    if (!report.answer) return res.status(400).json({ message: "Nothing to report." });
    try {
      let list: any[] = [];
      try { list = JSON.parse((await deps.getSetting("assistant_reports")) || "[]"); } catch { list = []; }
      if (!Array.isArray(list)) list = [];
      list.push(report);
      await deps.upsertSetting("assistant_reports", JSON.stringify(list.slice(-80)));
      reportsToday.set(k, (reportsToday.get(k) ?? 0) + 1);
      console.error(`[assistant] reported wrong (u${userId}): ${report.question.slice(0, 120)}`);
      return res.json({ ok: true });
    } catch { return res.status(503).json({ message: "Couldn't save that right now." }); }
  });
  app.get("/api/assistant/reports", auth, async (req: any, res) => {
    if (!req.user?.isAdmin) return res.status(403).json({ message: "Admins only." });
    let list: any[] = [];
    try { list = JSON.parse((await deps.getSetting("assistant_reports")) || "[]"); } catch { list = []; }
    return res.json({ reports: Array.isArray(list) ? list.slice().reverse() : [] });
  });
}
