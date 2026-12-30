// The owner, Dec 29, 2026: "Names haven't changed" (the hubs' own menus still said Family Safety) and "Plugin store
// needs to be more obvious". One list of plain names (shared/plainNames.ts) feeds the Plugin Store and every hub's
// menus, and Home shows a big Plugin Store button under the icons.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plainName } from "../shared/plainNames";
import { SUB_LABELS, HUB_GROUPS } from "../shared/hubTabGroups";
import { galleryName } from "../shared/pluginStore";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("one plain name for a plugin, in the store and in every hub", () => {
  assert.equal(plainName("Family Safety"), "Family Location Sharing");
  assert.equal(plainName("Arise Movies"), "Movie & Show Trailers");
  assert.equal(plainName("Tasks"), "Tasks");
  assert.equal(galleryName("Family Safety"), "Family Location Sharing");
  assert.equal(SUB_LABELS.safety, "Family Location Sharing");
  assert.ok(HUB_GROUPS.some((g) => g.label === "Family Location Sharing"));
  assert.match(read("client/src/components/family-hub/Members.tsx"), /= plainLabels\(\{/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /for \(const t of TAB_META\) t\.label = plainName\(t\.label\)/);
  assert.match(read("client/src/components/family-hub/PhoneMenu.tsx"), /label: plainName\(it\.label\)/);
  assert.match(read("client/src/components/launcher/LauncherHome.tsx"), /label: plainName\(a\.label\)/);
});

test("Home has a big Plugin Store button, in every hub (the launcher is shared)", () => {
  const home = read("client/src/components/launcher/LauncherHome.tsx");
  assert.match(home, /data-testid="launcher-plugin-store"/);
  assert.match(home, /<b>Plugin Store<\/b>/);
  assert.match(read("client/src/launcher.css"), /\.launch-store \{[^}]*background: #ffffff/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /<LauncherHome /);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<LauncherHome /);
});
