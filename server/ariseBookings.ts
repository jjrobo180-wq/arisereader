// Arise Bookings (shared/ariseBookings.ts): the owner's booking page at /b/<name>. Guests pick a free time with no
// account; the booking goes on the owner's LifeHub or WorkHub calendar, the owner gets a notification and an email, and
// the guest gets an email with the details, a calendar file and a private link to cancel.
//
//   GET    /api/bookings/me                         { config, bookings, siteUrl }   (signed in)
//   PUT    /api/bookings/me                         { config }                      saves; claims the link
//   GET    /api/bookings/handle?h=<name>            { free }
//   POST   /api/bookings/me/:id/cancel              { reason }                      the owner cancels; the guest is told
//   DELETE /api/bookings/me/:id                     removes a past or cancelled booking from the list
//   GET    /b/:handle                               the address people open; sends them on to the page
//   GET    /api/book/:handle                        { name, about, timeZone, paused, types }
//   GET    /api/book/:handle/times?type=<id>        { slots: [{ date, time, at }] }
//   POST   /api/book/:handle                        { type, at, name, email, phone, notes, answers, guestZone } → { booking }
//   GET    /api/book/manage/:token                  { booking, owner }
//   POST   /api/book/manage/:token/cancel           { reason }
//   GET    /api/book/ics/:token                     the booking as a calendar file
//
// Kept as small JSON files in a private Supabase Storage bucket ("arise-bookings"):
//   cfg/<userId>.json   the page      list/<userId>.json   its bookings
//   handle/<name>.json  { owner }     tok/<token>.json     { owner, id }
//   due.json            bookings still to be reminded about (a day before for the guest, an hour before for the owner)
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler } from "express";
import { clientAddress, createAttemptLimiter, waitWords } from "./attemptLimiter";
import {
  BOOK_LIMITS, LOCATION_LABEL, TOKEN, bookingIcs, dueReminders, type DueReminder, cleanConfig, cleanGuest, configProblem, freeTimes, fromMin, googleCalendarLink, publicType, slugOk, toMin, whenIn, zoneName,
  type Booking, type BookingConfig,
} from "../shared/ariseBookings";
import type { Busy } from "../shared/ariseSites";
import { normalizeWorkspace } from "../shared/teacherHub";
import { changeLife, hubsFor as sitesHubsFor } from "./ariseSites";
import type { LifeStore, WorkStore } from "./ariseNotesHubs";

export interface BookingsStore {
  getJson<T>(path: string): Promise<T | null>;
  putJson(path: string, value: unknown): Promise<void>;
  remove(paths: string[]): Promise<void>;
}

/** The owner's calendars: what's busy, and where bookings go (and leave from, when cancelled). */
export type BookingHubs = {
  busy(userId: number, calendar: "life" | "work", from: string, days: number): Promise<Busy[]>;
  addEvent(userId: number, calendar: "life" | "work", e: { title: string; date: string; time: string; endTime: string; notes: string }): Promise<void>;
  removeEvent(userId: number, calendar: "life" | "work", marker: string): Promise<void>;
};

export type BookingsDeps = {
  store: BookingsStore;
  hubs: BookingHubs;
  siteUrl: string;
  sendEmail?: (to: string, subject: string, html: string, options?: { replyTo?: string; fromName?: string }) => Promise<unknown>;
  ownerEmail?: (userId: number) => Promise<string>;
  notify?: (userId: number, message: { title: string; body: string; url?: string; tag?: string }) => Promise<unknown> | unknown;
  now?: () => number;
  /** How often to look for reminders to send (ms). Left out, nothing is scheduled (tests call runReminders). */
  remindEveryMs?: number;
};

const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
/** A booking's calendar event carries this, so a cancel can find it. */
export const bookingMarker = (id: string) => `Booking ref ${id}`;

export function registerAriseBookingsRoutes(app: Express, authMiddleware: RequestHandler, deps: BookingsDeps) {
  const now = deps.now ?? Date.now;
  const S = deps.store;
  const uid = (req: any) => Number(req.user?.id);
  const lookups = createAttemptLimiter({ max: 600, windowMs: 3600_000, now });
  const books = createAttemptLimiter({ max: 12, windowMs: 3600_000, now });
  const perPage = createAttemptLimiter({ max: 80, windowMs: 86_400_000, now });
  const badTokens = createAttemptLimiter({ max: 30, windowMs: 3600_000, now });
  const cfgOf = async (u: number) => { const c = await S.getJson<BookingConfig>(`cfg/${u}.json`); return c ? cleanConfig(c) : null; };
  const listOf = async (u: number) => (await S.getJson<Booking[]>(`list/${u}.json`)) ?? [];
  const saveList = (u: number, list: Booking[]) => S.putJson(`list/${u}.json`, list.slice(-BOOK_LIMITS.bookings));
  const manageUrl = (b: Booking) => `${deps.siteUrl}/b/manage/${b.token}`;
  const fail = (res: any, what: string, e: any) => { console.error(`[bookings] ${what} failed:`, e?.message); res.status(500).json({ message: "That didn't work. Please try again." }); };

  // ─── The owner ───
  app.get("/api/bookings/me", authMiddleware, async (req: any, res) => {
    res.set("Cache-Control", "no-store");
    try { const u = uid(req); res.json({ config: await cfgOf(u), bookings: await listOf(u), siteUrl: deps.siteUrl }); } catch (e) { fail(res, "load", e); }
  });

  app.get("/api/bookings/handle", authMiddleware, async (req: any, res) => {
    const h = String(req.query?.h ?? "").toLowerCase();
    if (!slugOk(h)) return res.json({ free: false });
    const owner = (await S.getJson<{ owner: number }>(`handle/${h}.json`).catch(() => null))?.owner;
    res.json({ free: !owner || owner === uid(req) });
  });

  app.put("/api/bookings/me", authMiddleware, async (req: any, res) => {
    const u = uid(req);
    const next = cleanConfig(req.body?.config);
    if (!slugOk(next.handle)) return res.status(400).json({ message: "Pick your link: 3 to 40 letters, numbers and dashes." });
    try {
      const owner = (await S.getJson<{ owner: number }>(`handle/${next.handle}.json`))?.owner;
      if (owner && owner !== u) return res.status(409).json({ message: `arisetodo.com/b/${next.handle} is taken. Try another.` });
      const before = await cfgOf(u);
      if (!owner) await S.putJson(`handle/${next.handle}.json`, { owner: u });
      if (before?.handle && before.handle !== next.handle) await S.remove([`handle/${before.handle}.json`]).catch(() => null);
      await S.putJson(`cfg/${u}.json`, next);
      res.json({ config: next, problem: configProblem(next) });
    } catch (e) { fail(res, "save", e); }
  });

  // ─── Reminders ───
  // A small list of upcoming bookings, so the job reads one file instead of every owner's bookings.
  let dueChain: Promise<unknown> = Promise.resolve();
  const changeDue = (fn: (list: DueReminder[]) => DueReminder[]) => {
    const run = dueChain.then(async () => { const list = (await S.getJson<DueReminder[]>("due.json").catch(() => null)) ?? []; await S.putJson("due.json", fn(Array.isArray(list) ? list : []).slice(-5000)); });
    dueChain = run.catch((e) => console.error("[bookings] reminder list failed:", e?.message));
    return dueChain;
  };

  const tellGuest = async (b: Booking, owner: BookingConfig, subject: string, intro: string, ownerAddress = "") => {
    if (!deps.sendEmail || !b.email) return;
    const when = `${whenIn(b.at, b.guestZone)} (${zoneName(b.guestZone, b.at)})`;
    const where = b.location.detail || LOCATION_LABEL[b.location.kind];
    const html = `<p>${intro}</p><table style="border-collapse:collapse;margin:12px 0"><tr><td style="padding:4px 12px 4px 0;color:#6b7085">What</td><td style="padding:4px 0"><b>${esc(b.typeName)}</b> with ${esc(owner.name)} (${b.minutes} min)</td></tr>`
      + `<tr><td style="padding:4px 12px 4px 0;color:#6b7085">When</td><td style="padding:4px 0">${esc(when)}</td></tr><tr><td style="padding:4px 12px 4px 0;color:#6b7085">Where</td><td style="padding:4px 0">${esc(where)}</td></tr></table>`
      + (b.status === "confirmed" ? `<p><a href="${deps.siteUrl}/api/book/ics/${b.token}">Add to my calendar</a> · <a href="${esc(googleCalendarLink(b, owner.name))}">Add to Google Calendar</a></p><p>Need to cancel? <a href="${manageUrl(b)}">Cancel this booking</a>.</p>` : "");
    await deps.sendEmail(b.email, subject, html, { fromName: owner.name, ...(ownerAddress ? { replyTo: ownerAddress } : {}) }).catch((e: any) => console.error("[bookings] guest email failed:", e?.message));
  };

  const cancel = async (owner: number, id: string, by: "owner" | "guest", reason: string): Promise<Booking | null> => {
    const list = await listOf(owner);
    const b = list.find((x) => x.id === id);
    if (!b || b.status === "cancelled") return b ?? null;
    b.status = "cancelled"; b.cancelledAt = new Date(now()).toISOString(); b.cancelledBy = by; b.cancelReason = reason.slice(0, 500);
    await saveList(owner, list);
    void changeDue((due) => due.filter((d) => !(d.owner === owner && d.id === id)));
    const cfg = await cfgOf(owner);
    if (b.inCalendar && cfg) await deps.hubs.removeEvent(owner, cfg.calendar, bookingMarker(b.id)).catch((e) => console.error("[bookings] calendar remove failed:", e?.message));
    return b;
  };

  app.post("/api/bookings/me/:id/cancel", authMiddleware, async (req: any, res) => {
    try {
      const u = uid(req), reason = String(req.body?.reason ?? "").trim();
      const b = await cancel(u, String(req.params.id), "owner", reason);
      if (!b) return res.status(404).json({ message: "That booking is gone." });
      const cfg = await cfgOf(u);
      if (cfg) void tellGuest(b, cfg, `Cancelled: ${b.typeName} with ${cfg.name}`, `${esc(cfg.name)} cancelled your booking.${reason ? ` They said: “${esc(reason)}”` : ""}${cfg.handle ? ` You can <a href="${deps.siteUrl}/b/${cfg.handle}">pick another time</a>.` : ""}`);
      res.json({ booking: b });
    } catch (e) { fail(res, "cancel", e); }
  });

  app.delete("/api/bookings/me/:id", authMiddleware, async (req: any, res) => {
    try {
      const u = uid(req); const list = await listOf(u);
      const b = list.find((x) => x.id === req.params.id);
      if (b && b.status === "confirmed" && b.at > now()) return res.status(409).json({ message: "Cancel it first, so your guest is told." });
      await saveList(u, list.filter((x) => x.id !== req.params.id));
      if (b) await S.remove([`tok/${b.token}.json`]).catch(() => null);
      res.json({ ok: true });
    } catch (e) { fail(res, "delete", e); }
  });

  // ─── The public page ───
  app.get(["/b/:handle", "/b/manage/:token"], (req, res) => {
    const token = String(req.params.token ?? ""), handle = String(req.params.handle ?? "").toLowerCase();
    const to = token ? (TOKEN.test(token) ? `/#/book/manage/${token}` : "/") : slugOk(handle) ? `/#/book/${handle}` : "/";
    res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...(token ? { "X-Robots-Tag": "noindex, nofollow" } : {}) });
    res.type("html").send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Book a time</title></head><body><script>location.replace(${JSON.stringify(to)});</script><noscript><a href="${to}">Open the booking page</a></noscript></body></html>`);
  });

  /** The page behind a name, or null (and an answer sent). */
  const page = async (req: any, res: any): Promise<{ owner: number; cfg: BookingConfig } | null> => {
    const who = clientAddress(req);
    if (lookups.retryAfter(who)) { res.status(429).json({ message: "Too many tries. Please wait a little." }); return null; }
    lookups.fail(who);
    const h = String(req.params.handle ?? "").toLowerCase();
    const owner = slugOk(h) ? (await S.getJson<{ owner: number }>(`handle/${h}.json`).catch(() => null))?.owner : 0;
    const cfg = owner ? await cfgOf(owner).catch(() => null) : null;
    if (!owner || !cfg || cfg.handle !== h) { res.status(404).json({ message: "There's no booking page at this link." }); return null; }
    return { owner, cfg };
  };

  app.get("/api/book/:handle", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const p = await page(req, res); if (!p) return;
    const { cfg } = p;
    res.json({ name: cfg.name, about: cfg.about, timeZone: cfg.timeZone, paused: cfg.paused || !!configProblem(cfg), types: cfg.paused ? [] : cfg.types.filter((t) => t.active).map(publicType) });
  });

  const slotsFor = async (owner: number, cfg: BookingConfig, typeId: string) => {
    const t = cfg.types.find((x) => x.id === typeId && x.active);
    if (!t) return null;
    const today = new Date(now()).toISOString().slice(0, 10);
    const busy = await deps.hubs.busy(owner, cfg.calendar, today, t.daysAhead + 2).catch(() => [] as Busy[]);
    return { t, slots: freeTimes(cfg, t, now(), busy, await listOf(owner)) };
  };

  app.get("/api/book/:handle/times", async (req, res) => {
    res.set("Cache-Control", "no-store");
    const p = await page(req, res); if (!p) return;
    if (p.cfg.paused || configProblem(p.cfg)) return res.json({ slots: [] });
    try {
      const r = await slotsFor(p.owner, p.cfg, String(req.query?.type ?? ""));
      if (!r) return res.status(404).json({ message: "That meeting type isn't offered any more." });
      res.json({ slots: r.slots });
    } catch (e) { fail(res, "times", e); }
  });

  app.post("/api/book/:handle", async (req, res) => {
    const p = await page(req, res); if (!p) return;
    const who = clientAddress(req);
    if (books.retryAfter(who) || perPage.retryAfter(String(p.owner))) return res.status(429).json({ message: `Too many bookings from here. Try again in ${waitWords(Math.max(books.retryAfter(who), perPage.retryAfter(String(p.owner))))}.` });
    if (p.cfg.paused || configProblem(p.cfg)) return res.status(409).json({ message: "This page isn't taking bookings right now." });
    try {
      const r = await slotsFor(p.owner, p.cfg, String(req.body?.type ?? ""));
      if (!r) return res.status(404).json({ message: "That meeting type isn't offered any more." });
      const at = Number(req.body?.at);
      const slot = r.slots.find((s) => s.at === at);
      if (!slot) return res.status(409).json({ message: "Someone just took that time. Please pick another." });
      const guest = cleanGuest(r.t, req.body);
      if ("error" in guest) return res.status(400).json({ message: guest.error });
      books.fail(who); perPage.fail(String(p.owner));
      const b: Booking = {
        id: `b${now().toString(36)}${randomBytes(3).toString("hex")}`, token: randomBytes(16).toString("hex"), typeId: r.t.id, typeName: r.t.name, minutes: r.t.minutes,
        date: slot.date, start: slot.time, end: fromMin(Math.min(24 * 60 - 1, toMin(slot.time) + r.t.minutes)), at: slot.at, ...guest,
        location: { ...r.t.location }, status: "confirmed", createdAt: new Date(now()).toISOString(), inCalendar: false,
      };
      // Read again just before writing, so two people booking at once can't both take the same time.
      const list = await listOf(p.owner);
      if (list.some((x) => x.status === "confirmed" && x.date === b.date && toMin(x.start) < toMin(b.end) && toMin(b.start) < toMin(x.end))) return res.status(409).json({ message: "Someone just took that time. Please pick another." });
      await saveList(p.owner, [...list, b]);
      await S.putJson(`tok/${b.token}.json`, { owner: p.owner, id: b.id });
      void changeDue((due) => [...due, { owner: p.owner, id: b.id, at: b.at, made: now() }]);
      try {
        const answers = r.t.questions.filter((q) => b.answers[q.id]).map((q) => `${q.label}: ${b.answers[q.id]}`);
        await deps.hubs.addEvent(p.owner, p.cfg.calendar, { title: `${b.typeName}: ${b.name}`, date: b.date, time: b.start, endTime: b.end, notes: [bookingMarker(b.id), b.email, b.phone, LOCATION_LABEL[b.location.kind] + (b.location.detail ? `: ${b.location.detail}` : ""), b.notes, ...answers].filter(Boolean).join("\n") });
        const fresh = await listOf(p.owner); const mine = fresh.find((x) => x.id === b.id);
        if (mine) { mine.inCalendar = true; await saveList(p.owner, fresh); b.inCalendar = true; }
      } catch (e: any) { console.error("[bookings] calendar add failed:", e?.message); }
      const ownerWhen = `${whenIn(b.at, p.cfg.timeZone)} (${zoneName(p.cfg.timeZone, b.at)})`;
      void Promise.resolve(deps.notify?.(p.owner, { title: `New booking: ${b.typeName}`, body: `${b.name}, ${ownerWhen}`, url: "#/pro?app=bookings", tag: `booking-${b.id}` })).catch(() => null);
      const ownerAddress = await deps.ownerEmail?.(p.owner).catch(() => "") ?? "";
      if (ownerAddress && deps.sendEmail) void deps.sendEmail(ownerAddress, `New booking: ${b.typeName} with ${b.name}`, `<p><b>${esc(b.name)}</b> booked <b>${esc(b.typeName)}</b> for ${esc(ownerWhen)}.</p><p>${[b.email, b.phone].filter(Boolean).map(esc).join(" · ")}</p>${b.notes ? `<p>${esc(b.notes)}</p>` : ""}${r.t.questions.filter((q) => b.answers[q.id]).map((q) => `<p><b>${esc(q.label)}</b><br>${esc(b.answers[q.id])}</p>`).join("")}<p>It's on your ${p.cfg.calendar === "work" ? "WorkHub" : "LifeHub"} calendar. Open Arise Bookings to see it or cancel.</p>`, { replyTo: b.email }).catch(() => null);
      void tellGuest(b, p.cfg, `Booked: ${b.typeName} with ${p.cfg.name}`, `You're booked with ${esc(p.cfg.name)}.${p.cfg.confirmMessage ? ` ${esc(p.cfg.confirmMessage)}` : ""}`, ownerAddress);
      res.json({ booking: { id: b.id, token: b.token, typeName: b.typeName, minutes: b.minutes, at: b.at, location: b.location, name: b.name, email: b.email }, message: p.cfg.confirmMessage });
    } catch (e) { fail(res, "book", e); }
  });

  /** Sends the reminders that are due. Runs every few minutes (remindEveryMs); safe to run twice. */
  const runReminders = async () => {
    let todo: ReturnType<typeof dueReminders> = { guest: [], host: [], keep: [] };
    await changeDue((list) => { todo = dueReminders(list, now()); return todo.keep; });
    const sentGuest = new Set<string>(), sentHost = new Set<string>();
    const owners = new Set([...todo.guest, ...todo.host].map((d) => d.owner));
    for (const owner of owners) {
      try {
        const cfg = await cfgOf(owner);
        const list = await listOf(owner);
        let changed = false;
        for (const d of [...todo.guest, ...todo.host].filter((x) => x.owner === owner)) {
          const b = list.find((x) => x.id === d.id);
          const key = `${owner}:${d.id}`;
          if (!b || b.status !== "confirmed" || !cfg || cfg.reminders === false) { sentGuest.add(key); sentHost.add(key); continue; }
          if (todo.guest.includes(d) && !b.remindedGuest) {
            b.remindedGuest = true; changed = true; sentGuest.add(key);
            const ownerAddress = await deps.ownerEmail?.(owner).catch(() => "") ?? "";
            await tellGuest(b, cfg, `Reminder: ${b.typeName} with ${cfg.name}`, `A reminder: you're booked with ${esc(cfg.name)} soon.`, ownerAddress);
          } else if (todo.guest.includes(d)) sentGuest.add(key);
          if (todo.host.includes(d) && !b.remindedOwner) {
            b.remindedOwner = true; changed = true; sentHost.add(key);
            const mins = Math.max(1, Math.round((b.at - now()) / 60_000));
            await Promise.resolve(deps.notify?.(owner, { title: `In ${mins} min: ${b.typeName}`, body: `With ${b.name}${b.location.detail ? ` · ${b.location.detail}` : ""}`, url: "#/pro?app=bookings", tag: `booking-${b.id}` })).catch(() => null);
          } else if (todo.host.includes(d)) sentHost.add(key);
        }
        if (changed) await saveList(owner, list);
      } catch (e: any) { console.error("[bookings] reminders failed:", e?.message); }
    }
    if (sentGuest.size || sentHost.size) await changeDue((list) => list.map((d) => {
      const key = `${d.owner}:${d.id}`;
      return { ...d, ...(sentGuest.has(key) ? { guest: true } : {}), ...(sentHost.has(key) ? { host: true } : {}) };
    }).filter((d) => !(d.guest && d.host)));
    return { guests: sentGuest.size, owners: sentHost.size };
  };
  if (deps.remindEveryMs && deps.remindEveryMs > 0) {
    const timer = setInterval(() => { void runReminders().catch(() => null); }, deps.remindEveryMs);
    (timer as any).unref?.();
  }

  // ─── A guest's own booking, from the private link in their email ───
  const byToken = async (req: any, res: any) => {
    const who = clientAddress(req), token = String(req.params.token ?? "");
    if (badTokens.retryAfter(who)) { res.status(429).json({ message: "Too many tries. Please wait a while." }); return null; }
    const ref = TOKEN.test(token) ? await S.getJson<{ owner: number; id: string }>(`tok/${token}.json`).catch(() => null) : null;
    const list = ref ? await listOf(ref.owner) : [];
    const b = list.find((x) => x.id === ref?.id && x.token === token);
    const cfg = ref ? await cfgOf(ref.owner) : null;
    if (!ref || !b || !cfg) { badTokens.fail(who); res.status(404).json({ message: "This link isn't working. It may have been removed." }); return null; }
    return { owner: ref.owner, b, cfg };
  };

  app.get("/api/book/manage/:token", async (req, res) => {
    res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
    const r = await byToken(req, res); if (!r) return;
    const { b, cfg } = r;
    res.json({ booking: { typeName: b.typeName, minutes: b.minutes, at: b.at, location: b.location, name: b.name, status: b.status, cancelledBy: b.cancelledBy, guestZone: b.guestZone }, owner: { name: cfg.name, handle: cfg.handle, timeZone: cfg.timeZone } });
  });

  app.post("/api/book/manage/:token/cancel", async (req, res) => {
    const r = await byToken(req, res); if (!r) return;
    if (r.b.status === "cancelled") return res.json({ ok: true });
    if (r.b.at < now()) return res.status(409).json({ message: "This booking has already happened." });
    try {
      const reason = String(req.body?.reason ?? "").trim();
      const b = await cancel(r.owner, r.b.id, "guest", reason);
      if (b) {
        const ownerWhen = `${whenIn(b.at, r.cfg.timeZone)} (${zoneName(r.cfg.timeZone, b.at)})`;
        void Promise.resolve(deps.notify?.(r.owner, { title: `Cancelled: ${b.typeName}`, body: `${b.name} cancelled ${ownerWhen}.${reason ? ` “${reason.slice(0, 120)}”` : ""}`, url: "#/pro?app=bookings", tag: `booking-${b.id}` })).catch(() => null);
        const ownerAddress = await deps.ownerEmail?.(r.owner).catch(() => "") ?? "";
        if (ownerAddress && deps.sendEmail) void deps.sendEmail(ownerAddress, `Cancelled: ${b.typeName} with ${b.name}`, `<p><b>${esc(b.name)}</b> cancelled <b>${esc(b.typeName)}</b> on ${esc(ownerWhen)}.</p>${reason ? `<p>“${esc(reason)}”</p>` : ""}<p>It's off your calendar, and the time is open again.</p>`).catch(() => null);
        void tellGuest(b, r.cfg, `Cancelled: ${b.typeName} with ${r.cfg.name}`, `Your booking is cancelled.${r.cfg.handle ? ` You can <a href="${deps.siteUrl}/b/${r.cfg.handle}">pick another time</a> whenever you like.` : ""}`);
      }
      res.json({ ok: true });
    } catch (e) { fail(res, "guest cancel", e); }
  });

  app.get("/api/book/ics/:token", async (req, res) => {
    const r = await byToken(req, res); if (!r) return;
    res.set({ "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="booking.ics"`, "Cache-Control": "no-store" });
    res.send(bookingIcs(r.b, r.cfg.name, manageUrl(r.b)));
  });
  return { runReminders };
}

/** The owner's calendars for bookings: Arise Sites' (busy times and adding), plus taking a cancelled booking off. */
export function bookingHubsFor(life: LifeStore, work: WorkStore): BookingHubs {
  const base = sitesHubsFor(life, work);
  return {
    busy: base.busy,
    addEvent: base.addEvent,
    async removeEvent(userId, calendar, marker) {
      const has = (e: any) => typeof e?.notes === "string" && e.notes.includes(marker);
      if (calendar === "life") {
        await changeLife(life, userId, (ws) => { if (Array.isArray(ws.family?.events)) ws.family.events = ws.family.events.filter((e: any) => !has(e)); });
        return;
      }
      for (let attempt = 0; attempt < 4; attempt++) {
        const row = await work.get(userId);
        if (!row) return;
        const ws = normalizeWorkspace(structuredClone(row.workspace));
        if (!ws.events.some(has)) return;
        ws.events = ws.events.filter((e: any) => !has(e));
        if ((await work.save(userId, ws as any, row.updatedAt)) !== null) return;
      }
      throw new Error("Your WorkHub was busy saving on another device.");
    },
  };
}
