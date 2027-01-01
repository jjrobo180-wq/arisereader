// The owner's picked plugin layouts (the canvas "Plugin prototypes: 5 layouts each", Dec 31, 2026), built on the
// shared iOS kit (components/ios/IosKit.tsx). Each plugin's test checks its layout's parts are there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoriesOf, slideshowLength, type FpLibItem } from "../shared/familyPhotos";
const read = (p: string) => readFileSync(p, "utf8");

test("the iOS kit: day and night colors, the plugin's accent, tabs under the title and a button above the hub's menu", () => {
  const css = read("client/src/components/ios/ios.css"), kit = read("client/src/components/ios/IosKit.tsx");
  assert.match(css, /\.ios \{[^}]*--bg: #ffffff/);
  assert.match(css, /\.ios\.is-night \{[^}]*--bg: #000000/);
  assert.match(css, /\.ios-float \{[^}]*bottom: calc\(max\(\.75rem, env\(safe-area-inset-bottom\)\) \+ 74px\)/, "just above the hub's menu");
  for (const part of ["IosPage", "IosLarge", "IosTabs", "IosSeg", "IosGroup", "IosRow", "IosCard", "IosRing", "IosBars", "IosLine", "IosHero", "IosSheet", "IosFloat", "IosFab"])
    assert.match(kit, new RegExp(`export function ${part}\\b`), part);
});

const item = (at: string, i: number, kind: "photo" | "video" = "photo"): FpLibItem => ({ post: `p${i}`, at, by: "Mom", hearted: false, mine: false,
  media: { id: `m${i}`, path: `f${i}`, kind, contentType: "image/jpeg", size: 1 } });

test("1 Family Photos, layout D: the memory on top is today's date in years past, then each month, with a slideshow length", () => {
  const items = [item("2026-12-31T10:00:00Z", 1), item("2026-12-25T10:00:00Z", 2), item("2025-12-31T10:00:00Z", 3), item("2025-12-31T11:00:00Z", 4, "video"), item("2026-11-02T10:00:00Z", 5)];
  const m = memoriesOf(items, "2026-12-31");
  assert.equal(m[0].label, "1 year ago today");
  assert.equal(m[0].kicker, "ON THIS DAY");
  assert.deepEqual(m.slice(1).map((x) => x.label), ["December 2026", "November 2026", "December 2025"]);
  assert.equal(slideshowLength(m[0].items), "0:11");
  const app = read("client/src/components/family-photos/FamilyPhotosApp.tsx");
  assert.match(app, /<IosHero height=\{430\}>/);
  assert.match(app, /<IosSheet testId="fp-sheet">/);
  assert.match(app, /useState<"feed" \| LibTab>\("memories"\)/, "opens on Memories, as on the canvas");
  assert.match(app, />Family Photos<\/h1>/, "the store's name in the sheet");
  for (const t of ["Memories", "Library", "Albums", "Feed"]) assert.match(app, new RegExp(`label: "${t}"`));
});
