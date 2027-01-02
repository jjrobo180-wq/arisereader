// The strip behind the iPhone's clock, in Todo Super App (todo-app.css: html.todo-edge body::after). It used to take the
// page's background as the hubs worked it out, so a plugin, a header, a band or a full-screen page of another color
// showed two tones at the top (the owner, Dec 26, 2026: "I am SO SICK OF SEEING TWO TONES … the color of the page /
// plugin goes all the way to the top of the phone … FIX IT FOR GOOD"). Now the strip copies what is right below it,
// on every screen, in every look, day and night: whatever is drawn just under the clock, across the whole width.
//
// What counts as "the page" under the strip, going down from the top of what's drawn there:
//   - anything pinned to the screen (a header, a full-screen plugin, a sheet's dimmed backdrop, a side panel) that
//     reaches the top and is wide or tall;
//   - a page-sized part (the hub, a plugin's page);
//   - anything that starts at the very top of the page (Spotlight's dark band, a header that scrolls away).
// Cards and rows that scroll up under the clock don't count: the strip keeps the page's color over them, as it always
// has, so nothing scrolls under the time. See-through layers are mixed with what's below them, every layer of a
// background is worked out at that very spot (linear, radial and conic gradients, as CSS draws them), and so are the
// ::before and ::after layers laid over a page. A photo, video or drawing (a game's canvas) that fills the top leaves
// the strip see-through, so it shows itself. The clock's text turns white on dark.
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import { screenRect, zoomReportsLocal, type ScreenRect } from "@/lib/zoomRect";

type RGBA = [number, number, number, number];
/** A spot the strip leaves see-through (a photo, video or drawing there shows itself), with that spot's color when
 *  it can be read (for the clock's text). */
type Clear = { clear: RGBA | null };
/** What a point under the strip shows: a color, or see-through. */
type Paint = RGBA | Clear;
const isClear = (p: Paint): p is Clear => !Array.isArray(p);

const clamp = (v: number) => Math.max(0, Math.min(255, v));
const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

const NAMED: Record<string, RGBA> = { white: [255, 255, 255, 1], black: [0, 0, 0, 1], red: [255, 0, 0, 1], green: [0, 128, 0, 1], blue: [0, 0, 255, 1], gray: [128, 128, 128, 1], grey: [128, 128, 128, 1], silver: [192, 192, 192, 1], yellow: [255, 255, 0, 1], orange: [255, 165, 0, 1], purple: [128, 0, 128, 1], pink: [255, 192, 203, 1], navy: [0, 0, 128, 1] };

/** A computed CSS color (rgb, rgba, hsl, color(srgb …), lab, lch, oklch, oklab, hex) as 0-255 channels and 0-1 alpha. */
export function parseColor(raw: string): RGBA | null {
  const s = (raw || "").trim().toLowerCase();
  if (!s || s === "transparent" || s === "none") return [0, 0, 0, 0];
  if (NAMED[s]) return [...NAMED[s]] as RGBA;
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    const h = m[1].length <= 4 ? m[1].split("").map((c) => c + c).join("") : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  const num = (v: string, scale: number) => (v.endsWith("%") ? (parseFloat(v) / 100) * scale : parseFloat(v));
  m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const c: RGBA = [num(p[0], 255), num(p[1], 255), num(p[2], 255), p[3] !== undefined ? num(p[3], 1) : 1];
    return c.some((v) => Number.isNaN(v)) ? null : c;
  }
  m = /^color\(\s*(srgb|srgb-linear|display-p3)\s+([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[2].split(/[\s/]+/).filter(Boolean).map((v) => num(v, 1));
    if (p.length < 3 || p.some((v) => Number.isNaN(v))) return null;
    const f = m[1] === "srgb-linear" ? gamma : (v: number) => v;
    return [clamp(f(p[0]) * 255), clamp(f(p[1]) * 255), clamp(f(p[2]) * 255), p[3] ?? 1];
  }
  m = /^hsla?\(([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const hue = p[0].endsWith("turn") ? parseFloat(p[0]) * 360 : p[0].endsWith("rad") && !p[0].endsWith("grad") ? (parseFloat(p[0]) * 180) / Math.PI : parseFloat(p[0]);
    const sat = parseFloat(p[1]) / 100, light = parseFloat(p[2]) / 100, alpha = p[3] !== undefined ? num(p[3], 1) : 1;
    const k = (n: number) => (n + hue / 30) % 12, amp = sat * Math.min(light, 1 - light);
    const f = (n: number) => (light - amp * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255;
    const c: RGBA = [clamp(f(0)), clamp(f(8)), clamp(f(4)), alpha];
    return c.some((v) => Number.isNaN(v)) ? null : c;
  }
  m = /^(lab|lch)\(([^)]*)\)$/.exec(s);
  if (m) {
    // CIE Lab (D50), as browsers write lab() and lch(), to sRGB.
    const p = m[2].split(/[\s/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const L = parseFloat(p[0]);
    let a: number, b: number;
    if (m[1] === "lch") { const C = parseFloat(p[1]), h = (parseFloat(p[2]) * Math.PI) / 180; a = C * Math.cos(h); b = C * Math.sin(h); }
    else { a = parseFloat(p[1]); b = parseFloat(p[2]); }
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, e = 216 / 24389, k = 24389 / 27;
    const xr = fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k, yr = L > k * e ? fy ** 3 : L / k, zr = fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k;
    const X = xr * 0.96429, Y = yr, Z = zr * 0.8251;
    // D50 to D65 (Bradford), then to linear sRGB.
    const X6 = 0.9554734527 * X - 0.0230985369 * Y + 0.0632593087 * Z, Y6 = -0.028369707 * X + 1.009995458 * Y + 0.021041399 * Z, Z6 = 0.0123140017 * X - 0.0205076964 * Y + 1.3303659366 * Z;
    const lin = [3.2409699419 * X6 - 1.5373831776 * Y6 - 0.4986107603 * Z6, -0.9692436363 * X6 + 1.8759675015 * Y6 + 0.0415550574 * Z6, 0.0556300797 * X6 - 0.2039769589 * Y6 + 1.0569715142 * Z6];
    const out = lin.map((v) => clamp(gamma(Math.max(0, v)) * 255));
    const alpha = p[3] !== undefined ? num(p[3], 1) : 1;
    return out.some((v) => Number.isNaN(v)) ? null : [out[0], out[1], out[2], alpha];
  }
  m = /^ok(lch|lab)\(([^)]*)\)$/.exec(s);
  if (m) {
    const p = m[2].split(/[\s/]+/).filter(Boolean);
    if (p.length < 3) return null;
    const L = num(p[0], 1);
    let a: number, b: number;
    if (m[1] === "lch") { const C = num(p[1], 0.4), h = (parseFloat(p[2]) * Math.PI) / 180; a = C * Math.cos(h); b = C * Math.sin(h); }
    else { a = num(p[1], 0.4); b = num(p[2], 0.4); }
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, ss = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * ss, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * ss, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * ss];
    const out = rgb.map((v) => clamp(gamma(Math.max(0, v)) * 255));
    const alpha = p[3] !== undefined ? num(p[3], 1) : 1;
    return out.some((v) => Number.isNaN(v)) ? null : [out[0], out[1], out[2], alpha];
  }
  return null;
}

/** `top` laid over `under`. */
export function over(top: RGBA, under: RGBA): RGBA {
  const a = top[3] + under[3] * (1 - top[3]);
  if (a <= 0) return [0, 0, 0, 0];
  return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a) as RGBA;
}

export const toHex = (c: RGBA) => "#" + c.slice(0, 3).map((v) => Math.round(clamp(v)).toString(16).padStart(2, "0")).join("");
/** True for a color dark enough for white clock text. */
export const isDark = (c: RGBA) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 140;

/** Splits a CSS list at its top-level commas (not the ones inside rgb(…)). */
function topLevel(list: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) { out.push(list.slice(from, i).trim()); from = i + 1; }
  }
  out.push(list.slice(from).trim());
  return out;
}

const COLOR = new RegExp(String.raw`^(rgba?\([^)]*\)|hsla?\([^)]*\)|color\([^)]*\)|(?:ok)?(?:lch|lab)\([^)]*\)|#[0-9a-f]{3,8}\b|transparent\b|(?:${Object.keys(NAMED).join("|")})\b)`, "i");

/** A stop's place: a fraction of the gradient line `full` px long (or of a turn, for angles). NaN when not set. */
function place(v: string, full: number): number {
  const n = parseFloat(v);
  if (Number.isNaN(n)) return NaN;
  if (v.endsWith("%")) return n / 100;
  if (v.endsWith("px")) return full > 0 ? n / full : NaN;
  if (v.endsWith("deg")) return n / 360;
  if (v.endsWith("turn")) return n;
  if (v.endsWith("grad")) return n / 400;
  if (v.endsWith("rad")) return n / (2 * Math.PI);
  return n === 0 ? 0 : NaN;
}

/** `a` and `b` mixed `f` of the way, the way gradients mix (see-through colors fade without going grey). */
function mix(a: RGBA, b: RGBA, f: number): RGBA {
  const al = a[3] * (1 - f) + b[3] * f;
  if (al <= 0) return [0, 0, 0, 0];
  return [0, 1, 2].map((i) => (a[i] * a[3] * (1 - f) + b[i] * b[3] * f) / al).concat(al) as RGBA;
}

/** Where a gradient's centre is: "at 10% -10%", "at left top", "at center". */
function centre(tokens: string[], w: number, h: number): [number, number] {
  let x: number | null = null, y: number | null = null;
  const rest: string[] = [];
  for (const t of tokens) {
    if (t === "left") x = 0; else if (t === "right") x = w; else if (t === "top") y = 0; else if (t === "bottom") y = h; else rest.push(t);
  }
  for (const t of rest) {
    const v = (full: number) => (t === "center" ? full / 2 : t.endsWith("%") ? (parseFloat(t) / 100) * full : parseFloat(t));
    if (x === null) x = v(w); else if (y === null) y = v(h);
  }
  return [x ?? w / 2, y ?? h / 2];
}

/** The color a gradient shows at a point in its box: `tx`, `ty` are 0-1 across and down, `w`×`h` the box's size in
 *  CSS pixels. Null for a picture (url). Linear gradients at any angle, radial ones (circles and ellipses, any size
 *  and centre) and conic ones, repeating or not, with their color stops where they're set (in % or px). */
export function gradientAt(css: string, tx: number, ty: number, w: number, h: number): RGBA | null {
  if (/url\(|image-set\(|cross-fade\(|element\(/.test(css)) return null;
  const g = /(?:-webkit-)?(repeating-)?(linear|radial|conic)-gradient\((.*)\)/.exec(css);
  if (!g) return null;
  const parts = topLevel(g[3]);
  let head = "";
  if (parts.length && !COLOR.test(parts[0])) head = parts.shift()!.toLowerCase().trim();
  const X = tx * w, Y = ty * h;
  // Where the point falls along the gradient (0 at its start, 1 at its end), and how long that is in px.
  let p: number, full: number;
  if (g[2] === "linear") {
    const deg = (() => {
      const corner = Math.atan2(h, w) * (180 / Math.PI);
      if (!head || head === "to bottom") return 180;
      if (head === "to top") return 0;
      if (head === "to right") return 90;
      if (head === "to left") return 270;
      if (head === "to top right" || head === "to right top") return corner;
      if (head === "to bottom right" || head === "to right bottom") return 180 - corner;
      if (head === "to bottom left" || head === "to left bottom") return 180 + corner;
      if (head === "to top left" || head === "to left top") return 360 - corner;
      const n = parseFloat(head);
      if (head.endsWith("turn")) return n * 360;
      if (head.endsWith("grad")) return n * 0.9;
      if (head.endsWith("rad")) return (n * 180) / Math.PI;
      return Number.isNaN(n) ? 180 : n;
    })();
    const a = (deg * Math.PI) / 180;
    full = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)) || 1;
    p = ((X - w / 2) * Math.sin(a) - (Y - h / 2) * Math.cos(a)) / full + 0.5;
  } else if (g[2] === "radial") {
    const [shapePart, posPart = ""] = head.split(/(?:^|\s)at\s/);
    const toks = shapePart.trim().split(/\s+/).filter(Boolean);
    const lens = toks.filter((t) => /^-?[\d.]/.test(t));
    const circle = toks.includes("circle") || (!toks.includes("ellipse") && lens.length === 1);
    const [cx, cy] = centre(posPart.trim().split(/\s+/).filter(Boolean), w, h);
    let rx: number, ry: number;
    if (lens.length) {
      rx = lens[0].endsWith("%") ? (parseFloat(lens[0]) / 100) * w : parseFloat(lens[0]);
      ry = lens.length > 1 ? (lens[1].endsWith("%") ? (parseFloat(lens[1]) / 100) * h : parseFloat(lens[1])) : rx;
    } else {
      const kw = toks.find((t) => /side|corner/.test(t)) || "farthest-corner", near = kw.startsWith("closest");
      const sx = [Math.abs(cx), Math.abs(w - cx)], sy = [Math.abs(cy), Math.abs(h - cy)];
      const ax = near ? Math.min(...sx) : Math.max(...sx), ay = near ? Math.min(...sy) : Math.max(...sy);
      if (circle) {
        const r = kw.endsWith("side") ? (near ? Math.min(ax, ay) : Math.max(ax, ay)) : Math.hypot(ax, ay);
        rx = ry = r;
      } else if (kw.endsWith("side")) { rx = ax; ry = ay; }
      else { rx = ax * Math.SQRT2; ry = ay * Math.SQRT2; } // through the corner, shaped like the sides
    }
    rx = Math.max(rx, 0.01); ry = Math.max(ry, 0.01);
    full = rx;
    p = Math.hypot((X - cx) / rx, (Y - cy) / ry);
  } else {
    const from = /from\s+(-?[\d.]+)(deg|turn|rad|grad)?/.exec(head);
    const start = from ? place(from[1] + (from[2] || "deg"), 1) * 360 : 0;
    const [cx, cy] = centre((head.split(/(?:^|\s)at\s/)[1] || "").trim().split(/\s+/).filter(Boolean), w, h);
    const ang = (Math.atan2(X - cx, -(Y - cy)) * 180) / Math.PI;
    p = ((((ang - start) % 360) + 360) % 360) / 360;
    full = 0;
  }
  // The stops, each in its place: as set (a stop can have two), else spread evenly between its neighbours.
  const stops: { c: RGBA; at: number }[] = [];
  for (const part of parts) {
    const m = COLOR.exec(part);
    const c = m ? parseColor(m[1]) : null;
    if (!c) continue; // a lone position between two stops (a hint): left out
    const at = part.slice(m![1].length).trim().split(/\s+/).filter(Boolean).map((v) => place(v, full));
    if (!at.length) stops.push({ c, at: NaN });
    for (const v of at.slice(0, 2)) stops.push({ c, at: v });
  }
  if (!stops.length) return null;
  if (stops.length === 1) return stops[0].c;
  if (Number.isNaN(stops[0].at)) stops[0].at = 0;
  if (Number.isNaN(stops[stops.length - 1].at)) stops[stops.length - 1].at = 1;
  for (let i = 1; i < stops.length; i++) {
    if (!Number.isNaN(stops[i].at)) { stops[i].at = Math.max(stops[i].at, stops[i - 1].at); continue; }
    let j = i; while (Number.isNaN(stops[j].at)) j++;
    const a = stops[i - 1].at, b = Math.max(stops[j].at, a);
    for (let k = i; k < j; k++) stops[k].at = a + ((b - a) * (k - i + 1)) / (j - i + 1);
  }
  const first = stops[0].at, last = stops[stops.length - 1].at;
  if (g[1] && last > first) { const span = last - first; p = first + ((((p - first) % span) + span) % span); }
  if (p <= first) return stops[0].c;
  if (p >= last) return stops[stops.length - 1].c;
  let i = 0; while (i < stops.length - 2 && p > stops[i + 1].at) i++;
  const f = stops[i + 1].at > stops[i].at ? (p - stops[i].at) / (stops[i + 1].at - stops[i].at) : 1;
  return mix(stops[i].c, stops[i + 1].c, f);
}

/** The color a gradient shows at its top edge, at `t` (0-1) across. Null for a picture. */
export const gradientTop = (css: string, t: number): RGBA | null => gradientAt(css, t, 0, 100, 100);

/** A length in a background (`10px`, `50%`, `calc(100% - 10px)`), `of` being what 100% is. */
function lengthIn(v: string, of: number): number {
  const t = (v || "").trim();
  if (t.endsWith("%")) return (parseFloat(t) / 100) * of;
  const c = /^calc\(\s*(-?[\d.]+)%\s*([+-])\s*(-?[\d.]+)px\s*\)$/.exec(t);
  if (c) return (parseFloat(c[1]) / 100) * of + (c[2] === "-" ? -1 : 1) * parseFloat(c[3]);
  const n = parseFloat(t);
  return Number.isNaN(n) ? 0 : n;
}

/** A box's background at a screen point, its top layer first: each gradient worked out there, as it's sized,
 *  placed and repeated, then the color. `add` takes each layer; "picture" when a picture shows there (nothing opaque
 *  above it), "opaque" once nothing below can show. `area` is the box on the screen, `z` its zoom. With
 *  `skipPictures` a picture is passed over (its color there can't be read) and the layers below it count. */
export function backgroundAt(cs: CSSStyleDeclaration, area: ScreenRect, z: number, x: number, y: number, add: (c: RGBA) => boolean, skipPictures = false): "picture" | "opaque" | "" {
  const clip = cs.backgroundClip || (cs as unknown as { webkitBackgroundClip?: string }).webkitBackgroundClip || "";
  if (/\btext\b/.test(clip)) return ""; // a gradient in the letters only
  const img = cs.backgroundImage;
  if (img && img !== "none") {
    const list = topLevel(img), sizes = topLevel(cs.backgroundSize || "auto"), reps = topLevel(cs.backgroundRepeat || "repeat"), att = topLevel(cs.backgroundAttachment || "scroll");
    const both = topLevel(cs.backgroundPosition || "0% 0%");
    const px = cs.backgroundPositionX ? topLevel(cs.backgroundPositionX) : both.map((b) => b.split(/\s+(?![^(]*\))/)[0]);
    const py = cs.backgroundPositionY ? topLevel(cs.backgroundPositionY) : both.map((b) => b.split(/\s+(?![^(]*\))/)[1] || "50%");
    for (let i = 0; i < list.length; i++) {
      const layer = list[i];
      if (!layer || layer === "none") continue;
      const fixed = att[i % att.length] === "fixed";
      const box = fixed ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : area, zz = fixed ? 1 : z || 1;
      const aw = box.width / zz, ah = box.height / zz, lx = (x - box.left) / zz, ly = (y - box.top) / zz;
      const size = (sizes[i % sizes.length] || "auto").split(/\s+/);
      let tw = aw, th = ah;
      if (size[0] !== "cover" && size[0] !== "contain") {
        if (size[0] !== "auto") tw = lengthIn(size[0], aw);
        if (size[1] && size[1] !== "auto") th = lengthIn(size[1], ah);
      }
      if (!(tw > 0) || !(th > 0)) continue;
      const x0 = lengthIn(px[i % px.length] || "0%", aw - tw), y0 = lengthIn(py[i % py.length] || "0%", ah - th);
      const rep = (reps[i % reps.length] || "repeat").split(/\s+/);
      const repX = rep[0] === "repeat-x" ? "repeat" : rep[0] === "repeat-y" ? "no-repeat" : rep[0];
      const repY = rep[0] === "repeat-x" ? "no-repeat" : rep[0] === "repeat-y" ? "repeat" : rep[1] || rep[0];
      let u = lx - x0, v = ly - y0;
      if (repX === "no-repeat") { if (u < 0 || u > tw) continue; } else u = ((u % tw) + tw) % tw;
      if (repY === "no-repeat") { if (v < 0 || v > th) continue; } else v = ((v % th) + th) % th;
      const g = gradientAt(layer, u / tw, v / th, tw, th);
      if (!g) { if (skipPictures) continue; return "picture"; }
      if (add(g)) return "opaque";
    }
  }
  const c = parseColor(cs.backgroundColor);
  if (c && c[3] > 0 && add(c)) return "opaque";
  return "";
}

const MEDIA = new Set(["IMG", "VIDEO", "CANVAS", "PICTURE", "OBJECT", "EMBED"]);

// One look at the screen at a time: what's been worked out about each part, so the parts every point shares (the hub,
// its page) are read once per look, not once per point.
let memo = new Map<Element, { pinned?: boolean; zoom?: number; rect?: ScreenRect }>();
const note = (el: Element) => { let m = memo.get(el); if (!m) { m = {}; memo.set(el, m); } return m; };

/** The zoom `el` is drawn at (its own times its parents'), once per look. */
function zoomAt(el: Element | null): number {
  if (!el || el.nodeType !== 1) return 1;
  const m = note(el);
  if (m.zoom === undefined) { const v = parseFloat(getComputedStyle(el).zoom); m.zoom = (v > 0 ? v : 1) * zoomAt(el.parentElement); }
  return m.zoom;
}
/** Where `el` is on the screen, in the screen's pixels (inside a zoomed part iPhone Safari reports its own units). */
function rectOf(el: Element): ScreenRect {
  const m = note(el);
  if (!m.rect) m.rect = screenRect(el, zoomAt(el));
  return m.rect;
}

/** True when `el` or something around it is pinned to the screen (fixed or sticky). */
function pinned(el: Element | null): boolean {
  if (!el || el.tagName === "BODY" || el.tagName === "HTML") return false;
  const m = note(el);
  if (m.pinned === undefined) { const p = getComputedStyle(el).position; m.pinned = p === "fixed" || p === "sticky" || pinned(el.parentElement); }
  return m.pinned;
}

/** Whether `el`, drawn from `top` (screen px, `offTop` the frame it's in), reaches up under the clock: it starts at
 *  the top of the screen and nothing around it cuts it off lower down (a page that starts under the hub's top). */
function reachesTop(el: Element, top: number, offTop: number): boolean {
  if (top + offTop > 1) return false;
  for (let n = el.parentElement; n && n.tagName !== "BODY" && n.tagName !== "HTML"; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.overflowY !== "visible" || cs.overflowX !== "visible" || cs.clipPath !== "none") { if (rectOf(n).top + offTop > 1) return false; }
    if (cs.position === "fixed") break;
  }
  return true;
}

/** How far down its page `el` starts, scrolling aside: 0 for something at the very top. */
function pageTop(el: Element, win: Window): number {
  const local = zoomReportsLocal();
  let y = rectOf(el).top + win.scrollY;
  for (let n = el.parentElement; n && n.tagName !== "BODY" && n.tagName !== "HTML"; n = n.parentElement) y += n.scrollTop * (local ? zoomAt(n) : 1);
  return y;
}

/** A short message over the page (role "status" or "alert", or marked data-clock-skip), not a page-sized part. */
export function isMessage(el: Element, win: Window): boolean {
  const m = el.closest('[role="status"], [role="alert"], [data-clock-skip]');
  return !!m && rectOf(m).height < win.innerHeight * 0.5;
}

/** A card: rounded corners and narrower than the screen, with space on both sides. */
export function isCard(el: Element, r: { left: number; width: number }, vw: number, win: Window): boolean {
  if (r.width >= vw - 2 || r.left <= 1 || r.left + r.width >= vw - 1) return false;
  let rad = 0;
  try { rad = parseFloat(win.getComputedStyle(el).borderTopLeftRadius) || 0; } catch { rad = 0; }
  return rad >= 6;
}

/** Whether `el`, drawn at the point just under the strip, is part of "the page" there (see the top of this file). */
function isSurface(el: Element, y: number, stripH: number, win: Window): boolean {
  const r = rectOf(el), vw = win.innerWidth, vh = win.innerHeight;
  if (r.width < 2 || r.height < 2) return false;
  if (pinned(el)) {
    // A card that scrolls inside a page pinned to the screen (Launcher's Home is one fixed page, and its Plugin Store
    // card and date card scroll in it) is still a card, not the page: the strip copied the white store card, then the
    // date card, as they slid up under the clock (the owner, Jan 2, 2027: the white flash at the top in the screen
    // recording). Only a card that is itself pinned (a dialog, a floating panel) counts as what's drawn there.
    const own = getComputedStyle(el).position;
    if (own !== "fixed" && own !== "sticky" && isCard(el, r, vw, win)) return false;
    return r.top <= y && (r.width >= vw * 0.6 || r.height >= vh * 0.5);
  }
  if (r.height >= vh * 0.9) return true;
  // Something that starts at the very top of the page (a band, a header that scrolls away), however wide: the strip
  // copies each part across, so a band narrower than the screen is matched where it is and the page beside it.
  // Not a card (rounded corners, narrower than the screen): Arise OS's Plugin Store card at the top of Home painted the
  // whole strip white as it scrolled up under the clock (the owner, Jan 1, 2027: "scrolling up does this stupid white
  // box"). A card scrolls under the strip like any other; the strip keeps the page's color over it.
  if (isCard(el, r, vw, win)) return false;
  return pageTop(el, win) <= stripH + 2;
}

function opacityOf(el: Element): number {
  let o = 1, k = 0;
  for (let n: Element | null = el; n && k < 14; n = n.parentElement, k++) o *= Number(getComputedStyle(n).opacity || 1);
  return o;
}

/** Where a ::before or ::after laid over `el` is on the screen, when it's placed over it (absolute or fixed). */
function pseudoBox(el: Element, ps: CSSStyleDeclaration, win: Window): ScreenRect | null {
  if (ps.position !== "absolute" && ps.position !== "fixed") return null;
  const z = zoomAt(el);
  let cb: ScreenRect;
  if (ps.position === "fixed") cb = { left: 0, top: 0, right: win.innerWidth, bottom: win.innerHeight, width: win.innerWidth, height: win.innerHeight };
  else {
    let n: Element | null = el;
    while (n && n.tagName !== "BODY" && getComputedStyle(n).position === "static" && getComputedStyle(n).transform === "none") n = n.parentElement;
    cb = rectOf(n && n.tagName !== "BODY" ? n : el);
  }
  const v = (t: string) => (t && t.endsWith("px") ? parseFloat(t) * z : NaN);
  const L = v(ps.left), R = v(ps.right), T = v(ps.top), B = v(ps.bottom), W = v(ps.width), H = v(ps.height);
  const width = !Number.isNaN(W) ? W : cb.width - (Number.isNaN(L) ? 0 : L) - (Number.isNaN(R) ? 0 : R);
  const height = !Number.isNaN(H) ? H : cb.height - (Number.isNaN(T) ? 0 : T) - (Number.isNaN(B) ? 0 : B);
  let left = !Number.isNaN(L) ? cb.left + L : !Number.isNaN(R) ? cb.right - R - width : cb.left;
  let top = !Number.isNaN(T) ? cb.top + T : !Number.isNaN(B) ? cb.bottom - B - height : cb.top;
  if (!(width > 0) || !(height > 0)) return null;
  // Moved or scaled (a bar parked above the screen until it slides in): where it's drawn, about its middle.
  let w = width, h = height;
  const m = /^matrix(3d)?\(([^)]*)\)$/.exec(ps.transform || "");
  if (m) {
    const v = m[2].split(",").map((n) => parseFloat(n));
    const [sx, sy, tx, ty] = m[1] ? [v[0], v[5], v[12], v[13]] : [v[0], v[3], v[4], v[5]];
    if ([sx, sy, tx, ty].some((n) => Number.isNaN(n))) return null;
    const cx = left + w / 2 + tx * z, cy = top + h / 2 + ty * z;
    w = Math.abs(w * sx); h = Math.abs(h * sy);
    left = cx - w / 2; top = cy - h / 2;
    if (!(w > 0) || !(h > 0)) return null;
  }
  return { left, top, right: left + w, bottom: top + h, width: w, height: h };
}

/** One spot of a canvas, video or picture, when the page may read it (for the clock's text over it). */
let reader: CanvasRenderingContext2D | null | undefined;
function mediaPixel(el: Element, x: number, y: number): RGBA | null {
  try {
    const src = el as HTMLCanvasElement & HTMLImageElement & HTMLVideoElement;
    const w = el.tagName === "CANVAS" ? src.width : el.tagName === "VIDEO" ? src.videoWidth : el.tagName === "IMG" ? src.naturalWidth : 0;
    const h = el.tagName === "CANVAS" ? src.height : el.tagName === "VIDEO" ? src.videoHeight : el.tagName === "IMG" ? src.naturalHeight : 0;
    const r = rectOf(el);
    if (!w || !h || !r.width || !r.height) return null;
    if (reader === undefined) { const c = document.createElement("canvas"); c.width = c.height = 1; reader = c.getContext("2d", { willReadFrequently: true }); }
    if (!reader) return null;
    reader.clearRect(0, 0, 1, 1);
    reader.drawImage(src, Math.max(0, Math.min(w - 1, Math.floor(((x - r.left) / r.width) * w))), Math.max(0, Math.min(h - 1, Math.floor(((y - r.top) / r.height) * h))), 1, 1, 0, 0, 1, 1);
    const d = reader.getImageData(0, 0, 1, 1).data; // throws for another site's picture: then it isn't known
    // A 3D drawing reads back empty or plain black once it's on the screen: not known either.
    if (!d[3] || (el.tagName === "CANVAS" && d[3] === 255 && !d[0] && !d[1] && !d[2])) return null;
    return [d[0], d[1], d[2], d[3] / 255];
  } catch { return null; }
}

/** The share of a normal spread below z (for a blurred shadow's soft edge: CSS blurs with a standard deviation of
 *  half the blur). */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const q = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - q : q;
}

/** A panel pinned over the page that throws a shadow beside it (Rail's menu: its shadow darkens the dimmed page
 *  right of it, a few shades the strip didn't have). */
type Caster = { rect: ScreenRect; shadows: { x: number; y: number; blur: number; spread: number; c: RGBA }[] };
let casters = new Map<Element, Caster>();

/** The outer shadows of a box, in screen px. */
export function shadowsOf(boxShadow: string, z: number): Caster["shadows"] {
  if (!boxShadow || boxShadow === "none") return [];
  const out: Caster["shadows"] = [];
  for (const part of topLevel(boxShadow)) {
    if (/\binset\b/.test(part)) continue;
    const cm = /(rgba?\([^)]*\)|hsla?\([^)]*\)|color\([^)]*\)|(?:ok)?(?:lch|lab)\([^)]*\)|#[0-9a-f]{3,8}\b)/i.exec(part);
    const c = cm ? parseColor(cm[1]) : [0, 0, 0, 1] as RGBA;
    if (!c || c[3] <= 0) continue;
    const lens = (cm ? part.replace(cm[1], " ") : part).trim().split(/\s+/).filter(Boolean).map((v) => parseFloat(v));
    if (lens.length < 2 || lens.some((v) => Number.isNaN(v))) continue;
    const [x, y, blur = 0, spread = 0] = lens;
    out.push({ x: x * z, y: y * z, blur: Math.max(0, blur) * z, spread: spread * z, c });
  }
  return out;
}

/** `p` at (x, y) with the shadows thrown over it by the panels pinned beside it. */
function shaded(p: Paint, x: number, y: number): Paint {
  if (isClear(p) || !casters.size) return p;
  let out = p;
  for (const k of casters.values()) {
    const r = k.rect;
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) continue; // on the panel itself: its own color
    for (const sh of k.shadows) {
      const sig = Math.max(sh.blur / 2, 0.01);
      const L = r.left + sh.x - sh.spread, R = r.right + sh.x + sh.spread, T = r.top + sh.y - sh.spread, B = r.bottom + sh.y + sh.spread;
      const a = sh.c[3] * (phi((R - x) / sig) - phi((L - x) / sig)) * (phi((B - y) / sig) - phi((T - y) / sig));
      if (a > 0.002) out = over([sh.c[0], sh.c[1], sh.c[2], a], out);
    }
  }
  return out;
}

/** The last thing that went wrong while looking (the iPhone screen check prints it). */
let lastError = "";

/** What `doc` shows at (x, y), as the strip should copy it. */
function paintAt(doc: Document, x: number, y: number, stripH: number, depth = 0, offTop = 0): Paint {
  const win = doc.defaultView || window;
  const vw = win.innerWidth, vh = win.innerHeight;
  const layers: RGBA[] = [];
  let cover = 0, through = false, alpha = 1;
  // Takes one layer (top first); true once nothing below it can show.
  const add = (c: RGBA): boolean => {
    const a = c[3] * alpha;
    if (a > 0.002) {
      layers.push([c[0], c[1], c[2], a]);
      cover = 1 - (1 - cover) * (1 - a);
      // Under something see-through (a sheet's dimmed backdrop, a frosted header) everything drawn there shows, cards too.
      if (a < 0.995) through = true;
    }
    return cover >= 0.995;
  };
  const settle = (under?: RGBA): RGBA => {
    let out: RGBA = under ? [...under] as RGBA : [0, 0, 0, 0];
    for (let i = layers.length - 1; i >= 0; i--) out = over(layers[i], out);
    // What's left showing through: the page's own background, then the app's (white if nothing is painted).
    for (const el of [doc.body, doc.documentElement]) {
      if (out[3] >= 0.995 || !el) break;
      const c = parseColor(getComputedStyle(el).backgroundColor);
      if (c && c[3] > 0) out = over(out, c);
    }
    if (out[3] < 0.995) out = over(out, [255, 255, 255, 1]);
    return out;
  };
  for (const el of doc.elementsFromPoint(x, y)) {
    if (el === doc.body || el === doc.documentElement) break;
    try {
      // A message floating over the page ("Logged Smash burgers to Food Diary.") is never the page: the strip turned
      // the message's navy behind the clock (the owner, Jan 1, 2027: "this weird blue thing shows up").
      if (isMessage(el, win)) continue;
      const surface = isSurface(el, y, stripH, win);
      if (!through && !surface) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "contents") continue;
      alpha = opacityOf(el);
      if (alpha < 0.03) continue;
      if (!depth && surface && pinned(el) && cs.boxShadow && cs.boxShadow !== "none" && !casters.has(el)) {
        const sh = shadowsOf(cs.boxShadow, zoomAt(el));
        if (sh.length) casters.set(el, { rect: rectOf(el), shadows: sh.map((x) => ({ ...x, c: [x.c[0], x.c[1], x.c[2], x.c[3] * alpha] as RGBA })) });
      }
      if (el.tagName === "IFRAME" && depth < 2) {
        let inner: Document | null = null;
        try { inner = (el as HTMLIFrameElement).contentDocument; } catch { inner = null; }
        if (inner?.body) {
          const r = rectOf(el);
          const p = paintAt(inner, x - r.left, Math.max(0, y - r.top), stripH, depth + 1, offTop + r.top);
          if (isClear(p)) return { clear: p.clear ? settle(p.clear) : null };
          if (add(p)) break;
          continue;
        }
      }
      const tag = el.tagName.toUpperCase();
      if (MEDIA.has(tag) || tag === "SVG") {
        // A photo, video or drawing that fills the top (a game's canvas, a cover picture): the strip lets it show.
        // One that starts lower down (a plugin's scene under the hub's top) gives the color it has right there, when
        // it can be read. A small one (an icon, a card's picture under a dimmed backdrop) is passed over.
        const r = rectOf(el);
        if (surface && r.width >= vw * 0.5 && r.height >= Math.min(120, vh * 0.15)) {
          const px = mediaPixel(el, x, y);
          if (reachesTop(el, r.top, offTop)) return { clear: px ? settle(px) : null };
          if (px) { if (add(px)) break; }
        }
        continue;
      }
      // What's laid over the box (::after, then ::before), then the box's own background.
      let done = false;
      for (const which of ["::after", "::before"]) {
        const ps = getComputedStyle(el, which);
        if (!ps.content || ps.content === "none" || ps.content === "normal" || ps.display === "none") continue;
        if ((!ps.backgroundImage || ps.backgroundImage === "none") && !(parseColor(ps.backgroundColor)?.[3])) continue;
        const box = pseudoBox(el, ps, win);
        if (!box || x < box.left || x >= box.right || y < box.top || y >= box.bottom) continue;
        const own = alpha;
        alpha = own * Number(ps.opacity || 1);
        // A picture that reaches up under the clock shows itself there; one that starts lower down is passed over.
        const res = backgroundAt(ps, box, zoomAt(el), x, y, add, !(surface && reachesTop(el, box.top, offTop)));
        alpha = own;
        if (res === "picture") return { clear: null };
        if (res === "opaque") { done = true; break; }
      }
      if (done) break;
      const box = rectOf(el);
      const res = backgroundAt(cs, box, zoomAt(el), x, y, add, !(surface && reachesTop(el, box.top, offTop)));
      if (res === "picture") return { clear: null }; // a picture: let it show under the clock
      if (res === "opaque") break;
    } catch (e) {
      lastError = `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className || "").slice(0, 40)}: ${String(e).slice(0, 120)}`;
    }
  }
  return settle();
}

const same = (a: Paint, b: Paint) => (isClear(a) || isClear(b) ? isClear(a) && isClear(b) : Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 4);
const css = (p: Paint) => (isClear(p) ? "transparent" : toHex(p));

/** The strip's background: one color, or hard-edged bands where the screen under it changes color (a side panel,
 *  a slide-aside menu, a split screen). */
export function measureStrip(doc: Document = document): { background: string; clock: Paint; top: Paint } | null {
  const win = doc.defaultView || window;
  memo = new Map();
  const stripH = stripHeight(doc);
  const vw = win.innerWidth;
  if (!stripH || !vw) return null;
  const y = Math.min(win.innerHeight - 1, stripH + 1);
  casters = new Map();
  const raw = (x: number) => paintAt(doc, Math.max(1, Math.min(vw - 1, x)), y, stripH);
  const at = (x: number) => shaded(raw(x), x, y);
  // The first look across also finds the panels that throw a shadow beside them; then each point gets theirs.
  const first = [2, vw * 0.25, vw * 0.5, vw * 0.75, vw - 2, vw * 0.13].map((x) => ({ x, p: raw(x) }));
  const coarse = first.slice(0, 5).map((s) => ({ x: s.x, p: shaded(s.p, s.x, y) }));
  const clock = shaded(first[5].p, first[5].x, y);
  if (coarse.every((s) => same(s.p, coarse[0].p))) return { background: css(coarse[0].p), clock, top: coarse[0].p };
  // The screen changes color along the strip: sample every 12px. Many changes: a gradient under the strip, so it
  // follows the samples. A few: each found to the pixel, a hard edge where the color jumps (a side panel) and straight
  // lines where it fades (a panel's shadow, a glow).
  const seen = new Map<number, Paint>();
  const look = (x: number) => { let p = seen.get(x); if (!p) { p = at(x); seen.set(x, p); } return p; };
  const fine: { x: number; p: Paint }[] = [];
  for (let x = 1; x < vw; x += 12) fine.push({ x, p: look(x) });
  fine.push({ x: vw - 1, p: look(vw - 1) });
  let changes = 0;
  for (let i = 1, cur = fine[0].p; i < fine.length; i++) if (!same(cur, fine[i].p)) { changes++; cur = fine[i].p; }
  if (changes > 12) return { background: `linear-gradient(to right, ${fine.map((s) => `${css(s.p)} ${Math.round(s.x)}px`).join(", ")})`, clock, top: coarse[2].p };
  const stops: string[] = [`${css(fine[0].p)} 0px`];
  let cur = fine[0].p;
  for (let i = 1; i < fine.length; i++) {
    const a = fine[i - 1], b = fine[i];
    if (same(cur, b.p)) continue;
    let lo = a.x, hi = b.x;
    while (hi - lo > 1) { const mid = Math.round((lo + hi) / 2); if (same(look(mid), cur)) lo = mid; else hi = mid; }
    const edge = look(hi);
    if (same(edge, b.p)) stops.push(`${css(cur)} ${lo}px`, `${css(b.p)} ${hi}px`);
    else stops.push(`${css(cur)} ${lo}px`, `${css(edge)} ${hi}px`, `${css(b.p)} ${Math.round(b.x)}px`);
    cur = b.p;
  }
  stops.push(`${css(cur)} 100%`);
  return { background: `linear-gradient(to right, ${stops.join(", ")})`, clock, top: coarse[2].p };
}

/** How tall the strip is: the clock's room (--sat), the strip's own height. */
function stripHeight(doc: Document): number {
  const own = parseFloat(getComputedStyle(doc.body, "::after").height);
  if (own > 0) return own;
  const probe = doc.createElement("div");
  probe.style.cssText = "position:fixed;top:0;left:0;width:1px;visibility:hidden;pointer-events:none;height:var(--sat,0px)";
  doc.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

/** The iPhone screen check's build (iphone-screens.yml), never the App Store's: it can ask the strip what it sees. */
const CHECK = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_IPHONE_CHECK === "1";

/** While Spotlight's or Lilac's menu is behind the page (the page shrinking or sliding aside and back), the strip is the
 *  menu's own color the whole time, instead of whatever a moving, half-faded frame showed: the clock's strip flashed
 *  white and black while the menu opened and closed (the owner, Dec 29, 2026: "See the flashing white and black?"). */
/** A full-screen photo feed (News, Today in history, the swipe feeds) marked data-clock-clear: the strip is always
 *  see-through over it, so its pictures run up under the clock with its own dark shade for the clock's white text.
 *  Measured mid-swipe, the strip missed the photo for a few frames and painted the hub's navy over it, then went back
 *  (the owner, Jan 2, 2027, a screen recording of News: "when scrolling the very top changes colors"). */
export function clearFeed(doc: Document = document): ReturnType<typeof measureStrip> {
  const win = doc.defaultView || window;
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>("[data-clock-clear]"))) {
    const r = el.getBoundingClientRect();
    if (r.top > 1 || r.left > 1 || r.width < win.innerWidth - 2 || r.height < win.innerHeight * 0.9) continue;
    const cs = win.getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.5) continue;
    // Something in front of the feed at the top (a sheet, a pop-up, a page over it) takes the strip back.
    const top = doc.elementFromPoint(win.innerWidth / 2, 2);
    if (top && !el.contains(top)) continue;
    return { background: "transparent", clock: { clear: [0, 0, 0, 1] }, top: { clear: [0, 0, 0, 1] } };
  }
  return null;
}

export function heldMenu(doc: Document = document): ReturnType<typeof measureStrip> {
  const html = doc.documentElement;
  if (!html.classList.contains("plm-spot-lift") && !html.classList.contains("plm-lilac-lift")) return null;
  const menu = doc.querySelector(".plm-spot, .plm-lilac");
  if (!menu) return null;
  // Only while the menu, or the page sliding over it, is what's under the clock. A screen opened over them (Ari, a
  // full-screen plugin) is read as it is: the strip held the menu's lilac over Ari's white top (the owner, Dec 31,
  // 2026: "Figure out this issue that I've tried 10000x to resolve").
  const win = doc.defaultView || window;
  const y = Math.min(win.innerHeight - 1, stripHeight(doc) + 1);
  const top = doc.elementsFromPoint?.(win.innerWidth / 2, y)?.[0];
  if (top && !menu.contains(top) && !top.closest('[data-phone-look] main[data-tour], [data-phone-store], [data-phone-bar]')) return null;
  const c = parseColor(getComputedStyle(menu).backgroundColor);
  if (!c || c[3] < 0.99) return null;
  return { background: toHex(c), clock: c, top: c };
}

let installed = false;
/** Starts painting the strip (main.tsx, Todo Super App only). Safe to call twice. */
export function installClockStrip(): void {
  if (installed || typeof document === "undefined") return;
  try { if (window.self !== window.top) return; } catch { return; } // a side of the split screen: the split screen paints it
  installed = true;
  if (CHECK) (window as unknown as { __clockStrip?: unknown }).__clockStrip = { measure: () => measureStrip(), error: () => lastError };
  const html = document.documentElement;
  let shown = "", style = "", busy = false, again = false, timer = 0, last = 0, changed = true, seeThrough = false, lastFull = 0, burstStart = 0, lastChange = 0, lastQuick = "";
  // While the page scrolls the strip does only its quick look, at most every quarter second, and never the full look
  // (which restyles the whole page twice): that work on the scroll's own time made scrolling freeze for a moment on
  // iPhone (the owner, Dec 28, 2026). It catches up as soon as the scrolling stops.
  let lastScroll = 0, settle = 0;
  const scrolling = () => Date.now() - lastScroll < 160;
  // While measuring, decorations that ignore taps (pointer-events: none) still count as what's drawn there, in the
  // page and in the frames on it (a game's own page).
  const probes = new WeakMap<Document, HTMLStyleElement>();
  const probe = (doc: Document, on: boolean) => {
    let st = probes.get(doc);
    if (!st) {
      if (!on || !(doc.head || doc.documentElement)) return;
      st = doc.createElement("style");
      st.textContent = doc === document ? "html.todo-edge *{pointer-events:auto!important}" : "*{pointer-events:auto!important}";
      (doc.head || doc.documentElement).appendChild(st);
      probes.set(doc, st);
    }
    st.media = on ? "all" : "not all";
  };
  const docs = () => {
    const out: Document[] = [document];
    for (const f of Array.from(document.getElementsByTagName("iframe"))) { try { const d = f.contentDocument; if (d?.documentElement) out.push(d); } catch { /* another site's frame */ } }
    return out;
  };
  const full = () => { const ds = docs(); ds.forEach((d) => probe(d, true)); try { return measureStrip(); } finally { ds.forEach((d) => probe(d, false)); } };
  const run = () => {
    timer = 0;
    if (busy) { again = true; return; }
    if (document.hidden || !html.classList.contains("todo-edge") || !document.body) return;
    busy = true; last = Date.now();
    try {
      // The quick look sees only what takes taps. Soon after a change (a plugin opening, a sheet), and every so often,
      // the full look sees the decorations too; a screen where they make a difference gets it while it scrolls as well.
      let m: ReturnType<typeof measureStrip>;
      const held = clearFeed() || heldMenu();
      // Quickly in the first moments of a change (a plugin opening), then every so often while it keeps changing (a game).
      const wait = changed && last - burstStart < 1500 ? 250 : 900;
      if (held) {
        m = held;
      } else if ((seeThrough || changed) && last - lastFull > wait && !scrolling()) {
        // Marked first, so a screen that can't be read is tried again after a while, not over and over.
        lastFull = last;
        changed = false;
        const quick = measureStrip();
        lastQuick = quick?.background ?? "";
        m = full();
        seeThrough = !!m && !!quick && m.background !== quick.background;
      } else if (seeThrough) {
        // A screen whose decorations change the color: it keeps the full look's color until the next full look,
        // unless the quick look sees another screen than the last one did (a page opening over Launcher's Home): then
        // the full look is taken now, not up to a quarter second later (the owner, Jan 2, 2027: the strip kept Home's
        // colour for half a second over Arise Intelligence).
        const quick = scrolling() ? null : measureStrip();
        if (!quick || quick.background === lastQuick) {
          window.setTimeout(schedule, lastFull + wait + 20 - last);
          return;
        }
        lastQuick = quick.background;
        lastFull = last;
        changed = false;
        m = full();
        seeThrough = !!m && m.background !== quick.background;
      } else {
        m = measureStrip();
        if (changed) window.setTimeout(schedule, lastFull + wait + 20 - last); // the full look follows shortly
      }
      if (!m) return;
      if (m.background !== shown) {
        shown = m.background;
        html.style.setProperty("--clock-strip", m.background);
        html.setAttribute("data-clock-strip", m.background);
        html.classList.add("clock-painted");
      }
      const tone = isClear(m.clock) ? m.clock.clear : m.clock;
      const next = !tone ? style : isDark(tone) ? "DARK" : "LIGHT";
      if (CHECK) html.setAttribute("data-clock-error", lastError);
      if (next && next !== style) {
        style = next;
        // "DARK" is Capacitor's name for the style made for dark backgrounds (white text).
        if (isNativeApp()) void nativeCall(/statusbar/i, "StatusBar", "setStyle", { style: next }).catch(() => { style = ""; });
      }
    } catch (e) {
      // The next look tries again.
      lastError = String(e).slice(0, 160);
      if (CHECK) html.setAttribute("data-clock-error", lastError);
    } finally {
      busy = false;
      if (again) { again = false; schedule(); }
    }
  };
  // At most every 90ms while things change or scroll, and once more after they stop.
  const schedule = () => {
    if (timer) return;
    timer = window.setTimeout(() => requestAnimationFrame(run), Math.max(16, last + (scrolling() ? 250 : 90) - Date.now()));
  };
  const onScroll = () => {
    lastScroll = Date.now();
    schedule();
    window.clearTimeout(settle);
    settle = window.setTimeout(schedule, 180); // once more after it stops, with the full look if the screen needs it
  };
  // Looked at again just before the next frame is drawn, after all of this moment's changes are in (the owner, Jan 1,
  // 2027: "see the flash of white on the top when I switch between pages?"). Switching pages, the page is put together
  // in more than one step within the same moment; the look taken at the first step saw the old page gone and the new
  // one not there yet (the page's light gray under the clock), painted that, and the next look was held back 90ms, so
  // a light strip showed for five frames over a dark band. The look before the frame sees the page as it's drawn.
  let confirmRaf = 0, confirmFrom = 0;
  const confirm = () => {
    confirmRaf = 0;
    if (document.hidden || scrolling()) return;
    const pending = timer; // a look already booked stays booked
    run();
    if (pending) timer = pending;
  };
  // Every frame for the first moments after the screen starts changing (the owner, Jan 2, 2027, a screen recording:
  // opening Arise Intelligence, the strip kept Home's colour for half a second over the new page, then snapped).
  // A page that slides or fades in changes nothing the observers see while it moves, and the looks above were booked
  // 90ms or more apart, so the one that saw the new page could come late. Now the strip looks again on each frame
  // until the change has settled (at most FOLLOW_MS after it began), so it turns with the page. A screen that keeps
  // changing (a game) gets this only at the start of each burst, as before.
  const FOLLOW_MS = 700;
  let followRaf = 0;
  const follow = () => {
    followRaf = 0;
    if (document.hidden) return;
    if (!scrolling() && !busy) { const pending = timer; run(); if (pending) timer = pending; }
    if (Date.now() - burstStart < FOLLOW_MS) followRaf = requestAnimationFrame(follow);
  };
  const change = () => {
    const now = Date.now();
    if (now - lastChange > 1000) burstStart = now;
    if (!followRaf && now - burstStart < FOLLOW_MS) followRaf = requestAnimationFrame(follow);
    // Only in the first moments after something starts changing, so a screen that changes all the time (a game) isn't
    // measured every frame.
    if (now - lastChange > 120) confirmFrom = now;
    lastChange = now;
    changed = true;
    // Right away, before the page's next work: a plugin that opens and then gets busy starting up (Haven City) keeps
    // the main thread for a moment, and the strip kept the screen before's color until it was done.
    if (now - last > 90 && !busy && !scrolling()) run();
    else schedule();
    if (!confirmRaf && now - confirmFrom < 400) confirmRaf = requestAnimationFrame(confirm);
  };
  new MutationObserver(change).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "src", "data-phone-look", "data-spot-top", "data-quiet-look", "data-screen"] });
  new MutationObserver(change).observe(html, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  for (const ev of ["transitionend", "animationend", "resize", "load"]) window.addEventListener(ev, change, { capture: true, passive: true });
  for (const ev of ["hashchange", "popstate", "orientationchange"]) window.addEventListener(ev, change);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { shown = ""; style = ""; change(); } });
  // Anything that changed without telling (a font arriving, a CSS animation's last frame): a quick look now and then.
  window.setInterval(() => { if (!document.hidden) schedule(); }, 1500);
  change();
}
