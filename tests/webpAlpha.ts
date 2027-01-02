// Reads the see-through (alpha) value of a WebP picture's pixels with no package and no Python: the CI runner has
// no Pillow. Handles lossy pictures with an ALPH chunk (what the setup pictures are) and lossless VP8L pictures, by
// the WebP lossless format (https://developers.google.com/speed/webp/docs/webp_lossless_bitstream_specification).
import { readFileSync } from "node:fs";

class Bits {
  private pos = 0; // bit position
  constructor(private b: Uint8Array) {}
  read(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++, this.pos++) {
      const byte = this.b[this.pos >> 3];
      if (byte === undefined) throw new Error("WebP: ran out of data");
      v |= ((byte >> (this.pos & 7)) & 1) << i;
    }
    return v >>> 0;
  }
}

// A canonical prefix code, read one bit at a time (first bit read = highest bit of the code).
type Code = { single: number | null; counts: number[]; symbols: number[] };
function buildCode(lengths: number[]): Code {
  const used = lengths.map((l, s) => [l, s]).filter(([l]) => l > 0);
  if (used.length === 0) return { single: 0, counts: [], symbols: [] };
  if (used.length === 1) return { single: used[0][1], counts: [], symbols: [] };
  const counts = new Array(16).fill(0);
  for (const [l] of used) counts[l]++;
  const symbols = used.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, s]) => s);
  return { single: null, counts, symbols };
}
function readSymbol(c: Code, br: Bits): number {
  if (c.single !== null) return c.single;
  let code = 0, first = 0, index = 0;
  for (let len = 1; len < 16; len++) {
    code |= br.read(1);
    const count = c.counts[len];
    if (code - first < count) return c.symbols[index + code - first];
    index += count; first = (first + count) << 1; code <<= 1;
  }
  throw new Error("WebP: bad prefix code");
}

const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
function readCode(br: Bits, size: number): Code {
  const lengths = new Array(size).fill(0);
  if (br.read(1)) { // simple code: one or two symbols
    const two = br.read(1);
    lengths[br.read(br.read(1) ? 8 : 1)] = 1;
    if (two) lengths[br.read(8)] = 1;
    return buildCode(lengths);
  }
  const clLengths = new Array(19).fill(0);
  const n = 4 + br.read(4);
  for (let i = 0; i < n; i++) clLengths[ORDER[i]] = br.read(3);
  const cl = buildCode(clLengths);
  let max = size;
  if (br.read(1)) max = 2 + br.read(2 + 2 * br.read(3));
  let prev = 8;
  for (let s = 0; s < size;) {
    if (max-- === 0) break;
    const l = readSymbol(cl, br);
    if (l < 16) { lengths[s++] = l; if (l) prev = l; continue; }
    const [extra, offset, value] = l === 16 ? [2, 3, prev] : l === 17 ? [3, 3, 0] : [7, 11, 0];
    for (let r = br.read(extra) + offset; r > 0 && s < size; r--) lengths[s++] = value;
  }
  return buildCode(lengths);
}

// The 120 short distances, as (x, y) pairs from the spec's table.
const PLANE = [
  0, 1, 1, 0, 1, 1, -1, 1, 0, 2, 2, 0, 1, 2, -1, 2, 2, 1, -2, 1, 2, 2, -2, 2, 0, 3, 3, 0, 1, 3, -1, 3, 3, 1, -3, 1, 2,
  3, -2, 3, 3, 2, -3, 2, 0, 4, 4, 0, 1, 4, -1, 4, 4, 1, -4, 1, 3, 3, -3, 3, 2, 4, -2, 4, 4, 2, -4, 2, 0, 5, 3, 4, -3,
  4, 4, 3, -4, 3, 5, 0, 1, 5, -1, 5, 5, 1, -5, 1, 2, 5, -2, 5, 5, 2, -5, 2, 4, 4, -4, 4, 3, 5, -3, 5, 5, 3, -5, 3, 0,
  6, 6, 0, 1, 6, -1, 6, 6, 1, -6, 1, 2, 6, -2, 6, 6, 2, -6, 2, 4, 5, -4, 5, 5, 4, -5, 4, 3, 6, -3, 6, 6, 3, -6, 3, 0,
  7, 7, 0, 1, 7, -1, 7, 5, 5, -5, 5, 7, 1, -7, 1, 4, 6, -4, 6, 6, 4, -6, 4, 2, 7, -2, 7, 7, 2, -7, 2, 3, 7, -3, 7, 7,
  3, -7, 3, 5, 6, -5, 6, 6, 5, -6, 5, 8, 0, 4, 7, -4, 7, 7, 4, -7, 4, 8, 1, 8, 2, 6, 6, -6, 6, 8, 3, 5, 7, -5, 7, 7,
  5, -7, 5, 8, 4, 6, 7, -6, 7, 7, 6, -7, 6, 8, 5, 7, 7, -7, 7, 8, 6, 8, 7];
const prefixValue = (p: number, br: Bits) => {
  if (p < 4) return p + 1;
  const extra = (p - 2) >> 1;
  return ((2 + (p & 1)) << extra) + br.read(extra) + 1;
};
const sub = (size: number, bits: number) => (size + (1 << bits) - 1) >> bits;

function decodeImage(br: Bits, w: number, h: number, top: boolean): Uint32Array {
  const cacheBits = br.read(1) ? br.read(4) : 0;
  let metaBits = 0, meta: Uint32Array | null = null, groups = 1;
  if (top && br.read(1)) {
    metaBits = br.read(3) + 2;
    meta = decodeImage(br, sub(w, metaBits), sub(h, metaBits), false);
    for (const p of meta) groups = Math.max(groups, ((p >> 8) & 0xffff) + 1);
  }
  const cacheSize = cacheBits ? 1 << cacheBits : 0;
  const codes: Code[][] = [];
  for (let g = 0; g < groups; g++) codes.push([256 + 24 + cacheSize, 256, 256, 256, 40].map((n) => readCode(br, n)));
  const cache = new Uint32Array(cacheSize);
  const out = new Uint32Array(w * h);
  let cached = 0;
  const fill = (to: number) => { for (; cached < to; cached++) cache[Math.imul(out[cached], 0x1e35a7bd) >>> (32 - cacheBits)] = out[cached]; };
  for (let pos = 0; pos < w * h;) {
    const x = pos % w, y = (pos / w) | 0;
    const c = codes[meta ? (meta[(y >> metaBits) * sub(w, metaBits) + (x >> metaBits)] >> 8) & 0xffff : 0];
    const g = readSymbol(c[0], br);
    if (g < 256) {
      const r = readSymbol(c[1], br), b = readSymbol(c[2], br), a = readSymbol(c[3], br);
      out[pos++] = ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
    } else if (g < 280) {
      const len = prefixValue(g - 256, br);
      const d = prefixValue(readSymbol(c[4], br), br);
      let dist = d - 120;
      if (d <= 120) dist = Math.max(1, PLANE[2 * d - 2] + PLANE[2 * d - 1] * w);
      for (let k = 0; k < len && pos < w * h; k++, pos++) out[pos] = out[pos - dist];
    } else {
      fill(pos);
      out[pos++] = cache[g - 280];
    }
    if (cacheBits) fill(pos);
  }
  return out;
}

const ch = (p: number, s: number) => (p >>> s) & 0xff;
const avg = (a: number, b: number) => ((((a ^ b) & 0xfefefefe) >>> 1) + (a & b)) >>> 0;
const perChannel = (f: (s: number) => number) => ((f(24) << 24) | (f(16) << 16) | (f(8) << 8) | f(0)) >>> 0;
const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
function predict(mode: number, L: number, T: number, TR: number, TL: number): number {
  switch (mode) {
    case 0: return 0xff000000;
    case 1: return L;
    case 2: return T;
    case 3: return TR;
    case 4: return TL;
    case 5: return avg(avg(L, TR), T);
    case 6: return avg(L, TL);
    case 7: return avg(L, T);
    case 8: return avg(TL, T);
    case 9: return avg(T, TR);
    case 10: return avg(avg(L, TL), avg(T, TR));
    case 11: {
      let pL = 0, pT = 0;
      for (const s of [24, 16, 8, 0]) { const p = ch(L, s) + ch(T, s) - ch(TL, s); pL += Math.abs(p - ch(L, s)); pT += Math.abs(p - ch(T, s)); }
      return pL < pT ? L : T;
    }
    case 12: return perChannel((s) => clamp(ch(L, s) + ch(T, s) - ch(TL, s)));
    case 13: { const a = avg(L, T); return perChannel((s) => clamp(ch(a, s) + Math.trunc((ch(a, s) - ch(TL, s)) / 2))); }
    default: return 0xff000000;
  }
}
const add = (a: number, b: number) => perChannel((s) => (ch(a, s) + ch(b, s)) & 0xff);
const int8 = (v: number) => (v << 24) >> 24;
const delta = (t: number, c: number) => (int8(t) * int8(c)) >> 5;

/** Decodes a VP8L stream with no header (as in an ALPH chunk) to ARGB pixels. */
function decodeLossless(data: Uint8Array, width: number, height: number): Uint32Array {
  const br = new Bits(data);
  type T = { type: number; w: number; bits: number; img: Uint32Array };
  const transforms: T[] = [];
  let w = width;
  while (br.read(1)) {
    const type = br.read(2);
    if (type === 0 || type === 1) {
      const bits = br.read(3) + 2;
      transforms.push({ type, w, bits, img: decodeImage(br, sub(w, bits), sub(height, bits), false) });
    } else if (type === 2) transforms.push({ type, w, bits: 0, img: new Uint32Array() });
    else {
      const n = br.read(8) + 1;
      const bits = n > 16 ? 0 : n > 4 ? 1 : n > 2 ? 2 : 3;
      const pal = decodeImage(br, n, 1, false);
      for (let i = 1; i < n; i++) pal[i] = add(pal[i], pal[i - 1]);
      transforms.push({ type, w, bits, img: pal });
      w = sub(w, bits);
    }
  }
  let px = decodeImage(br, w, height, true);
  for (const t of transforms.reverse()) {
    if (t.type === 0) {
      const bw = sub(t.w, t.bits);
      for (let y = 0; y < height; y++) for (let x = 0; x < t.w; x++) {
        const i = y * t.w + x;
        const mode = y === 0 ? (x === 0 ? 0 : 1) : x === 0 ? 2 : (t.img[(y >> t.bits) * bw + (x >> t.bits)] >> 8) & 0xf;
        px[i] = add(px[i], predict(mode, px[i - 1], px[i - t.w], px[i - t.w + 1], px[i - t.w - 1]));
      }
    } else if (t.type === 1) {
      const bw = sub(t.w, t.bits);
      for (let y = 0; y < height; y++) for (let x = 0; x < t.w; x++) {
        const i = y * t.w + x, e = t.img[(y >> t.bits) * bw + (x >> t.bits)], p = px[i];
        const g = ch(p, 8), r = (ch(p, 16) + delta(ch(e, 0), g)) & 0xff;
        const b = (ch(p, 0) + delta(ch(e, 8), g) + delta(ch(e, 16), r)) & 0xff;
        px[i] = ((p & 0xff00ff00) | (r << 16) | b) >>> 0;
      }
    } else if (t.type === 2) {
      for (let i = 0; i < px.length; i++) { const p = px[i], g = ch(p, 8); px[i] = ((p & 0xff00ff00) | (((ch(p, 16) + g) & 0xff) << 16) | ((ch(p, 0) + g) & 0xff)) >>> 0; }
    } else {
      const packedW = sub(t.w, t.bits), out = new Uint32Array(t.w * height);
      const per = 1 << t.bits, bpp = 8 >> t.bits, mask = (1 << bpp) - 1;
      for (let y = 0; y < height; y++) for (let x = 0; x < t.w; x++) {
        const idx = (ch(px[y * packedW + (x >> t.bits)], 8) >> (bpp * (x & (per - 1)))) & mask;
        out[y * t.w + x] = idx < t.img.length ? t.img[idx] : 0;
      }
      px = out;
    }
  }
  return px;
}

/** The picture's size and, if it has one, its alpha plane (0 = see-through, 255 = solid). */
export function webpAlpha(file: string): { width: number; height: number; alpha: Uint8Array | null } {
  const b = readFileSync(file);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") throw new Error(`${file} is not a WebP`);
  let width = 0, height = 0, hasAlpha = false, alph: Buffer | null = null;
  for (let o = 12; o + 8 <= b.length;) {
    const id = b.toString("ascii", o, o + 4), n = b.readUInt32LE(o + 4), d = b.subarray(o + 8, o + 8 + n);
    if (id === "VP8X") { hasAlpha = !!(d[0] & 0x10); width = d.readUIntLE(4, 3) + 1; height = d.readUIntLE(7, 3) + 1; }
    if (id === "ALPH") alph = d;
    if (id === "VP8L") {
      const bits = d.readUInt32LE(1);
      width = (bits & 0x3fff) + 1; height = ((bits >>> 14) & 0x3fff) + 1;
      if (!((bits >>> 28) & 1)) return { width, height, alpha: null };
      const px = decodeLossless(d.subarray(5), width, height);
      return { width, height, alpha: Uint8Array.from(px, (p) => p >>> 24) };
    }
    if (id === "VP8 " && !width) { width = d.readUInt16LE(6) & 0x3fff; height = d.readUInt16LE(8) & 0x3fff; }
    o += 8 + n + (n & 1);
  }
  if (!hasAlpha || !alph) return { width, height, alpha: null };
  const method = alph[0] & 3, filter = (alph[0] >> 2) & 3;
  const a = method === 0 ? Uint8Array.from(alph.subarray(1, 1 + width * height))
    : Uint8Array.from(decodeLossless(alph.subarray(1), width, height), (p) => ch(p, 8));
  // Undo the filter (none, horizontal, vertical or gradient).
  if (filter) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!x && !y) continue;
    const i = y * width + x, L = x ? a[i - 1] : a[i - width], T = y ? a[i - width] : a[i - 1], TL = x && y ? a[i - width - 1] : L;
    const pred = filter === 1 ? (x ? L : T) : filter === 2 ? (y ? T : L) : x && y ? clamp(L + T - TL) : x ? L : T;
    a[i] = (a[i] + pred) & 0xff;
  }
  return { width, height, alpha: a };
}
