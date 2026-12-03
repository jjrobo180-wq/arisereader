// Quiz Builder (and the Quiz Maker app behind it) were removed for good by the owner on Dec 2, 2026: not in the
// Plugin Store, not in anyone's menu even if they had it installed, and not in Premium Studio.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { officeAppPlugin, pluginsFor } from "../shared/pluginStore";
import { PRO_APPS } from "../shared/pro/apps";

test("Quiz Builder is gone everywhere", () => {
  const all = (["work", "life"] as const).flatMap((h) => pluginsFor(h, { teacher: true, arise: true, includeRetired: true }));
  assert.ok(!all.some((p) => /quiz builder|quiz maker/i.test(p.name) || /ai-quiz|quiz-maker/.test(p.id)));
  for (const hub of ["work", "life"] as const) assert.equal(officeAppPlugin(hub, `${hub}-ai-quiz`), undefined, "an old install shows nothing");
  assert.ok(!PRO_APPS.some((a) => a.id === "quiz-maker"));
  assert.ok(!/Quiz builder/i.test(readFileSync(new URL("../client/src/pages/PremiumStudio.tsx", import.meta.url), "utf8")));
  assert.ok(!/QuizMaker/.test(readFileSync(new URL("../client/src/components/pro/apps/school.tsx", import.meta.url), "utf8")));
});
