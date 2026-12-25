// One page of a bundle plugin opens the bundle on that page (the audit, Dec 25, 2026: Money's tip calculator, gift
// cards and jars opened on "Let's build your budget").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openBundleTab, takeBundleTab } from "../client/src/lib/bundleTab";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the page asked for is used once, and only if the bundle has it", () => {
  openBundleTab("giftcards");
  assert.equal(takeBundleTab(["money", "arise-bank"]), null);
  assert.equal(takeBundleTab(["money", "arise-bank", "giftcards"]), "giftcards");
  assert.equal(takeBundleTab(["money", "arise-bank", "giftcards"]), null);
});

test("LifeHub asks for the page, and the bundle opens on it without the page picker", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /if \(shown !== section && parentOf\(section\) === shown\) openBundleTab\(section\);/);
  const b = read("client/src/components/family-hub/BundleApp.tsx");
  assert.match(b, /const \[first\] = useState\(\(\) => takeBundleTab\(pages\)/);
  assert.match(b, /useState\(!asked && bundle\.fixed\.length === 0 && !first\)/);
  assert.match(b, /window\.addEventListener\(BUNDLE_TAB_EVENT, go\)/);
});

test("the morning brief doesn't cover what a link, notification or widget opened", () => {
  const b = read("client/src/components/DailyBrief.tsx");
  assert.match(b, /const \[linked\] = useState\(\(\) => \{ try \{ return \/\[\?&\]go=\/\.test\(window\.location\.hash\); \}/);
  assert.match(b, /if \(!ready \|\| linked\) return;/);
});
