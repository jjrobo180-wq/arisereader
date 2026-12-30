// Ten goal plugins (the owner, Dec 29, 2026: "10 different minimalistic premium no emoji type plugins with normal
// black and white font/background with tons of features"): Yearly Goals, Savings Goals, Habit Goals, Reading Goals,
// Fitness Goals, OKRs, Milestone Goals, Bucket List, Deadline Goals and Life Wheel. One engine, ten kinds: each kind
// has its own fields, numbers and screens (components/goal-kits/GoalKitApp.tsx), and its own saved data (app data
// "goals-<kind>"). Black, white and greys only; no emoji anywhere. This file is the rules: cleaning saved data,
// progress, pace, streaks, projections, OKR scores and the Life Wheel.

export type GoalKind = "yearly" | "savings" | "habits" | "reading" | "fitness" | "okrs" | "milestones" | "bucket" | "deadlines" | "wheel";
export const GOAL_KINDS: readonly GoalKind[] = ["yearly", "savings", "habits", "reading", "fitness", "okrs", "milestones", "bucket", "deadlines", "wheel"];
export const isGoalKind = (v: unknown): v is GoalKind => typeof v === "string" && (GOAL_KINDS as readonly string[]).includes(v);

export type GoalKindInfo = {
  kind: GoalKind; name: string; /** The title inside the plugin, when the store's name is longer. */ title?: string; tagline: string; description: string; features: string[];
  /** What one thing is called ("goal", "fund", "book"...). */
  noun: string; nouns: string; add: string; empty: string; areas: readonly string[]; keywords: string;
};

export const GOAL_KIND_INFO: Record<GoalKind, GoalKindInfo> = {
  yearly: {
    kind: "yearly", name: "Yearly Goals", tagline: "The year's goals, by quarter, with a word for the year",
    description: "Set this year's goals and see them by quarter. Track each one by a number or by steps, log progress with a note, and see if you're ahead of the calendar or behind it. Pick a word for the year, write a review each month, and look back at past years.",
    features: ["Goals by quarter, with a word for the year", "Ahead or behind the calendar, at a glance", "Track by a number or by steps", "Monthly reviews and past years"],
    noun: "goal", nouns: "goals", add: "New goal", empty: "No goals for this year yet.", areas: ["Health", "Money", "Work", "Family", "Learning", "Home", "Faith", "Fun"],
    keywords: "yearly goals new year resolutions annual goals word of the year quarters q1 q2 q3 q4 year review",
  },
  savings: {
    kind: "savings", name: "Savings Goals", tagline: "Save for anything, and know what to put away each month",
    description: "Make a fund for each thing you're saving for: an emergency fund, a trip, a car. Add money and take it out, and see how much to save each month to make your date, when you'll get there at the pace you're going, and the total across every fund.",
    features: ["A fund for everything you save for", "What to save each month to make the date", "When you'll get there at your pace", "Every deposit and withdrawal, with notes"],
    noun: "fund", nouns: "funds", add: "New fund", empty: "No funds yet. Make one for the first thing you're saving for.", areas: ["Emergency", "Travel", "Car", "Home", "Education", "Gifts", "Big buy", "Other"],
    keywords: "savings goals save money fund emergency fund sinking funds saving for a trip car house down payment budget piggy bank",
  },
  habits: {
    kind: "habits", name: "Habit Goals", tagline: "Daily and weekly habits, streaks and a 12-week grid",
    description: "Build habits that last. Check off a habit each day (or a few times a week), keep your streak, and see your best streak, the last 12 weeks on a grid and how often you've done it in the last 30 days. Set a goal, like 66 days, and watch it fill.",
    features: ["Check off today in one tap", "Current and best streaks", "The last 12 weeks on a grid", "Daily, or a few times a week"],
    noun: "habit", nouns: "habits", add: "New habit", empty: "No habits yet. Start with one small thing.", areas: ["Health", "Mind", "Work", "Learning", "Home", "Money", "Faith", "Other"],
    keywords: "habit goals habits habit tracker streaks streak daily routine checklist 66 days consistency atomic habits",
  },
  reading: {
    kind: "reading", name: "Reading Goals", tagline: "A yearly book goal, your shelves and pages read",
    description: "Set how many books you want to read this year and see if you're ahead or behind. Keep Want to read, Reading and Read shelves, log pages as you go, rate what you finish and note what stayed with you.",
    features: ["A yearly book goal, ahead or behind", "Want to read, Reading and Read", "Log pages as you go", "Rate and note every book you finish"],
    noun: "book", nouns: "books", add: "Add a book", empty: "No books yet. Add the one you're reading.", areas: ["Fiction", "Nonfiction", "Faith", "Business", "History", "Science", "Self-help", "Other"],
    keywords: "reading goals books book goal goodreads reading challenge read 12 books pages tbr want to read bookshelf reading log",
  },
  fitness: {
    kind: "fitness", name: "Fitness Goals", tagline: "Weight, runs, lifts: start, target and your trend",
    description: "Track any fitness number from where you started to where you're going: your weight, a mile time, a lift, steps. Log it with a note, see your trend line, your best, the change in the last week and month, and when you'll reach your target at the pace you're going.",
    features: ["Any number: weight, time, lift, steps", "Your trend line and your best", "Change this week and this month", "When you'll reach your target"],
    noun: "goal", nouns: "goals", add: "New goal", empty: "No fitness goals yet.", areas: ["Weight", "Running", "Strength", "Steps", "Body", "Swimming", "Cycling", "Other"],
    keywords: "fitness goals weight loss lose weight gain muscle run mile time 5k lift bench squat deadlift steps body measurements workout progress",
  },
  okrs: {
    kind: "okrs", name: "OKRs", tagline: "Objectives and key results, scored each quarter",
    description: "Set objectives for the quarter, each with key results you can measure. Check in each week with the number and how sure you are, and see each key result's score, each objective's score from 0 to 1.0 and the quarter at a glance.",
    features: ["Objectives with measurable key results", "Scores from 0 to 1.0", "Weekly check-ins with confidence", "One quarter at a time"],
    noun: "objective", nouns: "objectives", add: "New objective", empty: "No objectives this quarter yet.", areas: ["Company", "Team", "Personal", "Class", "Growth", "Product", "Customers", "Other"],
    keywords: "okrs okr objectives key results quarterly goals q1 q2 q3 q4 team goals company goals scoring check in confidence kpi",
  },
  milestones: {
    kind: "milestones", name: "Milestone Goals", tagline: "Big goals broken into milestones with dates",
    description: "Break a big goal into milestones, each with its own date. See the next one up, what's late, a timeline of the whole goal and how far you've come. Reorder milestones and mark them done as you go.",
    features: ["Milestones, each with a date", "The next one up and what's late", "A timeline for every goal", "Reorder and check off as you go"],
    noun: "goal", nouns: "goals", add: "New goal", empty: "No goals yet. Start with something big.", areas: ["Project", "Career", "School", "Home", "Health", "Money", "Creative", "Other"],
    keywords: "milestone goals milestones project goals big goals break down steps timeline roadmap plan phases",
  },
  bucket: {
    kind: "bucket", name: "Bucket List Goals", title: "Bucket List", tagline: "The things you want to do in your life",
    description: "Keep the list of everything you want to do: places to go, things to learn, adventures to have. Sort them by when (this year, the next five years, someday), mark them done with the date and a memory, and let it pick one for you when you can't decide.",
    features: ["Everything you want to do, in one list", "This year, the next five years or someday", "Done with the date and a memory", "Pick one for me"],
    noun: "dream", nouns: "dreams", add: "Add to the list", empty: "Nothing on your list yet.", areas: ["Travel", "Adventure", "Learn", "Create", "Give", "Family", "Career", "Other"],
    keywords: "bucket list life list dreams things to do before i die travel places adventures experiences someday",
  },
  deadlines: {
    kind: "deadlines", name: "Deadline Goals", tagline: "Goals with a hard date, and what to do each day",
    description: "For goals with a date that won't move: a certification, a race, a launch, a move. See the days left in big numbers, how much to do each day to make it, what's due this week and what's late. Break each one into steps.",
    features: ["Days left, in big numbers", "How much to do each day to make it", "Due this week and what's late", "Steps for every deadline"],
    noun: "deadline", nouns: "deadlines", add: "New deadline", empty: "No deadlines yet.", areas: ["Work", "School", "Health", "Event", "Money", "Home", "Personal", "Other"],
    keywords: "deadline goals deadlines due dates countdown days left exam race launch target date daily pace",
  },
  wheel: {
    kind: "wheel", name: "Life Wheel", tagline: "Rate each part of your life, then grow the lowest",
    description: "Rate eight parts of your life from 1 to 10: health, money, work, family, friends, growth, fun and faith. See them on a wheel, what's lowest, how each has changed, and set a goal for each part with what would make it a 10. Rate again each month.",
    features: ["Eight parts of life on one wheel", "Rate each from 1 to 10, each month", "What's lowest, and how it's changed", "A goal for each part of life"],
    noun: "part of life", nouns: "parts of life", add: "Rate my life", empty: "", areas: ["Health", "Money", "Work", "Family", "Friends", "Growth", "Fun", "Faith"],
    keywords: "life wheel wheel of life balance life balance rate my life areas of life self assessment coaching lifestyle review",
  },
};

export type GoalEntry = { id: string; date: string; value: number; note: string };
export type GoalStep = { id: string; title: string; done: boolean; due: string; doneAt: string };
export type GoalStatus = "active" | "paused" | "done";
export type Shelf = "want" | "reading" | "read";
export type When = "year" | "five" | "someday";

export type GoalItem = {
  id: string; title: string; why: string; area: string;
  /** "number": from start to target; "steps": a checklist; "habit": checked days. */
  track: "number" | "steps" | "habit";
  start: string; due: string; startValue: number; target: number; unit: string; down: boolean;
  entries: GoalEntry[]; steps: GoalStep[];
  status: GoalStatus; doneAt: string; createdAt: string; pinned: boolean;
  /** Yearly Goals: the year it's for. OKRs: the quarter, as "2027-Q1". */
  period: string;
  /** Habit Goals: daily, or this many times a week. */
  perWeek: number;
  /** Reading Goals. */
  author: string; pages: number; shelf: Shelf; rating: number;
  /** OKRs: a key result belongs to an objective. Confidence 1–10 from the last check-in. */
  parentId: string; confidence: number;
  /** Bucket List. */
  place: string; when: When; memory: string;
};

export type GoalReview = { id: string; date: string; text: string };
export type GoalKitData = {
  items: GoalItem[]; reviews: GoalReview[];
  /** Yearly Goals: the word for each year. Reading Goals: the book goal for each year. */
  words: Record<string, string>; bookGoals: Record<string, number>;
  /** Life Wheel: ratings, each a date and a score per area. */
  ratings: { id: string; date: string; scores: Record<string, number> }[];
};

// ─── Dates ───────────────────────────────────────────────────────────────────
const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"));
const toMs = (d: string) => Date.parse(d + "T00:00:00Z");
export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => dayOf(toMs(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
export const quarterOf = (d: string) => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
export const quarterRange = (q: string): [string, string] => {
  const y = q.slice(0, 4); const n = Number(q.slice(-1)) || 1;
  const start = `${y}-${String((n - 1) * 3 + 1).padStart(2, "0")}-01`;
  const endMonth = n * 3; const next = endMonth === 12 ? `${Number(y) + 1}-01-01` : `${y}-${String(endMonth + 1).padStart(2, "0")}-01`;
  return [start, addDays(next, -1)];
};
export const nextQuarter = (q: string, step = 1) => {
  let y = Number(q.slice(0, 4)); let n = (Number(q.slice(-1)) || 1) + step;
  while (n > 4) { n -= 4; y++; } while (n < 1) { n += 4; y--; }
  return `${y}-Q${n}`;
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDay = (d: string, year = false) => (isDate(d) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8))}${year ? `, ${d.slice(0, 4)}` : ""}` : "");

// ─── Cleaning saved data ─────────────────────────────────────────────────────
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "");
const num = (v: unknown, lo = -1e12, hi = 1e12) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : 0; };
const day = (v: unknown) => (isDate(v) ? v : "");
const id = (v: unknown) => (typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : "");

/** Takes emoji (and other pictographs) out: these plugins never show one, even one typed in. */
export const noEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu, "").replace(/\s{2,}/g, " ");

const cleanEntry = (raw: any): GoalEntry | null => {
  const i = id(raw?.id); const d = day(raw?.date);
  return i && d ? { id: i, date: d, value: num(raw.value), note: noEmoji(str(raw.note, 400)) } : null;
};
const cleanStep = (raw: any): GoalStep | null => {
  const i = id(raw?.id); const t = noEmoji(str(raw?.title, 160)).trim();
  return i && t ? { id: i, title: t, done: !!raw.done, due: day(raw.due), doneAt: day(raw.doneAt) } : null;
};

export function blankItem(kind: GoalKind, itemId: string, today: string, over: Partial<GoalItem> = {}): GoalItem {
  const info = GOAL_KIND_INFO[kind];
  return {
    id: itemId, title: "", why: "", area: info.areas[0], track: kind === "habits" ? "habit" : kind === "milestones" || kind === "bucket" || kind === "wheel" ? "steps" : "number",
    start: today, due: kind === "yearly" ? `${today.slice(0, 4)}-12-31` : kind === "okrs" ? quarterRange(quarterOf(today))[1] : "",
    startValue: 0, target: kind === "habits" ? 66 : kind === "okrs" ? 100 : 0, unit: kind === "savings" ? "$" : kind === "reading" ? "pages" : "", down: false,
    entries: [], steps: [], status: "active", doneAt: "", createdAt: today, pinned: false,
    period: kind === "okrs" ? quarterOf(today) : today.slice(0, 4), perWeek: 7,
    author: "", pages: 0, shelf: "reading", rating: 0, parentId: "", confidence: 7, place: "", when: "someday", memory: "",
    ...over,
  };
}

export function cleanItem(kind: GoalKind, raw: any): GoalItem | null {
  const i = id(raw?.id); const title = noEmoji(str(raw?.title, 140)).trim();
  if (!i || !title) return null;
  const base = blankItem(kind, i, day(raw.createdAt) || "2026-01-01");
  const info = GOAL_KIND_INFO[kind];
  const entries = (Array.isArray(raw.entries) ? raw.entries : []).map(cleanEntry).filter(Boolean).slice(-1500) as GoalEntry[];
  entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    ...base, title,
    why: noEmoji(str(raw.why, 600)), area: info.areas.includes(raw.area) ? raw.area : base.area,
    track: raw.track === "steps" || raw.track === "habit" || raw.track === "number" ? raw.track : base.track,
    start: day(raw.start) || base.start, due: day(raw.due), startValue: num(raw.startValue), target: num(raw.target), unit: noEmoji(str(raw.unit, 16)).trim(), down: !!raw.down,
    entries, steps: (Array.isArray(raw.steps) ? raw.steps : []).map(cleanStep).filter(Boolean).slice(0, 60) as GoalStep[],
    status: raw.status === "paused" || raw.status === "done" ? raw.status : "active", doneAt: day(raw.doneAt), pinned: !!raw.pinned,
    period: /^\d{4}(-Q[1-4])?$/.test(raw.period) ? raw.period : base.period, perWeek: Math.round(num(raw.perWeek, 1, 7)) || 7,
    author: noEmoji(str(raw.author, 100)).trim(), pages: Math.round(num(raw.pages, 0, 100000)), shelf: raw.shelf === "want" || raw.shelf === "read" ? raw.shelf : "reading",
    rating: Math.round(num(raw.rating, 0, 5)), parentId: id(raw.parentId), confidence: Math.round(num(raw.confidence, 1, 10)) || 7,
    place: noEmoji(str(raw.place, 100)).trim(), when: raw.when === "year" || raw.when === "five" ? raw.when : "someday", memory: noEmoji(str(raw.memory, 600)),
  };
}

export function cleanGoalKit(kind: GoalKind) {
  return (raw: unknown): GoalKitData => {
    const r: any = raw && typeof raw === "object" ? raw : {};
    const items = (Array.isArray(r.items) ? r.items : []).map((x: unknown) => cleanItem(kind, x)).filter(Boolean).slice(0, 400) as GoalItem[];
    const reviews = (Array.isArray(r.reviews) ? r.reviews : []).map((x: any) => (id(x?.id) && day(x?.date) && str(x?.text, 4000).trim() ? { id: x.id, date: x.date, text: noEmoji(str(x.text, 4000)) } : null)).filter(Boolean).slice(-200) as GoalReview[];
    const words: Record<string, string> = {}; const bookGoals: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.words && typeof r.words === "object" ? r.words : {})) if (/^\d{4}$/.test(k)) { const w = noEmoji(str(v, 30)).trim(); if (w) words[k] = w; }
    for (const [k, v] of Object.entries(r.bookGoals && typeof r.bookGoals === "object" ? r.bookGoals : {})) if (/^\d{4}$/.test(k)) { const n = Math.round(num(v, 0, 1000)); if (n) bookGoals[k] = n; }
    const areas = GOAL_KIND_INFO.wheel.areas;
    const ratings = (Array.isArray(r.ratings) ? r.ratings : []).map((x: any) => {
      if (!id(x?.id) || !day(x?.date)) return null;
      const scores: Record<string, number> = {};
      for (const a of areas) { const n = Math.round(num(x.scores?.[a], 0, 10)); if (n >= 1) scores[a] = n; }
      return Object.keys(scores).length ? { id: x.id, date: x.date, scores } : null;
    }).filter(Boolean).slice(-120) as GoalKitData["ratings"];
    ratings.sort((a, b) => (a.date < b.date ? -1 : 1));
    return { items, reviews, words, bookGoals, ratings };
  };
}

// ─── Numbers ─────────────────────────────────────────────────────────────────
/** The number now: the start plus every entry (Savings Goals add up deposits); for fitness-style goals, the last reading. */
export function currentValue(kind: GoalKind, g: GoalItem): number {
  if (kind === "fitness") return g.entries.length ? g.entries[g.entries.length - 1].value : g.startValue;
  if (kind === "okrs") return g.entries.length ? g.entries[g.entries.length - 1].value : g.startValue;
  return g.startValue + g.entries.reduce((s, e) => s + e.value, 0);
}

/** 0 to 1. */
export function progressOf(kind: GoalKind, g: GoalItem, today?: string): number {
  if (g.status === "done") return 1;
  if (g.track === "steps") return g.steps.length ? g.steps.filter((s) => s.done).length / g.steps.length : 0;
  if (g.track === "habit") return g.target > 0 ? Math.min(1, habitDays(g).length / g.target) : 0;
  if (kind === "reading") { if (g.shelf === "read") return 1; return g.pages > 0 ? Math.min(1, pagesRead(g) / g.pages) : 0; }
  const now = currentValue(kind, g);
  const span = g.target - g.startValue;
  if (kind === "fitness" || kind === "okrs") {
    if (!span) return now === g.target ? 1 : 0;
    return clamp01((now - g.startValue) / span);
  }
  if (g.target <= 0) return 0;
  void today;
  return clamp01(now / g.target);
}
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

export type Pace = { expected: number; actual: number; status: "ahead" | "on-track" | "behind" | "none"; daysLeft: number | null; perDay: number | null; perWeek: number | null; perMonth: number | null };
/** Where the goal should be by today if it moved evenly from its start to its date, and what it takes from here. */
export function paceOf(kind: GoalKind, g: GoalItem, today: string): Pace {
  const actual = progressOf(kind, g, today);
  const none: Pace = { expected: 0, actual, status: "none", daysLeft: null, perDay: null, perWeek: null, perMonth: null };
  if (!isDate(g.due) || g.status === "done") return none;
  const total = Math.max(1, daysBetween(g.start, g.due));
  const gone = Math.max(0, Math.min(total, daysBetween(g.start, today)));
  const expected = gone / total;
  const daysLeft = daysBetween(today, g.due);
  const status = actual >= expected + 0.05 ? "ahead" : actual >= expected - 0.05 ? "on-track" : "behind";
  let remaining: number | null = null;
  if (g.track === "number" && kind !== "reading") remaining = Math.abs(g.target - currentValue(kind, g)) * (progressOf(kind, g) >= 1 ? 0 : 1);
  else if (g.track === "steps") remaining = g.steps.filter((s) => !s.done).length;
  else if (g.track === "habit") remaining = Math.max(0, g.target - habitDays(g).length);
  else if (kind === "reading") remaining = Math.max(0, g.pages - pagesRead(g));
  const left = Math.max(1, daysLeft);
  return {
    expected, actual, status, daysLeft,
    perDay: remaining === null ? null : remaining / left,
    perWeek: remaining === null ? null : remaining / Math.max(1, left / 7),
    perMonth: remaining === null ? null : remaining / Math.max(1, left / 30.44),
  };
}

/** Savings: the date the fund fills at the pace of the last 90 days of deposits, or null with no pace. */
export function projectedDate(kind: GoalKind, g: GoalItem, today: string): string | null {
  if (g.track !== "number" || progressOf(kind, g) >= 1 || g.entries.length < 2) return null;
  if (kind === "fitness" || kind === "okrs") {
    const t = trend(g.entries);
    if (!t || !t.slope) return null;
    const days = (g.target - t.at(today)) / t.slope;
    return days > 0 && days < 3650 ? addDays(today, Math.ceil(days)) : null;
  }
  const since = addDays(today, -90);
  const recent = g.entries.filter((e) => e.date >= since);
  const first = recent[0]?.date; if (!first) return null;
  const sum = recent.reduce((s, e) => s + e.value, 0);
  const perDay = sum / Math.max(7, daysBetween(first, today) + 1);
  if (perDay <= 0) return null;
  const days = (g.target - currentValue(kind, g)) / perDay;
  return days < 3650 ? addDays(today, Math.ceil(days)) : null;
}

/** A straight line through the readings (least squares): value at a date, and change per day. */
export function trend(entries: readonly GoalEntry[]): { slope: number; at: (d: string) => number } | null {
  if (entries.length < 2) return null;
  const x0 = toMs(entries[0].date);
  const xs = entries.map((e) => (toMs(e.date) - x0) / DAY); const ys = entries.map((e) => e.value);
  const n = xs.length; const mx = xs.reduce((a, b) => a + b, 0) / n; const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0; let sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  if (!sxx) return null;
  const slope = sxy / sxx; const b = my - slope * mx;
  return { slope, at: (d: string) => b + slope * ((toMs(d) - x0) / DAY) };
}

/** The change over the last `days` days: the latest reading minus the one before that window. */
export function changeOver(entries: readonly GoalEntry[], today: string, days: number): number | null {
  if (!entries.length) return null;
  const cut = addDays(today, -days);
  const before = [...entries].reverse().find((e) => e.date <= cut) ?? entries[0];
  const last = entries[entries.length - 1];
  return before === last ? null : last.value - before.value;
}
export const bestOf = (g: GoalItem): number | null => (g.entries.length ? (g.down ? Math.min(...g.entries.map((e) => e.value)) : Math.max(...g.entries.map((e) => e.value))) : null);

// ─── Habits ──────────────────────────────────────────────────────────────────
export const habitDays = (g: GoalItem): string[] => [...new Set(g.entries.filter((e) => e.value > 0).map((e) => e.date))].sort();
export const doneOn = (g: GoalItem, d: string) => g.entries.some((e) => e.date === d && e.value > 0);

/** Daily habits: days in a row (today may still be open). A few times a week: weeks in a row that made the count. */
export function streaks(g: GoalItem, today: string): { current: number; best: number; unit: "day" | "week" } {
  const days = new Set(habitDays(g));
  if (g.perWeek >= 7) {
    let best = 0; let run = 0; let prev = "";
    for (const d of [...days].sort()) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    let current = 0; let d = days.has(today) ? today : addDays(today, -1);
    while (days.has(d)) { current++; d = addDays(d, -1); }
    return { current, best, unit: "day" };
  }
  const weekOf = (d: string) => addDays(d, -((new Date(toMs(d)).getUTCDay() + 6) % 7)); // Monday
  const counts = new Map<string, number>();
  for (const d of days) counts.set(weekOf(d), (counts.get(weekOf(d)) ?? 0) + 1);
  const made = (w: string) => (counts.get(w) ?? 0) >= g.perWeek;
  const weeks = [...counts.keys()].sort();
  let best = 0; let run = 0; let prev = "";
  for (const w of weeks) { if (!made(w)) { run = 0; prev = w; continue; } run = prev && made(prev) && daysBetween(prev, w) === 7 ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  const thisWeek = weekOf(today);
  let current = 0; let w = made(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  while (made(w)) { current++; w = addDays(w, -7); }
  return { current, best, unit: "week" };
}
/** Share of the last `days` days (or of the weekly count) the habit was done. */
export function rateOver(g: GoalItem, today: string, days = 30): number {
  const from = addDays(today, -(days - 1));
  const done = habitDays(g).filter((d) => d >= from && d <= today).length;
  const need = g.perWeek >= 7 ? days : (days / 7) * g.perWeek;
  return clamp01(done / need);
}
/** 12 weeks of days, Monday first, oldest week first: each cell is a date and whether it was done. */
export function habitGrid(g: GoalItem, today: string, weeks = 12): { date: string; done: boolean; future: boolean }[][] {
  const monday = addDays(today, -((new Date(toMs(today)).getUTCDay() + 6) % 7));
  const start = addDays(monday, -7 * (weeks - 1));
  const set = new Set(habitDays(g));
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => { const d = addDays(start, w * 7 + i); return { date: d, done: set.has(d), future: d > today }; }));
}

// ─── Reading ─────────────────────────────────────────────────────────────────
export const pagesRead = (g: GoalItem) => (g.shelf === "read" ? Math.max(g.pages, sumEntries(g)) : Math.min(g.pages || Infinity, sumEntries(g)));
const sumEntries = (g: GoalItem) => g.entries.reduce((s, e) => s + Math.max(0, e.value), 0);
export function readingYear(items: readonly GoalItem[], year: string, goal: number, today: string) {
  const read = items.filter((b) => b.shelf === "read" && (b.doneAt || b.createdAt).slice(0, 4) === year);
  const pages = items.reduce((s, b) => s + b.entries.filter((e) => e.date.slice(0, 4) === year).reduce((t, e) => t + Math.max(0, e.value), 0), 0);
  const start = `${year}-01-01`; const end = `${year}-12-31`;
  const share = today < start ? 0 : today > end ? 1 : (daysBetween(start, today) + 1) / (daysBetween(start, end) + 1);
  const expected = goal * share;
  const diff = Math.round((read.length - expected) * 10) / 10;
  return { read: read.length, pages, goal, expected, ahead: diff, rated: read.filter((b) => b.rating).length, avgRating: read.filter((b) => b.rating).length ? read.reduce((s, b) => s + b.rating, 0) / read.filter((b) => b.rating).length : 0 };
}

// ─── OKRs ────────────────────────────────────────────────────────────────────
export const keyResults = (items: readonly GoalItem[], objectiveId: string) => items.filter((x) => x.parentId === objectiveId);
export const objectivesIn = (items: readonly GoalItem[], quarter: string) => items.filter((x) => !x.parentId && x.period === quarter);
/** A key result's score, 0 to 1.0, rounded to a tenth like OKR scoring. */
export const krScore = (kr: GoalItem) => Math.round(progressOf("okrs", kr) * 10) / 10;
export function objectiveScore(items: readonly GoalItem[], objectiveId: string): number {
  const krs = keyResults(items, objectiveId);
  if (!krs.length) return 0;
  return Math.round((krs.reduce((s, k) => s + progressOf("okrs", k), 0) / krs.length) * 100) / 100;
}
export const scoreWord = (s: number) => (s >= 0.7 ? "Strong" : s >= 0.4 ? "Progress" : "At risk");

// ─── Milestones and deadlines ────────────────────────────────────────────────
export const nextStep = (g: GoalItem) => g.steps.find((s) => !s.done) ?? null;
export const lateSteps = (g: GoalItem, today: string) => g.steps.filter((s) => !s.done && s.due && s.due < today);
export function dueWord(due: string, today: string): string {
  if (!isDate(due)) return "No date";
  const n = daysBetween(today, due);
  return n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : n === 0 ? "Due today" : n === 1 ? "Due tomorrow" : n < 7 ? `${n} days left` : `${n} days left`;
}
export const moveStep = (steps: readonly GoalStep[], stepId: string, by: -1 | 1): GoalStep[] => {
  const i = steps.findIndex((s) => s.id === stepId); const j = i + by;
  if (i < 0 || j < 0 || j >= steps.length) return [...steps];
  const out = [...steps]; [out[i], out[j]] = [out[j], out[i]]; return out;
};

// ─── Bucket List ─────────────────────────────────────────────────────────────
export const WHEN_LABEL: Record<When, string> = { year: "This year", five: "Next 5 years", someday: "Someday" };
/** Pick one open dream, the same one all day (so it doesn't change every time the screen redraws), sooner ones first. */
export function pickOne(items: readonly GoalItem[], today: string, nudge = 0): GoalItem | null {
  const open = items.filter((x) => x.status !== "done");
  if (!open.length) return null;
  const pool = open.filter((x) => x.when === "year").length ? [...open.filter((x) => x.when === "year"), ...open] : open;
  let h = nudge * 7919; for (const c of today) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

// ─── Life Wheel ──────────────────────────────────────────────────────────────
export const latestRating = (d: GoalKitData) => d.ratings[d.ratings.length - 1] ?? null;
export function wheelSummary(d: GoalKitData) {
  const last = latestRating(d); const prev = d.ratings.length > 1 ? d.ratings[d.ratings.length - 2] : null;
  const areas = GOAL_KIND_INFO.wheel.areas;
  if (!last) return { average: 0, lowest: [] as string[], highest: [] as string[], change: {} as Record<string, number>, rated: 0 };
  const vals = areas.map((a) => last.scores[a] ?? 0).filter((n) => n > 0);
  const min = Math.min(...vals); const max = Math.max(...vals);
  const change: Record<string, number> = {};
  if (prev) for (const a of areas) if (last.scores[a] && prev.scores[a]) change[a] = last.scores[a] - prev.scores[a];
  return {
    average: Math.round((vals.reduce((s, n) => s + n, 0) / vals.length) * 10) / 10,
    lowest: areas.filter((a) => last.scores[a] === min), highest: areas.filter((a) => last.scores[a] === max), change, rated: vals.length,
  };
}

// ─── Words and export ────────────────────────────────────────────────────────
export const fmtValue = (n: number, unit: string) => {
  const r = Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  if (unit === "$") return `${r < 0 ? "-" : ""}$${Math.abs(r).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `${r.toLocaleString("en-US")}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
};
export const pct = (p: number) => `${Math.round(p * 100)}%`;

/** Everything in a kind as CSV, to paste into a sheet. */
export function toCsv(kind: GoalKind, d: GoalKitData, today: string): string {
  const q = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Title", "Area", "Status", "Progress", "Now", "Target", "Unit", "Start", "Due", "Why"];
  const rows = d.items.map((g) => [g.title, g.area, g.status, pct(progressOf(kind, g, today)), g.track === "number" ? currentValue(kind, g) : g.track === "habit" ? habitDays(g).length : g.steps.filter((s) => s.done).length, g.track === "steps" ? g.steps.length : g.target, g.track === "habit" ? "days" : g.track === "steps" ? "steps" : g.unit, g.start, g.due, g.why]);
  return [head, ...rows].map((r) => r.map(q).join(",")).join("\n");
}
