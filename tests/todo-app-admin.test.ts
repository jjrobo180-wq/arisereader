// The owner, Jan 1, 2027: opening the admin console in the Todo Super App iPhone app restarted the app onto a blank
// screen. The console had moved to the Reader, and WorkHub sent it there (goToReader → /reader), but the To Do app
// has no Reader inside (script/todoBundle.mjs leaves the Reader's page out), so /reader was an empty page. In the
// To Do app the console now stays in WorkHub, and nothing there opens the empty /reader page any more.
// Run with: npx tsx --test tests/todo-app-admin.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TODO_LEFT_OUT_FILES } from "../script/todoBundle.mjs";

const read = (f: string) => readFileSync(f, "utf8");

test("the Reader's page is left out of the To Do app, so nothing there may go to it", () => {
  assert.ok(TODO_LEFT_OUT_FILES.includes("client/src/pages/AriseReader"));
  const hubs = read("client/src/lib/hubs.ts");
  assert.match(hubs, /export const readerNotInThisApp = \(\): boolean => isNativeApp\(\) && nativeFlavor\(\) === "todo";/);
  assert.match(hubs, /if \(readerNotInThisApp\(\)\) \{ openOutside\(READER_APP\); return; \}/, "the Reader opens on its website instead");
  assert.match(read("client/src/App.tsx"), /if \(isReaderPage\(\) && readerNotInThisApp\(\)\) \{ window\.location\.replace\(/, "a /reader load goes back to the hub");
});

test("in the To Do app WorkHub's Admin console opens right there, in every hub's way in", () => {
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /if \(tab !== "admin" \|\| readerNotInThisApp\(\)\) return;/);
  assert.match(work, /tab === "admin" && user\.isAdmin && adminSection !== "updates" && <AdminTab/);
  assert.match(work, /if \(asked === "admin"\) setTab\("admin"\);/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /if \(user\.isAdmin && readerNotInThisApp\(\)\) \{ try \{ sessionStorage\.setItem\("workhub_tab", "admin"\); \} catch \{[^}]*\} navigate\("\/workhub"\); return true; \}/);
});
