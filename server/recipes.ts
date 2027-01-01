// Recipes (Premium plugin, Dec 14, 2026): two things the app can't do on the phone.
//   POST /api/recipes/import { url }   -> { recipe } read from the page's own recipe data (shared/recipes.ts recipeFromPage),
//                                         its photo included
//   POST /api/recipes/photo  { data }  -> { photo } a picture of the dish (a small webp or jpeg the phone made), stored
//                                         under an unguessable name, so the whole family sees it in their Recipes
//   GET  /api/recipes/library          -> { recipes } the recipe library (1,500 recipes) (shared/recipeLibrary.ts), each with its
//                                         dish's free photo from Wikimedia Commons and the photo's credit (Dec 14, 2026)
//   GET  /api/recipes/library/status   -> how many recipes have a photo yet, and which don't (public: no personal data)
import http from "node:http";
import https from "node:https";
import { randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { gzipSync } from "node:zlib";
import { recipeFromPage } from "../shared/recipes";
import { LIBRARY_CATEGORIES, libraryCuisines, libraryRecipes, lookupPhotos, photoFor, photoKeys, showable, type LibraryRecipe, type PhotoCredit } from "../shared/recipeLibrary";
export { lookupPhotos };
import { downloadUrlAllowed, safeLookup } from "./podDownload";

export type RecipeDeps = {
  /** A public web page's HTML (up to a few MB), or null when it can't be read. */
  fetchPage: (url: URL) => Promise<string | null>;
  /** Stores a picture and answers with its https address. */
  savePhoto: (bytes: Buffer, type: string) => Promise<string>;
  /** Reads JSON from Wikipedia / Wikimedia Commons (tests pass a fake). */
  getJson?: (url: string) => Promise<any>;
};

export const PHOTO_MAX_BYTES = 700_000;
const PER_HOUR = 60;

export function registerRecipeRoutes(app: Express, auth: RequestHandler, deps: RecipeDeps) {
  const library = recipeLibraryService(deps.getJson ?? wikiJson);
  // Look the photos up a little after the server starts, so the first person to open Recipes doesn't wait.
  setTimeout(() => { void library.ready(); }, 5_000).unref?.();
  app.get("/api/recipes/library", auth, async (req: any, res) => {
    if (!who(req)) return res.status(401).json({ message: "Sign in first." });
    const body = await library.body();
    res.set("Cache-Control", "private, no-cache"); // photos can arrive after a first lookup fails
    res.set("Vary", "Accept-Encoding");
    if (/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) { res.set("Content-Encoding", "gzip"); res.type("application/json").send(body.gz); }
    else res.type("application/json").send(body.json);
  });
  app.get("/api/recipes/library/status", async (_req, res) => {
    const { recipes } = await library.ready();
    const missing = recipes.filter((r) => !r.photo);
    res.set("Cache-Control", "no-store");
    res.json({ recipes: recipes.length, withPhoto: recipes.length - missing.length, videos: recipes.filter((r) => r.video).length, missing: missing.map((r) => ({ id: r.id, wiki: r.wiki })) });
  });
  const used = new Map<number, number[]>();
  const tooMany = (id: number) => {
    const now = Date.now(), list = (used.get(id) ?? []).filter((t) => now - t < 3_600_000);
    if (list.length >= PER_HOUR) return true;
    list.push(now); used.set(id, list); return false;
  };
  const who = (req: any) => Number(req.user?.id) || 0;

  app.post("/api/recipes/import", auth, async (req: any, res) => {
    const id = who(req); if (!id) return res.status(401).json({ message: "Sign in first." });
    const url = downloadUrlAllowed(String(req.body?.url ?? "").trim());
    if (!url) return res.status(400).json({ message: "That isn't a web address. Copy the recipe page's link and paste it here." });
    if (tooMany(id)) return res.status(429).json({ message: "That's a lot of recipes in an hour. Try again a little later." });
    let html: string | null = null;
    try { html = await deps.fetchPage(url); } catch { html = null; }
    if (!html) return res.status(502).json({ message: "That page couldn't be opened. Check the link, or type the recipe in." });
    const recipe = recipeFromPage(html, url.toString());
    if (!recipe) return res.status(422).json({ message: "That page doesn't have a recipe Arise can read. Copy the ingredients and steps in instead." });
    res.json({ recipe });
  });

  app.post("/api/recipes/photo", auth, async (req: any, res) => {
    const id = who(req); if (!id) return res.status(401).json({ message: "Sign in first." });
    const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data ?? ""));
    if (!m) return res.status(400).json({ message: "Pick a photo (JPG, PNG or WebP)." });
    const bytes = Buffer.from(m[2], "base64");
    if (!bytes.length || bytes.length > PHOTO_MAX_BYTES) return res.status(413).json({ message: "That photo is too big. Try another." });
    if (tooMany(id)) return res.status(429).json({ message: "That's a lot of photos in an hour. Try again a little later." });
    try { res.json({ photo: await deps.savePhoto(bytes, m[1]) }); }
    catch { res.status(503).json({ message: "The photo couldn't be saved just now. Try again." }); }
  });
}

/** Reads a public page: only public addresses (no local network), up to 4 redirects, 3 MB and 12 seconds. */
export function fetchPublicPage(url: URL, redirects = 4): Promise<string | null> {
  return new Promise((done) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(url, { method: "GET", lookup: safeLookup, timeout: 12_000, headers: {
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Language": "en-US,en;q=0.9" } }, (res) => {
      const code = res.statusCode ?? 0;
      if (code >= 300 && code < 400 && res.headers.location && redirects > 0) {
        res.resume();
        const next = downloadUrlAllowed(new URL(res.headers.location, url).toString());
        return next ? fetchPublicPage(next, redirects - 1).then(done) : done(null);
      }
      if (code !== 200) { res.resume(); return done(null); }
      const chunks: Buffer[] = []; let size = 0;
      res.on("data", (c: Buffer) => { size += c.length; if (size > 3_000_000) { req.destroy(); return done(null); } chunks.push(c); });
      res.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
      res.on("error", () => done(null));
    });
    req.on("timeout", () => { req.destroy(); done(null); });
    req.on("error", () => done(null));
    req.end();
  });
}

/** Recipe photos in Supabase Storage: a public bucket, each under a random name (nothing lists or guesses them). */
export function supabaseRecipePhotos(getDb: () => any, bucketName = "recipe-photos") {
  let ready: Promise<void> | null = null;
  const bucket = () => (ready ??= Promise.resolve(getDb().storage.createBucket?.(bucketName, { public: true, fileSizeLimit: "1MB", allowedMimeTypes: ["image/webp", "image/jpeg", "image/png"] }))
    .then((r: any) => { if (r?.error && !/already exists|duplicate/i.test(r.error.message || "")) console.error(`[${bucketName}] bucket:`, r.error.message); })
    .catch((e: any) => console.error(`[${bucketName}] bucket check:`, e?.message)));
  return async (bytes: Buffer, type: string) => {
    await bucket();
    const path = `${randomUUID()}.${type === "image/png" ? "png" : type === "image/jpeg" ? "jpg" : "webp"}`;
    const store = getDb().storage.from(bucketName);
    const { error } = await store.upload(path, bytes, { contentType: type, upsert: false, cacheControl: "31536000" });
    if (error) throw error;
    return String(store.getPublicUrl(path).data.publicUrl);
  };
}

// ── The recipe library's photos ─────────────────────────────────────────────

// Wikimedia asks every program to say who it is; a link is enough.
const WIKI_AGENT = "AriseToDo/1.0 (https://arisetodo.com; recipe photos)";

async function wikiJson(url: string): Promise<any> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": WIKI_AGENT, "Api-User-Agent": WIKI_AGENT, Accept: "application/json" }, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

/** The library with its photos, looked up once and kept; ready for everyone after the first lookup. */
export function recipeLibraryService(getJson: (url: string) => Promise<any>, refreshMs = 7 * 24 * 3_600_000) {
  let built: { recipes: LibraryRecipe[]; at: number } | null = null;
  let pending: Promise<{ recipes: LibraryRecipe[]; at: number }> | null = null;
  let body: { json: string; gz: Buffer; at: number } | null = null;
  const build = async () => {
    const list = libraryRecipes();
    let photos = new Map<string, PhotoCredit>();
    let firstError = "";
    try { photos = await lookupPhotos(list.flatMap(photoKeys), getJson, { onError: (e: any) => { firstError ||= String(e?.message ?? e); } }); }
    catch (e: any) { console.error("[recipes] photo lookup failed:", e?.message); /* the recipes still go out, with tiles for photos */ }
    // A lookup that found nothing (Wikipedia down) is tried again in 10 minutes rather than kept for a week.
    const at = photos.size ? Date.now() : Date.now() - refreshMs + 600_000;
    const without = list.filter((r) => !photoFor(r, photos));
    const missing = without.map((r) => `${r.id} (${r.file ? `File:${r.file}, ` : ""}${r.wiki})`);
    const picksLost = list.filter((r) => r.file && !photos.has(`File:${r.file}`)).map((r) => `${r.id}: File:${r.file}`);
    console.log(`[recipes] library photos: ${list.length - without.length}/${list.length} recipes`
      + (picksLost.length ? `; picked files not found: ${picksLost.join(" | ")}` : "")
      + (firstError ? ` (Wikipedia: ${firstError})` : "")
      + (missing.length && missing.length < 200 ? `; no photo for ${missing.length} recipes: ${missing.join(" | ")}` : ""));
    return { recipes: list.map((r) => { const photo = photoFor(r, photos); return photo ? { ...r, photo } : r; }), at };
  };
  const ready = async () => {
    if (built && Date.now() - built.at < refreshMs) return built;
    if (!pending) pending = build().then((b) => { built = b; body = null; return b; }).finally(() => { pending = null; });
    if (built) return built; // the old photos meanwhile
    return pending;
  };
  return {
    ready,
    async body() {
      const b = await ready();
      if (!body || body.at !== b.at) {
        const shown = showable(b.recipes); // only recipes with a real photo, once the photos are in
        const json = JSON.stringify({ recipes: shown, categories: LIBRARY_CATEGORIES, cuisines: libraryCuisines(shown) });
        body = { json, gz: gzipSync(json), at: b.at };
      }
      return body;
    },
  };
}
