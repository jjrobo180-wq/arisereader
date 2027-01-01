// Todo Super App for Kindle e-readers (arisetodo.com/kindle, Dec 31, 2026: "people who have an old Kindle laying
// around and want to use it on their fridge"). The normal app is megabytes of code, far too heavy for a Kindle's
// browser, so these pages are made here, on the server: a few kilobytes of plain HTML each, black on white, big
// buttons, no animation. Everything works with no JavaScript at all; the small script (KINDLE_JS) only saves the
// full-screen flash when something is checked off, and keeps the page fresh.
//
// Rules for changing this file: the Paperwhite's older browser is WebKit from about 2011. No flexbox, grid, calc(),
// vw/vh, CSS variables or rem in the styles; no let, const, arrow functions, fetch or classList in KINDLE_JS
// (tests/kindle.test.ts checks). The session stays in an HttpOnly cookie that only /kindle sees.
//
// The data is the Apple TV's (server/tvLink.ts summaries, shared/tvActions.ts changes), saved only over the copy
// that was read. WorkHub shows to-dos and calendar events only: this screen hangs where anyone can read it, so
// students, meetings, schedules and IEP dates are never sent to it.
import { createHash } from "node:crypto";
import express, { type Express } from "express";
import { applyLifeTv, type TvAction, type TvResult } from "../shared/tvActions";
import { cleanFamily } from "../shared/familyHub";
import { guessAisle } from "../shared/lifePlugins";
import { tvSummary, tvWorkSummary } from "./tvLink";

/** A Kindle e-reader's browser, old (WebKit) or new (Chromium, firmware 5.16.4 on): both still say "Kindle/3.0".
 *  Fire tablets (Silk) run the normal app fine and are left alone. */
export const isKindleReader = (ua: unknown): boolean => /\bKindle\/\d/.test(String(ua || "")) && !/Silk|\bKF[A-Z]{2,}/.test(String(ua || ""));

/* ---------------- changes ---------------- */
export type KindleAction = TvAction | { action: "addTo"; title: string; due: string; listId: string } | { action: "groceryAdd"; title: string };

/** LifeHub's and FamilyHub's changes: the Apple TV's, plus adding to a chosen list and adding a grocery. */
export function applyKindle(ws: Record<string, any>, a: KindleAction, today: string, now: string, makeId: () => string): TvResult {
  if (a.action === "addTo") {
    const out = applyLifeTv(ws, { action: "add", title: a.title, due: a.due }, today, now, makeId);
    if ("error" in out || !(ws.lists || []).some((l: any) => l && String(l.id) === a.listId)) return out;
    return { ...out, workspace: { ...out.workspace, tasks: out.workspace.tasks.map((t: any) => (t.id === out.created ? { ...t, listId: a.listId } : t)) } };
  }
  if (a.action === "groceryAdd") {
    if (!ws.family) return { error: "The grocery list isn't set up yet." };
    const family = cleanFamily(ws.family);
    const same = family.groceries.find((g) => g.name.toLowerCase() === a.title.toLowerCase());
    if (same && !same.checked) return { workspace: ws, message: `Already on the list: ${same.name}` };
    const groceries = same ? family.groceries.map((g) => (g === same ? { ...g, checked: false } : g))
      : [...family.groceries, { id: makeId(), name: a.title, qty: "", aisle: guessAisle(a.title), checked: false }];
    return { workspace: { ...ws, family: { ...family, groceries } }, message: `Added: ${a.title}` };
  }
  return applyLifeTv(ws, a, today, now, makeId);
}

type Saved = { ok: true; created?: string; message: string } | { ok: false; message: string } | null;
type Hub = "life" | "family" | "work";
type Row = { workspace: any } | null;
export type KindleDeps = {
  /** The website's own sign-in (/api/login), with all its rules and its limits on wrong passwords. */
  signIn(req: any, username: string, password: string): Promise<{ status: number; body: any }>;
  session(token: string): Promise<{ user: any } | null>;
  endSession(token: string): Promise<unknown>;
  /** The Apple TV's code sign-in (server/tvLink.ts): a code to show, then the session once it's approved. */
  link: { start(app: string): { code: string; poll: string } | null; poll(secret: string): { status: "expired" | "waiting" } | { status: "done"; token: string } };
  read: Record<Hub, (userId: number) => Promise<Row>>;
  changeLife(userId: number, a: KindleAction, day: string): Promise<Saved>;
  changeFamily(userId: number, a: KindleAction, day: string): Promise<Saved>;
  changeWork(userId: number, a: TvAction, day: string): Promise<Saved>;
  now?: () => number;
};

/* ---------------- small helpers ---------------- */
export const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const DOT = " \u00b7 ";
const plus = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const say = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const clock = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); if (!m) return ""; const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
const dueWords = (due: string, today: string) => !due ? "" : due < today ? `Late, ${say(due, { month: "short", day: "numeric" })}` : due === today ? "Today" : due === plus(today, 1) ? "Tomorrow" : say(due, { weekday: "short", month: "short", day: "numeric" });
const formKey = (token: string) => createHash("sha256").update(`kindle-form:${token}`).digest("hex").slice(0, 32);

export const ZONES: [string, string][] = [
  ["America/New_York", "Eastern"], ["America/Chicago", "Central"], ["America/Denver", "Mountain"], ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"], ["America/Anchorage", "Alaska"], ["Pacific/Honolulu", "Hawaii"], ["America/Puerto_Rico", "Puerto Rico"],
  ["Europe/London", "London"], ["Europe/Paris", "Central Europe"], ["Asia/Kolkata", "India"], ["Asia/Manila", "Philippines"], ["Australia/Sydney", "Sydney"],
];
/** The day and time where the Kindle is. `zone` is a name ("America/Denver") or minutes from UTC ("-420", all the older
 *  browser can tell). Null when there's no telling: some Kindles say UTC wherever they are. */
export function localTime(zone: string, now: number): { day: string; time: string } | null {
  if (!zone || zone === "UTC" || zone === "Etc/UTC" || zone === "0") return null;
  if (/^-?\d{1,3}$/.test(zone)) {
    if (Math.abs(Number(zone)) > 840) return null;
    const iso = new Date(now + Number(zone) * 60_000).toISOString();
    return { day: iso.slice(0, 10), time: clock(iso.slice(11, 16)) };
  }
  try {
    const d = new Date(now);
    return { day: d.toLocaleDateString("en-CA", { timeZone: zone }), time: d.toLocaleTimeString("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).replace(/\u202f/g, " ") };
  } catch { return null; }
}

function cookies(req: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* not one of ours */ }
  }
  return out;
}
const YEAR = 365 * 24 * 3600;
function setCookie(req: any, res: any, name: string, value: string, seconds: number) {
  const https = req.secure || String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https";
  res.append("Set-Cookie", `${name}=${encodeURIComponent(value)}; Path=/kindle; Max-Age=${seconds}; HttpOnly; SameSite=Lax${https ? "; Secure" : ""}`);
}
const C = { session: "arise_kindle", poll: "arise_kindle_poll", zone: "arise_kindle_zone", auto: "arise_kindle_auto", hub: "arise_kindle_hub", size: "arise_kindle_size", said: "arise_kindle_said" };

/* ---------------- the look: black on white, big, still ---------------- */
// Sizes are em on purpose. The older browser calls the Paperwhite 1236 pixels wide and the newer one may say about
// half that, so the base size follows the width; Text size in Settings changes it again.
export const KINDLE_CSS = `*{-webkit-box-sizing:border-box;box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#000;font:20px/1.3 "Amazon Ember",Helvetica,Arial,sans-serif;-webkit-tap-highlight-color:rgba(0,0,0,0)}
@media (min-width:560px){body.k{font-size:23px}}
@media (min-width:720px){body.k{font-size:28px}}
@media (min-width:1000px){body.k{font-size:38px}}
@media (min-width:1300px){body.k{font-size:42px}}
.s0{font-size:.86em}.s2{font-size:1.18em}.s3{font-size:1.36em}
#app{max-width:34em;margin:0 auto;padding:.5em .7em 1.2em}
a{color:#000}
h1{font:bold 1.6em/1.1 Bookerly,Georgia,serif;margin:.5em 0 .35em}
h2{font-size:1em;margin:1.1em 0 0;padding-bottom:.25em;border-bottom:3px solid #000}
p{margin:.5em 0}
.sm{font-size:.8em}
.tabs{display:table;width:100%;table-layout:fixed;border:2px solid #000}
.tabs a{display:table-cell;text-align:center;padding:.75em 0;font-size:.82em;font-weight:bold;text-decoration:none!important;border-left:2px solid #000}
.tabs a:first-child{border-left:0}
.tabs a.on{background:#000;color:#fff}
.row{display:table;width:100%;border-bottom:1px solid #000}
.row>*{display:table-cell;vertical-align:middle}
.row .t{padding:.6em 0;word-wrap:break-word}
.row .d{display:block;font-size:.76em}
.row .r{width:6.2em;text-align:right;font-size:.8em}
.row .w{width:5.8em;font-size:.8em;font-weight:bold}
.row form{width:2.9em}
form{margin:0}
.box{display:block;width:1.75em;height:1.75em;margin:.45em 0;padding:0;border:3px solid #000;background:#fff;color:#000;font:bold 1em/1.2 Arial,sans-serif;-webkit-appearance:none;border-radius:0}
.box.on{background:#000;color:#fff}
.done{text-decoration:line-through}
.btn,input,select{font:1em/1.3 "Amazon Ember",Helvetica,Arial,sans-serif;color:#000;background:#fff;border:2px solid #000;border-radius:0;-webkit-appearance:none}
input,select{width:100%;padding:.6em .5em;margin:.2em 0 .7em}
input.c{width:1.5em;height:1.5em;padding:0;margin:0 .5em 0 0;vertical-align:middle;-webkit-appearance:checkbox}
.btn{display:block;width:100%;padding:.7em .5em;text-align:center;font-weight:bold;text-decoration:none!important;margin:.5em 0}
.btn.b{background:#000;color:#fff}
.two{display:table;width:100%;table-layout:fixed}
.two>*{display:table-cell;padding-right:.5em;vertical-align:middle}
.two>*:last-child{padding-right:0}
.add{display:table;width:100%;margin:.6em 0 0}
.add>*{display:table-cell;vertical-align:top}
.add .g{width:5em;padding-left:.5em}
.add .g .btn{margin:.2em 0;padding:.6em 0}
.add .u{width:7.4em;padding-left:.5em}
.note{border:3px solid #000;padding:.55em .6em;margin:.5em 0}
.note form{display:inline}
.note .btn{display:inline-block;width:auto;padding:.25em .8em;margin:0 0 0 .5em}
.code{font:bold 3em/1.2 "Courier New",monospace;letter-spacing:.12em;text-align:center;border:4px solid #000;padding:.25em 0;margin:.35em 0}
.pick a{display:inline-block;border:2px solid #000;padding:.4em .7em;margin:.5em .35em 0 0;text-decoration:none!important;font-size:.82em}
.pick a.on{background:#000;color:#fff}
.fr{font-size:1.2em}.fr h1{font-size:2.1em}
`;

/** The only script, in the JavaScript of 2011. Checking off and adding swap the page's middle instead of loading the whole
 *  page (no full-screen flash), taps made in a hurry are sent in order, and the page brings itself up to date. */
export const KINDLE_JS = `(function(){
var z="";try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||"";}catch(e){}
if(!z){z=String(-new Date().getTimezoneOffset());}
document.cookie="arise_kindle_auto="+encodeURIComponent(z)+"; path=/kindle; max-age=31536000";
var app=document.getElementById("app");
if(!app||!window.XMLHttpRequest||!document.addEventListener){return;}
var line=[],busy=false,last=new Date().getTime();
function show(html){var a=html.indexOf("<!--in-->"),b=html.indexOf("<!--out-->");
if(a<0||b<0){location.href="/kindle";return;}
app.innerHTML=html.slice(a+9,b);last=new Date().getTime();}
function ask(how,url,body,then){var x=new XMLHttpRequest();x.open(how,url,true);
if(body!==null){x.setRequestHeader("Content-Type","application/x-www-form-urlencoded");}
x.onreadystatechange=function(){if(x.readyState===4){then(x.status,x.responseText);}};x.send(body);}
function trouble(){var d=document.getElementById("net");if(!d){d=document.createElement("div");d.id="net";d.className="note";app.insertBefore(d,app.firstChild);}
d.innerHTML="Not saved. Check the Kindle's Wi-Fi, then <a href='/kindle'>reload</a>.";}
function next(){if(!line.length){busy=false;return;}busy=true;var j=line.shift();
ask("POST",j.url,j.body,function(s,t){if(s!==200){line=[];busy=false;trouble();return;}
if(!line.length){show(t);}next();});}
document.addEventListener("submit",function(e){var f=e.target;if(!f||f.getAttribute("data-x")===null){return;}
var p=[],i,el,b;for(i=0;i<f.elements.length;i++){el=f.elements[i];
if(el.name&&!el.disabled){p.push(encodeURIComponent(el.name)+"="+encodeURIComponent(el.value));}}
e.preventDefault();b=f.getElementsByTagName("button")[0];
if(b&&b.className.indexOf("box")>=0){if(f.getAttribute("data-sent")){return;}f.setAttribute("data-sent","1");b.className=b.className.indexOf(" on")>=0?"box":"box on";}
line.push({url:f.getAttribute("action"),body:p.join("&")});if(!busy){next();}},false);
document.addEventListener("change",function(e){var t=e.target,p=document.getElementById("pw");if(t&&t.id==="see"&&p){p.type=t.checked?"text":"password";}},false);
function typing(){var i,a=app.getElementsByTagName("input"),n=document.activeElement;for(i=0;i<a.length;i++){if(a[i].type==="text"&&a[i].value){return true;}}
return !!n&&(n.tagName==="INPUT"||n.tagName==="SELECT");}
var every=Number(app.getAttribute("data-every")||0)*1000;
if(every){setInterval(function(){if(busy||typing()||new Date().getTime()-last<every){return;}last=new Date().getTime();
ask("GET",location.href,null,function(s,t){if(s===200&&!busy&&!typing()){show(t);}});},20000);}
if(app.getAttribute("data-code")!==null){setInterval(function(){ask("GET","/kindle/code/check",null,function(s,t){
if(s===200&&t==="done"){location.href="/kindle";}else if(s===200&&t==="expired"){location.href="/kindle/code";}});},4000);}
})();
`;
const JS_V = createHash("sha256").update(KINDLE_JS).digest("hex").slice(0, 10);

/* ---------------- pages ---------------- */
type View = { kindle: boolean; size: string; title: string; body: string; every?: number; code?: boolean; fridge?: boolean };
function html(v: View): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(v.title)} - Todo Super App</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><style>${KINDLE_CSS}</style></head>`
    + `<body class="${v.kindle ? "k" : ""}"><div class="s${v.size}"><div id="app"${v.fridge ? ' class="fr"' : ""}${v.every ? ` data-every="${v.every}"` : ""}${v.code ? ' data-code=""' : ""}><!--in-->${v.body}<!--out--></div></div><script src="/kindle/app.js?v=${JS_V}"></script></body></html>`;
}

const PER_PAGE = 8;
const pageOf = (wanted: number, total: number) => Math.min(wanted, Math.max(1, Math.ceil(total / PER_PAGE)));
function pager(path: string, page: number, total: number, extra = ""): string {
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  if (pages < 2) return "";
  const go = (n: number, words: string) => n < 1 || n > pages ? "<span></span>" : `<span><a class="btn" href="${path}?p=${n}${extra}">${words}</a></span>`;
  return `<div class="two">${go(page - 1, "Back")}<span style="text-align:center">${page} of ${pages}</span>${go(page + 1, "Next")}</div>`;
}

type Ctx = { user: any; key: string; hub: Hub; day: string; time: string; zoneKnown: boolean; said: string; path: string; page: number; list: string };
const hidden = (fields: Record<string, string>) => Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("");
const tick = (c: Ctx, action: string, id: string, done: boolean, name: string) =>
  `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: action, id, back: c.path })}<button class="box${done ? " on" : ""}" aria-label="${esc((done ? "Put back: " : "Check off: ") + name)}">${done ? "X" : "&nbsp;"}</button></form>`;
const taskRow = (c: Ctx, t: any) => {
  const sub = [dueWords(t.due, c.day), clock(t.time), t.list, t.who].filter(Boolean).join(DOT);
  const title = `${t.priority === "high" ? "! " : ""}${t.title}`, strong = t.priority === "high" || (t.due && t.due < c.day);
  return `<div class="row">${tick(c, "toggle", t.id, false, t.title)}<div class="t">${strong ? `<b>${esc(title)}</b>` : esc(title)}${sub ? `<span class="d">${esc(sub)}</span>` : ""}</div></div>`;
};
const eventRow = (e: any) => {
  const sub = [e.location, (e.who || []).join(", ")].filter(Boolean).join(DOT);
  return `<div class="row"><div class="w">${esc(clock(e.time) || "All day")}</div><div class="t">${esc(e.title)}${sub ? `<span class="d">${esc(sub)}</span>` : ""}</div></div>`;
};
const choreRow = (c: Ctx, x: any) => `<div class="row">${tick(c, "chore", x.id, x.done, x.title)}<div class="t${x.done ? " done" : ""}">${esc(x.title)}</div><div class="r">${esc(x.who)}</div></div>`;
const addForm = (c: Ctx, kind: "task" | "grocery", placeholder: string, due: "" | "today") =>
  `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: kind === "task" ? "add" : "groceryAdd", list: c.list, back: c.path })}<div class="add"><div><input type="text" name="title" maxlength="${kind === "task" ? 200 : 60}" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off"></div>${kind === "task"
    ? `<div class="u"><select name="due" aria-label="When"><option value="today"${due ? " selected" : ""}>Today</option><option value="tomorrow">Tomorrow</option><option value="week">In a week</option><option value=""${due ? "" : " selected"}>Any day</option></select></div>` : ""}<div class="g"><button class="btn b">Add</button></div></div></form>`;

const HUB_NAME: Record<Hub, string> = { life: "LifeHub", family: "FamilyHub", work: "WorkHub" };
const isTeacher = (u: any) => u?.role === "teacher" || !!u?.isAdmin;

/** One hub, as these pages need it. Pure, so it's tested. WorkHub comes without anything about students. */
export function kindleData(hub: Hub, workspace: any, day: string) {
  const ws = workspace && typeof workspace === "object" ? workspace : {};
  if (hub === "work") {
    const w = tvWorkSummary({ tasks: ws.tasks, taskLists: ws.taskLists, events: ws.events, hiddenCalendars: ws.hiddenCalendars }, day);
    return { tasks: w.tasks as any[], lists: w.lists as { id: string; name: string }[], events: w.events.map((e) => ({ ...e, who: [] as string[] })) as any[], chores: [] as any[], notes: [] as any[], apps: null as ReturnType<typeof tvSummary>["apps"] | null };
  }
  const s = tvSummary(ws, day);
  // The TV leaves out what's due more than a week away; the Tasks page here has everything.
  const names = new Map(s.lists.map((l: any) => [l.id, l.name])), people = new Map(s.members.map((m) => [m.id, m.name]));
  const tasks = (Array.isArray(ws.tasks) ? ws.tasks : []).filter((t: any) => t && !t.done && !t.archived && typeof t.title === "string")
    .sort((a: any, b: any) => (a.due || "9999").localeCompare(b.due || "9999") || String(a.time || "99").localeCompare(String(b.time || "99")))
    .map((t: any) => ({ id: String(t.id), title: t.title, due: String(t.due || ""), time: String(t.time || ""), listId: String(t.listId ?? ""), list: names.get(String(t.listId)) || "", who: people.get(String(t.assignee)) || "", priority: String(t.priority || "normal") }));
  return { tasks: tasks as any[], lists: s.lists as { id: string; name: string }[], events: s.events as any[], chores: s.chores as any[], notes: s.notes as any[], apps: s.apps as ReturnType<typeof tvSummary>["apps"] | null };
}
type Data = ReturnType<typeof kindleData>;

const top = (c: Ctx, on: string) => {
  const tab = (id: string, href: string, words: string) => `<a href="${href}"${on === id ? ' class="on"' : ""}>${words}</a>`;
  return `<div class="tabs">${tab("today", "/kindle", "Today")}${tab("tasks", "/kindle/tasks", "Tasks")}${tab("week", "/kindle/week", "Week")}${c.hub === "work" ? "" : tab("shop", "/kindle/shop", "Shop")}${tab("more", "/kindle/more", "More")}</div>${said(c)}`;
};
function said(c: Ctx): string {
  let m: any = null;
  try { m = JSON.parse(c.said || "null"); } catch { /* nothing to say */ }
  if (!m || typeof m.m !== "string") return "";
  const undo = m.a && m.id ? `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: String(m.a), id: String(m.id), made: String(m.made || ""), back: c.path, undo: "1" })}<button class="btn">Undo</button></form>` : "";
  return `<div class="note">${esc(m.m)}${undo}</div>`;
}

function todayPage(c: Ctx, d: Data, fridge: boolean): string {
  const due = d.tasks.filter((t) => t.due && t.due <= c.day), events = d.events.filter((e) => e.date === c.day);
  const soon = d.events.filter((e) => e.date > c.day).slice(0, 3);
  const meals = d.apps?.meals?.find((m) => m.date === c.day)?.meals ?? [];
  return `${fridge ? said(c) : top(c, "today")}<h1>${esc(say(c.day, { weekday: "long" }))}<br>${esc(say(c.day, { month: "long", day: "numeric" }))}</h1>`
    + (c.zoneKnown ? "" : `<div class="note">Is today's date right? <a href="/kindle/settings">Choose your time zone</a>.</div>`)
    + (events.length ? `<h2>Calendar</h2>${events.slice(0, 6).map(eventRow).join("")}${events.length > 6 ? `<p class="sm"><a href="/kindle/week">${events.length - 6} more</a></p>` : ""}` : "")
    + `<h2>To do${due.length ? ` (${due.length})` : ""}</h2>${due.length ? due.slice(0, PER_PAGE).map((t) => taskRow(c, t)).join("") : "<p>Nothing due today.</p>"}${due.length > PER_PAGE ? `<p class="sm"><a href="/kindle/tasks">${due.length - PER_PAGE} more</a></p>` : ""}`
    + (fridge ? "" : addForm(c, "task", "Add a to-do", "today"))
    + (d.chores.length ? `<h2>Chores</h2>${d.chores.slice(0, 12).map((x) => choreRow(c, x)).join("")}` : "")
    + (meals.length ? `<h2>Meals</h2>${meals.map((m) => `<div class="row"><div class="w">${esc(m.slot[0].toUpperCase() + m.slot.slice(1))}</div><div class="t">${esc(m.text)}</div></div>`).join("")}` : "")
    + (!events.length && soon.length ? `<h2>Coming up</h2>${soon.map((e) => `<div class="row"><div class="w">${esc(`${say(e.date, { weekday: "short" })} ${Number(e.date.slice(8))}`)}</div><div class="t">${esc(e.title)}${e.time ? `<span class="d">${esc(clock(e.time))}</span>` : ""}</div></div>`).join("")}` : "")
    + `<p class="sm">${HUB_NAME[c.hub]}${c.time ? `, updated ${esc(c.time)}` : ""}. ${fridge ? `<a href="/kindle">Leave fridge screen</a>` : `<a href="/kindle/fridge">Fridge screen</a> &nbsp; <a href="/kindle">Refresh</a>`}</p>`;
}
function tasksPage(c: Ctx, d: Data): string {
  const list = d.lists.some((l) => l.id === c.list) ? c.list : "", inUrl = esc(encodeURIComponent(list));
  const shown = list ? d.tasks.filter((t) => t.listId === list) : d.tasks;
  const page = pageOf(c.page, shown.length);
  const pick = d.lists.length > 1 ? `<div class="pick"><a href="/kindle/tasks"${list ? "" : ' class="on"'}>All</a>${d.lists.slice(0, 12).map((l) => `<a href="/kindle/tasks?list=${esc(encodeURIComponent(l.id))}"${l.id === list ? ' class="on"' : ""}>${esc(l.name)}</a>`).join("")}</div>` : "";
  return `${top(c, "tasks")}${pick}${addForm({ ...c, list }, "task", "Add a to-do", "")}<h2>${shown.length} to do</h2>${shown.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((t) => taskRow(c, t)).join("") || "<p>All done.</p>"}${pager("/kindle/tasks", page, shown.length, list ? `&amp;list=${inUrl}` : "")}`;
}
function weekPage(c: Ctx, d: Data): string {
  return top(c, "week") + Array.from({ length: 7 }, (_, i) => plus(c.day, i)).map((day, i) => {
    const events = d.events.filter((e) => e.date === day), tasks = d.tasks.filter((t) => t.due === day);
    return `<h2>${i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : ""}${esc(say(day, { weekday: "long", month: "short", day: "numeric" }))}</h2>${events.map(eventRow).join("")}${tasks.slice(0, 6).map((t) => taskRow(c, t)).join("")}${tasks.length > 6 ? `<p class="sm">${tasks.length - 6} more to-dos</p>` : ""}${events.length || tasks.length ? "" : `<p class="sm">Nothing planned</p>`}`;
  }).join("");
}
function shopPage(c: Ctx, d: Data): string {
  const g = d.apps?.grocery;
  if (!g) return `${top(c, "shop")}<h1>Groceries</h1><p>The grocery list isn't turned on in ${HUB_NAME[c.hub]}. Add Kitchen from the Plugin Store on your phone or computer, and it shows up here.</p>`;
  const sorted = [...g].sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
  const page = pageOf(c.page, sorted.length);
  return `${top(c, "shop")}${addForm(c, "grocery", "Add a grocery", "")}<h2>${g.length} to buy</h2>${sorted.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((x) => `<div class="row">${tick(c, "grocery", x.id, false, x.name)}<div class="t">${esc(x.name)}${x.qty ? ` <span class="sm">(${esc(x.qty)})</span>` : ""}</div><div class="r">${esc(x.aisle)}</div></div>`).join("") || "<p>Nothing to buy.</p>"}${pager("/kindle/shop", page, g.length)}`;
}
function morePage(c: Ctx, d: Data): string {
  const a = d.apps, when = (n: number) => n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
  const meals = (a?.meals ?? []).filter((m) => m.meals.length);
  const hubs: Hub[] = ["life", "family", ...(isTeacher(c.user) ? ["work" as const] : [])];
  return `${top(c, "more")}<div class="pick">${hubs.map((h) => `<a href="/kindle/hub?to=${h}"${h === c.hub ? ' class="on"' : ""}>${HUB_NAME[h]}</a>`).join("")}</div>`
    + `<div class="two"><div><a class="btn" href="/kindle/fridge">Fridge screen</a></div><div><a class="btn" href="/kindle/settings">Settings</a></div></div>`
    + (meals.length ? `<h2>Meals this week</h2>${meals.map((m) => `<div class="row"><div class="w">${esc(`${say(m.date, { weekday: "short" })} ${Number(m.date.slice(8))}`)}</div><div class="t">${m.meals.map((x) => esc(x.text)).join("<br>")}</div></div>`).join("")}` : "")
    + (a?.countdowns?.length ? `<h2>Countdowns</h2>${a.countdowns.slice(0, 6).map((x) => `<div class="row"><div class="t">${esc(x.title)}</div><div class="r">${when(x.days)}</div></div>`).join("")}` : "")
    + (a?.birthdays?.length ? `<h2>Birthdays</h2>${a.birthdays.slice(0, 6).map((x) => `<div class="row"><div class="t">${esc(x.name)}</div><div class="r">${when(x.days)}</div></div>`).join("")}` : "")
    + (d.notes.length ? `<h2>Pinned notes</h2>${d.notes.map((n) => `<div class="note"><b>${esc(n.title)}</b><br>${esc(n.body).replace(/\n/g, "<br>")}</div>`).join("")}` : "");
}
function settingsPage(c: Ctx, zone: string, size: string): string {
  const key = hidden({ k: c.key });
  return `${top(c, "more")}<h1>Settings</h1><p>Signed in as <b>${esc(c.user.displayName || c.user.username)}</b></p>`
    + `<form method="post" action="/kindle/settings">${key}<label for="zone">Time zone</label><select id="zone" name="zone"><option value="">Use this Kindle's</option>${ZONES.map(([id, name]) => `<option value="${id}"${id === zone ? " selected" : ""}>${name}</option>`).join("")}</select>`
    + `<label for="size">Text size</label><select id="size" name="size">${["Small", "Normal", "Large", "Extra large"].map((n, i) => `<option value="${i}"${String(i) === size ? " selected" : ""}>${n}</option>`).join("")}</select><button class="btn b">Save</button></form>`
    + `<h2>Using it on the fridge</h2><p class="sm">Open the Fridge screen and keep the Kindle plugged in. It updates itself every 10 minutes while the screen is on. If the Kindle falls asleep, press its power button and it catches up.</p>`
    + `<form method="post" action="/kindle/signout">${key}<button class="btn">Sign out of this Kindle</button></form>`;
}
function signInPage(error: string, name: string): string {
  return `<h1>Todo Super App</h1><p>Your to-dos, calendar and groceries, made for Kindle.</p>${error ? `<div class="note" role="alert">${esc(error)}</div>` : ""}`
    + `<a class="btn b" href="/kindle/code">Sign in with your phone</a><p class="sm">Easiest: no typing on the Kindle.</p><h2>Or type your password</h2>`
    + `<form method="post" action="/kindle/signin" style="margin-top:.7em"><label for="un">Email or username</label><input id="un" type="text" name="username" value="${esc(name)}" autocapitalize="off" autocorrect="off" autocomplete="username"><label for="pw">Password</label><input id="pw" type="password" name="password" autocapitalize="off" autocorrect="off" autocomplete="current-password"><p><input class="c" type="checkbox" id="see"><label for="see">Show password</label></p><button class="btn b">Sign in</button></form>`
    + `<p class="sm">New here, or forgot your password? Go to <b>arisetodo.com</b> on a phone or computer.</p><p class="sm"><a href="/?full=1">Open the full website</a> (slow on a Kindle)</p>`;
}
const codePage = (code: string): string =>
  `<h1>Sign in with your phone</h1><p>1. On your phone or computer, go to <b>arisetodo.com/tv</b></p><p>2. Sign in there and type this code:</p><div class="code">${esc(code)}</div><p>This Kindle opens by itself a few seconds later.</p><a class="btn" href="/kindle/code?go=1">I typed it in</a><p class="sm">The code works for 10 minutes. <a href="/kindle">Use a password instead</a></p>`;

/* ---------------- routes ---------------- */
export function registerKindleRoutes(app: Express, deps: KindleDeps): void {
  const now = deps.now ?? Date.now;
  const r = express.Router();
  const size = (req: any) => { const s = cookies(req)[C.size] || ""; return /^[0-3]$/.test(s) ? s : "1"; };
  const send = (req: any, res: any, v: Omit<View, "kindle" | "size">, status = 200) =>
    res.status(status).type("html").send(html({ ...v, kindle: isKindleReader(req.headers["user-agent"]), size: size(req) }));
  /** Only back to one of these pages, never to another site. */
  const back = (v: unknown) => (typeof v === "string" && /^\/kindle(?:\/(?:tasks|week|shop|more|fridge))?(?:\?[\w=&%.~-]{0,300})?$/.test(v) ? v : "/kindle");

  r.get("/app.js", (_req, res) => { res.setHeader("Cache-Control", "public, max-age=31536000, immutable"); res.type("application/javascript").send(KINDLE_JS); });
  r.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    // A form on another site can't post here.
    const from = String(req.headers.origin || "");
    if (req.method === "POST" && from && from !== "null") {
      let host = ""; try { host = new URL(from).host; } catch { /* not an address */ }
      if (host !== String(req.headers.host || "")) { res.status(403).type("text/plain").send("Open arisetodo.com/kindle to do this."); return; }
    }
    next();
  });

  const startSession = (req: any, res: any, token: string) => { setCookie(req, res, C.session, token, YEAR); setCookie(req, res, C.poll, "", 0); };

  r.post("/signin", async (req: any, res) => {
    const name = String(req.body?.username || "").slice(0, 160), password = String(req.body?.password || "");
    const no = (m: string, status: number) => send(req, res, { title: "Sign in", body: signInPage(m, name) }, status);
    try {
      const a = await deps.signIn(req, name, password);
      if (a.status !== 200 || !a.body?.token) {
        if (a.body?.confirmEmail) return no("Finish setting up your account at arisetodo.com on a phone or computer, then sign in here.", 403);
        return no(String(a.body?.message || "That didn't work. Try again."), a.status === 200 ? 500 : a.status);
      }
      if (a.body.user?.mustChangePassword) {
        await deps.endSession(a.body.token);
        return no("Choose your new password at arisetodo.com on a phone or computer first, then sign in here with it.", 403);
      }
      startSession(req, res, a.body.token);
      return res.redirect(303, "/kindle");
    } catch (e: any) { console.error("[kindle] sign-in:", e?.message); return no("Sign-in isn't working just now. Try again in a minute.", 503); }
  });
  r.get("/code/check", (req: any, res) => {
    const a = deps.link.poll(cookies(req)[C.poll] || "");
    if (a.status === "done") startSession(req, res, a.token);
    res.type("text/plain").send(a.status);
  });
  r.get("/code", (req: any, res) => {
    if (req.query.go) {
      const a = deps.link.poll(cookies(req)[C.poll] || "");
      if (a.status === "done") { startSession(req, res, a.token); return res.redirect(303, "/kindle"); }
      if (a.status === "waiting") return send(req, res, { title: "Sign in", code: true, body: `<h1>Not yet</h1><p>The code hasn't been approved on your phone. Go to <b>arisetodo.com/tv</b>, type it in, then try again.</p><a class="btn b" href="/kindle/code?go=1">Try again</a><a class="btn" href="/kindle/code">Show a new code</a>` });
    }
    const made = deps.link.start("kindle");
    if (!made) return send(req, res, { title: "Sign in", body: signInPage("Codes are busy. Try again in a minute, or use your password.", "") }, 429);
    setCookie(req, res, C.poll, made.poll, 600);
    return send(req, res, { title: "Sign in", code: true, body: codePage(made.code) });
  });

  // Everything below needs a sign-in.
  r.use(async (req: any, res, next) => {
    const jar = cookies(req), token = jar[C.session] || "";
    let user: any = null;
    try { user = token ? (await deps.session(token))?.user ?? null : null; }
    catch (e: any) {
      console.error("[kindle] session:", e?.message);
      send(req, res, { title: "One moment", body: `<h1>One moment</h1><p>Todo Super App can't be reached right now. You're still signed in.</p><a class="btn b" href="/kindle">Try again</a>` }, 503);
      return;
    }
    if (!user || user.archivedAt) {
      if (token) setCookie(req, res, C.session, "", 0);
      if (req.method === "GET" && (req.path === "/" || req.path === "")) send(req, res, { title: "Sign in", body: signInPage("", "") });
      else res.redirect(303, "/kindle");
      return;
    }
    const at = localTime(jar[C.zone] || jar[C.auto] || "", now());
    const hub: Hub = jar[C.hub] === "family" ? "family" : jar[C.hub] === "work" && isTeacher(user) ? "work" : "life";
    const q = new URLSearchParams(String(req.originalUrl).split("?")[1] || "");
    const ctx: Ctx = {
      user, key: formKey(token), hub, day: at?.day ?? new Date(now()).toISOString().slice(0, 10), time: at?.time ?? "", zoneKnown: !!at, said: jar[C.said] || "",
      path: back(req.originalUrl), page: Math.max(1, Math.min(999, Math.floor(Number(q.get("p"))) || 1)), list: (q.get("list") || "").slice(0, 100),
    };
    req.ctx = ctx;
    req.kindleToken = token;
    if (req.method === "POST" && req.body?.k !== ctx.key) { res.redirect(303, "/kindle"); return; }
    if (jar[C.said] && req.method === "GET") setCookie(req, res, C.said, "", 0);
    next();
  });

  const page = (path: string, title: string, make: (c: Ctx, d: Data) => string, more: Partial<View> = {}) => r.get(path, async (req: any, res) => {
    const c: Ctx = req.ctx;
    try {
      const row = await deps.read[c.hub](Number(c.user.id));
      if (!row?.workspace) {
        const why = c.hub === "family" ? "There's no FamilyHub here yet. Start or join a family in FamilyHub on your phone or computer." : `Your ${HUB_NAME[c.hub]} is empty. Open Todo Super App once on your phone or computer to set it up, then refresh.`;
        return send(req, res, { title, body: `${top(c, "more")}<h1>${HUB_NAME[c.hub]}</h1><p>${why}</p>${c.hub === "life" ? `<a class="btn" href="/kindle/hub?to=family">Go to FamilyHub</a>` : `<a class="btn b" href="/kindle/hub?to=life">Go to LifeHub</a>`}<a class="btn" href="/kindle">Refresh</a><a class="btn" href="/kindle/settings">Settings</a>` });
      }
      return send(req, res, { title, every: 600, ...more, body: make(c, kindleData(c.hub, row.workspace, c.day)) });
    } catch (e: any) {
      console.error("[kindle] read:", e?.message);
      return send(req, res, { title, every: 60, body: `${top(c, "")}<h1>One moment</h1><p>Your list can't be reached right now. Nothing was changed.</p><a class="btn b" href="/kindle">Try again</a>` }, 503);
    }
  });
  page("/", "Today", (c, d) => todayPage(c, d, false));
  page("/fridge", "Fridge", (c, d) => todayPage(c, d, true), { fridge: true });
  page("/tasks", "Tasks", tasksPage);
  page("/week", "Week", weekPage);
  page("/shop", "Groceries", shopPage);
  page("/more", "More", morePage);

  r.get("/hub", (req: any, res) => { const to = String(req.query.to); if (to === "life" || to === "family" || to === "work") setCookie(req, res, C.hub, to, YEAR); res.redirect(303, "/kindle"); });
  r.get("/settings", (req: any, res) => send(req, res, { title: "Settings", body: settingsPage(req.ctx, cookies(req)[C.zone] || "", size(req)) }));
  r.post("/settings", (req: any, res) => {
    const zone = String(req.body?.zone || ""), s = String(req.body?.size || "1");
    if (!zone) setCookie(req, res, C.zone, "", 0); else if (ZONES.some(([id]) => id === zone)) setCookie(req, res, C.zone, zone, YEAR);
    if (/^[0-3]$/.test(s)) setCookie(req, res, C.size, s, YEAR);
    res.redirect(303, "/kindle");
  });
  r.post("/signout", async (req: any, res) => {
    try { await deps.endSession(req.kindleToken); } catch (e: any) { console.error("[kindle] sign-out:", e?.message); }
    for (const name of [C.session, C.hub, C.said]) setCookie(req, res, name, "", 0);
    res.redirect(303, "/kindle");
  });

  r.post("/do", async (req: any, res) => {
    const c: Ctx = req.ctx, b = req.body || {}, id = String(b.id || "").slice(0, 120);
    const title = String(b.title || "").trim().replace(/\s+/g, " ");
    const tell = (m: string, undo?: { a: string; id: string; made?: string }) => setCookie(req, res, C.said, JSON.stringify({ m: m.slice(0, 160), ...undo }), 30);
    const due = b.due === "today" ? c.day : b.due === "tomorrow" ? plus(c.day, 1) : b.due === "week" ? plus(c.day, 7) : "";
    const uid = Number(c.user.id);
    let save: (() => Promise<Saved>) | null = null, undo: { a: string; id: string } | undefined;
    const tv: TvAction | null = b.a === "toggle" && id ? { action: "toggle", id, ...(b.made ? { undoCreated: String(b.made).slice(0, 120) } : {}) }
      : (b.a === "chore" || b.a === "grocery") && id ? { action: b.a, id }
      : b.a === "add" && title ? { action: "add", title: title.slice(0, 200), due } : null;
    if (c.hub === "work") { if (tv) save = () => deps.changeWork(uid, tv, c.day); }
    else {
      const a: KindleAction | null = b.a === "groceryAdd" && title ? { action: "groceryAdd", title: title.slice(0, 60) }
        : tv?.action === "add" && b.list ? { action: "addTo", title: tv.title, due, listId: String(b.list).slice(0, 100) } : tv;
      if (a) save = () => (c.hub === "family" ? deps.changeFamily(uid, a, c.day) : deps.changeLife(uid, a, c.day));
    }
    if (!b.undo && (tv?.action === "toggle" || tv?.action === "grocery")) undo = { a: tv.action, id };
    if (save) {
      try {
        const out = await save();
        if (!out) tell("Not saved: your list was changing on another device. Try again.");
        else if (!out.ok) tell(out.message);
        else tell(out.message, undo && { ...undo, made: out.created });
      } catch (e: any) { console.error("[kindle] save:", e?.message); tell("Not saved. Try again in a moment."); }
    }
    res.redirect(303, back(b.back));
  });
  r.use((_req, res) => res.redirect(303, "/kindle"));
  app.use("/kindle", r);
}
