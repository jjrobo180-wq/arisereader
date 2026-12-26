// The ⓘ sheet in Ari's chat: what offline Ari can do, honestly, with examples that really work offline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABILITIES } from "../shared/offlineAi/abilities";
import { offlineAnswer } from "../shared/offlineAi";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const pic = { text: "", refs: {}, more: {} } as any;

test("every ability is filled in, and only what works offline is marked as working", () => {
  assert.ok(ABILITIES.length >= 10);
  for (const a of ABILITIES) { assert.ok(a.title && a.line && a.detail.length > 40, a.id); if (a.status === "online") assert.equal(a.tries.length, 0, a.id); }
  assert.deepEqual(ABILITIES.filter((a) => a.status === "online").map((a) => a.id).sort(), ["images", "writing"]);
});

test("the examples to try (not about a file) get a real offline answer", () => {
  const fileIds = new Set(["files", "ask-files", "sheets", "actions", "summaries", "photos"]);
  for (const a of ABILITIES.filter((x) => x.status !== "online" && !fileIds.has(x.id))) for (const t of a.tries.filter((x) => !/^Chart the/.test(x))) {
    const r = offlineAnswer(t, { pic, now: new Date("2026-12-24T10:00:00"), history: [] });
    assert.ok(r.confident || r.actions.length, `${a.id}: "${t}" -> ${r.reply}`);
  }
});

test("the chat has the ⓘ button in offline mode, and the sheet closes on its own and fills the message box", () => {
  const s = read("client/src/components/LifeAssistant.tsx");
  assert.match(s, /data-testid="ai-offline-info"/);
  assert.match(s, /What can offline Ari do\?/);
  assert.match(s, /\{showInfo && <OfflineAriInfo onClose=\{\(\) => setShowInfo\(false\)\} onTry=\{\(t\) => \{ setShowInfo\(false\); setDraft\(t\);/);
  const c = read("client/src/components/ari/OfflineAriInfo.tsx");
  assert.match(c, /role="dialog" aria-modal="true"/);
  assert.match(c, /e\.stopImmediatePropagation\(\); onClose\(\);/, "Escape closes the sheet, not the chat");
  assert.match(c, /Nothing you ask or attach leaves it/);
});
