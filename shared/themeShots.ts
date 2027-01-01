// Screenshots of every theme, taken from the real app (the owner, Jan 1, 2027: "the themes should show EXACTLY how it
// would look on mobile in the app and how it looks on desktop when on a computer"). LifeHub's Home in the sample
// account, on a phone (390 × 844) and a computer (1440 × 900), by day and by night: client/public/theme-shots/
// <theme>-<phone|desk>-<day|night>.webp, sharp (the phone at 3× and 780 wide, the computer 1200 wide). Each is taken at
// the moment that sets the theme apart (the owner, Jan 1, 2027: "lilac should show the menu opening"): Lilac panel,
// Spaces rail and Spotlight with their menu open on the phone, the rest on Home. Taken again whenever a theme changes (the script is kept beside the
// screenshot tools: it opens each theme in the built app and photographs it). A theme made on the server has none.
/** On the phone, these are shot with their menu open. */
export const THEME_MENU_OPEN: readonly string[] = ["lilac", "rail", "spotlight"];
export const THEME_SHOTS: readonly string[] = ["lilac", "rail", "side", "spotlight", "simple", "launcher", "marquee", "classic", "desktop", "tile"];
export const themeShot = (id: string, device: "phone" | "desk", night: boolean): string => `/theme-shots/${id}-${device}-${night ? "night" : "day"}.webp`;
