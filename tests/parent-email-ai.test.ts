// One parent email, summarized and humanized by AI, or the weekly update and the missing work & retakes update merged
// into one email (the owner, Dec 5, 2026). server/parentEmailAi.ts, client/src/components/teacher-hub/AiPolish.tsx.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PARENT_EMAIL_AI_PROMPT, cleanAiEmail, cleanDrafts, registerParentEmailAiRoutes } from "../server/parentEmailAi";

type Handler = (req: any, res: any) => Promise<unknown> | unknown;
function route(askAI: (s: string, u: string) => Promise<string>) {
  let handler: Handler | null = null;
  const app: any = { post: (_p: string, _auth: unknown, h: Handler) => { handler = h; } };
  registerParentEmailAiRoutes(app, (_req, _res, next) => next(), { askAI });
  return async (user: any, body: any) => {
    const out: any = { status: 200, body: null };
    const res: any = { set: () => res, status: (n: number) => { out.status = n; return res; }, json: (b: any) => { out.body = b; return res; } };
    await handler!({ user, body }, res);
    return out;
  };
}

test("the AI keeps to the drafts' facts and writes one message, merged when there are two", async () => {
  assert.match(PARENT_EMAIL_AI_PROMPT, /ONLY facts/);
  assert.match(PARENT_EMAIL_AI_PROMPT, /merges them into a single message/);
  let sent = "";
  const call = route(async (_s, u) => { sent = u; return JSON.stringify({ subject: "Maya's week", body: "Hi Ms. Lee, Maya had a good week..." }); });
  const teacher = { role: "teacher" };
  const r = await call(teacher, { student: "Maya Lee", format: "email", drafts: [{ label: "the weekly update", subject: "Maya's week", body: "Maya logged 120 minutes." }, { label: "the retakes update", subject: "Missing work", body: "- Quiz 3: Pull scheduled" }] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { subject: "Maya's week", body: "Hi Ms. Lee, Maya had a good week..." });
  assert.match(sent, /Draft 1: the weekly update[\s\S]*120 minutes[\s\S]*Draft 2: the retakes update[\s\S]*Quiz 3/);
  assert.equal((await call({ role: "parent" }, { drafts: [{ body: "x" }] })).status, 403, "teachers only");
  assert.equal((await call(teacher, { drafts: [] })).status, 400);
  assert.equal((await route(async () => "{}")(teacher, { drafts: [{ body: "x" }] })).status, 502, "an empty answer isn't used");
});

test("drafts and answers are bounded, and a text has no subject", () => {
  assert.equal(cleanDrafts([{ body: "a" }, { body: "" }, { body: "b" }, { body: "c" }, { body: "d" }]).length, 3);
  assert.equal(cleanAiEmail({ subject: "S", body: "B" }, "text")?.subject, "");
  assert.equal(cleanAiEmail({ subject: "S" }, "email"), null);
});

test("both parent emails have the buttons, the merge offers the other message, and it asks for AI consent in the app", () => {
  const upd = readFileSync("client/src/components/teacher-hub/HubParentUpdate.tsx", "utf8");
  assert.match(upd, /<AiPolish student=\{student\} format=\{format\} current=\{\{ label: "the weekly update", subject, body \}\} other=\{retakeDraft\}/);
  const ret = readFileSync("client/src/components/teacher-hub/HubRetakes.tsx", "utf8");
  assert.match(ret, /\{ai && <AiPolish student=\{ai\.student\} current=\{\{ label: "the retakes update", subject, body \}\} other=\{ai\.other\}/);
  assert.match(ret, /<UpdateWriter weekly=\{weekly\}/);
  assert.match(readFileSync("client/src/lib/aiConsent.ts", "utf8"), /parent-email\\\/ai\$/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerParentEmailAiRoutes\(app, authMiddleware\);/);
});
