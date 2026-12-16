// Arise Arcade in the hubs (Dec 15, 2026): the Plugin Store's own section for games, and how a game in it opens.
// The games are Arise Reader's (shared/arcade/catalog.ts). Since Dec 16, 2026 each game is its own plugin (the
// owner: "each game needs to be able to download separately like the other plugins"): added one at a time, kept
// together under Games in the hub's menu, and counted in the store's plugin total. A game opens inside the hub
// (ProApps.tsx "#/pro?app=game-<id>", components/arcade-hub/ArcadeApp.tsx).
import { CATEGORIES, GAMES, type CategoryId, type GameInfo } from "./catalog";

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

/** A game's id in links and plugin ids: hyphens, since links only allow letters, digits and hyphens (word_tiles → word-tiles). */
export const gameSlug = (gameId: string) => gameId.replace(/_/g, "-");
/** The game a slug names, or null. */
export function gameOfSlug(slug: string): GameInfo | null {
  return GAMES.find((g) => gameSlug(g.id) === slug) ?? null;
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
};
export const GAME_SHELVES: readonly string[] = CATEGORIES.map((c) => GAME_SHELF[c.id].title);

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
