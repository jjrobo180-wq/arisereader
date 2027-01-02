// One color from the top of the screen down while a plugin is open (the owner, Jan 2, 2027: Mobility & Stretching "has a
// color difference and it shows the title twice", Today in History "Again another plugin with a gap color change").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alphaOf, isSolid, looksLikePage } from "../shared/pluginPageColor";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a page color is solid only when it really covers the hub", () => {
  assert.equal(alphaOf("rgb(255, 255, 255)"), 1);
  assert.equal(alphaOf("rgba(0, 0, 0, 0)"), 0);
  assert.equal(alphaOf("transparent"), 0);
  assert.equal(alphaOf("rgba(255, 255, 255, 0.5)"), 0.5);
  assert.equal(alphaOf("rgb(255 255 255 / 40%)"), 0.4);
  assert.equal(alphaOf("#fff"), 1);
  assert.ok(isSolid("rgb(25, 25, 25)"));
  assert.ok(!isSolid("rgba(255, 255, 255, 0.9)"));
  assert.ok(!isSolid(""));
});

test("the plugin's page is the full-width solid box near the top, not a bar or a card", () => {
  const room = { width: 366, top: 60, screen: 844 };
  assert.ok(looksLikePage({ width: 390, height: 1800, top: 110, bg: "rgb(255, 255, 255)" }, room), "the .ios page, edge to edge");
  assert.ok(looksLikePage({ width: 390, height: 300, top: 110, bg: "rgb(255, 255, 255)" }, room), "a short page (an empty day) too");
  assert.ok(!looksLikePage({ width: 390, height: 56, top: 110, bg: "rgb(255, 255, 255)" }, room), "a plugin's bar is not its page");
  assert.ok(!looksLikePage({ width: 320, height: 900, top: 110, bg: "rgb(255, 255, 255)" }, room), "a card narrower than the hub is not");
  assert.ok(!looksLikePage({ width: 390, height: 900, top: 700, bg: "rgb(255, 255, 255)" }, room), "nor a box far down the page");
  assert.ok(!looksLikePage({ width: 390, height: 900, top: 110, bg: "rgba(0, 0, 0, 0)" }, room), "a see-through page already matches");
});

test("every hub paints behind an open plugin: LifeHub and FamilyHub, and WorkHub", () => {
  const life = read("client/src/pages/AriseTodo.tsx"), work = read("client/src/pages/TeacherHub.tsx");
  assert.match(life, /usePluginPageColor\(contentRef, shown !== "home"/);
  assert.match(life, /<main ref=\{contentRef\} data-tour="life-content"/);
  assert.match(work, /usePluginPageColor\(contentRef, tab !== "overview"[^;]*768\)/);
  assert.match(work, /<main ref=\{contentRef\} data-tour="hub-content"/);
  const hook = read("client/src/lib/pluginPageColor.ts");
  assert.match(hook, /paint\(el, color\)/, "the hub behind the page, up to <html>");
  assert.match(hook, /HUB_TOP_BARS/, "and the hub's top bar");
  assert.match(hook, /undo\(\)/, "and every color goes back when the plugin closes");
});

test("Mobility & Stretching says its name once, with its settings beside it", () => {
  const duo = read("client/src/components/super-apps/CookedInDuo.tsx");
  assert.match(duo, /OWN_TITLE = new Set\(\[[^\]]*"life-fit-mobility"/);
  const mob = read("client/src/pages/fit/MobilityIos.tsx");
  assert.match(mob, /useContext\(FitSettingsCtx\)/);
  assert.match(mob, /testId="mob-settings"/);
  assert.match(read("client/src/pages/fit/FitApp.tsx"), /<FitSettingsCtx\.Provider value=\{openSettingsNow\}>\{page\}<\/FitSettingsCtx\.Provider>/);
});
