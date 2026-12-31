// Sticky notes on any page (Dec 13, 2026, the owner: "add any sticky note on any page anywhere on arisetodo app and
// website iPad etc and then resize and edit"). A note belongs to the page it was made on (or to every page), sits where
// it was put on the screen (as a share of the width and height, so it lands in the same spot on a phone, an iPad or a
// computer), can be resized, edited, recolored, folded small and moved to every page. Saved to the account
// (/api/app-data/page-stickies), so they follow the person to every device. components/PageStickies.tsx draws them.

export type PageSticky = {
  id: string;
  /** The page it belongs to (pageKey), or "*" for every page. */
  page: string;
  text: string;
  color: string;
  /** Where its top-left corner sits: a share of the screen's width and height (0 to 1). */
  x: number; y: number;
  /** Its size in points. */
  w: number; h: number;
  /** Folded to a small tab. */
  min?: boolean;
  /** Last changed (ms), so the newest sits on top. */
  at: number;
};
export type PageStickies = { notes: PageSticky[]; /** The sticky note button on the edge of the screen. */ button: boolean; /** Where that button sits, a share of the height. */ tabY: number;
  /** And across, a share of the width: 1 is against the right edge, where it starts. It can be dragged anywhere (the
   *  owner, Dec 31, 2026: "allow user to move the note thing around virtually anywhere on the app and it saves where
   *  it was last put"). */ tabX: number };

export const STICKY_COLORS = ["#fde68a", "#fbcfe8", "#bfdbfe", "#bbf7d0", "#ddd6fe", "#fed7aa"] as const;
export const STICKY_MIN = { w: 140, h: 100 }, STICKY_MAX = { w: 520, h: 640 }, STICKY_DEFAULT = { w: 220, h: 180 };
export const MAX_STICKIES = 200;
const EVERY = "*";

const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const pageOk = (v: unknown): v is string => typeof v === "string" && (v === EVERY || /^[\w/:?=&.%-]{1,160}$/.test(v));

/** Where the button goes after a drag: kept on the screen, and snapped flat against the right edge when it's let go
 *  close to it (so it looks like the tab it started as). `left`/`top` are its new top-left corner in pixels. */
export function tabSpot(left: number, top: number, screen: { w: number; h: number }, size = { w: 44, h: 44 }): { tabX: number; tabY: number } {
  const room = Math.max(1, screen.w - size.w);
  const x = Math.max(0, Math.min(1, left / room));
  const y = Math.max(0.03, Math.min(0.97, (top + size.h / 2) / Math.max(1, screen.h)));
  return { tabX: x > 0.94 ? 1 : Math.round(x * 1000) / 1000, tabY: Math.round(y * 1000) / 1000 };
}

export function cleanPageStickies(raw: unknown): PageStickies {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const notes: PageSticky[] = [];
  for (const n of Array.isArray(r.notes) ? r.notes.slice(0, MAX_STICKIES) : []) {
    const id = typeof n?.id === "string" && /^[\w-]{1,40}$/.test(n.id) ? n.id : "";
    if (!id || !pageOk(n?.page) || notes.some((x) => x.id === id)) continue;
    notes.push({
      id, page: n.page, text: typeof n.text === "string" ? n.text.slice(0, 4000) : "",
      color: STICKY_COLORS.includes(n.color) ? n.color : STICKY_COLORS[0],
      x: num(n.x, 0, 0.98, 0.5), y: num(n.y, 0, 0.98, 0.2),
      w: Math.round(num(n.w, STICKY_MIN.w, STICKY_MAX.w, STICKY_DEFAULT.w)), h: Math.round(num(n.h, STICKY_MIN.h, STICKY_MAX.h, STICKY_DEFAULT.h)),
      ...(n.min ? { min: true } : {}), at: Math.round(num(n.at, 0, 9e15, 0)),
    });
  }
  return { notes, button: r.button !== false, tabY: num(r.tabY, 0.03, 0.97, 0.62), tabX: num(r.tabX, 0, 1, 1) };
}

/** Address bits that say which screen you're on; the rest (ids of a task being edited, a plan link…) don't. */
const PAGE_PARAMS = ["go", "app", "section", "tab", "mode", "page"];
/**
 * Which page an address is, as a short key: the path after "#" (or the site path) and the few query bits that pick a
 * screen. A hub that keeps its screen out of the address says which one it's on (`screen`), like "tasks" in LifeHub.
 */
export function pageKey(pathname: string, hash: string, screen?: string): string {
  const h = hash.replace(/^#/, "");
  const [path, query = ""] = (h || pathname || "/").split("?");
  const q = new URLSearchParams(query);
  const kept = PAGE_PARAMS.filter((k) => q.get(k)).map((k) => `${k}=${encodeURIComponent(q.get(k)!.slice(0, 40))}`);
  const base = (path || "/").replace(/\/+$/, "") || "/";
  return `${base}${kept.length ? `?${kept.join("&")}` : ""}${screen ? `:${screen.replace(/[^\w-]/g, "").slice(0, 40)}` : ""}`.slice(0, 160);
}

/** The notes on a page: its own, and the ones on every page, oldest first (so the newest draws on top). */
export const notesOn = (s: PageStickies, page: string) => s.notes.filter((n) => n.page === page || n.page === EVERY).sort((a, b) => a.at - b.at);

/** A new note on a page, near the middle of the screen (a little lower and to the side for each one already there). */
export function newSticky(s: PageStickies, page: string, id: string, now: number, screen: { w: number; h: number }): PageStickies {
  const here = notesOn(s, page).length;
  const w = Math.min(STICKY_DEFAULT.w, Math.max(STICKY_MIN.w, screen.w - 32)), h = STICKY_DEFAULT.h;
  const x = Math.max(0, Math.min(0.98, (screen.w - w) / 2 / Math.max(1, screen.w) + ((here % 4) * 18) / Math.max(1, screen.w)));
  const y = Math.max(0, Math.min(0.98, 0.18 + ((here % 5) * 24) / Math.max(1, screen.h)));
  const note: PageSticky = { id, page, text: "", color: STICKY_COLORS[here % STICKY_COLORS.length], x: round(x), y: round(y), w, h, at: now };
  return { ...s, notes: [...s.notes, note].slice(-MAX_STICKIES) };
}
const round = (n: number) => Math.round(n * 1000) / 1000;

export function changeSticky(s: PageStickies, id: string, patch: Partial<Omit<PageSticky, "id">>, now: number): PageStickies {
  return { ...s, notes: s.notes.map((n) => (n.id === id ? cleanPageStickies({ notes: [{ ...n, ...patch, at: now }] }).notes[0] ?? n : n)) };
}
export const removeSticky = (s: PageStickies, id: string): PageStickies => ({ ...s, notes: s.notes.filter((n) => n.id !== id) });

/**
 * Where a note is drawn on a screen of this size: kept fully on screen (a note made on a computer still shows whole on
 * a phone), and no bigger than the screen.
 */
export function placeOn(n: Pick<PageSticky, "x" | "y" | "w" | "h" | "min">, screen: { w: number; h: number }): { left: number; top: number; width: number; height: number } {
  const width = n.min ? Math.min(n.w, 160) : Math.min(n.w, Math.max(STICKY_MIN.w, screen.w - 16));
  const height = n.min ? 36 : Math.min(n.h, Math.max(STICKY_MIN.h, screen.h - 24));
  const left = Math.max(4, Math.min(screen.w - width - 4, n.x * screen.w));
  const top = Math.max(4, Math.min(screen.h - height - 4, n.y * screen.h));
  return { left: Math.round(left), top: Math.round(top), width: Math.round(width), height: Math.round(height) };
}
/** A note moved to (left, top) on this screen, saved as shares of it. */
export const movedTo = (left: number, top: number, screen: { w: number; h: number }) => ({ x: round(Math.max(0, Math.min(0.98, left / Math.max(1, screen.w)))), y: round(Math.max(0, Math.min(0.98, top / Math.max(1, screen.h)))) });
/** A note resized to (w, h) points, inside the limits. */
export const resizedTo = (w: number, h: number) => ({ w: Math.round(Math.min(STICKY_MAX.w, Math.max(STICKY_MIN.w, w))), h: Math.round(Math.min(STICKY_MAX.h, Math.max(STICKY_MIN.h, h))) });
export const EVERY_PAGE = EVERY;
