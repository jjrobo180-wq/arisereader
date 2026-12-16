// Arise Arcade in the hubs (Dec 15, 2026): grown-ups' hub accounts play Arise Reader's games, against the computer or
// someone they already know in Arise, and never in a match with Reader's students.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arcadePoolOf, mayChallenge, mayQuickMatch, mayTakeSeat, poolOfMatch } from "../shared/arcade/pools";
import { PLUGINS, officeAppPlugin, pluginsFor } from "../shared/pluginStore";
import { arcadePluginId, ARCADE_HREF } from "../shared/arcade/hubArcade";
import { GAMES } from "../shared/arcade/catalog";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const student = { role: "student" }, todo = { role: "todo" }, parent = { role: "parent" }, teacher = { role: "teacher" };

test("who plays where: students in Reader's pool, grown-ups' hub accounts in the hub pool", () => {
  assert.equal(arcadePoolOf(student), "reader");
  for (const u of [todo, parent, teacher, { role: "student", isAdmin: true }, { role: "admin", is_admin: true }]) assert.equal(arcadePoolOf(u), "hub", JSON.stringify(u));
  assert.equal(arcadePoolOf({ role: "student", is_eye_gaze_user: true }), null, "eye-gaze students have their own games");
  assert.equal(arcadePoolOf({ role: "aac" }), null);
  assert.equal(arcadePoolOf(null), null);
  assert.equal(poolOfMatch({}), "reader", "matches from before Dec 15 are readers'");
  assert.equal(poolOfMatch({ pool: "hub" }), "hub");
});

test("a grown-up and a student can never end up in one match", () => {
  // Challenges: never across pools, whatever the people list says.
  assert.equal(mayChallenge("hub", student, true), false);
  assert.equal(mayChallenge("reader", todo, true), false);
  assert.equal(mayChallenge("reader", parent, false), false);
  // Seats: a student can't take a hub match's seat even if it names them; a grown-up can't take a reader's.
  assert.equal(mayTakeSeat("reader", { pool: "hub", invitee: 7 }, 7), false);
  assert.equal(mayTakeSeat("hub", {}, 7), false);
  assert.equal(mayTakeSeat("hub", { invitee: 7 }, 7), false, "an old reader challenge stays a reader's");
});

test("hub people play only the computer or someone they already know", () => {
  assert.equal(mayChallenge("hub", todo, true), true);
  assert.equal(mayChallenge("hub", parent, false), false, "not someone they don't know");
  assert.equal(mayTakeSeat("hub", { pool: "hub", invitee: 7 }, 7), true);
  assert.equal(mayTakeSeat("hub", { pool: "hub", invitee: 8 }, 7), false);
  assert.equal(mayTakeSeat("hub", { pool: "hub" }, 7), false, "no open tables for strangers");
  assert.equal(mayQuickMatch("hub"), false);
  // Readers keep everything they had.
  assert.equal(mayQuickMatch("reader"), true);
  assert.equal(mayTakeSeat("reader", {}, 7), true);
  assert.equal(mayChallenge("reader", student, false), true);
});

test("the match server uses those rules everywhere and gives hub matches no Reader rewards", () => {
  const s = read("server/arcadeMatches.ts");
  assert.doesNotMatch(s, /studentOnly/);
  assert.equal((s.match(/const pool = playerPool\(req, res\); if \(!pool\) return;/g) || []).length, 7, "every route checks the pool");
  assert.match(s, /if \(pool === "reader"\) \{\s*const access = await deps\.getClubAccess/);
  assert.match(s, /if \(!mayTakeSeat\(pool, st, userId\)\)/);
  assert.match(s, /if \(!mayChallenge\(pool, target, known\)\)/);
  assert.match(s, /deps\.peopleOf\?\.\(userId\)/);
  assert.match(s, /if \(!mayQuickMatch\(pool\)\)/);
  assert.match(s, /if \(poolOfMatch\(row\.state\) !== pool\) return false;/, "the lobby shows only your own pool");
  assert.match(s, /tables: pool === "reader" \?/);
  assert.match(s, /if \(poolOfMatch\(state\) === "hub"\) \{[^}]*rewards: \{ 1: \{ coins: false, points: false \}/, "no coins or leaderboard points");
  assert.match(read("server/routes.ts"), /registerClubAriseRoutes\(app, authMiddleware, \{ peopleOf: \(userId\) => chatPeopleOf\(arcadeKv, userId\), notify:/);
});

test("Arise Arcade is a premium plugin in every hub and opens inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = officeAppPlugin(hub, arcadePluginId(hub));
    assert.ok(p, hub);
    assert.equal(p!.name, "Arise Arcade");
    assert.deepEqual(p!.target, { kind: "officeApp", id: arcadePluginId(hub), href: ARCADE_HREF });
    assert.equal(p!.tier, "premium");
    assert.ok(pluginsFor(hub, { teacher: true }).some((x) => x.id === p!.id));
  }
  assert.ok(PLUGINS.every((p) => !/arcade/i.test(p.id) || p.target.kind === "officeApp"));
  assert.match(read("client/src/pages/ProApps.tsx"), /if \(id === "arcade"\) return <Suspense fallback=.*Opening Arise Arcade.*<ArcadeApp onBack={onClose} \/><\/Suspense>;/);
  assert.equal(GAMES.length, 47, "every one of Arise Reader's arcade games");
});

test("the Plugin Store has an Arise Arcade section in every layout", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /data-testid="plugin-tier-btn-arcade"/, "the tabs");
  assert.match(s, /sideItem\("arcade", ARCADE_NAME/, "the sidebar");
  assert.match(s, /c\("arcade", ARCADE_NAME/, "the quiet store's chips");
  assert.match(s, /sideSel === "arcade" \? arcadeSection\(\)/);
  assert.match(s, /\{arcOn \? <section aria-label=\{ARCADE_NAME\} data-testid="plugin-arcade">/);
  assert.match(s, /const ArcadeShelf = lazy\(/, "the cover art loads only when the section opens");
  assert.match(s, /sessionStorage\.setItem\(ARCADE_START_KEY, id\)/, "a game opens Arise Arcade on it");
});

test("the arcade wears the hub's theme: the look, then the hub theme, then night mode", () => {
  const css = read("client/src/components/arcade-hub/arcadeHub.css");
  assert.match(css, /--hb: var\(--an-bg, var\(--hub-bg, var\(--axh-bg\)\)\);/);
  assert.match(css, /--ha: var\(--an-violet, var\(--hub-accent, var\(--axh-accent\)\)\);/);
  assert.match(css, /:is\(\.todo-night, \.hub-night, \.hub-look-dark\) \.ax-hub \{/);
  assert.match(css, /--ax-night: var\(--hb\);/, "every arcade screen reads the hub's colors");
  assert.match(css, /\.ax-hub \.ax-root \{ z-index: 1; background: var\(--hb\) !important; background-image: none !important; \}/, "no neon carpet");
  assert.match(css, /\.ax-hub \.ax-rewards \{ display: none; \}/);
  const app = read("client/src/components/arcade-hub/ArcadeApp.tsx");
  assert.match(app, /className="ax-hub ax-hub-stage"/);
  assert.match(app, /className="ax-hub ax-home"/);
});

test("the Arcade has a Back button that closes it in every hub (the owner, Dec 16, 2026)", () => {
  const app = readFileSync("client/src/components/arcade-hub/ArcadeApp.tsx", "utf8");
  assert.match(app, /export default function ArcadeApp\(\{ onBack \}/);
  assert.match(app, /data-testid="arcade-back"/);
  assert.match(app, /onBack \? onBack\(\) : window\.history\.back\(\)/);
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /<ArcadeApp onBack=\{onClose\} \/>/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /<ProAppInHub id=\{kitOpen\.slice\(4\)\} onClose=\{closeApps\} \/>/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /<ProAppInHub id=\{kitOpen\.slice\("in:pro:"\.length\)\} onClose=\{closeApps\} \/>/);
});
