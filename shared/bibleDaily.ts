// Bible (the Plugin Store's Bible plugin, components/family-hub/Bible.tsx): translations, the 66 books with a
// one-line summary each, reading plans, and the reader's progress (days read, streaks, goals, memory verses).
// Design #2 "Today dashboard" of the Bible plugin prototypes (Dec 16, 2026).
import { cleanReference } from "./lifePlugins";

/** Public-domain translations bible-api.com serves (server/lifehubPlugins.ts). The first three are the buttons. */
export const BIBLE_TRANSLATIONS = [
  { id: "kjv", label: "KJV", name: "King James Version" },
  { id: "web", label: "WEB", name: "World English Bible" },
  { id: "asv", label: "ASV", name: "American Standard Version" },
  { id: "bbe", label: "BBE", name: "Bible in Basic English" },
  { id: "ylt", label: "YLT", name: "Young's Literal Translation" },
  { id: "darby", label: "Darby", name: "Darby Translation" },
] as const;
export type BibleTranslation = (typeof BIBLE_TRANSLATIONS)[number]["id"];
export const isTranslation = (v: unknown): v is BibleTranslation => BIBLE_TRANSLATIONS.some((t) => t.id === v);

export type BibleBook = { name: string; chapters: number; testament: "OT" | "NT"; summary: string };

export const BIBLE_BOOKS: readonly BibleBook[] = [
  { name: "Genesis", chapters: 50, testament: "OT", summary: "Beginnings: creation, the fall, the flood, and God's promise to Abraham's family." },
  { name: "Exodus", chapters: 40, testament: "OT", summary: "God rescues Israel from slavery in Egypt and gives the law at Mount Sinai." },
  { name: "Leviticus", chapters: 27, testament: "OT", summary: "How a holy God lives among his people: offerings, priests, feasts and clean living." },
  { name: "Numbers", chapters: 36, testament: "OT", summary: "Israel's forty years in the wilderness between Sinai and the promised land." },
  { name: "Deuteronomy", chapters: 34, testament: "OT", summary: "Moses' farewell sermons: remember God's faithfulness and love him with all your heart." },
  { name: "Joshua", chapters: 24, testament: "OT", summary: "Israel enters and settles the land God promised, led by Joshua." },
  { name: "Judges", chapters: 21, testament: "OT", summary: "A cycle of turning away, trouble, crying out and rescue through leaders called judges." },
  { name: "Ruth", chapters: 4, testament: "OT", summary: "A Moabite widow's loyalty and a kinsman's kindness lead to the family line of David." },
  { name: "1 Samuel", chapters: 31, testament: "OT", summary: "Israel asks for a king: Samuel, the rise and fall of Saul, and young David." },
  { name: "2 Samuel", chapters: 24, testament: "OT", summary: "David's reign: victories, God's covenant with him, his sin and its cost." },
  { name: "1 Kings", chapters: 22, testament: "OT", summary: "Solomon's wisdom and temple, then a divided kingdom and the prophet Elijah." },
  { name: "2 Kings", chapters: 25, testament: "OT", summary: "The kings of Israel and Judah until both fall and Jerusalem is taken to Babylon." },
  { name: "1 Chronicles", chapters: 29, testament: "OT", summary: "Israel's history retold from Adam to David, centered on worship and the temple." },
  { name: "2 Chronicles", chapters: 36, testament: "OT", summary: "Judah's kings from Solomon to the exile, and the hope of return." },
  { name: "Ezra", chapters: 10, testament: "OT", summary: "Exiles return to Jerusalem, rebuild the temple and recommit to God's law." },
  { name: "Nehemiah", chapters: 13, testament: "OT", summary: "Nehemiah leads the rebuilding of Jerusalem's walls through prayer and hard work." },
  { name: "Esther", chapters: 10, testament: "OT", summary: "A Jewish queen in Persia risks her life to save her people." },
  { name: "Job", chapters: 42, testament: "OT", summary: "A righteous man suffers, wrestles with why, and meets God in the storm." },
  { name: "Psalms", chapters: 150, testament: "OT", summary: "Israel's songbook: praise, lament, trust and prayer for every season of life." },
  { name: "Proverbs", chapters: 31, testament: "OT", summary: "Short, practical wisdom for everyday life, rooted in the fear of the Lord." },
  { name: "Ecclesiastes", chapters: 12, testament: "OT", summary: "The search for meaning under the sun, ending in fearing God and keeping his commands." },
  { name: "Song of Solomon", chapters: 8, testament: "OT", summary: "Poetry celebrating love between a bride and her beloved." },
  { name: "Isaiah", chapters: 66, testament: "OT", summary: "Judgment and comfort: a holy God, a suffering servant, and a new creation." },
  { name: "Jeremiah", chapters: 52, testament: "OT", summary: "The weeping prophet warns Judah before its fall and promises a new covenant." },
  { name: "Lamentations", chapters: 5, testament: "OT", summary: "Grief over Jerusalem's destruction, with hope in God's mercies, new every morning." },
  { name: "Ezekiel", chapters: 48, testament: "OT", summary: "Visions in exile: God's glory leaves the temple and promises new hearts and a new temple." },
  { name: "Daniel", chapters: 12, testament: "OT", summary: "Faithfulness in Babylon and visions of God's kingdom outlasting every empire." },
  { name: "Hosea", chapters: 14, testament: "OT", summary: "A prophet's marriage pictures God's faithful love for an unfaithful people." },
  { name: "Joel", chapters: 3, testament: "OT", summary: "A locust plague calls for repentance and points to the day of the Lord and his Spirit." },
  { name: "Amos", chapters: 9, testament: "OT", summary: "A shepherd prophet calls for justice to roll down like waters." },
  { name: "Obadiah", chapters: 1, testament: "OT", summary: "Judgment on Edom for its pride and its cruelty to Judah." },
  { name: "Jonah", chapters: 4, testament: "OT", summary: "A reluctant prophet, a great fish, and God's mercy toward Nineveh." },
  { name: "Micah", chapters: 7, testament: "OT", summary: "Do justly, love mercy and walk humbly; a ruler will come from Bethlehem." },
  { name: "Nahum", chapters: 3, testament: "OT", summary: "The fall of Nineveh, and comfort that God is a refuge for those who trust him." },
  { name: "Habakkuk", chapters: 3, testament: "OT", summary: "A prophet questions God and learns that the righteous live by faith." },
  { name: "Zephaniah", chapters: 3, testament: "OT", summary: "The day of the Lord brings judgment, then a God who rejoices over his people." },
  { name: "Haggai", chapters: 2, testament: "OT", summary: "Returned exiles are urged to finish rebuilding the temple." },
  { name: "Zechariah", chapters: 14, testament: "OT", summary: "Visions of restoration and a humble king who comes riding on a donkey." },
  { name: "Malachi", chapters: 4, testament: "OT", summary: "A call back to wholehearted worship, and a messenger who will prepare the way." },
  { name: "Matthew", chapters: 28, testament: "NT", summary: "Jesus the promised King: his teaching, miracles, death and resurrection." },
  { name: "Mark", chapters: 16, testament: "NT", summary: "A fast-moving account of Jesus the servant who came to give his life." },
  { name: "Luke", chapters: 24, testament: "NT", summary: "A careful account of Jesus, who came to seek and save the lost." },
  { name: "John", chapters: 21, testament: "NT", summary: "Seven signs and seven \"I am\" sayings, written so readers may believe." },
  { name: "Acts", chapters: 28, testament: "NT", summary: "The Spirit comes and the church spreads from Jerusalem to Rome." },
  { name: "Romans", chapters: 16, testament: "NT", summary: "Paul's fullest explanation of the gospel: grace, faith and life in the Spirit." },
  { name: "1 Corinthians", chapters: 16, testament: "NT", summary: "Paul addresses division and disorder, and describes the way of love." },
  { name: "2 Corinthians", chapters: 13, testament: "NT", summary: "Strength in weakness, comfort in trouble, and the ministry of reconciliation." },
  { name: "Galatians", chapters: 6, testament: "NT", summary: "Freedom in Christ: we are made right with God by faith, not by the law." },
  { name: "Ephesians", chapters: 6, testament: "NT", summary: "Every spiritual blessing in Christ, one new family, and the armor of God." },
  { name: "Philippians", chapters: 4, testament: "NT", summary: "Joy in every circumstance and the humble mind of Christ." },
  { name: "Colossians", chapters: 4, testament: "NT", summary: "Christ is supreme over all, so set your mind on things above." },
  { name: "1 Thessalonians", chapters: 5, testament: "NT", summary: "Encouragement for a young church and hope in Christ's return." },
  { name: "2 Thessalonians", chapters: 3, testament: "NT", summary: "Stand firm, keep working, and don't be shaken about the day of the Lord." },
  { name: "1 Timothy", chapters: 6, testament: "NT", summary: "Paul guides Timothy on leading a church, sound teaching and godly living." },
  { name: "2 Timothy", chapters: 4, testament: "NT", summary: "Paul's last letter: guard the gospel, endure hardship, and finish the race." },
  { name: "Titus", chapters: 3, testament: "NT", summary: "Grace that teaches good living, and how to set a church in order." },
  { name: "Philemon", chapters: 1, testament: "NT", summary: "Paul asks a master to welcome back a runaway slave as a brother." },
  { name: "Hebrews", chapters: 13, testament: "NT", summary: "Jesus is greater than angels, Moses and the old priesthood: hold on in faith." },
  { name: "James", chapters: 5, testament: "NT", summary: "Faith that works: wisdom, controlling the tongue and caring for the poor." },
  { name: "1 Peter", chapters: 5, testament: "NT", summary: "Hope for believers who suffer, as strangers and exiles in the world." },
  { name: "2 Peter", chapters: 3, testament: "NT", summary: "Grow in grace, watch for false teachers, and wait for the new heavens and earth." },
  { name: "1 John", chapters: 5, testament: "NT", summary: "God is light and love: walk in the truth and love one another." },
  { name: "2 John", chapters: 1, testament: "NT", summary: "Walk in truth and love, and beware of deceivers." },
  { name: "3 John", chapters: 1, testament: "NT", summary: "Praise for Gaius' hospitality and a warning about Diotrephes." },
  { name: "Jude", chapters: 1, testament: "NT", summary: "Contend for the faith and keep yourselves in God's love." },
  { name: "Revelation", chapters: 22, testament: "NT", summary: "Visions of the risen Christ, the defeat of evil, and all things made new." },
];

export const TOTAL_CHAPTERS = BIBLE_BOOKS.reduce((n, b) => n + b.chapters, 0);
/** Every chapter in Bible order, as a reference bible-api.com reads ("Genesis 1"). */
export const ALL_CHAPTERS: readonly string[] = BIBLE_BOOKS.flatMap((b) => Array.from({ length: b.chapters }, (_, i) => `${b.name} ${i + 1}`));
const chaptersOf = (names: string[]) => ALL_CHAPTERS.filter((c) => names.includes(c.replace(/ \d+$/, "")));

/** The book a reference is in ("Psalm 23:1" → Psalms). */
export function bookOf(ref: string): BibleBook | null {
  const head = ref.replace(/\s+\d+(:.*)?$/, "").trim().toLowerCase();
  const alias = head === "psalm" ? "psalms" : head === "song of songs" ? "song of solomon" : head;
  return BIBLE_BOOKS.find((b) => b.name.toLowerCase() === alias) ?? null;
}
/** "Psalm 23:1-3" → "Psalms 23", the whole chapter; "" when it isn't a chapter of a known book. */
export function chapterOf(ref: string): string {
  const book = bookOf(ref), m = ref.match(/\s(\d+)(?::|$)/);
  const n = m ? Number(m[1]) : 0;
  return book && n >= 1 && n <= book.chapters ? `${book.name} ${n}` : "";
}

// ── Reading plans ────────────────────────────────────────────────────────────

/** One plan: a list of days, each day one or more chapters. */
export type BiblePlan = { id: string; name: string; blurb: string; days: string[][] };

/** Spreads chapters evenly over a number of days. */
export function spread(chapters: readonly string[], days: number): string[][] {
  const out: string[][] = [];
  for (let d = 0; d < days; d++) {
    const from = Math.floor((d * chapters.length) / days), to = Math.floor(((d + 1) * chapters.length) / days);
    out.push(chapters.slice(from, Math.max(to, from + 1)).filter(Boolean));
  }
  return out.filter((d) => d.length);
}

export const BIBLE_PLANS: readonly BiblePlan[] = [
  { id: "comfort", name: "Psalms of Comfort", blurb: "Seven psalms for anxious days.", days: ["Psalms 23", "Psalms 46", "Psalms 91", "Psalms 27", "Psalms 121", "Psalms 34", "Psalms 139"].map((c) => [c]) },
  { id: "year", name: "Bible in a year", blurb: "All 1,189 chapters, about three a day.", days: spread(ALL_CHAPTERS, 365) },
  { id: "gospels", name: "Gospels in 90 days", blurb: "Matthew, Mark, Luke and John, a chapter a day.", days: spread(chaptersOf(["Matthew", "Mark", "Luke", "John"]), 89) },
  { id: "nt", name: "New Testament in 260 days", blurb: "One chapter each weekday-sized step.", days: spread(chaptersOf(BIBLE_BOOKS.filter((b) => b.testament === "NT").map((b) => b.name)), 260) },
  { id: "proverbs", name: "Proverbs in a month", blurb: "One chapter of wisdom for each day.", days: spread(chaptersOf(["Proverbs"]), 31) },
  { id: "psalms", name: "Psalms in 150 days", blurb: "Every psalm, one a day.", days: spread(chaptersOf(["Psalms"]), 150) },
];

// ── Progress ─────────────────────────────────────────────────────────────────

export type BibleRead = { date: string; refs: string[]; minutes: number };
export type BiblePlanRun = { id: string; start: string; done: number; last: string };
export type MemoryVerse = { ref: string; text: string; added: string };
export type BibleProgress = {
  translation: BibleTranslation;
  reads: BibleRead[];
  plans: BiblePlanRun[];
  /** Plans built with Arise Intelligence. */
  custom: BiblePlan[];
  memory: MemoryVerse[];
  memoryGoal: number;
};

export const BIBLE_LIMITS = { reads: 3000, plans: 12, custom: 6, customDays: 366, refsPerDay: 6, memory: 100 };

export const emptyBible = (): BibleProgress => ({ translation: "kjv", reads: [], plans: [], custom: [], memory: [], memoryGoal: 12 });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const refList = (v: unknown, max: number) => (Array.isArray(v) ? v.map((r) => cleanReference(r)).filter(Boolean).slice(0, max) : []);

/** Makes saved Bible progress safe to use, filling in anything missing. */
export function cleanBible(raw: unknown): BibleProgress {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : null);
  const custom: BiblePlan[] = arr(r.custom).map(obj).filter(Boolean).map((p) => {
    const days = arr(p!.days).map((d) => refList(d, BIBLE_LIMITS.refsPerDay)).filter((d) => d.length).slice(0, BIBLE_LIMITS.customDays);
    const id = s(p!.id, 40);
    return { id: /^ai-[a-z0-9]{4,30}$/.test(id) ? id : "", name: s(p!.name, 60), blurb: s(p!.blurb, 140), days };
  }).filter((p) => p.id && p.name && p.days.length).slice(0, BIBLE_LIMITS.custom);
  const known = new Set([...BIBLE_PLANS.map((p) => p.id), ...custom.map((p) => p.id)]);
  const seen = new Set<string>();
  const plans: BiblePlanRun[] = arr(r.plans).map(obj).filter(Boolean).map((p) => ({ id: s(p!.id, 40), start: DAY.test(String(p!.start)) ? String(p!.start) : "", done: Math.max(0, Math.min(400, Math.floor(Number(p!.done) || 0))), last: DAY.test(String(p!.last)) ? String(p!.last) : "" }))
    .filter((p) => known.has(p.id) && p.start && !seen.has(p.id) && seen.add(p.id)).slice(0, BIBLE_LIMITS.plans);
  const reads: BibleRead[] = arr(r.reads).map(obj).filter(Boolean).map((x) => ({ date: DAY.test(String(x!.date)) ? String(x!.date) : "", refs: refList(x!.refs, 12), minutes: Math.max(0, Math.min(240, Math.round(Number(x!.minutes) || 0))) }))
    .filter((x) => x.date).slice(-BIBLE_LIMITS.reads);
  const memory: MemoryVerse[] = arr(r.memory).map(obj).filter(Boolean).map((m) => ({ ref: s(m!.ref, 60), text: s(m!.text, 2000), added: DAY.test(String(m!.added)) ? String(m!.added) : "" }))
    .filter((m) => m.ref && m.text).slice(0, BIBLE_LIMITS.memory);
  const goal = Math.floor(Number(r.memoryGoal));
  return { translation: isTranslation(r.translation) ? r.translation : "kjv", reads, plans, custom, memory, memoryGoal: goal >= 1 && goal <= 100 ? goal : 12 };
}

const shift = (date: string, days: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

/** Days in a row with reading, counting back from today (or from yesterday, when today isn't read yet), and the best run. */
export function bibleStreak(reads: readonly BibleRead[], today: string): { current: number; best: number } {
  const days = new Set(reads.map((r) => r.date));
  let start = days.has(today) ? today : shift(today, -1), current = 0;
  while (days.has(start)) { current++; start = shift(start, -1); }
  let best = 0, run = 0, prev = "";
  for (const d of [...days].sort()) { run = prev && shift(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return { current, best: Math.max(best, current) };
}

/** The last seven days, oldest first, ending today: whether each was read and its minutes. */
export function bibleWeek(reads: readonly BibleRead[], today: string): { date: string; read: boolean; minutes: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = shift(today, i - 6), day = reads.filter((r) => r.date === date);
    return { date, read: day.length > 0, minutes: day.reduce((n, r) => n + r.minutes, 0) };
  });
}

/** Whole chapters read at least once. */
export function chaptersRead(reads: readonly BibleRead[]): number {
  const set = new Set<string>();
  for (const r of reads) for (const ref of r.refs) { const c = chapterOf(ref); if (c && !/:/.test(ref)) set.add(c); }
  return set.size;
}

export const planById = (b: BibleProgress, id: string): BiblePlan | null => BIBLE_PLANS.find((p) => p.id === id) ?? b.custom.find((p) => p.id === id) ?? null;

/** Where a started plan is: today's chapters, which day, and whether today's are done. */
export function planToday(b: BibleProgress, run: BiblePlanRun, today: string): { plan: BiblePlan; day: number; total: number; refs: string[]; doneToday: boolean; finished: boolean } | null {
  const plan = planById(b, run.id);
  if (!plan) return null;
  const doneToday = run.last === today;
  const index = Math.min(doneToday ? run.done - 1 : run.done, plan.days.length - 1);
  return { plan, day: Math.max(1, index + 1), total: plan.days.length, refs: plan.days[Math.max(0, index)] ?? [], doneToday, finished: run.done >= plan.days.length };
}

/** Marks today's chapters of a plan read (once a day), logging the reading. */
export function markPlanRead(b: BibleProgress, planId: string, today: string, minutes: number): BibleProgress {
  const run = b.plans.find((p) => p.id === planId);
  if (!run || run.last === today) return b;
  const at = planToday(b, run, today);
  if (!at || at.finished) return b;
  return {
    ...b,
    plans: b.plans.map((p) => (p.id === planId ? { ...p, done: p.done + 1, last: today } : p)),
    reads: [...b.reads, { date: today, refs: at.refs, minutes: Math.max(1, Math.min(240, Math.round(minutes))) }].slice(-BIBLE_LIMITS.reads),
  };
}

/** Logs a passage read outside a plan. */
export function logRead(b: BibleProgress, today: string, ref: string, minutes: number): BibleProgress {
  const clean = cleanReference(ref);
  if (!clean) return b;
  return { ...b, reads: [...b.reads, { date: today, refs: [clean], minutes: Math.max(1, Math.min(240, Math.round(minutes))) }].slice(-BIBLE_LIMITS.reads) };
}

export function startPlan(b: BibleProgress, planId: string, today: string): BibleProgress {
  if (!planById(b, planId) || b.plans.some((p) => p.id === planId)) return b;
  return { ...b, plans: [...b.plans, { id: planId, start: today, done: 0, last: "" }].slice(-BIBLE_LIMITS.plans) };
}

export const stopPlan = (b: BibleProgress, planId: string): BibleProgress => ({ ...b, plans: b.plans.filter((p) => p.id !== planId) });

/** A plan Arise Intelligence wrote, made safe ({ name, days: [["John 1"], …] }). */
export function cleanAiPlan(raw: unknown, id: string): BiblePlan | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const days = (Array.isArray(r.days) ? r.days : []).map((d) => refList(Array.isArray(d) ? d : [d], BIBLE_LIMITS.refsPerDay)).filter((d) => d.length).slice(0, BIBLE_LIMITS.customDays);
  const name = s(r.name, 60);
  return name && days.length ? { id, name, blurb: s(r.blurb, 140), days } : null;
}

export function greeting(hour: number): string {
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
