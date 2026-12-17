// arisetodo.com's dark homepage: the fixes from Dec 7, 2026 stay fixed.
// Run with: npx tsx --test tests/home-polish.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
const duo = readFileSync(new URL("../client/public/duo-preview.html", import.meta.url), "utf8");
const polish = home.slice(home.indexOf('<style id="marquee-polish">'), home.indexOf("</style>", home.indexOf('<style id="marquee-polish">')));

test("the App Store button doesn't share a class with the big scroll-scene words", () => {
  assert.ok(!home.includes('class="appbtn mn-big"'), ".mn-big is the 160px heading; the button lost its layout");
  assert.match(home, /class="appbtn mn-appbig"/);
});

test("the polish stylesheet comes last and fixes the broken parts", () => {
  assert.ok(polish.length > 0, "the marquee-polish stylesheet is on the page");
  assert.ok(home.indexOf('<style id="marquee-polish">') > home.indexOf('<style id="marquee-night">'), "after the dark look, so it wins");
  assert.ok(!polish.includes(".life-tab"), "the One place section came off the homepage (Dec 8, 2026), and its fix with it");
  assert.match(polish, /html \.appbar\{background:#0b0b0d;/, "the App Store bar is part of the dark page, not an orange strip");
  assert.match(polish, /html \.appbar u\{color:#fbbf24/, "its link is amber");
  assert.match(polish, /\.mn-huge\{font-size:clamp\(46px,13vw,140px\)/, "ONE DOWNLOAD. fits on a phone");
  assert.match(polish, /li:has\(\.perk-detail\)\{display:grid/, "each All Access perk sits over its detail");
});

test("the older sections use the dark look's amber, not the old purple", () => {
  const styles = [...home.matchAll(/<style(?: id="([^"]*)")?>([\s\S]*?)<\/style>/g)].map((m) => m[2]).join("");
  for (const c of ["#635ce1", "#5b53df", "#7966f0"]) assert.ok(!styles.toLowerCase().includes(c), c);
  assert.match(home, /style="--wu-accent:#f59e0b"/);
});

test("the motion stays as the owner wants it (Dec 7, 2026): hero words every second, always running, full-length scroll sequence", () => {
  assert.match(home, /setInterval\(function\(\)\{i\+\+;spinBig\(\)\},1000\);/, "the big word every second");
  assert.match(home, /setTimeout\(function\(\)\{setInterval\(spinJob,450\)\},200\);/, "the job word much faster than the big word");
  assert.match(home, /spinJob=Reel\(document\.querySelector\('\.mn-slot-sm'\),340\)/);
  assert.ok(!home.includes("document.hidden)return;"), "the hero words don't pause");
  assert.ok(!/\.mn-kin\{height/.test(polish), "the scroll sequence keeps its length");
  assert.ok(!polish.includes("prefers-reduced-motion"), "no motion is turned off");
  assert.ok(!/\.mn-(hero|ring-wrap|jobs|flash|btn)\b/.test(polish), "the hero is left exactly as the owner made it");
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

test("the homepage header has no app icon, just the name (Dec 7, 2026)", () => {
  const header = home.slice(home.indexOf('<header class="site-header">'), home.indexOf("</header>"));
  assert.ok(!header.includes("logo-symbol"), "no icon in the header");
  assert.match(header, /<a class="logo" href="#top" aria-label="Arise To Do Super App home">/);
  assert.ok(!home.includes('<img class="logo-symbol"'), "no icon in the footer either");
});

test("arisetodo.com's sign-in page is in the homepage's dark look; Arise Reader's keeps its own", () => {
  const signIn = readFileSync(new URL("../client/src/pages/SignIn.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../client/src/signin-night.css", import.meta.url), "utf8");
  assert.match(signIn, /import "\.\.\/signin-night\.css";/);
  assert.match(signIn, /\$\{onTodo \? " signin-night" : ""\}/, "only on arisetodo.com");
  assert.match(signIn, /data-testid="todo-signin-name"/, "the plain Arise To Do name, no icon, on arisetodo.com");
  assert.match(signIn, /<ForgotSignIn dark=\{onTodo\} \/>/);
  assert.match(css, /\.signin-night \{ background: #0b0b0d/);
  assert.match(css, /\[class~="bg-\[#5b53df\]"\] \{ background: #f59e0b/, "the purple buttons are amber");
});

test("the hero words roll like slot-machine reels, and every other changing word rolls into place (Dec 7, 2026)", () => {
  assert.match(home, /<span class="mn-rot mn-flash mn-slot" aria-hidden="true"><span class="mn-reel">/);
  assert.match(home, /<span class="mn-rot mn-jobs mn-slot-sm" aria-hidden="true"><span class="mn-reel">/);
  // each reel ends with its first word again, so the loop never jumps
  assert.match(home, /everything\.<\/span><span class="mn-w" style="color:#22c55e">meals\.<\/span><\/span><\/span>/);
  assert.match(home, /everyone\.<\/span><span class="mn-w">nurses\.<\/span><\/span><\/span>/);
  assert.match(home, /<filter id="mnSlotBlur"/, "blurred while the reel spins");
  assert.match(home, /\.mn-slot \.mn-reel\.spin,\.mn-slot-sm \.mn-reel\.spin\{animation:mnReelBlur/, "the blur fades in and out as the reel spins");
  assert.match(home, /\.mn-scn\.on \.mn-big,\.mn-scn\.on \.mn-big2\{animation:mnRoll/, "the scroll sequence's words roll in");
  assert.match(home, /roll\(document\.getElementById\('mnName'\),j\.n\)/, "the job picker's name rolls in");
  assert.match(home, /roll\(document\.getElementById\('mnNow'\),'\$'\+t\)/, "the savings numbers roll in");
});

test("header prototype 1, the owner's pick (Dec 8, 2026): App Store pill in the hero, menu in one rounded box", () => {
  const css = home.slice(home.indexOf('<style id="header-pill">'), home.indexOf("</style>", home.indexOf('<style id="header-pill">')));
  assert.ok(css.length > 0);
  assert.match(home, /<div class="mn-copy"><a class="mn-newpill" data-app-link href="https:\/\/apps\.apple\.com\/[^"]+" target="_blank" rel="noopener" hidden>/);
  // Its words name every Apple device now (option 1, Dec 13, 2026).
  assert.match(home, /<span class="np-tag">.*New<\/span><span class="np-long">Now on iPhone, iPad, Mac, Apple Watch, Apple TV, Vision Pro and HomeView/);
  assert.match(home, /<i class="logo-dot" aria-hidden="true"><\/i><\/a>/);
  assert.match(css, /@media\(min-width:701px\)\{html \.appbar:not\(\.in-nav\)\{display:none!important\}\}/, "phones keep the App Store link in their header row");
  assert.match(css, /\.nav-links\{gap:2px;padding:5px;margin:0 auto;border:1px solid #1f1f24;border-radius:999px;background:#111114\}/);
  assert.match(css, /\.nav-auth \.button-primary\{[^}]*background:#f5f5f7!important;color:#0b0b0d!important/, "Get started is a white pill");
});

test("hero prototype 10, the owner's pick (Dec 8, 2026): background words in the app colors, brighter, in Poppins", () => {
  const css = home.slice(home.indexOf('<style id="hero-colored">'), home.indexOf("</style>", home.indexOf('<style id="hero-colored">')));
  assert.ok(css.length > 0);
  assert.match(home, /family=Poppins:wght@500;600;700;800;900/);
  assert.match(css, /\.mn-hero\{font-family:Poppins,/);
  for (const c of ["34,197,94", "249,115,22", "59,130,246", "239,83,80", "168,85,247"]) assert.ok(css.includes(`rgba(${c},`), c);
  assert.ok(home.indexOf('<style id="hero-colored">') > home.indexOf('<style id="marquee-night">'), "after the dark look, so it wins");
});

test("every animation runs for everyone, Reduce Motion on or off (Dec 8, 2026: the owner's Mac showed nothing moving)", () => {
  assert.ok(!home.includes("prefers-reduced-motion"), "nothing on the homepage switches motion off");
  assert.match(home, /\.mn-vm\{animation:mnvm linear infinite;will-change:transform/);
});

test("the job word sits on the same line as \"One app for\" (Dec 8, 2026)", () => {
  assert.match(home, /\.mn-for\{line-height:1\.12\}/, "the line is the reel's height, so both sit on one baseline");
});

test("the background words run up behind the menu bar, and each fits its column on even rows (Dec 8, 2026)", () => {
  assert.match(home, /@media\(min-width:701px\)\{\n \.mn-hero\{margin-top:-85px\}/, "the hero starts under the menu bar");
  assert.match(home, /html \.site-header\{background:rgba\(11,11,13,\.5\);backdrop-filter:blur\(5px\)/, "which lets the words show through");
  assert.match(home, /function fitWall\(\)\{/);
  assert.match(home, /if\(w>W\)sp\.style\.fontSize=/, "a long word is scaled to its column");
});

test("\"or sign in on the web\" has room above the phones (Dec 8, 2026)", () => {
  assert.match(home, /\.mn-ring-wrap\{margin-top:100px\}/);
});

test("Stop paying for eight apps comes right after the top of the page, and says what the other apps cost (Dec 8, 2026)", () => {
  const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
  const at = (id: string) => home.indexOf(`id="${id}"`);
  assert.ok(at("hero") < at("savings") && at("savings") < at("plugins"));
  assert.match(home, /<small>Your apps cost you<\/small><strong><span id="mnNow">/);
  assert.ok(!home.includes("You pay now"));
});

test("the reading-gift banner and the 'actually get done' list are on the homepage, in its dark-and-amber look", () => {
  // The owner (Dec 12, 2026): "i literally said banner so a strip on the top of the site". The gift is a thin strip
  // above the site header; the list (prototype 7) comes right after Stop paying for 26 apps.
  const strip = home.indexOf('id="reading-gift"'), header = home.indexOf('<header class="site-header">'), hero = home.indexOf('id="hero"'), savings = home.indexOf('id="savings"');
  const done = home.indexOf('id="get-done"'), plugins = home.indexOf('id="plugins"');
  assert.ok(strip > 0 && strip < header && header < hero && hero < savings && savings < done && done < plugins, "in that order");
  assert.match(home, /<aside class="af-strip" id="reading-gift"/);
  assert.ok(!home.includes("af-give"), "no big gift section any more");
  assert.match(home, /We gave 555 kids <b>\$4,800\+<\/b> of free reading tools\.<span class="af-strip-later"> Now let us organize your life\.<\/span>/);
  assert.match(home, /<span class="af-strip-short">555 kids got <b>\$4,800\+<\/b> in free reading tools<\/span>/, "one line on a phone (Dec 13, 2026)");
  assert.match(home, /555 students at \$8\.75 each/, "the $4,800+ says how it's worked out");
  assert.match(home, /With every Arise All Access plan, we keep offering this reading program to students everywhere, worldwide\./);
  assert.match(home, /<strong>84%<\/strong><h3>of tasks in Arise To Do Super App get checked off\.<\/h3>/);
  assert.equal((home.match(/class="af-done"/g) || []).length, 4, "4 of 5 done");
  const bands = home.slice(home.indexOf('<style id="arise-family-bands">'), home.indexOf("</style>", home.indexOf('<style id="arise-family-bands">')));
  assert.ok(bands.includes("#f59e0b") && bands.includes("#121215"), "the page's amber and dark cards");
  for (const c of ["#5b4be0", "#eeebff", "#17162b"]) assert.ok(!bands.toLowerCase().includes(c), `no prototype purple ${c}`);
  assert.match(bands, /@media \(max-width:860px\)/, "stacks on a phone");
});

test("the big headlines have room between letters and words (Dec 12, 2026)", () => {
  assert.match(polish, /\.mn-h2,\.mn-huge\{letter-spacing:-\.02em;word-spacing:\.06em;line-height:\.95\}/, "STOP PAYING, THINGS ON AN ARISE LIST, ONE DOWNLOAD.");
});

// The owner (Dec 12, 2026): "add exclusive Forever locked in pricing for users that sign up in 2026 only- show it on
// the pricing card" (only people who subscribe in 2026), and "build pricing plans for companies".
test("All Access shows the 2026-only forever locked-in price, and it hides itself after 2026", () => {
  assert.match(home, /<div class="price-lock" data-testid="price-lock" data-until="2026-12-31"><span class="price-lock-tag">2026 only · Exclusive<\/span><strong>Forever locked-in price<\/strong>/);
  assert.match(home, /Subscribe to All Access in 2026 and your \$10 a month never goes up, for as long as you stay subscribed\./);
  assert.match(home, /timeZone:'America\/Denver'\}\)\.format\(new Date\(\)\);if\(lk&&ymd>lk\.dataset\.until\)lk\.remove\(\)/);
  assert.ok("2026-12-31" < "2027-01-01" && !("2026-12-31" > "2026-12-31"), "Dec 31 still shows it");
});

test("company plans: Team at $12 a person a month ($10 paid yearly) and Enterprise", () => {
  const co = home.slice(home.indexOf('data-testid="pricing-companies"'), home.indexOf('All Access is for normal'));
  assert.match(co, /<h3>Team<\/h3>\s*<div class="price">\$12 <span>\/ person \/ month<\/span><\/div>/);
  assert.match(co, /\$10 a person a month<\/strong> paid yearly\. For teams of 3 to 50\./);
  assert.match(co, /<h3>Enterprise<\/h3>\s*<div class="price">Custom<\/div>/);
  assert.match(co, /<a class="button button-primary" href="\/teams\/">Start a Team plan<\/a>/, "Team opens the checkout");
});

test("the App Store band lists every Apple device, with HomeView coming soon (Dec 13, 2026)", () => {
  const html = readFileSync("client/public/educator.html", "utf8");
  assert.match(html, /free on the App Store for iPhone, iPad, Mac, Apple Watch and Apple TV, and on the web at arisetodo\.com\./);
  assert.match(html, /<ul class="mn-platforms" aria-label="Where Arise To Do Super App runs"><li>iPhone<\/li><li>iPad<\/li><li>Mac<\/li><li>Apple Watch<\/li><li>Apple TV<\/li><li>Web<\/li><li class="soon">HomeView <em>Coming soon<\/em><\/li><\/ul>/);
  assert.match(polish, /\.mn-platforms\{display:flex;flex-wrap:wrap/);
});

test("the hero's New pill names every Apple device (option 1, Dec 13, 2026)", () => {
  const html = readFileSync("client/public/educator.html", "utf8");
  assert.match(html, /New<\/span><span class="np-long">Now on iPhone, iPad, Mac, Apple Watch, Apple TV, Vision Pro and HomeView<\/span><span class="np-short">Now on Vision Pro &amp; HomeView<\/span>/ /* Vision Pro and HomeView added Dec 13, 2026 */);
  assert.match(polish, /@media \(max-width:600px\)\{\.np-long\{display:none\}\.np-short\{display:inline\}\.mn-newpill\{white-space:nowrap/);
  assert.ok(!html.includes("mn-avail"), "option 2's row is gone");
});
