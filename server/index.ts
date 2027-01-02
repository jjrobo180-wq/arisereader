import "dotenv/config";
import { isTodoHostName, isTodoRedirectHost } from "@shared/todoHosts";
import { installAi } from "./aiProvider";
installAi();
import express, { Response, NextFunction } from 'express';
import type { Request } from 'express';
import { authMiddleware, registerRoutes } from "./routes";
import { registerAppMessageRoutes } from "./appMessages";
import { startSportsAlerts } from "./sportsAlerts";
import { registerAutoNotifyRoutes, startAutoNotify } from "./autoNotify";
import { registerWeatherNotifyRoutes, startWeatherNotify } from "./weatherNotify";
import { loggablePath } from "./logPath";
import { registerHomeWorldRoutes } from "./homeWorld";
import { serveStatic } from "./static";
import { createServer } from "node:http";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { postJson, sitemapPages, submitChanged } from "./indexNow";
import { readerSitemapXml, registerReaderSeo } from "./readerSeo";
import { nativeAppCors } from "./nativeAppCors";
import { sendLanding } from "./siteEdits";
import { isKindleReader } from "./kindle";

const app = express();
const httpServer = createServer(app);

// todosuperapp.com (and www) sends everyone to arisetodo.com, the same address and page (the owner, Dec 20, 2026: "the new
// url should go to the old one"). Sign-ins, links and the iPhone app all stay on arisetodo.com.
app.use((req, res, next) => {
  if (!isTodoRedirectHost(req.headers.host)) return next();
  res.redirect(req.method === "GET" || req.method === "HEAD" ? 301 : 308, `https://arisetodo.com${req.originalUrl || "/"}`);
});

// The A.R.I.S.E. To-Do iPhone app (capacitor://localhost) calling the API, sign-in included.
app.use(nativeAppCors);

// Serve search-engine discovery files for the correct domain. The two brands share
// this server but must not share a sitemap or cross-domain discovery directives.
function isAriseTodoHostname(req: Request): boolean {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  return isTodoHostName(host);
}

// The 5-Minute Reads as pages search engines can read (arisereader.com/5-minute-reads/), and the Reader sitemap
// with every read in it (server/readerSeo.ts).
const readerStaticSitemap = () => readFile(process.env.NODE_ENV === "production" ? path.resolve(__dirname, "public", "sitemap.xml") : path.resolve(process.cwd(), "client", "public", "sitemap.xml"), "utf8");
registerReaderSeo(app, readerStaticSitemap);

app.get("/robots.txt", (req, res, next) => {
  if (!isAriseTodoHostname(req)) return next();
  res.type("text/plain; charset=utf-8").send([
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /app",
    "",
    "Sitemap: https://arisetodo.com/sitemap.xml",
    "",
  ].join("\n"));
});

// The Todo Super App pages search engines should know about (all static pages in client/public).
// Update `lastmod` when a page's content changes.
const TODO_SITEMAP: { path: string; lastmod: string; priority: string }[] = [
  { path: "/", lastmod: "2026-12-22", priority: "1.0" },
  { path: "/plugin-store/", lastmod: "2026-12-10", priority: "0.9" },
  // All features, compared with Notion and ClickUp (Dec 13, 2026), linked from the homepage's footer.
  { path: "/features/", lastmod: "2026-12-13", priority: "0.9" },
  { path: "/teams/", lastmod: "2026-12-12", priority: "0.8" },
  // The announcement and the founder's story (Dec 13 and 15, 2026), linked from the homepage.
  { path: "/introducing/", lastmod: "2026-12-13", priority: "0.8" },
  { path: "/about/", lastmod: "2026-12-15", priority: "0.8" },
  // The Arise Notes homepage (served below for visitors; its own app links keep working on both sites).
  { path: "/notes/", lastmod: "2026-12-10", priority: "0.8" },
  { path: "/iphone-duo-to-do-app/", lastmod: "2026-10-24", priority: "0.9" },
  { path: "/split-screen-to-do-app/", lastmod: "2026-10-24", priority: "0.9" },
  { path: "/iphone-duo-split-screen-guide/", lastmod: "2026-10-24", priority: "0.8" },
  { path: "/foldable-phone-to-do-app/", lastmod: "2026-10-24", priority: "0.9" },
  { path: "/to-do-list-with-notes/", lastmod: "2026-10-24", priority: "0.8" },
  { path: "/family-to-do-app/", lastmod: "2026-10-24", priority: "0.8" },
  // The desktop download page and the Arise Health & Fitness / Personal Training homepages (Dec 2026), linked from the footer.
  { path: "/download/", lastmod: "2026-12-20", priority: "0.7" },
  { path: "/cooked/", lastmod: "2026-12-20", priority: "0.8" },
  { path: "/cooked-pt/", lastmod: "2026-12-20", priority: "0.8" },
];
/** Todo Super App's own pages: on arisereader.com they redirect to arisetodo.com, so search engines see one copy. */
const TODO_ONLY_PAGES = new Set(TODO_SITEMAP.filter((p) => p.path !== "/" && p.path !== "/notes/").flatMap((p) => [p.path, p.path.replace(/\/$/, "")]));

app.get("/sitemap.xml", (req, res, next) => {
  if (!isAriseTodoHostname(req)) return next();
  res.type("application/xml; charset=utf-8").send([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...TODO_SITEMAP.map((p) => `  <url><loc>https://arisetodo.com${p.path}</loc><lastmod>${p.lastmod}</lastmod><priority>${p.priority}</priority></url>`),
    '</urlset>',
    '',
  ].join("\n"));
});

app.use((req, res, next) => {
  if ((req.method !== "GET" && req.method !== "HEAD") || isAriseTodoHostname(req) || !TODO_ONLY_PAGES.has(req.path)) return next();
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return next(); // working on it locally
  const path = req.path.endsWith("/") ? req.path : req.path + "/";
  res.redirect(301, "https://arisetodo.com" + path);
});

// A Kindle e-reader opening arisetodo.com gets the light Kindle pages (server/kindle.ts); ?full keeps the normal site.
app.get(["/", "/app"], (req, res, next) => {
  if (!isAriseTodoHostname(req)) return next();
  res.vary("User-Agent");
  if (!isKindleReader(req.headers["user-agent"]) || req.query.full !== undefined) return next();
  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, "/kindle");
});

// The Todo Super App custom domain gets the educator marketing page at its root.
// Keep the existing Arise Reader homepage unchanged on its own hostname.
// The HTML is a self-contained public page; static assets and API routes are unaffected.
app.get("/", (req, res, next) => {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (!isTodoHostName(host)) return next();
  const page = process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public", "educator.html")
    : path.resolve(process.cwd(), "client", "public", "educator.html");
  // With the admin's website edits in it (server/siteEdits.ts).
  res.setHeader("Cache-Control", "no-store");
  void sendLanding(res, "home", page);
});

// The Arise Reader homepage. Visitors who aren't signed in (and search engines) get the real
// landing page as the page itself — before, "/" was the app shell with the landing page inside a
// frame, so search engines saw an almost empty homepage. Anyone with a sign-in cookie still gets
// the app at "/" exactly as before; the landing page itself sends app links (/#/signin and the
// like) and a sign-in kept only in storage on to the app at /app.
app.get("/", (req, res, next) => {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (host !== "arisereader.com" && host !== "www.arisereader.com") return next();
  res.setHeader("Vary", "Cookie");
  // ?edit: the website editor, even for a signed-in admin (shared/siteEdits.ts).
  if (/(?:^|;\s*)arise_session=/.test(String(req.headers.cookie || "")) && req.query.edit === undefined) return next();
  // A sign-in code from the iPhone app (?signin=…, opened in Safari by a plan button) goes straight to the
  // app, which signs the person in. The landing page would flash first and then lose the code.
  if (typeof req.query.signin === "string" && req.query.signin) return next();
  const page = process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public", "reader-landing.html")
    : path.resolve(process.cwd(), "client", "public", "reader-landing.html");
  res.setHeader("Cache-Control", "no-store");
  void sendLanding(res, "reader", page);
});

// The Arise Notes homepage. arisetodo.com/notes/ shows the Notes landing page to visitors who aren't
// signed in (and to search engines). Anyone with a sign-in cookie gets the app as before, and so does
// /notes/?app (the landing page's Sign in buttons, the installed app and app links), so links into
// the app keep working. Only the exact address /notes/ is matched: /notes without the slash still
// goes to the static handler, which adds the slash.
app.get("/notes/", (req, res, next) => {
  if (!req.originalUrl.split("?")[0].endsWith("/notes/")) return next();
  res.setHeader("Vary", "Cookie");
  if (/(?:^|;\s*)arise_session=/.test(String(req.headers.cookie || "")) && req.query.edit === undefined) return next();
  if (req.query.app !== undefined || (typeof req.query.signin === "string" && req.query.signin)) return next();
  const page = process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public", "notes-landing.html")
    : path.resolve(process.cwd(), "client", "public", "notes-landing.html");
  res.setHeader("Cache-Control", "no-store");
  void sendLanding(res, "notes", page);
});

// Arise Health & Fitness and Personal Training homepages. Signed-out visitors (and search engines) get the
// landing page; anyone already signed in goes straight into the app. /cooked and /cooked-pt without
// the slash land on the page too.
const COOKED_SITES: Record<string, { file: string; app: string; page: "cooked" | "cookedpt" }> = {
  "/cooked/": { file: "cooked-landing.html", app: "/app#/fit", page: "cooked" },
  "/cooked-pt/": { file: "cooked-pt-landing.html", app: "/app#/trainer", page: "cookedpt" },
};
app.get(["/cooked", "/cooked-pt"], (req, res, next) => {
  const p = req.originalUrl.split("?")[0];
  if (p !== "/cooked" && p !== "/cooked-pt") return next();
  const q = req.originalUrl.indexOf("?");
  res.redirect(301, p + "/" + (q >= 0 ? req.originalUrl.slice(q) : ""));
});
app.get(["/cooked/", "/cooked-pt/"], (req, res, next) => {
  const site = COOKED_SITES[req.originalUrl.split("?")[0]];
  if (!site) return next();
  res.setHeader("Vary", "Cookie");
  if (/(?:^|;\s*)arise_session=/.test(String(req.headers.cookie || "")) && req.query.edit === undefined) return res.redirect(302, site.app);
  const page = process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public", site.file)
    : path.resolve(process.cwd(), "client", "public", site.file);
  res.setHeader("Cache-Control", "no-store");
  void sendLanding(res, site.page, page);
});

// Removed pages (Dec 8, 2026, the owner's call): the old white "Who it's for" pages (/for/ and its job pages), the
// Teachers page and the iPhone Duo page. Their files stay in client/public, but on arisetodo.com the addresses go
// to the homepage, so old links and search results still land somewhere.
export const REMOVED_TODO_PAGES = /^\/(?:for(?:\/.*)?|teacher-to-do-app\/?(?:index\.html)?|iphone-duo\/?(?:index\.html)?)$/i;
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (!REMOVED_TODO_PAGES.test(req.path)) return next();
  // On arisereader.com these old files used to be served as pages whose canonical pointed at a
  // redirect; send them to the Todo Super App homepage there too, so search engines drop them.
  if (!isTodoHostName(host)) {
    if (host === "localhost" || host === "127.0.0.1") return next(); // working on it locally
    return res.redirect(301, "https://arisetodo.com/");
  }
  res.redirect(301, "/");
});

// The light To-Do homepage has an inline pricing section. Old /pricing
// links must not fall through into the dark React app on this hostname.
app.get("/pricing", (req, res, next) => {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (!isTodoHostName(host)) return next();
  res.redirect(302, "/#pricing");
});

// Serve the real A.R.I.S.E. LifeHub SPA on the To-Do domain without replacing its
// independent educator landing page at /. This keeps Reader's homepage untouched.
app.get("/app", (req, res, next) => {
  const host = (req.headers.host || "").split(":")[0].toLowerCase();
  if (!isTodoHostName(host)) return next();
  const appIndex = process.env.NODE_ENV === "production"
    ? path.resolve(__dirname, "public", "index.html")
    : path.resolve(process.cwd(), "client", "index.html");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.type("html").sendFile(appIndex);
});

// The Arise AAC home page lives at /eyegaze/. Its first address, /eye-gaze/, and /eyegaze without
// the slash land there too, so links already shared keep working. (Only these exact pages: the
// app's /api/eye-gaze/... data routes are untouched.)
// Matched on the exact address: Express treats "/eyegaze" and "/eyegaze/" as the same route,
// which would send /eyegaze/ back to itself forever.
const EYE_GAZER_OLD = new Set(["/eye-gaze", "/eye-gaze/", "/eyegaze"]);
app.use((req, res, next) => {
  if ((req.method !== "GET" && req.method !== "HEAD") || !EYE_GAZER_OLD.has(req.path)) return next();
  const q = req.originalUrl.indexOf("?");
  res.redirect(301, "/eyegaze/" + (q >= 0 ? req.originalUrl.slice(q) : ""));
});

// Basic safety headers for every response. (No content security policy or frame blocking:
// the app embeds videos and games, and schools may show it inside their learning sites.)
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
  next();
});

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use("/api/eye-gaze/talker-state", express.json({ limit: "2mb" }));
// Wren documents: boards and settings, or one added picture (each under 260 KB).
app.use("/api/eye-gaze/wren", express.json({ limit: "400kb" }));
// Build Zone worlds can be a few hundred kilobytes once they're full of builds.
app.use("/api/city/build", express.json({ limit: "600kb" }));
// A photo shared to a Kindle (server/kindleLink.ts), resized on the phone to 1200 pixels: base64 JPEG, 1.6 MB at most.
app.use("/api/kindle-link/photo", express.json({ limit: "2.5mb" }));

app.use("/api/eye-gaze/my-world/upload", express.raw({
  type: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm", "video/quicktime"],
  limit: "20mb",
}));

// LifeHub Drive (App Store add-on): file bytes arrive as a raw body, same as My World above —
// this has to run before the global express.json() below, or that parser drains the request
// stream first and the route's own body-reading never sees any bytes.
//
// Every content-type is caught here, not a list of image types: Drive takes PDFs and documents
// too, and a type missing from the list fell through to a parser that left req.body empty, so
// the upload failed with "that file did not reach A.R.I.S.E." The route itself is what decides
// which types are allowed (ALLOWED in server/driveApp.ts) and rejects the rest by name.
app.use("/api/lifehub/drive/upload", express.raw({ type: "*/*", limit: "22mb" }));

// LifeHub Drop (App Store add-on): an AirDrop-style file hand-off. Any file type is allowed, so
// this has to catch every content-type on this one path — same raw-before-json ordering reason
// as Drive and My World above.
app.use("/api/lifehub/drop/upload", express.raw({ type: "*/*", limit: "205mb" }));

// Para Team uploads (server/paraTeam.ts): any file type arrives raw, same reason as Drive above.
// The route checks the person is on the team and which types are allowed.
app.use(/^\/api\/para-teams\/[^/]+\/files$/, express.raw({ type: "*/*", limit: "26mb" }));
// A Para Team's apps save their changes here; a first save of a big list can pass the usual 100 KB.
app.use(/^\/api\/para-teams\/[^/]+\/apps\/data$/, express.json({ limit: "3mb" }));

// Arise WorkHub: a workspace with a full caseload and connected calendars is bigger than the usual
// request, and an upload to be read (photos, a spreadsheet, a PDF) is bigger still.
app.use("/api/teacher-hub/workspace", express.json({ limit: "6mb" }));
// Your own hubs' workspaces are as big as WorkHub's and LifeHub's (server/hubSpaces.ts).
app.use("/api/hub-spaces", express.json({ limit: "6mb" }));
// Arise WorkHub Essentials files and premium-app data: big workbooks and documents are saved here whole.
app.use("/api/docs", express.json({ limit: "11mb" }));
// Podster Studio: notes from a PDF or a photo (JSON with the file inside), and recorded lectures and
// meetings (raw audio, a few minutes at a time). Before the global JSON parser, for their size.
app.use(/^\/api\/(podscroll|earshot)\/studio\/read$/, express.json({ limit: "14mb" }));
app.use(/^\/api\/(podscroll|earshot)\/studio\/transcribe$/, express.raw({ type: "*/*", limit: "26mb" }));
// Arise Notes (server/ariseNotes.ts): a piece of a recording or a voice memo arrives as raw audio.
// The sign-in is checked first, so a stranger can't make the server read 26 MB just to turn them away.
app.use(/^\/api\/notes\/[^/]+\/pieces$/, (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.raw({ type: "*/*", limit: "26mb" }));
app.use(/^\/api\/notes\/[^/]+\/preview$/, (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.raw({ type: "*/*", limit: "3mb" }));
app.use("/api/notes/memo", (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.raw({ type: "*/*", limit: "9mb" }));
// Arise Talk: a backup with photo buttons, a photo to read, and a short recording to hear.
// Arise Notes → Notes: a note with pictures or handwritten pages (up to 6 MB, a little more as JSON).
app.use(/^\/api\/pages\/[0-9a-fA-F-]{36}$/, express.json({ limit: "9mb" }));
app.use("/api/talk/backup", express.json({ limit: "8mb" }));
// Arise Sign: a signer's answers carry their signature and initials as pictures (several can pass 100 KB together),
// and a sender's draft carries their own. Before the global JSON parser, which stops at 100 KB.
app.use(/^\/api\/sign\//, express.json({ limit: "3mb" }));
app.use("/api/talk/ai/photo", express.json({ limit: "4mb" }));
// Arise Mail: an email with its files (up to 15 MB, a third more as base64), and settings with templates and a signature.
// The sign-in is checked first, so a stranger can't make the server read 22 MB just to turn them away.
app.use(/^\/api\/mail\/(send|draft)$/, (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.json({ limit: "22mb" }));
app.use("/api/mail/settings", express.json({ limit: "2mb" }));
app.use("/api/talk/listen", express.raw({ type: "audio/*", limit: "4mb" }));
app.use("/api/app-data", express.json({ limit: "2500kb" }));
app.use("/api/apps/ai", express.json({ limit: "200kb" }));
// Arise Scan: one scanned page as a JPEG to read its words (signed in first). Arise Read Later: pasted article text.
// Arise Bookings: the booking page's settings.
app.use("/api/scan/read", (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.json({ limit: "8mb" }));
app.use("/api/read-later/save", express.json({ limit: "1mb" }));
app.use("/api/bookings/me", express.json({ limit: "512kb" }));
// Arise PDF's and Scan's files saved to the account (server/cloudFiles.ts): read as raw bytes, even a scan's JSON notes,
// before the global JSON parser takes them. Signed in first, so a stranger can't make the server read 30 MB.
app.use(/^\/api\/cloud-files\/(pdf|scan)\/[^/]+$/, (req, res, next) => {
  if (req.method !== "PUT") return next();
  authMiddleware(req, res, (err?: any) => (err ? next(err) : express.raw({ type: () => true, limit: "30mb" })(req, res, next))).catch(next);
});
// Arise Intelligence: the chat, a picture of the person's app, each plugin's detail and attached files (photos, PDFs, documents).
app.use("/api/assistant", express.json({ limit: "40mb" }));
// LifeHub workspaces can exceed the default 100 KB JSON request size.
app.use("/api/arise-todo/workspace", express.json({ limit: "6mb" }));
app.use("/api/family-space/workspace", express.json({ limit: "6mb" }));
// A meal photo for the food diary's calorie estimate (shrunk on the phone first).
app.use("/api/arise-todo/food/estimate", express.json({ limit: "4mb" }));
// Cooked: a photo of a machine or a gym (shrunk on the phone, but still far over the usual 100 KB),
// and the whole Fit diary, which passes 100 KB after a few months of food, workouts and runs.
app.use("/api/fit/identify", express.json({ limit: "8mb" }));
app.use("/api/fit/data", express.json({ limit: "5mb" }));
// Trainer websites carry up to 8 photos (each under 400 KB, shared/coachSite.ts).
app.use("/api/coach/trainer/site", express.json({ limit: "4mb" }));
// Group posts can carry a photo (under 300 KB, shared/coachGroups.ts).
app.use("/api/coach/groups", express.json({ limit: "1mb" }));
// Importing a client list or workout spreadsheet (CSV, shared/coachImport.ts).
app.use("/api/coach/trainer/import", express.json({ limit: "3mb" }));
// Apple Health apps can send a couple of months of readings in one post.
app.use("/api/arise-todo/apple-health/sync", express.json({ limit: "5mb" }));
// An upload that big is only read for someone who is signed in: the sign-in is checked first, so a stranger can't make
// the server read 24 MB just to turn them away.
app.use("/api/teacher-hub/import", (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.json({ limit: "24mb" }));
// Arise Math "Snap a problem": a photo or screenshot of one math problem (shrunk on the device first).
app.use("/api/math/photo-help", (req, res, next) => { authMiddleware(req, res, next).catch(next); }, express.json({ limit: "8mb" }));
// TTS Buddy: up to 4 worksheet photos (shrunk on the phone first). No account: server/ttsBuddy.ts.
app.use("/api/buddy/teacher/read", express.json({ limit: "16mb" }));
// TTS Buddy pictures cut from a page photo, and a student's spoken answer.
app.use(/^\/api\/buddy\/teacher\/worksheets\/[^/]+\/figures\/[^/]+$/, express.json({ limit: "4mb" }));
app.use(/^\/api\/buddy\/teacher\/worksheets\/[^/]+\/pages\/[^/]+$/, express.json({ limit: "6mb" }));
app.use(/^\/api\/buddy\/teacher\/worksheets\/[^/]+\/pages$/, express.json({ limit: "6mb" }));
app.use(/^\/api\/buddy\/laptop\/[^/]+\/hear$/, express.json({ limit: "6mb" }));
// Arise Math "Test Prep": up to 6 photos of practice sheets in one request (each shrunk on the device first).
// SPED Exemplar Maker: photos and files (PDF, Word, Excel...) arrive in the request. Without this the 100 KB default of the
// parser below turns any photo or file away. Signed in people only, and only POST carries a body.
// Grade Plans and Retakes (server/gradePlans.ts): up to 10 files and 10 photos of grades. It was on the 100 KB
// default, which turned away anything but a small file.
app.use(/^\/api\/teacher-hub\/grade-plans\/ai$/, (req, res, next) => { if (req.method !== "POST") return next(); authMiddleware(req, res, next).catch(next); }, express.json({ limit: "60mb" }));
app.use(/^\/api\/(sped-exemplar|teacher-hub\/lessons\/ai|quizzes\/ai)$/, (req, res, next) => { if (req.method !== "POST") return next(); authMiddleware(req, res, next).catch(next); }, express.json({ limit: "50mb" }));
// Arise Chat files (up to 25 MB, sent as base64): room for them, for signed-in people only.
app.use(/^\/api\/team-chat\/c\/[^/]+\/files$/, (req, res, next) => { if (req.method !== "POST") return next(); authMiddleware(req, res, next).catch(next); }, express.json({ limit: "40mb" }));

app.use(/^\/api\/math\/prep$/, (req, res, next) => { if (req.method !== "POST") return next(); authMiddleware(req, res, next).catch(next); }, express.json({ limit: "26mb" }));

// No-proctor quizzes: camera snapshots arrive as raw JPEG, and the page sends
// its last events with sendBeacon (plain text) while it is closing.
// Student wall photos (server/classRecords.ts): one picture per request, as raw bytes.
app.use("/api/records/photos", express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "8mb" }));
app.use("/api/integrity/live", express.raw({ type: "image/jpeg", limit: "220kb" }));
app.use("/api/integrity/live", express.text({ type: "text/plain", limit: "32kb" }));

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  res.on("finish", () => {
    const duration = Date.now() - start;
    // Never log API response bodies: they can contain student data, session tokens,
    // parent connection codes, proctor credentials, or quiz results.
    // Paintball, racing and study rooms sync many times a second; only log their failures.
    if (path.startsWith("/api") && ((!path.startsWith("/api/paintball/") && !path.startsWith("/api/racing/rooms/") && path !== "/api/study/sync") || res.statusCode >= 400)) {
      log(`${req.method} ${loggablePath(path)} ${res.statusCode} in ${duration}ms`);
    }
  });
  next();
});

(async () => {
  await registerRoutes(httpServer, app);
  registerHomeWorldRoutes(app);
  registerAppMessageRoutes(app, authMiddleware); // the admin's update pop-up and notifications
  if (process.env.NODE_ENV !== "test") startSportsAlerts(); // notifications for the teams people follow in Sports
  registerAutoNotifyRoutes(app, authMiddleware); // automatic reminders, like Duolingo's, and their admin page
  if (process.env.NODE_ENV !== "test") startAutoNotify();
  registerWeatherNotifyRoutes(app, authMiddleware); // the Weather plugin's daily forecast and alerts, in every hub
  if (process.env.NODE_ENV !== "test") startWeatherNotify();

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    // A crash's own words can name tables, files or keys, so people only see them for their own
    // mistakes (a bad request, a file too big). Anything on our side gets a plain message.
    const message = status < 500 && err.message ? err.message : "Something went wrong on our side. Try again.";
    console.error("Internal Server Error:", err);
    if (res.headersSent) return next(err);
    return res.status(status).json({ message });
  });

  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    { port, host: "0.0.0.0", reusePort: true },
    () => { log(`serving on port ${port}`); },
  );

  // IndexNow (server/indexNow.ts): a minute after starting, tell Bing and friends about any public
  // page that is new or changed since last time. Production only; never holds up the start.
  if (process.env.NODE_ENV === "production") {
    setTimeout(() => {
      void (async () => {
        const { storage } = await import("./storage");
        const readerXml = await readFile(path.resolve(__dirname, "public", "sitemap.xml"), "utf8").catch(() => "");
        await submitChanged(
          { getSetting: (k) => storage.getSetting(k), upsertSetting: (k, v) => storage.upsertSetting(k, v), post: postJson, log },
          [
            { host: "www.arisereader.com", pages: sitemapPages(readerSitemapXml(readerXml)) },
            { host: "arisetodo.com", pages: TODO_SITEMAP.map((p) => ({ loc: `https://arisetodo.com${p.path}`, lastmod: p.lastmod })) },
          ],
        );
      })().catch((err) => log(`[indexnow] skipped: ${err?.message || err}`));
    }, 60_000);
  }
})();
