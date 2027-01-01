// The settings sheet on a phone (PhoneTabBar's You sheet), as the owner picked it on Dec 31, 2026: prototype 2,
// "Grouped cards". White rounded groups on light gray, a title and Done at the top, one line per setting with a
// chevron, and the on/off settings as switches. The items are the ⋯ menu's (components/HubMoreMenu.tsx), in every
// hub; only their groups are drawn differently here.

export type SheetItem = { id: string; label: string; on?: boolean; danger?: boolean };
export type SheetGroup<T extends SheetItem> = { title: string; items: T[] };

/** The ⋯ menu's Notifications and Settings, split into smaller groups. Anything not named lands in the last one. */
export const SHEET_SECTIONS: { title: string; ids: string[] }[] = [
  { title: "Notifications", ids: ["notification-settings", "iphone-setup"] },
  { title: "Display", ids: ["fullscreen", "customize", "night"] },
  { title: "Features", ids: ["ai-switch", "automations", "arise-link"] },
  { title: "Privacy & accounts", ids: ["lock", "connections", "google-apple", "sharing", "family", "family-people"] },
];
const SPLIT = new Set(["Notifications", "Settings"]);

/** The groups as the sheet shows them: other groups (White's plugins and AI first, Help & account) stay as they are. */
export function settingsSheetGroups<T extends SheetItem>(groups: SheetGroup<T>[]): SheetGroup<T>[] {
  const split = groups.filter((g) => SPLIT.has(g.title)).flatMap((g) => g.items);
  if (!split.length) return groups.filter((g) => g.items.length);
  const named = new Set(SHEET_SECTIONS.flatMap((s) => s.ids));
  const sections = SHEET_SECTIONS.map((s, i) => ({ title: s.title,
    items: [...s.ids.flatMap((id) => split.filter((it) => it.id === id)), ...(i === SHEET_SECTIONS.length - 1 ? split.filter((it) => !named.has(it.id)) : [])] }));
  const out: SheetGroup<T>[] = [];
  let placed = false;
  for (const g of groups) {
    if (!SPLIT.has(g.title)) { out.push(g); continue; }
    if (!placed) { out.push(...sections); placed = true; }
  }
  return out.filter((g) => g.items.length);
}

/** Settings that are on or off show a switch, with a name that says what's on. `stay`: the sheet stays open after. */
export const SHEET_SWITCHES: Record<string, { label: string; stay: boolean }> = {
  night: { label: "Night mode", stay: true },
  "ai-switch": { label: "Arise Intelligence", stay: false },
  fullscreen: { label: "Full screen", stay: false },
};
export function sheetSwitch(item: SheetItem): { label: string; stay: boolean; on: boolean } | null {
  const s = SHEET_SWITCHES[item.id];
  return s && typeof item.on === "boolean" ? { ...s, on: item.on } : null;
}
