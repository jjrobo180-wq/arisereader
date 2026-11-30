// Fidget Spinners: ten full-screen spinners with haptics, in every hub, plain (no emoji, no color effects).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FAMILY_SECTIONS, TOGGLEABLE } from "../shared/familyHub";
import { HUB_TABS } from "../shared/teacherHub";
import { PLUGINS } from "../shared/pluginStore";

const ui = readFileSync("client/src/components/Spinners.tsx", "utf8");

test("ten spinners, each full screen, with haptics on every arm and when caught", () => {
  const ids = [...ui.matchAll(/\{ id: "(\w+)", name: "/g)].map((m) => m[1]);
  assert.deepEqual(ids, ["tri", "bar", "quad", "hex", "ring", "blade", "disc", "star", "gear", "orbit"]);
  assert.match(ui, /if \(d !== r\.detent\) \{ r\.detent = d; buzz\("tick"\); \}/);
  assert.match(ui, /buzz\("medium"\); \/\/ caught it/);
  assert.match(ui, /createPortal\(<div className="fixed inset-0 z-\[700\]/);
  // Plain: no emoji, no gradients, no color animation; only the spin moves.
  assert.doesNotMatch(ui, /\p{Extended_Pictographic}/u);
  assert.doesNotMatch(ui, /Gradient|animate-|@keyframes|hue-rotate/);
});

test("in every hub: LifeHub and FamilyHub sections, a WorkHub tab, and the Plugin Gallery", () => {
  assert.ok((FAMILY_SECTIONS as readonly string[]).includes("spinners") && TOGGLEABLE.includes("spinners" as any));
  assert.ok((HUB_TABS as readonly string[]).includes("spinners"));
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /shown === "spinners" \? <Spinners \/>/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /tab === "spinners" && <Spinners \/>/);
  assert.ok(PLUGINS.some((p) => p.id === "life-spinners") && PLUGINS.some((p) => p.id === "work-spinners"));
  assert.match(readFileSync("client/src/components/family-hub/Members.tsx", "utf8"), /spinners: \{ label: "Fidget Spinners"/);
});
