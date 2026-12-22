// Free's 3 plugins, counted the way people see them (Dec 22, 2026, the owner: "when a parent of arisereader clicks on
// open hub it opens them to arisetodo which is fine but the user can download way way more than 3 plugins before the
// popup comes to upgrade"). A parent had added Docs, Slides, Sheets, Designs, Water and Sleep with no upgrade box,
// because Docs, Slides, Sheets and Designs counted as one (and every Arcade game together, and the four daily reads).
// FamilyHub's plugins didn't count at all.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appsBlockedFor as appsBlocked, appsFullFor as appsFull, appsIn, countsAsApp, growsPastFree, lifeApps, otherHubApps, FREE_APPS, type PlanApps } from "../shared/todoPlan";
import { PLUGINS } from "../shared/pluginStore";
const otherApps = (p: { apps: PlanApps }, hub: "work" | "life" | "family") => otherHubApps(p.apps, hub);
type TodoPlan = { unlimited: boolean; apps: PlanApps };

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const plan = (apps: Partial<TodoPlan["apps"]>, unlimited = false) => ({ unlimited, apps: { work: 0, life: 0, family: 0, limit: unlimited ? null : FREE_APPS, ...apps } }) as TodoPlan;

test("the parent's hub from the report: 6 plugins are 6, so the 4th opens the upgrade box", () => {
  const ws = { family: { sheetsInstalled: ["life-office-doc", "life-office-slides", "life-office-sheet", "life-office-design"], fitInstalled: ["life-fit-water", "life-fit-sleep"] } };
  assert.equal(lifeApps(ws).filter((a) => a.startsWith("sheets:") || a.startsWith("fit:")).length, 6);
  const three = { family: { sheetsInstalled: ["life-office-doc", "life-office-slides", "life-office-sheet"] } };
  const four = { family: { sheetsInstalled: [...three.family.sheetsInstalled, "life-office-design"] } };
  assert.equal(appsIn("life", three), 3);
  assert.equal(appsFull(plan({ life: 3 }), "life", appsIn("life", three)), true, "a 4th is refused in the app");
  assert.equal(growsPastFree(appsIn("life", three), appsIn("life", four)), true, "and on the server");
  for (const id of ["life-office-design", "life-game-four", "life-history"]) assert.equal(countsAsApp("life", PLUGINS.find((p) => p.id === id)!), true, id);
});

test("FamilyHub's plugins count too, across every hub, and nothing already added is taken away", () => {
  assert.equal(otherApps(plan({ work: 1, life: 1, family: 1 }), "family"), 2);
  assert.equal(otherApps(plan({ work: 1, life: 0, family: 2 }), "life"), 3);
  assert.equal(appsFull(plan({ family: 2, life: 1 }), "family", 2), true, "1 in LifeHub + 2 in FamilyHub = 3");
  assert.equal(appsBlocked(plan({ life: 2 }), "family", 0, 2), true);
  assert.equal(appsBlocked(plan({ life: 2 }), "family", 0, 1), false);
  assert.equal(appsBlocked(plan({ life: 9 }, true), "family", 0, 5), false, "Unlimited has no limit");
  assert.equal(appsBlocked(plan({ life: 6 }), "life", 6, 6), false, "keeping what you have is fine");
  assert.equal(appsBlocked(plan({ life: 6 }), "life", 6, 5), false, "and removing one");
  assert.equal(otherApps(plan({ work: 1, life: 1, family: undefined as any }), "life"), 1, "an older server without family");
});

test("the server checks FamilyHub saves and reports FamilyHub's count; the hub counts FamilyHub's plugins", () => {
  const routes = read("server/routes.ts");
  assert.match(routes, /app\.put\(\["\/api\/teacher-hub\/workspace", "\/api\/arise-todo\/workspace", "\/api\/family-space\/workspace"\], authMiddleware/);
  assert.match(routes, /const after = before - saved\[hub\] \+ mine;\n\s+if \(growsPastFree\(before, after\)\)/);
  assert.match(routes, /if \(ownerUser && \(await plans\.todoUnlimited\(ownerUser\)\)\.unlimited\) return next\(\);/, "a family on its owner's Unlimited");
  assert.match(routes, /apps: \{ work, life, family, limit:/);
  assert.ok(routes.indexOf('"/api/family-space/workspace"], authMiddleware') < routes.indexOf("registerFamilySpaceRoutes(app, authMiddleware)"), "the check runs before FamilyHub's own save");
  const hub = read("client/src/pages/AriseTodo.tsx");
  assert.match(hub, /const planHub = familySpace \? "family" as const : "life" as const;/);
  assert.doesNotMatch(hub, /FamilyHub's plugins don't count against anyone/);
  assert.doesNotMatch(hub, /on && !familySpace && p\.target\.kind === "fitPart"/);
  assert.match(hub, /<PlanCard hub=\{planHub\}/);
  assert.match(read("client/src/components/hub-pieces/TodoPlan.tsx"), /export const appsBlocked = \(plan: TodoPlan \| null, hub: PlanHub, before: number, after: number\) => appsBlockedFor\(plan, hub, before, after\);/);
});
