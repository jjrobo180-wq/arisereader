// The Recipes library (Dec 14, 2026; 1,500 since Jan 1, 2027): recipes in every category, written for Arise, each with a real photo of
// the dish and some with a video from a well-known cook. Browse, search, open one, cook it, or save it to your own
// recipes (then it scales, shops and plans like any recipe you wrote).
//
// Photos: each recipe names the Wikipedia article about its dish (`wiki`); the server looks up that article's free
// photo on Wikimedia Commons and its credit (who took it, the license), once, and the app shows the credit under it
// (server/recipes.ts, `photoLookup`). Videos: the YouTube id of a real video, found when this was written, played in
// YouTube's own player (the same player route as trailers, /api/screen/player/:id).
// The recipes are data: they're in shared/recipeLibrary/*.ts and served by GET /api/recipes/library, so more can be
// added on the server without an app build.
import type { RecipeDraft } from "./recipes";
import { PART1 } from "./recipeLibrary/part1";
import { PHOTO_FILES } from "./recipeLibrary/photos";
import { PART2 } from "./recipeLibrary/part2";
import { PART3 } from "./recipeLibrary/part3";
import { PART4 } from "./recipeLibrary/part4";
import { PART5 } from "./recipeLibrary/part5";
import { PART6 } from "./recipeLibrary/part6";
import { PART7 } from "./recipeLibrary/part7";
import { PART8 } from "./recipeLibrary/part8";
import { PART9 } from "./recipeLibrary/part9";
import { PART10 } from "./recipeLibrary/part10";
import { PART11 } from "./recipeLibrary/part11";
import { PART12 } from "./recipeLibrary/part12";
import { PART13 } from "./recipeLibrary/part13";
import { PART14 } from "./recipeLibrary/part14";
import { PART15 } from "./recipeLibrary/part15";
import { PART16 } from "./recipeLibrary/part16";
import { PART17 } from "./recipeLibrary/part17";
import { PART18 } from "./recipeLibrary/part18";
import { PART19 } from "./recipeLibrary/part19";
import { PART20 } from "./recipeLibrary/part20";
import { PART21 } from "./recipeLibrary/part21";
import { PART22 } from "./recipeLibrary/part22";

export const LIBRARY_CATEGORIES = [
  "Breakfast", "Lunch", "Chicken", "Beef", "Pork & lamb", "Seafood", "Vegetarian", "Pasta & noodles", "Rice & grains",
  "Soups & stews", "Salads", "Sides", "Appetizers & snacks", "Sauces & dips", "Bread & baking", "Desserts", "Drinks",
] as const;
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** A photo's credit, as Wikimedia Commons gives it. */
export type PhotoCredit = { src: string; by: string; license: string; page: string };
export type LibraryVideo = { id: string; by: string };
export type LibraryRecipe = {
  id: string; title: string; category: LibraryCategory; cuisine: string; minutes: number; servings: number;
  /** The English Wikipedia article about the dish, whose photo is shown. */
  wiki: string;
  /** A photo picked on Commons (shared/recipeLibrary/photos.ts) when the article's isn't the dish. */
  file?: string;
  ingredients: string[]; steps: string[]; tags: string[];
  video?: LibraryVideo;
  /** Filled in by the server. */
  photo?: PhotoCredit;
};

/** One recipe, written compactly: ingredients and steps are separated by "|", tags by ",". */
export type RecipeRow = [id: string, title: string, category: LibraryCategory, cuisine: string, minutes: number, servings: number, wiki: string, ingredients: string, steps: string, tags?: string];

/** Videos from well-known cooks, by recipe id. Every id was found on YouTube, under that cook's video of the dish. */
export const LIBRARY_VIDEOS: Record<string, LibraryVideo> = {
  "spaghetti-carbonara": { id: "qoHnwOHLiMk", by: "Babish Culinary Universe" },
  "scrambled-eggs": { id: "VhJFyyukAzA", by: "Gordon Ramsay on Good Morning America" },
  "new-york-pizza": { id: "j_pNxyr1GM0", by: "Joshua Weissman" },
  "smash-burgers": { id: "VOQeRJHkP40", by: "J. Kenji López-Alt, NYT Cooking" },
  "oklahoma-onion-burgers": { id: "n-uh21ywBkA", by: "J. Kenji López-Alt, NYT Cooking" },
  "chocolate-chip-cookies": { id: "loqCY9b7aec", by: "Preppy Kitchen" },
  "chicken-tikka-masala": { id: "NshiJSNBWNs", by: "Chef John, Food Wishes" },
  "bibimbap": { id: "6KCWzRfFyr4", by: "Maangchi" },
  "beef-bulgogi": { id: "3qBjL_HGvco", by: "Maangchi" },
  "kimbap": { id: "Y-Y9CXGRJPU", by: "Maangchi" },
  "pad-thai": { id: "kBBnBF3sOws", by: "Pailin's Kitchen" },
  "drunken-noodles": { id: "5ppKNWL80eI", by: "Pailin's Kitchen" },
  "beef-wellington": { id: "TE2omM_NoXU", by: "Gordon Ramsay" },
  "pan-seared-steak": { id: "AmC9SmCBUj4", by: "Gordon Ramsay" },
  "mapo-tofu": { id: "ZfsZwwrTFD4", by: "Chinese Cooking Demystified" },
  "banana-bread": { id: "NLbx0d6sTZk", by: "Preppy Kitchen" },
  "lasagna": { id: "BFrkRFgHLVk", by: "Chef John, Food Wishes" },
  "guacamole": { id: "VUz3wG0Wzws", by: "Rick Bayless" },
  "no-knead-bread": { id: "13Ah9ES2yTU", by: "Mark Bittman and Jim Lahey, The New York Times" },
  "baklava": { id: "OkzpwHodaAs", by: "Babish Culinary Universe" },
  "tiramisu": { id: "87V4nizNJiE", by: "Preppy Kitchen" },
  "falafel": { id: "foB6bxhZYF0", by: "Chef John, Food Wishes" },
  "french-onion-soup": { id: "Ptauy20rLjg", by: "Chef John, Food Wishes" },
  "classic-cheesecake": { id: "tpsywnPNDsw", by: "Preppy Kitchen" },
  "shakshuka": { id: "ifWWRZSWS18", by: "Chef John, Food Wishes" },
  "chicken-pho": { id: "4CJuYb-IEkE", by: "Andrea Nguyen" },
  "apple-pie": { id: "PzFo8G6YNz0", by: "Preppy Kitchen" },
  "fudgy-brownies": { id: "X9hKRIQ3uxc", by: "Preppy Kitchen" },
  "jollof-rice": { id: "z4tNAyRdo70", by: "Sisi Jemimah" },
  "chicken-adobo": { id: "FWjp0ieChzs", by: "Panlasang Pinoy" },
};

const split = (s: string, by: string) => s.split(by).map((x) => x.trim()).filter(Boolean);
export function fromRow(r: RecipeRow): LibraryRecipe {
  const [id, title, category, cuisine, minutes, servings, wiki, ingredients, steps, tags = ""] = r;
  const t = split(tags, ",");
  if (minutes <= 30 && !t.includes("30 minutes")) t.push("30 minutes");
  const v = LIBRARY_VIDEOS[id];
  return { id, title, category, cuisine, minutes, servings, wiki, ...(PHOTO_FILES[id] ? { file: PHOTO_FILES[id] } : {}), ingredients: split(ingredients, "|"), steps: split(steps, "|"), tags: t, ...(v ? { video: v } : {}) };
}

let all: LibraryRecipe[] | null = null;
/** Every recipe in the library. */
export function libraryRecipes(): LibraryRecipe[] {
  if (!all) all = [...PART1, ...PART2, ...PART3, ...PART4, ...PART5, ...PART6, ...PART7, ...PART8, ...PART9, ...PART10, ...PART11, ...PART12, ...PART13, ...PART14, ...PART15, ...PART16, ...PART17, ...PART18, ...PART19, ...PART20, ...PART21, ...PART22].map(fromRow);
  return all;
}

export type LibraryFilter = { query?: string; category?: LibraryCategory | "All"; cuisine?: string; tag?: string; video?: boolean };
const words = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
/** Recipes that match: every word of the search in the title, cuisine, tags or ingredients; title matches first. */
export function searchLibrary(list: LibraryRecipe[], f: LibraryFilter): LibraryRecipe[] {
  const q = words(f.query ?? "");
  const out: { r: LibraryRecipe; s: number }[] = [];
  for (const r of list) {
    if (f.category && f.category !== "All" && r.category !== f.category) continue;
    if (f.cuisine && r.cuisine !== f.cuisine) continue;
    if (f.tag && !r.tags.includes(f.tag)) continue;
    if (f.video && !r.video) continue;
    if (!q.length) { out.push({ r, s: r.video ? 1 : 0 }); continue; }
    const title = words(r.title).join(" "), rest = words(`${r.cuisine} ${r.category} ${r.tags.join(" ")} ${r.ingredients.join(" ")}`).join(" ");
    let s = 0, ok = true;
    for (const w of q) { if (` ${title} `.includes(` ${w}`)) s += 3; else if (` ${rest} `.includes(` ${w}`)) s += 1; else { ok = false; break; } }
    if (ok) out.push({ r, s });
  }
  return out.sort((a, b) => b.s - a.s || a.r.title.localeCompare(b.r.title)).map((x) => x.r);
}

/** The cuisines in the library, most recipes first. */
export function libraryCuisines(list: LibraryRecipe[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of list) m.set(r.cuisine, (m.get(r.cuisine) ?? 0) + 1);
  return Array.from(m, ([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** A library recipe as one of your own: the photo, steps one per line, the video as its source, credits in the notes. */
export function libraryToDraft(r: LibraryRecipe): RecipeDraft {
  return {
    title: r.title, ingredients: [...r.ingredients], steps: r.steps.join("\n"), servings: r.servings, minutes: r.minutes,
    tags: Array.from(new Set([r.category, ...r.tags.filter((t) => t !== "30 minutes")])).join(", "),
    ...(r.photo ? { photo: r.photo.src } : {}),
    // The video's address is the source (the recipe page shows it as a link); the credits go in the notes.
    ...(r.video ? { source: `https://www.youtube.com/watch?v=${r.video.id}` } : {}),
    notes: [`From the Arise recipe library.`, r.video ? `Video by ${r.video.by}.` : "", r.photo ? `Photo: ${r.photo.by}, ${r.photo.license}, Wikimedia Commons.` : ""].filter(Boolean).join(" "),
  };
}

/** A recipe for today, the same for everyone all day. */
export function recipeOfTheDay(list: LibraryRecipe[], date: string): LibraryRecipe | null {
  if (!list.length) return null;
  const n = [...date].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return list[n % list.length];
}

// ── Photos from Wikimedia Commons (looked up by the server, or by the app when the server couldn't) ──

const WIKI_API = "https://en.wikipedia.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const WIKI_PICTURE = /^https:\/\/(thumb|upload)\.wikimedia\.org\//;
const FREE_LICENSE = /^(cc|public domain|pd|cc0|gfdl|attribution|no restrictions|copyrighted free use)/i;
const plain = (html: unknown) => String(html ?? "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

/** Each Wikipedia article's free photo, with who took it and its license. Articles without a free photo are left out. */
export async function lookupPhotos(titles: string[], getJson: (url: string) => Promise<any>, opts: { cors?: boolean; onError?: (e: unknown) => void } = {}): Promise<Map<string, PhotoCredit>> {
  // A web page or the iPhone app asks with origin=* (Wikimedia's anonymous CORS); the server needn't.
  const cors = opts.cors ? "&origin=*" : "";
  const out = new Map<string, PhotoCredit>();
  // Wikipedia answers a big query in parts: each part ends with "continue", whose values ask for the next one.
  // (Reading only the first part left 433 of the 500 recipes without a photo.) Every part's pages are merged.
  const queryAll = async (url: string) => {
    const parts: any[] = [];
    let more: Record<string, string> | null = {};
    for (let n = 0; more && n < 25; n++) {
      const extra: string = Object.entries(more).map(([k, v]) => `&${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("");
      const data = await getJson(url + extra);
      parts.push(data);
      more = data?.continue && typeof data.continue === "object" ? data.continue : null;
    }
    const q = { normalized: [] as any[], redirects: [] as any[], pages: new Map<string, any>() };
    for (const d of parts) {
      q.normalized.push(...(d?.query?.normalized ?? [])); q.redirects.push(...(d?.query?.redirects ?? []));
      for (const p of d?.query?.pages ?? []) if (p?.title) q.pages.set(p.title, { ...q.pages.get(p.title), ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) });
    }
    return q;
  };
  const thumbs = new Map<string, { src: string; file: string; page: string }>();
  // "File:Name.jpg" asks for that Commons file itself; anything else is a Wikipedia article (its lead photo).
  const direct = Array.from(new Set(titles.filter((t) => t.startsWith("File:"))));
  const unique = Array.from(new Set(titles.filter((t) => !t.startsWith("File:"))));
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    let q: Awaited<ReturnType<typeof queryAll>>;
    try { q = await queryAll(`${WIKI_API}?action=query${cors}&format=json&formatversion=2&redirects=1&prop=pageimages&piprop=thumbnail%7Cname&pithumbsize=960&pilicense=free&pilimit=50&titles=${encodeURIComponent(chunk.join("|"))}`); }
    catch (e) { opts.onError?.(e); continue; }
    const hop = new Map<string, string>();
    for (const n of [...q.normalized, ...q.redirects]) if (n?.from && n?.to) hop.set(n.from, n.to);
    const pages = q.pages;
    for (const t of chunk) {
      let name = t; for (let k = 0; k < 4 && hop.has(name); k++) name = hop.get(name)!;
      const p = pages.get(name);
      // Wikimedia's own picture hosts only: thumb.wikimedia.org now (Dec 2026), upload.wikimedia.org before. Its
      // tracking query (utm_...) is dropped.
      if (p?.thumbnail?.source && p?.pageimage && WIKI_PICTURE.test(p.thumbnail.source)) thumbs.set(t, { src: String(p.thumbnail.source).replace(/\?utm_[^#]*$/, ""), file: String(p.pageimage), page: String(p.title) });
    }
  }
  const key = (f: string) => f.replace(/^File:/, "").replace(/ /g, "_");
  const files = Array.from(new Set([...Array.from(thumbs.values(), (v) => v.file), ...direct.map(key)]));
  const credit = new Map<string, { by: string; license: string; page: string; src: string }>();
  for (let i = 0; i < files.length; i += 25) {
    const chunk = files.slice(i, i + 25).map((f) => `File:${f.replace(/_/g, " ")}`);
    let q: Awaited<ReturnType<typeof queryAll>>;
    try { q = await queryAll(`${COMMONS_API}?action=query${cors}&format=json&formatversion=2&prop=imageinfo&iiprop=extmetadata%7Curl&iiurlwidth=960&iiextmetadatafilter=Artist%7CLicenseShortName&titles=${encodeURIComponent(chunk.join("|"))}`); }
    catch (e) { opts.onError?.(e); continue; }
    const back = new Map<string, string>();
    for (const n of q.normalized) if (n?.from && n?.to) back.set(n.to, n.from);
    for (const p of q.pages.values()) {
      const info = p?.imageinfo?.[0]; if (!info) continue;
      const license = plain(info.extmetadata?.LicenseShortName?.value);
      if (!FREE_LICENSE.test(license)) continue;
      const title = back.get(p.title) ?? p.title;
      credit.set(key(String(title)), { by: plain(info.extmetadata?.Artist?.value).slice(0, 80) || "Wikimedia Commons", license: license.slice(0, 40), page: String(info.descriptionurl ?? ""),
        src: String(info.thumburl ?? info.url ?? "").replace(/\?utm_[^#]*$/, "") });
    }
  }
  const onCommons = (c?: { page: string }) => !!c && /^https:\/\/commons\.wikimedia\.org\//.test(c.page);
  for (const [t, th] of thumbs) {
    const c = credit.get(key(th.file));
    if (c && onCommons(c)) out.set(t, { src: th.src, by: c.by, license: c.license, page: c.page });
  }
  for (const t of direct) {
    const c = credit.get(key(t));
    if (c && onCommons(c) && WIKI_PICTURE.test(c.src)) out.set(t, { src: c.src, by: c.by, license: c.license, page: c.page });
  }
  return out;
}

/** A YouTube video's own thumbnail: hq720 (1280x720) is there for HD videos; mq (320x180) for every video. Both 16:9. */
export const videoThumb = (id: string, size: "hq720" | "mq" = "hq720") => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/${size === "hq720" ? "hq720" : "mqdefault"}.jpg`;

/** What to look up for a recipe's photo: its picked Commons file, if it has one, and its article. */
export const photoKeys = (r: LibraryRecipe): string[] => (r.file ? [`File:${r.file}`, r.wiki] : [r.wiki]);

/** A recipe's photo among those found: the picked file first, else the article's. */
export function photoFor(r: LibraryRecipe, photos: Map<string, PhotoCredit> | Record<string, PhotoCredit>): PhotoCredit | undefined {
  const get = (k: string) => (photos instanceof Map ? photos.get(k) : photos[k]);
  for (const k of photoKeys(r)) { const p = get(k); if (p) return p; }
  return undefined;
}

/** What the library shows (the owner, Jan 1, 2027: every recipe with a real picture of it): once the photos have been
 *  looked up (most were found), only recipes with a photo of their own (or a video) are shown, and a photo already
 *  shown for an earlier recipe isn't shown again for another dish. If the lookup found few or none (Wikipedia down),
 *  everything is shown, so the library still works, and the photos fill in later. */
export function showable<T extends { photo?: { src: string }; video?: unknown }>(list: T[]): T[] {
  const withPhoto = list.filter((r) => r.photo?.src).length;
  if (withPhoto < list.length * 0.6) return list;
  const used = new Set<string>();
  return list.filter((r) => {
    if (!r.photo?.src) return !!r.video;
    if (used.has(r.photo.src)) return false;
    used.add(r.photo.src); return true;
  });
}

/** The recipes with the photos found for them (ones that already have a photo keep it). */
export function withPhotos(list: LibraryRecipe[], photos: Map<string, PhotoCredit> | Record<string, PhotoCredit>): LibraryRecipe[] {
  return list.map((r) => { if (r.photo) return r; const p = photoFor(r, photos); return p ? { ...r, photo: p } : r; });
}
