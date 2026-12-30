// Prevention & Health Screenings (Dec 30, 2026; the owner left the pick to Claude: prototype 1 "Plan first" with 5's
// daily steps on Home). What screenings are due (the same U.S. Preventive Services Task Force table as Life Score,
// shared/lifeScore.ts SCREENINGS), what family history and Apple Health say about each risk, small daily steps, real
// studies (shared/preventionStudies.ts) and daily notifications. Education only: it never diagnoses and never shows
// a risk number it can't source. Saved to the account as app data "prevention".
import { SCREENINGS, screeningStatus, type LifeScoreSettings, type ScreeningId, type ScreeningKind } from "./lifeScore";
import { PREVENTION_TIPS } from "./preventionStudies";

export type Sex = "female" | "male";
export type Nicotine = NonNullable<LifeScoreSettings["nicotine"]>;
export type Relation = "mother" | "father" | "sister" | "brother" | "daughter" | "son" | "mgm" | "mgf" | "pgm" | "pgf" | "aunt-m" | "uncle-m" | "aunt-p" | "uncle-p" | "cousin";
export const RELATIONS: { id: Relation; name: string; first: boolean; side: "mom" | "dad" | "" ; gen: 0 | 1 | 2 | -1 }[] = [
  { id: "mother", name: "Mom", first: true, side: "mom", gen: 1 }, { id: "father", name: "Dad", first: true, side: "dad", gen: 1 },
  { id: "sister", name: "Sister", first: true, side: "", gen: 0 }, { id: "brother", name: "Brother", first: true, side: "", gen: 0 },
  { id: "daughter", name: "Daughter", first: true, side: "", gen: -1 }, { id: "son", name: "Son", first: true, side: "", gen: -1 },
  { id: "mgm", name: "Grandma (Mom's side)", first: false, side: "mom", gen: 2 }, { id: "mgf", name: "Grandpa (Mom's side)", first: false, side: "mom", gen: 2 },
  { id: "pgm", name: "Grandma (Dad's side)", first: false, side: "dad", gen: 2 }, { id: "pgf", name: "Grandpa (Dad's side)", first: false, side: "dad", gen: 2 },
  { id: "aunt-m", name: "Aunt (Mom's side)", first: false, side: "mom", gen: 1 }, { id: "uncle-m", name: "Uncle (Mom's side)", first: false, side: "mom", gen: 1 },
  { id: "aunt-p", name: "Aunt (Dad's side)", first: false, side: "dad", gen: 1 }, { id: "uncle-p", name: "Uncle (Dad's side)", first: false, side: "dad", gen: 1 },
  { id: "cousin", name: "Cousin", first: false, side: "", gen: 0 },
];
const FEMALE_REL = new Set<Relation>(["mother", "sister", "daughter", "mgm", "pgm", "aunt-m", "aunt-p"]);

export type ConditionId = "breast" | "ovarian" | "colorectal" | "prostate" | "lung" | "melanoma" | "pancreatic" | "dementia" | "heart" | "stroke" | "diabetes" | "bp" | "cholesterol" | "osteoporosis";
export const CONDITIONS: { id: ConditionId; name: string; short: string }[] = [
  { id: "breast", name: "Breast cancer", short: "Breast cancer" }, { id: "ovarian", name: "Ovarian cancer", short: "Ovarian cancer" },
  { id: "colorectal", name: "Colon or rectal cancer", short: "Colon cancer" }, { id: "prostate", name: "Prostate cancer", short: "Prostate cancer" },
  { id: "lung", name: "Lung cancer", short: "Lung cancer" }, { id: "melanoma", name: "Melanoma (skin cancer)", short: "Melanoma" },
  { id: "pancreatic", name: "Pancreatic cancer", short: "Pancreatic cancer" }, { id: "dementia", name: "Alzheimer's or dementia", short: "Dementia" },
  { id: "heart", name: "Heart disease or heart attack", short: "Heart disease" }, { id: "stroke", name: "Stroke", short: "Stroke" },
  { id: "diabetes", name: "Type 2 diabetes", short: "Type 2 diabetes" }, { id: "bp", name: "High blood pressure", short: "High blood pressure" },
  { id: "cholesterol", name: "High cholesterol", short: "High cholesterol" }, { id: "osteoporosis", name: "Osteoporosis", short: "Osteoporosis" },
];
export const conditionName = (id: ConditionId) => CONDITIONS.find((c) => c.id === id)?.short ?? id;

export type Diagnosis = { condition: ConditionId; age: number | null };
export type Relative = { id: string; relation: Relation; name: string; conditions: Diagnosis[] };

/** The 14 risk factors the 2024 Lancet Commission on dementia found could be changed (Livingston et al., 2024). */
export const DEMENTIA_FACTORS: { id: string; name: string; tip: string }[] = [
  { id: "education", name: "Less education early in life", tip: "Keep learning: classes, languages, instruments and reading all count." },
  { id: "hearing", name: "Hearing loss", tip: "Get your hearing checked, and wear hearing aids if you need them." },
  { id: "ldl", name: "High LDL cholesterol", tip: "Get your cholesterol checked and treated if it's high." },
  { id: "depression", name: "Depression", tip: "Depression is treatable. Talk with your doctor or a counselor." },
  { id: "tbi", name: "Head injury", tip: "Wear a helmet for biking and contact sports, and a seat belt every time." },
  { id: "inactive", name: "Not much exercise", tip: "Aim for 150 minutes of moving a week." },
  { id: "diabetes", name: "Diabetes", tip: "Keep blood sugar in range with your doctor's help." },
  { id: "smoking", name: "Smoking", tip: "Quitting at any age helps. Free help: 1-800-QUIT-NOW." },
  { id: "bp", name: "High blood pressure", tip: "Aim for under 130 over 80, starting in midlife." },
  { id: "obesity", name: "Obesity", tip: "Small, steady changes to food and activity add up." },
  { id: "alcohol", name: "Heavy drinking", tip: "Keep to fewer than about 21 drinks a week, and less is better." },
  { id: "isolation", name: "Being socially isolated", tip: "See friends and family, volunteer, or join a group." },
  { id: "air", name: "Air pollution", tip: "Avoid smoke and heavy traffic air when you can." },
  { id: "vision", name: "Untreated vision loss", tip: "Get your eyes checked, and treat cataracts and other problems." },
];

/** What Apple Health (or typed-in numbers) says, averaged over the last 30 days. */
export type HealthSummary = { at: string; steps?: number; exMinWeek?: number; sleepHours?: number; rhr?: number; sys?: number; dia?: number; weightLb?: number; days: number };

export type PreventionNotify = { tip: boolean; due: boolean; hour: number };
export type PreventionData = {
  profile: { birthYear?: number; sex?: Sex; nicotine?: Nicotine; heavySmoker?: boolean; heightIn?: number; overweight?: boolean };
  /** When each screening was last done, and how many years it lasts (the same shape as Life Score's). */
  screenings: Partial<Record<ScreeningId, { date: string; years: number }>>;
  family: Relative[];
  /** The dementia risk factors you say apply to you (DEMENTIA_FACTORS ids). */
  factors: string[];
  /** Blood pressure readings typed in, newest first. */
  bp: { date: string; sys: number; dia: number }[];
  health: HealthSummary | null;
  /** Daily steps checked off, by day. */
  done: Record<string, string[]>;
  notify: PreventionNotify;
  setupDone: boolean;
};
export const NOTIFY_HOURS = [7, 8, 9, 12, 18, 20] as const;
export const emptyPrevention = (): PreventionData => ({ profile: {}, screenings: {}, family: [], factors: [], bp: [], health: null, done: {}, notify: { tip: true, due: true, hour: 9 }, setupDone: false });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown, lo: number, hi: number): number | undefined => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : undefined; };
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const REL_IDS = new Set(RELATIONS.map((r) => r.id));
const COND_IDS = new Set(CONDITIONS.map((c) => c.id));
const FACTOR_IDS = new Set(DEMENTIA_FACTORS.map((f) => f.id));
const NIC = new Set(["never", "quit5", "quit1", "quitRecent", "current"]);

export function cleanPrevention(raw: unknown): PreventionData {
  const d = emptyPrevention();
  const r = (raw && typeof raw === "object" ? raw : {}) as any;
  const p = r.profile && typeof r.profile === "object" ? r.profile : {};
  d.profile = {
    birthYear: num(p.birthYear, 1900, 2026), sex: p.sex === "female" || p.sex === "male" ? p.sex : undefined,
    nicotine: NIC.has(p.nicotine) ? p.nicotine : undefined, heavySmoker: p.heavySmoker === true || undefined,
    heightIn: num(p.heightIn, 36, 96), overweight: p.overweight === true || undefined,
  };
  for (const k of Object.keys(d.profile) as (keyof PreventionData["profile"])[]) if (d.profile[k] === undefined) delete d.profile[k];
  for (const id of Object.keys(SCREENINGS) as ScreeningId[]) {
    const x = r.screenings?.[id];
    if (x && DAY.test(String(x.date))) d.screenings[id] = { date: String(x.date), years: num(x.years, 0.5, 10) ?? SCREENINGS[id].years };
  }
  d.family = (Array.isArray(r.family) ? r.family : []).filter((x: any) => x && REL_IDS.has(x.relation)).slice(0, 60).map((x: any) => ({
    id: str(x.id, 60) || `rel-${Math.random().toString(36).slice(2, 10)}`, relation: x.relation as Relation, name: str(x.name, 60),
    conditions: (Array.isArray(x.conditions) ? x.conditions : []).filter((c: any) => c && COND_IDS.has(c.condition)).slice(0, 14)
      .map((c: any) => ({ condition: c.condition as ConditionId, age: num(c.age, 0, 120) ?? null })),
  }));
  d.factors = (Array.isArray(r.factors) ? r.factors : []).filter((f: unknown) => typeof f === "string" && FACTOR_IDS.has(f));
  d.bp = (Array.isArray(r.bp) ? r.bp : []).filter((x: any) => x && DAY.test(String(x.date)) && num(x.sys, 60, 260) && num(x.dia, 30, 160)).slice(0, 200)
    .map((x: any) => ({ date: String(x.date), sys: Number(x.sys), dia: Number(x.dia) }));
  const h = r.health;
  d.health = h && typeof h === "object" && typeof h.at === "string" ? {
    at: h.at, days: num(h.days, 0, 400) ?? 0, steps: num(h.steps, 0, 100000), exMinWeek: num(h.exMinWeek, 0, 5000), sleepHours: num(h.sleepHours, 0, 24),
    rhr: num(h.rhr, 20, 220), sys: num(h.sys, 60, 260), dia: num(h.dia, 30, 160), weightLb: num(h.weightLb, 40, 900),
  } : null;
  const done = r.done && typeof r.done === "object" ? r.done : {};
  for (const k of Object.keys(done).filter((k) => DAY.test(k)).sort().slice(-60)) if (Array.isArray(done[k])) d.done[k] = done[k].filter((x: unknown) => typeof x === "string").slice(0, 20);
  const n = r.notify && typeof r.notify === "object" ? r.notify : {};
  d.notify = { tip: n.tip !== false, due: n.due !== false, hour: (NOTIFY_HOURS as readonly number[]).includes(n.hour) ? n.hour : 9 };
  d.setupDone = r.setupDone === true;
  return d;
}

export const ageOn = (d: PreventionData, today: string) => (d.profile.birthYear ? Number(today.slice(0, 4)) - d.profile.birthYear : 0);
const settingsOf = (d: PreventionData): LifeScoreSettings => ({ ...d.profile, highBp: false, familyDiabetes: hasFirst(d, "diabetes"), screenings: d.screenings, off: [] } as LifeScoreSettings);

export const relationOf = (r: Relation) => RELATIONS.find((x) => x.id === r)!;
export const relativeName = (r: Relative) => r.name || relationOf(r.relation).name;
const firstWith = (d: PreventionData, c: ConditionId) => d.family.filter((r) => relationOf(r.relation).first && r.conditions.some((x) => x.condition === c));
const anyWith = (d: PreventionData, c: ConditionId) => d.family.filter((r) => r.conditions.some((x) => x.condition === c));
const hasFirst = (d: PreventionData, c: ConditionId) => firstWith(d, c).length > 0;

/** The latest blood pressure: typed in, or from Apple Health, whichever is newer. */
export function latestBp(d: PreventionData): { sys: number; dia: number; date: string; from: "typed" | "health" } | null {
  const typed = d.bp[0];
  const health = d.health?.sys && d.health?.dia ? { sys: d.health.sys, dia: d.health.dia, date: d.health.at.slice(0, 10), from: "health" as const } : null;
  if (typed && (!health || typed.date >= health.date)) return { ...typed, from: "typed" };
  return health;
}
export const bpHigh = (b: { sys: number; dia: number } | null) => !!b && (b.sys >= 130 || b.dia >= 80);

export type Screening = { id: ScreeningId; name: string; who: string; kind: ScreeningKind; due: boolean; next: string; done: string; why: string; earlier?: string };
/** The screenings, checkups and vaccines for this age and sex, with why each one is on the list, due ones first. */
export function screeningsFor(d: PreventionData, today: string): Screening[] {
  const list = screeningStatus(settingsOf(d), today).map((s) => ({ ...s, why: s.who } as Screening));
  for (const s of list) {
    if (s.id === "breast") {
      const fam = firstWith(d, "breast").concat(firstWith(d, "ovarian"));
      if (fam.length) s.why = `${s.who}. ${relativeName(fam[0])} had ${conditionName(fam[0].conditions.find((c) => c.condition === "breast" || c.condition === "ovarian")!.condition).toLowerCase()}, so ask about genetic counseling too.`;
    }
    if (s.id === "colorectal" && hasFirst(d, "colorectal")) s.earlier = "A parent, brother or sister had colon cancer: ask your doctor about starting earlier and how often.";
    if (s.id === "prostate" && hasFirst(d, "prostate")) s.earlier = "Your dad or brother had prostate cancer: that raises your chances, so bring it up.";
    if (s.id === "bp" && bpHigh(latestBp(d))) s.why = `${s.who}. Your latest reading was ${latestBp(d)!.sys}/${latestBp(d)!.dia}.`;
  }
  // Under 45 with a parent, brother or sister who had colon cancer: the talk about screening comes early.
  const age = ageOn(d, today);
  if (age >= 18 && age < 45 && hasFirst(d, "colorectal") && !list.some((s) => s.id === "colorectal"))
    list.unshift({ id: "colorectal", name: SCREENINGS.colorectal.name, who: SCREENINGS.colorectal.who, kind: "cancer", due: !d.screenings.colorectal, next: "", done: d.screenings.colorectal?.date ?? "", why: "Usually from 45.", earlier: "A parent, brother or sister had colon cancer: ask your doctor whether to start before 45." });
  const rank = (s: Screening) => (s.due ? 0 : 1) * 10 + (s.kind === "cancer" ? 0 : s.kind === "checkup" ? 1 : 2);
  return list.sort((a, b) => rank(a) - rank(b) || (a.next || "").localeCompare(b.next || ""));
}
export function markDone(d: PreventionData, id: ScreeningId, date: string, years?: number): PreventionData {
  if (!DAY.test(date)) return d;
  return { ...d, screenings: { ...d.screenings, [id]: { date, years: years ?? d.screenings[id]?.years ?? SCREENINGS[id].years } } };
}
export function clearDone(d: PreventionData, id: ScreeningId): PreventionData { const s = { ...d.screenings }; delete s[id]; return { ...d, screenings: s }; }

/** Genetic counseling: the Task Force advises a risk check for women with a family history of breast, ovarian,
 *  tubal or peritoneal cancer (USPSTF, BRCA-related cancer, 2019). */
export const brcaCheck = (d: PreventionData) => d.profile.sex === "female" && (anyWith(d, "breast").length > 0 || anyWith(d, "ovarian").length > 0);

export type RiskLevel = "higher" | "raised" | "typical";
export type Risk = { id: "breast" | "colorectal" | "prostate" | "lung" | "heart" | "diabetes" | "dementia" | "melanoma"; name: string; level: RiskLevel; line: string; why: string[]; lower: string[] };
/** Each risk, from family history, smoking and Apple Health. Words, never numbers: Arise can't measure a person's risk. */
export function risksFor(d: PreventionData, today: string): Risk[] {
  const out: Risk[] = [];
  const sex = d.profile.sex;
  const h = d.health;
  const bp = latestBp(d);
  const smoker = d.profile.nicotine === "current";
  const lowSteps = !!h?.steps && h.steps < 7000;
  const lowEx = h?.exMinWeek != null && h.exMinWeek < 150;
  const sleepShort = !!h?.sleepHours && h.sleepHours < 7;
  const fam = (c: ConditionId) => firstWith(d, c).map((r) => `${relativeName(r)} had ${conditionName(c).toLowerCase()}${ageText(r, c)}`);
  const ageText = (r: Relative, c: ConditionId) => { const a = r.conditions.find((x) => x.condition === c)?.age; return a ? ` at ${a}` : ""; };

  if (sex !== "male") {
    const why = [...fam("breast"), ...fam("ovarian")];
    const second = anyWith(d, "breast").filter((r) => !relationOf(r.relation).first).map((r) => `${relativeName(r)} had breast cancer`);
    out.push({ id: "breast", name: "Breast cancer", level: why.length ? "higher" : second.length ? "raised" : "typical", line: why.length ? "Higher · a close relative had it" : second.length ? "Raised · a relative had it" : "Typical · keep up mammograms from 40",
      why: [...why, ...second], lower: ["Mammograms every 2 years from 40", ...(brcaCheck(d) ? ["Ask about genetic counseling (BRCA)"] : []), "Keep alcohol low", "Stay active"] });
  }
  { const why = fam("colorectal");
    out.push({ id: "colorectal", name: "Colon cancer", level: why.length ? "higher" : "typical", line: why.length ? "Higher · a close relative had it" : "Typical · screening starts at 45", why, lower: ["Screening from 45 (or earlier if your doctor says)", "Eat more fiber and less processed meat", "Stay active", ...(smoker ? ["Quit smoking"] : [])] }); }
  if (sex === "male") { const why = fam("prostate");
    out.push({ id: "prostate", name: "Prostate cancer", level: why.length ? "higher" : "typical", line: why.length ? "Higher · your dad or brother had it" : "Typical · talk about PSA from 55", why, lower: ["Talk with your doctor about a PSA test from 55", "Stay active"] }); }
  { const why = [...(smoker ? ["You smoke"] : d.profile.nicotine && d.profile.nicotine !== "never" ? ["You used to smoke"] : []), ...fam("lung")];
    out.push({ id: "lung", name: "Lung cancer", level: smoker || d.profile.heavySmoker ? "higher" : why.length ? "raised" : "typical", line: smoker ? "Higher · smoking is the biggest cause" : why.length ? "Raised · smoking history or family" : "Typical · don't smoke, test your home for radon", why, lower: [...(smoker ? ["Quit: free help at 1-800-QUIT-NOW"] : []), ...(d.profile.heavySmoker ? ["A yearly low-dose CT scan, 50 to 80"] : []), "Test your home for radon"] }); }
  { const early = d.family.filter((r) => (r.relation === "father" || r.relation === "brother") ? r.conditions.some((c) => c.condition === "heart" && c.age != null && c.age < 55)
      : (r.relation === "mother" || r.relation === "sister") ? r.conditions.some((c) => c.condition === "heart" && c.age != null && c.age < 65) : false);
    const why = [...early.map((r) => `${relativeName(r)} had heart disease young${ageText(r, "heart")}`), ...(bpHigh(bp) ? [`Blood pressure ${bp!.sys}/${bp!.dia}`] : []), ...(smoker ? ["You smoke"] : []), ...(lowEx ? [`${h!.exMinWeek} minutes of exercise a week`] : [])];
    const level: RiskLevel = early.length || (bpHigh(bp) && smoker) ? "higher" : why.length ? "raised" : "typical";
    out.push({ id: "heart", name: "Heart disease", level, line: level === "typical" ? "Typical · keep blood pressure in range" : `${level === "higher" ? "Higher" : "Raised"} · ${why[0].charAt(0).toLowerCase()}${why[0].slice(1)}`, why,
      lower: ["Blood pressure under 130/80", "150 minutes of exercise a week", "Get your cholesterol checked", ...(smoker ? ["Quit smoking"] : [])] }); }
  { const why = [...fam("diabetes"), ...(lowSteps ? [`About ${Math.round(h!.steps! / 100) * 100} steps a day`] : []), ...(d.profile.overweight ? ["Your weight is above the healthy range"] : [])];
    const level: RiskLevel = hasFirst(d, "diabetes") && why.length > 1 ? "higher" : why.length ? "raised" : "typical";
    const short = [...(hasFirst(d, "diabetes") ? ["family history"] : []), ...(lowSteps ? ["low steps"] : []), ...(d.profile.overweight ? ["weight"] : [])];
    out.push({ id: "diabetes", name: "Type 2 diabetes", level, line: level === "typical" ? "Typical · stay active" : `${level === "higher" ? "Higher" : "Raised"} · ${short.join(", ")}`, why,
      lower: ["An A1C blood test from 35 if you're overweight", "Lose 5 to 7% of your weight if you need to", "150 minutes of walking a week"] }); }
  { const mine = new Set(d.factors);
    if (bpHigh(bp)) mine.add("bp");
    if (smoker) mine.add("smoking");
    if (lowEx) mine.add("inactive");
    const fam2 = anyWith(d, "dementia");
    const count = mine.size;
    out.push({ id: "dementia", name: "Dementia", level: count >= 3 ? "raised" : "typical", line: `${count} of the 14 known risk factors to work on`,
      why: [...DEMENTIA_FACTORS.filter((f) => mine.has(f.id)).map((f) => f.name), ...fam2.map((r) => `${relativeName(r)} had Alzheimer's or dementia`)],
      lower: DEMENTIA_FACTORS.filter((f) => mine.has(f.id)).map((f) => f.tip).concat(count ? [] : ["Keep moving, sleep well, and stay social"]) }); }
  { const why = anyWith(d, "melanoma").map((r) => `${relativeName(r)} had melanoma`);
    out.push({ id: "melanoma", name: "Skin cancer", level: why.length ? "raised" : "typical", line: why.length ? "Raised · a relative had melanoma" : "Typical · sunscreen and skin checks", why, lower: ["Sunscreen SPF 30+ and shade", "Check your skin monthly for spots that change"] }); }
  void sleepShort; void today;
  const order: Record<RiskLevel, number> = { higher: 0, raised: 1, typical: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export type Step = { id: string; title: string; line: string };
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** Up to four small things for today, from what's due and what Health shows. The same four all day. */
export function stepsFor(d: PreventionData, today: string): Step[] {
  const h = d.health;
  const steps: Step[] = [];
  const due = screeningsFor(d, today).filter((s) => s.due && s.kind !== "vaccine");
  if (due[0]) steps.push({ id: `book-${due[0].id}`, title: `Book your ${due[0].name.toLowerCase()}`, line: "Call your doctor's office or book online" });
  if (h?.steps && h.steps < 8000) steps.push({ id: "walk", title: `Walk ${Math.max(1000, Math.round((8000 - h.steps) / 500) * 500).toLocaleString()} more steps`, line: `You average ${h.steps.toLocaleString()} a day` });
  else steps.push({ id: "walk", title: "A 20-minute walk", line: "Every 20 minutes counts toward 150 a week" });
  if (!latestBp(d) || latestBp(d)!.date < addDays(today, -30)) steps.push({ id: "bp", title: "Check your blood pressure", line: "At home, a pharmacy, or your doctor's office" });
  if (h?.sleepHours && h.sleepHours < 7) steps.push({ id: "sleep", title: "In bed 30 minutes earlier", line: `You average ${hoursText(h.sleepHours)} a night` });
  const extras: Step[] = [
    { id: "veg", title: "Half your plate vegetables", line: "Fiber helps lower colon cancer risk" },
    { id: "call", title: "Call a friend or family member", line: "Staying social protects your brain" },
    { id: "water", title: "Swap one sugary drink for water", line: "Helps keep blood sugar steady" },
    { id: "skin", title: "Sunscreen before you go out", line: "SPF 30 or higher" },
    { id: "learn", title: "Learn something new for 15 minutes", line: "Keeping your mind busy helps" },
    { id: "stairs", title: "Take the stairs today", line: "Short bursts of activity count" },
  ];
  const start = hash(today) % extras.length;
  for (let i = 0; steps.length < 4 && i < extras.length; i++) steps.push(extras[(start + i) % extras.length]);
  return steps.slice(0, 4);
}
export const toggleStep = (d: PreventionData, day: string, id: string): PreventionData => {
  const have = d.done[day] ?? [];
  return { ...d, done: { ...d.done, [day]: have.includes(id) ? have.filter((x) => x !== id) : [...have, id] } };
};
export const hoursText = (h: number) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`;
export const addDays = (day: string, n: number) => { const x = new Date(`${day}T12:00:00`); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

/** Apple Health's last 30 days, made into averages (days with no reading are skipped). */
export function summarizeHealth(days: Record<string, { steps?: number; exMin?: number; sleep?: number; rhr?: number; sys?: number; dia?: number; weight?: number }>, at: string): HealthSummary {
  const keys = Object.keys(days).sort();
  const avg = (f: (x: any) => number | undefined) => { const v = keys.map((k) => f(days[k])).filter((x): x is number => typeof x === "number" && x > 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
  const last = (f: (x: any) => number | undefined) => { for (let i = keys.length - 1; i >= 0; i--) { const v = f(days[keys[i]]); if (typeof v === "number" && v > 0) return v; } return undefined; };
  const steps = avg((x) => x.steps), ex = avg((x) => x.exMin), sleep = avg((x) => x.sleep), rhr = avg((x) => x.rhr);
  return { at, days: keys.length, steps: steps && Math.round(steps), exMinWeek: ex != null ? Math.round(ex * 7) : undefined, sleepHours: sleep && Math.round(sleep * 10) / 10,
    rhr: rhr && Math.round(rhr), sys: last((x) => x.sys) && Math.round(last((x) => x.sys)!), dia: last((x) => x.dia) && Math.round(last((x) => x.dia)!), weightLb: last((x) => x.weight) && Math.round(last((x) => x.weight)!) };
}

/** A plain summary to share with a doctor. */
export function doctorSummary(d: PreventionData, today: string): string {
  const age = ageOn(d, today);
  const lines = [`Family health history${age ? ` (I'm ${age}${d.profile.sex ? `, ${d.profile.sex}` : ""})` : ""}`];
  for (const r of d.family) if (r.conditions.length) lines.push(`- ${relationOf(r.relation).name}${r.name ? ` (${r.name})` : ""}: ${r.conditions.map((c) => `${conditionName(c.condition)}${c.age ? ` at ${c.age}` : ""}`).join(", ")}`);
  if (lines.length === 1) lines.push("- No conditions added yet");
  const b = latestBp(d); if (b) lines.push(`Latest blood pressure: ${b.sys}/${b.dia} (${b.date})`);
  const due = screeningsFor(d, today).filter((s) => s.due).map((s) => s.name);
  if (due.length) lines.push(`Screenings I may be due for: ${due.join(", ")}`);
  return lines.join("\n");
}

export type PreventionNote = { at: Date; title: string; body: string; kind: "due" | "tip" };
/** The next week of notifications at the chosen hour: on Mondays what's due (when something is and due is on),
 *  every other day a tip from a real study (when tips are on). At most one a day. */
export function planPreventionNotifications(d: PreventionData, now: Date, days = 7): PreventionNote[] {
  const out: PreventionNote[] = [];
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const due = d.setupDone ? screeningsFor(d, today).filter((s) => s.due && s.kind !== "vaccine") : [];
  for (let i = 0; out.length < days && i < days + 1; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, d.notify.hour, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    if (d.notify.due && due.length && (at.getDay() === 1 || (i <= 1 && out.length === 0 && !d.notify.tip))) {
      out.push({ at, kind: "due", title: due.length === 1 ? `${due[0].name} is due` : `${due.length} screenings due`, body: due.length === 1 ? `${due[0].who}. Tap to see your options.` : `${due.slice(0, 3).map((s) => s.name).join(", ")}. Tap to see your plan.` });
    } else if (d.notify.tip) {
      const tip = PREVENTION_TIPS[hash(day) % PREVENTION_TIPS.length];
      out.push({ at, kind: "tip", title: tip.title, body: tip.body });
    }
  }
  return out;
}
