
/** Cleaned as you type: the start is trimmed but a space (or new line) just typed at the end stays, or the next word could never be typed. */
const typedEnd = (s: string) => s.replace(/^\s+/, "").replace(/ {2,}$/, "");
// The "Drive" app: upload photos from a camera roll or device to cloud storage, offered as its
// own Arise App Store install. Only the metadata below lives on the hub's own record (the same
// loose, bolted-on way Notes-app installs do, see shared/notesApp.ts); the actual image bytes
// live in Supabase Storage (bucket "life-drive-photos"), signed URLs only, same pattern as
// Arise AAC's My World photos and Teacher Scenes (see server/routes.ts).

export type DriveFile = {
  id: string;
  /** Storage path within the bucket; never shown to the user. */
  path: string;
  name: string;
  /** Bytes, so storage used can be totaled against a family's plan. */
  size: number;
  contentType: string;
  uploadedAt: string;
  /** A folder name ("" or missing: not in a folder). */
  folder?: string;
  starred?: boolean;
  /** Recently deleted (Dec 31, 2026): when it was deleted. It's kept 30 days, then deleted for good. */
  deletedAt?: string;
};

const LIMIT = 2000;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const numPositive = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0; };

export function cleanDriveFiles(raw: unknown): DriveFile[] {
  if (!Array.isArray(raw)) return [];
  const out: DriveFile[] = [];
  for (const r of raw.slice(0, LIMIT)) {
    if (!r || typeof r !== "object") continue;
    const id = str((r as any).id, 60), path = str((r as any).path, 300);
    if (!id || !path) continue;
    // Drive holds documents as well as pictures, so a file with no recorded type is "some file",
    // not a JPEG — guessing image/jpeg made the screen try to draw a PDF as a photo.
    const folder = typedEnd(str((r as any).folder, 60));
    out.push({ id, path, name: str((r as any).name, 160) || "File", size: numPositive((r as any).size), contentType: str((r as any).contentType, 100) || "application/octet-stream", uploadedAt: str((r as any).uploadedAt, 40),
      ...(folder ? { folder } : {}), ...((r as any).starred === true ? { starred: true } : {}), ...(typeof (r as any).deletedAt === "string" && !Number.isNaN(Date.parse((r as any).deletedAt)) ? { deletedAt: (r as any).deletedAt.slice(0, 40) } : {}) });
    if (out.length >= LIMIT) break;
  }
  return out;
}

export const addDriveFile = (list: DriveFile[], file: DriveFile): DriveFile[] => [file, ...list].slice(0, LIMIT);
export const removeDriveFile = (list: DriveFile[], id: string): DriveFile[] => list.filter((f) => f.id !== id);
export const updateDriveFile = (list: DriveFile[], id: string, patch: Partial<Pick<DriveFile, "name" | "folder" | "starred">>): DriveFile[] =>
  list.map((f) => (f.id === id ? { ...f, ...patch, name: (patch.name ?? f.name).slice(0, 160) || f.name } : f));
/** The kinds Drive sorts files into. */
export type DriveKind = "photo" | "video" | "audio" | "pdf" | "doc" | "sheet" | "slides" | "zip" | "other";
export function driveKind(f: Pick<DriveFile, "name" | "contentType">): DriveKind {
  const t = (f.contentType || "").toLowerCase(), ext = (f.name.match(/\.([A-Za-z0-9]{1,8})$/)?.[1] || "").toLowerCase();
  if (t.startsWith("image/") || ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "svg"].includes(ext)) return "photo";
  if (t.startsWith("video/") || ["mp4", "mov", "webm", "m4v"].includes(ext)) return "video";
  if (t.startsWith("audio/") || ["mp3", "m4a", "wav", "aac"].includes(ext)) return "audio";
  if (t.includes("pdf") || ext === "pdf") return "pdf";
  if (/sheet|excel|csv/.test(t) || ["xls", "xlsx", "csv", "numbers"].includes(ext)) return "sheet";
  if (/presentation|powerpoint/.test(t) || ["ppt", "pptx", "key"].includes(ext)) return "slides";
  if (/zip|compressed/.test(t) || ["zip", "rar", "7z"].includes(ext)) return "zip";
  if (t.startsWith("text/") || /word|rtf|document/.test(t) || ["doc", "docx", "txt", "md", "rtf", "pages"].includes(ext)) return "doc";
  return "other";
}
export const driveFolders = (list: DriveFile[]): string[] => [...new Set(list.map((f) => f.folder || "").filter(Boolean))].sort((a, b) => a.localeCompare(b));
export const driveBytesUsed = (list: DriveFile[]): number => list.reduce((sum, f) => sum + f.size, 0);

/** Free-plan storage allowance before Drive asks the family to buy more space (see shared/plans.ts
 *  for the paid storage tiers). 1 GB (Nov 30, 2026; it was 500 MB) keeps several hundred phone photos without
 *  feeling tight; Todo Super App Unlimited has 50 GB. */
export const FREE_STORAGE_BYTES = 1024 * 1024 * 1024;

/** A size people can read: "12 KB", "3.4 MB", "1.2 GB" (never "0 MB" for a small file). */
export function formatBytes(n: number): string {
  if (!(n > 0)) return "0 KB";
  const KB = 1024, MB = KB * 1024, GB = MB * 1024;
  if (n >= GB) return `${(n / GB).toFixed(n >= 10 * GB ? 0 : 1)} GB`;
  if (n >= MB) return `${(n / MB).toFixed(n >= 10 * MB ? 0 : 1)} MB`;
  return `${Math.max(1, Math.round(n / KB))} KB`;
}

/** The storage meter: used, left and how full, with any file at all showing a sliver of bar. */
export function driveMeter(used: number, limit: number): { used: string; left: string; total: string; percent: number; nearlyFull: boolean } {
  const cap = limit > 0 ? limit : FREE_STORAGE_BYTES;
  const exact = (used / cap) * 100;
  return { used: formatBytes(used), left: formatBytes(Math.max(0, cap - used)), total: formatBytes(cap), percent: used > 0 ? Math.min(100, Math.max(1, Math.round(exact * 10) / 10)) : 0, nearlyFull: exact >= 90 };
}

// ─── Recently deleted (Dec 31, 2026) ───
export const KEEP_DELETED_DAYS = 30;
export const trashDriveFiles = (list: DriveFile[], ids: string[], now = new Date().toISOString()): DriveFile[] => list.map((f) => (ids.includes(f.id) ? { ...f, deletedAt: now } : f));
export const restoreDriveFiles = (list: DriveFile[], ids: string[]): DriveFile[] => list.map((f) => { if (!ids.includes(f.id)) return f; const { deletedAt: _d, ...rest } = f; return rest; });
/** Days left before a deleted file goes for good (0 when it's due). */
export const daysLeft = (f: Pick<DriveFile, "deletedAt">, now = Date.now()) => (f.deletedAt ? Math.max(0, KEEP_DELETED_DAYS - Math.floor((now - Date.parse(f.deletedAt)) / 864e5)) : KEEP_DELETED_DAYS);
/** Deleted files past their 30 days. */
export const dueForPurge = (list: DriveFile[], now = Date.now()) => list.filter((f) => f.deletedAt && daysLeft(f, now) === 0);

// ── The owner's pick, "E and B" (Dec 31, 2026) ─────────────────────────────────────────────────────────────────────
export type SpaceKind = "photos" | "videos" | "files" | "other";
export const SPACE_KINDS: readonly { id: SpaceKind; label: string; color: string }[] = [
  { id: "photos", label: "Photos", color: "#FF9500" }, { id: "videos", label: "Videos", color: "#AF52DE" },
  { id: "files", label: "Files", color: "#0A84FF" }, { id: "other", label: "Other", color: "#8E8E93" },
];
const spaceOf = (f: DriveFile): SpaceKind => { const k = driveKind(f); return k === "photo" ? "photos" : k === "video" ? "videos" : k === "pdf" || k === "doc" || k === "sheet" || k === "slides" ? "files" : "other"; };
/** B's storage bar: the space each kind of file takes. */
export function driveSpaceByKind(files: DriveFile[]): Record<SpaceKind, number> {
  const out: Record<SpaceKind, number> = { photos: 0, videos: 0, files: 0, other: 0 };
  for (const f of files) out[spaceOf(f)] += f.size;
  return out;
}
export type DriveEvent = { kind: "added" | "deleted"; at: string; title: string; sub: string; files: DriveFile[] };
const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/** E's timeline: what was added (by kind) and deleted each day, newest first, for today, the last 7 days or 30. */
export function driveActivity(files: DriveFile[], range: "day" | "week" | "month", now: Date): { day: string; label: string; events: DriveEvent[] }[] {
  const from = new Date(now); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (range === "day" ? 0 : range === "week" ? 6 : 29));
  const inRange = (iso?: string) => !!iso && Date.parse(iso) >= from.getTime() && Date.parse(iso) <= now.getTime() + 60_000;
  const groups = new Map<string, DriveFile[]>();
  for (const f of files) {
    if (inRange(f.uploadedAt)) { const k = `${localDay(f.uploadedAt)}|added|${spaceOf(f)}${f.folder ? `|${f.folder}` : ""}`; groups.set(k, [...(groups.get(k) ?? []), f]); }
    if (f.deletedAt && inRange(f.deletedAt)) { const k = `${localDay(f.deletedAt)}|deleted`; groups.set(k, [...(groups.get(k) ?? []), f]); }
  }
  const word: Record<SpaceKind, [string, string]> = { photos: ["photo", "photos"], videos: ["video", "videos"], files: ["file", "files"], other: ["item", "items"] };
  const days = new Map<string, DriveEvent[]>();
  for (const [k, list] of Array.from(groups.entries()) as [string, DriveFile[]][]) {
    const [day, kind, space, folder] = k.split("|");
    const at = list.map((f: DriveFile) => (kind === "deleted" ? f.deletedAt! : f.uploadedAt)).sort().at(-1)!;
    const n = list.length;
    const ev: DriveEvent = kind === "deleted"
      ? { kind: "deleted", at, title: `You deleted ${n} ${n === 1 ? "item" : "items"}`, sub: `Recently Deleted · restore for ${Math.max(0, 30 - Math.floor((now.getTime() - Date.parse(at)) / 864e5))} days`, files: list }
      : { kind: "added", at, title: n === 1 ? `You added ${list[0].name}` : `You added ${n} ${word[space as SpaceKind][1]}`, sub: folder || (n === 1 ? word[space as SpaceKind][0][0].toUpperCase() + word[space as SpaceKind][0].slice(1) : "My Files"), files: [...list].sort((a: DriveFile, b: DriveFile) => b.uploadedAt.localeCompare(a.uploadedAt)) };
    days.set(day, [...(days.get(day) ?? []), ev]);
  }
  const today = localDay(now.toISOString()), y = new Date(now); y.setDate(y.getDate() - 1);
  return (Array.from(days.entries()) as [string, DriveEvent[]][]).sort((a, b) => b[0].localeCompare(a[0])).map(([day, events]) => ({
    day, events: events.sort((a: DriveEvent, b: DriveEvent) => b.at.localeCompare(a.at)),
    label: day === today ? "Today" : day === localDay(y.toISOString()) ? "Yesterday" : new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
  }));
}
