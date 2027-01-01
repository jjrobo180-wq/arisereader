// Notetaker up to standard (Dec 31, 2026): share a link, email, copy, translate, play back, and ask across recordings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the note page and home have the new tools, on the server's own routes", () => {
  const s = readFileSync("client/src/components/notetaker/NotetakerApp.tsx", "utf8");
  for (const t of ['data-testid="notetaker-copy"', 'data-testid="notetaker-email"', 'data-testid="notetaker-share"', 'data-testid="notetaker-play"', 'data-testid="notetaker-translate"', 'data-testid="notetaker-ask"', "<NoteExtras note={note}", "<AskNotes onOpen={onOpen} />"]) assert.ok(s.includes(t), t);
  for (const call of ["notesApi.email(", "notesApi.share(", "notesApi.audio(", "notesApi.translate(", "notesApi.ask("]) assert.ok(s.includes(call), call);
  const api = readFileSync("client/src/components/arise-notes/api.ts", "utf8");
  for (const r of ['`notes/${id}/email`', '`notes/${id}/share`', '`notes/${id}/audio`', '`notes/${id}/translate`', '"notes/ask"']) assert.ok(api.includes(r), r);
});
