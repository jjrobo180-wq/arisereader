import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { usesCid } from "../shared/ariseMail";

// The owner (Dec 6, 2026, an Amazon pickup email): pictures sent inside an email didn't show, even after Show
// pictures; Reply and Forward belong at the top too; writing an email on the iPhone ran under the clock.

test("a picture the email shows by its Content-ID is kept as one, however the mailer wrote it", () => {
  assert.ok(usesCid('<img src="cid:barcode@amazon.com">', "<barcode@amazon.com>"));
  assert.ok(usesCid('<img src="cid:barcode%40amazon.com">', "barcode@amazon.com"));
  assert.ok(usesCid('<IMG SRC="CID:Barcode@Amazon.com">', "barcode@amazon.com"));
  assert.ok(!usesCid('<img src="https://x/y.png">', "barcode@amazon.com"));
  assert.ok(!usesCid(undefined, "a"));
  for (const f of ["server/mailAccounts.ts", "server/ariseMail.ts"]) assert.match(readFileSync(f, "utf8"), /\|\| usesCid\(/, f);
});

test("Mail matches cid pictures loosely, and a reply or forward quotes them as the pictures themselves", () => {
  const s = readFileSync("client/src/components/mail/MailApp.tsx", "utf8");
  assert.match(s, /const cidKey = \(cid: string\) =>/);
  assert.match(s, /decodeURIComponent\(c\)/);
  assert.match(s, /inline\[cidKey\(cid\)\]/);
  assert.match(s, /async function withCidPictures\(/);
  assert.match(s, /html: opened\.html \? await withCidPictures\(opened\.html, opened, api\)/);
});

test("Reply and Forward sit in the open email's top bar", () => {
  const s = readFileSync("client/src/components/mail/MailApp.tsx", "utf8");
  assert.match(s, /data-testid="mail-top-reply"/);
  assert.match(s, /data-testid="mail-top-forward"/);
});

test("on the iPhone, writing an email and the folder menu stay clear of the clock (the app's own --sat)", () => {
  const css = readFileSync("client/src/components/mail/mail.css", "utf8");
  assert.match(css, /\.amail \.am-compose \{ position: fixed; inset: 0;[^}]*padding-top: var\(--sat, env\(safe-area-inset-top, 0px\)\); \}/);
  assert.match(css, /\.amail \.am-nav \{ position: fixed;[^}]*padding-top: max\(12px, var\(--sat, env\(safe-area-inset-top, 0px\)\)\);/);
  assert.ok(!/padding-top: env\(safe-area-inset-top\)/.test(css));
});
