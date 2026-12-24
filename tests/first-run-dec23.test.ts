import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const tour = read("client/src/components/AppWalkthrough.tsx");
const setup = read("client/src/components/DuoSetup.tsx");

// The owner (Dec 23, 2026): "refine and update the first time user update to make it accurate to the changes I made and
// make it like a better quality apple quality with transitions, animations and hepatic feedback".
test("the tour says what each layout really shows (prototype 2's five steps, Dec 24, 2026)", () => {
  for (const t of ["Three hubs, one app", "Add anything, fast", "Ask Ari", "Add plugins", "Make it yours"]) assert.ok(tour.includes(`title: "${t}"`), t);
  assert.match(tour, /\{phone \? <>Tap here to switch\.<\/> : <>Switch between them under Hubs in the menu\.<\/>\}/, "phones and computers are told what they see");
  assert.match(tour, /const more = phone \? "You" : "⋯";/, "settings live under You on a phone");
  assert.match(tour, /Change your look any time in \{more\} › Customize\./);
  assert.match(tour, /\{last \? "Done" : "Next"\}/);
});

test("the ring points at the real controls, phone first, then a computer's", () => {
  for (const id of ["phone-hub-line", "hub-todo-switch-list", "quiet-ask-ai", "life-store-top", "hub-store-top", "home-edit-top", "quick-add-event"]) assert.ok(tour.includes(`[data-testid="${id}"]`), id);
  assert.match(tour, /if \(id === "welcome" && !phoneLayout\(\)\) sels = \[sels\[1\], sels\[0\], sels\[2\]\];/);
});

test("Apple-quality motion and haptics: springs, a gliding spotlight, a card that follows the finger", () => {
  assert.match(tour, /const SPRING = "cubic-bezier\(\.32,\.72,0,1\)";/);
  assert.match(tour, /\.wt-hole\{[^}]*box-shadow:0 0 0 200vmax rgba\(0,0,0,\.55\);transition:left \.5s/);
  assert.match(tour, /@keyframes wt-rise\{from\{opacity:0;transform:translateY\(12px\);filter:blur\(6px\)\}/);
  assert.match(tour, /if \(passed !== s\.passed\) \{ s\.passed = passed; if \(passed\) haptic\("selection"\); \}/, "a tick as the swipe passes the point of no return");
  assert.match(tour, /const leave = \(kind: "success" \| "light"\) =>/, "it eases away before closing");
  assert.match(tour, /prefers-reduced-motion:reduce\)\{\.wt-hole/);
  assert.match(setup, /@keyframes duo-page-back/);
  assert.match(setup, /\.duo-leaving\{animation:duo-leave/);
});

test("the ring lands on its target in the quiet looks' 90% zoom too", () => {
  assert.match(tour, /const z = r && r\.offsetWidth \? r\.getBoundingClientRect\(\)\.width \/ r\.offsetWidth \|\| 1 : 1;/);
  assert.match(tour, /new DOMRect\(b\.left \/ z, b\.top \/ z, b\.width \/ z, b\.height \/ z\)/);
});
