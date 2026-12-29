// Where new users stop (Dec 28, 2026, the owner: "build in a record a step-by-step so i can track where users stop at").
// Each account keeps the first time it reached each step (settings key steps:<id>); the To Do admin page
// (arisetodo.com/#/todo-admin) counts how many of the new accounts reached each one, in order.
// The app sends the steps it sees (client/src/lib/userSteps.ts); the server adds the free trial itself.

export const USER_STEPS = ["account", "setup", "first_task", "tour", "store", "day2", "saw_unlimited", "tapped_trial", "trial", "day7"] as const;
export type UserStep = (typeof USER_STEPS)[number];

export const STEP_LABEL: Record<UserStep, string> = {
  account: "Made an account",
  setup: "Finished setup",
  first_task: "Added a first task",
  tour: "Finished the tour",
  store: "Opened the Plugin Store",
  day2: "Came back another day",
  saw_unlimited: "Saw Unlimited",
  tapped_trial: "Tapped Try It Free",
  trial: "Started the free trial",
  day7: "Still using it after a week",
};

/** What the app may send. "open" is sent once a day with the phone's own date (it makes day2 and day7). */
export const APP_STEPS = ["setup", "first_task", "tour", "store", "saw_unlimited", "tapped_trial", "open"] as const;
export type AppStep = (typeof APP_STEPS)[number];
export const isAppStep = (s: unknown): s is AppStep => typeof s === "string" && (APP_STEPS as readonly string[]).includes(s);

export type StepRecord = {
  /** When each step was first reached (ISO). */
  steps: Partial<Record<UserStep, string>>;
  /** The phone's date the account was first opened on, and the days it was opened since (newest last, at most 31). */
  firstDay?: string;
  days?: string[];
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = (d: string) => Math.round(Date.parse(`${d}T12:00:00Z`) / 86_400_000);

export function cleanStepRecord(raw: unknown): StepRecord {
  const r = (raw && typeof raw === "object" ? raw : {}) as any;
  const steps: StepRecord["steps"] = {};
  for (const s of USER_STEPS) if (typeof r.steps?.[s] === "string" && Number.isFinite(Date.parse(r.steps[s]))) steps[s] = r.steps[s];
  const days = Array.isArray(r.days) ? r.days.filter((d: unknown) => typeof d === "string" && DAY.test(d)).slice(-31) : [];
  return { steps, ...(typeof r.firstDay === "string" && DAY.test(r.firstDay) ? { firstDay: r.firstDay } : {}), ...(days.length ? { days } : {}) };
}

/** The record after a step (only its first time counts). "open" with the phone's date also gives day2 and day7. */
export function addStep(rec: StepRecord, step: AppStep | "trial", at: string, day?: string): StepRecord {
  const out: StepRecord = { steps: { ...rec.steps }, ...(rec.firstDay ? { firstDay: rec.firstDay } : {}), ...(rec.days ? { days: [...rec.days] } : {}) };
  if (step !== "open") { if (!out.steps[step]) out.steps[step] = at; return out; }
  if (!day || !DAY.test(day)) return out;
  if (!out.firstDay) out.firstDay = day;
  if (!(out.days ?? []).includes(day)) out.days = [...(out.days ?? []), day].slice(-31);
  const after = dayNumber(day) - dayNumber(out.firstDay);
  if (after >= 1 && !out.steps.day2) out.steps.day2 = at;
  if (after >= 6 && !out.steps.day7) out.steps.day7 = at;
  return out;
}

export type FunnelRow = { step: UserStep; label: string; count: number; share: number; lost: number };

/** How many of the accounts reached each step, and how many were lost since the step before. */
export function stepFunnel(records: StepRecord[]): FunnelRow[] {
  const total = records.length;
  let before = total;
  return USER_STEPS.map((step) => {
    const count = step === "account" ? total : records.filter((r) => !!r.steps[step]).length;
    const row = { step, label: STEP_LABEL[step], count, share: total ? count / total : 0, lost: Math.max(0, before - count) };
    before = count;
    return row;
  });
}

/** The furthest step an account reached, in the order above. */
export function furthestStep(rec: StepRecord): UserStep {
  let last: UserStep = "account";
  for (const s of USER_STEPS) if (s === "account" || rec.steps[s]) last = s;
  return last;
}
