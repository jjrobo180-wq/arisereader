import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const tour = read("client/src/components/AppWalkthrough.tsx");
const setup = read("client/src/components/DuoSetup.tsx");
const art = read("client/src/components/TourArt.tsx");

// The owner (Dec 23, 2026): "refine and update the first time user update to make it accurate to the changes I made and
// make it like a better quality apple quality with transitions, animations and hepatic feedback".
test("the tour says what each layout really shows", () => {
  assert.match(tour, /Tap the hub’s name at the top to switch\./, "phones: hubs are under the hub's name");
  assert.match(tour, /Switch between them under <b>Hubs<\/b> in the menu\./, "computers: the menu's Hubs");
  assert.match(tour, /\.\.\.\(phone \? \[\{ id: "tabs"/, "the tab bar step only where there is a tab bar");
  assert.match(tour, /Home, Tasks, <b>Quick add<\/b>, Plugins, AI and You/);
  assert.match(tour, /const more = phone \? "You" : "⋯";/, "settings live under You on a phone");
  assert.doesNotMatch(tour, /Switch with these icons/);
  assert.match(tour, /Switch Ari to <b>Offline<\/b>/);
  assert.match(tour, /Unlimited has no limit/);
  assert.match(tour, /id: "share", icon: <Users \/>, tint: "#0891b2", title: "Share with anyone"/);
  assert.match(tour, /Arise Reader is a plugin now/);
  assert.match(setup, /Change it any time in \{moreName\(\)\} → Customize → Look/);
});

test("the ring points at the real controls, phone first, then a computer's", () => {
  for (const id of ["phone-hub-line", "hub-todo-switch-list", "quiet-ask-ai", "life-store-top", "hub-store-top", "home-edit-top", "quick-add-event"]) assert.ok(tour.includes(`[data-testid="${id}"]`), id);
  assert.match(tour, /if \(id === "welcome" && !phoneLayout\(\)\) sels = \[sels\[1\], sels\[0\], sels\[2\]\];/);
});

test("Apple-quality motion and haptics: springs, a gliding ring, a card that follows the finger", () => {
  assert.match(tour, /const SPRING = "cubic-bezier\(\.32,\.72,0,1\)";/);
  assert.match(tour, /\.wt-hole\{[^}]*transition:left \.6s/);
  assert.match(tour, /@keyframes wt-rise\{from\{opacity:0;transform:translateY\(12px\);filter:blur\(6px\)\}/);
  assert.match(tour, /if \(passed !== s\.passed\) \{ s\.passed = passed; if \(passed\) haptic\("selection"\); \}/, "a tick as the swipe passes the point of no return");
  assert.match(tour, /const leave = \(kind: "success" \| "light"\) =>/, "it eases away before closing");
  assert.match(tour, /prefers-reduced-motion:reduce\)\{\.wt-hole/);
  assert.match(setup, /@keyframes duo-page-back/);
  assert.match(setup, /\.duo-leaving \{ animation: duo-leave/);
  assert.match(art, /case "share":/);
  assert.match(art, /className="ta-bar6"/);
  assert.match(art, /className="ta-on"/);
  assert.match(art, /className="ta-chk"/);
});

test("the ring lands on its target in the quiet looks' 90% zoom too", () => {
  assert.match(tour, /const z = r && r\.offsetWidth \? r\.getBoundingClientRect\(\)\.width \/ r\.offsetWidth \|\| 1 : 1;/);
  assert.match(tour, /new DOMRect\(b\.left \/ z, b\.top \/ z, b\.width \/ z, b\.height \/ z\)/);
});
