// Arise Arcade in the hubs (Dec 15, 2026): grown-ups' hub accounts play Arise Reader's games, against the computer or
// someone they already know in Arise, and never in a match with Reader's students.
import { ROAD_GAMES } from "../shared/arcade/roadTrip";
import { ADVENTURE_GAMES } from "../shared/arcade/adventure";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arcadePoolOf, mayChallenge, mayQuickMatch, mayTakeSeat, poolOfMatch } from "../shared/arcade/pools";
import { galleryName, isAddable, officeAppPlugin, pluginTotal, pluginsFor } from "../shared/pluginStore";
import { GAMES_FOLDER_ID, arcadePluginId, gameHref, gameOfApp, gameOfPlugin, gamePluginId, withGamesFolder, withoutGamesFolder } from "../shared/arcade/hubArcade";
import { lifeApps, workApps } from "../shared/todoPlan";
import { menuGroupOf } from "../shared/menuGroups";
import { GAMES } from "../shared/arcade/catalog";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const student = { role: "student" }, todo = { role: "todo" }, parent = { role: "parent" }, teacher = { role: "teacher" };

test("who plays where: students in Reader's pool, grown-ups' hub accounts in the hub pool", () => {
  assert.equal(arcadePoolOf(student), "reader");
  for (const u of [todo, parent, teacher, { role: "student", isAdmin: true }, { role: "admin", is_admin: true }]) assert.equal(arcadePoolOf(u), "hub", JSON.stringify(u));
  assert.equal(arcadePoolOf({ role: "student", is_eye_gaze_user: true }), null, "eye-gaze students have their own games");
  // The owner's admin account has eye-gaze on (Dec 16, 2026): grown-ups play whatever their settings.
  assert.equal(arcadePoolOf({ role: "admin", isAdmin: true, is_eye_gaze_user: true }), "hub");
  for (const role of ["todo", "parent", "teacher"]) assert.equal(arcadePoolOf({ role, is_eye_gaze_user: true }), "hub", role);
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

test("each game is its own plugin in every hub, and opens inside the hub (the owner, Dec 16, 2026)", () => {
  assert.equal(GAMES.length, 47, "every one of Arise Reader's arcade games");
  for (const hub of ["life", "work"] as const) {
    const list = pluginsFor(hub, { teacher: true });
    const games = list.filter((p) => p.tier === "game");
    assert.equal(games.length, GAMES.length + 1 + ROAD_GAMES.length + ADVENTURE_GAMES.length, `${hub}: the arcade's games, Haven City (tests/hub-city.test.ts), the Road trip games (tests/road-trip.test.ts) and the action games (tests/adventure-games.test.ts)`);
    for (const g of GAMES) {
      const p = officeAppPlugin(hub, gamePluginId(hub, g.id));
      assert.ok(p && games.includes(p), `${hub}: ${g.id}`);
      assert.equal(p!.name, g.name, "named for the game it is (Dec 29, 2026)");
      assert.equal(p!.category, "Games");
      assert.deepEqual(p!.target, { kind: "officeApp", id: gamePluginId(hub, g.id), href: gameHref(g.id) });
      assert.ok(isAddable(p!));
      assert.equal(gameOfPlugin(p!.id)?.id, g.id);
      assert.equal(gameOfApp(/app=([a-z0-9-]+)/.exec(gameHref(g.id))![1])?.id, g.id, "the link finds its game");
    }
    // The one all-games plugin is retired: only under Added, so anyone who has it can remove it.
    assert.ok(!list.some((p) => p.id === arcadePluginId(hub)));
    assert.ok(pluginsFor(hub, { teacher: true, includeRetired: true }).find((p) => p.id === arcadePluginId(hub))?.retired);
  }
  const pro = read("client/src/pages/ProApps.tsx");
  assert.match(pro, /if \(id === GAMES_PAGE_APP\) return .*<ArcadeApp onBack=\{onClose\} games=\{games \?\? \[\]\} onMoreGames=\{onMoreGames\} \/>/);
  assert.match(pro, /const game = gameOfApp\(id\);\n(?:  if \(game && is(?:AdventureGame|Roadside|RoadGame)\(game\.id\)\) return .*\n)*  if \(game && isWorldGame\(game\.id\)\) return .*\n  if \(game\) return .*<ArcadeApp key=\{id\} onBack=\{onClose\} only=\{game\.id\} \/>/);
  assert.match(read("server/arcadeMatches.ts"), /url: game \? gameHref\(game\.id\) : "#\/pro\?app=arcade"/, "a challenge opens that game");
});

test("games count toward the plugin total, and each one is one of Free's apps (Dec 22, 2026)", () => {
  assert.equal(pluginTotal(), new Set(["life", "work"].flatMap((h) => pluginsFor(h as "life", { teacher: true, arise: true }).filter((p) => !p.retired).map((p) => galleryName(p.name).toLowerCase()))).size);
  const names = new Set(pluginsFor("life", { teacher: true, arise: true }).filter((p) => !p.retired).map((p) => p.name.toLowerCase()));
  for (const g of GAMES) assert.ok(names.has(g.name.toLowerCase()), `${g.name} is counted`);
  assert.deepEqual(lifeApps({ family: { sheetsInstalled: ["life-game-four", "life-game-checkers", "life-office-doc"] } }).filter((x) => x.startsWith("sheets:")), ["sheets:life-game-four", "sheets:life-game-checkers", "sheets:life-office-doc"]);
  assert.deepEqual(workApps({ sheetsInstalled: ["work-game-four", "work-game-word-tiles"] }), ["sheets:work-game-four", "sheets:work-game-word-tiles"]);
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /\{premiumCount\} premium · \{miniCount\.toLocaleString\(\)\} mini<span className="block">\{gameCount\} games<\/span>/);
  assert.match(store, /const miniCount = live\.filter\(\(p\) => p\.tier === "mini"\)\.length;/);
  assert.match(store, /\(\["premium", "mini", "game"\] as const\)\.map/, "search and Added list games too");
});

test("the Plugin Store has an Arise Arcade section in every layout, with Add on each game", () => {
  const s = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(s, /data-testid="plugin-tier-btn-arcade"/, "the tabs");
  assert.match(s, /sideItem\("arcade", ARCADE_NAME, gameCount/, "the sidebar");
  assert.match(s, /c\("arcade", ARCADE_NAME/, "the quiet store's chips");
  assert.match(s, /sideSel === "arcade" \? arcadeSection\(\)/);
  assert.match(s, /\{arcOn \? <section aria-label=\{ARCADE_NAME\} data-testid="plugin-arcade">/);
  assert.match(s, /const ArcadeShelf = lazy\(/, "the cover art loads only when the section opens");
  assert.match(s, /<ArcadeShelf plugins=\{gamePlugins\} query=\{query\} ring=\{ring\} action=\{\(p\) => action\(p\)\} onOpen=\{\(p\) => setOpenId\(p\.id\)\} \/>/);
  assert.match(s, /const \[arcOn, setArcOn\] = useState\(initialSection === "arcade"\);/, "Get more games opens the store here");
  const shelf = read("client/src/components/arcade-hub/ArcadeShelf.tsx");
  assert.match(shelf, /\{action\(p\)\}/, "every game card has its own Add button");
});

test("added games sit under Games in every hub's menu", () => {
  assert.deepEqual(withGamesFolder([{ id: "f1", name: "Mine", items: ["a", "game-app-x"] }], ["game-app-x", "game-app-y"]),
    [{ id: "f1", name: "Mine", items: ["a"] }, { id: GAMES_FOLDER_ID, name: "Games", items: ["game-app-x", "game-app-y"] }]);
  assert.deepEqual(withGamesFolder([{ id: "f1", name: "Mine", items: ["a"] }], []), [{ id: "f1", name: "Mine", items: ["a"] }]);
  assert.deepEqual(withoutGamesFolder([{ id: GAMES_FOLDER_ID, name: "Games", items: [] }, { id: "f1", name: "Mine", items: [] }]), [{ id: "f1", name: "Mine", items: [] }]);
  for (const id of ["game-app-life-game-four", "x:game:work-game-four", "game:life-game-four", "games", "x:games"]) assert.equal(menuGroupOf(id, "Fourfall"), "Games", id);
  assert.equal(menuGroupOf("x:office:life-office-doc", "Arise Docs"), "Work & school");
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /const installedGames = installedApps\.filter\(\(p\) => isGamePluginId\(p\.id\)\);/);
  assert.match(life, /const lifeMenuFolders = withGamesFolder\(layout\.folders, installedGames\.map\(\(p\) => `game-app-\$\{p\.id\}`\)\);/, "phone menu and app drawer");
  assert.match(life, /folders=\{lifeMenuFolders\} onFolders=\{\(next\) => setLayout\(\{ \.\.\.layout, folders: withoutGamesFolder\(next\) \}\)\}/);
  assert.match(life, /lifeExtras\.set\("x:games", \{ label: GAMES_GROUP/, "the computer's menu");
  assert.match(life, /if \(raw === "x:games"\) return <Fragment key="x:games">/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /const myGames = myAddedApps\.filter\(\(p\) => isGamePluginId\(p\.id\)\);/);
  assert.match(work, /const menuFolders = withGamesFolder\(/, "the computer's menu");
  assert.match(work, /const drawerFolders = withGamesFolder\(layout\.folders, myGames\.map\(\(a\) => `game-app-\$\{a\.id\}`\)\);/, "the app drawer");
  assert.match(work, /folders=\{drawerFolders\} onFolders=\{\(next\) => setLayout\(\{ \.\.\.layout, folders: withoutGamesFolder\(next\) \}\)\}/);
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
  assert.match(app, /export default function ArcadeApp\(\{ onBack, only, games: added, onMoreGames \}/);
  assert.match(app, /data-testid="arcade-back"/);
  assert.match(app, /onBack \? onBack\(\) : window\.history\.back\(\)/);
  assert.match(readFileSync("client/src/pages/ProApps.tsx", "utf8"), /<ArcadeApp onBack=\{onClose\} \/>/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /<ProAppInHub id=\{kitOpen\.slice\(4\)\} onClose=\{closeApps\} games=\{myGameIds\} onMoreGames=/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /<ProAppInHub id=\{kitOpen\.slice\("in:pro:"\.length\)\} onClose=\{closeApps\} games=\{myGameIds\} onMoreGames=/);
});

test("hub games: full screen on every game, a quiet flat look, and plain words (the owner, Dec 16, 2026)", async () => {
  const app = readFileSync("client/src/components/arcade-hub/ArcadeApp.tsx", "utf8");
  assert.match(app, /<HubGameScreen\n\s+match=\{match\}/, "the hubs use their own game screen; Reader's kids keep theirs");
  const screen = readFileSync("client/src/components/arcade-hub/HubGameScreen.tsx", "utf8");
  assert.match(screen, /data-testid="axg-full"/, "a full-screen button on every game");
  assert.match(screen, /createPortal\(<div className="ax-hub axg-portal" style=\{carried as any\}>\{screen\}<\/div>, document\.body\)/, "full screen sits over the hub's bars");
  assert.match(screen, /document\.fullscreenEnabled && !document\.fullscreenElement\) root\.requestFullscreen/);
  const css = readFileSync("client/src/components/arcade-hub/hubGame.css", "utf8");
  assert.match(css, /\.axg-portal \{ position: fixed; inset: 0; z-index: 2147483000; \}/);
  const { plainWords } = await import("../client/src/components/arcade-hub/plainWords");
  assert.equal(plainWords("Tap one of your glowing pieces."), "Tap a piece that can move.");
  assert.equal(plainWords("Computer has answered. Your turn!"), "Computer has answered. Your move.");
  assert.equal(plainWords("You sank a ship of 3! 💥"), "You sank a ship of 3.");
  assert.equal(plainWords("Locked in! Waiting for Mom…"), "Locked in. Waiting for Mom.");
  assert.equal(plainWords("A ♠ 8 ♥ ♦ ♣ ● ○"), "A ♠ 8 ♥ ♦ ♣ ● ○", "card suits and the code game's marks stay");
  assert.ok(!/So close|sharper/.test(screen), "no cheering lines");
});
