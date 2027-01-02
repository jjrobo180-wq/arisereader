// News photos shown edge to edge without the plain bands some come with (shared/newsPhotoTrim.ts finds them). The
// picture is read straight from the publisher when its server allows it, otherwise through our server
// (POST /api/arise-todo/news/image); when it has bands, a copy with only the real photo is made here and shown instead.
import { useEffect, useState } from "react";
import { contentBox } from "@shared/newsPhotoTrim";
import { API_BASE } from "@/lib/queryClient";

let token: string | null | undefined;
/** The signed-in token, for pictures read through our server. */
export function setNewsTrimToken(t: string | null | undefined) { token = t; }

type Trim = string | null; // a copy with only the photo, or null: show the picture as it is
const done = new Map<string, Trim>();
const busy = new Map<string, Promise<Trim>>();
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  while (running >= 2) await new Promise<void>((go) => waiting.push(go));
  running++;
  try { return await fn(); } finally { running--; waiting.shift()?.(); }
}

function loadImage(src: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("no picture"));
    img.src = src;
  });
}

/** The photo inside the bands, made into its own picture; null when there are no bands. Throws when unreadable. */
async function cropOf(img: HTMLImageElement): Promise<Trim> {
  const W = img.naturalWidth, H = img.naturalHeight;
  if (!W || !H) return null;
  const k = Math.min(1, 240 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0, w, h);
  const box = contentBox(g.getImageData(0, 0, w, h).data, w, h); // throws on a picture the app may not read
  if (!box) return null;
  // Back to full size, a pixel inside each edge so no trace of the band is left.
  const sx = Math.ceil(box.x / k) + 1, sy = Math.ceil(box.y / k) + 1;
  const sw = Math.max(1, Math.floor(box.w / k) - 2), sh = Math.max(1, Math.floor(box.h / k) - 2);
  const out = document.createElement("canvas"); out.width = sw; out.height = sh;
  out.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  const blob = await new Promise<Blob | null>((go) => out.toBlob(go, "image/jpeg", 0.9));
  return blob ? URL.createObjectURL(blob) : null;
}

async function trim(src: string): Promise<Trim> {
  try { return await cropOf(await loadImage(src, true)); } catch { /* the publisher doesn't allow it: through our server */ }
  try {
    const r = await fetch(`${API_BASE}/api/arise-todo/news/image`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ src }),
    });
    if (!r.ok) return null;
    const local = URL.createObjectURL(await r.blob());
    try { return await cropOf(await loadImage(local, false)); } finally { URL.revokeObjectURL(local); }
  } catch { return null; }
}

export function trimNewsPhoto(src: string): Promise<Trim> {
  if (done.has(src)) return Promise.resolve(done.get(src)!);
  let job = busy.get(src);
  if (!job) {
    job = slot(() => trim(src)).then((t) => { done.set(src, t); if (done.size > 300) { const [k, v] = done.entries().next().value!; if (v) URL.revokeObjectURL(v); done.delete(k); } return t; })
      .finally(() => busy.delete(src));
    busy.set(src, job);
  }
  return job;
}

/** The picture to show for `src`, and whether it's settled (so the photo fades in once, already without bands).
 *  After 2.5 seconds the picture is shown as it is and swapped for the trimmed one if that comes later. */
export function useTrimmedPhoto(src: string): { src: string; ready: boolean } {
  const [state, setState] = useState<{ for: string; url: Trim; ready: boolean }>(() => (
    done.has(src) ? { for: src, url: done.get(src)!, ready: true } : { for: src, url: null, ready: !src }
  ));
  useEffect(() => {
    if (!src) return;
    if (done.has(src)) { setState({ for: src, url: done.get(src)!, ready: true }); return; }
    let live = true;
    setState({ for: src, url: null, ready: false });
    const late = setTimeout(() => { if (live) setState((s) => (s.for === src ? { ...s, ready: true } : s)); }, 2500);
    trimNewsPhoto(src).then((url) => { if (live) setState({ for: src, url, ready: true }); }).finally(() => clearTimeout(late));
    return () => { live = false; clearTimeout(late); };
  }, [src]);
  const mine = state.for === src;
  return { src: (mine && state.url) || src, ready: mine ? state.ready : false };
}
