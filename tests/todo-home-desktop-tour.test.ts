import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { PREMIUM_FIT } from "../shared/pluginStore";

const html = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");

// Dec 23, 2026, the owner: "putting the computer demo under the first part then the user has to scroll to see the
// actual laptop demo area- so basically separate the two sections". The side-by-side layout is off on every screen;
// its code stays, so it can come back by putting its media query back.
test("the hero comes first and the device tour below it, on every screen (the side-by-side layout is off)", () => {
  assert.match(html, /var mq = matchMedia\('not all'\) \/\* Dec 23, 2026: the hero first, the tour below it, on every screen \(was '\(min-width:1100px\) and \(min-height:620px\)'\) \*\//);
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
  assert.match(html, /<div class="cap" data-a="0" data-b="0\.28"><small>The super app<\/small><b>One app\. 600\+ plugins\.<\/b>/);
  for (const gone of ["One app. Every screen.", "Your whole day, at a glance.", "Every task in its place.", "The next 7 days, together."]) assert.ok(!html.includes(`<b>${gone}</b>`), gone);
  assert.match(html, /const P0 = \.26;/);
  assert.match(html, /\.story\{position:relative;height:680vh;/);
});

test("each scroll plays one whole step of the tour, however fast, and a reload does not race through it", () => {
  assert.match(html, /const STEPS = \[\.26, \.31, \.37, \.52, \.585, \.65, \.725, \.795, \.865, 1\]/);
  assert.match(html, /addEventListener\('wheel', [\s\S]*?\{ passive: false \}\)/);
  assert.match(html, /if \(!fresh \|\| \(tw && \(performance\.now\(\) - tw\.t0\) \/ tw\.d < \.45\)\) \{ e\.preventDefault\(\); return; \}/, "the glide of a swipe waits; a new swipe late in a step goes on");
  assert.match(html, /if \(nx < 0 \|\| nx >= STEPS\.length\) \{ step = -1; return; \}/, "past the last step the page scrolls on");
  assert.match(html, /const VMAX = \.006;/);
  assert.match(html, /if \(!touched && performance\.now\(\) - born < 1500\) curP = target;/);
});

test("tour steps play slowly, and the first step's laptop flips its screens by itself", () => {
  assert.match(html, /d: 2100 \+ Math\.min\(1, Math\.abs\(to - curP\) \* 3\) \* 1500 \}/);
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
  assert.match(html, /const t = seg\(p, \.385 \+ i \* \.02, \.45 \+ i \* \.02\), u = 1 - t;/, "the other devices come in after the zoomed-in steps");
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
  assert.match(html, /\[\.31,'mac',\.92\],\[\.37,'phA',\.84\]/, "wide screens: a step on each");
  assert.match(html, /\[\.3,'mac',\.92\],\[\.32,'mac',\.92\],\[\.36,'phA',\.84\],\[\.38,'phA',\.84\]/, "phones and narrow screens too");
  for (const f of ["mac2-money", "mac2-lifescore", "a-ph-sleep-l", "a-ph-water-l"]) {
    assert.match(html, new RegExp(`src="/home-v2/r/${f}\\.webp"`), f);
    assert.ok(existsSync(new URL(`../client/public/home-v2/r/${f}.webp`, import.meta.url)), f);
  }
  assert.ok(PREMIUM_FIT.test("life-fit-sleep") && PREMIUM_FIT.test("life-fit-water"), "Sleep Score and Water are premium");
  const store = readFileSync(new URL("../shared/pluginStore.ts", import.meta.url), "utf8");
  assert.match(store, /const PREMIUM_ARISE = \/\^\(work\|life\)-\([^)]*\bmoneyhub\b[^)]*\blifescore\b/, "Money and Life Score are premium");
  assert.match(html, /<small>Premium plugins on Mac<\/small><b>Money and Life Score, up close\.<\/b>/);
  assert.match(html, /<small>Premium plugins on iPhone<\/small><b>Sleep Score and Water, in your pocket\.<\/b>/);
  assert.match(html, /const zm = pt >= \.28 && pt < \.34 \? 'mac' : pt >= \.34 && pt < \.4 \? 'ph' : '';/);
  assert.match(html, /zT = setInterval\(\(\) => scr\(el, k = k === 3 \? 4 : 3\), 2400\)/);
});
