// Arise Quit Coach (Dec 20, 2026): a premium plugin to quit smoking, vaping or other nicotine, like Smoke Free.
// Everything is the person's own (their account's app data, "quit"): the plan, cravings, journal, reasons and rewards.
// These are the rules the screen (client/src/components/quit/QuitApp.tsx) and the tests share.

export type Product = "cigarettes" | "vape" | "pouches" | "cigars" | "dip";
export type QuitMode = "quit" | "cut";
export type QuitSetup = {
  product: Product;
  mode: QuitMode;
  /** When they stopped (or will stop): an ISO date-time. In "cut" mode, the day the plan reaches zero. */
  quitAt: string;
  /** How many a day before quitting (cigarettes, pods, pouches, cigars or tins). */
  perDay: number;
  /** How many come in one pack (a pack of 20, a pack of 4 pods…). */
  perPack: number;
  /** What one pack costs, in dollars. */
  packCost: number;
  /** "cut": when cutting down started. */
  cutStart?: string;
  name?: string;
};
export type Craving = { id: string; at: string; strength: number; trigger: string; outcome: "resisted" | "slipped"; units: number; note: string };
export type JournalEntry = { id: string; at: string; mood: number; text: string };
export type Reason = { id: string; text: string };
export type Reward = { id: string; name: string; cost: number; boughtAt?: string };
export type Restart = { at: string; from: string };
export type QuitData = { setup: QuitSetup | null; cravings: Craving[]; journal: JournalEntry[]; reasons: Reason[]; rewards: Reward[]; restarts: Restart[]; cutLog: Record<string, number> };

export const PRODUCTS: Record<Product, { label: string; unit: string; units: string; pack: string; perPack: number; packCost: number; perDay: number; smoke: boolean }> = {
  cigarettes: { label: "Cigarettes", unit: "cigarette", units: "cigarettes", pack: "pack", perPack: 20, packCost: 9, perDay: 15, smoke: true },
  vape: { label: "Vaping", unit: "pod", units: "pods", pack: "pack of pods", perPack: 4, packCost: 18, perDay: 1, smoke: false },
  pouches: { label: "Nicotine pouches", unit: "pouch", units: "pouches", pack: "can", perPack: 15, packCost: 6, perDay: 10, smoke: false },
  cigars: { label: "Cigars", unit: "cigar", units: "cigars", pack: "pack", perPack: 5, packCost: 12, perDay: 3, smoke: true },
  dip: { label: "Dip or chew", unit: "tin", units: "tins", pack: "tin", perPack: 1, packCost: 7, perDay: 1, smoke: false },
};

export const TRIGGERS = ["Stress", "After eating", "Coffee", "Alcohol", "Boredom", "Driving", "Seeing others", "Waking up", "Work break", "Phone or screen", "Anxious", "Celebrating"] as const;

export const LIMITS = { cravings: 2000, journal: 1000, reasons: 30, rewards: 40, restarts: 100, text: 1000, name: 80 } as const;

const num = (v: unknown, min: number, max: number, fallback: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; };
const str = (v: unknown, max: number) => String(v ?? "").replace(/\u0000/g, "").slice(0, max);
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : "");
const id = (v: unknown) => str(v, 40).replace(/[^a-zA-Z0-9_-]/g, "");
const isProduct = (p: unknown): p is Product => typeof p === "string" && p in PRODUCTS;

export const emptyQuit = (): QuitData => ({ setup: null, cravings: [], journal: [], reasons: [], rewards: [], restarts: [], cutLog: {} });

export function cleanSetup(raw: any): QuitSetup | null {
  if (!raw || typeof raw !== "object" || !isProduct(raw.product) || !iso(raw.quitAt)) return null;
  const p = PRODUCTS[raw.product as Product];
  const out: QuitSetup = {
    product: raw.product, mode: raw.mode === "cut" ? "cut" : "quit", quitAt: iso(raw.quitAt),
    perDay: num(raw.perDay, 0.1, 200, p.perDay), perPack: num(raw.perPack, 1, 500, p.perPack), packCost: num(raw.packCost, 0, 500, p.packCost),
  };
  if (out.mode === "cut" && iso(raw.cutStart)) out.cutStart = iso(raw.cutStart);
  if (out.mode === "cut" && !out.cutStart) out.mode = "quit";
  if (raw.name) out.name = str(raw.name, LIMITS.name);
  return out;
}

export function cleanQuit(raw: any): QuitData {
  const d = emptyQuit();
  if (!raw || typeof raw !== "object") return d;
  d.setup = cleanSetup(raw.setup);
  d.cravings = (Array.isArray(raw.cravings) ? raw.cravings : []).map((c: any): Craving | null => (id(c?.id) && iso(c?.at) ? {
    id: id(c.id), at: iso(c.at), strength: Math.round(num(c.strength, 1, 5, 3)), trigger: str(c.trigger, 60),
    outcome: c.outcome === "slipped" ? "slipped" : "resisted", units: c.outcome === "slipped" ? num(c.units, 0, 100, 1) : 0, note: str(c.note, LIMITS.text),
  } : null)).filter(Boolean).slice(-LIMITS.cravings) as Craving[];
  d.journal = (Array.isArray(raw.journal) ? raw.journal : []).map((j: any): JournalEntry | null => (id(j?.id) && iso(j?.at) ? { id: id(j.id), at: iso(j.at), mood: Math.round(num(j.mood, 1, 5, 3)), text: str(j.text, LIMITS.text) } : null)).filter(Boolean).slice(-LIMITS.journal) as JournalEntry[];
  d.reasons = (Array.isArray(raw.reasons) ? raw.reasons : []).map((r: any) => ({ id: id(r?.id), text: str(r?.text, 300).trim() })).filter((r: Reason) => r.id && r.text).slice(0, LIMITS.reasons);
  d.rewards = (Array.isArray(raw.rewards) ? raw.rewards : []).map((r: any): Reward | null => (id(r?.id) && str(r?.name, 80).trim() ? { id: id(r.id), name: str(r.name, 80).trim(), cost: num(r.cost, 0, 100000, 0), ...(iso(r.boughtAt) ? { boughtAt: iso(r.boughtAt) } : {}) } : null)).filter(Boolean).slice(0, LIMITS.rewards) as Reward[];
  d.restarts = (Array.isArray(raw.restarts) ? raw.restarts : []).map((r: any) => ({ at: iso(r?.at), from: iso(r?.from) })).filter((r: Restart) => r.at && r.from).slice(-LIMITS.restarts);
  if (raw.cutLog && typeof raw.cutLog === "object") for (const [k, v] of Object.entries(raw.cutLog)) if (/^\d{4}-\d{2}-\d{2}$/.test(k)) d.cutLog[k] = Math.round(num(v, 0, 500, 0));
  return d;
}

// ─── Progress ────────────────────────────────────────────────────────────────
const DAY = 86_400_000;
const localDay = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export { localDay };

/** Cutting down: how many are allowed on a day, falling evenly from the usual amount to none on the quit day. */
export function cutAllowance(s: QuitSetup, at: number): number {
  if (s.mode !== "cut" || !s.cutStart) return 0;
  const start = Date.parse(s.cutStart), end = Date.parse(s.quitAt);
  if (at >= end) return 0;
  if (at <= start) return Math.ceil(s.perDay);
  const left = 1 - (at - start) / Math.max(DAY, end - start);
  return Math.max(0, Math.ceil(s.perDay * left));
}

export type QuitStats = {
  /** Milliseconds since the quit time (0 before it). */
  freeMs: number;
  /** Whole days nicotine-free. */
  days: number;
  /** How many they'd have had, less any slips. */
  avoided: number;
  /** Dollars not spent. */
  saved: number;
  /** Minutes of life back (cigarettes and cigars only): a widely quoted estimate of about 11 minutes a cigarette. */
  lifeMinutes: number;
  resisted: number;
  slipped: number;
  /** Before the quit time (planned, or cutting down). */
  upcoming: boolean;
};

export function quitStats(d: QuitData, now = Date.now()): QuitStats {
  const s = d.setup;
  const resisted = d.cravings.filter((c) => c.outcome === "resisted").length;
  if (!s) return { freeMs: 0, days: 0, avoided: 0, saved: 0, lifeMinutes: 0, resisted, slipped: 0, upcoming: false };
  const quitAt = Date.parse(s.quitAt);
  const freeMs = Math.max(0, now - quitAt);
  const costEach = s.packCost / Math.max(1, s.perPack);
  const slips = d.cravings.filter((c) => c.outcome === "slipped" && Date.parse(c.at) >= quitAt);
  const slipUnits = slips.reduce((t, c) => t + c.units, 0);
  let avoided = (freeMs / DAY) * s.perDay - slipUnits;
  // Cutting down counts too: each day of the plan, the usual amount less what they logged.
  if (s.mode === "cut" && s.cutStart) {
    const start = Date.parse(s.cutStart);
    for (let t = start; t < Math.min(now, quitAt); t += DAY) {
      const day = localDay(t);
      const part = Math.min(1, (Math.min(now, quitAt) - t) / DAY);
      avoided += Math.max(0, s.perDay * part - (d.cutLog[day] ?? 0));
    }
  }
  avoided = Math.max(0, avoided);
  return {
    freeMs, days: Math.floor(freeMs / DAY), avoided: Math.floor(avoided), saved: Math.round(avoided * costEach * 100) / 100,
    lifeMinutes: PRODUCTS[s.product].smoke ? Math.floor(avoided * (s.product === "cigars" ? 20 : 11)) : 0,
    resisted, slipped: slips.length, upcoming: now < quitAt,
  };
}

/** "3 days 4 hours", "12 hours 5 min", "45 min". */
export function durationWords(ms: number): string {
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), dd = Math.floor(h / 24);
  if (dd >= 365) { const y = Math.floor(dd / 365), rest = dd % 365; return `${y} year${y === 1 ? "" : "s"}${rest ? ` ${rest} day${rest === 1 ? "" : "s"}` : ""}`; }
  if (dd >= 1) return `${dd} day${dd === 1 ? "" : "s"}${h % 24 ? ` ${h % 24} hour${h % 24 === 1 ? "" : "s"}` : ""}`;
  if (h >= 1) return `${h} hour${h === 1 ? "" : "s"}${m % 60 ? ` ${m % 60} min` : ""}`;
  return `${m} min`;
}

export const lifeWords = (min: number) => (min >= 1440 ? `${Math.floor(min / 1440)} d ${Math.floor((min % 1440) / 60)} h` : min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

// ─── Health milestones ───────────────────────────────────────────────────────
// From the WHO's and the NHS's published timelines for quitting smoking. For vaping, pouches and dip, the
// nicotine-withdrawal timeline that quit services describe (it varies from person to person).
export type Milestone = { afterMs: number; title: string; text: string };
const H = 3_600_000;
export const SMOKE_MILESTONES: Milestone[] = [
  { afterMs: 20 * 60_000, title: "20 minutes", text: "Your heart rate and blood pressure drop." },
  { afterMs: 12 * H, title: "12 hours", text: "The carbon monoxide level in your blood drops to normal." },
  { afterMs: 48 * H, title: "2 days", text: "Your sense of taste and smell start to improve." },
  { afterMs: 72 * H, title: "3 days", text: "Breathing feels easier and your energy starts to rise." },
  { afterMs: 14 * DAY, title: "2 weeks", text: "Your circulation improves and lung function increases (2 to 12 weeks)." },
  { afterMs: 30 * DAY, title: "1 month", text: "Coughing and shortness of breath start to decrease (1 to 9 months)." },
  { afterMs: 365 * DAY, title: "1 year", text: "Your risk of heart disease is about half that of someone who smokes." },
  { afterMs: 5 * 365 * DAY, title: "5 years", text: "Your stroke risk can fall to that of a non-smoker (5 to 15 years)." },
  { afterMs: 10 * 365 * DAY, title: "10 years", text: "Your risk of lung cancer is about half that of someone who smokes." },
  { afterMs: 15 * 365 * DAY, title: "15 years", text: "Your risk of heart disease is that of a non-smoker." },
];
export const NICOTINE_MILESTONES: Milestone[] = [
  { afterMs: 1 * DAY, title: "1 day", text: "The first day is often the hardest. You did it." },
  { afterMs: 3 * DAY, title: "3 days", text: "Most nicotine has left your body. Cravings often peak around now, then ease." },
  { afterMs: 7 * DAY, title: "1 week", text: "Sleep and mood usually start to settle." },
  { afterMs: 14 * DAY, title: "2 weeks", text: "Many withdrawal symptoms ease within 2 to 4 weeks." },
  { afterMs: 30 * DAY, title: "1 month", text: "Cravings are usually shorter and further apart." },
  { afterMs: 90 * DAY, title: "3 months", text: "New habits are taking hold. Keep your plan for tough moments." },
  { afterMs: 365 * DAY, title: "1 year", text: "A whole year nicotine-free." },
];
export const milestonesFor = (p: Product) => (PRODUCTS[p].smoke ? SMOKE_MILESTONES : NICOTINE_MILESTONES);

// ─── Achievements ────────────────────────────────────────────────────────────
export type Badge = { id: string; title: string; got: boolean; progress: number };
export function badges(d: QuitData, now = Date.now()): Badge[] {
  const st = quitStats(d, now);
  const days = st.freeMs / DAY;
  const time = [[1, "First day"], [3, "3 days"], [7, "1 week"], [14, "2 weeks"], [30, "1 month"], [90, "3 months"], [180, "6 months"], [365, "1 year"]] as const;
  const money = [[50, "$50 saved"], [100, "$100 saved"], [500, "$500 saved"], [1000, "$1,000 saved"]] as const;
  const crave = [[1, "First craving beaten"], [10, "10 cravings beaten"], [50, "50 cravings beaten"], [100, "100 cravings beaten"]] as const;
  return [
    ...time.map(([n, t]) => ({ id: `d${n}`, title: t, got: days >= n, progress: Math.min(1, days / n) })),
    ...money.map(([n, t]) => ({ id: `m${n}`, title: t, got: st.saved >= n, progress: Math.min(1, st.saved / n) })),
    ...crave.map(([n, t]) => ({ id: `c${n}`, title: t, got: st.resisted >= n, progress: Math.min(1, st.resisted / n) })),
  ];
}

// ─── Insights ────────────────────────────────────────────────────────────────
export function triggerCounts(cravings: Craving[]): { trigger: string; count: number }[] {
  const m = new Map<string, number>();
  for (const c of cravings) if (c.trigger) m.set(c.trigger, (m.get(c.trigger) ?? 0) + 1);
  return [...m].map(([trigger, count]) => ({ trigger, count })).sort((a, b) => b.count - a.count);
}
/** Cravings by hour of the day (0–23), in this device's time. */
export function cravingHours(cravings: Craving[]): number[] {
  const out = Array.from({ length: 24 }, () => 0);
  for (const c of cravings) out[new Date(c.at).getHours()]++;
  return out;
}
/** The last `n` days, oldest first, with cravings resisted and slips each day. */
export function cravingDays(cravings: Craving[], n = 14, now = Date.now()): { day: string; resisted: number; slipped: number }[] {
  const out: { day: string; resisted: number; slipped: number }[] = [];
  for (let i = n - 1; i >= 0; i--) out.push({ day: localDay(now - i * DAY), resisted: 0, slipped: 0 });
  const at = new Map(out.map((x) => [x.day, x]));
  for (const c of cravings) { const r = at.get(localDay(Date.parse(c.at))); if (r) r[c.outcome]++; }
  return out;
}

/** Money for rewards: what's been saved, less rewards already bought. */
export const rewardBank = (d: QuitData, now = Date.now()) => Math.max(0, quitStats(d, now).saved - d.rewards.filter((r) => r.boughtAt).reduce((t, r) => t + r.cost, 0));

/** Things to do for the few minutes a craving lasts. */
export const DISTRACTIONS = [
  "Drink a big glass of cold water, slowly.", "Walk around the block, or up and down the stairs.", "Chew gum or crunch something: carrots, apple, ice.",
  "Text or call someone who's on your side.", "Brush your teeth.", "Do 20 squats or push-ups.", "Wash your hands and face with cold water.",
  "Play one quick game on your phone.", "Write down why you're quitting.", "Squeeze a stress ball or fidget with something.", "Step outside and take ten slow breaths.",
  "Put on a song you love and sing along.", "Tidy one small thing: a drawer, your bag, the sink.", "Eat something with a strong taste: a mint or a lemon slice.",
] as const;
