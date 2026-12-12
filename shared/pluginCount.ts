/** "550+": how many different plugins the Plugin Store has, rounded down to the nearest 50 so it stays true.
 *  Kept as plain text in its own file so the sign-in screen, which every app loads first, doesn't pull in the
 *  whole Plugin Store catalog (tests/startup-size.test.ts). tests/plugin-count.test.ts checks it against the
 *  catalog, so it fails when the store grows past the next 50. */
export const PLUGIN_COUNT_LABEL = "550+";
