// Book and 5-Minute Read covers, fetched once and kept (Dec 27, 2026; the owner: "book covers take forever to load on
// arise reader mobile and desktop"). Before, every cover a library page showed made the server fetch the picture
// again from Open Library, Amazon or Wikimedia (Open Library often takes seconds), and in the iPhone app Wikimedia's
// pictures could fail outright, leaving the drawn stand-in. Now a cover is fetched once, saved in a private storage
// bucket ("arise-covers") and in memory, and sent from there, with a month-long browser cache.
export type CoverStore = {
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
};
export type Cover = { data: Buffer; type: string };

const UA = "ARISEReader/1.0 (https://www.arisereader.com; reading app for schools)";
const MAX_BYTES = 4 * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/;

/** A short, stable name for a cover's address, so a changed cover is fetched again. */
export function coverKey(prefix: string, id: string | number, url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i++) h = ((h * 33) ^ url.charCodeAt(i)) >>> 0;
  return `${prefix}/${String(id).replace(/[^a-z0-9_-]/gi, "")}-${h.toString(36)}`;
}

/** Fetches a picture from its home site; null if it isn't a picture or takes too long. */
export async function fetchPicture(url: string, timeoutMs = 12000, fetcher: typeof fetch = fetch): Promise<Cover | null> {
  try {
    const r = await fetcher(url, { headers: { "User-Agent": UA, Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" }, redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    const type = String(r.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!IMAGE.test(type)) return null;
    const data = Buffer.from(await r.arrayBuffer());
    if (!data.length || data.length > MAX_BYTES) return null;
    return { data, type };
  } catch { return null; }
}

export function createCoverCache(deps: { store: CoverStore | null; fetcher?: typeof fetch; memoryBytes?: number }) {
  const mem = new Map<string, Cover>();
  let memBytes = 0;
  const cap = deps.memoryBytes ?? 80 * 1024 * 1024;
  const inflight = new Map<string, Promise<Cover | null>>();
  const remember = (key: string, c: Cover) => {
    if (mem.has(key)) return;
    mem.set(key, c); memBytes += c.data.length;
    for (const [k, v] of mem) { if (memBytes <= cap) break; mem.delete(k); memBytes -= v.data.length; }
  };
  const touch = (key: string) => { const c = mem.get(key); if (c) { mem.delete(key); mem.set(key, c); } return c; };

  /** The cover saved under `key`, fetching it from `url` (and saving it) the first time. */
  async function get(key: string, url: string): Promise<Cover | null> {
    const hot = touch(key);
    if (hot) return hot;
    const pending = inflight.get(key);
    if (pending) return pending;
    const work = (async () => {
      const saved = await deps.store?.getFile(`${key}`).catch(() => null);
      if (saved?.data?.length) { const c = { data: saved.data, type: saved.type || "image/jpeg" }; remember(key, c); return c; }
      const fresh = await fetchPicture(url, 12000, deps.fetcher);
      if (!fresh) return null;
      remember(key, fresh);
      await deps.store?.putFile(key, fresh.data, fresh.type).catch((e: any) => console.error("[covers] save:", e?.message));
      return fresh;
    })();
    inflight.set(key, work);
    try { return await work; } finally { inflight.delete(key); }
  }

  /** The cover saved under `key` (memory, then storage), without fetching anything; null if none is saved. */
  async function saved(key: string): Promise<Cover | null> {
    const hot = touch(key);
    if (hot) return hot;
    const s = await deps.store?.getFile(key).catch(() => null);
    if (!s?.data?.length) return null;
    const c = { data: s.data, type: s.type || "image/jpeg" };
    remember(key, c);
    return c;
  }

  /** Saves a cover under `key` too (memory and storage). */
  async function keep(key: string, c: Cover): Promise<void> {
    if (mem.has(key)) return;
    remember(key, c);
    await deps.store?.putFile(key, c.data, c.type).catch((e: any) => console.error("[covers] save:", e?.message));
  }

  /** Is this cover already saved (in memory or storage)? */
  async function has(key: string): Promise<boolean> {
    if (mem.has(key)) return true;
    const saved = await deps.store?.getFile(key).catch(() => null);
    if (saved?.data?.length) { remember(key, { data: saved.data, type: saved.type }); return true; }
    return false;
  }

  /** Sends a cover with a long browser cache and an ETag, so a second visit costs nothing. */
  function send(req: any, res: any, c: Cover, key: string) {
    const etag = `"${key.split("/").pop()}-${c.data.length}"`;
    res.setHeader("Cache-Control", "public, max-age=2592000, stale-while-revalidate=31536000");
    res.setHeader("ETag", etag);
    if (req.headers?.["if-none-match"] === etag) return res.status(304).end();
    res.setHeader("Content-Type", c.type);
    return res.send(c.data);
  }

  return { get, has, saved, keep, send, memorySize: () => memBytes };
}
export type CoverCache = ReturnType<typeof createCoverCache>;

let shared: CoverCache | null = null;
/** The one cover cache for the server: saved in the private "arise-covers" bucket. */
export async function sharedCovers(): Promise<CoverCache> {
  if (shared) return shared;
  const [{ supabaseMailStore }, { getAdminSupabase }] = await Promise.all([import("./ariseMail"), import("./supabase")]);
  shared ??= createCoverCache({ store: supabaseMailStore(getAdminSupabase, "arise-covers") });
  return shared;
}
