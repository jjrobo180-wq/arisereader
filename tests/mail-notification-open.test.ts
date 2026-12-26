// Tapping a new-email notification opens that exact email (the owner, Dec 16, 2026: "when i click on a email
// notification coming from arisetodo it needs to open up that exact email, rn it does not").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { claimAddress, memoryMailStore, receiveMail, type MailDeps } from "../server/ariseMail";
import { cleanMailId } from "../client/src/lib/mailOpen";

test("the notification carries the email's id", async () => {
  const notes: { title: string; body: string; mail?: string }[] = [];
  const received = new Map<string, any>([["e1", { from: "Ann Lee <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Field trip", text: "See you Friday" }]]);
  const d: MailDeps = {
    store: memoryMailStore(), getSetting: async () => "", saveSetting: async () => undefined, inboxDomain: async () => "in.arisetodo.com",
    fetchReceived: async (id) => received.get(id) ?? null, fetchAttachment: async () => ({ url: "" }), send: async () => ({ sent: true }),
    me: async () => ({ name: "Jay", email: "jay@gmail.com" }), notify: async (_u, m) => { notes.push(m); }, now: () => Date.parse("2026-12-16T12:00:00Z"),
  };
  await claimAddress(d, 1, "jay");
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e1");
  const box: any = await d.store.getJson("u/1/box.json");
  assert.equal(notes.length, 1);
  assert.equal(notes[0].mail, box.list[0].id, "the id of the email that came in");
  assert.equal(cleanMailId(notes[0].mail), notes[0].mail, "an id the app accepts");
});

test("the link opens Mail on that email, in every step", () => {
  assert.equal(cleanMailId("r_abc-123"), "r_abc-123");
  assert.equal(cleanMailId("../x"), "");
  assert.equal(cleanMailId(42), "");
  const routes = readFileSync(new URL("../server/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /url: `#\/lifehub\?go=pro&app=mail\$\{m\.mail \? `&mail=\$\{encodeURIComponent\(m\.mail\)\}` : ""\}`/);
  assert.match(routes, /tag: m\.mail \? `arise-mail-\$\{m\.mail\}`/, "each email its own notification");
  const hub = readFileSync(new URL("../client/src/pages/AriseTodo.tsx", import.meta.url), "utf8");
  assert.match(hub, /if \(app === "mail" && params\.get\("mail"\)\) openMailLater\(/);
  const app = readFileSync(new URL("../client/src/components/mail/MailApp.tsx", import.meta.url), "utf8");
  assert.match(app, /takeMailToOpen\(\)/);
  assert.match(app, /onMailToOpen\(/, "also when Mail is already open");
  assert.match(app, /setOpenThread\(s\.thread\)/);
});
