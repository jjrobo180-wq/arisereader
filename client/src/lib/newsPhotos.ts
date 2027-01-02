// Real photos for the News plugin's stories: asks the server (server/newsStoryPhotos.ts) for each story's photo and
// keeps the answers in memory and on the phone, so a story is asked about once. A story the server is still looking
// up is asked about again a few seconds later; a story with no photo found ("none") is asked again after a few hours.
//   const photos = useNewsPhotos(token, items);  photos[link]: NewsPhoto, null (no real photo: keep the plain cover)
//   or undefined (still looking).
import { useEffect, useMemo, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import {
  askAgainIn, cleanNewsPhoto, newestKept, newsPhotosToAsk, NEWS_PHOTO_BATCH,
  type KeptNewsPhoto, type NewsPhoto, type NewsPhotoItem,
} from "@shared/newsStoryPhotos";

export type { NewsPhoto } from "@shared/newsStoryPhotos";

const STORE = "arise_news_photos_v1";
const MAX_KEPT = 500;

let kept: Record<string, KeptNewsPhoto> | null = null;
const asking = new Set<string>();
/** Stories the server left out: how many times, and not before when to ask again. */
const waits = new Map<string, { tries: number; until: number }>();
const listeners = new Set<() => void>();
const tell = () => { for (const hear of listeners) hear(); };

function keptPhotos(): Record<string, KeptNewsPhoto> {
  if (kept) return kept;
  kept = {};
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORE) : null;
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      for (const [link, k] of Object.entries(parsed as Record<string, any>)) {
        if (k && typeof k.at === "number") kept[link] = { p: k.p === null ? null : cleanNewsPhoto(k.p), at: k.at };
      }
    }
  } catch { /* nothing kept */ }
  return kept;
}

function save() {
  const all = keptPhotos();
  if (Object.keys(all).length > MAX_KEPT) kept = newestKept(all, MAX_KEPT);
  try { localStorage.setItem(STORE, JSON.stringify(kept)); } catch { /* full or private: memory only */ }
}

function leftOut(links: string[]) {
  const now = Date.now();
  let soonest = Infinity;
  for (const link of links) {
    const tries = (waits.get(link)?.tries ?? 0) + 1;
    const wait = askAgainIn(tries);
    waits.set(link, { tries, until: now + wait });
    soonest = Math.min(soonest, wait);
  }
  if (soonest < Infinity) setTimeout(tell, soonest + 50);
}

async function ask(token: string, items: NewsPhotoItem[]) {
  for (const it of items) asking.add(it.link);
  const answered = new Set<string>();
  try {
    const r = await fetch(`${API_BASE}/api/arise-todo/news/photos`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ items: items.map(({ link, title, source }) => ({ link, title, source })) }),
    });
    const b = r.ok ? await r.json() : null;
    const got = b?.photos && typeof b.photos === "object" ? b.photos : {};
    const all = keptPhotos(), now = Date.now();
    for (const it of items) {
      if (!Object.prototype.hasOwnProperty.call(got, it.link)) continue;
      all[it.link] = { p: got[it.link] === null ? null : cleanNewsPhoto(got[it.link]), at: now };
      answered.add(it.link);
      waits.delete(it.link);
    }
    if (answered.size) save();
  } catch { /* offline: asked again */ }
  finally {
    for (const it of items) asking.delete(it.link);
    leftOut(items.filter((it) => !answered.has(it.link)).map((it) => it.link));
    tell();
  }
}

/** Each story's real photo, by its link: a photo, null (none found) or undefined (still looking). */
export function useNewsPhotos(token: string | null | undefined, items: { link: string; title: string; source: string }[]): Record<string, NewsPhoto | null | undefined> {
  const [version, setVersion] = useState(0);
  useEffect(() => { const hear = () => setVersion((n) => n + 1); listeners.add(hear); return () => { listeners.delete(hear); }; }, []);
  const all = keptPhotos();
  const now = Date.now();
  const need = newsPhotosToAsk(items ?? [], (link) => all[link], (link) => asking.has(link) || (waits.get(link)?.until ?? 0) > now, now);
  const sig = need.map((it) => it.link).join("\n");
  useEffect(() => {
    if (!need.length || !token) return;
    for (let i = 0; i < need.length; i += NEWS_PHOTO_BATCH) void ask(token, need.slice(i, i + NEWS_PHOTO_BATCH));
  }, [sig, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const links = (items ?? []).map((it) => it.link).join("\n");
  return useMemo(() => {
    const out: Record<string, NewsPhoto | null | undefined> = {};
    // An old "none" stays none while it's asked again.
    for (const it of items ?? []) { const k = all[it.link]; out[it.link] = k ? k.p : undefined; }
    return out;
  }, [links, version]); // eslint-disable-line react-hooks/exhaustive-deps
}
