// Arise Arcade's Action and adventure shelf (Dec 25, 2026, the owner: "add the other premium games from arise reader
// to arisetodo plugin arcade, like the racing one etc"). Run with: npx tsx --test tests/adventure-games.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ADVENTURE_GAMES, STANDALONE_FILE, isAdventureGame } from "../shared/arcade/adventure";
import { GAME_SHELF, HUB_GAMES, HUB_SHELF_ORDER, gameHref, gamePluginId } from "../shared/arcade/hubArcade";
import { coverScene, posterSvg } from "../shared/arcade/covers";
import { PLUGINS, pluginTier, searchPlugins } from "../shared/pluginStore";
import { todoLeavesOut } from "../script/todoBundle.mjs";
import { ownPractice, registerPaintballArenaRoutes } from "../server/paintballArena";
import { rooms } from "../server/paintballSim";
import { pluginShotUrls } from "../shared/pluginShotFiles";

const read = (f: string) => readFileSync(f, "utf8");

test("five of Arise Reader's premium games, each a premium game plugin in every hub, on their own shelf, with covers", () => {
  assert.deepEqual(ADVENTURE_GAMES.map((g) => g.title), ["Aurora Racers", "Prism Paintball", "Skybound Sprint", "Twinlight Run", "Chime of Aoren"]);
  assert.deepEqual(HUB_SHELF_ORDER.slice(0, 2), ["worlds", "action"]);
  assert.equal(GAME_SHELF.action.title, "Action and adventure");
  for (const g of ADVENTURE_GAMES) {
    assert.ok(g.premium && g.category === "action", g.id);
    assert.ok(HUB_GAMES.some((x) => x.id === g.id), g.id);
    assert.ok(coverScene(g.id), `${g.id} has a cover`);
    assert.match(posterSvg(g.id), new RegExp(g.title.toUpperCase().split(" ")[0]), `${g.id} poster has its title`);
    for (const hub of ["life", "work"] as const) {
      const p = PLUGINS.find((x) => x.id === gamePluginId(hub, g.id));
      assert.ok(p, `${hub}: ${g.id}`);
      assert.equal(pluginTier(p!), "game");
      assert.equal(p!.target.kind === "officeApp" && p!.target.href, gameHref(g.id));
      assert.match(p!.description, /One player, against the computer, full screen/);
      assert.ok(p!.features.includes("Premium"));
    }
  }
  // Real screenshots in the store (script/pluginShots/capture.mjs, from the built app), in both hubs.
  for (const g of ADVENTURE_GAMES) for (const hub of ["life", "work"]) {
    const urls = pluginShotUrls(gamePluginId(hub, g.id));
    assert.ok(urls.length >= 1, `${hub} ${g.id} has screenshots`);
    for (const u of urls) assert.ok(existsSync(`client/public${u}`), u);
  }
  assert.ok(searchPlugins(PLUGINS.filter((p) => p.hub === "life"), "racing").some((p) => p.id === "life-game-aurora-racers"));
  assert.ok(searchPlugins(PLUGINS.filter((p) => p.hub === "work"), "paintball").some((p) => p.id === "work-game-prism-paintball"));
});

test("each opens full screen over the hub, from the store and from Your games, with Back to the hub", () => {
  const pro = read("client/src/pages/ProApps.tsx");
  assert.match(pro, /if \(game && isAdventureGame\(game\.id\)\) return .*<AdventureGame key=\{id\} gameId=\{game\.id\} onExit=\{onClose\} \/>/);
  const arcade = read("client/src/components/arcade-hub/ArcadeApp.tsx");
  assert.match(arcade, /isAdventureGame\(road\) \? <AdventureGame gameId=\{road\} onExit=\{\(\) => setRoad\(null\)\} \/>/);
  const shell = read("client/src/components/adventure/AdventureGame.tsx");
  assert.match(shell, /fixed inset-0 z-\[700\]/);
  assert.match(shell, /createPortal\(body, document\.body\)/);
  assert.match(shell, /<AuroraRally hub onExit=\{exit\} \/>/);
  assert.match(shell, /<PaintballArena hub onExit=\{exit\} \/>/);
  assert.match(shell, /<SkyboundSprint hub onExit=\{exit\} \/>/);
  assert.match(shell, /<StandaloneGame file=\{file\}/);
  assert.deepEqual(STANDALONE_FILE, { twinlight: "twinlight-run", aoren: "chime-of-aoren" });
  for (const f of Object.values(STANDALONE_FILE)) assert.ok(existsSync(`client/public/standalone/${f}.html`), f);
  assert.equal(isAdventureGame("aurora_racers"), true);
  assert.equal(isAdventureGame("road_mix"), false);
});

test("in the hubs nobody is ever matched with Arise Reader's students: no Race online, no Play now, no open rooms", () => {
  const race = read("client/src/pages/AuroraRally.tsx");
  assert.match(race, /\{!hub && <button onClick=\{onOnline\}/);
  assert.match(race, /\{view === "online" && !hub && <OnlineMenu/);
  assert.match(race, /\{view === "lobby" && online && !hub && \(/);
  const pb = read("client/src/pages/PaintballArena.tsx");
  assert.match(pb, /\{!props\.hub && <div>\n\s+<button disabled=\{busy\} onClick=\{props\.onQuick\}/, "Play now and the open rooms are left out");
  assert.match(pb, /\{!props\.hub && <>\n\s+<div className="mt-3 grid grid-cols-2 gap-2">/, "Open room, Private room and Join are left out");
  assert.match(pb, /if \(view !== "menu" \|\| !token \|\| hub\) return;/, "the hubs never ask for the list of open rooms");
  for (const f of ["AuroraRally", "PaintballArena", "SkyboundSprint", "StandaloneGame"]) assert.match(read(`client/src/pages/${f}.tsx`), /onExit/, f);
});

test("Prism Paintball: any account can play its own practice room; live matches and joining stay for students", async () => {
  const routes: { method: string; path: string; handlers: any[] }[] = [];
  const app: any = { get: (path: string, ...h: any[]) => routes.push({ method: "GET", path, handlers: h }), post: (path: string, ...h: any[]) => routes.push({ method: "POST", path, handlers: h }) };
  registerPaintballArenaRoutes(app, ((_req: any, _res: any, next: any) => next()) as any);
  const call = (method: string, path: string, user: any, body: any = {}, params: any = {}) => {
    const r = routes.find((x) => x.method === method && x.path === path)!;
    let status = 200, json: any = null;
    const res: any = { set() { return res; }, status(n: number) { status = n; return res; }, json(j: any) { json = j; return res; } };
    const req: any = { method, path: path.replace(":code", params.code ?? ""), route: { path }, params, body, user };
    const run = (i: number) => { if (i < r.handlers.length) r.handlers[i](req, res, () => run(i + 1)); };
    run(0);
    return { status, json };
  };
  const parent = { id: 9101, role: "parent", displayName: "Alex" };
  // Practice: allowed, a private room with only computer players.
  const made = call("POST", "/api/paintball/rooms", parent, { practice: true, botLevel: "easy" });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const code = made.json.meta.code;
  const room = rooms.get(code)!;
  assert.equal(room.practice, true);
  assert.deepEqual(room.players.filter((p) => !p.bot).map((p) => p.id), [9101]);
  assert.equal(call("GET", "/api/paintball/rooms/:code", parent, {}, { code }).status, 200, "plays in it");
  // Not allowed: live matches, open rooms, the list of rooms, joining.
  assert.equal(call("POST", "/api/paintball/rooms", parent, { practice: false }).status, 403);
  assert.equal(call("POST", "/api/paintball/queue", parent).status, 403);
  assert.equal(call("GET", "/api/paintball/lobbies", parent).status, 403);
  assert.equal(call("POST", "/api/paintball/rooms/:code/join", parent, {}, { code }).status, 403);
  // Someone else's practice room: not theirs.
  assert.equal(ownPractice({ method: "GET", route: { path: "/api/paintball/rooms/:code" }, params: { code }, user: { id: 1 } }), false);
  assert.equal(call("POST", "/api/paintball/rooms/:code/leave", parent, {}, { code }).status, 200, "leaving is always fine");
  for (const r of [...rooms.keys()]) rooms.delete(r);
});

test("the To Do app has them inside, for real: the pages and the standalone games are no longer left out", () => {
  for (const f of ["client/src/pages/AuroraRally.tsx", "client/src/pages/PaintballArena.tsx", "client/src/pages/SkyboundSprint.tsx", "client/src/pages/StandaloneGame.tsx"]) assert.equal(todoLeavesOut(f), false, f);
  for (const f of ["client/src/pages/UltimateChess.tsx", "client/src/pages/MidnightMystery.tsx", "client/src/pages/BoardGameWorld.tsx"]) assert.equal(todoLeavesOut(f), true, `${f} is played with readers: still left out`);
  const dir = mkdtempSync(join(tmpdir(), "todo-adv-"));
  const out = join(dir, "public");
  mkdirSync(join(out, "standalone"), { recursive: true });
  writeFileSync(join(out, "index.html"), "<!doctype html><title>Todo Super App</title>");
  for (const f of Object.values(STANDALONE_FILE)) writeFileSync(join(out, "standalone", `${f}.html`), read(`client/public/standalone/${f}.html`));
  execFileSync("bash", [".github/scripts/prune_todo_bundle.sh", out]);
  for (const f of Object.values(STANDALONE_FILE)) assert.equal(existsSync(join(out, "standalone", `${f}.html`)), true, `${f} stays in the app`);
});
