import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS } from "../shared/plans.ts";
import { readFileSync } from "node:fs";

test("Todo Super App WorkHub: $2,000 a school, $10,000 a district", () => {
  assert.equal(PLANS.hub.schoolYearlyCents, 200000);
  assert.equal(PLANS.hub.districtYearlyCents, 1000000);
  assert.equal(PLANS.hub.districtStudentCap, 8000);
});

test("the district price is shown on the billing and hub pages", () => {
  for (const f of ["client/src/pages/Billing.tsx", "client/src/pages/TeacherHub.tsx"]) {
    assert.match(readFileSync(f, "utf8"), /H\.districtYearlyCents/);
  }
});

test("the To Do website's Pricing section shows the school and district prices", () => {
  const home = readFileSync("client/public/educator.html", "utf8");
  const pricing = home.slice(home.indexOf('id="pricing"'), home.indexOf('id="faq"'));
  assert.match(pricing, /\$2,000 <span>\/ year/);
  assert.match(pricing, /\$10,000 <span>\/ year/);
});

// Dec 22, 2026: the owner replaced the dark homepage with the white one, in Inter and Inter Tight.
test("arisetodo.com: the white homepage in Inter, with the previous look kept for the other pages", () => {
  const home = readFileSync("client/public/educator.html", "utf8");
  assert.match(home, /family=Inter:wght@400;500;600;700;800&family=Inter\+Tight:wght@600;700;800/);
  assert.doesNotMatch(home, /<style id="(reader-theme|marquee-night|marquee-polish)">|Plus\+Jakarta\+Sans|Poppins|Manrope/, "none of the dark page's stylesheets or fonts");
  assert.match(readFileSync("script/industry-home.html", "utf8"), /--purple:#5b53df/, "the previous look, kept for the /for/ pages");
});
