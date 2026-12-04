import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyRules, categorize, cleanLocal, cleanSettings, gmailConfirmation, inView, localProblem, matches, parseQuery, replyAllTo, senderGroups, splitAddresses, threads, trimToLimit,
  type MailSummary,
} from "../shared/ariseMail";
import { changeMail, claimAddress, deleteMail, memoryMailStore, receiveMail, saveDraft, sendDraft, sendDue, type MailDeps, type OutgoingMail } from "../server/ariseMail";

function deps(over: Partial<MailDeps> = {}) {
  const sent: OutgoingMail[] = [];
  const received = new Map<string, any>();
  let now = Date.parse("2026-12-04T12:00:00Z");
  const notes: string[] = [];
  const d: MailDeps & { sent: OutgoingMail[]; received: Map<string, any>; tick(ms: number): void; notes: string[] } = {
    store: memoryMailStore(), sent, received, notes, tick: (ms) => { now += ms; },
    getSetting: async () => "", saveSetting: async () => undefined, inboxDomain: async () => "in.arisetodo.com",
    fetchReceived: async (id) => received.get(id) ?? null,
    fetchAttachment: async () => ({ url: "" }),
    send: async (m) => { sent.push(m); return { sent: true }; },
    me: async () => ({ name: "Jay Robinson", email: "jay@gmail.com" }),
    notify: async (_u, m) => { notes.push(m.title); },
    now: () => now,
    ...over,
  };
  return d;
}

const mail = (o: Partial<MailSummary> = {}): MailSummary => ({ id: "x", thread: "t", folder: "inbox", from: { name: "Ann", email: "ann@x.com" }, to: ["me@a.com"], cc: [], subject: "Hi", snippet: "", at: "2026-12-01T00:00:00Z", read: false, starred: false, labels: [], files: 0, category: "primary", size: 100, ...o });

test("address names: plain, safe, and never the site's own", () => {
  assert.equal(cleanLocal(" Jay Robinson@gmail.com"), "jay.robinson");
  assert.equal(localProblem("jo"), "Use at least 3 letters or numbers.");
  assert.match(localProblem("admin"), /kept for the site/);
  assert.match(localProblem("hub-abc"), /hub-/);
  assert.equal(localProblem("jay.r"), "");
});

test("one address per name, and a new name frees the old one", async () => {
  const d = deps();
  assert.deepEqual(await claimAddress(d, 1, "jay"), { ok: true, local: "jay" });
  assert.equal((await claimAddress(d, 2, "Jay")).ok, false, "taken");
  assert.equal((await claimAddress(d, 1, "jayr")).ok, true);
  assert.equal((await claimAddress(d, 2, "jay")).ok, true, "jay was freed");
});

test("mail to an Arise address arrives; mail forwarded from Gmail is marked with that account; Gmail's code shows", async () => {
  const d = deps();
  await claimAddress(d, 1, "jay");
  d.received.set("e1", { from: "Ann Lee <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Field trip", text: "See you Friday", headers: { "message-id": "<m1@school.org>" }, message_id: "<m1@school.org>", attachments: [{ id: "a1", filename: "form.pdf", content_type: "application/pdf", size: 2000, content_disposition: "attachment" }] });
  assert.deepEqual(await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e1"), { kept: 1 });
  assert.equal(await receiveMail(d, { to: ["hub-abc@elsewhere.com"] }, "e9"), null, "not an Arise address");
  // Forwarded from Gmail: sent to the Gmail address, received for the Arise one.
  d.received.set("e2", { from: "Shop <deals@shop.com>", to: ["jay@gmail.com"], subject: "50% off today", text: "Shop now, sale ends", headers: { "List-Unsubscribe": "<https://shop.com/u?1>, <mailto:u@shop.com>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
  await receiveMail(d, { to: ["jay@gmail.com"], received_for: ["jay@in.arisetodo.com"] }, "e2");
  d.received.set("e3", { from: "forwarding-noreply@google.com", to: ["jay@in.arisetodo.com"], subject: "(#123456789) Gmail Forwarding Confirmation - Receive Mail from jay@gmail.com", text: "Confirmation code: 123456789\nhttps://mail-settings.google.com/mail/vf-abc" });
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e3");
  const box: any = await d.store.getJson("u/1/box.json");
  const [confirm, shop, ann] = box.list;
  assert.equal(ann.subject, "Field trip");
  assert.equal(ann.files, 1);
  assert.equal(ann.account, undefined);
  assert.equal(shop.account, "jay@gmail.com");
  assert.equal(shop.category, "promotions");
  assert.equal(shop.unsub, "https://shop.com/u?1");
  assert.equal(shop.unsubOneClick, true);
  assert.equal(confirm.confirmCode, "123456789");
  assert.deepEqual(d.notes, ["Ann Lee", "Shop", "forwarding-noreply@google.com"]);
  // The same email twice is kept once.
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e1");
  assert.equal(((await d.store.getJson("u/1/box.json")) as any).list.length, 3);
});

test("blocked senders are dropped and rules file mail as it arrives; the auto-reply goes once", async () => {
  const d = deps();
  await claimAddress(d, 1, "jay");
  await d.store.putJson("u/1/settings.json", cleanSettings({ blocked: ["@spam.biz"], labels: [{ id: "school", name: "School" }], rules: [{ id: "r1", field: "from", contains: "school.org", action: "label", label: "school" }],
    vacation: { on: true, subject: "Away this week", message: "Back Monday" } }));
  d.received.set("b", { from: "x@spam.biz", to: ["jay@in.arisetodo.com"], subject: "win" });
  d.received.set("s1", { from: "Ann <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Hello", text: "hi" });
  d.received.set("s2", { from: "Ann <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Again", text: "hi" });
  assert.deepEqual(await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "b"), { kept: 0 });
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "s1");
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "s2");
  const list = ((await d.store.getJson("u/1/box.json")) as any).list;
  assert.equal(list.length, 2);
  assert.deepEqual(list[0].labels, ["school"]);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(d.sent.filter((m) => m.subject === "Away this week").length, 1, "one auto-reply per sender");
  assert.equal(d.sent[0].headers["Auto-Submitted"], "auto-replied");
});

test("sending: from the Arise address with the person's name, files attached, replies threaded", async () => {
  const d = deps();
  await claimAddress(d, 1, "jay");
  d.received.set("e1", { from: "Ann <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Lunch?", text: "Free at noon?", message_id: "<m1@school.org>" });
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e1");
  const saved = await saveDraft(d, 1, { to: "ann@school.org", subject: "Re: Lunch?", html: "<p>Yes!</p>", replyOf: "re1", files: [{ name: "menu.txt", type: "text/plain", data: Buffer.from("soup").toString("base64") }] });
  assert.ok(saved.ok);
  const sent = await sendDraft(d, 1, saved.ok ? saved.message.id : "");
  assert.ok(sent.ok);
  const out = d.sent[0];
  assert.equal(out.from, '"Jay Robinson" <jay@in.arisetodo.com>');
  assert.deepEqual(out.to, ["ann@school.org"]);
  assert.equal(out.headers["In-Reply-To"], "<m1@school.org>");
  assert.equal(Buffer.from(out.attachments[0].content, "base64").toString(), "soup");
  const box: any = await d.store.getJson("u/1/box.json");
  assert.equal(box.list[0].folder, "sent");
  assert.equal(box.list[0].thread, box.list[1].thread, "the reply joins the conversation");
  // Ann answers the reply: still the same conversation.
  d.received.set("e2", { from: "Ann <ann@school.org>", to: ["jay@in.arisetodo.com"], subject: "Re: Lunch?", text: "Great", message_id: "<m2@school.org>", headers: { "In-Reply-To": out.headers["Message-ID"], References: `<m1@school.org> ${out.headers["Message-ID"]}` } });
  await receiveMail(d, { to: ["jay@in.arisetodo.com"] }, "e2");
  const after: any = await d.store.getJson("u/1/box.json");
  assert.equal(new Set(after.list.map((s: any) => s.thread)).size, 1);
});

test("nothing sends without a person to send to or an address of your own", async () => {
  const d = deps();
  assert.equal((await saveDraft(d, 1, { to: "a@b.com" })).ok, false, "no address yet");
  await claimAddress(d, 1, "jay");
  const s = await saveDraft(d, 1, { subject: "x" });
  assert.ok(s.ok);
  assert.deepEqual(await sendDraft(d, 1, s.ok ? s.message.id : ""), { ok: false, message: "Add who it's to.", status: 400 });
});

test("scheduled mail goes out when its time comes", async () => {
  const d = deps();
  await claimAddress(d, 1, "jay");
  const s = await saveDraft(d, 1, { to: "a@b.com", subject: "Later", html: "x", sendAt: new Date(d.now() + 3600e3).toISOString() }, "scheduled");
  assert.ok(s.ok && s.message.folder === "scheduled");
  await d.store.putJson("sched.json", [{ u: 1, id: s.ok ? s.message.id : "", at: s.ok ? s.message.sendAt : "" }]);
  assert.equal(await sendDue(d), 0);
  d.tick(3601e3);
  assert.equal(await sendDue(d), 1);
  assert.equal(d.sent[0].subject, "Later");
});

test("trash, restore to where it was, and delete for good", async () => {
  const d = deps();
  await claimAddress(d, 1, "jay");
  const s = await saveDraft(d, 1, { to: "a@b.com", subject: "S", html: "x" });
  const id = s.ok ? s.message.id : "";
  await sendDraft(d, 1, id);
  await changeMail(d, 1, [id], { folder: "trash" });
  let box: any = await d.store.getJson("u/1/box.json");
  assert.equal(box.list[0].folder, "trash");
  await changeMail(d, 1, [id], { folder: "inbox" });
  box = await d.store.getJson("u/1/box.json");
  assert.equal(box.list[0].folder, "sent", "sent mail goes back to Sent");
  assert.equal(await deleteMail(d, 1, [id]), 1);
  assert.equal(await d.store.getJson(`u/1/m/${id}.json`), null);
});

test("search, views, conversations and the clean-up list", () => {
  const list = [
    mail({ id: "a", from: { name: "Shop", email: "deals@shop.com" }, subject: "Sale", category: "promotions", unsub: "https://s/u", size: 5000, at: "2026-01-01T00:00:00Z" }),
    mail({ id: "b", from: { name: "Shop", email: "deals@shop.com" }, subject: "Sale 2", category: "promotions", read: true }),
    mail({ id: "c", subject: "Report", files: 2, starred: true, thread: "t3", labels: ["w"] }),
    mail({ id: "d", folder: "trash", thread: "t4" }),
  ];
  const q = (s: string) => list.filter((m) => matches(m, parseQuery(s, Date.parse("2026-12-04T00:00:00Z")), [{ id: "w", name: "Work", color: "#000" }])).map((m) => m.id);
  assert.deepEqual(q("from:shop"), ["a", "b"]);
  assert.deepEqual(q("has:attachment is:starred"), ["c"]);
  assert.deepEqual(q("label:work"), ["c"]);
  assert.deepEqual(q("older_than:6m in:inbox"), ["a"]);
  assert.deepEqual(q("sale -2"), ["a"]);
  assert.deepEqual(inView(list, { folder: "inbox", category: "promotions" }).map((m) => m.id).sort(), ["a", "b"]);
  assert.deepEqual(inView(list, { folder: "starred" }).map((m) => m.id), ["c"]);
  assert.equal(threads(inView(list, { folder: "inbox" })).length, 2, "the two Shop emails share a thread");
  const g = senderGroups(list);
  assert.equal(g[0].email, "deals@shop.com");
  assert.equal(g[0].count, 2);
  assert.equal(g[0].unread, 1);
  assert.equal(g[0].unsub, "https://s/u");
  assert.ok(!g.some((x) => x.ids.includes("d")), "trash isn't counted");
});

test("small pieces: addresses, reply all, rules, categories, Gmail's code, the size limit", () => {
  assert.deepEqual(splitAddresses("Ann <ANN@x.com>; bo@y.org, nope, ann@x.com"), ["ann@x.com", "bo@y.org"]);
  assert.deepEqual(replyAllTo({ from: { name: "", email: "ann@x.com" }, to: ["me@a.com", "bo@y.org"], cc: ["cy@z.com"], replyTo: [] }, ["me@a.com"]), { to: ["ann@x.com"], cc: ["bo@y.org", "cy@z.com"] });
  const r = applyRules(mail(), { blocked: [], rules: [{ id: "1", field: "subject", contains: "hi", action: "archive" }, { id: "2", field: "any", contains: "ann", action: "star" }] });
  assert.ok(r !== "blocked" && r.folder === "archive" && r.starred);
  assert.equal(applyRules(mail(), { blocked: ["@x.com"], rules: [] }), "blocked");
  assert.equal(categorize({ from: { name: "", email: "noreply@bank.com" }, subject: "Your statement", text: "" }), "updates");
  assert.equal(categorize({ from: { name: "Mom", email: "mom@gmail.com" }, subject: "Dinner", text: "" }), "primary");
  assert.equal(gmailConfirmation("forwarding-noreply@google.com", "x", "Confirmation code: 55512345")?.code, "55512345");
  const many = Array.from({ length: 5 }, (_, i) => mail({ id: `m${i}`, at: `2026-01-0${i + 1}T00:00:00Z`, folder: i === 4 ? "trash" : "inbox" }));
  assert.deepEqual(trimToLimit(many, 3).drop.sort(), ["m0", "m4"], "trash first, then the oldest");
  assert.equal(cleanSettings({ undoSeconds: 7 }).undoSeconds, 10);
});

test("Arise Mail is a Premium plugin that opens inside every hub, and has its own look for the new themes", async () => {
  const { officeAppPlugin, pluginTier, pluginsFor } = await import("../shared/pluginStore");
  for (const hub of ["work", "life"] as const) {
    const p = officeAppPlugin(hub, `${hub}-mail`);
    assert.ok(p, `${hub} store has Arise Mail`);
    assert.equal(p!.name, "Arise Mail");
    assert.equal(pluginTier(p!), "premium");
    assert.equal(p!.target.kind === "officeApp" ? p!.target.href : "", "#/pro?app=mail");
    assert.ok(pluginsFor(hub, { teacher: hub === "work" }).some((x) => x.id === `${hub}-mail`));
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  assert.match(pro, /id === "mail"/);
  const css = readFileSync("client/src/components/mail/mail.css", "utf8");
  for (const look of ["finder", "ipad", "lilac"]) assert.match(css, new RegExp(`data-quiet-look="${look}"`));
  assert.match(css, /\[data-quiet-night\]/);
  const hub = readFileSync("server/hubInbox.ts", "utf8");
  assert.match(hub, /deps\.mail\(data, emailId, config\.apiKey\)/, "Arise addresses come in through the receiving webhook");
});
