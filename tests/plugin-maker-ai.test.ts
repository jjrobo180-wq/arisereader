// Plugin Maker (the owner, Dec 22, 2026): Ari builds plugins from what people say or type, and hundreds of plugs go
// on the page. Rebuilt the same night quiet and minimal like Notion ("the drag and drop sucks, selecting things suck"):
// a plugin is a page, plugs come from "/" or the +, a handle drags a block above, below or beside another, and a
// picked block gets a soft tint and its own menu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGS, PLUG_CATS, addPlug, searchPlugs } from "../shared/plugs";
import { BLOCK_INFO, cleanBlock, cleanLook, cleanPos, cleanSpec, freeToPage, fromTemplate, moveBlock, pageRows, placePlug } from "../shared/pluginMaker";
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

test("plugs go on the page in order; a chart finds its tracker; looks and sizes are cleaned", () => {
  let s = cleanSpec({ layout: "page", blocks: [] });
  for (const p of PLUGS.slice(0, 30)) s = addPlug(s, p).spec;
  s = cleanSpec(s);
  assert.equal(s.layout, "page");
  assert.deepEqual(s.blocks.map((b) => b.type), PLUGS.slice(0, 30).map((p) => p.block.type), "in the order added");
  assert.ok(s.blocks.every((b) => !b.pos), "no grid places on a page");
  // Added under the picked block.
  const mid = addPlug(s, PLUGS.find((p) => p.block.type === "dice")!, s.blocks[0].id);
  assert.equal(mid.spec.blocks[1].id, mid.id);
  assert.deepEqual(cleanPos({ x: 11, y: -3, w: 9, h: 999 }), { x: 11, y: 0, w: 1, h: 80 });
  assert.deepEqual(cleanLook({ color: "#ABCDEF", bg: "red", font: "comic", size: "xl", corners: "round", border: false, script: "x" }), { color: "#abcdef", size: "xl", corners: "round", border: false });
  assert.equal(cleanLook({}), null);
  assert.deepEqual(placePlug([{ pos: { x: 0, y: 0, w: 6, h: 4 } }], 6, 4), { x: 6, y: 0, w: 6, h: 4 });
  const chart = addPlug(addPlug(cleanSpec({ layout: "page" }), PLUGS.find((p) => p.block.type === "tracker")!).spec, PLUGS.find((p) => p.block.type === "chart")!).spec;
  assert.equal(chart.blocks[1].source, chart.blocks[0].id, "a chart shows the tracker already there");
  for (const t of ["clock", "stopwatch", "dice", "picker"] as const) assert.ok(BLOCK_INFO[t] && KIT_ICONS[BLOCK_INFO[t].icon], t);
  assert.equal(cleanBlock({ type: "clock", zone: "Not/AZone" })!.zone, undefined);
  assert.equal(cleanBlock({ type: "dice", sides: 1000, count: 50 })!.sides, 100);
  assert.deepEqual(cleanBlock({ type: "picker", items: ["Only one"] })!.items, ["Yes", "No"]);
  // Column widths: kept between 0.25 and 4, and only on a page.
  assert.equal(cleanBlock({ type: "notes", grow: 9 })!.grow, 4);
  assert.equal(cleanBlock({ type: "notes", grow: 1 })!.grow, undefined);
  assert.equal(cleanSpec({ layout: "stack", blocks: [{ type: "notes", grow: 2 }] }).blocks[0].grow, undefined);
});

test("blocks are dragged above, below, or to another's left or right edge as columns", () => {
  const s = cleanSpec({ layout: "page", blocks: ["aaa1", "bbb1", "ccc1", "ddd1"].map((id) => ({ id, type: "notes" })) });
  const ids = (l: typeof s.blocks) => pageRows(l).map((r) => r.map((b) => b.id.slice(0, 1)).join("+")).join(" | ");
  let l = moveBlock(s.blocks, "ddd1", "aaa1", "left");
  assert.equal(ids(l), "d+a | b | c");
  l = moveBlock(l, "ccc1", "aaa1", "beside");
  assert.equal(ids(l), "d+a+c | b");
  l = moveBlock(l, "bbb1", "aaa1", "left");
  assert.equal(ids(l), "b | d+a+c", "a fourth column goes above the row instead");
  l = moveBlock(l, "aaa1", "bbb1", "after");
  assert.equal(ids(l), "b | a | d+c");
});

test("a plugin made on the free grid opens as a page, side-by-side plugs as columns, nothing lost", () => {
  const free = cleanSpec({ layout: "free", blocks: [
    { id: "tim1", type: "timer", pos: { x: 0, y: 0, w: 4, h: 10 } }, { id: "not1", type: "notes", pos: { x: 4, y: 0, w: 8, h: 10 } },
    { id: "chk1", type: "checklist", pos: { x: 0, y: 10, w: 12, h: 10 } }] });
  const page = freeToPage(free);
  assert.equal(page.layout, "page");
  assert.deepEqual(page.blocks.map((b) => [b.id, !!b.beside, b.grow ?? 1]), [["tim1", false, 0.67], ["not1", true, 1.33], ["chk1", false, 1]]);
  assert.ok(page.blocks.every((b) => !b.pos));
  const old = freeToPage(cleanSpec(fromTemplate("plant-care")));
  assert.equal(old.blocks.length, cleanSpec(fromTemplate("plant-care")).blocks.length, "every block kept");
});

test("Ari only builds plugins, and what it sends is cleaned into the same plugin", () => {
  assert.match(MAKER_SYSTEM, /ONLY help make and change plugins/);
  assert.match(MAKER_SYSTEM, /"spec": null/);
  assert.match(MAKER_SYSTEM, /Never use the links block/);
  assert.match(MAKER_SYSTEM, /"layout": "page"/);
  const before = cleanSpec({ layout: "page", name: "Mine" });
  const prompt = makerPrompt([{ role: "user", text: "make a water tracker" }], before);
  assert.ok(prompt.includes("Person: make a water tracker") && prompt.includes('"name":"Mine"'));
  const r = readMakerAnswer(JSON.stringify({ reply: "Done! 💧 I made it.", plugs: ["time-5-minute-timer", "nope"],
    spec: { id: "m-hacked0", name: "Water", layout: "page", blocks: [{ id: "w1aaa", type: "tracker", unit: "glasses", goal: 8, look: { color: "#0e7490" } }, { type: "script", code: "alert(1)" }] } }), before);
  assert.equal(r.reply, "Done! I made it.", "no emoji");
  assert.deepEqual(r.plugs, ["time-5-minute-timer"]);
  assert.equal(r.spec!.id, before.id, "the plugin keeps its own id");
  assert.equal(r.spec!.blocks.length, 1, "only real blocks");
  assert.equal(r.spec!.blocks[0].look!.color, "#0e7490");
  assert.equal(readMakerAnswer(JSON.stringify({ reply: "I only build plugins.", spec: null }), before).spec, null);
  assert.throws(() => readMakerAnswer("not json", before));
});

test("Plugin Maker is a quiet page with Ari and the plugs beside it, and no Notion wording", () => {
  const ai = read("client/src/components/plugin-maker/MakerAI.tsx");
  for (const id of ["maker-chat", "maker-canvas", "maker-plug-panel", "maker-mic", "maker-ask", "maker-chat-plugs", "maker-sidebar", "maker-ari-toggle", "maker-full-screen", "maker-toolbar", "maker-tb-delete", "maker-tb-add", "maker-sheet-", "maker-note-undo"]) assert.ok(ai.includes(id), id);
  assert.ok(ai.includes('"/api/plugin-maker/ai"') && ai.includes("listen("), "Ari is asked, and can be talked to");
  assert.ok(ai.includes("freeToPage(spec)"), "an older plugin opens as a page");
  const page = read("client/src/components/plugin-maker/PageView.tsx");
  for (const id of ["page-grip", "page-add-below", "page-block-menu", "page-picked", "page-drag-ghost", "page-col-resize", "page-slash", "block-menu-ask", "block-menu-settings", "block-menu-color", "block-menu-delete"]) assert.ok(page.includes(id), id);
  const picker = read("client/src/components/plugin-maker/PlugPicker.tsx");
  assert.ok(picker.includes("PLUGS.map") && page.includes("plugBlock(") && page.includes("pickerRows("), "every plug is in the / menu, by group");
  assert.ok(/"Backspace" \|\| e\.key === "Delete"/.test(page) && page.includes('e.key === "Escape"'), "a picked block answers the keyboard");
  const app = read("client/src/components/plugin-maker/MakerApp.tsx");
  assert.ok(app.includes("<MakerAI"), "Plugin Maker opens on it");
  for (const f of ["client/src/components/plugin-maker/MakerAI.tsx", "client/src/components/plugin-maker/MakerApp.tsx", "client/src/components/plugin-maker/PageView.tsx", "client/src/components/plugin-maker/PlugPicker.tsx", "shared/plugs.ts", "shared/pluginStore.ts"]) {
    const words = read(f).split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n");
    assert.ok(!/Notion/.test(words), `${f} says Notion`);
  }
  assert.ok(!/Notion/.test(BLOCK_INFO.database.line));
});

test("plugs are found by group first, then searched across every group", async () => {
  const { CATS, pickerRows, isCat, ALL_ITEMS } = await import("../client/src/components/plugin-maker/PlugPicker");
  const groups = pickerRows("", null);
  assert.ok(groups.every(isCat), "the groups come first, not one long list");
  assert.equal(groups.length, CATS.length);
  assert.equal((groups[0] as any).cat, "Basic");
  for (const g of CATS) { assert.ok(g.count > 0, g.cat); assert.ok(KIT_ICONS[g.icon], `${g.cat}: ${g.icon}`); assert.ok(!EMOJI.test(g.name + g.line)); }
  assert.equal(CATS.reduce((n, g) => n + g.count, 0), ALL_ITEMS.length, "every plug is in a group");
  const time = pickerRows("", "Time");
  assert.ok(time.length >= 20 && time.every((r) => !isCat(r) && r.section === "Time"));
  const found = pickerRows("timer", "Time");
  assert.ok(found.length > 0 && found.every((r) => !isCat(r)), "typing searches everything");
  assert.ok(pickerRows("heading", null).some((r) => !isCat(r) && r.slash?.style === "h1"));
  assert.deepEqual(pickerRows("zzzznothing", null), []);
});

test("every plug added is shown and can be undone; a picked block can be deleted from the phone's toolbar", () => {
  const ai = read("client/src/components/plugin-maker/MakerAI.tsx");
  assert.ok(/say\(`Added \$\{p\.name\}\.`, true\)/.test(ai), "a note says what was added, with Undo");
  assert.ok(ai.includes("show(made.id)"), "the page scrolls to the new plug and picks it");
  assert.ok(/if \(!wide\) setSheet\(null\)/.test(ai), "on a phone the plug sheet closes once one is picked");
  assert.ok(ai.includes("removeOne(picked.id)") && ai.includes("shiftOne(picked.id, -1)") && ai.includes("dupeOne(picked.id)"), "delete, move and copy from the toolbar");
  assert.ok(ai.includes("visualViewport"), "the toolbar rides above the keyboard");
  assert.ok(ai.includes('localStorage.getItem("maker-full") !== "0"'), "full screen unless turned off");
  assert.ok(!/move=\{\(\) => \{\}\}/.test(ai) && !/dupe=\{\(\) => \{\}\}/.test(ai), "a plug's settings move and copy for real");
});

test("a block's handle stays while the pointer travels to it, and a plug can be sized from its edges (Dec 23, 2026)", async () => {
  const page = read("client/src/components/plugin-maker/PageView.tsx");
  assert.ok(/absolute -left-\[52px\] top-0 hidden w-\[52px\] sm:block/.test(page), "a bridge over the left margin keeps the block hovered");
  assert.ok(page.includes("invisible opacity-0 delay-500"), "the handle lingers a moment instead of vanishing");
  assert.ok(!page.includes("pointer-events-none opacity-0 group-hover/blk:pointer-events-auto"), "no more handle that can't be reached");
  for (const id of ["plug-size-w", "plug-size-h", "plug-size-wh", "plug-size-badge"]) assert.ok(page.includes(id), id);
  assert.ok(read("client/src/components/plugin-maker/MakerAI.tsx").includes("plug-size-settings"), "sizes in a plug's settings too (phones)");
  const { cleanBox, cleanBlock, cleanSpec } = await import("../shared/pluginMaker");
  assert.deepEqual(cleanBox({ w: 50.4, h: 333 }), { w: 50, h: 333 });
  assert.equal(cleanBox({ w: 100, h: 10 }), null, "full width and too short mean fitting");
  assert.deepEqual(cleanBox({ w: 5, h: 99999 }), { h: 1600 });
  assert.deepEqual(cleanBlock({ type: "notes", box: { w: 60, h: 400 } })!.box, { w: 60, h: 400 });
  assert.equal(cleanSpec({ layout: "stack", blocks: [{ type: "notes", box: { w: 60 } }] }).blocks[0].box, undefined, "only on a page");
});

test("the plug menus close with their X, Escape, or a click outside (Dec 23, 2026)", () => {
  const page = read("client/src/components/plugin-maker/PageView.tsx");
  assert.ok(page.includes('data-testid="slash-close"') && page.includes('data-testid="block-menu-close"'), "an X on each");
  assert.ok(/window\.addEventListener\("pointerdown", onDown, true\)/.test(page) && page.includes("closeSlash();"), "a click outside the / menu closes it");
  assert.ok(page.includes('if (b && (b.text ?? "") === "/") patch(b.id, { text: "" })'), "a lone / is cleared when it closes");
});
