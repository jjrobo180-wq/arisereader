// How an online quiz looks (the owner, Dec 1, 2026: "the ability for the teacher to change the theme, add their own
// background, kind of like Google Forms"): a header banner (one of the drawn ones, tinted with the quiz's color, or the
// teacher's own picture), the main color, the page behind, and a typeface. Kept in QuizSettings (shared/onlineQuiz.ts);
// drawn on the kid's page (client/src/pages/TakeQuiz.tsx) and in the teacher's live preview (OnlineQuizzes.tsx).
import { mix } from "./coachBrand";
import type { QuizSettings, QuizTheme } from "./onlineQuiz";

export const QUIZ_HEADERS = ["none", "notebook", "chalkboard", "waves", "confetti", "books", "science", "space", "mountains", "shapes", "pencils"] as const;
export type QuizHeader = (typeof QUIZ_HEADERS)[number] | "custom";
export const HEADER_LABEL: Record<QuizHeader, string> = { none: "No banner", notebook: "Notebook", chalkboard: "Chalkboard", waves: "Waves", confetti: "Confetti", books: "Books", science: "Science", space: "Space", mountains: "Mountains", shapes: "Shapes", pencils: "Pencils", custom: "Your picture" };

export const QUIZ_FONTS = ["clean", "rounded", "book", "chalk", "readable", "typewriter"] as const;
export type QuizFont = (typeof QUIZ_FONTS)[number];
export const FONT_INFO: Record<QuizFont, { label: string; stack: string }> = {
  clean: { label: "Clean", stack: `"Inter", "Segoe UI", system-ui, -apple-system, sans-serif` },
  rounded: { label: "Rounded", stack: `ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", "Arial Rounded MT Bold", system-ui, sans-serif` },
  book: { label: "Book", stack: `"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif` },
  chalk: { label: "Chalk", stack: `"Chalkboard SE", "Chalkboard", "Comic Neue", "Comic Sans MS", "Marker Felt", cursive` },
  readable: { label: "Easy to read", stack: `"Atkinson Hyperlegible", Verdana, Tahoma, "Segoe UI", sans-serif` },
  typewriter: { label: "Typewriter", stack: `"American Typewriter", "Courier Prime", "Courier New", Courier, monospace` },
};

/** Ready-made colors for the swatches (any color can be picked too). */
export const ACCENT_SWATCHES = ["#6d28d9", "#2563eb", "#0f766e", "#15803d", "#ca8a04", "#ea580c", "#e11d48", "#c026d3", "#334155", "#0f4c5c"] as const;
export const BACKGROUND_SWATCHES = ["", "#ffffff", "#f6f7fc", "#eef4ff", "#ecf7f1", "#fff7e8", "#fdf0f3", "#f3f0ff", "#eef2f3", "#1f2333"] as const;
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
/** The teacher's own picture: a JPEG, PNG or WebP, kept small (the page shrinks it to 1600×400 before saving). */
export const isHeaderImage = (v: unknown): v is string => typeof v === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 600_000;
/** Dark backgrounds get light words. */
export const isDark = (hex: string) => { if (!isHex(hex)) return false; const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 110; };

const svg = (body: string, bg: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 400" preserveAspectRatio="xMidYMid slice"><rect width="1600" height="400" fill="${bg}"/>${body}</svg>`;
/** A tiny repeatable "random" so each banner is the same every time. */
const rand = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

/** One drawn banner, as an SVG, in the quiz's color. */
export function headerSvg(id: QuizHeader, color: string): string {
  const c = isHex(color) ? color : "#6d28d9";
  const dark = mix(c, "#000000", 0.45), deep = mix(c, "#000000", 0.25), soft = mix(c, "#ffffff", 0.7), pale = mix(c, "#ffffff", 0.88), mid = mix(c, "#ffffff", 0.35);
  const r = rand(id.length * 977 + c.charCodeAt(2));
  switch (id) {
    case "notebook": {
      let lines = ""; for (let y = 70; y < 400; y += 38) lines += `<line x1="0" y1="${y}" x2="1600" y2="${y}" stroke="${soft}" stroke-width="3"/>`;
      let holes = ""; for (let y = 60; y < 400; y += 110) holes += `<circle cx="70" cy="${y}" r="18" fill="${pale}" stroke="${soft}" stroke-width="3"/>`;
      return svg(`${lines}<line x1="150" y1="0" x2="150" y2="400" stroke="#ef8a8a" stroke-width="4"/>${holes}
        <g transform="translate(1130 250) rotate(-22)"><rect width="320" height="34" rx="6" fill="${c}"/><rect x="250" width="44" height="34" fill="${dark}"/><polygon points="320,0 372,17 320,34" fill="#f1d3a1"/><polygon points="356,12 372,17 356,22" fill="${dark}"/><rect x="-26" width="30" height="34" rx="6" fill="#f2a5a5"/></g>
        <path d="M230 300 q60 -50 120 0 t120 0 t120 0" fill="none" stroke="${mid}" stroke-width="7" stroke-linecap="round"/>`, "#fffefa");
    }
    case "chalkboard": {
      const board = "#24433a", chalk = "rgba(255,255,255,.78)";
      return svg(`<rect x="0" y="0" width="1600" height="400" fill="${board}"/><rect x="0" y="372" width="1600" height="28" fill="#8a5a33"/><rect x="0" y="0" width="1600" height="14" fill="#8a5a33"/>
        <g fill="none" stroke="${chalk}" stroke-width="5" stroke-linecap="round" font-family="Chalkboard SE, Comic Sans MS, cursive" font-size="62">
        <text x="140" y="150" fill="${chalk}" stroke="none">a² + b² = c²</text><text x="760" y="120" fill="${chalk}" stroke="none">¾ = 0.75</text><text x="1180" y="250" fill="${chalk}" stroke="none">π ≈ 3.14</text>
        <polygon points="200,330 330,210 330,330"/><circle cx="560" cy="270" r="62"/><line x1="498" y1="270" x2="622" y2="270"/><path d="M820 300 q40 -90 80 0 t80 0"/></g>
        <rect x="1320" y="352" width="70" height="16" rx="4" fill="#ffffff"/><rect x="1410" y="350" width="90" height="20" rx="5" fill="${soft}"/>`, board);
    }
    case "waves": {
      const w = (y: number, a: number, fill: string) => `<path d="M0 ${y} C 260 ${y - a}, 540 ${y + a}, 800 ${y} S 1340 ${y - a}, 1600 ${y} V400 H0 Z" fill="${fill}"/>`;
      return svg(`${w(150, 60, soft)}${w(210, 70, mid)}${w(270, 55, c)}${w(330, 45, deep)}<circle cx="1360" cy="90" r="46" fill="#ffffff" opacity=".7"/>`, pale);
    }
    case "confetti": {
      let bits = "";
      const cols = [c, mid, dark, "#f5b942", "#f472b6", "#38bdf8"];
      for (let i = 0; i < 70; i++) {
        const x = Math.round(r() * 1600), y = Math.round(r() * 400), col = cols[i % cols.length], rot = Math.round(r() * 180), k = i % 3;
        bits += k === 0 ? `<circle cx="${x}" cy="${y}" r="${6 + Math.round(r() * 9)}" fill="${col}"/>` : k === 1 ? `<rect x="${x}" y="${y}" width="26" height="10" rx="5" fill="${col}" transform="rotate(${rot} ${x} ${y})"/>` : `<polygon points="${x},${y} ${x + 18},${y + 30} ${x - 18},${y + 30}" fill="${col}" transform="rotate(${rot} ${x} ${y})"/>`;
      }
      return svg(bits, pale);
    }
    case "books": {
      let x = 90, spines = "";
      const cols = [c, deep, mid, dark, "#e7b84b", soft, "#d9785f", c, mid, "#5b8db8"];
      while (x < 1520) {
        const w = 46 + Math.round(r() * 50), h = 170 + Math.round(r() * 140), col = cols[Math.floor(r() * cols.length)];
        const lean = r() < 0.12 ? -8 : 0;
        spines += `<g transform="rotate(${lean} ${x} 360)"><rect x="${x}" y="${360 - h}" width="${w}" height="${h}" rx="6" fill="${col}"/><rect x="${x + 8}" y="${380 - h}" width="${w - 16}" height="8" rx="3" fill="#ffffff" opacity=".45"/><rect x="${x + 8}" y="${330}" width="${w - 16}" height="6" rx="3" fill="#ffffff" opacity=".35"/></g>`;
        x += w + 6 + (r() < 0.15 ? 30 : 0);
      }
      return svg(`${spines}<rect x="40" y="360" width="1520" height="22" rx="4" fill="${dark}"/>`, pale);
    }
    case "science": {
      let bubbles = ""; for (let i = 0; i < 16; i++) bubbles += `<circle cx="${980 + Math.round(r() * 120)}" cy="${60 + Math.round(r() * 160)}" r="${5 + Math.round(r() * 10)}" fill="none" stroke="${mid}" stroke-width="4"/>`;
      return svg(`<g transform="translate(300 200)" fill="none" stroke="${c}" stroke-width="9"><ellipse rx="170" ry="58"/><ellipse rx="170" ry="58" transform="rotate(60)"/><ellipse rx="170" ry="58" transform="rotate(-60)"/></g><circle cx="300" cy="200" r="26" fill="${dark}"/>
        <path d="M960 120 h120 v40 l80 170 a30 30 0 0 1 -28 44 h-224 a30 30 0 0 1 -28 -44 l80 -170 z" fill="#ffffff" stroke="${dark}" stroke-width="8"/>
        <path d="M904 290 l44 -88 h144 l44 88 a24 24 0 0 1 -22 34 h-188 a24 24 0 0 1 -22 -34 z" fill="${mid}"/>${bubbles}
        <g fill="${soft}"><circle cx="620" cy="90" r="26"/><circle cx="700" cy="150" r="26"/><circle cx="640" cy="230" r="26"/></g><g stroke="${soft}" stroke-width="8"><line x1="620" y1="90" x2="700" y2="150"/><line x1="700" y1="150" x2="640" y2="230"/></g>
        <g fill="${deep}"><circle cx="1380" cy="130" r="32"/><circle cx="1460" cy="230" r="24"/><circle cx="1320" cy="270" r="20"/></g><g stroke="${deep}" stroke-width="7"><line x1="1380" y1="130" x2="1460" y2="230"/><line x1="1380" y1="130" x2="1320" y2="270"/></g>`, pale);
    }
    case "space": {
      const sky = mix(c, "#0b1026", 0.72);
      let stars = ""; for (let i = 0; i < 90; i++) stars += `<circle cx="${Math.round(r() * 1600)}" cy="${Math.round(r() * 400)}" r="${(r() * 2.6 + 0.8).toFixed(1)}" fill="#ffffff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
      return svg(`${stars}<circle cx="1240" cy="210" r="120" fill="${mid}"/><circle cx="1200" cy="170" r="22" fill="${soft}" opacity=".6"/><circle cx="1290" cy="250" r="14" fill="${soft}" opacity=".5"/>
        <ellipse cx="1240" cy="210" rx="210" ry="40" fill="none" stroke="${soft}" stroke-width="10" transform="rotate(-14 1240 210)"/><circle cx="260" cy="120" r="46" fill="#f5f1e6"/><circle cx="244" cy="108" r="9" fill="#e2dccb"/>
        <path d="M520 300 l60 -10 l-50 -30 z" fill="#ffffff" opacity=".85"/><line x1="440" y1="330" x2="520" y2="300" stroke="#ffffff" stroke-width="3" opacity=".5"/>`, sky);
    }
    case "mountains": {
      return svg(`<circle cx="1180" cy="130" r="70" fill="#ffd27a"/><path d="M0 330 L260 140 L430 260 L640 90 L900 300 L1100 170 L1350 320 L1600 200 V400 H0 Z" fill="${mid}"/>
        <path d="M640 90 L700 140 L668 132 L640 152 L612 132 L585 140 Z" fill="#ffffff" opacity=".85"/><path d="M0 370 L200 260 L420 350 L700 220 L980 360 L1240 250 L1600 340 V400 H0 Z" fill="${deep}"/>
        <path d="M0 400 L0 385 Q400 340 800 380 T1600 370 V400 Z" fill="${dark}"/>`, pale);
    }
    case "shapes": {
      let s = "";
      const cols = [c, mid, soft, deep];
      for (let row = 0; row < 4; row++) for (let col = 0; col < 16; col++) {
        const x = col * 100 + 50, y = row * 100 + 50, k = (row * 7 + col * 3) % 5, fill = cols[(row + col) % 4];
        s += k === 0 ? `<circle cx="${x}" cy="${y}" r="34" fill="${fill}"/>` : k === 1 ? `<rect x="${x - 32}" y="${y - 32}" width="64" height="64" rx="10" fill="${fill}"/>` : k === 2 ? `<polygon points="${x},${y - 36} ${x + 36},${y + 30} ${x - 36},${y + 30}" fill="${fill}"/>` : k === 3 ? `<path d="M${x - 34} ${y + 34} A 68 68 0 0 1 ${x + 34} ${y - 34} L ${x + 34} ${y + 34} Z" fill="${fill}"/>` : `<circle cx="${x}" cy="${y}" r="10" fill="${fill}"/>`;
      }
      return svg(s, pale);
    }
    case "pencils": {
      let p = "";
      const cols = [c, "#f5b942", deep, "#e46a6a", mid, "#5aa66a", "#5b8db8", c, "#f5b942", dark, "#e46a6a", mid];
      cols.forEach((col, i) => {
        const x = 70 + i * 128, len = 240 + ((i * 53) % 90), top = 400 - len;
        p += `<g transform="rotate(${(i % 2 ? 4 : -4)} ${x + 26} 400)"><rect x="${x}" y="${top + 50}" width="52" height="${len}" fill="${col}"/><rect x="${x + 17}" y="${top + 50}" width="18" height="${len}" fill="#ffffff" opacity=".18"/>
          <polygon points="${x},${top + 50} ${x + 52},${top + 50} ${x + 26},${top}" fill="#f1d3a1"/><polygon points="${x + 18},${top + 16} ${x + 34},${top + 16} ${x + 26},${top}" fill="${dark}"/></g>`;
      });
      return svg(p, pale);
    }
    default: return "";
  }
}
/** The banner as an image the page can show (a data: URL), or "" for none. */
export function headerUrl(id: QuizHeader, color: string, custom = ""): string {
  if (id === "custom") return isHeaderImage(custom) ? custom : "";
  const s = headerSvg(id, color);
  return s ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}` : "";
}

/** Each built-in theme's colors; a teacher's own color or page color takes over from them. */
export const THEME_COLORS: Record<QuizTheme, { dark: string; accent: string; soft: string; ground: string; label: string }> = {
  violet: { dark: "#3b1d7a", accent: "#6d28d9", soft: "#f3effe", ground: "#f6f7fc", label: "Violet" },
  teal: { dark: "#0f4c5c", accent: "#e36414", soft: "#e6f0f2", ground: "#eaf1f2", label: "Teal and orange" },
  blue: { dark: "#1e3a8a", accent: "#2563eb", soft: "#eaf1ff", ground: "#f1f5fb", label: "Blue" },
  green: { dark: "#14532d", accent: "#15803d", soft: "#e9f7ee", ground: "#f2f7f3", label: "Green" },
  rose: { dark: "#881337", accent: "#e11d48", soft: "#ffeef1", ground: "#fbf3f5", label: "Rose" },
  amber: { dark: "#78350f", accent: "#c2410c", soft: "#fff4e5", ground: "#fbf7ee", label: "Amber" },
  slate: { dark: "#0f172a", accent: "#334155", soft: "#eef1f5", ground: "#f4f5f7", label: "Slate" },
};
/** How much bigger the text is at each text size. */
export const ZOOM = { normal: 1, large: 1.15, xl: 1.32 } as const;
/** The quiz's colors: the teacher's own color and page (Design) or the theme's. */
export function quizColors(st: Pick<QuizSettings, "theme" | "accent" | "background">) {
  const t = THEME_COLORS[st.theme] || THEME_COLORS.violet;
  const c = st.accent ? { dark: mix(st.accent, "#000000", 0.45), accent: st.accent, soft: mix(st.accent, "#ffffff", 0.9), ground: mix(st.accent, "#ffffff", 0.94), label: "" } : t;
  return { ...c, ground: st.background || c.ground };
}
