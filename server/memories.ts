// Arise Memories (shared/memories.ts): the family photo vault's routes.
//
//   GET  /api/memories              the vault (photos, albums, people), who's in it, space used and the limit
//   POST /api/memories/upload-url   signed links to send one photo (and its small copy) straight to storage
//   POST /api/memories/op           one change (add photos, tag people, albums, favorites, delete…)
//   POST /api/memories/urls         short-lived links to show photos (only photos in your own vault)
//   POST /api/memories/describe     the AI looks at one photo and writes what it sees, for search
//
// A vault is the FamilyHub family's when you're in one (everyone in it shares it), else your own.
// Photos go in the Drive bucket ("life-drive-photos", private, already made by server/driveApp.ts)
// under memories/<vault>/; this server makes no bucket and changes no table. The vault's list of
// photos and albums is one JSON setting per vault, changed one operation at a time under a lock.
import type { Express, RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { MAX_PHOTO_BYTES, MEMORY_TYPES, applyMemoryOp, cleanVault, emptyVault, pathOk, vaultBytes, type MemoriesVault, type MemoryOp, type NewPhoto } from "../shared/memories";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";

export const MEMORIES_BUCKET = "life-drive-photos";

export type MemoriesDeps = {
  getAdminSupabase: () => any;
  getSetting: (key: string) => Promise<string | null | undefined>;
  upsertSetting: (key: string, value: string) => Promise<void>;
  /** The FamilyHub this person is in: its owner, name and people; null when they're in none. */
  family: (userId: number) => Promise<{ ownerId: number; name: string; members: { id: number; name: string }[] } | null>;
  /** This person's storage space in bytes (the same space Drive uses). */
  storageLimitFor: (userId: number) => Promise<number>;
  nameOf: (userId: number) => Promise<string>;
  /** The paid AI allowance, as every hub AI tool uses it. */
  aiMeter: RequestHandler;
  /** What the AI sees in a photo (a link it can open). Left out where no AI is set up. */
  describe?: (imageUrl: string) => Promise<{ caption: string; tags: string[] }>;
};

export type Vault = { key: string; prefix: string; kind: "family" | "me"; ownerId: number; name: string; members: { id: number; name: string }[] };

/** Whose vault a signed-in person uses: their family's, or their own. */
export async function vaultFor(userId: number, deps: Pick<MemoriesDeps, "family" | "nameOf">): Promise<Vault> {
  const fam = await deps.family(userId).catch(() => null);
  if (fam && fam.members.some((m) => m.id === userId)) return { key: `memories_vault_f${fam.ownerId}`, prefix: `memories/f${fam.ownerId}/`, kind: "family", ownerId: fam.ownerId, name: fam.name || "Your family", members: fam.members };
  return { key: `memories_vault_u${userId}`, prefix: `memories/u${userId}/`, kind: "me", ownerId: userId, name: "Only you", members: [{ id: userId, name: await deps.nameOf(userId).catch(() => "You") }] };
}

/** One lock per vault, so two changes at once can't both rewrite the vault from the same old copy. */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}

const DESCRIBE_PROMPT = [
  "You describe family photos so they can be found by search later.",
  "Say what is in the photo: the place or scene (beach, kitchen, park, snow), things (cake, dog, tree, bike), activities and events (birthday, swimming, graduation, Christmas), season and time of day.",
  "Never identify, name or guess who anyone is, and never describe anyone's race, ethnicity, religion, health, body or attractiveness. You may count people and say 'a child', 'two adults' or 'a baby'.",
  'Answer with one JSON object only: {"caption": "one short plain sentence", "tags": ["up to 12 single lowercase words"]}.',
].join(" ");

/** The AI look, with OpenAI's vision model (as the food lookup uses it). A small copy and low detail keep it cheap. */
export async function describeWithOpenAI(imageUrl: string): Promise<{ caption: string; tags: string[] }> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4.1", temperature: 0.2, max_tokens: 300, response_format: { type: "json_object" }, messages: [{ role: "system", content: DESCRIBE_PROMPT }, { role: "user", content: [{ type: "text", text: "Describe this photo." }, { type: "image_url", image_url: { url: imageUrl, detail: "low" } }] }] }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(res.status === 429 ? "busy" : "failed");
  const payload: any = await res.json().catch(() => null);
  const out = JSON.parse(String(payload?.choices?.[0]?.message?.content || "{}"));
  return { caption: String(out?.caption || "").slice(0, 200), tags: Array.isArray(out?.tags) ? out.tags.map((t: unknown) => String(t).toLowerCase().trim()).filter((t: string) => /^[\p{L}\p{N} -]{1,30}$/u.test(t)).slice(0, 12) : [] };
}

const describes = createAttemptLimiter({ max: 120, windowMs: 10 * 60_000 });

export function registerMemoriesRoutes(app: Express, authMiddleware: RequestHandler, deps: MemoriesDeps) {
  const me = (req: any): { id: number } | null => (Number.isSafeInteger(Number(req.user?.id)) && Number(req.user?.id) > 0 ? { id: Number(req.user.id) } : null);
  const read = async (v: Vault): Promise<MemoriesVault> => {
    const raw = await deps.getSetting(v.key);
    if (!raw) return emptyVault();
    try { return cleanVault(JSON.parse(raw)); } catch { return emptyVault(); }
  };
  const limitOf = async (v: Vault, userId: number) => {
    // A family's vault uses the bigger space of the family's owner and the person adding photos,
    // so whoever in the family has Todo Super App Unlimited lifts it for everyone.
    const [a, b] = await Promise.all([deps.storageLimitFor(v.ownerId).catch(() => 0), v.ownerId === userId ? Promise.resolve(0) : deps.storageLimitFor(userId).catch(() => 0)]);
    return Math.max(a, b);
  };
  const removeFiles = async (paths: string[]) => {
    const safe = paths.filter(pathOk);
    if (!safe.length) return;
    const { error } = await deps.getAdminSupabase().storage.from(MEMORIES_BUCKET).remove(safe);
    if (error) console.error("[memories] could not delete files:", error.message || error);
  };
  /** Bytes of a stored file, or null when it isn't there. */
  const storedSize = async (path: string): Promise<number | null> => {
    const cut = path.lastIndexOf("/");
    const { data, error } = await deps.getAdminSupabase().storage.from(MEMORIES_BUCKET).list(path.slice(0, cut), { search: path.slice(cut + 1), limit: 5 });
    if (error) throw error;
    const row = (data || []).find((f: any) => f?.name === path.slice(cut + 1));
    return row ? Math.max(0, Number(row.metadata?.size) || 0) : null;
  };
  const change = (v: Vault, userId: number, op: MemoryOp) => withLock(v.key, async () => {
    const vault = await read(v);
    const who = { id: userId, name: v.members.find((m) => m.id === userId)?.name || (await deps.nameOf(userId).catch(() => "")), owner: v.ownerId === userId };
    const result = applyMemoryOp(vault, op, who);
    if (result.error) return result;
    await deps.upsertSetting(v.key, JSON.stringify(result.vault));
    return result;
  });

  app.get("/api/memories", authMiddleware, async (req: any, res) => {
    const user = me(req); if (!user) return res.status(401).json({ message: "Sign in first." });
    try {
      const v = await vaultFor(user.id, deps);
      const [vault, limit] = await Promise.all([read(v), limitOf(v, user.id)]);
      res.json({ vault, space: { kind: v.kind, name: v.name, members: v.members, owner: v.ownerId === user.id }, usedBytes: vaultBytes(vault), limitBytes: limit, me: user.id });
    } catch (e: any) {
      console.error("[memories] load failed:", e?.message || e);
      res.status(500).json({ message: "Memories couldn't open just now. Try again." });
    }
  });

  app.post("/api/memories/upload-url", authMiddleware, async (req: any, res) => {
    const user = me(req); if (!user) return res.status(401).json({ message: "Sign in first." });
    try {
      const size = Number(req.body?.size) || 0, thumbSize = Math.max(0, Number(req.body?.thumbSize) || 0);
      const type = String(req.body?.type || "").split(";")[0].toLowerCase();
      const ext = MEMORY_TYPES[type];
      if (!ext) return res.status(415).json({ message: "Memories keeps photos: JPEG, PNG, HEIC, WebP or GIF." });
      if (!(size > 0)) return res.status(400).json({ message: "That photo is empty. Please choose it again." });
      if (size > MAX_PHOTO_BYTES || thumbSize > 2 * 1024 * 1024) return res.status(413).json({ message: "Keep each photo under 40 MB." });
      const v = await vaultFor(user.id, deps);
      const [vault, limit] = await Promise.all([read(v), limitOf(v, user.id)]);
      if (vaultBytes(vault) + size + thumbSize > limit) return res.status(413).json({ message: "Memories is out of space. Delete some photos, or get Todo Super App Unlimited for 50 GB.", code: "memories_storage_full" });
      const id = randomUUID().replace(/-/g, "").slice(0, 20);
      const base = `${v.prefix}${Date.now()}-${id}`;
      const path = `${base}.${ext}`, thumbPath = `${base}.thumb.jpg`;
      const bucket = deps.getAdminSupabase().storage.from(MEMORIES_BUCKET);
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error || !data?.signedUrl) throw error || new Error("no signed url");
      let thumb: { thumbPath: string; thumbUrl: string } | null = null;
      if (thumbSize > 0) {
        const t = await bucket.createSignedUploadUrl(thumbPath);
        if (!t.error && t.data?.signedUrl) thumb = { thumbPath, thumbUrl: t.data.signedUrl };
      }
      res.json({ id, path, signedUrl: data.signedUrl, contentType: type, ...(thumb || {}) });
    } catch (e: any) {
      console.error("[memories] upload link failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't start that upload. Try again." });
    }
  });

  app.post("/api/memories/op", authMiddleware, async (req: any, res) => {
    const user = me(req); if (!user) return res.status(401).json({ message: "Sign in first." });
    const op = req.body?.op as MemoryOp | undefined;
    if (!op || typeof op !== "object" || typeof (op as any).op !== "string") return res.status(400).json({ message: "Unknown change." });
    if (op.op === "ai") return res.status(403).json({ message: "Only Arise can add what the AI saw." });
    try {
      const v = await vaultFor(user.id, deps);
      let checked: MemoryOp = op;
      if (op.op === "add") {
        // Only photos stored in this vault's own folder can be added to it.
        if (!Array.isArray(op.photos) || op.photos.length > 200 || op.photos.some((p) => !pathOk(p?.path) || !p.path.startsWith(v.prefix) || (p.thumbPath !== undefined && (!pathOk(p.thumbPath) || !p.thumbPath.startsWith(v.prefix)))))
          return res.status(403).json({ message: "Those photos aren't in your vault." });
        // The size that counts is what storage holds, not what the phone said, so the space can't be dodged.
        const photos: NewPhoto[] = [];
        for (const p of op.photos) {
          const size = await storedSize(p.path);
          if (size === null) return res.status(400).json({ message: "A photo didn't finish uploading. Please add it again." });
          const thumb = p.thumbPath ? await storedSize(p.thumbPath) : null;
          const { thumbPath, ...rest } = p;
          photos.push({ ...rest, size: size + (thumb || 0), ...(thumbPath && thumb !== null ? { thumbPath } : {}) });
        }
        const [vault, limit] = await Promise.all([read(v), limitOf(v, user.id)]);
        if (vaultBytes(vault) + photos.reduce((n, p) => n + p.size, 0) > limit + 1024 * 1024) {
          await removeFiles(photos.flatMap((p) => [p.path, ...(p.thumbPath ? [p.thumbPath] : [])]));
          return res.status(413).json({ message: "Memories is out of space. Delete some photos, or get Todo Super App Unlimited for 50 GB.", code: "memories_storage_full" });
        }
        checked = { op: "add", photos };
      }
      const result = await change(v, user.id, checked);
      if (result.error) return res.status(400).json({ message: result.error });
      if (result.removedPaths.length) await removeFiles(result.removedPaths.filter((p) => p.startsWith(v.prefix)));
      res.json({ vault: result.vault, usedBytes: vaultBytes(result.vault) });
    } catch (e: any) {
      console.error("[memories] change failed:", e?.message || e);
      res.status(500).json({ message: "That didn't save. Try again." });
    }
  });

  app.post("/api/memories/urls", authMiddleware, async (req: any, res) => {
    const user = me(req); if (!user) return res.status(401).json({ message: "Sign in first." });
    try {
      const v = await vaultFor(user.id, deps);
      const asked: string[] = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 120) : [];
      // Links only for photos in your own vault: never someone else's, whatever path is sent.
      const paths = [...new Set(asked.filter((p) => pathOk(p) && p.startsWith(v.prefix)))];
      if (!paths.length) return res.json({ urls: {} });
      const download = req.body?.download === true;
      const bucket = deps.getAdminSupabase().storage.from(MEMORIES_BUCKET);
      const urls: Record<string, string> = {};
      if (download && paths.length === 1) {
        const { data, error } = await bucket.createSignedUrl(paths[0], 3600, { download: true });
        if (error) throw error;
        if (data?.signedUrl) urls[paths[0]] = data.signedUrl;
      } else {
        const { data, error } = await bucket.createSignedUrls(paths, 3600);
        if (error) throw error;
        for (const row of data || []) if (row?.path && row?.signedUrl) urls[row.path] = row.signedUrl;
      }
      res.json({ urls });
    } catch (e: any) {
      console.error("[memories] links failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't show those photos. Try again." });
    }
  });

  app.post("/api/memories/describe", authMiddleware, deps.aiMeter, async (req: any, res) => {
    const user = me(req); if (!user) return res.status(401).json({ message: "Sign in first." });
    if (!deps.describe) return res.status(503).json({ message: "AI search isn't set up on this site yet." });
    const who = `u${user.id}`;
    const wait = describes.retryAfter(who);
    if (wait > 0) return res.status(429).json({ message: `That's a lot of photos at once. Try again in ${waitWords(wait)}.` });
    describes.fail(who);
    try {
      const v = await vaultFor(user.id, deps);
      const vault = await read(v);
      const photo = vault.photos.find((p) => p.id === String(req.body?.id || ""));
      if (!photo) return res.status(404).json({ message: "That photo is gone." });
      const path = photo.thumbPath || photo.path;
      if (!path.startsWith(v.prefix)) return res.status(403).json({ message: "That photo isn't in your vault." });
      const { data, error } = await deps.getAdminSupabase().storage.from(MEMORIES_BUCKET).createSignedUrl(path, 600);
      if (error || !data?.signedUrl) throw error || new Error("no link");
      const seen = await deps.describe(data.signedUrl);
      const result = await change(v, user.id, { op: "ai", id: photo.id, caption: seen.caption, tags: seen.tags });
      if (result.error) return res.status(400).json({ message: result.error });
      res.json({ photo: result.vault.photos.find((p) => p.id === photo.id) });
    } catch (e: any) {
      console.error("[memories] describe failed:", e?.message || e);
      res.status(502).json({ message: "The AI couldn't look at that photo just now." });
    }
  });
}
