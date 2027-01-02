// Arise Wiki: pages fill to the bottom (a paragraph that doesn't fit is split at a sentence's end and carries on),
// and a framed picture never covers the line under it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { paginate, splitAtSentence, textLength, type Block } from "../shared/wikiFeed";

const para = (html: string): Block => ({ kind: "p", html, text: textLength(html) });

test("a sentence end, never inside a link", () => {
  const html = 'The war began in 1419. It ended <a data-wiki="Peace">in peace. Mostly</a> years later. Then it was over.';
  assert.deepEqual(splitAtSentence(html, 30), ["The war began in 1419.", 'It ended <a data-wiki="Peace">in peace. Mostly</a> years later. Then it was over.']);
  assert.deepEqual(splitAtSentence(html, 70)[0], 'The war began in 1419. It ended <a data-wiki="Peace">in peace. Mostly</a> years later.');
  assert.deepEqual(splitAtSentence("No end here", 5), ["", "No end here"]);
});

test("pages fill up: a long paragraph is split across pages instead of leaving one half empty", () => {
  const long = Array.from({ length: 30 }, (_, i) => `Sentence number ${i + 1} is here.`).join(" ");
  const pages = paginate([para("A short opening."), para("Another short one that is here."), para(long)], 500, 500);
  const fill = pages.slice(0, -1).map((pg) => pg.reduce((n, b) => n + b.text + 20, 0));
  for (const f of fill) assert.ok(f >= 380, `page filled to ${f} of 500`);
  // Nothing lost or repeated.
  assert.equal(pages.flat().map((b) => b.html.replace(/<[^>]*>/g, "")).join(" ").replace(/\s+/g, " "), `A short opening. Another short one that is here. ${long}`);
});

test("the swipe card keeps its photo at the top and its words below, so the photo never covers them (Jan 1, 2027)", () => {
  const ui = readFileSync("client/src/components/family-hub/WikiFeed.tsx", "utf8");
  assert.match(ui, /\.wkq-hero\{position:relative;flex:none;height:42%/);
  assert.match(ui, /<div className="wkq-body">/);
});
