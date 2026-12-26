// The server's answers while the plugin screenshots are taken (script/pluginShots/capture.mjs): the made-up
// sample person, their LifeHub and WorkHub, an Unlimited plan (so adding a plugin is never blocked), and
// sample data for the premium plugins (script/pluginShots/sampleData.json "api": path → answer).
// Nothing here reaches a real server or a real account.

export const SAMPLE_USER = {
  id: 4242, username: "alex.rivera", displayName: "Alex Rivera", email: "alex@example.com", isAdmin: false, role: "teacher",
  accountApproved: true, approvedByTeacher: true, assessmentPromptShown: true, mustChangePassword: false, profileComplete: true,
  firstName: "Alex", lastName: "Rivera", schoolName: "Maple Grove Elementary", grade: "4",
};
const PLAN = {
  unlimited: true, via: "subscription", endsAt: null, apps: { work: 0, life: 0, limit: null }, ai: { limit: 500, used: 12, left: 488 },
  priceCents: 499, yearlyCents: 4999, payment: true, paidByYou: true, paidProduct: "unlimited", allAccess: true, fairUse: "", trialDays: 0,
};

const json = (route, status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

/** The best match in data.api: the exact path, then the longest "prefix*" entry. */
function canned(api, method, path) {
  const exact = api[`${method} ${path}`] ?? (method === "GET" ? api[path] : undefined);
  if (exact !== undefined) return exact;
  let best = null, len = 0;
  for (const k of Object.keys(api)) {
    const [m, p] = k.includes(" ") ? k.split(" ") : ["GET", k];
    if (m !== method || !p.endsWith("*")) continue;
    const pre = p.slice(0, -1);
    if (path.startsWith(pre) && pre.length > len) { best = api[k]; len = pre.length; }
  }
  return best;
}

export async function sampleApi(route, plugin, data, state) {
  const req = route.request();
  const url = new URL(req.url());
  const path = url.pathname, method = req.method();
  if (path === "/api/me") return json(route, 200, SAMPLE_USER);
  if (path === "/api/todo-plan") return json(route, 200, PLAN);
  for (const [p, kind] of [["/api/arise-todo/workspace", "todo"], ["/api/teacher-hub/workspace", "work"]]) {
    if (path !== p) continue;
    if (method === "PUT") { try { state.workspaces[kind] = JSON.parse(req.postData() || "{}").workspace ?? state.workspaces[kind]; } catch { /* kept */ } return json(route, 200, { success: true, updatedAt: new Date().toISOString() }); }
    return json(route, 200, { workspace: state.workspaces[kind], updatedAt: "2026-12-11T12:00:00.000Z", seats: null });
  }
  let got = canned(data.api || {}, method, path);
  // The docs list is asked for one kind at a time (Docs, Sheets, Slides, Design).
  if (path === "/api/docs" && got?.docs && url.searchParams.get("kind")) got = { docs: url.searchParams.get("trash") ? [] : got.docs.filter((d) => d.kind === url.searchParams.get("kind")) };
  // An answer that is an error on purpose ("you're not in a family yet"): { __status, ...body }.
  if (got && typeof got === "object" && !Array.isArray(got) && got.__status) { const { __status, ...body } = got; return json(route, __status, body); }
  if (got !== null && got !== undefined) return json(route, 200, got);
  if (method !== "GET") return json(route, 200, { success: true, ok: true });
  (state.misses ??= new Set()).add(path);
  return json(route, 404, { message: "Not found" });
}
