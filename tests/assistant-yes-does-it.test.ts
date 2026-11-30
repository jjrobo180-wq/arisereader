// Arise Intelligence: a yes to its own offer always does it. "Suggest a plugin" → "Meditations… Would you like me to
// add it?" → "Yes" added nothing and said "I couldn't do that from here" (Nov 30, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { agreedAppAction, findPlugin, ASSISTANT_SYSTEM } from "../shared/lifeAssistant";

const gallery = [
  { id: "life-meditate", name: "Meditations", tagline: "", category: "Health & wellness", installed: false },
  { id: "life-sleep", name: "Sleep", tagline: "", category: "Health & wellness", installed: true },
  { id: "work-wartime", name: "Wartime", tagline: "", category: "Creators & media", installed: false },
];
const app = { gallery, themes: [{ id: "studio", name: "Studio", tagline: "" }], apps: [{ id: "sleep", label: "Sleep" }, { id: "money", label: "Budget" }] };

test("a plugin is found by its id, the other hub's id, or its name", () => {
  assert.equal(findPlugin(gallery, "life-meditate")?.id, "life-meditate");
  assert.equal(findPlugin(gallery, "work-meditate")?.id, "life-meditate");
  assert.equal(findPlugin(gallery, "Meditations")?.id, "life-meditate");
  assert.equal(findPlugin(gallery, "meditation")?.id, "life-meditate");
  assert.equal(findPlugin(gallery, "nothing like it"), null);
});

test("yes to an offer to add, open or switch: the change it offered", () => {
  const offer = 'For helping with sleep and relaxation, the "Meditations" plugin could be great. Would you like me to add it to your WorkHub?';
  assert.deepEqual(agreedAppAction("Yes", offer, app, []), { type: "add_plugin", id: "life-meditate" });
  assert.deepEqual(agreedAppAction("sure", "Want me to open your Budget?", app, []), { type: "open_app", id: "money" });
  assert.deepEqual(agreedAppAction("ok", "I can switch you to the Studio theme. Want that?", app, []), { type: "set_theme", id: "studio" });
  assert.equal(agreedAppAction("what is it", offer, app, []), null, "only on a yes");
  assert.equal(agreedAppAction("yes", offer, app, [{ type: "add_plugin", id: "life-meditate" }]), null, "not twice");
});

test("the app does it, says so plainly when it can't, and the AI knows which hub it's in", () => {
  const ui = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(ui, /const agreed = agreedAppAction\(content, lastReply, latest\.current\.app\?\.info, actions\);/);
  assert.match(ui, /const p = findPlugin\(ap\.info\.gallery, a\.id\);/);
  assert.match(ui, /I couldn't find "\$\{a\.id\}" in the Plugin Gallery/);
  assert.match(ui, /They're in \$\{hub === "work" \? "WorkHub"/);
  assert.match(ASSISTANT_SYSTEM, /look at "gallery" and use its exact name/);
});
