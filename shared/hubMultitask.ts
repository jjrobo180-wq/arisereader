// Now Playing and the plugin switcher (the owner, Dec 30, 2026: "from plugins like podcast anything that plays music
// when a user goes out of the plugin to another plugin that audio should still play with a playing now tab that stays
// open everywhere in arise todo until user closes it … also a multitasking plugin switcher like iPhone").
//   Now Playing   a plugin that plays audio stays open, hidden, while the person uses other plugins, so its sound goes
//                 on (client/src/pages/AriseTodo.tsx keeps it mounted); a bar shows what's playing on every page, with
//                 play/pause, skip and close (client/src/components/hub-pieces/NowPlayingBar.tsx, client/src/lib/nowPlaying.ts).
//   Switcher      the recently opened plugins as cards, like the iPhone's app switcher: tap one to go back to it,
//                 swipe one up to take it off (client/src/components/hub-pieces/PluginSwitcher.tsx). Swipe up on the
//                 bottom bar, or hold Plugins, to open it.
import { MEDIA_PLUGIN_BY_ID } from "./mediaPlugins";

/** The plugins whose sound keeps going while another plugin is open: Podcasts and its parts (Audiobooks, Music, Radio,
 *  Study Podster, Arise Social), and the LifeHub plugins that play long audio. */
export const AUDIO_SECTIONS: readonly string[] = ["podster", ...MEDIA_PLUGIN_BY_ID.keys(), "meditate", "sleep", "bible", "focus"];
export const playsAudio = (section: string | null | undefined): boolean => !!section && AUDIO_SECTIONS.includes(section);

/** Long enough to be what someone is listening to, not a tap sound or a spoken word: a stream (no end), or 45 seconds or more. */
export const isListening = (duration: number): boolean => !Number.isFinite(duration) || duration >= 45 || Number.isNaN(duration);

/** "12:05" or "1:02:40". */
export function playClock(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "";
  const s = Math.floor(secs), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

export const MAX_RECENT = 12;
/** The plugin just opened goes to the front; Home isn't kept (it's always there). */
export function pushRecent(list: readonly string[], id: string | null | undefined, max = MAX_RECENT): string[] {
  if (!id || id === "home") return [...list];
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}
export const dropRecent = (list: readonly string[], id: string): string[] => list.filter((x) => x !== id);
/** What was saved, kept only as short ids, no repeats. */
export function cleanRecents(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const x of raw) if (typeof x === "string" && x && x.length <= 80 && x !== "home" && !out.includes(x)) out.push(x);
  return out.slice(0, MAX_RECENT);
}
/** The cards to show: the recent ids the hub still has, newest first, at most max. */
export function switcherCards<T extends { id: string }>(recent: readonly string[], items: readonly T[], max = MAX_RECENT): T[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return recent.map((id) => byId.get(id)).filter((x): x is T => !!x).slice(0, max);
}
/** The store id whose real screenshot can stand for a card: a LifeHub section "weather" is "life-weather". */
export function cardShotKey(id: string, hub: "life" | "work"): string {
  const bare = id.replace(/^(office-app|game-app|notes-app|sheets-app)-/, "");
  return bare.startsWith(`${hub}-`) ? bare : `${hub}-${bare}`;
}
