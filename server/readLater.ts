// Arise Read Later (shared/readLater.ts): the server fetches a page, pulls out the article (Mozilla's Readability,
// the reader view in Firefox) and keeps a clean copy for the person, so it reads the same on every device and offline.
//
//   POST   /api/read-later/save         { url } or { title, text }   → { item }   (the list entry; the app adds it)
//   GET    /api/read-later/article/:id                               → { html, text }
//   DELETE /api/read-later/article/:id
//
// Safety: http(s) on normal ports only; every address is checked when connecting, after each redirect too, so it
// can't be pointed at this server or a private network (server/podDownload.ts). At most 5 MB, 20 seconds. The
// article is rebuilt from an allow-list of tags with no attributes but links and pictures, so nothing in it runs.
// Kept in a private Supabase Storage bucket ("arise-readlater"): u<userId>/<id>.json.
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { parseHTML } from "linkedom";
import { Readability } from "@mozilla/readability";
import { createAttemptLimiter, waitWords } from "./attemptLimiter";
import { downloadUrlAllowed, safeLookup } from "./podDownload";
import { ARTICLE_ID, cleanItem, minutesFor, type ReadItem } from "../shared/readLater";

export interface ReadLaterStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  remove(paths: string[]): Promise<void>;
}

const MAX_BYTES = 5 * 1024 * 1024;
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 AriseReadLater/1.0";

/** Fetches a page's HTML (following up to 6 redirects, each checked). */
export function fetchPage(raw: string, hops = 0): Promise<{ html: string; url: string; type: string }> {
  const url = downloadUrlAllowed(raw);
  if (!url) return Promise.reject(Object.assign(new Error("That link can't be saved."), { status: 400 }));
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(url, { method: "GET", lookup: safeLookup, timeout: 20_000, headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip, deflate, br", "Accept-Language": "en-US,en;q=0.9" } }, (res) => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (hops >= 6) return reject(Object.assign(new Error("That link redirects too many times."), { status: 400 }));
        let next = ""; try { next = new URL(res.headers.location, url).toString(); } catch { /* bad */ }
        return next ? resolve(fetchPage(next, hops + 1)) : reject(Object.assign(new Error("That link can't be saved."), { status: 400 }));
      }
      if (code >= 400) { res.resume(); return reject(Object.assign(new Error(code === 404 ? "That page wasn't found." : code === 401 || code === 403 ? "That site doesn't let apps read its pages (it may need a sign-in)." : "That site didn't answer. Try again later."), { status: 422 })); }
      const type = String(res.headers["content-type"] || "").toLowerCase();
      if (type && !/html|xml|text\/plain/.test(type)) { res.resume(); return reject(Object.assign(new Error(/pdf/.test(type) ? "That's a PDF. Open it in Arise PDF instead." : "That link isn't a web page."), { status: 422 })); }
      const enc = String(res.headers["content-encoding"] || "").toLowerCase();
      const body = enc.includes("br") ? res.pipe(zlib.createBrotliDecompress()) : enc.includes("gzip") ? res.pipe(zlib.createGunzip()) : enc.includes("deflate") ? res.pipe(zlib.createInflate()) : res;
      const chunks: Buffer[] = []; let size = 0;
      body.on("data", (c: Buffer) => { size += c.length; if (size > MAX_BYTES) { req.destroy(); reject(Object.assign(new Error("That page is too big to save."), { status: 413 })); return; } chunks.push(c); });
      body.on("error", () => reject(Object.assign(new Error("That page couldn't be read."), { status: 422 })));
      body.on("end", () => {
        const buf = Buffer.concat(chunks);
        const charset = /charset=([\w-]+)/i.exec(type)?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString("latin1"))?.[1] || "utf-8";
        let html: string;
        try { html = new TextDecoder(charset.toLowerCase()).decode(buf); } catch { html = buf.toString("utf8"); }
        resolve({ html, url: url.toString(), type });
      });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error("That site took too long to answer."), { status: 504 })));
    req.on("error", (e: any) => reject(e?.status ? e : Object.assign(new Error(e?.code === "EBLOCKED" ? "That link can't be saved." : "That site couldn't be reached."), { status: 422 })));
    req.end();
  });
}

const KEEP = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "code", "em", "strong", "b", "i", "u", "s", "a", "img", "figure", "figcaption", "br", "hr", "table", "thead", "tbody", "tr", "th", "td", "sup", "sub", "small", "mark", "dl", "dt", "dd"]);
const DROP = new Set(["script", "style", "noscript", "iframe", "object", "embed", "form", "input", "button", "select", "textarea", "svg", "math", "video", "audio", "canvas", "template", "nav", "aside", "footer", "header"]);
const VOID = new Set(["img", "br", "hr"]);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Rebuilds an article from an allow-list: block and inline text tags, links (http/https only, opening outside) and
 *  pictures (https only). Every other attribute is dropped; unknown tags keep only their text. */
export function cleanArticleHtml(html: string, base: string): string {
  const { document } = parseHTML(`<!doctype html><html><body><div id="x">${html}</div></body></html>`);
  const abs = (v: string, httpsOnly = false) => { try { const u = new URL(v, base); if (u.protocol === "https:" || (!httpsOnly && u.protocol === "http:")) return u.toString(); } catch { /* bad */ } return ""; };
  const walk = (n: any): string => {
    if (n.nodeType === 3) return esc(String(n.textContent || ""));
    if (n.nodeType !== 1) return "";
    const tag = String(n.tagName || "").toLowerCase();
    if (DROP.has(tag)) return "";
    const inner = () => Array.from(n.childNodes as any[]).map(walk).join("");
    if (!KEEP.has(tag)) return /^(div|section|article|main|span|font|center|picture|time|abbr|cite|q|label|details|summary)$/.test(tag) ? inner() : inner();
    if (tag === "img") {
      const src = abs(String(n.getAttribute("src") || n.getAttribute("data-src") || ""), true);
      return src ? `<img src="${esc(src)}" alt="${esc(String(n.getAttribute("alt") || "").slice(0, 300))}" loading="lazy" referrerpolicy="no-referrer">` : "";
    }
    if (tag === "a") {
      const href = abs(String(n.getAttribute("href") || ""));
      const body = inner();
      return href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer nofollow">${body}</a>` : body;
    }
    if (VOID.has(tag)) return `<${tag}>`;
    const body = inner();
    if (!body.trim() && tag !== "td" && tag !== "th") return "";
    return `<${tag}>${body}</${tag}>`;
  };
  return Array.from(document.getElementById("x")!.childNodes as any[]).map(walk).join("").replace(/\n{3,}/g, "\n\n").trim();
}

/** The article in a page: its title, author, site, first picture, clean HTML and plain text. */
export function extractArticle(html: string, url: string): { title: string; byline: string; site: string; excerpt: string; image: string; html: string; text: string } {
  // A page without <html> and <body> (some send just the article) is wrapped, so the reader can find it.
  const { document } = parseHTML(/<body[\s>]/i.test(html) ? html : `<!doctype html><html><head></head><body>${html}</body></html>`);
  const meta = (sel: string) => String(document.querySelector(sel)?.getAttribute("content") || "").trim();
  const image = meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]');
  const site = meta('meta[property="og:site_name"]') || (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  let parsed: any = null;
  try { parsed = new Readability(document as any, { charThreshold: 300 }).parse(); } catch { parsed = null; }
  const content = parsed?.content ? cleanArticleHtml(parsed.content, url) : "";
  if (!content || String(parsed?.textContent || "").trim().length < 200) throw Object.assign(new Error("Couldn't find an article on that page. Try the article's own link, or paste its text instead."), { status: 422 });
  const text = String(parsed.textContent || "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
  let img = ""; try { img = image ? new URL(image, url).toString() : ""; } catch { img = ""; }
  return {
    title: String(parsed.title || meta('meta[property="og:title"]') || document.title || "Untitled").trim(),
    byline: String(parsed.byline || meta('meta[name="author"]') || "").trim(), site: String(parsed.siteName || site).trim(),
    excerpt: String(parsed.excerpt || meta('meta[name="description"]') || "").trim(), image: img.startsWith("https://") ? img : "", html: content, text,
  };
}

/** Pasted text as an article: blank lines make paragraphs. */
export function textArticle(text: string): { html: string; text: string } {
  const paras = text.replace(/\r/g, "").split(/\n\s*\n+/).map((p) => p.trim()).filter(Boolean);
  return { html: paras.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join(""), text: paras.join("\n\n") };
}

export function registerReadLaterRoutes(app: Express, authMiddleware: RequestHandler, deps: { store: ReadLaterStore; fetch?: typeof fetchPage; now?: () => number }) {
  const getPage = deps.fetch ?? fetchPage;
  const now = deps.now ?? Date.now;
  const saves = createAttemptLimiter({ max: 120, windowMs: 3600_000, now });
  const uid = (req: any) => Number(req.user?.id);
  const path = (u: number, id: string) => `u${u}/${id}.json`;

  app.post("/api/read-later/save", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    if (!u) return res.status(401).json({ message: "Sign in first." });
    const wait = saves.retryAfter(`u${u}`);
    if (wait > 0) return res.status(429).json({ message: `That's a lot of saving. Try again in ${waitWords(wait)}.` });
    saves.fail(`u${u}`);
    const id = randomBytes(10).toString("hex");
    try {
      let a: { title: string; byline: string; site: string; excerpt: string; image: string; html: string; text: string }, url = "";
      if (typeof req.body?.url === "string" && req.body.url.trim()) {
        const page = await getPage(req.body.url.trim());
        url = page.url;
        a = extractArticle(page.html, page.url);
      } else {
        const text = String(req.body?.text ?? "").slice(0, 400_000);
        if (text.trim().length < 20) return res.status(400).json({ message: "Paste a link, or at least a few sentences of text." });
        a = { ...textArticle(text), title: String(req.body?.title || "").trim() || text.trim().split(/\n/)[0].slice(0, 120), byline: "", site: "Pasted text", excerpt: text.trim().slice(0, 240), image: "" };
      }
      const words = a.text.split(/\s+/).filter(Boolean).length;
      await deps.store.putJson(path(u, id), { html: a.html, text: a.text, url, savedAt: new Date(now()).toISOString() });
      const item = cleanItem({ id, url, title: a.title, site: a.site, byline: a.byline, excerpt: a.excerpt, image: a.image, words, minutes: minutesFor(words), addedAt: new Date(now()).toISOString(), archived: false, favorite: false, tags: [], progress: 0, highlights: [] }) as ReadItem;
      res.json({ item });
    } catch (e: any) {
      if (!e?.status) console.error("[read-later] save failed:", e?.message);
      res.status(e?.status && e.status < 500 ? e.status : 502).json({ message: e?.status ? e.message : "That page couldn't be saved. Try again." });
    }
  });

  app.get("/api/read-later/article/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = String(req.params.id);
    if (!u || !ARTICLE_ID.test(id)) return res.status(400).json({ message: "That isn't an article." });
    try {
      const a = await deps.store.getJson<{ html: string; text: string }>(path(u, id));
      if (!a) return res.status(404).json({ message: "This article's text is gone." });
      res.set("Cache-Control", "private, max-age=86400");
      res.json({ html: a.html, text: a.text });
    } catch (e: any) { console.error("[read-later] read failed:", e?.message); res.status(500).json({ message: "Couldn't open this article. Try again." }); }
  });

  app.delete("/api/read-later/article/:id", authMiddleware, async (req: any, res) => {
    const u = uid(req), id = String(req.params.id);
    if (!u || !ARTICLE_ID.test(id)) return res.status(400).json({ message: "That isn't an article." });
    try { await deps.store.remove([path(u, id)]); res.json({ ok: true }); } catch { res.json({ ok: true }); }
  });
}
