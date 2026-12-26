// Arise Memories (Dec 11, 2026): a premium family photo vault. Shared albums, AI photo search
// ("Grandma at the beach, 2024"), "on this day" moments and an automatic yearbook to print as a book.
//
// Whose photos: a vault. Someone in a FamilyHub family shares one vault with everyone in that family
// (server/familySpace.ts); anyone else has a vault of their own. Nothing in a vault is ever public:
// there are no share links, and the server only signs photo links for people in the vault.
//
// Where things live: the photos in the Drive bucket ("life-drive-photos", private, signed links only)
// under memories/<vault>/, and this list of photos and albums as one JSON record per vault on the
// server (server/memories.ts). Photos count against the account's storage space, like Drive.
//
// Changes are sent as small operations (add these photos, put Mia on this one, make an album…) and
// the server applies them one at a time, so two people adding photos at once never undo each other.

export type MemoryPhoto = {
  id: string;
  /** Storage path of the full photo; never shown. */
  path: string;
  /** A small copy for the grid (about 480 px), when the phone could make one. */
  thumbPath?: string;
  name: string;
  /** Bytes of the photo and its small copy together, counted against the storage space. */
  size: number;
  contentType: string;
  /** The day it was taken (YYYY-MM-DD): from the photo itself, else the file's date, else the upload day. */
  takenAt: string;
  addedAt: string;
  addedBy: number;
  addedByName: string;
  caption: string;
  /** Names the family tagged on it ("Grandma", "Mia"). People are never named by the AI. */
  people: string[];
  place: string;
  /** What the AI saw (beach, cake, snow, dog…), lowercase, for search. */
  tags: string[];
  /** The AI's one-line description, when it has looked. */
  aiCaption?: string;
  albumIds: string[];
  favorite: boolean;
};

export type MemoryAlbum = { id: string; name: string; coverId?: string; createdAt: string; createdBy: number };

export type MemoriesVault = { photos: MemoryPhoto[]; albums: MemoryAlbum[]; people: string[]; updatedAt: string };

export const MEMORIES_LIMITS = { photos: 5000, albums: 300, people: 120, tags: 16, name: 60, caption: 300, place: 80, peoplePerPhoto: 20 } as const;
/** Photo types the vault keeps. */
export const MEMORY_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif",
};
/** Biggest single photo (a phone photo is 2 to 8 MB; a big camera file fits). */
export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;

export const emptyVault = (): MemoriesVault => ({ photos: [], albums: [], people: [], updatedAt: "" });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const idOk = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const dayOk = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const uniqueNames = (raw: unknown, max: number): string[] => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(); const out: string[] = [];
  for (const r of raw) { const n = str(r, MEMORIES_LIMITS.name); if (n && !seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); out.push(n); } if (out.length >= max) break; }
  return out;
};
const cleanTags = (raw: unknown): string[] => uniqueNames(raw, MEMORIES_LIMITS.tags).map((t) => t.toLowerCase().slice(0, 30));
/** A storage path the server made: memories/<vault>/<file>, nothing that climbs out of it. */
export const pathOk = (v: unknown): v is string => typeof v === "string" && /^memories\/[fu]\d{1,12}\/[A-Za-z0-9._-]{1,120}$/.test(v) && !v.includes("..");

export function cleanPhoto(r: any): MemoryPhoto | null {
  if (!r || typeof r !== "object" || !idOk(r.id) || !pathOk(r.path)) return null;
  const size = Number(r.size);
  return {
    id: r.id, path: r.path, ...(pathOk(r.thumbPath) ? { thumbPath: r.thumbPath } : {}),
    name: str(r.name, 120) || "Photo", size: Number.isFinite(size) && size > 0 ? Math.floor(size) : 0,
    contentType: MEMORY_TYPES[String(r.contentType)] ? String(r.contentType) : "image/jpeg",
    takenAt: dayOk(r.takenAt) ? r.takenAt : dayOk(String(r.addedAt || "").slice(0, 10)) ? String(r.addedAt).slice(0, 10) : "2026-01-01",
    addedAt: str(r.addedAt, 40), addedBy: Number.isSafeInteger(Number(r.addedBy)) ? Number(r.addedBy) : 0, addedByName: str(r.addedByName, 80),
    caption: str(r.caption, MEMORIES_LIMITS.caption), people: uniqueNames(r.people, MEMORIES_LIMITS.peoplePerPhoto), place: str(r.place, MEMORIES_LIMITS.place),
    tags: cleanTags(r.tags), ...(str(r.aiCaption, 200) ? { aiCaption: str(r.aiCaption, 200) } : {}),
    albumIds: Array.isArray(r.albumIds) ? [...new Set(r.albumIds.filter(idOk) as string[])].slice(0, 50) : [],
    favorite: r.favorite === true,
  };
}

export function cleanVault(raw: unknown): MemoriesVault {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const albums: MemoryAlbum[] = [];
  const albumIds = new Set<string>();
  for (const a of Array.isArray(r.albums) ? r.albums : []) {
    if (!a || !idOk(a.id) || albumIds.has(a.id)) continue;
    const name = str(a.name, MEMORIES_LIMITS.name); if (!name) continue;
    albumIds.add(a.id);
    albums.push({ id: a.id, name, ...(idOk(a.coverId) ? { coverId: a.coverId } : {}), createdAt: str(a.createdAt, 40), createdBy: Number.isSafeInteger(Number(a.createdBy)) ? Number(a.createdBy) : 0 });
    if (albums.length >= MEMORIES_LIMITS.albums) break;
  }
  const photos: MemoryPhoto[] = []; const ids = new Set<string>();
  for (const p of Array.isArray(r.photos) ? r.photos : []) {
    const c = cleanPhoto(p); if (!c || ids.has(c.id)) continue;
    ids.add(c.id); c.albumIds = c.albumIds.filter((id) => albumIds.has(id)); photos.push(c);
    if (photos.length >= MEMORIES_LIMITS.photos) break;
  }
  return { photos, albums, people: uniqueNames(r.people, MEMORIES_LIMITS.people), updatedAt: str(r.updatedAt, 40) };
}

export const vaultBytes = (v: Pick<MemoriesVault, "photos">) => v.photos.reduce((n, p) => n + p.size, 0);

// ─── Changes ─────────────────────────────────────────────────────────────────

export type NewPhoto = Pick<MemoryPhoto, "id" | "path" | "name" | "size" | "contentType" | "takenAt"> & { thumbPath?: string; albumIds?: string[] };
export type PhotoPatch = Partial<Pick<MemoryPhoto, "caption" | "people" | "place" | "takenAt" | "favorite" | "albumIds">>;
export type MemoryOp =
  | { op: "add"; photos: NewPhoto[] }
  | { op: "edit"; id: string; patch: PhotoPatch }
  | { op: "remove"; ids: string[] }
  | { op: "album-new"; id: string; name: string }
  | { op: "album-rename"; id: string; name: string }
  | { op: "album-remove"; id: string }
  | { op: "album-add"; albumId: string; ids: string[] }
  | { op: "album-take"; albumId: string; ids: string[] }
  | { op: "album-cover"; albumId: string; photoId: string }
  | { op: "person-add"; name: string }
  /** Only the server sends this, with what the AI saw. */
  | { op: "ai"; id: string; caption: string; tags: string[] };

export type Who = { id: number; name: string; /** May remove anyone's photos (the vault's owner). */ owner: boolean };
export type OpResult = { vault: MemoriesVault; removedPaths: string[]; error?: string };

/** Applies one change. Anything malformed changes nothing (the error says why); paths of photos
 *  that were removed come back so the server can delete the files too. */
export function applyMemoryOp(vault: MemoriesVault, op: MemoryOp, who: Who, now = new Date().toISOString()): OpResult {
  const v: MemoriesVault = { ...vault, photos: vault.photos, albums: vault.albums, people: vault.people };
  const fail = (error: string): OpResult => ({ vault, removedPaths: [], error });
  const done = (next: Partial<MemoriesVault>, removedPaths: string[] = []): OpResult => ({ vault: { ...v, ...next, updatedAt: now }, removedPaths });
  const albumIds = new Set(v.albums.map((a) => a.id));
  switch (op?.op) {
    case "add": {
      if (!Array.isArray(op.photos) || !op.photos.length) return fail("No photos.");
      const have = new Set(v.photos.map((p) => p.id));
      const stored = new Set(v.photos.flatMap((p) => [p.path, p.thumbPath || ""]));
      const added: MemoryPhoto[] = [];
      for (const n of op.photos.slice(0, 200)) {
        const c = cleanPhoto({ ...n, addedAt: now, addedBy: who.id, addedByName: who.name, caption: "", people: [], place: "", tags: [], favorite: false });
        // One stored file, one photo: a second photo on the same file would delete the first one's file with it.
        if (!c || have.has(c.id) || stored.has(c.path) || (c.thumbPath && stored.has(c.thumbPath))) continue;
        stored.add(c.path); if (c.thumbPath) stored.add(c.thumbPath);
        c.albumIds = c.albumIds.filter((id) => albumIds.has(id));
        have.add(c.id); added.push(c);
      }
      if (!added.length) return fail("Those photos could not be added.");
      if (v.photos.length + added.length > MEMORIES_LIMITS.photos) return fail(`A vault holds up to ${MEMORIES_LIMITS.photos.toLocaleString()} photos.`);
      return done({ photos: [...added, ...v.photos] });
    }
    case "edit": {
      const p = v.photos.find((x) => x.id === op.id); if (!p) return fail("That photo is gone.");
      const patch = op.patch || {};
      const next = cleanPhoto({ ...p, ...("caption" in patch ? { caption: patch.caption } : {}), ...("people" in patch ? { people: patch.people } : {}), ...("place" in patch ? { place: patch.place } : {}),
        ...("takenAt" in patch && dayOk(patch.takenAt) ? { takenAt: patch.takenAt } : {}), ...("favorite" in patch ? { favorite: patch.favorite === true } : {}), ...("albumIds" in patch ? { albumIds: patch.albumIds } : {}) })!;
      next.albumIds = next.albumIds.filter((id) => albumIds.has(id));
      // Someone tagged on a photo is someone the vault knows, so the next photo can pick them.
      const people = mergeNames(v.people, next.people);
      return done({ photos: v.photos.map((x) => (x.id === p.id ? next : x)), people });
    }
    case "remove": {
      const ids = new Set(Array.isArray(op.ids) ? op.ids : []);
      const mine = v.photos.filter((p) => ids.has(p.id) && (who.owner || p.addedBy === who.id));
      if (!mine.length) return fail(ids.size ? "Only the person who added a photo, or the family's owner, can delete it." : "No photos.");
      const gone = new Set(mine.map((p) => p.id));
      return done({ photos: v.photos.filter((p) => !gone.has(p.id)), albums: v.albums.map((a) => (a.coverId && gone.has(a.coverId) ? { ...a, coverId: undefined } : a)) },
        mine.flatMap((p) => [p.path, ...(p.thumbPath ? [p.thumbPath] : [])]));
    }
    case "album-new": {
      const name = str(op.name, MEMORIES_LIMITS.name);
      if (!idOk(op.id) || !name) return fail("Give the album a name.");
      if (albumIds.has(op.id)) return fail("That album is already there.");
      if (v.albums.length >= MEMORIES_LIMITS.albums) return fail("That's the most albums a vault can have.");
      return done({ albums: [...v.albums, { id: op.id, name, createdAt: now, createdBy: who.id }] });
    }
    case "album-rename": {
      const name = str(op.name, MEMORIES_LIMITS.name);
      if (!albumIds.has(op.id) || !name) return fail("Give the album a name.");
      return done({ albums: v.albums.map((a) => (a.id === op.id ? { ...a, name } : a)) });
    }
    case "album-remove": {
      // Deleting an album never deletes its photos: they stay in All photos.
      if (!albumIds.has(op.id)) return fail("That album is gone.");
      return done({ albums: v.albums.filter((a) => a.id !== op.id), photos: v.photos.map((p) => (p.albumIds.includes(op.id) ? { ...p, albumIds: p.albumIds.filter((x) => x !== op.id) } : p)) });
    }
    case "album-add":
    case "album-take": {
      if (!albumIds.has(op.albumId)) return fail("That album is gone.");
      const ids = new Set(Array.isArray(op.ids) ? op.ids : []);
      const add = op.op === "album-add";
      return done({ photos: v.photos.map((p) => (!ids.has(p.id) ? p : add ? (p.albumIds.includes(op.albumId) ? p : { ...p, albumIds: [...p.albumIds, op.albumId] }) : { ...p, albumIds: p.albumIds.filter((x) => x !== op.albumId) })) });
    }
    case "album-cover": {
      if (!albumIds.has(op.albumId) || !v.photos.some((p) => p.id === op.photoId)) return fail("That photo is gone.");
      return done({ albums: v.albums.map((a) => (a.id === op.albumId ? { ...a, coverId: op.photoId } : a)) });
    }
    case "person-add": {
      const name = str(op.name, MEMORIES_LIMITS.name); if (!name) return fail("Type a name.");
      return done({ people: mergeNames(v.people, [name]) });
    }
    case "ai": {
      const p = v.photos.find((x) => x.id === op.id); if (!p) return fail("That photo is gone.");
      const aiCaption = str(op.caption, 200);
      return done({ photos: v.photos.map((x) => (x.id === p.id ? { ...x, tags: cleanTags(op.tags), ...(aiCaption ? { aiCaption } : {}) } : x)) });
    }
    default: return fail("Unknown change.");
  }
}
const mergeNames = (have: string[], more: string[]) => uniqueNames([...have, ...more], MEMORIES_LIMITS.people);

// ─── Search ("Grandma at the beach, 2024") ───────────────────────────────────

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SEASONS: Record<string, number[]> = { spring: [3, 4, 5], summer: [6, 7, 8], fall: [9, 10, 11], autumn: [9, 10, 11], winter: [12, 1, 2] };
/** Words for the same family member, so "Nana" finds photos tagged "Grandma". */
const RELATIONS: string[][] = [
  ["grandma", "granny", "nana", "grandmother", "gran", "grammy", "abuela", "oma"],
  ["grandpa", "granddad", "grandad", "grandfather", "papa", "pop-pop", "abuelo", "opa"],
  ["mom", "mommy", "mother", "mum", "mama", "mommy"],
  ["dad", "daddy", "father", "papi"],
  ["baby", "newborn", "infant"],
];
/** Words that mean nearly the same thing in a photo, so "seaside" finds the AI's "beach". */
const SAME: string[][] = [
  ["beach", "seaside", "shore", "ocean", "sea", "coast", "sand", "waves"],
  ["pool", "swimming", "swim"],
  ["snow", "snowman", "sledding", "skiing", "ski"],
  ["birthday", "cake", "candles", "party"],
  ["christmas", "xmas", "christmas tree", "santa"],
  ["halloween", "costume", "pumpkin", "trick-or-treat"],
  ["thanksgiving", "turkey"],
  ["wedding", "bride", "groom"],
  ["graduation", "graduate", "cap and gown"],
  ["mountain", "mountains", "hike", "hiking", "trail"],
  ["lake", "river", "boat", "kayak", "canoe"],
  ["park", "playground", "swing", "slide"],
  ["dog", "puppy", "pup"],
  ["cat", "kitten", "kitty"],
  ["camping", "tent", "campfire"],
  ["school", "classroom", "first day of school"],
  ["sunset", "sunrise", "sky"],
  ["food", "dinner", "lunch", "breakfast", "meal"],
];
const STOP = new Set(["a", "an", "the", "at", "in", "on", "of", "with", "and", "or", "from", "to", "by", "near", "during", "for", "our", "my", "me", "us", "we", "photo", "photos", "picture", "pictures", "pics", "pic", "show", "find", "all", "some", "when", "was", "were", "is", "of", "that", "this", "time", "day", "trip"]);

export type MemoryQuery = { people: string[]; year?: number; months: number[]; words: string[]; favorites: boolean; text: string };

const groupOf = (lists: string[][], w: string) => lists.find((g) => g.includes(w));

/** Reads a search the way a person types it: who (tagged names, or Grandma/Nana and so on), when (a
 *  year, a month, a season, "last year") and what (everything else, matched against what the AI saw,
 *  captions, places and album names). */
export function parseMemoryQuery(q: string, knownPeople: string[] = [], today = new Date()): MemoryQuery {
  let text = ` ${String(q || "").toLowerCase().replace(/[’']s\b/g, "").replace(/[^\p{L}\p{N}\s-]+/gu, " ")} `;
  const out: MemoryQuery = { people: [], months: [], words: [], favorites: false, text: String(q || "").trim() };
  const year = /\b(19[5-9]\d|20\d{2})\b/.exec(text);
  if (year) { out.year = Number(year[1]); text = text.replace(year[0], " "); }
  if (/\blast year\b/.test(text)) { out.year = today.getFullYear() - 1; text = text.replace(/\blast year\b/, " "); }
  else if (/\bthis year\b/.test(text)) { out.year = today.getFullYear(); text = text.replace(/\bthis year\b/, " "); }
  if (/\b(favorites?|favourites?|faves?|starred)\b/.test(text)) { out.favorites = true; text = text.replace(/\b(favorites?|favourites?|faves?|starred)\b/g, " "); }
  // Known names first, longest first, so "Aunt Rosa" wins over "Rosa".
  for (const name of [...knownPeople].sort((a, b) => b.length - a.length)) {
    const n = name.toLowerCase().replace(/[^\p{L}\p{N}\s-]+/gu, " ").trim();
    if (!n) continue;
    const re = new RegExp(`(^|\\s)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$)`);
    if (re.test(text)) { out.people.push(name); text = text.replace(re, " "); }
  }
  for (const raw of text.split(/\s+/).filter(Boolean)) {
    const w = raw.replace(/^-+|-+$/g, "");
    if (!w || STOP.has(w)) continue;
    const m = MONTHS.findIndex((x) => x === w || (w.length >= 3 && x.startsWith(w) && w !== "mar" ? x.slice(0, w.length) === w : false));
    if (m >= 0 && (w.length >= 3)) { out.months.push(m + 1); continue; }
    if (SEASONS[w]) { out.months.push(...SEASONS[w]); continue; }
    if (groupOf(RELATIONS, w)) { out.people.push(w); continue; }
    out.words.push(w);
  }
  out.months = [...new Set(out.months)];
  return out;
}

const photoText = (p: MemoryPhoto, albums: MemoryAlbum[]) =>
  ` ${[p.caption, p.aiCaption, p.place, ...p.tags, ...p.people, ...albums.filter((a) => p.albumIds.includes(a.id)).map((a) => a.name)].join(" ").toLowerCase()} `;

const hasWord = (text: string, w: string) => text.includes(` ${w}`) || text.includes(`-${w}`);
const personMatches = (p: MemoryPhoto, who: string) => {
  const w = who.toLowerCase();
  const group = groupOf(RELATIONS, w) || [w];
  return p.people.some((name) => { const n = name.toLowerCase(); return group.includes(n) || n === w || group.some((g) => n.split(/\s+/).includes(g)); });
};

/** The photos a search finds, newest first (favorites first among the same day). An empty search is everything. */
export function searchMemories(v: Pick<MemoriesVault, "photos" | "albums">, q: MemoryQuery): MemoryPhoto[] {
  const hits = v.photos.filter((p) => {
    if (q.favorites && !p.favorite) return false;
    if (q.year && Number(p.takenAt.slice(0, 4)) !== q.year) return false;
    if (q.months.length && !q.months.includes(Number(p.takenAt.slice(5, 7)))) return false;
    if (!q.people.every((who) => personMatches(p, who))) return false;
    if (q.words.length) {
      const text = photoText(p, v.albums);
      if (!q.words.every((w) => (groupOf(SAME, w) || [w]).some((s) => hasWord(text, s)))) return false;
    }
    return true;
  });
  return sortPhotos(hits);
}

export const sortPhotos = (list: MemoryPhoto[]) => [...list].sort((a, b) => b.takenAt.localeCompare(a.takenAt) || Number(b.favorite) - Number(a.favorite) || b.addedAt.localeCompare(a.addedAt));

/** A sentence for what a search understood, so a miss explains itself. */
export function describeQuery(q: MemoryQuery): string {
  const bits: string[] = [];
  if (q.people.length) bits.push(q.people.map((p) => p[0].toUpperCase() + p.slice(1)).join(" and "));
  if (q.words.length) bits.push(q.words.join(", "));
  if (q.months.length) bits.push(q.months.map((m) => MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1, 3)).join("/"));
  if (q.year) bits.push(String(q.year));
  if (q.favorites) bits.push("favorites");
  return bits.join(" · ");
}

// ─── On this day ─────────────────────────────────────────────────────────────

export type ThisDayGroup = { year: number; yearsAgo: number; photos: MemoryPhoto[] };

/** Photos taken on today's date in earlier years, newest year first. With none on the day itself, the
 *  same week in earlier years (spread days either side), so there's something to look back on most days. */
export function onThisDay(photos: MemoryPhoto[], today: string, spread = 3): { groups: ThisDayGroup[]; exact: boolean } {
  const year = Number(today.slice(0, 4));
  const md = today.slice(5);
  const near = (p: MemoryPhoto, days: number) => {
    const y = Number(p.takenAt.slice(0, 4)); if (!(y < year)) return false;
    if (days === 0) return p.takenAt.slice(5) === md;
    const a = Date.UTC(y, Number(md.slice(0, 2)) - 1, Number(md.slice(3, 5)));
    const b = Date.UTC(y, Number(p.takenAt.slice(5, 7)) - 1, Number(p.takenAt.slice(8, 10)));
    return Math.abs(a - b) <= days * 86_400_000;
  };
  const group = (list: MemoryPhoto[]) => {
    const by = new Map<number, MemoryPhoto[]>();
    for (const p of list) { const y = Number(p.takenAt.slice(0, 4)); by.set(y, [...(by.get(y) || []), p]); }
    return [...by.entries()].sort((a, b) => b[0] - a[0]).map(([y, ps]) => ({ year: y, yearsAgo: year - y, photos: sortPhotos(ps) }));
  };
  const exact = photos.filter((p) => near(p, 0));
  if (exact.length) return { groups: group(exact), exact: true };
  return { groups: group(photos.filter((p) => near(p, spread))), exact: false };
}

export const yearsAgoText = (n: number) => (n === 1 ? "1 year ago" : `${n} years ago`);

// ─── Yearbook ────────────────────────────────────────────────────────────────

export type YearbookPage = { kind: "cover"; photoId?: string } | { kind: "month"; month: number; title: string; photoIds: string[]; note: string } | { kind: "end"; note: string };
export type Yearbook = { year: number; title: string; pages: YearbookPage[]; photoCount: number; printPages: number };

/** Printed photo books start at 20 pages and come in pairs of pages. */
export const BOOK_MIN_PAGES = 20;

/** A year's book, made for you: a cover, then each month with photos in it (favorites first, then
 *  photos with people in them, spread over different days), then a closing page. Nothing to arrange
 *  by hand; anything can be starred or untagged to change what goes in. */
export function buildYearbook(v: Pick<MemoriesVault, "photos">, year: number, opts: { title?: string; perMonth?: number } = {}): Yearbook {
  const perMonth = Math.max(1, Math.min(12, opts.perMonth ?? 6));
  const inYear = v.photos.filter((p) => Number(p.takenAt.slice(0, 4)) === year);
  const score = (p: MemoryPhoto) => (p.favorite ? 100 : 0) + Math.min(p.people.length, 4) * 10 + (p.caption ? 5 : 0) + (p.tags.length ? 1 : 0);
  const pages: YearbookPage[] = [];
  const chosen: MemoryPhoto[] = [];
  for (let m = 1; m <= 12; m++) {
    const month = inYear.filter((p) => Number(p.takenAt.slice(5, 7)) === m)
      .sort((a, b) => score(b) - score(a) || a.takenAt.localeCompare(b.takenAt) || a.id.localeCompare(b.id));
    if (!month.length) continue;
    // One photo a day first, so a month isn't six shots of the same party; then the rest by score.
    const days = new Set<string>(); const first: MemoryPhoto[] = [], rest: MemoryPhoto[] = [];
    for (const p of month) (days.has(p.takenAt) ? rest : first).push(p), days.add(p.takenAt);
    const pick = [...first, ...rest].slice(0, perMonth).sort((a, b) => a.takenAt.localeCompare(b.takenAt));
    chosen.push(...pick);
    const people = [...new Set(pick.flatMap((p) => p.people))].slice(0, 4);
    const places = [...new Set(pick.map((p) => p.place).filter(Boolean))].slice(0, 2);
    const note = [people.length ? `With ${listWords(people)}` : "", places.length ? `in ${listWords(places)}` : ""].filter(Boolean).join(" ") || `${month.length} photo${month.length === 1 ? "" : "s"}`;
    pages.push({ kind: "month", month: m, title: MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1), photoIds: pick.map((p) => p.id), note });
  }
  const cover = [...chosen].sort((a, b) => score(b) - score(a))[0];
  const all: YearbookPage[] = [{ kind: "cover", ...(cover ? { photoId: cover.id } : {}) }, ...pages, { kind: "end", note: `${inYear.length} photo${inYear.length === 1 ? "" : "s"} in ${year}` }];
  const printed = Math.max(BOOK_MIN_PAGES, all.length + (all.length % 2));
  return { year, title: (opts.title || "").trim().slice(0, 60) || `Our ${year}`, pages: all, photoCount: chosen.length, printPages: printed };
}

const listWords = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Years that have photos, newest first. */
export const photoYears = (photos: MemoryPhoto[]) => [...new Set(photos.map((p) => Number(p.takenAt.slice(0, 4))))].filter((y) => y > 1900).sort((a, b) => b - a);

// ─── The date a photo was taken ──────────────────────────────────────────────

/** The date in a photo's own EXIF data ("2024:07:04 15:22:10"), read from the start of the file as text.
 *  DateTimeOriginal is preferred; any EXIF date is better than the upload day. */
export function exifDay(head: string): string | null {
  const all = [...head.matchAll(/(19[5-9]\d|20\d{2}):(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) [0-2]\d:[0-5]\d:[0-5]\d/g)];
  if (!all.length) return null;
  // EXIF usually lists DateTime (last edited) first and DateTimeOriginal after it: the earliest date is when it was taken.
  const days = all.map((m) => `${m[1]}-${m[2]}-${m[3]}`).sort();
  return days[0];
}
