// Arise Sites (shared/ariseSites.ts): each person's website, served as a plain web page at /s/<name>, its link-in-bio
// page at /s/<name>/links, and on the owner's own domain once that domain points at Arise. Visitors send messages,
// orders and bookings from it with no account; the owner sees them in Arise Sites, gets a notification, and bookings
// go on their LifeHub or WorkHub calendar. Paid orders and bookings can be logged as income in LifeHub's Money.
//
// Everything is kept as small JSON files and pictures in a private Supabase Storage bucket ("arise-sites"):
//   site/<userId>.json    the site            inbox/<userId>.json   what visitors sent
//   slug/<slug>.json      whose address it is  domains.json          { "www.example.com": userId }
//   img/<file>            a picture the owner added (served publicly at /api/sites/img/<file>)
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  SITE_LIMITS, cleanDomain, cleanRequest, cleanSite, emptySite, freeSlots, notFoundPage, nowIn, publicView, readyToPublish, sitePage, slugOk, slugify, toMin, fromMin,
  type Busy, type InboxEntry, type InboxKind, type SiteConfig,
} from "../shared/ariseSites";
import { cleanFamily, emptyFamily, occursOn } from "../shared/familyHub";
import { cleanHubImport, emptyHubImport, mergeHubImport, normalizeWorkspace } from "../shared/teacherHub";
import type { LifeStore, WorkStore } from "./ariseNotesHubs";

export const SITES_BUCKET = "arise-sites";

export interface SitesStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  getFile(path: string): Promise<{ data: Buffer; type: string } | null>;
  putFile(path: string, data: Buffer, type: string): Promise<void>;
  remove(paths: string[]): Promise<void>;
}

export function memorySitesStore(): SitesStore {
  const m = new Map<string, { data: Buffer; type: string }>();
  return {
    async getJson(p) { const f = m.get(p); return f ? JSON.parse(f.data.toString("utf8")) : null; },
    async putJson(p, v) { m.set(p, { data: Buffer.from(JSON.stringify(v)), type: "application/json" }); },
    async getFile(p) { return m.get(p) ?? null; },
    async putFile(p, data, type) { m.set(p, { data, type }); },
    async remove(paths) { for (const p of paths) m.delete(p); },
  };
}

/** The owner's calendars and Money: where bookings go, what's busy, and where paid orders are logged. */
export type SitesHubs = {
  busy(userId: number, calendar: "life" | "work", from: string, days: number): Promise<Busy[]>;
  addEvent(userId: number, calendar: "life" | "work", e: { title: string; date: string; time: string; endTime: string; notes: string }): Promise<void>;
  addIncome(userId: number, e: { date: string; amount: number; note: string }): Promise<void>;
};

export type SitesDeps = {
  store: SitesStore;
  hubs: SitesHubs;
  /** Where the sites live: https://arisetodo.com. */
  siteUrl: string;
  notify?: (userId: number, message: { title: string; body: string; url?: string; tag?: string }) => Promise<unknown> | unknown;
  /** Emails the owner (their account's address) about a new order or booking. */
  emailOwner?: (userId: number, subject: string, html: string) => Promise<unknown>;
  now?: () => Date;
};

const IMG_FILE = /^[a-z0-9]{10,40}\.(?:jpg|png)$/;
const day = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const hm = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

class Refused extends Error { constructor(message: string, public status = 400) { super(message); } }

export function registerAriseSitesRoutes(app: Express, authMiddleware: RequestHandler, raw: (opts: { type: string[]; limit: string }) => RequestHandler, deps: SitesDeps) {
  const { store } = deps;
  const now = () => (deps.now ? deps.now() : new Date());
  const views = createAttemptLimiter({ max: 600, windowMs: 10 * 60_000 });
  const sends = createAttemptLimiter({ max: 12, windowMs: 60 * 60_000 });
  const uploads = createAttemptLimiter({ max: 120, windowMs: 60 * 60_000 });
  const me = (req: any) => { const id = Number(req.user?.id); if (!Number.isInteger(id) || id <= 0) throw new Refused("Sign in first.", 401); return id; };
  const wrap = (fn: (req: any, res: any) => Promise<unknown>): RequestHandler => async (req, res) => {
    try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out); }
    catch (e: any) { const status = e instanceof Refused ? e.status : 500; if (status === 500) console.error("[arise-sites]", e?.message || e); if (!res.headersSent) res.status(status).json({ message: e instanceof Refused ? e.message : "Something went wrong. Try again." }); }
  };

  const siteOf = async (userId: number) => cleanSite((await store.getJson(`site/${userId}.json`)) ?? emptySite());
  const ownerOfSlug = async (slug: string) => (slugOk(slug) ? Number((await store.getJson<{ owner: number }>(`slug/${slug}.json`))?.owner) || 0 : 0);
  let domainCache: { at: number; map: Record<string, number> } | null = null;
  const domains = async () => {
    if (domainCache && now().getTime() - domainCache.at < 60_000) return domainCache.map;
    const map = (await store.getJson<Record<string, number>>("domains.json")) ?? {};
    domainCache = { at: now().getTime(), map };
    return map;
  };
  const inboxOf = async (userId: number) => (await store.getJson<InboxEntry[]>(`inbox/${userId}.json`)) ?? [];
  const saveInbox = (userId: number, list: InboxEntry[]) => store.putJson(`inbox/${userId}.json`, list.slice(0, SITE_LIMITS.inbox));
  const urlOf = (s: SiteConfig) => (s.slug ? `${deps.siteUrl}/s/${s.slug}` : "");
  const liveSite = async (slug: string) => {
    const owner = await ownerOfSlug(slug);
    const site = owner ? await siteOf(owner) : null;
    return owner && site && site.published && site.slug === slug ? { owner, site } : null;
  };

  /** Everything that keeps a booking time closed: the calendar's timed events and bookings already made. */
  const busyFor = async (owner: number, site: SiteConfig, from: string) => {
    const booked: Busy[] = (await inboxOf(owner)).filter((e) => e.kind === "booking" && e.status !== "cancelled" && e.date && e.time)
      .map((e) => ({ date: e.date!, start: e.time!, end: fromMin(Math.min(24 * 60 - 1, toMin(e.time!) + (e.minutes || site.slotMinutes))) }));
    const cal = site.calendar === "none" ? [] : await deps.hubs.busy(owner, site.calendar, from, site.daysAhead).catch((e) => { console.error("[arise-sites] busy:", e?.message); return [] as Busy[]; });
    return [...booked, ...cal];
  };

  // ── The owner ────────────────────────────────────────────────────────────────────────────────────────────────
  app.get("/api/sites/mine", authMiddleware, wrap(async (req) => {
    const id = me(req); const site = await siteOf(id); const inbox = await inboxOf(id);
    return { site, url: urlOf(site), linksUrl: site.slug ? `${urlOf(site)}/links` : "", waiting: inbox.filter((e) => e.status === "new").length, problems: readyToPublish(site) };
  }));

  app.get("/api/sites/slug", authMiddleware, wrap(async (req) => {
    const id = me(req); const want = slugify(String(req.query?.name || ""));
    if (!slugOk(want)) return { slug: want, free: false, message: "Use 3 to 40 letters, numbers and dashes." };
    const owner = await ownerOfSlug(want);
    return { slug: want, free: !owner || owner === id, message: owner && owner !== id ? "Someone already has that address." : "" };
  }));

  app.put("/api/sites/mine", authMiddleware, wrap(async (req) => {
    const id = me(req);
    const before = await siteOf(id);
    const site = cleanSite(req.body?.site);
    if (req.body?.site?.slug && !site.slug) throw new Refused("That address can't be used. Use 3 to 40 letters, numbers and dashes.");
    if (site.slug && site.slug !== before.slug) {
      const owner = await ownerOfSlug(site.slug);
      if (owner && owner !== id) throw new Refused("Someone already has that address. Try another.");
    }
    if (site.published) { const problems = readyToPublish(site); if (problems.length) throw new Refused(problems[0]); }
    if (site.domain && site.domain !== before.domain) {
      const map = await domains();
      if (map[site.domain] && map[site.domain] !== id) throw new Refused("That domain is already connected to another site.");
    }
    await store.putJson(`site/${id}.json`, site);
    if (site.slug && site.slug !== before.slug) await store.putJson(`slug/${site.slug}.json`, { owner: id });
    if (before.slug && before.slug !== site.slug) await store.remove([`slug/${before.slug}.json`]);
    if (site.domain !== before.domain) {
      const map = { ...(await store.getJson<Record<string, number>>("domains.json")) ?? {} };
      if (before.domain && map[before.domain] === id) delete map[before.domain];
      if (site.domain) map[site.domain] = id;
      await store.putJson("domains.json", map);
      domainCache = null;
    }
    return { site, url: urlOf(site), linksUrl: site.slug ? `${urlOf(site)}/links` : "", problems: readyToPublish(site) };
  }));

  /** A picture for the site: a photo, or a Design drawn to a picture in the app. JPEG or PNG, up to 4 MB. */
  app.post("/api/sites/mine/image", authMiddleware, raw({ type: ["image/jpeg", "image/png"], limit: "4mb" }), wrap(async (req) => {
    const id = me(req);
    const key = `u${id}`;
    const wait = uploads.retryAfter(key);
    if (wait) throw new Refused(`Too many pictures at once. Try again in ${waitWords(wait)}.`, 429);
    const body: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const png = body.length > 8 && body.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const jpg = body.length > 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
    if (!png && !jpg) throw new Refused("Use a JPEG or PNG picture.");
    if (body.length > 4 * 1024 * 1024) throw new Refused("That picture is too big (4 MB at most).");
    uploads.fail(key);
    const file = `${createHash("sha256").update(`${id}:`).update(body).digest("hex").slice(0, 24)}.${png ? "png" : "jpg"}`;
    await store.putFile(`img/${file}`, body, png ? "image/png" : "image/jpeg");
    return { url: `/api/sites/img/${file}` };
  }));

  app.get("/api/sites/img/:file", wrap(async (req, res) => {
    const file = String(req.params.file || "");
    if (!IMG_FILE.test(file)) throw new Refused("Not found.", 404);
    const f = await store.getFile(`img/${file}`);
    if (!f) throw new Refused("Not found.", 404);
    res.set("Content-Type", file.endsWith(".png") ? "image/png" : "image/jpeg");
    res.set("Cache-Control", "public, max-age=31536000, immutable"); // the name is the picture's fingerprint
    res.set("X-Content-Type-Options", "nosniff");
    res.send(f.data);
    return undefined;
  }));

  app.get("/api/sites/mine/inbox", authMiddleware, wrap(async (req) => ({ entries: await inboxOf(me(req)) })));

  /** Confirm, finish or cancel what a visitor sent, or mark it paid. Confirming a booking puts it on the calendar. */
  app.patch("/api/sites/mine/inbox/:id", authMiddleware, wrap(async (req) => {
    const id = me(req); const site = await siteOf(id); const list = await inboxOf(id);
    const e = list.find((x) => x.id === String(req.params.id));
    if (!e) throw new Refused("That isn't in your inbox any more.", 404);
    const status = req.body?.status;
    if (status !== undefined) {
      if (!["new", "confirmed", "done", "cancelled"].includes(status)) throw new Refused("Pick confirmed, done or cancelled.");
      e.status = status;
    }
    if (typeof req.body?.paid === "boolean" && (e.kind === "order" || e.kind === "booking")) e.paid = req.body.paid;
    let note = "";
    if (e.kind === "booking" && e.status === "confirmed" && !e.inCalendar && site.calendar !== "none") {
      await deps.hubs.addEvent(id, site.calendar, bookingEvent(e));
      e.inCalendar = true; note = `On your ${site.calendar === "work" ? "WorkHub" : "LifeHub"} calendar.`;
    }
    await saveInbox(id, list);
    return { entry: e, message: note };
  }));

  /** Log a paid order or booking as income in LifeHub's Money. */
  app.post("/api/sites/mine/inbox/:id/money", authMiddleware, wrap(async (req) => {
    const id = me(req); const list = await inboxOf(id);
    const e = list.find((x) => x.id === String(req.params.id));
    if (!e || (e.kind !== "order" && e.kind !== "booking")) throw new Refused("That isn't an order or booking.", 404);
    if (!e.paid) throw new Refused("Mark it paid first.");
    if (e.inMoney) return { entry: e, message: "Already in Money." };
    if (!(e.total && e.total > 0)) throw new Refused("It has no price to log.");
    const site = await siteOf(id);
    await deps.hubs.addIncome(id, { date: nowIn(site.timeZone, now()).date, amount: e.total, note: `${site.name || "Arise Website Maker"}: ${e.itemName || "order"} (${e.name})` });
    e.inMoney = true;
    await saveInbox(id, list);
    return { entry: e, message: "Logged as income in Money." };
  }));

  app.delete("/api/sites/mine/inbox/:id", authMiddleware, wrap(async (req) => {
    const id = me(req); const list = await inboxOf(id);
    await saveInbox(id, list.filter((x) => x.id !== String(req.params.id)));
    return { ok: true };
  }));

  // ── Visitors ─────────────────────────────────────────────────────────────────────────────────────────────────
  const page = async (req: any, res: any, slug: string, mode: "site" | "links", base: string) => {
    const wait = views.retryAfter(clientAddress(req));
    if (wait) { res.status(429).set("Content-Type", "text/plain").send("Too many requests. Try again soon."); return; }
    views.fail(clientAddress(req));
    const live = await liveSite(slug);
    res.set("X-Content-Type-Options", "nosniff");
    if (!live) { res.status(404).set("Content-Type", "text/html; charset=utf-8").send(notFoundPage()); return; }
    res.set("Content-Type", "text/html; charset=utf-8");
    res.set("Cache-Control", "public, max-age=60");
    res.send(sitePage(publicView(live.site), { mode, api: `${base}/api/sites/public/${slug}`, home: `/s/${slug}`, origin: deps.siteUrl }));
  };
  app.get("/s/:slug", (req, res) => { void page(req, res, String(req.params.slug || "").toLowerCase(), "site", "").catch(() => res.status(500).end()); });
  app.get("/s/:slug/links", (req, res) => { void page(req, res, String(req.params.slug || "").toLowerCase(), "links", "").catch(() => res.status(500).end()); });

  // The owner's own domain: its home page is the site, /links the link-in-bio page. Every other address on it
  // (pictures, the forms' /api/sites/public/…) is served as usual.
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path !== "/" && req.path !== "/links") return next();
    const host = cleanDomain(String(req.headers.host || "").split(":")[0]);
    if (!host) return next();
    void (async () => {
      const map = await domains();
      const owner = map[host] ?? map[host.startsWith("www.") ? host.slice(4) : `www.${host}`];
      if (!owner) return next();
      const site = await siteOf(owner);
      if (!site.published || !site.slug) { res.status(404).set("Content-Type", "text/html; charset=utf-8").send(notFoundPage()); return; }
      res.set("Content-Type", "text/html; charset=utf-8");
      res.set("Cache-Control", "public, max-age=60");
      res.send(sitePage(publicView(site), { mode: req.path === "/links" ? "links" : "site", api: `/api/sites/public/${site.slug}`, home: "/", origin: `https://${host}` }));
    })().catch(() => next());
  });

  app.get("/api/sites/public/:slug/slots", wrap(async (req) => {
    const live = await liveSite(String(req.params.slug || ""));
    if (!live) throw new Refused("This site isn't published.", 404);
    const item = live.site.items.find((i) => i.id === String(req.query?.item || "") && i.kind === "book");
    if (!item) throw new Refused("That isn't offered any more.", 404);
    const today = nowIn(live.site.timeZone, now());
    const days = freeSlots(live.site, item.minutes, today, await busyFor(live.owner, live.site, today.date));
    const zoneName = new Intl.DateTimeFormat("en-US", { timeZone: live.site.timeZone, timeZoneName: "long" }).formatToParts(now()).find((p) => p.type === "timeZoneName")?.value || live.site.timeZone;
    return { days, zone: live.site.timeZone, zoneName };
  }));

  const receive = (kind: InboxKind) => wrap(async (req) => {
    const live = await liveSite(String(req.params.slug || ""));
    if (!live) throw new Refused("This site isn't published.", 404);
    if (req.body?.website) return { ok: true, message: "Sent." }; // the hidden field only robots fill in
    const key = `${clientAddress(req)}:${live.owner}`;
    const wait = sends.retryAfter(key);
    if (wait) throw new Refused(`That's a lot at once. Try again in ${waitWords(wait)}.`, 429);
    const { entry, problem } = cleanRequest(live.site, kind, req.body);
    if (!entry) throw new Refused(problem || "That didn't go through.");
    const site = live.site;
    let status: InboxEntry["status"] = "new";
    if (kind === "booking") {
      const today = nowIn(site.timeZone, now());
      const open = freeSlots(site, entry.minutes || site.slotMinutes, today, await busyFor(live.owner, site, today.date));
      if (!open.some((d) => d.date === entry.date && d.times.includes(entry.time!))) throw new Refused("That time was just taken. Pick another.", 409);
      if (!site.approveBookings) status = "confirmed";
    }
    sends.fail(key);
    const e: InboxEntry = { ...entry, id: randomBytes(9).toString("base64url").replace(/[^A-Za-z0-9]/g, "x"), at: now().toISOString(), status };
    if (kind === "booking" && status === "confirmed" && site.calendar !== "none") {
      try { await deps.hubs.addEvent(live.owner, site.calendar, bookingEvent(e)); e.inCalendar = true; }
      catch (err: any) { console.error("[arise-sites] calendar:", err?.message); }
    }
    await saveInbox(live.owner, [e, ...(await inboxOf(live.owner))]);
    const what = kind === "signup" ? "Someone joined your list" : kind === "message" ? "New message" : kind === "order" ? "New order" : status === "confirmed" ? "New booking" : "Booking request";
    const detail = kind === "signup" ? e.email : kind === "booking" ? `${e.itemName} · ${whenText(e.date!, e.time!)}` : kind === "order" ? `${e.qty} × ${e.itemName}` : e.message.slice(0, 100);
    void Promise.resolve(deps.notify?.(live.owner, { title: `${what} from your website`, body: kind === "signup" ? `${e.name ? `${e.name}: ` : ""}${detail}` : `${e.name}: ${detail}`, url: "#/pro?app=sites", tag: `site-${e.id}` })).catch(() => null);
    if (kind === "order" || kind === "booking") void deps.emailOwner?.(live.owner, `${what}: ${e.itemName}`, `<p><b>${esc(e.name)}</b> ${kind === "order" ? `ordered ${e.qty} × ${esc(e.itemName || "")}` : `${status === "confirmed" ? "booked" : "asked to book"} ${esc(e.itemName || "")} for ${esc(whenText(e.date!, e.time!))}`} on ${esc(site.name)}.</p>${e.message ? `<p>${esc(e.message)}</p>` : ""}<p>${[e.email, e.phone].filter(Boolean).map(esc).join(" · ")}</p><p>Open Arise Website Maker in Todo Super App to answer.</p>`).catch(() => null);
    const message = kind === "signup" ? "You're on the list. Thanks for joining!" : kind === "message" ? "Sent. They'll get back to you soon."
      : kind === "order" ? `Order sent to ${site.name}. They'll be in touch to confirm.`
      : status === "confirmed" ? `You're booked for ${whenText(e.date!, e.time!)}.` : `Request sent for ${whenText(e.date!, e.time!)}. ${site.name} will confirm.`;
    return { ok: true, message, status };
  });
  app.post("/api/sites/public/:slug/message", receive("message"));
  app.post("/api/sites/public/:slug/order", receive("order"));
  app.post("/api/sites/public/:slug/booking", receive("booking"));
  app.post("/api/sites/public/:slug/signup", receive("signup"));
}

function whenText(date: string, time: string) {
  const d = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  const [h, m] = time.split(":").map(Number);
  return `${d} at ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function bookingEvent(e: InboxEntry) {
  const end = e.time && e.minutes ? fromMin(Math.min(24 * 60 - 1, toMin(e.time) + e.minutes)) : "";
  return { title: `${e.itemName}: ${e.name}`.slice(0, 120), date: e.date || "", time: e.time || "", endTime: end,
    notes: [e.phone, e.email, e.message].filter(Boolean).join("\n").slice(0, 800) + "\nBooked on your website (Arise Website Maker)." };
}

// ── LifeHub and WorkHub ──────────────────────────────────────────────────────────────────────────────────────────
// Each change reads the newest copy, changes it and saves it only if nobody saved in between (then tries again), the
// same rule the hubs follow (server/ariseNotesHubs.ts), so nothing anyone typed is overwritten.
const MAX_LIFE_BYTES = 5_000_000;

export async function changeLife(life: LifeStore, userId: number, change: (ws: any) => void) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await life.get(userId);
    let ws: any = row?.workspace && typeof row.workspace === "object" ? structuredClone(row.workspace) : { version: 2, lists: [], tasks: [], family: emptyFamily() };
    if (ws.version !== 2 || !ws.family || typeof ws.family !== "object") ws = { ...ws, version: 2, family: cleanFamily(ws.family) };
    change(ws);
    if (Buffer.byteLength(JSON.stringify(ws), "utf8") > MAX_LIFE_BYTES) throw new Error("Your LifeHub is out of space.");
    if (await life.save(userId, ws, row ? row.updatedAt : null)) return;
  }
  throw new Error("Your LifeHub was busy saving on another device. Try again in a moment.");
}

export function hubsFor(life: LifeStore, work: WorkStore): SitesHubs {
  return {
    async busy(userId, calendar, from, days) {
      const out: Busy[] = [];
      if (calendar === "life") {
        const ws = (await life.get(userId))?.workspace;
        const events: any[] = Array.isArray(ws?.family?.events) ? ws.family.events : [];
        for (let d = 0; d < days; d++) {
          const date = addDays(from, d);
          for (const e of events) if (e && hm(String(e.time || "")) && occursOn(e, date)) out.push({ date, start: e.time, end: hm(String(e.endTime || "")) ? e.endTime : "" });
        }
      } else {
        const ws = normalizeWorkspace((await work.get(userId))?.workspace ?? {});
        const last = addDays(from, days);
        for (const e of ws.events) if (day(e.date) && e.date >= from && e.date <= last && hm(e.start)) out.push({ date: e.date, start: e.start, end: hm(e.end) ? e.end : "" });
      }
      return out;
    },
    async addEvent(userId, calendar, e) {
      if (calendar === "life") {
        await changeLife(life, userId, (ws) => {
          const cals = Array.isArray(ws.family.calendars) ? ws.family.calendars : [];
          const cal = cals.find((c: any) => !c.url) ?? { id: "family" };
          const events = Array.isArray(ws.family.events) ? ws.family.events : [];
          events.push({ id: randomUUID(), title: e.title, date: e.date, time: e.time, endTime: e.endTime, calendarId: cal.id, memberIds: [], location: "", notes: e.notes, repeat: "none" });
          ws.family = cleanFamily({ ...ws.family, events });
        });
        return;
      }
      const items = { ...emptyHubImport(), events: [{ title: e.title, date: e.date, start: e.time, end: e.endTime, location: "", notes: e.notes.replace(/\n/g, " · ") }] };
      const clean = cleanHubImport(items as any, new Date().toISOString().slice(0, 10));
      for (let attempt = 0; attempt < 4; attempt++) {
        const row = await work.get(userId);
        const r = mergeHubImport(normalizeWorkspace(row?.workspace ? structuredClone(row.workspace) : {}), clean, randomUUID, null);
        if ((await work.save(userId, r.workspace as any, row ? row.updatedAt : null)) !== null) return;
      }
      throw new Error("Your WorkHub was busy saving on another device. Try again in a moment.");
    },
    async addIncome(userId, e) {
      await changeLife(life, userId, (ws) => {
        const money = ws.family.money && typeof ws.family.money === "object" ? ws.family.money : {};
        const log = Array.isArray(money.incomeLog) ? money.incomeLog : [];
        ws.family = cleanFamily({ ...ws.family, money: { ...money, incomeLog: [...log, { id: randomUUID(), sourceId: "", date: e.date, amount: e.amount, kind: "other", note: e.note.slice(0, 120) }] } });
      });
    },
  };
}
