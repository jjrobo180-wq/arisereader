import { test } from "node:test";
import assert from "node:assert/strict";
import { BUNDLE_BY_SECTION, parentOf } from "../shared/appBundles";
import { groupOf } from "../shared/appGroups";
import { cleanFamily, isOn, RETIRED_SECTIONS } from "../shared/familyHub";
import { pluginsFor, PLUGINS } from "../shared/pluginStore";
import { countsAsApp, lifeApps } from "../shared/todoPlan";

const READS = ["news", "history", "trending", "dictionary"] as const;

test("Daily Reads is four plugins again: News, Today in history, What's trending, Dictionary", () => {
  assert.equal(BUNDLE_BY_SECTION.has("dailyhub"), false);
  assert.ok(RETIRED_SECTIONS.includes("dailyhub"));
  for (const id of READS) {
    assert.equal(parentOf(id), undefined, `${id} has no bundle`);
    assert.equal(groupOf(id), undefined, `${id} has its own menu tile`);
  }
  const ids = pluginsFor("life", { teacher: false }).map((p) => p.id);
  for (const id of READS) assert.ok(ids.includes(`life-${id}`), `life-${id} is in the Plugin Store`);
  assert.equal(ids.includes("life-dailyhub"), false);
  assert.equal(PLUGINS.some((p) => p.id === "life-dailyhub"), false);
});

test("pages picked inside Daily Reads stay on, each in the menu", () => {
  const f = cleanFamily({ sections: { dailyhub: true, news: true, dictionary: true }, bundleSet: { dailyhub: true } });
  assert.equal(isOn("dailyhub", f), false);
  assert.equal(isOn("news", f), true);
  assert.equal(isOn("dictionary", f), true);
  assert.equal(isOn("history", f), false);
});

test("the four still count as one of Free's plugins together", () => {
  const one = lifeApps({ family: { sections: { news: true } } });
  const all = lifeApps({ family: { sections: { news: true, history: true, trending: true, dictionary: true } } });
  assert.equal(all.length, one.length);
  assert.equal(all.filter((a) => a === "section:dailyhub").length, 1);
  const history = PLUGINS.find((p) => p.id === "life-history")!;
  const f = cleanFamily({ sections: { news: true } });
  assert.equal(countsAsApp("life", history, f), false, "adding one beside another uses no new slot");
  assert.equal(countsAsApp("life", history, cleanFamily({ sections: {} })), true);
  assert.equal(countsAsApp("life", history), true);
});
