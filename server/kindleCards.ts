// The Kindle Fridge Screen's extra boxes and pages (the owner, Jan 2, 2027: "do all ... all 25 features and build it
// into the plugin so users can easily toggle on and off as well as add more layouts and customization"). Each box is
// switched on in the phone plugin (shared/kindleSettings.ts) and made here as plain HTML for the Kindle's old browser,
// with the same rules as server/kindle.ts: no flexbox, grid, calc(), vw/vh, CSS variables or rem; tables for columns.
//
// Where things come from: the hub (bills, stars, polls, trip, goals, meals, pinned notes, habits and routines, chores,
// recipes, the family's message board), Health & Fitness (water), the web through the server's own caches (weather,
// today in history, headlines), Read Later and Family Photos; the Wi-Fi card, emergency info, pickup days and timers are
// typed in the plugin. WorkHub's Kindle never gets any of these (it shows to-dos and the calendar only).
import QRCode from "qrcode";
import { choreDoneOn, choreDueOn, choreOwner, cleanFamily, bulletinsUp, type Family } from "../shared/familyHub";
import { weatherCode, type Forecast, type HistoryEvent } from "../shared/lifePlugins";
import { quoteOfDay, byLine } from "../shared/legends";
import { cardOf, nextPickup, timersNow, trashWords, wifiCode, type KindleCard, type KindleSettings } from "../shared/kindleSettings";
import { tvSummary } from "./tvLink";
import { KINDLE_POTTY_KINDS, KINDLE_POTTY_WORDS, offsetFrom, pottyOnKindle } from "../shared/pro/potty/kindle";

export const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const DOT = " \u00b7 ";
const plus = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const say = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const card = (inner: string, look: "" | "b" | "g" = "") => `<div class="card${look ? ` ${look}` : ""}">${inner}</div>`;
const head = (title: string, right = "") => `<div class="hd"><h2>${title}</h2><span>${right}</span></div>`;
const row = (left: string, right = "", sub = "") => `<div class="row"><div class="t">${left}${sub ? `<span class="d">${sub}</span>` : ""}</div>${right ? `<div class="r">${right}</div>` : ""}</div>`;
/** A bar, filled `share` (0 to 1) of the way. */
const bar = (share: number) => `<div class="pb"><div style="width:${Math.round(Math.max(0, Math.min(1, share)) * 100)}%"></div></div>`;
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}\u2026` : s);
const daysWord = (n: number) => (n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`);

/** The styles these boxes add to KINDLE_CSS. */
export const KINDLE_CARDS_CSS = `.pb{height:.55em;background:#d2d2d2;border-radius:.3em;margin:.3em 0 .5em;overflow:hidden}
.pb div{height:.55em;background:#000;border-radius:.3em}
.ini{display:inline-block;width:1.6em;height:1.6em;line-height:1.6em;border-radius:50%;background:#000;color:#fff;text-align:center;font-weight:bold;font-size:.8em;margin-right:.45em;vertical-align:middle}
.tmp{font-size:3.2em;font-weight:bold;line-height:1;letter-spacing:-.03em}
.qr{width:7.5em;vertical-align:top;padding-left:.6em}
.qr svg{display:block;width:7em;height:7em}
.pw{font:bold 1.35em/1.2 "Courier New",monospace;word-wrap:break-word}
.qt2{font-size:1.2em;line-height:1.3;font-style:italic}
.wd{font-size:2em;font-weight:bold;line-height:1.1}
.ph{display:block;width:100%;border-radius:.8em;margin:0 0 .4em}
.tm2{font-size:2.6em;font-weight:bold;line-height:1}
.cols{display:table;width:100%;table-layout:fixed;border-spacing:.7em 0;margin:0 -.7em}
.cols>div{display:table-cell;vertical-align:top}
.wk{display:table;width:100%;table-layout:fixed;border-spacing:.3em 0;margin:0 -.3em .7em}
.wk>div{display:table-cell;vertical-align:top;background:#fff;border-radius:.8em;padding:.5em .55em;font-size:.74em;height:11em}
.wk b{display:block;font-size:1.15em;margin-bottom:.3em}
.wk .on{background:#000;color:#fff}
.wk p{margin:0 0 .35em;word-wrap:break-word}
.ch{width:100%;border-collapse:collapse;font-size:.66em;table-layout:fixed}
.ch p{margin:0 0 .3em}
.ch th,.ch td{border:.1em solid #000;padding:.3em .2em;vertical-align:top;word-wrap:break-word}
.ch th{background:#000;color:#fff}
.ch td.now{background:#eee}
.ch .nm2{font-weight:bold;width:3.6em}
.rd{font-size:1.2em;line-height:1.45}
.rd p{margin:0 0 .8em}
.step{font-size:1.55em;line-height:1.3;font-weight:bold;margin:.3em 0 .6em}
.D .card{padding:.6em .75em;margin-bottom:.5em}.D{font-size:.86em}
.sq .card,.sq .kn,.sq .note,.sq .nav,.sq .pick a,.sq .btn,.sq .wk>div{border-radius:0}
.hi{font-weight:bold}.hi .mut,.hi .d,.hi .r{color:#000}.hi .card{border:.12em solid #000}.hi .box{border-width:.18em}
.blank{padding:40% 0 0;text-align:center;font-size:.8em;color:#555}
.pt{width:100%;border-collapse:separate;border-spacing:.3em .3em;margin:.2em -.3em 0;table-layout:fixed}
.pt td{padding:0;vertical-align:top}
.pt form{margin:0}
.pt .btn{margin:0;width:100%;padding:.7em 0;font-size:.95em}
.pk+.pk{border-top:.08em solid #bbb;margin-top:.7em;padding-top:.7em}
.b .pt .btn{background:#fff;color:#000;border-color:#fff}`;

/* ---------------- from the hub ---------------- */

/** What these boxes need from a LifeHub or FamilyHub workspace. Pure, so it's tested. */
export function hubExtras(workspace: any, day: string) {
  const ws = workspace && typeof workspace === "object" ? workspace : {};
  const s = tvSummary(ws, day);
  const family: Family = cleanFamily(ws.family ?? {});
  const on = s.sections;
  const member = new Map(family.members.map((m) => [m.id, m]));
  // The chore chart: this week, Monday to Sunday, each person's chores each day.
  const monday = plus(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => plus(monday, i));
  const chart = on.chores ? family.members.map((m) => ({
    name: m.name.slice(0, 20),
    days: week.map((d) => family.chores.filter((c) => choreDueOn(c, d, family.choreDone) && choreOwner(c, d) === m.id)
      .slice(0, 6).map((c) => ({ id: c.id, title: c.title.slice(0, 30), done: !!choreDoneOn(family, c.id, d) }))),
  })).filter((p) => p.days.some((d) => d.length)) : [];
  return {
    bills: s.bills, billsPaid: s.billsPaid, stars: s.stars, polls: s.polls, trip: s.trip, goals: s.goals,
    weather: s.weather, meals: s.apps?.meals ?? null,
    habits: family.habits.slice(0, 12).map((h) => ({ id: h.id, name: h.name.slice(0, 50), done: h.days.includes(day) })),
    routines: family.routines.slice(0, 6).map((r) => ({ id: r.id, name: r.name.slice(0, 50), steps: r.steps.slice(0, 12).map((x) => ({ id: x.id, text: x.text.slice(0, 80), done: r.doneDate === day && r.doneSteps.includes(x.id) })) })),
    recipes: family.recipes.slice(0, 200).map((r) => ({ id: r.id, title: r.title.slice(0, 100), ingredients: r.ingredients.slice(0, 40).map((x) => x.slice(0, 120)), steps: recipeSteps(r.steps), minutes: r.minutes, servings: r.servings })),
    tonight: family.meals.filter((m) => m.date === day && m.recipeId).sort((a, b) => (a.slot === "dinner" ? -1 : b.slot === "dinner" ? 1 : 0))[0]?.recipeId || "",
    board: bulletinsUp(family, day).slice(0, 6).map((b) => ({ title: b.title.slice(0, 80), body: b.body.slice(0, 200), by: (member.get(b.by)?.name || b.by || "").slice(0, 30), important: b.important })),
    week, chart,
  };
}
export type HubExtras = ReturnType<typeof hubExtras>;
export const noHubExtras = (): HubExtras => hubExtras({}, "2000-01-03");

/** A recipe's steps, one per line or numbered ("1. Heat the oven"), without the numbers. */
export function recipeSteps(text: string): string[] {
  return String(text || "").split(/\n+|(?:^|\s)(?=\d{1,2}[.)]\s)/).map((x) => x.replace(/^\s*(?:\d{1,2}[.)]|[-*\u2022])\s*/, "").trim()).filter(Boolean).slice(0, 40).map((x) => x.slice(0, 400));
}

/* ---------------- from elsewhere ---------------- */

export type Extras = {
  weather?: Forecast | null;
  history?: HistoryEvent | null;
  headlines?: { title: string; source: string }[];
  water?: { amount: number; goal: number; unit: string; streak: number } | null;
  reads?: { id: string; title: string; site: string; minutes: number }[];
  photo?: { id: string; caption: string; by: string; src: string } | null;
  /** Potty Training's saved data (app data "pro-potty"), drawn by the Potty box. */
  potty?: unknown;
};
export type ExtraSources = {
  weather?: (place: string, unit: "F" | "C") => Promise<Forecast | null>;
  history?: (month: number, day: number) => Promise<HistoryEvent[]>;
  headlines?: () => Promise<{ title: string; source: string }[]>;
  /** Health & Fitness's saved data (shared/fit.ts). */
  fit?: (userId: number) => Promise<unknown>;
  /** Read Later's list (app data "readlater"). */
  readLater?: (userId: number) => Promise<unknown>;
  /** One saved article's text. */
  article?: (userId: number, id: string) => Promise<{ text: string; html?: string } | null>;
  /** Family Photos: the photo of the week, and its small copy's bytes. */
  photo?: { latest: (userId: number, day: string) => Promise<{ id: string; caption: string; by: string } | null>; bytes: (userId: number, id: string) => Promise<{ type: string; bytes: Buffer } | null> };
  /** Potty Training's saved data. */
  potty?: (userId: number) => Promise<unknown>;
};

/** Water from Health & Fitness: today's amount and goal in the person's units, and days in a row at the goal. */
export function waterOf(fit: any, day: string): Extras["water"] {
  if (!fit || typeof fit !== "object" || !fit.water || typeof fit.water !== "object") return null;
  const goalMl = Number(fit.profile?.waterGoalMl) || 2500, oz = fit.profile?.units !== "kg";
  const ml = (d: string) => Number(fit.water[d]) || 0;
  let streak = 0;
  for (let i = ml(day) >= goalMl ? 0 : 1; i < 400 && ml(plus(day, -i)) >= goalMl; i++) streak++;
  const show = (v: number) => (oz ? Math.round(v / 29.5735) : Math.round(v / 100) / 10);
  return { amount: show(ml(day)), goal: show(goalMl), unit: oz ? "oz" : "L", streak };
}

/** Waits at most `ms` for something from the web, so a slow feed never holds up the Kindle's page. */
const soon = <T,>(p: Promise<T> | undefined, ms = 3500): Promise<T | undefined> =>
  p ? Promise.race([p.catch(() => undefined), new Promise<undefined>((go) => setTimeout(() => go(undefined), ms))]) : Promise.resolve(undefined);

/** Loads what the boxes that are switched on need, and nothing else. */
export async function loadExtras(picked: readonly KindleCard[], src: ExtraSources, userId: number, day: string, hub: HubExtras, inline: boolean): Promise<Extras> {
  const want = new Set(picked), x: Extras = {};
  const [m, d] = [Number(day.slice(5, 7)), Number(day.slice(8, 10))];
  await Promise.all([
    want.has("weather") && hub.weather?.place && src.weather ? soon(src.weather(hub.weather.place, hub.weather.unit === "C" ? "C" : "F")).then((f) => { x.weather = f ?? null; }) : null,
    want.has("history") && src.history ? soon(src.history(m, d)).then((l) => {
      const list = (l ?? []).filter((e) => e.text && e.text.length < 260);
      x.history = list.length ? list[(m * 31 + d) % list.length] : null;
    }) : null,
    want.has("headlines") && src.headlines ? soon(src.headlines()).then((l) => { x.headlines = (l ?? []).slice(0, 5); }) : null,
    want.has("water") && src.fit ? soon(src.fit(userId)).then((f) => { x.water = waterOf(f, day); }) : null,
    want.has("potty") && src.potty ? soon(src.potty(userId)).then((p) => { x.potty = p ?? null; }) : null,
    want.has("readlater") && src.readLater ? soon(src.readLater(userId)).then((r: any) => {
      x.reads = (Array.isArray(r?.items) ? r.items : []).filter((i: any) => i && !i.archived && typeof i.id === "string" && typeof i.title === "string")
        .sort((a: any, b: any) => Number(!!a.readAt) - Number(!!b.readAt) || String(b.addedAt).localeCompare(String(a.addedAt))).slice(0, 30)
        .map((i: any) => ({ id: i.id, title: i.title.slice(0, 140), site: String(i.site || "").slice(0, 40), minutes: Number(i.minutes) || 0 }));
    }) : null,
    want.has("photo") && src.photo ? soon(src.photo.latest(userId, day)).then(async (p) => {
      if (!p) { x.photo = null; return; }
      // The phone's preview can't ask the Kindle's pages for the picture, so it gets it right in the page.
      let s = `/kindle/photo?id=${encodeURIComponent(p.id)}`;
      if (inline) { const b = await soon(src.photo!.bytes(userId, p.id)); s = b ? `data:${b.type};base64,${b.bytes.toString("base64")}` : ""; }
      x.photo = { ...p, src: s };
    }) : null,
  ]);
  return x;
}

/* ---------------- the QR code ---------------- */

/** A QR code as one SVG path (black squares on white), for the Wi-Fi card. */
export function qrSvg(text: string): string {
  let q: any;
  try { q = QRCode.create(text, { errorCorrectionLevel: "M" }); } catch { return ""; }
  const n: number = q.modules.size, data: ArrayLike<number> = q.modules.data, pad = 2;
  let d = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!data[y * n + x]) continue;
      let run = 1;
      while (x + run < n && data[y * n + x + run]) run++;
      d += `M${x + pad} ${y + pad}h${run}v1h-${run}z`;
      x += run - 1;
    }
  }
  const s = n + pad * 2;
  return `<svg viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges" aria-label="Scan to join the Wi-Fi"><rect width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/* ---------------- the boxes ---------------- */

export type CardCtx = {
  key: string; day: string; time: string; hub: "life" | "family" | "work"; path: string; k: KindleSettings; now: number;
  tick: (action: string, id: string, done: boolean, name: string) => string;
  /** A big button that posts `action` with `id` to /kindle/do (the Potty box's Pee, Poop, Tried and Accident). */
  act?: (action: string, id: string, label: string, black?: boolean) => string;
};

/** One of the new boxes, or "" when it has nothing to show. */
export function extraCard(id: KindleCard, c: CardCtx, h: HubExtras, x: Extras): string {
  switch (id) {
    case "bills": {
      if (!h.bills.length && !h.billsPaid) return "";
      const paid = h.billsPaid ? `${h.billsPaid.paid} of ${h.billsPaid.total} paid` : "";
      return card(head("Bills due", paid) + (h.bills.map((b) => row(b.late ? `<b>${esc(b.name)}</b>` : esc(b.name), `${b.late ? "<b>Late</b>" : esc(daysWord(Math.max(0, Math.round((Date.parse(b.due) - Date.parse(c.day)) / 86_400_000))))}`, esc(b.amount))).join("") || "<p>Nothing due this week.</p>"));
    }
    case "stars":
      return h.stars.length ? card(head("Stars") + h.stars.map((s) => row(esc(s.name), `<b>${s.stars}</b> star${s.stars === 1 ? "" : "s"}`)).join("")) : "";
    case "polls":
      return h.polls.length ? card(head("Family polls") + h.polls.map((p) => `<div class="nm" style="margin-top:.4em">${esc(p.question)}</div><div class="sm mut">${esc([p.leading ? `Leading: ${p.leading}` : "No votes yet", p.waiting ? `${p.waiting} haven't voted` : "Everyone voted"].join(DOT))}</div>`).join("")) : "";
    case "trip":
      return h.trip ? card(`<span class="sm">Next trip</span><div class="big">${esc(h.trip.name)}</div><div class="sm">${esc(h.trip.daysToGo === 0 ? "Today!" : `${h.trip.daysToGo} day${h.trip.daysToGo === 1 ? "" : "s"} to go`)}${h.trip.packing ? `${DOT}${h.trip.packed} of ${h.trip.packing} packed` : ""}</div>`, "g") : "";
    case "goals":
      return h.goals.length ? card(head("Family goals") + h.goals.map((g) => `<div class="nm" style="margin-top:.35em">${esc(g.title)} <span class="sm mut">${Math.round(g.progress * 100)}%</span></div>${bar(g.progress)}`).join("")) : "";
    case "meals": {
      const days = (h.meals ?? []).filter((m) => m.meals.length).slice(0, 4);
      return days.length ? card(head("Meals", `<a href="/kindle/meals">Week</a>`) + days.map((m) => `<div class="row"><div class="w">${esc(m.date === c.day ? "Today" : say(m.date, { weekday: "short" }))}</div><div class="t">${m.meals.map((x) => esc(x.text)).join("<br>")}</div></div>`).join("")) : "";
    }
    case "weather": {
      const f = x.weather;
      if (!f) return "";
      const t = f.days[0];
      return card(`<span class="sm">${esc(f.place.split(",")[0])}</span><div class="tmp">${f.current.temp}&deg;</div><div class="nm">${esc(weatherCode(f.current.code).text)}</div>${t ? `<div class="sm">High ${t.high}&deg;${DOT}Low ${t.low}&deg;${t.rain >= 30 ? `${DOT}${t.rain}% rain` : ""}</div>` : ""}`);
    }
    case "habits": {
      const habits = h.habits, routines = h.routines.filter((r) => r.steps.length);
      if (!habits.length && !routines.length) return "";
      return card(head("Habits", `${habits.filter((x) => x.done).length} of ${habits.length}`) + habits.map((x) => `<div class="row">${c.tick("habit", x.id, x.done, x.name)}<div class="t${x.done ? " done" : ""}">${esc(x.name)}</div></div>`).join("")
        + routines.slice(0, 2).map((r) => `<p class="sm" style="margin-top:.6em"><b>${esc(r.name)}</b> ${r.steps.filter((s) => s.done).length} of ${r.steps.length}</p>` + r.steps.map((s) => `<div class="row">${c.tick("routine", `${r.id}:${s.id}`, s.done, s.text)}<div class="t${s.done ? " done" : ""}">${esc(s.text)}</div></div>`).join("")).join(""));
    }
    case "water": {
      const w = x.water;
      if (!w) return "";
      const share = w.goal ? w.amount / w.goal : 0;
      return card(`<span class="sm">Water</span><div class="big">${w.amount} <span class="sm">of ${w.goal} ${w.unit}</span></div>${bar(share)}<div class="sm">${esc([share >= 1 ? "Goal reached" : share >= 0.5 ? "Your pet is doing fine" : "Your pet is thirsty", w.streak ? `${w.streak}-day streak` : ""].filter(Boolean).join(DOT))}</div>`);
    }
    case "history":
      return x.history ? card(`<span class="sm">On this day in ${x.history.year}</span><p class="nm">${esc(clip(x.history.text, 240))}</p>`) : "";
    case "quote": {
      const q = quoteOfDay(c.day);
      return card(`<span class="sm">Quote of the day</span><p class="qt2">\u201c${esc(clip(q.text, 260))}\u201d</p><div class="sm">${esc(byLine(q))}</div>`);
    }
    case "headlines":
      return x.headlines?.length ? card(head("Headlines") + x.headlines.map((n) => row(esc(clip(n.title, 140)), "", esc(n.source))).join("")) : "";
    case "readlater": {
      const r = x.reads ?? [];
      return r.length ? card(head("Read Later", `<a href="/kindle/read">All ${r.length}</a>`) + r.slice(0, 3).map((i) => row(`<a href="/kindle/read/${esc(i.id)}">${esc(i.title)}</a>`, i.minutes ? `${i.minutes} min` : "", esc(i.site))).join("")) : "";
    }
    case "recipe": {
      const r = h.recipes.find((x) => x.id === h.tonight);
      if (r) return card(`<span class="sm">Cooking tonight</span><div class="big">${esc(r.title)}</div><div class="sm">${esc([r.minutes ? `${r.minutes} min` : "", `${r.steps.length} steps`].filter(Boolean).join(DOT))}</div><a class="btn b" href="/kindle/cook/${esc(r.id)}">Start cooking</a>`);
      return h.recipes.length ? card(`<span class="sm">Cooking mode</span><div class="nm">One big step at a time</div><a class="btn" href="/kindle/cook">Pick a recipe</a>`) : "";
    }
    case "word": {
      const w = wordOfDay(c.day);
      return card(`<span class="sm">Word of the day</span><div class="wd">${esc(w.word)}</div><div class="sm mut">${esc(w.part)}</div><p class="sm">${esc(w.means)}</p>`);
    }
    case "wifi": {
      const w = c.k.wifi;
      if (!w.name) return "";
      return card(`<div class="two"><div><span class="sm">Guest Wi-Fi</span><div class="nm">${esc(w.name)}</div>${w.security === "nopass" ? `<p class="sm">No password</p>` : `<span class="sm">Password</span><div class="pw">${esc(w.password)}</div>`}<p class="sm">Scan with a phone's camera to join.</p></div><div class="qr">${qrSvg(wifiCode(w))}</div></div>`);
    }
    case "emergency": {
      const e = c.k.emergency;
      const lines: [string, string][] = ([["Address", e.address], ["Doctor", e.doctor], ["Poison control", e.poison], ["Vet", e.vet]] as [string, string][]).concat(e.lines.map((l) => [l.label, l.value] as [string, string])).filter(([, v]) => v);
      return lines.length ? card(head("In an emergency", "Call 911") + lines.map(([l, v]) => row(`<b>${esc(l)}</b>`, "", esc(v))).join("")) : "";
    }
    case "chart": {
      if (!h.chart.length) return "";
      const i = h.week.indexOf(c.day);
      return card(head("Chore chart", `<a href="/kindle/chart">Week</a>`) + h.chart.map((p) => { const t = i >= 0 ? p.days[i] : []; return row(`<span class="ini">${esc(p.name.slice(0, 1).toUpperCase())}</span>${esc(p.name)}`, t.length ? `<b>${t.filter((x) => x.done).length}</b> of ${t.length}` : "Free"); }).join(""));
    }
    case "board":
      return h.board.length ? card(head("Message board") + h.board.slice(0, 4).map((b) => `<div class="row"><div class="t"><span class="ini">${esc((b.by || "?").slice(0, 1).toUpperCase())}</span>${b.important ? "<b>" : ""}${esc(b.title)}${b.important ? "</b>" : ""}${b.body ? `<span class="d">${esc(clip(b.body, 140))}</span>` : ""}</div><div class="r">${esc(b.by)}</div></div>`).join("")) : "";
    case "timers": {
      const t = timersNow(c.k, c.now);
      if (!t.length) return "";
      // One box: black with Done on top when a timer is up, then the ones still running.
      const done = t.filter((x) => x.done), running = t.filter((x) => !x.done);
      const left = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);
      return card((done.length ? `<div class="tm2">Done</div><div class="nm">${esc(done.map((x) => x.label).join(", "))}</div>` : `<span class="sm">Timers</span>`)
        + running.map((x) => `<div class="nm" style="margin-top:.45em">${esc(x.label)}</div><div class="big" style="margin:0">${left(x.minutes)}</div>`).join(""), done.length ? "b" : "");
    }
    case "potty": {
      // Potty Training (shared/pro/potty/kindle.ts): each child's next try, today, the prize, log buttons, a sit timer.
      const kids = x.potty ? pottyOnKindle(x.potty, c.now, c.day, offsetFrom(c.time, c.now)) : [];
      if (!kids.length) return x.potty === undefined ? "" : card(head("Potty training") + "<p>Add your child in Potty Training on your phone.</p>");
      const act = c.act ?? (() => "");
      const alert = kids.some((k) => k.sit?.done || k.next?.now);
      const one = (k: (typeof kids)[number]) => {
        const sit = k.sit;
        const top = sit?.done ? `<div class="tm2">Done</div><div class="nm">${esc(k.name)}: wash hands</div>`
          : sit ? `<span class="sm">${esc(k.name)} is sitting</span><div class="tm2">${sit.left} min</div><div class="sm">left of ${sit.minutes}</div>`
          : k.next ? `<span class="sm">${esc(k.name)}</span><div class="big">${esc(k.next.words)}</div>${k.next.why ? `<div class="sm">${esc(k.next.why)}</div>` : ""}`
          : `<span class="sm">${esc(k.name)}</span><div class="big">No try planned</div>`;
        const today = [`${k.wins} win${k.wins === 1 ? "" : "s"}`, `${k.accidents} accident${k.accidents === 1 ? "" : "s"}`, `${k.tries} tr${k.tries === 1 ? "y" : "ies"}`].join(DOT);
        const prize = k.prize.goal ? `<div class="sm">${k.prize.have >= k.prize.goal ? `<b>${esc(k.prize.prize)} earned!</b>` : `${k.prize.have} of ${k.prize.goal} to ${esc(k.prize.prize)}`}</div>${alert ? "" : bar(k.prize.goal ? k.prize.have / k.prize.goal : 0)}` : "";
        const buttons = `<table class="pt"><tr>${KINDLE_POTTY_KINDS.map((kind) => `<td>${act("potty", `${k.id}:${kind}`, KINDLE_POTTY_WORDS[kind])}</td>`).join("")}</tr></table>`;
        const timer = sit && !sit.done ? `<table class="pt"><tr><td>${act("potty", `${k.id}:stop`, "Stop sit timer")}</td></tr></table>`
          : `<table class="pt"><tr><td>${act("potty", `${k.id}:sit`, `Start sit timer, ${k.sitFor} min`)}</td></tr></table>`;
        return `<div class="pk">${top}<div class="sm" style="margin-top:.35em">Today: ${today}${k.last ? `${DOT}last ${esc(k.last)}` : ""}</div>${prize}${buttons}${timer}</div>`;
      };
      return card((kids.length > 1 ? `<span class="sm">Potty training</span>` : "") + kids.map(one).join(""), alert ? "b" : "");
    }
    case "photo":
      return x.photo?.src ? card(`<img class="ph" src="${esc(x.photo.src)}" alt="${esc(x.photo.caption || "Photo of the week")}"><span class="sm">${esc([x.photo.caption, x.photo.by].filter(Boolean).join(DOT) || "Photo of the week")}</span>`) : "";
    case "trash": {
      const t = c.k.trash;
      if (!t.trash.length && !t.recycle.length) return "";
      const w = trashWords(t, c.day);
      return w ? card(`<span class="sm">${w.when === "today" ? "Pickup today" : "Put it out tonight"}</span><div class="big">${esc(w.words)}</div>`, w.when === "today" ? "b" : "") : card(`<span class="sm">Trash and recycling</span><div class="nm">${esc(`Next: ${nextPickup(t, c.day) || "not set"}`)}</div>`);
    }
    default: return "";
  }
}

/** Whether a box is one of these. */
export const EXTRA_CARDS: ReadonlySet<KindleCard> = new Set<KindleCard>(["bills", "stars", "polls", "trip", "goals", "meals", "hubnotes", "weather", "habits", "water", "history", "quote", "headlines", "readlater", "recipe", "word", "wifi", "emergency", "chart", "board", "timers", "photo", "trash", "potty"]);

/** The size a box is shown at. */
export const sizeOf = (k: KindleSettings, id: KindleCard) => cardOf(k, id).size;

/* ---------------- pages ---------------- */

export function mealsPage(c: CardCtx, h: HubExtras): string {
  const days = h.meals ?? [];
  return days.length ? days.map((m, i) => card(head(i === 0 ? "Today" : i === 1 ? "Tomorrow" : esc(say(m.date, { weekday: "long" })), esc(say(m.date, { month: "short", day: "numeric" })))
    + (m.meals.map((x) => row(esc(x.text), esc(x.slot[0].toUpperCase() + x.slot.slice(1)))).join("") || `<div class="sm mut">Nothing planned</div>`))).join("")
    : card(`<h1>Meals</h1><p>Plan meals in Kitchen on your phone and they show here.</p>`);
}

export function chartPage(c: CardCtx, h: HubExtras): string {
  if (!h.chart.length) return card(`<h1>Chore chart</h1><p>Give chores to people in FamilyHub's Chores and the week's chart shows here.</p>`);
  const i = h.week.indexOf(c.day);
  return card(`<h1>Chore chart</h1><table class="ch"><tr><th class="nm2"></th>${h.week.map((d) => `<th>${esc(say(d, { weekday: "short" }))}<br>${Number(d.slice(8))}</th>`).join("")}</tr>`
    + h.chart.map((p) => `<tr><td class="nm2">${esc(p.name)}</td>${p.days.map((list, j) => `<td${j === i ? ' class="now"' : ""}>${list.map((x) => `<p${x.done ? ' class="done"' : ""}>${x.done ? "&#10003; " : ""}${esc(x.title)}</p>`).join("")}</td>`).join("")}</tr>`).join("")
    + `</table>`)
    // Today's, big enough to check off.
    + (i >= 0 ? card(head("Today") + h.chart.flatMap((p) => p.days[i].map((x) => `<div class="row">${c.tick("chore", x.id, x.done, x.title)}<div class="t${x.done ? " done" : ""}">${esc(x.title)}</div><div class="r">${esc(p.name)}</div></div>`)).join("") || `<p class="sm">No chores today.</p>`) : "");
}

const READ_PAGE = 620;
/** An article split into pages of about READ_PAGE letters, at paragraph breaks where it can. Pure, so it's tested. */
export function readPages(text: string, size = READ_PAGE): string[][] {
  const paras = String(text || "").split(/\n\s*\n|\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  const pages: string[][] = [];
  let page: string[] = [], n = 0;
  for (let p of paras) {
    while (p.length > size) {
      const cut = Math.max(p.lastIndexOf(". ", size), p.lastIndexOf(" ", size), Math.floor(size * 0.6));
      if (page.length) { pages.push(page); page = []; n = 0; }
      pages.push([p.slice(0, cut + 1).trim()]);
      p = p.slice(cut + 1).trim();
    }
    if (n + p.length > size && page.length) { pages.push(page); page = []; n = 0; }
    page.push(p); n += p.length;
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [["This article has no text to show."]];
}
const nextBack = (path: string, at: number, total: number, words = ["Back", "Next"], middle = `${at} of ${total}`) =>
  `<div class="two"><span>${at > 1 ? `<a class="btn" href="${path}${path.indexOf("?") >= 0 ? "&amp;" : "?"}p=${at - 1}">${words[0]}</a>` : ""}</span><span style="text-align:center">${middle}</span><span>${at < total ? `<a class="btn b" href="${path}${path.indexOf("?") >= 0 ? "&amp;" : "?"}p=${at + 1}">${words[1]}</a>` : ""}</span></div>`;

export function readListPage(x: Extras): string {
  const r = x.reads ?? [];
  return card(`<h1>Read Later</h1>` + (r.map((i) => row(`<a href="/kindle/read/${esc(i.id)}">${esc(i.title)}</a>`, i.minutes ? `${i.minutes} min` : "", esc(i.site))).join("") || "<p>Save articles in Arise Read Later on your phone and read them here.</p>"));
}
export function readPage(title: string, site: string, text: string, id: string, at: number): string {
  const pages = readPages(text), p = Math.max(1, Math.min(pages.length, at));
  return card(`${p === 1 ? `<h1>${esc(title)}</h1>${site ? `<p class="sm mut">${esc(site)}</p>` : ""}` : `<p class="sm mut">${esc(clip(title, 80))}</p>`}<div class="rd">${pages[p - 1].map((x) => `<p>${esc(x)}</p>`).join("")}</div>`)
    + nextBack(`/kindle/read/${esc(id)}`, p, pages.length) + `<p class="foot"><a href="/kindle/read">All articles</a></p>`;
}

export function cookListPage(h: HubExtras): string {
  const tonight = h.recipes.find((r) => r.id === h.tonight);
  const list = [...(tonight ? [tonight] : []), ...h.recipes.filter((r) => r.id !== h.tonight)].slice(0, 30);
  return card(`<h1>Cooking mode</h1>` + (list.map((r) => row(`<a href="/kindle/cook/${esc(r.id)}">${esc(r.title)}</a>`, r === tonight ? "<b>Tonight</b>" : r.minutes ? `${r.minutes} min` : "", `${r.steps.length} steps`)).join("") || "<p>Save recipes in Recipes on your phone and cook them here, one step at a time.</p>"));
}
/** A recipe in cooking mode: page 1 the ingredients, then one step a page. The page doesn't refresh itself. */
export function cookPage(h: HubExtras, id: string, at: number): string {
  const r = h.recipes.find((x) => x.id === id);
  if (!r) return cookListPage(h);
  const total = r.steps.length + 1, p = Math.max(1, Math.min(total, at));
  const body = p === 1
    ? `<h1>${esc(r.title)}</h1><p class="sm mut">${esc([r.servings ? `Serves ${r.servings}` : "", r.minutes ? `${r.minutes} min` : ""].filter(Boolean).join(DOT))}</p><h2>Ingredients</h2>${r.ingredients.map((x) => `<div class="row"><div class="t">${esc(x)}</div></div>`).join("") || "<p>None listed.</p>"}`
    : `<p class="sm mut">${esc(r.title)}</p><div class="sm"><b>Step ${p - 1} of ${r.steps.length}</b></div><div class="step">${esc(r.steps[p - 2])}</div>${p === total ? `<p class="sm">Last step. Enjoy!</p>` : ""}`;
  return card(body) + nextBack(`/kindle/cook/${esc(r.id)}`, p, total, ["Back", p === 1 ? "Start" : "Next step"], p === 1 ? `${r.steps.length} steps` : "") + `<p class="foot"><a href="/kindle/cook">Recipes</a> &nbsp; <a href="/kindle">Done cooking</a></p>`;
}

/* ---------------- word of the day ---------------- */

const WORDS: [string, string, string][] = [
  ["serendipity", "noun", "Finding something good without looking for it."], ["ebullient", "adjective", "Cheerful and full of energy."],
  ["petrichor", "noun", "The earthy smell after rain on dry ground."], ["sonder", "noun", "The feeling that every stranger has a life as full as yours."],
  ["halcyon", "adjective", "Calm, peaceful and happy, often about the past."], ["ineffable", "adjective", "Too great or too beautiful to put into words."],
  ["luminous", "adjective", "Full of light; glowing."], ["quixotic", "adjective", "Hopeful and idealistic, but not practical."],
  ["resilient", "adjective", "Able to recover quickly from something hard."], ["ephemeral", "adjective", "Lasting a very short time."],
  ["gregarious", "adjective", "Fond of being with other people; sociable."], ["meticulous", "adjective", "Careful about every detail."],
  ["candor", "noun", "Being open and honest in what you say."], ["zeal", "noun", "Great energy for a cause or goal."],
  ["wanderlust", "noun", "A strong wish to travel."], ["tenacious", "adjective", "Holding on firmly; not giving up."],
  ["benevolent", "adjective", "Kind and wanting to do good."], ["eloquent", "adjective", "Able to say things clearly and movingly."],
  ["frugal", "adjective", "Careful with money; not wasteful."], ["jubilant", "adjective", "Very happy because of a success."],
  ["nostalgia", "noun", "A fond longing for the past."], ["pragmatic", "adjective", "Dealing with things in a sensible, practical way."],
  ["ubiquitous", "adjective", "Found everywhere."], ["vivacious", "adjective", "Lively and full of spirit."],
  ["alacrity", "noun", "Quick, cheerful readiness."], ["cogent", "adjective", "Clear and convincing."],
  ["diligent", "adjective", "Working hard and carefully."], ["empathy", "noun", "Understanding and sharing another's feelings."],
  ["fortitude", "noun", "Courage in pain or trouble."], ["gratitude", "noun", "Being thankful."],
  ["hygge", "noun", "A cozy, contented feeling of warmth and comfort."], ["idyllic", "adjective", "Extremely happy, peaceful or pretty."],
  ["kindred", "adjective", "Alike in nature or interests."], ["laconic", "adjective", "Using very few words."],
  ["mellifluous", "adjective", "Sweet and smooth to hear."], ["nascent", "adjective", "Just beginning to exist."],
  ["optimism", "noun", "Hopefulness about the future."], ["panacea", "noun", "A cure for every problem."],
  ["quaint", "adjective", "Charmingly old-fashioned."], ["reverie", "noun", "A pleasant daydream."],
  ["solace", "noun", "Comfort in a sad time."], ["tranquil", "adjective", "Free from disturbance; calm."],
  ["unflappable", "adjective", "Staying calm in a crisis."], ["verdant", "adjective", "Green with grass or plants."],
  ["whimsical", "adjective", "Playfully odd or fanciful."], ["zenith", "noun", "The highest point."],
  ["aplomb", "noun", "Self-confidence in a hard situation."], ["bucolic", "adjective", "About the pleasant side of country life."],
  ["camaraderie", "noun", "Trust and friendship among people."], ["dauntless", "adjective", "Fearless and determined."],
  ["effervescent", "adjective", "Bubbly; lively and enthusiastic."], ["felicity", "noun", "Great happiness."],
  ["gumption", "noun", "Courage and common sense."], ["heuristic", "adjective", "Learning by trying things out."],
  ["insouciant", "adjective", "Carefree and unconcerned."], ["juxtapose", "verb", "To place side by side to compare."],
  ["kaleidoscope", "noun", "A constantly changing pattern."], ["lagniappe", "noun", "A small extra gift."],
  ["magnanimous", "adjective", "Generous and forgiving."], ["nonchalant", "adjective", "Calm and relaxed; not worried."],
];
/** A word for the day, the same all day on every Kindle. */
export function wordOfDay(day: string): { word: string; part: string; means: string } {
  const n = Math.floor(Date.parse(`${day}T12:00:00Z`) / 86_400_000);
  const [word, part, means] = WORDS[((n % WORDS.length) + WORDS.length) % WORDS.length];
  return { word, part, means };
}
