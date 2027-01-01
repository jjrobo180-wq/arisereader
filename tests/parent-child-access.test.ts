// A parent and their child's account (the owner, Dec 31, 2026): after adding a child, have them sign in with a link to
// send them; open the child's account to see how the app works, with a short tour and a way back.
// (The components import React and lucide, which aren't installed for tests, so their files are read.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const access = read("client/src/components/family-hub/ChildAccess.tsx");
const reader = read("client/src/components/family-hub/Reader.tsx");
const auth = read("client/src/context/AuthContext.tsx");
const routes = read("server/routes.ts");

test("after adding a child, the next step is having them sign in, with a link to send", () => {
  assert.match(reader, /if \(added\) return <Modal eyebrow="Arise Reader" title="Next: have them sign in"/);
  assert.match(reader, /<ChildSignInStep name=\{added\.name\} username=\{added\.username\} studentId=\{added\.studentId\}/);
  // The link opens the student sign-in with the child's username filled in.
  assert.match(access, /https:\/\/www\.arisereader\.com\/#\/signin\?as=student\$\{username \? `&u=\$\{encodeURIComponent\(username\)\}` : ""\}/);
  assert.match(read("client/src/pages/SignIn.tsx"), /\.get\("u"\)/);
  assert.match(access, /navigator\.share\(/, "sent with the phone's share sheet");
  assert.match(access, /navigator\.clipboard\.writeText\(text\)/, "or copied");
  // Any time later, too: on the child's Progress page.
  assert.match(reader, /<ChildAccessPanel child=\{\{ id: child!\.id/);
});

test("the switch: only a real parent, only their own child, and the parent's sign-in waits on the device", () => {
  const at = routes.indexOf('app.post("/api/parent/switch-to-child"');
  assert.ok(at > 0);
  const route = routes.slice(at, at + 2200);
  assert.match(route, /req\.user\?\.role !== "parent" \|\| req\.user\?\.accountApproved === false \|\| isDemoStudent\(req\.user\)/);
  assert.match(route, /normalizeLinkedIds\(links\[String\(req\.user\.id\)\]\)\.includes\(studentId\)/, "only a child on this parent's own account");
  assert.match(route, /\(child\.role \|\| "student"\) !== "student"/, "only a student account");
  assert.match(route, /storage\.createSession\(child\.id\)/);
  assert.match(auth, /localStorage\.setItem\(PARENT_RETURN_KEY, JSON\.stringify\(\{ user: me\.user, token: me\.token \}\)\)/);
  assert.match(auth, /const backToParent = useCallback/);
  // Signing out of the child's account goes back to the parent; the child's session on the server ends.
  assert.match(auth, /if \(readParentReturn\(\) && sessionRef\.current\.user\?\.role === "student"\) \{ backToParent\(\); return; \}/);
  assert.match(auth, /fetch\(`\$\{API_BASE\}\/api\/logout`, \{ method: "POST", headers: \{ Authorization: `Bearer \$\{childToken\}` \}/);
  // The parent's phone keeps the parent's notifications: no push sign-up for the child while looking.
  assert.match(auth, /!isSampleMode\(\) && !readParentReturn\(\)\) void import\("@\/lib\/applePush"\)/);
});

test("while looking as the child: a bar with the way back, a four-step tour, and none of the child's pop-ups", () => {
  assert.match(access, /Back to my account/);
  assert.match(access, /const TOUR = \[/);
  assert.equal((access.match(/\{ icon: /g) || []).length, 4, "four steps");
  const app = read("client/src/App.tsx");
  assert.match(app, /<ParentViewBar \/>/);
  assert.match(app, /<KidTour \/>/);
  assert.match(app, /const overlays = !inGame && !parentViewing;/);
  // The child's own first run (their reading reminder) stays for the child's own phone.
  assert.match(access, /localStorage\.setItem\(FIRST_RUN\(studentId\), "1"\)/);
  // Only where the kid's app is; on arisetodo.com the sign-in link is what a parent sends.
  assert.match(access, /export const canOpenChildAccount = \(\) => isReaderHost\(\);/);
});
