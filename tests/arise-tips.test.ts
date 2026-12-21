import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STARTER_TIPS, cleanTip, cleanTips, isNewTip, tipOfDay, tipsFor } from "../shared/ariseTips";
import { readTips, tipsCatalog } from "../server/ariseTips";
import { familyShareable, lifeInstalled, pluginsFor, setLifePlugin, workInstalled } from "../shared/pluginStore";
import { cleanFamily } from "../shared/familyHub";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("tips are data: cleaned, never code, and bad ones dropped", () => {
  assert.equal(cleanTip({ id: "x" }), null);
  assert.equal(cleanTip({ id: "Bad id!", title: "T", body: "B" }), null);
  const t = cleanTip({ id: "a-tip", title: "  Hello   there ", body: "Body", color: "red", icon: "rocket", opens: "javascript:alert(1)", hub: "everywhere" })!;
  assert.equal(t.title, "Hello there");
  assert.equal(t.color, "#6a55dc");
  assert.equal(t.icon, "bulb");
  assert.equal(t.opens, "");
  assert.equal(t.hub, "both");
  assert.equal(cleanTips([{ id: "a", title: "T", body: "B" }, { id: "a", title: "T2", body: "B" }]).length, 1);
  assert.equal(cleanTips(STARTER_TIPS).length, STARTER_TIPS.length);
});

test("the Tip of the day stays all day and changes the next", () => {
  const a = tipOfDay(STARTER_TIPS, "2026-12-20")!, b = tipOfDay(STARTER_TIPS, "2026-12-21")!;
  assert.equal(tipOfDay(STARTER_TIPS, "2026-12-20")!.id, a.id);
  assert.notEqual(a.id, b.id);
  assert.equal(tipOfDay([], "2026-12-20"), null);
  assert.ok(isNewTip({ newUntil: "2026-12-31" }, "2026-12-20"));
  assert.ok(!isNewTip({ newUntil: "2026-12-01" }, "2026-12-20"));
  assert.equal(tipsFor([{ ...STARTER_TIPS[0], hub: "work" }], "life").length, 0);
});

test("the owner's tips on the server add to, replace and hide the starters, with no app build", () => {
  const added = { id: "ask-ari", title: "Changed", body: "New words", version: 2 };
  const extra = { id: "brand-new", title: "A new tip", body: "Shows up everywhere" };
  const list = tipsCatalog(readTips(JSON.stringify({ added: [added, extra], hidden: ["yellow-note"] })));
  assert.equal(list.find((t) => t.id === "ask-ari")!.title, "Changed");
  assert.ok(list.some((t) => t.id === "brand-new"));
  assert.ok(!list.some((t) => t.id === "yellow-note"));
  assert.deepEqual(readTips("not json"), { added: [], hidden: [] });
  assert.ok(read("server/routes.ts").includes("registerTipsRoutes(app, authMiddleware"));
});

test("Arise Tips is in every hub, on until removed, and in the Premium section to add back", () => {
  for (const hub of ["life", "work"] as const) {
    const p = pluginsFor(hub, { teacher: true }).find((x) => x.id === `${hub}-arise-tips`);
    assert.ok(p, hub);
    assert.equal(p!.tier, "premium");
    assert.equal(p!.shelf, "Super apps");
  }
  const life = pluginsFor("life", { teacher: false }).find((x) => x.id === "life-arise-tips")!;
  const fam = cleanFamily({});
  assert.equal(lifeInstalled(life, fam), true, "on for a new account");
  const off = setLifePlugin(fam, life, false);
  assert.equal(off.tipsOff, true);
  assert.equal(lifeInstalled(life, off), false);
  assert.equal(lifeInstalled(life, setLifePlugin(off, life, true)), true, "added back");
  assert.equal(cleanFamily({ tipsOff: true }).tipsOff, true, "removing it is kept");
  assert.ok(familyShareable(life), "FamilyHub's store lists it too");
  const work = pluginsFor("work", { teacher: true }).find((x) => x.id === "work-arise-tips")!;
  assert.equal(workInstalled(work, {}), true);
  assert.equal(workInstalled(work, {}, [], false, false, [], false, [], false, false, true), false);
});

test("both hub pages open Tips from the store, search and the menu", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.ok(s.includes("<AriseTips hub="), f);
    assert.ok(s.includes('p.target.kind === "tips"'), f);
    assert.ok(s.includes('id: "arise-tips"'), f);
    assert.ok(s.includes('id: "tips", kind: "Section", title: "Arise Tips"'), f);
  }
  assert.ok(read("shared/hubSpaces.ts").includes('"tipsOff"'));
});

test("the admin edits tips on the Arise Admin page, and saving sends them to the server", () => {
  const admin = read("client/src/pages/TodoAdmin.tsx");
  assert.ok(admin.includes("<TipsEditor api={api} />"));
  const ed = read("client/src/components/admin/TipsEditor.tsx");
  assert.ok(ed.includes('api(`/api/tips/${encodeURIComponent(id)}`, { method: "PUT", body: ok })'));
  assert.ok(ed.includes('{ method: "DELETE" }'));
  assert.ok(ed.includes("cleanTip({ ...edit, id })"), "only clean tips are sent");
});

test("Coming soon: its own section, set on the Arise Admin page, never the Tip of the day (Dec 20, 2026)", async () => {
  const { comingSoonFor } = await import("../shared/ariseTips");
  const soon = cleanTip({ id: "dark-icons", kind: "soon", when: "January", title: "Dark app icons", body: "Pick a dark icon.", opens: "store", newUntil: "2027-01-01" })!;
  assert.equal(soon.kind, "soon");
  assert.equal(soon.when, "January");
  const plain = cleanTip({ id: "x", title: "T", body: "B", when: "January" })!;
  assert.equal(plain.kind, "tip");
  assert.equal(plain.when, "", "only Coming soon items keep a when");
  const all = tipsCatalog(readTips(JSON.stringify({ added: [soon], hidden: [] })));
  assert.ok(!tipsFor(all, "life").some((t) => t.id === "dark-icons"), "not in the tips");
  assert.deepEqual(comingSoonFor(all, "work").map((t) => t.id), ["dark-icons"]);
  for (let d = 1; d <= 31; d++) assert.notEqual(tipOfDay(tipsFor(all, "life"), `2027-01-${String(d).padStart(2, "0")}`)!.id, "dark-icons");
  assert.ok(!STARTER_TIPS.some((t) => t.kind === "soon"), "only the owner knows what's coming");
  const ui = read("client/src/components/AriseTips.tsx");
  assert.ok(ui.includes('{soon.length > 0 && <section aria-labelledby="tips-soon"'));
  const ed = read("client/src/components/admin/TipsEditor.tsx");
  assert.ok(ed.includes('data-testid="tips-add-soon"'));
});
