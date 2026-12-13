// What Arise Intelligence can do inside a premium plugin (Potty Training, and every app built on pro/kit's usePro,
// plus Arise Notes' apps): the app's own saved data (/api/app-data/<app>) is read, changed by one of these pure
// functions, and saved back the same way the app saves it, so an open app shows the change right away.
//
// An app with its own rules (Potty Training: log a trip, a meal or a drink; start or stop the reminder) has named
// actions here. Every other app gets the general ones: add to a list, change or remove an item by its id, or set
// top-level fields, after the AI has looked at the data to see its shape.
import { cleanData as cleanPotty, isAccident, isSuccess, type Entry, type Kind, type PottyData } from "./pro/potty/model";
import { tripInterval } from "./pro/potty/agenda";

export type AppAct = { type: "app"; app: string; do: string; args: Record<string, unknown> };
export type AppActResult = { ok: true; data: unknown; label: string; potty?: { timer: PottyData["timer"]; kidName: string } } | { ok: false; why: string };

/** Ids the AI may change: premium plugins ("pro-…") and Arise Notes' apps ("notes-…"). */
export const isAiApp = (app: string) => /^(pro|notes)-[a-z0-9-]{1,50}$/.test(app);

const KIND_WORDS: [RegExp, Kind][] = [
  [/^(acc(ident)?[- ]?poop|poop accident)$/, "acc-poop"], [/^(acc(ident)?[- ]?pee|pee accident|accident|wet (pants|accident))$/, "acc-pee"],
  [/^(pee|wee|peed|urinate)$/, "pee"], [/^(poop|poo|pooped|bm)$/, "poop"], [/^both$/, "both"], [/^(try|sit|sat)$/, "try"], [/^dry( check)?$/, "dry"],
  [/^(diaper[- ]?wet|wet diaper)$/, "diaper-wet"], [/^(diaper[- ]?dirty|dirty diaper|poopy diaper)$/, "diaper-dirty"],
  [/^(food|meal|ate|eat|snack|breakfast|lunch|dinner)$/, "food"], [/^(drink|drank|bottle|juice|water|milk)$/, "drink"], [/^note$/, "note"],
  [/^nap[- ]?dry$/, "nap-dry"], [/^nap[- ]?wet$/, "nap-wet"], [/^night[- ]?dry$/, "night-dry"], [/^night[- ]?wet$/, "night-wet"],
];
export function pottyKind(v: unknown): Kind | null {
  const s = String(v ?? "").toLowerCase().trim();
  for (const [re, k] of KIND_WORDS) if (re.test(s)) return k;
  return null;
}
/** Minutes after eating before a sit: poops are most likely 15–30 minutes after a meal (the gastrocolic reflex). */
export const AFTER_MEAL_MIN = 20;

const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const newId = (now: number) => `${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`;
/** "14:05" today, or a time in ms; anything else is now. */
function whenOf(v: unknown, now: number): number {
  if (typeof v === "number" && Number.isFinite(v) && Math.abs(v - now) < 7 * 86_400_000) return v;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m) return now;
  const d = new Date(now); d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const t = d.getTime();
  return t > now + 60_000 ? t - 86_400_000 : t; // "8:30" said in the evening for this morning, never tomorrow
}

function pottyKid(d: PottyData, args: Record<string, unknown>) {
  const want = str(args.child, 60).toLowerCase();
  return (want && d.kids.find((k) => k.name.toLowerCase() === want || k.name.toLowerCase().startsWith(want)))
    || d.kids.find((k) => k.id === d.cur) || d.kids[0] || null;
}
const mins = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} hour${m === 60 ? "" : "s"}` : `${m} minutes`);

function potty(raw: unknown, what: string, args: Record<string, unknown>, now: number): AppActResult {
  const d = cleanPotty(raw);
  const kid = pottyKid(d, args);
  if (!kid) return { ok: false, why: "Potty Training has no child set up yet. Open it and add your child first." };
  const timerFor = (m: number) => ({ kid: kid.id, endAt: now + m * 60_000, minutes: m });
  if (what === "start_timer") {
    const m = num(args.minutes, 1, 600) ?? (args.after === "meal" ? AFTER_MEAL_MIN : tripInterval(d.logs, kid, now));
    const timer = timerFor(Math.round(m));
    return { ok: true, data: { ...d, timer }, label: `Started ${kid.name}'s potty reminder: ${mins(timer.minutes)}`, potty: { timer, kidName: kid.name } };
  }
  if (what === "stop_timer") {
    if (!d.timer) return { ok: false, why: "There's no potty reminder running." };
    return { ok: true, data: { ...d, timer: null }, label: `Stopped ${kid.name}'s potty reminder`, potty: { timer: null, kidName: kid.name } };
  }
  if (what === "log") {
    const kind = pottyKind(args.kind);
    if (!kind) return { ok: false, why: "That isn't something Potty Training logs." };
    const e: Entry = { id: newId(now), kid: kid.id, at: whenOf(args.at, now), kind } as Entry;
    const ml = num(args.ml, 1, 3000); if (kind === "drink" && ml) e.ml = Math.round(ml);
    const drink = str(args.drink, 20).toLowerCase(); if (kind === "drink" && ["bottle", "juice", "water", "milk", "smoothie", "other"].includes(drink)) e.drink = drink as Entry["drink"];
    if (kind === "food") e.size = args.size === "snack" ? "snack" : "meal";
    const note = str(args.note, 300); if (note) e.note = note;
    const by = str(args.by, 40); if (by) e.by = by;
    let timer = d.timer;
    const logs = [e, ...d.logs];
    // Eating or drinking starts the reminder for the next sit (unless one is already running), the way a parent
    // means "she just ate": 20 minutes after a meal, the child's usual gap after a drink. A trip or an accident
    // restarts a running reminder, as the app itself does.
    if ((kind === "food" || kind === "drink") && args.timer !== false && !(timer && timer.kid === kid.id && timer.endAt > now)) {
      timer = timerFor(kind === "food" ? AFTER_MEAL_MIN : tripInterval(logs, kid, now));
    } else if ((isSuccess(kind) || isAccident(kind) || kind === "try") && timer?.kid === kid.id) {
      timer = timerFor(tripInterval(logs, kid, now));
    }
    const what2 = { food: e.size === "snack" ? "a snack" : "a meal", drink: "a drink", pee: "a pee in the potty", poop: "a poop in the potty", both: "pee and poop in the potty", try: "a sit", "acc-pee": "a pee accident", "acc-poop": "a poop accident" } as Record<string, string>;
    const started = timer !== d.timer && timer ? `; reminder in ${mins(timer.minutes)}` : "";
    return { ok: true, data: { ...d, logs, timer }, label: `Logged ${what2[kind] || kind} for ${kid.name}${started}`, ...(timer !== d.timer ? { potty: { timer, kidName: kid.name } } : {}) };
  }
  return general(d, what, args, now, "Potty Training");
}

/** Add to a list, change or remove an item by id, or set top-level fields: for any app, by the shape the AI saw. */
function general(raw: unknown, what: string, args: Record<string, unknown>, now: number, name: string): AppActResult {
  const d: any = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const path = str(args.list, 40);
  const safe = (v: unknown) => { try { const s = JSON.stringify(v); return s && s.length < 20_000 ? JSON.parse(s) : null; } catch { return null; } };
  if (what === "set") {
    const changes = safe(args.changes);
    if (!changes || typeof changes !== "object" || Array.isArray(changes) || !Object.keys(changes).length) return { ok: false, why: "Nothing to change." };
    for (const k of Object.keys(changes)) if (!(k in d) || Array.isArray(d[k])) return { ok: false, why: `${name} has no setting "${k}".` };
    return { ok: true, data: { ...d, ...changes }, label: `Updated ${name}` };
  }
  if (!path || !Array.isArray(d[path])) return { ok: false, why: `${name} has no list "${path || "?"}". Look at its data first.` };
  const list: any[] = d[path];
  if (what === "add") {
    const item = safe(args.item);
    if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false, why: "Nothing to add." };
    const sample = list.find((x) => x && typeof x === "object");
    const full = { ...(sample && "id" in sample && !("id" in item) ? { id: newId(now) } : {}), ...item };
    // Newest-first lists stay newest first.
    const first = sample && list.length > 1 && typeof list[0]?.at === "number" && list[0].at >= (list[list.length - 1]?.at ?? 0);
    return { ok: true, data: { ...d, [path]: first ? [full, ...list] : [...list, full] }, label: `Added to ${name}` };
  }
  const id = str(args.id, 80);
  const i = list.findIndex((x) => x && x.id === id);
  if (i < 0) return { ok: false, why: `Couldn't find that in ${name}.` };
  if (what === "update") {
    const changes = safe(args.changes);
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) return { ok: false, why: "Nothing to change." };
    const next = list.slice(); next[i] = { ...list[i], ...changes, id: list[i].id };
    return { ok: true, data: { ...d, [path]: next }, label: `Updated ${name}` };
  }
  if (what === "remove") return { ok: true, data: { ...d, [path]: list.filter((_, k) => k !== i) }, label: `Removed from ${name}` };
  return { ok: false, why: `${name} can't do "${what}".` };
}

/** Runs one AI action on an app's saved data. Never throws: a refusal says why, and the AI tells them. */
export function runAppAct(app: string, raw: unknown, act: AppAct, now: number, appName = ""): AppActResult {
  if (!isAiApp(app)) return { ok: false, why: "That app can't be changed by Arise Intelligence." };
  const name = appName || app.replace(/^(pro|notes)-/, "").replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  if (app === "pro-potty") return potty(raw, act.do, act.args || {}, now);
  return general(raw, act.do, act.args || {}, now, name);
}

/** The AI's app action, made safe. */
export function cleanAppAct(x: any): AppAct | null {
  const app = str(x?.app, 60), what = str(x?.do, 30);
  if (!isAiApp(app) || !/^[a-z_]{2,30}$/.test(what)) return null;
  const args = x?.args && typeof x.args === "object" && !Array.isArray(x.args) ? x.args : {};
  return { type: "app", app, do: what, args };
}

/** For the AI's instructions. */
export const APP_ACTIONS_HELP = `Premium plugins (ids from "Their premium plugins"; look at ["app:<id>"] to see an app's data first, except for Potty Training's actions below):
{"type":"app","app":"pro-potty","do":"log","args":{"kind":"pee|poop|both|try|acc-pee|acc-poop|diaper-wet|diaper-dirty|food|drink|note","child":"<name>","at":"HH:MM","ml":120,"drink":"water|milk|juice|bottle","size":"meal|snack","note":"..."}}
  (logging food or a drink also starts the potty reminder: 20 minutes after a meal, their usual gap after a drink)
{"type":"app","app":"pro-potty","do":"start_timer","args":{"minutes":20,"child":"<name>"}}  {"type":"app","app":"pro-potty","do":"stop_timer","args":{}}
Any other premium plugin, using the field names you saw when you looked:
{"type":"app","app":"pro-<id>","do":"add","args":{"list":"<array field>","item":{...}}}  {"type":"app","app":"pro-<id>","do":"update","args":{"list":"<array field>","id":"<item id>","changes":{...}}}
{"type":"app","app":"pro-<id>","do":"remove","args":{"list":"<array field>","id":"<item id>"}}  {"type":"app","app":"pro-<id>","do":"set","args":{"changes":{"<top-level field>":...}}}
"She just ate" or "he drank a cup" with Potty Training: log it (that starts the reminder). "Start the potty timer": start_timer.`;

/** The premium plugin a gallery plugin installs ("#/pro?app=potty" → "pro-potty"), or "" for any other plugin. */
export function premiumAppOf(p: { target?: { kind?: string; href?: string } }): string {
  if (p.target?.kind !== "officeApp") return "";
  const m = /^#\/pro\?(?:.*&)?app=([a-z0-9-]+)/.exec(String(p.target.href || ""));
  return m && isAiApp(`pro-${m[1]}`) ? `pro-${m[1]}` : "";
}
