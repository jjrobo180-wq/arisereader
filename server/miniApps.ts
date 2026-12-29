// Mini apps on arisetodo.com (shared/webPlugins.ts says what they are and why App Store guideline 4.7 allows them).
// Each one is a file in server/miniApps/ (a listing and one HTML page), added to MINI_APPS below; a merge to master
// deploys it to the server and it's in every phone's Plugin Store the next time the store opens, with no app update.
//
//   GET  /api/mini-apps                    everyone (kept 2 minutes): the listings
//   GET  /api/mini-apps/:id/page           the page, with window.arise and its rules added, for the app to keep offline
//   GET  /mini-apps/:id/run                the same page on the web, its rules (no connections) also as headers
//   GET  /mini-apps                        the public index of every mini app (guideline 4.7.4), with universal links
//   GET  /mini-apps/:id                    one mini app's public page; on an iPhone with Arise, the link opens the app
//   POST /api/mini-apps/:id/report         signed in: "Report a problem" (kept for the admin, guideline 4.7.1)
//   GET  /.well-known/apple-app-site-association   the universal links for /mini-apps/* (the app's Associated Domains)
// Registered from registerHubTemplateRoutes (server/hubTemplates.ts), which the server already calls.
import type { Express, RequestHandler } from "express";
import { cleanMiniApp, MINI_CSP, withSdk, type MiniApp } from "../shared/webPlugins";
import { FOCUS_TIMER } from "./miniApps/focusTimer";

type Entry = { app: unknown; html: string };
/** Every mini app, newest last. Add one: a file in server/miniApps/ and a line here. */
export const MINI_APPS: Entry[] = [FOCUS_TIMER];
export const APP_ID = "6TYWWNKX6P.com.arisereader.arisetodo";
export const MINI_REPORTS_KEY = "mini_app_reports";

export function miniCatalog(): { app: MiniApp; html: string }[] {
  const seen = new Set<string>();
  return MINI_APPS.map((e) => ({ app: cleanMiniApp(e.app), html: e.html })).filter((e): e is { app: MiniApp; html: string } => !!e.app && !seen.has(e.app.id) && !!seen.add(e.app.id));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;font:16px/1.5 -apple-system,system-ui,sans-serif;background:#faf9f7;color:#1d1b1a}main{max-width:760px;margin:0 auto;padding:32px 20px}a{color:#4338ca}
h1{font-size:28px;margin:0 0 6px}ul{list-style:none;padding:0}li{background:#fff;border:1px solid #ece8e3;border-radius:16px;padding:14px 16px;margin:10px 0}.tag{font-size:12px;color:#6e6763}
.run{width:100%;height:640px;border:1px solid #ece8e3;border-radius:16px;background:#fff}</style></head><body><main>${body}</main></body></html>`;

export type MiniDeps = { getSetting(key: string): Promise<string>; upsertSetting(key: string, value: string): Promise<void> };
export function registerMiniAppRoutes(app: Express, auth: RequestHandler, deps: MiniDeps) {
  app.get("/api/mini-apps", (_req, res) => {
    res.set("Cache-Control", "public, max-age=120");
    res.json({ apps: miniCatalog().map((e) => e.app) });
  });
  app.get("/api/mini-apps/:id/page", (req, res) => {
    const e = miniCatalog().find((x) => x.app.id === String(req.params.id));
    if (!e) return res.status(404).json({ message: "That plugin isn't here." });
    res.set("Cache-Control", "no-cache");
    res.json({ id: e.app.id, version: e.app.version, html: withSdk(e.html) });
  });
  app.get("/mini-apps/:id/run", (req, res) => {
    const e = miniCatalog().find((x) => x.app.id === String(req.params.id));
    if (!e) return res.status(404).type("text/plain").send("That plugin isn't here.");
    res.set({ "Content-Security-Policy": MINI_CSP, "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
    res.type("html").send(withSdk(e.html));
  });
  app.get("/mini-apps", (_req, res) => {
    const list = miniCatalog().map((e) => e.app);
    res.type("html").send(page("Plugins by Arise", `<h1>Plugins by Arise</h1><p>Plugins made by Arise for the Todo Super App (HTML5 plug-ins, App Store guideline 4.7). Each runs sealed off: no internet, no access to your other data, and every one is rated 4+. Open one on an iPhone with Todo Super App to use it in the app.</p>
<ul>${list.map((a) => `<li><a href="/mini-apps/${a.id}"><b>${esc(a.name)}</b></a><br>${esc(a.tagline)}<br><span class="tag">${esc(a.category)} · Rated ${a.age} · Version ${a.version}</span></li>`).join("")}</ul>`));
  });
  app.get("/mini-apps/:id", (req, res) => {
    const a = miniCatalog().find((x) => x.app.id === String(req.params.id))?.app;
    if (!a) return res.status(404).type("html").send(page("Not found", `<h1>That plugin isn't here.</h1><p><a href="/mini-apps">See every plugin</a></p>`));
    res.type("html").send(page(a.name, `<p><a href="/mini-apps">All plugins</a></p><h1>${esc(a.name)}</h1><p>${esc(a.description)}</p><p class="tag">${esc(a.category)} · Rated ${a.age} · Made by Arise</p>
<iframe class="run" title="${esc(a.name)}" src="/mini-apps/${a.id}/run" sandbox="allow-scripts allow-forms"></iframe>`));
  });
  app.post("/api/mini-apps/:id/report", auth, async (req: any, res) => {
    const id = String(req.params.id);
    if (!miniCatalog().some((x) => x.app.id === id)) return res.status(404).json({ message: "That plugin isn't here." });
    const why = String(req.body?.why ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
    let list: unknown[] = [];
    try { list = JSON.parse((await deps.getSetting(MINI_REPORTS_KEY)) || "[]"); } catch { list = []; }
    list = [...(Array.isArray(list) ? list : []), { id, why, user: req.user?.id ?? null, at: Date.now() }].slice(-500);
    await deps.upsertSetting(MINI_REPORTS_KEY, JSON.stringify(list));
    res.json({ ok: true, message: "Thanks. Arise will look at it soon." });
  });
  app.get("/.well-known/apple-app-site-association", (_req, res) => {
    res.type("application/json").json({ applinks: { apps: [], details: [{ appIDs: [APP_ID], appID: APP_ID, components: [{ "/": "/mini-apps/*" }, { "/": "/mini-apps" }], paths: ["/mini-apps", "/mini-apps/*"] }] } });
  });
}
