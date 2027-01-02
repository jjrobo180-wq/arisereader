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
  // Everything else in the store (the owner, Jan 1, 2027: "I want full access to change whatever on the plugin store
  // with a edit layout that looks just like the actual store"). Edited in the store itself, in Edit the store's
  // editing mode (client/src/components/plugin-store/StoreEdit.tsx). Still data only: it renames, orders, moves and
  // hides what the app already has, and never turns anything new on.
  /** New names, by a category's page ("premium", "games", "shelf:Family") or a shelf ("Super apps"). */
  names?: Record<string, string>;
  /** The categories' order, by page, in All categories and Categories. Ones not listed keep their place after these. */
  sections?: string[];
  /** Categories not shown. */
  hiddenSections?: string[];
  /** A plugin moved to another shelf of its own kind: plugin id to shelf. */
  shelfOf?: Record<string, string>;
  /** The order of plugins on a shelf: shelf to plugin ids, first to last. Plugins not listed follow them. */
  order?: Record<string, string[]>;
  /** Plugins not shown in the store (anyone who has one keeps it, and it still shows under Added). */
  hidden?: string[];
  /** A plugin's poster: a new name, line or color. */
  plugins?: Record<string, PosterEdit>;
};
export type PosterEdit = { name?: string; tagline?: string; color?: string };
export const STORE_LAYOUT_KEY = "store_layout";
export const LAYOUT_LIMITS = { collections: 24, ids: 30, pinned: 24, text: 120, names: 80, sections: 60, moved: 600, shelves: 80, onShelf: 400, hidden: 600, posters: 600 };
/** Names the store uses unless the admin picks another (the owner, Jan 1, 2027: "Get rid of 'super apps' it should be
 *  called Premium Plugins by Arise"). The shelf keeps its key, "Super apps", so every plugin and saved layout still finds it. */
export const BUILT_IN_NAMES: Readonly<Record<string, string>> = { "Super apps": "Premium Plugins by Arise" };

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
  const names = record(r.names, LAYOUT_LIMITS.names, (v) => str(v, 60) || null); if (names) out.names = names;
  const sections = keys(r.sections, LAYOUT_LIMITS.sections); if (sections.length) out.sections = sections;
  const hiddenSections = keys(r.hiddenSections, LAYOUT_LIMITS.sections); if (hiddenSections.length) out.hiddenSections = hiddenSections;
  const shelfOf = record(r.shelfOf, LAYOUT_LIMITS.moved, (v) => { const k = str(v, 80); return KEY.test(k) ? k : null; }, ID); if (shelfOf) out.shelfOf = shelfOf;
  const order = record(r.order, LAYOUT_LIMITS.shelves, (v) => { const l = ids(v, LAYOUT_LIMITS.onShelf); return l.length ? l : null; }); if (order) out.order = order;
  const hidden = ids(r.hidden, LAYOUT_LIMITS.hidden); if (hidden.length) out.hidden = hidden;
  const plugins = record(r.plugins, LAYOUT_LIMITS.posters, (v: any) => {
    const e: PosterEdit = {}; const name = str(v?.name, 60), tagline = str(v?.tagline, 160), color = str(v?.color, 7).toLowerCase();
    if (name) e.name = name; if (tagline) e.tagline = tagline; if (/^#[0-9a-f]{6}$/.test(color)) e.color = color;
    return Object.keys(e).length ? e : null;
  }, ID); if (plugins) out.plugins = plugins;
  return out;
}

/** A plugin id, or a shelf or category name ("Health & wellness", "shelf:Money & home"). */
const ID = /^[\w:.-]+$/;
const KEY = /^[\w:.&',+ -]+$/;
const keys = (v: unknown, n: number) => [...new Set((Array.isArray(v) ? v : []).map((x) => str(x, 80)).filter((x) => KEY.test(x)))].slice(0, n);
function record<V>(v: unknown, n: number, each: (x: unknown) => V | null, key = KEY): Record<string, V> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const out: Record<string, V> = {};
  for (const [k0, x] of Object.entries(v as Record<string, unknown>).slice(0, n)) {
    const k = str(k0, 80); if (!k || !key.test(k) || k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const val = each(x); if (val !== null) out[k] = val;
  }
  return Object.keys(out).length ? out : undefined;
}

/** What a shelf or category is called: the admin's name, else the built-in one, else its own. A category's page
 *  ("shelf:Family") and its shelf ("Family") share one name. */
export function shelfName(key: string, l: StoreLayout | null | undefined): string {
  const bare = key.replace(/^shelf:/, "");
  return l?.names?.[key] || l?.names?.[bare] || l?.names?.[`shelf:${bare}`] || BUILT_IN_NAMES[bare] || bare;
}

type Editable = { id: string; name: string; tagline: string; color: string; shelf?: string };
/** The store's plugins as the admin set them: each poster's name, line and color, moved to its shelf (only to one
 *  `shelvesOf` allows, so a mini plugin never lands with the premium ones), in each shelf's order. Hidden ones are
 *  left out, or kept and marked while the store is being edited. */
export function editedPlugins<T extends Editable>(list: readonly T[], l: StoreLayout | null | undefined, opts: { shelvesOf: (p: T) => readonly string[]; keepHidden?: boolean }): (T & { storeHidden?: boolean })[] {
  if (!l) return [...list];
  const hidden = new Set(l.hidden ?? []);
  let out = list.map((p): T & { storeHidden?: boolean } => {
    const e = l.plugins?.[p.id], to = l.shelfOf?.[p.id];
    const moved = to && to !== p.shelf && opts.shelvesOf(p).includes(to) ? to : undefined;
    const off = hidden.has(p.id);
    if (!e && !moved && !off) return p;
    return { ...p, ...(e?.name ? { name: e.name } : {}), ...(e?.tagline ? { tagline: e.tagline } : {}), ...(e?.color ? { color: e.color } : {}), ...(moved ? { shelf: moved } : {}), ...(off ? { storeHidden: true } : {}) };
  });
  if (!opts.keepHidden) out = out.filter((p) => !p.storeHidden);
  // Each shelf with an order: its plugins take that order, in the places they already had in the list.
  for (const [shelf, want] of Object.entries(l.order ?? {})) {
    const at = (id: string) => { const i = want.indexOf(id); return i < 0 ? Infinity : i; };
    const spots: number[] = []; out.forEach((p, i) => { if (p.shelf === shelf) spots.push(i); });
    const sorted = spots.map((i) => ({ p: out[i], i })).sort((a, b) => at(a.p.id) - at(b.p.id) || a.i - b.i).map((x) => x.p);
    spots.forEach((i, k) => { out[i] = sorted[k]; });
  }
  return out;
}

/** A shelf's plugins moved one place left (-1) or right (1): the new order to save for that shelf. */
export function nudge(ids: readonly string[], id: string, by: -1 | 1): string[] {
  const a = [...ids]; const i = a.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= a.length) return a;
  [a[i], a[j]] = [a[j], a[i]]; return a;
}

/** The categories in the admin's order and names, hidden ones left out (or kept and marked while editing). */
export function editedSections<S extends { page: string; name: string }>(list: readonly S[], l: StoreLayout | null | undefined, keepHidden = false): (S & { hidden?: boolean })[] {
  const want = l?.sections ?? [], off = new Set(l?.hiddenSections ?? []);
  const at = (p: string) => { const i = want.indexOf(p); return i < 0 ? Infinity : i; };
  return list.map((s, i) => ({ s, i })).sort((a, b) => at(a.s.page) - at(b.s.page) || a.i - b.i)
    .map(({ s }) => ({ ...s, name: l?.names?.[s.page] || (s.page.startsWith("shelf:") ? shelfName(s.page, l) : s.name), ...(off.has(s.page) ? { hidden: true } : {}) }))
    .filter((s) => keepHidden || !s.hidden);
}

/** The rows Discover uses: the admin's, or the built-in ones. */
export const layoutCollections = (l: StoreLayout | null | undefined): readonly DiscoverCollection[] => (l?.collections?.length ? l.collections : DISCOVER_COLLECTIONS);

/** "Made with Plugin Maker" plugins with the pinned ones first, in the pinned order. */
export function pinnedFirst<T extends { id: string }>(list: readonly T[], pinned: readonly string[] | undefined): T[] {
  if (!pinned?.length) return [...list];
  const at = (id: string) => { const i = pinned.indexOf(id); return i < 0 ? Infinity : i; };
  return list.map((p, i) => ({ p, i })).sort((a, b) => at(a.p.id) - at(b.p.id) || a.i - b.i).map((x) => x.p);
}
