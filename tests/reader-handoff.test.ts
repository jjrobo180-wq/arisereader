// Signing in on arisereader.com as a teacher, admin or parent: a short loading screen, then their hub on
// arisetodo.com with the Arise Reader plugin already added (shared/readerHandoff.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HANDOFF_STAGES, READER_HANDOFF_KEY, opensReader, handoffHub, handoffSteps, readHandoffHub, readerAddedKey, readerPluginId, shouldAddReader } from "../shared/readerHandoff";
import { countsAsApp, lifeApps, workApps } from "../shared/todoPlan";
import { officeAppPlugin } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("teachers land in WorkHub; parents, admins and LifeHub accounts in LifeHub", () => {
  assert.equal(handoffHub({ role: "teacher" }), "work");
  assert.equal(handoffHub({ role: "teacher", isAdmin: true }), "work");
  assert.equal(handoffHub({ role: "parent" }), "life");
  assert.equal(handoffHub({ role: "student", isAdmin: true }), "life", "as hubPathFor");
  assert.equal(readHandoffHub("#/admin-handoff?code=ab&to=work&tab=home"), "work");
  assert.equal(readHandoffHub("#/admin-handoff?code=ab&to=life"), "life");
  assert.equal(readHandoffHub("#/admin-handoff?code=ab&to=evil"), null);
  assert.equal(readerPluginId("work"), "work-reader");
  assert.ok(officeAppPlugin("work", "work-reader") && officeAppPlugin("life", "life-reader"), "the plugin exists in both hubs");
});

test("the Reader plugin is added for staff and parents, once, and again when they come from arisereader.com", () => {
  const teacher = { role: "teacher" };
  assert.equal(shouldAddReader({ user: teacher, installed: false, addedBefore: false, fromReader: false }), true, "old accounts get it once");
  assert.equal(shouldAddReader({ user: teacher, installed: false, addedBefore: true, fromReader: false }), false, "taking it away is kept");
  assert.equal(shouldAddReader({ user: teacher, installed: false, addedBefore: true, fromReader: true }), true, "back from the Reader: added again");
  assert.equal(shouldAddReader({ user: teacher, installed: true, addedBefore: false, fromReader: true }), false, "never twice");
  assert.equal(shouldAddReader({ user: { role: "parent" }, installed: false, addedBefore: false, fromReader: true }), true);
  assert.equal(shouldAddReader({ user: { role: "student", isAdmin: true }, installed: false, addedBefore: false, fromReader: false }), true, "the admin");
  assert.equal(shouldAddReader({ user: { role: "todo" }, installed: false, addedBefore: false, fromReader: false }), false, "not a Reader account");
  assert.equal(shouldAddReader({ user: { role: "student" }, installed: false, addedBefore: false, fromReader: true }), false, "never a student");
  assert.equal(readerAddedKey("life", 7), "arise-reader-added:life:7");
});

test("Arise Reader comes with the account: it isn't one of Free's 3", () => {
  assert.deepEqual(workApps({ sheetsInstalled: ["work-reader"] }), []);
  assert.deepEqual(lifeApps({ family: { sheetsInstalled: ["life-reader"] } }), []);
  assert.equal(countsAsApp("work", officeAppPlugin("work", "work-reader")!), false);
  assert.equal(countsAsApp("life", officeAppPlugin("life", "life-reader")!), false);
  assert.equal(countsAsApp("work", officeAppPlugin("work", "work-para-team")!), true, "other plugins still count");
});

test("the loading screen is short: three steps, and the bar carries on across both sites", () => {
  assert.deepEqual(handoffSteps("work"), ["Signing you in", "Adding Arise Reader", "Opening Arise Reader in your WorkHub"]);
  assert.equal(handoffSteps("life")[2], "Opening Arise Reader in your LifeHub");
  assert.equal(HANDOFF_STAGES.reader.to, HANDOFF_STAGES.todo.from, "picks up where it left off");
  assert.equal(HANDOFF_STAGES.todo.to, 100);
  assert.ok(HANDOFF_STAGES.reader.minMs + HANDOFF_STAGES.todo.minMs <= 1000, "short: about a second and a half in all");
});

test("signing in on the website hands adults to their hub; the Reader iPhone apps stay in the Reader", () => {
  const app = read("client/src/App.tsx");
  assert.match(app, /if \(onReaderDomain && readerFirst\(user\)\) return isReaderApp\(\) \? <OpenReaderPage \/> : <ReaderToHubHandoff \/>;/);
  assert.match(app, /onReaderDomain && readerFirst\(user\) \? \(isReaderApp\(\) \? <OpenReaderPage \/> : <ReaderToHubHandoff \/>\)/);
  const handoff = read("client/src/components/AdminDomainHandoff.tsx");
  assert.match(handoff, /#\/admin-handoff\?code=\$\{data\.code\}&to=\$\{hub\}\$\{tabPart\}/, "the hub's name goes along");
  assert.match(handoff, /sessionStorage\.setItem\(READER_HANDOFF_KEY, landing\)/);
  assert.match(handoff, /Loading your \$\{name\}/);
  assert.match(handoff, /prefers-reduced-motion/);
  assert.equal(READER_HANDOFF_KEY, "arise-reader-handoff");
});

test("every hub adds the Reader plugin: WorkHub and LifeHub", () => {
  assert.match(read("client/src/pages/TeacherHub.tsx"), /useReaderAutoAdd\([^\n]*"work", [^\n]*includes\("work-reader"\)/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /useReaderAutoAdd\([^\n]*!familySpace, user, "life", [^\n]*includes\("life-reader"\)/);
  assert.match(read("client/src/lib/readerAutoAdd.ts"), /sessionStorage\.removeItem\(READER_HANDOFF_KEY\)/);
});

test("the sign-in code is kept from the moment the app starts, so a late or second screen still signs in", async () => {
  const { readAdminHandoff, adminHandoffCode } = await import("../client/src/lib/adminHandoffCode");
  const code = "a".repeat(64);
  assert.deepEqual(readAdminHandoff(`#/admin-handoff?code=${code}&to=work&tab=overview`), { code, tab: "overview", to: "work" });
  assert.deepEqual(readAdminHandoff(`#/admin-handoff?code=${code}`), { code, tab: "", to: null });
  assert.equal(readAdminHandoff("#/admin-handoff"), null, "the address after the code was taken out");
  assert.equal(readAdminHandoff(`#/lifehub?code=${code}`), null, "only the handoff page");
  assert.equal(readAdminHandoff("#/admin-handoff?code=short"), null);
  assert.equal(adminHandoffCode("#/admin-handoff"), null, "no window here: nothing kept from the start");
  const app = read("client/src/App.tsx");
  assert.match(app, /\nimport "@\/lib\/adminHandoffCode";/, "read at startup, not when the screen loads");
  const handoff = read("client/src/components/AdminDomainHandoff.tsx");
  assert.match(handoff, /const found = adminHandoffCode\(window\.location\.hash\);/);
  assert.match(handoff, /if \(redeeming\?\.code !== code\) redeeming = \{ code, signedIn: completeAdminHandoff\(code\) \};/, "one sign-in per code, shared");
});

test("arriving from arisereader.com opens the Reader plugin inside the hub", () => {
  assert.equal(opensReader({ role: "teacher" }), true);
  assert.equal(opensReader({ role: "parent" }), true);
  assert.equal(opensReader({ role: "student", isAdmin: true }), true);
  assert.equal(opensReader({ role: "todo" }), false);
  assert.match(read("client/src/lib/readerAutoAdd.ts"), /if \(fromReader && opensReader\(user\)\) open\?\.\(\);/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /\}, \(\) => setKitOpen\(inHubOf\("#\/pro\?app=reader"\)\)\);/, "WorkHub opens it in the hub");
  assert.match(read("client/src/pages/AriseTodo.tsx"), /\}, \(\) => setKitOpen\(`pro:\$\{proAppOf\("#\/pro\?app=reader"\)\}`\)\);/, "LifeHub too");
});
