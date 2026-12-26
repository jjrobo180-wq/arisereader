// Dec 1, 2026: Grade Plans tracks each email (sent, waiting for a reply, replied) and offers a follow-up; Arise Notes
// shows the words within about half a minute while recording, and is simpler to start.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanGradePlans, daysWaiting, emailState, emailTally, followUp, isWaiting, planEmails } from "../shared/gradePlans";

const plan = (over: any = {}) => cleanGradePlans([{
  id: "p1", student: "Ariellie Diaz", status: "open", createdAt: "2026-12-01T10:00:00Z",
  concerns: [{ student: "Ariellie Diaz", assignment: "Unit 3 Quiz", kind: "failed", score: "45%", teacher: "Ms. Rivera" }],
  teacherEmails: [{ to: "rivera@school.org", name: "Ms. Rivera", subject: "Ariellie's quiz", body: "Hi", ...over.teacher }],
  parentEmail: { to: "mom@x.org", name: "Mrs. Diaz", subject: "Update", body: "Hello", ...over.parent },
  advisorEmail: { to: "", name: "", subject: "", body: "" },
}])[0];

test("an email is marked sent, then replied, and the plan knows who it's waiting on", () => {
  const draft = plan();
  assert.equal(emailState(draft.teacherEmails[0]), "draft");
  assert.equal(planEmails(draft).length, 2, "an advisor email that was never written isn't listed");
  assert.equal(isWaiting(draft), false);

  const sent = plan({ teacher: { sentAt: "2026-11-26" } });
  assert.equal(emailState(sent.teacherEmails[0]), "sent");
  assert.equal(daysWaiting(sent.teacherEmails[0], "2026-12-01"), 5);
  assert.equal(isWaiting(sent), true);
  const t = emailTally(sent, "2026-12-01");
  assert.deepEqual([t.total, t.sent, t.waiting, t.replied, t.longest], [2, 1, 1, 0, 5]);
  assert.deepEqual(t.waitingOn, ["Ms. Rivera"]);

  const replied = plan({ teacher: { sentAt: "2026-11-26", repliedAt: "2026-11-30", replyNote: "Quiz is in Canvas" } });
  assert.equal(emailState(replied.teacherEmails[0]), "replied");
  assert.equal(replied.teacherEmails[0].replyNote, "Quiz is in Canvas");
  assert.equal(isWaiting(replied), false);
  // A reply can't be marked without the send, and junk dates are dropped.
  assert.equal(plan({ teacher: { repliedAt: "2026-11-30" } }).teacherEmails[0].repliedAt, undefined);
  assert.equal(plan({ teacher: { sentAt: "yesterday" } }).teacherEmails[0].sentAt, undefined);
});

test("a follow-up is written straight away, and adds nothing", () => {
  const e = plan({ teacher: { sentAt: "2026-11-26" } }).teacherEmails[0];
  const f = followUp(e, "Ariellie Diaz", "Jermaine Robinson");
  assert.equal(f.subject, "Re: Ariellie's quiz");
  assert.match(f.body, /^Hi Ms\. Rivera,/);
  assert.match(f.body, /follow up on my email from Thursday, November 26 about Ariellie's work/);
  assert.match(f.body, /Jermaine Robinson$/);
});

test("the Grade Plans screen marks sent, replied and follow-ups", () => {
  const page = readFileSync("client/src/components/teacher-hub/HubGradePlans.tsx", "utf8");
  assert.match(page, /data-testid="email-mark-sent"/);
  assert.match(page, /data-testid="email-mark-replied"/);
  assert.match(page, /data-testid="email-follow-up"/);
  assert.match(page, /\{ id: "waiting", label: "Waiting on a reply" \}/);
});

test("Arise Notes shows live words while recording, and is simple to start", () => {
  const server = readFileSync("server/ariseNotes.ts", "utf8");
  assert.match(server, /app\.post\("\/api\/notes\/:id\/preview", auth/);
  assert.match(server, /speakers: false, prompt: WHISPER_HINT\[note\.template\]/);
  assert.match(server, /if \(note\.status !== "recording"\) return res\.json\(\{ lines: \[\] \}\);/);
  assert.match(readFileSync("server/index.ts", "utf8"), /\\\/api\\\/notes\\\/\[\^\/\]\+\\\/preview\$/);
  const rec = readFileSync("client/src/components/arise-notes/recorder.ts", "utf8");
  assert.match(rec, /if \(this\.o\.previewSecs && this\.prev && now - this\.prev\.start >= this\.o\.previewSecs\) this\.cutPreview\(\);/);
  const screen = readFileSync("client/src/components/arise-notes/RecordScreen.tsx", "utf8");
  assert.match(screen, /previewSecs: livePreview \? PREVIEW_SECS : 0/);
  assert.match(screen, /const livePreview = privacy === "standard" && me\.services\.speech;/, "never in Private or Strict mode");
  assert.match(screen, /data-testid="notes-live-line"/);
  assert.match(screen, /data-testid="notes-options"/);
  assert.doesNotMatch(screen, /appears here a few minutes in/);
});

test("Grade Plans, Online quizzes and Step-by-step quizzes have one title, not WorkHub's big one on top of their own", () => {
  const hub = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(hub, /tab !== "gradeplans" && tab !== "quizzes" && tab !== "stepquizzes"( && tab !== "teamchat")? && \(\s*<HubPageHead/);
  assert.match(readFileSync("client/src/components/teacher-hub/HubGradePlans.tsx", "utf8"), />Grade Plans<\/h2>/);
});
