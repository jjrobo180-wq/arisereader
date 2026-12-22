// The admin console's Releases page (server/releases.ts): TestFlight and App Review with buttons, so the owner can ship
// without a developer (Dec 22, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanWhatsNew, markCommits, registerReleaseRoutes, runState, SETUP_STEPS, TODO_BUNDLE, type ReleaseDeps } from "../server/releases";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("runs and commits in plain words", () => {
  assert.equal(runState("queued", null), "waiting");
  assert.equal(runState("in_progress", null), "building");
  assert.equal(runState("completed", "success"), "done");
  assert.equal(runState("completed", "failure"), "failed");
  assert.equal(runState("completed", "cancelled"), "cancelled");
  const list = ["c", "b", "a"].map((sha) => ({ sha: sha.repeat(40), short: sha, title: sha, author: "", at: "" }));
  const marked = markCommits(list, "b".repeat(40), "a".repeat(7));
  assert.deepEqual(marked.map((c) => [c.short, c.onWebsite, c.inTestflight]), [["c", false, false], ["b", true, false], ["a", true, true]]);
  assert.deepEqual(markCommits(list, "zzz", null).map((c) => c.onWebsite), [false, false, false]);
  assert.equal(cleanWhatsNew(" Fixes\r\nNew box\u0007 "), "Fixes\nNew box");
});

type H = (req: any, res: any, next: () => void) => any;
function harness(token: string | undefined, answers: Record<string, { status: number; body?: any }>) {
  const routes: Record<string, H[]> = {};
  const app: any = { get: (p: string, ...h: H[]) => (routes[`GET ${p}`] = h), post: (p: string, ...h: H[]) => (routes[`POST ${p}`] = h) };
  const sent: { url: string; body: any }[] = [];
  const deps: ReleaseDeps = {
    token: () => token, now: () => 1000, liveCommit: () => "b".repeat(40),
    fetch: (async (url: string, init: any) => {
      sent.push({ url, body: init?.body ? JSON.parse(init.body) : null });
      const hit = Object.entries(answers).find(([k]) => url.includes(k));
      const a = hit ? hit[1] : { status: 404, body: { message: "Not Found" } };
      return { status: a.status, ok: a.status < 300, json: async () => a.body ?? {} } as any;
    }) as any,
  };
  registerReleaseRoutes(app, (req, _res, next) => next(), deps);
  const call = async (key: string, user: any, body?: any, query: any = {}) => {
    const out: any = { status: 200 };
    const res: any = { status(c: number) { out.status = c; return res; }, set() { return res; }, json(b: any) { out.body = b; return res; } };
    for (const h of routes[key]) { let go = false; await h({ user, body, query }, res, () => { go = true; }); if (!go) break; }
    return out;
  };
  return { call, sent };
}
const admin = { id: 1, isAdmin: true };

test("without a token the page shows the one-time setup; only admins get in", async () => {
  const { call } = harness(undefined, {});
  assert.equal((await call("GET /api/admin/releases", { id: 2, role: "teacher" })).status, 403);
  const r = await call("GET /api/admin/releases", admin);
  assert.equal(r.body.ready, false); assert.deepEqual(r.body.steps, SETUP_STEPS);
  assert.match(SETUP_STEPS.join(" "), /Actions: Read and write/); assert.match(SETUP_STEPS.join(" "), /RELEASE_GITHUB_TOKEN/);
  const tf = await call("POST /api/admin/releases/testflight", admin);
  assert.equal(tf.status, 412); assert.equal(tf.body.code, "RELEASES_NOT_SET_UP");
});

test("with a token: changes, builds, and buttons that start TestFlight and App Review", async () => {
  const { call, sent } = harness("t", {
    "/commits?": { status: 200, body: [{ sha: "c".repeat(40), commit: { message: "Newest\n\nbody", author: { name: "A", date: "2026-12-22T19:00:00Z" } } }, { sha: "b".repeat(40), commit: { message: "Live one", author: { name: "A", date: "" } } }] },
    "arisetodo-signed-release.yml/runs": { status: 200, body: { workflow_runs: [{ id: 9, head_sha: "c".repeat(40), display_title: "Newest", status: "in_progress", conclusion: null, run_started_at: "", html_url: "https://github.com/x" }, { id: 8, head_sha: "b".repeat(40), display_title: "Live one", status: "completed", conclusion: "success" }] } },
    "app-store-submit.yml/runs": { status: 200, body: { workflow_runs: [] } },
    "/dispatches": { status: 204 },
  });
  const r = await call("GET /api/admin/releases", admin);
  assert.equal(r.body.ready, true);
  assert.deepEqual(r.body.commits.map((c: any) => [c.title, c.onWebsite, c.inTestflight]), [["Newest", false, false], ["Live one", true, true]]);
  assert.equal(r.body.testflight[0].state, "building");
  const tf = await call("POST /api/admin/releases/testflight", admin);
  assert.equal(tf.status, 200);
  const d = sent.find((s) => s.url.endsWith("/actions/workflows/arisetodo-signed-release.yml/dispatches"))!;
  assert.deepEqual(d.body, { ref: "master", inputs: { upload: "true" } });
  assert.equal((await call("POST /api/admin/releases/review", admin, { mode: "submit" })).status, 400, "submitting needs a confirm");
  const ok = await call("POST /api/admin/releases/review", admin, { mode: "submit", confirm: "submit", whatsNew: "New upgrade box" });
  assert.equal(ok.status, 200);
  const s = sent.filter((x) => x.url.endsWith("/actions/workflows/app-store-submit.yml/dispatches")).pop()!;
  assert.deepEqual(s.body, { ref: "master", inputs: { bundle: TODO_BUNDLE, mode: "submit", platform: "IOS", whats_new: "New upgrade box" } });
});

test("a token GitHub refuses says so in plain words", async () => {
  const { call } = harness("old", { "/commits?": { status: 401 }, "runs": { status: 401 } });
  const r = await call("GET /api/admin/releases", admin);
  assert.equal(r.status, 502); assert.match(r.body.message, /may have expired/);
});

test("the admin console has Releases; the server registers it", () => {
  assert.match(read("client/src/lib/adminSections.ts"), /\{ id: "releases", label: "Releases", icon: Rocket \}/);
  assert.match(read("client/src/pages/Admin.tsx"), /\{tab === "releases" && <Suspense[\s\S]*?<AdminReleases token=/);
  assert.match(read("server/routes.ts"), /registerReleaseRoutes\(app, authMiddleware, \{ token: \(\) => process\.env\.RELEASE_GITHUB_TOKEN \|\| process\.env\.GITHUB_TOKEN/);
  assert.match(read("client/src/components/admin/AdminReleases.tsx"), /data-testid="release-submit-confirm">Yes, send to App Review/);
});
