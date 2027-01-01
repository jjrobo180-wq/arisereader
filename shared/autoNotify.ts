// Automatic notifications, like Duolingo's (the owner, Dec 29, 2026: "create automated notifications for users like
// duolingo ... i also want to see the automated notifications you'll send day by day in the admin area").
//
// Six kinds, each with its own words the admin can change (Arise Admin › Automatic notifications):
//   daily     A daily reminder near the hour the person usually opens the app, on a day they haven't yet,
//             if they used it yesterday or the day before.
//   streak    "Your 6-day streak ends tonight" at 8:30 PM, when they have a streak of 2 days or more and haven't
//             opened the app today.
//   comeback  After 3, 7, 14 and 30 days away, one each, at 6 PM; then nothing more.
//   welcome   Tips on the first three days after signing up, at 11 AM, on a day they haven't opened the app yet.
//   weekly    Sunday at 5 PM: how many days of the week they showed up.
//   widgets   Once ever, at noon: the Home Screen widgets (the owner, Dec 30, 2026). Only to iPhone app users who have
//             settled in: four days or more since signing up (the welcome tips are over), opened on three days or
//             more, and still coming back.
// And three for Arise Reader (the owner, Dec 31, 2026: "notifications to remind parents to sign up their kids and
// other updates ... also add notifications for kids accounts"):
//   parentAddKid  Parents with no child on their account: day 1, 3 and 7 after signing up, at 6 PM.
//   parentUpdate  Parents with a child on their account: Sundays at 4 PM, to see the week's reading.
//   kidRead       Students who read in the last week but not yet today: 4 PM. Students get only these (the six above
//                 talk about to-dos and the hub).
// Never more than two a day for one person, never in quiet hours (9:30 PM to 8 AM, their own time), never to anyone
// who turned them off (Notifications › Reminders and streaks), and only to devices that have notifications on.
// Pure rules here (tests/auto-notify.test.ts); server/autoNotify.ts reads the people and sends.

export type CampaignId = "daily" | "streak" | "comeback" | "welcome" | "weekly" | "widgets" | "parentAddKid" | "parentUpdate" | "kidRead";
export type AutoMsg = { title: string; body: string };
export type AutoConfig = { on: boolean; campaigns: Record<CampaignId, { on: boolean; messages: AutoMsg[] }> };

export const CAMPAIGNS: { id: CampaignId; label: string; who: string; when: string; steps?: number[]; stepLabel?: (n: number) => string }[] = [
  { id: "daily", label: "Daily reminder", who: "Used the app yesterday or the day before, not yet today", when: "An hour after they usually open the app (6 PM if not known)" },
  { id: "streak", label: "Streak at risk", who: "A streak of 2 days or more, not opened today", when: "8:30 PM their time" },
  { id: "comeback", label: "Come back", who: "Away 3, 7, 14 or 30 days (one message for each)", when: "6 PM their time", steps: [3, 7, 14, 30], stepLabel: (n) => `${n} days away` },
  { id: "welcome", label: "New here: tips", who: "The first three days after signing up, not opened that day", when: "11 AM their time", steps: [1, 2, 3], stepLabel: (n) => `Day ${n} after signing up` },
  { id: "weekly", label: "Weekly recap", who: "Opened the app at least once that week", when: "Sundays, 5 PM their time" },
  { id: "widgets", label: "Try the widgets", who: "iPhone app users, once ever: 4 days or more after signing up, opened on 3 days or more, here in the last 2 days", when: "12 PM their time" },
  { id: "parentAddKid", label: "Parents: add your child", who: "Arise Reader parents with no child on their account yet", when: "6 PM their time", steps: [1, 3, 7], stepLabel: (n) => `Day ${n} after signing up` },
  { id: "parentUpdate", label: "Parents: the week's reading", who: "Arise Reader parents with a child on their account", when: "Sundays, 4 PM their time" },
  { id: "kidRead", label: "Kids: time to read", who: "Students who read in the last 7 days, not yet today", when: "4 PM their time" },
];
/** The kinds for Arise Reader's parents and students; the others are about the hub and its to-dos. */
export const READER_KINDS: CampaignId[] = ["parentAddKid", "parentUpdate", "kidRead"];
export const CAMPAIGN_IDS = CAMPAIGNS.map((c) => c.id);
/** The words that fill in: {name} first name, {streak} days in a row, {next} one more, {days} days away or this week. */
export const PLACEHOLDERS = ["{name}", "{streak}", "{next}", "{days}"] as const;

export const DEFAULT_AUTO: AutoConfig = {
  on: true,
  campaigns: {
    daily: { on: true, messages: [
      { title: "What's on today, {name}?", body: "Your to-dos and calendar are one tap away." },
      { title: "Two minutes for today", body: "Check off one thing. Small wins add up." },
      { title: "Your plan is waiting", body: "Open your hub and see what's next." },
      { title: "Quick check-in", body: "A look at today keeps the whole day on track." },
      { title: "Don't let today slip by", body: "Your hub has everything in one place." },
      { title: "One thing at a time", body: "Pick one to-do and get it done." },
      { title: "Ready when you are", body: "Today's list is right where you left it." },
    ] },
    streak: { on: true, messages: [
      { title: "Your {streak}-day streak ends tonight", body: "Open your hub before midnight to keep it." },
      { title: "Keep the streak alive", body: "{streak} days in a row. Make it {next}." },
      { title: "Still time today", body: "A quick visit keeps your {streak}-day streak going." },
    ] },
    comeback: { on: true, messages: [
      { title: "It's been 3 days", body: "Your to-dos are right where you left them." },
      { title: "A week away, {name}", body: "Start fresh: plan just today, nothing else." },
      { title: "We saved your spot", body: "Everything is still in your hub. Pick up where you left off." },
      { title: "Still here when you need us", body: "Your hub is ready whenever you are. This is our last reminder." },
    ] },
    welcome: { on: true, messages: [
      { title: "Tip: plan tomorrow tonight", body: "Add tomorrow's to-dos now and wake up to a plan." },
      { title: "Tip: there's a plugin for that", body: "Budgets, workouts, recipes and more in the Plugin Store. All free." },
      { title: "Tip: share a list", body: "Share a to-do list or calendar with family in two taps." },
    ] },
    weekly: { on: true, messages: [
      { title: "Your week: {days} of 7 days", body: "You showed up {days} days this week. Here's to the next one." },
      { title: "Week done, {name}", body: "{days} days in your hub this week. Plan next week in two minutes." },
    ] },
    widgets: { on: true, messages: [
      { title: "Put your day on your Home Screen", body: "There's a big collection of widgets for tasks, calendar, fitness and more. Touch and hold your Home Screen, tap Edit, then Add Widget." },
    ] },
    parentAddKid: { on: true, messages: [
      { title: "Add your child to Arise Reader", body: "It takes a minute: make their reader account, then see every book and quiz they finish." },
      { title: "Your child's reader is waiting", body: "Add your child in My children and send them their sign-in link." },
      { title: "One step left, {name}", body: "Add your child to Arise Reader to follow their reading and cheer them on." },
    ] },
    parentUpdate: { on: true, messages: [
      { title: "This week's reading", body: "See the books, quizzes and points your child earned this week." },
      { title: "How did the reading go this week?", body: "Open Arise Reader for your child's points and quizzes, and cheer them on." },
    ] },
    kidRead: { on: true, messages: [
      { title: "Time to read, {name}!", body: "Your next book is waiting. Even 10 minutes counts." },
      { title: "Points are waiting", body: "Finish a book, pass its quiz and earn points for games and your avatar." },
      { title: "Ready for a story?", body: "Pick a 5-minute read and take the quiz after." },
      { title: "Keep it going, {name}", body: "Read a little today and watch your points grow." },
    ] },
  },
};

const MAX_MESSAGES = 10;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
/** The admin's settings, made safe: unknown kinds dropped, words cut to size, an empty list put back to the defaults. */
export function cleanAutoConfig(raw: unknown): AutoConfig {
  const r = raw && typeof raw === "object" ? (raw as any) : {};
  const campaigns = {} as AutoConfig["campaigns"];
  for (const c of CAMPAIGNS) {
    const d = DEFAULT_AUTO.campaigns[c.id], x = r.campaigns?.[c.id] ?? {};
    const want = c.steps?.length ?? 0;
    let messages = (Array.isArray(x.messages) ? x.messages : []).map((m: any) => ({ title: text(m?.title, 70), body: text(m?.body, 180) })).filter((m: AutoMsg) => m.title).slice(0, want || MAX_MESSAGES);
    if (!messages.length) messages = d.messages.map((m) => ({ ...m }));
    // A kind with steps has exactly one message per step: missing ones come from the defaults.
    if (want) messages = Array.from({ length: want }, (_, i) => messages[i] ?? d.messages[i]);
    campaigns[c.id] = { on: x.on === undefined ? d.on : x.on === true, messages };
  }
  return { on: r.on === undefined ? DEFAULT_AUTO.on : r.on === true, campaigns };
}

// ---------- days and times ----------
const DAY = 86_400_000;
const idx = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
export const plusDays = (day: string, n: number) => new Date((idx(day) + n) * DAY).toISOString().slice(0, 10);
export const between = (a: string, b: string) => idx(b) - idx(a);
/** 0 Sunday … 6 Saturday. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const fmt = new Map<string, Intl.DateTimeFormat>();
/** The person's own calendar day and minute of the day. */
export function localNow(ms: number, timeZone: string): { day: string; minutes: number } {
  let f = fmt.get(timeZone);
  if (!f) {
    try { f = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
    catch { f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
    fmt.set(timeZone, f);
  }
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
export const QUIET_START = 21 * 60 + 30, QUIET_END = 8 * 60;
export const isQuiet = (minutes: number) => minutes >= QUIET_START || minutes < QUIET_END;
const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "AM" : "PM"}`;
export const clockLabel = clock;

// ---------- one person ----------
export type Person = {
  userId: number;
  name: string;
  /** The person's own days on which they opened the app (YYYY-MM-DD). */
  days: Set<string>;
  /** The first day they used the app (their sign-up day, their time). */
  firstDay: string;
  /** The hour they usually first open the app, 0-23, if known. */
  usualHour: number | null;
  /** They use the iPhone app (it has a Home Screen to put widgets on). */
  iphone?: boolean;
  /** They've had the widgets message: it's sent once ever. */
  toldWidgets?: boolean;
  /** Their account's role ("student", "parent", "teacher"…). */
  role?: string;
  /** For a parent: how many children are on their account. */
  kids?: number;
};
export type State = { activeToday: boolean; lastDay: string | null; daysAway: number; streak: number; weekDays: number };

/** Where a person stands on `today`: their streak runs through today if they came, else through yesterday. */
export function stateOf(p: Pick<Person, "days">, today: string): State {
  const activeToday = p.days.has(today);
  let last: string | null = null;
  for (const d of Array.from(p.days)) if (d <= today && (!last || d > last)) last = d;
  let streak = 0;
  for (let d = activeToday ? today : plusDays(today, -1); p.days.has(d); d = plusDays(d, -1)) streak++;
  let weekDays = 0;
  for (let i = 0; i < 7; i++) if (p.days.has(plusDays(today, -i))) weekDays++;
  return { activeToday, lastDay: last, daysAway: last ? between(last, today) : 0, streak, weekDays };
}

/** When each kind goes out for this person, in minutes after midnight, their time. */
export function sendMinute(id: CampaignId, usualHour: number | null): number {
  if (id === "daily") return Math.max(9, Math.min(20, usualHour === null ? 18 : usualHour + 1)) * 60;
  if (id === "streak") return 20 * 60 + 30;
  if (id === "comeback") return 18 * 60;
  if (id === "welcome") return 11 * 60;
  if (id === "widgets") return 12 * 60;
  if (id === "parentAddKid") return 18 * 60;
  if (id === "parentUpdate" || id === "kidRead") return 16 * 60;
  return 17 * 60;
}

/** Which message a kind uses on a day: the same for everyone that day, so the admin sees exactly what goes out. */
export function pick(config: AutoConfig, id: CampaignId, day: string, step?: number): AutoMsg {
  const list = config.campaigns[id].messages;
  const c = CAMPAIGNS.find((x) => x.id === id)!;
  if (c.steps && step !== undefined) return list[Math.max(0, c.steps.indexOf(step))] ?? list[0];
  return list[((idx(day) % list.length) + list.length) % list.length];
}

export function fill(m: AutoMsg, v: { name?: string; streak?: number; days?: number }): AutoMsg {
  const first = (v.name || "").trim().split(/\s+/)[0] || "";
  const put = (s: string) => s
    .replace(/,? ?\{name\}/g, (hit) => (first ? hit.replace("{name}", first) : ""))
    .replace(/\{streak\}/g, String(v.streak ?? 0)).replace(/\{next\}/g, String((v.streak ?? 0) + 1)).replace(/\{days\}/g, String(v.days ?? 0))
    .replace(/\s+([?.!,])/g, "$1").trim();
  return { title: put(m.title), body: put(m.body) };
}

/** Would this kind go to this person on `day`, given where they stand? (Not the time of day: see dueNow.) */
export function wants(id: CampaignId, p: Person, s: State, day: string): { step?: number } | null {
  // Arise Reader's own kinds: for parents and students only.
  if (id === "parentAddKid") { if (p.role !== "parent" || (p.kids ?? 0) > 0) return null; const n = between(p.firstDay, day); return (CAMPAIGNS.find((c) => c.id === id)!.steps!).includes(n) ? { step: n } : null; }
  if (id === "parentUpdate") return p.role === "parent" && (p.kids ?? 0) > 0 && weekday(day) === 0 ? {} : null;
  if (id === "kidRead") return p.role === "student" && !s.activeToday && !!s.lastDay && s.daysAway >= 1 && s.daysAway <= 7 ? {} : null;
  // The hub's kinds are about to-dos and the hub: students get their own instead.
  if (p.role === "student") return null;
  // About the app, not a nudge to open it: fine on a day they've been here.
  if (id === "widgets") return p.iphone && !p.toldWidgets && between(p.firstDay, day) >= 4 && p.days.size >= 3 && !!s.lastDay && s.daysAway <= 2 ? {} : null;
  if (s.activeToday && id !== "weekly") return null;
  if (id === "daily") return s.lastDay && (s.daysAway === 1 || s.daysAway === 2) ? {} : null;
  if (id === "streak") return s.streak >= 2 && s.daysAway === 1 ? {} : null;
  if (id === "comeback") { const st = CAMPAIGNS[2].steps!; return s.lastDay && st.includes(s.daysAway) ? { step: s.daysAway } : null; }
  if (id === "welcome") { const n = between(p.firstDay, day); return n >= 1 && n <= 3 ? { step: n } : null; }
  return weekday(day) === 0 && s.weekDays >= 1 ? {} : null;
}

const ORDER: CampaignId[] = ["parentAddKid", "comeback", "welcome", "widgets", "weekly", "parentUpdate", "kidRead", "daily", "streak"];
export const MAX_PER_DAY = 2;

/** What to send this person now: kinds whose time has come today (within two hours, outside quiet hours), not sent
 *  yet today, at most two a day in all, and never two at once. */
export function dueNow(config: AutoConfig, p: Person, now: { day: string; minutes: number }, sentToday: CampaignId[]): { id: CampaignId; msg: AutoMsg } | null {
  if (!config.on || isQuiet(now.minutes) || sentToday.length >= MAX_PER_DAY) return null;
  const s = stateOf(p, now.day);
  for (const id of ORDER) {
    if (!config.campaigns[id].on || sentToday.includes(id)) continue;
    // The daily reminder and the welcome tip are one each a day between them; so are the comeback and the daily one.
    if ((id === "daily" && (sentToday.includes("welcome") || sentToday.includes("comeback") || sentToday.includes("widgets"))) || (id === "welcome" && sentToday.includes("daily"))) continue;
    const at = sendMinute(id, p.usualHour);
    if (now.minutes < at || now.minutes >= at + 120) continue;
    const w = wants(id, p, s, now.day);
    if (!w) continue;
    return { id, msg: fill(pick(config, id, now.day, w.step), { name: p.name, streak: s.streak, days: id === "weekly" ? s.weekDays : s.daysAway }) };
  }
  return null;
}

// ---------- the admin's day-by-day plan ----------
export type PlanItem = { id: CampaignId; label: string; when: string; who: string; messages: { step?: string; title: string; body: string }[]; people: number };
export type PlanDay = { day: string; items: PlanItem[] };

/** The next `n` days, kind by kind: the exact words that day and about how many people get it. Counts look ahead as
 *  if nobody opens the app again, which is exact for "Come back" and "New here", and an upper bound for the others. */
export function planDays(config: AutoConfig, people: Person[], today: string, n = 14): PlanDay[] {
  const out: PlanDay[] = [];
  // The widgets message goes to each person once, on the first day it can.
  const told = new Set<number>();
  for (let i = 0; i < n; i++) {
    const day = plusDays(today, i);
    const items: PlanItem[] = [];
    for (const c of CAMPAIGNS) {
      if (!config.on || !config.campaigns[c.id].on) continue;
      if ((c.id === "weekly" || c.id === "parentUpdate") && weekday(day) !== 0) continue;
      let count = 0;
      for (const p of people) {
        const s = stateOf(p, day);
        if (!wants(c.id, p, s, day)) continue;
        if (c.id === "widgets") { if (told.has(p.userId)) continue; told.add(p.userId); }
        count++;
      }
      const messages = c.steps
        ? c.steps.map((st) => ({ step: c.stepLabel!(st), ...pick(config, c.id, day, st) }))
        : [pick(config, c.id, day)];
      items.push({ id: c.id, label: c.label, when: c.when, who: c.who, messages, people: count });
    }
    out.push({ day, items });
  }
  return out;
}
