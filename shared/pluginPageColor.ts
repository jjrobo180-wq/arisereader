// The rules for spotting a plugin's own page and its color (client/src/lib/pluginPageColor.ts paints the hub behind it in
// that color; the owner, Jan 2, 2027: "Again another plugin with a gap color change just make full screen I guess").

/** Reads a CSS color ("rgb(…)", "rgba(…)", "#fff", "transparent") into its alpha: 0 for none, 1 for solid. */
export function alphaOf(color: string | null | undefined): number {
  const c = (color ?? "").trim().toLowerCase();
  if (!c || c === "transparent" || c === "none") return 0;
  const m = c.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean);
    if (parts.length < 4) return 1;
    const a = parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
    return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1;
  }
  const h = c.match(/^#([0-9a-f]{3,8})$/);
  if (h) return h[1].length === 4 ? parseInt(h[1][3] + h[1][3], 16) / 255 : h[1].length === 8 ? parseInt(h[1].slice(6), 16) / 255 : 1;
  return 1;
}
/** A page color solid enough to paint the hub with (a see-through page already shows the hub's own color). */
export const isSolid = (color: string | null | undefined) => alphaOf(color) >= 0.98;

/** Is this box the plugin's page? As wide as the hub's content, solid, near the top, and taller than a bar (a short page,
 *  like an empty day, counts too: the hub below it takes its color). */
export function looksLikePage(box: { width: number; height: number; top: number; bg: string }, room: { width: number; top: number; screen: number }): boolean {
  return isSolid(box.bg) && box.width >= room.width - 2 && box.top <= room.top + 220 && box.height >= Math.min(240, room.screen * 0.3);
}

