// Arise Email's looks (Dec 6, 2026): the ten Mail prototypes plus "Follow my theme" (how Mail looked before), picked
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
  for (const part of ['data-testid="mail-nav-look"', "mailLookVars(look, night)", '"data-mail-look": look', "{...lookAttrs}"]) assert.ok(ui.includes(part), part);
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

test("Phone rows keep the subject on its own line, previews are readable, and an open email doesn't hang on Opening (Dec 19, 2026)", async () => {
  const { cleanSnippet, snippetOf } = await import("../shared/ariseMail");
  assert.equal(cleanSnippet("Harry Potter Fan Club &nbsp;&zwnj;&nbsp;&zwnj;"), "Harry Potter Fan Club");
  assert.equal(cleanSnippet("=========== Target deals"), "Target deals");
  assert.equal(cleanSnippet("[https://cdn.example.com/a/.eJw] Spin now"), "Spin now");
  assert.equal(cleanSnippet("Dave & Buster's https://click.example.com/?qs=AB Eat"), "Dave & Buster's Eat");
  assert.equal(cleanSnippet("It&#39;s here &amp; now"), "It's here & now");
  assert.equal(snippetOf("a\n\n b"), "a b");
  const ui = read("client/src/components/mail/MailApp.tsx");
  for (const part of ['<span className="am-row-snip">{cleanSnippet(s.snippet)}</span>', "asked.current.has(id)", 'data-testid="mail-open-retry"']) assert.ok(ui.includes(part), part);
  assert.ok(!ui.includes("return () => { live = false; };\n  }, [open, api]);"), "a reload no longer throws an email's answer away");
  const css = read("client/src/components/mail/mail.css");
  for (const part of ['grid-template-areas: "who when" "what what" "snip snip"', ".amail .am-row.am-unread .am-row-who::before", 'html[data-mail-full] [data-testid="page-sticky-tab"]']) assert.ok(css.includes(part), part);
});

test("On the Lilac phone look, Mail and Messenger stay in the white card on lilac (Dec 19, 2026: lilac isn't showing)", () => {
  for (const [f, attr] of [["client/src/components/mail/mail.css", "data-mail-full"], ["client/src/messengerLooks.css", "data-msg-full"]]) {
    const css = read(f);
    assert.ok(css.includes(`html[${attr}] [data-phone-look="lilac"] main[data-tour] { overflow: clip; }`), f);
    // Never "hidden" (Dec 20, 2026): it turned the card into a scrolling box, so Mail couldn't scroll and Messenger's
    // page could be scrolled out of the card, blank.
    assert.ok(!/\[data-phone-look="lilac"\] main\[data-tour\] \{ overflow: hidden/.test(css), f);
    assert.ok(!css.includes(`html[${attr}] [data-phone-look="lilac"] main[data-tour] { margin: 0 !important`), f);
    assert.ok(css.includes(`html[${attr}]:not(:has([data-phone-look="lilac"])) :is([data-phone-hub]`), f);
  }
  const fill = read("client/src/lib/hubFill.ts");
  assert.ok(fill.includes('if (html.classList.contains("plm-lilac-lift")) return;'));
  assert.ok(fill.includes('el.closest(\'[data-phone-look="lilac"]\') ? main.getBoundingClientRect() : null'));
});
