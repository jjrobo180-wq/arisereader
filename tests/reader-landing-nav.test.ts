import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Reader landing header: four links and More, so the sign-in buttons never run off the right edge", () => {
  const s = readFileSync("client/public/reader-landing.html", "utf8");
  const nav = s.slice(s.indexOf('<nav class="nav" id="nav"'), s.indexOf("</nav>", s.indexOf('<nav class="nav" id="nav"')));
  const top = nav.slice(0, nav.indexOf('<div class="more" id="more"'));
  const more = nav.slice(nav.indexOf('class="moremenu"'));
  assert.ok(top.length > 0 && more.length > 0, "the header nav and its More menu are there");
  assert.equal((top.match(/<a /g) || []).length, 4, "four links before More");
  assert.doesNotMatch(top, /href="#games"/);
  assert.doesNotMatch(top, /data-app-link/);
  assert.match(more, /data-app-link[\s\S]*Get the iPhone app/);
  assert.match(more, /href="#games">Games/);
});
