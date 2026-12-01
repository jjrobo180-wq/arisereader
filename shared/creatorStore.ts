// Plugins people make and sell in the Plugin Gallery (server/creatorStore.ts keeps them; the screens are
// components/plugin-store/CreatorStudio.tsx and CreatorShelf.tsx). A plugin someone makes is data, never code:
// a Plugin Kit plugin (shared/pluginKit.ts) of one of four kinds (a list, a checklist, a daily log or a deck of
// cards) that the app's own Kit tools draw, so nothing new runs in the app (App Store guideline 2.5.2).
//
// Money, in plain words:
//   - Buyers pay with Arise Credits (1 credit = 1 US cent). Credits come in packs: Apple's in-app purchase in the
//     iPhone app, a card on the website.
//   - A plugin is free or costs one of the PRICE_TIERS in credits. Tips go to a creator the same way.
//   - The creator earns 70% of what a sale or tip cost (CREATOR_SHARE); Arise keeps 30%, which covers the App
//     Store's and the card company's cut. Earnings are paid to the creator's bank through Stripe once they reach
//     PAYOUT_MIN_CENTS.
//   - Every plugin is checked by Arise before it's listed, and anyone can report or block one.
import type { KitCards, KitChecklist, KitDef, KitField, KitList, KitLog } from "./pluginKit";

/** Selling plugins isn't open yet (Nov 30, 2026: "put coming soon"). While false, the Plugin Gallery and the website
 *  show "Coming soon" in place of Made by people; admins can still preview it. Flip to true to open it. */
export const CREATOR_STORE_OPEN = false;

export const CREATOR_SHARE = 0.7;
export const PAYOUT_MIN_CENTS = 1000;
export const PRICE_TIERS = [0, 99, 199, 299, 499, 999] as const;
export const TIP_CHOICES = [100, 300, 500] as const;
export type CreditPack = { id: "500" | "1000" | "2500"; credits: number; cents: number };
export const CREDIT_PACKS: readonly CreditPack[] = [
  { id: "500", credits: 500, cents: 499 },
  { id: "1000", credits: 1000, cents: 999 },
  { id: "2500", credits: 2500, cents: 2499 },
];
/** The App Store product for a pack in an app (made by .github/scripts/credit_packs_iap.py). */
export const packProductId = (bundle: string, pack: CreditPack["id"]) => `${bundle}.credits.${pack}`;
export const packOfProduct = (productId: string): CreditPack | null => {
  const m = /\.credits\.(\d+)$/.exec(productId || "");
  return (m && CREDIT_PACKS.find((p) => p.id === m[1])) || null;
};
/** What the creator earns, in cents, from something that cost `credits`. */
export const creatorCut = (credits: number) => Math.floor(Math.max(0, credits) * CREATOR_SHARE);
export const creditsLabel = (n: number) => (n === 0 ? "Free" : `${n.toLocaleString("en-US")} credits`);
export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export const CREATOR_KINDS = ["checklist", "list", "log", "cards"] as const;
export type CreatorKind = (typeof CREATOR_KINDS)[number];
export const KIND_INFO: Record<CreatorKind, { label: string; blurb: string }> = {
  checklist: { label: "Checklist", blurb: "Steps to tick off, and start over" },
  list: { label: "List", blurb: "Things to keep, with your own fields" },
  log: { label: "Daily tracker", blurb: "One number a day, with a goal and a chart" },
  cards: { label: "Card deck", blurb: "Ideas, tips or questions, one at a time" },
};
export const CREATOR_CATEGORIES = ["Everyday", "Family", "Kitchen", "Health & wellness", "Money & home", "Fun", "School", "Work", "Hobbies", "Travel"] as const;
/** Icons a maker can pick (all drawn by the Plugin Kit's icon set). */
export const CREATOR_ICONS = [
  "ListChecks", "ClipboardList", "NotebookPen", "Lightbulb", "Heart", "Flame", "Dumbbell", "Apple", "Carrot", "ChefHat", "Coffee", "GlassWater", "Droplet", "Pill", "Brain",
  "BookOpen", "GraduationCap", "Backpack", "Baby", "PawPrint", "Home", "PiggyBank", "Receipt", "Car", "Plane", "Luggage", "MapPinned", "Camera", "Music", "Film",
  "Gamepad2", "Dices", "Palette", "PartyPopper", "Gift", "Cake", "Flower2", "Medal", "Award", "Rocket", "Quote", "AlarmClock", "CalendarDays", "Activity", "Scale",
] as const;
export const CREATOR_COLORS = ["#6e5ae0", "#2563eb", "#0891b2", "#0d9488", "#16a34a", "#65a30d", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#9333ea", "#475569"] as const;

export type CreatorDef = {
  kind: CreatorKind;
  name: string; tagline: string; description: string; features: string[];
  category: (typeof CREATOR_CATEGORIES)[number]; icon: (typeof CREATOR_ICONS)[number]; color: string;
  items?: string[];                                   // checklist
  fields?: { label: string; type: "text" | "number" | "money" | "date" }[]; statuses?: string[]; // list
  unit?: string; goal?: number; ask?: string;         // log
  noun?: string; cards?: { t: string; a?: string }[]; // cards
};
export type CreatorStatus = "draft" | "review" | "live" | "rejected" | "removed" | "hidden";
export type CreatorPlugin = {
  id: string; owner: number; handle: string;
  def: CreatorDef; price: number; status: CreatorStatus;
  /** Changes to a live plugin wait here for Arise's check; buyers keep the listed version until then. */
  pending?: { def: CreatorDef; price: number } | null;
  note?: string;           // why it was sent back
  createdAt: number; updatedAt: number; publishedAt?: number;
  buyers: number; ratingSum: number; ratingCount: number; reports: number[];
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown, n: number, max: number) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);
/** Web addresses aren't allowed in a plugin: everything a buyer gets is in it. */
const LINK = /\b(https?:\/\/|www\.)|\b[a-z0-9-]+\.(com|net|org|io|app|co|me|ly|gg|xyz)\b/i;

/** A maker's plugin made safe, and what's still missing before it can be sent for review. */
export function cleanCreatorDef(raw: any): { def: CreatorDef; problems: string[] } {
  const kind: CreatorKind = (CREATOR_KINDS as readonly string[]).includes(raw?.kind) ? raw.kind : "checklist";
  const def: CreatorDef = {
    kind, name: str(raw?.name, 40), tagline: str(raw?.tagline, 80), description: str(raw?.description, 600), features: list(raw?.features, 5, 60),
    category: (CREATOR_CATEGORIES as readonly string[]).includes(raw?.category) ? raw.category : "Everyday",
    icon: (CREATOR_ICONS as readonly string[]).includes(raw?.icon) ? raw.icon : "ListChecks",
    color: (CREATOR_COLORS as readonly string[]).includes(raw?.color) ? raw.color : CREATOR_COLORS[0],
  };
  if (kind === "checklist") def.items = list(raw?.items, 100, 120);
  if (kind === "list") {
    def.fields = (Array.isArray(raw?.fields) ? raw.fields : []).map((f: any) => ({ label: str(f?.label, 30), type: (["text", "number", "money", "date"] as const).includes(f?.type) ? f.type : "text" })).filter((f: any) => f.label).slice(0, 6);
    def.statuses = list(raw?.statuses, 5, 20);
  }
  if (kind === "log") { def.unit = str(raw?.unit, 20); def.ask = str(raw?.ask, 80); const g = Number(raw?.goal); if (Number.isFinite(g) && g > 0) def.goal = Math.min(100000, Math.round(g * 100) / 100); }
  if (kind === "cards") {
    def.noun = str(raw?.noun, 20) || "card";
    def.cards = (Array.isArray(raw?.cards) ? raw.cards : []).map((c: any) => ({ t: str(c?.t, 240), ...(str(c?.a, 240) ? { a: str(c?.a, 240) } : {}) })).filter((c: any) => c.t).slice(0, 200);
  }
  const problems: string[] = [];
  if (def.name.length < 3) problems.push("a name");
  if (def.tagline.length < 8) problems.push("a one-line tagline");
  if (def.description.length < 30) problems.push("a description of a sentence or two");
  if (def.features.length < 2) problems.push("at least 2 things it does");
  if (kind === "checklist" && (def.items?.length ?? 0) < 3) problems.push("at least 3 checklist items");
  if (kind === "list" && (def.fields?.length ?? 0) < 1) problems.push("at least 1 field");
  if (kind === "log" && !def.unit) problems.push("what's being counted (cups, minutes…)");
  if (kind === "cards" && (def.cards?.length ?? 0) < 5) problems.push("at least 5 cards");
  const text = [def.name, def.tagline, def.description, ...def.features, ...(def.items ?? []), ...(def.cards ?? []).flatMap((c) => [c.t, c.a ?? ""]), ...(def.fields ?? []).map((f) => f.label)].join(" ");
  if (LINK.test(text)) problems.push("no web addresses (everything a buyer gets should be in the plugin)");
  return { def, problems };
}
export const cleanPrice = (v: unknown) => ((PRICE_TIERS as readonly number[]).includes(Number(v)) ? Number(v) : 0);

/** A maker's plugin as a Plugin Kit plugin, so the Kit's tools can run it in any hub. */
export function toKitDef(id: string, d: CreatorDef): KitDef {
  const base = { id, hub: "life" as const, name: d.name, tagline: d.tagline, description: d.description, features: d.features, category: d.category, icon: d.icon, color: d.color };
  if (d.kind === "checklist") return { ...base, type: "checklist", items: d.items ?? [] } satisfies KitChecklist;
  if (d.kind === "log") return { ...base, type: "log", unit: d.unit || "times", goal: d.goal, step: 1, max: Math.max(10, (d.goal ?? 10) * 3), ask: d.ask || `How many ${d.unit || "times"} today?` } satisfies KitLog;
  if (d.kind === "cards") return { ...base, type: "cards", noun: d.noun || "card", items: d.cards ?? [], ...(d.cards?.some((c) => c.a) ? { reveal: "Show" } : {}) } satisfies KitCards;
  const fields: KitField[] = (d.fields ?? []).map((f, i) => ({ key: `f${i}`, label: f.label, type: f.type }));
  return { ...base, type: "list", fields, ...(d.statuses?.length ? { statuses: d.statuses } : {}), ...(fields.find((f) => f.type === "money") ? { sumField: fields.find((f) => f.type === "money")!.key } : {}) } satisfies KitList;
}

export const isCreatorId = (id: string) => /^u-[a-z0-9]{8,16}$/.test(id);
export const cleanHandle = (v: unknown) => { const h = typeof v === "string" ? v.trim().replace(/^@/, "").toLowerCase() : ""; return /^[a-z0-9][a-z0-9._]{2,19}$/.test(h) ? h : ""; };
export const rating = (p: Pick<CreatorPlugin, "ratingSum" | "ratingCount">) => (p.ratingCount ? Math.round((p.ratingSum / p.ratingCount) * 10) / 10 : 0);

/** A shelf of the gallery: trending (recent buyers and rating), top paid, top free, or newest. */
export type Shelf = "trending" | "paid" | "free" | "new";
export function shelf(all: CreatorPlugin[], which: Shelf, now = Date.now()): CreatorPlugin[] {
  const live = all.filter((p) => p.status === "live");
  const score = (p: CreatorPlugin) => (p.buyers + 1) * (1 + rating(p) / 5) / Math.pow(1 + (now - (p.publishedAt ?? p.createdAt)) / (7 * 86_400_000), 0.8);
  if (which === "paid") return live.filter((p) => p.price > 0).sort((a, b) => b.buyers - a.buyers || rating(b) - rating(a));
  if (which === "free") return live.filter((p) => p.price === 0).sort((a, b) => b.buyers - a.buyers || rating(b) - rating(a));
  if (which === "new") return live.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
  return live.sort((a, b) => score(b) - score(a));
}

/** Bundle price for several of one creator's plugins: 15% off two, 30% off three or more. */
export function bundlePrice(prices: number[]): { full: number; price: number; off: number } {
  const full = prices.reduce((a, b) => a + b, 0);
  const off = prices.length >= 3 ? 0.3 : prices.length === 2 ? 0.15 : 0;
  return { full, price: Math.round(full * (1 - off)), off };
}
