// Arise Intelligence's check-ins: a few friendly notifications a day (morning, midday, evening), like a friend asking
// how the day is going and helping them stay on track. Tapping one opens Arise Intelligence with that question already
// asked (client/src/lib/aiCheckins.ts schedules them on the iPhone; components/LifeAssistant.tsx opens them).
// Worked out from what's in their app, so each one is about their real day.

export type CheckinKind = "morning" | "midday" | "evening";
export type CheckinInfo = {
  name: string;
  /** To-dos due today, not done (titles). */
  today: string[];
  /** Overdue to-dos (titles). */
  overdue: string[];
  /** Things they told it, with when (newest last). */
  memory: { text: string; at: string }[];
  /** How their days went (newest last). */
  days: { date: string; text: string; mood?: number }[];
};
export type PlannedCheckin = { key: string; at: number; kind: CheckinKind; title: string; body: string; opener: string };

/** When each one comes (local time, minutes after midnight). */
export const CHECKIN_TIMES: Record<CheckinKind, number> = { morning: 9 * 60 + 5, midday: 13 * 60 + 35, evening: 20 * 60 + 10 };

const first = (name: string) => (name || "").trim().split(/\s+/)[0] || "";
const pick = <T,>(list: T[], seed: number) => list[Math.abs(seed) % list.length];
const short = (t: string, n = 48) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Something they mentioned 3 to 14 days ago that's worth asking about now (an interview, a trip, a test…). */
export function followUp(info: CheckinInfo, now: Date): string {
  const ago = (iso: string) => (now.getTime() - Date.parse(iso)) / 86_400_000;
  const worth = /\b(interview|test|exam|trip|appointment|doctor|game|meeting|date|party|move|moving|start(ing)?|first day|surgery|presentation|race|recital|deadline|launch|visit|vacation|wedding|tryout|audition)\b/i;
  const mem = [...info.memory].reverse().find((m) => m.at && ago(m.at) >= 3 && ago(m.at) <= 14 && worth.test(m.text));
  if (mem) return mem.text;
  const day = [...info.days].reverse().find((d) => ago(`${d.date}T12:00:00`) >= 3 && ago(`${d.date}T12:00:00`) <= 10 && worth.test(d.text));
  return day ? day.text : "";
}

/** The words of one check-in: the notification, and what Arise Intelligence says first when it's tapped. */
export function checkinText(kind: CheckinKind, info: CheckinInfo, now: Date): { title: string; body: string; opener: string } {
  const n = first(info.name), hi = n ? `, ${n}` : "";
  const seed = now.getDate() + now.getMonth() * 31;
  if (kind === "morning") {
    const plan = info.overdue.length ? `${info.overdue.length} from before and ${info.today.length} for today` : info.today.length ? `${info.today.length} thing${info.today.length === 1 ? "" : "s"} on today's list` : "";
    const lead = info.today[0] || info.overdue[0];
    const body = plan ? `You've got ${plan}${lead ? `, starting with "${short(lead)}"` : ""}. Want to plan it together?` : pick(["What's one thing you want to get done today?", "Anything on your mind for today? I'm here to help.", "What would make today a good day?"], seed);
    return { title: pick([`Good morning${hi} ☀️`, `Morning${hi}!`, `Hey${hi}, ready for today?`], seed), body, opener: `Good morning${hi}! ${body}` };
  }
  if (kind === "midday") {
    const f = followUp(info, now);
    if (f) { const body = `You mentioned "${short(f, 60)}". How did it go?`; return { title: `Hey${hi} 👋`, body, opener: `Hey${hi}! ${body} I'd love to hear.` }; }
    const left = info.today.length + info.overdue.length;
    const body = left ? `How's your day going? ${left} thing${left === 1 ? "" : "s"} left. I can move anything that won't fit.` : pick(["How's your day going so far?", "Quick check-in: how are you doing today?", "How's the day treating you?"], seed);
    return { title: pick([`Checking in${hi}`, `Hey${hi} 👋`, `How's it going${hi}?`], seed), body, opener: `Hey${hi}! ${body}` };
  }
  const body = pick(["How did today go? Tell me the best part.", "How was your day? I'm all ears.", "How'd today go? Anything you want to carry to tomorrow?"], seed);
  return { title: pick([`How was today${hi}?`, `Evening${hi} 🌙`, `Hey${hi}, how'd it go?`], seed), body, opener: `Hey${hi}! ${body}` };
}

/** The check-ins for the next `days` days (past times skipped). */
export function planCheckins(info: CheckinInfo, now: Date, days = 2): PlannedCheckin[] {
  const out: PlannedCheckin[] = [];
  for (let d = 0; d < days; d++) {
    for (const kind of Object.keys(CHECKIN_TIMES) as CheckinKind[]) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 0, CHECKIN_TIMES[kind]);
      if (at.getTime() <= now.getTime() + 60_000) continue;
      // Today's words for today; for tomorrow, the to-do list isn't known yet, so a general one.
      const t = checkinText(kind, d === 0 ? info : { ...info, today: [], overdue: [] }, at);
      out.push({ key: `${at.toISOString().slice(0, 10)}-${kind}`, at: at.getTime(), kind, ...t });
    }
  }
  return out;
}
