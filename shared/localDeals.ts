// Arise Local's deals, coupons and savings (Dec 13, 2026, the owner: "add on to arise local things like coupons and
// savings like Groupon"). Shared by the server (server/local.ts) and the app (components/local/LocalApp.tsx).
//
//   Deals:   a business posts its own offer (title, price and the usual price or % off, terms, when it ends, a
//            limit). Real offers only: whoever posts says they are the business or have its OK, and anyone can
//            report one. Three reports hide it until the admin looks.
//   Coupons: codes people found, for a store or a site. Anyone says "worked" or "didn't work"; the best go first.
//   Yours:   deals and coupons you saved, "I used it" with what you saved, a running total, and what's ending soon.
// Nothing here is made up: Local shows only what people and businesses post.
import { isLocalCat, type LocalCat } from "./local";

export const DEAL_LIMITS = { title: 80, business: 80, terms: 600, code: 40, url: 300, limit: 80, what: 140, reason: 200 } as const;
/** Reports that hide a deal or coupon until the admin looks. */
export const AUTO_HIDE_REPORTS = 3;
/** "Ending soon": this many days or fewer left. */
export const SOON_DAYS = 3;

export type Deal = {
  id: string; kind: "deal";
  business: string; placeId?: string; cat: LocalCat; lat?: number; lon?: number;
  title: string; terms: string;
  /** In cents. A deal has a price and what it usually costs, or a percent off, or both. */
  price?: number; was?: number; pctOff?: number;
  code?: string; url?: string;
  /** Dates as YYYY-MM-DD. */
  starts?: string; expires: string;
  limit?: string;
  postedBy: string; mine?: boolean; createdAt: string; km?: number;
};
export type Coupon = {
  id: string; kind: "coupon";
  store: string; code: string; what: string; url?: string; expires?: string; cat?: LocalCat;
  works: number; fails: number; myVote?: 1 | -1 | 0;
  postedBy: string; mine?: boolean; createdAt: string;
};

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cents = (v: unknown): number | undefined => {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Math.round(Number(String(v).replace(/[$,\s]/g, "")) * 100);
  return Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? n : undefined;
};
const cleanUrl = (v: unknown): string | undefined => {
  const u = text(v, DEAL_LIMITS.url);
  if (!u) return undefined;
  const full = /^https?:\/\//i.test(u) ? u : `https://${u}`;
  try { const x = new URL(full); return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.toString() : undefined; } catch { return undefined; }
};
const cleanCode = (v: unknown) => text(v, DEAL_LIMITS.code).replace(/\s+/g, "").toUpperCase();

/** Days from `today` to `day` (0 = today, negative = past). */
export function daysLeft(day: string, today: string): number {
  return Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}
export const isExpired = (day: string | undefined, today: string) => !!day && daysLeft(day, today) < 0;
export const endsSoon = (day: string | undefined, today: string) => !!day && daysLeft(day, today) >= 0 && daysLeft(day, today) <= SOON_DAYS;
/** "Ends today", "Ends tomorrow", "4 days left", "Ended". */
export function endsText(day: string | undefined, today: string): string {
  if (!day) return "";
  const n = daysLeft(day, today);
  return n < 0 ? "Ended" : n === 0 ? "Ends today" : n === 1 ? "Ends tomorrow" : n <= 14 ? `${n} days left` : `Until ${new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
}

export type DealInput = Omit<Deal, "id" | "kind" | "postedBy" | "mine" | "createdAt" | "km">;
/** What someone posted, cleaned, or why it can't be posted. */
export function cleanDealInput(raw: any, today: string): { deal: DealInput } | { error: string } {
  const r = raw && typeof raw === "object" ? raw : {};
  if (r.owner !== true) return { error: "Only the business (or someone with its OK) can post its deal. Tick the box to say that's you." };
  const business = text(r.business, DEAL_LIMITS.business), title = text(r.title, DEAL_LIMITS.title);
  if (business.length < 2) return { error: "Add the business's name." };
  if (title.length < 3) return { error: "Say what the deal is." };
  const price = cents(r.price), was = cents(r.was);
  const pct = r.pctOff === undefined || r.pctOff === null || r.pctOff === "" ? undefined : Math.round(Number(r.pctOff));
  if (pct !== undefined && !(pct >= 1 && pct <= 95)) return { error: "Percent off is from 1 to 95." };
  if (price !== undefined && was !== undefined && was <= price) return { error: "The usual price has to be more than the deal price." };
  if (pct === undefined && !(price !== undefined && was !== undefined)) return { error: "Add the deal price and the usual price, or a percent off." };
  if (!isDay(r.expires)) return { error: "Pick when the deal ends." };
  if (daysLeft(r.expires, today) < 0) return { error: "That end date has already passed." };
  if (daysLeft(r.expires, today) > 366) return { error: "Deals can run up to a year." };
  const starts = isDay(r.starts) ? r.starts : undefined;
  if (starts && daysLeft(r.expires, starts) < 0) return { error: "The deal has to end after it starts." };
  const lat = Number(r.lat), lon = Number(r.lon);
  const at = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : {};
  return { deal: {
    business, title, terms: text(r.terms, DEAL_LIMITS.terms), cat: isLocalCat(r.cat) ? r.cat : "shopping",
    ...(typeof r.placeId === "string" && /^osm:[nwr]\d{1,15}$/.test(r.placeId) ? { placeId: r.placeId } : {}),
    ...at, ...(price !== undefined ? { price } : {}), ...(was !== undefined ? { was } : {}), ...(pct !== undefined ? { pctOff: pct } : {}),
    ...(cleanCode(r.code) ? { code: cleanCode(r.code) } : {}), ...(cleanUrl(r.url) ? { url: cleanUrl(r.url) } : {}),
    ...(starts ? { starts } : {}), expires: r.expires, ...(text(r.limit, DEAL_LIMITS.limit) ? { limit: text(r.limit, DEAL_LIMITS.limit) } : {}),
  } };
}

export type CouponInput = Omit<Coupon, "id" | "kind" | "works" | "fails" | "myVote" | "postedBy" | "mine" | "createdAt">;
export function cleanCouponInput(raw: any, today: string): { coupon: CouponInput } | { error: string } {
  const r = raw && typeof raw === "object" ? raw : {};
  const store = text(r.store, DEAL_LIMITS.business), code = cleanCode(r.code), what = text(r.what, DEAL_LIMITS.what);
  if (store.length < 2) return { error: "Add the store or site." };
  if (code.length < 2) return { error: "Add the code." };
  if (what.length < 3) return { error: "Say what it gets you, like “20% off orders over $50”." };
  if (r.expires && !isDay(r.expires)) return { error: "Pick a real end date, or leave it empty." };
  if (isDay(r.expires) && daysLeft(r.expires, today) < 0) return { error: "That code has already ended." };
  return { coupon: { store, code, what, ...(cleanUrl(r.url) ? { url: cleanUrl(r.url) } : {}), ...(isDay(r.expires) ? { expires: r.expires } : {}), ...(isLocalCat(r.cat) ? { cat: r.cat } : {}) } };
}

/** What one use of a deal saves, in cents, when the deal says (usual price minus deal price, or % of the usual price). */
export function dealSaves(d: Pick<Deal, "price" | "was" | "pctOff">): number | undefined {
  if (d.was !== undefined && d.price !== undefined) return d.was - d.price;
  if (d.was !== undefined && d.pctOff !== undefined) return Math.round((d.was * d.pctOff) / 100);
  return undefined;
}
/** "40% off", worked out from the prices when it isn't given. */
export function offText(d: Pick<Deal, "price" | "was" | "pctOff">): string {
  if (d.pctOff !== undefined) return `${d.pctOff}% off`;
  if (d.was && d.price !== undefined) return `${Math.round(((d.was - d.price) / d.was) * 100)}% off`;
  return "";
}
export const money = (c: number) => `$${(c / 100).toFixed(c % 100 === 0 ? 0 : 2)}`;

/** How sure we are a coupon works: the lower edge of the Wilson interval, so 9 of 10 beats 1 of 1. */
export function couponScore(works: number, fails: number): number {
  const n = works + fails;
  if (!n) return 0;
  const z = 1.96, p = works / n;
  return (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
}
export function couponLabel(c: Pick<Coupon, "works" | "fails">): string {
  const n = c.works + c.fails;
  return n ? `Worked for ${c.works} of ${n}` : "Not tried yet";
}
/** Codes still running, the surest first, then the newest. */
export function rankCoupons<T extends Pick<Coupon, "works" | "fails" | "expires" | "createdAt">>(list: T[], today: string): T[] {
  return list.filter((c) => !isExpired(c.expires, today))
    .sort((a, b) => couponScore(b.works, b.fails) - couponScore(a.works, a.fails) || b.createdAt.localeCompare(a.createdAt));
}
export type DealSort = "near" | "ending" | "saves" | "new";
/** Deals still running, in the order asked. */
export function rankDeals<T extends Pick<Deal, "expires" | "starts" | "km" | "price" | "was" | "pctOff" | "createdAt">>(list: T[], today: string, sort: DealSort = "near"): T[] {
  const live = list.filter((d) => !isExpired(d.expires, today) && !(d.starts && daysLeft(d.starts, today) > 0));
  const by: Record<DealSort, (a: T, b: T) => number> = {
    near: (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9) || a.expires.localeCompare(b.expires),
    ending: (a, b) => a.expires.localeCompare(b.expires),
    saves: (a, b) => (dealSaves(b) ?? (b.pctOff ?? 0)) - (dealSaves(a) ?? (a.pctOff ?? 0)),
    new: (a, b) => b.createdAt.localeCompare(a.createdAt),
  };
  return [...live].sort(by[sort]);
}

// ─── Yours (kept with your Local data) ───────────────────────────────────────
export type SavedOffer = { id: string; kind: "deal" | "coupon"; title: string; where: string; expires?: string; code?: string; savedAt: string };
export type UsedOffer = { id: string; kind: "deal" | "coupon" | "own"; title: string; where: string; saved: number; date: string };

export function cleanSavedOffers(raw: unknown): SavedOffer[] {
  return (Array.isArray(raw) ? raw : []).filter((s: any) => s && typeof s.id === "string" && (s.kind === "deal" || s.kind === "coupon")).slice(0, 300).map((s: any) => ({
    id: s.id.slice(0, 60), kind: s.kind, title: text(s.title, DEAL_LIMITS.title), where: text(s.where, DEAL_LIMITS.business),
    ...(isDay(s.expires) ? { expires: s.expires } : {}), ...(cleanCode(s.code) ? { code: cleanCode(s.code) } : {}), savedAt: typeof s.savedAt === "string" ? s.savedAt.slice(0, 30) : "",
  }));
}
export function cleanUsedOffers(raw: unknown): UsedOffer[] {
  return (Array.isArray(raw) ? raw : []).filter((u: any) => u && typeof u.id === "string" && isDay(u.date)).slice(-2000).map((u: any) => ({
    id: u.id.slice(0, 60), kind: u.kind === "deal" || u.kind === "coupon" ? u.kind : "own", title: text(u.title, DEAL_LIMITS.title), where: text(u.where, DEAL_LIMITS.business),
    saved: Math.max(0, Math.min(10_000_000, Math.round(Number(u.saved) || 0))), date: u.date,
  }));
}
/** Saved total, this month, this year, and the places you saved most at. */
export function savingsSummary(used: UsedOffer[], today: string): { total: number; month: number; year: number; count: number; top: { where: string; saved: number }[] } {
  const m = today.slice(0, 7), y = today.slice(0, 4);
  const by = new Map<string, number>();
  let total = 0, month = 0, year = 0;
  for (const u of used) {
    total += u.saved;
    if (u.date.startsWith(m)) month += u.saved;
    if (u.date.startsWith(y)) year += u.saved;
    if (u.where) by.set(u.where, (by.get(u.where) || 0) + u.saved);
  }
  const top = [...by].map(([where, saved]) => ({ where, saved })).sort((a, b) => b.saved - a.saved).slice(0, 3);
  return { total, month, year, count: used.length, top };
}
/** Saved deals and coupons that end within SOON_DAYS days (soonest first). */
export const endingSoon = (saved: SavedOffer[], today: string) => saved.filter((s) => endsSoon(s.expires, today)).sort((a, b) => (a.expires || "").localeCompare(b.expires || ""));

export const REPORT_REASONS = ["Not a real offer", "Doesn't work", "Ended", "Wrong place or price", "Spam or offensive"] as const;
export const cleanReport = (raw: any): { kind: "deal" | "coupon"; id: string; reason: string } | null => {
  const kind = raw?.kind === "deal" || raw?.kind === "coupon" ? raw.kind : null;
  const id = typeof raw?.id === "string" && /^[0-9a-f-]{36}$/i.test(raw.id) ? raw.id.toLowerCase() : null;
  return kind && id ? { kind, id, reason: text(raw.reason, DEAL_LIMITS.reason) || "No reason given" } : null;
};
