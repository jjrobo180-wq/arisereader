// The website editor (Dec 22, 2026, the owner: "i want to be able to edit my website ... adjust, fix, move things around,
// add features without using you"). An admin opens a landing page with ?edit and changes it on the page itself: words,
// links and pictures, hiding and moving its sections, and adding sections from a set of ready-made blocks. The edits are
// data, kept on the server (server/siteEdits.ts) and put back on the page each time it loads
// (client/public/site-editor.js), so no developer and no build is needed. Everything typed is kept as plain text: an
// edit can never add code to the page.

/** The pages that can be edited, by key: the file and where it shows. */
export const SITE_PAGES = {
  home: { file: "educator.html", label: "arisetodo.com home page", url: "https://arisetodo.com/" },
  reader: { file: "reader-landing.html", label: "arisereader.com home page", url: "https://arisereader.com/" },
  notes: { file: "notes-landing.html", label: "Arise Notes page", url: "https://arisetodo.com/notes/" },
  cooked: { file: "cooked-landing.html", label: "Arise Health & Fitness page", url: "https://arisetodo.com/cooked/" },
  cookedpt: { file: "cooked-pt-landing.html", label: "Personal Training page", url: "https://arisetodo.com/cooked-pt/" },
} as const;
export type SitePage = keyof typeof SITE_PAGES;
export const isSitePage = (v: unknown): v is SitePage => typeof v === "string" && Object.prototype.hasOwnProperty.call(SITE_PAGES, v);
export const siteEditsKey = (page: SitePage) => `site_edits:${page}`;
export const siteHistoryKey = (page: SitePage) => `site_edits_history:${page}`;
export const HISTORY_KEEP = 20;

/** Ready-made sections an admin can add, and the fields each one has. */
export const BLOCKS = {
  text: { label: "Heading and text", fields: ["title", "body"] },
  cta: { label: "Call to action", fields: ["title", "body", "button", "link"] },
  features: { label: "Three features", fields: ["title", "f1", "f1body", "f2", "f2body", "f3", "f3body"] },
  image: { label: "Picture and text", fields: ["title", "body", "image", "alt"] },
  banner: { label: "Announcement bar", fields: ["body", "button", "link"] },
  faq: { label: "Questions and answers", fields: ["title", "q1", "a1", "q2", "a2", "q3", "a3"] },
} as const;
export type BlockType = keyof typeof BLOCKS;
export const BLOCK_THEMES = ["light", "dark", "violet", "warm"] as const;
export type BlockTheme = (typeof BLOCK_THEMES)[number];

export type TextEdit = { path: string; from: string; to: string };
export type LinkEdit = { path: string; from: string; to: string };
export type Block = { id: string; type: BlockType; after: string; theme: BlockTheme; fields: Record<string, string> };
export type SiteEdits = {
  texts: TextEdit[]; links: LinkEdit[]; images: LinkEdit[];
  /** Sections (by key) hidden from the page. */
  hidden: string[];
  /** The sections' order (keys), or empty for the page's own. */
  order: string[];
  blocks: Block[];
};
export const EMPTY_EDITS: SiteEdits = { texts: [], links: [], images: [], hidden: [], order: [], blocks: [] };

export const MAX = { texts: 600, links: 200, images: 100, hidden: 60, order: 80, blocks: 40, text: 3000, field: 1200, url: 600 } as const;

/** A place on the page: element positions from <body> ("0.3.1"), with "~2" for one run of words inside it (a heading
 *  that mixes plain and coloured words), or a section's id ("#pricing"), or a block ("b:x7"). */
const PATH = /^(?:\d{1,4}(?:\.\d{1,4}){0,40}(?:~\d{1,4})?|#[A-Za-z][\w-]{0,60}|b:[a-z0-9]{1,16})$/;
const plain = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max);
/** A link someone can follow: this site's own pages, https, an anchor, mail or a phone number. Never a script. */
export function safeLink(v: unknown): string {
  const s = String(v ?? "").trim().slice(0, MAX.url);
  if (!s || /[\s<>"'`]/.test(s)) return "";
  if (/^(https?:\/\/|\/(?!\/)|#|mailto:|tel:)/i.test(s) && !/^(javascript|data|vbscript):/i.test(s)) return s;
  return "";
}
/** A picture's address: https, or a file on this site. */
export function safeImage(v: unknown): string {
  const s = String(v ?? "").trim().slice(0, MAX.url);
  if (!s || /[\s<>"'`]/.test(s)) return "";
  return /^(https:\/\/|\/(?!\/))/i.test(s) ? s : "";
}

/** Edits as they arrive, checked: anything that isn't plain text or a safe link is left out. */
export function cleanSiteEdits(raw: unknown): SiteEdits {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v.slice(0, n) : []);
  const seen = new Set<string>();
  const once = <T extends { path: string }>(xs: T[]) => xs.filter((x) => (seen.has(x.path) ? false : (seen.add(x.path), true)));
  const texts = once(list(r.texts, MAX.texts).map((t: any) => ({ path: String(t?.path ?? ""), from: plain(t?.from, MAX.text), to: plain(t?.to, MAX.text) })).filter((t) => PATH.test(t.path) && t.from !== t.to));
  seen.clear();
  const links = once(list(r.links, MAX.links).map((t: any) => ({ path: String(t?.path ?? ""), from: plain(t?.from, MAX.url), to: safeLink(t?.to) })).filter((t) => PATH.test(t.path) && !!t.to));
  seen.clear();
  const images = once(list(r.images, MAX.images).map((t: any) => ({ path: String(t?.path ?? ""), from: plain(t?.from, MAX.url), to: safeImage(t?.to) })).filter((t) => PATH.test(t.path) && !!t.to));
  const keys = (v: unknown, n: number) => [...new Set(list(v, n).map(String).filter((k) => PATH.test(k)))];
  const blocks: Block[] = [];
  for (const b of list(r.blocks, MAX.blocks)) {
    const type = String(b?.type ?? "") as BlockType;
    const id = String(b?.id ?? "");
    if (!(type in BLOCKS) || !/^[a-z0-9]{1,16}$/.test(id) || blocks.some((x) => x.id === id)) continue;
    const after = String(b?.after ?? "");
    const fields: Record<string, string> = {};
    for (const f of BLOCKS[type].fields) {
      const v = b?.fields?.[f];
      fields[f] = f === "link" ? safeLink(v) : f === "image" ? safeImage(v) : plain(v, MAX.field);
    }
    blocks.push({ id, type, after: PATH.test(after) ? after : "", theme: (BLOCK_THEMES as readonly string[]).includes(b?.theme) ? b.theme : "light", fields });
  }
  return { texts, links, images, hidden: keys(r.hidden, MAX.hidden), order: keys(r.order, MAX.order), blocks };
}

export const editCount = (e: SiteEdits) => e.texts.length + e.links.length + e.images.length + e.hidden.length + (e.order.length ? 1 : 0) + e.blocks.length;

/** The edits as a script the page reads before it shows (`<` escaped, so the text can never close the script). */
export function editsScript(page: SitePage, edits: SiteEdits): string {
  const json = JSON.stringify({ page, edits }).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `<script>window.__SITE_EDITS=${json};</script><script src="/site-editor.js"></script>`;
}
/** The page's HTML with its edits and the editor added just before </body>. */
export function withSiteEdits(html: string, page: SitePage, edits: SiteEdits): string {
  const tag = editsScript(page, edits);
  const at = html.lastIndexOf("</body>");
  return at >= 0 ? html.slice(0, at) + tag + html.slice(at) : html + tag;
}
