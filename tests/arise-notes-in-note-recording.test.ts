// Recording inside a note (Arise Notes, Notes tab): the note must get the whole transcript, not only the summary.
// Dec 2, 2026: transcripts were left out, so a recording without a summary put nothing but a title in the note.
// Run with: npx tsx --test tests/arise-notes-in-note-recording.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noteHtml, type Segment } from "../shared/ariseNotes";

const seg = (idx: number, text: string, start = idx): Segment => ({ idx, start, end: start + 1, speaker: null, text });
const base = { title: "Meeting", createdAt: "2026-12-02T20:00:00Z", durationSecs: 90, template: "general" as const, speakers: {} };

test("the transcript is in the note's html, with or without a summary", () => {
  const html = noteHtml({ ...base, summary: null, segments: [seg(0, "First thing we said"), seg(1, "Second thing")] }, true);
  assert.match(html, /Transcript/);
  assert.match(html, /First thing we said/);
  assert.match(html, /Second thing/);
});

test("the in-note recording asks for the transcript, keeps lines it heard, and writes into the note when you leave mid-recording", () => {
  const src = readFileSync("client/src/components/arise-notes/pages/useNoteRecording.ts", "utf8");
  assert.match(src, /noteHtml\(n, true\)/, "recordingHtml includes the transcript");
  assert.doesNotMatch(src, /noteHtml\([^)]*\), false\)/, "nothing builds the note's html without the transcript");
  assert.match(src, /heard\.current = mergeHeard/, "lines are kept as they arrive");
  assert.match(src, /full\?\.segments\.length \? full\.segments : heard\.current/, "falls back to the lines heard on this device");
  assert.match(src, /retryFailed\(\)/, "parts that failed are sent again");
  assert.match(src, /useEffect\(\(\) => \(\) => \{ const r = rec\.current; if \(r && r\.state !== "stopped"\) void wrapUp\(true\)/, "leaving the note still wraps up");
  const page = readFileSync("client/src/components/arise-notes/pages/PageScreen.tsx", "utf8");
  assert.match(page, /if \(quiet\) \{[\s\S]*?persist\(\)/, "a background wrap-up saves into the note");
});

test("lines heard twice (a retried part) are kept once, in order", async () => {
  // mergeHeard is copied in shape: by idx, sorted.
  const src = readFileSync("client/src/components/arise-notes/pages/useNoteRecording.ts", "utf8");
  const body = /export function mergeHeard[\s\S]*?\n}\n/.exec(src)![0].replace(/export function mergeHeard\(heard: Segment\[\], add: Segment\[\]\): Segment\[\]/, "function mergeHeard(heard, add)");
  const mergeHeard = new Function(`${body}; return mergeHeard;`)();
  const out = mergeHeard([seg(2, "c"), seg(0, "a")], [seg(1, "b"), seg(2, "c again")]);
  assert.deepEqual(out.map((x: Segment) => x.text), ["a", "b", "c again"]);
});
