// Family Photos (shared/familyPhotos.ts): the family photo feed's routes.
//
// Signed in (a family member, or someone who joined from the link):
//   GET  /api/family-photos?feed=&before=   a page of the feed, who's in it, the link, space used, your other feeds
//   POST /api/family-photos/upload-url      signed links to send one photo or video (and its small copy) to storage
//   POST /api/family-photos/op              one change: post, caption, delete, heart, comment, take someone out
//   POST /api/family-photos/urls            short-lived links to show full photos and play videos in a feed you're in
//   POST /api/family-photos/link            the feed's owner turns the share link on or off, or makes a new one
//   POST /api/family-photos/join            someone signed in joins a feed from its link
//
// The share link, no account (rate limited by address):
//   GET  /api/public/family-photos/:token            the feed, read only, with links to its small copies
//   POST /api/public/family-photos/:token/upload-url  a guest sends a photo (never a video: that needs an account)
//   POST /api/public/family-photos/:token/post        a guest posts the photos they sent, under the name they give
//   POST /api/public/family-photos/:token/remove      a guest takes back their own post (their browser's secret)
//   POST /api/public/family-photos/:token/urls        full photos of the feed, only paths that are in it
//
// A feed is the FamilyHub family's when you're in one, else your own. Files go in the Drive bucket
// ("life-drive-photos", private; made by server/driveApp.ts) under family-photos/<feed>/; this server makes no
// bucket and changes no table. The feed is one JSON setting, changed one operation at a time under a lock.
import type { Express, RequestHandler } from "express";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import {
  FP_ACCOUNT_WORDS, FP_LIMITS, FP_MAX_PHOTO_BYTES, FP_MAX_THUMB_BYTES, FP_MAX_VIDEO_BYTES, FP_PHOTO_TYPES, FP_VIDEO_TYPES,
  applyFpOp, cleanFeed, emptyFeed, feedBytes, feedKeyOk, feedPaths, feedPrefix, fpPathOk, guestPrefix, idOk, joinFeed, linkTokenOk,
  pagePaths, postHeadline, viewFeed, type FpFeed, type FpOp, type FpPage, type FpResult, type FpViewer, type FpWho, type NewMedia,
  libraryOf,
} from "../shared/familyPhotos";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";

export const FP_BUCKET = "life-drive-photos";

export type FamilyPhotosDeps = {
  getAdminSupabase: () => any;
  getSetting: (key: string) => Promise<string | null | undefined>;
  upsertSetting: (key: string, value: string) => Promise<void>;
  /** The FamilyHub this person is in: its owner, name and people; null when they're in none. */
  family: (userId: number) => Promise<{ ownerId: number; name: string; members: { id: number; name: string }[] } | null>;
  /** This person's storage space in bytes (the same space Drive and Memories use). */
  storageLimitFor: (userId: number) => Promise<number>;
  nameOf: (userId: number) => Promise<string>;
  /** A notification on their phones and in the app. Left out in tests. */
  notify?: (userId: number, m: { title: string; body: string; url: string; tag: string }) => Promise<unknown> | unknown;
};

export type FpSpace = { key: string; kind: "family" | "me"; ownerId: number; name: string; members: { id: number; name: string }[] };

const settingKey = (feed: string) => `family_photos_${feed}`;
const linkKey = (token: string) => `family_photos_link:${token}`;
const joinedKey = (userId: number) => `family_photos_joined_u${userId}`;
export const hashTag = (secret: string) => createHash("sha256").update(`fp:${secret}`).digest("hex").slice(0, 40);
const secretOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);

/** Whose feed a signed-in person posts to by default: their family's, or their own. */
export async function homeSpace(userId: number, deps: Pick<FamilyPhotosDeps, "family" | "nameOf">): Promise<FpSpace> {
  const fam = await deps.family(userId).catch(() => null);
  if (fam && fam.members.some((m) => m.id === userId)) return { key: `f${fam.ownerId}`, kind: "family", ownerId: fam.ownerId, name: fam.name || "Your family", members: fam.members };
  return { key: `u${userId}`, kind: "me", ownerId: userId, name: "", members: [{ id: userId, name: await deps.nameOf(userId).catch(() => "You") }] };
}

/** A feed by its key: whose it is and the people in it (a family's people, or the one person). */
async function spaceOf(key: string, deps: Pick<FamilyPhotosDeps, "family" | "nameOf">): Promise<FpSpace | null> {
  if (!feedKeyOk(key)) return null;
  const id = Number(key.slice(1));
  if (key[0] === "f") {
    const fam = await deps.family(id).catch(() => null);
    if (!fam || fam.ownerId !== id) return null;
    return { key, kind: "family", ownerId: id, name: fam.name || "The family", members: fam.members };
  }
  return { key, kind: "me", ownerId: id, name: "", members: [{ id, name: await deps.nameOf(id).catch(() => "Someone") }] };
}
const spaceName = (s: FpSpace) => s.name || `${(s.members[0]?.name || "Someone").split(" ")[0]}'s photos`;

/** One lock per feed, so two changes at once can't both rewrite it from the same old copy. */
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}

export function registerFamilyPhotosRoutes(app: Express, authMiddleware: RequestHandler, deps: FamilyPhotosDeps) {
  const me = (req: any): number => (Number.isSafeInteger(Number(req.user?.id)) && Number(req.user?.id) > 0 ? Number(req.user.id) : 0);
  const bucket = () => deps.getAdminSupabase().storage.from(FP_BUCKET);
  const read = async (key: string): Promise<FpFeed> => {
    const raw = await deps.getSetting(settingKey(key));
    if (!raw) return emptyFeed();
    try { return cleanFeed(JSON.parse(raw)); } catch { return emptyFeed(); }
  };
  const change = (key: string, fn: (feed: FpFeed) => FpResult | Promise<FpResult>) => withLock(settingKey(key), async () => {
    const result = await fn(await read(key));
    if (!result.error && result.feed !== undefined) await deps.upsertSetting(settingKey(key), JSON.stringify(result.feed));
    return result;
  });
  const readJoined = async (userId: number): Promise<string[]> => {
    try { const l = JSON.parse((await deps.getSetting(joinedKey(userId))) || "[]"); return Array.isArray(l) ? l.filter(feedKeyOk).slice(0, 50) : []; } catch { return []; }
  };
  const writeJoined = (userId: number, list: string[]) => deps.upsertSetting(joinedKey(userId), JSON.stringify([...new Set(list)].slice(0, 50)));
  /** The space uses the bigger of the owner's and (for a person in the feed) the person's own storage space. */
  const limitOf = async (s: FpSpace, userId = 0) => {
    const [a, b] = await Promise.all([deps.storageLimitFor(s.ownerId).catch(() => 0), userId && userId !== s.ownerId && s.members.some((m) => m.id === userId) ? deps.storageLimitFor(userId).catch(() => 0) : Promise.resolve(0)]);
    return Math.max(a, b);
  };
  const removeFiles = async (key: string, paths: string[]) => {
    const safe = paths.filter((p) => fpPathOk(p) && p.startsWith(feedPrefix(key)));
    if (!safe.length) return;
    const { error } = await bucket().remove(safe);
    if (error) console.error("[family-photos] could not delete files:", error.message || error);
  };
  /** Bytes of a stored file, or null when it isn't there. */
  const storedSize = async (path: string): Promise<number | null> => {
    const cut = path.lastIndexOf("/");
    const { data, error } = await bucket().list(path.slice(0, cut), { search: path.slice(cut + 1), limit: 5 });
    if (error) throw error;
    const row = (data || []).find((f: any) => f?.name === path.slice(cut + 1));
    return row ? Math.max(0, Number(row.metadata?.size) || 0) : null;
  };
  const sign = async (paths: string[], seconds = 3600): Promise<Record<string, string>> => {
    const list = [...new Set(paths.filter(fpPathOk))].slice(0, 240);
    if (!list.length) return {};
    const { data, error } = await bucket().createSignedUrls(list, seconds);
    if (error) throw error;
    const urls: Record<string, string> = {};
    for (const row of data || []) if (row?.path && row?.signedUrl) urls[row.path] = row.signedUrl;
    return urls;
  };
  /** Checks what was uploaded: in this feed's folder (a guest's in the guests' folder), the right kind, at the size storage holds. */
  const checkMedia = async (key: string, list: unknown, guest: boolean): Promise<{ media?: NewMedia[]; status?: number; message?: string }> => {
    const max = guest ? FP_LIMITS.guestMedia : FP_LIMITS.media;
    if (!Array.isArray(list) || !list.length) return { status: 400, message: "Pick at least one photo." };
    if (list.length > max) return { status: 400, message: `Up to ${max} at a time.` };
    const prefix = guest ? guestPrefix(key) : feedPrefix(key);
    const out: NewMedia[] = [];
    for (const m of list as any[]) {
      const type = String(m?.contentType || "");
      const video = !!FP_VIDEO_TYPES[type];
      if (!video && !FP_PHOTO_TYPES[type]) return { status: 415, message: "Family Photos takes photos and videos." };
      if (video && guest) return { status: 403, message: FP_ACCOUNT_WORDS };
      if (!idOk(m?.id) || !fpPathOk(m?.path) || !m.path.startsWith(prefix) || (m.thumbPath !== undefined && (!fpPathOk(m.thumbPath) || !m.thumbPath.startsWith(prefix))))
        return { status: 403, message: "Those files aren't in this feed." };
      const size = await storedSize(m.path);
      if (size === null) return { status: 400, message: "A file didn't finish uploading. Please add it again." };
      if (size > (video ? FP_MAX_VIDEO_BYTES : FP_MAX_PHOTO_BYTES) + 1024) return { status: 413, message: video ? "Keep each video under 300 MB." : "Keep each photo under 40 MB." };
      const thumb = m.thumbPath ? await storedSize(m.thumbPath) : null;
      out.push({ id: m.id, path: m.path, contentType: type, size: size + (thumb || 0), ...(m.thumbPath && thumb !== null ? { thumbPath: m.thumbPath } : {}), ...(m.w ? { w: m.w } : {}), ...(m.h ? { h: m.h } : {}), ...(m.seconds ? { seconds: m.seconds } : {}) });
    }
    return { media: out };
  };
  /** Signed upload links for one file (and its small copy) in a folder. */
  const uploadLinks = async (prefix: string, ext: string, withThumb: boolean) => {
    const id = randomUUID().replace(/-/g, "").slice(0, 20);
    const base = `${prefix}${Date.now()}-${id}`;
    const path = `${base}.${ext}`, thumbPath = `${base}.thumb.jpg`;
    const { data, error } = await bucket().createSignedUploadUrl(path);
    if (error || !data?.signedUrl) throw error || new Error("no signed url");
    let thumb: { thumbPath: string; thumbUrl: string } | null = null;
    if (withThumb) { const t = await bucket().createSignedUploadUrl(thumbPath); if (!t.error && t.data?.signedUrl) thumb = { thumbPath, thumbUrl: t.data.signedUrl }; }
    return { id, path, signedUrl: data.signedUrl, ...(thumb || {}) };
  };
  /** Tells everyone in the feed (but the one who posted) about a new post. */
  const tell = async (s: FpSpace, feed: FpFeed, title: string, body: string, except = 0) => {
    if (!deps.notify) return;
    const people = new Set([...s.members.map((m) => m.id), ...feed.joined.map((j) => j.id)]);
    people.delete(except);
    for (const id of [...people].slice(0, 60)) {
      try { await deps.notify(id, { title, body, url: "/#/lifehub?go=pro&app=family-photos", tag: `family-photos-${s.key}` }); } catch { /* a missed notification is fine */ }
    }
  };

  /** Which feed a signed-in person asked for, and whether they're in it: their home feed, or one they joined. */
  const access = async (userId: number, asked: unknown): Promise<{ s: FpSpace; owner: boolean; home: FpSpace } | null> => {
    const home = await homeSpace(userId, deps);
    const key = feedKeyOk(asked) ? asked : home.key;
    if (key === home.key) return { s: home, owner: home.ownerId === userId, home };
    const s = await spaceOf(key, deps);
    if (!s) return null;
    if (s.members.some((m) => m.id === userId)) return { s, owner: s.ownerId === userId, home };
    const feed = await read(key);
    return feed.joined.some((j) => j.id === userId) ? { s, owner: false, home } : null;
  };
  const whoIs = async (userId: number, a: { s: FpSpace; owner: boolean }): Promise<FpWho> => ({
    kind: "member", id: userId, owner: a.owner, name: a.s.members.find((m) => m.id === userId)?.name || (await deps.nameOf(userId).catch(() => "")) || "Someone",
  });
  const page = async (feed: FpFeed, viewer: FpViewer, before?: string, limit = 20): Promise<{ page: FpPage; urls: Record<string, string> }> => {
    const p = viewFeed(feed, viewer, { before, limit });
    return { page: p, urls: await sign(pagePaths(p)).catch(() => ({})) };
  };

  // ── Signed in ──────────────────────────────────────────────────────────────

  app.get("/api/family-photos", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const a = await access(userId, req.query.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      const feed = await read(a.s.key);
      const [{ page: p, urls }, limit, joined] = await Promise.all([
        page(feed, { kind: "member", id: userId, owner: a.owner }, idOk(req.query.before) ? String(req.query.before) : undefined),
        limitOf(a.s, userId), readJoined(userId),
      ]);
      // Your feeds: your own (or your family's) first, then the ones you joined that you're still in.
      const feeds: { key: string; name: string; kind: "family" | "me" | "joined" }[] = [{ key: a.home.key, name: a.home.kind === "family" ? a.home.name : "My photos", kind: a.home.kind }];
      for (const k of joined) {
        if (k === a.home.key || feeds.some((f) => f.key === k)) continue;
        const s = await spaceOf(k, deps);
        if (s && (await read(k)).joined.some((j) => j.id === userId)) feeds.push({ key: k, name: spaceName(s), kind: "joined" });
      }
      const link = feed.link && (a.owner || feed.link.on) ? { token: feed.link.token, on: feed.link.on } : null;
      res.set("Cache-Control", "no-store");
      res.json({
        feed: p, urls, feeds, me: userId, usedBytes: feedBytes(feed), limitBytes: limit, link,
        space: { key: a.s.key, kind: a.s.key === a.home.key ? a.s.kind : "joined", name: a.s.key === a.home.key && a.s.kind === "me" ? "My photos" : spaceName(a.s), owner: a.owner, ownerId: a.s.ownerId, ownerName: a.s.members.find((m) => m.id === a.s.ownerId)?.name || "",
          members: a.s.members.map((m) => ({ id: m.id, name: m.name })), joined: feed.joined.map((j) => ({ id: j.id, name: j.name })) },
      });
    } catch (e: any) {
      console.error("[family-photos] load failed:", e?.message || e);
      res.status(500).json({ message: "Family Photos couldn't open just now. Try again." });
    }
  });

  // Every photo and video in a feed, for Photos, Albums and Memories (Dec 31, 2026). Small copies are signed as the
  // grid shows them (POST /api/family-photos/urls), not all at once.
  app.get("/api/family-photos/library", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const a = await access(userId, req.query.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      res.set("Cache-Control", "no-store");
      res.json({ items: libraryOf(await read(a.s.key), { kind: "member", id: userId, owner: a.owner }) });
    } catch (e: any) {
      console.error("[family-photos] library failed:", e?.message || e);
      res.status(500).json({ message: "Your photos couldn't open just now. Try again." });
    }
  });

  app.post("/api/family-photos/upload-url", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const a = await access(userId, req.body?.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      const type = String(req.body?.type || "").split(";")[0].toLowerCase();
      const size = Number(req.body?.size) || 0, thumbSize = Math.max(0, Number(req.body?.thumbSize) || 0);
      const ext = FP_PHOTO_TYPES[type] || FP_VIDEO_TYPES[type];
      if (!ext) return res.status(415).json({ message: "Family Photos takes photos (JPEG, PNG, HEIC, WebP, GIF) and videos (MP4, MOV, WebM)." });
      if (!(size > 0)) return res.status(400).json({ message: "That file is empty. Please choose it again." });
      const video = !!FP_VIDEO_TYPES[type];
      if (size > (video ? FP_MAX_VIDEO_BYTES : FP_MAX_PHOTO_BYTES) || thumbSize > FP_MAX_THUMB_BYTES) return res.status(413).json({ message: video ? "Keep each video under 300 MB." : "Keep each photo under 40 MB." });
      const [feed, limit] = await Promise.all([read(a.s.key), limitOf(a.s, userId)]);
      if (feedBytes(feed) + size + thumbSize > limit) return res.status(413).json({ message: "Family Photos is out of space. Delete some posts, or get Todo Super App Unlimited for 50 GB.", code: "fp_storage_full" });
      res.json({ ...(await uploadLinks(feedPrefix(a.s.key), ext, thumbSize > 0)), contentType: type });
    } catch (e: any) {
      console.error("[family-photos] upload link failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't start that upload. Try again." });
    }
  });

  app.post("/api/family-photos/op", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    const op = req.body?.op as FpOp | undefined;
    if (!op || typeof op !== "object" || typeof (op as any).op !== "string") return res.status(400).json({ message: "Unknown change." });
    try {
      const a = await access(userId, req.body?.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      const who = await whoIs(userId, a);
      let checked: FpOp = op;
      if (op.op === "post") {
        const c = await checkMedia(a.s.key, op.media, false);
        if (!c.media) return res.status(c.status || 400).json({ message: c.message });
        const [feed, limit] = await Promise.all([read(a.s.key), limitOf(a.s, userId)]);
        if (feedBytes(feed) + c.media.reduce((n, m) => n + m.size, 0) > limit + 1024 * 1024) {
          await removeFiles(a.s.key, c.media.flatMap((m) => [m.path, ...(m.thumbPath ? [m.thumbPath] : [])]));
          return res.status(413).json({ message: "Family Photos is out of space. Delete some posts, or get Todo Super App Unlimited for 50 GB.", code: "fp_storage_full" });
        }
        checked = { op: "post", id: op.id, caption: op.caption, media: c.media };
      }
      const result = await change(a.s.key, (feed) => applyFpOp(feed, checked, who));
      if (result.error) return res.status(400).json({ message: result.error });
      if (result.removedPaths.length) await removeFiles(a.s.key, result.removedPaths);
      if (op.op === "unjoin" && Number(op.userId) === userId) await writeJoined(userId, (await readJoined(userId)).filter((k) => k !== a.s.key));
      if (result.post) void tell(a.s, result.feed, postHeadline(who.kind === "member" ? who.name.split(" ")[0] : "Someone", result.post.media), result.post.caption || `In ${spaceName(a.s)}`, userId);
      const { page: p, urls } = await page(result.feed, { kind: "member", id: userId, owner: a.owner }, undefined, Math.max(20, Math.min(60, Number(req.body?.shown) || 20)));
      res.json({ feed: p, urls, usedBytes: feedBytes(result.feed) });
    } catch (e: any) {
      console.error("[family-photos] change failed:", e?.message || e);
      res.status(500).json({ message: "That didn't save. Try again." });
    }
  });

  app.post("/api/family-photos/urls", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const a = await access(userId, req.body?.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      // Links only for files in the feed: never anything else, whatever path is sent.
      const inFeed = feedPaths(await read(a.s.key));
      const asked: string[] = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 120) : [];
      const paths = [...new Set(asked.filter((p) => fpPathOk(p) && inFeed.has(p)))];
      if (!paths.length) return res.json({ urls: {} });
      if (req.body?.download === true && paths.length === 1) {
        const { data, error } = await bucket().createSignedUrl(paths[0], 3600, { download: true });
        if (error) throw error;
        return res.json({ urls: data?.signedUrl ? { [paths[0]]: data.signedUrl } : {} });
      }
      res.json({ urls: await sign(paths) });
    } catch (e: any) {
      console.error("[family-photos] links failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't show those just now. Try again." });
    }
  });

  /** The share link: only the feed's owner turns it on or off, or makes a new one (the old one stops at once). */
  app.post("/api/family-photos/link", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const a = await access(userId, req.body?.feed);
      if (!a) return res.status(403).json({ message: "You aren't in that feed any more." });
      if (!a.owner) return res.status(403).json({ message: `Only ${a.s.members.find((m) => m.id === a.s.ownerId)?.name || "the family's owner"} can share this feed with a link.` });
      const action = String(req.body?.action || "");
      if (!["on", "off", "new"].includes(action)) return res.status(400).json({ message: "Unknown change." });
      const now = new Date().toISOString();
      const result = await change(a.s.key, async (feed) => {
        const old = feed.link;
        if (action === "off") return { feed: { ...feed, link: old ? { ...old, on: false } : null, updatedAt: now }, removedPaths: [] };
        const token = old && action === "on" ? old.token : randomBytes(18).toString("base64url");
        if (old && old.token !== token) await deps.upsertSetting(linkKey(old.token), JSON.stringify({ feed: a.s.key, on: false }));
        return { feed: { ...feed, link: { token, on: true, at: now }, updatedAt: now }, removedPaths: [] };
      });
      const link = result.feed.link;
      if (link) await deps.upsertSetting(linkKey(link.token), JSON.stringify({ feed: a.s.key, on: link.on }));
      res.json({ link: link ? { token: link.token, on: link.on } : null });
    } catch (e: any) {
      console.error("[family-photos] link change failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't change the link. Try again." });
    }
  });

  /** The feed a link opens, while it's on (null when it's off, made new, or never was). */
  const feedOfLink = async (token: unknown): Promise<string | null> => {
    if (!linkTokenOk(token)) return null;
    try {
      const l = JSON.parse((await deps.getSetting(linkKey(token))) || "null");
      if (!l || l.on !== true || !feedKeyOk(l.feed)) return null;
      // The feed's own record has the last word: a link turned off or replaced there never opens.
      const f = await read(l.feed);
      return f.link && f.link.token === token && f.link.on ? l.feed : null;
    } catch { return null; }
  };

  app.post("/api/family-photos/join", authMiddleware, async (req: any, res) => {
    const userId = me(req); if (!userId) return res.status(401).json({ message: "Sign in first." });
    try {
      const key = await feedOfLink(req.body?.token);
      if (!key) return res.status(404).json({ message: "This photo link is off. Ask the family for a new one." });
      const s = await spaceOf(key, deps);
      if (!s) return res.status(404).json({ message: "This photo link is off. Ask the family for a new one." });
      const home = await homeSpace(userId, deps);
      // Someone in the family already has it as their own feed: nothing to join.
      if (s.members.some((m) => m.id === userId) || home.key === key) return res.json({ feed: key, name: spaceName(s), already: true });
      const name = (await deps.nameOf(userId).catch(() => "")) || "Someone";
      const result = await change(key, (feed) => joinFeed(feed, { id: userId, name }));
      if (result.error) return res.status(400).json({ message: result.error });
      await writeJoined(userId, [...(await readJoined(userId)), key]);
      void tell(s, result.feed, `${name.split(" ")[0]} joined ${spaceName(s)}`, "They can see the photos, add their own, heart and comment.", userId);
      res.json({ feed: key, name: spaceName(s) });
    } catch (e: any) {
      console.error("[family-photos] join failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't join just now. Try again." });
    }
  });

  // ── The share link, no account ─────────────────────────────────────────────

  const bad = createAttemptLimiter({ max: 40, windowMs: 60 * 60_000 });
  const reads = createAttemptLimiter({ max: 600, windowMs: 10 * 60_000 });
  const uploads = createAttemptLimiter({ max: 150, windowMs: 60 * 60_000 });
  const posts = createAttemptLimiter({ max: 30, windowMs: 60 * 60_000 });
  /** The link's feed for a public call, or an answer already sent (too many tries, or the link is off). */
  const publicFeed = async (req: any, res: any, limiter = reads): Promise<{ key: string; s: FpSpace } | null> => {
    const address = clientAddress(req);
    const wait = bad.retryAfter(address) || limiter.retryAfter(address);
    if (wait) { res.status(429).json({ message: `Too many tries. Try again in ${waitWords(wait)}.` }); return null; }
    limiter.fail(address);
    const key = await feedOfLink(String(req.params.token || ""));
    const s = key ? await spaceOf(key, deps) : null;
    if (!key || !s) { bad.fail(address); res.status(404).json({ message: "This photo link is off. Ask the family for a new one." }); return null; }
    return { key, s };
  };
  const guestTag = (v: unknown) => (secretOk(v) ? hashTag(v) : "");

  app.get("/api/public/family-photos/:token", async (req: any, res) => {
    try {
      const f = await publicFeed(req, res); if (!f) return;
      const feed = await read(f.key);
      const tag = guestTag(req.query.me);
      const { page: p, urls } = await page(feed, { kind: "guest", tag: tag || "-" }, idOk(req.query.before) ? String(req.query.before) : undefined);
      res.set("Cache-Control", "no-store");
      res.json({ name: spaceName(f.s), people: f.s.members.length + feed.joined.length, feed: p, urls });
    } catch (e: any) {
      console.error("[family-photos] public load failed:", e?.message || e);
      res.status(500).json({ message: "The photos couldn't open just now. Try again." });
    }
  });

  app.post("/api/public/family-photos/:token/upload-url", async (req: any, res) => {
    try {
      const f = await publicFeed(req, res, uploads); if (!f) return;
      const type = String(req.body?.type || "").split(";")[0].toLowerCase();
      const size = Number(req.body?.size) || 0, thumbSize = Math.max(0, Number(req.body?.thumbSize) || 0);
      if (FP_VIDEO_TYPES[type] || type.startsWith("video/")) return res.status(403).json({ message: FP_ACCOUNT_WORDS, code: "fp_account" });
      const ext = FP_PHOTO_TYPES[type];
      if (!ext) return res.status(415).json({ message: "Add photos: JPEG, PNG, HEIC, WebP or GIF." });
      if (!(size > 0)) return res.status(400).json({ message: "That photo is empty. Please choose it again." });
      if (size > FP_MAX_PHOTO_BYTES || thumbSize > FP_MAX_THUMB_BYTES) return res.status(413).json({ message: "Keep each photo under 40 MB." });
      const [feed, limit] = await Promise.all([read(f.key), limitOf(f.s)]);
      if (feedBytes(feed) + size + thumbSize > limit) return res.status(413).json({ message: "This family's photos are out of space, so new photos can't be added right now." });
      res.json({ ...(await uploadLinks(guestPrefix(f.key), ext, thumbSize > 0)), contentType: type });
    } catch (e: any) {
      console.error("[family-photos] guest upload link failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't start that upload. Try again." });
    }
  });

  app.post("/api/public/family-photos/:token/post", async (req: any, res) => {
    try {
      const f = await publicFeed(req, res, posts); if (!f) return;
      const tag = guestTag(req.body?.me);
      if (!tag) return res.status(400).json({ message: "Please reload the page and try again." });
      const name = String(req.body?.name || "").replace(/\s+/g, " ").trim().slice(0, FP_LIMITS.name);
      if (!name) return res.status(400).json({ message: "Type your name so the family knows who shared these." });
      const c = await checkMedia(f.key, req.body?.media, true);
      if (!c.media) return res.status(c.status || 400).json({ message: c.message });
      const [current, limit] = await Promise.all([read(f.key), limitOf(f.s)]);
      if (feedBytes(current) + c.media.reduce((n, m) => n + m.size, 0) > limit + 1024 * 1024) {
        await removeFiles(f.key, c.media.flatMap((m) => [m.path, ...(m.thumbPath ? [m.thumbPath] : [])]));
        return res.status(413).json({ message: "This family's photos are out of space, so new photos can't be added right now." });
      }
      const id = idOk(req.body?.id) ? String(req.body.id) : randomUUID().replace(/-/g, "").slice(0, 16);
      const result = await change(f.key, (feed) => applyFpOp(feed, { op: "post", id, caption: req.body?.caption, media: c.media! }, { kind: "guest", name, tag }));
      if (result.error) return res.status(400).json({ message: result.error });
      if (result.post) void tell(f.s, result.feed, postHeadline(name, result.post.media), `${result.post.caption || "From your Family Photos link"} · added as a guest`);
      const { page: p, urls } = await page(result.feed, { kind: "guest", tag });
      res.json({ feed: p, urls });
    } catch (e: any) {
      console.error("[family-photos] guest post failed:", e?.message || e);
      res.status(500).json({ message: "Those photos didn't post. Try again." });
    }
  });

  app.post("/api/public/family-photos/:token/remove", async (req: any, res) => {
    try {
      const f = await publicFeed(req, res, posts); if (!f) return;
      const tag = guestTag(req.body?.me);
      if (!tag) return res.status(400).json({ message: "Please reload the page and try again." });
      const result = await change(f.key, (feed) => applyFpOp(feed, { op: "remove", id: String(req.body?.id || "") }, { kind: "guest", name: "", tag }));
      if (result.error) return res.status(403).json({ message: result.error });
      await removeFiles(f.key, result.removedPaths);
      const { page: p, urls } = await page(result.feed, { kind: "guest", tag });
      res.json({ feed: p, urls });
    } catch (e: any) {
      console.error("[family-photos] guest remove failed:", e?.message || e);
      res.status(500).json({ message: "That didn't delete. Try again." });
    }
  });

  app.post("/api/public/family-photos/:token/urls", async (req: any, res) => {
    try {
      const f = await publicFeed(req, res); if (!f) return;
      const inFeed = feedPaths(await read(f.key));
      const asked: string[] = Array.isArray(req.body?.paths) ? req.body.paths.slice(0, 120) : [];
      res.json({ urls: await sign(asked.filter((p) => fpPathOk(p) && inFeed.has(p))) });
    } catch (e: any) {
      console.error("[family-photos] public links failed:", e?.message || e);
      res.status(500).json({ message: "Couldn't show those just now. Try again." });
    }
  });
}

/** The Kindle Fridge Screen's photo of the week (server/kindleCards.ts): this week's photo with the most hearts in the
 *  person's home feed (their FamilyHub family's, or their own), else the newest photo. Its small copy only. */
export async function photoOfWeek(userId: number, deps: Pick<FamilyPhotosDeps, "family" | "nameOf" | "getSetting">, day: string): Promise<{ id: string; caption: string; by: string; path: string } | null> {
  const s = await homeSpace(userId, deps);
  const raw = await deps.getSetting(settingKey(s.key));
  if (!raw) return null;
  let feed: FpFeed;
  try { feed = cleanFeed(JSON.parse(raw)); } catch { return null; }
  const weekAgo = new Date(Date.parse(`${day}T12:00:00Z`) - 7 * 86_400_000).toISOString();
  const photos = feed.posts.flatMap((p) => p.media.filter((m) => m.kind === "photo" && m.thumbPath).map((m) => ({ p, m })));
  if (!photos.length) return null;
  const week = photos.filter((x) => x.p.at >= weekAgo);
  const pick = (week.length ? week.sort((a, b) => b.p.hearts.length - a.p.hearts.length || b.p.at.localeCompare(a.p.at)) : photos.sort((a, b) => b.p.at.localeCompare(a.p.at)))[0];
  return { id: `${pick.p.id}.${pick.m.id}`, caption: pick.p.caption.slice(0, 120), by: pick.p.by.name.slice(0, 40), path: pick.m.thumbPath! };
}
/** The small copy's bytes, only for a photo that's in the person's home feed. */
export async function photoBytes(userId: number, deps: Pick<FamilyPhotosDeps, "family" | "nameOf" | "getSetting" | "getAdminSupabase">, id: string): Promise<{ type: string; bytes: Buffer } | null> {
  const [postId, mediaId] = String(id).split(".");
  if (!postId || !mediaId) return null;
  const s = await homeSpace(userId, deps);
  const raw = await deps.getSetting(settingKey(s.key));
  if (!raw) return null;
  let feed: FpFeed;
  try { feed = cleanFeed(JSON.parse(raw)); } catch { return null; }
  const m = feed.posts.find((p) => p.id === postId)?.media.find((x) => x.id === mediaId);
  if (!m?.thumbPath || !fpPathOk(m.thumbPath)) return null;
  const { data, error } = await deps.getAdminSupabase().storage.from(FP_BUCKET).download(m.thumbPath);
  if (error || !data) return null;
  return { type: "image/jpeg", bytes: Buffer.from(await data.arrayBuffer()) };
}
