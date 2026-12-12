import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("LifeHub is worded for you, FamilyHub keeps its family wording", () => {
  const home = read("client/src/components/family-hub/FamilyHome.tsx");
  assert.match(home, /setupFamily \? "Here's what's happening with your family today\." : "Here's what's on your plate today\."/);
  const hub = read("client/src/pages/AriseTodo.tsx");
  assert.match(hub, /title: "My notes"/);
  assert.match(hub, /title: "My calendar"/);
  assert.match(hub, /heading=\{familySpace \? undefined : LIFE_HEADINGS\.calendar\}/);
  assert.match(hub, /shown === "notes" && !familySpace \? <Notes \{\.\.\.appProps\} heading=\{LIFE_HEADINGS\.notes\} \/>/);
  assert.match(hub, /familySpace \? LIFE_VIEWS\.family!\(appProps\) : <Members \{\.\.\.appProps\} personal \/>/);
  const members = read("client/src/components/family-hub/Members.tsx");
  assert.match(members, /title=\{personal \? "Your people" : "Your family"\}/);
});
