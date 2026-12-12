import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ownedPath } from "../shared/ownedPath";
import { normalizePhotoTalk } from "../shared/photoTalk";

test("a path inside the owner's folder passes", () => {
  assert.equal(ownedPath("5/1700000000-abc.jpg", "5/"), true);
  assert.equal(ownedPath("sp1/42/photo.png", "sp1/42/"), true);
});

test("a path that climbs out of the owner's folder is refused", () => {
  for (const p of ["5/../7/secret.jpg", "5/./../7/a.jpg", "5/%2e%2e/7/a.jpg", "5/%2E%2E/7/a.jpg", "5/..\\7/a.jpg", "5//a.jpg", "5/", "5/a.jpg?x=1", "5/a#b", "5/..", "7/a.jpg", "55/a.jpg"]) {
    assert.equal(ownedPath(p, "5/"), false, p);
  }
  assert.equal(ownedPath(undefined, "5/"), false);
  assert.equal(ownedPath("5/a.jpg", ""), false);
});

test("Photo Talk refuses a photo that climbs into another child's folder", () => {
  assert.throws(() => normalizePhotoTalk({ cards: [{ label: "Cup", photoPath: "5/%2e%2e/7/cup.jpg" }] }, 5));
});

test("routes that check a file's owner use the full check, not a bare prefix", () => {
  const files = ["server/driveApp.ts", "server/accountability.ts", "server/podcastSocial.ts", "shared/lessonShare.ts", "shared/photoTalk.ts"];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    assert.ok(src.includes("ownedPath("), f);
    assert.doesNotMatch(src, /[pP]ath\.startsWith\(`\$\{/, f);
  }
  const routes = readFileSync("server/routes.ts", "utf8");
  assert.doesNotMatch(routes, /(backgroundPath|mediaPath)\.startsWith\(`\$\{/);
});
