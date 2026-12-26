// Study (Dec 16, 2026): a Quizlet-style plugin in every hub (LifeHub, FamilyHub and WorkHub). Sets of terms and
// definitions, studied three ways: Flashcards (flip, then "Know it" or "Still learning"), Learn (multiple choice
// until every term is right) and Match (a timed game, term to definition). "Due today" lists the reviews to do,
// from each set's test date and the cards still being learned, and any study to-do sent to the hub's own list.
// The plugin keeps its data in the account (client lib/cloudDocs.ts useAppData("study")); this file is the logic.

export type StudyCard = {
  id: string; term: string; def: string;
  /** Marked "Know it", or answered right in Learn. */
  known: boolean;
  /** Has been studied at least once (Flashcards, Learn or Match). */
  seen: boolean;
  /** Wrong answers in Learn. */
  misses: number;
};
export type StudySet = {
  id: string; name: string; subject: string; cards: StudyCard[];
  /** The quiz or test day, YYYY-MM-DD, or "". */
  testDate: string;
  createdAt: string;
  /** The last day it was studied, YYYY-MM-DD, or "". */
  studiedAt: string;
  /** Best Match time in milliseconds (0: never played). */
  best: number;
};
/** A study to-do someone added themselves (the ones made from sets are worked out each day, see dueToday). */
export type StudyTodo = { id: string; title: string; setId: string; day: string; done: boolean };
export type StudyData = {
  sets: StudySet[];
  todos: StudyTodo[];
  /** Made-from-a-set items checked off, by item id, with the day they were checked. */
  done: Record<string, string>;
};
export type StudyMode = "cards" | "learn" | "match";
export type DueItem = { id: string; title: string; meta: string; setId: string; mode: StudyMode | ""; done: boolean; custom: boolean };

export const MAX_SETS = 300;
export const MAX_CARDS = 500;
const MAX_TODOS = 200;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+$/, "").slice(0, max) : "");
const day = (v: unknown) => (typeof v === "string" && DAY_RE.test(v) ? v : "");
const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);

export const emptyStudy = (): StudyData => ({ sets: [], todos: [], done: {} });

/** Makes whatever was saved (or nothing) safe to use. */
export function cleanStudy(raw: unknown): StudyData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const sets: StudySet[] = [];
  for (const s of Array.isArray(r.sets) ? r.sets : []) {
    if (!s || typeof s !== "object" || !isId((s as any).id) || seen.has((s as any).id)) continue;
    seen.add((s as any).id);
    const o = s as Record<string, unknown>;
    const ids = new Set<string>();
    const cards: StudyCard[] = [];
    for (const c of Array.isArray(o.cards) ? o.cards : []) {
      if (!c || typeof c !== "object" || !isId((c as any).id) || ids.has((c as any).id)) continue;
      ids.add((c as any).id);
      const k = c as Record<string, unknown>;
      cards.push({ id: k.id as string, term: str(k.term, 300), def: str(k.def, 1000), known: k.known === true, seen: k.seen === true || k.known === true,
        misses: typeof k.misses === "number" && Number.isFinite(k.misses) ? Math.max(0, Math.min(999, Math.floor(k.misses))) : 0 });
      if (cards.length >= MAX_CARDS) break;
    }
    sets.push({ id: o.id as string, name: str(o.name, 120) || "Untitled set", subject: str(o.subject, 60), cards, testDate: day(o.testDate),
      createdAt: typeof o.createdAt === "string" ? o.createdAt.slice(0, 40) : "", studiedAt: day(o.studiedAt),
      best: typeof o.best === "number" && Number.isFinite(o.best) && o.best > 0 ? Math.round(o.best) : 0 });
    if (sets.length >= MAX_SETS) break;
  }
  const todos: StudyTodo[] = [];
  const todoIds = new Set<string>();
  for (const t of Array.isArray(r.todos) ? r.todos : []) {
    if (!t || typeof t !== "object" || !isId((t as any).id) || todoIds.has((t as any).id)) continue;
    const o = t as Record<string, unknown>;
    const title = str(o.title, 200).trim();
    if (!title) continue;
    todoIds.add(o.id as string);
    todos.push({ id: o.id as string, title, setId: isId(o.setId) ? o.setId : "", day: day(o.day), done: o.done === true });
    if (todos.length >= MAX_TODOS) break;
  }
  const done: Record<string, string> = {};
  if (r.done && typeof r.done === "object" && !Array.isArray(r.done)) {
    for (const [k, v] of Object.entries(r.done as Record<string, unknown>)) if (k.length <= 140 && day(v)) done[k] = v as string;
  }
  return { sets, todos, done };
}

// ---------------------------------------------------------------------------------------------- days

const toDate = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd); };
/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export const daysBetween = (from: string, to: string) => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86400000);
export const addDays = (d: string, n: number) => { const x = toDate(d); x.setDate(x.getDate() + n); return localDay(x); };
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (d: string, long = false) => (long ? WEEKDAY_LONG : WEEKDAY)[toDate(d).getDay()];

/** The test, said the short way: "Test today", "Test tomorrow", "Test Fri" (this week), "Test Jan 9", or "" (none or past). */
export function testLabel(set: Pick<StudySet, "testDate">, today: string): string {
  if (!set.testDate) return "";
  const n = daysBetween(today, set.testDate);
  if (n < 0) return "";
  if (n === 0) return "Test today";
  if (n === 1) return "Test tomorrow";
  if (n < 7) return `Test ${weekday(set.testDate)}`;
  const d = toDate(set.testDate);
  return `Test ${d.toLocaleString("en-US", { month: "short" })} ${d.getDate()}`;
}

/** What shows at the bottom right of a set: its test if one is coming, else when it was last studied. */
export function whenLabel(set: StudySet, today: string): string {
  const t = testLabel(set, today);
  if (t) return t;
  if (!set.studiedAt) return "New";
  const n = daysBetween(set.studiedAt, today);
  if (n <= 0) return "Studied today";
  if (n === 1) return "Yesterday";
  if (n < 7) return `${n} days ago`;
  if (n < 14) return "Last week";
  if (n < 60) return `${Math.floor(n / 7)} weeks ago`;
  return "A while ago";
}

// ---------------------------------------------------------------------------------------------- progress

/** Share of the set's cards known, 0 to 1. */
export const mastered = (set: Pick<StudySet, "cards">) => (set.cards.length ? set.cards.filter((c) => c.known).length / set.cards.length : 0);
export const masteredPct = (set: Pick<StudySet, "cards">) => Math.round(mastered(set) * 100);
/** Cards still being learned: not known yet. */
export const learningCards = (set: Pick<StudySet, "cards">) => set.cards.filter((c) => !c.known);
/** Learn's three counts: mastered (known), familiar (studied, not known yet) and not studied. */
export function learnCounts(set: Pick<StudySet, "cards">) {
  let m = 0, f = 0, n = 0;
  for (const c of set.cards) { if (c.known) m++; else if (c.seen) f++; else n++; }
  return { mastered: m, familiar: f, fresh: n };
}

export type SetFilter = "all" | "soon" | "work";
export const SET_FILTERS: [SetFilter, string][] = [["all", "All"], ["soon", "Test soon"], ["work", "Needs work"]];
/** The sets under a filter, newest test first, then the most recently studied. */
export function filterSets(sets: StudySet[], f: SetFilter, today: string): StudySet[] {
  const soon = (s: StudySet) => !!s.testDate && daysBetween(today, s.testDate) >= 0 && daysBetween(today, s.testDate) <= 7;
  const list = sets.filter((s) => f === "all" || (f === "soon" ? soon(s) : s.cards.length > 0 && mastered(s) < 0.5));
  const key = (s: StudySet) => (soon(s) ? `0${s.testDate}` : `1${s.studiedAt ? 99999999 - Number(s.studiedAt.replace(/-/g, "")) : "z"}`);
  return [...list].sort((a, b) => key(a).localeCompare(key(b)));
}

// ---------------------------------------------------------------------------------------------- due today

const minutes = (cards: number, perCard: number) => Math.max(1, Math.ceil(cards * perCard));

/** Today's study: a review for each set with a test in the next week (or cards still being learned and studied
 *  before), a start for each set never studied, and the to-dos added by hand for today or left undone. */
export function dueToday(data: StudyData, today: string): DueItem[] {
  const out: DueItem[] = [];
  for (const s of data.sets) {
    if (!s.cards.length) continue;
    const left = learningCards(s).length;
    const n = s.testDate ? daysBetween(today, s.testDate) : -1;
    const soon = n >= 0 && n <= 7;
    if (!s.studiedAt && !soon) {
      const id = `start:${s.id}:${today}`;
      out.push({ id, title: `Start ${s.name}`, meta: `New set · ${s.cards.length} ${s.cards.length === 1 ? "term" : "terms"}`, setId: s.id, mode: "cards", done: data.done[id] === today, custom: false });
      continue;
    }
    if (left === 0 && !soon) continue;
    // The day before a test, and on the day: a Learn round over every card, not only the ones still being learned.
    const learn = soon && n <= 1;
    const count = learn ? s.cards.length : left || s.cards.length;
    const id = `review:${s.id}:${today}`;
    out.push({ id, title: learn ? `Learn round: ${s.name}` : `Review ${s.name} — ${count} ${count === 1 ? "card" : "cards"}`,
      meta: learn ? `Learn · ${minutes(count, 0.6)} min` : `Flashcards · ${minutes(count, 0.75)} min`, setId: s.id, mode: learn ? "learn" : "cards",
      done: data.done[id] === today, custom: false });
  }
  for (const t of data.todos) {
    if (t.day && t.day > today) continue;
    if (t.done && t.day && t.day < today) continue;
    out.push({ id: t.id, title: t.title, meta: t.setId ? (data.sets.find((s) => s.id === t.setId)?.name ?? "To-do") : "To-do", setId: t.setId, mode: "", done: t.done, custom: true });
  }
  return out;
}

/** Checks an item off (or back on) for today. */
export function toggleDue(data: StudyData, item: DueItem, today: string): StudyData {
  if (item.custom) return { ...data, todos: data.todos.map((t) => (t.id === item.id ? { ...t, done: !t.done, day: t.day || today } : t)) };
  const done = { ...data.done };
  if (done[item.id] === today) delete done[item.id]; else done[item.id] = today;
  // Old check-offs are only clutter.
  for (const [k, v] of Object.entries(done)) if (daysBetween(v, today) > 30) delete done[k];
  return { ...data, done };
}

// ---------------------------------------------------------------------------------------------- shuffling

/** A small seeded random number maker, so a shuffle stays put while a screen redraws. */
export function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffled<T>(list: readonly T[], seed: number): T[] {
  const r = seeded(seed), out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// ---------------------------------------------------------------------------------------------- Learn

export type LearnQuestion = { cardId: string; prompt: string; answer: string; options: string[] };
/** A multiple-choice question for one card: its definition, the right term and up to three other terms. Terms
 *  that are the same word are only offered once. */
export function learnQuestion(set: Pick<StudySet, "cards">, cardId: string, seed: number): LearnQuestion | null {
  const card = set.cards.find((c) => c.id === cardId);
  if (!card) return null;
  const others = [...new Set(set.cards.filter((c) => c.id !== cardId).map((c) => c.term.trim()).filter((t) => t && t.toLowerCase() !== card.term.trim().toLowerCase()))];
  const wrong = shuffled(others, seed).slice(0, 3);
  return { cardId, prompt: card.def, answer: card.term, options: shuffled([card.term, ...wrong], seed + 7) };
}
/** The order Learn asks in: cards still being learned first (most missed first), known ones after. */
export function learnQueue(set: Pick<StudySet, "cards">, all: boolean, seed: number): string[] {
  const pool = all ? set.cards : set.cards.filter((c) => !c.known);
  return shuffled(pool, seed).sort((a, b) => Number(a.known) - Number(b.known) || b.misses - a.misses).map((c) => c.id);
}

// ---------------------------------------------------------------------------------------------- Match

export const MATCH_PAIRS = 6;
export const MISS_PENALTY_MS = 1000;
export type MatchTile = { id: string; pair: string; text: string; term: boolean };
/** Up to six pairs from the set, terms and definitions mixed together. */
export function matchTiles(set: Pick<StudySet, "cards">, seed: number): MatchTile[] {
  const cards = shuffled(set.cards.filter((c) => c.term.trim() && c.def.trim()), seed).slice(0, MATCH_PAIRS);
  return shuffled(cards.flatMap((c) => [{ id: `${c.id}-t`, pair: c.id, text: c.term, term: true }, { id: `${c.id}-d`, pair: c.id, text: c.def, term: false }]), seed + 3);
}
/** "28.4s", or "1:05.2" past a minute. */
export function formatTime(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
}

// ---------------------------------------------------------------------------------------------- making sets

/** Terms pasted in, one per line: "term<Tab>definition" (as Quizlet and spreadsheets copy them), or "term - definition",
 *  "term — definition", "term: definition". Lines with no definition are kept with an empty one to fill in. */
export function parseTerms(text: string): { term: string; def: string }[] {
  const out: { term: string; def: string }[] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    const l = line.trim();
    if (!l) continue;
    const m = l.includes("\t") ? /^([^\t]*)\t+(.*)$/.exec(l) : /^(.+?)\s+[-–—]\s+(.+)$/.exec(l) ?? /^([^:]{1,80}):\s+(.+)$/.exec(l);
    const term = (m ? m[1] : l).trim().slice(0, 300), def = (m ? m[2] : "").trim().slice(0, 1000);
    if (term || def) out.push({ term, def });
    if (out.length >= MAX_CARDS) break;
  }
  return out;
}

export const newCard = (id: string, term = "", def = ""): StudyCard => ({ id, term, def, known: false, seen: false, misses: 0 });
export const newSet = (id: string, now: string): StudySet => ({ id, name: "", subject: "", cards: [], testDate: "", createdAt: now, studiedAt: "", best: 0 });

/** A set to try the plugin with, if there are none yet. */
export function sampleSet(makeId: () => string, now: string): StudySet {
  const terms: [string, string][] = [
    ["Mitochondria", "Makes ATP — the cell's energy — through respiration"],
    ["Ribosome", "Builds proteins from amino acids"],
    ["Nucleus", "Holds DNA and controls the cell"],
    ["Cell membrane", "Controls what enters and leaves the cell"],
    ["Chloroplast", "Captures light for photosynthesis (plants only)"],
    ["Golgi apparatus", "Packages and ships proteins"],
    ["Lysosome", "Breaks down waste with enzymes"],
    ["Vacuole", "Stores water and nutrients"],
    ["Cytoplasm", "Gel that fills the cell and holds the organelles"],
    ["Cell wall", "Rigid outer layer in plant cells"],
    ["Endoplasmic reticulum", "Network that moves materials; rough ER has ribosomes"],
    ["Centriole", "Helps organize cell division in animal cells"],
  ];
  return { ...newSet(makeId(), now), name: "Cell parts", subject: "Biology", cards: terms.map(([t, d]) => newCard(makeId(), t, d)) };
}

/** Marks a set studied today, and changes one card. */
export function updateCard(data: StudyData, setId: string, cardId: string, change: Partial<StudyCard>, today: string): StudyData {
  return { ...data, sets: data.sets.map((s) => s.id !== setId ? s : { ...s, studiedAt: today, cards: s.cards.map((c) => (c.id === cardId ? { ...c, seen: true, ...change } : c)) }) };
}
export const updateSet = (data: StudyData, setId: string, change: Partial<StudySet>): StudyData =>
  ({ ...data, sets: data.sets.map((s) => (s.id === setId ? { ...s, ...change } : s)) });
