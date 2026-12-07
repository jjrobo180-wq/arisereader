import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The owner (Dec 7, 2026): Para Team inside a hub looks like the rest of the plugins and the new themes: the shared
// plugin head (its name, the team as the title, a line under it, buttons at the right) and the underlined tab row.
test("Para Team in a hub uses the plugins' own head and tab row", () => {
  const s = readFileSync("client/src/pages/ParaTeam.tsx", "utf8");
  assert.match(s, /\{embedded && <div className="space-y-4 print:hidden" data-testid="para-head">\n\s*<PageHead eyebrow="Para Team" title=\{team\.name\}/);
  assert.match(s, /border-b-2 px-3 text-sm font-semibold transition \$\{on \? "border-\[#6e5ae0\]/);
  assert.match(s, /<TeamAppsNav underline current=\{appNav\} onOpen=\{openApp\} \/>/);
  assert.match(s, /\{!embedded && <header className="sticky top-0/, "its own page keeps its own head");
  assert.ok(!/rounded-2xl bg-white ring-1 ring-slate-200" : "sticky/.test(s), "no boxed card head in a hub");
});
