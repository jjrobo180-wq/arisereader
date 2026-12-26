// Dec 1, 2026: the split screen's sides are signed in as the app (and can't sign it out), night mode is one setting for
// every hub, and the hub switch sits in the same spot in LifeHub, FamilyHub and WorkHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(f, "utf8");

test("a split-screen side takes the sign-in from the app around it, and never writes or clears it", () => {
  const auth = read("client/src/context/AuthContext.tsx");
  assert.match(auth, /if \(inSplitPane\(\)\) return;/, "a side never saves or clears the saved sign-in");
  assert.match(auth, /const fromApp = appSession\(\);\n\s*if \(fromApp\) return fromApp;/);
  assert.match(auth, /\(window as any\)\.__ariseAuth = user && token \? \{ user, token \} : null/);
  assert.match(auth, /window\.parent\.postMessage\(\{ type: PANE_AUTH_ASK \}/);
  assert.match(auth, /isLoading: isLoading \|\| waitingForApp,/, "no sign-in page while it waits for the app");
  const split = read("client/src/pages/DuoSplit.tsx");
  assert.match(split, /type: PANE_AUTH, \.\.\.auth\.current/);
  assert.match(split, /!ours\(e\.source\)/, "only our own two frames get it");
});

test("the split screen stays below the clock and above the Home bar, in the hubs' color", () => {
  const split = read("client/src/pages/DuoSplit.tsx");
  // The app's own clock room (--sat): the phone's env() can read 0 in the edge-to-edge app (tests/iphone-screens.test.ts).
  assert.match(split, /pt-\[var\(--sat,env\(safe-area-inset-top\)\)\]/);
  assert.match(split, /pb-\[env\(safe-area-inset-bottom\)\]/);
  assert.match(split, /const strip = night \? "#111a2e" : "#f6f7fc";/);
  assert.match(read("client/src/lib/nativeBackdrop.ts"), /if \(window\.self !== window\.top\) return;/, "a side doesn't paint the strips");
});

test("night mode is one setting for every hub", async () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  (globalThis as any).window = { dispatchEvent() {}, addEventListener() {} };
  (globalThis as any).Event = class { constructor(public type: string) {} };
  const { readNight, writeNight, setSameBothHubs, withSharedLook } = await import("../client/src/lib/sharedLook");
  setSameBothHubs(false); // even with the theme kept apart per hub
  writeNight("life", true);
  assert.equal(readNight("work"), true);
  writeNight("work", false);
  assert.equal(readNight("life"), false);
  // FamilyHub's layout is the family's: someone else's night choice in it doesn't switch yours.
  withSharedLook({ night: true, lookAt: "2099-01-01T00:00:00Z" } as any);
  assert.equal(readNight("life"), false);
  const app = read("client/src/pages/AriseTodo.tsx");
  assert.match(app, /withSharedLook\(cleanLifeLayout\(family\.layout, pinnableApps\.map\(\(p\) => p\.id\)\), familySpace \? undefined : "life"\)/);
  assert.match(app, /if \(!familySpace\) setFamily\(\(f\) => \(\{ \.\.\.f, layout: withNight/);
});

test("the hub switch sits in the same spot in every hub", () => {
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /<div className="flex shrink-0 items-center gap-1\.5 sm:gap-2">\n\s*\{\/\* The To-Do Admin/);
  assert.match(work, /<span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-xl shadow-\[0_5px_14px_#6d5ce72b\]"><HubMark tone="work"/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /<span className="flex h-8 w-8 shrink-0 overflow-hidden rounded-xl shadow-\[0_5px_14px_#6d5ce72b\]"><HubMark tone=\{familySpace \? "family" : "life"\}/);
  const family = read("client/src/pages/FamilyHub.tsx");
  assert.match(family, /<HubSwitch current="family" night=\{night\} \/><span aria-hidden className="h-11 w-11" \/><span aria-hidden className="h-11 w-11" \/><span aria-hidden className="h-11 w-11" \/>/);
});

test("split screen: each side leaves no clock room of its own, and keeps the Work / Life / Family switch (Dec 1, 2026)", () => {
  const css = readFileSync("client/src/todo-app.css", "utf8");
  assert.match(css, /html\.todo-edge\[data-duo-pane\] \{ --sat: 0px; --sab: 0px; \}/, "the split screen leaves the clock's room once, not again on each side");
  const index = readFileSync("client/src/index.css", "utf8");
  assert.doesNotMatch(index, /html\[data-duo-pane\] \[data-testid="hub-todo-switch"\] \{ display: none/, "the hub switch shows on each side");
  const sw = readFileSync("client/src/components/HubSwitch.tsx", "utf8");
  assert.match(sw, /if \(inDuoPane\(\) && !hash\.startsWith\("#\/hub\/"\)\) \{[\s\S]*?window\.parent\.postMessage\(msg/, "on a side, the split screen changes what that side shows");
  const split = readFileSync("client/src/pages/DuoSplit.tsx", "utf8");
  assert.match(split, /m\.type !== DUO_SWITCH_MESSAGE/);
  assert.match(split, /p\[other\] === id \? \{ \.\.\.p, \[side\]: id, \[other\]: p\[side\] \}/, "the sides swap when the other one already shows that hub");
});
