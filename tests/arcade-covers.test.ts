// Arise Arcade's covers (Dec 20, 2026): the owner picked the Poster ("4-poster and in small letters put - made by
// arise"). Every game shows itself, mid-play, under its name, with "made by arise".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GAMES } from "../shared/arcade/catalog";
import { coverInk, coverScene, posterSvg, titleLines } from "../shared/arcade/covers";

const balanced = (s: string, tag: string) => (s.match(new RegExp(`<${tag}[ >]`, "g")) ?? []).length === (s.match(new RegExp(`</${tag}>`, "g")) ?? []).length + (s.match(new RegExp(`<${tag}[^>]*/>`, "g")) ?? []).length;

test("every game has its own scene and a poster with its name and 'made by arise'", () => {
  assert.ok(GAMES.length >= 47);
  for (const g of GAMES) {
    assert.ok(coverScene(g.id), `${g.id} shows its game`);
    const svg = posterSvg(g.id);
    assert.match(svg, /made by arise/, g.id);
    for (const line of titleLines(g.title).lines) assert.ok(svg.includes(`>${line.replace(/&/g, "&amp;").replace(/'/g, "&#39;")}<`), `${g.id}: ${line}`);
    if (g.name !== g.title) assert.ok(svg.includes(g.name.replace(/&/g, "&amp;")), `${g.id} names the game it is`);
    assert.ok(balanced(svg, "g") && balanced(svg, "text"), `${g.id} markup is whole`);
    assert.doesNotMatch(svg, /undefined|NaN/, g.id);
  }
});

test("a mini cover is the game alone, and the words read on every color", () => {
  for (const g of GAMES) assert.doesNotMatch(posterSvg(g.id, { mini: true }), /<text[^>]*font-size="(1[1-5]|[2-5]\d)"[^>]*>(made by arise|[A-Z ]{4,})</, g.id);
  assert.equal(coverInk("#2563eb"), "#ffffff");
  assert.equal(coverInk("#eab308"), "#1d1d1f", "yellow gets dark letters");
  const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); };
  for (const g of GAMES) {
    const ink = coverInk(g.color), a = lum(g.color), b = lum(ink);
    assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 3, `${g.id} title readable`);
  }
  assert.ok(titleLines("Times Table Turbo").lines.length <= 3);
});

test("the store, the Arcade and the game pages draw the poster", () => {
  const cover = readFileSync(new URL("../client/src/components/arcade-hub/HubCover.tsx", import.meta.url), "utf8");
  assert.match(cover, /posterSvg\(gameId/);
  assert.match(cover, /xMinYMin meet/, "the whole poster shows, whatever the space");
  assert.match(readFileSync(new URL("../client/src/components/arcade-hub/ArcadeApp.tsx", import.meta.url), "utf8"), /<HubCover gameId=\{g\.id\} mini \/>/);
  assert.match(readFileSync(new URL("../client/src/components/arcade-hub/ArcadeShelf.tsx", import.meta.url), "utf8"), /<HubCover gameId=\{g\.id\} \/>/);
});
