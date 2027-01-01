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
