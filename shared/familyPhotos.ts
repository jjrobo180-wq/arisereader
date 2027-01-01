// Family Photos (Dec 14, 2026): a premium plugin, the family's own photo feed. The owner picked prototype 1,
// "Family Feed": posts of photos and videos with hearts and comments, the family along the top.
//
// Whose feed: a FamilyHub family shares one feed (everyone in the family can post); anyone else has one of
// their own. People with an account can also join someone's feed from its link.
//
// The share link: the feed's owner can turn on a link. Anyone with it can see the feed and add photos with no
// account (a guest gives a name). Videos, hearts and comments need a free Todo Super App account: someone signed
// in who opens the link can join the feed and do everything a family member can, except manage the link.
//
// Where things live: photos and videos in the Drive bucket ("life-drive-photos", private, signed links only)
// under family-photos/<feed>/ (guests' under family-photos/<feed>/g/), and the feed as one JSON record on the
// server (server/familyPhotos.ts). Everything counts against the feed owner's Arise storage space.
// Changes are small operations applied one at a time, so two people posting at once never undo each other.

export type FpKind = "photo" | "video";
export type FpMedia = {
  id: string;
  /** Storage path of the full photo or video; never shown. */
  path: string;
  /** A small JPEG for the feed (about 640 px): a photo's small copy, a video's first frame. */
  thumbPath?: string;
  kind: FpKind;
  contentType: string;
  /** Bytes of the file and its small copy together, counted against the storage space. */
  size: number;
  /** Width and height, when the phone could read them, so the feed keeps its shape while it loads. */
  w?: number;
  h?: number;
  /** A video's length in seconds. */
  seconds?: number;
};
/** Who posted: someone with an account, or a guest from the share link (a name they typed, and a secret only
 *  their own browser has, kept hashed, so they can take back what they posted). */
export type FpAuthor = { kind: "member"; id: number; name: string } | { kind: "guest"; name: string; tag: string };
export type FpComment = { id: string; by: { id: number; name: string }; at: string; text: string };
/** album: the album the post is in (Dec 31, 2026), by name; blank when it isn't in one. */
export type FpPost = { id: string; by: FpAuthor; at: string; caption: string; media: FpMedia[]; hearts: number[]; comments: FpComment[]; album?: string };
export type FpJoined = { id: number; name: string; at: string };
export type FpLink = { token: string; on: boolean; at: string };
export type FpFeed = { posts: FpPost[]; joined: FpJoined[]; link: FpLink | null; updatedAt: string };

export const FP_LIMITS = { album: 40, posts: 3000, media: 30, guestMedia: 20, comments: 300, caption: 500, comment: 500, name: 40, joined: 100 } as const;
export const FP_PHOTO_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif",
};
export const FP_VIDEO_TYPES: Readonly<Record<string, string>> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
/** Biggest photo (a phone photo is 2 to 8 MB) and video (a few minutes of phone video). */
export const FP_MAX_PHOTO_BYTES = 40 * 1024 * 1024;
export const FP_MAX_VIDEO_BYTES = 300 * 1024 * 1024;
export const FP_MAX_THUMB_BYTES = 2 * 1024 * 1024;
/** What a guest sees when they try something that needs an account. */
export const FP_ACCOUNT_WORDS = "Make a free Todo Super App account to share videos, heart and comment.";

export const emptyFeed = (): FpFeed => ({ posts: [], joined: [], link: null, updatedAt: "" });

/** A share link opened while signed out waits here (on this device); once they're signed in, LifeHub joins them. */
export const FP_JOIN_PENDING_KEY = "arise-family-photos-join";
/** The feed the plugin opens on next (just joined, or picked last time). */
export const FP_OPEN_KEY = "arise-family-photos-open";
/** A guest's own secret on this device (so they can take back their posts) and the name they gave. */
export const FP_GUEST_KEY = "arise-family-photos-guest";
export const FP_GUEST_NAME_KEY = "arise-family-photos-name";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
/** Longer text keeps its line breaks (a caption, a comment). */
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "");
export const idOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const userId = (v: unknown) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const dim = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n <= max ? n : undefined; };
/** A feed's name in storage and settings: f<owner> for a family's, u<person> for someone's own. */
export const feedKeyOk = (v: unknown): v is string => typeof v === "string" && /^[fu]\d{1,12}$/.test(v);
/** A storage path the server made: family-photos/<feed>/<file> or family-photos/<feed>/g/<file>, nothing that climbs out. */
export const fpPathOk = (v: unknown): v is string => typeof v === "string" && /^family-photos\/[fu]\d{1,12}\/(g\/)?[A-Za-z0-9._-]{1,120}$/.test(v) && !v.includes("..");
export const feedPrefix = (key: string) => `family-photos/${key}/`;
export const guestPrefix = (key: string) => `family-photos/${key}/g/`;
export const linkTokenOk = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{20,40}$/.test(v);
/** The guest secret's hash (kept), never the secret itself. */
export const tagOk = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{16,64}$/.test(v);

export function cleanMedia(r: any): FpMedia | null {
  if (!r || typeof r !== "object" || !idOk(r.id) || !fpPathOk(r.path)) return null;
  const video = FP_VIDEO_TYPES[String(r.contentType)] !== undefined;
  const photo = FP_PHOTO_TYPES[String(r.contentType)] !== undefined;
  if (!video && !photo) return null;
  const size = Number(r.size);
  const w = dim(r.w, 20000), h = dim(r.h, 20000), seconds = video ? dim(r.seconds, 36000) : undefined;
  return {
    id: r.id, path: r.path, ...(fpPathOk(r.thumbPath) ? { thumbPath: r.thumbPath } : {}), kind: video ? "video" : "photo",
    contentType: String(r.contentType), size: Number.isFinite(size) && size > 0 ? Math.floor(size) : 0,
    ...(w && h ? { w, h } : {}), ...(seconds ? { seconds } : {}),
  };
}

function cleanAuthor(r: any): FpAuthor | null {
  if (!r || typeof r !== "object") return null;
  const name = str(r.name, FP_LIMITS.name);
  if (r.kind === "guest") return tagOk(r.tag) ? { kind: "guest", name: name || "Guest", tag: r.tag } : null;
  const id = userId(r.id);
  return id ? { kind: "member", id, name: name || "Someone" } : null;
}

/** An album's name: one line, trimmed, up to 40 letters. */
export const cleanAlbum = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, FP_LIMITS.album) : "");

export function cleanPost(r: any): FpPost | null {
  if (!r || typeof r !== "object" || !idOk(r.id)) return null;
  const by = cleanAuthor(r.by); if (!by) return null;
  const media: FpMedia[] = []; const seen = new Set<string>();
  for (const m of Array.isArray(r.media) ? r.media : []) { const c = cleanMedia(m); if (c && !seen.has(c.id)) { seen.add(c.id); media.push(c); } if (media.length >= FP_LIMITS.media) break; }
  if (!media.length) return null;
  const comments: FpComment[] = []; const cids = new Set<string>();
  for (const c of Array.isArray(r.comments) ? r.comments : []) {
    const t = text(c?.text, FP_LIMITS.comment), id = userId(c?.by?.id);
    if (!c || !idOk(c.id) || cids.has(c.id) || !t || !id) continue;
    cids.add(c.id); comments.push({ id: c.id, by: { id, name: str(c.by.name, FP_LIMITS.name) || "Someone" }, at: str(c.at, 40), text: t });
    if (comments.length >= FP_LIMITS.comments) break;
  }
  const album = cleanAlbum(r.album);
  return {
    ...(album ? { album } : {}),
    id: r.id, by, at: str(r.at, 40), caption: text(r.caption, FP_LIMITS.caption), media,
    hearts: [...new Set((Array.isArray(r.hearts) ? r.hearts : []).map(userId).filter(Boolean) as number[])].slice(0, 500), comments,
  };
}

export function cleanFeed(raw: unknown): FpFeed {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const posts: FpPost[] = []; const ids = new Set<string>();
  for (const p of Array.isArray(r.posts) ? r.posts : []) { const c = cleanPost(p); if (!c || ids.has(c.id)) continue; ids.add(c.id); posts.push(c); if (posts.length >= FP_LIMITS.posts) break; }
  const joined: FpJoined[] = []; const who = new Set<number>();
  for (const j of Array.isArray(r.joined) ? r.joined : []) { const id = userId(j?.id); if (!id || who.has(id)) continue; who.add(id); joined.push({ id, name: str(j.name, FP_LIMITS.name) || "Someone", at: str(j.at, 40) }); if (joined.length >= FP_LIMITS.joined) break; }
  const link = r.link && linkTokenOk(r.link.token) ? { token: r.link.token, on: r.link.on === true, at: str(r.link.at, 40) } : null;
  return { posts, joined, link, updatedAt: str(r.updatedAt, 40) };
}

export const feedBytes = (f: Pick<FpFeed, "posts">) => f.posts.reduce((n, p) => n + p.media.reduce((m, x) => m + x.size, 0), 0);
export const storedPaths = (p: FpPost) => p.media.flatMap((m) => [m.path, ...(m.thumbPath ? [m.thumbPath] : [])]);

// ─── Changes ─────────────────────────────────────────────────────────────────

export type NewMedia = Pick<FpMedia, "id" | "path" | "contentType" | "size"> & Partial<Pick<FpMedia, "thumbPath" | "w" | "h" | "seconds">>;
export type FpOp =
  | { op: "post"; id: string; caption?: string; media: NewMedia[] }
  | { op: "caption"; id: string; caption: string }
  /** Put a post in an album, or take it out (a blank name). */
  | { op: "album"; id: string; album: string }
  | { op: "remove"; id: string }
  | { op: "heart"; id: string; on: boolean }
  | { op: "comment"; postId: string; id: string; text: string }
  | { op: "uncomment"; postId: string; id: string }
  /** The owner takes someone out of the feed, or someone leaves it. */
  | { op: "unjoin"; userId: number };

/** Who is making a change: someone with an account (the feed's owner may remove anything), or a guest from the link. */
export type FpWho = { kind: "member"; id: number; name: string; owner: boolean } | { kind: "guest"; name: string; tag: string };
export type FpResult = { feed: FpFeed; removedPaths: string[]; error?: string; post?: FpPost };

const isAuthor = (p: FpPost, who: FpWho) => (who.kind === "member" ? p.by.kind === "member" && p.by.id === who.id : p.by.kind === "guest" && p.by.tag === who.tag);

/** Applies one change. Anything malformed or not allowed changes nothing (the error says why); the storage paths
 *  of anything removed come back so the server deletes the files too. */
export function applyFpOp(feed: FpFeed, op: FpOp, who: FpWho, now = new Date().toISOString()): FpResult {
  const fail = (error: string): FpResult => ({ feed, removedPaths: [], error });
  const done = (next: Partial<FpFeed>, removedPaths: string[] = [], post?: FpPost): FpResult => ({ feed: { ...feed, ...next, updatedAt: now }, removedPaths, ...(post ? { post } : {}) });
  const guest = who.kind === "guest";
  const find = (id: unknown) => (idOk(id) ? feed.posts.find((p) => p.id === id) : undefined);
  switch (op?.op) {
    case "post": {
      if (!idOk(op.id)) return fail("That post couldn't be made.");
      if (feed.posts.some((p) => p.id === op.id)) return fail("That's already posted.");
      const list = Array.isArray(op.media) ? op.media : [];
      if (!list.length) return fail("Pick at least one photo.");
      if (list.length > (guest ? FP_LIMITS.guestMedia : FP_LIMITS.media)) return fail(`Up to ${guest ? FP_LIMITS.guestMedia : FP_LIMITS.media} at a time.`);
      const stored = new Set(feed.posts.flatMap(storedPaths));
      const media: FpMedia[] = [];
      for (const n of list) {
        const m = cleanMedia(n);
        if (!m) return fail("One of those files couldn't be added.");
        if (m.kind === "video" && guest) return fail(FP_ACCOUNT_WORDS);
        // A guest's files are only ever in the guests' folder; one stored file is one photo, never two.
        if (guest && (!m.path.includes("/g/") || (m.thumbPath && !m.thumbPath.includes("/g/")))) return fail("Those photos aren't from this link.");
        if (stored.has(m.path) || (m.thumbPath && stored.has(m.thumbPath)) || media.some((x) => x.id === m.id)) return fail("That photo is already in the feed.");
        stored.add(m.path); if (m.thumbPath) stored.add(m.thumbPath);
        media.push(m);
      }
      if (feed.posts.length >= FP_LIMITS.posts) return fail(`A feed holds up to ${FP_LIMITS.posts.toLocaleString()} posts. Delete some old ones first.`);
      const by: FpAuthor = who.kind === "member" ? { kind: "member", id: who.id, name: str(who.name, FP_LIMITS.name) || "Someone" } : { kind: "guest", name: str(who.name, FP_LIMITS.name) || "Guest", tag: who.tag };
      const post: FpPost = { id: op.id, by, at: now, caption: text(op.caption, FP_LIMITS.caption), media, hearts: [], comments: [] };
      return done({ posts: [post, ...feed.posts] }, [], post);
    }
    case "caption": {
      const p = find(op.id); if (!p) return fail("That post is gone.");
      if (!isAuthor(p, who) && !(who.kind === "member" && who.owner)) return fail("Only the person who posted it can change it.");
      return done({ posts: feed.posts.map((x) => (x.id === p.id ? { ...x, caption: text(op.caption, FP_LIMITS.caption) } : x)) });
    }
    case "album": {
      const p = find(op.id); if (!p) return fail("That post is gone.");
      if (!isAuthor(p, who) && !(who.kind === "member" && who.owner)) return fail("Only the person who posted it can change its album.");
      const album = cleanAlbum(op.album);
      return done({ posts: feed.posts.map((x) => { if (x.id !== p.id) return x; const { album: _old, ...rest } = x; return album ? { ...rest, album } : rest; }) });
    }
    case "remove": {
      const p = find(op.id); if (!p) return fail("That post is gone.");
      if (!isAuthor(p, who) && !(who.kind === "member" && who.owner)) return fail("Only the person who posted it, or the feed's owner, can delete it.");
      return done({ posts: feed.posts.filter((x) => x.id !== p.id) }, storedPaths(p));
    }
    case "heart": {
      if (who.kind !== "member") return fail(FP_ACCOUNT_WORDS);
      const p = find(op.id); if (!p) return fail("That post is gone.");
      const hearts = op.on ? (p.hearts.includes(who.id) ? p.hearts : [...p.hearts, who.id]) : p.hearts.filter((x) => x !== who.id);
      return done({ posts: feed.posts.map((x) => (x.id === p.id ? { ...x, hearts } : x)) });
    }
    case "comment": {
      if (who.kind !== "member") return fail(FP_ACCOUNT_WORDS);
      const p = find(op.postId); if (!p) return fail("That post is gone.");
      const t = text(op.text, FP_LIMITS.comment);
      if (!idOk(op.id) || !t) return fail("Type a comment first.");
      if (p.comments.some((c) => c.id === op.id)) return fail("That comment is already there.");
      if (p.comments.length >= FP_LIMITS.comments) return fail("That post has as many comments as it can hold.");
      const c: FpComment = { id: op.id, by: { id: who.id, name: str(who.name, FP_LIMITS.name) || "Someone" }, at: now, text: t };
      return done({ posts: feed.posts.map((x) => (x.id === p.id ? { ...x, comments: [...x.comments, c] } : x)) });
    }
    case "uncomment": {
      if (who.kind !== "member") return fail(FP_ACCOUNT_WORDS);
      const p = find(op.postId); const c = p?.comments.find((x) => x.id === op.id);
      if (!p || !c) return fail("That comment is gone.");
      if (c.by.id !== who.id && !who.owner) return fail("Only the person who wrote it can delete it.");
      return done({ posts: feed.posts.map((x) => (x.id === p.id ? { ...x, comments: x.comments.filter((y) => y.id !== c.id) } : x)) });
    }
    case "unjoin": {
      if (who.kind !== "member") return fail("Only people in the feed can do that.");
      const id = userId(op.userId);
      if (!feed.joined.some((j) => j.id === id)) return fail("They aren't in this feed.");
      if (id !== who.id && !who.owner) return fail("Only the feed's owner can take someone out.");
      return done({ joined: feed.joined.filter((j) => j.id !== id) });
    }
    default: return fail("Unknown change.");
  }
}

/** Someone with an account joins from the link (the server checks the link is on). */
export function joinFeed(feed: FpFeed, person: { id: number; name: string }, now = new Date().toISOString()): FpResult {
  const id = userId(person.id);
  if (!id) return { feed, removedPaths: [], error: "Sign in first." };
  if (feed.joined.some((j) => j.id === id)) return { feed, removedPaths: [] };
  if (feed.joined.length >= FP_LIMITS.joined) return { feed, removedPaths: [], error: "This feed is full. Ask the family to take someone out first." };
  return { feed: { ...feed, joined: [...feed.joined, { id, name: str(person.name, FP_LIMITS.name) || "Someone", at: now }], updatedAt: now }, removedPaths: [] };
}

// ─── What each person sees ───────────────────────────────────────────────────

export type FpPostView = {
  id: string; at: string; caption: string; media: FpMedia[]; album?: string;
  by: { kind: "member" | "guest"; name: string; id?: number };
  hearts: number; hearted: boolean; heartNames: string[];
  comments: { id: string; at: string; text: string; by: { name: string; id?: number }; mine: boolean; canRemove: boolean }[];
  mine: boolean; canRemove: boolean; canEdit: boolean;
};
export type FpViewer = { kind: "member"; id: number; owner: boolean } | { kind: "guest"; tag: string };
export type FpPage = { posts: FpPostView[]; more: boolean; total: number };

/** The feed as one person sees it, newest first, a page at a time (`before`: the last post id of the page before).
 *  A guest never sees a guest's secret or anyone's account number; nobody sees a guest's secret. */
export function viewFeed(feed: FpFeed, viewer: FpViewer, opts: { before?: string; limit?: number; names?: Map<number, string> } = {}): FpPage {
  const limit = Math.max(1, Math.min(60, opts.limit ?? 20));
  const start = opts.before ? feed.posts.findIndex((p) => p.id === opts.before) + 1 : 0;
  const slice = start > 0 || !opts.before ? feed.posts.slice(start, start + limit) : [];
  const member = viewer.kind === "member";
  const names = opts.names ?? new Map<number, string>();
  for (const p of feed.posts) for (const c of p.comments) if (!names.has(c.by.id)) names.set(c.by.id, c.by.name);
  for (const p of feed.posts) if (p.by.kind === "member" && !names.has(p.by.id)) names.set(p.by.id, p.by.name);
  const posts = slice.map((p): FpPostView => {
    const mine = member ? p.by.kind === "member" && p.by.id === viewer.id : p.by.kind === "guest" && p.by.tag === viewer.tag;
    return {
      id: p.id, at: p.at, caption: p.caption, media: p.media, ...(p.album ? { album: p.album } : {}),
      by: p.by.kind === "member" ? { kind: "member", name: p.by.name, ...(member ? { id: p.by.id } : {}) } : { kind: "guest", name: p.by.name },
      hearts: p.hearts.length, hearted: member && p.hearts.includes(viewer.id),
      heartNames: member ? p.hearts.map((id) => names.get(id) || "Someone").slice(0, 20) : [],
      comments: p.comments.map((c) => ({ id: c.id, at: c.at, text: c.text, by: { name: c.by.name, ...(member ? { id: c.by.id } : {}) }, mine: member && c.by.id === viewer.id, canRemove: member && (c.by.id === viewer.id || viewer.owner) })),
      mine, canRemove: mine || (member && viewer.owner), canEdit: mine || (member && viewer.owner),
    };
  });
  return { posts, more: start + limit < feed.posts.length && slice.length > 0, total: feed.posts.length };
}

/** The storage paths a page shows small (a post's first four tiles), for signing in one go. */
export const pagePaths = (page: Pick<FpPage, "posts">) => page.posts.flatMap((p) => p.media.slice(0, 4).map((m) => m.thumbPath || m.path));

/** Every stored path in the feed (to check a path someone asks to see is really in it). */
export const feedPaths = (feed: Pick<FpFeed, "posts">) => new Set(feed.posts.flatMap(storedPaths));

// ─── Words ───────────────────────────────────────────────────────────────────

/** "2 photos", "a video", "2 photos and a video". */
export function mediaWords(media: Pick<FpMedia, "kind">[]): string {
  const photos = media.filter((m) => m.kind === "photo").length, videos = media.length - photos;
  const part = (n: number, one: string) => (n === 0 ? "" : n === 1 ? `a ${one}` : `${n} ${one}s`);
  return [part(photos, "photo"), part(videos, "video")].filter(Boolean).join(" and ") || "a photo";
}

/** "Mom added 6 photos", "Aunt Sue added a video", "Grandpa added 2 photos and a video". */
export function postHeadline(name: string, media: Pick<FpMedia, "kind">[]): string {
  return `${name || "Someone"} added ${mediaWords(media)}`;
}

/** "Just now", "5m", "2h", "Yesterday", "Mon", "Dec 3", "Dec 3, 2025". */
export function agoText(at: string, now = new Date()): string {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, (now.getTime() - t) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  const d = new Date(t);
  const dayDiff = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  if (dayDiff === 1) return "Yesterday";
  if (dayDiff < 7) return d.toLocaleDateString("en-US", { weekday: "long" });
  return d.toLocaleDateString("en-US", d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** "1:05" for a video's length. */
export const lengthText = (seconds?: number) => (seconds ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}` : "");

/** The share link to give out: this site's page for it (on arisetodo.com the app lives at /app; the iPhone app uses the website). */
export function fpShareUrl(token: string, origin?: string): string {
  const o = origin && /^https:\/\//.test(origin) ? origin : "https://arisetodo.com";
  return /(^|\.)(arisetodo|todosuperapp)\.com$/i.test(new URL(o).hostname) ? `${o}/app#/family-photos/${token}` : `${o}/#/family-photos/${token}`;
}

// ─── The library: every photo and video, by month, album, person and memory (Dec 31, 2026) ─────────────────────
/** One photo or video in the library (Photos, Albums and Memories), newest first. */
export type FpLibItem = { post: string; at: string; by: string; byId?: number; album?: string; hearted: boolean; mine: boolean; media: FpMedia };

export function libraryOf(feed: Pick<FpFeed, "posts">, viewer: FpViewer, cap = 4000): FpLibItem[] {
  const member = viewer.kind === "member";
  const out: FpLibItem[] = [];
  for (const p of feed.posts) {
    const mine = member ? p.by.kind === "member" && p.by.id === viewer.id : p.by.kind === "guest" && p.by.tag === viewer.tag;
    for (const m of p.media) {
      out.push({ post: p.id, at: p.at, by: p.by.name, ...(member && p.by.kind === "member" ? { byId: p.by.id } : {}), ...(p.album ? { album: p.album } : {}), hearted: member && p.hearts.includes(viewer.id), mine, media: m });
      if (out.length >= cap) return out;
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "December 2026" groups, newest first. */
export function byMonth(items: FpLibItem[]): { key: string; label: string; items: FpLibItem[] }[] {
  const groups = new Map<string, FpLibItem[]>();
  for (const it of items) { const k = it.at.slice(0, 7); if (!/^\d{4}-\d{2}$/.test(k)) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(it); }
  return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([key, list]) => ({ key, label: `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`, items: list }));
}

/** The albums, the most recently added to first, each with its newest photo as the cover. */
export function albumsOf(items: FpLibItem[]): { name: string; count: number; cover: FpLibItem; latest: string }[] {
  const m = new Map<string, FpLibItem[]>();
  for (const it of items) if (it.album) { const k = it.album.toLowerCase(); if (!m.has(k)) m.set(k, []); m.get(k)!.push(it); }
  return [...m.values()].map((list) => ({ name: list[0].album!, count: list.length, cover: list[0], latest: list[0].at })).sort((a, b) => b.latest.localeCompare(a.latest));
}

/** On this day: photos from today's date in earlier years, by how many years ago (newest year first). */
export function onThisDay(items: FpLibItem[], today: string): { years: number; label: string; items: FpLibItem[] }[] {
  const md = today.slice(5, 10), y = Number(today.slice(0, 4));
  const m = new Map<number, FpLibItem[]>();
  for (const it of items) { const iy = Number(it.at.slice(0, 4)); if (it.at.slice(5, 10) !== md || !(iy < y)) continue; const n = y - iy; if (!m.has(n)) m.set(n, []); m.get(n)!.push(it); }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([years, list]) => ({ years, label: years === 1 ? "1 year ago today" : `${years} years ago today`, items: list }));
}
/** This week in earlier years (a softer memory when nothing landed on today's date): within 3 days either side. */
export function thisWeekBefore(items: FpLibItem[], today: string): FpLibItem[] {
  const t = new Date(`${today}T12:00:00Z`), y = t.getUTCFullYear();
  return items.filter((it) => {
    const d = new Date(`${it.at.slice(0, 10)}T12:00:00Z`), iy = d.getUTCFullYear();
    if (!(iy < y) || Number.isNaN(d.getTime())) return false;
    const same = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate(), 12));
    return Math.abs(same.getTime() - t.getTime()) <= 3 * 86_400_000;
  });
}

/** Who posted what, for the person filter: name and count, most first. */
export function postersOf(items: FpLibItem[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const it of items) m.set(it.by, (m.get(it.by) ?? 0) + 1);
  return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** The memories for layout D (the owner's pick, Dec 31, 2026): today's date in earlier years first, then this week in
 *  years past, then each recent month, each with its photos for a slideshow. The first is the one shown big. */
export type FpMemory = { key: string; label: string; kicker: string; items: FpLibItem[] };
export function memoriesOf(items: FpLibItem[], today: string, months = 8): FpMemory[] {
  const out: FpMemory[] = [];
  for (const d of onThisDay(items, today)) out.push({ key: `day-${d.years}`, label: d.label.replace(/^./, (c) => c.toUpperCase()), kicker: "ON THIS DAY", items: d.items });
  const week = out.length ? [] : thisWeekBefore(items, today);
  if (week.length) out.push({ key: "week", label: "This week in years past", kicker: "MEMORY", items: week });
  for (const m of byMonth(items).slice(0, months)) out.push({ key: `month-${m.key}`, label: m.label, kicker: `MEMORY · ${m.label.toUpperCase()}`, items: m.items });
  return out.filter((m) => m.items.length);
}
/** How long a memory's slideshow runs: 3 seconds a photo, 8 a video. */
export const slideshowLength = (items: FpLibItem[]) => {
  const s = items.reduce((t, it) => t + (it.media.kind === "video" ? 8 : 3), 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
