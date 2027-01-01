// Real photos for every story and slide of the History plugins (shared/warPhotos.ts says how one is chosen). Each is
// looked up on Wikimedia once and kept for everyone (settings key war_photo:v1:<war>:<key>), so a story keeps the same
// photo; a story with no real photo found is asked again after a month.
//   POST /api/wartime/photos  { war, items: [{ key, id } | { key, text, date }] }  ->  { photos: { [key]: WarPhoto | null } }
// `id` is a story in the war's library (shared/warEngine.ts eventId); `text` is one line of the day's life (what the
// slide is about), on its date.
import type { Express, RequestHandler } from "express";
import { isWarId, type WarId } from "../shared/warList";
import { photoPickOf, warEngine } from "../shared/wars";
import { isDay } from "../shared/warEngine";
import { findWarPhoto, textKey, type GetJson, type PhotoAsk, type WarPhoto } from "../shared/warPhotos";

type Settings = { getSetting(key: string): Promise<string | null | undefined>; upsertSetting(key: string, value: string): Promise<unknown> };
type Kept = { photo: WarPhoto | null; at: number };

// Wikimedia asks every program to say who it is; a link is enough.
const WIKI_AGENT = "AriseToDo/1.0 (https://arisetodo.com; history photos)";
export async function wikiJson(url: string): Promise<any> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": WIKI_AGENT, "Api-User-Agent": WIKI_AGENT, Accept: "application/json" }, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

export const MAX_ITEMS = 16;
const RETRY_NONE = 30 * 86_400_000;

/** What a photo is looked up for, and the key it's kept under; null for an item that isn't one. */
export function askOf(war: WarId, item: any): { key: string; ask: PhotoAsk } | null {
  if (typeof item?.id === "string" && item.id.length <= 60) {
    const ev = warEngine(war).byId(item.id);
    return ev ? { key: `ev:${item.id}`, ask: { title: ev.t, text: ev.b, date: ev.d, pick: photoPickOf(war, ev.t) } } : null;
  }
  // A stretch of the war (The Phoney War): the Wikipedia article about it (without "The"), else a search.
  const phase = typeof item?.phase === "string" ? item.phase.replace(/\s+/g, " ").trim().slice(0, 120) : "";
  if (phase.length >= 4 && isDay(item?.date)) return { key: `ph:${textKey(phase)}`, ask: { title: phase, date: item.date, pick: { article: phase.replace(/^the\s+/i, "") } } };
  const text = typeof item?.text === "string" ? item.text.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  if (text.length >= 8 && isDay(item?.date)) return { key: `tx:${item.date}:${textKey(text)}`, ask: { title: text, date: item.date } };
  return null;
}

export function warPhotoService(settings: Settings, getJson: GetJson = wikiJson, now = () => Date.now()) {
  const memory = new Map<string, Kept>();
  const busy = new Map<string, Promise<WarPhoto | null>>();
  // A few at a time, so one busy day can't flood Wikimedia.
  let running = 0;
  const waiting: (() => void)[] = [];
  const slot = async <T,>(fn: () => Promise<T>): Promise<T> => {
    if (running >= 4) await new Promise<void>((go) => waiting.push(go));
    running++;
    try { return await fn(); } finally { running--; waiting.shift()?.(); }
  };
  const fresh = (k: Kept) => k.photo !== null || now() - k.at < RETRY_NONE;
  async function photo(war: WarId, key: string, ask: PhotoAsk): Promise<WarPhoto | null> {
    const store = `war_photo:v1:${war}:${key}`;
    const hit = memory.get(store);
    if (hit && fresh(hit)) return hit.photo;
    let job = busy.get(store);
    if (!job) {
      job = (async () => {
        const saved = await settings.getSetting(store).catch(() => null);
        if (saved) { try { const k = JSON.parse(saved) as Kept; if (fresh(k)) { memory.set(store, k); return k.photo; } } catch { /* look again */ } }
        const engine = warEngine(war);
        const found = await slot(() => findWarPhoto(ask, { start: engine.START, end: engine.END }, getJson));
        const kept: Kept = { photo: found, at: now() };
        memory.set(store, kept);
        if (memory.size > 5000) memory.delete(memory.keys().next().value!);
        await settings.upsertSetting(store, JSON.stringify(kept)).catch(() => {});
        return found;
      })().finally(() => busy.delete(store));
      busy.set(store, job);
    }
    return job;
  }
  return { photo };
}

export function registerWartimePhotoRoutes(app: Express, auth: RequestHandler, settings: Settings, deps: { getJson?: GetJson } = {}) {
  const service = warPhotoService(settings, deps.getJson ?? wikiJson);
  app.post("/api/wartime/photos", auth, async (req: any, res) => {
    const war: WarId = isWarId(req.body?.war) ? req.body.war : "ww2";
    const items: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, MAX_ITEMS) : [];
    const photos: Record<string, WarPhoto | null> = {};
    let failed = 0;
    await Promise.all(items.map(async (item) => {
      const k = typeof item?.key === "string" ? item.key.slice(0, 80) : "";
      const a = k ? askOf(war, item) : null;
      if (!a) return;
      try { photos[k] = await service.photo(war, a.key, a.ask); } catch { failed++; }
    }));
    if (failed && !Object.keys(photos).length) return res.status(503).json({ message: "Photos couldn't be loaded right now." });
    res.set("Cache-Control", "private, max-age=3600");
    res.json({ photos });
  });
}
