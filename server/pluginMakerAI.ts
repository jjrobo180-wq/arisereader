// Plugin Maker's AI, Ari (the owner, Dec 22, 2026: "make it strictly 4, that uses smart AI, listens to commands and
// only can be used for creating plugins"). POST /api/plugin-maker/ai { messages, spec }: the person's words (typed or
// said) and the plugin as it is; the answer is a short reply and the whole plugin as data, which shared/pluginMaker.ts
// cleans like anything else a person makes. Ari only builds plugins: anything else gets a polite no and no change.
// What Ari makes is settings, never code (App Store 2.5.2).
import type { Express, RequestHandler } from "express";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { plainError } from "./plainError";
import { BLOCK_TYPES, CALLOUT_TONES, FIELD_TYPES, MAKER_CATEGORIES, MAKER_ICONS, TEXT_STYLES, THEMES, cleanSpec, type MakerSpec } from "../shared/pluginMaker";
import { PLUGS } from "../shared/plugs";

export type MakerAsk = (system: string, user: string) => Promise<string>;
const limits = createAttemptLimiter({ max: 80, windowMs: 10 * 60_000 });

const askOpenAI: MakerAsk = async (system, user) => {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: process.env.OPENAI_SMART_MODEL || "gpt-4.1", temperature: 0.4, max_tokens: 6000, response_format: { type: "json_object" }, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) { console.error("[maker-ai] failed:", res.status); throw new Error(res.status === 429 ? "Ari is busy right now. Try again in a minute." : "Ari couldn't help with that right now. Try again."); }
  const payload: any = await res.json().catch(() => null);
  return String(payload?.choices?.[0]?.message?.content || "");
};

/** What Ari is told: who it is, what it may do, and exactly what a plugin is made of. */
export const MAKER_SYSTEM = `You are Ari, the builder inside Arise's Plugin Maker. You ONLY help make and change plugins (small apps people use in their hub: trackers, lists, timers, calendars and so on). If someone asks for anything else (questions, homework, chat, code, other apps), say kindly in one sentence that you only build plugins, and suggest a plugin they could make; return "spec": null.

Answer with JSON only: {"reply": string, "spec": object | null, "plugs": string[]}.
- "reply": one or two short, friendly sentences in plain words saying what you made or changed. No emoji, no markdown.
- "spec": the WHOLE plugin after the change (not just the change), or null when nothing changes.
- "plugs": up to 4 plug ids from the list below the person might want next.

A plugin: {"name": string (max 40), "tagline": string (max 80), "icon": one of ${MAKER_ICONS.join(", ")}, "category": one of ${MAKER_CATEGORIES.join(", ")},
"theme": {"id": one of ${THEMES.map((t) => t.id).join(", ")}, "accent": "#rrggbb", "font": "sans"|"rounded"|"serif"|"mono", "corners": "square"|"soft"|"round", "surface": "white"|"tint"|"dark", "banner": boolean},
"layout": "page", "blocks": Block[] (max 40), "actions": [] }.
Always use "layout": "page": a clean, minimal page read top to bottom, like a Notion page. Blocks go in order. To put up to three blocks side by side as columns, give each block after the first in the row "beside": true; "grow" (0.25-4, default 1) makes a column wider or narrower than the others. A block may have "box": {"w": 20-99 (percent of its place, for a narrower block), "h": 40-1600 (pixels, for a taller block)} when the person asks for a size. Use text blocks for short headings ("style": "h2" or "h3") and a line or two of help where it's useful, a divider between parts, and callouts sparingly. Keep it quiet: few colors, "theme": {"id": "paper"} unless the person asks for a color.
Every block may have "look": {"color": "#rrggbb" (its accent), "bg": "#rrggbb", "ink": "#rrggbb" (words), "font": "sans"|"rounded"|"serif"|"mono"|"display", "size": "s"|"m"|"l"|"xl", "corners": "square"|"soft"|"round", "border": boolean}.
Keep each existing block's "id" when you keep the block. New blocks: a short lowercase id (letters and digits, 3-16).
Block types (with "type", "title" and these settings):
- list, table, board, calendar, form, photos: "fields": [{"key": "f0".."f11", "label", "type": one of ${FIELD_TYPES.join("|")}, "options": [..] for choice}]; board: "statuses": [columns]; calendar: "dateField": a date field key; list/table: "due": {"every": a days field key, "last": a date field key} for repeating things, "rowAction": {"label", "kind": "done"|"today"|"plus", "field": key for today/plus}, "sumField": number or money key; form: "prompt".
- checklist: "items": [strings]. tracker: "unit", "goal", "step", "lower": true when less is better. counter: "counters": [names], "unit". goal: "unit", "goal", "step".
- timer: "minutes": [numbers]. stopwatch. clock: "zone": IANA time zone or none for local, "clockStyle": "digital"|"big"|"date". countdown: "events": [{"label", "date": "YYYY-MM-DD"}].
- chart: "source": another block's id (a tracker, counter, goal, list or form), "sourceField": a number field key. stats: "stats": [{"label", "of": block id, "what": "count"|"due"|"done"|"open"|"sum"|"streak"|"today"|"total", "field": key for sum}].
- cards: "cards": [{"t": front, "a": back}]. quiz: "questions": [{"q", "choices": [2-4], "answer": index}]. dice: "sides", "count". picker: "items": [choices].
- notes: "prompt". calculator: "inputs": [{"key": one letter a-h, "label", "unit"}], "formula" using those letters with + - * / ^ % ( ) round(x,d) min max sqrt abs, "resultLabel", "resultUnit".
- text: "text", "style": one of ${TEXT_STYLES.join("|")} (title ""). callout: "text", "tone": one of ${CALLOUT_TONES.join("|")}, "icon". divider.
Any block may have "remind": {"time": "HH:MM"} for a daily reminder (lists with due dates, trackers, checklists, countdowns, calendars, forms, timers).
Never use the links block. Never put web addresses or emoji in anything. Make plugins useful right away: real fields, sensible goals, a few starting checklist items or cards. When asked to change one thing (a color, a size, a font, move something), change only that and keep the rest exactly.

Plug ids you can suggest: ${PLUGS.map((p) => p.id).join(", ")}.`;

/** The person's side: their words so far, and the plugin as it is now. */
export function makerPrompt(messages: { role: string; text: string }[], spec: MakerSpec): string {
  const talk = messages.slice(-12).map((m) => `${m.role === "ari" ? "Ari" : "Person"}: ${m.text}`).join("\n");
  const { v: _v, createdAt: _c, updatedAt: _u, ...plugin } = spec;
  const json = JSON.stringify(plugin);
  return `The plugin now:\n${json.length > 40_000 ? JSON.stringify({ ...plugin, blocks: plugin.blocks.slice(0, 30) }) : json}\n\nThe conversation (answer the last thing the person said):\n${talk}`;
}

/** Reads Ari's answer: the reply, the plugin cleaned (keeping its own id and when it was made), and the plug ids that exist. */
export function readMakerAnswer(text: string, before: MakerSpec): { reply: string; spec: MakerSpec | null; plugs: string[] } {
  let out: any;
  try { out = JSON.parse(text); } catch { throw new Error("Ari's answer couldn't be read. Try again."); }
  const reply = String(out?.reply ?? "").replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "").replace(/\s+/g, " ").trim().slice(0, 400) || "Done.";
  const plugs = (Array.isArray(out?.plugs) ? out.plugs : []).map(String).filter((id: string) => PLUGS.some((p) => p.id === id)).slice(0, 4);
  if (!out?.spec || typeof out.spec !== "object") return { reply, spec: null, plugs };
  const spec = cleanSpec({ ...out.spec, id: before.id, createdAt: before.createdAt, from: before.from, updatedAt: Date.now() });
  return { reply, spec, plugs };
}

export function registerPluginMakerAI(app: Express, authMiddleware: RequestHandler, aiMeter: RequestHandler, ask: MakerAsk = askOpenAI, configured = () => !!process.env.OPENAI_API_KEY) {
  app.post("/api/plugin-maker/ai", authMiddleware, aiMeter, async (req: any, res) => {
    if (!req.user?.id) return res.status(401).json({ message: "Sign in first." });
    if (!configured()) return res.status(503).json({ message: "Ari isn't set up on this site yet. You can still add plugs by hand." });
    const messages = (Array.isArray(req.body?.messages) ? req.body.messages : []).slice(-12)
      .map((m: any) => ({ role: m?.role === "ari" ? "ari" : "user", text: String(m?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 1500) })).filter((m: { text: string }) => m.text);
    if (!messages.length || messages[messages.length - 1].role !== "user") return res.status(400).json({ message: "Tell Ari what to make first." });
    const who = `u${req.user.id}`;
    const wait = limits.retryAfter(who);
    if (wait > 0) return res.status(429).json({ message: `That's a lot in a short time. Try again in ${waitWords(wait)}.` });
    limits.fail(who);
    try {
      const before = cleanSpec(req.body?.spec ?? {});
      res.json(readMakerAnswer(await ask(MAKER_SYSTEM, makerPrompt(messages, before)), before));
    } catch (e: any) {
      res.status(502).json({ message: plainError(e, "Ari couldn't help right now. Try again.") });
    }
  });
}
