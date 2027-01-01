// The Tile look's Home: every tile in one order the person can arrange (the owner, Jan 1, 2027: "In tile I can't move
// some of the tiles"). Home's tiles come from three places, which used to stay in their own groups: the ones up front
// (the clock, the weather, today's calories), Home's parts (which already moved), and a tile for each plugin after
// them. Each is a key: "lead:<id>", a part's own id, or "app:<id>". The order is saved in the layout's tileOrder.

export const leadKey = (id: string) => `lead:${id}`;
export const appKey = (id: string) => `app:${id}`;
/** A tile that isn't one of Home's parts (a lead or plugin tile). */
export const isTileKey = (k: string) => k.startsWith("lead:") || k.startsWith("app:");
/** Home's parts, in the order they sit among all the tiles. */
export const partsIn = (keys: readonly string[]) => keys.filter((k) => !isTileKey(k));

/** The tiles in the order the person left them. One not in the saved order (a plugin just added) goes where it
 *  would be on its own: right after the tile before it in the usual order. Tiles that are gone are dropped. */
export function orderTiles(natural: readonly string[], saved?: readonly string[] | null): string[] {
  if (!saved?.length) return [...natural];
  const have = new Set(natural);
  const out: string[] = [];
  for (const k of saved) if (have.has(k) && !out.includes(k)) out.push(k);
  natural.forEach((k, i) => {
    if (out.includes(k)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) { const p = out.indexOf(natural[j]); if (p >= 0) { at = p + 1; break; } }
    out.splice(at, 0, k);
  });
  return out;
}
