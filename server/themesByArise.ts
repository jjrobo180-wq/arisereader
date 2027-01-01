// Themes Claude adds for the owner (Dec 29, 2026): a theme here is live for everyone once this is deployed, with no
// app update. The admin can change or hide any of them in the app (Customize › Theme › Make or change themes); the
// admin's version wins. See shared/serverThemes.ts for what a theme can hold.
import type { ServerTheme } from "../shared/serverThemes";

export const THEMES_BY_ARISE: ServerTheme[] = [];

/** Themes taken away (the owner, Jan 1, 2027: "Get rid of midnight gold theme. Ocean mist. Paper magazine. Candy Bento.
 *  Graphite list"). Not offered again, even where the admin had saved a copy of one; a hub still on one shows the
 *  standard look (shared/appThemes.ts hubThemeOf). */
export const RETIRED_BY_ARISE: readonly string[] = ["s-midnight-gold", "s-ocean-mist", "s-paper-magazine", "s-candy-bento", "s-graphite-list"];
