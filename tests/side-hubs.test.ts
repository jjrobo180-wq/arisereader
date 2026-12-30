// Side hubs (the owner, Dec 5, 2026; prototypes 11, 12 and 14): on a phone the hubs are always down the left side, as a
// letter in a square or a circle, or as their names, in every hub; on a computer it is the Quiet menu.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MENU_LOOKS, SIDE_MARKS, cleanLayout, phoneLookOf, setSideMark } from "../shared/hubLayout";

test("Side hubs is a style with a Square, Circle or Words choice that is kept", () => {
  // Taken out of the Theme list on Dec 6, 2026 and put back the same day: it's offered, and a saved one is kept.
  assert.ok(MENU_LOOKS.some((m) => m.id === "side"));
  assert.equal(cleanLayout({ menuLook: "side" } as any).menuLook, "side");
  assert.deepEqual(SIDE_MARKS.map((m) => m.id), ["circle", "words", "store"]); // store: the Plugin Store's own side menu
  assert.equal(phoneLookOf("side", false), "side");
  assert.equal(phoneLookOf("side", true), "side", "night keeps the strip, in its dark colors");
  const kept = cleanLayout({ ...setSideMark(cleanLayout({ menuLook: "side" } as any), "words") } as any);
  assert.equal(kept.menuLook, "side");
  assert.equal(kept.sideMark, "words");
  assert.equal((cleanLayout({ menuLook: "side", sideMark: "hexagon" } as any) as any).sideMark, undefined);
});

test("every hub draws the strip, and its menu opens Quiet's way (Night's at night)", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /\(?phoneLook === "side"(?: \|\| \(quiet && layout\.menuLook === "side"\)\))? && <PhoneSideRail [^>]*mark=\{layout\.sideMark \?\? "circle"\} night=\{night\} onHome=/, f);
    assert.match(s, /look=\{phoneLook === "side"( \|\| phoneLook === "marquee")? \? \(night \? "night" : "quiet"\) : phoneLook\}/, f);
  }
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.plm-side-circle \.plm-side-mark \{ border-radius: 50%; \}/);
  assert.match(css, /\[data-phone-look="side"\] main(?:\[data-tour\])? \{ padding-left: 76px !important; \}/);
  // The choice shows right under the Side hubs card as soon as it is picked.
  assert.match(readFileSync("client/src/components/HubCustomizeExtras.tsx", "utf8"), /\{o\.id === "side" && on && <div className="col-span-2[^"]*" data-testid="side-mark-picker"/);
  assert.match(readFileSync("client/src/lib/sharedLook.ts", "utf8"), /"menuLook", "sideMark"(, "lilacBg")?(, "wallpaper")?\]/);
});

// The Plugin Store's side menu is a Side hubs choice too, and picking another hub in the store opens the store there
// (Dec 5, 2026: it opened the hub without the store, as the flag was cleared while working out a first draw).
test("Store style, and the store follows you to the hub you pick in it", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.plm-side-store \.plm-side-item:not\(\.plm-side-sub\)\[aria-current="page"\] \.plm-side-mark \{ background: #37352f;/);
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /onHome && <><button type="button" onClick=\{onHome\} className="plm-side-home"/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /const \[store, setStore\] = useState\(\(\) => \{ try \{ return sessionStorage\.getItem\(OPEN_STORE_KEY\) === "1"; \} catch \{ return false; \} \}\);\n\s+useEffect\(\(\) => \{ try \{ sessionStorage\.removeItem\(OPEN_STORE_KEY\);/, f);
  }
});

test("no Square; Circle and Words have the Home button too; the choices are just their names (Dec 5, 2026)", () => {
  assert.ok(!SIDE_MARKS.some((m) => (m.id as string) === "square"));
  const rail = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.match(rail, /\{onHome && <><button type="button" onClick=\{onHome\} className="plm-side-home"/);
  const pick = readFileSync("client/src/components/HubCustomizeExtras.tsx", "utf8");
  assert.ok(!/>Life<\/span>/.test(pick));
});

test("the side styles are named for what they look like (Dec 5, 2026)", () => {
  assert.deepEqual(SIDE_MARKS.map((m) => m.label), ["Colored circles", "Names", "Plain letters"]);
});

// Three colors on one page (the owner, Dec 5, 2026): a white strip under the clock, a grey side panel, the page.
test("the clock strip and the side panel take the color the page really shows", () => {
  const bd = readFileSync("client/src/lib/nativeBackdrop.ts", "utf8");
  assert.match(bd, /const hex = shownBackground\(el\) \|\| solidBackground\(el\);/);
  assert.match(bd, /html\.style\.setProperty\("--page-bg", hex\);/);
  assert.match(bd, /node\.getBoundingClientRect\(\)\.height < window\.innerHeight \* 0\.9 \|\| fixed\(node\)/);
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.plm-side \{[^}]*background: var\(--page-bg, #ecebe9\);/);
  assert.match(css, /\.plm-side\[data-night\] \{ background: var\(--page-bg, #141414\);/);
});
