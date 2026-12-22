// Plugin Maker, strictly prototype 4 (the owner, Dec 22, 2026): Ari builds plugins from what people say or type, and
// hundreds of plugs sit beside the chat; any plug can be moved, sized and given its own look.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGS, PLUG_CATS, addPlug, searchPlugs } from "../shared/plugs";
import { BLOCK_INFO, cleanBlock, cleanLook, cleanPos, cleanSpec, fromTemplate, placePlug, GRID_COLS } from "../shared/pluginMaker";
import { MAKER_SYSTEM, makerPrompt, readMakerAnswer } from "../server/pluginMakerAI";
import { KIT_ICONS } from "../client/src/components/plugin-kit/kitIcons";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const EMOJI = /\p{Extended_Pictographic}/u;

test("hundreds of plugs, every one a real block with a drawn icon and no emoji", () => {
  assert.ok(PLUGS.length >= 250, `${PLUGS.length} plugs`);
  for (const c of PLUG_CATS) assert.ok(PLUGS.some((p) => p.cat === c), c);
  const ids = new Set<string>();
  for (const p of PLUGS) {
    assert.ok(!ids.has(p.id), p.id); ids.add(p.id);
    assert.ok(KIT_ICONS[p.icon], `${p.id}: ${p.icon}`);
    assert.ok(cleanBlock(p.block), `${p.id} cleans`);
    assert.ok(!EMOJI.test(JSON.stringify(p)), `${p.id} has an emoji`);
    assert.ok(p.w >= 1 && p.w <= 12 && p.h >= 2, p.id);
  }
  for (const want of ["timer", "clock", "calendar", "text", "checklist", "tracker", "goal", "chart", "dice", "picker", "quiz", "calculator", "notes", "photos", "countdown", "stopwatch"])
    assert.ok(PLUGS.some((p) => p.block.type === want), `a ${want} plug`);
  assert.ok(searchPlugs("timer").length >= 20);
  assert.ok(searchPlugs("word").some((p) => p.block.type === "text"), "word boxes");
  assert.deepEqual(searchPlugs("tokyo").map((p) => p.block.zone), ["Asia/Tokyo"]);
});

test("adding plugs fills the grid without overlaps; sizes and looks are kept and cleaned", () => {
  let s = cleanSpec({ layout: "free", blocks: [] });
  for (const p of PLUGS.slice(0, 30)) s = addPlug(s, p).spec;
  s = cleanSpec(s);
  assert.equal(s.layout, "free");
  assert.equal(s.blocks.length, 30);
  const over = (a: any, b: any) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  for (let i = 0; i < s.blocks.length; i++) for (let j = i + 1; j < s.blocks.length; j++) assert.ok(!over(s.blocks[i].pos, s.blocks[j].pos), `${i} and ${j} overlap`);
  assert.deepEqual(cleanPos({ x: 11, y: -3, w: 9, h: 999 }), { x: 11, y: 0, w: 1, h: 80 });
  assert.deepEqual(cleanLook({ color: "#ABCDEF", bg: "red", font: "comic", size: "xl", corners: "round", border: false, script: "x" }), { color: "#abcdef", size: "xl", corners: "round", border: false });
  assert.equal(cleanLook({}), null);
  const old = cleanSpec({ ...fromTemplate("plant-care"), layout: "free" });
  assert.ok(old.blocks.every((b) => b.pos && b.pos.x + b.pos.w <= GRID_COLS), "an older plugin gets places when switched to plugs");
  assert.deepEqual(placePlug([{ pos: { x: 0, y: 0, w: 6, h: 4 } }], 6, 4), { x: 6, y: 0, w: 6, h: 4 });
  const chart = addPlug(addPlug(cleanSpec({ layout: "free" }), PLUGS.find((p) => p.block.type === "tracker")!).spec, PLUGS.find((p) => p.block.type === "chart")!).spec;
  assert.equal(chart.blocks[1].source, chart.blocks[0].id, "a chart shows the tracker already there");
  for (const t of ["clock", "stopwatch", "dice", "picker"] as const) assert.ok(BLOCK_INFO[t] && KIT_ICONS[BLOCK_INFO[t].icon], t);
  assert.equal(cleanBlock({ type: "clock", zone: "Not/AZone" })!.zone, undefined);
  assert.equal(cleanBlock({ type: "dice", sides: 1000, count: 50 })!.sides, 100);
  assert.deepEqual(cleanBlock({ type: "picker", items: ["Only one"] })!.items, ["Yes", "No"]);
});

test("Ari only builds plugins, and what it sends is cleaned into the same plugin", () => {
  assert.match(MAKER_SYSTEM, /ONLY help make and change plugins/);
  assert.match(MAKER_SYSTEM, /"spec": null/);
  assert.match(MAKER_SYSTEM, /Never use the links block/);
  const before = cleanSpec({ layout: "free", name: "Mine" });
  const prompt = makerPrompt([{ role: "user", text: "make a water tracker" }], before);
  assert.ok(prompt.includes("Person: make a water tracker") && prompt.includes('"name":"Mine"'));
  const r = readMakerAnswer(JSON.stringify({ reply: "Done! 💧 I made it.", plugs: ["time-5-minute-timer", "nope"],
    spec: { id: "m-hacked0", name: "Water", layout: "free", blocks: [{ id: "w1aaa", type: "tracker", unit: "glasses", goal: 8, pos: { x: 0, y: 0, w: 6, h: 10 }, look: { color: "#0e7490" } }, { type: "script", code: "alert(1)" }] } }), before);
  assert.equal(r.reply, "Done! I made it.", "no emoji");
  assert.deepEqual(r.plugs, ["time-5-minute-timer"]);
  assert.equal(r.spec!.id, before.id, "the plugin keeps its own id");
  assert.equal(r.spec!.blocks.length, 1, "only real blocks");
  assert.equal(r.spec!.blocks[0].look!.color, "#0e7490");
  assert.equal(readMakerAnswer(JSON.stringify({ reply: "I only build plugins.", spec: null }), before).spec, null);
  assert.throws(() => readMakerAnswer("not json", before));
});

test("Plugin Maker is the chat, the plugs and the plugin, with no Notion wording", () => {
  const ai = read("client/src/components/plugin-maker/MakerAI.tsx");
  for (const id of ["maker-chat", "maker-plugs", "maker-canvas", "maker-plug-panel", "maker-mic", "maker-ask", "maker-chat-plugs", "plug-size-panel"]) assert.ok(ai.includes(id), id);
  assert.ok(ai.includes('"/api/plugin-maker/ai"') && ai.includes("listen("), "Ari is asked, and can be talked to");
  const app = read("client/src/components/plugin-maker/MakerApp.tsx");
  assert.ok(app.includes("<MakerAI"), "Plugin Maker opens on Ari");
  for (const f of ["client/src/components/plugin-maker/MakerAI.tsx", "client/src/components/plugin-maker/MakerApp.tsx", "client/src/components/plugin-maker/FreeCanvas.tsx", "shared/plugs.ts", "shared/pluginStore.ts"]) {
    const words = read(f).split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n");
    assert.ok(!/Notion/.test(words), `${f} says Notion`);
  }
  assert.ok(!/Notion/.test(BLOCK_INFO.database.line));
  const canvas = read("client/src/components/plugin-maker/FreeCanvas.tsx");
  assert.ok(canvas.includes("plug-move") && canvas.includes("plug-size"), "drag to move and to size");
});

test("moving or sizing a plug pushes what it covers down", async () => {
  const { settle } = await import("../shared/pluginMaker");
  const blocks = cleanSpec({ layout: "free", blocks: [{ id: "aaa1", type: "notes", pos: { x: 0, y: 0, w: 6, h: 16 } }, { id: "bbb1", type: "notes", pos: { x: 0, y: 10, w: 6, h: 6 } }, { id: "ccc1", type: "notes", pos: { x: 0, y: 16, w: 6, h: 6 } }] }).blocks;
  const out = settle(blocks, "aaa1");
  assert.deepEqual(out.map((b) => b.pos!.y), [0, 16, 22]);
});
