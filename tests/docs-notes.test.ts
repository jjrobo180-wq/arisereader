// Arise Docs with Arise Notes inside (Dec 2, 2026): recording into a document, upload, a recording's transcript and AI
// tools, voice memo and Ask AI, using Notes' own engine, in Docs' plain look.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sanitizeHtml } from "../shared/office/docModel";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const docs = read("client/src/components/office/DocsEditor.tsx");
const bridge = read("client/src/components/office/docsNotes.tsx");

test("a recording's link survives the document's cleaning and opens the recording", () => {
  const link = /export const noteLinkHtml = \(id: string\) => `([^`]+)`/.exec(bridge)![1].replace("${NOTE_LINK}", "#arise-note:").replace("${id}", "abc123");
  assert.match(sanitizeHtml(link), /<a href="#arise-note:abc123"/);
  assert.match(docs, /const noteId = noteIdOfHref\(a\?\.getAttribute\("href"\)\);\n\s+if \(noteId\) \{ e\.preventDefault\(\); flushHtml\(\); setNotesScreen\(\{ note: noteId/);
});

test("the mic records into the document; the summary and whole transcript go in when it stops, even if the document was closed", () => {
  assert.match(docs, /data-testid="docs-record"/);
  assert.match(docs, /const recording = useDocRecording\(\(h, quiet\) => \{ appendHtml\(h\);/);
  assert.match(docs, /<RecordingBar r=\{recording\} \/>/);
  // Into the open page (the live editor, Dec 13, 2026), or straight into the saved file if it was closed.
  assert.match(docs, /if \(e && !e\.isDestroyed && ed\.current\?\.isConnected\) \{ e\.commands\.insertContentAt\(e\.state\.doc\.content\.size[^\n]*\}\n\s+void \(async \(\) => \{ try \{ const d = await api\.open<DocContent>\(id\);/);
  assert.match(read("client/src/components/arise-notes/pages/useNoteRecording.ts"), /full\?\.title \|\| n\.title, quiet, n\.id\);/);
  // Pause, resume, "this part matters" and stop in the bar.
  for (const l of ["Mark this moment as important", "Pause recording", "Resume recording", "Stop and write it up"]) assert.match(bridge, new RegExp(`aria-label="${l}"`));
});

test("typing @ariserecord, @arisepause, @ariseresume, @arisestop or @arisemark in a document runs it and takes it out", () => {
  // Since the live editor (Dec 13, 2026) the commands are found in the editor's text and taken out with a change to it.
  assert.match(docs, /const cmds = takeTypedCommandsPM\(editorRef\.current\); cmds\.forEach\(\(c\) => recording\.run\(c\)\);/);
  const tip = read("client/src/components/office/docsTiptap.ts");
  assert.match(tip, /new RegExp\(COMMAND_RE\.source, "gi"\)/);
  assert.match(tip, /for \(const f of \[\.\.\.found\]\.reverse\(\)\) tr\.delete\(f\.from, f\.to\);/);
});

test("upload, voice memo, Ask your recordings and a recording's own page open Arise Notes' screens over the document", async () => {
  for (const page of ["upload", "memo", "ask"]) assert.match(docs, new RegExp(`setNotesScreen\\(\\{ page: "${page}"`));
  assert.match(bridge, /<NotesApp mode="embedded" duo=\{duo\} startNote=/);
  // Opening a recording's own page (transcript with times, rename speakers, the AI tools).
  const src = read("client/src/components/arise-notes/NotesApp.tsx");
  assert.match(src, /page\?\.startsWith\("note:"\) \? \{ name: "note", id: page\.slice\(5\) \}/);
  // A recording uploaded there is added to the document on the way back.
  assert.match(docs, /const r = await newRecordingsSince\(since\);\n\s+for \(const nid of r\.ready\) appendHtml\(await recordingHtmlFor\(nid\)\);/);
});

test("Insert → Recording and Tools → Ask AI about this document; nothing is added twice", () => {
  assert.match(docs, /label: "Recording…"/);
  assert.match(docs, /label: "Ask AI about this document"/);
  // One AI helper: the Tools menu and the feature bar both open the same one.
  assert.equal((docs.match(/function AiWriter\(/g) || []).length, 1);
  assert.equal((docs.match(/<AiWriter /g) || []).length, 1);
  assert.match(bridge, /askAi\(\[\{ role: "user", content: q\.trim\(\) \}\], \{ \.\.\.askPrefs\(\), context: text\(\)\.slice\(0, 24000\) \}, "docNotes"\)/);
});

// ─── Stage 2: paper, templates, the AI buttons from Notes, email ───
test("a document keeps its paper (colour and lines); anything else is dropped", async () => {
  const { cleanDoc } = await import("../shared/office/docModel");
  assert.deepEqual(cleanDoc({ html: "<p>x</p>", paper: { theme: "cream", lines: "lined" } }).paper, { theme: "cream", lines: "lined" });
  assert.deepEqual(cleanDoc({ html: "<p>x</p>", paper: { theme: "neon", lines: "grid" } }).paper, { theme: "paper", lines: "grid" });
  assert.equal(cleanDoc({ html: "<p>x</p>", paper: { theme: "neon", lines: "wavy" } }).paper, undefined);
  assert.equal(cleanDoc({ html: "<p>x</p>" }).paper, undefined, "a document without one looks as it always did");
  assert.match(docs, /label: "Paper", sub:/);
  assert.match(docs, /onSave\(\{ page, header: wrap\(header\), footer: wrap\(footer\), pageNumbers: nums, paper \}\)/);
});

test("Docs gets the note templates it didn't have (Cornell notes, Checklist), and none twice", async () => {
  const { DOC_TEMPLATES } = await import("../shared/office/docTemplates");
  const ids = DOC_TEMPLATES.map((t) => t.id);
  for (const id of ["cornell", "checklist", "meeting-notes", "lesson", "daily-journal"]) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(DOC_TEMPLATES.find((t) => t.id === "checklist")!.make().html, /<ul data-check="">/);
});

test("the AI writing helper gets Tidy up, Find to-dos (to the planner or a checklist here) and Suggest a title; no second AI menu", () => {
  for (const l of ["Tidy up", "Find to-dos", "Suggest a title"]) assert.match(docs, new RegExp(`label: "${l}", needsText: true, special:`));
  assert.match(docs, /sendToPlanner\(token, items, docName\)/);
  assert.match(docs, /onRename\(title\)/);
  const server = read("server/arisePages.ts");
  assert.match(server, /app\.post\("\/api\/docs-ai", auth/);
  assert.match(server, /app\.post\("\/api\/docs-ai\/planner", auth/);
});

test("File → Email sends the document's text", () => {
  assert.match(docs, /label: "Email…", onClick: \(\) => \{ flushHtml\(\); window\.location\.href = mailtoLink\(/);
});

test("AI text becomes tidy document HTML", async () => {
  const src = read("client/src/components/office/docsNotes.tsx");
  assert.match(src, /export function aiTextToHtml/);
});

// ─── Stage 3: handwriting and drawing ───
test("a drawing goes into the document as a picture that remembers its strokes, so tapping it opens it again", async () => {
  const { cleanDoc, sanitizeHtml } = await import("../shared/office/docModel");
  assert.match(sanitizeHtml('<p><img src="data:image/png;base64,AAAA" data-ink="ink1" style="max-width: 100%"></p>'), /data-ink="ink1"/);
  const c = cleanDoc({ html: "<p>x</p>", inks: { ink1: { id: "p1", paper: "lined", tint: "paper", strokes: [] }, "bad key!": {}, ink2: "nope" } });
  assert.deepEqual(Object.keys(c.inks!), ["ink1"]);
  assert.match(docs, /if \(node\.type\.name === "image" && node\.attrs\.ink\) \{ const pg = inkOf\(contentRef\.current\.inks\?\.\[node\.attrs\.ink\]\);/);
  assert.match(docs, /label: "Handwriting or drawing…"/);
  assert.match(docs, /label: "Photo to write on…"/);
  // A drawing deleted from the document is forgotten when it saves.
  assert.match(docs, /Object\.entries\(c\.inks\)\.filter\(\(\[k\]\) => html\.includes\(`data-ink="\$\{k\}"`\)\)/);
});

test("the handwriting screen is Arise Notes' own ink: Apple Pencil, pen, pencil, highlighter, shapes, every paper, a photo underneath", () => {
  const ink = read("client/src/components/office/docsInk.tsx");
  assert.match(ink, /import InkCanvas, \{ type ToolState \} from "@\/components\/arise-notes\/pages\/InkCanvas";/);
  assert.match(ink, /<InkToolbar compact tools=\{tools\}/);
  assert.match(ink, /\(Object\.keys\(INK_PAPERS\) as InkPaper\[\]\)\.map/);
  assert.match(ink, /pencilOnly=\{pencilOnly\} onPencilOnly=\{setPencilOnly\}/);
});

test("the new features are out on the title row, not only in menus: Record, Ask AI, AI tools, Handwrite, Lock", () => {
  assert.match(docs, /role="toolbar" aria-label="Arise features" data-testid="docs-features"/);
  for (const id of ["docs-record", "docs-ask", "docs-ai-tools", "docs-handwrite", "docs-lock"]) assert.ok(docs.includes(`data-testid="${id}"`), id);
  // On a phone they're a row along the bottom (icon over label), so nothing is cut off and the name keeps its room.
  assert.match(docs, /className="grid grid-cols-5 border-t border-slate-200 bg-white px-1 pt-1 sm:hidden" role="toolbar" aria-label="Arise features" data-testid="docs-dock"/);
  assert.match(docs, /className="ml-auto hidden shrink-0 items-center gap-0\.5 rounded-full bg-slate-100 p-0\.5 sm:flex"/);
  // AI tools start the helper on the tool picked.
  assert.match(docs, /\{ label: "Find to-dos", hint: "add them to your planner", onClick: \(\) => openAi\("todos"\) \}/);
});
