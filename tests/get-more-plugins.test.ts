// The owner, Dec 28, 2026 ("1 & 4 make it exact like the prototype and make sure it works"): a purple "Get More
// Plugins" row in every phone menu look, and an "Add plugins" card on Home for a new person's first 3 days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADD_PLUGINS_PICKS, showAddPlugins } from "../shared/addPluginsCard";
import { PLUGINS } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the card shows on the day setup finished and the 2 days after, never after the X", () => {
  assert.equal(showAddPlugins({ from: "2026-12-28" }, "2026-12-28"), true);
  assert.equal(showAddPlugins({ from: "2026-12-28" }, "2026-12-30"), true);
  assert.equal(showAddPlugins({ from: "2026-12-28" }, "2026-12-31"), false);
  assert.equal(showAddPlugins({ from: "2026-12-30" }, "2027-01-01"), true, "across the new year");
  assert.equal(showAddPlugins({ from: "2026-12-28", hidden: true }, "2026-12-28"), false);
  assert.equal(showAddPlugins(null, "2026-12-28"), false, "people who were here before setup never see it");
  assert.equal(showAddPlugins({ from: "junk" }, "2026-12-28"), false);
});

test("every pick on the card is a real plugin", () => {
  for (const picks of Object.values(ADD_PLUGINS_PICKS)) for (const p of picks) assert.ok(PLUGINS.some((x) => x.id === p.id), p.id);
});

test("the card starts when setup finishes and sits on Home in LifeHub, FamilyHub and WorkHub", () => {
  assert.match(read("client/src/components/DuoSetup.tsx"), /startAddPlugins\(userId\)/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<FamilyHome [^>]*first=\{addPlugins\}/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<AddPluginsCard userId=\{user\.id\} hub="work"/);
});

test("the menu's Store row is the purple Get More Plugins row, in Spotlight too", () => {
  const src = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(src, /className="plm-more" onClick=.*data-testid="phone-look-store"/);
  assert.match(src, /Get More Plugins/);
  assert.match(src, /\{openStore && step\(store\(\)\)\}/);
  assert.doesNotMatch(src, /plm-spot-store/);
  assert.match(read("client/src/quiet-menu.css"), /\.plm \.plm-panel \.plm-more \{/);
});
