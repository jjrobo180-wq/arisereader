// Grade Plans' emails sound like the owner writes (Dec 1, 2026): no introducing yourself, no "reaching out", no
// numbered questions, in the tone picked on the page (the same choice as Missing work & retakes).
// Run with: npx tsx --test tests/grade-plans-voice.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { voiceRule } from "../server/gradePlans";

test("the AI is told the owner's own way of writing, with the student's first name, in the picked tone", () => {
  const warm = voiceRule("Maya", "warm");
  assert.match(warm, /During tutoring, Maya and I worked on/);
  assert.match(warm, /Never introduce yourself/);
  assert.match(warm, /I'm reaching out/);
  assert.match(warm, /No numbered list of questions/);
  assert.match(voiceRule("Maya", "professional"), /more formal/);
  assert.match(voiceRule("Maya", "short"), /two to four sentences/);
  assert.match(voiceRule("Maya", "casual"), /coworker/);
  // The owner's own email (Dec 1, 2026): "If so, could you tell me…", "I will have Maya complete the retake with me…",
  // and no accommodations.
  assert.match(warm, /Can Maya redo or retake it, or submit corrections late\? If so, could you tell me where the quiz is kept/);
  assert.match(warm, /I will have Maya complete the retake with me at \[RETAKE TIME\]/);
  assert.match(warm, /Never mention accommodations/);
});

test("Grade Plans sends the tone, and the route uses it", () => {
  const page = readFileSync(new URL("../client/src/components/teacher-hub/HubGradePlans.tsx", import.meta.url), "utf8");
  assert.match(page, /advisorName: settings\.advisorName, tone: how,/);
  // Plans made before: their emails can be rewritten in the tone picked, keeping the addresses.
  assert.match(page, /data-testid="plan-rewrite-go"/);
  assert.match(page, /async function rewriteEmails\(plan: GradePlan, how: EmailTone\)/);
  assert.match(page, /data-testid="grades-tone"/);
  const server = readFileSync(new URL("../server/gradePlans.ts", import.meta.url), "utf8");
  assert.match(server, /voiceRule\(first, cleanTone\(req\.body\?\.tone\)\)/);
  assert.ok(!/Write warm, professional/.test(server));
  assert.ok(!/Accommodations: \$\{/.test(server), "accommodations are not sent to the AI for plans");
});
