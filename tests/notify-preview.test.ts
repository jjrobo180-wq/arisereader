// Email and message previews in notifications (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PREVIEW_MAX, bodyPreview, mailNotification } from "../shared/notifyPreview";
import { applePayload } from "../server/applePush";
import { preview } from "../shared/teamChat";

test("the email's own words: no quoted reply, signature or phone sign-off", () => {
  const text = "Hi Jermaine,\n\nCan we move Friday's call to 3pm? I have a conflict.\n\nThanks,\nSam\n--\nSam Lee | Acme\n\nOn Tue, Dec 30, 2026 at 9:14 AM Jermaine <j@x.com> wrote:\n> Sounds good, Friday at 1.";
  assert.equal(bodyPreview(text), "Hi Jermaine, Can we move Friday's call to 3pm? I have a conflict. Thanks, Sam");
  assert.equal(bodyPreview("Sure thing.\n\nSent from my iPhone"), "Sure thing.");
  assert.equal(bodyPreview("Here it is.\n-----Original Message-----\nFrom: A"), "Here it is.");
  assert.equal(bodyPreview("> only quoted"), "");
  assert.match(bodyPreview("Track it: https://example.com/a/very/long/tracking/link?with=lots&of=params&and=more"), /^Track it: \(link\)$/);
});

test("long emails are cut at a word, under what iPhone allows", () => {
  const long = "word ".repeat(400);
  const p = bodyPreview(long);
  assert.ok(p.length <= PREVIEW_MAX); assert.ok(p.endsWith("…")); assert.ok(!p.includes("wor…"));
});

test("a new email reads like Apple Mail: sender, subject, then what it says", () => {
  assert.deepEqual(mailNotification({ fromName: "Sam Lee", fromEmail: "sam@acme.com", subject: "Friday", text: "Can we move it to 3?" }),
    { title: "Sam Lee", subtitle: "Friday", body: "Can we move it to 3?" });
  assert.deepEqual(mailNotification({ fromEmail: "sam@acme.com", subject: "Just a subject", text: "" }), { title: "sam@acme.com", body: "Just a subject" });
  assert.equal(mailNotification({ fromEmail: "a@b.com", subject: " ", text: "Hi" }).subtitle, "(No subject)");
});

test("iPhone gets the subtitle; browsers get it above the words; chat shows up to 600 characters", () => {
  const p = JSON.parse(applePayload({ title: "Sam", subtitle: "Friday", body: "Can we move it?" }));
  assert.deepEqual(p.aps.alert, { title: "Sam", subtitle: "Friday", body: "Can we move it?" });
  assert.equal(JSON.parse(applePayload({ title: "A", body: "B" })).aps.alert.subtitle, undefined);
  assert.match(readFileSync("server/pushNotifications.ts", "utf8"), /message\.subtitle \? \{ \.\.\.message, subtitle: undefined, body: `\$\{message\.subtitle\}\\n\$\{message\.body\}` \}/);
  const msg = { text: "x".repeat(800), files: [], deleted: false } as any;
  assert.equal(preview(msg).length, 140, "lists stay short");
  assert.equal(preview(msg, PREVIEW_MAX).length, PREVIEW_MAX);
  assert.match(readFileSync("server/teamChat.ts", "utf8"), /body: preview\(msg, PREVIEW_MAX\)/);
  assert.match(readFileSync("server/ariseMail.ts", "utf8"), /n\.preview \? mailNotification\(\{ fromName: from\.name, fromEmail: from\.email, subject, text: text \|\| htmlToText\(html \|\| ""\) \}\)/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /\.\.\.\(m\.subtitle \? \{ subtitle: m\.subtitle \} : \{\}\)/);
});

test("podcast player: cover centred in its room, and the feed fits above the floating bar with no look (Dec 31, 2026)", () => {
  const s = readFileSync("client/src/components/family-hub/earshot/EarshotPlayer.tsx", "utf8");
  assert.match(s, /<div className="flex min-h-0 w-full flex-1 flex-col justify-center" data-testid="podcast-middle">/);
  assert.match(s, /document\.querySelector<HTMLElement>\('\[data-phone-bar\], nav\[data-duo-chrome\]\[data-testid\$="tab-bar"\]'\)/);
  assert.match(s, /\}, \[standalone, full, tab, visible\]\);/);
});
