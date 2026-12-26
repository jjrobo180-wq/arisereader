// Releases (Dec 22, 2026, the owner: "what can you build to make me less or non dependent on you even to the launch
// and deploy testflight"). The admin console's Releases page: what changed, what the website runs, the To Do app's
// TestFlight builds and App Review, with buttons that start the same GitHub workflows a developer would:
//  - "Send to TestFlight": .github/workflows/arisetodo-signed-release.yml with upload (every master push does it too)
//  - "Check the App Store listing" / "Submit for App Review": .github/workflows/app-store-submit.yml
// It needs a GitHub token on the server (RELEASE_GITHUB_TOKEN, else GITHUB_TOKEN) that may run this repository's
// Actions. Without one the page says how to add it. Admins only.
import type { Express, RequestHandler } from "express";

export const RELEASE_REPO = "jjrobo180-wq/arisereader";
export const TODO_BUNDLE = "com.arisereader.arisetodo";
export const TESTFLIGHT_WORKFLOW = "arisetodo-signed-release.yml";
export const REVIEW_WORKFLOW = "app-store-submit.yml";
export const WHATS_NEW_MAX = 4000;

export type ReleaseDeps = {
  token(): string | undefined;
  fetch: typeof fetch;
  now(): number;
  /** The commit this server runs (server/version.ts). */
  liveCommit(): string;
};

export type Commit = { sha: string; short: string; title: string; author: string; at: string; onWebsite: boolean; inTestflight: boolean };
export type Run = { id: number; sha: string; title: string; status: string; conclusion: string | null; at: string; url: string; state: RunState };
export type RunState = "waiting" | "building" | "done" | "failed" | "cancelled";

/** A GitHub run in plain words. */
export function runState(status: string, conclusion: string | null): RunState {
  if (status !== "completed") return status === "in_progress" ? "building" : "waiting";
  return conclusion === "success" ? "done" : conclusion === "cancelled" || conclusion === "skipped" ? "cancelled" : "failed";
}

/**
 * Which of the newest commits (newest first) are on the website and in a finished TestFlight build. A commit is in
 * when it is the live (or built) one or older than it: master only moves forward.
 */
export function markCommits(list: Omit<Commit, "onWebsite" | "inTestflight">[], live: string, built: string | null): Commit[] {
  const at = (sha: string | null) => (sha ? list.findIndex((c) => c.sha === sha || c.sha.startsWith(sha) || sha.startsWith(c.sha)) : -1);
  const liveAt = at(live), builtAt = at(built);
  return list.map((c, i) => ({ ...c, onWebsite: liveAt >= 0 && i >= liveAt, inTestflight: builtAt >= 0 && i >= builtAt }));
}

export const cleanWhatsNew = (v: unknown) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").trim().slice(0, WHATS_NEW_MAX);

export const SETUP_STEPS = [
  "On github.com, open Settings › Developer settings › Personal access tokens › Fine-grained tokens, and choose Generate new token.",
  `Repository access: Only select repositories › ${RELEASE_REPO}.`,
  "Permissions › Repository permissions: Actions: Read and write, Contents: Read-only. Give it an expiry date you'll remember.",
  "In Render, open the arisereader service › Environment, add RELEASE_GITHUB_TOKEN with the token as its value, and save. The server restarts by itself.",
];

export function registerReleaseRoutes(app: Express, auth: RequestHandler, deps: ReleaseDeps): void {
  const admin = (req: any, res: any) => { if (!req.user?.isAdmin) { res.status(403).json({ message: "Admin access required." }); return false; } return true; };
  const gh = async (path: string, init: RequestInit = {}) => {
    const token = deps.token();
    if (!token) throw Object.assign(new Error("not set up"), { status: 412 });
    const r = await deps.fetch(`https://api.github.com/repos/${RELEASE_REPO}${path}`, {
      ...init,
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "arise-releases", ...(init.body ? { "Content-Type": "application/json" } : {}) },
      signal: AbortSignal.timeout(15_000),
    });
    if (r.status === 204) return null;
    const body: any = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body?.message || `GitHub answered ${r.status}`), { status: r.status });
    return body;
  };
  const fail = (res: any, e: any, doing: string) => {
    const s = Number(e?.status) || 500;
    if (s === 412) return res.status(412).json({ code: "RELEASES_NOT_SET_UP", message: "Releases aren't set up yet: the server needs a GitHub token.", steps: SETUP_STEPS });
    if (s === 401) return res.status(502).json({ message: "GitHub didn't accept the token. It may have expired: make a new one (the steps are on this page) and replace RELEASE_GITHUB_TOKEN in Render.", steps: SETUP_STEPS });
    if (s === 403 || s === 404) return res.status(502).json({ message: "The GitHub token can't do that. Give it Actions: Read and write on this repository.", steps: SETUP_STEPS });
    console.error(`[releases] ${doing} failed:`, e?.message);
    return res.status(502).json({ message: `Couldn't ${doing}. GitHub said: ${String(e?.message || "no answer").slice(0, 200)}` });
  };
  const runs = async (workflow: string, n: number): Promise<Run[]> => {
    const d = await gh(`/actions/workflows/${workflow}/runs?branch=master&per_page=${n}`);
    return (d?.workflow_runs || []).map((w: any) => ({
      id: Number(w.id), sha: String(w.head_sha || ""), title: String(w.display_title || "").split("\n")[0].slice(0, 140),
      status: String(w.status || ""), conclusion: w.conclusion ?? null, at: String(w.run_started_at || w.created_at || ""), url: String(w.html_url || ""),
      state: runState(String(w.status || ""), w.conclusion ?? null),
    }));
  };
  let kept: { at: number; body: any } | null = null;

  app.get("/api/admin/releases", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    res.set("Cache-Control", "no-store");
    if (!deps.token()) return res.json({ ready: false, steps: SETUP_STEPS, website: { commit: deps.liveCommit() } });
    if (kept && deps.now() - kept.at < 15_000 && req.query?.fresh !== "1") return res.json(kept.body);
    try {
      const [commits, testflight, review] = await Promise.all([gh("/commits?sha=master&per_page=20"), runs(TESTFLIGHT_WORKFLOW, 6), runs(REVIEW_WORKFLOW, 4)]);
      const list = (commits || []).map((c: any) => ({ sha: String(c.sha), short: String(c.sha).slice(0, 7), title: String(c.commit?.message || "").split("\n")[0].slice(0, 140), author: String(c.commit?.author?.name || ""), at: String(c.commit?.author?.date || "") }));
      const built = testflight.find((r) => r.state === "done")?.sha ?? null;
      const body = { ready: true, website: { commit: deps.liveCommit() }, commits: markCommits(list, deps.liveCommit(), built), testflight, review, bundle: TODO_BUNDLE };
      kept = { at: deps.now(), body };
      res.json(body);
    } catch (e) { return fail(res, e, "read the releases"); }
  });

  app.post("/api/admin/releases/testflight", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    try {
      await gh(`/actions/workflows/${TESTFLIGHT_WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "master", inputs: { upload: "true" } }) });
      kept = null;
      res.json({ ok: true, message: "The To Do app is building for TestFlight. It takes about 20 minutes; it shows up in TestFlight a little after that." });
    } catch (e) { return fail(res, e, "start the TestFlight build"); }
  });

  app.post("/api/admin/releases/review", auth, async (req: any, res) => {
    if (!admin(req, res)) return;
    const mode = req.body?.mode === "submit" ? "submit" : "check";
    if (mode === "submit" && req.body?.confirm !== "submit") return res.status(400).json({ message: "Confirm that you want to send the newest TestFlight build to App Review." });
    const whatsNew = cleanWhatsNew(req.body?.whatsNew);
    try {
      await gh(`/actions/workflows/${REVIEW_WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "master", inputs: { bundle: TODO_BUNDLE, mode, platform: "IOS", whats_new: whatsNew } }) });
      kept = null;
      res.json({ ok: true, message: mode === "submit" ? "Sending the newest TestFlight build to App Review. Apple usually answers within a day or two." : "Checking the App Store listing. The result shows below in a minute." });
    } catch (e) { return fail(res, e, mode === "submit" ? "submit for App Review" : "check the App Store listing"); }
  });
}
