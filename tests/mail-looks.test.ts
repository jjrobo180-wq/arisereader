// Arise Mail's looks (Dec 6, 2026): the ten Mail prototypes plus "Follow my theme" (how Mail looked before), picked
// under Look in Mail's side menu (shared/mailLooks.ts, components/mail/mail.css, components/mail/MailApp.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_MAIL_LOOK, MAIL_LOOKS, MAIL_LOOK_KEY, isMailLook, mailLookVars } from "../shared/mailLooks";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Clean blue, Follow my theme and the same ten looks as Arise Messenger", () => {
  assert.deepEqual(MAIL_LOOKS.map((l) => l.id), ["clean", "auto", "quiet", "finder", "ipad", "lilac", "right", "rail", "side", "list", "night", "lilacnight"]);
  assert.equal(DEFAULT_MAIL_LOOK, "clean", "the owner picked Clean blue (design 6) on Dec 19, 2026");
  assert.equal(MAIL_LOOK_KEY, "arise-mail-look-2", "a new key, so every device starts on Clean blue");
  const clean = mailLookVars("clean");
  assert.equal(clean["--m-accent"], "#2563eb");
  assert.equal(clean["--m-bg"], "#ffffff");
  assert.equal(clean["--m-text"], "#111318");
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

test("On a phone: the Clean blue layout, and swiping between emails like Outlook", () => {
  const ui = read("client/src/components/mail/MailApp.tsx");
  for (const part of ["function SwipeReader", "<SwipeReader canPrev=", 'data-testid="mail-prev"', 'data-testid="mail-next"', 'data-testid="mail-phone-select"',
    "useContext(SwipeContext)", 'd.addEventListener("touchstart"', "screenX", '"data-mail-reading"', "prefers-reduced-motion"]) assert.ok(ui.includes(part), part);
  const css = read("client/src/components/mail/mail.css");
  for (const part of [".amail .am-phone-head {", "html[data-mail-reading] nav[data-testid$=\"tab-bar\"]", ".amail .am-list:not(.am-selecting) .am-row > input[type=\"checkbox\"]", ".amail .am-chip-acct { display: none; }"]) assert.ok(css.includes(part), part);
});
