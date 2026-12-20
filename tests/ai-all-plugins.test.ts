// Arise Intelligence reaches EVERY plugin in the gallery (the owner, Nov 29, 2026: "ALL yes ALL 400+ PLUGINS"), in
// LifeHub, FamilyHub and WorkHub. Each plugin is sorted by how the AI reaches it; a plugin of a kind no route covers
// fails this test, so a new kind of plugin can't be added without giving the AI a way in.
import test from "node:test";
import assert from "node:assert/strict";
import { pluginsFor } from "../shared/pluginStore";
import { kitDef } from "../shared/pluginKit";
import { premiumAppOf, isAiApp } from "../shared/appActions";
import { cleanMakeFile, fileContent, docHtml } from "../shared/officeActions";
import { applyAll, cleanActions, emptyAssistant, onlyAsked, picture, readAnswer, type World } from "../shared/lifeAssistant";
import { emptyFamily } from "../shared/familyHub";
import { PRO_APPS } from "../shared/pro/apps";
import { emptyFit } from "../shared/fit";
import { emptyWorkspace } from "../shared/teacherHub";
import { applyWorkData, workPicture } from "../shared/workAssistant";

const now = new Date("2026-11-29T10:00:00");
const world = (): World => ({ tasks: [], lists: [{ id: "personal", name: "Personal" }], family: emptyFamily(), fit: emptyFit() });

/** How the AI reaches one plugin, or "" when nothing does. */
function route(p: any): string {
  const t = p.target;
  switch (t.kind) {
    case "kit": return kitDef(t.id) ? "kit data (kitBlock + data_add/update/remove)" : "";
    case "officeApp": {
      if (premiumAppOf(p)) return "premium plugin data (look app:<id> + app actions)";
      if (/^#\/office\?/.test(t.href)) return "make_file (Docs, Sheets, Slides)";
      return "open_app / add_plugin (its own screen)";
    }
    case "section": case "layer": case "widget": case "tab": return "hub data (Plugin data + data_*) and open_app";
    case "fitPart": return "fitness data (fit.* + log_food/log_workout…)";
    case "notesApp": case "sheetsApp": case "driveApp": case "dropApp": case "brief": case "tips": case "assistant": case "assistantPro": case "connection": case "app": return "open_app / add_plugin";
    default: return "";
  }
}

test("every plugin in every hub has a way in for Arise Intelligence", () => {
  let total = 0;
  for (const hub of ["life", "work"] as const) {
    const all = pluginsFor(hub, { teacher: true, arise: true });
    assert.ok(all.length > 400, `${hub} has ${all.length} plugins`);
    for (const p of all) {
      total++;
      assert.ok(route(p), `${hub}: ${p.name} [${p.id}] (${p.target.kind}) is out of the AI's reach`);
      // Every plugin can be added, removed and opened by id.
      for (const type of ["add_plugin", "remove_plugin", "open_app"]) assert.equal(cleanActions([{ type, id: p.id }]).length, 1, `${type} ${p.id}`);
    }
  }
  assert.ok(total > 900);
});

test("every kit plugin shows with its fields, and the AI can add, change and remove its entries", () => {
  const kits = pluginsFor("life", { teacher: true, arise: true }).filter((p) => p.target.kind === "kit").map((p: any) => p.target.id as string);
  assert.ok(kits.length > 100);
  const w = world();
  (w.family as any).kitInstalled = kits;
  const p = picture(w, { name: "Jay", now }, emptyAssistant());
  const seen = p.text + Object.values(p.more).join("\n");
  for (const id of kits) assert.ok(seen.includes(`[${id}]`), `kit ${id} not in the picture`);
  assert.ok(p.text.length <= 12000);
  const add = cleanActions([{ type: "data_add", key: "kit", item: { plugin: kits[0], data: { name: "Museum" } } }]);
  const r = applyAll(add, w, emptyAssistant(), p.refs, now, () => "k-new");
  assert.equal(r.done.length, 1);
  assert.match(r.done[0].label, /^Added to /);
  assert.equal(((r.world.family as any).kit as any[]).at(-1).plugin, kits[0]);
});

test("WorkHub's kits and lists are in its picture and can be added to", () => {
  const ws: any = emptyWorkspace();
  const kits = pluginsFor("work", { teacher: true, arise: true }).filter((p) => p.target.kind === "kit").map((p: any) => p.target.id as string);
  ws.kitInstalled = kits.slice(0, 50);
  const pic = workPicture(ws, "2026-11-29", emptyAssistant());
  const seen = pic.text + Object.values(pic.more).join("\n");
  for (const id of kits.slice(0, 50)) assert.ok(seen.includes(`[${id}]`), `work kit ${id}`);
  const r = applyWorkData(ws, { type: "data_add", key: "work.kit", item: { plugin: kits[0], data: { item: "Markers" } } }, pic.refs, emptyAssistant(), () => "x1");
  assert.ok(r && /Added to/.test(r.label));
});

test("every premium plugin is one the AI may read and change", () => {
  const pro = [...pluginsFor("life", { teacher: true, arise: true }), ...pluginsFor("work", { teacher: true, arise: true })].map(premiumAppOf).filter(Boolean);
  assert.ok(pro.length >= 60);
  for (const a of pro) assert.ok(isAiApp(a), a);
  // Every premium plugin, including ones kept out of the gallery's list (Potty Training sits in the Health app).
  for (const a of PRO_APPS) assert.ok(isAiApp(`pro-${a.id}`), a.id);
});

test("the AI makes Docs, Sheets and Slides in the editors' own formats", () => {
  const doc = cleanMakeFile({ kind: "doc", name: "Letter", text: "# Field trip\nWe go Friday.\n- Bring lunch\n- Wear shoes" })!;
  assert.equal((fileContent(doc) as any).html, "<h1>Field trip</h1><p>We go Friday.</p><ul><li>Bring lunch</li><li>Wear shoes</li></ul>");
  assert.equal(docHtml("<script>x</script><p>Hi</p>").includes("script"), false);
  const sheet = cleanMakeFile({ kind: "sheet", name: "Budget", rows: [["Item", "Cost"], ["Rent", 1200], ["Total", "=SUM(B2:B2)"]] })!;
  const wb: any = fileContent(sheet);
  assert.equal(wb.sheets[0].cells["0:0"].v, "Item");
  assert.equal(wb.sheets[0].cells["1:1"].v, "1200");
  assert.equal(wb.sheets[0].cells["2:1"].v, "=SUM(B2:B2)");
  const deck: any = fileContent(cleanMakeFile({ kind: "slides", name: "Volcanoes", slides: [{ title: "Volcanoes" }, { title: "How", bullets: ["Magma"] }] })!);
  assert.equal(deck.slides.length, 2);
  assert.ok(JSON.stringify(deck.slides[1]).includes("Magma"));
  assert.equal(cleanMakeFile({ kind: "doc", name: "x", text: "  " }), null);
  assert.equal(cleanMakeFile({ kind: "exe", name: "x", text: "a" }), null);
  // From the AI's answer, kept when they asked for one.
  const { actions } = readAnswer(JSON.stringify({ reply: "Made it.", actions: [{ type: "make_file", kind: "doc", name: "Notes", text: "Hello" }] }));
  assert.equal(actions[0].type, "make_file");
  assert.equal(onlyAsked(actions, "write me a doc about volcanoes", () => "").keep.length, 1);
});
