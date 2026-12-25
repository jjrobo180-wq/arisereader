// Haven City as a game plugin in the hubs (Dec 21, 2026, the owner: "place the game I made for arisereader, the gta
// real world type game and make it into a plugin- under plugin store arcade"). Its own city for grown-ups, apart from
// Arise Reader's students, where you only see the people you know.
import { ROAD_GAMES } from "../shared/arcade/roadTrip";
import { ADVENTURE_GAMES } from "../shared/arcade/adventure";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HUB_CITY_API, HUB_CITY_LOOKS, hubCityLook, hubCityPlaceShown, hubCitySpotOpen, visibleInHubCity } from "../shared/city/hubCity";
import { GAME_SHELF, GAME_SHELVES, HAVEN_CITY, HUB_GAMES, HUB_SHELF_ORDER, gameOfApp, gameOfPlugin, gamePluginId, isGamePluginId, isWorldGame } from "../shared/arcade/hubArcade";
import { GAMES } from "../shared/arcade/catalog";
import { PLUGINS, pluginShelf, pluginTier } from "../shared/pluginStore";
import { coverScene, posterSvg } from "../shared/arcade/covers";
import { DESTINATIONS } from "../shared/city/layout";
import { todoLeavesOut } from "../script/todoBundle.mjs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("Haven City is a game plugin in LifeHub, FamilyHub and WorkHub, on its own Open worlds shelf", () => {
  for (const hub of ["life", "work"] as const) {
    const p = PLUGINS.find((x) => x.id === gamePluginId(hub, HAVEN_CITY.id));
    assert.ok(p, `${hub} has Haven City`);
    assert.equal(p!.id, `${hub}-game-haven-city`);
    assert.equal(p!.name, "Haven City");
    assert.equal(pluginTier(p!), "game", "counted with the games, under Games in the menu");
    assert.equal(pluginShelf(p!), "Open worlds");
    assert.ok(isGamePluginId(p!.id));
    assert.equal(gameOfPlugin(p!.id)?.id, HAVEN_CITY.id);
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, "#/pro?app=game-haven-city");
    assert.match(p!.description, /only see people you know/);
  }
  assert.equal(gameOfApp("game-haven-city")?.id, HAVEN_CITY.id);
  assert.ok(isWorldGame(HAVEN_CITY.id) && !isWorldGame("four"));
  assert.equal(HUB_GAMES.length, GAMES.length + 1 + ROAD_GAMES.length + ADVENTURE_GAMES.length, "the arcade's games, Haven City, the Road trip games and the action games");
  assert.equal(HUB_SHELF_ORDER[0], "worlds");
  assert.equal(GAME_SHELVES[0], GAME_SHELF.worlds.title);
  assert.ok(!GAMES.some((g) => g.id === HAVEN_CITY.id), "Arise Reader's Arcade keeps its own games");
});

test("its cover shows the city, with its name and 'made by arise'", () => {
  assert.ok(coverScene(HAVEN_CITY.id));
  const svg = posterSvg(HAVEN_CITY.id);
  assert.match(svg, />HAVEN CITY</);
  assert.match(svg, /made by arise/);
  assert.doesNotMatch(svg, /undefined|NaN/);
});

test("the hubs' city is apart from the students', and you only see people you know", () => {
  assert.equal(HUB_CITY_API, "/api/hub-city");
  const visitors = [{ userId: 1 }, { userId: 2 }, { userId: 3 }, { userId: 4 }];
  assert.deepEqual(visibleInHubCity(1, new Set([3]), visitors).map((v) => v.userId), [1, 3]);
  assert.deepEqual(visibleInHubCity(9, new Set(), visitors), [], "a stranger sees nobody");
  const server = read("server/clubArise.ts");
  assert.match(server, /const hubCityVisitors=new Map/, "its own visitors, never cityVisitors");
  assert.match(server, /HUB_CITY_API\+"\/bootstrap"[\s\S]*?isStudent\(req\.user\)\)return res\.status\(403\)/, "students stay in Arise Reader's city");
  assert.match(server, /hubPlayers=async[\s\S]*?visibleInHubCity/);
  assert.match(server, /HUB_CITY_API\+"\/presence"[\s\S]*?SAFE_PHRASES\.has\(phrase\)/, "only the same safe phrases");
});

test("everyone gets a look and a free car; Reader Coin shops and Reader pages stay closed", () => {
  for (const id of [0, 1, 7, 12345]) assert.ok(HUB_CITY_LOOKS.includes(hubCityLook(id) as any));
  assert.equal(hubCityLook(5), hubCityLook(5));
  const chars = read("client/src/lib/avatarCharacters.ts");
  for (const l of HUB_CITY_LOOKS) assert.ok(chars.includes(`id:"${l}"`), `${l} is a real look`);
  for (const k of ["dealer", "petshop", "home", "library", "cinema", "smash", "build", "cabinet"]) assert.equal(hubCitySpotOpen(k), false, k);
  for (const k of ["venue", "order", "seat", "ride", "bumper", "booth", "treat", "speedway", "exit"]) assert.equal(hubCitySpotOpen(k), true, k);
  const shown = DESTINATIONS.filter((d) => hubCityPlaceShown(d.id)).map((d) => d.id);
  assert.ok(shown.includes("speedway") && shown.includes("fair") && shown.includes("beach"));
  assert.ok(!shown.includes("dealer") && !shown.includes("cinema") && !shown.includes("library"));
});

test("one city page for both, opened full screen from the hub; To Do leaves the coin shops out", () => {
  const page = read("client/src/game/city/CityPage.tsx");
  assert.match(page, /const api = hub \? HUB_CITY_API : "\/api\/city"/);
  assert.match(page, /if \(hub && !hubCitySpotOpen\(spot\.kind\)\) return;/);
  assert.match(page, /!hub && \(overlay === "dealer" \|\| overlay === "petshop"\)/);
  assert.match(page, /hub \? Promise\.resolve\(null\)/, "no Arise Reader homes in the hubs");
  assert.doesNotMatch(page, /\/api\/avatar-world/, "the coin shops live in pages/CityShops.tsx");
  assert.match(read("client/src/pages/AriseCity.tsx"), /<CityPage mode="reader" \/>/);
  assert.match(read("client/src/pages/ProApps.tsx"), /isWorldGame\(game\.id\)\) return[\s\S]*?<HubCity key=\{id\} mode="hub" onExit=\{onClose\} \/>/);
  assert.match(read("client/src/components/arcade-hub/ArcadeApp.tsx"), /<HubCity mode="hub"/, "from Your games too");
  assert.match(read("client/src/pages/ariseCity.css"), /\.city-root\.city-hub \{ position: fixed; inset: 0;/);
  assert.equal(todoLeavesOut("client/src/pages/CityShops.tsx"), true);
  assert.equal(todoLeavesOut("client/src/game/city/CityPage.tsx"), false, "the hubs' city is in To Do");
  assert.equal(todoLeavesOut("client/src/pages/AriseCity.tsx"), true, "Arise Reader's page is not");
});

test("in the To Do app, the city's models come from arisetodo.com like book covers", () => {
  const main = read("client/src/main.tsx");
  assert.match(main, /SERVER_FILES = .*avatar\|pets\|world/);
  assert.match(main, /url\.startsWith\(window\.location\.origin \+ "\/"\)/, "three.js asks with full addresses");
});
