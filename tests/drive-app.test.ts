import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanDriveFiles, updateDriveFile, driveKind, driveFolders } from "../shared/driveApp";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const f = (o: any) => ({ id: "a", path: "u/a.pdf", name: "a.pdf", size: 10, contentType: "application/pdf", uploadedAt: "2026-11-01T00:00:00Z", ...o });

test("Drive keeps folders and stars, and can rename, move and star", () => {
  const [kept] = cleanDriveFiles([f({ folder: "Taxes", starred: true })]);
  assert.equal(kept.folder, "Taxes");
  assert.equal(kept.starred, true);
  const next = updateDriveFile([kept], "a", { name: "b.pdf", folder: "", starred: false });
  assert.equal(next[0].name, "b.pdf");
  assert.equal(next[0].starred, false);
  assert.deepEqual(driveFolders([f({ folder: "Z" }), f({ id: "b", folder: "A" }), f({ id: "c" })]), ["A", "Z"]);
});

test("Drive knows what kind each file is", () => {
  assert.equal(driveKind(f({ contentType: "image/heic", name: "x.heic" })), "photo");
  assert.equal(driveKind(f({ contentType: "video/quicktime", name: "x.mov" })), "video");
  assert.equal(driveKind(f({})), "pdf");
  assert.equal(driveKind(f({ contentType: "application/octet-stream", name: "x.mp3" })), "audio");
});

test("Drive uploads big files straight to storage with progress, not capped at 20 MB", () => {
  const ui = read("../client/src/components/family-hub/DriveApp.tsx");
  assert.ok(ui.includes("/api/lifehub/drive/upload-url"));
  assert.ok(ui.includes("xhr.upload.onprogress"));
  assert.ok(!ui.includes("slice(0, 10)"), "no 10-file cap");
  assert.ok(!/overflow-hidden[^"]*h-screen|h-\[100dvh\]/.test(ui), "Drive scrolls with the page");
  const server = read("../server/driveApp.ts");
  assert.ok(server.includes("createSignedUploadUrl"));
  assert.ok(server.includes("fileSizeLimit: MAX_DIRECT_BYTES"));
});

test("Drive asks in the page (rename, move, new folder, delete), not with browser pop-ups that can be silently blocked", () => {
  const app = readFileSync(new URL("../client/src/components/family-hub/DriveApp.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(app, /window\.(prompt|confirm)\(/);
  for (const t of ['data-testid="drive-ask"', 'data-testid="drive-new-folder"', 'data-testid="drive-meter"', 'data-testid="drive-upload"', "setMadeFolders("]) assert.ok(app.includes(t), t);
});

test("Drive is compact (Dec 2, 2026): small tiles in a white panel, coloured by kind with the file type, smaller header and chips", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/family-hub/DriveApp.tsx", import.meta.url), "utf8");
  const assert = (await import("node:assert/strict")).default;
  assert.match(s, /grid grid-cols-3 gap-2 rounded-2xl border border-slate-200\/80 bg-white p-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7/);
  assert.match(s, /aspect-\[4\/3\]/);
  assert.match(s, /style=\{\{ background: look\.tint, color: look\.ink \}\}/);
  assert.match(s, /<IosLarge title="Photo & File Storage"/);
});
