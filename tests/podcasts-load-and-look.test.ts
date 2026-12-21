// Dec 2, 2026: Arise Podcasts showed "Podcasts didn't load" (an empty answer kept by the phone for 10 minutes), and its
// heading row was crowded on a phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(f, "utf8");

test("an empty podcast answer is 'busy' and never kept; the home asks again a few times before saying so", () => {
  const server = read("server/earshot.ts");
  assert.match(server, /if \(none\) \{ res\.set\("Cache-Control", "no-store"\); return res\.status\(503\)\.json\(\{ busy: true/);
  assert.match(server, /Object\.values\(pools\)\.some\(\(p\) => !p\.length\) \? "no-store" : "private, max-age=600"/);
  const home = read("podscroll/Home.tsx");
  assert.match(home, /const attempt = async \(n: number\)/);
  assert.match(home, /\[1500, 3000, 5000, 8000\]\[n\]/);
});

test("on a phone the heading row is one tidy line: Move and Edit as icons, tighter tabs", () => {
  const css = read("client/src/components/super-apps/super-shell.css");
  assert.match(css, /@media \(max-width: 640px\) \{\n\s*\.sx-head-extra \.move-label, \.sx-edit-label \{ display: none; \}/);
  // Move is a ··· menu since Dec 6, 2026 (prototype 2): its button still says what it does.
  assert.match(read("client/src/components/family-hub/MoveBetweenHubs.tsx"), /aria-label=\{`More for \$\{item\.name\}: copy or move to \$\{there\}`\}/, "the icon still says what it does");
  assert.match(read("client/src/components/super-apps/SuperShell.tsx"), /aria-label="Edit tabs"/);
});
