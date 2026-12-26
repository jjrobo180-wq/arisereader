// Todo Super App Team (Dec 12, 2026; the owner: "build checkout where a company picks how many people and pays").
// A company picks how many people (3 to 50) and monthly or yearly, and pays on arisetodo.com/teams/. Each person
// they invite with the team's link gets Arise All Access while the plan is paid. Priced from the P&L worked out on
// Dec 12, 2026: $12 a person a month, or $10 a person a month paid yearly ($120 a person a year).
export const TEAM = {
  monthlyCentsPerPerson: 1200,
  yearlyCentsPerPerson: 12000,
  minPeople: 3,
  maxPeople: 50,
  name: "Todo Super App Team",
} as const;

export type TeamInterval = "month" | "year";
export type TeamMember = { userId: number; name: string; email?: string; joinedAt: string };
/** The team's roster, kept with the buyer (who is always on it, in the first seat). */
export type TeamRoster = { name: string; code: string; members: TeamMember[] };

/** People for a team: a whole number from 3 to 50. */
export function clampPeople(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(TEAM.maxPeople, Math.max(TEAM.minPeople, v)) : TEAM.minPeople;
}
/** The price per person, and the total for each payment, in cents. */
export function teamPrice(people: unknown, interval: TeamInterval): { perPerson: number; total: number; perPersonMonthly: number } {
  const n = clampPeople(people);
  const perPerson = interval === "year" ? TEAM.yearlyCentsPerPerson : TEAM.monthlyCentsPerPerson;
  return { perPerson, total: perPerson * n, perPersonMonthly: interval === "year" ? perPerson / 12 : perPerson };
}
/** A team name: trimmed, one line, at most 60 characters. */
export function cleanTeamName(v: unknown): string {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}
/** An invite code: 10 letters and digits that can't be confused (no 0, O, 1, I, L). */
export const TEAM_CODE = /^[A-HJKMNP-Z2-9]{10}$/;
export function makeTeamCode(random: () => number = Math.random): string {
  const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 10; i++) s += ABC[Math.floor(random() * ABC.length) % ABC.length];
  return s;
}
/** Can one more person join: the roster is below the seats paid for. */
export const hasRoom = (roster: TeamRoster, seats: number) => roster.members.length < seats;
/** Fewer seats than people on the team can't be chosen: remove people first. */
export const seatsAllowed = (roster: TeamRoster, people: unknown) => clampPeople(people) >= roster.members.length;
