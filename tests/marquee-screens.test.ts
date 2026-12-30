import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARQUEE_DRAWER_VIEWS, readMarqueeView } from "../shared/marqueeDrawer";
import { MARQUEE_TASK_TOKENS, marqueeDayName, marqueeWeek } from "../shared/marquee";
import { PHONE_ACCENT } from "../shared/hubLayout";

const read = (f: string) => readFileSync(f, "utf8");

// The owner, Dec 30, 2026: "The theme needs to actually change the todo / calendar / app drawer", then "3 & 4 that the
// user can easily switch", then "I want this as the bar at the bottom … fix the notification badge … the pop up".

test("the drawer has Shelves and Grid, Shelves unless the person picked Grid", () => {
  assert.deepEqual(MARQUEE_DRAWER_VIEWS.map((v) => v.id), ["shelves", "grid"]);
  assert.equal(readMarqueeView(null), "shelves");
  assert.equal(readMarqueeView("grid"), "grid");
  assert.equal(readMarqueeView("rubbish"), "shelves");
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(menu, /if \(look === "marquee"\) \{/);
  for (const id of ["marquee-drawer-switch", "marquee-drawer-shelves", "marquee-drawer-grid", "phone-look-store", "phone-look-search", "phone-look-ai", "phone-look-edit"]) assert.match(menu, new RegExp(`data-testid=(\\{\`|")${id}`), id);
  assert.match(menu, /localStorage\.setItem\(MQ_VIEW_KEY, v\)/);
});

test("Tasks and the Calendar draw themselves the Marquee way in every hub", () => {
  const designs = read("client/src/components/teacher-hub/TaskDesigns.tsx");
  assert.match(designs, /const View = marquee \? MarqueeList : VIEW\[p\.design\];/);
  assert.match(read("client/src/components/teacher-hub/HubTasks.tsx"), /<TaskDesignView/); // every hub's Tasks
  const cal = read("client/src/components/family-hub/FamilyCalendar.tsx");
  assert.match(cal, /calView === "agenda" && marquee && /);
  assert.match(cal, /marquee && k === "agenda" \? "Day" : label/);
  assert.equal(MARQUEE_TASK_TOKENS.day.bg, "#ffffff");
  assert.equal(MARQUEE_TASK_TOKENS.night.bg, "#0b0b0d");
});

test("the Calendar's day: its big word and its week", () => {
  assert.equal(marqueeDayName("2026-12-30", "2026-12-30"), "Today");
  assert.equal(marqueeDayName("2026-12-31", "2026-12-30"), "Tomorrow");
  assert.equal(marqueeDayName("2026-12-29", "2026-12-30"), "Yesterday");
  assert.equal(marqueeDayName("2027-01-01", "2026-12-30"), "Friday");
  assert.deepEqual(marqueeWeek("2026-12-30"), ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});

test("the floating bar with the purple +, a clean red badge and a Marquee pop-up", () => {
  assert.equal(PHONE_ACCENT.marquee, "#7968e5");
  assert.match(read("client/src/components/notifSkins.ts"), /data-quiet-look="marquee"\]'\)\) return "marquee";/);
  const skins = read("client/src/components/notifSkins.css");
  assert.match(skins, /\.hub-notif\[data-skin="marquee"\] \{/);
  assert.match(skins, /html:has\(\[data-phone-night\]\[data-phone-look="marquee"\]/);
  assert.match(read("client/src/marquee.css"), /\[data-testid="notification-bell"\] > span\.absolute \{[^}]*background: #e5484d !important;/);
});

test("Add plugins sits at the top of the drawer, by the close button", () => {
  const menu = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  const at = menu.indexOf('if (look === "marquee")');
  const block = menu.slice(at, menu.indexOf('// White (look "simple")', at));
  assert.match(block, /\{hubTitle\("mqd-hub", ws\)\}\s*\{storeBtn\}\s*<button type="button" className="mqd-round" aria-label="Close"/);
  assert.equal((block.match(/\{storeBtn\}/g) ?? []).length, 1);
  assert.match(block, /Add plugins<\/button>/);
});
