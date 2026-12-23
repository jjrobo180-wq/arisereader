// Notion-style pages in Plugin Maker (the owner, Dec 22, 2026: "merge, start step 1"): page blocks, pages inside
// pages, columns made by dragging a block beside another, the slash menu, databases whose rows are records, and the
// Templates (the Notion-style tables) opening as pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BLOCK_INFO, BLOCK_TYPES, MAKER_TEMPLATES, PAGE_BLOCKS, PAGE_LIMITS, SLASH_ITEMS, allBlocks, blocksAt, cleanSpec, dbDoc, dbRecords, dbRows, dbSeedId,
  fromTemplate, insertAfter, makerProblems, makerText, moveBlock, newBlock, newText, pageFromTableTemplate, pageRows, pathTitles, removeBlock, slashMatches,
  turnInto, withBlocksAt, type Block,
} from "../shared/pluginMaker";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";
import { cleanCreatorDef } from "../shared/creatorStore";

const T = (id: string, extra: Partial<Block> = {}): Block => ({ id, type: "text", title: "", style: "p", text: id, ...extra });
const ids = (list: Block[]) => list.map((b) => `${b.beside ? "+" : ""}${b.id}`).join(" ");

test("page blocks are in the library, the slash menu and the Page group", () => {
  for (const t of PAGE_BLOCKS) { assert.ok((BLOCK_TYPES as readonly string[]).includes(t)); assert.equal(BLOCK_INFO[t].group, "Page"); }
  // The plugin blocks are in the same editor: one place to make anything.
  for (const t of ["list", "tracker", "timer", "quiz"]) assert.ok(SLASH_ITEMS.some((x) => x.type === t), t);
  assert.deepEqual(slashMatches("head").slice(0, 3).map((x) => x.name), ["Heading 1", "Heading 2", "Heading 3"]);
  assert.equal(slashMatches("to-do")[0].style, "todo");
  assert.equal(slashMatches("data")[0].type, "database");
  assert.equal(slashMatches("zzz").length, 0);
  assert.equal(slashMatches("").length, SLASH_ITEMS.length);
});

test("a page is cleaned: styles, limits, pictures, depth and one id per block", () => {
  const deep = { type: "page", id: "p1", blocks: [{ type: "page", id: "p2", blocks: [{ type: "page", id: "p3", blocks: [{ type: "page", id: "p4" }, { type: "text", id: "p1", text: "same id" }] }] }] };
  const img = "data:image/png;base64,AAAA";
  const s = cleanSpec({ layout: "page", cover: "dusk", wide: true, blocks: [
    { type: "text", style: "shout", text: "a\n\n\n\nb  c\u0007" },
    { type: "text", style: "h1", text: "Title", beside: true },
    deep,
    ...Array(20).fill(0).map(() => ({ type: "image", img })),
    { type: "callout", icon: "NotAnIcon", tone: "neon", text: "Look" },
  ] });
  assert.equal(s.layout, "page"); assert.equal(s.cover, "dusk"); assert.equal(s.wide, true);
  assert.equal(s.blocks[0].style, "p", "an unknown style is a paragraph");
  assert.equal(s.blocks[0].text, "a\n\nb c");
  assert.ok(!s.blocks[0].beside && !s.blocks[1].beside || s.blocks[1].beside, "the first block is never beside");
  assert.equal(s.blocks[0].beside, undefined);
  const flat = allBlocks(s.blocks);
  assert.equal(new Set(flat.map((b) => b.id)).size, flat.length, "every id once, inside pages too");
  assert.equal(flat.filter((b) => b.type === "page").length, 3, `pages go ${PAGE_LIMITS.depth} deep`);
  assert.equal(flat.filter((b) => b.img).length, PAGE_LIMITS.images);
  const callout = flat.find((b) => b.type === "callout")!;
  assert.equal(callout.icon, "Lightbulb"); assert.equal(callout.tone, "accent");
  // Not a page: no columns, no cover, and the old 24-block limit.
  const plain = cleanSpec({ layout: "stack", cover: "dusk", blocks: [T("aaa"), T("bbb", { beside: true }), ...Array(30).fill({ type: "notes" })] });
  assert.equal(plain.cover, undefined); assert.equal(plain.blocks[1].beside, undefined); assert.equal(plain.blocks.length, 24);
  assert.ok(cleanSpec({ layout: "page", blocks: Array(500).fill({ type: "text", text: "x" }) }).blocks.length <= PAGE_LIMITS.top);
});

test("columns: at most three side by side, and drag and drop keeps rows whole", () => {
  const four = cleanSpec({ layout: "page", blocks: [T("aaa"), T("bbb", { beside: true }), T("ccc", { beside: true }), T("ddd", { beside: true })] }).blocks;
  assert.deepEqual(pageRows(four).map((r) => r.length), [3, 1]);
  const list = [T("aaa"), T("bbb"), T("ccc"), T("ddd")];
  assert.equal(ids(moveBlock(list, "ddd", "aaa", "before")), "ddd aaa bbb ccc");
  assert.equal(ids(moveBlock(list, "aaa", "ccc", "after")), "bbb ccc aaa ddd");
  const cols = moveBlock(list, "ddd", "aaa", "beside");
  assert.equal(ids(cols), "aaa +ddd bbb ccc");
  assert.equal(ids(moveBlock(cols, "bbb", "aaa", "beside")), "aaa +ddd +bbb ccc");
  // A fourth one beside a full row goes under it instead.
  const full = moveBlock(moveBlock(cols, "bbb", "aaa", "beside"), "ccc", "ddd", "beside");
  assert.equal(ids(full), "aaa +ddd +bbb ccc");
  // Moving the first of a row out: the next one starts the row.
  assert.equal(ids(moveBlock(cols, "aaa", "ccc", "after")), "ddd bbb ccc aaa");
  // Dropping after a block in a row goes under the whole row.
  assert.equal(ids(moveBlock(cols, "ccc", "aaa", "after")), "aaa +ddd ccc bbb");
  assert.equal(ids(insertAfter(cols, "aaa", T("new"))), "aaa +ddd new bbb ccc");
  assert.equal(ids(insertAfter(cols, null, T("new"))), "new aaa +ddd bbb ccc");
  assert.equal(ids(removeBlock(cols, "aaa")), "ddd bbb ccc");
  assert.equal(ids(moveBlock(list, "zzz", "aaa", "before")), ids(list), "a block that isn't there changes nothing");
});

test("pages inside pages: find, change and name the page at a path", () => {
  const tree = cleanSpec({ layout: "page", blocks: [T("aaa"), { type: "page", id: "sub", title: "Trip", blocks: [{ type: "page", id: "sub2", title: "Day 1", blocks: [T("inner")] }] }] }).blocks;
  assert.equal(blocksAt(tree, ["sub", "sub2"])![0].id, "inner");
  assert.equal(blocksAt(tree, ["nope"]), null);
  assert.deepEqual(pathTitles(tree, ["sub", "sub2"]), ["Trip", "Day 1"]);
  const changed = withBlocksAt(tree, ["sub", "sub2"], (l) => insertAfter(l, "inner", T("more")));
  assert.equal(ids(blocksAt(changed, ["sub", "sub2"])!), "inner more");
  assert.equal(ids(blocksAt(tree, ["sub", "sub2"])!), "inner", "the old tree is left as it was");
  assert.equal(newBlock("page", []).blocks!.length, 1, "a new page starts with a line to type on");
});

test("the slash menu turns a block into another kind, in its place", () => {
  const b = T("abc", { text: "/head Groceries", beside: true });
  const h = turnInto(b, slashMatches("heading 2")[0], []);
  assert.equal(h.id, "abc"); assert.equal(h.style, "h2"); assert.equal(h.text, "Groceries");
  const list = turnInto(b, SLASH_ITEMS.find((x) => x.type === "checklist")!, []);
  assert.equal(list.id, "abc"); assert.equal(list.type, "checklist"); assert.equal(list.beside, true); assert.ok(list.items!.length);
  assert.equal(newText("todo", "x").style, "todo");
});

test("a database keeps its rows as records: starting rows once, then whatever people do", () => {
  const spec = fromTemplate("reading-list");
  const db = spec.blocks.find((b) => b.type === "database")!;
  assert.equal(dbRows(db, []).length, 2, "before anything is changed, the rows it comes with");
  assert.equal(dbDoc(db, []).viewId, "v-board");
  const doc = dbDoc(db, []);
  const recs = dbRecords(db, [...doc.rows, { id: "r-new", cells: { "c-title": "Dune", "c-stars": 4 } }], [{ id: "x", b: "other", v: {}, at: 1 }]);
  assert.ok(recs.some((r) => r.id === dbSeedId(db.id)));
  assert.ok(recs.some((r) => r.b === "other"), "other blocks' records are kept");
  assert.deepEqual(dbRows(db, recs).map((r) => r.cells["c-title"]), ["The first book", "A book I loved", "Dune"]);
  // All deleted stays deleted.
  assert.equal(dbRows(db, dbRecords(db, [], recs)).length, 0);
  // Bad cells are cleaned by the table's own rules.
  const bad = dbRecords(db, [{ id: "r1", cells: { "c-stars": "lots" as any, "c-done": "soon" } }], []);
  assert.deepEqual(dbDoc(db, bad).rows[0].cells, {});
});

test("every Template (Notion-style table) opens as a page with its database", () => {
  for (const t of STARTER_TEMPLATES) {
    const p = pageFromTableTemplate(t, 5);
    assert.equal(p.layout, "page", t.id);
    const db = p.blocks.find((b) => b.type === "database")!;
    assert.ok(db, `${t.id} has its database`);
    assert.equal(db.db!.columns.length, Math.min(t.columns.length, PAGE_LIMITS.dbColumns), t.id);
    assert.equal(dbRows(db, []).length, Math.min(t.rows.length, PAGE_LIMITS.dbSampleRows), t.id);
    assert.deepEqual(makerProblems(p), [], t.id);
  }
});

test("page templates, and pages sold in the store, carry everything", () => {
  for (const tid of ["weekly-planner", "meeting-notes", "reading-list"]) {
    const tpl = MAKER_TEMPLATES.find((t) => t.tid === tid)!;
    const s = fromTemplate(tid);
    assert.equal(s.layout, "page"); assert.equal(allBlocks(s.blocks).length, allBlocks(tpl.blocks as Block[]).length, tid);
  }
  assert.equal(fromTemplate("weekly-planner").blocks.find((b) => b.id === "nice")!.beside, true);
  const s = fromTemplate("meeting-notes");
  assert.ok(makerText(s).includes("Send the notes to everyone"), "page words are read by the store's check");
  const sneaky = { ...s, blocks: [...s.blocks, { id: "zz1", type: "text", title: "", style: "p", text: "buy at spam.com" }] };
  assert.ok(cleanCreatorDef({ kind: "maker", name: "Notes", tagline: "Meeting notes", description: "x".repeat(40), features: ["a", "b"], maker: sneaky }).problems.some((p) => /web addresses/.test(p)));
  const { def } = cleanCreatorDef({ kind: "maker", name: s.name, tagline: s.tagline, description: "Meeting notes on one tidy page, every time you meet.", features: ["Agenda", "Next steps"], maker: s });
  assert.equal(def.maker!.layout, "page"); assert.equal(def.maker!.cover, "paper");
});

test("step 3: the hub's real to-dos and calendar on a page", async () => {
  const { todosFor, agendaRange, TODO_SCOPES } = await import("../shared/pluginMaker");
  const tasks = [
    { id: "late", done: false, dueDate: "2027-01-09" }, { id: "today", done: false, dueDate: "2027-01-10" }, { id: "fri", done: false, dueDate: "2027-01-15" },
    { id: "far", done: false, dueDate: "2027-03-01" }, { id: "none", done: false, dueDate: "" }, { id: "ticked", done: true, dueDate: "2027-01-10", completedAt: "2027-01-10T09:00:00Z" },
    { id: "old", done: true, dueDate: "2027-01-01", completedAt: "2027-01-02" },
  ];
  assert.deepEqual(todosFor(tasks, "today", "2027-01-10").map((t) => t.id), ["late", "today", "ticked"], "late and today, and what was ticked today stays");
  assert.deepEqual(todosFor(tasks, "week", "2027-01-10").map((t) => t.id), ["late", "today", "fri", "ticked"]);
  assert.deepEqual(todosFor(tasks, "all", "2027-01-10").map((t) => t.id), ["late", "today", "fri", "far", "none", "ticked"]);
  assert.deepEqual(agendaRange("today", "2027-01-10"), ["2027-01-10", "2027-01-10"]);
  assert.deepEqual(agendaRange("week", "2027-01-10"), ["2027-01-10", "2027-01-16"]);
  assert.deepEqual(agendaRange("month", "2027-01-30"), ["2027-01-30", "2027-02-28"]);
  const s = cleanSpec({ layout: "page", blocks: [{ type: "todos", scope: "nope" }, { type: "agenda", scope: "month", beside: true }] });
  assert.equal(s.blocks[0].scope, "today"); assert.equal(s.blocks[0].title, "My to-dos");
  assert.equal(s.blocks[1].scope, "month"); assert.equal(s.blocks[1].beside, true);
  assert.ok(Object.keys(TODO_SCOPES).length === 3);
  const day = fromTemplate("my-day");
  assert.deepEqual(day.blocks.slice(0, 2).map((b) => b.type), ["todos", "agenda"]);
  assert.ok(SLASH_ITEMS.some((x) => x.type === "todos") && SLASH_ITEMS.some((x) => x.type === "agenda"));
});

test("step 3: every hub gives pages its to-dos, ticking and calendar", async () => {
  const { readFileSync } = await import("node:fs");
  const bridge = readFileSync("client/src/lib/hubTasksBridge.ts", "utf8");
  assert.match(bridge, /toggle\?: \(id: string\) => void/); assert.match(bridge, /eventsBetween\?:/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /toggle: \(taskId\) =>/, f); assert.match(src, /eventsBetween: \(from, to\) =>/, f); assert.match(src, /add: \(title, notes, due\) =>/, f);
  }
  assert.match(readFileSync("client/src/components/plugin-maker/PageView.tsx", "utf8"), /useHubTasks\(\)/);
});

test("Arise Pages is its own app in every hub (Plugin Maker stays for plugins)", async () => {
  const { readFileSync } = await import("node:fs");
  const { PLUGINS, pluginsFor } = await import("../shared/pluginStore");
  for (const hub of ["life", "work"] as const) {
    const p = PLUGINS.find((x) => x.id === `${hub}-pages`)!;
    assert.ok(p, `${hub}-pages`); assert.equal(p.target.kind, "officeApp"); assert.equal((p.target as any).href, "#/pro?app=pages");
    assert.ok(pluginsFor(hub, { teacher: true, arise: true }).some((x) => x.id === `${hub}-pages`), `${hub} shows it`);
  }
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /id === "pages"\) return <Suspense[^\n]*<PagesApp \/>/);
  const app = readFileSync("client/src/components/plugin-maker/PagesApp.tsx", "utf8");
  assert.match(app, /useAppData<MakerStore>\(PAGES_APP_DATA/); assert.match(app, /PAGES_APP_DATA = "arise-pages"/);
  assert.match(app, /<Home pagesOnly /);
});
