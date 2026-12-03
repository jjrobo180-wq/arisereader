// The Lessons screen's makeover (Dec 2, 2026): one "Create with AI" button where the teacher picks what to make,
// and Kha ELA is gone everywhere.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("every AI maker is behind one Create with AI button, and the teacher still picks which", () => {
  const s = read("client/src/components/teacher-hub/HubLessons.tsx");
  assert.match(s, /data-testid="lesson-create-ai"/);
  for (const id of ["unit", "worksheet", "modify", "exemplar"]) assert.ok(s.includes(`{ id: "${id}", title:`), id);
  assert.match(s, /if \(k === "unit"\) setUnitOpen\(true\); else if \(k === "worksheet"\) setMakerOpen\(true\); else if \(k === "modify"\) setCopiesOpen\(true\); else setExemplar\(true\);/);
  // The old row of separate maker buttons is gone.
  for (const old of ["Plan a unit with AI</button>", "Worksheet maker</button>", "SPED Exemplar Maker</button>", "open-sped-exemplar"]) assert.ok(!s.includes(old), old);
});

test("Kha ELA is removed completely", () => {
  for (const f of ["client/src/pages/KhaElaMaker.tsx", "shared/khaEla.ts", "shared/khaElaArt.ts", "shared/khaElaExample.ts", "server/khaEla.ts"]) assert.ok(!existsSync(new URL(`../${f}`, import.meta.url)), f);
  for (const f of ["client/src/components/teacher-hub/HubLessons.tsx", "client/src/components/teacher-hub/HubExemplarModal.tsx", "client/src/pages/MathLessons.tsx", "server/routes.ts", "server/index.ts", "shared/pluginStore.ts"]) {
    assert.ok(!/kha.?ela/i.test(read(f)), f);
  }
});

test("the week grid is quiet: small status word, three-line titles, no stripes, and the picked class chip isn't cut off", () => {
  const s = read("client/src/components/teacher-hub/HubLessons.tsx");
  assert.match(s, /line-clamp-3/);
  assert.ok(!s.includes("repeating-linear-gradient"), "no striped cells");
  assert.ok(!s.includes("It meets after all"));
  assert.match(s, /-m-1 flex max-w-full gap-1\.5 overflow-x-auto p-1/);
});
