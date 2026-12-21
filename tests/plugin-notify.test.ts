// Dec 13, 2026, the owner: Mail and Messenger notifications can be turned down (spam, coupons, only some people,
// mentions only…), changed in the plugin or on the hub's Notifications page and kept in sync; and Mail's Settings
// had no way out on a phone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_SETTINGS, cleanMailNotify, cleanSenderKey, cleanSettings, mailShouldNotify } from "../shared/ariseMail";
import { chatShouldNotify, cleanChatNotify, cleanMe } from "../shared/teamChat";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("mail notifications: on as before by default, kept with Mail's settings", () => {
  const n = cleanSettings({}).notify;
  assert.deepEqual(n, DEFAULT_SETTINGS.notify);
  assert.ok(mailShouldNotify(n, { from: "a@b.com", category: "promotions" }), "nothing changes until you change it");
  assert.equal(cleanSettings({ notify: { promotions: false } }).notify.promotions, false, "saved with the rest of the settings");
});

test("mail: tabs, muted senders and sites, only people I pick, all off", () => {
  const n = cleanMailNotify({ promotions: false, muted: ["deals@shop.com", "coupons.com", "@spammy.biz", "not an address"] });
  assert.deepEqual(n.muted, ["deals@shop.com", "@coupons.com", "@spammy.biz"]);
  assert.equal(mailShouldNotify(n, { from: "boss@work.com", category: "primary" }), true);
  assert.equal(mailShouldNotify(n, { from: "x@store.com", category: "promotions" }), false, "coupons quiet");
  assert.equal(mailShouldNotify(n, { from: "save@coupons.com", category: "updates" }), false, "a muted site");
  assert.equal(mailShouldNotify(n, { from: "deals@shop.com", category: "primary" }), false, "a muted person");
  const vip = cleanMailNotify({ vipOnly: true, vips: ["mom@family.com", "@school.org"] });
  assert.equal(mailShouldNotify(vip, { from: "mom@family.com", category: "primary" }), true);
  assert.equal(mailShouldNotify(vip, { from: "teacher@school.org", category: "updates" }), true);
  assert.equal(mailShouldNotify(vip, { from: "someone@else.com", category: "primary" }), false);
  assert.equal(mailShouldNotify(cleanMailNotify({ on: false }), { from: "mom@family.com" }), false);
  assert.equal(cleanSenderKey("Mom <MOM@Family.com>"), "mom@family.com");
});

test("the server sends new mail only as chosen, and only says “New email” without a preview", () => {
  const s = read("server/ariseMail.ts");
  assert.match(s, /ruled\.folder === "inbox" && deps\.notify && mailShouldNotify\(settings\.notify, \{ from: from\.email, category: ruled\.category \}\)/);
  assert.match(s, /\{ title: "Arise Email", body: "New email" \}/);
});

test("messenger: all, direct and mentions, muted chats, Do not disturb, urgent, off", () => {
  const base = { chat: true, direct: false, named: false, inThread: false, urgent: false, muted: false, dnd: false };
  const all = cleanChatNotify({}), direct = cleanChatNotify({ level: "direct" }), mentions = cleanChatNotify({ level: "mentions" }), off = cleanChatNotify({ on: false });
  assert.equal(chatShouldNotify(all, base), true, "a group chat, as before");
  assert.equal(chatShouldNotify(direct, base), false, "a group chat on direct-only");
  assert.equal(chatShouldNotify(direct, { ...base, direct: true }), true);
  assert.equal(chatShouldNotify(mentions, { ...base, direct: true }), false);
  assert.equal(chatShouldNotify(mentions, { ...base, named: true }), true);
  assert.equal(chatShouldNotify(all, { ...base, muted: true }), false, "a muted chat");
  assert.equal(chatShouldNotify(all, { ...base, dnd: true, urgent: true }), true, "urgent rings through Do not disturb");
  assert.equal(chatShouldNotify(off, { ...base, urgent: true }), false, "but not through notifications turned off");
  assert.equal(chatShouldNotify(all, { ...base, chat: false }), false, "a channel message not for you");
  assert.deepEqual(cleanMe({}).notify, { on: true, level: "all", calls: true, preview: true });
  const s = read("server/teamChat.ts");
  assert.match(s, /chatShouldNotify\(st\.notify,/);
  assert.match(s, /st\.notify\.on && st\.notify\.calls\) await deps\.notify\(/, "calls follow the setting");
  assert.match(s, /if \(b\.notify && typeof b\.notify === "object"\) n\.notify = cleanChatNotify/);
});

test("one setting, two places: in each plugin and on every hub's Notifications page", () => {
  assert.match(read("client/src/components/mail/MailApp.tsx"), /<MailNotifyEditor value=\{cleanMailNotify\(s\.notify\)\}/);
  assert.match(read("client/src/components/TeamChat.tsx"), /<ChatNotifyEditor value=\{n\}/);
  assert.match(read("client/src/components/family-hub/NotificationSettings.tsx"), /<PluginNotificationsCard /, "LifeHub and FamilyHub");
  assert.match(read("client/src/components/teacher-hub/HubNotifySettings.tsx"), /<PluginNotificationsCard /, "WorkHub");
  const card = read("client/src/components/PluginNotify.tsx");
  assert.match(card, /\/api\/mail\/settings/);
  assert.match(card, /\/api\/team-chat\/me/);
});

test("Mail's Settings, Clean up and Accounts each have a way back to the mail", () => {
  const s = read("client/src/components/mail/MailApp.tsx");
  for (const id of ["mail-cleanup", "mail-accounts", "mail-settings"]) assert.match(s, new RegExp(`data-testid="${id}">\\n    <PanelBack />`), id);
  assert.match(s, /<BackContext\.Provider value=\{\(\) => setPanel\("mail"\)\}>/);
});

test("the Notifications page shows Mail and Messenger choices at once (Dec 13, 2026: \"the email and text settings load for seconds\")", () => {
  const card = readFileSync("client/src/components/PluginNotify.tsx", "utf8");
  // Small routes with only the settings, not the whole mailbox or every chat.
  assert.match(card, /fetch\(`\$\{API_BASE\}\/api\/mail\/settings`/);
  assert.match(card, /fetch\(`\$\{API_BASE\}\/api\/team-chat\/notify`/);
  assert.doesNotMatch(card, /fetch\(`\$\{API_BASE\}\/api\/mail`, /);
  assert.doesNotMatch(card, /api\/team-chat\/state/);
  // Each part shows on its own, starting from what this device saw last.
  assert.match(card, /useState<MailSettings \| null \| undefined>\(kept\.mail\)/);
  assert.match(card, /if \(mail === undefined && chat === undefined\) return/);
  const mail = readFileSync("server/ariseMail.ts", "utf8");
  assert.match(mail, /app\.get\("\/api\/mail\/settings", auth, route\(async \(_req, res, u\) => \{\n    const \[settings, domain\] = await Promise\.all\(\[readSettings\(deps, u\), mailDomain\(deps\)\]\);/);
  assert.match(readFileSync("server/teamChat.ts", "utf8"), /app\.get\("\/api\/team-chat\/notify", auth, route\(async \(_req, res, me\) => \{\n    const st = await meOf\(me\.id\);/);
});
