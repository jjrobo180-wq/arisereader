import express from 'express';
import { isTodoHostName } from "@shared/todoHosts";
import type { Express } from 'express';
import fs from "node:fs";
import path from "node:path";

/** The first part of every address the app, its links and the server answer on arisetodo.com (client/src/main.tsx
 *  sends /lifehub, /workhub, /buddy and /tv on into the app; mail, shared pages and plugins link to the rest). These
 *  keep opening the app as before; anything else that isn't a file of the site is mistyped, and gets a 404 page. */
export const APP_ENTRY_PARTS = new Set([
  "5-minute-reads", "accelerated-reader-alternative", "accounts", "address", "admin-handoff", "ads", "advancedsearch",
  "ai-find", "announcements", "app", "app-icons", "apple", "apps", "arise-todo", "ask", "assets", "attachments",
  "audio", "auth", "bank", "block", "blocked", "bookmark", "books", "bot", "bought", "box", "buddy", "catalog",
  "catchup", "chat", "class", "clean", "clips", "code", "comments", "connect", "cooked", "cooked-pt", "counts",
  "courses", "coursework", "creators", "custom-quiz", "delete", "details", "dm", "docs", "download", "drop", "edit",
  "episodes", "explore", "export", "eyegaze", "f", "family-to-do-app", "familyhub", "feed",
  "foldable-phone-to-do-app", "follow", "for", "for-parents", "for-teachers", "fyp", "genre", "history", "hub",
  "import", "index", "iphone-duo", "iphone-duo-split-screen-guide", "iphone-duo-to-do-app", "join", "library",
  "lifehub", "like", "links", "listen", "live", "login", "login_links", "m", "math", "me", "meet", "meeting",
  "menu-use", "messages", "metadata", "mo", "moment", "month", "more", "music", "notes", "notes-app", "notifications",
  "now", "openmic", "orders", "parent-signup", "people", "pg", "play", "play-token", "plugin-store", "podcasts",
  "podster", "posts", "precheck", "prefs", "pricing", "privacy", "profile", "q", "quiz", "read", "reader",
  "reading-quizzes", "reading-rewards", "recommendations", "recovery", "releases", "rise", "scholar", "search",
  "senders", "services", "settings", "share", "show", "sign", "signin", "signout", "sitemap", "social",
  "special-education-reading", "split-screen-to-do-app", "standup", "stories", "students", "studio", "study",
  "support", "t", "tags", "taken", "teacher-guide", "teacher-hub", "teacher-to-do-app", "teacher-workspace", "terms",
  "to-do", "to-do-list-with-notes", "todo", "top", "topic", "transcribe", "transcript", "tts-buddy", "ttsbuddy",
  "turn", "tv", "u", "undercover", "verify", "versions", "view", "voice", "w", "web-handoff", "week", "wiki",
  "workhub", "worksheet", "year", "yt-bridge",
]);
export const isAppEntry = (address: string): boolean => {
  const first = address.split("?")[0].replace(/^\/+/, "").split("/")[0].toLowerCase().replace(/\.html?$/, "");
  return first === "" || APP_ENTRY_PARTS.has(first);
};

export function serveStatic(app: Express, distPath = path.resolve(__dirname, "public")) {
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // The notification worker must always be the newest copy, or updates to it never reach phones.
  app.get("/sw.js", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.type("application/javascript").sendFile(path.resolve(distPath, "sw.js"));
  });

  // Built code and styles have their content's fingerprint in the name (index-DrqAwfwl.js), so a
  // copy never changes: browsers and Cloudflare keep them for a year instead of asking the server
  // again on every visit. Everything else (the page itself, icons, images without a fingerprint)
  // keeps the short default, so an update shows up right away.
  // The list of code files kept from earlier updates (script/keepOldAssets.ts) changes every update.
  app.get("/assets/asset-list.json", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.type("application/json").sendFile(path.resolve(distPath, "assets", "asset-list.json"), (err) => { if (err && !res.headersSent) res.status(404).json({ builtAt: "", files: {} }); });
  });
  app.use("/assets", express.static(path.resolve(distPath, "assets"), {
    immutable: true, maxAge: "365d", fallthrough: true, index: false,
  }));
  // The Introducing page (client/public/introducing/, Dec 13, 2026) is its own page, never the app's: /introducing goes to
  // /introducing/ (so the photo beside it, linked by name, loads) and that answers with the page.
  // Express matches /introducing and /introducing/ alike, so the address as it came in decides (Dec 13, 2026: answering
  // both with the redirect sent /introducing/ to itself for ever).
  app.get("/introducing", (req, res) => {
    const [where, q] = String(req.originalUrl || req.url || "").split("?");
    if (where.endsWith("/")) return res.sendFile(path.resolve(distPath, "introducing", "index.html"));
    res.redirect(301, `/introducing/${q ? `?${q}` : ""}`);
  });
  app.use(express.static(distPath));

  // An API address that doesn't exist answers in JSON, not with the app's page.
  app.use("/api/{*path}", (_req, res) => {
    res.status(404).json({ message: "Not found" });
  });

  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", (req, res) => {
    // A missing file (for example a script from before the last update) must be a real 404:
    // answering with the page would make the browser try to run HTML as a script.
    // (Inside app.use the mount path is cut off req.path, so read the address as it came in.)
    const requested = String(req.originalUrl || req.url || "").split("?")[0];
    if (/\.[a-z0-9]{2,5}$/i.test(requested) && !/\.html?$/i.test(requested)) {
      return res.status(404).type("text/plain").send("Not found");
    }
    // On arisetodo.com, an address that is neither a page of the site nor one of the app's own ways in (APP_ENTRY_PARTS) is
    // mistyped: a real "can't find that page", with a 404, instead of the home page (the owner, Dec 12, 2026).
    const host = String(req.headers.host || "").split(":")[0].toLowerCase();
    if (isTodoHostName(host) && !isAppEntry(requested)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res.setHeader("Cache-Control", "no-store");
      return res.status(404).type("html").sendFile(path.resolve(distPath, "not-found", "index.html"));
    }
    // Unknown direct URLs are app routes or invalid URLs, not independent public pages.
    // Keep those pages out of search indexes; the homepage and static marketing pages
    // are served above and remain indexable.
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
