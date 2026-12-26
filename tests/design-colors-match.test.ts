// A design saves with the colors you see (Dec 13, 2026): the screen's readability safety net
// (client/src/lib/contrastGuard.ts) had turned a design's white words black on screen while the saved picture kept
// them white, and it recolored plugins a moment after they opened. Now it never changes a chosen color, and the
// design's own data is readable instead.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanDesign, contrastOf, inkVisible, behindText, type DPage } from "../shared/office/designModel";
import { TEMPLATES } from "../shared/office/designTemplates";

const read = (p: string) => readFileSync(p, "utf8");
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

test("every template's words can be seen on what's behind them", () => {
  const bad: string[] = [];
  for (const t of TEMPLATES) for (const p of t.make().pages) p.elements.forEach((e, i) => {
    if (e.type !== "text" || !e.color || e.highlight || !/^#[0-9a-f]{6}$/i.test(e.color)) return;
    const under = behindText(p, i); if (!under) return;
    const stops = under.match(/#[0-9a-f]{6}/gi) ?? [];
    const r = Math.min(...stops.map((s) => contrastOf(rgb(e.color!), rgb(s))));
    if (r < 2) bad.push(`${t.id}: "${e.text}" ${e.color} on ${under}`);
  });
  assert.deepEqual(bad, []);
  // The poster from the report: dark words on its cream circle.
  const hiring = TEMPLATES.find((t) => t.id === "poster-recruit")!.make().pages[0].elements.filter((e) => e.type === "text");
  assert.equal(hiring.find((e) => e.text === "We're hiring!")!.color, "#111111");
  assert.equal(hiring.find((e) => e.text === "JOIN US")!.color, "#7c2d12", "readable colors are kept");
});

test("a design made before is fixed once, to the dark the screen showed; after that a chosen color is kept", () => {
  const page: DPage = { id: "p1", bg: "linear:135:#f97316:#e11d48", elements: [
    { id: "c", type: "shape", shape: "ellipse", x: 100, y: 100, w: 800, h: 800, fill: "#ffedd5" } as any,
    { id: "t", type: "text", text: "We're hiring!", x: 200, y: 400, w: 600, h: 100, color: "#ffffff" } as any,
    { id: "u", type: "text", text: "On the orange", x: 0, y: 0, w: 90, h: 50, color: "#ffffff" } as any,
  ] };
  const old = cleanDesign({ v: 1, size: "poster", w: 1000, h: 1000, pages: [page], uploads: [] });
  assert.equal(old.inked, 1);
  assert.equal(old.pages[0].elements.find((e) => e.id === "t")!.color, "#111111");
  assert.equal(old.pages[0].elements.find((e) => e.id === "u")!.color, "#ffffff", "white on orange reads: kept");
  // Checked already: even white on cream stays (that's what they picked, and what they see).
  const again = cleanDesign({ ...old, pages: [page] });
  assert.equal(again.pages[0].elements.find((e) => e.id === "t")!.color, "#ffffff");
  assert.equal(inkVisible({ ...page, bgImage: "https://x/y.png", elements: [page.elements[2]] }).elements[0].color, "#ffffff", "on a picture: left alone");
});

test("the screen's safety net never changes a chosen color, a design or a slide", () => {
  const guard = read("client/src/lib/contrastGuard.ts");
  assert.match(guard, /if \(chosenColor\(el, s\.color\)\) continue;/);
  assert.match(guard, /el\.closest\("\[data-user-content\],\[data-el\]"\)/);
  assert.match(read("client/src/components/office/designDom.tsx"), /<div data-user-content className=\{`relative overflow-hidden/);
  assert.match(read("client/src/components/office/SlidesEditor.tsx"), /<div data-user-content className=\{`relative overflow-hidden/);
});
