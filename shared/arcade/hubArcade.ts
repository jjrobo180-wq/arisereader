// Arise Arcade in the hubs (Dec 15, 2026): the Plugin Store's own section for games, and how a game in it opens.
// The games are Arise Reader's (shared/arcade/catalog.ts). Since Dec 16, 2026 each game is its own plugin (the
// owner: "each game needs to be able to download separately like the other plugins"): added one at a time, kept
// together under Games in the hub's menu, and counted in the store's plugin total. A game opens inside the hub
// (ProApps.tsx "#/pro?app=game-<id>", components/arcade-hub/ArcadeApp.tsx).
import { CATEGORIES, GAMES, type CategoryId, type GameInfo } from "./catalog";
import { ROAD_GAMES } from "./roadTrip";
import { ADVENTURE_GAMES } from "./adventure";

/** The store's name for the section (and the old all-games plugin, retired Dec 16, 2026). */
export const ARCADE_NAME = "Arise Arcade";
/** What the hub's menu calls the group that holds the games someone added. */
export const GAMES_GROUP = "Games";
/** The category every game plugin is in (shared/pluginStore.ts PLUGIN_CATEGORIES). */
export const GAMES_CATEGORY = "Games";
/** Where a game picked in the Plugin Store waits for Arise Arcade to open on it (read once, then cleared). */
export const ARCADE_START_KEY = "arise-arcade-start";
/** How the old all-games plugin opened (ProApps.tsx: "#/pro?app=arcade"). */
export const ARCADE_HREF = "#/pro?app=arcade";
/** The old all-games plugin's id in each hub (retired: still opens for anyone who has it, until they remove it). */
export const arcadePluginId = (hub: string) => `${hub}-arcade`;
/** "Your games": everything someone added, as one page (the phone menu's and app drawer's Games). */
export const GAMES_PAGE_APP = "games";

/** The hubs' open worlds (Dec 21, 2026, the owner: "place the game I made for arisereader, the gta real world type
 *  game and make it into a plugin under plugin store arcade"): Haven City, Arise Reader's open-world city, as a game
 *  plugin. It opens the hubs' own city (shared/city/hubCity.ts, game/city/CityPage.tsx), not a match. */
export const HAVEN_CITY: GameInfo = {
  id: "haven_city", name: "Open world", title: "Haven City", tagline: "Drive, explore and hang out in a whole city.", emoji: "🏙️",
  category: "worlds", color: "#0f4c81", minutes: 15,
  blurb: "A whole 3D city to drive and explore.",
  how: [
    "Walk the streets, or get in your free City Cruiser and drive anywhere.",
    "Race three laps at Haven Speedway, or beat your best time.",
    "Ride the Big Wheel, the carousel and the bumper cars at Haven Fair, and win prizes at the booths.",
    "Eat at the plaza restaurants for a burst of speed.",
    "Find all the hidden stars. Some take a big jump.",
    "See the people you know in Arise who are in the city too, and say hi.",
  ],
};
export const HUB_WORLDS: readonly GameInfo[] = [HAVEN_CITY];
/** Every game in the hubs: the open worlds first, Arise Reader's premium action games (Dec 25, 2026), the Road trip
 *  games (Dec 21, 2026), then Arise Reader's arcade games. */
export const HUB_GAMES: readonly GameInfo[] = [...HUB_WORLDS, ...ADVENTURE_GAMES, ...ROAD_GAMES, ...GAMES];
export const HUB_GAME_INFO: Readonly<Record<string, GameInfo>> = Object.fromEntries(HUB_GAMES.map((g) => [g.id, g]));
/** An open world (it opens its city), not a game played as a match. */
export const isWorldGame = (gameId: string) => HUB_WORLDS.some((g) => g.id === gameId);
/** The hubs' shelves, in order: open worlds, action and adventure, Road trip, then the arcade's own. */
export const HUB_SHELF_ORDER: readonly CategoryId[] = ["worlds", "action", "road", ...CATEGORIES.map((c) => c.id)];

/** A game's id in links and plugin ids: hyphens, since links only allow letters, digits and hyphens (word_tiles → word-tiles). */
export const gameSlug = (gameId: string) => gameId.replace(/_/g, "-");
/** The game a slug names, or null. */
export function gameOfSlug(slug: string): GameInfo | null {
  return HUB_GAMES.find((g) => gameSlug(g.id) === slug) ?? null;
}
/** A game's plugin id in a hub: life-game-four, work-game-word-tiles. */
export const gamePluginId = (hub: string, gameId: string) => `${hub}-game-${gameSlug(gameId)}`;
/** The game a plugin id is for, or null when it isn't a game. */
export function gameOfPlugin(pluginId: string): GameInfo | null {
  const m = /^(?:life|work)-game-([a-z0-9-]+)$/.exec(pluginId);
  return m ? gameOfSlug(m[1]) : null;
}
export const isGamePluginId = (pluginId: string) => !!gameOfPlugin(pluginId);
/** How a game opens in a hub: the in-hub app "game-<slug>". */
export const gameHref = (gameId: string) => `#/pro?app=game-${gameSlug(gameId)}`;
/** The in-hub app id ("game-four") to the game, or null. */
export function gameOfApp(app: string): GameInfo | null {
  return app.startsWith("game-") ? gameOfSlug(app.slice(5)) : null;
}

/** The store's shelves of games, in the hub's words (the catalog's shelves, without the arcade's emoji). */
export const GAME_SHELF: Record<CategoryId, { title: string; note: string }> = {
  board: { title: "Board classics", note: "Timeless games of planning and position" },
  quick: { title: "Quick games", note: "Done in a few minutes" },
  brain: { title: "Brain battles", note: "Think a move ahead" },
  cards: { title: "Cards and dice", note: "Luck plus good choices" },
  words: { title: "Word games", note: "Spelling, meaning and grammar" },
  learn: { title: "Math and trivia", note: "Fast facts and numbers" },
  worlds: { title: "Open worlds", note: "Drive, explore and hang out" },
  road: { title: "Road trip", note: "Hands-free games and stories for the car" },
  action: { title: "Action and adventure", note: "Race, battle and explore" },
};
export const GAME_SHELVES: readonly string[] = HUB_SHELF_ORDER.map((c) => GAME_SHELF[c].title);

/** The hub menu's Games folder (Dec 16, 2026, the owner: "on the menu it should store it under games"): every game
 *  someone added, kept together like a folder of apps on a phone. It isn't saved with the person's own folders: it is
 *  made from what's added each time, so adding a game puts it there and removing one takes it out. */
export const GAMES_FOLDER_ID = "arise-games";
type Folder = { id: string; name: string; items: string[] };
/** The person's folders with the Games folder added (their folders give up any game, which belongs in Games). */
export function withGamesFolder<F extends Folder>(folders: readonly F[], gameItems: readonly string[]): Folder[] {
  const own = folders.filter((f) => f.id !== GAMES_FOLDER_ID);
  if (!gameItems.length) return own;
  return [...own.map((f) => ({ ...f, items: f.items.filter((i) => !gameItems.includes(i)) })), { id: GAMES_FOLDER_ID, name: GAMES_GROUP, items: [...gameItems] }];
}
/** Folders as the person saves them: never the Games folder, which is made fresh each time. */
export const withoutGamesFolder = <F extends Folder>(folders: readonly F[]): F[] => folders.filter((f) => f.id !== GAMES_FOLDER_ID);
