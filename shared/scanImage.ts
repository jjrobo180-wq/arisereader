// Arise Scan (Dec 20, 2026): the picture work behind a scanner app, in plain TypeScript so it runs on any phone with no
// downloads and can be tested: finding the page's four corners in a photo, flattening it to a straight rectangle
// (a perspective warp), and the looks a scan can have (clean colour, grey, black and white, or the photo as it was).
// Pictures are RGBA bytes, like a canvas's ImageData.

export type Pt = [number, number];
export type Img = { data: Uint8ClampedArray; width: number; height: number };
export type ScanLook = "auto" | "gray" | "bw" | "photo";

const lum = (d: Uint8ClampedArray, i: number) => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;

/** The picture as grey levels, shrunk so its long side is at most `max` (for finding the page quickly). */
export function grayscaleSmall(img: Img, max = 360): { g: Float32Array; w: number; h: number; scale: number } {
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(img.width - 1, Math.floor(x / scale)), sy = Math.min(img.height - 1, Math.floor(y / scale));
    g[y * w + x] = lum(img.data, (sy * img.width + sx) * 4);
  }
  return { g, w, h, scale };
}

function blur3(g: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(g.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { t += g[yy * w + xx]; n++; } }
    out[y * w + x] = t / n;
  }
  return out;
}

/** Otsu's method: the grey level that best splits light from dark. */
export function otsu(g: Float32Array): number {
  const hist = new Array(256).fill(0);
  for (const v of g) hist[Math.max(0, Math.min(255, Math.round(v)))]++;
  const total = g.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, at = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]; if (!wB) continue; const wF = total - wB; if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF, between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; at = t; }
  }
  return at;
}

const area = (q: Pt[]) => Math.abs(q.reduce((t, p, i) => { const n = q[(i + 1) % q.length]; return t + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
/** Whether four corners (in order around) make a convex shape. */
export function convex(q: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(z) < 1e-9) continue;
    if (sign && Math.sign(z) !== sign) return false;
    sign = Math.sign(z);
  }
  return true;
}

/** The page's corners in the picture (top-left, top-right, bottom-right, bottom-left), found as the biggest light
 *  shape that isn't the background; or a frame a little inside the edges when no page stands out. */
export function findPageCorners(img: Img): { corners: Pt[]; found: boolean } {
  const { g: raw, w, h, scale } = grayscaleSmall(img);
  const g = blur3(raw, w, h);
  const t = otsu(g);
  const bright = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) bright[i] = g[i] > t ? 1 : 0;
  // Light shapes, joined (4-neighbour flood fill); the biggest one that doesn't cover nearly everything is the page.
  const label = new Int32Array(w * h).fill(-1);
  let best: { pts: number[]; size: number } | null = null;
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!bright[s] || label[s] >= 0) continue;
    const pts: number[] = []; label[s] = s; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!; pts.push(i);
      const x = i % w, y = (i - x) / w;
      const near = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const n of near) if (n >= 0 && bright[n] && label[n] < 0) { label[n] = s; stack.push(n); }
    }
    if (pts.length < w * h * 0.95 && (!best || pts.length > best.size)) best = { pts, size: pts.length };
  }
  const frame = (): Pt[] => { const m = 0.06; return [[img.width * m, img.height * m], [img.width * (1 - m), img.height * m], [img.width * (1 - m), img.height * (1 - m)], [img.width * m, img.height * (1 - m)]]; };
  if (!best || best.size < w * h * 0.12) return { corners: frame(), found: false };
  let tl = Infinity, br = -Infinity, tr = -Infinity, bl = Infinity; let TL = 0, BR = 0, TR = 0, BL = 0;
  for (const i of best.pts) {
    const x = i % w, y = (i - x) / w;
    if (x + y < tl) { tl = x + y; TL = i; } if (x + y > br) { br = x + y; BR = i; }
    if (x - y > tr) { tr = x - y; TR = i; } if (x - y < bl) { bl = x - y; BL = i; }
  }
  const at = (i: number): Pt => { const x = i % w, y = (i - x) / w; return [Math.min(img.width, (x + 0.5) / scale), Math.min(img.height, (y + 0.5) / scale)]; };
  const corners = [at(TL), at(TR), at(BR), at(BL)];
  if (!convex(corners) || area(corners) < img.width * img.height * 0.12) return { corners: frame(), found: false };
  return { corners, found: true };
}

/** The 3×3 matrix that takes points of `from` to `to` (four pairs each). */
export function homography(from: Pt[], to: Pt[]): number[] {
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  // Gaussian elimination with partial pivoting.
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    const d = A[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / d; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  const h = b.map((v, i) => v / (A[i][i] || 1e-12));
  return [...h, 1];
}
export const applyH = (H: number[], x: number, y: number): Pt => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** How big the flattened page should be: its edges' lengths, at most `max` on the long side. */
export function flatSize(c: Pt[], max = 2200): { width: number; height: number } {
  const w = Math.max(dist(c[0], c[1]), dist(c[3], c[2])), h = Math.max(dist(c[0], c[3]), dist(c[1], c[2]));
  const s = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) };
}

/** The page cut out of the photo and made a straight rectangle. */
export function flatten(img: Img, corners: Pt[], out = flatSize(corners)): Img {
  const { width: W, height: H } = out;
  const Hm = homography([[0, 0], [W, 0], [W, H], [0, H]], corners);
  const data = new Uint8ClampedArray(W * H * 4);
  const src = img.data, sw = img.width, sh = img.height;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [sx, sy] = applyH(Hm, x + 0.5, y + 0.5);
      const fx = Math.min(sw - 1.001, Math.max(0, sx - 0.5)), fy = Math.min(sh - 1.001, Math.max(0, sy - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) data[o + k] = (src[i00 + k] * (1 - ax) + src[i10 + k] * ax) * (1 - ay) + (src[i01 + k] * (1 - ax) + src[i11 + k] * ax) * ay;
      data[o + 3] = 255;
    }
  }
  return { data, width: W, height: H };
}

/** The paper's brightness across the page (a coarse, smooth map), so shadows and uneven light can be taken out. */
function paperLight(img: Img): (x: number, y: number) => number {
  const cells = 24, cw = img.width / cells, ch = img.height / cells;
  const grid = new Float32Array(cells * cells);
  for (let gy = 0; gy < cells; gy++) for (let gx = 0; gx < cells; gx++) {
    // The paper is the light part of each cell: take a bright level (the 85th percentile) so text doesn't darken it.
    const vals: number[] = [];
    const x0 = Math.floor(gx * cw), x1 = Math.min(img.width, Math.floor((gx + 1) * cw)), y0 = Math.floor(gy * ch), y1 = Math.min(img.height, Math.floor((gy + 1) * ch));
    const step = Math.max(1, Math.floor((x1 - x0) / 12));
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) vals.push(lum(img.data, (y * img.width + x) * 4));
    vals.sort((a, b) => a - b);
    grid[gy * cells + gx] = vals.length ? vals[Math.floor(vals.length * 0.85)] : 255;
  }
  // Smooth it so one dark cell (a photo on the page) doesn't make a patch.
  const sm = new Float32Array(grid.length);
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) { let t = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < cells && yy < cells) { t += Math.max(grid[yy * cells + xx], 60); n++; } } sm[y * cells + x] = t / n; }
  return (x, y) => {
    const fx = Math.min(cells - 1.001, Math.max(0, x / cw - 0.5)), fy = Math.min(cells - 1.001, Math.max(0, y / ch - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0, c = cells;
    return (sm[y0 * c + x0] * (1 - ax) + sm[y0 * c + x0 + 1] * ax) * (1 - ay) + (sm[(y0 + 1) * c + x0] * (1 - ax) + sm[(y0 + 1) * c + x0 + 1] * ax) * ay;
  };
}

/** A scan's look: "auto" whitens the paper and deepens the ink, keeping colour; "gray" the same in grey; "bw" crisp
 *  black on white for text; "photo" the picture as it was. `bright` from -1 to 1 lightens or darkens. */
export function applyLook(img: Img, look: ScanLook, bright = 0): Img {
  if (look === "photo" && !bright) return img;
  const out = new Uint8ClampedArray(img.data.length);
  const light = look === "photo" ? null : paperLight(img);
  const d = img.data, W = img.width;
  const gain = 1 + bright * 0.35;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (!light) { for (let k = 0; k < 3; k++) out[i + k] = d[i + k] * gain; out[i + 3] = 255; continue; }
    const bg = light(x, y);
    const f = (245 / Math.max(40, bg)) * gain;
    if (look === "auto") {
      for (let k = 0; k < 3; k++) { let v = d[i + k] * f; v = v > 235 ? 255 : v < 40 ? v * 0.7 : v; out[i + k] = (v - 128) * 1.12 + 128; }
    } else {
      const g = lum(d, i) * f;
      const v = look === "bw" ? (g < 165 ? 0 : 255) : g > 238 ? 255 : (g - 128) * 1.15 + 128;
      out[i] = out[i + 1] = out[i + 2] = v;
    }
    out[i + 3] = 255;
  }
  return { data: out, width: img.width, height: img.height };
}

/** A picture turned a quarter at a time (90, 180 or 270 degrees clockwise). */
export function turn(img: Img, deg: number): Img {
  const q = ((Math.round(deg / 90) % 4) + 4) % 4;
  if (!q) return img;
  const { width: w, height: h, data: d } = img;
  const W = q % 2 ? h : w, H = q % 2 ? w : h;
  const out = new Uint8ClampedArray(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [nx, ny] = q === 1 ? [h - 1 - y, x] : q === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x];
    const s = (y * w + x) * 4, o = (ny * W + nx) * 4;
    out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3];
  }
  return { data: out, width: W, height: H };
}
