// The website's "Bank connections powered by Plaid" badge: plain text and our own lock icon. We have no
// permission to use Plaid's logo, and we aren't a Plaid partner, so the badge says only what's true.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("the Plaid badge is plain text, says what's true, and names the trademark", () => {
  const page = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
  // The badge sits in the top bar, beside "Sign in"; the fine print stays in the footer.
  const nav = page.search(/<div class="[^"]*\bnav-auth\b[^"]*">/);
  const start = page.search(/<div class="[^"]*\bfooter-trust\b[^"]*">/);
  const badge = page.slice(nav, page.indexOf("</div>", nav)) + page.slice(start, page.indexOf("</footer>", start));
  assert.ok(nav > 0 && start > 0, "the badge is in the top bar, the fine print in the footer");
  assert.match(badge, /Bank connections powered by <b>Plaid<\/b>/);
  assert.match(badge, /Plaid is a trademark of Plaid Inc\.; Arise is not affiliated with or endorsed by Plaid\./);
  assert.doesNotMatch(badge, /<img|plaid\.com|partner|certified|approved|endorsed by Plaid\b(?!\.)/i, "no Plaid logo, link or claimed relationship");
});

// The owner (Dec 29, 2026): the header's words "should be on 1 line not two" (Plugin Store, Open my hub, the Plaid line).
test("arisetodo.com header: every item stays on one line", () => {
  const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
  assert.match(home, /\.nav-links>a,\.nav-auth>\*,\.nav-auth \.gift span,\.nav-auth small\{white-space:nowrap\}/);
});
