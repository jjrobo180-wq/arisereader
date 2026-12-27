import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const html = readFileSync("client/public/eyegaze/index.html", "utf8");

test("the Arise AAC page (/eyegaze/) is in the Reader homepage's light look", () => {
  assert.match(html, /:root\{--bg:#fbfbfe;/, "a light page, not a dark one");
  assert.match(html, /<meta name="theme-color" content="#fbfbfe" \/>/);
  assert.doesNotMatch(html, /#0f0d19|Barlow|--gold/, "no dark navy, no other font, no gold");
  for (const f of [...html.matchAll(/url\((\/reader-home\/fonts\/[\w-]+\.woff2)\)/g)].map((m) => m[1])) assert.ok(existsSync(`client/public${f}`), `${f} is on the site`);
  assert.match(html, /\.logo i\{[^}]*background:url\(\/reader-app-icon\.png\)/, "the real app icon in the logo");
  const emoji = html.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{F8FF}]/gu) || [];
  assert.deepEqual([...new Set(emoji)].filter((c) => c !== "✓"), [], "no emojis");
});
