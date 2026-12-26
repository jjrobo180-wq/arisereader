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
// has, so nothing scrolls under the time. See-through layers are mixed with what's below them; a photo, video or
// drawing at the top leaves the strip see-through, so it shows itself. The clock's text turns white on dark.
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import { screenRect, zoomReportsLocal, type ScreenRect } from "@/lib/zoomRect";

type RGBA = [number, number, number, number];
/** What a point under the strip shows: a color, or "see-through" (a photo or video there shows itself). */
type Paint = RGBA | "clear";

const clamp = (v: number) => Math.max(0, Math.min(255, v));
const gamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** A computed CSS color (rgb, rgba, color(srgb …), oklch, oklab, hex) as 0-255 channels and 0-1 alpha. */
export function parseColor(raw: string): RGBA | null {
  const s = (raw || "").trim().toLowerCase();
  if (!s || s === "transparent" || s === "none") return [0, 0, 0, 0];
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

const COLOR = /^(rgba?\([^)]*\)|color\([^)]*\)|ok(?:lch|lab)\([^)]*\)|#[0-9a-f]{3,8}\b|transparent)/i;

/** The color a gradient shows at a point in its box: `tx`, `ty` are 0-1 across and down, `w`×`h` the box's size.
 *  Null for a picture (url). Linear gradients at any angle, with their color stops where they're set; a radial or
 *  conic one gives its first color. */
export function gradientAt(css: string, tx: number, ty: number, w: number, h: number): RGBA | null {
  if (/url\(/.test(css)) return null;
  const g = /(?:-webkit-)?(repeating-)?(linear|radial|conic)-gradient\((.*)\)/.exec(css);
  if (!g) return null;
  const parts = topLevel(g[3]);
  let head = "";
  if (parts.length && !COLOR.test(parts[0])) head = parts.shift()!.toLowerCase();
  const stops = parts.map((part) => {
    const m = COLOR.exec(part);
    const c = m ? parseColor(m[1]) : null;
    const rest = m ? part.slice(m[1].length).trim().split(/\s+/).filter(Boolean) : [];
    return { c, at: rest.map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : NaN)).filter((v) => !Number.isNaN(v)) };
  }).filter((s): s is { c: RGBA; at: number[] } => !!s.c);
  if (!stops.length) return null;
  if (g[2] !== "linear" || stops.length === 1) return stops[0].c;
  // Where the point falls along the gradient line (0 at its start, 1 at its end), as CSS draws it.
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
  const a = (deg * Math.PI) / 180, len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)) || 1;
  let p = ((tx * w - w / 2) * Math.sin(a) - (ty * h - h / 2) * Math.cos(a)) / len + 0.5;
  // The stops' places: as set, else spread evenly between their neighbours (the first at 0, the last at 1).
  const at: number[] = stops.map((s) => (s.at.length ? s.at[0] : NaN));
  if (Number.isNaN(at[0])) at[0] = 0;
  if (Number.isNaN(at[at.length - 1])) at[at.length - 1] = 1;
  for (let i = 1; i < at.length; i++) {
    if (!Number.isNaN(at[i])) { at[i] = Math.max(at[i], at[i - 1]); continue; }
    let j = i; while (Number.isNaN(at[j])) j++;
    for (let k = i; k < j; k++) at[k] = at[i - 1] + ((at[j] - at[i - 1]) * (k - i + 1)) / (j - i + 1);
  }
  if (g[1] && at[at.length - 1] > at[0]) { const span = at[at.length - 1] - at[0]; p = at[0] + ((((p - at[0]) % span) + span) % span); }
  if (p <= at[0]) return stops[0].c;
  if (p >= at[at.length - 1]) return stops[stops.length - 1].c;
  let i = 0; while (i < at.length - 2 && p > at[i + 1]) i++;
  const f = at[i + 1] > at[i] ? (p - at[i]) / (at[i + 1] - at[i]) : 0;
  return [0, 1, 2, 3].map((k) => stops[i].c[k] * (1 - f) + stops[i + 1].c[k] * f) as RGBA;
}

/** The color a gradient shows at its top edge, at `t` (0-1) across. Null for a picture. */
export const gradientTop = (css: string, t: number): RGBA | null => gradientAt(css, t, 0, 100, 100);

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

/** How far down its page `el` starts, scrolling aside: 0 for something at the very top. */
function pageTop(el: Element, win: Window): number {
  const local = zoomReportsLocal();
  let y = rectOf(el).top + win.scrollY;
  for (let n = el.parentElement; n && n.tagName !== "BODY" && n.tagName !== "HTML"; n = n.parentElement) y += n.scrollTop * (local ? zoomAt(n) : 1);
  return y;
}

/** Whether `el`, drawn at the point just under the strip, is part of "the page" there (see the top of this file). */
function isSurface(el: Element, y: number, stripH: number, win: Window): boolean {
  const r = rectOf(el), vw = win.innerWidth, vh = win.innerHeight;
  if (r.width < 2 || r.height < 2) return false;
  if (pinned(el)) return r.top <= y && (r.width >= vw * 0.6 || r.height >= vh * 0.5);
  if (r.height >= vh * 0.9) return true;
  // Something that starts at the very top of the page (a band, a header that scrolls away), however wide: the strip
  // copies each part across, so a band narrower than the screen is matched where it is and the page beside it.
  return pageTop(el, win) <= stripH + 2;
}

function opacityOf(el: Element): number {
  let o = 1, k = 0;
  for (let n: Element | null = el; n && k < 14; n = n.parentElement, k++) o *= Number(getComputedStyle(n).opacity || 1);
  return o;
}

/** What `doc` shows at (x, y), as the strip should copy it. */
function paintAt(doc: Document, x: number, y: number, stripH: number, depth = 0): Paint {
  const win = doc.defaultView || window;
  const layers: RGBA[] = [];
  const settle = (): Paint => {
    let out: RGBA = [0, 0, 0, 0];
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
  // Under something see-through (a sheet's dimmed backdrop, a frosted header) everything drawn there shows, cards too.
  let through = false;
  for (const el of doc.elementsFromPoint(x, y)) {
    if (el === doc.body || el === doc.documentElement) break;
    if (!through && !isSurface(el, y, stripH, win)) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "contents") continue;
    const alpha = opacityOf(el);
    if (alpha < 0.03) continue;
    if (el.tagName === "IFRAME" && depth < 2) {
      let inner: Document | null = null;
      try { inner = (el as HTMLIFrameElement).contentDocument; } catch { inner = null; }
      if (inner?.body) {
        const r = rectOf(el);
        const p = paintAt(inner, x - r.left, Math.max(0, y - r.top), stripH, depth + 1);
        if (p === "clear") return "clear";
        layers.push([p[0], p[1], p[2], p[3] * alpha]);
        if (p[3] * alpha >= 0.995) break;
        continue;
      }
    }
    if (MEDIA.has(el.tagName) || el.tagName.toLowerCase() === "svg") { if (through) continue; return "clear"; }
    const img = cs.backgroundImage;
    if (img && img !== "none") {
      const r = rectOf(el);
      // Several layers (a gradient over a picture): the top one decides, unless it's see-through.
      const g = gradientAt(topLevel(img)[0], r.width ? (x - r.left) / r.width : 0, r.height ? (y - r.top) / r.height : 0, r.width || 1, r.height || 1);
      if (!g) return "clear"; // a picture: let it show under the clock
      layers.push([g[0], g[1], g[2], g[3] * alpha]);
      if (g[3] * alpha >= 0.995) break;
      through = true;
    }
    const c = parseColor(cs.backgroundColor);
    if (c && c[3] > 0) {
      layers.push([c[0], c[1], c[2], c[3] * alpha]);
      if (c[3] * alpha >= 0.995) break;
      through = true;
    }
  }
  return settle();
}

const same = (a: Paint, b: Paint) => (a === "clear" || b === "clear" ? a === b : Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 4);
const css = (p: Paint) => (p === "clear" ? "transparent" : toHex(p));

/** The strip's background: one color, or hard-edged bands where the screen under it changes color (a side panel,
 *  a slide-aside menu, a split screen). */
export function measureStrip(doc: Document = document): { background: string; clock: Paint; top: Paint } | null {
  const win = doc.defaultView || window;
  memo = new Map();
  const stripH = stripHeight(doc);
  const vw = win.innerWidth;
  if (!stripH || !vw) return null;
  const y = Math.min(win.innerHeight - 1, stripH + 1);
  const at = (x: number) => paintAt(doc, Math.max(1, Math.min(vw - 1, x)), y, stripH);
  const coarse = [2, vw * 0.25, vw * 0.5, vw * 0.75, vw - 2].map((x) => ({ x, p: at(x) }));
  const clock = at(vw * 0.13);
  if (coarse.every((s) => same(s.p, coarse[0].p))) return { background: css(coarse[0].p), clock, top: coarse[0].p };
  // The screen changes color along the strip: sample every 12px, then find each edge to the pixel.
  const fine: { x: number; p: Paint }[] = [];
  for (let x = 1; x < vw; x += 12) fine.push({ x, p: at(x) });
  fine.push({ x: vw - 1, p: at(vw - 1) });
  const stops: string[] = [];
  let from = 0, cur = fine[0];
  for (let i = 1; i < fine.length; i++) {
    if (same(fine[i].p, cur.p)) continue;
    let lo = fine[i - 1].x, hi = fine[i].x;
    while (hi - lo > 1) { const mid = Math.round((lo + hi) / 2); if (same(at(mid), cur.p)) lo = mid; else hi = mid; }
    stops.push(`${css(cur.p)} ${from}px`, `${css(cur.p)} ${hi}px`);
    from = hi; cur = fine[i];
  }
  stops.push(`${css(cur.p)} ${from}px`, `${css(cur.p)} 100%`);
  // Many small steps: a gradient under the strip, so it follows the gradient instead of stepping.
  if (stops.length > 24) return { background: `linear-gradient(to right, ${fine.map((s) => `${css(s.p)} ${Math.round(s.x)}px`).join(", ")})`, clock, top: coarse[2].p };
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

let installed = false;
/** Starts painting the strip (main.tsx, Todo Super App only). Safe to call twice. */
export function installClockStrip(): void {
  if (installed || typeof document === "undefined") return;
  try { if (window.self !== window.top) return; } catch { return; } // a side of the split screen: the split screen paints it
  installed = true;
  const html = document.documentElement;
  let shown = "", style = "", busy = false, again = false, timer = 0, last = 0, changed = true, seeThrough = false, lastFull = 0;
  const probe = document.createElement("style");
  // While measuring, decorations that ignore taps (pointer-events: none) still count as what's drawn there.
  probe.textContent = "html.todo-edge *{pointer-events:auto!important}";
  probe.media = "not all";
  document.head.appendChild(probe);
  const full = () => { probe.media = "all"; try { return measureStrip(); } finally { probe.media = "not all"; } };
  const run = () => {
    timer = 0;
    if (busy) { again = true; return; }
    if (document.hidden || !html.classList.contains("todo-edge") || !document.body) return;
    busy = true; last = Date.now();
    try {
      // The quick look sees only what takes taps. After a change (not a scroll), and every so often, the full look
      // sees the decorations too; a screen where they make a difference gets the full look while it scrolls as well.
      let m: ReturnType<typeof measureStrip>;
      if ((seeThrough || changed) && last - lastFull > 900) {
        const quick = measureStrip();
        m = full();
        lastFull = last;
        seeThrough = !!m && !!quick && m.background !== quick.background;
        changed = false;
      } else if (seeThrough) {
        // A screen whose decorations change the color: it keeps the full look's color until the next full look.
        window.setTimeout(schedule, lastFull + 920 - last);
        return;
      } else {
        m = measureStrip();
        if (changed) window.setTimeout(schedule, lastFull + 920 - last); // the full look follows shortly
      }
      if (!m) return;
      if (m.background !== shown) {
        shown = m.background;
        html.style.setProperty("--clock-strip", m.background);
        html.setAttribute("data-clock-strip", m.background);
        html.classList.add("clock-painted");
      }
      const next = m.clock === "clear" ? style : isDark(m.clock) ? "DARK" : "LIGHT";
      if (next && next !== style) {
        style = next;
        // "DARK" is Capacitor's name for the style made for dark backgrounds (white text).
        if (isNativeApp()) void nativeCall(/statusbar/i, "StatusBar", "setStyle", { style: next }).catch(() => { style = ""; });
      }
    } catch { /* the next look tries again */ } finally {
      busy = false;
      if (again) { again = false; schedule(); }
    }
  };
  // At most every 90ms while things change or scroll, and once more after they stop.
  const schedule = () => {
    if (timer) return;
    timer = window.setTimeout(() => requestAnimationFrame(run), Math.max(16, last + 90 - Date.now()));
  };
  const change = () => { changed = true; schedule(); };
  new MutationObserver(change).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "hidden", "open", "src", "data-phone-look", "data-spot-top", "data-quiet-look", "data-screen"] });
  new MutationObserver(change).observe(html, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("scroll", schedule, { capture: true, passive: true });
  for (const ev of ["transitionend", "animationend", "resize", "load"]) window.addEventListener(ev, change, { capture: true, passive: true });
  for (const ev of ["hashchange", "popstate", "orientationchange"]) window.addEventListener(ev, change);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { shown = ""; style = ""; change(); } });
  // Anything that changed without telling (a font arriving, a CSS animation's last frame): a quick look now and then.
  window.setInterval(() => { if (!document.hidden) schedule(); }, 1500);
  change();
}
