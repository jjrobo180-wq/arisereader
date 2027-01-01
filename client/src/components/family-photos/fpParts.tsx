// Family Photos' pieces used by both the plugin (FamilyPhotosApp.tsx, in Todo Super App's new look) and the share
// link's page (pages/FamilyPhotosShare.tsx, the website's dark look): getting a file ready to send (its small copy,
// its size, a video's first frame and length), sending it, a post's photos laid out like the feed in prototype 1,
// and the full-screen viewer. Colors come from the --fp-* variables each page sets (fp.css).
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Loader2, Pause, Play, X } from "lucide-react";
import { FP_PHOTO_TYPES, FP_VIDEO_TYPES, lengthText, type FpKind, type FpMedia, type NewMedia } from "@shared/familyPhotos";
import "./fp.css";
import { lockPageScroll } from "@/lib/scrollLock";

/** A file picked to post, ready to send: what it is, its small copy and its shape. */
export type Picked = { key: string; file: File; kind: FpKind; type: string; preview: string; thumb: Blob | null; w?: number; h?: number; seconds?: number };
export type UploadLink = { id: string; path: string; signedUrl: string; thumbPath?: string; thumbUrl?: string };

/** A short name for the feed: the first name, but "Aunt Sue" and "Grandma Ruth" stay whole. */
const TITLES = new Set(["aunt", "auntie", "uncle", "grandma", "grandpa", "granny", "nana", "papa", "cousin", "mr", "mrs", "ms", "miss", "dr", "great", "big", "little"]);
export function shortName(name: string): string {
  const w = (name || "Someone").trim().split(/\s+/);
  return w.length > 1 && TITLES.has(w[0].toLowerCase().replace(/\./g, "")) ? `${w[0]} ${w[1]}` : w[0];
}

export const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** What kind of file this is, from its type or (when the phone leaves that out) its name. */
export function typeOf(file: File): { kind: FpKind; type: string } | null {
  const t = (file.type || "").toLowerCase();
  if (FP_PHOTO_TYPES[t]) return { kind: "photo", type: t };
  if (FP_VIDEO_TYPES[t]) return { kind: "video", type: t };
  const n = file.name.toLowerCase();
  if (/\.(mov|qt)$/.test(n)) return { kind: "video", type: "video/quicktime" };
  if (/\.(mp4|m4v)$/.test(n)) return { kind: "video", type: "video/mp4" };
  if (/\.webm$/.test(n)) return { kind: "video", type: "video/webm" };
  if (t.startsWith("video/")) return { kind: "video", type: "video/mp4" };
  if (/\.png$/.test(n)) return { kind: "photo", type: "image/png" };
  if (/\.hei[cf]$/.test(n)) return { kind: "photo", type: "image/heic" };
  if (/\.webp$/.test(n)) return { kind: "photo", type: "image/webp" };
  if (/\.gif$/.test(n)) return { kind: "photo", type: "image/gif" };
  if (/\.jpe?g$/.test(n) || t.startsWith("image/")) return { kind: "photo", type: "image/jpeg" };
  return null;
}

const toJpeg = (c: HTMLCanvasElement) => new Promise<Blob | null>((res) => c.toBlob((b) => res(b), "image/jpeg", 0.82));
const fit = (w: number, h: number, max = 640) => { const s = Math.min(1, max / Math.max(w, h)); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; };

/** A photo's small copy (640 px) and size. Null copy when the browser can't draw it (some HEIC): the full photo shows instead. */
async function photoThumb(file: File): Promise<{ thumb: Blob | null; w?: number; h?: number }> {
  try {
    const bmp = await createImageBitmap(file);
    const [w, h] = fit(bmp.width, bmp.height);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    const out = { thumb: await toJpeg(c), w: bmp.width, h: bmp.height };
    bmp.close?.();
    return out;
  } catch { return { thumb: null }; }
}

/** A video's first frame (as its small copy), size and length. Gives up quietly after a few seconds. */
function videoThumb(file: File): Promise<{ thumb: Blob | null; w?: number; h?: number; seconds?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    let settled = false;
    const finish = (r: { thumb: Blob | null; w?: number; h?: number; seconds?: number }) => { if (settled) return; settled = true; window.clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute("src"); v.load(); resolve(r); };
    const timer = window.setTimeout(() => finish({ thumb: null }), 8000);
    v.muted = true; v.playsInline = true; v.preload = "metadata";
    v.onerror = () => finish({ thumb: null });
    v.onloadedmetadata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); };
    v.onseeked = async () => {
      try {
        const [w, h] = fit(v.videoWidth || 640, v.videoHeight || 360);
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d")!.drawImage(v, 0, 0, w, h);
        finish({ thumb: await toJpeg(c), w: v.videoWidth || undefined, h: v.videoHeight || undefined, seconds: Number.isFinite(v.duration) ? Math.round(v.duration) : undefined });
      } catch { finish({ thumb: null }); }
    };
    v.src = url;
  });
}

/** Gets picked files ready: their kind, a preview to show while posting, the small copy and the shape. */
export async function preparePicked(files: File[]): Promise<{ picked: Picked[]; skipped: File[] }> {
  const picked: Picked[] = [], skipped: File[] = [];
  for (const file of files) {
    const t = typeOf(file);
    if (!t) { skipped.push(file); continue; }
    const extra = t.kind === "video" ? await videoThumb(file) : await photoThumb(file);
    const preview = extra.thumb ? URL.createObjectURL(extra.thumb) : t.kind === "photo" ? URL.createObjectURL(file) : "";
    picked.push({ key: makeId(), file, kind: t.kind, type: t.type, preview, ...extra });
  }
  return { picked, skipped };
}

/** Sends a file straight to storage on its signed link, telling how far along it is. */
export function putFile(url: string, body: Blob, type: string, onProgress?: (sent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", type);
    x.setRequestHeader("x-upsert", "false");
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded); };
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`The upload stopped (${x.status}).`)));
    x.onerror = () => reject(new Error("The upload stopped. Check the connection and try again."));
    x.send(body);
  });
}

/** Sends every picked file (asking the server for a link for each), one after another. Stops at a full space. */
export async function sendAll(picked: Picked[], getLink: (p: Picked) => Promise<UploadLink>, onProgress: (done: number, total: number) => void): Promise<{ media: NewMedia[]; error: string }> {
  const total = picked.reduce((n, p) => n + p.file.size + (p.thumb?.size || 0), 0) || 1;
  let before = 0; const media: NewMedia[] = []; let error = "";
  for (const p of picked) {
    try {
      const link = await getLink(p);
      await putFile(link.signedUrl, p.file, p.type, (sent) => onProgress(before + sent, total));
      let thumbPath: string | undefined;
      if (p.thumb && link.thumbUrl) { try { await putFile(link.thumbUrl, p.thumb, "image/jpeg"); thumbPath = link.thumbPath; } catch { /* the full photo shows instead */ } }
      media.push({ id: link.id, path: link.path, contentType: p.type, size: p.file.size + (thumbPath ? p.thumb!.size : 0), ...(thumbPath ? { thumbPath } : {}), ...(p.w && p.h ? { w: p.w, h: p.h } : {}), ...(p.seconds ? { seconds: p.seconds } : {}) });
    } catch (e: any) {
      error = e?.message || `${p.file.name} didn't upload.`;
      if (e?.status === 413 || e?.status === 403) break;
    }
    before += p.file.size + (p.thumb?.size || 0);
    onProgress(before, total);
  }
  return { media, error };
}

export const srcOf = (m: FpMedia, urls: Record<string, string>) => urls[m.thumbPath || m.path] || (m.thumbPath ? "" : urls[m.path] || "");

/** One tile: the small copy (or a dark tile), a video's play badge and length, and +N on the last one shown. */
function Tile({ m, urls, more, onOpen, label, big }: { m: FpMedia; urls: Record<string, string>; more?: number; onOpen: () => void; label: string; big?: boolean }) {
  const src = m.kind === "photo" || m.thumbPath ? srcOf(m, urls) : "";
  return <button type="button" className={`fp-tile ${big ? "is-big" : ""}`} onClick={onOpen} aria-label={label}>
    {src ? <img src={src} alt="" loading="lazy" draggable={false} /> : <span className="fp-tile-wait" aria-hidden>{m.kind === "photo" && <Loader2 size={18} className="fp-spin" />}</span>}
    {m.kind === "video" && !more && <span className="fp-play" aria-hidden><Play size={big ? 22 : 16} fill="currentColor" /></span>}
    {m.kind === "video" && !more && m.seconds ? <span className="fp-length">{lengthText(m.seconds)}</span> : null}
    {more ? <span className="fp-more">+{more}</span> : null}
  </button>;
}

/** A post's photos the way prototype 1 lays them out: one big, two side by side, one big and two, or four with +N. */
export function FpMosaic({ media, urls, onOpen, testId }: { media: FpMedia[]; urls: Record<string, string>; onOpen: (index: number) => void; testId?: string }) {
  const n = media.length;
  const label = (m: FpMedia, i: number) => `${m.kind === "video" ? "Video" : "Photo"} ${i + 1} of ${n}`;
  if (n === 1) {
    const m = media[0];
    const ratio = m.w && m.h ? Math.max(0.8, Math.min(1.78, m.w / m.h)) : m.kind === "video" ? 16 / 9 : 4 / 3;
    return <div className="fp-mosaic is-1" style={{ aspectRatio: String(ratio) }} data-testid={testId}><Tile m={m} urls={urls} onOpen={() => onOpen(0)} label={label(m, 0)} big /></div>;
  }
  if (n === 2) return <div className="fp-mosaic is-2" data-testid={testId}>{media.map((m, i) => <Tile key={m.id} m={m} urls={urls} onOpen={() => onOpen(i)} label={label(m, i)} />)}</div>;
  if (n === 3) return <div className="fp-mosaic is-3" data-testid={testId}>{media.map((m, i) => <Tile key={m.id} m={m} urls={urls} onOpen={() => onOpen(i)} label={label(m, i)} big={i === 0} />)}</div>;
  return <div className="fp-mosaic is-4" data-testid={testId}>{media.slice(0, 4).map((m, i) => <Tile key={m.id} m={m} urls={urls} onOpen={() => onOpen(i)} label={label(m, i)} more={i === 3 && n > 4 ? n - 4 : undefined} />)}</div>;
}

/** A round letter for a person, in a color that stays theirs. */
const COLORS = ["#e11d48", "#2563eb", "#16a34a", "#9333ea", "#d97706", "#0891b2", "#db2777", "#4f46e5"];
export const personColor = (name: string) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
export function FpFace({ name, size = 36, ring }: { name: string; size?: number; ring?: boolean }) {
  return <span className={`fp-face ${ring ? "is-ring" : ""}`} style={{ width: size, height: size, background: personColor(name), fontSize: Math.round(size * 0.4) }} aria-hidden>{(name || "?").trim().charAt(0).toUpperCase()}</span>;
}

/** The full-screen viewer: a photo full size, or a video that plays; swipe, arrows or the keyboard for the next. */
export function FpViewer({ media, start, urls, want, close, onDownload, caption }: {
  media: FpMedia[]; start: number; urls: Record<string, string>; want: (paths: string[]) => void; close: () => void;
  onDownload?: (m: FpMedia) => void; caption?: string;
}) {
  const [i, setI] = useState(start);
  // Slideshow (Dec 31, 2026): a photo every 4 seconds; a video plays through first. Stops at the end or on any touch.
  const [show, setShow] = useState(false);
  const m = media[i];
  useEffect(() => {
    if (!show) return;
    if (i >= media.length - 1) { const t = window.setTimeout(() => setShow(false), 4000); return () => window.clearTimeout(t); }
    if (media[i]?.kind === "video") return;
    const t = window.setTimeout(() => setI((x) => Math.min(media.length - 1, x + 1)), 4000);
    return () => window.clearTimeout(t);
  }, [show, i, media]);
  const touch = useRef<number | null>(null);
  useEffect(() => { if (m) want([m.path, ...(m.thumbPath ? [m.thumbPath] : [])]); const next = media[i + 1]; if (next && next.kind === "photo") want([next.path]); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") setI((x) => Math.min(media.length - 1, x + 1)); if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1)); };
    window.addEventListener("keydown", k);
    const release = lockPageScroll({ fixed: true }); // the shared lock (lib/scrollLock.ts)
    return () => { window.removeEventListener("keydown", k); release(); };
  }, [close, media.length]);
  if (!m) return null;
  const full = urls[m.path], small = m.thumbPath ? urls[m.thumbPath] : "";
  return createPortal(<div className="fp-viewer" role="dialog" aria-modal="true" aria-label={m.kind === "video" ? "Video" : "Photo"} data-testid="fp-viewer"
    onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
    onTouchEnd={(e) => { const x = touch.current; touch.current = null; if (x === null) return; const dx = (e.changedTouches[0]?.clientX ?? x) - x; if (dx < -50) setI((v) => Math.min(media.length - 1, v + 1)); if (dx > 50) setI((v) => Math.max(0, v - 1)); }}>
    <div className="fp-viewer-top">
      <span className="fp-viewer-count">{media.length > 1 ? `${i + 1} of ${media.length}` : ""}</span>
      {media.length > 1 && <button type="button" className="fp-round" onClick={() => setShow((v) => !v)} aria-label={show ? "Stop the slideshow" : "Play a slideshow"} aria-pressed={show} data-testid="fp-slideshow">{show ? <Pause size={18} /> : <Play size={18} />}</button>}
      {onDownload && <button type="button" className="fp-round" onClick={() => onDownload(m)} aria-label="Save to your device"><Download size={19} /></button>}
      <button type="button" className="fp-round" onClick={close} aria-label="Close" data-testid="fp-viewer-close"><X size={21} /></button>
    </div>
    <div className="fp-viewer-stage" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {m.kind === "video"
        ? (full ? <video key={m.id} src={full} poster={small || undefined} controls playsInline autoPlay className="fp-viewer-media" onEnded={() => { if (show) setI((x) => Math.min(media.length - 1, x + 1)); }} /> : <Loader2 size={30} className="fp-spin" />)
        : (full || small ? <img key={m.id} src={full || small} alt={caption || ""} className="fp-viewer-media" draggable={false} /> : <Loader2 size={30} className="fp-spin" />)}
      {i > 0 && <button type="button" className="fp-round fp-viewer-prev" onClick={() => setI(i - 1)} aria-label="Previous"><ChevronLeft size={24} /></button>}
      {i < media.length - 1 && <button type="button" className="fp-round fp-viewer-next" onClick={() => setI(i + 1)} aria-label="Next"><ChevronRight size={24} /></button>}
    </div>
    {caption ? <p className="fp-viewer-caption">{caption}</p> : null}
  </div>, document.body);
}
