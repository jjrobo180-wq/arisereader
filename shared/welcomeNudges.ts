// The two welcome mornings (Dec 28, 2026): after setup, one notification on each of the next two mornings, half an
// hour after the wake-up time set in setup, to bring a new person back on day 1 and day 2 (most left after their first
// three minutes and never came back). A morning they've already opened the app on is skipped. Only on the phone, and only
// if iPhone allows notifications (setup asks). Scheduled by client/src/lib/welcomeNudges.ts.

export type WelcomePlan = {
  /** The phone's date setup finished on (YYYY-MM-DD). */
  made: string;
  /** Wake-up time from setup ("07:00"). */
  wake?: string;
  /** The first task they added in setup, if they did. */
  first?: string;
  /** They made a routine in setup. */
  routine?: boolean;
};

export type WelcomeNudge = { id: number; at: Date; title: string; body: string };

/** Their own ids, apart from reminders, check-ins and Drake Quotes. */
export const WELCOME_IDS = [992_001, 992_002];

const dayStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** When each morning's comes: wake-up plus 30 minutes, kept between 7:00 and 10:00 (8:30 without a wake-up time). */
export function welcomeTime(wake?: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(wake || "");
  let mins = m ? Number(m[1]) * 60 + Number(m[2]) + 30 : 8 * 60 + 30;
  mins = Math.min(10 * 60, Math.max(7 * 60, mins));
  return [Math.floor(mins / 60), mins % 60];
}

/** The mornings still to come, in the phone's own time. `openedToday`: the app is open now, so today's is not needed. */
export function planWelcomeNudges(plan: WelcomePlan, now: Date, openedToday = true): WelcomeNudge[] {
  const [y, mo, d] = plan.made.split("-").map(Number);
  if (!y || !mo || !d) return [];
  const [h, mi] = welcomeTime(plan.wake);
  const first = (plan.first || "").trim().slice(0, 80);
  const words = [
    { title: "Good morning", body: first ? `Today: ${first}. Tap to see your day.` : plan.routine ? "Your routine for today is ready. Tap to see it." : "What's one thing you want to get done today? Add it in a tap." },
    { title: "Your day is ready", body: plan.routine ? "Your tasks and reminders for today are in Todo Super App." : "Plan today in a minute: add what's on your mind and Ari will remind you." },
  ];
  const out: WelcomeNudge[] = [];
  words.forEach((w, i) => {
    const at = new Date(y, mo - 1, d + i + 1, h, mi, 0, 0);
    if (at.getTime() <= now.getTime()) return;
    if (openedToday && dayStr(at) === dayStr(now)) return;
    out.push({ id: WELCOME_IDS[i], at, title: w.title, body: w.body });
  });
  return out;
}

/** Past the second morning: nothing more to send, and the plan can go. */
export function welcomeOver(plan: WelcomePlan, now: Date): boolean {
  const [y, mo, d] = plan.made.split("-").map(Number);
  if (!y) return true;
  return now.getTime() > new Date(y, mo - 1, d + 3).getTime();
}
