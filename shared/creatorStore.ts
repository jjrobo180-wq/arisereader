// Plugins and templates people make and sell in the Plugin Gallery (server/creatorStore.ts keeps them; the screens
// are components/plugin-store/CreatorStudio.tsx and CreatorShelf.tsx). A plugin someone makes is data, never code:
// a Plugin Kit plugin (shared/pluginKit.ts) of one of four kinds (a list, a checklist, a daily log or a deck of
// cards) that the app's own Kit tools draw, so nothing new runs in the app (App Store guideline 2.5.2).
// The fifth kind, "Template files" (Dec 10, 2026), is files to download: spreadsheets (Excel, Numbers, CSV), docs,
// slides, PDFs, pictures, design files and more (CREATOR_FILE_TYPES; never programs or scripts), and/or a Google
// Sheets, Docs or Slides link that buyers copy. Files and the link reach only the maker, buyers and Arise's check.
//
// Money, in plain words (Dec 10, 2026: card checkout in place of credit packs, the owner's "lets do 1"):
//   - Buyers pay for each template, bundle or tip by card (Stripe Checkout) on arisetodo.com. In the iPhone app that's
//     a "Buy on arisetodo.com" button for App Store customers in the United States, which the US App Store allows;
//     elsewhere the app shows free ones only. Prices are in US cents (the old "credits" were cents too).
//   - The founders special (FOUNDERS_SPECIAL): for a limited time Arise takes no fee, so the seller gets the price
//     less the card company's fee (cardFee). After it, Arise takes a share and a monthly or yearly seller fee.
//   - (Credit packs, below, are still understood by the server but no longer offered.)
//   - A plugin is free or costs one of the PRICE_TIERS in credits. Tips go to a creator the same way.
//   - The creator earns 70% of what a sale or tip cost (CREATOR_SHARE); Arise keeps 30%, which covers the App
//     Store's and the card company's cut. Earnings are paid to the creator's bank through Stripe once they reach
//     PAYOUT_MIN_CENTS.
//   - Every plugin is checked by Arise before it's listed, and anyone can report or block one.
import type { KitCards, KitChecklist, KitDef, KitField, KitList, KitLog } from "./pluginKit";
import { BLOCK_INFO, MAKER_ICONS, cleanSpec, makerProblems, makerText, type MakerSpec } from "./pluginMaker";

/** Selling is open (the owner, Dec 10, 2026: "now lets open the seller marketplace"; it showed "Coming soon" from
 *  Nov 30). Set to false to show "Coming soon" again in place of Marketplace (admins can still preview it). */
export const CREATOR_STORE_OPEN = true;

export const CREATOR_SHARE = 0.7;
/** The founders special: no Arise fee on sales and tips for a limited time (the owner, Dec 10, 2026). The server
 *  pays sellers by this; switch it off (and set the new share and seller fee) when it ends. */
export const FOUNDERS_SPECIAL = true;
/** What the card company takes on a payment, in cents (Stripe's US card rate: 2.9% + 30¢). */
export const cardFee = (cents: number) => (cents > 0 ? Math.round(cents * 0.029) + 30 : 0);
/** What a seller gets from a card payment of `cents`. */
export const sellerGets = (cents: number, founders = FOUNDERS_SPECIAL) => Math.max(0, founders ? cents - cardFee(cents) : creatorCutOf(cents));
const creatorCutOf = (cents: number) => Math.floor(Math.max(0, cents) * CREATOR_SHARE);
/** A price for people to read: "Free" or "$1.99". */
export const priceLabel = (cents: number) => (cents > 0 ? `$${(cents / 100).toFixed(2)}` : "Free");
export const PAYOUT_MIN_CENTS = 1000;
export const PRICE_TIERS = [0, 99, 199, 299, 499, 999] as const;
/** A maker sets any exact price: free, or from 50¢ (the least a card can be charged) up to $199 (Dec 10, 2026). */
export const PRICE_MIN_PAID_CENTS = 50;
export const PRICE_MAX_CENTS = 19900;
/** "12.50", "$12", "12,5" as cents, or null when it isn't a price. Blank is free. */
export function priceFromText(v: string): number | null {
  const t = String(v ?? "").replace(/[$\s]/g, "").replace(",", ".");
  if (t === "") return 0;
  if (!/^\d{1,4}(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100);
}
/** Why a price can't be used, or "". */
export const priceProblem = (cents: number) => (cents === 0 || (Number.isInteger(cents) && cents >= PRICE_MIN_PAID_CENTS && cents <= PRICE_MAX_CENTS) ? "" : cents > PRICE_MAX_CENTS ? `The most you can charge is ${priceLabel(PRICE_MAX_CENTS)}.` : `A paid price starts at ${priceLabel(PRICE_MIN_PAID_CENTS)} (or make it free).`);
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

/** The kinds the Marketplace's own maker (CreatorStudio) offers. */
export const CREATOR_KINDS = ["checklist", "list", "log", "cards", "files"] as const;
/** "maker": a plugin made in Plugin Maker (shared/pluginMaker.ts, Dec 22, 2026), sold and checked the same way. */
export type CreatorKind = (typeof CREATOR_KINDS)[number] | "maker";
export const KIND_INFO: Record<CreatorKind, { label: string; blurb: string }> = {
  checklist: { label: "Checklist", blurb: "Steps to tick off, and start over" },
  list: { label: "List", blurb: "Things to keep, with your own fields" },
  log: { label: "Daily tracker", blurb: "One number a day, with a goal and a chart" },
  cards: { label: "Card deck", blurb: "Ideas, tips or questions, one at a time" },
  files: { label: "Template files", blurb: "Sheets, Excel, docs, slides, pictures and more to download" },
  maker: { label: "Made with Plugin Maker", blurb: "Blocks, a look and buttons, made in Plugin Maker" },
};

// ——— Template files ——————————————————————————————————————————————————————————————————————————————————————————
/** File types a template can hold, by extension. Programs, scripts, web pages and SVG (which can carry scripts) are
 *  left out on purpose. */
export const CREATOR_FILE_TYPES: Record<string, string> = {
  xlsx: "Excel", xls: "Excel", xlsm: "Excel", csv: "CSV", tsv: "CSV", numbers: "Numbers", ods: "Spreadsheet",
  docx: "Word", doc: "Word", pages: "Pages", odt: "Document", rtf: "Document", txt: "Text", md: "Text",
  pptx: "PowerPoint", ppt: "PowerPoint", key: "Keynote", odp: "Slides", pdf: "PDF",
  png: "Picture", jpg: "Picture", jpeg: "Picture", gif: "Picture", webp: "Picture", heic: "Picture", tif: "Picture", tiff: "Picture",
  psd: "Photoshop", ai: "Illustrator", eps: "Design file", indd: "InDesign", sketch: "Sketch", fig: "Figma", xd: "Adobe XD", procreate: "Procreate",
  mp3: "Audio", m4a: "Audio", wav: "Audio", mp4: "Video", mov: "Video",
  ttf: "Font", otf: "Font", zip: "Zip folder",
};
export const CREATOR_FILE_MAX_MB = 50;
export const CREATOR_FILES_MAX = 10;
export const fileExt = (name: string) => { const m = /\.([a-z0-9]{1,10})$/i.exec(String(name || "").trim()); return m ? m[1].toLowerCase() : ""; };
export const fileKindLabel = (name: string) => CREATOR_FILE_TYPES[fileExt(name)] ?? "File";
export const fileSizeLabel = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(bytes >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
/** Why a file can't go in a template, or "" when it can. */
export function creatorFileProblem(name: string, size: number): string {
  if (!CREATOR_FILE_TYPES[fileExt(name)]) return `${name || "That file"} isn't a kind of file templates can hold (spreadsheets, docs, slides, PDFs, pictures, design files, audio, video, fonts or a zip).`;
  if (!(size > 0)) return `${name} is empty.`;
  if (size > CREATOR_FILE_MAX_MB * 1048576) return `${name} is over ${CREATOR_FILE_MAX_MB} MB.`;
  return "";
}
export type CreatorFile = { key: string; name: string; size: number };
/** Where a template's file is kept: u/<maker's id>/<random>.<ext> (server/creatorStore.ts). */
export const CREATOR_FILE_KEY = /^u\/\d{1,12}\/[a-f0-9]{16}\.[a-z0-9]{1,10}$/;
const GOOGLE = /^https?:\/\/docs\.google\.com\/(spreadsheets|document|presentation)\/d\/([A-Za-z0-9_-]{20,100})(?:[/?#].*)?$/;
/** A Google Sheets, Docs or Slides link as its "Make a copy" link, or "" when it isn't one. */
export function cleanGoogleLink(v: unknown): string {
  const m = GOOGLE.exec(typeof v === "string" ? v.trim() : "");
  return m ? `https://docs.google.com/${m[1]}/d/${m[2]}/copy` : "";
}
const GPT = /^https?:\/\/(?:chatgpt\.com|chat\.openai\.com)\/g\/(g-[A-Za-z0-9_-]{6,120})(?:[/?#].*)?$/;
/** A link to a custom GPT in ChatGPT, as its plain address, or "" when it isn't one. */
export function cleanGptLink(v: unknown): string {
  const m = GPT.exec(typeof v === "string" ? v.trim() : "");
  return m ? `https://chatgpt.com/g/${m[1]}` : "";
}
/** A template's one link: a Google Sheets, Docs or Slides link, or a custom GPT. */
export const cleanTemplateLink = (v: unknown) => cleanGoogleLink(v) || cleanGptLink(v);
export const googleLinkLabel = (link: string) => (/chatgpt\.com\/g\//.test(link) ? "Custom GPT" : /\/spreadsheets\//.test(link) ? "Google Sheet" : /\/presentation\//.test(link) ? "Google Slides" : /\/document\//.test(link) ? "Google Doc" : "");
/** A small picture a maker uploads as their icon or photo: a data address, kept small (the page resizes it first). */
export const ICON_IMG_MAX = 45_000;
export const cleanIconImg = (v: unknown) => { const t = typeof v === "string" ? v : ""; return t.length <= ICON_IMG_MAX && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(t) ? t : ""; };
/** A web address for a maker's own site or shop, or "". */
export const cleanSite = (v: unknown) => { const t = typeof v === "string" ? v.trim() : ""; try { const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); return t && /^https?:$/.test(u.protocol) && u.hostname.includes(".") && t.length <= 200 ? u.toString() : ""; } catch { return ""; } };
export const CREATOR_CATEGORIES = ["Everyday", "Family", "Kitchen", "Health & wellness", "Money & home", "Fun", "School", "Work", "Hobbies", "Travel"] as const;
/** Icons a maker can pick (all drawn by the Plugin Kit's icon set). */
export const CREATOR_ICONS = [
  "ListChecks", "ClipboardList", "NotebookPen", "Lightbulb", "Heart", "Flame", "Dumbbell", "Apple", "Carrot", "ChefHat", "Coffee", "GlassWater", "Droplet", "Pill", "Brain",
  "BookOpen", "GraduationCap", "Backpack", "Baby", "PawPrint", "Home", "PiggyBank", "Receipt", "Car", "Plane", "Luggage", "MapPinned", "Camera", "Music", "Film",
  "Gamepad2", "Dices", "Palette", "PartyPopper", "Gift", "Cake", "Flower2", "Medal", "Award", "Rocket", "Quote", "AlarmClock", "CalendarDays", "Activity", "Scale",
  "FileSpreadsheet", "FileText", "Presentation", "LayoutTemplate", "Image", "FolderOpen",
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
  files?: CreatorFile[]; link?: string; linkKind?: string; // files: what's downloaded, and a Google copy link or custom GPT link
  iconImg?: string;                                   // the maker's own picture for the icon (replaces the drawn one)
  maker?: MakerSpec;                                  // maker: the whole plugin, as Plugin Maker made it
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
  const kind: CreatorKind = (CREATOR_KINDS as readonly string[]).includes(raw?.kind) || raw?.kind === "maker" ? raw.kind : "checklist";
  const def: CreatorDef = {
    kind, name: str(raw?.name, 40), tagline: str(raw?.tagline, 80), description: str(raw?.description, 600), features: list(raw?.features, 5, 60),
    category: (CREATOR_CATEGORIES as readonly string[]).includes(raw?.category) ? raw.category : "Everyday",
    icon: (CREATOR_ICONS as readonly string[]).includes(raw?.icon) || (kind === "maker" && (MAKER_ICONS as readonly string[]).includes(raw?.icon)) ? raw.icon : "ListChecks",
    color: (CREATOR_COLORS as readonly string[]).includes(raw?.color) || (kind === "maker" && typeof raw?.color === "string" && /^#[0-9a-f]{6}$/i.test(raw.color)) ? raw.color : CREATOR_COLORS[0],
  };
  if (kind === "maker") {
    const m = cleanSpec(raw?.maker);
    def.maker = m;
    // The store tile and name are the plugin's own.
    def.name = def.name || m.name; def.tagline = def.tagline || m.tagline;
    if ((MAKER_ICONS as readonly string[]).includes(m.icon)) def.icon = m.icon as CreatorDef["icon"];
    def.color = m.theme.accent;
  }
  const iconImg = cleanIconImg(raw?.iconImg);
  if (iconImg) def.iconImg = iconImg;
  if (kind === "checklist") def.items = list(raw?.items, 100, 120);
  if (kind === "list") {
    def.fields = (Array.isArray(raw?.fields) ? raw.fields : []).map((f: any) => ({ label: str(f?.label, 30), type: (["text", "number", "money", "date"] as const).includes(f?.type) ? f.type : "text" })).filter((f: any) => f.label).slice(0, 6);
    def.statuses = list(raw?.statuses, 5, 20);
  }
  if (kind === "log") { def.unit = str(raw?.unit, 20); def.ask = str(raw?.ask, 80); const g = Number(raw?.goal); if (Number.isFinite(g) && g > 0) def.goal = Math.min(100000, Math.round(g * 100) / 100); }
  if (kind === "files") {
    const seen = new Set<string>();
    def.files = (Array.isArray(raw?.files) ? raw.files : []).map((f: any) => ({ key: String(f?.key ?? ""), name: str(f?.name, 120), size: Math.round(Number(f?.size) || 0) }))
      .filter((f: CreatorFile) => CREATOR_FILE_KEY.test(f.key) && !seen.has(f.key) && seen.add(f.key) && f.name && !creatorFileProblem(f.name, f.size)).slice(0, CREATOR_FILES_MAX);
    def.link = cleanTemplateLink(raw?.link);
    def.linkKind = googleLinkLabel(def.link);
  }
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
  if (kind === "files" && !(def.files?.length) && !def.link) problems.push("at least 1 file, a Google Sheets, Docs or Slides link, or a custom GPT link");
  if (kind === "maker") problems.push(...makerProblems(def.maker!));
  // (A template's Google link is kept apart from the words, and only buyers get it.)
  const text = [def.name, def.tagline, def.description, ...def.features, ...(def.items ?? []), ...(def.cards ?? []).flatMap((c) => [c.t, c.a ?? ""]), ...(def.fields ?? []).map((f) => f.label), ...(def.maker ? [makerText(def.maker)] : [])].join(" ");
  if (LINK.test(text)) problems.push("no web addresses (everything a buyer gets should be in the plugin)");
  return { def, problems };
}
/** What anyone browsing sees of a plugin: a template's file names and sizes, but not where the files are kept or its
 *  Google link (those come from GET /api/creator/files/:id, for the maker, buyers and Arise's check). */
export function publicDef(def: CreatorDef): CreatorDef {
  if (def.kind !== "files") return def;
  const { link: _link, ...rest } = def;
  return { ...rest, files: (def.files ?? []).map((f) => ({ key: "", name: f.name, size: f.size })) };
}
/** Whole cents: free, or kept between 50¢ and $199. */
export const cleanPrice = (v: unknown) => { const n = Math.round(Number(v)); return !Number.isFinite(n) || n <= 0 ? 0 : Math.min(PRICE_MAX_CENTS, Math.max(PRICE_MIN_PAID_CENTS, n)); };

/** A maker's plugin as a Plugin Kit plugin, so the Kit's tools can run it in any hub. */
export function toKitDef(id: string, d: CreatorDef): KitDef {
  const base = { id, hub: "life" as const, name: d.name, tagline: d.tagline, description: d.description, features: d.features, category: d.category, icon: d.icon, color: d.color };
  if (d.kind === "checklist") return { ...base, type: "checklist", items: d.items ?? [] } satisfies KitChecklist;
  if (d.kind === "log") return { ...base, type: "log", unit: d.unit || "times", goal: d.goal, step: 1, max: Math.max(10, (d.goal ?? 10) * 3), ask: d.ask || `How many ${d.unit || "times"} today?` } satisfies KitLog;
  if (d.kind === "cards") return { ...base, type: "cards", noun: d.noun || "card", items: d.cards ?? [], ...(d.cards?.some((c) => c.a) ? { reveal: "Show" } : {}) } satisfies KitCards;
  // Template files are downloaded, not run (CreatorShelf's FilesView); as a Kit plugin they're a list of what's in it.
  if (d.kind === "files") return { ...base, type: "checklist", items: [...(d.files ?? []).map((f) => f.name), ...(d.linkKind ? [d.linkKind] : [])] } satisfies KitChecklist;
  // A Plugin Maker plugin is drawn by Plugin Maker (MakerRun); as a Kit plugin it's the list of its blocks.
  if (d.kind === "maker") return { ...base, type: "checklist", items: (d.maker?.blocks ?? []).map((b) => `${b.title} (${BLOCK_INFO[b.type].name})`) } satisfies KitChecklist;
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
