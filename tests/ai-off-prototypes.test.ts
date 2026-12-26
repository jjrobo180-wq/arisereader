// Ten prototypes for the AI off switch (the owner, Dec 14, 2026): serious, clever, funny and slick, minimal, each
// naming Todo Super App, the super app, 500+ plugins, starting free, the link and the App Store. arisetodo.com/ai-off/.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("ten one-screen prototypes and a page to pick one, kept out of search", () => {
  const pick = readFileSync("client/public/ai-off/index.html", "utf8");
  assert.match(pick, /noindex/);
  for (let i = 1; i <= 10; i++) {
    const p = readFileSync(`client/public/ai-off/${i}/index.html`, "utf8");
    assert.match(pick, new RegExp(`href="/ai-off/${i}/"`));
    assert.match(p, /<meta name="robots" content="noindex">/, `${i}`);
    assert.match(p, /Todo Super App/, `${i}`);
    assert.match(p, /<b>The super app\.<\/b> 650\+ plugins\. Starts free\./, `${i}`);
    assert.match(p, /Tap the link, or get it on the App Store\./, `${i}`);
    assert.match(p, /href="https:\/\/apps\.apple\.com\/us\/app\/arise-to-do-super-app\/id6828284417"/, `${i}`);
    assert.match(p, /href="\/app#\/signin\?create">Start free</, `${i}`);
  }
});
