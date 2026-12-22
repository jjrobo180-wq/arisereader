// The upgrade box as prototype 3, "Free vs Unlimited" (Dec 22, 2026, the owner picked 3 of 5 prototypes): a white card
// with a table of Free next to Unlimited, the row for why it opened picked out, and the trial button under it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const box = readFileSync(new URL("../client/src/components/hub-pieces/TodoPlan.tsx", import.meta.url), "utf8");

test("the website's box compares Free with Unlimited, row by row, with real numbers", () => {
  assert.match(box, /: <CompareTable reason=\{reason\} unlimited=\{!!plan\?\.unlimited\} \/>\}/);
  for (const row of [
    '{ id: "plugins", label: "Plugins", free: String(FREE_APPS), unlimited: PLUGIN_COUNT_LABEL, why: "apps" }',
    '{ id: "ai", label: "Arise Intelligence", free: `${FREE_AI_TRIES} tries`, unlimited: "Unlimited", why: "ai" }',
    '{ id: "storage", label: "Storage", free: "1 GB", unlimited: `${ALL_ACCESS.storageGb} GB` }',
    '{ id: "automations", label: "Automations", free: String(FREE_AUTOMATIONS), unlimited: "Unlimited", why: "automations" }',
  ]) assert.ok(box.includes(row), row);
  assert.match(box, /const hit = !unlimited && r\.why === reason/, "the row for why it opened is picked out");
  assert.match(box, /\{r\.why === "ai" \? "Used up" : "Full"\}/);
  assert.match(box, /aria-label="Included"/); assert.match(box, /aria-label="Not included"/);
  assert.match(box, /<span className="sr-only">Feature<\/span>/);
});

test("a white card with the trial button, Stay on Free, and the iPhone's Apple offer kept as it was", () => {
  assert.doesNotMatch(box, /bg-gradient-to-br from-violet-600 to-indigo-600/);
  assert.match(box, /data-testid="todo-upgrade-later">Stay on Free<\/button>/);
  assert.match(box, /Nothing is ever deleted if you go back to Free\./);
  assert.match(box, /Start your \$\{trial\}-day free trial/);
  assert.match(box, /<AllAccessOffer compact note=\{NATIVE_NO_PURCHASE\}/);
  assert.match(box, /max-h-\[min\(100%,640px\)\] w-full max-w-sm/);
});
