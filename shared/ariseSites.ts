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
//
// Dec 15, 2026 (the owner: "improve arise sites ... better with more features, perfected with more templates"):
// 18 templates (gyms, restaurants, photographers, churches, real estate, tutors, nonprofits, home services, events,
// musicians, wellness, portfolios), each with its own starting content (starterSite), two more hero styles and
// heading fonts; and new sections: an announcement bar, highlights, reviews, questions and answers, opening hours
// with "Open now", groups in the menu or services, the order of the sections, directions, social links, and the
// business details search engines read (schema.org).

// ─── Limits ──────────────────────────────────────────────────────────────────
export const SITE_LIMITS = { links: 24, items: 40, gallery: 12, hours: 28, inbox: 1000, text: 2000, name: 80, line: 160, highlights: 4, reviews: 12, faq: 20, team: 12, events: 30 };
export const SLOT_MINUTES = [15, 20, 30, 45, 60, 90, 120] as const;

// ─── Templates ───────────────────────────────────────────────────────────────
export type SiteTemplate = "studio" | "salon" | "shop" | "creator" | "family" | "minimal"
  | "iron" | "bistro" | "lens" | "gather" | "estate" | "classroom" | "cause" | "pro" | "celebrate" | "stage" | "calm" | "folio"
  | "fade" | "sweet" | "garage" | "paws" | "counsel" | "launch";
export type Scheme = "light" | "dark" | "auto";
type Palette = { bg: string; surface: string; ink: string; muted: string; line: string };
export type TemplateDef = {
  id: SiteTemplate; name: string; blurb: string; for: string;
  /** The body's font; headings use `heads` when set (bold condensed, high-contrast elegant, or typewriter). */
  font: "sans" | "serif" | "rounded"; heads?: "display" | "elegant" | "mono";
  /** split: words beside the photo · cover: words over it · center: centred · band: a block of colour ·
   *  stack: big words, then a wide photo. */
  hero: "split" | "cover" | "center" | "band" | "stack"; radius: number;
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
  { id: "iron", name: "Iron", blurb: "Bold, strong type and a big Book a session", for: "Gyms, trainers, coaches", font: "sans", heads: "display", hero: "band", radius: 8, accent: "#dc2626",
    light: { bg: "#ffffff", surface: "#f4f4f5", ink: "#0a0a0a", muted: "#52525b", line: "#e4e4e7" }, dark: { bg: "#09090b", surface: "#18181b", ink: "#fafafa", muted: "#a1a1aa", line: "#27272a" } },
  { id: "bistro", name: "Bistro", blurb: "Warm and classic, with the menu in groups", for: "Restaurants, cafés, food trucks", font: "sans", heads: "elegant", hero: "cover", radius: 12, accent: "#b45309",
    light: { bg: "#fffcf7", surface: "#f7efe3", ink: "#2a1f14", muted: "#6b5a47", line: "#eadfcd" }, dark: { bg: "#14100b", surface: "#221b13", ink: "#f6ecdf", muted: "#c7b49c", line: "#3a2f22" } },
  { id: "lens", name: "Lens", blurb: "Your work, big and wide, with packages to book", for: "Photographers, videographers, artists", font: "sans", hero: "stack", radius: 4, accent: "#f97316",
    light: { bg: "#fafafa", surface: "#f0f0f0", ink: "#111111", muted: "#5c5c5c", line: "#e2e2e2" }, dark: { bg: "#0a0a0a", surface: "#161616", ink: "#f2f2f2", muted: "#a3a3a3", line: "#262626" } },
  { id: "gather", name: "Gather", blurb: "Welcoming, with service times and events", for: "Churches, ministries, groups", font: "serif", hero: "center", radius: 16, accent: "#1d4ed8",
    light: { bg: "#fbfcff", surface: "#eef2fb", ink: "#121a2e", muted: "#4d5875", line: "#dde4f3" }, dark: { bg: "#0b0f1a", surface: "#141b2b", ink: "#edf1fb", muted: "#aab4cc", line: "#252f45" } },
  { id: "estate", name: "Estate", blurb: "Polished, with listings and a Book a showing", for: "Real estate, rentals, property", font: "sans", heads: "elegant", hero: "split", radius: 10, accent: "#0f766e",
    light: { bg: "#ffffff", surface: "#f3f6f5", ink: "#10201d", muted: "#50625e", line: "#dfe7e5" }, dark: { bg: "#0a1110", surface: "#141e1c", ink: "#edf5f3", muted: "#a7bab6", line: "#243230" } },
  { id: "classroom", name: "Classroom", blurb: "Friendly and clear, with lessons to book", for: "Tutors, teachers, classes", font: "rounded", hero: "band", radius: 18, accent: "#2563eb",
    light: { bg: "#ffffff", surface: "#f1f5fd", ink: "#0f1b33", muted: "#4f5d7a", line: "#dfe6f5" }, dark: { bg: "#0a1020", surface: "#131b30", ink: "#edf2fd", muted: "#a9b5cf", line: "#243050" } },
  { id: "cause", name: "Cause", blurb: "Your mission up front, with a big Give", for: "Nonprofits, fundraisers, causes", font: "sans", hero: "cover", radius: 14, accent: "#16a34a",
    light: { bg: "#fbfdfb", surface: "#eef6ef", ink: "#102014", muted: "#4d6352", line: "#dceadf" }, dark: { bg: "#0a120c", surface: "#131f16", ink: "#ecf6ee", muted: "#a6bdaa", line: "#223326" } },
  { id: "pro", name: "Pro Service", blurb: "Trustworthy, with a quick Get a quote", for: "Cleaning, lawn, repair, home services", font: "sans", hero: "split", radius: 12, accent: "#0284c7",
    light: { bg: "#ffffff", surface: "#f0f6fa", ink: "#0d1b26", muted: "#4b5f6e", line: "#dce8f0" }, dark: { bg: "#08121a", surface: "#111e28", ink: "#eaf3f9", muted: "#a2b6c4", line: "#20313f" } },
  { id: "celebrate", name: "Celebrate", blurb: "Elegant, for the big day and every detail", for: "Weddings, parties, events", font: "serif", heads: "elegant", hero: "center", radius: 24, accent: "#a16207",
    light: { bg: "#fffdf9", surface: "#f8f1e6", ink: "#2b2416", muted: "#6e6250", line: "#eee3d0" }, dark: { bg: "#13110c", surface: "#211d14", ink: "#f8f1e4", muted: "#cbbd9f", line: "#3a3324" } },
  { id: "stage", name: "Stage", blurb: "Loud and dark, with shows, music and merch", for: "Musicians, DJs, bands, performers", font: "sans", heads: "display", hero: "cover", radius: 999, accent: "#f43f5e",
    light: { bg: "#fff8f9", surface: "#fdecef", ink: "#1f0a10", muted: "#6b4650", line: "#f6d8de" }, dark: { bg: "#0c0609", surface: "#1a0e13", ink: "#fdeef1", muted: "#cfa5b0", line: "#341c25" } },
  { id: "calm", name: "Calm", blurb: "Soft and quiet, with sessions to book", for: "Spas, yoga, wellness, therapy", font: "serif", hero: "stack", radius: 28, accent: "#5b8a72",
    light: { bg: "#fbfaf6", surface: "#f0f1ea", ink: "#1f2620", muted: "#5d665d", line: "#e2e5da" }, dark: { bg: "#0f120f", surface: "#1a1f1a", ink: "#eef1ea", muted: "#b0b9ad", line: "#2b332b" } },
  { id: "folio", name: "Folio", blurb: "Simple and sharp, all about your work", for: "Portfolios, freelancers, résumés", font: "sans", heads: "mono", hero: "stack", radius: 0, accent: "#4338ca",
    light: { bg: "#ffffff", surface: "#f5f5f7", ink: "#111118", muted: "#55556a", line: "#e4e4ec" }, dark: { bg: "#0c0c10", surface: "#17171e", ink: "#f2f2f7", muted: "#ababbd", line: "#2a2a35" } },
  // Dec 15, 2026: six more (the owner: "more features and templates").
  { id: "fade", name: "Fade", blurb: "Sharp and dark, with the chair a tap away", for: "Barbershops, tattoo, braids", font: "sans", heads: "display", hero: "cover", radius: 6, accent: "#d4a017",
    light: { bg: "#fbfaf7", surface: "#f1eee6", ink: "#14120d", muted: "#5d574a", line: "#e4dfd2" }, dark: { bg: "#0b0a08", surface: "#171511", ink: "#f6f2e8", muted: "#b9b19f", line: "#2a2620" } },
  { id: "sweet", name: "Sweet", blurb: "Soft pastels and rounded type, made for treats", for: "Bakeries, cake makers, candy, ice cream", font: "rounded", hero: "center", radius: 26, accent: "#db2777",
    light: { bg: "#fff9fb", surface: "#fdeef4", ink: "#2a1420", muted: "#74505f", line: "#f7dbe6" }, dark: { bg: "#150b10", surface: "#24131b", ink: "#fceef4", muted: "#d4aebd", line: "#3d2230" } },
  { id: "garage", name: "Garage", blurb: "Tough and clear, with services and a quick quote", for: "Auto repair, detailing, tires, towing", font: "sans", heads: "display", hero: "band", radius: 6, accent: "#eab308",
    light: { bg: "#ffffff", surface: "#f3f4f6", ink: "#0b0f14", muted: "#4b5563", line: "#e5e7eb" }, dark: { bg: "#0a0c0f", surface: "#15181d", ink: "#f3f4f6", muted: "#9ca3af", line: "#262a31" } },
  { id: "paws", name: "Paws", blurb: "Playful and warm, with visits to book", for: "Pet grooming, sitting, walking, vets", font: "rounded", hero: "split", radius: 24, accent: "#f97316",
    light: { bg: "#fffcf8", surface: "#fdf1e4", ink: "#241a10", muted: "#6c5844", line: "#f3e2cd" }, dark: { bg: "#130e09", surface: "#221911", ink: "#fbf1e5", muted: "#cdb79c", line: "#3b2d1f" } },
  { id: "counsel", name: "Counsel", blurb: "Calm, serious and trusted, with a free first talk", for: "Law, tax, accounting, insurance", font: "serif", heads: "elegant", hero: "split", radius: 8, accent: "#1e3a8a",
    light: { bg: "#fdfdfb", surface: "#f2f3f6", ink: "#0f1729", muted: "#4a5468", line: "#e0e3ea" }, dark: { bg: "#0a0d16", surface: "#131828", ink: "#edf0f7", muted: "#a8b1c6", line: "#242c42" } },
  { id: "launch", name: "Launch", blurb: "Modern and bold, with a big Get started", for: "Apps, startups, online businesses", font: "sans", hero: "stack", radius: 16, accent: "#4338ca",
    light: { bg: "#ffffff", surface: "#f4f4fb", ink: "#0e0e1b", muted: "#55566e", line: "#e3e3f0" }, dark: { bg: "#08081a", surface: "#121227", ink: "#f1f1ff", muted: "#aeb0d0", line: "#25254a" } },
];
export const templateOf = (id: string) => SITE_TEMPLATES.find((t) => t.id === id) ?? SITE_TEMPLATES[0];
export const SITE_ACCENTS = ["#4f46e5", "#2563eb", "#0d9488", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#be185d", "#a855f7", "#111827"];

// ─── What a site holds ───────────────────────────────────────────────────────
export type SiteLink = { id: string; label: string; url: string };
export type ItemKind = "order" | "book";
export type SiteItem = { id: string; kind: ItemKind; name: string; text: string;
  /** A heading it goes under ("Breakfast", "Haircuts"); empty means no heading. */
  group?: string;
  /** Dollars. 0 means free, or "ask" when priceNote says so. */
  price: number; priceNote: string;
  /** How long a booking takes, in minutes (Book now only). */
  minutes: number; image: string };
export type HoursWindow = { day: number; start: string; end: string };
export type PayWays = { venmo: string; cashapp: string; paypal: string; link: string; inPerson: boolean };
export type Highlight = { id: string; value: string; label: string };
/** A review the owner copies in from a real customer. */
export type Review = { id: string; quote: string; name: string; detail: string; stars: number };
export type Faq = { id: string; q: string; a: string };
/** The parts of the page, in the order the owner picks (the top and the footer always stay where they are). */
/** A person on the team: shown with their picture, role and a line about them. */
export type TeamMember = { id: string; name: string; role: string; bio: string; photo: string };
/** Something coming up: a class, a show, a service, an open house. Past ones hide on their own. */
export type SiteEvent = { id: string; date: string; time: string; title: string; place: string; text: string; link: string };
export type SectionId = "highlights" | "about" | "team" | "offer" | "events" | "reviews" | "photos" | "video" | "hours" | "faq" | "signup" | "links" | "contact";
export const SECTION_ORDER: readonly SectionId[] = ["highlights", "about", "offer", "events", "reviews", "photos", "video", "team", "hours", "faq", "signup", "links", "contact"];
export const SECTION_NAMES: Record<SectionId, string> = { highlights: "Highlights", about: "About", team: "Team", offer: "Order & Book", events: "Events", reviews: "Reviews", photos: "Photos", video: "Video", hours: "Opening hours", faq: "Questions", signup: "Join the list", links: "Links", contact: "Contact" };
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
  /** A bar across the very top ("Closed Dec 24-26"), with an optional link. */
  announce: string; announceLink: string;
  /** Up to four short facts under the top ("10 years", "Same-week appointments"). */
  highlights: Highlight[];
  reviews: Review[];
  faq: Faq[];
  /** When the business is open, shown with "Open now"; empty hides the section. Separate from booking hours. */
  openHours: HoursWindow[];
  /** The order of the sections on the page. */
  order: SectionId[];
  /** Dec 15, 2026: the team, events coming up, a video (YouTube or Vimeo), an email list to join, a map by the address,
   *  a bar of buttons at the bottom on phones, a countdown at the top, and the words search engines show. */
  team: TeamMember[];
  events: SiteEvent[];
  video: string;
  signup: { on: boolean; title: string; text: string };
  showMap: boolean;
  actionBar: boolean;
  countdown: { date: string; label: string };
  seoTitle: string; seoDescription: string;
};

export const SECTION_TITLES = ["Order", "Book now", "Menu", "Services", "Shop", "Classes"] as const;

export const emptySite = (): SiteConfig => ({
  published: false, slug: "", template: "studio", scheme: "auto", accent: SITE_TEMPLATES[0].accent,
  name: "", tagline: "", about: "", logo: "", hero: "", gallery: [], email: "", phone: "", address: "",
  links: [], items: [], sectionTitle: "Book now",
  hours: [1, 2, 3, 4, 5].map((day) => ({ day, start: "09:00", end: "17:00" })), slotMinutes: 30, noticeHours: 2, daysAhead: 30, timeZone: "America/Denver",
  calendar: "life", approveBookings: false, contactForm: true,
  pay: { venmo: "", cashapp: "", paypal: "", link: "", inPerson: true }, domain: "",
  announce: "", announceLink: "", highlights: [], reviews: [], faq: [], openHours: [], order: [...SECTION_ORDER],
  team: [], events: [], video: "", signup: { on: false, title: "Join the list", text: "News and offers, now and then. No spam." }, showMap: true, actionBar: true,
  countdown: { date: "", label: "" }, seoTitle: "", seoDescription: "",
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
/** A YouTube or Vimeo link as the address to play it in the page (privacy-enhanced YouTube), or "" for anything else. */
export function videoEmbed(v: unknown): string {
  const u = cleanUrl(v);
  if (!u) return "";
  try {
    const x = new URL(u), h = x.hostname.replace(/^(www\.|m\.)/, "");
    let yt = "";
    if (h === "youtu.be") yt = x.pathname.slice(1);
    else if (h === "youtube.com" || h === "youtube-nocookie.com") yt = x.searchParams.get("v") || (/^\/(embed|shorts|live)\/([^/]+)/.exec(x.pathname)?.[2] ?? "");
    if (yt && /^[A-Za-z0-9_-]{6,20}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}`;
    const vm = h === "vimeo.com" || h === "player.vimeo.com" ? /(\d{5,12})/.exec(x.pathname)?.[1] : "";
    if (vm) return `https://player.vimeo.com/video/${vm}`;
  } catch { /* not a link */ }
  return "";
}

export const slugify = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
/** Addresses Arise keeps for itself. */
export const RESERVED_SLUGS = new Set(["admin", "api", "app", "arise", "assets", "help", "links", "login", "new", "settings", "signin", "signup", "site", "sites", "support", "www"]);
export const slugOk = (s: string) => SLUG.test(s) && !RESERVED_SLUGS.has(s) && !s.includes("--");

/** A domain the owner owns, like www.mybakery.com (no Arise address, no paths). */
export function cleanDomain(v: unknown): string {
  const s = line(v, 120).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
  if (!/^(?=.{4,120}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) return "";
  if (/(^|\.)(arisetodo\.com|todosuperapp\.com|arisereader\.com|onrender\.com|localhost)$/.test(s)) return "";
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
  const group = line(raw?.group, 40).trim();
  return { id: id(raw?.id, i, "i"), kind, name, text: str(raw?.text, 600).trim(), ...(group ? { group } : {}), price: Math.round(num(raw?.price, 0, 100_000, 0) * 100) / 100,
    priceNote: line(raw?.priceNote, 40).trim(), minutes: kind === "book" ? Math.round(num(raw?.minutes, 5, 480, 30)) : 0, image: cleanImage(raw?.image) };
}

export function validTimeZone(z: unknown): string {
  const s = typeof z === "string" ? z : "";
  try { if (s && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(s)) { new Intl.DateTimeFormat("en-US", { timeZone: s }); return s; } } catch { /* not a zone */ }
  return "America/Denver";
}

/** The sections in the owner's order: each once, and any left out (or new ones) at the end in the usual order. */
export function cleanOrder(raw: unknown): SectionId[] {
  const out: SectionId[] = [];
  for (const v of Array.isArray(raw) ? raw : []) if ((SECTION_ORDER as readonly string[]).includes(v) && !out.includes(v)) out.push(v);
  for (const v of SECTION_ORDER) if (!out.includes(v)) out.push(v);
  return out;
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
    announce: line(raw.announce, 140).trim(), announceLink: cleanUrl(raw.announceLink),
    highlights: (Array.isArray(raw.highlights) ? raw.highlights : []).map((h: any, i: number) => {
      const value = line(h?.value, 24).trim(), label = line(h?.label, 60).trim();
      return value || label ? { id: id(h?.id, i, "h"), value, label } : null;
    }).filter(Boolean).slice(0, SITE_LIMITS.highlights) as Highlight[],
    reviews: (Array.isArray(raw.reviews) ? raw.reviews : []).map((r: any, i: number) => {
      const quote = str(r?.quote, 400).trim(), name = line(r?.name, 60).trim();
      return quote && name ? { id: id(r?.id, i, "r"), quote, name, detail: line(r?.detail, 60).trim(), stars: Math.round(num(r?.stars, 1, 5, 5)) } : null;
    }).filter(Boolean).slice(0, SITE_LIMITS.reviews) as Review[],
    faq: (Array.isArray(raw.faq) ? raw.faq : []).map((f: any, i: number) => {
      const q = line(f?.q, 160).trim(), a = str(f?.a, 800).trim();
      return q && a ? { id: id(f?.id, i, "q"), q, a } : null;
    }).filter(Boolean).slice(0, SITE_LIMITS.faq) as Faq[],
    openHours: Array.isArray(raw.openHours) ? cleanHours(raw.openHours) : [],
    order: cleanOrder(raw.order),
    team: (Array.isArray(raw.team) ? raw.team : []).map((m: any, i: number) => {
      const nm = line(m?.name, 60).trim();
      return nm ? { id: id(m?.id, i, "t"), name: nm, role: line(m?.role, 60).trim(), bio: str(m?.bio, 300).trim(), photo: cleanImage(m?.photo) } : null;
    }).filter(Boolean).slice(0, SITE_LIMITS.team) as TeamMember[],
    events: (Array.isArray(raw.events) ? raw.events : []).map((v: any, i: number) => {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(v?.date)) ? String(v.date) : "", title = line(v?.title, 100).trim();
      return date && title ? { id: id(v?.id, i, "e"), date, time: TIME.test(String(v?.time)) ? String(v.time) : "", title, place: line(v?.place, 120).trim(), text: str(v?.text, 500).trim(), link: cleanUrl(v?.link) } : null;
    }).filter(Boolean).sort((a: any, b: any) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, SITE_LIMITS.events) as SiteEvent[],
    video: videoEmbed(raw.video) ? cleanUrl(raw.video) : "",
    signup: (() => { const g = raw.signup && typeof raw.signup === "object" ? raw.signup : {}; return { on: g.on === true, title: line(g.title, 60).trim() || e.signup.title, text: line(g.text, 200).trim() }; })(),
    showMap: raw.showMap !== false, actionBar: raw.actionBar !== false,
    countdown: (() => { const c = raw.countdown && typeof raw.countdown === "object" ? raw.countdown : {}; const date = /^\d{4}-\d{2}-\d{2}$/.test(String(c.date)) ? String(c.date) : ""; return { date, label: date ? line(c.label, 60).trim() : "" }; })(),
    seoTitle: line(raw.seoTitle, 70).trim(), seoDescription: line(raw.seoDescription, 160).trim(),
  };
  return out;
}

// ─── Starting content ────────────────────────────────────────────────────────
/** A new site from a template, already filled in for that kind of business so it isn't empty. Everything in it is
 *  meant to be changed. It never makes up reviews or numbers about the business: those only come from the owner. */
export function starterSite(t: SiteTemplate, name: string, o: { timeZone?: string; newId?: () => string } = {}): SiteConfig {
  let n = 0;
  const nid = o.newId ?? (() => `s${++n}`);
  const base: SiteConfig = { ...emptySite(), template: t, accent: templateOf(t).accent, name, slug: slugify(name), timeZone: validTimeZone(o.timeZone) };
  const item = (kind: ItemKind, nm: string, price: number, minutes = 0, text = "", group = "", priceNote = ""): SiteItem => ({ id: nid(), kind, name: nm, text, ...(group ? { group } : {}), price, priceNote, minutes: kind === "book" ? minutes || 30 : 0, image: "" });
  const faq = (q: string, a: string): Faq => ({ id: nid(), q, a });
  const week = (start: string, end: string, days = [1, 2, 3, 4, 5]) => days.map((day) => ({ day, start, end }));
  const who = name || "We";
  const bookFaq = [faq("How do I book?", "Tap Book now, pick a day and a time that's open, and send it. You'll hear back to confirm."), faq("Can I change or cancel?", "Yes. Send a message or call, and we'll find a new time.")];
  const orderFaq = [faq("How do I order?", "Tap Order on anything you'd like, say how many, and send it. We'll reach out to confirm."), faq("How do I pay?", "Your ways to pay show right after you order.")];
  switch (t) {
    case "salon": return { ...base, sectionTitle: "Book now", tagline: "Fresh cuts and color, booked online", about: `${who} is a place to relax and leave looking your best.\n\nBook online in a minute, any time.`,
      items: [item("book", "Haircut", 40, 45, "", "Hair"), item("book", "Color", 95, 120, "", "Hair"), item("book", "Beard trim", 20, 20, "", "Grooming")], faq: bookFaq };
    case "shop": return { ...base, sectionTitle: "Order", tagline: "Made fresh, ready when you are", items: [item("order", "Dozen cookies", 18, 0, "Pick up or delivery nearby"), item("order", "Custom cake", 45, 0, "Tell us the flavor and the day")], faq: orderFaq };
    case "creator": return { ...base, sectionTitle: "Shop", tagline: "Videos, merch and everything I make" };
    case "family": return { ...base, sectionTitle: "Events", tagline: "News, photos and plans", contactForm: true };
    case "iron": return { ...base, sectionTitle: "Book now", tagline: "Get stronger. Feel better. Start this week.", about: `Training at ${who} is built around you: your goals, your schedule, and real results you can see.\n\nBook a free first session and we'll make a plan together.`,
      items: [item("book", "Free first session", 0, 30, "Meet, talk goals, and try a workout", "Start here"), item("book", "1-on-1 training", 70, 60, "", "Training"), item("book", "Partner training", 90, 60, "Bring a friend", "Training"), item("order", "Monthly coaching", 199, 0, "Workouts, check-ins and nutrition guidance", "Coaching")],
      faq: [faq("I'm a total beginner. Is that okay?", "Yes. Every plan starts where you are today."), ...bookFaq], openHours: week("06:00", "19:00"), hours: week("06:00", "19:00") };
    case "bistro": return { ...base, sectionTitle: "Menu", tagline: "Good food, made from scratch", about: `${who} serves the food we love to eat, made fresh every day.\n\nOrder ahead for pickup, or come in and stay a while.`,
      items: [item("order", "House salad", 9, 0, "", "Starters"), item("order", "Soup of the day", 7, 0, "", "Starters"), item("order", "Signature burger", 15, 0, "With fries", "Mains"), item("order", "Roast chicken", 18, 0, "", "Mains"), item("order", "Chocolate cake", 8, 0, "", "Desserts")],
      faq: [faq("Do you take reservations?", "Send us a message with the day, time and how many, and we'll save you a table."), ...orderFaq], openHours: week("11:00", "21:00", [1, 2, 3, 4, 5, 6]) };
    case "lens": return { ...base, sectionTitle: "Book now", tagline: "Photos you'll keep forever", about: `I'm ${who}. I photograph people, moments and places, and I make it easy and fun.`,
      items: [item("book", "Mini session", 150, 30, "20 edited photos", "Portraits"), item("book", "Full session", 300, 90, "50 edited photos, two outfits", "Portraits"), item("book", "Event coverage", 0, 240, "", "Events", "Ask")],
      faq: [faq("When do I get my photos?", "Usually within two weeks, in an online gallery you can download from."), ...bookFaq] };
    case "gather": return { ...base, sectionTitle: "Events", tagline: "Everyone is welcome here", about: `${who} is a community where everyone belongs. Come as you are.\n\nWe'd love to meet you this week.`,
      items: [item("book", "Plan a visit", 0, 60, "Let us know you're coming and we'll save you a seat")],
      faq: [faq("What should I wear?", "Whatever you're comfortable in."), faq("Is there something for kids?", "Send us a message and we'll tell you what's on this week.")], openHours: [{ day: 0, start: "09:00", end: "12:00" }] };
    case "estate": return { ...base, sectionTitle: "Book a showing", tagline: "Find your next home with someone who listens", about: `${who} helps people buy, sell and rent with clear advice and no pressure.`,
      items: [item("book", "Home showing", 0, 45, "Pick a time to see a home", "Buying"), item("book", "Free home value talk", 0, 30, "Find out what your home could sell for", "Selling")],
      faq: [faq("Do I need to be pre-approved?", "It helps, but it isn't required to start. We can talk through it."), ...bookFaq] };
    case "classroom": return { ...base, sectionTitle: "Book a lesson", tagline: "Patient, clear help that builds confidence", about: `${who} helps students understand the material, catch up and feel confident again.\n\nEvery student learns differently, and lessons are built around how yours learns best.`,
      items: [item("book", "Free 20-minute meet", 0, 20, "Meet and make a plan", "Start here"), item("book", "1-on-1 lesson", 45, 60, "", "Lessons"), item("book", "Test prep session", 55, 60, "", "Lessons")],
      faq: [faq("Online or in person?", "Either. Say which you'd like when you book."), ...bookFaq], hours: week("15:30", "19:30") };
    case "cause": return { ...base, sectionTitle: "Give", tagline: "Together, we can do more", about: `${who} exists to make a difference in our community.\n\nEvery gift, big or small, helps.`,
      items: [item("order", "Give $25", 25), item("order", "Give $50", 50), item("order", "Give any amount", 0, 0, "", "", "Your choice")],
      faq: [faq("Where does my gift go?", "Send us a message and we'll tell you exactly how it's used.")] };
    case "pro": return { ...base, sectionTitle: "Book now", tagline: "Reliable, on time, and done right", about: `${who} takes care of the jobs you don't have time for, with clear prices and no surprises.`,
      items: [item("book", "Free quote visit", 0, 30, "We'll look and give you a price", "Start here"), item("book", "Standard visit", 120, 120, "", "Services"), item("book", "Deep clean or big job", 0, 240, "", "Services", "Ask")],
      faq: [faq("Are you insured?", "Ask us for the details when we visit."), ...bookFaq], openHours: week("08:00", "18:00"), hours: week("08:00", "17:00") };
    case "celebrate": return { ...base, sectionTitle: "Packages", tagline: "Every detail, beautifully done", about: `${who} plans and creates days people remember.\n\nTell us your date and your dream, and we'll take it from there.`,
      items: [item("book", "Free planning call", 0, 30, "", "Start here"), item("order", "Day-of coordination", 0, 0, "", "Packages", "From $800"), item("order", "Full planning", 0, 0, "", "Packages", "Ask")],
      faq: [faq("How far ahead should I book?", "As early as you can: popular dates go fast."), faq("Do you travel?", "Yes. Tell us where in your message.")] };
    case "stage": return { ...base, sectionTitle: "Shows & merch", tagline: "New music out now", about: `${who}. Live shows, new music and everything in between.`,
      items: [item("order", "T-shirt", 25, 0, "", "Merch"), item("order", "Signed poster", 20, 0, "", "Merch"), item("book", "Book us for an event", 0, 60, "Tell us the date and place", "Bookings")] };
    case "calm": return { ...base, sectionTitle: "Book a session", tagline: "A quiet place to breathe and reset", about: `${who} is a calm space to slow down and take care of yourself.`,
      items: [item("book", "Intro session", 30, 30, "", "Start here"), item("book", "60-minute session", 80, 60, "", "Sessions"), item("book", "90-minute session", 110, 90, "", "Sessions")],
      faq: [faq("What should I bring?", "Just yourself, and comfortable clothes."), ...bookFaq], hours: week("10:00", "18:00") };
    case "folio": return { ...base, sectionTitle: "Work with me", tagline: "Designer, writer, maker", about: `I'm ${who}. I help people and teams make things that work and look good.\n\nHere's some of my work, and how to work with me.`,
      items: [item("book", "Intro call", 0, 30, "Tell me about your project"), item("order", "Project", 0, 0, "", "", "Quote")] };
    case "fade": return { ...base, sectionTitle: "Book a chair", tagline: "Clean cuts, sharp fades, no long waits", about: `${who} is where you come to look sharp and leave feeling good.\n\nBook online in a minute and skip the wait.`,
      items: [item("book", "Haircut", 30, 30, "", "Cuts"), item("book", "Fade", 35, 40, "", "Cuts"), item("book", "Kids' cut", 22, 25, "12 and under", "Cuts"), item("book", "Beard trim & line up", 18, 20, "", "Beard"), item("book", "Cut & beard", 45, 50, "", "Beard")],
      faq: [faq("Do you take walk-ins?", "When there's an open chair. Booking makes sure you get one."), ...bookFaq], openHours: week("09:00", "19:00", [2, 3, 4, 5, 6]), hours: week("09:00", "19:00", [2, 3, 4, 5, 6]) };
    case "sweet": return { ...base, sectionTitle: "Order", tagline: "Baked fresh, made to make you smile", about: `${who} bakes everything by hand, in small batches, with good ingredients.\n\nOrder ahead for pickup, or ask about a custom treat for your big day.`,
      items: [item("order", "Half dozen cupcakes", 18, 0, "Pick your flavors in the note", "Cupcakes"), item("order", "Dozen cupcakes", 32, 0, "", "Cupcakes"), item("order", "Dozen cookies", 16, 0, "", "Cookies"), item("order", "Custom cake", 0, 0, "Tell us the day, size and flavor", "Cakes", "From $45")],
      faq: [faq("How far ahead should I order?", "Two days for most orders, and a week for custom cakes."), faq("Do you have gluten-free or nut-free?", "Ask in your order note and we'll tell you what we can make."), ...orderFaq.slice(1)], openHours: week("08:00", "16:00", [2, 3, 4, 5, 6]) };
    case "garage": return { ...base, sectionTitle: "Services", tagline: "Honest repairs, fair prices, done on time", about: `${who} keeps your car running right, with clear quotes before any work starts.\n\nBook a time online or call us.`,
      items: [item("book", "Oil change", 49, 30, "", "Maintenance"), item("book", "Tire rotation", 25, 30, "", "Maintenance"), item("book", "Brake check", 0, 30, "Free inspection and a quote", "Repairs"), item("book", "Check engine light", 79, 60, "Diagnosis", "Repairs"), item("book", "Free quote", 0, 20, "Tell us what's wrong", "Start here")],
      faq: [faq("Do you give a quote first?", "Always. Nothing gets fixed until you say yes."), faq("Can I wait while you work?", "For quick jobs, yes. Ask when you book."), ...bookFaq], openHours: week("07:30", "18:00", [1, 2, 3, 4, 5, 6]), hours: week("08:00", "17:00") };
    case "paws": return { ...base, sectionTitle: "Book a visit", tagline: "Happy pets, happy owners", about: `${who} takes care of your pets like our own.\n\nGentle, patient and always on time.`,
      items: [item("book", "Bath & brush", 45, 60, "", "Grooming"), item("book", "Full groom", 70, 90, "", "Grooming"), item("book", "Nail trim", 15, 15, "", "Grooming"), item("book", "30-minute walk", 22, 30, "", "Walks & visits"), item("book", "Drop-in visit", 25, 30, "Feeding, play and potty breaks", "Walks & visits")],
      faq: [faq("Is my pet's first visit different?", "We take it slow, so they feel safe. Tell us anything we should know."), ...bookFaq], hours: week("08:00", "18:00", [1, 2, 3, 4, 5, 6]) };
    case "counsel": return { ...base, sectionTitle: "Book a consultation", tagline: "Clear advice you can count on", about: `${who} helps people and families with clear, honest advice and no surprises on the bill.\n\nStart with a free first conversation.`,
      items: [item("book", "Free 20-minute consultation", 0, 20, "Tell us what's going on", "Start here"), item("book", "Full consultation", 150, 60, "", "Meetings"), item("order", "Flat-fee service", 0, 0, "Ask about our flat fees", "Services", "Ask")],
      faq: [faq("Is the first meeting really free?", "Yes. We'll listen, and tell you plainly how we can help."), faq("Is what I share private?", "Yes, it's kept confidential."), ...bookFaq], openHours: week("09:00", "17:00"), hours: week("09:00", "16:00") };
    case "launch": return { ...base, sectionTitle: "Get started", tagline: "The simple way to get it done", about: `${who} makes it easy.\n\nHere's what it does, who it's for, and how to start today.`,
      items: [item("book", "Book a demo", 0, 30, "See it in action", "Start here"), item("order", "Starter", 0, 0, "", "Plans", "Free"), item("order", "Pro", 12, 0, "", "Plans", "$12 / month")],
      faq: [faq("Can I try it first?", "Yes. Start free, and upgrade only if you love it."), faq("Can I cancel any time?", "Yes, any time.")], signup: { on: true, title: "Get updates", text: "Be first to hear about new features." } };
    default: return { ...base, sectionTitle: "Book now" };
  }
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
/** "signup": someone joined the email list (Dec 15, 2026). */
export type InboxKind = "message" | "order" | "booking" | "signup";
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
  if (kind === "signup") {
    if (!site.signup.on) return { problem: "This site doesn't have a list to join." };
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(email)) return { problem: "Add your email." };
    return { entry: { kind, name, email, phone: "", message: "" } };
  }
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
const HEAD_FONTS: Record<NonNullable<TemplateDef["heads"]>, string> = {
  display: `"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif`,
  elegant: `"Didot", "Bodoni 72", "Bodoni MT", "Playfair Display", Georgia, serif`,
  mono: `ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace`,
};
/** Social sites a link can point to, shown as a row in the footer. */
const SOCIALS: [RegExp, string][] = [[/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)tiktok\.com$/, "TikTok"], [/(^|\.)(facebook|fb)\.com$/, "Facebook"], [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(x|twitter)\.com$/, "X"], [/(^|\.)linkedin\.com$/, "LinkedIn"], [/(^|\.)pinterest\.com$/, "Pinterest"], [/(^|\.)threads\.net$/, "Threads"], [/(^|\.)open\.spotify\.com$/, "Spotify"], [/(^|\.)music\.apple\.com$/, "Apple Music"], [/(^|\.)soundcloud\.com$/, "SoundCloud"], [/(^|\.)yelp\.com$/, "Yelp"]];
export function socialName(url: string): string {
  try { const h = new URL(url).hostname.replace(/^www\./, ""); return SOCIALS.find(([re]) => re.test(h))?.[1] ?? ""; } catch { return ""; }
}
/** Events from today on (in the site's time zone), soonest first. */
export function upcomingEvents(events: SiteEvent[], today: string): SiteEvent[] {
  return events.filter((e) => e.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
/** "Add to calendar" for an event: a Google Calendar link (an hour long when it has a time, all day when not). */
export function calendarLink(e: SiteEvent, siteName: string, timeZone: string): string {
  const d = e.date.replace(/-/g, "");
  let dates = "";
  if (e.time) {
    const start = `${d}T${e.time.replace(":", "")}00`;
    const endMin = toMin(e.time) + 60, endDay = endMin >= 1440;
    const next = (() => { const x = new Date(`${e.date}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10).replace(/-/g, ""); })();
    dates = `${start}/${endDay ? next : d}T${fromMin(endMin % 1440).replace(":", "")}00`;
  } else {
    const x = new Date(`${e.date}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1);
    dates = `${d}/${x.toISOString().slice(0, 10).replace(/-/g, "")}`;
  }
  const q = new URLSearchParams({ action: "TEMPLATE", text: `${e.title}${siteName ? ` · ${siteName}` : ""}`, dates, ctz: timeZone, details: e.text || "", location: e.place || "" });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
/** A map of the address to show on the page (no key needed). */
export const mapEmbedUrl = (address: string) => `https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`;
/** A link that opens the address in the visitor's maps app. */
export const directionsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
/** Opening hours as lines: "Monday 9:00 AM – 5:00 PM" (or "Closed"). */
const clock = (t: string) => { const h = Number(t.slice(0, 2)), m = t.slice(3, 5); return `${h % 12 || 12}${m === "00" ? "" : `:${m}`} ${h < 12 ? "AM" : "PM"}`; };
export function hoursLines(hours: HoursWindow[]): { day: number; name: string; text: string }[] {
  return [1, 2, 3, 4, 5, 6, 0].map((day) => {
    const w = hours.filter((h) => h.day === day);
    return { day, name: WEEK_DAYS[day], text: w.length ? w.map((x) => `${clock(x.start)} – ${clock(x.end)}`).join(", ") : "Closed" };
  });
}
/** What search engines read about the business (schema.org), with nothing private in it. */
export function siteSchema(s: PublicSite, url: string, origin = ""): Record<string, unknown> {
  const local = !!(s.address || s.openHours.length || s.phone);
  const out: Record<string, unknown> = { "@context": "https://schema.org", "@type": local ? "LocalBusiness" : "Organization", name: s.name || "Website" };
  if (url) out.url = url;
  if (s.tagline || s.about) out.description = (s.tagline || s.about).slice(0, 300);
  if (s.hero || s.logo) out.image = origin + (s.hero || s.logo);
  if (s.logo) out.logo = origin + s.logo;
  if (s.phone) out.telephone = s.phone;
  if (s.email) out.email = s.email;
  if (s.address) out.address = { "@type": "PostalAddress", streetAddress: s.address };
  const same = s.links.map((l) => l.url).filter((u) => socialName(u));
  if (same.length) out.sameAs = same;
  if (s.openHours.length) out.openingHoursSpecification = s.openHours.map((h) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: WEEK_DAYS[h.day], opens: h.start, closes: h.end }));
  return out;
}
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
  /** Put before picture addresses (the iPhone app's preview, whose own address isn't the server's). */ assets?: string;
  /** For tests: what "now" is (events and the countdown). */ now?: Date }): string {
  const t = templateOf(s.template);
  const pic = (u: string) => attr((opts.assets || "") + u);
  const light = paletteVars(t.light, s.accent), dark = paletteVars(t.dark, s.accent);
  const scheme = s.scheme === "auto" ? `:root{${light}color-scheme:light dark}@media (prefers-color-scheme:dark){:root{${dark}}}` : `:root{${s.scheme === "dark" ? dark : light}color-scheme:${s.scheme}}`;
  const r = Math.min(t.radius, 28);
  const btnR = t.radius >= 999 ? 999 : Math.min(t.radius, 14);
  const css = `${scheme}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 ${FONTS[t.font]};-webkit-font-smoothing:antialiased}
a{color:var(--accent)}img{max-width:100%;display:block}${t.heads ? `
h1,h2,h3,.top b{font-family:${HEAD_FONTS[t.heads]}${t.heads === "display" ? ";text-transform:uppercase;letter-spacing:.01em" : ""}${t.heads === "mono" ? ";letter-spacing:-.03em" : ""}}` : ""}
.wrap{max-width:1040px;margin:0 auto;padding:0 20px}
.top{display:flex;align-items:center;gap:12px;padding:16px 0}.top .logo{width:44px;height:44px;border-radius:${Math.min(r, 14)}px;object-fit:cover}.top b{font-size:18px}.top nav{margin-left:auto;display:flex;gap:16px;flex-wrap:wrap}.top nav a{color:var(--ink);text-decoration:none;font-weight:600;font-size:15px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 22px;border-radius:${btnR}px;background:var(--accent);color:var(--on-accent);font-weight:700;text-decoration:none;border:0;font:inherit;font-weight:700;cursor:pointer}
.btn.ghost{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1.5px var(--line)}
.hero{padding:48px 0 40px}.hero h1{font-size:clamp(34px,6vw,60px);line-height:1.05;margin:0 0 14px;letter-spacing:-.02em}.hero p.tag{font-size:clamp(17px,2.2vw,21px);color:var(--muted);margin:0 0 26px}
.hero.split{display:grid;grid-template-columns:1.1fr .9fr;gap:40px;align-items:center}.hero.split img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:${r}px}
.hero.center{text-align:center}.hero.center .cta{justify-content:center}.hero.center img{margin:28px auto 0;width:100%;max-height:520px;object-fit:cover;border-radius:${r}px}
.hero.cover{position:relative;min-height:460px;display:flex;align-items:flex-end;padding:0;margin:0 0 20px;border-radius:${r}px;overflow:hidden;background:var(--surface)}
.hero.cover img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.hero.cover .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.72))}
.hero.band{background:var(--accent);color:var(--on-accent);border-radius:${r}px;padding:48px 40px;display:grid;grid-template-columns:1.2fr .8fr;gap:36px;align-items:center;margin:8px 0 24px}.hero.band.noimg{grid-template-columns:1fr}.hero.band p.tag{color:var(--on-accent);opacity:.88}.hero.band img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:${Math.min(r, 20)}px}
.hero.band .btn{background:var(--on-accent);color:var(--accent)}.hero.band .btn.ghost{background:transparent;color:var(--on-accent);box-shadow:inset 0 0 0 1.5px var(--on-accent)}
.hero.stack h1{font-size:clamp(42px,8vw,88px);max-width:14ch}.hero.stack img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:${r}px;margin-top:30px}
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
.announce{background:var(--accent);color:var(--on-accent);text-align:center;padding:10px 16px;font-weight:700;font-size:15px}.announce a{color:var(--on-accent)}
.hl{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;border-top:0;padding-top:8px}.hl div{background:var(--surface);border:1px solid var(--line);border-radius:${Math.min(r, 18)}px;padding:18px}.hl b{display:block;font-size:26px;letter-spacing:-.02em;color:var(--accent)}.hl span{color:var(--muted);font-size:15px}
.group{margin:22px 0 12px;font-size:15px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}.group:first-child{margin-top:0}
.reviews{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}.review{margin:0;background:var(--surface);border:1px solid var(--line);border-radius:${Math.min(r, 20)}px;padding:20px;display:flex;flex-direction:column;gap:10px}
.review .stars{color:#f59e0b;letter-spacing:2px;font-size:17px}.review blockquote{margin:0;font-size:16px;color:var(--ink)}.review figcaption{color:var(--muted);font-size:14px}.review figcaption b{color:var(--ink)}
.hours{max-width:520px;display:grid;gap:2px}.hours div{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px solid var(--line)}.hours .today{font-weight:800}
.open{display:inline-block;margin-left:10px;padding:3px 10px;border-radius:999px;font-size:13px;font-weight:700;vertical-align:middle;background:var(--surface);color:var(--muted)}.open.yes{background:#dcfce7;color:#166534}
.faq details{border-bottom:1px solid var(--line);padding:14px 0;max-width:760px}.faq summary{cursor:pointer;font-weight:700;font-size:17px;list-style:none;display:flex;justify-content:space-between;gap:12px}.faq summary::-webkit-details-marker{display:none}.faq summary::after{content:"+";color:var(--accent);font-size:22px;line-height:1}.faq details[open] summary::after{content:"\\2212"}.faq p{margin:10px 0 0;color:var(--muted)}
.socials{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.socials a{padding:6px 14px;border-radius:999px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-weight:600;font-size:14px}
.team{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}.person{background:var(--surface);border:1px solid var(--line);border-radius:${Math.min(r, 20)}px;padding:18px;display:flex;flex-direction:column;gap:6px}.person img,.person .ph{width:84px;height:84px;border-radius:50%;object-fit:cover;background:var(--line);display:grid;place-items:center;font-size:28px;font-weight:800;color:var(--accent)}.person h3{margin:6px 0 0;font-size:18px}.person .role{color:var(--accent);font-weight:700;font-size:14px}.person p{margin:0;color:var(--muted);font-size:15px}
.events{display:grid;gap:12px;max-width:820px}.event{display:flex;gap:16px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:${Math.min(r, 18)}px;padding:16px}.event .when{flex:none;width:64px;text-align:center;border-radius:12px;background:var(--accent);color:var(--on-accent);padding:8px 4px;line-height:1.1}.event .when b{display:block;font-size:24px}.event .when span{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}.event h3{margin:0;font-size:18px}.event .meta{color:var(--muted);font-size:14px;margin:2px 0 6px}.event p{margin:0 0 8px;color:var(--muted)}.event .acts{display:flex;gap:14px;flex-wrap:wrap;font-size:14px;font-weight:700}
.video{position:relative;aspect-ratio:16/9;border-radius:${Math.min(r, 18)}px;overflow:hidden;background:#000;max-width:900px}.video iframe,.map iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.map{position:relative;aspect-ratio:16/9;max-width:820px;border-radius:${Math.min(r, 18)}px;overflow:hidden;border:1px solid var(--line);margin-top:18px;background:var(--surface)}
.signup{background:var(--surface);border:1px solid var(--line);border-radius:${Math.min(r, 22)}px;padding:26px;max-width:760px}.signup p{color:var(--muted);margin:0 0 14px}.signup form{grid-template-columns:1fr 1fr auto;max-width:none;align-items:end}.signup .out{grid-column:1/-1}
.count{display:inline-flex;align-items:baseline;gap:8px;margin:0 0 18px;padding:8px 14px;border-radius:999px;background:var(--surface);color:var(--ink);font-weight:700;border:1px solid var(--line)}.count b{font-size:22px;color:var(--accent)}.hero.band .count,.hero.cover .in .count{background:rgba(255,255,255,.16);border-color:transparent;color:inherit}.hero.band .count b,.hero.cover .in .count b{color:inherit}.hero.cover.noimg .in .count{background:var(--surface);border-color:var(--line)}.hero.cover.noimg .in .count b{color:var(--accent)}
.bar{display:none}
@media (max-width:760px){.hero.band{grid-template-columns:1fr;padding:32px 22px}.signup form{grid-template-columns:1fr}.bar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:20;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));background:var(--bg);border-top:1px solid var(--line);box-shadow:0 -8px 24px rgba(0,0,0,.08)}.bar a{flex:1;min-height:46px;display:flex;align-items:center;justify-content:center;border-radius:${btnR}px;font-weight:700;text-decoration:none;color:var(--ink);background:var(--surface);border:1px solid var(--line);font-size:15px}.bar a.main{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}body.has-bar{padding-bottom:78px}.hero.split{grid-template-columns:1fr}.hero{padding:28px 0}.hero.cover{min-height:380px;border-radius:0;margin:0 -20px 20px}.top nav{display:none}}`;
  const head = (title: string) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(s.seoTitle || title)}</title><meta name="description" content="${attr(s.seoDescription || s.tagline || s.about.slice(0, 150))}"><meta property="og:title" content="${attr(s.name)}"><meta property="og:description" content="${attr(s.seoDescription || s.tagline)}">${opts.origin ? `<meta property="og:url" content="${attr(opts.origin + (opts.home.startsWith("/") ? opts.home : "/"))}">` : ""}${s.hero || s.logo ? `<meta property="og:image" content="${attr((opts.origin || "") + (s.hero || s.logo))}">` : ""}
<meta name="theme-color" content="${s.scheme === "dark" ? t.dark.bg : t.light.bg}">${s.logo ? `<link rel="icon" href="${pic(s.logo)}">` : ""}<style>${css}</style>${opts.preview ? "" : `<script type="application/ld+json">${JSON.stringify(siteSchema(s, opts.origin ? opts.origin + (opts.home.startsWith("/") ? opts.home : "/") : "", opts.origin || "")).replace(/</g, "\\u003c")}</script>`}</head>`;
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
  const today = nowIn(s.timeZone, opts.now ?? new Date()).date;
  const daysTo = s.countdown.date ? Math.round((Date.parse(`${s.countdown.date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000) : -1;
  const count = daysTo >= 0 ? `<p class="count" data-testid="site-countdown">${daysTo === 0 ? `<b>Today</b>` : `<b>${daysTo}</b> ${daysTo === 1 ? "day" : "days"}`}${s.countdown.label ? ` ${daysTo === 0 ? "is" : "to"} ${esc(s.countdown.label)}` : daysTo === 0 ? "" : " to go"}</p>` : "";
  const heroText = `${count}<h1>${esc(s.name || "Your site")}</h1>${s.tagline ? `<p class="tag">${esc(s.tagline)}</p>` : ""}<div class="cta">${mainCta}${second}</div>`;
  const hero = t.hero === "cover" ? `<div class="hero cover${heroImg ? "" : " noimg"}">${heroImg}<div class="shade"></div><div class="in">${heroText}</div></div>`
    : t.hero === "split" && heroImg ? `<div class="hero split"><div>${heroText}</div>${heroImg}</div>`
    : t.hero === "band" ? `<div class="hero band${heroImg ? "" : " noimg"}"><div>${heroText}</div>${heroImg}</div>`
    : t.hero === "stack" ? `<div class="hero stack">${heroText}${heroImg}</div>` : `<div class="hero center">${heroText}${heroImg}</div>`;
  const soon = upcomingEvents(s.events, today);
  const video = videoEmbed(s.video);
  const has: Record<SectionId, boolean> = { highlights: s.highlights.length > 0, about: !!s.about, team: s.team.length > 0, offer: s.items.length > 0, events: soon.length > 0, reviews: s.reviews.length > 0, photos: s.gallery.length > 0, video: !!video, hours: s.openHours.length > 0, faq: s.faq.length > 0, signup: s.signup.on, links: s.links.length > 0, contact: !!(s.contactForm || s.phone || s.email || s.address) };
  const navName: Partial<Record<SectionId, string>> = { about: "About", offer: s.sectionTitle, events: "Events", team: "Team", reviews: "Reviews", photos: "Photos", hours: "Hours", faq: "Questions", contact: "Contact" };
  const nav = s.order.filter((id) => has[id] && navName[id]).slice(0, 5).map((id) => `<a href="#${id === "offer" ? "offer" : id}">${esc(navName[id]!)}</a>`).join("");
  const reach = [s.phone && `<a href="tel:${attr(s.phone.replace(/[^0-9+]/g, ""))}">${esc(s.phone)}</a>`, s.email && `<a href="mailto:${attr(s.email)}">${esc(s.email)}</a>`, s.address && `<span>${esc(s.address)} · <a href="${attr(directionsUrl(s.address))}" target="_blank" rel="noopener" data-testid="site-directions">Get directions</a></span>`].filter(Boolean).join("");
  const payNote = [payOptions(s.pay, 0, "").map((p) => p.label).join(", "), s.pay.inPerson ? "in person" : ""].filter(Boolean).join(" or ");
  // The menu or services, under their headings in the order they first appear (ungrouped ones first).
  const groups: string[] = [];
  for (const i of [...book, ...order]) { const g = i.group || ""; if (!groups.includes(g)) groups.push(g); }
  groups.sort((a, b) => (a ? 1 : 0) - (b ? 1 : 0));
  const offerHtml = groups.map((g) => `${g ? `<h3 class="group">${esc(g)}</h3>` : ""}<div class="items">${[...book, ...order].filter((i) => (i.group || "") === g).map(itemCard).join("")}</div>`).join("");
  const stars = (n: number) => `<span class="stars" aria-label="${n} out of 5 stars">${"★".repeat(n)}${"☆".repeat(5 - n)}</span>`;
  const sections: Record<SectionId, string> = {
    highlights: `<section id="highlights" class="hl" aria-label="Highlights">${s.highlights.map((h) => `<div>${h.value ? `<b>${esc(h.value)}</b>` : ""}<span>${esc(h.label)}</span></div>`).join("")}</section>`,
    about: `<section id="about" class="about"><h2>About</h2>${paras(s.about)}</section>`,
    offer: `<section id="offer"><h2>${esc(s.sectionTitle)}</h2>${offerHtml}${payNote && order.length ? `<p class="meta" style="color:var(--muted);margin-top:14px">Pay with ${esc(payNote)}.</p>` : ""}</section>`,
    reviews: `<section id="reviews"><h2>Reviews</h2><div class="reviews">${s.reviews.map((r) => `<figure class="review">${stars(r.stars)}<blockquote>${esc(r.quote)}</blockquote><figcaption><b>${esc(r.name)}</b>${r.detail ? ` · ${esc(r.detail)}` : ""}</figcaption></figure>`).join("")}</div></section>`,
    photos: `<section id="photos"><h2>Photos</h2><div class="gallery">${s.gallery.map((g) => `<img src="${pic(g)}" alt="" loading="lazy">`).join("")}</div></section>`,
    hours: `<section id="hours"><h2>Opening hours<span class="open" id="open-now" hidden></span></h2><div class="hours">${hoursLines(s.openHours).map((l) => `<div data-day="${l.day}"><span>${l.name}</span><span>${esc(l.text)}</span></div>`).join("")}</div></section>`,
    faq: `<section id="faq" class="faq"><h2>Questions</h2>${s.faq.map((f) => `<details><summary>${esc(f.q)}</summary>${paras(f.a)}</details>`).join("")}</section>`,
    links: `<section id="links"><h2>Links</h2><div class="links">${links}</div></section>`,
    team: `<section id="team"><h2>Team</h2><div class="team">${s.team.map((m) => `<article class="person">${m.photo ? `<img src="${pic(m.photo)}" alt="" loading="lazy">` : `<span class="ph" aria-hidden="true">${esc(m.name.charAt(0).toUpperCase())}</span>`}<h3>${esc(m.name)}</h3>${m.role ? `<span class="role">${esc(m.role)}</span>` : ""}${m.bio ? `<p>${esc(m.bio)}</p>` : ""}</article>`).join("")}</div></section>`,
    events: `<section id="events"><h2>Events</h2><div class="events" data-testid="site-events">${soon.map((e) => { const d = new Date(`${e.date}T12:00:00Z`);
      return `<article class="event"><div class="when"><span>${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</span><b>${d.getUTCDate()}</b></div><div><h3>${esc(e.title)}</h3><div class="meta">${[d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }), e.time ? clock(e.time) : "", e.place].filter(Boolean).map(esc).join(" · ")}</div>${e.text ? `<p>${esc(e.text)}</p>` : ""}<div class="acts"><a href="${attr(calendarLink(e, s.name, s.timeZone))}" target="_blank" rel="noopener">Add to calendar</a>${e.link ? `<a href="${attr(e.link)}" target="_blank" rel="noopener">Details</a>` : ""}${e.place ? `<a href="${attr(directionsUrl(e.place))}" target="_blank" rel="noopener">Directions</a>` : ""}</div></div></article>`; }).join("")}</div></section>`,
    video: `<section id="video"><h2>Video</h2><div class="video"><iframe src="${attr(video)}" title="Video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div></section>`,
    signup: `<section id="signup"><div class="signup"><h2>${esc(s.signup.title)}</h2>${s.signup.text ? `<p>${esc(s.signup.text)}</p>` : ""}<form data-kind="signup" data-testid="site-signup-form"><label>Name<input name="name" autocomplete="name" maxlength="80"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="120"></label><label class="hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label><button class="btn" type="submit">Join</button><div class="out" role="status" aria-live="polite"></div></form></div></section>`,
    contact: `<section id="contact"><h2>Contact</h2>${reach ? `<div class="reach" style="margin-bottom:18px">${reach}</div>` : ""}${s.showMap && s.address ? `<div class="map" data-testid="site-map"><iframe src="${attr(mapEmbedUrl(s.address))}" title="Map" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div><div style="height:18px"></div>` : ""}${s.contactForm ? `<form data-kind="message" data-testid="site-contact-form">
<label>Your name<input name="name" autocomplete="name" required maxlength="80"></label>
<label>Email<input name="email" type="email" autocomplete="email" maxlength="120"></label>
<label>Phone<input name="phone" type="tel" autocomplete="tel" maxlength="30"></label>
<label>Message<textarea name="message" required maxlength="1500"></textarea></label>
<label class="hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label>
<button class="btn" type="submit">Send</button><div class="out" role="status" aria-live="polite"></div></form>` : ""}</section>`,
  };
  const socials = s.links.filter((l) => socialName(l.url)).map((l) => `<a href="${attr(l.url)}" target="_blank" rel="noopener">${esc(socialName(l.url))}</a>`).join("");
  const data = JSON.stringify({ api: opts.api, preview: !!opts.preview, items: s.items.map((i) => ({ id: i.id, kind: i.kind, name: i.name, price: i.price, minutes: i.minutes })), pay: s.pay, inPerson: s.pay.inPerson, tz: s.timeZone, open: s.openHours })
    .replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const announce = s.announce ? `<div class="announce" data-testid="site-announce">${s.announceLink ? `<a href="${attr(s.announceLink)}" target="_blank" rel="noopener">${esc(s.announce)}</a>` : esc(s.announce)}</div>` : "";
  // On phones: Call, Directions and the main button, always at hand.
  const barLinks = [s.phone && `<a href="tel:${attr(s.phone.replace(/[^0-9+]/g, ""))}">Call</a>`, s.address && `<a href="${attr(directionsUrl(s.address))}" target="_blank" rel="noopener">Directions</a>`,
    (book.length || order.length) ? `<a class="main" href="#offer">${esc(s.sectionTitle || (book.length ? "Book now" : "Order"))}</a>` : s.contactForm ? `<a class="main" href="#contact">Contact</a>` : ""].filter(Boolean);
  const bar = s.actionBar && barLinks.length ? `<nav class="bar" aria-label="Quick actions" data-testid="site-action-bar">${barLinks.join("")}</nav>` : "";
  const body = `<body data-testid="site-page"${bar ? ' class="has-bar"' : ""}>${announce}<div class="wrap">
<header class="top">${s.logo ? `<img class="logo" src="${pic(s.logo)}" alt="">` : ""}<b>${esc(s.name)}</b><nav>${nav}</nav></header>
${hero}
${s.order.filter((id) => has[id]).map((id) => sections[id]).join("\n")}
<footer>${socials ? `<div class="socials">${socials}</div>` : ""}© ${new Date().getFullYear()} ${esc(s.name)}${made}</footer></div>
${bar}
<dialog id="dlg"><div class="in"><button class="x" type="button" data-close>Close</button><h3 id="dlg-title"></h3><div id="dlg-body"></div></div></dialog>
<script>(function(){var D=${data};var dlg=document.getElementById("dlg"),title=document.getElementById("dlg-title"),box=document.getElementById("dlg-body");
function h(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function cash(n){return "$"+(Math.round(n*100)/100).toFixed(n%1?2:0)}
function send(kind,body,out,done){if(D.preview){out.className="note";out.textContent="This is a preview. Visitors can send this once your site is live.";return}
out.className="note";out.textContent="Sending…";fetch(D.api+"/"+kind,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}).then(function(r){return r.json().then(function(j){if(!r.ok)throw new Error(j&&j.message||"That didn't go through. Try again.");return j})}).then(function(j){out.className="note";out.textContent=j.message||"Sent.";if(done)done(j)}).catch(function(e){out.className="note bad";out.textContent=e.message})}
function fields(f){var o={};new FormData(f).forEach(function(v,k){o[k]=String(v)});return o}
function wire(f,extra,done){f.addEventListener("submit",function(e){e.preventDefault();var o=fields(f);if(o.website)return;var b=Object.assign(o,extra?extra():{});send(f.getAttribute("data-kind"),b,f.querySelector(".out"),done)})}
document.querySelectorAll("form[data-kind=message],form[data-kind=signup]").forEach(function(f){wire(f,null,function(){f.reset()})});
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
(function(){var tag=document.getElementById("open-now");if(!tag||!D.open||!D.open.length)return;try{var p={};new Intl.DateTimeFormat("en-US",{timeZone:D.tz,weekday:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).forEach(function(x){p[x.type]=x.value});
var day=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(p.weekday),m=(+p.hour%24)*60+(+p.minute),on=D.open.some(function(w){var s=w.start.split(":"),e=w.end.split(":");return w.day===day&&m>=+s[0]*60+ +s[1]&&m<+e[0]*60+ +e[1]});
tag.textContent=on?"Open now":"Closed now";tag.className="open"+(on?" yes":"");tag.hidden=false;var row=document.querySelector('.hours [data-day="'+day+'"]');if(row)row.className="today"}catch(e){}})();
document.addEventListener("click",function(e){var b=e.target.closest("[data-open]");if(b){var it=D.items.filter(function(x){return x.id===b.getAttribute("data-item")})[0];if(it){(it.kind==="book"?openBook:openOrder)(it)}}if(e.target.closest("[data-close]"))dlg.close()});
})();</script></body></html>`;
  return `${head(s.name ? `${s.name}${s.tagline ? ` · ${s.tagline}` : ""}` : "Arise Website Maker")}${body}`;
}

/** A plain page for an address with no live site. */
export function notFoundPage(): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found</title><meta name="robots" content="noindex">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 Inter,system-ui,sans-serif;background:#f6f6fa;color:#16151f}@media (prefers-color-scheme:dark){body{background:#0e0e14;color:#f2f1f8}}div{text-align:center;padding:24px}a{color:inherit}</style></head>
<body><div><h1>This site isn't here</h1><p>It may not be published yet, or its address changed.</p><p><a href="https://arisetodo.com">Make your own with Arise</a></p></div></body></html>`;
}
