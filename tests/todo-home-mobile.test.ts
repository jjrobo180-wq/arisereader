import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");

// Dec 8, 2026: phones get the desktop page itself, not a separate phone layout. The white page (Dec 22, 2026) keeps
// that: every section shows on a phone, and the narrow-screen rules only fold things up.
test("phones get the desktop page itself, not a separate phone layout", () => {
  assert.doesNotMatch(home, /<!--tl-start-->|<div class="tl"|id="tiles-mobile"|id="tiles-mobile-js"/, "the old Tiles layout is gone");
  const css = [...home.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("");
  for (const sel of [".hero", ".story", "#savings", "#app-showcase", "#creators", "#pricing", "#faq", "#founder", ".cta"]) {
    assert.ok(!new RegExp(`(^|[{},])\\s*${sel.replace(/[.#]/, "\\$&")}\\s*\\{display:none`).test(css), `${sel} is not hidden on phones`);
  }
  for (const id of ['id="hero"', 'id="plugins"', 'id="savings"', 'id="app-showcase"', 'id="creators"', 'id="pricing"', 'id="faq"']) assert.ok(home.includes(id), id);
  // On a phone the job-word wall only shows above and below the hero words, so they stay readable.
  assert.match(css, /@media\(max-width:700px\)\{\.wall\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\);-webkit-mask-image:linear-gradient\(#000,transparent 17%,transparent 88%,#000\)/);
});

// The phone header: the logo, Get started and a menu button a full finger wide, which opens every link.
test("the phone header has a menu that opens every link", () => {
  assert.match(home, /<button class="mtog" id="mtog" type="button" aria-label="Menu" aria-expanded="false" aria-controls="navLinks">/);
  assert.match(home, /\.mtog\{display:none;width:44px;height:44px/);
  assert.match(home, /\.links\.show\{display:flex\}/);
  const nav = home.slice(home.indexOf('id="navLinks"'), home.indexOf("</nav>", home.indexOf('id="navLinks"')));
  for (const a of ['href="/plugin-store/"', 'href="/about/"', 'href="#pricing"', 'href="/app#/signin"', 'href="/app#/signin?create"']) assert.ok(nav.includes(a), a);
  assert.match(home, /\$\('mtog'\)\.setAttribute\('aria-expanded', o \? 'true' : 'false'\)/);
});

test("no Plugins link in the header: the Plugin Store link is the way to the plugins (Dec 29, 2026)", () => {
  const html = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
  const nav = html.slice(html.indexOf('id="navLinks"'), html.indexOf("</nav>", html.indexOf('id="navLinks"')));
  assert.ok(!nav.includes('href="#plugins"'));
  assert.ok(nav.includes('href="/plugin-store/">Plugin Store'));
});
