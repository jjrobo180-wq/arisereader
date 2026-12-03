// The month calendar (FamilyCalendar, used in every hub): each day has a + that opens a new event on that day, and
// clicking a day opens it in a pop-up with its events (Dec 2, 2026: the day's list sat below the calendar, out of sight).
// Run with: npx tsx --test tests/family-calendar-day-popup.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync("client/src/components/family-hub/FamilyCalendar.tsx", "utf8");

test("every day has its own + button that opens a new event on that day", () => {
  assert.match(src, /onClick=\{\(e\) => \{ e\.stopPropagation\(\); add\(d\); \}\} aria-label=\{`Add an event on \$\{shortDate\(d\)\}`\}/);
});

test("clicking a day opens a pop-up with that day's events and an Add button", () => {
  assert.match(src, /onClick=\{\(\) => \{ setPicked\(d\); setDayPop\(d\); \}\}/);
  assert.match(src, /\{dayPop && !editing && <Modal/);
  assert.match(src, /onClick=\{\(\) => add\(dayPop\)\}/);
  assert.match(src, /dayList\(itemsOn\(dayPop\), \(\) => setDayPop\(null\)\)/);
});

test("no button inside a button (the + sits beside the day, not in it)", () => {
  const cell = /return <div key=\{d\}[\s\S]*?<\/button><\/div>;/.exec(src)![0];
  const opens = (cell.match(/<button/g) || []).length, closes = (cell.match(/<\/button>/g) || []).length;
  assert.equal(opens, 2); assert.equal(closes, 2);
  assert.ok(cell.indexOf("</button>") < cell.lastIndexOf("<button"), "the + button closes before the day button opens");
});

test("the + never covers the days on a phone: hidden on small or touch screens, shown on hover on a computer", () => {
  const plus = /aria-label=\{`Add an event on \$\{shortDate\(d\)\}`\}[^>]*className="([^"]*)"/.exec(src)![1];
  assert.match(plus, /(^| )hidden( |$)/);
  assert.match(plus, /\[@media\(hover:hover\)_and_\(min-width:640px\)\]:inline-flex/);
  assert.match(plus, /opacity-0/);
  assert.doesNotMatch(plus, /opacity-100 shadow/, "not always showing");
});
