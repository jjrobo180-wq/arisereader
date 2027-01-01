// Jan 1, 2027, the owner: "get rid of the ask ai thing on audio books - I should also see a pause play scrub thing";
// "podcast plugin still thinks it's its own app - users don't need to do this to download podcasts"; and the plugin
// header's ••• menu (Copy / Move to FamilyHub) squashed into columns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const books = readFileSync("podscroll/Audiobooks.tsx", "utf8");

test("Audiobooks has plain search only, no Ask AI", () => {
  assert.doesNotMatch(books, /setMode\("ai"\)|Ask AI<\/button>/);
  assert.match(books, /const mode = "search" as "search" \| "ai";/);
});

test("the book player floats above the hub's bottom menu, with its scrubber", () => {
  assert.match(books, /data-testid="ps-book-bar" className="ps-book-bar fixed/);
  assert.match(books, /<SeekBar time=\{time\} dur=\{dur\} label="Position in chapter"/);
  const css = readFileSync("client/src/components/super-apps/podster-duo.css", "utf8");
  assert.match(css, /html\.hub-tabbar \.pod-duo \.ps-book-bar \{[^}]*bottom: calc\(max\(0\.75rem, env\(safe-area-inset-bottom\)\) \+ 70px\)/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /classList\.toggle\("hub-tabbar"/, f);
});

test("inside To Do, the To Do account is the sign-in for podcasts and downloads", () => {
  const duo = readFileSync("client/src/components/super-apps/PodsterInDuo.tsx", "utf8");
  assert.match(duo, /const pro = true;/);
  assert.doesNotMatch(duo, /Add an email to your account in To Do's settings/);
  assert.doesNotMatch(readFileSync("podscroll/downloads.ts", "utf8"), /is part of Podster Membership\./);
});

test("the header's button rule leaves a menu's rows alone", () => {
  const css = readFileSync("client/src/components/super-apps/super-shell.css", "utf8");
  assert.doesNotMatch(css, /\.sx-head-extra button \{/);
  assert.match(css, /\.sx-head-extra button:not\(\[role="menuitem"\]\):not\(\[aria-hidden\]\) \{ padding: 0 !important; width: 36px;/);
});
