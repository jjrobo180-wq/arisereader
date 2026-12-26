// Fill with AI (the owner, Dec 5, 2026): "Add with AI" is gone; each plugin that can be filled has its own button,
// and the reader fills only that plugin's list.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hubImportPrompt } from "../server/teacherHubImport";

test("Add with AI's hub-wide ways in are gone, and Ask AI opens Ari", () => {
  const hub = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.ok(!/<Card title="Add things fast"/.test(hub), "no Home card");
  assert.ok(!/key: "ai", label: "With AI"/.test(hub), "not in the + menu");
  assert.ok(!/<span>Add<span className="hidden sm:inline"> with AI<\/span><\/span>/.test(hub), "no header button");
  assert.match(hub, /onClick=\{\(\) => openAi\(\)\} className="quiet-row" data-testid="quiet-ask-ai"/);
});

test("each fillable plugin has Fill with AI, and Tasks has it beside Customize in every hub", () => {
  const hub = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(hub, /const fillKind: HubImportKind \| null = HUB_IMPORT_KINDS\.find\(\(k\) => k !== "emails" && k !== "tasks" && HUB_IMPORT\[k\]\.tab === tab\)/);
  assert.match(hub, /<FillWithAiButton onClick=\{\(\) => startAdding\(\{ only: fillKind \}\)\}/);
  assert.match(hub, /only=\{adding\.only\}/);
  const tasks = readFileSync("client/src/components/teacher-hub/HubTasks.tsx", "utf8");
  assert.match(tasks, /fill: \(\) => setFilling\(true\)/);
  assert.match(tasks, /<HubImport token=\{token\} students=\{plain \? \[\] : workspace\.students\.map\(\(x\) => x\.name\)\} only="tasks"/);
  assert.match(readFileSync("client/src/components/teacher-hub/TaskDesignParts.tsx", "utf8"), /data-testid="task-fill-ai"/);
});

test("the reader sends `only`, and the server fills only that list", () => {
  const ui = readFileSync("client/src/components/teacher-hub/HubImport.tsx", "utf8");
  assert.match(ui, /\.\.\.\(only \? \{ only \} : \{\}\),/);
  const server = readFileSync("server/teacherHubImport.ts", "utf8");
  assert.match(server, /const only: HubImportKind \| undefined = HUB_IMPORT_KINDS\.includes\(req\.body\?\.only\) \? req\.body\.only : undefined;/);
  assert.match(server, /return res\.json\(\{ items: keepOnly\(items\), usedAI: true, summary \}\);/);
  const one = hubImportPrompt("2026-12-05", "America/Denver", [], "grades");
  assert.match(one, /The teacher is filling one list, Gradebook\./);
  assert.ok(!/- tasks: /.test(one), "only the gradebook's list is described");
  assert.match(hubImportPrompt("2026-12-05", "America/Denver", []), /Sort what you find into these lists\./);
});
