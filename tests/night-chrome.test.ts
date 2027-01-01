// Night mode around the hub and an instant switch (the owner, Dec 31, 2026: "make sure it switches to dark with no lag").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solidBackground } from "../client/src/lib/nightChrome";

const read = (f: string) => readFileSync(f, "utf8");

test("the page behind the hub takes the hub's own color, or black/white when it has none", () => {
  assert.equal(solidBackground(null, true), "#0b0b0d");
  assert.equal(solidBackground(null, false), "#ffffff");
});

test("both hubs keep the page, the browser's controls and the status bar in step with night mode", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(f), /useNightChrome\(night, hubRootRef, /, f);
  const lib = read("client/src/lib/nightChrome.ts");
  assert.match(lib, /html\.style\.colorScheme = night \? "dark" : "light";/);
  assert.match(lib, /meta\[name="theme-color"\]/);
});

test("transitions are off for the two frames a switch takes, so nothing fades in late", () => {
  assert.match(read("client/src/index.css"), /html\[data-theme-switching\] \*[^{]*\{ transition: none !important;/);
  assert.match(read("client/src/lib/nightChrome.ts"), /requestAnimationFrame\(\(\) => requestAnimationFrame\(done\)\)/);
});

test("the dark check can go through every look at night with its pop-ups", () => {
  const s = read("script/darkCheck.ts");
  assert.match(s, /const ALL_LOOKS = \["quiet", "lilac", "rail", "side", "spotlight", "simple", "launcher", "marquee", "circle", "words", "store", "classic"\]/);
  assert.match(s, /light at night/);
});
