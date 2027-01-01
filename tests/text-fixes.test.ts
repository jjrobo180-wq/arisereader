// Text fixes (shared/textFixes.ts, server/textFixes.ts, client/src/components/TextFixes.tsx): the admin corrects words
// right in the app, and every copy of it, the iPhone apps too, shows them (Dec 22, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanTextFixes, fixMap, fixText, withTextFix } from "../shared/textFixes";
import { registerTextFixRoutes } from "../server/textFixes";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a fix swaps exact words, keeps the spaces around them, and is plain text", () => {
  const m = fixMap([{ from: "Unlimted", to: "Unlimited" }, { from: "Todo  Super App", to: "x" }]);
  assert.equal(fixText("  Unlimted ", m), "  Unlimited ");
  assert.equal(fixText("Unlimted plan", m), "Unlimted plan", "only the whole words of a piece");
  assert.equal(fixText("", m), "");
  const list = cleanTextFixes([{ from: " A\n b ", to: "C" }, { from: "A b", to: "D" }, { from: "same", to: "same" }, { from: "", to: "x" }, { from: "\u0000bad", to: "<b>ok</b>" }]);
  assert.deepEqual(list.map((f) => [f.from, f.to]), [["A b", "D"], ["bad", "<b>ok</b>"]], "one per phrase, the last wins; markup stays text");
  assert.deepEqual(withTextFix(list, "A b", ""), [list[1]], "empty takes it out");
  assert.equal(cleanTextFixes("not json").length, 0);
});

test("everyone reads the fixes; only the admin changes them", async () => {
  const store = new Map<string, string>();
  const routes: Record<string, any[]> = {};
  const app: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), post: (p: string, ...h: any[]) => (routes[`POST ${p}`] = h), delete: (p: string, ...h: any[]) => (routes[`DELETE ${p}`] = h) };
  let now = 0;
  registerTextFixRoutes(app, (_req: any, _res: any, next: any) => next(), { getSetting: async (k) => store.get(k), saveSetting: async (k, v) => { store.set(k, v); }, now: () => (now += 20_000) });
  const call = async (key: string, user: any, body?: any) => {
    const out: any = { status: 200 };
    const res: any = { status(c: number) { out.status = c; return res; }, set() { return res; }, json(b: any) { out.body = b; return res; } };
    for (const h of routes[key]) { let go = false; await h({ user, body }, res, () => { go = true; }); if (!go) break; }
    return out;
  };
  assert.equal((await call("POST /api/admin/text-fixes", { id: 2 }, { from: "a", to: "b" })).status, 403);
  assert.deepEqual((await call("POST /api/admin/text-fixes", { isAdmin: true }, { from: "Unlimted", to: "Unlimited" })).body.fixes.map((f: any) => f.to), ["Unlimited"]);
  assert.deepEqual((await call("GET /api/text-fixes", null)).body.fixes.map((f: any) => f.from), ["Unlimted"]);
  assert.deepEqual((await call("DELETE /api/admin/text-fixes", { isAdmin: true }, { from: "Unlimted" })).body.fixes, []);
});

test("every copy of the app applies them; only an admin sees Fix words; nothing is set as code", () => {
  const app = read("client/src/App.tsx");
  assert.match(app, /<CallHost \/>\n\s+\{\/\* The admin's word fixes[^\n]*\*\/\}\n\s+<Suspense fallback=\{null\}><TextFixes \/><\/Suspense>/);
  assert.match(app, /const TextFixes = lazy\(\(\) => import\("@\/components\/TextFixes"\)\);/, "not in the startup code");
  const c = read("client/src/components/TextFixes.tsx");
  assert.match(c, /if \(!user\?\.isAdmin \|\| hidden\) return null;/);
  assert.doesNotMatch(c, /innerHTML|dangerouslySetInnerHTML|eval\(/);
  assert.match(c, /n\.nodeValue = next/);
  assert.match(read("server/routes.ts"), /registerTextFixRoutes\(app, authMiddleware,/);
});

test("no Fix words button floats on the pages; the admin starts it from the admin console (Jan 1, 2027)", () => {
  const ui = readFileSync("client/src/components/TextFixes.tsx", "utf8");
  assert.match(ui, /const \[hidden, setHidden\] = useState\(true\)/, "hidden until started");
  assert.match(ui, /export function startFixWords\(\)/);
  assert.doesNotMatch(ui, />\{on \? "Done fixing" : "Fix words"\}</, "no Fix words button on every page");
  assert.match(readFileSync("client/src/components/admin/AdminReleases.tsx", "utf8"), /onClick=\{startFixWords\}/);
});
