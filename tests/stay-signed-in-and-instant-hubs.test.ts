// Dec 2, 2026: the iPhone app kept signing the owner out after an update or a force close, switching hubs flashed a
// blank screen, six apps moved to Premium, and there's one Sheets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(f, "utf8");

test("the sign-in is kept in the iPhone's keychain and put back before the app draws", () => {
  const swift = read("native/arise-widgets/ios/Sources/AriseWidgetsPlugin/AriseWidgetsPlugin.swift");
  for (const m of ["saveSession", "readSession", "clearSession"]) assert.match(swift, new RegExp(`CAPPluginMethod\\(name: "${m}"`), m);
  assert.match(swift, /kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly/);
  const auth = read("client/src/context/AuthContext.tsx");
  assert.match(auth, /saveSessionBackup\(data\); keepNativeSession\(data\);/, "saved with the sign-in");
  assert.match(auth, /clearSessionBackup\(\);\n\s*keepNativeSession\(null\);/, "cleared on sign-out");
  const main = read("client/src/main.tsx");
  assert.match(main, /void restoreNativeSession\(\)\.finally\(\(\) => createRoot/, "put back before the first draw");
  const ns = read("client/src/lib/nativeSession.ts");
  assert.match(ns, /if \(!native\(\) \|\| readSessionBackup\(\)\) return;/, "no wait when the web view still has it, or off the iPhone");
});

test("a database hiccup answers 'try again' (503), never 'signed out' (401)", () => {
  const routes = read("server/routes.ts");
  assert.match(routes, /try \{ session = await storage\.getSessionOrThrow\(token\); \}\s*catch \(e: any\) \{[\s\S]*?status\(503\)/);
  const storage = read("server/storage.ts");
  assert.match(storage, /async getSession\(token: string\) \{\n\s*try \{ return await this\.getSessionOrThrow\(token\); \} catch \{ return null; \}/);
  assert.match(storage, /throw new Error\(`database unavailable/);
  const auth = read("client/src/context/AuthContext.tsx");
  assert.match(auth, /if \(res\.status === 401 \|\| res\.status === 403\)/, "only 401 and 403 sign the app out");
});

test("switching hubs opens on the saved copy at the first draw, and the wait (if any) covers the whole screen", () => {
  const life = read("client/src/lib/useTodoCloud.ts");
  assert.match(life, /const \[loaded, setLoaded\] = useState\(!!first\);/);
  const work = read("client/src/components/teacher-hub/useHubWorkspace.ts");
  assert.match(work, /const \[loaded, setLoaded\] = useState\(!!first\);/);
  assert.match(read("client/src/lib/hubBackdrop.tsx"), /className="fixed inset-0 z-\[45\]/);
});

test("Premium: Arise Intelligence, Money, Arise Wiki, Arise Movies, Fidget Spinners, Wartime; one Sheets", async () => {
  const { pluginsFor, pluginTier } = await import("../shared/pluginStore");
  for (const hub of ["life", "work"] as const) {
    const list = pluginsFor(hub, { teacher: true });
    for (const name of ["AI Assistant (Ari)", "Movie & Show Trailers", "Fidget Spinners", "World War II, Day by Day"]) {
      const p = list.find((x) => x.name === name);
      assert.ok(p, `${hub}: ${name}`);
      assert.equal(pluginTier(p!), "premium", `${hub}: ${name}`);
    }
  }
  const life = pluginsFor("life", { teacher: true });
  for (const id of ["life-wiki", "life-moneyhub"]) assert.equal(pluginTier(life.find((x) => x.id === id)!), "premium", id);
  assert.equal(life.filter((p) => /\bsheets\b/i.test(p.name) && p.target.kind !== "kit").length, 1, "one Sheets in the gallery");
  assert.ok(!life.some((p) => p.id === "life-sheets"));
  assert.ok(pluginsFor("life", { teacher: true, includeRetired: true }).some((p) => p.id === "life-sheets"), "still removable by anyone who has it");
});

test("switching hubs: no white bar at the top (the strip behind the clock keeps the hub's color)", () => {
  const b = readFileSync("client/src/lib/nativeBackdrop.ts", "utf8");
  assert.match(b, /useLayoutEffect\(\(\) => \{\n\s*const me = \+\+painter;/, "painted before the arriving hub draws");
  assert.match(b, /let shown = "";\n\s*apply\(\);/);
  assert.match(b, /if \(painter === me\) \{ html\.style\.backgroundColor = before\[0\]/, "the leaving hub doesn't put the light color back when another hub took over");
});

test("the A.R.I.S.E. plugins are named Arise now, and a saved shortcut picks up the new name; the assistant is Ari", async () => {
  const { pluginsFor } = await import("../shared/pluginStore");
  for (const hub of ["life", "work"] as const) {
    const list = pluginsFor(hub, { teacher: true, includeRetired: true });
    assert.ok(!list.some((p) => /A\.R\.I\.S\.E\./.test(`${p.name} ${p.tagline} ${p.description}`)), hub);
    for (const n of ["Arise Sheets", "Arise Docs", "Arise Slides", "Night Clock & Sleep Sounds"]) assert.ok(list.some((p) => p.name === n), `${hub}: ${n}`);
  }
  const { cleanShortcut } = await import("../shared/hubShortcut");
  assert.deepEqual(cleanShortcut({ kind: "open", id: "office-app-work-office-sheet", label: "A.R.I.S.E. Sheets" }), { kind: "open", id: "office-app-work-office-sheet", label: "Arise Sheets" });
  const { ASSISTANT_SYSTEM, LOCAL_SYSTEM } = await import("../shared/lifeAssistant");
  assert.match(ASSISTANT_SYSTEM, /^You are Ari, the personal assistant in Arise Intelligence/);
  assert.match(LOCAL_SYSTEM, /^You are Ari \(Arise Intelligence\)/);
  assert.match(readFileSync("client/src/components/LifeAssistant.tsx", "utf8"), /What can I do\?/);
});

// Switching hubs took seconds in the iPhone app (Dec 5, 2026): every hub's code and saved copy, your own hubs' too,
// are made ready ahead, in the app one thing at a time, spaced out, so the first taps never freeze.
test("every hub is made ready ahead, in the app too, your own hubs included", () => {
  const app = read("client/src/App.tsx");
  assert.ok(!app.includes("if (!hubAdult || isNativeApp()) return;"), "the app no longer skips it");
  assert.match(app, /const steps = \[\(\) => AriseTodo\.preload\(\), \(\) => TeacherHub\.preload\(\), \(\) => FamilyHub\.preload\(\), data\];/);
  assert.match(app, /steps\.forEach\(\(step, i\) => after\(i \* 1500, step\)\);/);
  assert.match(app, /x\.base === "work" \? work\.prefetchWorkSpace\(hubUserId, token, x\.id\) : life\.prefetchLifeSpace\(hubUserId, token, x\.id\)/);
  assert.match(read("client/src/lib/useTodoCloud.ts"), /export function prefetchLifeSpace\(/);
  assert.match(read("client/src/components/teacher-hub/useHubWorkspace.ts"), /export function prefetchWorkSpace\(/);
});

// Leaving Lilac kept its purple behind the clock (Dec 5, 2026): the strip is repainted when the style changes.
test("the strip behind the clock follows a change of style", () => {
  const bd = read("client/src/lib/nativeBackdrop.ts");
  assert.match(bd, /attributeFilter: \["class", "style", "data-phone-look", "data-quiet-look", "data-spot-top"\]/);
  assert.match(bd, /html\.style\.backgroundColor = before\[0\]; body\.style\.backgroundColor = before\[1\];\n\s+(?:const|let) hex = shownBackground\(el\) \|\| solidBackground\(el\);/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(f), /useNativeBackdrop\(hubRootRef, \[night, layout\.theme, layout\.menuLook,/, f);
});
