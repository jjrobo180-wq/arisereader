import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { greeting, groupChats, todayLine, usageLine } from "../shared/ariChats";

test("Ari's welcome says the right part of the day", () => {
  assert.equal(greeting(new Date(2026, 11, 16, 8)), "Good morning");
  assert.equal(greeting(new Date(2026, 11, 16, 13)), "Good afternoon");
  assert.equal(greeting(new Date(2026, 11, 16, 20)), "Good evening");
});

test("the line under the welcome counts today's open to-dos", () => {
  const t = [{ due: "2026-12-16" }, { due: "2026-12-16", done: true }, { due: "2026-12-16" }, { due: "2026-12-17" }, { due: "2026-12-16", archived: true }];
  assert.equal(todayLine(t, "2026-12-16"), "You have 2 to-dos left today.");
  assert.equal(todayLine([{ due: "2026-12-16" }], "2026-12-16"), "You have 1 to-do left today.");
  assert.equal(todayLine([], "2026-12-16"), "Nothing left on your list today.");
});

test("saved chats are grouped Today, This week and Earlier, newest first, and searched by title", () => {
  const now = new Date(2026, 11, 16, 20);
  const chats = [
    { title: "Old budget", at: new Date(2026, 10, 1).toISOString() },
    { title: "Plan my week", at: new Date(2026, 11, 13).toISOString() },
    { title: "Grocery list", at: new Date(2026, 11, 16, 9).toISOString() },
    { title: "New habit", at: new Date(2026, 11, 16, 19).toISOString() },
  ];
  const g = groupChats(chats, now);
  assert.deepEqual(g.map((x) => x.label), ["Today", "This week", "Earlier"]);
  assert.deepEqual(g[0].chats.map((c) => c.title), ["New habit", "Grocery list"]);
  assert.deepEqual(groupChats(chats, now, "plan WEEK").flatMap((x) => x.chats.map((c) => c.title)), ["Plan my week"]);
  assert.deepEqual(groupChats([], now), []);
});

test("the usage line uses the plan's real numbers", () => {
  // Paying accounts: no limit (the owner, Dec 19, 2026).
  assert.equal(usageLine({ unlimited: true, ai: { left: 0 } }, 5), "Unlimited questions · Ari asks before removing anything");
  assert.equal(usageLine({ unlimited: false, ai: { left: 2 } }, 5), "2 of 5 free tries left · Ari asks before removing anything");
  assert.equal(usageLine(null, 5), "Ari asks before removing anything");
});

test("the Ari page: chats list beside the welcome on a computer, two screens on a phone, in every hub", () => {
  const ui = readFileSync("client/src/components/LifeAssistant.tsx", "utf8");
  assert.match(ui, /"ari-chats-column"/);
  assert.match(ui, /data-testid="ari-welcome"/);
  assert.match(ui, /data-testid="ari-phone-bar"/);
  assert.match(ui, /data-testid="ari-cards"/);
  assert.match(ui, /What can I do\?/);
  assert.match(ui, /groupChats\(chats, new Date\(\), search\)/);
  assert.match(ui, /querySelectorAll<HTMLElement>\("\[data-hub-side\]"\)/, "sits beside the hub's own menu");
  // The quiet looks' 90% zoom (Dec 16, 2026): the box is sized in its own zoomed pixels, so it covers the whole window
  // beside the menu, and the light island's white inputs don't show in "Search chats".
  assert.match(ui, /el\.getBoundingClientRect\(\)\.width \/ el\.offsetWidth/);
  assert.match(ui, /height: window\.innerHeight \/ z/);
  const ariCss = readFileSync(new URL("../client/src/components/ari/ari.css", import.meta.url), "utf8");
  assert.ok(ariCss.includes('html body :is([data-dark-island], [data-light-island]) .ari input:not([type="checkbox"]):not([type="radio"]):not([type="range"]) { background-color: transparent !important;'));
  const css = readFileSync("client/src/components/ari/ari.css", "utf8");
  assert.match(css, /--a-line: #ebebea/);
  assert.match(css, /\[data-chat-night="1"\] \.ari/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /<LifeAssistant /, f);
});

test("LifeHub and FamilyHub with the menu hidden: the page starts after the Menu strip, not under it (Dec 16, 2026)", () => {
  const css = readFileSync(new URL("../client/src/quiet-menu.css", import.meta.url), "utf8");
  assert.ok(css.includes('html[data-hub-menu-hidden] main.quiet-main[data-tour="life-content"] { margin-left: max(64px, calc((100% - 1180px) / 2)) !important;'));
  assert.ok(css.includes('html[data-hub-menu-hidden] [data-quiet-look="lilac"] main.quiet-main[data-tour="life-content"] { margin-left: 78px !important;'));
});
