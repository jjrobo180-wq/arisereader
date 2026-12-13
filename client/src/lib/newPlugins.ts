// "New" on a plugin you just added (the owner, Dec 13, 2026): adding a plugin from the Plugin Store marks it new, and
// every hub menu shows "New" on its icon tile (components/MenuTile.tsx) until the first time it's opened, from the menu
// (any click on a menu row with that tile) or from the store's Open. Kept on this device (localStorage).
import type { Plugin } from "@shared/pluginStore";
import { groupOf } from "@shared/hubTabGroups";

const KEY = "arise-new-plugins";
/** Plugin id → the menu keys its rows can have (menuKey of the row's id). */
type NewMap = Record<string, string[]>;

let cache: NewMap | null = null;
const subs = new Set<() => void>();

function read(): NewMap {
  if (cache) return cache;
  try { const v = JSON.parse(localStorage.getItem(KEY) || "{}"); cache = v && typeof v === "object" ? v : {}; } catch { cache = {}; }
  return cache!;
}
function write(m: NewMap) {
  cache = m;
  try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* this device only keeps it for now */ }
  subs.forEach((f) => f());
}

/** The keys a plugin's menu row can carry: its own id, and the page, tab or app it opens. */
export function newKeysOf(p: Pick<Plugin, "id" | "target">): string[] {
  const t = p.target as any;
  const keys = [p.id];
  if (t.kind === "section") keys.push(t.section);
  if (t.kind === "tab") keys.push(t.tab, groupOf(t.tab).id); // WorkHub shows a tab inside its group's menu row
  if (t.kind === "layer") keys.push(t.opens);
  if (t.kind === "kit" || t.kind === "notesApp" || t.kind === "sheetsApp" || t.kind === "officeApp") keys.push(t.id);
  if (t.kind === "officeApp") { const pro = /^#\/pro\?app=([a-z0-9-]+)/i.exec(t.href)?.[1]; if (pro) keys.push(pro, `pro:${pro}`); }
  if (t.kind === "driveApp") keys.push("drive");
  if (t.kind === "dropApp") keys.push("drop");
  return [...new Set(keys.filter(Boolean))];
}

/** Just added from the Plugin Store: "New" until it's first opened. */
export function markNew(p: Pick<Plugin, "id" | "target">): void {
  write({ ...read(), [p.id]: newKeysOf(p) });
}

/** Opened (or removed): no longer new. `key` is a plugin id or a menu key. */
export function markUsed(key: string): void {
  const m = read();
  const hit = Object.keys(m).filter((id) => id === key || m[id].includes(key));
  if (!hit.length) return;
  const next = { ...m };
  hit.forEach((id) => delete next[id]);
  write(next);
}

export function isNewKey(key: string): boolean {
  const m = read();
  return Object.keys(m).some((id) => id === key || m[id].includes(key));
}

// Any click on a menu row (a link or button holding a plugin's tile) is a use of that plugin.
let listening = false;
function listen() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("click", (e) => {
    if (!Object.keys(read()).length) return;
    const at = e.target as Element | null;
    const row = at?.closest?.("a,button,[role='button']");
    const tile = (row?.querySelector?.("[data-menu-tile]") ?? at?.closest?.("[data-menu-tile]")) as Element | null;
    const key = tile?.getAttribute("data-menu-tile");
    if (key) markUsed(key);
  }, true);
}

/** For a hook (components/MenuTile.tsx): call on every change, and start noticing menu clicks. No React here, so it's testable. */
export function subscribeNew(f: () => void): () => void {
  listen();
  subs.add(f);
  return () => { subs.delete(f); };
}
