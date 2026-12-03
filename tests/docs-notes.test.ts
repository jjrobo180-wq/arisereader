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
  assert.match(docs, /if \(ed\.current\?\.isConnected\) \{[^\n]*\}\n\s+void \(async \(\) => \{ try \{ const d = await api\.open<DocContent>\(id\);/);
  assert.match(read("client/src/components/arise-notes/pages/useNoteRecording.ts"), /full\?\.title \|\| n\.title, quiet, n\.id\);/);
  // Pause, resume, "this part matters" and stop in the bar.
  for (const l of ["Mark this moment as important", "Pause recording", "Resume recording", "Stop and write it up"]) assert.match(bridge, new RegExp(`aria-label="${l}"`));
});

test("typing @ariserecord, @arisepause, @ariseresume, @arisestop or @arisemark in a document runs it and takes it out", () => {
  assert.match(docs, /const cmds = takeTypedCommands\(ed\.current\); cmds\.forEach\(\(c\) => recording\.run\(c\)\);/);
  assert.match(bridge, /t\.data = t\.data\.replace\(COMMAND_RE/);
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
  assert.equal((docs.match(/label: "AI writing helper"/g) || []).length, 1);
  assert.match(bridge, /askAi\(\[\{ role: "user", content: q\.trim\(\) \}\], \{ \.\.\.askPrefs\(\), context: text\(\)\.slice\(0, 24000\) \}, "docNotes"\)/);
});
