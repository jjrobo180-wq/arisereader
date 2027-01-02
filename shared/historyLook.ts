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

/** How the full-screen Swipe shows a picture (the owner, Jan 2, 2027: "I can't see the words on this"): a photo fills
 *  the screen ("cover"); a logo, seal, flag, map or drawing (Wikimedia's PNG and SVG pictures, and GIFs) is shown whole
 *  over a blurred copy of itself ("contain"), so it's never cut off or stretched. */
export function pictureMode(url: string): "cover" | "contain" {
  const name = decodeURIComponent((url.split("?")[0].split("/").pop() || "")).toLowerCase();
  if (/\.(svg|png|gif)$/.test(name) || /\.svg\.(png|jpg)$/.test(name) || /\.png\.(jpg|webp)$/.test(name)) return "contain";
  if (/(^|[-_ ])(logo|seal|flag|coat[-_ ]of[-_ ]arms|emblem|insignia|map|locator|diagram|icon|signature)([-_ .]|$)/.test(name)) return "contain";
  return "cover";
}
