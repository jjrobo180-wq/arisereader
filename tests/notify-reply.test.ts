// Hold an email or message notification down to reply right there, like Messages (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applePayload, REPLY_CATEGORY } from "../server/applePush";

test("email and chat notifications carry the Reply kind and what the reply answers", () => {
  const p = JSON.parse(applePayload({ title: "Dana", body: "Lunch?", url: "/x", reply: { kind: "chat", id: "c-1" } }));
  assert.equal(p.aps.category, REPLY_CATEGORY);
  assert.deepEqual(p.reply, { kind: "chat", id: "c-1" });
  assert.equal(JSON.parse(applePayload({ title: "a", body: "b" })).aps.category, undefined);
  assert.match(readFileSync("server/routes.ts", "utf8"), /reply: \{ kind: "mail" as const, id: m\.mail \}/);
  assert.match(readFileSync("server/teamChat.ts", "utf8"), /tag: `tc-\$\{conv\}`, reply: \{ kind: "chat", id: conv \} \}/);
});

test("the phone shows a Reply box and sends what's typed, saying so if it can't", () => {
  const n = readFileSync("client/src/lib/nativeReminders.ts", "utf8");
  assert.match(n, /export const REPLY_ACTIONS = "arise-reply";/);
  assert.match(n, /\{ id: "reply", title: "Reply", input: true, inputButtonTitle: "Send"/);
  const a = readFileSync("client/src/lib/applePush.ts", "utf8");
  assert.match(a, /e\?\.actionId === "reply" && reply && typeof e\?\.inputValue === "string"/);
  assert.match(a, /"\/api\/mail\/quick-reply"/);
  assert.match(a, /Your reply wasn't sent/);
  const m = readFileSync("server/ariseMail.ts", "utf8");
  assert.match(m, /export async function quickReply\(/);
  assert.match(m, /app\.post\("\/api\/mail\/quick-reply"/);
});
