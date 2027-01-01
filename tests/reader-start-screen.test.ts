// Arise Reader's start screen, the Bookshelf (the owner, Dec 31, 2026): the same picture as the iPhone app's launch
// screen and as the page the app shows until the Library is ready, and only in the Reader iPhone app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readerBootOnlyInReader } from "../script/readerBoot";

const html = readFileSync("client/index.html", "utf8");
const strip = (app: string) => (readerBootOnlyInReader(app).transformIndexHtml as (h: string) => string)(html);

test("the start screen is in the page, between its two markers", () => {
  const part = html.split("<!-- reader-boot:start -->")[1]?.split("<!-- reader-boot:end -->")[0] || "";
  assert.ok(part.includes('id="reader-boot"'));
  assert.ok(part.includes("Earn points."));
  assert.ok(part.includes("Your library is loading"));
  assert.ok(part.includes("A.R.I.S.E."));
  // It fills in #root only while it is empty, so React's first screen replaces it.
  assert.ok(part.includes('!document.getElementById("root").firstChild'));
});

test("only the Reader iPhone app keeps it: the website and the To Do app leave it out", () => {
  assert.ok(strip("reader").includes('id="reader-boot"'));
  for (const app of ["", "todo"]) {
    const out = strip(app);
    assert.ok(!out.includes("reader-boot"), `build "${app}" still has the Reader start screen`);
    assert.ok(out.includes('<div id="root"></div>'));
    assert.ok(out.includes('src="/src/main.tsx"'));
  }
});

test("the launch screen picture is the Bookshelf, and the build puts it in place of Capacitor's logo", () => {
  const png = readFileSync("reader/ios-app/splash/splash-2732x2732.png");
  assert.equal(png.readUInt32BE(16), 2732);
  assert.equal(png.readUInt32BE(20), 2732);
  const wf = readFileSync(".github/workflows/arisereader-ios.yml", "utf8");
  assert.ok(wf.includes("cp splash/splash-2732x2732.png \"$SPLASH/splash-2732x2732.png\""));
  assert.ok(wf.indexOf("npx cap add ios") < wf.indexOf("Splash.imageset"));
});
