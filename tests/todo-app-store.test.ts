// Todo Super App is on the App Store (Nov 30, 2026): the same two ways as Arise Reader. A bar at the top of the home
// page plus an App Store button in its hero, and a "Get the app" card on the website's home in every hub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const URL_ = "https://apps.apple.com/us/app/arise-to-do-super-app/id6828284417";

test("the one place the link is set", () => {
  const links = JSON.parse(read("client/public/app-links.json"));
  assert.equal(links.todo, URL_);
  assert.match(links.reader, /^https:\/\/apps\.apple\.com\//, "Reader's link is untouched");
});

test("the home page: a bar on top, a button in the hero, and the FAQ says yes", () => {
  const home = read("client/public/educator.html");
  // Dec 22, 2026: the new homepage has the App Store button in the hero and in the App Store band.
  assert.ok(home.includes('<a class="store appbtn" data-app-link'), "the hero's App Store button");
  assert.ok((home.match(/<a class="store[^"]*" data-app-link href="https:\/\/apps\.apple\.com\//g) || []).length >= 3, "every App Store button follows app-links.json");
  assert.ok(home.includes("d.todo"), "shown from app-links.json");
  for (const p of ["client/public/educator.html", "client/public/iphone-duo/index.html", "client/public/iphone-duo-to-do-app/index.html"]) {
    const s = read(p);
    assert.ok(!s.includes("A native iPhone app is on the way"), p);
    // Every page's FAQ names every Apple device (Dec 13, 2026).
    assert.ok(s.includes("free on the App Store for iPhone, iPad, Mac, Apple Watch and Apple TV."), p);
  }
});

test("the card in every hub, never inside the app itself", () => {
  const card = read("client/src/components/GetTodoApp.tsx");
  assert.ok(card.includes('useAppUrl("todo")'));
  const links = read("client/src/lib/appLinks.ts");
  assert.ok(links.includes("if (isNativeApp()) return;") && links.includes('return isNativeApp() ? "" : url;'));
  assert.ok(read("client/src/pages/AriseTodo.tsx").includes('{shown === "home" && <GetTodoApp className="mb-4" />}'), "LifeHub and FamilyHub");
  assert.ok(read("client/src/pages/TeacherHub.tsx").includes('{tab === "overview" && !quiet && <GetTodoApp className="mb-4" />}'), "WorkHub");
  // In the quiet layouts the card is the first thing on Home, above "Work / Home" (the owner, Dec 3, 2026).
  const work = read("client/src/pages/TeacherHub.tsx");
  // Right above the page head, whatever looks the head skips (Marquee's Home added one, Dec 29, 2026). Since Dec 31,
  // 2026 the head shows in every quiet look on a computer ("on desktop the settings button isn't here along with the
  // logout button"): `(quiet || (phoneLook && …))`, with a comment saying so between the card and the head.
  const note = String.raw`(?: *\{\/\*[\s\S]*?\*\/\}\n)?`;
  assert.match(work, new RegExp(String.raw`\{quiet && tab === "overview" && <GetTodoApp className="mb-4" \/>\}\n` + note + String.raw` {10}\{\(quiet \|\| \(?phoneLook\)? && !spotHome && !spotTasks[^\n]*<div className=\{\`quiet-page-head`), "WorkHub, quiet: at the top");
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, new RegExp(String.raw`\{quiet && shown === "home" && !osCore && <GetTodoApp className="mb-4" \/>\}\n` + note + String.raw` {8}\{\(quiet \|\| \(?phoneLook\)? && !spotHome && !spotTasks[^\n]*<div className=\{\`quiet-page-head`), "LifeHub and FamilyHub, quiet: at the top too (Dec 13, 2026)");
  assert.ok(life.includes('{shown === "home" && !quiet && <GetTodoApp className="mb-4" />}'), "and not a second time lower down");
});

// The "Todo Super App is now an app" card was only on WorkHub's home (and LifeHub's computer looks); every hub's home
// shows it now (the owner, Dec 5, 2026). Since Dec 28 a new person's "Add plugins" card may sit between it and the recap.
test("the App Store card is on every hub's home", () => {
  const life = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(life, /\{shown === "home" && <GetTodoApp className="mb-4" \/>\}(\{shown === "home" && <div className="mb-4">\{addPlugins\}<\/div>\})?\{shown === "home" && <Recaps /);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /\{quiet && tab === "overview" && <GetTodoApp className="mb-4" \/>\}/);
});
