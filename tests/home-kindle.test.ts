// The arisetodo.com home page tells people about the Kindle pages (the owner, Dec 31, 2026: "have an old kindle laying
// around"): how to open them, sign in with a phone code, and keep the fridge screen up (server/kindle.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../client/public/educator.html", import.meta.url), "utf8");
const kindle = readFileSync(new URL("../server/kindle.ts", import.meta.url), "utf8");

test("the home page has the Kindle section, starting with the old Kindle", () => {
  const at = home.indexOf('<section class="band" id="kindle"');
  assert.ok(at > 0 && at < home.indexOf('id="plugins"'), "between Get done and the plugins");
  const sec = home.slice(at, home.indexOf("</section>", at));
  assert.match(sec, /Have an old Kindle lying around\?/);
  // The three steps match how the Kindle pages work.
  assert.match(sec, /go to <b>arisetodo\.com<\/b>/);
  assert.match(sec, /<b>arisetodo\.com\/tv<\/b>/);
  assert.ok(kindle.includes("go to <b>arisetodo.com/tv</b>"), "the Kindle's own code page says the same");
  assert.match(sec, /Tap Fridge screen/);
  assert.match(sec, /every 10 minutes/);
  assert.ok(kindle.includes("every 10 minutes"));
  // Whose name it is.
  assert.match(sec, /Kindle is a trademark of Amazon\.com, Inc\. or its affiliates/);
});

// The Kindle joins the device tour on the home page (Dec 31, 2026), styled and animated like the others.
import { test as t2 } from "node:test";
import assert2 from "node:assert/strict";
import { readFileSync as rf2 } from "node:fs";
t2("the home page tour shows a Kindle beside the other devices", () => {
  const h = rf2("client/public/educator.html", "utf8");
  assert2.match(h, /<div class="dv dKin" id="dKin"[^>]*>[\s\S]*?<span class="tg">Kindle<\/span><\/div>/);
  assert2.match(h, /kin = D\('dKin'\)/);
  assert2.match(h, /ent\(kin,/);
  assert2.match(h, /\[\.87,'kin',\.8\]/);
  assert2.match(h, /const all = \[[^\]]*kin\]/);
  assert2.match(h, /<small>Kindle<\/small>/);
});

// Jan 1, 2027: the Kindle is a picture of the real fridge screen, the tour goes from the iPhone straight to the iPad,
// and on touch screens each device is a stop the page rests on, so one flick no longer races through several.
t2("the tour has no zoom-out between the iPhone and the iPad, and stops on each device on touch screens", () => {
  const h = rf2("client/public/educator.html", "utf8");
  assert2.match(h, /<div class="dv dKin" id="dKin"><img src="\/home-v2\/r\/kindle\.webp"/);
  const shots = /const SHOTS = (\[.*?\]);/.exec(h)![1];
  const keys = [...shots.matchAll(/'(\w+)'/g)].map((m) => m[1]);
  assert2.equal(keys.indexOf("all", 2), keys.length - 2, "the whole lineup only at the end");
  assert2.ok(keys.join(",").includes("phA,phA,ipad"));
  assert2.match(h, /html\.tour-snap\{scroll-snap-type:y proximity\}/);
  assert2.match(h, /scroll-snap-stop:always/);
  assert2.match(h, /const HOLDS = \[/);
  assert2.doesNotMatch(h, /Every plugin, everywhere you are/);
});
