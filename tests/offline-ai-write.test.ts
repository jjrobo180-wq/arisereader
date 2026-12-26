// Arise Offline AI's writing help and pictures (Dec 24, 2026): templates, spelling and grammar, shorter, formal or
// casual, color palettes and charts. All on the device.
import { test } from "node:test";
import assert from "node:assert/strict";
import { offlineAnswer } from "../shared/offlineAi";
import { fixText, formal, casual, shorten, writeAnswer } from "../shared/offlineAi/write";
import { paletteFor } from "../shared/offlineAi/visual";
import { docAnswer } from "../shared/offlineAi/docs";

const now = new Date("2026-12-24T10:00:00");
const pic = { text: "", refs: {}, more: {} } as any;

test("writes common messages from templates, filling in what it knows and bracketing the rest", () => {
  const t = writeAnswer("write a thank you note to Grandma for the sweater", now, [], "Alex")!.reply;
  assert.match(t, /\*\*Thank-you note\*\*/); assert.match(t, /Hi Grandma,/); assert.match(t, /Thank you so much for the sweater\./); assert.match(t, /\nAlex\n/);
  const sick = writeAnswer("write an email to my boss saying I'm sick today", now)!.reply;
  assert.match(sick, /\*\*Sick day email\*\*/); assert.match(sick, /Subject: Out sick today/); assert.match(sick, /Hi \[Name\],/);
  const note = writeAnswer("write a note to the teacher that my son was absent friday because of a fever", now)!.reply;
  assert.match(note, /Please excuse \[child's name\] from school tomorrow\./); assert.match(note, /because of a fever/);
  assert.match(writeAnswer("draft an email to Mr. Smith to follow up about the quote", now)!.reply, /Hi Mr\. Smith,\n\nI wanted to follow up on the quote\./);
  assert.match(writeAnswer("write an email to Jordan about the project timeline", now)!.reply, /\*\*An email\*\*\n\nSubject: The project timeline\n\nHi Jordan,/);
  for (const q of ["what is a letter", "text mom I'm on my way", "send a message to John", "how do i write a check", "write"]) assert.equal(writeAnswer(q, now), null, q);
});

test("fixes spelling and grammar and says what changed", () => {
  const r = fixText("i definately recieved teh package and i could of called. the the end");
  assert.equal(r.text, "I definitely received the package and I could have called. The end.");
  assert.ok(r.changes.includes("“could of” → “could have”"));
  assert.equal(fixText("an hour, a unicorn, a apple").text, "An hour, a unicorn, an apple.");
  assert.match(offlineAnswer("fix the spelling: i definately recieved it", { pic, now, history: [] }).reply, /I definitely received it\./);
});

test("shorter, more formal and more casual, also for the message it just wrote", () => {
  assert.equal(shorten("I just wanted to reach out in order to let you know that I really think we should basically meet on a daily basis."), "I think we should meet daily.");
  assert.equal(formal("hey guys, can't make it tmrw, gonna be late lol thanks"), "Hello everyone, I cannot make it tomorrow, going to be late. Thank you.");
  assert.equal(casual("Hello Sam, I would like to purchase approximately ten. Thank you."), "Hi Sam, I'd like to buy about ten. Thanks.");
  const first = offlineAnswer("write a thank you note to Sam for the help", { pic, now, history: [] });
  const history = [{ q: "write a thank you note to Sam for the help", a: first.reply, kind: first.kind, at: now.getTime() }];
  const f = offlineAnswer("make it more formal", { pic, now, history });
  assert.match(f.reply, /^\*\*More formal\*\*/); assert.match(f.reply, /Hello Sam,/); assert.match(f.reply, /I am grateful/);
  assert.match(offlineAnswer("make it more formal", { pic, now, history: [] }).reply, /Paste the text after a colon/);
});

test("color palettes for a theme or a color, and bar charts from a spreadsheet", () => {
  const p = paletteFor("make a color palette for a beach wedding")!;
  assert.equal(p.visual.type, "palette"); assert.equal((p.visual as any).colors.length, 5); assert.match(p.reply, /#0077B6/);
  const blue = paletteFor("give me a blue color scheme")!;
  assert.match((blue.visual as any).title, /Blue palette/); assert.ok((blue.visual as any).colors.every((c: any) => /^#[0-9A-F]{6}$/.test(c.hex)));
  assert.equal(paletteFor("what color is the sky"), null);
  assert.equal(offlineAnswer("give me an autumn color palette", { pic, now, history: [] }).visual?.type, "palette");
  const sheet: any = { name: "g.csv", kind: "table", text: "", sheets: [{ name: "g", rows: [["Student", "Score"], ["Ava", "91"], ["Ben", "78"]] }] };
  const c = docAnswer([sheet], "chart the scores", now)!;
  assert.deepEqual(c.visual, { type: "bars", title: "Score by Student", items: [{ label: "Ava", value: 91 }, { label: "Ben", value: 78 }] });
});

test("the chat draws charts and palettes under offline answers", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.match(s, /body = \{ reply: off\.reply, actions: off\.actions, visual: off\.visual \}/);
  assert.match(s, /\{t\.visual && <AriVisual v=\{t\.visual\} \/>\}/);
});
