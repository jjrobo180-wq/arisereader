// Very first: a full device storage makes room instead of quietly not saving (lib/roomyStorage.ts).
import "./lib/roomyStorageBoot";
// First: reads and books added since this app copy was built (iPhone apps), before any screen uses the lists.
import "./lib/liveCatalog";
import "./lib/accountStorageBoot";
import "./lib/sampleBoot";
import { isFitApp, isNativeApp, isNotesApp, isReaderApp, isTalkApp, isTrainerApp, isUndercoverApp, nativeAppInfo, nativeFlavor } from "./lib/nativeApp";
import { allowPopups } from "./lib/popupSupport";
import { createRoot } from "react-dom/client";
import { restoreNativeSession } from "./lib/nativeSession";
import { shouldAutoReload } from "@/lib/crashReload";
import App from "./App";
import "./index.css";
import "./login-mobile-fix.css";
import "./keyboard-inset.css";
import "./reader-app.css";
import "./todo-app.css";
import "./quiet-menu.css";
import { installInstantTheme } from "./lib/instantTheme";
installInstantTheme(); // day ⇄ night switches at once, no fading (lib/instantTheme.ts)
import { watchKeyboard } from "./lib/keyboardInset";
import { applyDeviceBottomInset, applyDeviceTopInset, applyTabletInsets, drawsEdgeToEdge } from "./lib/deviceInsets";
import { startReaderNative } from "./lib/readerNative";
import { installNoFullscreen } from "./lib/noFullscreen";
import { installDuoPaneBridge } from "./lib/duoPaneBridge";
import { installMediaUnlock, voiceElement } from "./lib/mediaUnlock";
import { configureAiVoice } from "@/lib/aiVoice";
import { API_BASE } from "@/lib/queryClient";
import { AI_OFF_MESSAGE, askAiConsent, isAiRequest } from "@/lib/aiConsent";
import { listenForNotificationTaps } from "@/lib/notificationTap";

// Cooked draws edge to edge (contentInset "never" in fit/ios-app/capacitor.config.json). Without
// viewport-fit=cover the page stops short of the home indicator and env(safe-area-inset-*) reads 0, so titles
// sit under the Dynamic Island and the tab bar floats above a gray strip.
// The Arise Reader app draws edge to edge too (reader-app.css keeps headers below the clock), and so does Arise Notes.
// In the iPhone and iPad apps the page already fills the screen, and asking WebKit for full screen on top
// (the games, slides, the stand-by clock) crashed the app on iPad: WebKit moves the page to its own window,
// which the app's view controllers don't allow (Arise AAC, a crash report from an iPad, November 2026).
// So in the apps, full screen does nothing and says it worked.
if (isNativeApp()) installNoFullscreen();
// Short messages move above an open pop-up instead of covering its buttons (lib/toastSpot.ts). Loaded after
// startup, so the code every app reads first stays small.
void import("./lib/toastSpot").then((m) => m.installToastSpot()).catch(() => {});
if (isFitApp() || isReaderApp() || isNotesApp() || isUndercoverApp()) {
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp && !/viewport-fit/.test(vp.getAttribute("content") || "")) vp.setAttribute("content", `${vp.getAttribute("content")}, viewport-fit=cover`);
}
if (isReaderApp()) document.documentElement.classList.add("reader-app");
// The Arise Reader iPhone app: everything a little smaller (reader-app.css, html.reader-compact: 90%), so a
// phone shows more of a page, like the App Store's own apps. Done with the type size, never the viewport (see todo-compact).
if (isNativeApp() && nativeFlavor() === "reader") document.documentElement.classList.add("reader-compact");
// Arise Notes on the iPhone: a slightly smaller base size (index.css html.notes-app), so it feels like Apple's own
// apps instead of zoomed in. The viewport itself is left alone (changing it caused stuck zoom while typing).
if (isNotesApp()) document.documentElement.classList.add("notes-app");

// Todo Super App draws edge to edge (contentInset "never" in arisetodo/ios-app/capacitor.config.json): the hub's
// header grows up behind the clock and its bottom bars reach the bottom edge (todo-app.css).
if (isNativeApp() && nativeFlavor() === "todo") {
  const html = document.documentElement;
  html.classList.add("todo-app");
  html.classList.add("todo-edge"); // the app now always draws edge to edge (capacitor.config.json)
  // The strip behind the clock copies whatever is right below it (lib/clockStrip.ts).
  void import("./lib/clockStrip").then((m) => m.installClockStrip()).catch(() => {});
}
// Todo Super App on a phone: everything a touch smaller, so more fits on screen. Done with the type size
// (html.todo-compact in todo-app.css: 93.75%), never with the viewport. Any viewport below 100% (even locked at 93%)
// draws a 16px text box at about 15px, and iPhone zooms the page in when one is tapped. At 100% it has nothing to zoom to.
const todoCompact = isNativeApp() && nativeFlavor() === "todo" && (() => {
  const shortSide = Math.min(window.screen.width, window.screen.height);
  return shortSide > 0 && shortSide < 700;
})();
if (todoCompact) document.documentElement.classList.add("todo-compact");
// The clock's real height on this iPhone (lib/deviceInsets.ts): a Dynamic Island needs about 60px, not 44.
if (isNativeApp() && nativeFlavor() === "todo") applyDeviceTopInset();
if (isNotesApp()) applyDeviceTopInset();
// Arise Reader draws edge to edge too (reader/ios-app/capacitor.config.json), so it gets its phone's own clock space.
// The Educator and Talk apps let iOS inset the page ("automatic"), so the system already does this. Arise AAC
// draws edge to edge since its newest build (eyegazer/ios-app/capacitor.config.json): html.eyegaze-edge, index.css.
// An Arise AAC copy that is still the older build (its page stops at the clock and the home bar) keeps the old way.
if (isNativeApp() && nativeFlavor() === "eyegaze" && drawsEdgeToEdge()) {
  document.documentElement.classList.add("eyegaze-edge");
  applyDeviceTopInset();
  applyDeviceBottomInset();
  applyTabletInsets(); // an iPad: about 24 above and 20 below (the phone sizes above don't know it)
}
// Personal Training draws edge to edge ("never") and pads with env(safe-area-inset-*) itself.
if (isNativeApp() && nativeFlavor() === "reader") { applyDeviceTopInset(); startReaderNative(); }

// Keep Notes at the physical iPhone viewport width. A custom initial-scale=0.9
// made focus/keyboard geometry inconsistent with WKWebView's visual viewport.
// Cooked retains its independent intentional compact layout.
if (isFitApp()) {
  const shortSide = Math.min(window.screen.width, window.screen.height);
  if (shortSide > 0 && shortSide < 700) {
    const scale = 0.9;
    const vp = document.querySelector('meta[name="viewport"]');
    vp?.setAttribute("content", `width=${Math.round(shortSide / scale)}, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, user-scalable=no, viewport-fit=cover`);
    document.documentElement.classList.add("native-zoomed-out", "fit-app");
    applyDeviceTopInset(scale);
  }
}

// iPhone apps: the page is exactly as wide as the screen. If iPhone ever lays the page out wider than the
// screen, the bars and cards run off the edge and the page drags sideways, so the viewport is pinned to the
// screen's own width in pixels. Cooked and Todo Super App are left out: their page is meant to be wider than
// the screen (laid out at 90% / 93%), and pinning it is exactly what made To Do jump to 100% while typing.
if (window.location.protocol === "capacitor:" && !isFitApp()) {
  const meta = () => document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const original = meta()?.getAttribute("content") || "";
  let waiting = false;
  const pin = () => {
    const m = meta();
    if (!m || waiting) return;
    const portrait = window.matchMedia("(orientation: portrait)").matches;
    const wide = Math.min(window.screen.width, window.screen.height);
    if (!portrait || wide < 280 || wide >= 700) { if (original && m.content !== original) m.content = original; return; }
    if (Math.abs(window.innerWidth - wide) < 2) return;
    waiting = true;
    m.content = `width=${wide}, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, shrink-to-fit=no, viewport-fit=cover`;
    setTimeout(() => { waiting = false; }, 400);
  };
  for (const ev of ["resize", "orientationchange", "load", "pageshow"]) window.addEventListener(ev, pin);
  pin(); setTimeout(pin, 300); setTimeout(pin, 1500);
}

// Sound on tablets: the first tap unlocks game sounds and voice lines (lib/mediaUnlock.ts).
installMediaUnlock();
// Spoken lines everywhere use the AI voice, through the one unlocked player.
configureAiVoice({ base: API_BASE, element: voiceElement });

// A pane of the Todo Super App split screen: one shared floating button instead of each pane's own.
installDuoPaneBridge();

// Old personal-account signup links must open the shared A.R.I.S.E. sign-in/
// sign-up screen, never the retired LifeHub signup view.
if (/^(www\.)?(arisetodo|todosuperapp)\.com$/i.test(window.location.hostname) &&
    /^#\/(?:lifehub|to-do)\?mode=signup(?:&|$)/.test(window.location.hash)) {
  window.history.replaceState(null, "", "/app#/signin");
}

// arisereader.com/hub (or /teacher-hub) goes straight to the Arise WorkHub sign-in.
{
  const path = window.location.pathname.replace(/\/+$/, "").toLowerCase();
  if (path === "/hub" || path === "/teacher-hub" || path === "/workhub") {
    window.history.replaceState(null, "", "/" + window.location.search + "#/workhub");
  } else if (path === "/to-do" || path === "/todo" || path === "/arise-todo" || path === "/lifehub") {
    window.history.replaceState(null, "", "/" + window.location.search + "#/lifehub");
  } else if (path === "/buddy" || path === "/ttsbuddy" || path === "/tts-buddy") {
    // TTS Buddy: a child types arisetodo.com/buddy or arisereader.com/buddy on a school laptop. The app lives at /app
    // on both (on arisereader.com, "/" is the Reader homepage for anyone signed out, so a reload there would lose it).
    const appPath = /^(www\.)?(arisetodo|todosuperapp|arisereader)\.com$/i.test(window.location.hostname) ? "/app" : "/";
    window.history.replaceState(null, "", `${appPath}#/buddy`);
  } else if (path === "/tv") {
    // arisetodo.com/tv, the address the Apple TV apps show for signing in. The app's pages live after the "#",
    // so the bare address opened the home page (or the hub) and never the page for typing the TV's code.
    // On arisetodo.com the app itself is at /app ("/" there is the home page).
    // ?code= is a sign-in code; ?k= is a Kindle's "Show me" code (server/kindleLink.ts), kept as code=k:…
    const q = new URLSearchParams(window.location.search);
    const kindle = q.get("k");
    const code = kindle ? `k:${kindle}` : q.get("code");
    const appPath = /^(www\.)?(arisetodo|todosuperapp)\.com$/i.test(window.location.hostname) ? "/app" : "/";
    window.history.replaceState(null, "", `${appPath}#/tv${code ? `?code=${encodeURIComponent(code)}` : ""}`);
  }
}

// The service worker is what lets the Home Screen app show notifications.
if ("serviceWorker" in navigator && window.location.protocol === "https:") {
  window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
  listenForNotificationTaps();
}

// In the iPhone apps, iOS closes an app in the background to free memory, so coming back starts it over.
// The screen you were on is kept (for 12 hours) and opened again, so it feels like you never left.
// (The open app, tab and typed text come back through lib/useStayOnRefresh.)
if (window.location.protocol === "capacitor:") {
  const LAST = "arise-last-hash", LAST_AT = "arise-last-hash-at";
  try {
    const h = window.location.hash;
    const saved = localStorage.getItem(LAST) || "", at = Number(localStorage.getItem(LAST_AT)) || 0;
    if ((!h || h === "#/" || h === "#/signin") && /^#\/[\w\-\/?=&.%]*$/.test(saved) && !/^#\/(signin|join|admin-handoff)/.test(saved) && !/^#\/reader(\/|\?|$)/.test(saved) && Date.now() - at < 12 * 3600_000) window.location.hash = saved;
  } catch { /* nothing kept */ }
  window.addEventListener("hashchange", () => {
    // A tapped reminder's "?go=pills" is a one-time instruction; remembering it would re-open that screen on a later start.
    // Arise Reader is never reopened on its own either: a notification opens it in To Do, but starting the app
    // again should land in your hub, not on the Reader (the Reader apps open on it anyway).
    try { const h = window.location.hash.split(/[?&](?:go|plan|do)=/)[0]; if (h && h !== "#/") { localStorage.setItem(LAST, h); localStorage.setItem(LAST_AT, String(Date.now())); } } catch { /* fine */ }
  });
  // A tap on a To Do widget opens the section (or task) it shows, in its hub (lib/duoFocus.ts).
  void import("@/lib/duoFocus").then((m) => m.listenForWidgetGo()).catch(() => {});
  // A tap on the Link widget opens that site in Safari, whichever hub or screen is open (lib/duoLinks.ts).
  void import("@/lib/duoLinks").then((m) => { if (m.isTodoApp()) { m.listenForWidgetWebLinks(); m.listenForPremiumLinks(); m.listenForAiLinks(); } }).catch(() => {});
  // Siri for the Kindle Fridge Screen: notes, the Kindle list and announcements (lib/kindleLinks.ts).
  void import("@/lib/kindleLinks").then((k) => import("@/lib/duoLinks").then((m) => { if (m.isTodoApp()) k.listenForKindleLinks(); })).catch(() => {});
  // Links to arisetodo.com/mini-apps/<id> open that mini app in the Plugin Store (client/src/lib/miniApps.ts).
  void import("@/lib/miniApps").then((m) => m.listenForMiniAppLinks()).catch(() => {});
}
// When the app is put away at night and first opened in the morning, for the sleep check-in (lib/phoneUse.ts).
void import("@/lib/phoneUse").then((m) => m.installPhoneUse()).catch(() => {});

// No zoom, anywhere: index.html fixes the page at scale 1 (maximum-scale=1, user-scalable=no), which
// stops iPhone zooming in when a text box is tapped. The iPhone apps also hold the web view at 1
// natively (AriseZoomLock / NotesZoomLock). The meta is never changed at run time (except Fit's fixed
// compact scale, set once at start), and fields stay at 16px+ on phones as a third guard.
// A gesture zoom is also cancelled for good measure in browsers that still allow it (Safari's gesture events, which
// only two-finger pinches send). There is no touchmove listener here on purpose: one that can cancel (passive: false)
// on the whole page makes the iPhone wait for the app's JavaScript before every scroll moves, so whenever the app was
// busy for a moment the page froze under the finger (the owner, Dec 28, 2026: "random freeze scrolling").
{
  const stop = (e: Event) => e.preventDefault();
  document.addEventListener("gesturestart", stop, { passive: false });
  document.addEventListener("gesturechange", stop, { passive: false });
}
if (!window.location.hash) {
  window.location.hash = "#/";
}

// A locally bundled iOS build runs on capacitor://localhost rather than the
// production web origin. Route relative API calls to the production backend.
// The backend must explicitly allow the Capacitor origin and credentialed CORS
// for authenticated sessions; this is verified separately before release.
const isAriseTodoNative = window.location.protocol === "capacitor:";
if (isAriseTodoNative && (!window.location.hash || window.location.hash === "#/")) {
  window.location.hash = "#/signin";
}
allowPopups();
const nativeApiOrigin = nativeAppInfo().api;
/** Books' chapters (/reads/<book>/, /classics/<book>/) and covers (/covers/) come from the server in the apps, not inside
 *  them: the app and its live updates stay small, and a new book needs no app update. */
/** Haven City's 3D people, pets and cars (/avatar/, /pets/, /world/) come from the server too: the To Do app leaves
 *  them out (.github/scripts/prune_todo_bundle.sh) and its Haven City plugin loads them like book covers. */
const SERVER_FILES = /^\/(reads|classics|covers|plugin-shots)\/[a-z0-9-]+\/|^\/(avatar|pets|world)\//;
function resolveNativeApiUrl(url: string): string {
  if (!isAriseTodoNative) return url;
  // three.js asks for its models with full addresses (capacitor://localhost/avatar/…): the same files, from the server.
  const path = url.startsWith(window.location.origin + "/") ? url.slice(window.location.origin.length) : url;
  if (!(path.startsWith("/api/") || SERVER_FILES.test(path))) return url;
  return nativeApiOrigin + path;
}

// Pictures and media from the server (book covers: <img src="/api/book-cover/…">) load the same way:
// in the app a short "/api/…" address would point inside the app, where they aren't.
if (isAriseTodoNative) {
  const ATTRS = ["src", "poster"];
  const fix = (el: Element) => {
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && (v.startsWith("/api/") || SERVER_FILES.test(v))) el.setAttribute(a, nativeApiOrigin + v); }
  };
  // Also the pictures inside a book's chapters (/reads/<book>/img/…), which come from the server.
  const sweep = (root: ParentNode) => root.querySelectorAll?.('img[src^="/api/"], video[src^="/api/"], audio[src^="/api/"], source[src^="/api/"], video[poster^="/api/"], img[src^="/reads/"], img[src^="/classics/"], img[src^="/covers/"], img[src^="/plugin-shots/"]').forEach(fix);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes") fix(m.target as Element);
      else m.addedNodes.forEach((n) => { if (n.nodeType === 1) { fix(n as Element); sweep(n as Element); } });
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRS });
}

// Global fetch wrapper: a page load that briefly gets 401 (session store catching up) or 503 (server
// restarting during a deploy) is tried again. Only reads (GET) are retried, so a sign-in, a save or a
// submitted form is never sent twice; a wrong password is answered at once and counts once.
const originalFetch = window.fetch;
// A sign-in that has stopped working (signed out elsewhere, expired) is noticed while the app stays open:
// two 401s in a row on requests that carried a sign-in ask the sign-in check to run again (AuthContext).
let authed401s = 0, lastSessionCheck = 0;
window.fetch = async function(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = String(init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const target = resolveNativeApiUrl(url);
  const requestInput = target === url ? input : target;
  const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
  // The iPhone apps ask before the first AI request sends anything to an outside AI company.
  if (isNativeApp() && isAiRequest(method, url) && !(await askAiConsent())) {
    return new Response(JSON.stringify({ code: "ai_consent", message: AI_OFF_MESSAGE }), { status: 403, headers: { "Content-Type": "application/json" } });
  }
  const readsApi = method === "GET" && /\/api\//.test(url) && !/\/api\/(login|logout|auth\/)/.test(url);
  const retries = readsApi ? 2 : 0;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await originalFetch(requestInput, isAriseTodoNative && target !== url ? { ...init, credentials: "include" } : init);
      if (headers.has("Authorization") && /\/api\//.test(url) && !/\/api\/(login|logout|me|auth\/)/.test(url)) {
        if (res.status === 401) {
          if (++authed401s >= 2 && Date.now() - lastSessionCheck > 30_000) { lastSessionCheck = Date.now(); authed401s = 0; window.dispatchEvent(new Event("arise:session-check")); }
        } else authed401s = 0;
      }
      const transient = res.status === 503 || (res.status === 401 && headers.has("Authorization") && attempt < 1);
      if (transient && attempt < retries) {
        await new Promise(r => setTimeout(r, 700));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) { await new Promise(r => setTimeout(r, 700)); continue; }
      throw err;
    }
  }
};

// Sheets that sit at the bottom of the screen move up above the phone's keyboard while it's open.
watchKeyboard();

// Real photos on every A.R.I.S.E. Original cover (client/src/lib/readPhotos.ts).
// Loaded after the page starts: it carries every story's details, which the first screen doesn't need.
// A screen's stylesheet pulls its font from Google Fonts. When that is blocked (a school or work
// network, an ad blocker, no internet for a moment) the browser reports the whole stylesheet as
// failed, and the screen's code stopped there: LifeHub showed "Something went wrong". Carry on
// without it instead — the screen just uses the fallback font. (A failed script still counts.)
window.addEventListener("vite:preloadError", (event) => {
  const message = String((event as Event & { payload?: { message?: string } }).payload?.message || "");
  if (/preload CSS/i.test(message)) { event.preventDefault(); return; }
  // A screen's code from before the last update is gone: reload once to get the new version, instead of
  // letting the screen crash into "Something went wrong" (ErrorBoundary's shouldAutoReload keeps it to once a minute).
  if (shouldAutoReload(location.hash || location.pathname, Date.now())) { event.preventDefault(); window.location.reload(); }
});
// In the iPhone app, a sign-in the web view lost (force-closed, or an update) comes back from the keychain before the
// app draws (lib/nativeSession.ts); everywhere else this doesn't wait at all.
void restoreNativeSession().finally(() => createRoot(document.getElementById("root")!).render(<App />));
// Only where the 5-Minute Reads' covers can show: the apps that open straight into their own screens
// (Cooked, Personal Training, Notes, Talk, Undercover) never show them, and loading the story list (411 KB), asking
// Wikipedia for photos and watching every change on the page cost them for nothing.
if (!(isFitApp() || isTrainerApp() || isNotesApp() || isUndercoverApp() || isTalkApp())) {
  void import("./lib/readPhotos").then((m) => m.installReadPhotos()).catch(() => { /* covers keep their drawings */ });
}
