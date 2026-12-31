// Family Photos up to standard (Dec 31, 2026): albums, every photo by month, memories, people, hearts, slideshow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { albumsOf, applyFpOp, byMonth, cleanFeed, libraryOf, onThisDay, postersOf, thisWeekBefore, type FpFeed } from "../shared/familyPhotos";

const media = (id: string) => ({ id, path: `family-photos/f1/${id}.jpg`, kind: "photo", contentType: "image/jpeg", size: 10 });
const feed: FpFeed = cleanFeed({ posts: [
  { id: "p3", by: { kind: "member", id: 2, name: "Dana Lee" }, at: "2026-12-31T10:00:00Z", caption: "", media: [media("c")], hearts: [1], comments: [], album: "New Year" },
  { id: "p2", by: { kind: "member", id: 1, name: "Sam Lee" }, at: "2025-12-31T10:00:00Z", caption: "", media: [media("b"), media("b2")], hearts: [], comments: [] },
  { id: "p1", by: { kind: "guest", name: "Aunt Sue", tag: "a".repeat(16) }, at: "2024-12-29T10:00:00Z", caption: "", media: [media("a")], hearts: [], comments: [] },
] });
const viewer = { kind: "member" as const, id: 1, owner: true };

test("albums: put a post in one, change it, take it out", () => {
  const who = { kind: "member" as const, id: 1, name: "Sam", owner: true };
  const r = applyFpOp(feed, { op: "album", id: "p2", album: "  Christmas   2025 " }, who);
  assert.equal(r.feed.posts.find((p) => p.id === "p2")?.album, "Christmas 2025");
  const out = applyFpOp(r.feed, { op: "album", id: "p2", album: "" }, who);
  assert.equal(out.feed.posts.find((p) => p.id === "p2")?.album, undefined);
  const guest = applyFpOp(feed, { op: "album", id: "p3", album: "x" }, { kind: "member", id: 9, name: "X", owner: false });
  assert.ok(guest.error);
});

test("the library lists every photo, by month, album, poster, hearts and memories", () => {
  const items = libraryOf(feed, viewer);
  assert.equal(items.length, 4);
  assert.equal(items[0].hearted, true);
  assert.deepEqual(byMonth(items).map((m) => m.label), ["December 2026", "December 2025", "December 2024"]);
  assert.deepEqual(albumsOf(items).map((a) => [a.name, a.count]), [["New Year", 1]]);
  assert.deepEqual(postersOf(items)[0], { name: "Sam Lee", count: 2 });
  const days = onThisDay(items, "2026-12-31");
  assert.deepEqual(days.map((d) => [d.label, d.items.length]), [["1 year ago today", 2]]);
  assert.equal(thisWeekBefore(items, "2026-12-31").length, 3);
});

test("wired: the library route, the four pages, albums in the post menu, and the slideshow", () => {
  assert.match(readFileSync("server/familyPhotos.ts", "utf8"), /app\.get\("\/api\/family-photos\/library"/);
  const app = readFileSync("client/src/components/family-photos/FamilyPhotosApp.tsx", "utf8");
  for (const t of ['testId: "fp-tab-photos"', 'testId: "fp-tab-albums"', 'testId: "fp-tab-memories"', 'data-testid="fp-album"', '<FpLibrary tab={tab}']) assert.ok(app.includes(t), t);
  assert.match(readFileSync("client/src/components/family-photos/fpParts.tsx", "utf8"), /data-testid="fp-slideshow"/);
});
