// Arise Video Editor (shared/videoEditor.ts): the timeline's arithmetic, and the plugin's place in the kit and both hubs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addText, clipAt, clipSpan, clipStarts, cleanProject, clock, clock2, emptyProject, fadeAt, projectLength, removeItem, rulerStep, setClip, splitAt, textsAt, trimClip, usedMedia, type VClip, type VProject } from "../shared/videoEditor";
import { kitDef } from "../shared/pluginKit";
import { KIT_LIFE_INDEX } from "../shared/kitIndex";
import { pluginsFor } from "../shared/pluginStore";

const clip = (id: string, length: number, extra: Partial<VClip> = {}): VClip => ({ id, name: `${id}.mp4`, kind: "video", length, in: 0, out: length, speed: 1, volume: 1, opacity: 1, media: `m-${id}`, ...extra });
const proj = (...clips: VClip[]): VProject => ({ ...emptyProject("Launch recap"), clips });
let n = 0;
const makeId = () => `new${++n}`;

test("clips play end to end, after their trim and speed", () => {
  const p = proj(clip("a", 10, { in: 2, out: 8 }), clip("b", 8, { speed: 2 }));
  assert.equal(clipSpan(p.clips[0]), 6);
  assert.equal(clipSpan(p.clips[1]), 4);
  assert.deepEqual(clipStarts(p.clips), [0, 6]);
  assert.equal(projectLength(p), 10);
  const hit = clipAt(p.clips, 7)!;
  assert.equal(hit.index, 1);
  assert.equal(hit.local, 2, "one second into a 2× clip is two seconds into its file");
  assert.equal(clipAt(p.clips, 1)!.local, 3, "a trimmed clip starts at its in point");
  assert.equal(clipAt(p.clips, 99)!.index, 1, "past the end shows the last clip");
  assert.equal(clipAt([], 1), null);
});

test("split cuts the clip under the playhead in two, and not at its very edge", () => {
  const p = proj(clip("a", 10), clip("b", 5));
  const { project, id } = splitAt(p, 4, makeId);
  assert.ok(id);
  assert.equal(project.clips.length, 3);
  assert.deepEqual(project.clips.map((c) => [c.in, c.out]), [[0, 4], [4, 10], [0, 5]]);
  assert.equal(project.clips[1].media, "m-a", "both halves use the same file");
  assert.equal(projectLength(project), 15, "a split doesn't change the length");
  assert.equal(splitAt(p, 0.05, makeId).id, null);
  assert.equal(splitAt(p, 9.95, makeId).id, null);
});

test("trim keeps a clip inside its file and at least a moment long; a picture can run longer", () => {
  let p = proj(clip("a", 10));
  p = trimClip(p, "a", "in", -3);
  assert.equal(p.clips[0].in, 0);
  p = trimClip(p, "a", "out", 50);
  assert.equal(p.clips[0].out, 10);
  p = trimClip(p, "a", "in", 9.99);
  assert.ok(p.clips[0].out - p.clips[0].in >= 0.2 - 1e-9);
  let q = proj(clip("pic", 3, { kind: "image" }));
  q = trimClip(q, "pic", "out", 8);
  assert.equal(q.clips[0].out, 8);
});

test("speed, volume and opacity stay in range", () => {
  const p = setClip(proj(clip("a", 4)), "a", { speed: 9, volume: -1, opacity: 2 });
  assert.deepEqual([p.clips[0].speed, p.clips[0].volume, p.clips[0].opacity], [4, 0, 1]);
});

test("text boxes sit at the playhead, show while it passes, and can be removed", () => {
  const { project, id } = addText(proj(clip("a", 10)), 2, "We shipped it.", makeId);
  assert.deepEqual(project.texts.map((t) => [t.start, t.end]), [[2, 5]]);
  assert.equal(textsAt(project.texts, 3).length, 1);
  assert.equal(textsAt(project.texts, 5).length, 0);
  assert.equal(removeItem(project, id).texts.length, 0);
});

test("fades, clocks and the ruler", () => {
  const p = proj(clip("a", 10));
  assert.equal(fadeAt(p, 0), 0);
  assert.equal(fadeAt(p, 5), 1);
  assert.equal(fadeAt({ ...p, fade: false }, 0), 1);
  assert.equal(clock(64.4), "1:04");
  assert.equal(clock2(12), "00:12");
  assert.equal(rulerStep(9), 10);
  assert.equal(rulerStep(100), 1);
});

test("a saved project reads back, and broken parts are dropped", () => {
  const p = proj(clip("a", 10, { in: 1, out: 4 }));
  p.music = { name: "Soft piano", media: "mm", length: 64, volume: 0.5 };
  const back = cleanProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(back, p);
  const bad = cleanProject({ clips: [{ id: 1 }, { id: "x", media: "m", length: 2, in: 5, out: 1, speed: 99 }], texts: "no" });
  assert.equal(bad.clips.length, 1);
  assert.ok(bad.clips[0].out > bad.clips[0].in);
  assert.equal(bad.clips[0].speed, 4);
  assert.deepEqual([...usedMedia(back)].sort(), ["m-a", "mm"]);
});

test("Arise Video Editor is a kit app offered in LifeHub and WorkHub", () => {
  const def = kitDef("video-editor");
  assert.equal(def?.type, "video");
  assert.ok(KIT_LIFE_INDEX.includes("video-editor"));
  assert.ok(pluginsFor("life", { teacher: false }).some((p) => p.name === "Arise Video Editor"), "LifeHub");
  assert.ok(pluginsFor("work", { teacher: true }).some((p) => p.name === "Arise Video Editor"), "WorkHub");
  const kit = readFileSync(new URL("../client/src/components/plugin-kit/KitPlugin.tsx", import.meta.url), "utf8");
  assert.match(kit, /def\.type === "video"/);
  assert.match(kit, /lazy\(\(\) => import\("\.\/VideoEditor"\)\)/);
});
