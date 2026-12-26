// QR codes for Arise Design (Dec 13, 2026): a link or any text up to 213 bytes, as a grid of dark and light squares.
// Byte mode, error correction level M (still reads with about 15% of it damaged), versions 1–10, the best of the
// eight masks. Written from the QR code standard (ISO/IEC 18004); tests/design-qr.test.ts reads codes back.

type Ver = { total: number; ec: number; blocks: number[] };
// Level M: codewords in all, error-correction codewords per block, data codewords in each block.
const VERSIONS: Ver[] = [
  { total: 26, ec: 10, blocks: [16] },
  { total: 44, ec: 16, blocks: [28] },
  { total: 70, ec: 26, blocks: [44] },
  { total: 100, ec: 18, blocks: [32, 32] },
  { total: 134, ec: 24, blocks: [43, 43] },
  { total: 172, ec: 16, blocks: [27, 27, 27, 27] },
  { total: 196, ec: 18, blocks: [31, 31, 31, 31] },
  { total: 242, ec: 22, blocks: [38, 38, 39, 39] },
  { total: 292, ec: 22, blocks: [36, 36, 36, 37, 37] },
  { total: 346, ec: 26, blocks: [43, 43, 43, 43, 44] },
];
const ALIGN: number[][] = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const QR_MAX_BYTES = 213;

const gfMul = (x: number, y: number) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
function rsDivisor(deg: number): number[] {
  const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
  for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = gfMul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = gfMul(root, 2); }
  return r;
}
function rsRemainder(data: number[], div: number[]): number[] {
  const r = new Array(div.length).fill(0);
  for (const b of data) { const f = b ^ (r.shift() as number); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
  return r;
}
const utf8 = (s: string) => Array.from(new TextEncoder().encode(s));

/** The squares of a QR code for `text` (true = dark), without the quiet border; null when it's too long. */
export function qrMatrix(text: string): boolean[][] | null {
  const bytes = utf8(text);
  const vi = VERSIONS.findIndex((v, i) => (4 + (i + 1 >= 10 ? 16 : 8) + bytes.length * 8 + 7) >> 3 <= v.blocks.reduce((a, b) => a + b, 0));
  if (vi < 0 || !text) return null;
  const ver = vi + 1, V = VERSIONS[vi], cap = V.blocks.reduce((a, b) => a + b, 0), size = ver * 4 + 17;

  // The data: mode, length, bytes, end mark, padding.
  const bits: number[] = [];
  const put = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, ver >= 10 ? 16 : 8); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < cap * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

  // Split into blocks, add error correction, interleave.
  const div = rsDivisor(V.ec); let k = 0;
  const blocks = V.blocks.map((n) => { const d = data.slice(k, k + n); k += n; return { d, e: rsRemainder(d, div) }; });
  const words: number[] = [];
  for (let i = 0; i < Math.max(...V.blocks); i++) for (const b of blocks) if (i < b.d.length) words.push(b.d[i]);
  for (let i = 0; i < V.ec; i++) for (const b of blocks) words.push(b.e[i]);

  const m: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x: number, y: number, dark: boolean) => { m[y][x] = dark; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const al = ALIGN[vi], last = al.length - 1;
  al.forEach((ax, i) => al.forEach((ay, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  const format = (mask: number) => {
    const d = (0 << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = (i: number) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  if (ver >= 7) {
    let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (ver << 12) | r;
    for (let i = 0; i < 18; i++) { const dark = ((b >>> i) & 1) === 1, a = size - 11 + (i % 3), c = Math.floor(i / 3); set(a, c, dark); set(c, a, dark); }
  }
  // The data, zigzagging up and down two columns at a time from the bottom right.
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!fn[y][x] && i < words.length * 8) { m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
  const MASKS = [(x: number, y: number) => (x + y) % 2 === 0, (_x: number, y: number) => y % 2 === 0, (x: number) => x % 3 === 0, (x: number, y: number) => (x + y) % 3 === 0,
    (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
  const masked = (k: number) => { const out = m.map((r) => r.slice()); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[k](x, y)) out[y][x] = !out[y][x]; return out; };
  let best: boolean[][] | null = null, bestScore = Infinity, bestMask = 0;
  for (let k = 0; k < 8; k++) {
    format(k); const g = masked(k); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (fn[y][x]) g[y][x] = m[y][x];
    const s = penalty(g); if (s < bestScore) { bestScore = s; best = g; bestMask = k; }
  }
  format(bestMask);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (fn[y][x]) best![y][x] = m[y][x];
  return best;
}

function penalty(g: boolean[][]): number {
  const n = g.length; let s = 0, dark = 0;
  const lines = [...g, ...g.map((_, x) => g.map((r) => r[x]))];
  for (const l of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) { if (i < n && l[i] === l[i - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
    const str = l.map((b) => (b ? "1" : "0")).join("");
    s += 40 * ((str.match(/(?=10111010000)/g)?.length || 0) + (str.match(/(?=00001011101)/g)?.length || 0));
  }
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = g[y][x]; if (c === g[y][x + 1] && c === g[y + 1][x] && c === g[y + 1][x + 1]) s += 3; }
  for (const r of g) for (const b of r) if (b) dark++;
  return s + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

/** The dark squares as one SVG path (each square 1 unit, `pad` units of quiet border around). */
export function qrPath(mat: boolean[][], pad = 0): string {
  let d = "";
  mat.forEach((r, y) => r.forEach((b, x) => { if (b) d += `M${x + pad} ${y + pad}h1v1h-1z`; }));
  return d;
}
