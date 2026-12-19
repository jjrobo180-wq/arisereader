// Arise Messenger's looks (Dec 6, 2026): the ten prototypes plus Original, picked with the Look button on the
// Messenger page (shared/messengerLooks.ts, client/src/messengerLooks.css, components/TeamChat.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_MESSENGER_LOOK, MESSENGER_LOOKS, isMessengerLook, lookVars } from "../shared/messengerLooks";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Original plus the ten prototypes, Original until the owner picks a default", () => {
  assert.deepEqual(MESSENGER_LOOKS.map((l) => l.id), ["original", "quiet", "finder", "ipad", "lilac", "right", "rail", "side", "list", "night", "lilacnight"]);
  assert.equal(DEFAULT_MESSENGER_LOOK, "quiet", "Quiet is the Messenger's only look, in every hub (the owner, Dec 19, 2026)");
  assert.ok(isMessengerLook("lilac") && !isMessengerLook("purple"));
  assert.deepEqual(lookVars("original"), {}, "Original keeps its own colors");
  const v = lookVars("finder");
  assert.equal(v["--m-accent"], "#0a84ff");
  assert.equal(v["--m-rail-sel-text"], "#ffffff");
  assert.ok(!("--m-dark" in v));
});

function luminance(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a: string, b: string) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("words read on every look: text and muted on the card, white on the accent", () => {
  for (const l of MESSENGER_LOOKS) {
    const c = l.colors; if (!c) continue;
    assert.ok(contrast(c.text, c.card) >= 7, `${l.id}: text`);
    assert.ok(contrast(c.muted, c.card) >= 4.5, `${l.id}: muted ${contrast(c.muted, c.card).toFixed(2)}`);
    assert.ok(contrast("#ffffff", c.accent) >= 3, `${l.id}: white on the accent`);
    assert.ok(contrast(c.accentInk, c.card) >= 4.5, `${l.id}: accent words ${contrast(c.accentInk, c.card).toFixed(2)}`);
  }
});

test("the Messenger is always Quiet, with no Look button, and paints itself from that look", () => {
  const ui = read("client/src/components/TeamChat.tsx");
  assert.ok(ui.includes("const look: MessengerLook = DEFAULT_MESSENGER_LOOK;"), "always the default look, Quiet");
  for (const gone of ['data-testid="tc-look"', "MESSENGER_LOOK_KEY", "setLook("]) assert.ok(!ui.includes(gone), `no ${gone}`);
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.ok(read(hub).includes("TeamChat"), `${hub} uses the same Messenger`);
  for (const part of ["data-msg-look={look}", "lookVars(look)", "data-tc-rail", "data-tc-list", "data-tc-main", "data-tc-head", 'import "@/messengerLooks.css"']) assert.ok(ui.includes(part), part);
  const css = read("client/src/messengerLooks.css");
  for (const id of ["right", "finder", "ipad", "lilac", "lilacnight", "night"]) assert.ok(css.includes(`data-msg-look="${id}"`), `${id} has its own touch`);
});

test("every look but Original is the prototype's layout: the whole page, no rail, pills, a catch-up bar (Dec 6, 2026)", () => {
  const ui = read("client/src/components/TeamChat.tsx");
  for (const part of ['const proto = look !== "original"', 'useHubFill(rootRef, proto && !!state, { attr: "data-msg-full", prefix: "amsg", desktop: 1024, colorOf: "aside[data-tc-list]" })', 'className="tc-pills"', 'data-testid="tc-catchup-bar"', "data-tc-composer", '{proto ? "Messages" :']) assert.ok(ui.includes(part), part);
  assert.ok(ui.indexOf("const [state, setState]") < ui.indexOf("useHubFill(rootRef"), "the fill hook runs after the state it reads");
  const css = read("client/src/messengerLooks.css");
  const P = '[data-msg-look]:not([data-msg-look="original"])';
  for (const rule of [`html[data-msg-full] ${P} { position: fixed`, `${P} nav[data-tc-rail] { display: none !important; }`, `${P} aside[data-tc-list] { width: 340px !important; }`, `${P} [data-tc-composer] { border-radius: 14px`]) assert.ok(css.includes(rule), rule);
});
