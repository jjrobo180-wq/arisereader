// Todo Super App's Accountability, Chores and Sleep widgets (native/widget-extension/DuoLife.swift) read one slot,
// "duo.life", that the app sends (client/src/lib/duoBoard.ts publishLifeWidgets). Each plugin fills its own part;
// what's missing shows as "Open the app". Everything is worked out before it's sent, so the widgets only draw.

export type AcctWidget = {
  space: string; done: number; due: number; rate: number;
  /** Seven days, oldest first: percent of to-dos done, or -1 for a day with none due. */
  week: number[];
  next: { title: string; by: string; late: boolean }[];
  partner: { name: string; done: number; due: number; rate: number } | null;
  goals: { title: string; who: string; pct: number; text: string; onTrack: boolean }[];
  /** Check-ins waiting for your OK. */
  review: number;
};
export type ChoresWidget = {
  done: number; due: number;
  /** Points (or stars) earned this week by each person, most first. */
  board: { name: string; points: number; emoji: string }[];
  next: { title: string; who: string; points: number }[];
  /** Saved toward a reward: name, points so far, points it costs. */
  reward: { name: string; have: number; cost: number } | null;
};
export type SleepWidget = {
  /** Last night's score out of 100 (0: not logged), and its word ("Good"). */
  score: number; label: string;
  hours: string; bed: string; wake: string;
  /** Seven nights, oldest first: hours, 0 when none. */
  week: number[];
  goalH: number; debt: string;
  /** Tonight: when to start winding down and go to bed. */
  windDown: string; bedtime: string;
  tip: string;
};
export type LifeWidgetData = { date: string; acct?: AcctWidget; chores?: ChoresWidget; sleep?: SleepWidget; home?: import("./homeWidgets").HomeWidget };

const cut = (s: unknown, n: number) => { const t = String(s ?? ""); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const num = (v: unknown, lo = 0, hi = 1e6) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : 0; };

/** Short text and sane numbers, the way the widgets expect them. */
export function cleanLifeWidgets(d: LifeWidgetData): LifeWidgetData {
  const out: LifeWidgetData = { date: cut(d.date, 20) };
  if (d.acct) out.acct = {
    space: cut(d.acct.space, 30), done: num(d.acct.done), due: num(d.acct.due), rate: num(d.acct.rate, 0, 100),
    week: (d.acct.week || []).slice(-7).map((x) => num(x, -1, 100)),
    next: (d.acct.next || []).slice(0, 4).map((x) => ({ title: cut(x.title, 40), by: cut(x.by, 8), late: !!x.late })),
    partner: d.acct.partner ? { name: cut(d.acct.partner.name, 16), done: num(d.acct.partner.done), due: num(d.acct.partner.due), rate: num(d.acct.partner.rate, 0, 100) } : null,
    goals: (d.acct.goals || []).slice(0, 3).map((g) => ({ title: cut(g.title, 36), who: cut(g.who, 14), pct: num(g.pct, 0, 100), text: cut(g.text, 50), onTrack: !!g.onTrack })),
    review: num(d.acct.review),
  };
  if (d.chores) out.chores = {
    done: num(d.chores.done), due: num(d.chores.due),
    board: (d.chores.board || []).slice(0, 5).map((b) => ({ name: cut(b.name, 14), points: num(b.points), emoji: cut(b.emoji, 4) })),
    next: (d.chores.next || []).slice(0, 4).map((x) => ({ title: cut(x.title, 36), who: cut(x.who, 14), points: num(x.points) })),
    reward: d.chores.reward ? { name: cut(d.chores.reward.name, 28), have: num(d.chores.reward.have), cost: num(d.chores.reward.cost) } : null,
  };
  if (d.sleep) out.sleep = {
    score: num(d.sleep.score, 0, 100), label: cut(d.sleep.label, 14), hours: cut(d.sleep.hours, 10), bed: cut(d.sleep.bed, 10), wake: cut(d.sleep.wake, 10),
    week: (d.sleep.week || []).slice(-7).map((x) => Math.min(16, Math.max(0, Math.round((Number(x) || 0) * 10) / 10))),
    goalH: Math.min(14, Math.max(0, Number(d.sleep.goalH) || 0)), debt: cut(d.sleep.debt, 16), windDown: cut(d.sleep.windDown, 10), bedtime: cut(d.sleep.bedtime, 10), tip: cut(d.sleep.tip, 70),
  };
  // Family today and Groceries (shared/homeWidgets.ts, already short).
  if (d.home) out.home = d.home;
  return out;
}
