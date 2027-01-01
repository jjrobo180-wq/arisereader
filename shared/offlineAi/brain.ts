// Arise Offline AI (Dec 22, 2026): Ari with no internet and no AI model. It understands commands in plain words and
// turns them into the same changes the cloud AI makes (shared/lifeAssistant.ts Action), so the app applies them the same
// way, with Undo and the "only what you asked" check. It answers questions about their own things from the same
// picture the cloud AI is given, and common-knowledge questions from the built-in library (facts, places, foods,
// calculator, units, dates, the app's own guide). The owner (Dec 22, 2026): "I don't care if it can hold a conversation,
// I want you to give it all the actions to control the app, and give it knowledge, even if it's not everything, common
// knowledge things."
import { findPlugin, quickCommand, type Action, type AppInfo, type Picture } from "../lifeAssistant";
import { guideFor, guideTopics } from "../ariKnowledge";
import { addDays, dayKey, niceClock, niceDay, numberOf, parseClock, parseWhen } from "./dates";
import { writeAnswer } from "./write";
import { playGame } from "./games";
import { packSet } from "./pack";
import { paletteFor, type Visual } from "./visual";
import { computeAnswer, holidayDate } from "./compute";
import { createAnswer } from "./create";
import { factAnswer, knownWord, packNameAnswer, type Fact } from "./facts";
import { placeAnswer } from "./places";
import { findFood } from "./foods";
import { fixTyping } from "./fuzzy";
import { expense, removeFood, feeling, manyTasks, potty } from "./more";
import { moreMath, calorieAnswer, wordSums } from "./math2";
import { peopleAnswer } from "./people";
import { worldAnswer } from "./world";
import { wordAnswer } from "./words";
import { talk, dontKnow, pick, type Turn } from "./talk";
import { relatedFact, relatedFacts, allFacts } from "./facts";
import { countryMoreAnswer } from "./countries2";
import { elementMoreAnswer } from "./elements2";
import { people2Answer } from "./people2";
import { presidentsIn } from "./people";
import { extraAnswer } from "./know3";
import { COUNTRY_LIST } from "./places";
import { medicalAnswer } from "./medical";
import { historyAnswer } from "./history";
import { geo2Answer } from "./geo2";
import { mediaAnswer } from "./media";
import { translateAnswer, meaningAnswer } from "./dict";
import { newsAnswer } from "./news";
import { normalize, compare, cameFirst, howLongAgo, ageAnswer, overview } from "./logic";
import { natureAnswer } from "./nature";
import { sports2Answer } from "./sports2";
import { countries3Answer } from "./countries3";
import { spaceAnswer } from "./space";
import { geo3Answer } from "./geo3";
import { presidentName, presidentParty } from "./people";

export type OfflineContext = { pic: Picture; app?: AppInfo; now: Date; facts?: Fact[]; /** The last few offline turns, for follow-ups. */ history?: Turn[]; name?: string };
export type OfflineResult = { reply: string; actions: Action[]; confident: boolean; kind: "action" | "answer" | "data" | "help" | "chat" | "write" | "file"; /** A chart or palette the chat draws. */ visual?: Visual };

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:!?-]+$/g, "").trim();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !SMALL.has(w));
const SMALL = new Set(["the", "a", "an", "my", "our", "to", "for", "of", "on", "in", "at", "and", "it", "is", "as", "with", "from", "list", "task", "todo", "to-do", "item", "off", "done"]);

// ── What's in the picture, by ref ──────────────────────────────────────────────────────────────────────────
type Row = { ref: string; kind: string; label: string; date?: string; line: string };
/** Every "[t3] Buy milk · due …" line of the picture, with a plain label for matching. */
export function rows(pic: Picture): Row[] {
  const out: Row[] = [];
  for (const line of pic.text.split("\n")) {
    const m = /^-\s*\[([a-z]+\d+|\$\d+)\]\s*(.*)$/.exec(line.trim());
    if (!m) continue;
    const ref = m[1], kind = ref.replace(/\d+$/, "");
    let label = m[2], date: string | undefined;
    if (kind === "e") { const e = /^\w{3}\s+(\d{4}-\d{2}-\d{2})(?:\s+\d{2}:\d{2}(?:-\d{2}:\d{2})?|\s+\(all day\))?\s+(.*?)(?:\s+@.*|\s+\(repeats.*)?$/.exec(label); if (e) { date = e[1]; label = e[2]; } }
    else if (kind === "d") label = label.replace(/^DONE today:\s*/, "");
    else if (kind === "n") label = label.replace(/:.*$/, "");
    else if (kind === "m") label = label.replace(/\s*\(told you.*\)$/, "");
    else if (kind === "food") label = label.replace(/^\w+:\s*/, "").replace(/\s+\d+\s*kcal$/, "");
    else if (kind === "t") { const d = /· due (\d{4}-\d{2}-\d{2})/.exec(label); if (d) date = d[1]; }
    label = label.split(" · ")[0].replace(/\s*\([^)]*\)\s*$/, "").trim();
    out.push({ ref, kind, label, date, line: m[2] });
  }
  return out;
}
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, "").replace(/(.)\1$/, "$1");
/** The row a phrase means: most of its words in the label (and the label's words in the phrase). */
function match(all: Row[], kinds: string[], phrase: string): Row | null {
  const want = words(phrase);
  if (!want.length) return null;
  let best: Row | null = null, score = 0;
  for (const r of all) {
    if (!kinds.includes(r.kind)) continue;
    const have = words(r.label);
    if (!have.length) continue;
    const hit = want.filter((w) => have.some((h) => h === w || stem(h) === stem(w) || (w.length > 4 && h.startsWith(w)))).length;
    const s = hit / Math.max(want.length, 1) * 0.6 + hit / have.length * 0.4;
    if (hit && s > score) { best = r; score = s; }
  }
  return score >= 0.5 ? best : null;
}
const section = (pic: Picture, header: RegExp) => {
  const lines = pic.text.split("\n"); const i = lines.findIndex((l) => header.test(l)); if (i < 0) return null;
  const out = [lines[i]]; for (let k = i + 1; k < lines.length && lines[k].trim().startsWith("-"); k++) out.push(lines[k]); return out;
};
const noRefs = (s: string) => s.replace(/\s*\[(?:[a-z]{1,5}|\$)\d{1,4}\]\s*/g, " ").replace(/\s+/g, " ").trim();
const lineOf = (pic: Picture, re: RegExp) => pic.text.split("\n").find((l) => re.test(l)) ?? null;

// ── Commands → changes ─────────────────────────────────────────────────────────────────────────────────────
type Out = { reply?: string; actions: Action[] } | null;

const REPEAT = /\b(every\s*day|daily|each day|every\s+(?:week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|weekly|each week|every\s+month|monthly|each month)\b/i;
const repeatOf = (s: string) => { const m = REPEAT.exec(s)?.[1].toLowerCase(); return !m ? undefined : /day|daily/.test(m) && !/(mon|tues|wednes|thurs|fri|satur|sun)day/.test(m) ? "daily" as const : /month/.test(m) ? "monthly" as const : "weekly" as const; };
const HIGH = /\b(important|urgent|high priority|asap|top priority)\b/i;
const EVENT_WORDS = /\b(appointment|appt|meeting|party|dinner|lunch|brunch|breakfast with|interview|game|practice|recital|concert|flight|class|birthday|wedding|shower|conference|call with|date with|doctor|dentist|vet|haircut|reservation|show|movie|trip|recital|tournament|match|event|playdate|play date|sleepover|field trip|parent.teacher|conference)\b/i;

function addTask(q: string, now: Date): Out {
  const m = /^(?:please\s+)?(?:remind me(?:\s+to)?|set a reminder(?:\s+to)?|add (?:a\s+)?(?:task|to-?do|reminder)(?:\s+to)?|new (?:task|to-?do)|create (?:a\s+)?(?:task|to-?do)(?:\s+to)?|i need to|i have to|i've got to|i gotta|don'?t let me forget(?:\s+to)?|put|add|to-?do:?)\s+(.+)$/i.exec(q);
  if (!m) return null;
  let body = m[1];
  // "put X on my to-do list" / "add X to my list".
  const onList = /^(.+?)\s+(?:on|to)\s+(?:my|the|our)?\s*(?:to-?do|task|tasks|reminders?)(?:\s+list)?\b(.*)$/i.exec(body);
  if (/^(put|add)$/i.test(q.split(/\s+/)[0]) && !onList) return null;
  if (onList) body = `${onList[1]} ${onList[2]}`;
  const repeat = repeatOf(body);
  body = body.replace(REPEAT, " ");
  const priority = HIGH.test(body) ? "high" as const : undefined;
  body = body.replace(HIGH, " ");
  const w = parseWhen(body, now);
  const title = cap(clean(w.rest.replace(/^(to|that)\s+/i, "")));
  if (!title) return null;
  const a: Action = { type: "add_task", title, ...(w.date ? { due: w.date } : {}), ...(w.time ? { time: w.time } : {}), ...(priority ? { priority } : {}), ...(repeat ? { repeat } : {}) };
  return { actions: [a] };
}

function addEvent(q: string, now: Date): Out {
  const onCal = /\b(?:to|on|in)\s+(?:my|the|our)?\s*(?:calendar|schedule)\b/i.test(q);
  const verb = /^(?:please\s+)?(schedule|book|add|put|set up|plan|i have|i've got|we have|there'?s)\b/i.test(q);
  const dated = !!parseWhen(q, now).date;
  if (!onCal && !(verb && EVENT_WORDS.test(q)) && !(/^(?:i have|i've got|we have)\b/i.test(q) && dated) && !(EVENT_WORDS.test(q) && dated && !/^(?:i\s+|we\s+)?(?:had|ate|went|did|was|were)\b/i.test(q))) return null;
  if (/^remind me\b/i.test(q)) return null;
  let body = q.replace(/^(?:please\s+)?(schedule|book|add|put|set up|plan|i have|i've got|we have|there'?s)\s+(?:an?\s+|my\s+|our\s+|the\s+)?/i, "").replace(/\s*(?:to|on|in)\s+(?:my|the|our)?\s*(?:calendar|schedule)\b/i, " ");
  const loc = /\s+(?:at|@)\s+(?!\d)(?!noon|midnight)([A-Z][\w'&.-]*(?:\s+[A-Z][\w'&.-]*)*)/.exec(body);
  if (loc) body = body.replace(loc[0], " ");
  const w = parseWhen(body, now);
  if (!w.date) return { reply: "When is it? Say the day (and time), like \"dentist Friday at 2\".", actions: [] };
  const title = cap(clean(w.rest));
  if (!title) return null;
  // "dinner at 7" is 7 PM: evening plans with no AM/PM said.
  if (w.time && w.time < "12:00" && /\b(dinner|supper|party|movie|concert|show|date night|game night|drinks|bonfire|fireworks)\b/i.test(q) && !/\d\s*(am|a\.m)/i.test(q)) {
    const pm = (t: string) => `${String(Number(t.slice(0, 2)) + 12).padStart(2, "0")}${t.slice(2)}`;
    w.time = pm(w.time); if (w.endTime && w.endTime < "12:00") w.endTime = pm(w.endTime);
  }
  return { actions: [{ type: "add_event", title, date: w.date, ...(w.time ? { time: w.time } : {}), ...(w.endTime ? { endTime: w.endTime } : {}), ...(loc ? { location: loc[1] } : {}) }] };
}

function splitItems(s: string): string[] {
  return s.split(/\s*(?:,|\band\b|&|\+)\s*/i).map((x) => clean(x.replace(/^(some|a few|more|a|an|the)\s+/i, ""))).filter((x) => x && x.length <= 80);
}
function groceries(q: string): Out {
  let m = /^(?:please\s+)?(?:add|put)\s+(.+?)\s+(?:to|on)\s+(?:the|my|our)?\s*(?:grocery|groceries|shopping)(?:\s+list)?\s*$/i.exec(q)
    ?? /^(?:we|i)\s+(?:need|are out of|ran out of|'re out of)\s+(.+?)(?:\s+from the store)?$/i.exec(q)
    ?? /^(?:grocery|groceries|shopping)(?:\s+list)?:\s*(.+)$/i.exec(q);
  if (!m) {
    const buy = /^(?:buy|pick up|get)\s+(.+?)(?:\s+(?:from|at)\s+the\s+(?:store|grocery store|market))?$/i.exec(q);
    if (buy && splitItems(buy[1]).every((x) => findFood(x) || GROCERY.test(x))) m = buy;
  }
  if (!m) return null;
  const items = splitItems(m[1]);
  return items.length ? { actions: [{ type: "add_groceries", items: items.map(cap) }] } : null;
}
const GROCERY = /\b(milk|eggs?|bread|butter|cheese|yogurt|cereal|coffee|tea|sugar|flour|rice|pasta|beans|chicken|beef|pork|fish|bacon|ham|turkey|apples?|bananas?|oranges?|grapes|berries|lettuce|spinach|tomato(es)?|onions?|potato(es)?|carrots?|garlic|peppers?|avocados?|lemons?|limes?|salt|pepper|oil|vinegar|ketchup|mustard|mayo|jam|honey|juice|soda|water|chips|crackers|cookies|snacks|paper towels|toilet paper|napkins|soap|detergent|shampoo|toothpaste|diapers|wipes|trash bags|foil|ice cream|frozen|pizza|tortillas|salsa|nuts|peanut butter|oats|granola|cream|sour cream|broth|soup|canned|sauce)\b/i;

function checkGrocery(q: string, all: Row[]): Out {
  const m = /^(?:i\s+|we\s+)?(?:got|bought|picked up|grabbed|check off|cross off|tick off)\s+(?:the\s+)?(.+?)(?:\s+(?:from|off)\s+(?:the|my|our)?\s*(?:grocery|shopping)?\s*list)?$/i.exec(q);
  if (!m) return null;
  const refs = splitItems(m[1]).map((x) => match(all, ["g"], x)).filter((r): r is Row => !!r);
  return refs.length ? { actions: refs.map((r) => ({ type: "check_grocery" as const, ref: r.ref })) } : null;
}

function completeTask(q: string, all: Row[]): Out {
  const m = /^(?:please\s+)?(?:mark|check off|tick off|cross off|complete|finish|finished|done with|i did|i finished|i completed|i've done|i have done|i just did|i'm done with)\s+(?:the\s+)?(.+?)(?:\s+(?:as\s+)?(?:done|complete|completed|finished))?$/i.exec(q)
    ?? /^(?:the\s+)?(.+?)\s+(?:is|are)\s+(?:done|finished|complete)$/i.exec(q);
  if (!m) return null;
  const parts = splitItems(m[1]);
  const actions: Action[] = [];
  for (const p of parts) {
    const h = match(all, ["h"], p.replace(/\bhabit\b/i, ""));
    const t = match(all, ["t"], p);
    if (h && (!t || /habit/i.test(p))) actions.push({ type: "habit_done", ref: h.ref });
    else if (t) actions.push({ type: "complete_task", ref: t.ref });
    else { const g = match(all, ["g"], p); if (g) actions.push({ type: "check_grocery", ref: g.ref }); }
  }
  return actions.length ? { actions } : { reply: `I couldn't find "${m[1]}" in your to-dos or habits. Check the name and try again.`, actions: [] };
}

function reopenTask(q: string, all: Row[]): Out {
  const m = /^(?:please\s+)?(?:uncheck|reopen|undo|unmark)\s+(?:the\s+)?(.+?)$|^mark\s+(.+?)\s+(?:as\s+)?(?:not done|undone|incomplete)$/i.exec(q);
  if (!m) return null;
  const r = match(all, ["d", "t"], m[1] ?? m[2]);
  return r ? { actions: [{ type: "reopen_task", ref: r.ref }] } : null;
}

function removeThing(q: string, all: Row[]): Out {
  const m = /^(?:please\s+)?(?:delete|remove|cancel|get rid of|take off|clear)\s+(?:the\s+|my\s+)?(.+?)(?:\s+(?:from|off)\s+(?:my|the)?\s*(?:list|to-?dos?|calendar|schedule|tasks|grocery list|shopping list))?$/i.exec(q);
  if (!m) return null;
  let what = m[1];
  const wantsEvent = /\b(event|appointment|meeting|calendar)\b/i.test(q) || /^cancel\b/i.test(q);
  const wantsTask = /\b(task|to-?do|reminder)\b/i.test(q);
  const wantsGrocery = /\b(grocery|shopping)\b/i.test(q);
  const wantsMemory = /\b(memory|you remember)\b/i.test(q);
  what = what.replace(/\b(event|appointment|task|to-?do|reminder|item)\b/gi, " ");
  const e = match(all, ["e"], what), t = match(all, ["t"], what), g = match(all, ["g"], what), mm = match(all, ["m"], what);
  if (wantsMemory && mm) return { actions: [{ type: "forget", ref: mm.ref }] };
  if (wantsGrocery && g) return { actions: [{ type: "check_grocery", ref: g.ref }] };
  if (e && (wantsEvent || !t)) return { actions: [{ type: "remove_event", ref: e.ref }] };
  if (t && (wantsTask || !e)) return { actions: [{ type: "remove_task", ref: t.ref }] };
  return null;
}

function updateTask(q: string, all: Row[], now: Date): Out {
  let m = /^(?:please\s+)?(?:move|reschedule|push|change|postpone|bump)\s+(?:the\s+|my\s+)?(.+?)\s+(?:to|until|till|for)\s+(.+)$/i.exec(q);
  if (m) {
    const w = parseWhen(m[2], now);
    if (w.date || w.time) {
      const t = match(all, ["t"], m[1]);
      if (t) return { actions: [{ type: "update_task", ref: t.ref, ...(w.date ? { due: w.date } : {}), ...(w.time ? { time: w.time } : {}) }] };
      const e = match(all, ["e"], m[1]);
      if (e) {
        // Calendar events move by taking the old one off and adding it at the new time.
        return { actions: [{ type: "remove_event", ref: e.ref }, { type: "add_event", title: e.label, date: w.date ?? e.date ?? dayKey(now), ...(w.time ? { time: w.time } : {}) }] };
      }
    }
  }
  m = /^(?:please\s+)?rename\s+(?:the\s+)?(.+?)\s+to\s+(.+)$/i.exec(q);
  if (m) { const t = match(all, ["t"], m[1]); if (t) return { actions: [{ type: "update_task", ref: t.ref, title: cap(clean(m[2])) }] }; }
  m = /^(?:please\s+)?make\s+(?:the\s+)?(.+?)\s+(high priority|important|urgent|normal priority|not important)$/i.exec(q);
  if (m) { const t = match(all, ["t"], m[1]); if (t) return { actions: [{ type: "update_task", ref: t.ref, priority: /normal|not/i.test(m[2]) ? "normal" : "high" }] }; }
  return null;
}

/** More ways to change a to-do: notes, clearing its date or time, flagging, and "X is due Friday". */
function moreTaskCommands(q: string, all: Row[], now: Date): Out {
  const t = q.replace(/[.!]+$/, "").trim();
  let m = /^(?:please\s+)?(?:add (?:a )?notes? (?:to|on)|put (?:a )?note on|note on)\s+(?:the\s+|my\s+)?(.+?)(?:\s*[:,-]\s*|\s+(?:that says|saying|that)\s+)(.+)$/i.exec(t);
  if (m) { const k = match(all, ["t"], m[1]); if (k) return { actions: [{ type: "update_task", ref: k.ref, notes: cap(clean(m[2])) }] }; }
  m = /^(?:please\s+)?(?:remove|clear|take off|delete|drop)\s+the\s+(?:due\s+)?(date|deadline|due date|time)\s+(?:from|on|for)\s+(?:the\s+|my\s+)?(.+)$/i.exec(t) ?? /^(?:please\s+)?unschedule\s+(?:the\s+|my\s+)?(.+)$/i.exec(t);
  if (m) {
    const what = m.length > 2 ? m[1].toLowerCase() : "date";
    const k = match(all, ["t"], m.length > 2 ? m[2] : m[1]);
    if (k) return { actions: [{ type: "update_task", ref: k.ref, ...(what === "time" ? { time: "" } : { due: "", time: "" }) }] };
  }
  m = /^(?:please\s+)?(flag|star|prioritize|pin|unflag|unstar|deprioritize|unpin)\s+(?:the\s+|my\s+)?(.+)$/i.exec(t);
  if (m) { const k = match(all, ["t"], m[2]); if (k) return { actions: [{ type: "update_task", ref: k.ref, priority: /^un|^de/i.test(m[1]) ? "normal" : "high" }] }; }
  m = /^(?:please\s+)?(?:set|make|schedule|put)\s+(?:the\s+|my\s+)?(.+?)\s+(?:due\s+)?(?:for|on|to|at|due)\s+(.+)$/i.exec(t) ?? /^(?:the\s+|my\s+)?(.+?)\s+(?:is|are)\s+due\s+(.+)$/i.exec(t);
  if (m) {
    const w = parseWhen(m[2], now);
    const k = (w.date || w.time) ? match(all, ["t"], m[1]) : null;
    if (k) return { actions: [{ type: "update_task", ref: k.ref, ...(w.date ? { due: w.date } : {}), ...(w.time ? { time: w.time } : {}) }] };
  }
  return null;
}

function addNote(q: string): Out {
  const m = /^(?:please\s+)?(?:note|take a note|make a note|write down|jot down|save a note|new note|add a note)(?:\s+that)?[:\s]+(.+)$/i.exec(q);
  if (!m) return null;
  const body = clean(m[1]);
  return body ? { actions: [{ type: "add_note", title: cap(body.split(/\s+/).slice(0, 6).join(" ")), body: cap(body) }] } : null;
}

function addGoal(q: string, now: Date): Out {
  const m = /^(?:please\s+)?(?:my goal is(?: to)?|set a goal(?: to| of)?|new goal:?|add a goal(?: to| of)?|goal:)\s+(.+)$/i.exec(q);
  if (!m) return null;
  const w = parseWhen(m[1].replace(/\bby\s+/i, " "), now);
  const title = cap(clean(w.rest));
  return title ? { actions: [{ type: "add_goal", title, ...(w.date ? { due: w.date } : {}) }] } : null;
}

function habits(q: string, all: Row[]): Out {
  let m = /^(?:please\s+)?(?:start|add|new|create|track)\s+(?:a\s+)?(?:new\s+)?habit(?:\s+(?:of|to|called|for))?\s*:?\s+(.+)$/i.exec(q);
  if (m) { const name = cap(clean(m[1])); return name ? { actions: [{ type: "add_habit", name }] } : null; }
  m = /^(?:i\s+)?(?:did|done|finished|completed)\s+(?:my\s+)?(.+?)(?:\s+habit)?(?:\s+(?:today|for today))?$/i.exec(q);
  if (m) { const h = match(all, ["h"], m[1]); if (h) return { actions: [{ type: "habit_done", ref: h.ref }] }; }
  return null;
}

const ML: Record<string, number> = { ml: 1, milliliter: 1, milliliters: 1, l: 1000, liter: 1000, liters: 1000, litre: 1000, oz: 29.5735, ounce: 29.5735, ounces: 29.5735, cup: 240, cups: 240, glass: 240, glasses: 240, bottle: 500, bottles: 500, can: 355, cans: 355, gallon: 3785, mug: 300 };
function water(q: string): Out {
  if (!/\bwater\b/i.test(q) || !/\b(drank|drink|had|log|logged|add|added|finished|chugged|track)\b/i.test(q)) return null;
  const m = /(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|half a)\s*(ml|milliliters?|l|liters?|litres?|oz|ounces?|cups?|glass(?:es)?|bottles?|cans?|gallon|mug)\b/i.exec(q);
  let ml = 240;
  if (m) { const n = m[1].toLowerCase() === "half a" ? 0.5 : numberOf(m[1]); ml = Math.round((Number.isFinite(n) ? n : 1) * (ML[m[2].toLowerCase()] ?? 240)); }
  return { actions: [{ type: "log_water", ml }] };
}

function mealOf(q: string, now: Date) {
  const m = /\b(breakfast|lunch|dinner|supper|snack|snacks|brunch)\b/i.exec(q)?.[1].toLowerCase();
  if (m) return m === "supper" ? "dinner" as const : m === "brunch" ? "breakfast" as const : m.startsWith("snack") ? "snack" as const : m as "breakfast" | "lunch" | "dinner";
  const h = now.getHours() + now.getMinutes() / 60;
  return h < 10.5 ? "breakfast" as const : h < 15 ? "lunch" as const : h >= 17 && h < 21 ? "dinner" as const : "snack" as const;
}
// "Track a McDonald's double cheeseburger" (the owner, Jan 1, 2027): track, record, count and "add … to my food log"
// log food too, but only when what follows is a food Ari knows, so "track my spending" isn't taken for a meal.
const WEAK_FOOD = /^(?:please\s+)?(?:can you\s+)?(?:track(?:ing)?|record|count|add)\s+/i;
function food(q: string, now: Date): Out {
  const weak = WEAK_FOOD.test(q) && !/\b(ate|eaten|had)\b/i.test(q);
  if (weak) q = q.replace(WEAK_FOOD, "log ").replace(/\s+(?:to|in|into|on)\s+(?:my\s+)?(?:food\s+)?(?:log|diary|tracker|journal|calories|macros)\b/i, "").replace(/\b(?:for|to)\s+(?:my\s+)?calories\b/i, "");
  if (!/\b(ate|eat|eaten|eating|had|have had|log|logged|for (breakfast|lunch|dinner|supper|snack))\b/i.test(q) || /\bwater\b/i.test(q) && !/,|\band\b/i.test(q)) return null;
  if (/\b(had|have)\s+(a|an)\s+(good|great|bad|rough|long|nice|busy|hard|tough|ok|okay)\s+(day|time|week|night)\b/i.test(q) || /\b(had|have) (to|an? (appointment|meeting))\b/i.test(q)) return null;
  const meal = mealOf(q, now);
  let body = q.replace(/^(?:please\s+)?(?:i\s+)?(?:just\s+)?(?:ate|eat|had|have had|eaten|log(?:ged)?|i'm eating|eating)\s+/i, "").replace(/\b(?:for|at|with)\s+(breakfast|lunch|dinner|supper|snacks?|brunch)\b/gi, " ").replace(/\b(today|this morning|tonight|just now)\b/gi, " ");
  const date = /\byesterday\b/i.test(q) ? addDays(dayKey(now), -1) : undefined;
  body = body.replace(/\byesterday\b/i, " ");
  // "log pizza 300 calories": their own number.
  const own = /^(.+?)\s+(\d{2,4})\s*(?:kcal|calories|cals?)\b/i.exec(clean(body));
  if (own) return { actions: [{ type: "log_food", meal, items: [{ name: cap(clean(own[1])), kcal: Number(own[2]) }], ...(date ? { date } : {}) }] };
  const items: { name: string; kcal: number; p?: number; c?: number; f?: number; servings?: number }[] = [];
  const unknown: string[] = [];
  for (const part of splitItems(body.replace(/\bwith\b/gi, ","))) {
    const qm = /^(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|half(?: a)?|a couple(?: of)?|some)\s+(?:(?:slices?|pieces?|bowls?|cups?|plates?|servings?|glass(?:es)?|cans?|bottles?)\s+(?:of\s+)?)?(.+)$/i.exec(part);
    const count = qm ? (/^half/i.test(qm[1]) ? 0.5 : /couple/i.test(qm[1]) ? 2 : /some/i.test(qm[1]) ? 1 : numberOf(qm[1])) : 1;
    const name = qm ? qm[2] : part;
    const f = findFood(name);
    if (!f) { unknown.push(name); continue; }
    // "2 scrambled eggs" is one serving of Scrambled eggs (2 eggs); "2 eggs" is two of Egg (1 egg).
    const perServing = Number(/^(\d+)/.exec(f.serving)?.[1] ?? 1);
    const servings = Math.round((Number.isFinite(count) ? count : 1) / (perServing > 1 && /^\d+\s+(eggs?|slices?|links?|wings?|sticks?|meatballs?|dumplings?|crackers?|cookies?)/i.test(f.serving) ? perServing : 1) * 100) / 100 || 1;
    items.push({ name: f.name, kcal: f.kcal, p: f.p, c: f.c, f: f.f, ...(servings !== 1 ? { servings } : {}) });
  }
  if (!items.length && !unknown.length) return null;
  if (weak && !items.length) return null;
  const note = unknown.length ? `I don't know the calories for ${unknown.map((u) => `"${u}"`).join(" and ")} offline. Say "log ${unknown[0]} 300 calories" with the number and I'll add it.` : undefined;
  return { reply: note, actions: items.length ? [{ type: "log_food", meal, items, ...(date ? { date } : {}) }] : [] };
}

const WORKOUTS: [RegExp, string, number][] = [ // name, minutes per mile (for "ran 3 miles")
  [/\b(ran|run|running|jog|jogged|jogging)\b/i, "Run", 10], [/\b(walk|walked|walking)\b/i, "Walk", 20], [/\b(bike|biked|biking|cycled|cycling|rode my bike|spin)\b/i, "Bike ride", 4],
  [/\b(swim|swam|swimming)\b/i, "Swim", 30], [/\b(hike|hiked|hiking)\b/i, "Hike", 30], [/\b(yoga)\b/i, "Yoga", 0], [/\b(pilates)\b/i, "Pilates", 0], [/\b(lift|lifted|lifting|weights|strength)\b/i, "Strength training", 0],
  [/\b(stretch|stretched|stretching)\b/i, "Stretching", 0], [/\b(dance|danced|dancing|zumba)\b/i, "Dance", 0], [/\b(played|play)\s+(basketball|soccer|tennis|pickleball|football|golf|volleyball|baseball|hockey)\b/i, "", 0],
  [/\b(worked out|work out|workout|exercised|exercise|gym|cardio|hiit|crossfit)\b/i, "Workout", 0],
];
function workout(q: string): Out {
  const hit = WORKOUTS.find(([re]) => re.test(q));
  if (!hit || /\b(remind|schedule|plan|tomorrow|next)\b/i.test(q)) return null;
  const name = hit[1] || cap(hit[0].exec(q)![2]);
  let minutes = 0;
  const mins = /(\d+(?:\.\d+)?|an|a|one|two|half an?)\s*(minutes?|mins?|hours?|hrs?|h)\b/i.exec(q);
  if (mins) { const n = /half/i.test(mins[1]) ? 0.5 : numberOf(mins[1]); minutes = Math.round((Number.isFinite(n) ? n : 1) * (/^h/i.test(mins[2]) ? 60 : 1)); }
  const miles = /(\d+(?:\.\d+)?)\s*(miles?|mi|k|km)\b/i.exec(q);
  if (!minutes && miles && hit[2]) { const mi = Number(miles[1]) * (/^k/i.test(miles[2]) ? 0.621 : 1); minutes = Math.round(mi * hit[2]); }
  if (!minutes) return { reply: `How long was the ${name.toLowerCase()}? Say it with minutes, like "${name.toLowerCase()} for 30 minutes".`, actions: [] };
  return { actions: [{ type: "log_workout", name, minutes }] };
}

function weight(q: string, pic: Picture): Out {
  const m = /\b(?:(?:i\s+)?weigh(?:ed)?(?:\s+in\s+at)?|my weight is|weight:?|log (?:my\s+)?weight(?:\s+(?:of|as|at))?|i'm at|i am at)\s+(\d{2,3}(?:\.\d+)?)\s*(lbs?|pounds?|kg|kgs|kilos?)?\b/i.exec(q);
  if (!m) return null;
  let v = Number(m[1]);
  const units = /units (lb|kg)/.exec(pic.text)?.[1] ?? "lb";
  const said = m[2] ? (/^k/i.test(m[2]) ? "kg" : "lb") : units;
  if (said !== units) v = said === "kg" ? v * 2.20462 : v / 2.20462;
  return { actions: [{ type: "log_weight", value: Math.round(v * 10) / 10 }] };
}

function sleep(q: string, now: Date): Out {
  if (!/\b(slept|sleep|went to bed|bedtime|woke up|got up)\b/i.test(q) || /\b(remind|schedule|how)\b/i.test(q)) return null;
  const T = "(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a|p)?|midnight|noon)";
  let bed: string | undefined, wake: string | undefined;
  const range = new RegExp(`\\bfrom\\s+${T}\\s+(?:to|until|till)\\s+${T}`, "i").exec(q);
  const b = new RegExp(`\\b(?:bed|slept|sleep|asleep)\\b[^\\d]*?(?:at|around)\\s+${T}`, "i").exec(q);
  const w = new RegExp(`\\b(?:woke(?: up)?|got up|wake(?: up)?)\\s+(?:at|around)\\s+${T}`, "i").exec(q);
  const nightClock = (s: string) => { const c = parseClock(s); if (!c) return undefined; const h = Number(c.slice(0, 2)); return !/a|p/i.test(s) && h >= 7 && h < 12 ? `${String(h + 12).padStart(2, "0")}${c.slice(2)}` : c; };
  const morningClock = (s: string) => { const c = parseClock(s); if (!c) return undefined; const h = Number(c.slice(0, 2)); return !/a|p/i.test(s) && h >= 13 && h <= 18 ? `${String(h - 12).padStart(2, "0")}${c.slice(2)}` : c; };
  if (range) { bed = nightClock(range[1]); wake = morningClock(range[2]); }
  if (b) bed = nightClock(b[1]); if (w) wake = morningClock(w[1]);
  const hours = /\bslept\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/i.exec(q);
  if (hours && !bed) {
    wake = wake ?? (now.getHours() < 12 ? `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` : "07:00");
    const [wh, wm] = wake.split(":").map(Number); const t = (wh * 60 + wm - Math.round(Number(hours[1]) * 60) + 1440) % 1440;
    bed = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  }
  if (!bed || !wake) return { reply: "When did you go to bed and wake up? Like \"slept from 11 to 6:30\".", actions: [] };
  return { actions: [{ type: "log_sleep", bed, wake }] };
}

function memory(q: string, all: Row[]): Out {
  let m = /^(?:please\s+)?(?:remember|don'?t forget|keep in mind)(?:\s+that)?\s+(.+)$/i.exec(q);
  if (m && !/^(to|me to)\b/i.test(m[1])) return { actions: [{ type: "remember", text: cap(clean(m[1])) }] };
  m = /^(?:please\s+)?forget(?:\s+that|\s+about)?\s+(.+)$/i.exec(q);
  if (m) { const r = match(all, ["m"], m[1]); if (r) return { actions: [{ type: "forget", ref: r.ref }] }; }
  return null;
}

function day(q: string, now: Date): Out {
  const m = /^(?:today|my day|this day)\s+(?:was|has been|is)\s+(.+)$|^i\s+(?:had|am having|'m having)\s+an?\s+(.+?\s+day.*)$/i.exec(q);
  if (!m) return null;
  const t = (m[1] ?? m[2]).toLowerCase();
  const mood = /amazing|awesome|great|fantastic|wonderful|perfect|best/.test(t) ? 5 : /good|nice|fun|productive|happy/.test(t) ? 4 : /ok|okay|fine|alright|meh|so so/.test(t) ? 3 : /rough|hard|tough|bad|stressful|long|tiring|exhausting|sad/.test(t) ? 2 : /terrible|awful|horrible|worst/.test(t) ? 1 : undefined;
  return { actions: [{ type: "log_day", text: cap(clean(q)), ...(mood ? { mood } : {}), date: dayKey(now) }] };
}

function appCommand(q: string, app: AppInfo | undefined): Out {
  if (!app) return null;
  const quick = quickCommand(q, app);
  if (quick) return { actions: quick };
  const t = q.toLowerCase().replace(/[.!?]+$/, "").trim();
  // Names said loosely: "open my calendar", "add the potty training plugin", "remove budget".
  const open = /^(?:please\s+)?(?:open|go to|show me|take me to|launch|start)\s+(?:my\s+|the\s+)?(.+?)(?:\s+(?:app|page|plugin|tab))?$/.exec(t);
  if (open) {
    const said = open[1].replace(/\s+and\s+/g, " & ");
    const lab = (a: { label: string }) => a.label.toLowerCase().replace(/\s+and\s+/g, " & ");
    const hit = app.apps.find((a) => lab(a) === said) ?? app.apps.find((a) => lab(a).includes(said) || said.includes(lab(a)));
    if (hit) return { actions: [{ type: "open_app", id: hit.id }] };
  }
  const plug = /^(?:please\s+)?(add|install|get|download|remove|uninstall|delete)\s+(?:the\s+)?(.+?)\s+(?:plugin|app)$/.exec(t);
  if (plug) {
    const hit = findPlugin(app.gallery, plug[2]);
    if (hit) return { actions: [{ type: /add|install|get|download/.test(plug[1]) ? "add_plugin" : "remove_plugin", id: hit.id }] };
  }
  return null;
}

// ── Questions about their own things ───────────────────────────────────────────────────────────────────────
function dataAnswer(q: string, ctx: OfflineContext): string | null {
  const t = q.toLowerCase(); const pic = ctx.pic; const today = dayKey(ctx.now);
  if (!/^(what|what'?s|whats|how|do i|did i|is there|are there|any|show|list|tell me|when|which|my)\b/.test(t.trim()) && !/\?\s*$/.test(t)) return null;
  const all = rows(pic);
  const day = /tomorrow/.test(t) ? addDays(today, 1) : parseWhen(t.replace(/\b(what|on|my|calendar|schedule|have|do i)\b/g, " "), ctx.now).date ?? (/today|tonight/.test(t) ? today : undefined);
  const list = (rs: Row[]) => rs.map((r) => `- ${noRefs(r.line)}`).join("\n");
  // Their own calendar: "what's on my calendar", "am I free Friday", "my plans tomorrow". Not "what does free mean",
  // "free things to do" or "what is a calendar", which are about the word.
  const mine = /\b(my|i|i'?m|me|we|our|us)\b/.test(t) || !!day;
  const freeMe = /\b(am i|are we|i'?m|we'?re|be|i be) (free|busy)\b|\b(free|busy) (on|at|this|next|tomorrow|today|tonight|morning|afternoon|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bfree time\b|\bwhen am i\b/.test(t);
  if ((mine && /\b(calendar|schedule|events?|appointments?|plans)\b/.test(t)) || freeMe || (/\bwhat do i have\b|\bwhat'?s (on|happening|going on)\b|\banything (on|for)\b/.test(t) && day)) {
    const d = day ?? today;
    const evs = all.filter((r) => r.kind === "e" && r.date === d);
    const due = /\b(calendar|events?|appointments?)\b/.test(t) ? [] : all.filter((r) => r.kind === "t" && r.date === d);
    if (!section(pic, /^Calendar/)) return "I can't see your calendar here. Turn on Calendar in Arise Intelligence's settings.";
    if (!evs.length && !due.length) return `Nothing on your calendar ${niceDay(d, today)}.`;
    return `${cap(niceDay(d, today))}:${evs.length ? `\n${list(evs)}` : ""}${due.length ? `\nTo-dos due:\n${list(due)}` : ""}`;
  }
  if (/\boverdue\b|\blate\b|\bbehind\b/.test(t)) { const od = all.filter((r) => r.kind === "t" && r.date && r.date < today); return od.length ? `Overdue:\n${list(od)}` : "Nothing is overdue. Nice!"; }
  // The rest are about their own lists and logs: "what are some good habits", "how do I set goals", "how much
  // protein do I need" and "how do I make a to-do list" are general questions, for the knowledge.
  const tt = t.trim().replace(/^(what'?s|whats)\b/, "what is");
  const personal = /\b(my|mine|our|me|us)\b|\b(do|did|have|had) i (have|had|got|log|logged|eat|eaten|ate|drink|drunk|drank|do|done|did|finish|finished)\b|\bi'?ve\b|\bam i\b|\b(today|tonight|tomorrow|yesterday|this week|left|so far|due)\b|^any\b/.test(tt);
  const general = /^(how (do|can|should|to|would)|what (is|are) (a |an |the )?(good|best|healthy|some)|why|tips)\b/.test(tt);
  const own = (personal && !general) || /^(show|list|read)\b|^what (is|are) (on )?(the|my) (grocery|shopping|to-?do)/.test(tt);
  if (!own) return null;
  if (/\b(to-?dos?|tasks?|to do list|need to do|have to do|reminders)\b/.test(t)) {
    const open = all.filter((r) => r.kind === "t");
    const pick = day ? open.filter((r) => r.date === day) : open;
    if (!pick.length) return day ? `No to-dos due ${niceDay(day, today)}.` : "You have no open to-dos.";
    return `${day ? `Due ${niceDay(day, today)}` : `Your to-dos (${pick.length})`}:\n${list(pick.slice(0, 15))}${pick.length > 15 ? `\n…and ${pick.length - 15} more.` : ""}`;
  }
  if (/\b(grocery|groceries|shopping list|from the store|need to buy)\b/.test(t)) { const g = all.filter((r) => r.kind === "g"); return g.length ? `Your grocery list:\n${list(g)}` : "Your grocery list is empty."; }
  if (/\bhabits?\b/.test(t)) { const h = all.filter((r) => r.kind === "h"); return h.length ? `Your habits:\n${list(h)}` : "You don't have any habits yet. Say \"start a habit of reading\"."; }
  if (/\bgoals?\b/.test(t)) { const g = all.filter((r) => r.kind === "goal"); return g.length ? `Your goals:\n${list(g)}` : "You don't have any goals yet. Say \"my goal is to run a 5K by June\"."; }
  if (/\bnotes?\b/.test(t)) { const n = all.filter((r) => r.kind === "n"); return n.length ? `Your recent notes:\n${list(n)}` : "No notes yet."; }
  if (/\b(remember|know about me)\b/.test(t)) { const m = all.filter((r) => r.kind === "m"); return m.length ? `Here's what you've told me:\n${list(m)}` : "You haven't asked me to remember anything yet. Say \"remember that I'm allergic to peanuts\"."; }
  if (/\b(calories|kcal|eaten|ate today|food today|macros|protein)\b/.test(t)) { const l = lineOf(pic, /^Food today:/); return l ? noRefs(l).replace(/^Food today:/, "Today:") : "I can't see your food diary here. Turn on Food diary in Arise Intelligence's settings."; }
  if (/\bwater\b/.test(t)) { const l = lineOf(pic, /^Water today:/); return l ? noRefs(l).replace(/^Water today:/, "Water today:") : null; }
  if (/\bworkouts?\b|\bexercise\b/.test(t)) { const l = lineOf(pic, /^Workouts today:/) ?? lineOf(pic, /^Recent workouts:/); return l; }
  if (/\b(weigh|weight)\b/.test(t)) { const l = lineOf(pic, /^Weigh-ins:/); return l ? `Your weigh-ins: ${l.replace(/^Weigh-ins:\s*/, "")}` : null; }
  if (/\bsleep\b/.test(t)) return lineOf(pic, /^Last sleep logged:/);
  if (/\bwhat'?s next\b|\bnext up\b/.test(t)) {
    const nowT = `${String(ctx.now.getHours()).padStart(2, "0")}:${String(ctx.now.getMinutes()).padStart(2, "0")}`;
    const ev = all.filter((r) => r.kind === "e" && r.date && (r.date > today || (r.date === today && (/(\d{2}:\d{2})/.exec(r.line)?.[1] ?? "99") >= nowT)));
    return ev.length ? `Next on your calendar: ${noRefs(ev[0].line)}` : "Nothing coming up on your calendar.";
  }
  return null;
}

/** A plugin's guide topic by any important word of its name ("what does the budget plugin do" → Budget & Bills). */
function guideByTitle(q: string) {
  const qw = new Set(q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !/^(what|does|plugin|plugins|app|apps|arise|this|that|with|about|have|work|works|tell|they|there|which|your|from)$/.test(w)));
  let best: ReturnType<typeof guideTopics>[number] | null = null, score = 0;
  for (const t of guideTopics()) { const n = t.title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => qw.has(w)).length; if (n > score) { best = t; score = n; } }
  return best;
}

// ── Help ───────────────────────────────────────────────────────────────────────────────────────────────────
export const OFFLINE_HELP = `I'm Ari, working right on this device. No internet needed. I can:
- Add to-dos: "remind me to call mom tomorrow at 3"
- Check things off: "mark buy milk done"
- Change to-dos: "flag the report", "set buy milk for Friday", "add a note to the report: use the new numbers"
- Calendar: "dentist Friday at 2:30", "move the dentist to Monday"
- Groceries: "add eggs, milk and bread to my grocery list"
- Food and water: "I had 2 eggs and toast for breakfast", "track a McDonald's double cheeseburger", "drank 16 oz of water"
- Workouts, weight and sleep: "ran 3 miles", "I weigh 180", "slept from 11 to 6:30"
- Notes, goals, habits and memories: "note: wifi password is…", "start a habit of reading", "remember that I'm vegetarian"
- The app: "night mode", "open my calendar", "add the budget plugin"
- Your things: "what's on my calendar tomorrow?", "what's overdue?"
- Common knowledge: "capital of Peru", "350 F to C", "20% tip on 45", "days until Christmas", "how long to cook chicken"
- Thinking it through: "which is bigger, France or Spain?", "how long ago did the Titanic sink?", "how old is Taylor Swift?"
- Translations, health, history and news: "how do you say thank you in French", "what is ibuprofen for", "what happened in 1969"`;

// ── The whole message ──────────────────────────────────────────────────────────────────────────────────────
/** Splits "add milk to groceries and remind me to call mom" into its commands (lists like "milk and eggs" stay whole). */
export function clauses(q: string): string[] {
  return q.split(/\s*(?:;|\.\s+|\band then\b|\bthen\b|,?\s+and also\b|,?\s+also\b|,?\s+and\s+(?=(?:remind|add|put|log|mark|check|schedule|book|delete|remove|move|note|i (?:ate|had|drank|ran|walked|weigh)|drank|ran|walked|start|set|turn|open|remember|cancel)\b))\s*/i).map(clean).filter(Boolean);
}

const COMMANDS = (q: string, ctx: OfflineContext, all: Row[]): Out =>
  appCommand(q, ctx.app) ?? expense(q, ctx.pic, ctx.now) ?? potty(q, ctx.app, ctx.pic) ?? removeFood(q, all) ?? memory(q, all) ?? moreTaskCommands(q, all, ctx.now) ?? addNote(q) ?? addGoal(q, ctx.now) ?? habits(q, all) ?? groceries(q) ?? checkGrocery(q, all)
  ?? updateTask(q, all, ctx.now) ?? reopenTask(q, all) ?? removeThing(q, all) ?? completeTask(q, all)
  ?? water(q) ?? weight(q, ctx.pic) ?? sleep(q, ctx.now) ?? workout(q) ?? food(q, ctx.now) ?? day(q, ctx.now) ?? feeling(q, ctx.now)
  ?? addEvent(q, ctx.now) ?? addTask(q, ctx.now) ?? datedTask(q, ctx.now);

/** "call the bank tomorrow", "urgent: pay the electric bill friday": something to do with a when is a to-do. */
function datedTask(q: string, now: Date): Out {
  if (/\?\s*$/.test(q) || /^(what|who|when|where|why|how|is|are|was|do|does|did|i|we|my|today|it|tell|explain|describe|define|teach|facts?|info|can|could|would|should)\b/i.test(q)) return null;
  const pre = q.replace(/^(urgent|important|asap|todo|to-do|reminder)\s*[:!-]\s*/i, "");
  const w = parseWhen(pre, now);
  // No when: only things that are plainly a to-do ("call mom", "buy a gift for Leo", "pay the water bill").
  if (!w.found && !/^(call|email|text|pay|buy|pick up|return|send|mail|clean|wash|fix|book|renew|sign|print|order|bring|drop off|take|finish|study|practice|water|feed|walk|vacuum|mow|wrap|schedule)\s+\S/i.test(pre)) return null;
  return addTask(`remind me to ${pre}${pre !== q && HIGH.test(q.split(/[:!-]/)[0]) ? " important" : ""}`, now);
}

/** Arise Offline AI's answer: changes to make and/or what to say. `confident` is false when it isn't sure (then the
 *  cloud AI should answer when there's internet). */
/** Every kind of knowledge, in the order that gives the most specific answer. */
const capitalOf = (n: string) => COUNTRY_LIST.find((c) => c.name === n)?.capital;
const know = (q: string, ctx: OfflineContext) => wordSums(q.toLowerCase().replace(/,(?=\d{3}\b)/g, "")) ?? geo3Answer(q, ctx.now) ?? computeAnswer(q, ctx.now) ?? moreMath(q, ctx.now) ?? calorieAnswer(q) ?? presidentParty(q) ?? packNameAnswer(q) ?? longerPerson(q, people2Answer(q, presidentsIn), peopleAnswer(q)) ?? peopleAnswer(q)
  ?? elementMoreAnswer(q) ?? countries3Answer(q) ?? worldAnswer(q) ?? countryMoreAnswer(q, capitalOf) ?? placeAnswer(q) ?? natureAnswer(q) ?? extraAnswer(q) ?? sports2Answer(q) ?? medicalAnswer(q) ?? spaceAnswer(q) ?? newsAnswer(q, ctx.now) ?? historyAnswer(q, presidentName) ?? geo2Answer(q) ?? mediaAnswer(q) ?? translateAnswer(q) ?? wordAnswer(q) ?? meaningAnswer(q) ?? factAnswer(q, ctx.facts ?? []) ?? wordAnswer(q, true);

/** Of two people found, the one whose name is longer when it starts with the other's ("Martin Luther King Jr.", not
 *  "Martin Luther", for "who was martin luther king jr"). */
function longerPerson(q: string, a: string | null, b: string | null): string | null {
  if (!a || !b || a === b) return a;
  const who = (x: string) => (/^(.+?) (?:is|was|were) /.exec(x)?.[1] ?? "").toLowerCase().replace(/[^a-z ]/g, "").trim();
  const wa = who(a), wb = who(b), tq = q.toLowerCase().replace(/[^a-z ]/g, " ");
  return wa && wb.length > wa.length && wb.startsWith(wa) && tq.includes(wb.split(" ").slice(0, 3).join(" ")) ? b : a;
}
/** A fun fact, different each time it's asked. */
let facts: string[] | null = null;
const funFact = (now: Date, seed: string) => {
  facts ??= allFacts().map((f) => f.a).filter((a) => a.length > 40 && a.length < 220 && !/\byou\b|\byour\b|^(To |Use |Cook |Press |Open |Go )|^[^.:]*\bideas\b[^.:]*:/i.test(a));
  return pick([...facts, ...packSet("facts")], seed + now.getSeconds() + now.getMilliseconds(), now);
};

/** "what about Spain?", "and Texas?", "tell me more", "what else": the last question asked again. */
/** The country or US state a sentence is about ("what's the capital of France?" → "France"), longest name first. */
function placeIn(text: string): string | null {
  const t = ` ${text.toLowerCase().replace(/[^a-z' ]/g, " ")} `;
  let best: string | null = null;
  for (const c of COUNTRY_LIST) for (const n of [c.name, ...c.names]) if (n.length > (best?.length ?? 2) && t.includes(` ${n.toLowerCase()} `)) best = c.name;
  for (const st of US_STATES) if (st.length > (best?.length ?? 2) && t.includes(` ${st.toLowerCase()} `)) best = st;
  return best;
}
const US_STATES = "Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming".split("|");

function followUp(q: string, ctx: OfflineContext): OfflineResult | null {
  const answered = [...(ctx.history ?? [])].reverse().filter((t) => t.kind === "answer" || t.kind === "data");
  // The question the follow-ups are about: the last one that wasn't itself a follow-up ("what about Spain?").
  const last = answered.find((t) => !/^(what about|how about|and|same for|what for)\b/i.test(t.q.trim())) ?? answered[0];
  if (!last) return null;
  const t = q.toLowerCase().replace(/[?!.]+$/, "").trim();
  const about = /^(?:what|how) about (?:the )?(.+)$|^and (?:the )?(.+)$|^(?:same|what) for (.+)$/.exec(t);
  if (about) {
    const x = (about[1] ?? about[2] ?? about[3]).trim();
    const w = last.q.replace(/[?!.]+$/, "").split(/\s+/);
    // A number takes the place of the number like it ("and 20%?" after "what's 15% of 80").
    if (/^\$?\d[\d.,]*%?$/.test(x)) {
      const pct = x.endsWith("%"), at = w.findIndex((v) => /^\$?\d[\d.,]*%?$/.test(v) && v.endsWith("%") === pct);
      if (at >= 0) { const a = know([...w.slice(0, at), x, ...w.slice(at + 1)].join(" "), ctx); if (a && a !== last.a) return { reply: a, actions: [], confident: true, kind: "answer" }; }
    }
    // Swap a name in the last question for the new one, longest names (from the end) first.
    for (let n = Math.min(3, w.length - 1); n >= 1; n--) for (let i = w.length - n; i >= 1; i--) {
      const ask = [...w.slice(0, i), x, ...w.slice(i + n)].join(" ");
      const a = know(ask, ctx);
      if (a && a !== last.a) return { reply: a, actions: [], confident: true, kind: "answer" };
    }
    const a = know(x, ctx);
    if (a) return { reply: a, actions: [], confident: true, kind: "answer" };
  }
  // "say that again", "in simple words", "is that true?", "how do you know?", "who/what was that?".
  if (/^(say that again|repeat that|repeat|come again|what did you say|say it again|one more time)$/.test(t)) return { reply: last.a, actions: [], confident: true, kind: "answer" };
  if (/^(simpler|in simple (words|terms)|explain (it )?(simpler|simply|like i'?m (5|five))|eli5|make it simpler|shorter|tldr|tl;dr|too long|sum it up|summarize( that)?)$/.test(t)) {
    const first = /^.+?[.!?](?=\s|$)/.exec(last.a)?.[0] ?? last.a;
    return { reply: `In short: ${first}`, actions: [], confident: true, kind: "answer" };
  }
  if (/^(is that (true|right|correct|accurate)|are you sure|for real|really|you sure|is that a fact)$/.test(t)) return { reply: "Yes, that's what my offline notes say. They were checked when this version was made, but things can change; switch to Online for the very latest.", actions: [], confident: true, kind: "chat" };
  if (/^(how do you know( that)?|where did you (get|hear|learn) that|what'?s your source|source)$/.test(t)) return { reply: "It's from the knowledge built into Arise Offline AI on this device, written and checked before this version came out. Nothing was looked up online.", actions: [], confident: true, kind: "chat" };
  if (/^(tell me more|more|more please|go on|keep going|continue|elaborate|explain more|what else|anything else|anything else about (it|that)|more info|more details|and|and then|interesting|tell me something else about (it|that))$/.test(t)) {
    const more = relatedFact(`${last.q} ${last.a}`, [last.a, ...(ctx.history ?? []).map((h) => h.a)]);
    return { reply: more ?? "That's all I have on that offline. Switch to Online and Ari can go much deeper.", actions: [], confident: true, kind: more ? "answer" : "chat" };
  }
  return null;
}

/** Arise Offline AI's answer. Two questions in one ("what's the capital of France and Germany", "how tall is
 *  Everest and K2") get both answers. */
export function offlineAnswer(question: string, ctx: OfflineContext): OfflineResult {
  const full = answerOne(question, ctx);
  const both = full.kind === "answer" && full.confident ? twoInOne(question, full.reply, ctx) : null;
  if (both) return { ...full, reply: both };
  // "What is Easter" gets what it is and when it is next.
  if (full.kind === "answer" && full.confident && /^(what('?s| is)|tell me about|explain|history of|why do we celebrate)\b/i.test(question.trim())) {
    const when = holidayDate(question, ctx.now);
    if (when && !full.reply.includes(when) && !/\b20\d\d\b/.test(full.reply)) return { ...full, reply: `${full.reply}\n\n${when}` };
  }
  return full;
}
function twoInOne(question: string, fullReply: string, ctx: OfflineContext): string | null {
  const q = question.trim().replace(/[?!.]+$/, "");
  const m = /^(.*\b(?:what|who|where|when|how|which|is|are|was|were|does|do|did)\b.*?)\s*,?\s+(?:and|&)\s+(.+)$/i.exec(q);
  if (!m || /\bbetween\b|\b(difference|compare|vs|versus)\b/i.test(q) || m[2].split(/\s+/).length > 8) return null;
  const left = answerOne(m[1], ctx);
  if (left.kind !== "answer" || !left.confident) return null;
  const turn = { q: m[1], a: left.reply, kind: "answer", at: Date.now() };
  const rightQ = /^(what|who|where|when|how|which|is|are|was|were|does|do|did|can|why)\b/i.test(m[2]) ? m[2] : `what about ${m[2]}`;
  const right = answerOne(rightQ, { ...ctx, history: [...(ctx.history ?? []), turn] });
  if (right.kind !== "answer" || !right.confident || right.reply === left.reply || /closest thing I know/.test(left.reply + right.reply)) return null;
  // Two answers about one thing ("a last will and testament") aren't two questions.
  const start = (x: string) => x.toLowerCase().split(/\s+/).slice(0, 4).join(" ");
  const said = (m[2].toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !/^(the|what|about|and)$/.test(w));
  if (start(left.reply) === start(right.reply) || (said.length && said.every((w) => left.reply.toLowerCase().includes(w)))) return null;
  // Only when the question as a whole got just one of the two answers (so "Romeo and Juliet" stays one thing).
  if (fullReply !== left.reply && fullReply !== right.reply) return null;
  return `${left.reply}\n\n${right.reply}`;
}

/** "what is the meaning of the word serendipity", "what does the word ubiquitous mean" → "what does serendipity
 *  mean". With `loose`, also "serendipity meaning" and "what is the meaning of serendipity" (tried only when nothing
 *  else knew them, so "gratitude meaning" keeps its fuller answer). */
function wordMeaning(q: string, loose = false): string {
  const t = q.trim().replace(/[?!.]+$/, "");
  const m = /^(?:what(?:'s| is) the (?:meaning|definition) of the word|whats the meaning of the word|what does the word|define the word|meaning of the word|definition of the word|the meaning of the word)\s+["“']?([a-z'-]+)["”']?(?:\s+mean)?$/i.exec(t)
    ?? (loose ? /^(?:what(?:'s| is) the (?:meaning|definition) of|whats the meaning of)\s+["“']?([a-z'-]+)["”']?$/i.exec(t) ?? /^["“']?([a-z'-]+)["”']?\s+(?:meaning|definition)$/i.exec(t) : null);
  return m && !/^(life|it|this|that|love)$/i.test(m[1]) ? `what does ${m[1]} mean` : q;
}
/** The thing the last answers were about ("the Eiffel Tower", "dolphin"), for "how tall is it", "what do they eat". */
function lastSubjects(ctx: OfflineContext): string[] {
  const out: string[] = [];
  const PRON = /\b(it|its|they|them|their|this|that|he|she|his|her|him)\b/i;
  for (const h of [...(ctx.history ?? [])].reverse().slice(0, 6)) {
    if (h.kind !== "answer" && h.kind !== "data") continue;
    const t = h.q.toLowerCase().replace(/[?!.]+$/, "").trim();
    const m = /^(?:what|who|where)(?: is|'s| are| was| were) (?:a |an |the )?(.+)$/.exec(t) ?? /^(?:tell me|teach me|talk) about (?:a |an |the )?(.+)$/.exec(t)
      ?? /^(?:fun |interesting )?(?:facts?|info|information) (?:about|on) (?:a |an |the )?(.+)$/.exec(t) ?? /^(?:explain|describe|define) (?:a |an |the )?(.+)$/.exec(t)
      ?? /^how (?:tall|big|old|far|long|deep|heavy|fast|large|high|wide|hot|cold|many people live in) (?:is |are |was |were )?(?:a |an |the )?(.+)$/.exec(t)
      ?? /^who (?:invented|discovered|built|wrote|painted|founded|created|made|designed) (?:a |an |the )?(.+)$/.exec(t)
      ?? /^how many \w+ (?:does|do|did|is|are|in|on) (?:a |an |the )?(.+?)(?: have| has)?$/.exec(t);
    let x = m?.[1]?.trim();
    if (!x || PRON.test(x) || x.split(/\s+/).length > 5) {
      const a = /^(?:The |A |An )?([A-Z][\w'’.\- ]{1,40}?) (?:is|are|was|were|has|have|covers) /.exec(h.a);
      x = a && !PRON.test(a[1]) ? a[1] : undefined;
    }
    if (x && !out.some((o) => o.toLowerCase() === x!.toLowerCase())) out.push(x.replace(/^(capital of|population of) /, ""));
  }
  return out;
}
/** "how tall is it", "what do they eat", "which is taller": asked again about what was just talked about. */
function aboutLast(q: string, ctx: OfflineContext): string | null {
  const subs = lastSubjects(ctx);
  if (!subs.length) return null;
  const t = q.replace(/[?!.]+$/, "");
  const cmp = /^which (?:one )?(?:is|was|are|were) (\w+er|more \w+|older|bigger|taller|longer|larger|smaller|faster|heavier|deeper|higher|closer|farther)$/i.exec(t);
  if (cmp && subs.length >= 2) return compare(`which is ${cmp[1]}, ${subs[1]} or ${subs[0]}`, (x) => know(x, ctx));
  if (!/\b(it|its|they|them|their|this|that)\b/i.test(t) || /\b(what time is it|what day is it|is it (going to|gonna)|how is it going|it'?s)\b/i.test(t)) return null;
  const s = subs[0].replace(/^(a|an|the) /i, "");
  const ask = t.replace(/\b(its|their)\b/i, `${s}'s`).replace(/\b(it|they|them|this|that)\b/i, s);
  return ask === t ? null : know(ask, ctx);
}

function answerOne(question: string, ctx: OfflineContext): OfflineResult {
  // A game in progress, or starting one.
  const game = playGame(question);
  if (game) return { reply: game.reply, actions: [], confident: true, kind: "chat" };
  // Advice, quotes and compliments, from lists Arise's server can grow.
  const setAsk = /^(give me |tell me |share |i want |i need )?(an? |some |another |one more )?(random |good |life |daily |quick |inspirational |motivational |famous )?(advice|tip|life tip|piece of advice|tip of the day|quote|quote of the day|inspirational quote|motivational quote|compliment)( please| of the day)?[!?.]*$/i.exec(question.trim());
  if (setAsk) {
    const kind = /quote/i.test(setAsk[4]) ? "quotes" : /compliment/i.test(setAsk[4]) ? "compliments" : "advice";
    const BUILT: Record<string, string[]> = {
      advice: ["Do the hardest thing on your list first, while your energy is highest.", "If it takes less than two minutes, do it now.", "Write tomorrow's top three tasks before you go to bed.", "Drink a glass of water before your coffee.", "When you're upset, wait a day before you send that message.", "Save a little from every paycheck, even if it's small.", "Take a 10-minute walk when you feel stuck."],
      quotes: ["\"The secret of getting ahead is getting started.\" — often credited to Mark Twain", "\"Well done is better than well said.\" — Benjamin Franklin", "\"It always seems impossible until it's done.\" — often credited to Nelson Mandela", "\"Whether you think you can or you think you can't, you're right.\" — often credited to Henry Ford", "\"Act as if what you do makes a difference. It does.\" — William James"],
      compliments: ["You're doing better than you think.", "Your effort shows, and it matters.", "You make hard things look manageable.", "The people around you are lucky to have you."],
    };
    const list = [...(BUILT[kind] ?? []), ...packSet(kind as "advice" | "quotes" | "compliments")];
    return { reply: list[Math.floor(Math.random() * list.length)], actions: [], confident: true, kind: "chat" };
  }
  // Poems and stories, written for Arise (the phone's own AI model writes them on phones that have one).
  // Not "confident": with internet the cloud AI writes it, and the phone's own model when it has one.
  const made = createAnswer(question);
  if (made) return { reply: made.reply, actions: [], confident: false, kind: "write" };
  // Writing help reads their own words as typed (a typo to fix mustn't be auto-corrected first).
  const wrote = writeAnswer(question, ctx.now, ctx.history ?? [], ctx.name);
  if (wrote) return { reply: wrote.reply, actions: [], confident: true, kind: "write" };
  const pal = paletteFor(question);
  if (pal) return { reply: pal.reply, actions: [], confident: true, kind: "answer", visual: pal.visual };
  const q = fixTyping(normalize(wordMeaning(question)), knownWord).replace(/^(hey |hi |ok |okay )?(ari|arise)[,:]?\s+/i, "").replace(/^(can you|could you|would you|will you|please|do you know|i want to know|i wanna know|i was wondering|quick question|question)[,:]?\s+/i, "").replace(/\s+please[.!]?$/i, "").trim();
  if (/^(help|what can you do|what do you do|how do (i|you) use (you|this)|commands)\??$/i.test(q)) return { reply: OFFLINE_HELP, actions: [], confident: true, kind: "help" };
  // Talking, and follow-ups about the last answer, before anything is read as a command ("okay" adds nothing).
  // "how are you in Spanish" is a translation, not small talk.
  const said = /\b(in|into|to) (spanish|french|german|italian|portuguese|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)\b|^how do you say\b/i.test(q) ? translateAnswer(q) : null;
  if (said) return { reply: said, actions: [], confident: true, kind: "answer" };
  const chat = talk(q, ctx.history ?? [], ctx.now, { funFact: () => funFact(ctx.now, q), name: ctx.name });
  if (chat) return { reply: chat.reply, actions: [], confident: true, kind: "chat" };
  const fu = followUp(q, ctx);
  if (fu) return fu;
  // "who was his vice president?" after "who was Abraham Lincoln": he/she/his/her mean the person just talked about.
  // The person is the one last asked about ("who was Abraham Lincoln", "tell me about Marie Curie").
  const aboutWho = [...(ctx.history ?? [])].reverse().slice(0, 10).map((t) => /^(?:who (?:is|was|were)|who's|tell me about)\s+(.+?)[?!.]*$/i.exec(t.q.trim())?.[1]).find(Boolean);
  const subject = aboutWho && /^(who|what|when|where|how|which|is|was|did|does|were)\b/i.test(q) && /\b(he|she|his|her|him)\b/i.test(q) ? aboutWho : undefined;
  if (subject) {
    const ask = q.replace(/\b(his|her)\b/i, `${subject}'s`).replace(/\b(he|she|him)\b/i, subject);
    const a = ageAnswer(ask, ctx.now, (x) => know(x, ctx)) ?? know(ask, ctx);
    if (a) return { reply: a, actions: [], confident: true, kind: "answer" };
    // When they were born or died, from the short bio's years.
    const bio = know(`who was ${subject}`, ctx) ?? "";
    const yrs = /\((?:about )?(\d{3,4})(?: or \d{4})?–(\d{3,4})\)|\(born (\d{4})\)|born (?:in )?(\d{4})/.exec(bio);
    const who = /^(.+?) (?:is|was|were) /.exec(bio)?.[1] ?? subject;
    if (yrs && /\b(die|died|death|dead|alive|born|birth|old)\b/i.test(q)) {
      const born = yrs[1] ?? yrs[3] ?? yrs[4], died = yrs[2];
      if (/\b(die|died|death|dead|alive)\b/i.test(q)) return { reply: died ? `${who} died in ${died}${born ? ` (born ${born})` : ""}.` : `As far as my offline notes go (December 2026), ${who} is alive, born in ${born}.`, actions: [], confident: true, kind: "answer" };
      return { reply: `${who} was born in ${born}.`, actions: [], confident: true, kind: "answer" };
    }
  }
  // "what's its capital?" or "how many people live there?" after a question about a country or state.
  if (/\b(there|its|it|that country|this country|that state|this state|that place|they)\b/i.test(q) && /\b(capital|population|people|live|currency|money|language|speak|flag|drive|highest|mountain|big|area|continent|code|domain|largest city|biggest city|time zone|bird|located|where)\b/i.test(q)) {
    const place = [...(ctx.history ?? [])].reverse().slice(0, 6).map((h) => placeIn(h.q) ?? placeIn(h.a)).find(Boolean);
    if (place) {
      const ask = q.replace(/\b(that country|this country|that state|this state|that place)\b/i, place).replace(/\bits\b/i, `${place}'s`).replace(/\b(there|it|they)\b/i, (w) => (w.toLowerCase() === "they" ? `people in ${place}` : `${/^(live|located)/i.test(q.split(/\s+/).slice(-2).join(" ")) ? "in " : ""}${place}`));
      const a = know(ask, ctx);
      if (a) return { reply: a, actions: [], confident: true, kind: "answer" };
    }
  }
  const all = rows(ctx.pic);
  // Knowledge and their own things first for questions; commands first for everything else.
  const isQ = /\?\s*$/.test(q) || /^(what|what'?s|whats|who|who'?s|when|where|why|how|which|is|are|was|were|does|do|did|can|define|tell me|convert|calculate|spell|meaning|name|list|give me)\b/i.test(q);
  // Thinking it through: putting known facts together to compare, count back or work out an age.
  if (isQ || /\b(which|than|came first)\b|^(tell me|what do you know|facts? about|describe|teach me|explain|info)/i.test(q)) {
    const k = (x: string) => know(x, ctx);
    const reasoned = ageAnswer(q, ctx.now, k) ?? compare(q, k) ?? cameFirst(q, k) ?? howLongAgo(q, ctx.now, k) ?? overview(q, k, (x) => placeIn(x) !== null && placeIn(x)!.toLowerCase() === x.toLowerCase().replace(/^the /, ""));
    if (reasoned) return { reply: reasoned, actions: [], confident: true, kind: "answer" };
  }
  if (isQ) {
    // "how many calories in a banana" is about food, not their diary.
    const known = (/\b(calories|cals|kcal|protein|carbs|fat|macros|nutrition)\b.*\b(in|of)\b/i.test(q) && !/\b(i|my|me|today|eaten|ate|had)\b/i.test(q) ? calorieAnswer(q) : null) ?? dataAnswer(q, ctx) ?? know(q, ctx);
    if (known) return { reply: known, actions: [], confident: true, kind: /^(Today|Tomorrow|Your|Overdue|Due|Next|Here's|Nothing|No )/.test(known) ? "data" : "answer" };
    const guide = guideFor(q, 1)[0] ?? guideByTitle(q);
    if (guide && /\b(arise|plugin|app|hub|ari|todo super app|reader|plan|unlimited|premium)\b/i.test(q)) return { reply: guide.text.slice(0, 700), actions: [], confident: true, kind: "answer" };
  }
  const actions: Action[] = []; const notes: string[] = [];
  // Math said without a question word ("3/4 as a decimal", "5!", "average of 3, 4 and 8").
  const sum = moreMath(q, ctx.now);
  if (sum) return { reply: sum, actions: [], confident: true, kind: "answer" };
  // A list of to-dos said at once is one command, before it's split into parts.
  const list = manyTasks(q, ctx.now);
  if (list) return { reply: "", actions: list.actions, confident: true, kind: "action" };
  for (const c of clauses(q)) {
    const r = COMMANDS(c, ctx, all);
    if (r) { actions.push(...r.actions); if (r.reply) notes.push(r.reply); }
  }
  // A question that only got a "how long was the walk?" back ("what is yoga", "when do babies start walking") wasn't
  // a log entry: it goes on to the knowledge below.
  // "benefits of yoga" isn't a log entry either, when Ari knows about it.
  const knownInstead = !actions.length && notes.length && !isQ && !/\b(i|i'?m|i'?ve|i'?d|my|me|we|our)\b/i.test(q) ? know(q, ctx) : null;
  if (knownInstead) return { reply: knownInstead, actions: [], confident: true, kind: "answer" };
  if (actions.length || (notes.length && !isQ)) return { reply: notes.join(" "), actions, confident: actions.length > 0, kind: "action" };
  // A sum or conversion said without a question word ("12*7", "5 miles in km").
  const calc = know(q, ctx);
  if (calc) return { reply: calc, actions: [], confident: true, kind: "answer" };
  const again = aboutLast(q, ctx);
  if (again) return { reply: again, actions: [], confident: true, kind: "answer" };
  const meant = wordMeaning(q, true);
  const word = meant !== q ? know(meant, ctx) : null;
  if (word) return { reply: word, actions: [], confident: true, kind: "answer" };
  // Not known exactly: the closest thing Ari does know, said as that, rather than nothing (still not "confident", so
  // the cloud AI or the phone's own model answers when it can).
  const near = nearestFact(q);
  if (near) return { reply: `I don't have an exact answer to that offline. Here's the closest thing I know:\n\n${near}`, actions: [], confident: false, kind: "help" };
  return { reply: dontKnow(q, ctx.now), actions: [], confident: false, kind: "help" };
}
/** The fact closest to a question nobody answered, when it's clearly about the same thing. */
function nearestFact(q: string): string | null {
  if (q.trim().split(/\s+/).length < 3) return null;
  return relatedFacts(q, 1, true)[0] ?? null;
}
void niceClock;
