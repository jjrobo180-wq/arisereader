// Arise Social removed for good (the owner, Jan 1, 2027: "delete arise social on all hubs and accounts as well as plugin
// store"): not in the Plugin Store, not in any hub's menu, and dropped from accounts that had it added.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pluginsFor } from "../shared/pluginStore";
import { MEDIA_PLUGINS } from "../shared/mediaPlugins";
import { MEDIA_PLUGIN_IDS } from "../shared/superApps";
import { FAMILY_SECTIONS, TOGGLEABLE, cleanFamily } from "../shared/familyHub";
import catalog from "../shared/premiumWidgets.json";

test("Arise Social is not in the Plugin Store of any hub", () => {
  for (const hub of ["work", "life"] as const) {
    const live = pluginsFor(hub, { teacher: true, arise: true });
    assert.ok(!live.some((p) => p.name === "Arise Social" || /arisesocial/.test(p.id)), hub);
  }
  assert.ok(!MEDIA_PLUGINS.some((m) => (m.id as string) === "arisesocial"));
  assert.ok(!MEDIA_PLUGIN_IDS.includes("arisesocial"));
  assert.ok(!(catalog as { key: string }[]).some((w) => w.key === "arisesocial"), "no widget left for it");
});

test("accounts that had it added lose it", () => {
  assert.ok(!(FAMILY_SECTIONS as readonly string[]).includes("arisesocial"));
  assert.ok(!(TOGGLEABLE as readonly string[]).includes("arisesocial"));
  const f = cleanFamily({ sections: { arisesocial: true, audiobooks: true } } as any);
  assert.equal((f.sections as any).arisesocial, undefined);
  assert.equal(f.sections.audiobooks, true, "the other Podcasts plugins stay");
});

test("no hub draws it any more", () => {
  for (const file of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx", "client/src/components/super-apps/PodsterInDuo.tsx", "client/src/components/family-hub/Members.tsx"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /arisesocial/, file);
  }
});
