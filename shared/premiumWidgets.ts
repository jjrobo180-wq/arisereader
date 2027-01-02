// Premium widgets: EVERY premium plugin comes with its own widget (the owner, Dec 30, 2026: "create each widgets for
// every premium plugin & going forward for every new premium plugin"). This is the one place they're defined.
//
//   Adding a premium plugin? Do these two things, or tests/premium-widgets.test.ts fails:
//     1. Add its line to shared/premiumWidgets.json (key = the plugin's id without "life-" or "work-").
//     2. Add its card to CARDS below, made from the person's real data (not needed for kind "launch").
//   That alone gives it: a Home Screen widget on the iPhone (native/widget-extension/DuoPremium.swift; the build makes
//   one per line, .github/scripts/add_widget.rb), a widget on Home in every hub (components/widgets/PremiumFace.tsx),
//   and "Widget included" on its Plugin Store page. If the card needs something only the server knows, add its address
//   to FEEDS. A plugin with a widget of its own in Swift says so with "own" and isn't given a second one.
//
// JSON fields: symbol = an SF Symbol (iOS 17 or older); sizes = s small, m medium, l large, k Lock Screen;
// empty/action = what it says before there's anything to show; private = hidden while the phone is locked.
//
// Everything is worked out here, so the widgets only draw. Pure, so it's tested. Loaded only when a hub needs it
// (lib/premiumWidgets.ts), never at startup.
import catalog from "./premiumWidgets.json";
import { choreDoneOn, choreDueOn, type Family } from "./familyHub";
import { VERSES, WORDS, forDay, weatherCode, type Forecast } from "./lifePlugins";
import { cleanGoalKit, paceOf, progressOf, streaks, doneOn as habitDoneOn, objectivesIn, objectiveScore, quarterOf, shortDay, type GoalItem, type GoalKind } from "./goalKits";
import { cleanCrm, homeKpis, largestOpen, priorities, usdShort } from "./ariseCrm";
import { cleanQuit, quitStats } from "./quitCoach";
import { cleanData as cleanPotty, dayOf as pottyDay, hm as pottyHm, isAccident, isSuccess, KINDS as POTTY_KINDS } from "./pro/potty/model";
import { cleanReadLater, listItems } from "./readLater";
import { STARTER_TIPS, tipOfDay } from "./ariseTips";
import { warEngine } from "./wars";
import type { WarId } from "./warList";
import { dueToday, type StudyData } from "./study";
import { dosesOn } from "./fitMeds";
import { summaryOf } from "./fitCycle";
import { sleepWidget } from "./sleepInsights";
import { cleanKindle, notesFor, KINDLE_LAYOUTS } from "./kindleSettings";
import type { AcctWidget } from "./lifeWidgets";
import type { FitData } from "./fit";

export type PremiumSize = "s" | "m" | "l" | "k";
export type PremiumWidgetDef = {
  key: string; name: string; symbol: string; tint: string; blurb: string; sizes: string; empty: string; action: string;
  /** "launch": one tap to start something; it has nothing to list, so it needs no card. */
  kind?: "launch";
  /** It has its own Swift widget already (DuoLife, DuoFit, Arise Intelligence): kind "Arise.duo.…". */
  own?: string;
  private?: boolean;
};
export const PREMIUM_WIDGETS = catalog as readonly PremiumWidgetDef[];
const BY_KEY = new Map(PREMIUM_WIDGETS.map((w) => [w.key, w]));
/** A plugin's key: the same plugin in LifeHub and WorkHub shares one widget. */
export const premiumKey = (pluginId: string) => pluginId.replace(/^(life|work)-/, "");
export const premiumWidget = (key: string): PremiumWidgetDef | undefined => BY_KEY.get(key);

/** One row of a widget: what it is, a quieter word at the end, and a dot's colour or a tick. */
export type CardRow = { t: string; d?: string; c?: string; done?: boolean };
export type PremiumCard = {
  /** number: a big value (and a ring); list: rows; quote: words to read; week: bars; launch: one button. */
  style: "number" | "list" | "quote" | "week" | "launch";
  /** The big value and the word after it ("12", "days free"). */
  value?: string; unit?: string;
  title?: string; detail?: string;
  /** 0 to 1: a ring. */
  progress?: number;
  rows?: CardRow[];
  bars?: { l: string; v: number; on?: boolean }[];
  /** The button on an empty or launch card. */
  action?: string;
  empty?: boolean;
};

export type PremiumTask = { id: string; title: string; due: string; done: boolean };
export type PremiumInput = {
  hub: "life" | "family" | "work"; today: string; now: number;
  family?: Family | null;
  fit?: FitData | null;
  forecast?: Forecast | null;
  /** The last thing played in Podcasts, Music, Radio, Audiobooks or Study Podster on this device. */
  played?: Record<string, { title: string; sub: string }>;
  /** What the Accountability page last worked out (lib/duoBoard.ts). */
  acct?: AcctWidget | null;
  /** Answers from FEEDS, by plugin key; missing while it's loading or if it failed. */
  feeds: Record<string, any>;
};

// ── What to ask the server for ───────────────────────────────────────────────
const appData = (id: string) => `/api/app-data/${id}`;
/** Each plugin's address, asked only when the plugin is added (lib/premiumWidgets.ts). */
export const FEEDS: Readonly<Record<string, string | ((x: Pick<PremiumInput, "family" | "today" | "hub">) => string)>> = {
  "goals-yearly": appData("goals-yearly"), "goals-savings": appData("goals-savings"), "goals-habits": appData("goals-habits"), "goals-reading": appData("goals-reading"),
  "goals-fitness": appData("goals-fitness"), "goals-okrs": appData("goals-okrs"), "goals-milestones": appData("goals-milestones"), "goals-bucket": appData("goals-bucket"),
  "goals-deadlines": appData("goals-deadlines"), "goals-wheel": appData("goals-wheel"),
  crm: appData("crm"), quit: appData("quit"), "pro-potty": appData("pro-potty"), readlater: appData("readlater"), local: appData("local"), pages: appData("arise-pages"), "plugin-maker": appData("plugin-maker"),
  bible: appData("bible"), study: appData("study"), kindle: appData("kindle"),
  sign: "/api/sign/envelopes", notetaker: "/api/notes", memories: "/api/memories", forms: "/api/hub-forms", bookings: "/api/bookings/me", "family-photos": "/api/family-photos",
  sites: "/api/sites/mine", mail: "/api/mail", quizzes: "/api/quizzes", safety: "/api/family-safety", drop: "/api/lifehub/drop/mine/list", "para-team": "/api/para-teams",
  teamchat: (x) => `/api/team-chat/state?hub=${x.hub}`,
  "office-sheet": "/api/docs?kind=sheet", "office-doc": "/api/docs?kind=doc", "office-slides": "/api/docs?kind=slides", "office-design": "/api/docs?kind=design",
  news: "/api/arise-todo/news?topic=top", trending: "/api/lifehub/trending", wiki: "/api/lifehub/trending", screen: "/api/screen/list?lane=trend",
  history: (x) => `/api/lifehub/history?month=${Number(x.today.slice(5, 7))}&day=${Number(x.today.slice(8, 10))}`,
  sports: (x) => { const teams = x.family?.sports?.teams ?? []; const leagues = Array.from(new Set(teams.map((t) => t.league))).slice(0, 6);
    return leagues.length ? `/api/arise-todo/sports/games?leagues=${leagues.join(",")}&dates=${plus(x.today, -1).replace(/-/g, "")}-${plus(x.today, 7).replace(/-/g, "")}` : ""; },
};
export const feedUrl = (key: string, x: Pick<PremiumInput, "family" | "today" | "hub">): string => { const f = FEEDS[key]; return typeof f === "function" ? f(x) : f ?? ""; };

// ── Small helpers ────────────────────────────────────────────────────────────
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const cut = (s: unknown, n: number) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const at = (d: string) => new Date(`${d}T12:00:00`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (d: string, n: number) => { const x = at(d); x.setDate(x.getDate() + n); return iso(x); };
const days = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 864e5);
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;
const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
/** goalKits' progress is 0 to 1. */
const part = (v: number) => Math.min(1, Math.max(0, Number(v) || 0));
const clock = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t); return m ? `${((Number(m[1]) + 11) % 12) + 1}:${m[2]} ${Number(m[1]) < 12 ? "AM" : "PM"}` : ""; };
/** "Today", "Tomorrow", "Fri", "Jan 14". */
export function when(d: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return "";
  const n = days(today, d.slice(0, 10));
  if (n === 0) return "Today"; if (n === 1) return "Tomorrow"; if (n === -1) return "Yesterday";
  return n > 1 && n < 7 ? at(d.slice(0, 10)).toLocaleDateString("en-US", { weekday: "short" }) : at(d.slice(0, 10)).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
const localDay = (v: unknown) => { const d = new Date(String(v ?? "")); return Number.isNaN(d.getTime()) ? "" : iso(d); };

// ── The goal plugins ─────────────────────────────────────────────────────────
function goalCard(kind: GoalKind, x: PremiumInput): PremiumCard | null {
  const raw = x.feeds[`goals-${kind}`]?.data; if (!raw) return null;
  const d = cleanGoalKit(kind)(raw), T = x.today;
  const live = d.items.filter((g) => g.status === "active");
  const row = (g: GoalItem): CardRow => ({ t: g.title, d: pct(part(progressOf(kind, g, T))) });
  if (kind === "habits") {
    if (!live.length) return null;
    const done = live.filter((g) => habitDoneOn(g, T)).length;
    const best = [...live].map((g) => ({ g, s: streaks(g, T) })).sort((a, b) => b.s.current - a.s.current)[0];
    return { style: "number", value: `${done}/${live.length}`, unit: "today", progress: done / live.length, title: best.s.current > 0 ? `${best.g.title}: ${best.s.current} ${best.s.unit}${best.s.current === 1 ? "" : "s"} in a row` : "Tick one off to start a streak",
      rows: live.map((g) => ({ t: g.title, done: habitDoneOn(g, T) })) };
  }
  if (kind === "reading") {
    const year = T.slice(0, 4), read = d.items.filter((g) => g.shelf === "read" && (g.doneAt || "").startsWith(year)).length, now = d.items.filter((g) => g.shelf === "reading");
    if (!now.length && !read) return null;
    const goal = d.bookGoals[year] || 0;
    return { style: "number", value: String(read), unit: goal ? `of ${goal} books` : read === 1 ? "book this year" : "books this year", ...(goal ? { progress: part(read / goal) } : {}), title: now[0]?.title || "Pick your next book", detail: now[0]?.author || undefined,
      rows: now.map((g) => ({ t: g.title, d: g.pages ? pct(part(progressOf(kind, g, T))) : "" })) };
  }
  if (kind === "okrs") {
    const obj = objectivesIn(d.items, quarterOf(T)).filter((g) => g.status !== "paused"); if (!obj.length) return null;
    const score = obj.map((o) => objectiveScore(d.items, o.id)), avg = score.reduce((a, b) => a + b, 0) / obj.length;
    return { style: "number", value: avg.toFixed(1), unit: `${quarterOf(T).slice(5)} score`, progress: part(avg), title: obj[0].title, rows: obj.map((o, i) => ({ t: o.title, d: score[i].toFixed(1) })) };
  }
  if (kind === "wheel") {
    const last = [...d.ratings].sort((a, b) => b.date.localeCompare(a.date))[0], s = last ? Object.entries(last.scores) : []; if (!s.length) return null;
    const avg = s.reduce((a, [, v]) => a + v, 0) / s.length, low = [...s].sort((a, b) => a[1] - b[1])[0];
    return { style: "week", value: avg.toFixed(1), unit: "out of 10", title: `${cap(low[0])} could use some love`, bars: s.slice(0, 8).map(([l, v]) => ({ l: cap(l).slice(0, 3), v: part(v / 10), on: l === low[0] })), rows: s.map(([l, v]) => ({ t: cap(l), d: String(v) })) };
  }
  if (kind === "bucket") {
    const done = d.items.filter((g) => g.status === "done").length; if (!d.items.length) return null;
    const pick = live.length ? live[days("2026-01-01", T) % live.length + (days("2026-01-01", T) < 0 ? live.length : 0)] ?? live[0] : null;
    return { style: "number", value: `${done}/${d.items.length}`, unit: "done", progress: done / d.items.length, title: pick?.title || "Every one of them, done", detail: pick?.place || undefined, rows: live.map((g) => ({ t: g.title, d: g.place })) };
  }
  if (kind === "deadlines") {
    const due = live.filter((g) => g.due).sort((a, b) => a.due.localeCompare(b.due)), n = due[0]; if (!n) return null;
    const left = days(T, n.due);
    return { style: "number", value: String(Math.abs(left)), unit: left < 0 ? (left === -1 ? "day late" : "days late") : left === 1 ? "day left" : "days left", title: n.title, detail: shortDay(n.due), rows: due.map((g) => ({ t: g.title, d: when(g.due, T), ...(g.due < T ? { c: "#dc2626" } : {}) })) };
  }
  if (!live.length) return null;
  const by = [...live].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.due || "9").localeCompare(b.due || "9")), g = by[0];
  if (kind === "milestones") {
    const next = g.steps.find((s) => !s.done);
    return { style: "number", value: `${g.steps.filter((s) => s.done).length}/${g.steps.length}`, unit: "steps", progress: part(progressOf(kind, g, T)), title: next?.title || g.title, detail: next?.due ? when(next.due, T) : g.title, rows: g.steps.filter((s) => !s.done).map((s) => ({ t: s.title, d: s.due ? when(s.due, T) : "" })) };
  }
  const p = part(progressOf(kind, g, T)), pace = paceOf(kind, g, T).status;
  return { style: "number", value: pct(p), progress: p, title: g.title, detail: pace === "behind" ? "A little behind" : pace === "ahead" ? "Ahead of pace" : pace === "on-track" ? "On track" : g.due ? `Due ${when(g.due, T)}` : undefined, rows: by.map(row) };
}
const cap = (s: string) => { const t = s.replace(/[-_]/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };

/** Docs, Sheets, Slides and Designs: the latest files. */
const files = (key: string, one: string) => (x: PremiumInput): PremiumCard | null => {
  const l = arr(x.feeds[key]?.docs).filter((d) => !d?.trashedAt).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? one : `${one}s`, rows: l.map((d) => ({ t: d.name || "Untitled", d: when(localDay(d.updatedAt), x.today) })) } : null;
};
/** Podcasts, Audiobooks, Music, Radio, Study Podster: what was played last here. */
const played = (key: string) => (x: PremiumInput): PremiumCard | null => { const p = x.played?.[key]; return p?.title ? { style: "launch", title: p.title, detail: p.sub || "Pick up where you left off", action: "Keep listening" } : null; };

// ── One card per plugin ──────────────────────────────────────────────────────
/** What each widget shows, or null when there's nothing yet (it then says how to start: premiumCard). */
/** Widgets that aren't a plugin's: built into LifeHub and FamilyHub, so they're there for everyone (the Shopping list,
 *  the owner, Jan 1, 2027: "Yes create widget for iPhone Home Screen"; shared/shoppingTasks.ts). */
export const BUILT_IN_WIDGETS: readonly string[] = ["shopping"];

export const CARDS: Readonly<Record<string, (x: PremiumInput) => PremiumCard | null>> = {
  shopping: (x) => {
    const g = arr(x.family?.groceries).filter((i) => i && !i.checked && i.name); if (!g.length) return null;
    return { style: "list", value: String(g.length), unit: "to buy", title: cut(g[0].name, 40), detail: g.length > 1 ? `and ${many(g.length - 1, "more thing", "more things")}` : undefined, rows: g.map((i) => ({ t: cut(i.name, 40), d: cut(i.qty, 12) })) };
  },
  ...Object.fromEntries((["yearly", "savings", "habits", "reading", "fitness", "okrs", "milestones", "bucket", "deadlines", "wheel"] as GoalKind[]).map((k) => [`goals-${k}`, (x: PremiumInput) => goalCard(k, x)])),
  sign: (x) => {
    const f = x.feeds.sign; if (!f) return null;
    const mine = arr(f.inbox).filter((e) => e?.yourTurn), out = arr(f.envelopes).filter((e) => e?.status === "sent");
    if (!mine.length && !out.length) return null;
    return { style: "number", value: String(mine.length || out.length), unit: mine.length ? "to sign" : "waiting on others", title: (mine[0] || out[0]).title || "Document", detail: mine[0]?.sender ? `From ${mine[0].sender}` : undefined,
      rows: [...mine.map((e) => ({ t: e.title || "Document", d: "Your turn", c: "#dc2626" })), ...out.map((e) => ({ t: e.title || "Document", d: "Sent" }))] };
  },
  notetaker: (x) => {
    const l = arr(x.feeds.notetaker?.notes).filter((n) => n?.source !== "memo").sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); if (!l.length) return null;
    const todo = Number(l[0].actions) || 0;
    return { style: "list", value: String(l.length), unit: l.length === 1 ? "note" : "notes", title: l[0].title, detail: todo ? many(todo, "action item") : cut(l[0].gist, 90) || undefined, rows: l.map((n) => ({ t: n.title || "Note", d: when(localDay(n.createdAt), x.today) })) };
  },
  memories: (x) => {
    const p = arr(x.feeds.memories?.vault?.photos), albums = arr(x.feeds.memories?.vault?.albums); if (!p.length) return null;
    const md = x.today.slice(5), past = p.filter((m) => String(m.takenAt).slice(5) === md && String(m.takenAt).slice(0, 4) < x.today.slice(0, 4)).sort((a, b) => String(b.takenAt).localeCompare(String(a.takenAt)));
    if (past.length) { const y = Number(x.today.slice(0, 4)) - Number(String(past[0].takenAt).slice(0, 4)); return { style: "number", value: String(y), unit: y === 1 ? "year ago today" : "years ago today", title: cut(past[0].caption, 80) || many(past.length, "photo"), detail: past[0].place || undefined, rows: albums.map((a) => ({ t: a.name })) }; }
    return { style: "number", value: p.length.toLocaleString("en-US"), unit: p.length === 1 ? "photo" : "photos", title: albums.length ? many(albums.length, "album") : "All in one private place", rows: albums.map((a) => ({ t: a.name, d: String(p.filter((m) => arr(m.albumIds).includes(a.id)).length) })) };
  },
  forms: (x) => {
    const l = arr(x.feeds.forms?.forms); if (!l.length) return null;
    const fresh = (f: any) => arr(f.responses).filter((r) => r?.status === "new").length, n = l.reduce((a, f) => a + fresh(f), 0), all = l.reduce((a, f) => a + arr(f.responses).length, 0);
    const top = [...l].sort((a, b) => fresh(b) - fresh(a));
    return { style: "number", value: String(n), unit: n === 1 ? "new answer" : "new answers", title: n ? top[0].title : `${many(all, "answer")} in all`, rows: top.map((f) => ({ t: f.title || "Form", d: fresh(f) ? `${fresh(f)} new` : String(arr(f.responses).length) })) };
  },
  // Kindle Fridge Screen: the notes showing on the Kindle now, or its layout when there are none.
  kindle: (x) => {
    const raw = x.feeds.kindle?.data; if (!raw) return null;
    const k = cleanKindle(raw), n = notesFor(k, x.hub, x.today);
    if (!n.length) return { style: "number", value: KINDLE_LAYOUTS.find((l) => l.id === k.layout)?.name ?? "Widgets", unit: "layout", title: "No notes on the Kindle", detail: "Leave one from here" };
    return { style: "list", value: String(n.length), unit: n.length === 1 ? "note on the Kindle" : "notes on the Kindle", title: n[0].text, detail: n[0].by || undefined, rows: n.map((m) => ({ t: m.text, d: m.pinned ? "Pinned" : m.by })) };
  },
  readlater: (x) => {
    const raw = x.feeds.readlater?.data; if (!raw) return null;
    const l = listItems(cleanReadLater(raw).items, "unread"); if (!l.length) return null;
    return { style: "list", value: String(l.length), unit: "to read", title: l[0].title, detail: [l[0].site, `${l[0].minutes} min`].filter(Boolean).join(" · "), rows: l.map((i) => ({ t: i.title, d: `${i.minutes} min` })) };
  },
  bookings: (x) => {
    const l = arr(x.feeds.bookings?.bookings).filter((b) => b?.status === "confirmed" && Number(b.at) > x.now).sort((a, b) => a.at - b.at); if (!l.length) return null;
    const n = l[0];
    return { style: "list", value: clock(n.start), unit: when(n.date, x.today), title: n.name, detail: `${n.typeName} · ${n.minutes} min`, rows: l.map((b) => ({ t: b.name, d: `${when(b.date, x.today)} ${clock(b.start)}` })) };
  },
  crm: (x) => {
    const raw = x.feeds.crm?.data; if (!raw) return null;
    const d = cleanCrm(raw); if (!d.deals.length) return null;
    const open = largestOpen(d, 9999), sum = open.reduce((a, b) => a + b.value, 0), won = homeKpis(d, x.today).find((k) => k.id === "won"), todo = priorities(d, x.today).list.filter((t) => !t.done);
    return { style: "number", value: usdShort(sum), unit: "open", title: todo[0]?.text || many(open.length, "open deal"), detail: won ? `${won.value} ${won.label.toLowerCase()}` : undefined, rows: todo.length ? todo.map((t) => ({ t: t.text, d: t.due ? when(t.due, x.today) : "", ...(t.due && t.due < x.today ? { c: "#dc2626" } : {}) })) : open.map((o) => ({ t: o.title, d: usdShort(o.value) })) };
  },
  "pro-potty": (x) => {
    // Potty Training (premium, the owner, Jan 2, 2027): the child picked in the plugin, today's wins and accidents,
    // the reminder timer's next try, and today's trips.
    const raw = x.feeds["pro-potty"]?.data; if (!raw) return null;
    const d = cleanPotty(raw), kid = d.kids.find((k) => k.id === d.cur) ?? d.kids[0]; if (!kid) return null;
    const name = cut(kid.name, 20) || "Your child";
    const trips = d.logs.filter((e) => e.kid === kid.id && (isSuccess(e.kind) || isAccident(e.kind) || e.kind === "try")).sort((a, b) => b.at - a.at);
    const today = trips.filter((e) => pottyDay(e.at) === x.today);
    const wins = today.filter((e) => isSuccess(e.kind)).length, oops = today.filter((e) => isAccident(e.kind)).length;
    const next = d.timer && d.timer.kid === kid.id && d.timer.endAt > x.now ? clock(pottyHm(d.timer.endAt)) : "";
    const last = trips[0];
    const title = next ? `Next try ${next}` : last ? `Last: ${POTTY_KINDS[last.kind].short} ${when(pottyDay(last.at), x.today).toLowerCase()} ${clock(pottyHm(last.at))}` : `${name}'s first potty day`;
    const stickers = d.stickers.filter((s) => s.kid === kid.id).length, goal = kid.goal > 0 ? kid.goal : 0;
    return { style: "number", value: String(wins), unit: wins === 1 ? "potty win today" : "potty wins today", title, detail: `${name} · ${many(oops, "accident")} today`,
      ...(goal ? { progress: part((stickers % goal) / goal) } : {}),
      rows: today.slice(0, 6).map((e) => ({ t: POTTY_KINDS[e.kind].short, d: clock(pottyHm(e.at)), c: POTTY_KINDS[e.kind].color, done: isSuccess(e.kind) })) };
  },
  quit: (x) => {
    const raw = x.feeds.quit?.data, d = raw ? cleanQuit(raw) : null; if (!d?.setup) return null;
    const s = quitStats(d, x.now); if (s.upcoming) return { style: "launch", title: "Your quit day is coming", detail: "Open for today's step", action: "Open my plan" };
    return { style: "number", value: String(s.days), unit: s.days === 1 ? "day free" : "days free", title: `${usd(s.saved)} saved`, detail: `${many(s.resisted, "craving")} beaten`, rows: [{ t: "Saved", d: usd(s.saved) }, { t: "Not smoked or used", d: Math.round(s.avoided).toLocaleString("en-US") }, { t: "Cravings beaten", d: String(s.resisted) }] };
  },
  "family-photos": (x) => {
    const p = arr(x.feeds["family-photos"]?.feed?.posts); if (!p.length) return null;
    const who = (q: any) => q?.byName || q?.by?.name || q?.author?.name || q?.name || "Family", said = (q: any) => cut(q?.text ?? q?.caption, 80) || "New photos";
    return { style: "list", title: said(p[0]), detail: `${who(p[0])} · ${when(localDay(p[0].at ?? p[0].createdAt), x.today)}`, rows: p.map((q) => ({ t: said(q), d: who(q) })) };
  },
  local: (x) => {
    const d = x.feeds.local?.data; if (!d) return null;
    const trip = arr(d.trips).filter((t) => t?.end >= x.today).sort((a, b) => String(a.start).localeCompare(String(b.start)))[0], saved = arr(d.saved);
    if (trip) { const n = days(x.today, trip.start); return { style: "number", value: n > 0 ? String(n) : "Now", unit: n > 0 ? (n === 1 ? "day to go" : "days to go") : "", title: trip.name, detail: many(arr(trip.stops).length, "stop"), rows: arr(trip.stops).filter((s) => s.day >= x.today).map((s) => ({ t: s.name, d: [when(s.day, x.today), clock(s.time || "")].filter(Boolean).join(" ") })) }; }
    return saved.length ? { style: "list", value: String(saved.length), unit: saved.length === 1 ? "saved place" : "saved places", rows: saved.map((s) => ({ t: s.name, d: s.kind || "" })) } : null;
  },
  sites: (x) => {
    const f = x.feeds.sites; if (!f?.site?.slug) return null; const n = Number(f.waiting) || 0;
    return { style: "number", value: String(n), unit: n === 1 ? "new message" : "new messages", title: f.site.name || "Your website", detail: String(f.url || "").replace(/^https?:\/\//, "") };
  },
  reader: (x) => { const l = arr(x.feeds.reader?.students ?? x.feeds.reader); return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? "reader" : "readers", rows: l.map((s) => ({ t: s.displayName || s.username || "Reader", d: Number(s.points ?? s.totalPoints) ? `${Number(s.points ?? s.totalPoints).toLocaleString("en-US")} pts` : "" })) } : null; },
  pages: (x) => { const l = arr(x.feeds.pages?.data?.plugins); return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? "page" : "pages", rows: [...l].reverse().map((p) => ({ t: p.name || "Untitled" })) } : null; },
  "plugin-maker": (x) => { const l = arr(x.feeds["plugin-maker"]?.data?.plugins); return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? "plugin made" : "plugins made", rows: [...l].reverse().map((p) => ({ t: p.name || "Untitled" })) } : null; },
  mail: (x) => {
    const f = x.feeds.mail; if (!f?.address) return null;
    const l = arr(f.list).filter((m) => m?.folder === "inbox").sort((a, b) => String(b.at).localeCompare(String(a.at))), n = l.filter((m) => !m.read).length;
    return { style: "list", value: String(n), unit: "unread", title: l[0] ? l[0].from?.name || l[0].from?.address : "All caught up", detail: l[0] ? cut(l[0].subject, 90) || "(no subject)" : undefined, rows: l.map((m) => ({ t: `${m.from?.name || m.from?.address || "Someone"}: ${m.subject || "(no subject)"}`, d: when(localDay(m.at), x.today), ...(m.read ? {} : { c: "#2f6fde" }) })) };
  },
  "office-sheet": files("office-sheet", "sheet"), "office-doc": files("office-doc", "doc"), "office-slides": files("office-slides", "deck"), "office-design": files("office-design", "design"),
  podster: (x) => { const s = arr(x.family?.earshot?.saved), p = played("podster")(x); return s.length ? { style: "list", value: String(s.length), unit: s.length === 1 ? "saved episode" : "saved episodes", title: s[0].title, detail: s[0].show, rows: s.map((e) => ({ t: e.title, d: e.show })) } : p; },
  audiobooks: played("audiobooks"), music: played("music"), radio: played("radio"), studypod: played("studypod"),
  moneyhub: (x) => {
    const f = x.family; if (!f) return null;
    const m = x.today.slice(0, 7), limit = f.budget.reduce((a, b) => a + (b.limit || 0), 0), spent = f.expenses.filter((e) => e.date.startsWith(m)).reduce((a, e) => a + e.amount, 0);
    const day = Number(x.today.slice(8, 10)), bills = f.bills.filter((b) => !b.paid.includes(m)).sort((a, b) => a.dueDay - b.dueDay), nb = bills[0];
    if (!limit && !bills.length) return null;
    const due = nb ? `${nb.name} ${usd(nb.amount)}, ${nb.dueDay < day ? "late" : nb.dueDay === day ? "due today" : `due ${when(`${m}-${String(Math.min(28, nb.dueDay)).padStart(2, "0")}`, x.today)}`}` : "Every bill is paid";
    const rows = bills.map((b) => ({ t: b.name, d: usd(b.amount), ...(b.dueDay < day ? { c: "#dc2626" } : {}) }));
    return limit ? { style: "number", value: usd(limit - spent), unit: limit >= spent ? "left this month" : "over this month", progress: part(spent / limit), title: due, rows } : { style: "number", value: String(bills.length), unit: bills.length === 1 ? "bill to pay" : "bills to pay", title: due, rows };
  },
  drive: (x) => { const l = arr(x.family?.drive).sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt))); return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? "file" : "files", rows: l.map((d) => ({ t: d.name, d: when(localDay(d.uploadedAt), x.today) })) } : null; },
  drop: (x) => { const l = arr(x.feeds.drop?.drops); return l.length ? { style: "list", value: l[0].code, unit: "code", title: l[0].name, detail: "Waiting to be picked up", rows: l.map((d) => ({ t: d.name, d: d.code })) } : null; },
  chores: (x) => {
    const f = x.family; if (!f?.chores.length) return null;
    const due = f.chores.filter((c) => choreDueOn(c, x.today, f.choreDone)), done = due.filter((c) => choreDoneOn(f, c.id, x.today)); if (!due.length) return { style: "number", value: "0", unit: "today", title: "No chores today" };
    return { style: "number", value: `${done.length}/${due.length}`, unit: "done", progress: done.length / due.length, title: done.length === due.length ? "All done" : due.find((c) => !done.includes(c))!.title, rows: due.map((c) => ({ t: c.title, done: done.includes(c) })) };
  },
  "work-notes": (x) => { const l = arr(x.family?.notesApps?.["life-work-notes"]).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))); return l.length ? { style: "list", title: l[0].title || cut(l[0].body, 60) || "Note", detail: cut(l[0].body, 90) || undefined, rows: l.map((n) => ({ t: n.title || cut(n.body, 50) || "Note", d: when(localDay(n.updatedAt), x.today) })) } : null; },
  news: (x) => { const l = arr(x.feeds.news?.items); return l.length ? { style: "list", title: l[0].title, detail: l[0].source, rows: l.map((n) => ({ t: n.title, d: n.source })) } : null; },
  bible: (x) => {
    const v = forDay(VERSES, x.today), run = arr(x.feeds.bible?.data?.plans)[0];
    return { style: "quote", title: v.text, detail: v.reference, ...(run ? { value: `Day ${(Number(run.done) || 0) + 1}`, unit: "of your plan" } : {}) };
  },
  history: (x) => { const f = x.feeds.history, l = arr(f?.selected).length ? arr(f.selected) : arr(f?.events); return l.length ? { style: "list", value: String(l[0].year), title: l[0].text, rows: l.map((e) => ({ t: e.text, d: String(e.year) })) } : null; },
  trending: (x) => { const l = arr(x.feeds.trending?.searches); return l.length ? { style: "list", value: "1", unit: "right now", title: l[0].title, detail: l[0].traffic ? `${l[0].traffic} searches` : l[0].news?.[0]?.title, rows: l.map((s) => ({ t: s.title, d: s.traffic })) } : null; },
  wiki: (x) => { const l = arr(x.feeds.wiki?.mostRead); return l.length ? { style: "list", title: l[0].title, detail: cut(l[0].extract, 110), rows: l.map((a) => ({ t: a.title, d: Number(a.views) ? `${Math.round(a.views / 1000)}k` : "" })) } : null; },
  assistant: () => ({ style: "launch", title: "Ask Ari anything", action: "Ask" }),
  "fit-water": (x) => {
    const d = x.fit; if (!d) return null; const oz = d.profile.units === "lb", u = oz ? 29.5735 : 1, ml = d.water[x.today] ?? 0, goal = d.profile.waterGoalMl, left = Math.max(0, goal - ml);
    return { style: "number", value: String(Math.round(ml / u)), unit: oz ? "oz" : "ml", progress: part(ml / goal), title: left ? `${Math.round(left / u)} ${oz ? "oz" : "ml"} to go` : "Goal reached",
      bars: Array.from({ length: 7 }, (_, i) => { const k = plus(x.today, i - 6); return { l: at(k).toLocaleDateString("en-US", { weekday: "narrow" }), v: part((d.water[k] ?? 0) / goal), on: i === 6 }; }) };
  },
  "fit-sleep": (x) => {
    if (!x.fit?.sleep?.nights?.length) return null;
    const w = sleepWidget(x.fit.sleep, new Date(x.now)), l = ["S", "M", "T", "W", "T", "F", "S"], dow = at(x.today).getDay();
    return { style: "week", ...(w.score ? { value: String(w.score), unit: w.label } : { value: "—", unit: "Not logged" }), title: w.hours ? `${w.hours} asleep` : "Log last night", detail: w.bedtime ? `Bed at ${w.bedtime} tonight` : w.tip,
      bars: w.week.map((h, i) => ({ l: l[(dow + 1 + i) % 7], v: part(h / 10), on: i === 6 })) };
  },
  "fit-meds": (x) => {
    const l = dosesOn(x.fit?.meds, x.today); if (!l.length) return x.fit?.meds?.list?.length ? { style: "number", value: "0", unit: "due today", title: "Nothing to take today" } : null;
    const left = l.filter((d) => !d.status), done = l.length - left.length;
    return { style: "number", value: `${done}/${l.length}`, unit: "taken", progress: done / l.length, title: left[0] ? `${left[0].med.name} at ${clock(left[0].time)}` : "All taken today", detail: left[0]?.med.dose || undefined, rows: l.map((d) => ({ t: d.med.name, d: clock(d.time), done: !!d.status })) };
  },
  "fit-period": (x) => {
    const s = summaryOf(x.fit?.cycle, x.today); if (!s.dayOfCycle) return null;
    return { style: "number", value: `Day ${s.dayOfCycle}`, unit: "", progress: part(s.dayOfCycle / Math.max(1, s.cycleLength)), title: s.onPeriod ? "Period" : s.late > 0 ? `${many(s.late, "day")} late` : s.daysUntil != null ? `Next in ${many(s.daysUntil, "day")}` : "Tracking", detail: s.nextStart ? `Around ${when(s.nextStart, x.today)}` : undefined };
  },
  "arise-tips": (x) => { const t = tipOfDay(STARTER_TIPS, x.today); return t ? { style: "quote", title: t.title, detail: t.body } : null; },
  dictionary: (x) => { const w = forDay(WORDS, x.today); return { style: "quote", value: w.word, unit: w.type, title: w.definition, detail: w.example }; },
  screen: (x) => { const l = arr(x.feeds.screen?.items); return l.length ? { style: "list", title: l[0].title, detail: [l[0].year, l[0].kind === "tv" ? "Show" : "Movie"].filter(Boolean).join(" · "), rows: l.map((s) => ({ t: s.title, d: s.year || "" })) } : null; },
  quizzes: (x) => { const l = arr(x.feeds.quizzes?.quizzes); return l.length ? { style: "list", value: String(l.reduce((a, q) => a + (Number(q.taken) || 0), 0)), unit: "taken", title: l[0].title, rows: l.map((q) => ({ t: q.title || "Quiz", d: `${Number(q.taken) || 0} taken` })) } : null; },
  teamchat: (x) => {
    const s = x.feeds.teamchat?.summaries; if (!s || typeof s !== "object") return null; const muted = new Set(arr(x.feeds.teamchat?.muted));
    const l = Object.entries(s as Record<string, any>).filter(([, v]) => v?.last?.at).sort((a, b) => String(b[1].last.at).localeCompare(String(a[1].last.at))); if (!l.length) return null;
    const n = l.reduce((a, [k, v]) => a + (muted.has(k) ? 0 : Math.max(0, Number(v.unread) || 0)), 0), top = l[0][1].last;
    return { style: "list", value: String(n), unit: "unread", title: top.name, detail: cut(top.text, 90), rows: l.map(([, v]) => ({ t: `${v.last.name}: ${v.last.text}`, d: when(localDay(v.last.at), x.today), ...(v.unread ? { c: "#6e5ae0" } : {}) })) };
  },
  // The History plugins (shared/warList.ts): what happened on today's date in every year of the war.
  wartime: (x) => warCard("ww2", x.today),
  ww1: (x) => warCard("ww1", x.today),
  civilwar: (x) => warCard("civilwar", x.today),
  koreanwar: (x) => warCard("koreanwar", x.today),
  vietnamwar: (x) => warCard("vietnamwar", x.today),
  sports: (x) => {
    const teams = arr(x.family?.sports?.teams), g = arr(x.feeds.sports?.games).filter((m) => teams.some((t) => t.league === m.league && (t.id === m.home?.id || t.id === m.away?.id))); if (!g.length) return null;
    const live = g.find((m) => m.state === "in"), next = g.filter((m) => m.state === "pre").sort((a, b) => a.start.localeCompare(b.start)), last = g.filter((m) => m.state === "post").sort((a, b) => b.start.localeCompare(a.start));
    const vs = (m: any) => `${m.away.abbr} at ${m.home.abbr}`, score = (m: any) => `${m.away.abbr} ${m.away.score}, ${m.home.abbr} ${m.home.score}`, tip = (m: any) => new Date(m.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const top = live ?? next[0] ?? last[0];
    return { style: "list", value: live ? "Live" : top === last[0] ? "Final" : when(localDay(top.start), x.today), unit: live ? live.status : top === next[0] ? tip(top) : "", title: top.state === "pre" ? vs(top) : score(top), detail: top.tv || top.venue || undefined,
      rows: [...(live ? [live] : []), ...next, ...last].map((m) => ({ t: m.state === "pre" ? vs(m) : score(m), d: m.state === "in" ? "Live" : m.state === "post" ? "Final" : when(localDay(m.start), x.today), ...(m.state === "in" ? { c: "#dc2626" } : {}) })) };
  },
  study: (x) => {
    const d = x.feeds.study?.data as StudyData | undefined; if (!arr(d?.sets).length) return null;
    const due = dueToday({ sets: d!.sets, todos: arr(d!.todos), done: d!.done ?? {} }, x.today), left = due.filter((i) => !i.done), test = d!.sets.filter((s) => s.testDate >= x.today && s.testDate).sort((a, b) => a.testDate.localeCompare(b.testDate))[0];
    return { style: "number", value: String(left.length), unit: "to study", title: left[0]?.title || "Done for today", detail: test ? `${test.name} test ${when(test.testDate, x.today).toLowerCase()}` : undefined, rows: due.map((i) => ({ t: i.title, d: i.meta, done: i.done })) };
  },
  safety: (x) => {
    const l = arr(x.feeds.safety?.members).filter((m) => m?.sharing && !m.me); if (!l.length) return null; const places = new Map(arr(x.feeds.safety?.places).map((p) => [p.id, p.name]));
    const where = (m: any) => m.sos ? "Needs help" : m.driving ? "Driving" : m.inside?.length ? `At ${places.get(m.inside[0]) || "a saved place"}` : m.fix ? "Out" : "No location yet";
    const inn = l.filter((m) => m.inside?.length).length;
    return { style: "list", value: `${inn}/${l.length}`, unit: "at a saved place", title: l[0].name, detail: where(l[0]), rows: l.map((m) => ({ t: m.name, d: where(m), c: m.sos ? "#dc2626" : m.inside?.length ? "#16a34a" : "#f59e0b" })) };
  },
  recipes: (x) => {
    const f = x.family; if (!f) return null; const name = (m: any) => f.recipes.find((r) => r.id === m.recipeId)?.title || m.text;
    const ahead = f.meals.filter((m) => m.slot === "dinner" && m.date >= x.today && name(m)).sort((a, b) => a.date.localeCompare(b.date));
    if (ahead.length) { const r = f.recipes.find((q) => q.id === ahead[0].recipeId); return { style: "list", value: when(ahead[0].date, x.today), unit: "dinner", title: name(ahead[0]), detail: r?.minutes ? `${r.minutes} min` : undefined, rows: ahead.map((m) => ({ t: name(m), d: when(m.date, x.today) })) }; }
    return f.recipes.length ? { style: "list", value: String(f.recipes.length), unit: f.recipes.length === 1 ? "recipe" : "recipes", rows: f.recipes.map((r) => ({ t: r.title, d: r.minutes ? `${r.minutes} min` : "" })) } : null;
  },
  weather: (x) => {
    const w = x.forecast; if (!w?.days?.length) return null; const now = weatherCode(w.current.code), d = w.days[0];
    return { style: "number", value: `${Math.round(w.current.temp)}°`, unit: now.text, title: `High ${Math.round(d.high)}°, low ${Math.round(d.low)}°`, detail: w.place.split(",")[0], rows: w.days.slice(1).map((q) => ({ t: at(q.date).toLocaleDateString("en-US", { weekday: "long" }), d: `${Math.round(q.high)}° / ${Math.round(q.low)}°` })) };
  },
  accountability: (x) => {
    const a = x.acct; if (!a || (!a.due && !a.partner && !a.goals.length)) return null;
    return { style: "number", value: `${a.done}/${a.due}`, unit: "today", ...(a.due ? { progress: a.done / a.due } : {}), title: a.next[0]?.title || "All caught up", detail: a.partner ? `${a.partner.name}: ${a.partner.done} of ${a.partner.due}` : undefined,
      rows: [...a.next.map((n) => ({ t: n.title, d: n.late ? "Late" : n.by, ...(n.late ? { c: "#dc2626" } : {}) })), ...a.goals.map((g) => ({ t: g.title, d: `${g.pct}%` }))] };
  },
  "para-team": (x) => { const l = arr(x.feeds["para-team"]); return l.length ? { style: "list", value: String(l.length), unit: l.length === 1 ? "team" : "teams", rows: l.map((t) => ({ t: t.name, d: many(Number(t.members) || 0, "member") })) } : null; },
};

/** A History plugin's card: today's date in every year of the war (family-friendly), the first with a story on top. */
function warCard(war: WarId, today: string): PremiumCard | null {
  const s = warEngine(war).sameDay(today, "family").filter((y) => y.events.length);
  return s.length ? { style: "list", value: String(s[0].year), title: s[0].events[0].t, detail: s[0].events[0].b, rows: s.flatMap((y) => y.events.map((e) => ({ t: e.t, d: String(y.year) }))) } : null;
}

/** Text and numbers the widgets have room for. */
function clean(c: PremiumCard): PremiumCard {
  const o: PremiumCard = { style: c.style };
  if (c.value) o.value = cut(c.value, 16); if (c.unit) o.unit = cut(c.unit, 24);
  if (c.title) o.title = cut(c.title, c.style === "quote" ? 220 : 120); if (c.detail) o.detail = cut(c.detail, c.style === "quote" ? 180 : 120);
  if (Number.isFinite(c.progress)) o.progress = Math.round(part(c.progress!) * 1000) / 1000;
  if (c.rows?.length) o.rows = c.rows.filter((r) => r.t).slice(0, 8).map((r) => ({ t: cut(r.t, 90), ...(r.d ? { d: cut(r.d, 22) } : {}), ...(/^#[0-9a-f]{6}$/i.test(r.c ?? "") ? { c: r.c } : {}), ...(typeof r.done === "boolean" ? { done: r.done } : {}) }));
  if (c.bars?.length) o.bars = c.bars.slice(0, 8).map((b) => ({ l: cut(b.l, 3), v: Math.round(part(b.v) * 100) / 100, ...(b.on ? { on: true } : {}) }));
  if (c.action) o.action = cut(c.action, 22); if (c.empty) o.empty = true;
  return o;
}
/** What a plugin's widget shows now. With nothing to show yet, it says how to start; one bad answer never breaks the rest. */
export function premiumCard(key: string, x: PremiumInput): PremiumCard {
  const def = premiumWidget(key);
  let c: PremiumCard | null = null;
  try { c = CARDS[key]?.(x) ?? null; } catch { c = null; }
  return clean(c ?? { style: "launch", title: def?.empty || "Open to get started", action: def?.action || "Open", empty: def?.kind !== "launch" });
}

/** Cards that change by the day and need no internet: the next week's are sent ahead, so the widget is right each
 *  morning even if the app isn't opened. */
export const DAILY_KEYS = ["bible", "dictionary", "arise-tips", "wartime", "ww1", "civilwar", "koreanwar", "vietnamwar"] as const;
export type PremiumSlot = { id: string; title: string; value: string; premium: PremiumCard & { days?: Record<string, PremiumCard> } };
export function premiumSlot(key: string, x: PremiumInput): PremiumSlot {
  const def = premiumWidget(key), card = premiumCard(key, x);
  const days = (DAILY_KEYS as readonly string[]).includes(key) ? Object.fromEntries(Array.from({ length: 7 }, (_, i) => { const d = plus(x.today, i); return [d, premiumCard(key, { ...x, today: d })]; })) : null;
  return { id: `duo.p.${key}`, title: def?.name ?? "", value: card.value ?? "", premium: days ? { ...card, days } : card };
}

