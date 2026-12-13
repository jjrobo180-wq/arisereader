// The Business Hub's Home gets the small Edit button too: move parts, take them off, put them back (Dec 12, 2026).
// And no scroll bars anywhere (the owner, Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanBizLayout, moveBizPart } from "../client/src/components/business/BizHome";

test("Business Home: the arrangement is cleaned, new parts go at the end, and moving skips the hidden ones", () => {
  assert.deepEqual(cleanBizLayout(null), { order: ["company", "setup", "shared", "role", "everyone"], hidden: [] });
  assert.deepEqual(cleanBizLayout({ order: ["role", "role", "nope", "company"], hidden: ["setup", 3] }), { order: ["role", "company", "setup", "shared", "everyone"], hidden: ["setup"] });
  const l = { order: ["company", "setup", "shared", "role", "everyone"] as const, hidden: ["setup", "shared"] as const };
  assert.deepEqual(moveBizPart(l as any, "role", -1).order, ["role", "setup", "shared", "company", "everyone"], "role goes above company, past the hidden ones");
  assert.deepEqual(moveBizPart(l as any, "company", -1), l, "already first");
});

test("Business Home: a small Edit button at the top, Done, remove and add back, kept with the account", () => {
  const src = readFileSync("client/src/components/business/BizHome.tsx", "utf8");
  for (const id of ["biz-home-edit", "biz-home-edit-done", "biz-home-remove-${id}", "biz-home-add-${id}"]) assert.ok(src.includes(id), id);
  assert.match(src, /aria-label="Edit Home: move, add or remove things"/);
  assert.match(src, /`arise-choice:biz-home:\$\{wsId\}`/, "an arise-choice setting follows the account");
});

test("no scroll bars on phones or computers, the page's own in the iPhone app too", () => {
  const css = readFileSync("client/src/index.css", "utf8");
  assert.match(css, /\*, \*::before, \*::after \{ scrollbar-width: none !important;/);
  assert.match(css, /\*::-webkit-scrollbar \{ display: none !important;/);
  const ios = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  assert.match(ios, /scroll\.showsVerticalScrollIndicator = false/);
  assert.match(ios, /scroll\.showsHorizontalScrollIndicator = false/);
});
