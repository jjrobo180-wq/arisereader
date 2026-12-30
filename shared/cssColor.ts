// CSS color checks with no browser needed (client/src/lib/hubFill.ts uses this to pick the page color behind a
// full-page app like Mail or Messenger).
/** A background color with nothing showing through it: not transparent, and no alpha below 1 (rgba(…, .92),
 *  color(srgb … / 0.92), #rrggbbaa). */
export function isOpaqueColor(c: string): boolean {
  if (!c || /transparent/i.test(c)) return false;
  // The alpha is a fourth value after commas, or the value after a slash; never the last color channel.
  const rgba = /^rgba?\(\s*[^,()]+,[^,()]+,[^,()]+,\s*([\d.]+%?)\s*\)$/i.exec(c.trim()) || /\/\s*([\d.]+%?)\s*\)$/.exec(c);
  if (rgba) { const a = rgba[1].endsWith("%") ? parseFloat(rgba[1]) / 100 : parseFloat(rgba[1]); return a >= 0.999; }
  const hex = /^#([0-9a-f]{8}|[0-9a-f]{4})$/i.exec(c.trim());
  if (hex) { const h = hex[1]; const a = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : parseInt(h[3] + h[3], 16) / 255; return a >= 0.999; }
  return true;
}
