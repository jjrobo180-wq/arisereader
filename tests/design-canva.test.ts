// Arise Design, Dec 13, 2026: 500 templates in matching sets, photo filters and adjustments, curved text, QR codes,
// a brand kit, and the quiet look (shared/office/designModel.ts, designTemplates.ts, designTemplateSets.ts, qrCode.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEMPLATES, TEMPLATE_CATEGORIES, RECIPES, PALETTES, fillFor, matchingTemplates } from "../shared/office/designTemplates";
import { TEMPLATE_SETS } from "../shared/office/designTemplateSets";
import { SIZES, applyBrand, cleanBrand, cleanDesign, cleanEl, curveGeometry, curveHeight, curvePath, imageFilterCss, withFilter, PHOTO_FILTERS, type DPage } from "../shared/office/designModel";
import { QR_MAX_BYTES, qrMatrix, qrPath } from "../shared/office/qrCode";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("at least 300 templates (500 today), every one a clean design, in matching sets across sizes", () => {
  assert.ok(TEMPLATES.length >= 300, `${TEMPLATES.length} templates`);
  assert.ok(TEMPLATE_CATEGORIES.length >= 20);
  assert.equal(new Set(TEMPLATES.map((t) => t.id)).size, TEMPLATES.length, "ids are unique");
  for (const [id, , , fill, formats] of TEMPLATE_SETS) {
    assert.ok(formats.length >= 2, `${id} comes in more than one size or look`);
    assert.ok(fill.headline.trim(), id);
    for (const [size, layout, pal] of formats) {
      assert.ok(SIZES.some((s) => s.id === size), `${id}: size ${size}`);
      assert.ok(RECIPES.includes(layout), `${id}: layout ${layout}`);
      assert.ok(PALETTES[pal], `${id}: palette ${pal}`);
    }
  }
  const sets = TEMPLATES.filter((t) => t.set);
  assert.ok(sets.length >= 350);
  for (const t of sets) {
    const d = t.make();
    assert.deepEqual(cleanDesign(JSON.parse(JSON.stringify(d))), d, `${t.id} survives saving unchanged`);
    const texts = d.pages[0].elements.filter((e) => e.type === "text");
    const head = TEMPLATE_SETS.find((x) => x[0] === t.set)![3].headline.slice(0, 6).toLowerCase();
    assert.ok(texts.some((e) => e.text!.toLowerCase().includes(head)), `${t.id} shows its headline`);
  }
  const party = TEMPLATES.find((t) => t.id === "new-year-set-ig-post")!;
  assert.deepEqual(matchingTemplates(party).map((t) => t.size).sort(), ["flyer", "invite", "story"]);
  for (const layout of ["stripe", "bigType", "ticket", "collage", "magazine", "diagonal", "checklist", "centerCard", "frame"]) assert.ok(RECIPES.includes(layout), layout);
});

test("a set's words go where each layout looks for them", () => {
  const s = { headline: "Block party", sub: "Games", kicker: "Elm St", when: ["SAT", "3 PM", "Elm"] as [string, string, string], items: ["a", "b"], big: "50%", author: "Me" };
  assert.deepEqual(fillFor("ticket", s).extra, ["SAT", "3 PM", "Elm"]);
  assert.deepEqual(fillFor("checklist", s).extra, ["a", "b"]);
  assert.deepEqual(fillFor("sale", s).extra, ["50%"]);
  assert.equal(fillFor("quote", s).sub, "Me");
  assert.match(fillFor("boldCenter", { headline: "x", when: ["SAT", "3 PM", "Elm"] }).sub!, /SAT {2}· {2}3 PM/);
});

test("photo filters and adjustments: kept in range when saved, one CSS filter for screen and download", () => {
  const e = cleanEl({ type: "image", bright: 250, contrast: -30.4, sat: "x", sepia: -5, hue: 400, blur: 99 })!;
  assert.deepEqual([e.bright, e.contrast, e.sat, e.sepia, e.hue, e.blur], [100, -30, undefined, undefined, 180, 40]);
  assert.equal(imageFilterCss({}), "");
  assert.equal(imageFilterCss({ bright: 10, sat: -100, blur: 2 }), "brightness(1.1) saturate(0) blur(2px)");
  const mono = withFilter({ ...e }, "mono");
  assert.equal(mono.sat, -100); assert.equal(mono.blur, undefined, "a filter replaces the old adjustments");
  assert.equal(imageFilterCss(withFilter(mono, "none")), "");
  assert.ok(PHOTO_FILTERS.length >= 8);
});

test("curved text: an arch or a smile, kept in range, with a box tall enough for it", () => {
  assert.equal(cleanEl({ type: "text", text: "Hi", curve: 140 })!.curve, 100);
  assert.equal(cleanEl({ type: "text", text: "Hi", curve: 0 })!.curve, undefined);
  const el = { text: "Happy birthday\nMaya", size: 60, curve: 60, w: 800, h: 72 };
  const g = curveGeometry(el)!;
  assert.equal(g.line, "Happy birthday Maya"); assert.ok(g.up);
  assert.match(curvePath(g), /^M 400 [\d.]+ A /);
  assert.ok(curveHeight(el) > 72, "the box grows for the arch");
  assert.equal(curveGeometry({ ...el, curve: undefined }), null);
  assert.ok(!curveGeometry({ ...el, curve: -60 })!.up);
});

test("QR codes: the same squares a phone camera read back, longest text allowed, saved safely", () => {
  // "Hello" as checked with a QR reader (OpenCV) when this was written.
  const hello = ["111111100111101111111", "100000100000101000001", "101110101010101011101", "101110101010001011101", "101110101100101011101", "100000101101001000001", "111111101010101111111", "000000001010000000000", "101111100101001111100", "000100001001111001101", "001111100110101101110", "001001011011111001100", "011100111110100100001", "000000001000100101000", "111111100101010010110", "100000101010000111110", "101110101001010010010", "101110101101111101000", "101110101100101100100", "100000100101111011100", "111111101100100010010"];
  assert.deepEqual(qrMatrix("Hello")!.map((r) => r.map((b) => (b ? 1 : 0)).join("")), hello);
  assert.equal(qrMatrix("https://arisetodo.com")!.length, 25);
  assert.equal(qrMatrix("x".repeat(QR_MAX_BYTES))!.length, 57);
  assert.equal(qrMatrix("x".repeat(QR_MAX_BYTES + 1)), null);
  assert.equal(qrMatrix(""), null);
  assert.match(qrPath([[true, false], [false, true]], 1), /^M1 1h1v1h-1zM2 2h1v1h-1z$/);
  const q = cleanEl({ type: "qr", qr: "y".repeat(900), color: "javascript:x", fill: "#ffffff" })!;
  assert.equal(q.qr!.length, 500); assert.equal(q.color, undefined); assert.equal(q.fill, "#ffffff");
});

test("brand kit: cleaned, and putting it on a page keeps dark on light", () => {
  const b = cleanBrand({ name: " Northwind ", colors: ["#0B3D2E", "#F4EDE1", "#0b3d2e", "red", "#C9A45C"], fonts: ["Lato", "Comic Sans", "Playfair Display", "Inter", "Poppins"], logos: ["data:text/html;base64,AA", "data:image/png;base64,iVBOR"] });
  assert.deepEqual(b, { name: "Northwind", colors: ["#0b3d2e", "#f4ede1", "#c9a45c"], fonts: ["Lato", "Playfair Display", "Inter"], logos: ["data:image/png;base64,iVBOR"] });
  const page: DPage = { id: "p", bg: "#ffffff", elements: [
    { id: "a", type: "text", x: 0, y: 0, w: 10, h: 10, text: "Big", size: 90, color: "#111111", font: "Inter" },
    { id: "b", type: "text", x: 0, y: 0, w: 10, h: 10, text: "small", size: 20, color: "#111111", font: "Inter" },
    { id: "c", type: "shape", x: 0, y: 0, w: 10, h: 10, fill: "#7c3aed" },
  ] };
  const out = applyBrand(page, { name: "", colors: ["#0b3d2e", "#f4ede1", "#c9a45c"], fonts: ["Playfair Display", "Lato"], logos: [] });
  assert.equal(out.bg, "#f4ede1", "the lightest color stays the background");
  assert.equal(out.elements[0].color, "#0b3d2e", "the darkest stays the words");
  assert.equal(out.elements[2].fill, "#c9a45c");
  assert.deepEqual(out.elements.slice(0, 2).map((e) => e.font), ["Playfair Display", "Lato"]);
  assert.equal(applyBrand(page, cleanBrand({})).bg, "#ffffff", "an empty brand changes nothing");
});

test("the editor and home: the new tools are there, in the quiet look, and templates load a page at a time", () => {
  const ed = read("client/src/components/office/DesignEditor.tsx");
  for (const id of ["design-curve", "design-filters", "design-adjust", "design-qr-form", "design-qr-edit", "design-brand", "design-apply-brand"]) assert.ok(ed.includes(`"${id}"`), id);
  assert.match(ed, /useAppData<BrandKit>\("design-brand", cleanBrand\)/);
  assert.doesNotMatch(ed, /violet-|from-violet|font-black/);
  const dom = read("client/src/components/office/designDom.tsx"), render = read("client/src/components/office/designRender.ts");
  for (const src of [dom, render]) { assert.match(src, /imageFilterCss/); assert.match(src, /qrMatrix/); assert.match(src, /curveGeometry/); }
  const home = read("client/src/components/office/DesignHome.tsx");
  assert.match(home, /"--dz-accent": "var\(--an-ink, #191919\)"/);
  assert.match(home, /setMore\(\(n\) => n \+ 48\)/);
  assert.doesNotMatch(home, /TEMPLATES\.map\(\(t\) => \(\{ \.\.\.t, design: t\.make\(\) \}\)\)/, "templates are made only when shown");
});
