// Spotlight (the owner, Dec 25, 2026): a look people can pick in Customize and at sign-up, in every hub. A dark hello
// card on Home, soft white cards, and a dark menu the page slides aside to show, like Lilac's but softer.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { MENU_LOOKS, PHONE_ACCENT, PHONE_LOOK_SWATCHES, SETUP_LOOKS, cleanLayout, onSetupLook, phoneLookOf, quietMenu, setMenuLook } from "../shared/hubLayout";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("Spotlight is a look in Customize and at sign-up", () => {
  const look = MENU_LOOKS.find((m) => m.id === "spotlight");
  assert.ok(look, "listed in Customize › Look");
  assert.equal(look!.label, "Spotlight");
  assert.equal(cleanLayout({ menuLook: "spotlight" }).menuLook, "spotlight", "kept when saved");
  assert.equal(quietMenu(cleanLayout({ menuLook: "spotlight" })), true);
  const setup = SETUP_LOOKS.find((l) => l.id === "spotlight");
  assert.ok(setup && setup.kind === "menu", "offered at sign-up");
  assert.ok(setup!.tagline.length > 0 && setup!.tagline.length < 60);
  assert.ok(onSetupLook(setMenuLook({ menuLook: "quiet", theme: "classic" } as any, "spotlight"), setup!));
  assert.ok(existsSync(new URL("../client/public/setup2/look-spotlight.webp", import.meta.url)), "a real picture at sign-up");
  assert.ok(existsSync(new URL("../client/public/setup-looks/spotlight.jpg", import.meta.url)));
  assert.match(read("client/src/components/DuoSetup.tsx"), /spotlight: "Spotlight"/);
});

test("Spotlight keeps its own menu by day and at night", () => {
  assert.equal(phoneLookOf("spotlight", false), "spotlight");
  assert.equal(phoneLookOf("spotlight", true), "spotlight");
  assert.ok(PHONE_ACCENT.spotlight);
  assert.ok(PHONE_LOOK_SWATCHES.some((s) => s.id === "spotlight"));
});

test("Spotlight's menu slides the real page aside, softly, in every hub", () => {
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /if \(look === "spotlight"\)/);
  assert.match(menu, /plm-spot-page/);
  assert.match(menu, /html\.classList\.toggle\("plm-spot-lift", shown\);/);
  assert.match(menu, /import "@\/spotlight\.css";/);
  const css = read("client/src/spotlight.css");
  assert.match(css, /html\.plm-spot-on \[data-phone-look="spotlight"\] main\[data-tour\] \{ transform: translateX\(262px\) scale\(\.84\)/);
  assert.match(css, /cubic-bezier\(\.2, \.8, \.2, 1\)/);
  assert.match(css, /\.plm-spot-step \{[^}]*animation-delay: calc\(60ms \+ var\(--i, 0\) \* 18ms\)/, "the rows fade in one after another");
  assert.match(css, /prefers-reduced-motion: reduce\) \{ html\.plm-spot-lift/, "no slide with Reduce Motion");
  assert.match(css, /\[data-quiet-page\]\[data-quiet-look="spotlight"\]/, "a computer has it too");
  assert.match(css, /\.spot-band \{ background: var\(--spot-dark\)/, "Home's dark band (components/spotlight/SpotlightHome.tsx)");
  // LifeHub and FamilyHub (FamilyHome) and WorkHub (TeacherHub) all mark their hello the same way.
  assert.match(read("client/src/components/family-hub/FamilyHome.tsx"), /data-testid="home-greeting"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /data-testid="home-greeting"/);
  assert.match(read("client/src/lib/hubFill.ts"), /plm-spot-lift/);
});

test("Spotlight names no other company", () => {
  const block = read("client/src/spotlight.css");
  assert.doesNotMatch(block, /Microsoft|Windows|iOS|Apple Inc/);
  assert.doesNotMatch(MENU_LOOKS.find((m) => m.id === "spotlight")!.detail, /Apple|Microsoft/);
});
