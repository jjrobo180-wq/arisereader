// Launcher (MenuLook "launcher", the owner, Dec 29, 2026: theme 3 of the canvas "Fun super app themes"): Home is a
// phone's Home Screen of plugins and the plugin menu is an App Library of folders.

/** An icon's colour for a plugin that has none of its own, by its place in the list. */
const PALETTE = ["#7c4dff", "#f06595", "#fab005", "#20c997", "#ff922b", "#339af0", "#ff6b6b", "#e8590c", "#1c7ed6", "#12b886", "#ae3ec9", "#e64980", "#5c7cfa", "#0ca678", "#7048e8"];
export const launcherColor = (i: number): string => PALETTE[((i % PALETTE.length) + PALETTE.length) % PALETTE.length];

export type LauncherFolder<T> = { name: string; items: T[] };

/**
 * The App Library's folders: Essentials (To-dos, Calendar, Notes) first, then each group of the menu with its
 * plugins. Empty folders are left out.
 */
export function launcherFolders<T>(essentials: T[], groups: { group: string; items: T[] }[]): LauncherFolder<T>[] {
  return [{ name: "Essentials", items: essentials }, ...groups.map((g) => ({ name: g.group, items: g.items }))].filter((f) => f.items.length > 0);
}

/** A folder's picture: its first three icons and how many more there are ("+2"), or four icons when it has four. */
export function folderPreview<T>(items: T[]): { icons: T[]; more: number } {
  if (items.length <= 4) return { icons: items, more: 0 };
  return { icons: items.slice(0, 3), more: items.length - 3 };
}

const clock = (hm: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(hm || ""); if (!m) return ""; const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
/** The date card's line: the next thing on the calendar today ("Dentist at 2:00 PM", or "Trip today" for one with no
 *  time), skipping what's already over, or null when there's nothing. */
export function launcherNext(events: { title: string; date: string; time?: string }[], today: string, nowHm: string): string | null {
  const todays = events.filter((e) => e.date === today).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  const timed = todays.find((e) => e.time && e.time >= nowHm);
  if (timed) return `${timed.title || "Event"} at ${clock(timed.time!)}`;
  const allDay = todays.find((e) => !e.time);
  return allDay ? `${allDay.title || "Event"} today` : null;
}

/** Arise OS's backgrounds (the owner, Dec 29, 2026: "allow users to change backgrounds"): a base colour and two soft
 *  glows, like a phone's wallpaper. Kept in the hub's layout (HubLayout.wallpaper); Midnight is the first. */
export type Wallpaper = { id: string; name: string; base: string; a: string; b: string };
export const WALLPAPERS: Wallpaper[] = [
  { id: "midnight", name: "Midnight", base: "#1b1f3b", a: "#3b2d8f", b: "#0f6e8c" },
  { id: "ocean", name: "Ocean", base: "#0b2a43", a: "#0f6e8c", b: "#1b4fa8" },
  { id: "sunset", name: "Sunset", base: "#3a1630", a: "#b8325a", b: "#d9731f" },
  { id: "forest", name: "Forest", base: "#0f2a22", a: "#1f6b4a", b: "#4a7d1f" },
  { id: "berry", name: "Berry", base: "#2a1240", a: "#7b2fa8", b: "#c2257a" },
  { id: "graphite", name: "Graphite", base: "#18181b", a: "#3f3f46", b: "#27272a" },
  { id: "dawn", name: "Dawn", base: "#2b2350", a: "#d9658a", b: "#e8a33d" },
  { id: "lagoon", name: "Lagoon", base: "#062f33", a: "#0f8a7d", b: "#2a6fd1" },
];
export const wallpaperOf = (id: string | undefined): Wallpaper => WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
/** The CSS variables that paint a wallpaper (launcher.css reads them). */
export const wallpaperVars = (id: string | undefined): Record<string, string> => { const w = wallpaperOf(id); return { "--wall-base": w.base, "--wall-a": w.a, "--wall-b": w.b }; };
