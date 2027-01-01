// Dec 11, 2026 (the owner): the Unlimited box only when someone tries a 4th plugin or runs out of AI tries (never by
// itself, never for opening the AI tab), Pick your look offers only the looks that still exist with real screenshots,
// more haptics and rising pages through setup, and no band or blank strip at the top of sign-in.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { countsAsApp, lifeApps, workApps } from "../shared/todoPlan";
import { MENU_LOOKS, SETUP_LOOKS, SHOWN_THEMES, onSetupLook, setMenuLook, setTheme } from "../shared/hubLayout";
import { PLUGINS } from "../shared/pluginStore";

const read = (f: string) => readFileSync(f, "utf8");

test("opening the AI tab never uses one of Free's 3 plugins", () => {
  assert.deepEqual(lifeApps({ family: { widgets: { chat: true } } }).filter((x) => x === "assistant"), []);
  assert.deepEqual(workApps({ aiChat: true }).filter((x) => x === "assistant"), []);
  for (const id of ["life-assistant", "work-assistant"]) {
    const p = PLUGINS.find((x) => x.id === id);
    if (p) assert.equal(countsAsApp(id.startsWith("life") ? "life" : "work", p), false, `${id} must not count`);
  }
});

test("the Unlimited box never opens by itself from a background save", () => {
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(hub);
    assert.doesNotMatch(s, /upgradeShownAt/, `${hub} still pops the box from its save guard`);
    assert.doesNotMatch(s, /queueMicrotask\(\(\) => openUpgrade/);
    // It still opens when the person taps Add on a 4th plugin.
    assert.match(s, /appsFull\(todoPlan, (planHub|"work"), appsIn\((planHub|"work"), (data|workspace)\)\)\) \{ openUpgrade\("apps", p\)/);
  }
});

test("Pick your look offers exactly what Customize offers, each with a real screenshot", () => {
  const want = [...MENU_LOOKS.filter((m) => m.id !== "classic").map((m) => m.id), ...SHOWN_THEMES];
  assert.deepEqual(SETUP_LOOKS.map((l) => l.id), want);
  for (const l of SETUP_LOOKS) {
    const file = `client/public/setup-looks/${l.id}.jpg`;
    assert.ok(existsSync(file), `${file} is missing`);
    assert.ok(statSync(file).size > 20_000 && statSync(file).size < 600_000, `${file} doesn't look like a real screenshot`);
    assert.ok(l.tagline.length > 0 && l.tagline.length < 60);
  }
  // Setup's carousel (prototype 2, Dec 24, 2026) shows the real app in each look.
  for (const l of SETUP_LOOKS) assert.ok(existsSync(`client/public/setup2/look-${l.id}.webp`), `setup2/look-${l.id}.webp is missing`);
  const setup = read("client/src/components/DuoSetup.tsx");
  assert.match(setup, /const looks = SETUP_LOOKS;/);
  assert.match(setup, /src=\{`\/setup2\/look-\$\{l\.id\}\.webp`\}/);
  assert.doesNotMatch(setup, /STARTER_THEMES|HubLookPreview/);
  // Picking one sets the layout the same way Customize does, and shows as picked.
  // Everyone starts on Original now (Quiet went on Jan 1, 2027).
  const base: any = { menuLook: "classic", theme: "classic" };
  const lilac = SETUP_LOOKS.find((l) => l.id === "lilac")!, desktop = SETUP_LOOKS.find((l) => l.id === "desktop")!, original = SETUP_LOOKS.find((l) => l.id === "classic")!;
  assert.ok(!SETUP_LOOKS.some((l) => l.id === "quiet"));
  assert.ok(onSetupLook(base, original));
  assert.ok(onSetupLook(setMenuLook(base, "lilac"), lilac));
  assert.ok(onSetupLook(setTheme(base, "desktop"), desktop) && !onSetupLook(setTheme(base, "desktop"), original));
});

test("setup, sign-in, the walkthrough and the Unlimited card can be felt, and setup's pages rise in", () => {
  for (const f of ["client/src/components/DuoSetup.tsx", "client/src/pages/NativeSignIn.tsx", "client/src/components/AppWalkthrough.tsx", "client/src/components/AllAccessPopup.tsx"])
    assert.match(read(f), /onClickCapture=\{\(e\) => tapFeel\(e\.target\)\}/, `${f} has no tap haptics`);
  const setup = read("client/src/components/DuoSetup.tsx");
  assert.match(setup, /haptic=\{last \? "success" : "medium"\}/);
  assert.match(setup, /className=\{`duo-page\$\{dir < 0 \? " duo-back" : ""\} /);
  assert.match(setup, /@keyframes duo-page-in/);
  assert.match(setup, /prefers-reduced-motion:reduce\)\{\.duo-page/);
  assert.match(read("client/src/components/AppWalkthrough.tsx"), /if \(raw < -60\) \{ haptic\(last \? "success" : "medium"\); go\(1\); \}/);
  assert.match(read("client/src/lib/haptics.ts"), /export function tapFeel/);
});

test("sign-in meets the strip behind the clock with no band, and the strip comes back after reopening", () => {
  const signIn = read("client/src/pages/NativeSignIn.tsx");
  assert.doesNotMatch(signIn, /at_50%_0%/, "the glow must not start at the very top edge");
  assert.match(signIn, /radial-gradient\(70%_42%_at_50%_42%/);
  const backdrop = read("client/src/lib/nativeBackdrop.ts");
  assert.match(backdrop, /document\.addEventListener\("visibilitychange"/);
  assert.match(backdrop, /const \[hex, clock\] = last\.split\("\/"\); last = "";\n  sendBackdrop\(hex, clock\);/);
});
