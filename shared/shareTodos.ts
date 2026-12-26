// "Share to Todo Super App": a screenshot of a text, an email or anything else, shared from the iPhone's share sheet,
// becomes to-dos. The share extension (native/share-extension/ShareViewController.swift) reads the picture on the
// phone (Apple's text recognition), finds the to-dos (Apple's on-device model when the phone has one, else
// extract() below), shows them to check over, and leaves them in the App Group for the app, the same way the
// widgets leave their taps. The app picks them up (client/src/lib/widgets.ts takeWidgetActions) and adds them to
// LifeHub (tap id "duo.share") or WorkHub ("duo.share.work").
//
// This file runs in two places: in the app, and inside the share extension (bundled to
// native/share-extension/ShareTodos.js by script/buildShareTodos.mjs and run with JavaScriptCore), so the
// reading of dates and the finding of to-dos is the same tested code everywhere. No imports: it must bundle alone.

export type ShareTodo = { title: string; due: string; time: string; notes?: string };
export type ShareItem = ShareTodo & { notes: string; source: string };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const at = (d: string) => new Date(`${d}T12:00:00`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (d: string, n: number) => { const x = at(d); x.setDate(x.getDate() + n); return iso(x); };
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const WD_SHORT: Record<string, number> = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH_SHORT: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const monthOf = (w: string): number => { const k = w.toLowerCase().replace(/\.$/, ""); const i = MONTHS.indexOf(k); return i >= 0 ? i : MONTH_SHORT[k] ?? -1; };
const dayOfWeek = (w: string): number => { const k = w.toLowerCase().replace(/\.$/, ""); const i = WEEKDAYS.indexOf(k); return i >= 0 ? i : WD_SHORT[k] ?? -1; };

/** A date written with a month and day, on or after today (next year when it has already passed). */
function nextDate(today: string, month: number, day: number, year?: number): string {
  if (month < 0 || month > 11 || day < 1 || day > 31) return "";
  const t = at(today);
  let y = year ?? t.getFullYear();
  if (y < 100) y += 2000;
  const d = new Date(y, month, day, 12);
  if (d.getMonth() !== month) return "";
  if (year === undefined && iso(d) < plus(today, -14)) d.setFullYear(y + 1);
  return iso(d);
}

// The words that say when, in the order they're tried. Each returns the day (and maybe the time) it means.
const WHEN_WORDS = String.raw`(?:today|tonight|this (?:morning|afternoon|evening)|tomorrow|tmrw|tmr|tomorrow (?:morning|afternoon|night)|(?:this |next |on |by )?(?:mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat|sun)(?:day|nesday|rsday|urday)?\.?|(?:by )?(?:the )?end of (?:the )?(?:day|week|month)|eod|eow|next week|this weekend|next month|in \d+ (?:days?|weeks?)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})`;
const TIME_WORDS = String.raw`(?:(?:at|by|@|before|from) )?(?:noon|midnight|\d{1,2}(?::\d{2})? ?(?:am|pm|a\.m\.|p\.m\.)|\d{1,2}:\d{2})`;

/** The time in words ("3pm", "3:30 PM", "noon", "at 4", "15:00") as HH:MM; "" when there isn't one. */
export function parseTime(words: string): string {
  const s = words.toLowerCase();
  if (/\bnoon\b/.test(s)) return "12:00";
  if (/\bmidnight\b/.test(s)) return "23:59";
  let m = s.match(/\b(\d{1,2})(?::(\d{2}))? ?(am|pm|a\.m\.|p\.m\.)/);
  if (m) {
    let h = Number(m[1]) % 12; const min = Number(m[2] || 0);
    if (m[3].startsWith("p")) h += 12;
    return h < 24 && min < 60 ? `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}` : "";
  }
  m = s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (m && Number(m[1]) < 24 && Number(m[2]) < 60) {
    let h = Number(m[1]);
    // "at 3:30" with no am/pm: an afternoon hour for 1 to 6.
    if (h >= 1 && h <= 6) h += 12;
    return `${String(h).padStart(2, "0")}:${m[2]}`;
  }
  m = s.match(/\b(?:at|by|before) (\d{1,2})\b(?! ?(?:days?|weeks?|min|hours?|%|\/))/);
  if (m) { let h = Number(m[1]); if (h < 1 || h > 12) return ""; if (h <= 6) h += 12; return `${String(h).padStart(2, "0")}:00`; }
  return "";
}

/** The day a phrase means ("Friday", "tomorrow", "Dec 4", "12/4", "next week", "in 3 days", "end of the week"). */
export function parseDay(words: string, today: string): string {
  const s = ` ${words.toLowerCase().replace(/[,]/g, " ").replace(/\s+/g, " ")} `;
  if (/ (today|tonight|this (morning|afternoon|evening)|eod|end of (the )?day) /.test(s)) return today;
  if (/ (tomorrow|tmrw|tmr) /.test(s)) return plus(today, 1);
  let m = s.match(/ in (\d+) (day|week)s? /);
  if (m) return plus(today, Number(m[1]) * (m[2] === "week" ? 7 : 1));
  const dow = at(today).getDay();
  if (/ (eow|end of (the )?week) /.test(s)) return plus(today, (5 - dow + 7) % 7);
  if (/ this weekend /.test(s)) return plus(today, (6 - dow + 7) % 7);
  if (/ next week /.test(s)) return plus(today, ((1 - dow + 7) % 7) || 7);
  if (/ end of (the )?month /.test(s)) { const t = at(today); return iso(new Date(t.getFullYear(), t.getMonth() + 1, 0, 12)); }
  if (/ next month /.test(s)) { const t = at(today); return iso(new Date(t.getFullYear(), t.getMonth() + 1, 1, 12)); }
  m = s.match(/ (\d{4})-(\d{2})-(\d{2}) /);
  if (m) return nextDate(today, Number(m[2]) - 1, Number(m[3]), Number(m[1]));
  m = s.match(/ (jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))? /);
  if (m) return nextDate(today, monthOf(m[1]), Number(m[2]), m[3] ? Number(m[3]) : undefined);
  m = s.match(/ (\d{1,2})(?:st|nd|rd|th)? (?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]* /);
  if (m) return nextDate(today, monthOf(m[2]), Number(m[1]));
  m = s.match(/ (\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /);
  if (m) return nextDate(today, Number(m[1]) - 1, Number(m[2]), m[3] ? Number(m[3]) : undefined);
  m = s.match(/ (this |next |on |by )?(sun|mon|tue|tues|wed|weds|thu|thur|thurs|fri|sat)(day|nesday|rsday|urday)?\.? /);
  if (m) {
    const want = dayOfWeek(m[2]);
    if (want >= 0) { let n = (want - dow + 7) % 7; if (n === 0) n = 7; if (m[1] === "next " && n < 7 && want > dow) n += 7; return plus(today, n); }
  }
  return "";
}

/** When a phrase says something is due: the day and time. Only a time means today (tomorrow if it's already past). */
export function parseWhen(words: string, today: string, hour = 12): { due: string; time: string } {
  const time = parseTime(words);
  let due = parseDay(words, today);
  if (!due && time) due = Number(time.slice(0, 2)) + 1 <= hour ? plus(today, 1) : today;
  if (!due && /\btonight\b/i.test(words)) due = today;
  return { due: DAY.test(due) ? due : "", time: TIME.test(time) ? time : "" };
}

// ——— Finding the to-dos in a screenshot's words ————————————————————————————————————————————————————————————————

/** Phone screen clutter: the clock, the carrier, "Delivered", "iMessage", buttons, read receipts, timestamps. */
const NOISE = /^(?:\d{1,2}:\d{2}(?: ?[ap]m)?|[ap]m|today|yesterday|(?:today|yesterday|mon|tue|wed|thu|fri|sat|sun)[a-z]* \d{1,2}:\d{2}(?: ?[ap]m)?|delivered|read(?: \d{1,2}:\d{2}.*)?|imessage|text message|sms|sent|seen|edited|reply|replies|forward|archive|inbox|search|cancel|done|back|edit|more|\d{1,3}%|lte|5g|4g|wi-?fi|<|>|‹|›|\W+|\d+|to: ?me|from:|cc:|unsubscribe|view in browser)$/i;
const ACTION_START = /^(?:please |pls |plz )?(?:send|call|email|e-mail|text|reply|respond|pick up|drop off|bring|buy|get|grab|pay|sign|submit|turn in|hand in|review|schedule|book|reserve|finish|complete|fill out|fill in|return|remind|print|order|renew|make|prepare|prep|update|check|clean|grade|register|sign up|cancel|confirm|rsvp|meet|read|write|set up|upload|download|follow up|contact|share|join|attend|bring|wear|feed|walk|wash|fix|take|send over|look at|look over|go over|talk to|ask|tell|let|remember|don't forget|dont forget|study|practice|plan|create|draft|post|mail|ship|deliver|charge|clean up|pack|install|apply|visit|drive|move|change|replace|start|stop|collect|organize|book)\b/i;
const REQUEST = /\b(?:can you|could you|would you|will you|can u|could u|would you mind|please|pls|plz|don't forget|dont forget|do not forget|remember to|make sure|be sure to|need(?:s)? (?:you )?to|i need|we need|you need|have to|has to|must|should|reminder|deadline|due (?:by|on|date)?|is due|are due|rsvp|action (?:required|needed|item)|to-?do|asap|by (?:eod|tomorrow|today|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|noon|\d))\b/i;
const LEAD_INS = [
  /^(?:hey|hi|hello|good (?:morning|afternoon|evening)|yo|ok(?:ay)?|so|also|and|oh|btw|fyi|quick (?:reminder|question)|just a (?:quick )?reminder|friendly reminder|reminder|note|update|action (?:required|needed|item)s?|to-?do)\b[\s,:!.-]*(?:[A-Z][a-z]+[,!:]\s*)?/i,
  /^(?:can|could|would|will) (?:you|u)(?: please| pls| plz)? /i,
  /^(?:would you mind|do you mind) /i,
  /^(?:please|pls|plz|kindly) /i,
  /^(?:(?:don'?t|do not) forget|remember|make sure|be sure) (?:to |that )?(?:you )?/i,
  /^(?:i|we) (?:need|want|would like|'d like|d like) (?:you |u )?to /i,
  /^(?:you|u) (?:need|have|got|must|should) to /i,
  /^(?:you|u) (?:must|should) /i,
  /^(?:need|needs|have|has) to /i,
  /^(?:i|we)(?:'ll| will) need (?:you )?to /i,
  /^(?:just )?(?:wanted|want) to (?:remind you|let you know)(?: that| to)? /i,
  /^(?:it'?s|this is) (?:a )?(?:reminder|time) (?:that|to) /i,
];
const TRAIL = /\s*(?:[,;]?\s*\b(?:please|pls|plz|thanks|thank you|thx|ty|asap|if you can|when you get a chance|when you can|for me|ok|okay|k)\b[!.]*|\?+|!+|\.+|:\)|:-\)|[😀-🙏🙂❤️👍🙏])+\s*$/iu;

/** A to-do's title: the action, without "Can you please", the date words, "thanks" and the question mark. */
export function cleanTitle(sentence: string): string {
  let t = sentence.replace(/\s+/g, " ").trim();
  for (let pass = 0; pass < 3; pass++) for (const re of LEAD_INS) t = t.replace(re, "");
  // The date and time go in the to-do's due date, not its title.
  const when = new RegExp(String.raw`\s*,?\s*(?:\b(?:by|on|before|for|this|next|until|no later than|starting)\s+)?\b(?:${WHEN_WORDS})(?:\s*,?\s*${TIME_WORDS})?(?=$|[\s,.!?;:)])`, "gi");
  t = t.replace(when, " ").replace(new RegExp(String.raw`\s*,?\s*\b${TIME_WORDS}(?=$|[\s,.!?;:)])`, "gi"), " ");
  t = t.replace(/\s+(?:by|on|at|before|for|until)\s*$/i, "").replace(/\s+/g, " ").trim();
  for (let pass = 0; pass < 2; pass++) t = t.replace(TRAIL, "").trim();
  t = t.replace(/^[\s,.:;!-]+/, "").replace(/[\s,;:-]+$/, "");
  if (!t) return "";
  t = t[0].toUpperCase() + t.slice(1);
  return t.length > 140 ? `${t.slice(0, 139).replace(/\s+\S*$/, "")}…` : t;
}

/** The screenshot's words as sentences: clutter lines dropped, lines a bubble wrapped joined back up. */
/** A line that's only status-bar bits ("9:41", "5G 87%") or a conversation's header ("< Mom"). */
const STATUS = /^(?:\d{1,2}:\d{2}|[45]g|lte|5g\+|\d{1,3}%|wi-?fi|sos|\W)$/i;
const clutter = (l: string) => NOISE.test(l) || l.split(" ").every((w) => STATUS.test(w)) || /^[<‹]\s*\S+(?:\s\S+)?$/.test(l);

export function sentencesOf(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 1 && !clutter(l));
  const joined: string[] = [];
  for (const l of lines) {
    const prev = joined[joined.length - 1];
    if (prev && !/[.!?:;)]$/.test(prev) && /^[a-z0-9(]/.test(l) && prev.length + l.length < 400) joined[joined.length - 1] = `${prev} ${l}`;
    else joined.push(l);
  }
  return joined.flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)).map((s) => s.trim()).filter((s) => s.length > 2);
}

/** The to-dos in a message, email or screenshot's words, each with the day and time it mentions. */
export function extract(text: string, today: string, hour = 12): ShareTodo[] {
  const out: ShareTodo[] = [];
  const seen = new Set<string>();
  const whenRe = new RegExp(String.raw`(?:^|[\s,(])(?:${WHEN_WORDS})(?=$|[\s,.!?;:)])`, "i");
  for (const s of sentencesOf(text)) {
    if (s.length > 320) continue;
    const words = s.split(/\s+/).length;
    const action = ACTION_START.test(s.replace(LEAD_INS[0], "")), asked = REQUEST.test(s), dated = whenRe.test(s) || !!parseTime(s);
    // A to-do: an ask or a reminder, or an instruction with a day on it. A plain question ("How was your day?") isn't.
    if (!(asked || (action && (dated || words <= 12)) || (dated && action))) continue;
    if (/^(?:how|what|why|who|where|when|did|do|does|is|are|was|were|have|has)\b[^?]*\?$/i.test(s) && !asked) continue;
    const title = cleanTitle(s);
    if (title.length < 3 || title.split(/\s+/).length > 22) continue;
    const key = title.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const { due, time } = parseWhen(s, today, hour);
    out.push({ title, due, time });
  }
  return out.slice(0, 12);
}

/** When nothing looks like a to-do: one to-do from the first real line ("Look at: …"). */
export function fallbackTitle(text: string): string {
  const first = sentencesOf(text).find((s) => s.split(/\s+/).length >= 2) ?? "";
  const t = cleanTitle(first) || first;
  return t ? (t.length > 90 ? `${t.slice(0, 89).replace(/\s+\S*$/, "")}…` : t) : "Look at the screenshot I shared";
}

/** The due date the way the share sheet shows it: "Today", "Tomorrow · 3:00 PM", "Fri, Dec 5". */
export function label(due: string, time: string, today: string): string {
  const clock = TIME.test(time) ? (() => { const [h, m] = time.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; })() : "";
  if (!DAY.test(due)) return clock ? `Today · ${clock}` : "No date";
  const day = due === today ? "Today" : due === plus(today, 1) ? "Tomorrow" : at(due).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return clock ? `${day} · ${clock}` : day;
}

// ——— In the app: what the extension left ————————————————————————————————————————————————————————————————————————

/** A shared to-do as the extension left it (a JSON string in the tap's item), checked; null when it isn't one. */
export function shareItem(raw: unknown): ShareItem | null {
  let v: any = raw;
  if (typeof raw === "string") { try { v = JSON.parse(raw); } catch { return null; } }
  if (!v || typeof v !== "object") return null;
  const title = String(v.title ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!title) return null;
  const due = DAY.test(String(v.due ?? "")) ? String(v.due) : "";
  const time = TIME.test(String(v.time ?? "")) ? String(v.time) : "";
  return { title, due, time, notes: String(v.notes ?? "").slice(0, 2000), source: String(v.source ?? "").slice(0, 40) };
}

/** The shared to-dos among a batch of widget taps, for one hub ("duo.share" is LifeHub, "duo.share.work" WorkHub). */
export function sharedTodos(taps: { id: string; action: string; item?: string }[], hub: "life" | "work"): ShareItem[] {
  const id = hub === "work" ? "duo.share.work" : "duo.share";
  return taps.filter((t) => t.id === id && t.action === "add").map((t) => shareItem(t.item)).filter((x): x is ShareItem => !!x);
}

/** What the app says when shared to-dos arrive. */
export const sharedMessage = (n: number, hub: "life" | "work") => `${n} to-do${n === 1 ? "" : "s"} from your share added to ${hub === "work" ? "WorkHub" : "LifeHub"}`;
