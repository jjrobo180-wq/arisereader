// Arise Arcade in the hubs (Dec 15, 2026): the Plugin Store's own section for games, and how a game in it opens.
// The games are Arise Reader's (shared/arcade/catalog.ts); in the hubs they're one premium plugin, Arise Arcade,
// that opens inside the hub (ProApps.tsx, components/arcade-hub/ArcadeApp.tsx).

/** The store's name for the section and the plugin. */
export const ARCADE_NAME = "Arise Arcade";
/** Where a game picked in the Plugin Store waits for Arise Arcade to open on it (read once, then cleared). */
export const ARCADE_START_KEY = "arise-arcade-start";
/** How Arise Arcade opens in a hub (ProApps.tsx: "#/pro?app=arcade"). */
export const ARCADE_HREF = "#/pro?app=arcade";
/** The plugin's id in each hub. */
export const arcadePluginId = (hub: string) => `${hub}-arcade`;
