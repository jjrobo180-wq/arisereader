// Run with: npx tsx --test tests/hub-banner.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_BANNER, MAX_BANNER_IMAGE, cleanBanner } from "../shared/hubBanner";
import { normalizeWorkspace } from "../shared/teacherHub";

test("a saved banner is made safe", () => {
  assert.deepEqual(cleanBanner(undefined), DEFAULT_BANNER);
  assert.equal(cleanBanner({ color: "red" }).color, DEFAULT_BANNER.color);
  assert.equal(cleanBanner({ color: "#0F766E" }).color.toLowerCase(), "#0f766e");
  assert.equal(cleanBanner({ size: "huge" }).size, "normal");
  assert.equal(cleanBanner({ size: "tall" }).size, "tall");
  const ok = "data:image/jpeg;base64,/9j/4AAQ";
  assert.equal(cleanBanner({ image: ok }).image, ok);
  assert.equal(cleanBanner({ image: "https://evil.example/x.png" }).image, "");
  assert.equal(cleanBanner({ image: "data:text/html;base64,PGI+" }).image, "");
  assert.equal(cleanBanner({ image: "data:image/png;base64," + "A".repeat(MAX_BANNER_IMAGE) }).image, "");
});

test("the look is kept with the profile, and an old Hub without one still opens", () => {
  assert.equal(normalizeWorkspace({ profile: { school: "Oak" } }).profile.banner, undefined);
  const w = normalizeWorkspace({ profile: { banner: { color: "#1d4ed8", size: "tall", image: "javascript:alert(1)" } } });
  assert.deepEqual(w.profile.banner, { color: "#1d4ed8", image: "", size: "tall" });
});

test("the banner never pushes the end of a hub's sidebar (the Plugin Store) off the screen", () => {
  const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const spaces = read("client/src/lib/hubSpaces.tsx");
  assert.match(spaces, /useBannerRoom\(ref\);/);
  assert.match(spaces, /setProperty\("--hub-banner-left"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /md:h-\[calc\(100vh_-_65px_-_var\(--hub-banner-left,0px\)\)\]/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.equal((life.match(/lg:h-\[calc\(100vh_-_4rem_-_var\(--hub-banner-left,0px\)\)\]/g) || []).length, 2);
});
