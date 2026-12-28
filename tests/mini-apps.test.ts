// Mini apps (Dec 28, 2026): HTML5 plug-ins by Arise, hosted on arisetodo.com, in every phone's Plugin Store with no
// app update, keeping App Store guideline 4.7's rules (shared/webPlugins.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanMiniApp, cleanMiniMessage, MINI_CSP, withSdk } from "../shared/webPlugins";
import { APP_ID, miniCatalog, registerMiniAppRoutes } from "../server/miniApps";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a listing must be rated 4+ and have a proper id, name and line", () => {
  const ok = cleanMiniApp({ id: "focus-timer", name: "Focus Timer", tagline: "Work in blocks.", category: "Productivity", color: "#e2553b" })!;
  assert.equal(ok.age, "4+"); assert.deepEqual(ok.hubs, ["life", "work", "family"]);
  assert.equal(cleanMiniApp({ id: "x-y", name: "A", tagline: "B", age: "17+" }), null, "nothing above 4+ (4.7.5)");
  assert.equal(cleanMiniApp({ id: "Bad Id!", name: "A", tagline: "B" }), null);
  assert.equal(cleanMiniApp({ id: "ab", name: "", tagline: "B" }), null);
});

test("a mini app can only ask for its own data, a message or its title (4.7.2, 4.7.3)", () => {
  assert.deepEqual(cleanMiniMessage({ arise: 1, n: 3, type: "get", key: "log" }), { arise: 1, n: 3, type: "get", key: "log" });
  assert.equal(cleanMiniMessage({ arise: 1, n: 1, type: "native", key: "camera" }), null);
  assert.equal(cleanMiniMessage({ arise: 1, n: 1, type: "get", key: "../tasks" }), null);
  assert.equal(cleanMiniMessage({ type: "get", key: "x" }), null);
  assert.match(MINI_CSP, /connect-src 'none'/); assert.match(MINI_CSP, /default-src 'none'/); assert.doesNotMatch(MINI_CSP, /https?:/);
  const page = withSdk("<!doctype html><html><head><title>x</title></head><body></body></html>");
  assert.match(page, /<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'/); assert.match(page, /window\.arise=\{get:/);
});

test("the server lists them, serves each page with its rules, and the public index with universal links (4.7.4)", async () => {
  const routes: Record<string, any> = {};
  const settings = new Map<string, string>();
  const app: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h.at(-1)), post: (p: string, ...h: any[]) => (routes[`POST ${p}`] = h.at(-1)) };
  registerMiniAppRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); } });
  const call = async (key: string, req: any = {}) => { const out: any = { code: 200, headers: {} }; const res: any = { set(h: any, v?: any) { Object.assign(out.headers, typeof h === "string" ? { [h]: v } : h); return res; }, status(c: number) { out.code = c; return res; }, type(t: string) { out.type = t; return res; }, json(b: any) { out.body = b; return res; }, send(b: any) { out.body = b; return res; } }; await routes[key]({ params: {}, body: {}, ...req }, res); return out; };
  const list = await call("GET /api/mini-apps");
  assert.ok(list.body.apps.some((a: any) => a.id === "focus-timer"));
  const pageJson = await call("GET /api/mini-apps/:id/page", { params: { id: "focus-timer" } });
  assert.match(pageJson.body.html, /Content-Security-Policy/); assert.match(pageJson.body.html, /window\.arise=/);
  const run = await call("GET /mini-apps/:id/run", { params: { id: "focus-timer" } });
  assert.equal(run.headers["Content-Security-Policy"], MINI_CSP);
  const index = await call("GET /mini-apps");
  assert.match(index.body, /href="\/mini-apps\/focus-timer"/); assert.match(index.body, /Rated 4\+/);
  const one = await call("GET /mini-apps/:id", { params: { id: "focus-timer" } });
  assert.match(one.body, /sandbox="allow-scripts allow-forms"/); assert.doesNotMatch(one.body, /allow-same-origin/);
  const aasa = await call("GET /.well-known/apple-app-site-association");
  assert.equal(aasa.body.applinks.details[0].appIDs[0], APP_ID); assert.deepEqual(aasa.body.applinks.details[0].paths, ["/mini-apps", "/mini-apps/*"]);
  assert.equal((await call("POST /api/mini-apps/:id/report", { params: { id: "nope" } })).code, 404);
  const rep = await call("POST /api/mini-apps/:id/report", { params: { id: "focus-timer" }, body: { why: "the timer skipped" }, user: { id: 7 } });
  assert.equal(rep.body.ok, true); assert.match(settings.get("mini_app_reports")!, /the timer skipped/);
});

test("every mini app's page keeps to the rules: no internet, no outside files, only window.arise", () => {
  assert.ok(miniCatalog().length >= 1);
  for (const { app, html } of miniCatalog()) {
    assert.doesNotMatch(html, /\bfetch\(|XMLHttpRequest|WebSocket|EventSource|navigator\.sendBeacon|importScripts/, app.id);
    assert.doesNotMatch(html, /\b(src|href)=["']https?:/i, `${app.id} loads nothing from elsewhere`);
    assert.doesNotMatch(html, /window\.parent\.(document|location)|top\.location|webkit\.messageHandlers|Capacitor/, app.id);
    assert.ok(html.length < 400_000);
  }
});

test("the app runs them sealed off, lists them in the store, opens their links, and the build turns on universal links", () => {
  const host = read("client/src/components/mini-apps/MiniAppHost.tsx");
  assert.match(host, /sandbox="allow-scripts allow-forms"/); assert.doesNotMatch(host, /allow-same-origin/);
  assert.match(host, /if \(!frame\.current \|\| e\.source !== frame\.current\.contentWindow\) return;/);
  assert.match(host, /data-testid="mini-app-report"/);
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /Mini apps by Arise/); assert.match(store, /\{miniApp && <MiniAppHost app=\{miniApp\}/);
  assert.match(read("client/src/main.tsx"), /m\.listenForMiniAppLinks\(\)/);
  const wf = read(".github/workflows/arisetodo-signed-release.yml");
  assert.match(wf, /APP_GROUPS ASSOCIATED_DOMAINS\n/); assert.match(wf, /string applinks:arisetodo\.com/);
  assert.match(read("store/com.arisereader.arisetodo/review-note.txt"), /Mini apps \(guideline 4\.7\)/);
});
