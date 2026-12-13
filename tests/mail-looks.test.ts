// Arise Mail's looks (Dec 6, 2026): the ten Mail prototypes plus "Follow my theme" (how Mail looked before), picked
// under Look in Mail's side menu (shared/mailLooks.ts, components/mail/mail.css, components/mail/MailApp.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_MAIL_LOOK, MAIL_LOOKS, isMailLook, mailLookVars } from "../shared/mailLooks";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Follow my theme plus the same ten looks as Arise Messenger", () => {
  assert.deepEqual(MAIL_LOOKS.map((l) => l.id), ["auto", "quiet", "finder", "ipad", "lilac", "right", "rail", "side", "list", "night", "lilacnight"]);
  assert.equal(DEFAULT_MAIL_LOOK, "auto", "Mail keeps following the hub's theme until the owner picks a default");
  assert.ok(isMailLook("night") && !isMailLook("original"));
  assert.deepEqual(mailLookVars("auto"), {});
  const lilac = mailLookVars("lilac");
  assert.equal(lilac["--m-accent"], "#6d4ce6");
  assert.equal(lilac["--m-side"], "#f7f7f5", "a soft gray page shows behind the menu, not lilac (Dec 13, 2026)");
  assert.equal(mailLookVars("night")["--m-bg"], "#191919");
});

test("Mail has the Look picker, and the hub theme steps aside while a look is picked", () => {
  const ui = read("client/src/components/mail/MailApp.tsx");
  for (const part of ['data-testid="mail-nav-look"', "mailLookVars(look)", '"data-mail-look": look', "{...lookAttrs}"]) assert.ok(ui.includes(part), part);
  const css = read("client/src/components/mail/mail.css");
  assert.ok(css.includes('[data-quiet-look="finder"] .amail:not([data-mail-look])'));
  assert.ok(!/\[data-quiet-look="finder"\] \.amail \{/.test(css), "no hub rule overrides a picked look");
  for (const id of ["finder", "ipad", "lilac", "right", "rail", "side", "list", "night"]) assert.ok(css.includes(`data-mail-look="${id}"`), id);
});
