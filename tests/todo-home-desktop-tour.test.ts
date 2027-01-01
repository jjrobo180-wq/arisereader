import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PREMIUM_FIT } from "../shared/pluginStore";

const html = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");

test("on wide screens the hero and the device tour are one pinned screen", () => {
  assert.match(html, /matchMedia\('\(min-width:1100px\) and \(min-height:620px\)'\)/);
  assert.match(html, /\.combo \.hero\{display:none\}/);
  assert.match(html, /stick\.insertBefore\(copy, wall\.nextSibling\)/, "the hero words move into the tour");
  assert.match(html, /stick\.insertBefore\(wall, stick\.firstChild\)/, "the faint job words come too");
  assert.match(html, /hero\.appendChild\(wall\); hero\.appendChild\(copy\)/, "and go back on narrow screens");
  assert.equal((html.match(/<h1/g) || []).length, 1, "one headline, moved rather than copied");
});

test("the first wide screen shows the laptop and both iPhones; the rest come in as you scroll", () => {
  assert.match(html, /const m = combo \? 1 : seg\(p, 0, \.1\)/);
  assert.match(html, /const k = combo \? 1 : seg\(p, \.07, \.17\)/);
  assert.match(html, /ent\(ipad, 0,/);
  assert.match(html, /id="hint">Scroll to take the tour</);
});

test("the tour starts at the laptop's week with one caption that sums up the first steps", () => {
  assert.match(html, /<div class="cap" data-a="0" data-b="0\.28"><small>The super app<\/small><b>One app\. 650\+ plugins\.<\/b>/);
  for (const gone of ["One app. Every screen.", "Your whole day, at a glance.", "Every task in its place.", "The next 7 days, together."]) assert.ok(!html.includes(`<b>${gone}</b>`), gone);
  assert.match(html, /const P0 = \.26;/);
  assert.match(html, /\.story\{position:relative;height:680vh;/);
});

// The owner (Dec 28, 2026): "random freeze scrolling". The tour used to play one whole step per scroll on wide screens
// and swallow the wheel for 2 to 3.6 seconds; on phones it trailed the page. Now the page always scrolls by itself.
test("the tour never stops the page from scrolling: it follows the wheel, keys, trackpad and finger", () => {
  assert.doesNotMatch(html, /addEventListener\('wheel', [^\n]*\{ passive: false \}\)/);
  assert.doesNotMatch(html, /const STEPS = /);
  assert.doesNotMatch(html, /stepBy|e\.preventDefault\(\); go\(/);
  assert.match(html, /\['touchstart', 'pointerdown', 'wheel', 'keydown'\]\.forEach\(t => addEventListener\(t, \(\) => touched = true, \{ passive: true \}\)\);/);
  assert.match(html, /const VMAX = \.04;/, "it keeps up instead of trailing");
  assert.match(html, /curP \+= Math\.max\(-VMAX, Math\.min\(VMAX, d \* \.22\)\);/);
  assert.match(html, /if \(!touched && performance\.now\(\) - born < 1500\) curP = target;/, "a reload does not race through the steps");
  assert.match(html, /dispatchEvent\(new Event\('arise:handoff'\)\)/, "the hero hand-off asks only the tour to measure again");
  assert.doesNotMatch(html, /dispatchEvent\(new Event\('resize'\)\);if\(f!==t\)/);
});

test("the first step's laptop flips its screens by itself", () => {
  assert.match(html, /macT = setInterval\(\(\) => macShow\(\(macI \+ 1\) % 3\), 2200\)/);
});

test("wide-screen tour: devices rise out of depth and blur, the focused one lifts with a glow, captions blur in", () => {
  assert.match(html, /rotateX\(\$\{\(u \* 28\)/);
  assert.match(html, /blur\(\$\{\(u \* 16\)/);
  assert.match(html, /\.combo \.dv\.dim\{opacity:\.16!important;scale:\.92;filter:blur\(7px\) saturate\(\.5\)\}/);
  assert.match(html, /<div class="halo" id="halo"/);
  assert.match(html, /\.combo \.cap>\*\{opacity:0;transform:translateY\(26px\);filter:blur\(10px\)/);
});

test("a swipe starts its step at once: ease-out, and focus and caption follow the step's target", () => {
  assert.match(html, /curP = tw\.from \+ \(tw\.to - tw\.from\) \* \(1 - \(1 - t\) \*\* 3\)/);
  assert.match(html, /const pt = combo && tw \? P0 \+ tw\.to \* \(1 - P0\) : p;/);
  // Jan 1, 2027, the owner: before the tour it only showed the computer and phone. Every device flies in as the page opens.
  assert.match(html, /const ent = \(el, i, x, y, r, sc\) => \{ const t = e3\(cl\(\(performance\.now\(\) - born - 250 - i \* 140\) \/ 900\)\), u = 1 - t;/);
  assert.match(html, /const SHOTS = \[\[0,'all',\.98\],\[\.26,'all',\.98\],/, "the first shot frames every device");
});

// Jan 1, 2027, the owner: "each swipe, no matter how big or small needs to register a switch to the next product".
test("trackpads and mouse wheels: one swipe, one device, never a skip, never nothing, and the page is never trapped", () => {
  const js = html.slice(html.indexOf("Trackpads and mouse wheels: one swipe, one device"));
  assert.match(js, /addEventListener\('wheel', ev => \{/);
  assert.match(js, /\}, \{ passive: false \}\);/);
  assert.match(js, /const fresh = now - gLast > 200 \|\| dir !== gDir \|\| \(now - gStart > 180 && abs > gAbs \* 1\.6 \+ 6\);/, "a new swipe: a pause, the other way, or a fresh push while coasting");
  assert.match(js, /if \(onStop\(\)\) next = at \+ dir;/, "exactly one device on from where it is");
  assert.match(js, /\(dir < 0 && at === 0\) \|\| \(dir > 0 && at === last\)\)\)\) \{ gMode = 'page'; return; \}/, "up from the first and down from the last scroll the page");
  assert.match(js, /behavior: 'instant'/, "the move isn't slowed by the page's smooth scrolling");
  assert.match(js, /if \(snapOn\(\) \|\| auto/, "touch screens keep their own one-swipe stops");
});

// Dec 23, 2026, the owner: as the tour shows each device, talk about the features, and show that plugin on the screen.
test("each tour step names a feature and the device shows that plugin", () => {
  const tour = html.slice(html.indexOf('id="story"'), html.indexOf('id="jobnames"'));
  assert.match(tour, /<div class="stk mac"><img src="\/home-v2\/r\/mac2-home\.webp"[^>]*><img src="\/home-v2\/r\/mac2-mail\.webp"[^>]*alt="Arise Email on a MacBook Pro"[^>]*><img src="\/home-v2\/r\/mac2-docs\.webp"/);
  assert.match(tour, /<img src="\/home-v2\/r\/ipad-office\.webp"[^>]*><img src="\/home-v2\/r\/ipad-sheets\.webp"[^>]*><img src="\/home-v2\/r\/ipad-slides\.webp"/);
  assert.match(tour, /<small>Arise Office<\/small><b>Docs, Sheets and Slides, built in\.<\/b>/);
  assert.match(tour, /Tasks, email, Docs, workouts and meal tracking in one app\./);
});

// The owner (Dec 23, 2026): "you don't zoom in on the iPhone or laptop- zoom in and make sure you have them show two
// other premium plugins".
test("the tour zooms in on the laptop, then the iPhone, each flipping between two premium plugins", () => {
  assert.match(html, /\[\.3,'mac',\.92\],\[\.33,'mac',\.92\],\[\.37,'phA',\.84\],\[\.4,'phA',\.84\],\[\.45,'ipad'/, "a pause on each, on every screen");
  assert.match(html, /const sh = SHOTS;/);
  for (const f of ["mac2-money", "mac2-lifescore", "a-ph-sleep-l", "a-ph-water-l"]) {
    assert.match(html, new RegExp(`src="/home-v2/r/${f}\\.webp"`), f);
    assert.ok(existsSync(new URL(`../client/public/home-v2/r/${f}.webp`, import.meta.url)), f);
  }
  assert.ok(PREMIUM_FIT.test("life-fit-sleep") && PREMIUM_FIT.test("life-fit-water"), "Sleep Score and Water are premium");
  const store = readFileSync(new URL("../shared/pluginStore.ts", import.meta.url), "utf8");
  assert.match(store, /const PREMIUM_ARISE = \/\^\(work\|life\)-\([^)]*\bmoneyhub\b[^)]*\blifescore\b/, "Money and Life Score are premium");
  assert.match(html, /<small>Premium plugins on Mac<\/small><b>Money and Life Score, up close\.<\/b>/);
  assert.match(html, /<small>Premium plugins on iPhone<\/small><b>Sleep Score and Water, in your pocket\.<\/b>/);
  assert.match(html, /const zm = pt >= \.28 && pt < \.35 \? 'mac' : pt >= \.35 && pt < \.42 \? 'ph' : '';/);
  assert.match(html, /zT = setInterval\(\(\) => scr\(el, k = k === 3 \? 4 : 3\), 2400\)/);
});

// Jan 1, 2027, the owner: "it skips the watch tour, slow down the transitions". On phones a flick flew past devices
// (or the whole tour) because CSS snap points only suggest a stop; now every swipe moves exactly one device, a flick
// coasting in from above or below stops on the first or last device, and each move is slower and eases in and out.
test("touch screens: one swipe, one device, a flick never skips the tour, and the moves are slower", () => {
  assert.match(html, /const snapOn = \(\) => false;/, "no CSS snap points to fly past");
  const js = html.slice(html.indexOf("Touch screens: one swipe, one device. While the tour is on screen"));
  assert.match(js, /addEventListener\('touchmove', ev => \{/);
  assert.match(js, /if \(ev\.cancelable\) ev\.preventDefault\(\); \/\/ decide from the very first move/);
  assert.match(js, /if \(onStop\(\)\) next = at \+ dir;/, "exactly one device on");
  assert.match(js, /dir < 0 && at === 0\) \{ goal = -1; moveTo\(0, Math\.max\(0, holdY\(0\) - innerHeight \* \.85\)\); return; \}/, "up from the first device leaves the tour");
  assert.match(js, /dir > 0 && at === last\) \{ goal = -1; moveTo\(last, holdY\(last\) \+ innerHeight \* \.85\); return; \}/, "down from the last device leaves the tour");
  assert.match(js, /if \(lastY < a - 2 && y > a \+ 2\) moveTo\(0, a\);/, "a flick from above stops on the first device");
  assert.match(html, /const MOVE_MS = 1250;/);
  assert.match(html, /e = eio\(k\);/, "each move eases in and out");
  assert.match(html, /\.cap\{[^}]*transition:opacity \.9s var\(--ease\),transform 1\.15s var\(--ease\)\}/);
});
