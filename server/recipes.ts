// Recipes (Premium plugin, Dec 14, 2026): two things the app can't do on the phone.
//   POST /api/recipes/import { url }   -> { recipe } read from the page's own recipe data (shared/recipes.ts recipeFromPage),
//                                         its photo included
//   POST /api/recipes/photo  { data }  -> { photo } a picture of the dish (a small webp or jpeg the phone made), stored
//                                         under an unguessable name, so the whole family sees it in their Recipes
import http from "node:http";
import https from "node:https";
import { randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { recipeFromPage } from "../shared/recipes";
import { downloadUrlAllowed, safeLookup } from "./podDownload";

export type RecipeDeps = {
  /** A public web page's HTML (up to a few MB), or null when it can't be read. */
  fetchPage: (url: URL) => Promise<string | null>;
  /** Stores a picture and answers with its https address. */
  savePhoto: (bytes: Buffer, type: string) => Promise<string>;
};

export const PHOTO_MAX_BYTES = 700_000;
const PER_HOUR = 60;

export function registerRecipeRoutes(app: Express, auth: RequestHandler, deps: RecipeDeps) {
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
