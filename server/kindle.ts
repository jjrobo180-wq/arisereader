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
import { KINDLE_ZONES, cardOf, cardsFor, cleanKindle, isNight, notesFor, timersNow, type KindleCard, type KindleSettings } from "../shared/kindleSettings";
import { readAppDataFor } from "./appDataReader";
import { KINDLE_POTTY_KINDS, offsetFrom, pottyIsSoon, pottyLogFromKindle, pottyOnKindle, pottySitFromKindle, pottyUndoFromKindle, type KindlePottyKind, type PottyChange } from "../shared/pro/potty/kindle";
import { EXTRA_CARDS, KINDLE_CARDS_CSS, chartPage, cookListPage, cookPage, extraCard, hubExtras, loadExtras, mealsPage, noHubExtras, readListPage, readPage, type CardCtx, type ExtraSources, type Extras, type HubExtras } from "./kindleCards";
import { forecastFor, historyDay } from "./lifehubPlugins";
import { fetchHeadlines } from "./todoNews";
import { CONNECT_CSS, type kindleConnect } from "./kindleLink";

/** A Kindle e-reader's browser, old (WebKit) or new (Chromium, firmware 5.16.4 on): both still say "Kindle/3.0".
 *  Fire tablets (Silk) run the normal app fine and are left alone. */
export const isKindleReader = (ua: unknown): boolean => /\bKindle\/\d/.test(String(ua || "")) && !/Silk|\bKF[A-Z]{2,}/.test(String(ua || ""));

/* ---------------- changes ---------------- */
export type KindleAction = TvAction | { action: "addTo"; title: string; due: string; listId: string } | { action: "groceryAdd"; title: string }
  | { action: "habit"; id: string } | { action: "routine"; id: string; step: string };

/** LifeHub's and FamilyHub's changes: the Apple TV's, plus adding to a chosen list and adding a grocery. */
export function applyKindle(ws: Record<string, any>, a: KindleAction, today: string, now: string, makeId: () => string): TvResult {
  if (a.action === "addTo") {
    const out = applyLifeTv(ws, { action: "add", title: a.title, due: a.due }, today, now, makeId);
    if ("error" in out || !(ws.lists || []).some((l: any) => l && String(l.id) === a.listId)) return out;
    return { ...out, workspace: { ...out.workspace, tasks: out.workspace.tasks.map((t: any) => (t.id === out.created ? { ...t, listId: a.listId } : t)) } };
  }
  // Habits and routines, checked off on the Kindle (Jan 2, 2027): today only, the same days list the phone keeps.
  if (a.action === "habit" || a.action === "routine") {
    if (!ws.family) return { error: "Habits aren't set up yet." };
    const family = cleanFamily(ws.family);
    if (a.action === "habit") {
      const h = family.habits.find((x) => x.id === a.id);
      if (!h) return { error: "That habit isn't there any more." };
      const had = h.days.includes(today);
      const habits = family.habits.map((x) => (x === h ? { ...x, days: had ? x.days.filter((d) => d !== today) : [...x.days, today] } : x));
      return { workspace: { ...ws, family: { ...family, habits } }, message: had ? `Not done: ${h.name}` : `Done: ${h.name}` };
    }
    const r = family.routines.find((x) => x.id === a.id), step = r?.steps.find((x) => x.id === a.step);
    if (!r || !step) return { error: "That routine isn't there any more." };
    const done = r.doneDate === today ? r.doneSteps : [];
    const had = done.includes(step.id);
    const routines = family.routines.map((x) => (x === r ? { ...x, doneDate: today, doneSteps: had ? done.filter((d) => d !== step.id) : [...done, step.id] } : x));
    return { workspace: { ...ws, family: { ...family, routines } }, message: had ? `Not done: ${step.text}` : `Done: ${step.text}` };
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
  /** The Kindle Fridge Screen plugin's saved settings and notes (shared/kindleSettings.ts); the app data by default. */
  settings?: (userId: number) => Promise<unknown>;
  /** Where the extra boxes get what isn't in the hub (server/kindleCards.ts): weather, today in history and headlines
   *  by default from the server's own caches, Read Later's list from its app data; water, articles and photos only
   *  when given. */
  extras?: ExtraSources;
  /** Potty Training's saved data (app data "pro-potty"), changed from the Kindle's Potty box: read, changed by `fn`,
   *  saved with the same after-save news the phone's saves get. null when it was changing on another device. */
  potty?: { change(userId: number, fn: (raw: unknown) => PottyChange, editorId: number): Promise<Saved> };
  /** Connect (server/kindleLink.ts): QR sign-in, people and "Show me", announcements, photos, camera, Home buttons. */
  connect?: ReturnType<typeof kindleConnect>;
};

/* ---------------- small helpers ---------------- */
export const esc = (v: unknown): string => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const DOT = " \u00b7 ";
const plus = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const say = (day: string, o: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const clock = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); if (!m) return ""; const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
const dueWords = (due: string, today: string) => !due ? "" : due < today ? `Late, ${say(due, { month: "short", day: "numeric" })}` : due === today ? "Today" : due === plus(today, 1) ? "Tomorrow" : say(due, { weekday: "short", month: "short", day: "numeric" });
const formKey = (token: string) => createHash("sha256").update(`kindle-form:${token}`).digest("hex").slice(0, 32);

export const ZONES: [string, string][] = KINDLE_ZONES;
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

/* ---------------- the look: Widgets ---------------- */
// Rounded white, black and gray boxes on light gray (the owner picked design 6, "Widgets", Dec 31, 2026). Sizes are em on
// purpose: the older browser calls the Paperwhite 1236 pixels wide and the newer one may say about half that, so the base
// size follows the width; Text size in Settings changes it again. Boxes side by side are table cells (no flexbox).
// The menu is at the top in the older browser. A browser that knows @supports can also hold it still at the bottom.
export const KINDLE_CSS = `*{-webkit-box-sizing:border-box;box-sizing:border-box}
html{-webkit-text-size-adjust:100%;background:#d2d2d2}
body{margin:0;background:#d2d2d2;color:#000;font:20px/1.25 "Amazon Ember",Helvetica,Arial,sans-serif;-webkit-tap-highlight-color:rgba(0,0,0,0)}
@media (min-width:720px){body.k{font-size:25px}}
@media (min-width:1000px){body.k{font-size:35px}}
@media (min-width:1200px){body.k{font-size:40px}}
.s0{font-size:.88em}.s2{font-size:1.15em}.s3{font-size:1.32em}
#app{max-width:31em;margin:0 auto;padding:.9em .9em .3em}
#app.fr{font-size:1.1em}
a{color:#000}
p{margin:.5em 0}
h1{font-size:1.75em;line-height:1.1;margin:.1em 0 .4em}
h2{font-size:1em;margin:0}
.sm{font-size:.82em}.mut{color:#555}
.foot{font-size:.8em;text-align:center;margin:.2em 0 .8em}
.tz{overflow:hidden;margin:0 0 .6em}.tz .sq{width:4.2em;height:4.2em;border:.12em dashed #000;border-radius:.6em;background:#fff;font-size:.75em;line-height:1.15;text-align:center;padding-top:1.35em;color:#000}.tz.l .sq{float:left}.tz.r .sq{float:right}
.card{background:#fff;border-radius:1.3em;padding:.95em 1.1em;margin:0 0 .7em}
.b,.g{color:#fff;background:#000}.g{background:#555}.b a,.g a{color:#fff}
.pair{margin:0 -.7em .7em}
.pair>div{display:table;width:100%;table-layout:fixed;border-spacing:.7em 0}
.pair .card{display:table-cell;vertical-align:top}
.hd{display:table;border-spacing:0;width:100%;margin:0 0 .3em}
.hd>*{display:table-cell}
.hd span{text-align:right;font-size:.8em}
.hd a{font-weight:bold}
.day{font-size:4.5em;line-height:1;font-weight:bold;letter-spacing:-.04em;margin:.06em 0}
.big{font-size:1.6em;line-height:1.15;font-weight:bold;margin:.3em 0 .1em}
.nm{font-size:1.05em;font-weight:bold;line-height:1.2}
.row{display:table;border-spacing:0;width:100%}
.row>*{display:table-cell;vertical-align:middle}
.row .t{padding:.5em 0;word-wrap:break-word}
.row .d{display:block;font-size:.78em;color:#555}
.row .r{width:5.4em;text-align:right;font-size:.8em;color:#555}
.row .r b{color:#000}
.row .w{width:5.8em;font-size:.85em;font-weight:bold}
.row form{width:2.35em}
form{margin:0}
.box{display:block;width:1.6em;height:1.6em;margin:.28em 0;padding:0;border:.13em solid #000;background:#fff;color:#fff;font-size:1em;-webkit-appearance:none;border-radius:50%}
.box svg{display:block;width:100%;height:100%}
.box.on{background:#000}
.done{text-decoration:line-through}
.btn,input,select{font:1em/1.3 "Amazon Ember",Helvetica,Arial,sans-serif;color:#000;background:#fff;border:.11em solid #000;border-radius:.8em;-webkit-appearance:none}
input,select{width:100%;padding:.6em .7em;margin:.25em 0 .7em}
input.c{width:1.5em;height:1.5em;padding:0;margin:0 .5em 0 0;vertical-align:middle;-webkit-appearance:checkbox}
.btn{display:block;width:100%;padding:.7em .5em;text-align:center;font-weight:bold;text-decoration:none!important;margin:.5em 0}
.btn.b{background:#000;color:#fff}
.two{display:table;width:100%;table-layout:fixed}
.two>*{display:table-cell;padding-right:.5em;vertical-align:middle}
.two>*:last-child{padding-right:0}
.add{display:table;width:100%}
.add>*{display:table-cell;vertical-align:top}
.add input,.add select{margin:0}
.add .go{width:4.9em;padding-left:.5em}
.add .go .btn{margin:0;padding:.6em 0}
.add .u{width:7.4em;padding-left:.5em}
.note{background:#fff;border:.15em solid #000;border-radius:1.3em;padding:.6em 1em;margin:0 0 .7em}
.note form{display:inline}
.note .btn{display:inline-block;width:auto;padding:.25em .9em;margin:0 0 0 .6em}
.code{font:bold 2.9em/1.2 "Courier New",monospace;letter-spacing:.1em;text-align:center;background:#eee;border-radius:.4em;padding:.25em 0;margin:.35em 0}
.pick{margin:0 0 .7em}
.pick a{display:inline-block;background:#fff;border-radius:1.4em;padding:.5em 1em;margin:0 .35em .35em 0;text-decoration:none!important;font-size:.88em;font-weight:bold}
.pick a.on{background:#000;color:#fff}
.nav{display:table;width:100%;table-layout:fixed;background:#fff;border-radius:1.3em;margin:0 0 .7em}
.nav a{display:table-cell;text-align:center;padding:.65em 0 .6em;font-size:.76em;text-decoration:none!important}
.nav a.on{font-weight:bold}
.nav svg{display:block;width:2em;height:2em;margin:0 auto .2em}
.kn{background:#fff;border:.2em solid #000;border-radius:1.3em;padding:.8em 1.1em;margin:0 0 .7em}
.kn .tx{font-size:1.45em;line-height:1.2;font-weight:bold;word-wrap:break-word}
.kn.pin{background:#000;color:#fff}
.kn .by{font-size:.78em;margin-top:.35em}
.L .card{padding:1.1em 1.2em}.L .row .t{font-size:1.12em;padding:.6em 0}.L h2{font-size:1.15em}
.qt{text-align:center;padding:2.2em 0 1em}
.qt .tm{font-size:5.4em;font-weight:bold;letter-spacing:-.04em;line-height:1}
.qt .dt{font-size:1.2em;margin-top:.4em}
@supports (position:fixed){#app.n{padding-bottom:5.6em}
.bar{position:fixed;left:0;right:0;bottom:0;background:#d2d2d2;padding:.5em .9em .7em}
.nav{max-width:29.2em;margin:0 auto}}
${KINDLE_CARDS_CSS}
`;
const line = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const solid = (d: string) => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${d}</svg>`;
/** The menu's icons: outlined, and filled for the page that's open. */
const ICONS: Record<string, [string, string]> = {
  today: [line('<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z"/>'), solid('<path d="M3.5 11.5 12 4.5l8.500 7V19a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" fill="#000"/><path d="M9.5 21v-5.500h5V21z" fill="#fff"/>')],
  tasks: [line('<circle cx="12" cy="12" r="8.5"/><path d="m8.300 12.300 2.600 2.600 4.900-5.400"/>'), solid('<circle cx="12" cy="12" r="9.5" fill="#000"/><path d="m8 12.300 2.800 2.800 5.300-5.900" stroke="#fff" stroke-width="2.2"/>')],
  week: [line('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>'), solid('<rect x="3" y="5" width="18" height="16" rx="4" fill="#000"/><path d="M8 3v4M16 3v4" stroke="#000" stroke-width="2.4"/><path d="M6.5 11h11" stroke="#fff" stroke-width="2"/>')],
  grocery: [line('<path d="M3 4.5h2.300l2 10.200h10.200l2-7.200H6"/><circle cx="9" cy="18.8" r="1.3"/><circle cx="16.5" cy="18.8" r="1.3"/>'), solid('<path d="M2.500 4h2.800l.6 3H21l-2.200 8.500H7.600L5 5" fill="#000" stroke="#000" stroke-width="1.6"/><circle cx="9.5" cy="19.5" r="1.9" fill="#000"/><circle cx="17" cy="19.5" r="1.9" fill="#000"/>')],
  more: [line('<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>'), solid('<circle cx="5" cy="12" r="2.3" fill="#000"/><circle cx="12" cy="12" r="2.3" fill="#000"/><circle cx="19" cy="12" r="2.3" fill="#000"/>')],
};
const CHECK = solid('<path d="m5.500 12.500 4.200 4.200 8.300-9.200" stroke="#fff" stroke-width="3"/>');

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
function ping(){var p=document.getElementById("ping");if(!p||busy||typing()){return;}
ask("GET","/kindle/ping",null,function(s,t){var q=document.getElementById("ping");if(s===200&&q&&t!==q.getAttribute("data-v")&&!busy&&!typing()){
ask("GET",location.href,null,function(s2,t2){if(s2===200&&!busy&&!typing()){show(t2);}});}});}
if(document.getElementById("ping")){setInterval(ping,40000);}
var lock=null;function awake(){if(app.getAttribute("data-awake")===null||lock||!navigator.wakeLock||!navigator.wakeLock.request){return;}
try{navigator.wakeLock.request("screen").then(function(l){lock=l;if(l&&l.addEventListener){l.addEventListener("release",function(){lock=null;},false);}},function(){lock=null;});}catch(e){lock=null;}}
awake();document.addEventListener("visibilitychange",function(){if(!document.hidden){awake();}},false);setInterval(awake,60000);
if(app.getAttribute("data-code")!==null){setInterval(function(){ask("GET","/kindle/code/check",null,function(s,t){
if(s===200&&t==="done"){location.href="/kindle";}else if(s===200&&t==="expired"){location.href="/kindle/code";}});},4000);}
})();
`;
const JS_V = createHash("sha256").update(KINDLE_JS).digest("hex").slice(0, 10);

/* ---------------- pages ---------------- */
type View = { kindle: boolean; size: string; title: string; body: string; every?: number; code?: boolean; fridge?: boolean; look?: string; /** Ask the browser to keep the screen on (KINDLE_JS). */ awake?: boolean };
function html(v: View): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(v.title)} - Todo Super App</title><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><style>${KINDLE_CSS}</style></head>`
    + `<body class="${v.kindle ? "k" : ""}"><div class="s${v.size}${v.look ? ` ${v.look}` : ""}"><div id="app"${v.fridge ? ' class="fr"' : v.body.indexOf('class="nav"') >= 0 ? ' class="n"' : ""}${v.every ? ` data-every="${v.every}"` : ""}${v.code ? ' data-code=""' : ""}${v.awake ? ' data-awake=""' : ""}><!--in-->${v.body}<!--out--></div></div><script src="/kindle/app.js?v=${JS_V}"></script></body></html>`;
}

const PER_PAGE = 8;
const pageOf = (wanted: number, total: number) => Math.min(wanted, Math.max(1, Math.ceil(total / PER_PAGE)));
function pager(path: string, page: number, total: number, extra = ""): string {
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  if (pages < 2) return "";
  const go = (n: number, words: string) => n < 1 || n > pages ? "<span></span>" : `<span><a class="btn" href="${path}?p=${n}${extra}">${words}</a></span>`;
  return `<div class="two">${go(page - 1, "Back")}<span style="text-align:center">${page} of ${pages}</span>${go(page + 1, "Next")}</div>`;
}

type Ctx = { user: any; key: string; hub: Hub; day: string; time: string; zoneKnown: boolean; said: string; path: string; page: number; list: string; k: KindleSettings;
  /** Now, for timers; what the extra boxes loaded from elsewhere; the other hub's day for Split by hubs. */
  now?: number; x?: Extras; other?: { hub: Hub; d: Data } | null };
/** The look picked on the phone, as classes on the page: square corners, extra bold. */
const lookOf = (k: KindleSettings) => [k.look.corners === "square" ? "sq" : "", k.look.contrast === "bold" ? "hi" : ""].filter(Boolean).join(" ");
const hidden = (fields: Record<string, string>) => Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("");
const tick = (c: Ctx, action: string, id: string, done: boolean, name: string) =>
  `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: action, id, back: c.path, hub: c.hub })}<button class="box${done ? " on" : ""}" aria-label="${esc((done ? "Put back: " : "Check off: ") + name)}">${CHECK}</button></form>`;
/** A big button posting `action` and `id` to /kindle/do (the Potty box). */
const act = (c: Ctx, action: string, id: string, label: string, black = false) =>
  `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: action, id, back: c.path, hub: c.hub })}<button class="btn${black ? " b" : ""}">${esc(label)}</button></form>`;
/** A to-do. `short` (Today) leaves out its list: when it's due is enough. */
const taskRow = (c: Ctx, t: any, short = false) => {
  const title = esc(`${t.priority === "high" ? "! " : ""}${t.title}`), late = t.due && t.due < c.day;
  const sub = short ? "" : [t.time && t.due ? clock(t.time) : "", t.list, t.who].filter(Boolean).join(DOT);
  const when = late ? (short ? "<b>Late</b>" : `<b>Late</b><br>${esc(say(t.due, { month: "short", day: "numeric" }))}`) : esc(short && t.time ? clock(t.time) : dueWords(t.due, c.day));
  return `<div class="row">${tick(c, "toggle", t.id, false, t.title)}<div class="t">${t.priority === "high" ? `<b>${title}</b>` : title}${sub ? `<span class="d">${esc(sub)}</span>` : ""}</div><div class="r">${when}</div></div>`;
};
const eventRow = (e: any) => {
  const sub = [e.location, (e.who || []).join(", ")].filter(Boolean).join(DOT);
  return `<div class="row"><div class="w">${esc(clock(e.time) || "All day")}</div><div class="t">${esc(e.title)}${sub ? `<span class="d">${esc(sub)}</span>` : ""}</div></div>`;
};
const choreRow = (c: Ctx, x: any) => `<div class="row">${tick(c, "chore", x.id, x.done, x.title)}<div class="t${x.done ? " done" : ""}">${esc(x.title)}</div><div class="r">${esc(x.who)}${x.points ? `<br>${x.points} pt${x.points === 1 ? "" : "s"}` : ""}</div></div>`;
const card = (inner: string, look: "" | "b" | "g" = "") => `<div class="card${look ? ` ${look}` : ""}">${inner}</div>`;
const pair = (a: string, b: string) => `<div class="pair"><div>${a}${b}</div></div>`;
const head = (title: string, right = "") => `<div class="hd"><h2>${title}</h2><span>${right}</span></div>`;
const addForm = (c: Ctx, kind: "task" | "grocery", placeholder: string) =>
  card(`<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: kind === "task" ? "add" : "groceryAdd", list: c.list, back: c.path })}<div class="add"><div><input type="text" name="title" maxlength="${kind === "task" ? 200 : 60}" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off"></div>${kind === "task"
    ? `<div class="u"><select name="due" aria-label="When"><option value="today">Today</option><option value="tomorrow">Tomorrow</option><option value="week">In a week</option><option value="">Any day</option></select></div>` : ""}<div class="go"><button class="btn b">Add</button></div></div></form>`);

const HUB_NAME: Record<Hub, string> = { life: "LifeHub", family: "FamilyHub", work: "WorkHub" };
const isTeacher = (u: any) => u?.role === "teacher" || !!u?.isAdmin;

type Grocery = { id: string; name: string; qty: string; aisle: string };
/** One hub, as these pages need it. Pure, so it's tested. WorkHub comes without anything about students. */
export function kindleData(hub: Hub, workspace: any, day: string) {
  const ws = workspace && typeof workspace === "object" ? workspace : {};
  if (hub === "work") {
    const w = tvWorkSummary({ tasks: ws.tasks, taskLists: ws.taskLists, events: ws.events, hiddenCalendars: ws.hiddenCalendars }, day);
    return { tasks: w.tasks as any[], lists: w.lists as { id: string; name: string }[], events: w.events.map((e) => ({ ...e, who: [] as string[] })) as any[], chores: [] as any[], notes: [] as any[], grocery: null as Grocery[] | null, apps: null as ReturnType<typeof tvSummary>["apps"] | null, more: noHubExtras() as HubExtras };
  }
  const s = tvSummary(ws, day);
  // The TV leaves out what's due more than a week away; the Tasks page here has everything.
  const names = new Map(s.lists.map((l: any) => [l.id, l.name])), people = new Map(s.members.map((m) => [m.id, m.name]));
  const tasks = (Array.isArray(ws.tasks) ? ws.tasks : []).filter((t: any) => t && !t.done && !t.archived && typeof t.title === "string")
    .sort((a: any, b: any) => (a.due || "9999").localeCompare(b.due || "9999") || String(a.time || "99").localeCompare(String(b.time || "99")))
    .map((t: any) => ({ id: String(t.id), title: t.title, due: String(t.due || ""), time: String(t.time || ""), listId: String(t.listId ?? ""), list: names.get(String(t.listId)) || "", who: people.get(String(t.assignee)) || "", priority: String(t.priority || "normal") }));
  // The grocery list is here whether or not Kitchen is turned on: adding to it on the fridge is reason enough to have it.
  const grocery: Grocery[] | null = ws.family ? cleanFamily(ws.family).groceries.filter((g) => !g.checked).map((g) => ({ id: g.id, name: g.name, qty: g.qty, aisle: g.aisle })) : null;
  return { tasks: tasks as any[], lists: s.lists as { id: string; name: string }[], events: s.events as any[], chores: s.chores as any[], notes: s.notes as any[], grocery, apps: s.apps as ReturnType<typeof tvSummary>["apps"] | null, more: hubExtras(ws, day) };
}
type Data = ReturnType<typeof kindleData>;

const top = (c: Ctx, on: string) => {
  const tab = (id: string, href: string, words: string) => `<a href="${href}"${on === id ? ' class="on"' : ""}>${ICONS[id][on === id ? 1 : 0]}${words}</a>`;
  return `<div class="bar"><div class="nav">${tab("today", "/kindle", "Today")}${tab("tasks", "/kindle/tasks", "Tasks")}${tab("week", "/kindle/week", "Week")}${tab("grocery", "/kindle/grocery", "Shopping")}${tab("more", "/kindle/more", "More")}</div></div>${said(c)}`;
};
function said(c: Ctx): string {
  let m: any = null;
  try { m = JSON.parse(c.said || "null"); } catch { /* nothing to say */ }
  if (!m || typeof m.m !== "string") return "";
  const undo = m.a && m.id ? `<form method="post" action="/kindle/do" data-x="">${hidden({ k: c.key, a: String(m.a), id: String(m.id), made: String(m.made || ""), back: c.path, undo: "1" })}<button class="btn">Undo</button></form>` : "";
  return `<div class="note">${esc(m.m)}${undo}</div>`;
}

const minutes = (words: string) => { const m = /^(\d+):(\d+) (AM|PM)$/.exec(words); return m ? (Number(m[1]) % 12 + (m[3] === "PM" ? 12 : 0)) * 60 + Number(m[2]) : -1; };
/** What's next on the calendar: later today, something all day, or the next one this week. */
function nextUp(c: Ctx, d: Data): { now: any; then: any } {
  const left = d.events.filter((e) => e.date > c.day || (e.date === c.day && (!e.time || minutes(clock(e.time)) >= minutes(c.time))));
  const timed = left.filter((e) => e.time || e.date > c.day), list = timed.length && timed[0].date === c.day ? timed : left;
  return { now: list[0], then: list[1] };
}
/** The notes left from the phone (Kindle Fridge Screen), big, pinned ones in black. */
function notesBlock(c: Ctx): string {
  const when = (at: string) => { const d = at.slice(0, 10); return d === c.day ? "today" : d === plus(c.day, -1) ? "yesterday" : say(d, { month: "short", day: "numeric" }); };
  return notesFor(c.k, c.hub, c.day).slice(0, 3).map((n) => `<div class="kn${n.pinned ? " pin" : ""}"><div class="tx">${esc(n.text).replace(/\n/g, "<br>")}</div><div class="by">${esc([n.by, when(n.at)].filter(Boolean).join(DOT))}</div></div>`).join("");
}
/** Night hours on the fridge screen: the time and the date, quiet, and a pinned note if there is one. Or, as picked on
 *  the phone, the same with tomorrow's first plans, or a blank screen. */
function quietPage(c: Ctx, d?: Data): string {
  if (c.k.look.nightShows === "blank") return `<div class="blank"><a href="/kindle">Open</a></div>`;
  const pinned = notesFor(c.k, c.hub, c.day).filter((n) => n.pinned)[0];
  const tomorrow = plus(c.day, 1);
  const soon = c.k.look.nightShows === "tomorrow" && d ? d.events.filter((e) => e.date === tomorrow).slice(0, 3) : [];
  const soonTasks = c.k.look.nightShows === "tomorrow" && d ? d.tasks.filter((t) => t.due === tomorrow).length : 0;
  return `<div class="qt"><div class="tm">${esc(c.time.replace(/\s?[AP]M$/, ""))}</div><div class="dt">${esc(say(c.day, { weekday: "long", month: "long", day: "numeric" }))}</div></div>`
    + (pinned ? `<div class="kn"><div class="tx">${esc(pinned.text)}</div><div class="by">${esc(pinned.by)}</div></div>` : "")
    + (c.k.look.nightShows === "tomorrow" ? card(head("Tomorrow") + (soon.map(eventRow).join("") || "") + (soonTasks ? `<p class="sm">${soonTasks} to-do${soonTasks === 1 ? "" : "s"}</p>` : "") + (soon.length || soonTasks ? "" : `<div class="sm mut">Nothing planned</div>`)) : "")
    + `<p class="foot"><a href="/kindle">Open</a></p>`;
}
const cardCtx = (c: Ctx): CardCtx => ({ key: c.key, day: c.day, time: c.time, hub: c.hub, path: c.path, k: c.k, now: c.now ?? Date.now(), tick: (a, id, done, name) => tick(c, a, id, done, name), act: (a, id, label, black) => act(c, a, id, label, black) });
/** Today and the fridge screen, in the layout and with the boxes picked in Kindle Fridge Screen on the phone. */
/** The fridge screen, with the auto-tapper's Tap zone when it's on: a plain square in its own row (nothing sits under
 *  it, and it isn't a link or a button), so a clip-on tapper keeps the Kindle awake without pressing anything. */
function todayPage(c: Ctx, d: Data, fridge: boolean): string {
  const page = todayInner(c, d, fridge);
  if (!fridge || !c.k.awake.tapZone) return page;
  const at = c.k.awake.tapAt;
  const zone = `<div class="tz ${at === "bottom-left" ? "l" : "r"}" aria-hidden="true"><div class="sq">Tap<br>zone</div></div>`;
  return at === "top-right" ? zone + page : page + zone;
}
function todayInner(c: Ctx, d: Data, fridge: boolean): string {
  if (fridge && c.time && isNight(c.k, c.time)) return quietPage(c, d);
  const due = d.tasks.filter((t) => t.due && t.due <= c.day), layout = c.k.layout, most = layout === "list" ? 10 : layout === "dashboard" ? 4 : 6, g = d.grocery ?? [];
  const meals = d.apps?.meals?.find((m) => m.date === c.day)?.meals ?? [], dinner = meals.find((m) => m.slot === "dinner") ?? meals[meals.length - 1];
  const up = nextUp(c, d), tomorrow = plus(c.day, 1);
  const on = (e: any) => e.date === c.day ? "" : e.date === tomorrow ? "Tomorrow" : say(e.date, { weekday: "long" });
  const at = (e: any) => [on(e), clock(e.time)].filter(Boolean).join(", ") || "All day";
  const daysWord = (n: number) => n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
  const x = c.x ?? {}, cc = cardCtx(c);
  const header = c.k.look.header;
  const gShown = layout === "list" ? 8 : 4;
  const make: Record<KindleCard, () => string> = {
    date: () => header === "clock" && c.time
      ? card(`<b>${esc(say(c.day, { weekday: "long" }))}</b><div class="day">${esc(c.time.replace(/\s?[AP]M$/, ""))}</div><span class="sm">${esc(say(c.day, { month: "long", day: "numeric" }))}</span>`, "b")
      : header === "hub" ? card(`<div class="big">${HUB_NAME[c.hub]}</div><span class="sm">${esc(say(c.day, { weekday: "long", month: "long", day: "numeric" }))}</span>`, "b")
      : card(`<b>${esc(say(c.day, { weekday: "long" }))}</b><div class="day">${Number(c.day.slice(8))}</div><span class="sm">${esc(say(c.day, { month: "long", year: "numeric" }))}</span>`, "b"),
    next: () => card(head("Up next", `<a href="/kindle/week">Week</a>`) + (up.now
      ? `<div class="big">${esc(clock(up.now.time) || on(up.now) || "All day")}</div><div class="nm">${esc(up.now.title)}</div><div class="sm mut">${esc([clock(up.now.time) ? on(up.now) : "", up.now.location, (up.now.who || []).join(", ")].filter(Boolean).join(DOT))}</div>${up.then ? `<div class="sm" style="margin-top:.5em">Then ${esc(up.then.title)}, ${esc(at(up.then))}</div>` : ""}`
      : `<p>Nothing planned this week.</p>`)),
    todo: () => card(head(`To do`, `${due.length} left &nbsp; <a href="/kindle/tasks">Add</a>`) + (due.slice(0, most).map((t) => taskRow(c, t, true)).join("") || "<p>Nothing due today.</p>") + (due.length > most ? `<p class="sm"><a href="/kindle/tasks">${due.length - most} more</a></p>` : "")),
    grocery: () => d.grocery ? card(head("Shopping", `<a href="/kindle/grocery">${g.length}</a>`) + (g.length
      ? g.slice(0, gShown).map((x) => `<div class="row">${tick(c, "grocery", x.id, false, x.name)}<div class="t">${esc(x.name)}</div></div>`).join("") : "<p>Nothing to buy.</p>") + (g.length > gShown || !g.length ? `<p class="sm"><a href="/kindle/grocery">${g.length ? `${g.length - gShown} more` : "Open the list"}</a></p>` : "")) : "",
    // Dinner tonight, or (with no meal planned) what's on tomorrow.
    dinner: () => {
      if (dinner) return card(`<span class="sm">${dinner.slot === "dinner" ? "Dinner tonight" : esc(dinner.slot[0].toUpperCase() + dinner.slot.slice(1))}</span><div class="big">${esc(dinner.text)}</div>`, "g");
      const soon = d.events.filter((e) => e.date === tomorrow), soonTasks = d.tasks.filter((t) => t.due === tomorrow).length;
      return card(`<span class="sm">Tomorrow</span><div class="big">${soon.length ? esc(soon[0].title) : soonTasks ? `${soonTasks} to-do${soonTasks === 1 ? "" : "s"}` : "All clear"}</div>${soon.length && soon[0].time ? `<span class="sm">${esc(clock(soon[0].time))}</span>` : ""}`, "g");
    },
    chores: () => d.chores.length ? card(head("Chores", `${d.chores.filter((x) => !x.done).length} left`) + d.chores.slice(0, 12).map((x) => choreRow(c, x)).join("")) : "",
    countdowns: () => (d.apps?.countdowns ?? []).length ? card(head("Countdowns") + (d.apps?.countdowns ?? []).slice(0, 4).map((x: any) => `<div class="row"><div class="t">${esc(x.title)}</div><div class="r">${daysWord(x.days)}</div></div>`).join("")) : "",
    birthdays: () => (d.apps?.birthdays ?? []).length ? card(head("Birthdays") + (d.apps?.birthdays ?? []).slice(0, 4).map((x: any) => `<div class="row"><div class="t">${esc(x.name)}</div><div class="r">${daysWord(x.days)}</div></div>`).join("")) : "",
    // Notes pinned in the hub itself (never locked ones: tvSummary leaves them out).
    hubnotes: () => d.notes.length ? d.notes.slice(0, 3).map((n) => card(`<div class="nm">${esc(n.title)}</div>${n.body ? `<p class="sm">${esc(n.body).replace(/\n/g, "<br>")}</p>` : ""}`)).join("") : "",
    bills: () => extraCard("bills", cc, d.more, x), stars: () => extraCard("stars", cc, d.more, x), polls: () => extraCard("polls", cc, d.more, x),
    trip: () => extraCard("trip", cc, d.more, x), goals: () => extraCard("goals", cc, d.more, x), meals: () => extraCard("meals", cc, d.more, x),
    weather: () => extraCard("weather", cc, d.more, x), habits: () => extraCard("habits", cc, d.more, x), water: () => extraCard("water", cc, d.more, x),
    history: () => extraCard("history", cc, d.more, x), quote: () => extraCard("quote", cc, d.more, x), headlines: () => extraCard("headlines", cc, d.more, x),
    readlater: () => extraCard("readlater", cc, d.more, x), recipe: () => extraCard("recipe", cc, d.more, x), word: () => extraCard("word", cc, d.more, x),
    wifi: () => extraCard("wifi", cc, d.more, x), emergency: () => extraCard("emergency", cc, d.more, x), chart: () => extraCard("chart", cc, d.more, x),
    board: () => extraCard("board", cc, d.more, x), timers: () => extraCard("timers", cc, d.more, x), photo: () => extraCard("photo", cc, d.more, x),
    trash: () => extraCard("trash", cc, d.more, x), potty: () => extraCard("potty", cc, d.more, x),
  };
  const picked = cardsFor(c.k, c.hub);
  const sized = (id: KindleCard, h: string) => (h && cardOf(c.k, id).size === "l" ? `<div class="L">${h}</div>` : h);
  // Small boxes next to each other go side by side, two at a time; the rest are full width.
  const flow = (ids: KindleCard[], pairAll = false) => {
    const parts = ids.map((id) => ({ id, html: sized(id, make[id]()) })).filter((p) => p.html);
    let out = "";
    for (let i = 0; i < parts.length; i++) {
      const small = (p: { id: KindleCard }) => pairAll || cardOf(c.k, p.id).size === "s";
      if (small(parts[i]) && parts[i + 1] && small(parts[i + 1])) { out += pair(parts[i].html, parts[i + 1].html); i++; }
      else out += parts[i].html;
    }
    return out;
  };
  // Calendar first: today and the next two days' plans on top, then the rest.
  const agenda = () => card(head("Coming up", `<a href="/kindle/week">Week</a>`) + [0, 1, 2].map((i) => {
    const day = plus(c.day, i), ev = d.events.filter((e) => e.date === day);
    return `<p class="sm"><b>${i === 0 ? "Today" : i === 1 ? "Tomorrow" : esc(say(day, { weekday: "long" }))}</b></p>` + (ev.map(eventRow).join("") || `<div class="sm mut">Nothing planned</div>`);
  }).join(""));
  // Week board: seven days across, like a paper wall calendar.
  // Week board: eight days, four across in two rows, like a paper wall calendar.
  const dayBox = (day: string, i: number) => {
    const ev = d.events.filter((e) => e.date === day), ts = d.tasks.filter((t) => t.due === day);
    return `<div${i === 0 ? ' class="on"' : ""}><b>${i === 0 ? "Today" : esc(say(day, { weekday: "short" }))} ${Number(day.slice(8))}</b>${ev.slice(0, 4).map((e) => `<p>${e.time ? `${esc(clock(e.time).replace(":00", ""))} ` : ""}${esc(e.title)}</p>`).join("")}${ts.slice(0, 3).map((t) => `<p>&#9633; ${esc(t.title)}</p>`).join("")}${ev.length + ts.length > 7 ? `<p>${ev.length + ts.length - 7} more</p>` : ""}</div>`;
  };
  const board = () => [0, 4].map((from) => `<div class="wk">${[0, 1, 2, 3].map((n) => dayBox(plus(c.day, from + n), from + n)).join("")}</div>`).join("");
  let body = "";
  if (layout === "widgets") body = flow(picked);
  else if (layout === "calendar") body = (picked.includes("date") ? make.date() : "") + agenda() + flow(picked.filter((id) => id !== "date" && id !== "next"));
  else if (layout === "week") body = (picked.includes("date") ? make.date() : "") + board() + flow(picked.filter((id) => id !== "date" && id !== "next"));
  else if (layout === "dashboard") body = `<div class="D">${flow(picked, true)}</div>`;
  else if (layout === "photo") {
    const photo = x.photo?.src ? card(`<img class="ph" src="${esc(x.photo.src)}" alt="${esc(x.photo.caption || "Photo of the week")}">${x.photo.caption ? `<span class="sm">${esc(x.photo.caption)}</span>` : ""}`) : "";
    // The photo big, then the date and what's next, then the rest of the boxes.
    body = photo + flow(["date", "next", ...picked.filter((id) => id !== "date" && id !== "next" && id !== "photo")]);
  } else if (layout === "split") {
    if (c.k.look.splitBy === "hubs" && c.other) {
      // FamilyHub's day beside LifeHub's: the same boxes, each hub's own.
      const mine = todayColumn(c, d, picked), theirs = todayColumn({ ...c, hub: c.other.hub }, c.other.d, picked);
      const [left, right] = c.hub === "family" ? [[c.hub, mine], [c.other.hub, theirs]] : [[c.other.hub, theirs], [c.hub, mine]];
      body = (picked.includes("date") ? make.date() : "") + `<div class="cols"><div>${card(`<div class="nm">${HUB_NAME[left[0] as Hub]}</div>`, "g")}${left[1]}</div><div>${card(`<div class="nm">${HUB_NAME[right[0] as Hub]}</div>`, "g")}${right[1]}</div></div>`;
    } else {
      const col = (n: 0 | 1) => picked.filter((id) => cardOf(c.k, id).col === n).map((id) => sized(id, make[id]())).join("");
      body = `<div class="cols"><div>${col(0)}</div><div>${col(1)}</div></div>`;
    }
  } else body = `<div class="L">${picked.map((id) => make[id]()).join("")}</div>`;
  return `${fridge ? said(c) : top(c, "today")}`
    + (c.zoneKnown ? "" : `<div class="note">Is today's date right? <a href="/kindle/settings">Choose your time zone</a>.</div>`)
    + notesBlock(c) + body
    + `<p class="foot">${HUB_NAME[c.hub]}${c.time ? `, updated ${esc(c.time)}` : ""}. &nbsp; ${fridge ? `<a href="/kindle">Leave fridge screen</a>` : `<a href="/kindle/fridge">Fridge screen</a> &nbsp; <a href="/kindle">Refresh</a>`}</p>`;
}
/** One hub's boxes for Split by hubs: what's due, what's next, chores and shopping, the rest of the picked ones below. */
function todayColumn(c: Ctx, d: Data, picked: KindleCard[]): string {
  const due = d.tasks.filter((t) => t.due && t.due <= c.day), up = nextUp(c, d);
  const parts: string[] = [];
  if (picked.includes("next")) parts.push(card(head("Up next") + (up.now ? `<div class="nm">${esc(up.now.title)}</div><div class="sm">${esc(clock(up.now.time) || "All day")}</div>` : `<p class="sm">Nothing planned.</p>`)));
  if (picked.includes("todo")) parts.push(card(head("To do", `${due.length}`) + (due.slice(0, 5).map((t) => taskRow(c, t, true)).join("") || `<p class="sm">Nothing due.</p>`)));
  if (picked.includes("chores") && d.chores.length) parts.push(card(head("Chores") + d.chores.slice(0, 6).map((x) => choreRow(c, x)).join("")));
  if (picked.includes("grocery") && d.grocery?.length) parts.push(card(head("Shopping", `${d.grocery.length}`) + d.grocery.slice(0, 4).map((x) => `<div class="row">${tick(c, "grocery", x.id, false, x.name)}<div class="t">${esc(x.name)}</div></div>`).join("")));
  return parts.join("");
}
function tasksPage(c: Ctx, d: Data): string {
  const list = d.lists.some((l) => l.id === c.list) ? c.list : "", inUrl = esc(encodeURIComponent(list));
  const shown = list ? d.tasks.filter((t) => t.listId === list) : d.tasks;
  const page = pageOf(c.page, shown.length);
  const pick = d.lists.length > 1 ? `<div class="pick"><a href="/kindle/tasks"${list ? "" : ' class="on"'}>All</a>${d.lists.slice(0, 12).map((l) => `<a href="/kindle/tasks?list=${esc(encodeURIComponent(l.id))}"${l.id === list ? ' class="on"' : ""}>${esc(l.name)}</a>`).join("")}</div>` : "";
  return `${top(c, "tasks")}${pick}${addForm({ ...c, list }, "task", "Add a to-do")}${card(head("To do", `${shown.length} left`) + (shown.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((t) => taskRow(c, t)).join("") || "<p>All done.</p>"))}${pager("/kindle/tasks", page, shown.length, list ? `&amp;list=${inUrl}` : "")}`;
}
function weekPage(c: Ctx, d: Data): string {
  return top(c, "week") + Array.from({ length: 7 }, (_, i) => plus(c.day, i)).map((day, i) => {
    const events = d.events.filter((e) => e.date === day), tasks = d.tasks.filter((t) => t.due === day);
    return card(head(i === 0 ? "Today" : i === 1 ? "Tomorrow" : esc(say(day, { weekday: "long" })), esc(say(day, { weekday: i < 2 ? "short" : undefined, month: "short", day: "numeric" })))
      + events.map(eventRow).join("") + tasks.slice(0, 6).map((t) => taskRow(c, t, true)).join("") + (tasks.length > 6 ? `<p class="sm">${tasks.length - 6} more to-dos</p>` : "") + (events.length || tasks.length ? "" : `<div class="sm mut">Nothing planned</div>`));
  }).join("");
}
function groceryPage(c: Ctx, d: Data): string {
  const g = d.grocery;
  if (!g) return `${top(c, "grocery")}${card(`<h1>Shopping</h1><p>Open Todo Super App once on your phone or computer to set up your shopping list, then refresh.</p><a class="btn" href="/kindle/grocery">Refresh</a>`)}`;
  const sorted = [...g].sort((a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name));
  const page = pageOf(c.page, sorted.length);
  return `${top(c, "grocery")}${addForm(c, "grocery", "Add to shopping")}${card(head("Shopping", `${g.length} to buy`) + (sorted.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((x) => `<div class="row">${tick(c, "grocery", x.id, false, x.name)}<div class="t">${esc(x.name)}${x.qty ? ` <span class="sm mut">(${esc(x.qty)})</span>` : ""}</div><div class="r">${esc(x.aisle)}</div></div>`).join("") || "<p>Nothing to buy.</p>"))}${pager("/kindle/grocery", page, g.length)}`;
}
function morePage(c: Ctx, d: Data): string {
  const a = d.apps, when = (n: number) => n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
  const meals = (a?.meals ?? []).filter((m) => m.meals.length);
  const hubs: Hub[] = ["life", "family", ...(isTeacher(c.user) ? ["work" as const] : [])];
  const days = (title: string, list: { name: string; days: number }[]) => list.length ? card(head(title) + list.slice(0, 6).map((x) => `<div class="row"><div class="t">${esc(x.name)}</div><div class="r">${when(x.days)}</div></div>`).join("")) : "";
  return `${top(c, "more")}<div class="pick">${hubs.map((h) => `<a href="/kindle/hub?to=${h}"${h === c.hub ? ' class="on"' : ""}>${HUB_NAME[h]}</a>`).join("")}</div>`
    + pair(card(`<div class="nm">Fridge screen</div><p class="sm">Your day with no menu</p><a class="btn" href="/kindle/fridge">Open</a>`, "b").replace('class="btn"', 'class="btn" style="color:#000"'), card(`<div class="nm">Settings</div><p class="sm">Time zone, text size, sign out</p><a class="btn" href="/kindle/settings">Open</a>`))
    + `<div class="pick"><a href="/kindle/meals">Meals</a><a href="/kindle/chart">Chore chart</a><a href="/kindle/read">Read Later</a><a href="/kindle/cook">Cooking mode</a></div>`
    + (meals.length ? card(head("Meals this week") + meals.map((m) => `<div class="row"><div class="w">${esc(`${say(m.date, { weekday: "short" })} ${Number(m.date.slice(8))}`)}</div><div class="t">${m.meals.map((x) => esc(x.text)).join("<br>")}</div></div>`).join("")) : "")
    + days("Countdowns", (a?.countdowns ?? []).map((x) => ({ name: x.title, days: x.days }))) + days("Birthdays", a?.birthdays ?? [])
    + d.notes.map((n) => card(`<h2>${esc(n.title)}</h2><p class="sm">${esc(n.body).replace(/\n/g, "<br>")}</p>`)).join("");
}
function settingsPage(c: Ctx, zone: string, size: string): string {
  const key = hidden({ k: c.key });
  return top(c, "more")
    + card(`<h1>Settings</h1><form method="post" action="/kindle/settings">${key}<label for="zone">Time zone</label><select id="zone" name="zone"><option value="">Use this Kindle's</option>${ZONES.map(([id, name]) => `<option value="${id}"${id === zone ? " selected" : ""}>${name}</option>`).join("")}</select>`
      + `<label for="size">Text size</label><select id="size" name="size">${["Small", "Normal", "Large", "Extra large"].map((n, i) => `<option value="${i}"${String(i) === size ? " selected" : ""}>${n}</option>`).join("")}</select><button class="btn b">Save</button></form>`)
    + card(`<h2>Using it on the fridge</h2><p class="sm">Open the Fridge screen and keep the Kindle plugged in. It updates itself every 10 minutes while the screen is on. If the Kindle falls asleep, press its power button and it catches up.</p>`)
    + card(`<p class="sm">Signed in as <b>${esc(c.user.displayName || c.user.username)}</b></p><form method="post" action="/kindle/signout">${key}<button class="btn">Sign out of this Kindle</button></form>`);
}
function signInPage(error: string, name: string): string {
  return card(`<h1>Todo Super App</h1><span class="sm">Your to-dos, calendar and groceries, made for Kindle.</span>`, "b") + (error ? `<div class="note" role="alert">${esc(error)}</div>` : "")
    + card(`<a class="btn b" href="/kindle/code">Sign in with your phone</a><div class="sm mut" style="text-align:center">Easiest: scan a QR code with your phone's camera, or type a short code. No typing on the Kindle.</div>`)
    + card(`<form method="post" action="/kindle/signin"><label for="un">Email or username</label><input id="un" type="text" name="username" value="${esc(name)}" autocapitalize="off" autocorrect="off" autocomplete="username"><label for="pw">Password</label><input id="pw" type="password" name="password" autocapitalize="off" autocorrect="off" autocomplete="current-password"><input class="c" type="checkbox" id="see"><label for="see">Show password</label><button class="btn b" style="margin-top:.8em">Sign in</button></form>`)
    + `<p class="foot">New here, or forgot your password? Go to <b>arisetodo.com</b> on a phone or computer.<br><a href="/?full=1">Open the full website</a> (slow on a Kindle)</p>`;
}
const codePage = (code: string, qr = ""): string =>
  card(`<h1>Sign in with your phone</h1>${qr ? `${qr}<p class="sm mut" style="text-align:center">Or type the code:</p>` : ""}<p>1. On your phone or computer, go to <b>arisetodo.com/tv</b></p><p>2. Sign in there and type this code:</p><div class="code">${esc(code)}</div><p>This Kindle opens by itself a few seconds later.</p><a class="btn" href="/kindle/code?go=1">I typed it in</a>`) + `<p class="foot">The code works for 10 minutes. <a href="/kindle">Use a password instead</a></p>`;

/* ---------------- routes ---------------- */
export function registerKindleRoutes(app: Express, deps: KindleDeps): void {
  const now = deps.now ?? Date.now;
  const r = express.Router();
  const sources: ExtraSources = {
    weather: (place, unit) => forecastFor(place, unit),
    history: async (m, d) => { const g = await historyDay(m, d); return [...g.value.selected, ...g.value.events]; },
    headlines: async () => ((await fetchHeadlines("top"))?.items ?? []).map((h) => ({ title: h.title, source: h.source })),
    readLater: (userId) => readAppDataFor(userId, "readlater"),
    potty: (userId) => readAppDataFor(userId, "pro-potty"),
    ...deps.extras,
  };
  // Text size: this Kindle's own choice, else the one set on the phone, else Normal.
  const size = (req: any) => { const s = cookies(req)[C.size] || ""; if (/^[0-3]$/.test(s)) return s; const k = req.ctx?.k; return k && k.size >= 0 ? String(k.size) : "1"; };
  const settingsOf = async (userId: number): Promise<KindleSettings> => { try { return cleanKindle(await (deps.settings ?? ((u: number) => readAppDataFor(u, "kindle")))(userId)); } catch { return cleanKindle(null); } };
  const send = (req: any, res: any, v: Omit<View, "kindle" | "size">, status = 200) =>
    res.status(status).type("html").send(html({ ...v, kindle: isKindleReader(req.headers["user-agent"]), size: size(req) }));
  /** Only back to one of these pages, never to another site. */
  const back = (v: unknown) => (typeof v === "string" && /^\/kindle(?:\/(?:tasks|week|grocery|more|fridge|meals|chart|read(?:\/[a-z0-9]{8,40})?|cook(?:\/[\w-]{1,60})?))?(?:\?[\w=&%.~-]{0,300})?$/.test(v) ? v : "/kindle");

  r.get("/app.js", (_req, res) => { res.setHeader("Cache-Control", "public, max-age=31536000, immutable"); res.type("application/javascript").send(KINDLE_JS); });
  r.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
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
      if (a.status === "waiting") return send(req, res, { title: "Sign in", code: true, body: card(`<h1>Not yet</h1><p>The code hasn't been approved on your phone. Go to <b>arisetodo.com/tv</b>, type it in, then try again.</p><a class="btn b" href="/kindle/code?go=1">Try again</a><a class="btn" href="/kindle/code">Show a new code</a>`) });
    }
    const made = deps.link.start("kindle");
    if (!made) return send(req, res, { title: "Sign in", body: signInPage("Codes are busy. Try again in a minute, or use your password.", "") }, 429);
    setCookie(req, res, C.poll, made.poll, 600);
    return send(req, res, { title: "Sign in", code: true, body: codePage(made.code, deps.connect?.signInQr(req, made.code) ?? "") });
  });

  // Everything below needs a sign-in.
  r.use(async (req: any, res, next) => {
    const jar = cookies(req), token = jar[C.session] || "";
    let user: any = null;
    try { user = token ? (await deps.session(token))?.user ?? null : null; }
    catch (e: any) {
      console.error("[kindle] session:", e?.message);
      send(req, res, { title: "One moment", body: card(`<h1>One moment</h1><p>Todo Super App can't be reached right now. You're still signed in.</p><a class="btn b" href="/kindle">Try again</a>`) }, 503);
      return;
    }
    if (!user || user.archivedAt) {
      if (token) setCookie(req, res, C.session, "", 0);
      if (req.method === "GET" && (req.path === "/" || req.path === "")) send(req, res, { title: "Sign in", body: signInPage("", "") });
      else res.redirect(303, "/kindle");
      return;
    }
    const k = await settingsOf(Number(user.id));
    const at = localTime(jar[C.zone] || k.zone || jar[C.auto] || "", now());
    const hub: Hub = jar[C.hub] === "family" ? "family" : jar[C.hub] === "work" && isTeacher(user) ? "work" : "life";
    const q = new URLSearchParams(String(req.originalUrl).split("?")[1] || "");
    const ctx: Ctx = {
      user, key: formKey(token), hub, day: at?.day ?? new Date(now()).toISOString().slice(0, 10), time: at?.time ?? "", zoneKnown: !!at, said: jar[C.said] || "",
      path: back(req.originalUrl), page: Math.max(1, Math.min(999, Math.floor(Number(q.get("p"))) || 1)), list: (q.get("list") || "").slice(0, 100), k,
    };
    req.ctx = ctx;
    req.kindleToken = token;
    // Which Kindle this is, and whether someone's own day is showing on it for a few minutes (server/kindleLink.ts).
    if (deps.connect) { try { await deps.connect.prepare(req, res, ctx); } catch (e: any) { console.error("[kindle] connect:", e?.message); } }
    if (req.method === "POST" && req.body?.k !== ctx.key) { res.redirect(303, "/kindle"); return; }
    if (jar[C.said] && req.method === "GET") setCookie(req, res, C.said, "", 0);
    next();
  });

  /** What the page's boxes need from elsewhere (only for the boxes switched on), and the other hub for Split by hubs. */
  const fill = async (c: Ctx, d: Data, boxes: readonly KindleCard[], inline = false): Promise<Ctx> => {
    if (c.hub === "work") return { ...c, now: now(), x: {}, other: null };
    const x = boxes.length ? await loadExtras(boxes, sources, Number(c.user.id), c.day, d.more, inline) : {};
    let other: Ctx["other"] = null;
    if (c.k.layout === "split" && c.k.look.splitBy === "hubs") {
      const to: Hub = c.hub === "family" ? "life" : "family";
      try { const row = await deps.read[to](Number(c.user.id)); if (row?.workspace) other = { hub: to, d: kindleData(to, row.workspace, c.day) }; } catch { /* just this hub */ }
    }
    return { ...c, now: now(), x, other };
  };
  const todayBoxes = (c: Ctx) => cardsFor(c.k, c.hub).filter((id) => EXTRA_CARDS.has(id)).concat(c.k.layout === "photo" && c.hub !== "work" ? ["photo" as KindleCard] : []);
  /** Every minute while a timer runs on the screen, so it counts down; else as often as picked on the phone. */
  // The Potty box too, while a sit is being timed or the next try is within the hour.
  const everyFor = (c: Ctx) => {
    const shown = cardsFor(c.k, c.hub);
    const timing = shown.includes("timers") && timersNow(c.k, now()).some((t) => !t.done || t.minutes === 0);
    const potty = shown.includes("potty") && c.x?.potty ? pottyIsSoon(pottyOnKindle(c.x.potty, now(), c.day, offsetFrom(c.time, now())), now()) : false;
    return timing || potty ? Math.min(60, c.k.refresh * 60) : c.k.refresh * 60;
  };
  const page = (path: string, title: string, make: (c: Ctx, d: Data) => string | Promise<string>, more: Partial<View> = {}, from = (hub: Hub): Hub => hub, boxes: (c: Ctx) => readonly KindleCard[] = () => []) => r.get(path, async (req: any, res) => {
    let c: Ctx = { ...req.ctx, hub: from(req.ctx.hub), now: now() };
    try {
      const row = await deps.read[c.hub](Number(c.user.id));
      if (!row?.workspace) {
        const why = c.hub === "family" ? "There's no FamilyHub here yet. Start or join a family in FamilyHub on your phone or computer." : `Your ${HUB_NAME[c.hub]} is empty. Open Todo Super App once on your phone or computer to set it up, then refresh.`;
        return send(req, res, { title, body: `${top(c, "more")}<div class="card"><h1>${HUB_NAME[c.hub]}</h1><p>${why}</p>${c.hub === "life" ? `<a class="btn" href="/kindle/hub?to=family">Go to FamilyHub</a>` : `<a class="btn b" href="/kindle/hub?to=life">Go to LifeHub</a>`}<a class="btn" href="/kindle">Refresh</a><a class="btn" href="/kindle/settings">Settings</a></div>` });
      }
      const d = kindleData(c.hub, row.workspace, c.day);
      c = await fill(c, d, boxes(c));
      const made = await make(c, d);
      return send(req, res, { title, every: everyFor(c), look: lookOf(c.k), awake: c.k.awake.wakeLock, ...more, body: deps.connect ? await deps.connect.decorate(req, c, made, path) : made });
    } catch (e: any) {
      console.error("[kindle] read:", e?.message);
      return send(req, res, { title, every: 60, body: `${top(c, "")}<div class="card"><h1>One moment</h1><p>Your list can't be reached right now. Nothing was changed.</p><a class="btn b" href="/kindle">Try again</a></div>` }, 503);
    }
  });
  page("/", "Today", (c, d) => todayPage(c, d, false), {}, undefined, todayBoxes);
  page("/fridge", "Fridge", (c, d) => todayPage(c, d, true), { fridge: true }, undefined, todayBoxes);
  page("/tasks", "Tasks", tasksPage);
  page("/week", "Week", weekPage);
  // WorkHub has no grocery list of its own, so its Grocery tab is LifeHub's.
  page("/grocery", "Shopping", groceryPage, {}, (hub) => (hub === "work" ? "life" : hub));
  r.get("/shop", (_req, res) => res.redirect(303, "/kindle/grocery"));
  page("/more", "More", morePage);
  // The pages the extra boxes open (server/kindleCards.ts). WorkHub's Kindle has none of them: they're LifeHub's there.
  const lifeThere = (hub: Hub): Hub => (hub === "work" ? "life" : hub);
  page("/meals", "Meals", (c, d) => top(c, "more") + mealsPage(cardCtx(c), d.more), {}, lifeThere);
  page("/chart", "Chore chart", (c, d) => top(c, "more") + chartPage(cardCtx(c), d.more), {}, lifeThere);
  page("/read", "Read Later", (c) => top(c, "more") + readListPage(c.x ?? {}), {}, lifeThere, () => ["readlater"]);
  r.get("/read/:id", (req: any, res, next) => (/^[a-z0-9]{8,40}$/.test(String(req.params.id)) ? next() : res.redirect(303, "/kindle/read")));
  page("/read/:id", "Reading", async (c) => {
    const id = /\/read\/([a-z0-9]{8,40})/.exec(c.path)?.[1] || "";
    const item = (c.x?.reads ?? []).find((i) => i.id === id);
    const a = item && sources.article ? await sources.article(Number(c.user.id), id).catch(() => null) : null;
    if (!item || !a) return top(c, "more") + card(`<h1>Read Later</h1><p>${item ? "This article can't be opened right now." : "That article isn't in Read Later any more."}</p><a class="btn" href="/kindle/read">All articles</a>`);
    return readPage(item.title, item.site, a.text, id, c.page);
  }, { every: 0 }, lifeThere, () => ["readlater"]);
  page("/cook", "Cooking mode", (c, d) => top(c, "more") + cookListPage(d.more), {}, lifeThere);
  // Cooking: no refreshing by itself, so the step on screen stays put.
  page("/cook/:id", "Cooking", (c, d) => cookPage(d.more, String(/\/cook\/([\w-]{1,60})/.exec(c.path)?.[1] || ""), c.page), { every: 0 }, lifeThere);
  // Family Photos' photo of the week, for the Kindle's picture (its own pages only; the phone's preview has it inline).
  r.get("/photo", async (req: any, res) => {
    const id = String(req.query.id || "").slice(0, 80);
    const got = sources.photo && id ? await sources.photo.bytes(Number(req.ctx.user.id), id).catch(() => null) : null;
    if (!got) return res.status(404).end();
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.type(got.type).send(got.bytes);
  });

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
    if (deps.connect) { try { await deps.connect.signedOut(req, res); } catch (e: any) { console.error("[kindle] connect sign-out:", e?.message); } }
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
    // Split by hubs shows FamilyHub's and LifeHub's boxes side by side, so a box says which hub it's from.
    const asked: Hub = (b.hub === "life" || b.hub === "family") && c.hub !== "work" ? b.hub : c.hub;
    const hub: Hub = (asked === "work" || c.hub === "work") && (b.a === "grocery" || b.a === "groceryAdd" || b.a === "habit" || b.a === "routine") ? "life" : asked;
    if (hub === "work") { if (tv) save = () => deps.changeWork(uid, tv, c.day); }
    else {
      const [rid, step] = id.split(":");
      const a: KindleAction | null = b.a === "habit" && id ? { action: "habit", id }
        : b.a === "routine" && rid && step ? { action: "routine", id: rid, step }
        : b.a === "groceryAdd" && title ? { action: "groceryAdd", title: title.slice(0, 60) }
        : tv?.action === "add" && b.list ? { action: "addTo", title: tv.title, due, listId: String(b.list).slice(0, 100) } : tv;
      if (a) save = () => (hub === "family" ? deps.changeFamily(uid, a, c.day) : deps.changeLife(uid, a, c.day));
    }
    // Potty Training (shared/pro/potty/kindle.ts): "kid:pee" (poop, try, acc-pee) logs, "kid:sit" and "kid:stop" time
    // a sit, and Undo takes a log back. Never on WorkHub. It's the person's own Potty Training, whichever hub.
    if (b.a === "potty" && c.hub !== "work" && deps.potty) {
      const [kid, what] = id.split(":");
      const nowMs = now(), off = offsetFrom(c.time, nowMs);
      const by = String(c.user?.displayName || c.user?.username || "").split(" ")[0].slice(0, 40);
      const fn = b.undo ? (raw: unknown) => pottyUndoFromKindle(raw, String(b.made || "").slice(0, 60))
        : what === "sit" || what === "stop" ? (raw: unknown) => pottySitFromKindle(raw, { kid, now: nowMs, stop: what === "stop" })
        : (KINDLE_POTTY_KINDS as readonly string[]).includes(what) ? (raw: unknown) => pottyLogFromKindle(raw, { kid, kind: what as KindlePottyKind, now: nowMs, by, id: `k${nowMs.toString(36)}${Math.random().toString(36).slice(2, 7)}` }, off)
        : null;
      if (kid && fn) {
        save = () => deps.potty!.change(uid, fn, uid);
        if (!b.undo && what !== "sit" && what !== "stop") undo = { a: "potty", id };
      }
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
  deps.connect?.routes(r, { send, top: (c) => top(c, "more") });
  r.use((_req, res) => res.redirect(303, "/kindle"));
  app.use("/kindle", r);

  // The phone's live preview (the Kindle Fridge Screen plugin): this account's Today or Fridge page exactly as the
  // Kindle would show it now, with the settings being changed (`s`, before they're saved) or the saved ones.
  app.get("/api/kindle/preview", async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    let user: any = null;
    try { user = token ? (await deps.session(token))?.user ?? null : null; } catch { /* below */ }
    if (!user) return res.status(401).json({ message: "Sign in first." });
    let k: KindleSettings;
    try { k = req.query.s ? cleanKindle(JSON.parse(Buffer.from(String(req.query.s).slice(0, 20000), "base64url").toString("utf8"))) : await settingsOf(Number(user.id)); }
    catch { k = await settingsOf(Number(user.id)); }
    const want = String(req.query.hub || ""), hub: Hub = want === "family" ? "family" : want === "work" && isTeacher(user) ? "work" : "life";
    const fridge = req.query.fridge === "1";
    const at = localTime(k.zone || String(req.query.zone || "").slice(0, 60), now());
    let c: Ctx = { user, key: "", hub, day: at?.day ?? new Date(now()).toISOString().slice(0, 10), time: at?.time ?? "", zoneKnown: true, said: "", path: "/kindle", page: 1, list: "", k, now: now() };
    try {
      const row = await deps.read[hub](Number(user.id));
      let made = card(`<h1>${HUB_NAME[hub]}</h1><p>Open ${HUB_NAME[hub]} once to set it up.</p>`);
      if (row?.workspace) {
        const d = kindleData(hub, row.workspace, c.day);
        c = await fill(c, d, todayBoxes(c), true);
        made = todayPage(c, d, fridge);
      }
      const body = deps.connect ? await deps.connect.preview(c, made, fridge ? "/fridge" : "/") : made;
      res.json({ html: html({ kindle: true, size: k.size >= 0 ? String(k.size) : "1", title: "Preview", body, fridge, look: lookOf(k) }) });
    } catch (e: any) { console.error("[kindle] preview:", e?.message); res.status(503).json({ message: "The preview can't be made right now." }); }
  });
}
