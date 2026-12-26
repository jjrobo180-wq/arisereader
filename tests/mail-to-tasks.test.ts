// Arise Email: an email can be added to the open hub's task list, in every hub (the owner, Dec 7, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("an open email has Add to tasks, which puts it on the hub's to-do list", () => {
  const mail = readFileSync("client/src/components/mail/MailApp.tsx", "utf8");
  assert.match(mail, /useHubTasks\(\)/);
  assert.match(mail, /hubTasks\.add\(\(top\.subject \|\| "\(No subject\)"\)/);
  assert.match(mail, /data-testid="mail-add-task"/);
  // Every hub supplies the list Mail adds to, and opens Mail inside it.
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const page = readFileSync(f, "utf8");
    assert.match(page, /<HubTasksContext\.Provider value=\{tasksBridge\}>/, f);
    assert.match(page, /<ProAppInHub id=/, f);
  }
});
