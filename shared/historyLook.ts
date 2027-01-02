// Today in History's layouts C and A (the owner, Jan 1, 2027: "C & A with real pics"): the pictures are Wikipedia's
// own, asked for big enough to fill a phone, and the stories to swipe through are the ones that have a picture first.
import type { HistoryEvent } from "./lifePlugins";

/** A Wikimedia thumbnail at another width ("…/320px-Moon.jpg" → "…/800px-Moon.jpg"); anything else as it is. */
export function bigPicture(url: string, width = 800): string {
  if (!url || !/^https:\/\/upload\.wikimedia\.org\//.test(url)) return url;
  return url.replace(/\/(\d{2,4})px-([^/]+)$/, (_m, _w, name) => `/${width}px-${name}`);
}

/** The stories for the full-screen swipe: those with a picture first, newest first within each, then the rest. */
export function swipeOrder(list: readonly HistoryEvent[]): HistoryEvent[] {
  const withPic = list.filter((e) => e.image), without = list.filter((e) => !e.image);
  return [...withPic, ...without];
}

/** How the full-screen Swipe shows a picture. A photo fills the screen ("cover"). Only a picture that is clearly a
 *  logo, seal, flag, coat of arms, emblem, map, diagram or icon is shown whole over a blurred copy of itself
 *  ("contain"): Wikimedia's pictures drawn as SVG (".svg.png"), and file names that say so. When unsure, it's a
 *  photo (Jan 2, 2027: a photo of Almaty's square was shown as a small box; the owner: "ZOOM OUT"). */
export function pictureMode(url: string): "cover" | "contain" {
  let name = (url.split("?")[0].split("/").pop() || "");
  try { name = decodeURIComponent(name); } catch { /* as it is */ }
  name = name.toLowerCase().replace(/^\d+px-/, "");
  if (/\.svg(\.(png|jpg|webp))?$/.test(name)) return "contain";
  const words = name.replace(/\.[a-z0-9]+$/, "").split(/[^a-z]+/).filter(Boolean);
  const LOGO = new Set(["logo", "logotype", "seal", "flag", "emblem", "insignia", "crest", "map", "locator", "location", "diagram", "icon", "symbol", "signature", "wordmark", "badge", "roundel"]);
  if (words.some((w) => LOGO.has(w))) return "contain";
  if (name.includes("coat_of_arms") || name.includes("coat of arms") || name.includes("coat-of-arms")) return "contain";
  return "cover";
}
