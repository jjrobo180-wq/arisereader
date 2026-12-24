// How Arise Scan keeps a person's scans the same on every device (Dec 24, 2026). Each scan is saved to the account
// (server/cloudFiles.ts) as files:
//   <doc>.json                 the scan's details: name, time, page size, and each page's corners, look and words
//   <doc>-<page>-p.jpg         the page's original photo (so it can be cropped again on another device)
//   <doc>-<page>-<rev>.jpg     the finished page; <rev> changes whenever the page is cropped or its look changes
// The device keeps which files it has already sent (`sent`) and the time of the version in the account (`cloudAt`).

export type ScanPageMeta = { id: string; corners: [number, number][]; look: string; bright: number; rotate: number; w: number; h: number; text?: string; rev?: string };
export type ScanDocMeta = { id: string; name: string; at: string; size: string; pages: ScanPageMeta[] };
/** A scan as the device keeps it, without its pictures. */
export type ScanDocLocal = ScanDocMeta & { sent?: string[]; cloudAt?: string };
export type CloudListed = { name: string; at: string; meta?: any };

export const scanDocFile = (docId: string) => `${docId}.json`;
export const scanPhotoFile = (docId: string, pageId: string) => `${docId}-${pageId}-p.jpg`;
export const scanImageFile = (docId: string, page: { id: string; rev?: string }) => `${docId}-${page.id}-${page.rev || "0"}.jpg`;

/** Every picture file a scan needs in the account. */
export function scanPictureFiles(doc: ScanDocMeta): string[] {
  return doc.pages.flatMap((p) => [scanPhotoFile(doc.id, p.id), scanImageFile(doc.id, p)]);
}

/** The scan's details, ready to save as <doc>.json (no pictures, nothing only this device needs). */
export function scanMeta(doc: ScanDocLocal): ScanDocMeta {
  return {
    id: doc.id, name: String(doc.name || "Scan").slice(0, 200), at: doc.at, size: doc.size,
    pages: doc.pages.map(({ id, corners, look, bright, rotate, w, h, text, rev }) => ({ id, corners, look, bright, rotate, w, h, ...(text ? { text } : {}), ...(rev ? { rev } : {}) })),
  };
}

/** Reads a scan's details back from the account; null if it isn't one. */
export function readScanMeta(raw: unknown): ScanDocMeta | null {
  const d = raw as any;
  if (!d || typeof d !== "object" || typeof d.id !== "string" || !Array.isArray(d.pages)) return null;
  const pages = d.pages.filter((p: any) => p && typeof p.id === "string" && Array.isArray(p.corners) && p.corners.length === 4).map((p: any) => ({
    id: p.id, corners: p.corners.map((c: any) => [Number(c?.[0]) || 0, Number(c?.[1]) || 0]), look: String(p.look || "auto"), bright: Number(p.bright) || 0,
    rotate: [0, 90, 180, 270].includes(Number(p.rotate)) ? Number(p.rotate) : 0, w: Number(p.w) || 0, h: Number(p.h) || 0,
    ...(typeof p.text === "string" ? { text: p.text } : {}), ...(typeof p.rev === "string" ? { rev: p.rev } : {}),
  }));
  return { id: d.id, name: String(d.name || "Scan").slice(0, 200), at: String(d.at || new Date(0).toISOString()), size: ["fit", "letter", "a4"].includes(d.size) ? d.size : "fit", pages };
}

export type ScanSyncPlan = {
  /** Scans to send to the account (new or changed on this device). */
  push: string[];
  /** Scans to download (new or changed on another device). */
  pull: string[];
  /** Scans deleted on another device: delete them here too. */
  dropLocal: string[];
};

/** What to send and fetch, comparing this device's scans with the account's list. */
export function planScanSync(local: ScanDocLocal[], cloud: CloudListed[]): ScanSyncPlan {
  const inCloud = new Map<string, string>();
  for (const f of cloud) { const m = /^(.+)\.json$/.exec(f.name); if (m) inCloud.set(m[1], String(f.meta?.at || f.at || "")); }
  const plan: ScanSyncPlan = { push: [], pull: [], dropLocal: [] };
  const here = new Set<string>();
  for (const d of local) {
    here.add(d.id);
    const there = inCloud.get(d.id);
    if (there === undefined) { if (d.cloudAt) plan.dropLocal.push(d.id); else plan.push.push(d.id); continue; }
    if (there > d.at) plan.pull.push(d.id);
    else if (d.at !== d.cloudAt || there < d.at) plan.push.push(d.id);
  }
  for (const id of inCloud.keys()) if (!here.has(id)) plan.pull.push(id);
  return plan;
}

/** The files in the account that belong to no scan any more (after a page was removed or cropped again). */
export function orphanScanFiles(docs: ScanDocMeta[], cloud: CloudListed[]): string[] {
  const keep = new Set<string>();
  for (const d of docs) { keep.add(scanDocFile(d.id)); for (const f of scanPictureFiles(d)) keep.add(f); }
  const docIds = new Set(docs.map((d) => d.id));
  // Only pictures of scans we know about, so a scan another device is still sending isn't touched.
  return cloud.map((f) => f.name).filter((n) => !keep.has(n) && /\.jpg$/.test(n) && docIds.has(n.split("-")[0]));
}
