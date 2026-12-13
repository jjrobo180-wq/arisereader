// The calendar in every hub (the owner picked prototype 4, "Agenda and mini month", Dec 7, 2026): one heading row with
// Month / Week / Agenda, Fill with AI (WorkHub), Copy link and New event; Agenda is a mini month beside two weeks of days.
// And no gap: on a computer the page's buttons sit on the hub line's row.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cal = readFileSync("client/src/components/family-hub/FamilyCalendar.tsx", "utf8");

test("one heading row: the title, the view switch, Fill with AI when given, Copy link and New event", () => {
  assert.match(cal, /data-testid="calendar-head"/);
  assert.match(cal, /const CAL_VIEWS: \[CalView, string\]\[\] = \[\["month", "Month"\], \["week", "Week"\], \["agenda", "Agenda"\]\]/);
  assert.match(cal, /\{onFill && <FillWithAiButton onClick=\{onFill\} label="Calendar" \/>\}/);
  assert.match(cal, /<ShareButton target="calendar" title=\{title\} say=\{say\} label="Copy link" \/>/);
  assert.doesNotMatch(cal, /<PageHead /, "no eyebrow and line above the calendar any more");
});

test("Agenda is the first view, kept on the device; it has a mini month and two weeks of days", () => {
  assert.match(cal, /return v === "month" \|\| v === "week" \? v : "agenda"/);
  assert.match(cal, /localStorage\.setItem\(CAL_VIEW_KEY, v\)/);
  assert.match(cal, /data-testid="calendar-mini-month"/);
  assert.match(cal, /const agendaDays = Array\.from\(\{ length: 14 \}, \(_, i\) => addDays\(picked, i\)\)/);
  assert.match(cal, /: <button type="button" onClick=\{\(\) => add\(d\)\} [^\n]*>Nothing planned<\/button>/);
  // The calendars (show/hide, links, Google, iPhone, layers) are still there, under the mini month on a
  // computer; on a phone the days come straight after the mini month and the calendars after them.
  assert.match(cal, /<div className="min-w-0 self-start lg:col-start-1 lg:row-start-2">\{calendarsPanel\}<\/div>\n      <ul className="row-start-2 min-w-0 self-start border-t[^"]*lg:col-start-2 lg:row-span-2 lg:row-start-1"/);
});

test("WorkHub's Fill with AI moves into the calendar's row instead of a row of its own", () => {
  const hub = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(hub, /\{fillKind && !aiOff && tab !== "calendar" && !kitOpen && !store && <div className="flex justify-end" data-testid="fill-with-ai-row">/);
  assert.equal((hub.match(/which="calendar" [^\n]*onFill=\{fillKind && !aiOff \? \(\) => startAdding\(\{ only: fillKind \}\) : undefined\}/g) || []).length, 2);
  assert.match(readFileSync("client/src/components/teacher-hub/HubLifeScreens.tsx", "utf8"), /onFill=\{onFill\} heading=\{\{ title: "My calendar"/);
});

test("no gap under the hub line on a computer: the page's buttons share its row", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /@media \(min-width: 1024px\) \{\n  \.plm-hubline \+ \.quiet-page-head, div:has\(> \.plm-hubline\) \+ \.quiet-page-head \{ margin-top: 0 !important; \}/);
  assert.match(css, /> \.quiet-crumbs \{ margin-top: -42px; pointer-events: none; \}/);
});
