// Arise Arcade's real server code (server/arcadeMatches.ts), run end to end: the real routes in a real Express app,
// talking through the real Supabase client to a stand-in database on this computer that answers the way Supabase's
// REST API does, with club_arise_matches' real columns. Accounts are shaped like real ones (server/storage.ts mapUser):
// the owner's admin account has eye-gaze on, which once closed the arcade to it ("The arcade isn't open on this
// account", Dec 16, 2026). Nothing here reaches a real server.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";

type Row = Record<string, any>;
const tables: Record<string, Row[]> = {
  users: [
    { id: 1, role: "admin", is_admin: true, is_eye_gaze_user: true, display_name: "Owner", username: "owner", total_points: 0 },
    { id: 954, role: "todo", is_admin: false, is_eye_gaze_user: false, display_name: "Jamie", username: "jamie", total_points: 0 },
    { id: 952, role: "parent", is_admin: false, is_eye_gaze_user: false, display_name: "Mom", username: "mom", total_points: 0 },
    { id: 126, role: "teacher", is_admin: false, is_eye_gaze_user: false, display_name: "Ms. Lee", username: "lee", total_points: 0 },
    { id: 500, role: "student", is_admin: false, is_eye_gaze_user: false, display_name: "Reader Kid", username: "kid", total_points: 0 },
    { id: 501, role: "student", is_admin: false, is_eye_gaze_user: true, display_name: "Gaze Kid", username: "gaze", total_points: 0 },
  ],
  club_arise_matches: [],
};
const asUser = (id: number) => { const r = tables.users.find((u) => u.id === id)!; return { id: r.id, role: r.role, isAdmin: r.is_admin, is_eye_gaze_user: r.is_eye_gaze_user, username: r.username, displayName: r.display_name }; };

// ─── A small stand-in for Supabase's REST API (PostgREST) ────────────────────
const field = (row: Row, key: string) => { const m = /^(\w+)->>(\w+)$/.exec(key); if (!m) return row[key]; const v = row[m[1]]?.[m[2]]; return v == null ? null : String(v); };
function matches(row: Row, key: string, spec: string): boolean {
  // or=(player1_id.eq.954,player2_id.eq.954): any one of them.
  if (key === "or") return spec.replace(/^\(|\)$/g, "").split(",").some((part) => { const j = part.indexOf("."); return matches(row, part.slice(0, j), part.slice(j + 1)); });
  const i = spec.indexOf("."); const op = spec.slice(0, i), raw = spec.slice(i + 1); const v = field(row, key);
  const cmp = (a: any, b: string) => (typeof a === "number" ? a - Number(b) : String(a ?? "").localeCompare(b));
  switch (op) {
    case "eq": return String(v) === raw; case "neq": return String(v) !== raw;
    case "gte": return cmp(v, raw) >= 0; case "gt": return cmp(v, raw) > 0; case "lte": return cmp(v, raw) <= 0; case "lt": return cmp(v, raw) < 0;
    case "in": return raw.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(v));
    case "is": return raw === "null" ? v == null : String(v) === raw;
    default: throw new Error(`stand-in database: no ${op}`);
  }
}
const COLUMNS: Record<string, Row> = { club_arise_matches: { status: "waiting", player2_id: null, state: {}, winner_id: null, rewards_awarded: false } };
let db: Server;
before(async () => {
  db = createServer(async (req, res) => { try { await answer(req, res); } catch (e: any) { res.writeHead(500, { "content-type": "application/json" }); res.end(JSON.stringify({ message: String(e?.message), code: "XX000" })); } }).listen(0);
  async function answer(req: any, res: any) {
    const url = new URL(req.url!, "http://x"); const table = url.pathname.replace(/^\/rest\/v1\//, "");
    let body = ""; for await (const c of req) body += c;
    const filters = [...url.searchParams].filter(([k]) => !["select", "order", "limit", "columns"].includes(k));
    const pick = () => (tables[table] ||= []).filter((r) => filters.every(([k, s]) => matches(r, k, s)));
    let out: Row[];
    if (req.method === "GET") {
      out = pick(); const order = url.searchParams.get("order");
      if (order) { const [k, dir] = order.split("."); out = [...out].sort((a, b) => (String(a[k]) < String(b[k]) ? -1 : 1) * (dir === "desc" ? -1 : 1)); }
      const limit = Number(url.searchParams.get("limit") || 0); if (limit) out = out.slice(0, limit);
    } else if (req.method === "POST") {
      const now = new Date().toISOString();
      out = ([] as Row[]).concat(JSON.parse(body)).map((r) => ({ id: randomUUID(), created_at: now, updated_at: now, ...COLUMNS[table], ...r }));
      (tables[table] ||= []).push(...out);
    } else if (req.method === "PATCH") {
      const patch = JSON.parse(body); out = pick(); for (const r of out) Object.assign(r, structuredClone(patch));
    } else { res.writeHead(405); res.end(); return; }
    const one = String(req.headers.accept || "").startsWith("application/vnd.pgrst.object+json");
    if (one && out.length !== 1) { res.writeHead(406, { "content-type": "application/json" }); res.end(JSON.stringify({ code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: "", hint: null })); return; }
    res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(one ? out[0] : out));
  }
  await new Promise((ok) => db.once("listening", ok));
  process.env.SUPABASE_URL = `http://127.0.0.1:${(db.address() as AddressInfo).port}`;
  process.env.SUPABASE_ANON_KEY = "test"; process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
  await startApi();
});

// ─── The real routes ─────────────────────────────────────────────────────────
let api: Server; let base = "";
const notified: { userId: number; url: string }[] = [];
const access: number[] = [];
async function startApi() {
  const express = (await import("express")).default;
  const { registerArcadeMatchRoutes } = await import("../server/arcadeMatches");
  const app = express(); app.use(express.json());
  const auth = (req: any, _res: any, next: any) => { req.user = asUser(Number(req.headers["x-test-user"])); next(); };
  const isStudent = (u: any) => !!u && !u.isAdmin && u.role === "student" && !u.is_eye_gaze_user; // server/clubArise.ts
  registerArcadeMatchRoutes(app as any, auth, {
    isStudent,
    getClubAccess: async (userId) => { access.push(userId); return { allowed: true, dailyRemaining: null }; },
    peopleOf: async (userId) => (userId === 954 ? [{ id: 952, name: "Mom" }] : userId === 952 ? [{ id: 954, name: "Jamie" }] : []),
    notify: async (userId, m) => { notified.push({ userId, url: m.url }); },
  });
  api = app.listen(0); await new Promise((ok) => api.once("listening", ok));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
}
after(() => { api?.close(); db?.close(); });

async function call(user: number, method: string, path: string, body?: unknown) {
  const r = await fetch(base + path, { signal: AbortSignal.timeout(10_000), method, headers: { "content-type": "application/json", "x-test-user": String(user) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() as any };
}
/** Plays a whole game against the computer, the player's moves chosen by the engine's own computer player. */
async function playOut(user: number, gameId: string) {
  const { ENGINES } = await import("../shared/arcade/registry");
  const start = await call(user, "POST", "/api/club-arise/matches/join", { gameType: gameId, computer: true, level: 1 });
  assert.equal(start.status, 200, `${user} starts ${gameId}: ${JSON.stringify(start.body)}`);
  let m = start.body; let guard = 0;
  while (m.status === "active" && guard++ < 400) {
    if (!m.yourTurn) { m = (await call(user, "GET", `/api/club-arise/matches/${m.id}`)).body; continue; }
    const row = tables.club_arise_matches.find((r) => r.id === m.id)!;
    const move = ENGINES[gameId].ai(row.state.g, m.seat, 2 as any);
    const r = await call(user, "POST", `/api/club-arise/matches/${m.id}/action`, { move, v: m.v });
    assert.equal(r.status, 200, `${gameId} move: ${JSON.stringify(r.body)}`);
    m = r.body;
  }
  return m;
}

test("every kind of real account gets in: grown-ups to the hub arcade, Reader's students to theirs", async () => {
  for (const id of [1, 954, 952, 126]) {
    const r = await call(id, "GET", "/api/club-arise/lobby");
    assert.equal(r.status, 200, `account ${id}: ${JSON.stringify(r.body)}`);
    assert.deepEqual(r.body.tables, [], "no open tables with strangers in the hub arcade");
  }
  assert.equal((await call(500, "GET", "/api/club-arise/lobby")).status, 200, "a Reader student");
  assert.equal((await call(501, "GET", "/api/club-arise/lobby")).status, 403, "Reader's eye-gaze students have their own games, as before");
});

test("the owner's admin account (eye-gaze on) plays a whole game against the computer, with no coins or points", async () => {
  const end = await playOut(1, "tictactoe");
  assert.equal(end.status, "finished");
  const row = tables.club_arise_matches.find((r) => r.id === end.id)!;
  assert.equal(row.state.pool, "hub");
  assert.equal(tables.users.find((u) => u.id === 1)!.total_points, 0, "no leaderboard points for hub games");
  assert.ok(!access.includes(1), "no book-quiz arcade time for grown-ups");
});

test("To Do, parent and teacher accounts play several kinds of games to the end", async () => {
  for (const [user, game] of [[954, "four"], [952, "nim"], [126, "pig"]] as const) {
    const end = await playOut(user, game);
    assert.equal(end.status, "finished", `${user} ${game}`);
  }
});

test("a grown-up challenges someone they know, who is told and can accept; never a stranger or a student", async () => {
  notified.length = 0;
  const sent = await call(954, "POST", "/api/club-arise/matches/join", { gameType: "checkers", inviteUserId: 952 });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  assert.equal(sent.body.status, "waiting");
  assert.deepEqual(notified, [{ userId: 952, url: "#/pro?app=game-checkers" }], "Mom gets a notification that opens Kingmaker");
  await call(954, "GET", `/api/club-arise/matches/${sent.body.id}`); // Jamie is on the waiting screen
  const lobby = await call(952, "GET", "/api/club-arise/lobby");
  assert.equal(lobby.body.invites.length, 1, "Mom sees the challenge");
  const accepted = await call(952, "POST", "/api/club-arise/matches/join", { gameType: "checkers", matchId: sent.body.id });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.status, "active");
  assert.equal((await call(126, "POST", "/api/club-arise/matches/join", { gameType: "checkers", inviteUserId: 952 })).status, 404, "a stranger");
  assert.equal((await call(954, "POST", "/api/club-arise/matches/join", { gameType: "checkers", inviteUserId: 500 })).status, 404, "a student");
  assert.equal((await call(954, "POST", "/api/club-arise/matches/join", { gameType: "checkers" })).status, 400, "no matches with strangers");
});

test("Reader's students still play as before (their arcade time, open tables)", async () => {
  const end = await playOut(500, "tictactoe");
  assert.equal(end.status, "finished");
  assert.ok(access.includes(500), "a student's arcade time is still checked");
  assert.notEqual(tables.club_arise_matches.find((r) => r.id === end.id)!.state.pool, "hub");
});
