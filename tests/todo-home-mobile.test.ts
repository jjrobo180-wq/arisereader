import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");

// Dec 8, 2026: the owner picked "1 · Desktop, on a phone" from ten phone versions. Phones get the desktop page itself,
// in the same look (the job-word wall, the spinning app word, the app chapters, Pick your job, Stop paying, pricing),
// not a separate phone-only layout. The desktop sections already fit narrow screens.
test("phones get the desktop page itself, not a separate phone layout", () => {
  assert.doesNotMatch(home, /<!--tl-start-->|<div class="tl"|id="tiles-mobile"|id="tiles-mobile-js"/, "the old Tiles layout is gone");
  const css = home.slice(home.indexOf('<style id="phone-desktop">'), home.indexOf("</style>", home.indexOf('<style id="phone-desktop">')));
  assert.ok(css.length > 0, "the phone styles are there");
  for (const sel of [".mn-hero", ".mn-kin", "#savings", "#app-showcase", "#creators", "#pricing", "#faq", "#founder", ".bottom-cta"]) {
    assert.ok(!new RegExp(`${sel.replace(".", "\\.")}[^{}]*\\{display:none`).test(css), `${sel} is not hidden on phones`);
  }
  for (const id of ['id="hero"', 'id="plugins"', 'id="savings"', 'id="app-showcase"', 'id="creators"', 'id="pricing"', 'id="faq"']) assert.ok(home.includes(id), id);
  assert.match(css, /\.mn-copy::before\{[^}]*radial-gradient/, "a soft dark spot behind the hero words keeps them readable");
  assert.match(css, /\.mn-kin \.wg-type\{font-size:12px!important\}/, "the Docs line fits the card on a phone");
  assert.match(home, /<script id="phone-header-js">[\s\S]*?nav\.insertBefore\(bar,tog\)/, "the App Store bar still sits in the header row on phones");
  assert.match(home, /class="appbar" data-app-link/);
});

// Dec 8, 2026: the owner picked "1 · Hairline (44px)" for the phone header: the logo, "Get the app" as plain text and a
// bare menu icon, no boxes, see-through once the page scrolls. Desktop keeps its header.
test("the phone header is a 44px hairline that turns see-through when you scroll", () => {
  const css = home.slice(home.indexOf('<style id="phone-desktop">'), home.indexOf("</style>", home.indexOf('<style id="phone-desktop">')));
  const phone = css.slice(css.lastIndexOf("@media (max-width:700px){"));
  assert.match(phone, /html \.site-header \.nav-inner\{[^}]*height:44px/);
  assert.match(phone, /html \.site-header\.is-scrolled\{[^}]*backdrop-filter:blur/);
  assert.match(phone, /html \.nav-inner \.appbar\.in-nav\{[^}]*background:transparent[^}]*color:#f59e0b/, "Get the app is plain orange text");
  assert.match(phone, /html \.site-header \.menu-toggle\{[^}]*width:44px;height:44px[^}]*border:0[^}]*background:transparent/, "the menu is a bare icon, a full finger wide");
  assert.match(phone, /html \.nav-links\{top:44px\}/, "the menu opens right under the thinner bar");
  assert.match(home, /<span class="apshort">Get the app<\/span><\/a>/);
  assert.match(home, /hd\.classList\.toggle\('is-scrolled',window\.scrollY>8\)/);
});
