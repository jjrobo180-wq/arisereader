// Real photos for the News plugin's stories (shared/newsStoryPhotos.ts says how one is found). Each story is looked up
// once and kept for everyone (settings key news_photo:v1:<hash of its link>); a story with no photo found is looked
// up again after a few hours, since news photos often appear later.
//   POST /api/arise-todo/news/photos  { items: [{ link, title, source }] }  ->  { photos: { [link]: NewsPhoto | null } }
// At most 20 stories a request, 4 lookups at a time, and an answer within about 8 seconds: a story still being looked
// up is left out (the app asks again a few seconds later), null means none was found.
import type { Express, RequestHandler } from "express";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { GetJson } from "../shared/warPhotos";
import {
  cleanNewsPhotoItem, findNewsMore, findNewsPhoto, NEWS_PHOTO_BATCH, type NewsMore, NEWS_PHOTO_RETRY_NONE_MS,
  type FetchAsk, type FetchText, type NewsPhoto, type NewsPhotoItem,
} from "../shared/newsStoryPhotos";
import { wikiJson } from "./wartimePhotos";

type Settings = { getSetting(key: string): Promise<string | null | undefined>; upsertSetting(key: string, value: string): Promise<unknown> };
type Kept = { photo: NewsPhoto | null; at: number };

const FETCH_TIMEOUT = 6000;
export const ANSWER_WITHIN = 7500;

/* ---------------- reading publishers' pages safely ---------------- */

/** An address on this machine or a private network (never read on a user's behalf). */
export function privateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19));
  }
  if (v === 6) {
    const s = ip.toLowerCase();
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return privateAddress(mapped[1]);
    return s === "::" || s === "::1" || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || s.startsWith("ff");
  }
  return true;
}

export async function publicHost(host: string): Promise<boolean> {
  const h = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!h || h === "localhost" || /\.(localhost|local|internal|lan|home|corp)$/.test(h)) return false;
  if (isIP(h)) return !privateAddress(h);
  if (!h.includes(".")) return false;
  try {
    const all = await lookup(h, { all: true });
    return all.length > 0 && all.every((a) => !privateAddress(a.address));
  } catch { return false; }
}

/** Reads a page for the lookup: https only, public hosts only (each redirect checked too), at most `maxBytes`,
 *  stopping after the <head> when asked, within 6 seconds. */
export const fetchPageText: FetchText = async (start: string, ask: FetchAsk = {}) => {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try {
    let url = start, method = ask.method ?? "GET", body = ask.body;
    for (let hop = 0; hop < 5; hop++) {
      const u = new URL(url);
      if (u.protocol !== "https:" || !(await publicHost(u.hostname))) throw new Error("not a public https address");
      const google = /(^|\.)google\.com$/i.test(u.hostname);
      const r = await fetch(url, {
        method, body, redirect: "manual", signal: ctl.signal,
        headers: { ...(ask.headers ?? {}), ...(google ? { Cookie: "CONSENT=YES+" } : {}) },
      });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        url = new URL(r.headers.get("location")!, url).toString();
        if (r.status !== 307 && r.status !== 308) { method = "GET"; body = undefined; }
        try { await r.body?.cancel(); } catch { /* fine */ }
        continue;
      }
      const max = ask.maxBytes ?? 300_000;
      const reader = r.body?.getReader();
      const dec = new TextDecoder("utf-8", { fatal: false });
      let text = "", bytes = 0;
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          text += dec.decode(value, { stream: true });
          if (bytes >= max || (ask.headOnly && /<\/head\s*>|<body[\s>]/i.test(text))) { try { await reader.cancel(); } catch { /* fine */ } break; }
        }
      }
      return { status: r.status, url, text: text.slice(0, max) };
    }
    throw new Error("too many redirects");
  } finally { clearTimeout(timer); }
};

const IMAGE_MAX = 6_000_000;
/** A picture for the app: https only, public hosts only (each redirect checked), an image type, at most 6 MB. */
export async function fetchImageBytes(start: string): Promise<{ type: string; bytes: Buffer } | null> {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try {
    let url = start;
    for (let hop = 0; hop < 5; hop++) {
      let u: URL;
      try { u = new URL(url); } catch { return null; }
      if (u.protocol !== "https:" || !(await publicHost(u.hostname))) return null;
      const r = await fetch(url, { redirect: "manual", signal: ctl.signal, headers: { Accept: "image/*" } });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        url = new URL(r.headers.get("location")!, url).toString();
        try { await r.body?.cancel(); } catch { /* fine */ }
        continue;
      }
      const type = (r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!r.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) { try { await r.body?.cancel(); } catch { /* fine */ } return null; }
      const reader = r.body?.getReader();
      if (!reader) return null;
      const parts: Uint8Array[] = [];
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > IMAGE_MAX) { try { await reader.cancel(); } catch { /* fine */ } return null; }
        parts.push(value);
      }
      return { type, bytes: Buffer.concat(parts) };
    }
    return null;
  } finally { clearTimeout(timer); }
}

/* ---------------- looking each story up once ---------------- */

/** The settings key a story's photo is kept under. */
// v2 (Jan 1, 2027): looked up again with Bing News as the second way to the article's photo (v1 found none on the
// article itself).
export const photoKey = (link: string) => `news_photo:v2:${createHash("sha256").update(link).digest("base64url").slice(0, 22)}`;

export function newsPhotoService(settings: Settings, deps: { fetchText?: FetchText; getJson?: GetJson; now?: () => number; atOnce?: number } = {}) {
  const fetchText = deps.fetchText ?? fetchPageText, getJson = deps.getJson ?? wikiJson, now = deps.now ?? (() => Date.now());
  const memory = new Map<string, Kept>();
  const busy = new Map<string, Promise<NewsPhoto | null>>();
  // A few at a time, so a screenful of stories can't flood Google, publishers or Wikimedia.
  const atOnce = deps.atOnce ?? 4;
  let running = 0;
  const waiting: (() => void)[] = [];
  const slot = async <T,>(fn: () => Promise<T>): Promise<T> => {
    while (running >= atOnce) await new Promise<void>((go) => waiting.push(go));
    running++;
    try { return await fn(); } finally { running--; waiting.shift()?.(); }
  };
  const fresh = (k: Kept) => k.photo !== null || now() - k.at < NEWS_PHOTO_RETRY_NONE_MS;
  function photo(item: NewsPhotoItem): Promise<NewsPhoto | null> {
    const key = photoKey(item.link);
    const hit = memory.get(key);
    if (hit && fresh(hit)) return Promise.resolve(hit.photo);
    let job = busy.get(key);
    if (!job) {
      job = (async () => {
        const saved = await settings.getSetting(key).catch(() => null);
        if (saved) { try { const k = JSON.parse(saved) as Kept; if (k && typeof k.at === "number" && fresh(k)) { memory.set(key, k); return k.photo; } } catch { /* look again */ } }
        // An error (nothing could be reached) isn't kept: the story is looked up again next time.
        const found = await slot(() => findNewsPhoto(item, { fetchText, getJson }));
        const kept: Kept = { photo: found, at: now() };
        memory.set(key, kept);
        if (memory.size > 3000) memory.delete(memory.keys().next().value!);
        await settings.upsertSetting(key, JSON.stringify(kept)).catch(() => {});
        return found;
      })().finally(() => busy.delete(key));
      busy.set(key, job);
    }
    return job;
  }
  return { photo, running: () => running };
}

export function registerNewsStoryPhotoRoutes(app: Express, auth: RequestHandler, settings: Settings, deps: { fetchText?: FetchText; getJson?: GetJson; now?: () => number; within?: number } = {}) {
  const service = newsPhotoService(settings, deps);
  app.post("/api/arise-todo/news/photos", auth, async (req: any, res) => {
    const raw: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, NEWS_PHOTO_BATCH * 2) : [];
    const items = [...new Map(raw.map(cleanNewsPhotoItem).filter((x): x is NewsPhotoItem => !!x).map((x) => [x.link, x])).values()].slice(0, NEWS_PHOTO_BATCH);
    const photos: Record<string, NewsPhoto | null> = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<void>((go) => { timer = setTimeout(go, deps.within ?? ANSWER_WITHIN); });
    // Each answer goes in as soon as it's ready; what isn't ready in time is left out (and keeps being looked up).
    const all = Promise.all(items.map((it) => service.photo(it).then((p) => { photos[it.link] = p; }, () => { /* left out: asked again */ })));
    await Promise.race([all, late]);
    clearTimeout(timer);
    res.set("Cache-Control", "no-store");
    res.json({ photos: { ...photos } });
  });

  // A story's photo, read for the app so it can find plain bands baked into the picture and show only the real
  // photo edge to edge (shared/newsPhotoTrim.ts; the owner, Jan 2, 2027: "the pic should be full screen"). Used only
  // when the publisher's own server doesn't let the app read the picture. https, public hosts, images, at most 6 MB.
  //   POST /api/arise-todo/news/image  { src }  ->  the image's bytes
  app.post("/api/arise-todo/news/image", auth, async (req: any, res) => {
    const src = typeof req.body?.src === "string" ? req.body.src.slice(0, 2000) : "";
    const got = await fetchImageBytes(src).catch(() => null);
    if (!got) return res.status(404).json({ message: "That picture can't be read." });
    res.set("Content-Type", got.type);
    res.set("Cache-Control", "private, max-age=86400");
    res.send(got.bytes);
  });

  // Read more (the owner, Jan 1, 2027: "add a read more button that allows more information about the news article"):
  //   POST /api/arise-todo/news/more  { link, title, source }  ->  { more: NewsMore | null }
  // The article's description and first few paragraphs (shared/newsStoryPhotos.ts articleMore), kept for half an hour.
  const fetchText = deps.fetchText ?? fetchPageText;
  const mores = new Map<string, { at: number; more: NewsMore | null }>();
  const moreBusy = new Map<string, Promise<NewsMore | null>>();
  app.post("/api/arise-todo/news/more", auth, async (req: any, res) => {
    const item = cleanNewsPhotoItem(req.body);
    if (!item) return res.status(400).json({ message: "That story can't be read." });
    const key = item.link, now = Date.now(), hit = mores.get(key);
    res.set("Cache-Control", "no-store");
    if (hit && now - hit.at < 30 * 60_000) return res.json({ more: hit.more });
    let job = moreBusy.get(key);
    if (!job) {
      job = findNewsMore(item, fetchText).catch(() => null).then((more) => {
        mores.set(key, { at: Date.now(), more });
        if (mores.size > 800) mores.delete(mores.keys().next().value!);
        return more;
      }).finally(() => moreBusy.delete(key));
      moreBusy.set(key, job);
    }
    res.json({ more: await job });
  });
}
