// Wartime, every day: any war day as it was lived, from Wikipedia's month page, written once and kept for everyone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { daySection, cultureLines, inWar, monthPage, prevMonth, readDayLife, registerWartimeDayRoutes, plainWiki } from "../server/wartimeDay";

const PAGE = `The following events occurred in September 1939.
==[[September 1]], [[1939]] (Friday)==
*[[Germany]] [[Invasion of Poland|invaded Poland]] at 4:45 a.m.<ref>{{cite news|title=x}}</ref>
*The BBC Television Service was shut down.
==September 2, 1939 (Saturday)==
*Britain passed the [[National Service (Armed Forces) Act 1939]].
*''The Women'' was playing in cinemas across the United States.
==September 10, 1939 (Sunday)==
*Canada declared war on Germany.`;

test("finds one day's entries, and not the 10th for the 1st", () => {
  const one = daySection(PAGE, "1939-09-01");
  assert.match(one, /Germany invaded Poland at 4:45/);
  assert.match(one, /BBC Television Service/);
  assert.doesNotMatch(one, /National Service|cite news|<ref/);
  assert.match(daySection(PAGE, "1939-09-02"), /National Service \(Armed Forces\) Act 1939/);
  assert.match(daySection(PAGE, "1939-09-10"), /Canada declared war/);
  assert.equal(daySection(PAGE, "1939-09-03"), "");
});

test("culture lines: films, radio, sport", () => {
  assert.match(cultureLines(PAGE), /The Women was playing in cinemas/);
  assert.doesNotMatch(cultureLines(PAGE), /Canada declared war/);
  assert.equal(plainWiki("[[Wizard of Oz (1939 film)|The Wizard of Oz]] premiered"), "The Wizard of Oz premiered");
});

test("only war days; month pages", () => {
  assert.ok(inWar("1939-09-01") && inWar("1945-09-02") && !inWar("1939-08-31") && !inWar("1945-09-03") && !inWar("x"));
  assert.equal(monthPage("1941-12-07"), "December 1941");
  assert.equal(prevMonth("1942-01-15"), "1941-12-01");
  assert.equal(prevMonth("1939-09-01"), "1939-08-01");
});

test("reads the AI's write-up and drops an empty one", () => {
  const ok = readDayLife(JSON.stringify({ headline: "Britain gets ready", war: ["Poland fights on."], america: [], britain: ["Blackout tonight."], world: [], culture: ["The Women is in cinemas."], scene: "You draw the blackout curtains." }), "1939-09-02", "src");
  assert.equal(ok?.headline, "Britain gets ready");
  assert.deepEqual(ok?.culture, ["The Women is in cinemas."]);
  assert.equal(readDayLife("{}", "1939-09-02", "src"), null);
  assert.equal(readDayLife("not json", "1939-09-02", "src"), null);
});

test("the route: written once from that day's entries, then kept for everyone", async () => {
  const routes: Record<string, any> = {};
  const app: any = { get: (path: string, _auth: any, fn: any) => { routes[path] = fn; } };
  const store = new Map<string, string>();
  const settings = { getSetting: async (k: string) => store.get(k) ?? null, upsertSetting: async (k: string, v: string) => { store.set(k, v); } };
  let asked = 0, sent = "";
  const ask = async (messages: { role: string; content: string }[]) => {
    asked++; sent = messages[1].content;
    return JSON.stringify({ headline: "Britain gets ready", war: ["x"], america: [], britain: ["Blackout."], world: [], culture: [], scene: "You wait." });
  };
  const fetched: string[] = [];
  const fetchFn: any = async (url: string) => { fetched.push(url); return new Response(JSON.stringify({ parse: { wikitext: PAGE } }), { status: 200 }); };
  registerWartimeDayRoutes(app, (_q: any, _s: any, n: any) => n(), settings, { ask, fetch: fetchFn });
  const call = async (date: string) => {
    let body: any, code = 200;
    const res: any = { set() { return res; }, status(c: number) { code = c; return res; }, json(b: any) { body = b; return res; } };
    await routes["/api/wartime/day"]({ query: { date }, user: { role: "adult" } }, res);
    return { code, body };
  };
  const a = await call("1939-09-02");
  assert.equal(a.body.life.headline, "Britain gets ready");
  assert.match(sent, /National Service/);
  assert.ok(fetched.some((u) => u.includes("September%201939")) && fetched.some((u) => u.includes("August%201939")));
  await call("1939-09-02");
  assert.equal(asked, 1, "kept, not written again");
  assert.equal((await call("1950-01-01")).code, 400);
});

test("Wartime shows Life on this day in the Today tab and the Reader, in every hub", () => {
  const ui = readFileSync(new URL("../client/src/components/Wartime.tsx", import.meta.url), "utf8");
  assert.match(ui, /function LifeOnThisDay/);
  assert.match(ui, /<LifeOnThisDay story=\{story\} life=\{life\} \/>/);
  assert.match(ui, /kind: "scene"/);
  assert.match(ui, /api\/wartime\/day\?date=/);
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /registerWartimeDayRoutes\(app, authMiddleware/);
  assert.match(readFileSync(new URL("../client/src/pages/AriseTodo.tsx", import.meta.url), "utf8"), /<Wartime /);
  assert.match(readFileSync(new URL("../client/src/pages/TeacherHub.tsx", import.meta.url), "utf8"), /<Wartime /);
});
