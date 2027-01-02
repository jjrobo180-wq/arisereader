// arisetodo.com's homepage. Dec 22, 2026, the owner: "MAKE ALL THE DEVICES LOOK REAL- NOT ANIMATED- REAL… FIX IT AND
// THEM MERGE TO REPLACE THE HOME PAGE FOR ARISETODO". The white page, with real device renders, replaced the dark one.
// Run with: npx tsx --test tests/home-polish.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
const duo = readFileSync(new URL("../client/public/duo-preview.html", import.meta.url), "utf8");
const css = [...home.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("");

test("every device is a real product render, not one drawn in CSS", () => {
  assert.doesNotMatch(home, /class="phone"|class="pb"|class="bz"|class="isl"/, "the CSS phones are gone");
  const imgs = [...home.matchAll(/src="(\/home-v2\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(imgs.length > 20);
  for (const src of new Set(imgs)) {
    const f = new URL(`../client/public${src}`, import.meta.url);
    assert.ok(existsSync(f), `${src} is in the repository`);
    assert.ok(statSync(f).size < 260_000, `${src} is small enough for a phone`);
  }
  for (const d of ["mac2-home", "mac2-mail", "mac2-docs", "ipad-office", "ipad-sheets", "ipad-slides", "duo-1", "watch", "tv-tv-weather", "a-ph-food-l"]) assert.ok(imgs.includes(`/home-v2/r/${d}.webp`), d);
  // Each render keeps its real shape, so the browser saves room for it before it loads.
  for (const m of home.matchAll(/<img src="\/home-v2\/r\/[^"]+" width="(\d+)" height="(\d+)"/g)) assert.ok(+m[1] > 0 && +m[2] > 0);
});

test("the tour shows the iPhone Duo as one foldable, open like a book, and frames each device to fill the screen", () => {
  const tour = home.slice(home.indexOf('id="story"'), home.indexOf('id="jobnames"'));
  assert.match(tour, /<div class="dv dDuo" id="dDuo"><div class="stk sw"><img src="\/home-v2\/r\/duo-1\.webp"[^>]*alt="Todo Super App on an iPhone Duo: lists on the left, chores on the right"/);
  assert.ok(!tour.includes("duoL") && !tour.includes("hinge"), "not two phones and a hinge");
  for (const id of ["dMac", "dIpad", "dDuo", "dWatch", "dTv", "dVis", "dPhA"]) assert.ok(tour.includes(`id="${id}"`), id);
  assert.match(home, /K = sh\.map\(\(\[p, k, f\]\) => \{ const \[x0, y0, x1, y1\] = B\[k\]; return \[p, \(x0 \+ x1\) \/ 2, \(y0 \+ y1\) \/ 2, Math\.min\(W \* f \/ \(x1 - x0\), room \* f \/ \(y1 - y0\)\) \* \(combo \? \.8 \+ \.2 \* Math\.max\(0, Math\.min\(1, window\.__hf \|\| 0\)\) : 1\)\]; \}\)/, "each shot is sized to the screen, a little smaller while the words show");
  // Jan 1, 2027 (commit 6d9630e99): the "Every plugin, everywhere you are." zoom-out step between the iPhone and the
  // iPad was taken out (tests/home-kindle.test.ts checks it stays out), and the Kindle fridge step came in.
  for (const cap of ["One app. 650+ plugins.", "Your day, on the fridge.", "Docs, Sheets and Slides, built in.", "Two plugins, side by side.", "Today, on your wrist.", "Meal plans and weather, for the whole room.", "Your lists, right in the room.", "One download. Every device."]) assert.ok(tour.includes(cap), cap);
});

test("the plugin showcase phone floats on the page, with no box behind it", () => {
  const sec = home.slice(home.indexOf('id="plugins"'), home.indexOf('id="creators"'));
  assert.match(sec, /<div class="float3" data-r="right">/);
  assert.doesNotMatch(sec, /class="screen"/, "no background box");
  assert.match(css, /\.float3 \.stk\{width:min\(360px,74%\);animation:bob 7s ease-in-out infinite/);
});

// Dec 22, 2026, the owner: "add the scrolling words like the older hompage had but make it mathc the style and feel of the new one".
test("the job names scroll up and down behind the hero, soft and light, and clear of the headline", () => {
  const hero = home.slice(home.indexOf('<header class="hero" id="hero">'), home.indexOf("</header>", home.indexOf('id="hero"')));
  const cols = [...hero.matchAll(/<div class="col( dn)?" style="--d:(\d+)s"><div class="trk">/g)];
  assert.equal(cols.length, 5);
  assert.ok(cols.some((c) => c[1]) && cols.some((c) => !c[1]), "some columns run up, some down");
  assert.equal(new Set(cols.map((c) => c[2])).size, 5, "each at its own speed");
  assert.match(hero, /<div class="wall" aria-hidden="true">/);
  for (const w of ["Nurses", "Teachers", "Barbers", "Founders", "Everyone"]) assert.ok(hero.includes(`>${w}</span>`), w);
  assert.match(css, /\.trk\{display:flex;flex-direction:column;align-items:center;animation:up var\(--d\) linear infinite\}/);
  assert.match(css, /radial-gradient\(ellipse 46% 50% at 50% 52%,transparent 0,transparent 58%,#000 100%\)/, "the middle stays clear for the headline");
});

test("the motion runs for everyone; Reduce Motion only stills the background drift", () => {
  assert.match(home, /const calm = matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches, reduce = false;/, "the reveals and counters run either way (Dec 8, 2026: the owner's Mac showed nothing moving)");
  const rm = css.match(/@media \(prefers-reduced-motion:reduce\)\{([^]*?)\}\}/g) || [];
  assert.ok(rm.every((r) => /\.cta\{animation:none\}/.test(r)), "only the moving grid in the closing band stops");
});

// Dec 8, 2026: the owner took the teachers section, with its Try it live phone, off the homepage. The phone's night look
// stays available to anything that embeds it; the iPhone Duo page keeps its own look.
test("the Try it live phone keeps its night look, and the homepage no longer embeds it", () => {
  assert.ok(!home.includes("duo-preview.html?sample=1"), "no Try it live phone on the homepage");
  assert.match(duo, /q\.get\("theme"\) === "night"\) document\.documentElement\.classList\.add\("night"\)/);
  assert.match(duo, /html\.night\{--bg:#0b0b0d;[^}]*--accent:#f59e0b/);
  const duoPage = readFileSync(new URL("../client/public/iphone-duo/index.html", import.meta.url), "utf8");
  assert.ok(!duoPage.includes("theme=night"), "the iPhone Duo page keeps its own look");
});

// The owner (Dec 23, 2026) picked version 2 of five sign-in prototypes "that match the theme color and look of the
// mainpage": white and purple, a centered card over the wall of job names, and the three hubs underneath.
test("arisetodo.com's sign-in page is in the homepage's look; Arise Reader's keeps its own", () => {
  const signIn = readFileSync(new URL("../client/src/pages/SignIn.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../client/src/signin-day.css", import.meta.url), "utf8");
  assert.match(signIn, /import "\.\.\/signin-day\.css";/);
  assert.doesNotMatch(signIn, /signin-night/, "the dark and amber look is gone");
  assert.match(signIn, /if \(onTodo\) return \(\n\s*<div className="signin-day /, "only on arisetodo.com");
  assert.match(signIn, /data-testid="todo-signin-name"[\s\S]{0,120}app-icon\.png/, "the homepage's icon and name");
  assert.match(signIn, /data-testid="signin-wall"/, "the wall of job names");
  assert.match(signIn, /\["WorkHub", Briefcase\], \["LifeHub", Heart\], \["FamilyHub", Users\]/, "the three hubs");
  assert.match(signIn, /Welcome back\. <span className="text-\[#5b53df\]">Your hub is ready\.<\/span>/);
  assert.match(signIn, /<ForgotSignIn \/>/);
  assert.match(css, /--sd-accent: #5b3df5/, "the homepage's purple");
  assert.match(css, /\[class~="bg-\[#5b53df\]"\] \{ background: var\(--sd-accent\)/);
});

// The owner (Dec 12, 2026): "i literally said banner so a strip on the top of the site". Dec 24, 2026: "put it into a
// menu button", called "How we give back"; it opens a panel under the button.
test("the reading gift opens from a How we give back button in the header, and the 'actually get done' list is on the homepage", () => {
  const at = (id: string) => home.indexOf(`id="${id}"`);
  assert.ok(at("hero") < at("savings") && at("savings") < at("get-done") && at("get-done") < at("plugins"), "in that order");
  assert.doesNotMatch(home, /<aside class="ann"/, "no strip across the top");
  assert.match(home, /<button class="gift" id="giftBtn" type="button" aria-expanded="false" aria-controls="giftPanel" title="How we give back">[\s\S]*?<span>How we give back<\/span><\/button>/);
  assert.match(home, /<div class="gift-panel" id="giftPanel" role="dialog" aria-label="How we give back" hidden><aside class="gift-in" id="reading-gift"><div class="gift-body"><small class="gift-k">The Arise family<\/small><b>How we give back<\/b>/);
  assert.match(home, /We gave 555 kids <b>\$4,800\+<\/b> of free reading tools\. Now let us organize your life\./);
  assert.match(home, /555 students at \$8\.75 each/, "the $4,800+ says how it's worked out");
  assert.match(home, /With every Arise All Access plan, we keep offering this reading program to students everywhere, worldwide\./);
  assert.match(home, /<b><span data-count="84">84<\/span>%<\/b><\/div><p>of tasks in Todo Super App get checked off\.<\/p>/);
  assert.match(home, /\["Pack Maya’s soccer bag",1\],\["Pay the electric bill",1\],\["Call the dentist",1\],\["Pick up dry cleaning",1\],\["Plan Saturday’s hike",0\]/, "4 of 5 done");
});

// The owner (Dec 12, 2026): "add exclusive Forever locked in pricing for users that sign up in 2026 only".
test("All Access shows the 2026-only forever locked-in price, and it hides itself after 2026", () => {
  assert.match(home, /<div class="lock price-lock" data-testid="price-lock" data-until="2026-12-31"><small>2026 only · Exclusive<\/small><b>Forever locked-in price<\/b>/);
  assert.match(home, /Subscribe to All Access in 2026 and your \$10 a month never goes up, for as long as you stay subscribed\./);
  assert.match(home, /timeZone: 'America\/Denver' \}\)\.format\(new Date\(\)\); if \(lk && ymd > lk\.dataset\.until\) lk\.remove\(\)/);
  const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Denver" }).format(d);
  assert.equal(ymd(new Date("2027-01-01T06:30:00Z")), "2026-12-31", "Dec 31 in Colorado still shows it");
  assert.ok(ymd(new Date("2027-01-01T07:30:00Z")) > "2026-12-31", "Jan 1 in Colorado takes it off");
});

test("company plans: Team at $12 a person a month ($10 paid yearly) and Enterprise", () => {
  const co = home.slice(home.indexOf('data-testid="pricing-companies"'), home.indexOf("All Access is for normal"));
  assert.match(co, /<h3>Team<\/h3><div class="bill"[^]*?<div class="price" id="teamPrice">\$12 <span>\/ person \/ month<\/span><\/div>/);
  assert.match(co, /\$10 a person a month<\/strong> paid yearly\. For teams of 3 to 50\./);
  assert.match(co, /<h3>Enterprise<\/h3><div class="price">Custom<\/div>/);
  assert.match(co, /<a class="btn ghost" href="\/teams\/">Start a Team plan<\/a>/, "Team opens the checkout");
  assert.match(co, /href="mailto:support@arisetodo\.com\?subject=Arise%20To%20Do%20Enterprise">Talk to us<\/a>/);
});

// Dec 23, 2026, the owner: the "One download." band is deleted; the tour's last step says the same.
test("the One download band is gone from the homepage", () => {
  assert.ok(!home.includes('id="download"') && !home.includes('class="plats"'));
  assert.match(home, /<b>One download\. Every device\.<\/b>/, "the tour still ends on it");
});

test("the hero's New pill names every Apple device (option 1, Dec 13, 2026)", () => {
  assert.match(home, /New<\/b><span class="np-long">Now on iPhone, iPad, Mac, Apple Watch, Apple TV, Vision Pro and HomeView<\/span><span class="np-short">Now on Vision Pro &amp; HomeView<\/span>/);
  assert.match(css, /@media\(max-width:600px\)\{\.np-long\{display:none\}\.np-short\{display:inline\}\}/);
});

// Dec 22, 2026, the owner: "make this thinner" (the reading-gift strip) and "make the plugin switch slideshow quicker".
test("the reading-gift strip is thin, and the plugin slideshow moves every 3 seconds", () => {
  assert.match(css, /\.ann\{background:var\(--alt\);border-bottom:1px solid var\(--line\);font-size:13px;line-height:1\.3/);
  assert.match(css, /\.ann \.w\{[^}]*padding-block:7px/);
  assert.doesNotMatch(css, /(^|\})details\{|(^|\})summary\{/, "the FAQ's big rows stay in the FAQ, out of the strip");
  assert.match(home, /pick\(\(cur \+ 1\) % spots\.length\); tick\(\); \}, 3000\)/);
  assert.match(css, /animation:fill 3s linear forwards/, "the progress line keeps time with it");
});

// Dec 22, 2026, the owner: "the phone looks faked and stretched and morphed". Each phone screen is a whole iPhone screen
// (the status bar beside the Dynamic Island, the tab bar where the app puts it), shot with a long lens.
test("the phone renders are whole iPhone screens, tall and narrow like a real iPhone", () => {
  for (const n of ["i-ph-workouts", "i-ph-docs", "a-ph-food-l"]) {
    const m = home.match(new RegExp(`src="/home-v2/r/${n}\\.webp" width="(\\d+)" height="(\\d+)"`));
    assert.ok(m, n);
    assert.ok(+m![2] / +m![1] > 1.6 && +m![2] / +m![1] < 1.9, `${n} keeps the phone's shape`);
  }
});

// Dec 23, 2026, the owner: "make this section always move- it stops moving when a cursor is on it".
test("the 600+ plugins row of phones keeps scrolling with the cursor on it", () => {
  assert.match(css, /\.gtrack\{[^}]*animation:mq /);
  assert.doesNotMatch(css, /\.gal:hover \.gtrack\{animation-play-state:paused\}/);
  assert.doesNotMatch(css, /:hover[^{]*\{animation-play-state:paused\}/, "nothing on the page stops under the cursor, the job names included");
});

// Dec 23, 2026, the owner picked prototype 4 ("Parallax") of five: the new MacBook render (a long lens from a little
// above, with the macOS menu bar on its screen), the job names visible behind the whole stage, big and small columns
// that drift with the cursor, and the header as a floating bar.
test("prototype 4: the realistic MacBook, a visible job-name wall that drifts with the cursor, a floating header", () => {
  assert.doesNotMatch(home, /home-v2\/r\/mac-[a-z-]+\.webp/, "no old laptop render left");
  for (const m of home.matchAll(/src="\/home-v2\/r\/mac2-[a-z-]+\.webp" width="(\d+)" height="(\d+)"/g)) assert.deepEqual([m[1], m[2]], ["1714", "1302"]);
  assert.match(home, /<style id="home-parallax">/);
  assert.match(css, /\.combo \.stick>\.wall\{-webkit-mask-image:linear-gradient\(#000 0,rgba\(0,0,0,\.72\) 22%/, "the words show behind the whole stage");
  assert.match(css, /\.trk span\{color:#e2e2e9!important\}/, "darker than before (#f1f1f4), so they're noticeable");
  assert.match(css, /\.col:nth-child\(odd\) \.trk span\{font-size:clamp\(40px,5vw,86px\)!important\}/);
  assert.match(css, /\.combo \.stick>\.copy::before\{[^}]*radial-gradient/, "a soft fade keeps the headline readable");
  assert.match(home, /addEventListener\('pointermove',function\(e\)\{var x=e\.clientX\/innerWidth-\.5/, "the columns drift with the cursor");
  assert.match(css, /\.top\{top:10px!important;margin:10px auto 0;width:min\(1240px,calc\(100% - 24px\)\);[^}]*border-radius:999px/);
});

// Dec 24, 2026, the owner: smaller, refined buttons; "$1,319 a year" beside the monthly cost, with Todo Super App's own
// price by Start free; the laptop grows as the words slide away; a stage where no device covers another's name; and
// questions for everyone, not teachers first.
test("Dec 24 homepage: refined buttons, the savings bar, the hand-off to the whole stage, and questions for everyone", () => {
  assert.match(css, /\.copy \.ctas \.btn\{min-height:40px!important;/);
  assert.match(css, /\.copy \.ctas \.store\{min-height:40px!important;/);
  assert.match(home, /<div class="row"><span class="lab">Your apps cost you<\/span>[\s\S]*?<div class="row keep"><span class="lab">You save, with All Access<\/span><span class="big"><span id="keep">\$1,319<\/span><small> a year<\/small><\/span><\/div>\s*<div class="row wa"><span class="lab">Todo Super App<\/span><span class="big">\$10<small>\/mo for every plugin<\/small><\/span><span class="lab sub">or free, with 3 plugins<\/span><\/div>/);
  assert.match(home, /X0 = cp \? \(cp\.offsetLeft \+ cp\.offsetWidth \+ 40\) \* \(1 - Math\.max\(0, Math\.min\(1, window\.__hf \|\| 0\)\)\) : 0;/, "the stage takes the whole width as the words go");
  assert.match(home, /c\.style\.opacity=\(1-e\)\.toFixed\(3\)/);
  assert.match(css, /#world \.dMac\{left:420px!important;top:150px!important;width:760px!important\}/);
  assert.match(css, /#world \.tg\{bottom:-34px;padding:3px 11px;border-radius:999px;/);
  const faq = home.slice(home.indexOf('id="faq"'), home.indexOf('<div class="guides"', home.indexOf('id="faq"')));
  assert.match(faq, /<h2[^>]*>Questions, answered\.<\/h2>/);
  const qs = [...faq.matchAll(/<summary>(.*?)<i/g)].map((m) => m[1]);
  assert.deepEqual(qs, ["Is Todo Super App free?", "Is it in the App Store?", "Does it sync across my devices?", "Can I use split screen on a regular iPhone?", "Is the iPhone Duo version still here?", "Can my team, school or family use it together?", "Is Arise Reader free for students?"]);
  const ld = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
  const fp = (ld["@graph"] || [ld]).find((g: any) => g["@type"] === "FAQPage");
  assert.deepEqual(fp.mainEntity.map((q: any) => q.name), qs, "what search engines read matches the page");
});
