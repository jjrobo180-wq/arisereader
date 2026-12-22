// The plugin builder (Dec 22, 2026): the admin makes Plugin Store plugins (Templates) without a developer or an app
// build. A table designed in the same editor people use, published with PUT /api/templates/:id.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { blankTable, cleanTemplateDef, tableFromTemplate, templateFromTable } from "../shared/hubTemplates";
import { STARTER_TEMPLATES } from "../shared/hubTemplatesStarter";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a table from the builder becomes a template the store accepts, and back again", () => {
  const t = { ...blankTable(), name: "Reading Log", icon: "BookOpen", color: "#16a34a" };
  const def = cleanTemplateDef({ ...templateFromTable("tplreading", t, { tagline: "Track books", description: "Log books.", category: "", hubs: [] }), version: 1, by: "Arise" })!;
  assert.ok(def);
  assert.equal(def.name, "Reading Log"); assert.equal(def.icon, "BookOpen"); assert.equal(def.color, "#16a34a");
  assert.equal(def.category, "Everyday", "a shelf by default"); assert.deepEqual(def.hubs, ["life", "family", "work"], "every hub by default");
  assert.deepEqual(def.columns.map((c) => c.name), ["Name", "Status", "Date"]);
  assert.equal(def.views.length, 2);
  const again = tableFromTemplate(def);
  assert.equal(again.name, "Reading Log"); assert.equal(again.columns.length, 3);
  // Editing a starter keeps its id, so the store replaces it.
  const s = STARTER_TEMPLATES[0];
  assert.equal(templateFromTable(s.id, tableFromTemplate(s), { tagline: s.tagline, description: s.description, category: s.category, hubs: s.hubs }).id, s.id);
});

test("the admin console has the Plugin builder, using the table editor and the templates route", () => {
  assert.match(read("client/src/lib/adminSections.ts"), /\{ id: "builder", label: "Plugin builder", icon: Puzzle \}/);
  assert.match(read("client/src/pages/Admin.tsx"), /\{tab === "builder" && <Suspense[\s\S]*?<AdminPluginBuilder token=/);
  const b = read("client/src/components/admin/AdminPluginBuilder.tsx");
  assert.match(b, /<TableView table=\{table\} onChange=\{setTable\} \/>/);
  assert.match(b, /fetch\(`\$\{API_BASE\}\/api\/templates\/\$\{encodeURIComponent\(id\)\}`, \{ method: "PUT"/);
  assert.match(b, /method: "DELETE"/);
  assert.match(read("shared/readerPlugin.ts"), /\{ id: "admin:builder", label: "Plugin builder", group: "Admin console" \}/);
});
