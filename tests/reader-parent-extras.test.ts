// What a parent doesn't see in Arise Reader (the owner, Dec 31, 2026): no Theme button (their Reader stays the
// Classic look), and no "Own this website? … Admin sign in" card or "Switch to admin" button on What's new.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("parents get no Theme button, and always the Classic look", () => {
  const src = readFileSync("client/src/pages/TeacherReader.tsx", "utf8");
  assert.ok(src.includes("{!isParent && <ThemeButton theme={theme} setTheme={setTheme} />}"));
  assert.doesNotMatch(src, /^\s*<ThemeButton /m, "a Theme button that parents also see");
  assert.ok(src.includes('const theme: ReaderTheme = isParent ? "classic" : savedTheme;'));
});

test("What's new asks nobody who is signed in to sign in as an administrator", () => {
  const src = readFileSync("client/src/pages/WhatsNew.tsx", "utf8");
  assert.ok(!src.includes("Own this website?"));
  assert.ok(!src.includes("Switch to admin"));
});

test("a child's page for parents has no Reading Club sign-up card (the owner, Dec 31, 2026)", () => {
  const src = readFileSync("client/src/components/family-hub/Reader.tsx", "utf8");
  assert.ok(!src.includes('title="A.R.I.S.E. Reading Club"'));
  assert.ok(!src.includes("for the Reading Club"));
});
