// The owner, Dec 11, 2026: every plugin checked in light and dark mode. Search bars no longer turn into dark slabs,
// pop-ups follow night mode, pale and deep color classes have night colors, bright buttons keep dark words, and share
// links made in the iPhone app open arisetodo.com.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("see-through search fields stay see-through in night mode, hub looks and Messenger looks", () => {
  const css = read("client/src/index.css");
  assert.match(css, /:is\(\.todo-night, \.hub-night, \.hub-look, \[data-dark-island\], \[data-light-island\], \[data-msg-night\], \[data-msg-look\]\) :is\(input, textarea, select\):is\(\.bg-transparent/);
  assert.match(css, /background-color: transparent !important; background-image: none !important;/);
});

test("night mode reaches pop-ups: the hub's night class goes on the body when no look is chosen", () => {
  const look = read("client/src/components/HubLook.tsx");
  assert.match(look, /export function useHubLook\(themeId: unknown, night: boolean, nightClass\?: string\)/);
  assert.match(look, /if \(look \|\| !night \|\| !nightClass\) return undefined;\s*document\.body\.classList\.add\(nightClass\);/);
  assert.match(look, /document\.body\.classList\.remove\(nightClass\)/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /useHubLook\(layout\.theme, night, "todo-night"\)/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /useHubLook\(layout\.theme, night, "hub-night"\)/);
});

test("pale backgrounds and deep text colors have night colors in every hub, and bright buttons keep dark words", () => {
  // Loaded with the hubs, not at startup, so the code every app loads first stays small.
  assert.doesNotMatch(read("client/src/main.tsx"), /nightGaps\.css/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx", "client/src/pages/TeacherReader.tsx"]) assert.match(read(f), /import "@\/nightGaps\.css";/, f);
  const gaps = read("client/src/nightGaps.css");
  for (const cls of ["bg-white", "bg-emerald-50", "bg-amber-100", "bg-amber-200", "text-sky-800", "text-violet-900"]) {
    assert.match(gaps, new RegExp(`:where\\(\\.todo-night\\) \\.${cls}\\b`), `${cls} in LifeHub and FamilyHub`);
    assert.match(gaps, new RegExp(`:where\\(\\.hub-night\\) \\.${cls}\\b`), `${cls} in WorkHub`);
  }
  assert.match(gaps, /:is\(\.todo-night, \.hub-night\) :is\([^)]*\.bg-amber-400[^)]*\):is\([^)]*\.text-slate-950[^)]*\) \{ color: #14121f; \}/);
});

test("share links made in the iPhone app point at arisetodo.com, not the app's own page", () => {
  assert.match(read("client/src/lib/nativeApp.ts"), /export const webOrigin = \(\): string => \(isNativeApp\(\) \? nativeAppInfo\(\)\.api/);
  for (const f of [
    "client/src/components/family-hub/DropApp.tsx",
    "client/src/components/teacher-hub/HubRecovery.tsx",
    "client/src/components/teacher-hub/HubStudentWall.tsx",
    "client/src/components/teacher-hub/HubGoalQuiz.tsx",
    "client/src/components/arise-notes/noteSheets.tsx",
    "client/src/components/InviteCopy.tsx",
    "client/src/components/hub-pieces/HubInvites.tsx",
  ]) {
    const src = read(f);
    assert.match(src, /import \{ webOrigin \} from "@\/lib\/nativeApp";/, f);
    assert.match(src, /webOrigin\(\)/, f);
  }
});
