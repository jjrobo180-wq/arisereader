// The plugin kit's surfaces for the page a plugin sits on (QuietKit.tsx QpPage). A plugin has no box of its own
// (qp.css; the owner, Dec 26, 2026: "the box around it should not exist, it should just blend in").
import type { CSSProperties } from "react";

export type RGB = [number, number, number];
export const rgbOf = (css: string): RGB | null => { const m = /rgba?\(([^)]+)\)/.exec(css); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return v.length > 3 && v[3] < 0.9 ? null : [v[0], v[1], v[2]]; };
const hexOf = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a: RGB, b: RGB, t: number) => hexOf(a.map((v, i) => v + (b[i] - v) * t));
export const lum = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The plugin's surfaces for the page it sits on. The plugin has no box of its own (qp.css): on a white page its
 *  buttons and panels are the usual soft grey; on a grey page (Spotlight, iPad, Original) they're white, like the
 *  iPhone's own settings; on a dark page (night, a dark theme) they're steps lighter than it. */
export function qpSurfaces(page: RGB | null, nightCss: boolean): CSSProperties | null {
  if (!page) return null;
  const black: RGB = [0, 0, 0], white: RGB = [255, 255, 255];
  if (lum(page) < 110) {
    if (nightCss) return null; // the hub's own night colors already suit it (qp.css)
    return { "--q-bg": hexOf(page), "--q-card": mix(page, white, 0.07), "--q-raised": mix(page, white, 0.1), "--q-sunk": mix(page, white, 0.14), "--q-hover": mix(page, white, 0.1),
      "--q-line": mix(page, white, 0.14), "--q-text": "#e3e3e1", "--q-strong": "#ffffff", "--q-muted": "#a1a1aa", "--q-faint": "#7f7e7b", "--q-ink": "#e3e3e1", "--q-ink-text": hexOf(page), colorScheme: "dark" } as CSSProperties;
  }
  if (Math.min(...page) >= 250 || nightCss) return null; // white: the usual surfaces
  return { "--q-card": "#ffffff", "--q-raised": "#ffffff", "--q-sunk": mix(page, black, 0.06), "--q-hover": mix(page, black, 0.04), "--q-line": mix(page, black, 0.08) } as CSSProperties;
}

