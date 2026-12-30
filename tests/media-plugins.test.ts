// Audiobooks, Music, Radio, Study Podster and Social out of Arise Podcasts, each its own plugin, and Social as a real
// social network (the owner, Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MEDIA_PLUGINS } from "../shared/mediaPlugins";
import { superAppOf, superPagesFor } from "../shared/superApps";
import { pluginsFor } from "../shared/pluginStore";
import { ADD_ON_SECTIONS, FAMILY_SECTIONS, TOGGLEABLE } from "../shared/familyHub";

const ids = ["audiobooks", "music", "radio", "studypod", "arisesocial"] as const;

test("five plugins of their own, each a LifeHub section that starts off until added", () => {
  assert.deepEqual(MEDIA_PLUGINS.map((m) => m.id), [...ids]);
  const life = pluginsFor("life", { teacher: false });
  for (const id of ids) {
    assert.ok((FAMILY_SECTIONS as readonly string[]).includes(id), id);
    assert.ok((TOGGLEABLE as readonly string[]).includes(id) && (ADD_ON_SECTIONS as readonly string[]).includes(id), id);
    const p = life.find((x) => x.id === `life-${id}`);
    assert.ok(p, `life-${id} in the store`);
    assert.deepEqual(p!.target, { kind: "section", section: id });
  }
});

test("Arise Podcasts no longer has those pages", () => {
  const pod = superAppOf("podster")!;
  for (const gone of ["books", "music", "radio", "study", "social"]) assert.ok(!pod.pages.some((p) => p.id === gone), gone);
  assert.deepEqual(superPagesFor(pod, ["books", "social", "library"]), ["home", "library"]);
  assert.doesNotMatch(pod.tagline + pod.description, /audiobook|music|radio|Podster Social/i);
});

test("each opens on its own screen in the hub, and Arise Social is a social network, not podcast talk", () => {
  const duo = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  // Now Playing (Dec 30, 2026) keeps one playing while another shows, so the check is on any name for the plugin shown.
  assert.match(duo, /MEDIA_PLUGIN_BY_ID\.has\((\w+)\) \? [^\n]*<PodsterInDuo key=\{\1\} only=\{\1 as MediaPluginId\}/);
  const pod = readFileSync("client/src/components/super-apps/PodsterInDuo.tsx", "utf8");
  assert.match(pod, /<SocialApp brand="arise"/);
  assert.match(pod, /isn't available on student accounts/);
  const social = readFileSync("client/src/components/family-hub/earshot/social/SocialApp.tsx", "utf8");
  assert.match(social, /\$\{arise \? "&general=1" : ""\}/, "the feed asks for everyone's posts, not episodes");
  assert.match(social, /onPodPlus\(\) \|\| arise \? \[\] : \[\["clips", "Clips"\]\]/, "no Clips tab");
  assert.match(social, /\.\.\.\(arise \? \[\] : \[\{ label: "Podcast episode or go live"/);
  assert.match(readFileSync("client/src/components/family-hub/earshot/social/Composer.tsx", "utf8"), /\{!ctx\.general && <Tool label="Episode"/);
  const server = readFileSync("server/podcastSocial.ts", "utf8");
  assert.match(server, /const general = req\.query\?\.general === "1";/);
  assert.match(server, /if \(general\) q = q\.in\("kind", \["text", "repost"\]\);/);
  assert.match(server, /featured: !general && /);
});

test("all five are premium plugins on the Super apps shelf, free with a Todo Super App login (not one of Free's plugins)", async () => {
  const { pluginTier, pluginShelf } = await import("../shared/pluginStore");
  const { countsAsApp } = await import("../shared/todoPlan");
  const { isPluginApp } = await import("../shared/superApps");
  const life = pluginsFor("life", { teacher: false });
  for (const id of ids) {
    const p = life.find((x) => x.id === `life-${id}`)!;
    assert.equal(pluginTier(p), "premium", id);
    assert.equal(pluginShelf(p), "Super apps", id);
    assert.equal(p.premium, undefined, `${id} has no price`);
    assert.equal(countsAsApp("life", p), false, `${id} doesn't use a free plugin slot`);
    assert.ok(isPluginApp(id) && p.description.includes("Free with your Todo Super App login"), id);
  }
});
