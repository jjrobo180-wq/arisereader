import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
  assert.match(html, /<div class="cap" data-a="0" data-b="0\.36"><small>The super app<\/small><b>One app\. 600\+ plugins\.<\/b>/);
  for (const gone of ["One app. Every screen.", "Your whole day, at a glance.", "Every task in its place.", "The next 7 days, together."]) assert.ok(!html.includes(`<b>${gone}</b>`), gone);
  assert.match(html, /const P0 = \.26;/);
  assert.match(html, /\.story\{position:relative;height:680vh;/);
});

test("each scroll plays one whole step of the tour, however fast, and a reload does not race through it", () => {
  assert.match(html, /const STEPS = \[\.26, \.52, \.585, \.65, \.725, \.795, \.865, 1\]/);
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
  assert.match(html, /const t = combo \? seg\(p, \.262 \+ i \* \.035, \.37 \+ i \* \.035\)/);
});

// Dec 23, 2026, the owner: as the tour shows each device, talk about the features, and show that plugin on the screen.
test("each tour step names a feature and the device shows that plugin", () => {
  const tour = html.slice(html.indexOf('id="story"'), html.indexOf('id="jobnames"'));
  assert.match(tour, /<div class="stk mac"><img src="\/home-v2\/r\/mac-home\.webp"[^>]*><img src="\/home-v2\/r\/mac-mail\.webp"[^>]*alt="Arise Email on a MacBook Pro"[^>]*><img src="\/home-v2\/r\/mac-docs\.webp"/);
  assert.match(tour, /<img src="\/home-v2\/r\/ipad-office\.webp"[^>]*><img src="\/home-v2\/r\/ipad-sheets\.webp"[^>]*><img src="\/home-v2\/r\/ipad-slides\.webp"/);
  assert.match(tour, /<small>Arise Office<\/small><b>Docs, Sheets and Slides, built in\.<\/b>/);
  assert.match(tour, /Tasks, email, Docs, workouts and meal tracking in one app\./);
});
