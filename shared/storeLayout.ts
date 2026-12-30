// The Plugin Store's layout, set by the admin on the server (the owner, Dec 28, 2026: "update the featured and layout
// of the plugin store when I want to", with no app update). It's data only: which plugin the top card shows, which
// collections (rows) Discover shows and in what order, how many, and which Plugin Maker plugins lead the "Made with
// Plugin Maker" row. It picks among plugins the app already has, or plugins made in Plugin Maker (data too), so it
// never turns on anything new in the app (App Store guidelines 2.5.2 and 2.3.1). It's the same for everyone,
// App Review included.
//
// New plugins themselves come from Plugin Maker: the admin makes one and sends it, and it's live for everyone at once
// (server/creatorStore.ts, the admin's own plugins skip the check queue).
import { DISCOVER_COLLECTIONS, type DiscoverCollection } from "./storeDiscover";

export type StoreLayout = {
  /** Store plugin id (or a collection id like "fit-water") for the big top card on Discover. */
  top?: string;
  /** The Discover rows, in order. None: the built-in ones (shared/storeDiscover.ts). */
  collections?: DiscoverCollection[];
  /** How many rows Discover shows (1 to 12). */
  rows?: number;
  /** Plugin Maker plugins (Marketplace ids) that come first in the "Made with Plugin Maker" row. */
  pinned?: string[];
  /** When it was last saved, so phones know it changed. */
  at?: number;
};
export const STORE_LAYOUT_KEY = "store_layout";
export const LAYOUT_LIMITS = { collections: 12, ids: 16, pinned: 24, text: 120 };

const str = (v: unknown, n = LAYOUT_LIMITS.text) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const ids = (v: unknown, n: number) => [...new Set((Array.isArray(v) ? v : []).map((x) => str(x, 80)).filter((x) => /^[\w:.-]+$/.test(x)))].slice(0, n);

/** A layout made safe to save and to show: unknown keys dropped, text trimmed, lists capped. */
export function cleanStoreLayout(raw: unknown): StoreLayout {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: StoreLayout = {};
  const top = str(r.top, 80); if (top && /^[\w:.-]+$/.test(top)) out.top = top;
  if (Array.isArray(r.collections)) {
    out.collections = r.collections.slice(0, LAYOUT_LIMITS.collections).map((c: any, i: number): DiscoverCollection | null => {
      const title = str(c?.title); const list = ids(c?.ids, LAYOUT_LIMITS.ids);
      if (!title || !list.length) return null;
      const months = (Array.isArray(c?.months) ? c.months : []).map(Number).filter((m: number) => Number.isInteger(m) && m >= 0 && m <= 11);
      return { id: str(c?.id, 40).replace(/[^\w-]/g, "") || `row-${i + 1}`, eyebrow: str(c?.eyebrow, 40) || "Collection", title, blurb: str(c?.blurb, 160), ids: list, ...(months.length ? { months: [...new Set(months)] as number[] } : {}) };
    }).filter((c): c is DiscoverCollection => !!c);
  }
  const rows = Number(r.rows); if (Number.isInteger(rows) && rows >= 1 && rows <= LAYOUT_LIMITS.collections) out.rows = rows;
  const pinned = ids(r.pinned, LAYOUT_LIMITS.pinned); if (pinned.length) out.pinned = pinned;
  const at = Number(r.at); if (Number.isFinite(at) && at > 0) out.at = at;
  return out;
}

/** The rows Discover uses: the admin's, or the built-in ones. */
export const layoutCollections = (l: StoreLayout | null | undefined): readonly DiscoverCollection[] => (l?.collections?.length ? l.collections : DISCOVER_COLLECTIONS);

/** "Made with Plugin Maker" plugins with the pinned ones first, in the pinned order. */
export function pinnedFirst<T extends { id: string }>(list: readonly T[], pinned: readonly string[] | undefined): T[] {
  if (!pinned?.length) return [...list];
  const at = (id: string) => { const i = pinned.indexOf(id); return i < 0 ? Infinity : i; };
  return list.map((p, i) => ({ p, i })).sort((a, b) => at(a.p.id) - at(b.p.id) || a.i - b.i).map((x) => x.p);
}
