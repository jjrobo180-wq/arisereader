// "Set up your family" shows on FamilyHub's Home only, not LifeHub's (Nov 23, 2026).
// Run: npx tsx --test tests/family-setup-banner.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the Set up your family banner and tile need setupFamily, which only FamilyHub passes", () => {
  const home = read("client/src/components/family-hub/FamilyHome.tsx");
  assert.match(home, /setupFamily = false/);
  assert.match(home, /setupFamily && !invite && !family\.members\.length \? \[\{ id: "setup-family"/);
  assert.match(home, /\{invite \? invite : setupFamily && !family\.members\.length && !tileMode && <section/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<FamilyHome \{\.\.\.common\} setupFamily=\{familySpace\}/);
});

test("FamilyHub's code is on Home until someone else joins, in every look (the owner, Jan 1, 2027)", async () => {
  const card = read("client/src/components/family-hub/FamilyInvite.tsx");
  assert.match(card, /if \(info\.others > 0 && !noPeople\) return null;/);
  assert.match(card, /data-testid="family-invite-code"/);
  assert.match(card, /navigator\.share\(\{ text \}\)/);
  assert.match(read("client/src/pages/FamilyHub.tsx"), /familyInvite=\{\{ name: family\.name, code: family\.code, others: family\.members\.filter\(\(m\) => m\.id !== Number\(user\.id\)\)\.length \}\}/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /const inviteCard = familySpace && familyInvite \? <FamilyInvite /);
  assert.match(life, /setupFamily=\{familySpace\} invite=\{inviteCard\}/);
  assert.equal((life.match(/below=\{(\(\) => )?<>\{inviteCard\}\{addPlugins\}/g) ?? []).length, 2, "Marquee and the launcher too");
  const { inviteText } = await import("../shared/familySpace");
  assert.match(inviteText("The Robinsons", "ABC234"), /Join The Robinsons in Todo Super App: open Family and type the code ABC234/);
});

test("sharing with family is FamilyHub only: no one-person LifeHub plugin sharing (the owner, Jan 1, 2027)", async () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.doesNotMatch(life, /useSharedApp|sharedApp\./);
  const page = read("client/src/components/family-hub/LinkedProfiles.tsx");
  assert.doesNotMatch(page, /LifeHub apps|grant-life/);
  assert.match(page, /data-testid="sharing-familyhub"/);
  assert.match(read("client/src/components/family-hub/Members.tsx"), /data-testid="settings-familyhub"[\s\S]*data-testid="settings-family-code"/);
  const { noLifeCatalog, noLifeGrants, shareCatalog, partnerGrants } = await import("../shared/profileLinks");
  assert.ok(noLifeCatalog(shareCatalog([{ id: "m1", name: "Kid" }])).every((c) => c.kind !== "life"));
  assert.ok(Object.keys(noLifeGrants(partnerGrants([{ id: "m1" }]))).every((id) => !id.startsWith("life:")));
});
