// Arise Sites (Dec 11, 2026): a real website for a business, a salon or barber, a creator or a family, built from
// templates in any hub (#/pro?app=sites, components/sites/SitesApp.tsx) and served by the server as a plain web page:
//   arisetodo.com/s/<name>          the website
//   arisetodo.com/s/<name>/links    the link-in-bio page (one column of big buttons, for an Instagram or TikTok bio)
//   the owner's own domain          the same website, once the domain points at Arise (server/ariseSites.ts)
// A site has a contact form, an "Order" or "Book now" section, and links. Its pictures can come from Designs
// (Arise Design, drawn to a picture in the app), bookings go on the owner's LifeHub or WorkHub calendar and its busy
// times keep those slots closed, and orders are paid the owner's way (Venmo, Cash App, PayPal, their own payment
// link, or in person), then logged as income in Money. Arise never takes or holds anyone's card.
//
// Everything both sides need is here: the rules for what a site may hold (cleanSite), free booking times
// (freeSlots), and the public page itself (sitePage), so the app's preview is exactly what visitors see.

// ─── Limits ──────────────────────────────────────────────────────────────────
export const SITE_LIMITS = { links: 24, items: 40, gallery: 12, hours: 28, inbox: 1000, text: 2000, name: 80, line: 160 };
export const SLOT_MINUTES = [15, 20, 30, 45, 60, 90, 120] as const;

// ─── Templates ───────────────────────────────────────────────────────────────
export type SiteTemplate = "studio" | "salon" | "shop" | "creator" | "family" | "minimal";
export type Scheme = "light" | "dark" | "auto";
type Palette = { bg: string; surface: string; ink: string; muted: string; line: string };
export type TemplateDef = {
  id: SiteTemplate; name: string; blurb: string; for: string;
  font: "sans" | "serif" | "rounded"; hero: "split" | "cover" | "center"; radius: number;
  light: Palette; dark: Palette; accent: string;
};
export const SITE_TEMPLATES: TemplateDef[] = [
  { id: "studio", name: "Studio", blurb: "Clean and confident, with your photo beside your name", for: "Any business", font: "sans", hero: "split", radius: 14, accent: "#4f46e5",
    light: { bg: "#ffffff", surface: "#f5f5f8", ink: "#16151f", muted: "#5b5970", line: "#e6e5ee" }, dark: { bg: "#0e0e14", surface: "#1a1a24", ink: "#f2f1f8", muted: "#b2b0c6", line: "#2b2a38" } },
  { id: "salon", name: "Salon", blurb: "Soft, elegant type and a big Book now", for: "Salons, barbers, nails, lashes", font: "serif", hero: "cover", radius: 22, accent: "#be185d",
    light: { bg: "#fffaf7", surface: "#f8eee9", ink: "#2b1d1a", muted: "#6f5a54", line: "#efdfd8" }, dark: { bg: "#150f0e", surface: "#231a18", ink: "#f8ece8", muted: "#c9b2aa", line: "#3a2c28" } },
  { id: "shop", name: "Shop", blurb: "Your menu or products up front, with Order buttons", for: "Food, bakers, makers, stores", font: "rounded", hero: "center", radius: 18, accent: "#ea580c",
    light: { bg: "#fffdf8", surface: "#fbf3e6", ink: "#241a0e", muted: "#6c5a44", line: "#f0e3cd" }, dark: { bg: "#13100b", surface: "#211b12", ink: "#faf1e2", muted: "#cbb898", line: "#3a3021" } },
  { id: "creator", name: "Creator", blurb: "Bold and dark, made for links, videos and merch", for: "Creators, artists, coaches", font: "sans", hero: "center", radius: 999, accent: "#a855f7",
    light: { bg: "#faf8ff", surface: "#f0ebfd", ink: "#1a1330", muted: "#5d5578", line: "#e2daf8" }, dark: { bg: "#0b0814", surface: "#171126", ink: "#f4f0ff", muted: "#bcb1dc", line: "#2d2445" } },
  { id: "family", name: "Family", blurb: "Warm and friendly, for news, events and photos", for: "Families, clubs, teams", font: "rounded", hero: "cover", radius: 20, accent: "#0d9488",
    light: { bg: "#f8fcfb", surface: "#eaf5f2", ink: "#11231f", muted: "#4f6a64", line: "#d5ebe5" }, dark: { bg: "#0a1312", surface: "#13211f", ink: "#e9f7f3", muted: "#a5c4bc", line: "#243b37" } },
  { id: "minimal", name: "Minimal", blurb: "Black and white, all about your words", for: "Consultants, writers, pros", font: "serif", hero: "center", radius: 6, accent: "#111827",
    light: { bg: "#ffffff", surface: "#f6f6f6", ink: "#111111", muted: "#555555", line: "#e5e5e5" }, dark: { bg: "#0d0d0d", surface: "#191919", ink: "#f5f5f5", muted: "#b3b3b3", line: "#2c2c2c" } },
];
export const templateOf = (id: string) => SITE_TEMPLATES.find((t) => t.id === id) ?? SITE_TEMPLATES[0];
export const SITE_ACCENTS = ["#4f46e5", "#2563eb", "#0d9488", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#be185d", "#a855f7", "#111827"];

// ─── What a site holds ───────────────────────────────────────────────────────
export type SiteLink = { id: string; label: string; url: string };
export type ItemKind = "order" | "book";
export type SiteItem = { id: string; kind: ItemKind; name: string; text: string;
  /** Dollars. 0 means free, or "ask" when priceNote says so. */
  price: number; priceNote: string;
  /** How long a booking takes, in minutes (Book now only). */
  minutes: number; image: string };
export type HoursWindow = { day: number; start: string; end: string };
export type PayWays = { venmo: string; cashapp: string; paypal: string; link: string; inPerson: boolean };
export type SiteConfig = {
  published: boolean;
  /** The address: arisetodo.com/s/<slug>. */
  slug: string;
  template: SiteTemplate; scheme: Scheme; accent: string;
  name: string; tagline: string; about: string;
  /** Pictures kept by Arise Sites (made in the app from a photo or a Design). */
  logo: string; hero: string; gallery: string[];
  /** Public ways to reach the owner, shown on the site only when filled in. */
  email: string; phone: string; address: string;
  links: SiteLink[];
  /** The Order / Book now section. */
  items: SiteItem[]; sectionTitle: string;
  /** Booking: the weekly hours, how far ahead and how soon people can book, in the owner's time zone. */
  hours: HoursWindow[]; slotMinutes: number; noticeHours: number; daysAhead: number; timeZone: string;
  /** Where bookings go, and whose busy times keep slots closed: LifeHub, WorkHub, or neither. */
  calendar: "life" | "work" | "none";
  /** Approve each booking before it is confirmed. */
  approveBookings: boolean;
  contactForm: boolean;
  pay: PayWays;
  /** The owner's own domain (www.example.com), once they connect it. */
  domain: string;
};

export const SECTION_TITLES = ["Order", "Book now", "Menu", "Services", "Shop", "Classes"] as const;

export const emptySite = (): SiteConfig => ({
  published: false, slug: "", template: "studio", scheme: "auto", accent: SITE_TEMPLATES[0].accent,
  name: "", tagline: "", about: "", logo: "", hero: "", gallery: [], email: "", phone: "", address: "",
  links: [], items: [], sectionTitle: "Book now",
  hours: [1, 2, 3, 4, 5].map((day) => ({ day, start: "09:00", end: "17:00" })), slotMinutes: 30, noticeHours: 2, daysAhead: 30, timeZone: "America/Denver",
  calendar: "life", approveBookings: false, contactForm: true,
  pay: { venmo: "", cashapp: "", paypal: "", link: "", inPerson: true }, domain: "",
});

// ─── Cleaning ────────────────────────────────────────────────────────────────
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/^\s+/, "").replace(/\s{2,}$/, " ").slice(0, max) : "");
const line = (v: unknown, max: number) => str(v, max).replace(/[\r\n]+/g, " ");
const num = (v: unknown, lo: number, hi: number, dflt: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
const id = (v: unknown, i: number, p: string) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : `${p}${i}`);
const oneOf = <T extends string>(v: unknown, list: readonly T[], dflt: T): T => (list.includes(v as T) ? (v as T) : dflt);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const fromMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** A picture Arise Sites keeps (made by the owner in the app): nothing from anywhere else, so nothing can track visitors. */
export const IMAGE_REF = /^\/api\/sites\/img\/[a-z0-9]{10,40}\.(?:jpg|png)$/;
export const cleanImage = (v: unknown) => (typeof v === "string" && IMAGE_REF.test(v) ? v : "");

/** A link a visitor can follow: web pages, email and phone only (never javascript: or data:). */
export function cleanUrl(v: unknown): string {
  const s = line(v, 500).trim();
  if (!s) return "";
  if (/^mailto:[^\s<>"]+@[^\s<>"]+$/i.test(s) || /^tel:\+?[0-9 ()-]{3,30}$/i.test(s)) return s;
  const withScheme = /^https?:\/\//i.test(s) ? s : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(s) ? `https://${s}` : "";
  if (!withScheme) return "";
  try { const u = new URL(withScheme); return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") && !/["'<>\s]/.test(withScheme) ? withScheme : ""; } catch { return ""; }
}

/** The site's address: lower-case letters, numbers and dashes, 3 to 40 long. */
export const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
/** Addresses Arise keeps for itself. */
export const RESERVED_SLUGS = new Set(["admin", "api", "app", "arise", "assets", "help", "links", "login", "new", "settings", "signin", "signup", "site", "sites", "support", "www"]);
export const slugOk = (s: string) => SLUG.test(s) && !RESERVED_SLUGS.has(s) && !s.includes("--");

/** A domain the owner owns, like www.mybakery.com (no Arise address, no paths). */
export function cleanDomain(v: unknown): string {
  const s = line(v, 120).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
  if (!/^(?=.{4,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) return "";
  if (/(^|\.)(arisetodo\.com|arisereader\.com|onrender\.com|localhost)$/.test(s)) return "";
  return s;
}

const handle = (v: unknown, re: RegExp) => { const s = line(v, 60).trim().replace(/^[@$]/, ""); return re.test(s) ? s : ""; };

export function cleanHours(raw: unknown): HoursWindow[] {
  if (!Array.isArray(raw)) return [];
  const out: HoursWindow[] = [];
  for (const w of raw) {
    const day = Number((w as any)?.day), start = String((w as any)?.start ?? ""), end = String((w as any)?.end ?? "");
    if (!Number.isInteger(day) || day < 0 || day > 6 || !TIME.test(start) || !TIME.test(end) || toMin(start) >= toMin(end)) continue;
    out.push({ day, start, end });
    if (out.length >= SITE_LIMITS.hours) break;
  }
  return out.sort((a, b) => a.day - b.day || toMin(a.start) - toMin(b.start));
}

export function cleanItem(raw: any, i: number): SiteItem | null {
  const name = line(raw?.name, SITE_LIMITS.name).trim();
  if (!name) return null;
  const kind = oneOf(raw?.kind, ["order", "book"] as const, "order");
  return { id: id(raw?.id, i, "i"), kind, name, text: str(raw?.text, 600).trim(), price: Math.round(num(raw?.price, 0, 100_000, 0) * 100) / 100,
    priceNote: line(raw?.priceNote, 40).trim(), minutes: kind === "book" ? Math.round(num(raw?.minutes, 5, 480, 30)) : 0, image: cleanImage(raw?.image) };
}

export function validTimeZone(z: unknown): string {
  const s = typeof z === "string" ? z : "";
  try { if (s && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(s)) { new Intl.DateTimeFormat("en-US", { timeZone: s }); return s; } } catch { /* not a zone */ }
  return "America/Denver";
}

export function cleanSite(raw: any): SiteConfig {
  const e = emptySite();
  if (!raw || typeof raw !== "object") return e;
  const slug = typeof raw.slug === "string" && slugOk(raw.slug) ? raw.slug : "";
  const tpl = oneOf(raw.template, SITE_TEMPLATES.map((t) => t.id), e.template);
  const links = (Array.isArray(raw.links) ? raw.links : []).map((l: any, i: number) => {
    const url = cleanUrl(l?.url); const label = line(l?.label, 60).trim();
    return url && label ? { id: id(l?.id, i, "l"), label, url } : null;
  }).filter(Boolean).slice(0, SITE_LIMITS.links) as SiteLink[];
  const items = (Array.isArray(raw.items) ? raw.items : []).map(cleanItem).filter(Boolean).slice(0, SITE_LIMITS.items) as SiteItem[];
  const pay = raw.pay && typeof raw.pay === "object" ? raw.pay : {};
  const out: SiteConfig = {
    published: raw.published === true, slug, template: tpl, scheme: oneOf(raw.scheme, ["light", "dark", "auto"] as const, e.scheme),
    accent: /^#[0-9a-f]{6}$/i.test(String(raw.accent)) ? String(raw.accent).toLowerCase() : templateOf(tpl).accent,
    name: line(raw.name, SITE_LIMITS.name).trim(), tagline: line(raw.tagline, SITE_LIMITS.line).trim(), about: str(raw.about, SITE_LIMITS.text).trim(),
    logo: cleanImage(raw.logo), hero: cleanImage(raw.hero), gallery: (Array.isArray(raw.gallery) ? raw.gallery : []).map(cleanImage).filter(Boolean).slice(0, SITE_LIMITS.gallery),
    email: /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(line(raw.email, 120).trim()) ? line(raw.email, 120).trim() : "",
    phone: /^\+?[0-9 ().-]{7,24}$/.test(line(raw.phone, 30).trim()) ? line(raw.phone, 30).trim() : "",
    address: line(raw.address, 200).trim(),
    links, items, sectionTitle: line(raw.sectionTitle, 30).trim() || (items.some((x) => x.kind === "book") ? "Book now" : "Order"),
    hours: Array.isArray(raw.hours) ? cleanHours(raw.hours) : e.hours,
    slotMinutes: (SLOT_MINUTES as readonly number[]).includes(Number(raw.slotMinutes)) ? Number(raw.slotMinutes) : e.slotMinutes,
    noticeHours: Math.round(num(raw.noticeHours, 0, 14 * 24, e.noticeHours)), daysAhead: Math.round(num(raw.daysAhead, 1, 180, e.daysAhead)),
    timeZone: validTimeZone(raw.timeZone),
    calendar: oneOf(raw.calendar, ["life", "work", "none"] as const, e.calendar),
    approveBookings: raw.approveBookings === true, contactForm: raw.contactForm !== false,
    pay: {
      venmo: handle(pay.venmo, /^[A-Za-z0-9_-]{2,40}$/), cashapp: handle(pay.cashapp, /^[A-Za-z][A-Za-z0-9_-]{0,29}$/),
      paypal: handle(pay.paypal, /^[A-Za-z0-9_-]{2,40}$/), link: cleanUrl(pay.link).startsWith("https://") ? cleanUrl(pay.link) : "", inPerson: pay.inPerson !== false,
    },
    domain: cleanDomain(raw.domain),
  };
  return out;
}

/** What still keeps a site from going live, in plain words. */
export function readyToPublish(s: SiteConfig): string[] {
  const out: string[] = [];
  if (!s.name) out.push("Give your site a name.");
  if (!s.slug) out.push("Pick your site's address.");
  if (s.items.some((i) => i.kind === "book") && !s.hours.length) out.push("Add the hours people can book.");
  return out;
}

// ─── Paying ──────────────────────────────────────────────────────────────────
export type PayOption = { id: "venmo" | "cashapp" | "paypal" | "link"; label: string; url: string };
/** The owner's ways to be paid, each as a link a visitor opens (with the amount filled in where the app allows it). */
export function payOptions(pay: PayWays, amount: number, note: string): PayOption[] {
  const amt = amount > 0 ? (Math.round(amount * 100) / 100).toFixed(2) : "";
  const out: PayOption[] = [];
  if (pay.venmo) out.push({ id: "venmo", label: "Venmo", url: `https://venmo.com/u/${encodeURIComponent(pay.venmo)}${amt ? `?txn=pay&amount=${amt}&note=${encodeURIComponent(note.slice(0, 60))}` : ""}` });
  if (pay.cashapp) out.push({ id: "cashapp", label: "Cash App", url: `https://cash.app/$${encodeURIComponent(pay.cashapp)}${amt ? `/${amt}` : ""}` });
  if (pay.paypal) out.push({ id: "paypal", label: "PayPal", url: `https://paypal.me/${encodeURIComponent(pay.paypal)}${amt ? `/${amt}USD` : ""}` });
  if (pay.link) out.push({ id: "link", label: "Pay online", url: pay.link });
  return out;
}
export const money = (n: number) => (Number.isInteger(n) ? `$${n.toLocaleString("en-US")}` : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const priceText = (i: Pick<SiteItem, "price" | "priceNote">) => i.priceNote || (i.price > 0 ? money(i.price) : "");

// ─── Booking times ───────────────────────────────────────────────────────────
export type Busy = { date: string; start: string; end: string };
export const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const addDays = (day: string, n: number) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Today's date and the minute of the day in a time zone. */
export function nowIn(timeZone: string, at = new Date()): { date: string; minute: number } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minute: (Number(parts.hour) % 24) * 60 + Number(parts.minute) };
}

/** The times someone can book an item of `minutes`: inside the weekly hours, after the notice, before the last day,
 *  and never overlapping anything busy (the calendar's timed events and bookings already made). */
export function freeSlots(site: Pick<SiteConfig, "hours" | "slotMinutes" | "noticeHours" | "daysAhead">, minutes: number, now: { date: string; minute: number }, busy: Busy[], maxDays = site.daysAhead): { date: string; times: string[] }[] {
  const out: { date: string; times: string[] }[] = [];
  const step = site.slotMinutes || 30, len = Math.max(5, minutes || step);
  const earliest = now.minute + site.noticeHours * 60; // minutes after the start of today
  const byDay = new Map<string, [number, number][]>();
  for (const b of busy) {
    if (!TIME.test(b.start)) continue; // an all-day event doesn't block times
    const s = toMin(b.start), e = TIME.test(b.end) && toMin(b.end) > s ? toMin(b.end) : s + 60;
    byDay.set(b.date, [...(byDay.get(b.date) ?? []), [s, e]]);
  }
  for (let d = 0; d < Math.min(site.daysAhead, maxDays); d++) {
    const date = addDays(now.date, d);
    const dow = weekday(date);
    const times: string[] = [];
    for (const w of site.hours.filter((h) => h.day === dow)) {
      for (let t = toMin(w.start); t + len <= toMin(w.end); t += step) {
        if (d * 24 * 60 + t < earliest) continue;
        if ((byDay.get(date) ?? []).some(([s, e]) => t < e && s < t + len)) continue;
        if (!times.includes(fromMin(t))) times.push(fromMin(t));
      }
    }
    if (times.length) out.push({ date, times: times.sort() });
  }
  return out;
}

// ─── What visitors send ──────────────────────────────────────────────────────
export type InboxKind = "message" | "order" | "booking";
export type InboxStatus = "new" | "confirmed" | "done" | "cancelled";
export type InboxEntry = {
  id: string; at: string; kind: InboxKind; status: InboxStatus;
  name: string; email: string; phone: string; message: string;
  itemId?: string; itemName?: string; qty?: number; total?: number;
  date?: string; time?: string; minutes?: number;
  paid?: boolean; inCalendar?: boolean; inMoney?: boolean;
};

/** A visitor's message, order or booking, checked against the site. Returns the entry or what's wrong. */
export function cleanRequest(site: SiteConfig, kind: InboxKind, raw: any): { entry?: Omit<InboxEntry, "id" | "at" | "status">; problem?: string } {
  const name = line(raw?.name, 80).trim(), email = line(raw?.email, 120).trim(), phone = line(raw?.phone, 30).trim(), message = str(raw?.message, 1500).trim();
  if (!name) return { problem: "Add your name." };
  if (email && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(email)) return { problem: "That email doesn't look right." };
  if (phone && !/^\+?[0-9 ().-]{7,24}$/.test(phone)) return { problem: "That phone number doesn't look right." };
  if (!email && !phone) return { problem: "Add an email or phone number so they can reach you." };
  const base = { kind, name, email, phone, message };
  if (kind === "message") {
    if (!site.contactForm) return { problem: "This site doesn't take messages." };
    if (!message) return { problem: "Write a message." };
    return { entry: base };
  }
  const item = site.items.find((i) => i.id === raw?.itemId && i.kind === (kind === "order" ? "order" : "book"));
  if (!item) return { problem: "That isn't offered any more." };
  if (kind === "order") {
    const qty = Math.round(num(raw?.qty, 1, 99, 1));
    return { entry: { ...base, itemId: item.id, itemName: item.name, qty, total: Math.round(item.price * qty * 100) / 100, paid: false } };
  }
  const date = String(raw?.date ?? ""), time = String(raw?.time ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !TIME.test(time)) return { problem: "Pick a day and time." };
  return { entry: { ...base, itemId: item.id, itemName: item.name, date, time, minutes: item.minutes, total: item.price, paid: false } };
}

// ─── The public page ─────────────────────────────────────────────────────────
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const attr = esc;
const paras = (s: string) => s.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
const FONTS: Record<TemplateDef["font"], string> = {
  sans: `Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`,
  serif: `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Times New Roman", serif`,
  rounded: `ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", Inter, sans-serif`,
};
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = hexRgb(h); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a: string, b: string, t: number) => "#" + hexRgb(a).map((v, i) => Math.round(v + (hexRgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
/** The accent as a colour that reads on `bg` (lightened on dark grounds, darkened on light ones). */
export function readableAccent(accent: string, bg: string, need = 3.2): string {
  const toward = lum(bg) < 0.2 ? "#ffffff" : "#000000";
  for (let t = 0; t <= 1.0001; t += 0.05) { const c = mix(accent, toward, t); if (contrast(c, bg) >= need) return c; }
  return toward;
}
/** Words on a solid accent button: white, or near-black on a pale accent. */
export const onAccent = (accent: string) => (contrast("#ffffff", accent) >= 4.5 ? "#ffffff" : "#111111");

function paletteVars(p: Palette, accent: string) {
  const a = readableAccent(accent, p.bg);
  return `--bg:${p.bg};--surface:${p.surface};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${a};--on-accent:${onAccent(a)};`;
}

export type PublicSite = Omit<SiteConfig, "published" | "calendar" | "approveBookings" | "domain" | "timeZone"> & { timeZone: string };
/** What visitors may see (the calendar choice and settings stay private). */
export function publicView(s: SiteConfig): PublicSite {
  const { published: _p, calendar: _c, approveBookings: _a, domain: _d, ...rest } = s;
  return rest;
}

/** The website (mode "site") or the link-in-bio page (mode "links"), as a whole HTML document.
 *  `api` is where its forms send (the same site), `preview` turns the forms off (the app's preview). */
export function sitePage(s: PublicSite, opts: { mode: "site" | "links"; api: string; home: string; origin?: string; preview?: boolean; madeWith?: boolean;
  /** Put before picture addresses (the iPhone app's preview, whose own address isn't the server's). */ assets?: string }): string {
  const t = templateOf(s.template);
  const pic = (u: string) => attr((opts.assets || "") + u);
  const light = paletteVars(t.light, s.accent), dark = paletteVars(t.dark, s.accent);
  const scheme = s.scheme === "auto" ? `:root{${light}color-scheme:light dark}@media (prefers-color-scheme:dark){:root{${dark}}}` : `:root{${s.scheme === "dark" ? dark : light}color-scheme:${s.scheme}}`;
  const r = Math.min(t.radius, 28);
  const btnR = t.radius >= 999 ? 999 : Math.min(t.radius, 14);
  const css = `${scheme}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 ${FONTS[t.font]};-webkit-font-smoothing:antialiased}
a{color:var(--accent)}img{max-width:100%;display:block}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.top{display:flex;align-items:center;gap:12px;padding:16px 0}.top .logo{width:44px;height:44px;border-radius:${Math.min(r, 14)}px;object-fit:cover}.top b{font-size:18px}.top nav{margin-left:auto;display:flex;gap:16px;flex-wrap:wrap}.top nav a{color:var(--ink);text-decoration:none;font-weight:600;font-size:15px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 22px;border-radius:${btnR}px;background:var(--accent);color:var(--on-accent);font-weight:700;text-decoration:none;border:0;font:inherit;font-weight:700;cursor:pointer}
.btn.ghost{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--line)}
.hero{padding:48px 0 40px}.hero h1{font-size:clamp(34px,6vw,60px);line-height:1.05;margin:0 0 14px;letter-spacing:-.02em}.hero p.tag{font-size:clamp(17px,2.2vw,21px);color:var(--muted);margin:0 0 26px}
.hero.split{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center}.hero.split img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:${r}px}
.hero.center{text-align:center}.hero.center .cta{justify-content:center}.hero.center img{margin:28px auto 0;width:100%;max-height:520px;object-fit:cover;border-radius:${r}px}
.hero.cover{position:relative;min-height:460px;display:flex;align-items:flex-end;padding:0;margin:0 0 20px;border-radius:${r}px;overflow:hidden;background:var(--surface)}
.hero.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.hero.cover .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.72))}
.hero.cover .in{position:relative;padding:36px 32px;color:#fff}.hero.cover .in p.tag{color:rgba(255,255,255,.88)}.hero.cover.noimg .shade{display:none}.hero.cover.noimg .in{color:var(--ink)}.hero.cover.noimg .in p.tag{color:var(--muted)}
.cta{display:flex;gap:12px;flex-wrap:wrap}
section{padding:36px 0;border-top:1px solid var(--line)}section h2{font-size:clamp(24px,3.4vw,32px);margin:0 0 18px;letter-spacing:-.01em}
.about p{max-width:720px;color:var(--ink);margin:0 0 12px}
.items{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
.item{display:flex;flex-direction:column;background:var(--surface);border-radius:${r}px;overflow:hidden;border:1px solid var(--line)}.item img{width:100%;aspect-ratio:4/3;object-fit:cover}
.item .in{padding:16px;display:flex;flex-direction:column;gap:6px;flex:1}.item h3{margin:0;font-size:18px}.item .price{font-weight:800;color:var(--ink)}.item .meta{color:var(--muted);font-size:14px}.item p{margin:0;color:var(--muted);font-size:15px}.item .btn{margin-top:auto;align-self:flex-start;min-height:42px;padding:0 18px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.gallery img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:${Math.min(r, 16)}px}
.links{display:flex;flex-direction:column;gap:12px;max-width:560px}.links a{display:flex;align-items:center;justify-content:center;min-height:56px;padding:10px 18px;border-radius:${btnR}px;background:var(--surface);border:1px solid var(--line);color:var(--ink);font-weight:700;text-decoration:none;text-align:center}
.links a:hover{border-color:var(--accent)}
.reach{display:flex;flex-direction:column;gap:6px;color:var(--muted)}.reach a{color:var(--ink);font-weight:600}
form{display:grid;gap:12px;max-width:560px}label{display:grid;gap:5px;font-size:14px;font-weight:600;color:var(--ink)}
input,textarea,select{font:inherit;font-size:16px;padding:12px 14px;border-radius:${Math.min(btnR, 12)}px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);width:100%}
input:focus,textarea:focus,select:focus{outline:2px solid var(--accent);outline-offset:1px}textarea{min-height:120px;resize:vertical}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.note{padding:12px 14px;border-radius:12px;background:var(--surface);color:var(--ink);font-weight:600}.note.bad{box-shadow:inset 3px 0 0 #dc2626}
.slots{display:flex;flex-wrap:wrap;gap:8px}.slots button{min-height:40px;padding:0 14px;border-radius:${btnR}px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-weight:600;cursor:pointer}
.slots button[aria-pressed=true]{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.days{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px}.days button{flex:none;min-width:76px;padding:8px 10px;border-radius:12px;border:1.5px solid var(--line);background:var(--bg);color:var(--ink);font:inherit;font-size:14px;cursor:pointer;line-height:1.25}
.days button[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.pay{display:flex;flex-wrap:wrap;gap:10px}
dialog{border:0;border-radius:${Math.min(r, 20)}px;padding:0;max-width:560px;width:calc(100% - 24px);background:var(--bg);color:var(--ink);box-shadow:0 30px 80px rgba(0,0,0,.35)}dialog::backdrop{background:rgba(0,0,0,.5)}
dialog .in{padding:22px;display:grid;gap:14px}dialog h3{margin:0;font-size:22px}.x{justify-self:end;background:none;border:0;color:var(--muted);font:inherit;font-size:15px;cursor:pointer}
footer{padding:30px 0 40px;color:var(--muted);font-size:14px;border-top:1px solid var(--line)}footer a{color:var(--muted)}
.bio{max-width:560px;margin:0 auto;padding:44px 20px 30px;text-align:center}.bio .logo{width:96px;height:96px;border-radius:50%;object-fit:cover;margin:0 auto 14px}.bio h1{font-size:26px;margin:0}.bio p{color:var(--muted);margin:6px 0 24px}.bio .links{margin:0 auto}
@media (max-width:760px){.hero.split{grid-template-columns:1fr}.hero{padding:28px 0}.hero.cover{min-height:380px;border-radius:0;margin:0 -20px 20px}.top nav{display:none}}`;
  const head = (title: string) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${attr(s.tagline || s.about.slice(0, 150))}"><meta property="og:title" content="${attr(s.name)}"><meta property="og:description" content="${attr(s.tagline)}">${opts.origin ? `<meta property="og:url" content="${attr(opts.origin + (opts.home.startsWith("/") ? opts.home : "/"))}">` : ""}${s.hero || s.logo ? `<meta property="og:image" content="${attr((opts.origin || "") + (s.hero || s.logo))}">` : ""}
<meta name="theme-color" content="${s.scheme === "dark" ? t.dark.bg : t.light.bg}">${s.logo ? `<link rel="icon" href="${pic(s.logo)}">` : ""}<style>${css}</style></head>`;
  const links = s.links.map((l) => `<a href="${attr(l.url)}" rel="noopener" target="_blank">${esc(l.label)}</a>`).join("");
  const made = opts.madeWith === false ? "" : ` · Made with <a href="https://arisetodo.com" rel="noopener">Arise</a>`;

  if (opts.mode === "links") {
    return `${head(s.name)}<body data-testid="site-links"><main class="bio">${s.logo ? `<img class="logo" src="${pic(s.logo)}" alt="">` : ""}<h1>${esc(s.name)}</h1>${s.tagline ? `<p>${esc(s.tagline)}</p>` : "<p></p>"}
<div class="links"><a href="${attr(opts.home)}">${esc(s.items.length ? s.sectionTitle : "Website")}</a>${links}</div></main><footer class="wrap" style="text-align:center;border:0">© ${esc(s.name)}${made}</footer></body></html>`;
  }

  const order = s.items.filter((i) => i.kind === "order"), book = s.items.filter((i) => i.kind === "book");
  const itemCard = (i: SiteItem) => `<article class="item">${i.image ? `<img src="${pic(i.image)}" alt="" loading="lazy">` : ""}<div class="in"><h3>${esc(i.name)}</h3>
<div class="meta">${[priceText(i) && `<span class="price">${esc(priceText(i))}</span>`, i.kind === "book" && i.minutes ? `${i.minutes} min` : ""].filter(Boolean).join(" · ")}</div>${i.text ? `<p>${esc(i.text)}</p>` : ""}
<button class="btn" type="button" data-open="${i.kind}" data-item="${attr(i.id)}" data-testid="site-${i.kind}-${attr(i.id)}">${i.kind === "book" ? "Book" : "Order"}</button></div></article>`;
  const mainCta = book.length ? `<a class="btn" href="#offer">${esc(s.sectionTitle || "Book now")}</a>` : order.length ? `<a class="btn" href="#offer">${esc(s.sectionTitle || "Order")}</a>` : s.contactForm ? `<a class="btn" href="#contact">Get in touch</a>` : "";
  const second = s.contactForm && (book.length || order.length) ? `<a class="btn ghost" href="#contact">Contact</a>` : "";
  const heroImg = s.hero ? `<img src="${pic(s.hero)}" alt="">` : "";
  const heroText = `<h1>${esc(s.name || "Your site")}</h1>${s.tagline ? `<p class="tag">${esc(s.tagline)}</p>` : ""}<div class="cta">${mainCta}${second}</div>`;
  const hero = t.hero === "cover" ? `<div class="hero cover${heroImg ? "" : " noimg"}">${heroImg}<div class="shade"></div><div class="in">${heroText}</div></div>`
    : t.hero === "split" && heroImg ? `<div class="hero split"><div>${heroText}</div>${heroImg}</div>` : `<div class="hero center">${heroText}${heroImg}</div>`;
  const nav = [s.about && `<a href="#about">About</a>`, s.items.length && `<a href="#offer">${esc(s.sectionTitle)}</a>`, s.gallery.length && `<a href="#photos">Photos</a>`, s.links.length && `<a href="#links">Links</a>`, s.contactForm && `<a href="#contact">Contact</a>`].filter(Boolean).join("");
  const reach = [s.phone && `<a href="tel:${attr(s.phone.replace(/[^0-9+]/g, ""))}">${esc(s.phone)}</a>`, s.email && `<a href="mailto:${attr(s.email)}">${esc(s.email)}</a>`, s.address && `<span>${esc(s.address)}</span>`].filter(Boolean).join("");
  const payNote = [payOptions(s.pay, 0, "").map((p) => p.label).join(", "), s.pay.inPerson ? "in person" : ""].filter(Boolean).join(" or ");
  const data = JSON.stringify({ api: opts.api, preview: !!opts.preview, items: s.items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, price: i.price, minutes: i.minutes })), pay: s.pay, inPerson: s.pay.inPerson, tz: s.timeZone })
    .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const body = `<body data-testid="site-page"><div class="wrap">
<header class="top">${s.logo ? `<img class="logo" src="${pic(s.logo)}" alt="">` : ""}<b>${esc(s.name)}</b><nav>${nav}</nav></header>
${hero}
${s.about ? `<section id="about" class="about"><h2>About</h2>${paras(s.about)}</section>` : ""}
${s.items.length ? `<section id="offer"><h2>${esc(s.sectionTitle)}</h2><div class="items">${[...book, ...order].map(itemCard).join("")}</div>${payNote && order.length ? `<p class="meta" style="color:var(--muted);margin-top:14px">Pay with ${esc(payNote)}.</p>` : ""}</section>` : ""}
${s.gallery.length ? `<section id="photos"><h2>Photos</h2><div class="gallery">${s.gallery.map((g) => `<img src="${pic(g)}" alt="" loading="lazy">`).join("")}</div></section>` : ""}
${s.links.length ? `<section id="links"><h2>Links</h2><div class="links">${links}</div></section>` : ""}
${s.contactForm || reach ? `<section id="contact"><h2>Contact</h2>${reach ? `<div class="reach" style="margin-bottom:18px">${reach}</div>` : ""}${s.contactForm ? `<form data-kind="message" data-testid="site-contact-form">
<label>Your name<input name="name" autocomplete="name" required maxlength="80"></label>
<label>Email<input name="email" type="email" autocomplete="email" maxlength="120"></label>
<label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label>
<label>Message<textarea name="message" required maxlength="1500"></textarea></label>
<label class="hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="btn" type="submit">Send</button><div class="out" role="status" aria-live="polite"></div></form>` : ""}</section>` : ""}
<footer>© ${new Date().getFullYear()} ${esc(s.name)}${made}</footer></div>
<dialog id="dlg"><div class="in"><button class="x" type="button" data-close>Close</button><h3 id="dlg-title"></h3><div id="dlg-body"></div></div></dialog>
<script>(function(){var D=${data};var dlg=document.getElementById("dlg"),title=document.getElementById("dlg-title"),box=document.getElementById("dlg-body");
function h(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function cash(n){return "$"+(Math.round(n*100)/100).toFixed(n%1?2:0)}
function send(kind,body,out,done){if(D.preview){out.className="note";out.textContent="This is a preview. Visitors can send this once your site is live.";return}
out.className="note";out.textContent="Sending…";fetch(D.api+"/"+kind,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||"That didn't go through. Try again.");return j})}).then(function(j){out.className="note";out.textContent=j.message||"Sent.";if(done)done(j)}).catch(function(e){out.className="note bad";out.textContent=e.message})}
function fields(f){var o={};new FormData(f).forEach(function(v,k){o[k]=String(v)});return o}
function wire(f,extra,done){f.addEventListener("submit",function(e){e.preventDefault();var o=fields(f);if(o.website)return;var b=Object.assign(o,extra?extra():{});send(f.getAttribute("data-kind"),b,f.querySelector(".out"),done)})}
document.querySelectorAll("form[data-kind=message]").forEach(function(f){wire(f,null,function(){f.reset()})});
function who(){return '<label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120"></label><label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label><label class="hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label>'}
function payButtons(it,qty){var amt=it.price*(qty||1),note=it.name,p=D.pay,a=amt>0?(Math.round(amt*100)/100).toFixed(2):"",o=[];
if(p.venmo)o.push(['Venmo','https://venmo.com/u/'+encodeURIComponent(p.venmo)+(a?'?txn=pay&amount='+a+'&note='+encodeURIComponent(note.slice(0,60)):'')]);
if(p.cashapp)o.push(['Cash App','https://cash.app/$'+encodeURIComponent(p.cashapp)+(a?'/'+a:'')]);
if(p.paypal)o.push(['PayPal','https://paypal.me/'+encodeURIComponent(p.paypal)+(a?'/'+a+'USD':'')]);
if(p.link)o.push(['Pay online',p.link]);
return (o.length?'<p style="margin:0">Pay now'+(a?' ('+cash(amt)+')':'')+':</p><div class="pay">'+o.map(function(x){return '<a class="btn" target="_blank" rel="noopener" href="'+h(x[1])+'">'+h(x[0])+'</a>'}).join("")+'</div>':'')+(D.inPerson?'<p style="margin:0;color:var(--muted)">'+(o.length?'Or pay in person.':'You pay in person.')+'</p>':'')}
function dayLabel(d){var x=new Date(d+"T12:00:00Z");return x.toLocaleDateString(undefined,{weekday:"short",timeZone:"UTC"})+"<br><b>"+x.toLocaleDateString(undefined,{month:"short",day:"numeric",timeZone:"UTC"})+"</b>"}
function timeLabel(t){var p=t.split(":"),hh=+p[0];return (hh%12||12)+":"+p[1]+(hh<12?" AM":" PM")}
function openOrder(it){title.textContent="Order "+it.name;box.innerHTML='<form data-kind="order"><label>How many<input name="qty" type="number" min="1" max="99" value="1"></label>'+who()+'<label>Anything they should know<textarea name="message" maxlength="1500" style="min-height:80px"></textarea></label><button class="btn" type="submit">Send order</button><div class="out" role="status" aria-live="polite"></div></form>';
var f=box.querySelector("form");wire(f,function(){return{itemId:it.id}},function(j){var q=+(f.qty.value||1);f.outerHTML='<div class="note">'+h(j.message||"Order sent.")+'</div>'+payButtons(it,q)});dlg.showModal()}
function openBook(it){title.textContent="Book "+it.name;box.innerHTML='<p class="out note">Finding open times…</p>';dlg.showModal();
if(D.preview){box.innerHTML='<p class="note">Visitors see your open times here, and pick one, once your site is live.</p>';return}
fetch(D.api+"/slots?item="+encodeURIComponent(it.id)).then(function(r){return r.json()}).then(function(j){var days=(j&&j.days)||[];if(!days.length){box.innerHTML='<p class="note">No open times right now. Send a message instead.</p>';return}
var pick={date:days[0].date,time:""};box.innerHTML='<div class="days" role="group" aria-label="Day"></div><div class="slots" role="group" aria-label="Time" style="margin-top:12px"></div><p style="margin:8px 0 0;color:var(--muted);font-size:13px">Times are in '+h(j.zoneName||D.tz)+'.</p><form data-kind="booking" style="margin-top:14px" hidden>'+who()+'<label>Anything they should know<textarea name="message" maxlength="1500" style="min-height:80px"></textarea></label><button class="btn" type="submit">Book it</button><div class="out" role="status" aria-live="polite"></div></form>';
var dayBox=box.querySelector(".days"),slotBox=box.querySelector(".slots"),f=box.querySelector("form");
function draw(){dayBox.innerHTML=days.map(function(d){return '<button type="button" data-d="'+d.date+'" aria-pressed="'+(d.date===pick.date)+'">'+dayLabel(d.date)+'</button>'}).join("");var d=days.filter(function(x){return x.date===pick.date})[0];slotBox.innerHTML=(d?d.times:[]).map(function(t){return '<button type="button" data-t="'+t+'" aria-pressed="'+(t===pick.time)+'">'+timeLabel(t)+'</button>'}).join("");f.hidden=!pick.time}
dayBox.addEventListener("click",function(e){var b=e.target.closest("button");if(b){pick.date=b.getAttribute("data-d");pick.time="";draw()}});
slotBox.addEventListener("click",function(e){var b=e.target.closest("button");if(b){pick.time=b.getAttribute("data-t");draw()}});draw();
wire(f,function(){return{itemId:it.id,date:pick.date,time:pick.time}},function(j){box.innerHTML='<div class="note">'+h(j.message||"Booked.")+'</div>'+(it.price>0?payButtons(it,1):'')})}).catch(function(){box.innerHTML='<p class="note bad">Open times didn\\'t load. Try again.</p>'})}
document.addEventListener("click",function(e){var b=e.target.closest("[data-open]");if(b){var it=D.items.filter(function(x){return x.id===b.getAttribute("data-item")})[0];if(it){(it.kind==="book"?openBook:openOrder)(it)}}if(e.target.closest("[data-close]"))dlg.close()});
})();</script></body></html>`;
  return `${head(s.name ? `${s.name}${s.tagline ? ` · ${s.tagline}` : ""}` : "Arise Sites")}${body}`;
}

/** A plain page for an address with no live site. */
export function notFoundPage(): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 Inter,system-ui,sans-serif;background:#f6f6fa;color:#16151f}@media (prefers-color-scheme:dark){body{background:#0e0e14;color:#f2f1f8}}div{text-align:center;padding:24px}a{color:inherit}</style></head>
<body><div><h1>This site isn't here</h1><p>It may not be published yet, or its address changed.</p><p><a href="https://arisetodo.com">Make your own with Arise</a></p></div></body></html>`;
}
