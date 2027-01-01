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

test("parents get the Bright tiles look: white, a light menu, and a colored tile for each number", () => {
  const src = readFileSync("client/src/pages/TeacherReader.tsx", "utf8");
  assert.ok(src.includes("const P = isParent ? BRIGHT : NIGHT;"));
  assert.ok(src.includes('${isParent ? " reader-bright" : " hub-night"}'), "parents' pages leave the night theme off");
  assert.match(src, /const BRIGHT: typeof NIGHT = \{ page: "#ffffff"/);
  assert.ok(src.includes("background: PARENT_TILES[i].bg"));
  // On the white page the iPhone's clock is dark; the Reader app has the status bar plugin for it.
  assert.ok(src.includes('style: isParent ? "LIGHT" : "DARK"'));
  const pkg = JSON.parse(readFileSync("reader/ios-app/package.json", "utf8"));
  assert.ok(pkg.dependencies["@capacitor/status-bar"]);
});

test("on a phone the top bar is pinned like the menu rail, so they never come apart when scrolling", () => {
  const src = readFileSync("client/src/pages/TeacherReader.tsx", "utf8");
  assert.ok(src.includes('className="sticky top-0 z-50 flex h-[calc(4rem+var(--sat,0px))] max-lg:fixed max-lg:inset-x-0'));
  assert.ok(src.includes('<div aria-hidden="true" className="h-[calc(4rem+var(--sat,0px))] lg:hidden" />'), "a spacer keeps the page below the bar");
  assert.ok(src.includes("top-[calc(4rem+var(--sat,0px))] z-40"), "the rail starts right where the bar ends");
});

test("a parent's Home shows Todo Super App: the slim banner always, and the sheet once per parent on a device (designs 1 and 4)", () => {
  const src = readFileSync("client/src/pages/TeacherReader.tsx", "utf8");
  assert.match(src, /<TodoBanner \/>\n\s*\{userId && <TodoSheet userId=\{userId\} \/>\}/);
  const c = readFileSync("client/src/components/GetTodoFromReader.tsx", "utf8");
  assert.match(c, /Get Todo Super App/);
  assert.match(c, /One more free app for your family/);
  assert.match(c, /Not now/);
  assert.match(c, /localStorage\.setItem\(TODO_SHEET_SEEN\(userId\), "1"\)/, "the sheet shows once");
  // The App Store link also inside the Reader app, but never inside the To Do app itself.
  const links = readFileSync("client/src/lib/appLinks.ts", "utf8");
  assert.match(links, /const same = isNativeApp\(\) && nativeFlavor\(\) === key;/);
  assert.match(JSON.parse(readFileSync("client/public/app-links.json", "utf8")).todo, /^https:\/\/apps\.apple\.com\//);
});

test("a parent waiting for approval signs in and uses their hub; adding a child waits for approval (Dec 31, 2026)", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  const login = routes.slice(routes.indexOf('app.post("/api/login"'), routes.indexOf("const session = await storage.createSession(user.id);", routes.indexOf('app.post("/api/login"')));
  assert.doesNotMatch(login, /user\.role === 'parent'\) && !user\.accountApproved/, "no sign-in block for a pending parent");
  assert.match(login, /if \(user\.role === 'teacher' && !user\.accountApproved\) \{\n\s*return res\.status\(403\)/, "teachers still wait");
  // Adding or connecting a child still needs approval, and says so plainly.
  assert.equal((routes.match(/Your parent account is waiting for approval\. You can (add|connect) your child as soon as it's approved\./g) || []).length, 2);
  assert.match(routes, /const route = |app\.post\("\/api\/parent\/switch-to-child"[\s\S]{0,400}req\.user\?\.accountApproved === false/);
  // The Reader tells them, and points them to Todo Super App meanwhile.
  const reader = readFileSync("client/src/pages/TeacherReader.tsx", "utf8");
  assert.match(reader, /const pending = me\?\.accountApproved === false;/);
  assert.match(reader, /Your parent account is waiting for approval/);
});
