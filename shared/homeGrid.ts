// Home's plugin tiles arranged by hand, like an iPhone's Home Screen (the owner, Jan 1, 2027: "Have the ability for
// users to edit and hold down like apples phones to move - make folders and delete plugins right on this screen").
// Saved with the hub's layout (shared/hubLayout.ts `homeGrid`): the order of tiles and folders, and each folder's
// plugins. A plugin added later goes where the hub would have put it; one that's gone drops out by itself.

export type HomeFolder = { id: string; name: string; items: string[] };
export type HomeGrid = { order: string[]; folders: HomeFolder[] };
/** A tile on Home: a plugin, or a folder of them. */
export type HomeSpot = { kind: "app"; id: string } | { kind: "folder"; folder: HomeFolder };

export const FOLDER_KEY = "f:";
const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const ids = (v: unknown, max: number) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 120))].slice(0, max);

export function cleanHomeGrid(raw: unknown): HomeGrid | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const seen = new Set<string>(), inFolder = new Set<string>();
  const folders: HomeFolder[] = [];
  for (const f of Array.isArray(r.folders) ? r.folders.slice(0, 40) : []) {
    const id = text((f as any)?.id, 40).replace(/[^\w-]/g, "");
    if (!id || seen.has(id)) continue;
    const items = ids((f as any)?.items, 60).filter((x) => !inFolder.has(x) && !x.startsWith(FOLDER_KEY));
    items.forEach((x) => inFolder.add(x)); seen.add(id);
    folders.push({ id, name: text((f as any)?.name, 30) || "Folder", items });
  }
  const order = ids(r.order, 300);
  return order.length || folders.length ? { order, folders } : null;
}

/** Home's tiles: the saved order first, new plugins where they'd naturally go, folders with the plugins still here
 *  (a folder left with one plugin becomes that plugin again; an empty one goes away). */
export function arrangeHome(natural: readonly string[], grid: HomeGrid | null): HomeSpot[] {
  const here = new Set(natural);
  const folders = (grid?.folders ?? []).map((f) => ({ ...f, items: f.items.filter((x) => here.has(x)) })).filter((f) => f.items.length > 0);
  const single = new Map(folders.filter((f) => f.items.length === 1).map((f) => [f.id, f.items[0]]));
  const real = folders.filter((f) => f.items.length > 1);
  const inFolder = new Set(real.flatMap((f) => f.items));
  const keyOf = (id: string) => { const f = real.find((x) => x.items.includes(id)); return f ? FOLDER_KEY + f.id : id; };
  // The natural order as keys (a folder sits where its first plugin would).
  const naturalKeys = [...new Set(natural.map(keyOf))];
  const saved = (grid?.order ?? []).map((k) => (k.startsWith(FOLDER_KEY) && single.has(k.slice(2)) ? single.get(k.slice(2))! : k))
    .filter((k) => (k.startsWith(FOLDER_KEY) ? real.some((f) => FOLDER_KEY + f.id === k) : here.has(k) && !inFolder.has(k)));
  const out = [...new Set(saved)];
  naturalKeys.forEach((k, i) => {
    if (out.includes(k)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) { const p = out.indexOf(naturalKeys[j]); if (p >= 0) { at = p + 1; break; } }
    out.splice(at, 0, k);
  });
  return out.map((k) => k.startsWith(FOLDER_KEY) ? { kind: "folder" as const, folder: real.find((f) => FOLDER_KEY + f.id === k)! } : { kind: "app" as const, id: k });
}

const keyOfSpot = (s: HomeSpot) => (s.kind === "app" ? s.id : FOLDER_KEY + s.folder.id);
const gridOf = (spots: HomeSpot[]): HomeGrid => ({ order: spots.map(keyOfSpot), folders: spots.flatMap((s) => (s.kind === "folder" ? [s.folder] : [])) });

/** Move a tile (a plugin or a folder, by its key) to just before another, or to the end. */
export function moveHomeTile(spots: HomeSpot[], key: string, before: string | null): HomeGrid {
  const moving = spots.find((s) => keyOfSpot(s) === key);
  if (!moving || key === before) return gridOf(spots);
  const rest = spots.filter((s) => s !== moving);
  const at = before ? rest.findIndex((s) => keyOfSpot(s) === before) : -1;
  rest.splice(at < 0 ? rest.length : at, 0, moving);
  return gridOf(rest);
}

/** A folder name from the plugins in it, the way an iPhone guesses one. */
export function folderName(names: string[]): string {
  const all = names.join(" ").toLowerCase();
  if (/fit|workout|yoga|run|sleep|food|meal|water|period|breath|meditat|hiit|trainer/.test(all)) return "Health & Fitness";
  if (/money|budget|bank|bill/.test(all)) return "Money";
  if (/podcast|music|audiobook|radio|trailer|movie|news|history|wiki/.test(all)) return "Entertainment";
  if (/task|calendar|note|goal|focus|routine|reminder/.test(all)) return "Productivity";
  if (/recipe|grocer|kitchen|meal/.test(all)) return "Kitchen";
  if (/family|chore|kid|potty|photo|location/.test(all)) return "Family";
  return "Folder";
}

/** Drop one plugin onto another (a new folder of the two, where the target was) or onto a folder (added to it). */
export function dropIntoFolder(spots: HomeSpot[], dragged: string, target: string, names: (id: string) => string, makeId: () => string): HomeGrid {
  const drag = spots.find((s) => s.kind === "app" && s.id === dragged);
  const onto = spots.find((s) => keyOfSpot(s) === target);
  if (!drag || drag.kind !== "app" || !onto || drag === onto) return gridOf(spots);
  const rest = spots.filter((s) => s !== drag);
  const next = rest.map((s): HomeSpot => {
    if (s !== onto) return s;
    if (s.kind === "folder") return { kind: "folder", folder: { ...s.folder, items: [...s.folder.items, dragged] } };
    return { kind: "folder", folder: { id: makeId(), name: folderName([names(s.id), names(dragged)]), items: [s.id, dragged] } };
  });
  return gridOf(next);
}

/** Take a plugin out of its folder: it goes right after the folder (a folder of one becomes that plugin). */
export function takeOutOfFolder(spots: HomeSpot[], id: string): HomeGrid {
  const out: HomeSpot[] = [];
  for (const s of spots) {
    if (s.kind !== "folder" || !s.folder.items.includes(id)) { out.push(s); continue; }
    const left = s.folder.items.filter((x) => x !== id);
    out.push(left.length === 1 ? { kind: "app", id: left[0] } : { kind: "folder", folder: { ...s.folder, items: left } }, { kind: "app", id });
  }
  return gridOf(out);
}

export function renameFolder(spots: HomeSpot[], folderId: string, name: string): HomeGrid {
  return gridOf(spots.map((s) => (s.kind === "folder" && s.folder.id === folderId ? { kind: "folder", folder: { ...s.folder, name: text(name, 30) || "Folder" } } : s)));
}
