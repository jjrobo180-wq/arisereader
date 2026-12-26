// Arise Website Maker (Dec 11, 2026): the shared rules, the public page, and the server's routes end to end on a real
// Express server with a memory store and stand-in hubs (calendar and Money).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { request } from "node:http";
import express from "express";
import {
  cleanDomain, cleanRequest, cleanSite, emptySite, freeSlots, nowIn, payOptions, publicView, readyToPublish, sitePage, slugOk, slugify, SITE_TEMPLATES,
  type Busy, type SiteConfig,
} from "../shared/ariseSites";
import { memorySitesStore, registerAriseSitesRoutes, type SitesHubs } from "../server/ariseSites";
import { officeAppPlugin, pluginTier } from "../shared/pluginStore";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const salon = (extra: Partial<SiteConfig> = {}): SiteConfig => cleanSite({
  ...emptySite(), name: "Maya's Hair", slug: "mayas-hair", template: "salon", timeZone: "America/Denver", calendar: "life",
  hours: [1, 2, 3, 4, 5].map((day) => ({ day, start: "09:00", end: "12:00" })), slotMinutes: 30, noticeHours: 2, daysAhead: 14,
  items: [{ id: "cut", kind: "book", name: "Haircut", price: 40, minutes: 60 }, { id: "cake", kind: "order", name: "Gift card", price: 25 }],
  links: [{ id: "ig", label: "Instagram", url: "https://instagram.com/maya" }, { id: "bad", label: "Bad", url: "javascript:alert(1)" }],
  pay: { venmo: "@maya-hair", cashapp: "$mayahair", paypal: "", link: "http://insecure.example.com", inPerson: true },
  ...extra,
});

test("a site is cleaned: bad links, scripts and other people's pictures never get in", () => {
  const s = salon({ logo: "https://evil.example.com/x.png" as any, gallery: ["/api/sites/img/abcdef0123456789abcdef01.jpg", "/api/sites/img/../../etc/passwd"] as any, accent: "red" as any });
  assert.deepEqual(s.links.map((l) => l.id), ["ig"]);
  assert.equal(s.logo, "");
  assert.deepEqual(s.gallery, ["/api/sites/img/abcdef0123456789abcdef01.jpg"]);
  assert.equal(s.accent, SITE_TEMPLATES.find((t) => t.id === "salon")!.accent, "a bad colour falls back to the template's");
  assert.equal(s.pay.venmo, "maya-hair");
  assert.equal(s.pay.cashapp, "mayahair");
  assert.equal(s.pay.link, "", "a payment link has to be https");
  assert.equal(cleanSite({ ...s, timeZone: "Mars/Olympus" }).timeZone, "America/Denver");
  assert.equal(cleanSite(null).name, "");
});

test("addresses and domains: plain words become an address, Arise's own names are kept back", () => {
  assert.equal(slugify("Maya's Hair & Nails!"), "maya-s-hair-and-nails");
  assert.equal(slugify("Café Olé"), "cafe-ole");
  assert.ok(slugOk("mayas-hair"));
  for (const bad of ["ab", "admin", "-x-", "a--b", "x".repeat(41)]) assert.equal(slugOk(bad), false, bad);
  assert.equal(cleanDomain("https://WWW.MyBakery.com/menu"), "www.mybakery.com");
  for (const bad of ["arisetodo.com", "maya.arisetodo.com", "x.onrender.com", "localhost", "not a domain"]) assert.equal(cleanDomain(bad), "", bad);
});

test("ready to publish says what's missing in plain words", () => {
  assert.deepEqual(readyToPublish(salon()), []);
  const p = readyToPublish(cleanSite({ items: [{ id: "a", kind: "book", name: "Lesson" }], hours: [] }));
  assert.ok(p.some((x) => /name/.test(x)) && p.some((x) => /address/.test(x)) && p.some((x) => /hours/.test(x)));
});

test("pay buttons fill in the amount for Venmo, Cash App and PayPal", () => {
  const ways = payOptions({ venmo: "maya", cashapp: "maya", paypal: "maya", link: "https://buy.stripe.com/x", inPerson: false }, 40, "Haircut");
  assert.deepEqual(ways.map((w) => w.id), ["venmo", "cashapp", "paypal", "link"]);
  assert.match(ways[0].url, /^https:\/\/venmo\.com\/u\/maya\?txn=pay&amount=40\.00&note=Haircut$/);
  assert.equal(ways[1].url, "https://cash.app/$maya/40.00");
  assert.equal(ways[2].url, "https://paypal.me/maya/40.00USD");
});

test("free times: inside the hours, after the notice, never over the calendar or another booking", () => {
  const s = salon();
  // Monday Dec 14, 2026 at 8:30 in Denver: 2 hours' notice means 10:30 is the first time that day.
  const now = { date: "2026-12-14", minute: 8 * 60 + 30 };
  const busy: Busy[] = [{ date: "2026-12-15", start: "10:00", end: "10:30" }, { date: "2026-12-16", start: "", end: "" }];
  const days = freeSlots(s, 60, now, busy, 3);
  assert.deepEqual(days[0], { date: "2026-12-14", times: ["10:30", "11:00"] });
  assert.deepEqual(days[1], { date: "2026-12-15", times: ["09:00", "10:30", "11:00"] }, "a one-hour cut can't overlap 10:00 to 10:30");
  assert.deepEqual(days[2].times, ["09:00", "09:30", "10:00", "10:30", "11:00"], "an all-day event doesn't close times");
  assert.equal(freeSlots(s, 60, { date: "2026-12-19", minute: 0 }, [], 2).length, 0, "closed at the weekend");
  assert.deepEqual(nowIn("America/Denver", new Date("2026-12-14T15:30:00Z")), { date: "2026-12-14", minute: 8 * 60 + 30 });
});

test("what visitors send is checked against the site", () => {
  const s = salon();
  assert.match(cleanRequest(s, "message", { name: "Al", message: "hi" }).problem!, /email or phone/);
  assert.match(cleanRequest(s, "message", { name: "Al", email: "nope", message: "hi" }).problem!, /email/);
  assert.match(cleanRequest(s, "order", { name: "Al", email: "a@x.com", itemId: "cut" }).problem!, /isn't offered/, "you can't order what's booked");
  const order = cleanRequest(s, "order", { name: "Al", email: "a@x.com", itemId: "cake", qty: 3 }).entry!;
  assert.equal(order.total, 75);
  assert.equal(cleanRequest(s, "order", { name: "Al", email: "a@x.com", itemId: "cake", qty: 500 }).entry!.qty, 99);
  assert.match(cleanRequest(s, "booking", { name: "Al", phone: "303 555 0100", itemId: "cut", date: "soon" }).problem!, /day and time/);
  assert.match(cleanRequest({ ...s, contactForm: false }, "message", { name: "Al", email: "a@x.com", message: "hi" }).problem!, /doesn't take messages/);
});

test("the public page escapes what the owner typed, keeps private settings out and has light and dark", () => {
  const s = salon({ name: `Maya <script>alert("x")</script>`, about: "Line one\n\n<img src=x onerror=alert(1)>", domain: "www.mayas.com", approveBookings: true });
  const view = publicView(s) as any;
  assert.equal(view.domain, undefined); assert.equal(view.calendar, undefined); assert.equal(view.approveBookings, undefined); assert.equal(view.published, undefined);
  const html = sitePage(view, { mode: "site", api: "/api/sites/public/mayas-hair", home: "/s/mayas-hair", origin: "https://arisetodo.com" });
  assert.ok(html.startsWith("<!doctype html>") || html.startsWith("<!DOCTYPE html>"));
  assert.ok(!html.includes("<script>alert"), "the name is escaped");
  assert.ok(!html.includes("<img src=x"), "the about text is escaped");
  assert.ok(!html.includes("javascript:"), "bad links never reach the page");
  assert.match(html, /prefers-color-scheme:\s?dark/);
  assert.match(html, /Haircut/); assert.match(html, /Gift card/); assert.match(html, /instagram\.com\/maya/);
  const links = sitePage(view, { mode: "links", api: "/api/sites/public/mayas-hair", home: "/s/mayas-hair" });
  assert.match(links, /instagram\.com\/maya/);
  const dark = sitePage(publicView(salon({ scheme: "dark" })), { mode: "site", api: "", home: "#" });
  assert.match(dark, /color-scheme:\s*dark/);
  const preview = sitePage(publicView(salon({ logo: "/api/sites/img/abcdef0123456789abcdef01.jpg" })), { mode: "site", api: "", home: "#", preview: true, assets: "https://arisetodo.com" });
  assert.match(preview, /src="https:\/\/arisetodo\.com\/api\/sites\/img\/abcdef0123456789abcdef01\.jpg"/, "the iPhone app's preview loads pictures from the server");
});

// ─── The server, end to end ───

async function server(now = () => new Date("2026-12-14T15:30:00Z")) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  const auth = (req: any, res: any, next: () => void) => { const id = Number(req.headers["x-user"]); if (!id) return res.status(401).json({ message: "Sign in" }); req.user = { id }; next(); };
  const events: { user: number; calendar: string; e: any }[] = [];
  const income: { user: number; e: any }[] = [];
  const told: { user: number; title: string; body: string }[] = [];
  const emails: { user: number; subject: string }[] = [];
  const calendarBusy: Busy[] = [{ date: "2026-12-15", start: "09:00", end: "10:00" }];
  const hubs: SitesHubs = {
    busy: async () => calendarBusy,
    addEvent: async (user, calendar, e) => { events.push({ user, calendar, e }); },
    addIncome: async (user, e) => { income.push({ user, e }); },
  };
  registerAriseSitesRoutes(app, auth as any, express.raw as any, {
    store: memorySitesStore(), hubs, siteUrl: "https://arisetodo.com", now,
    notify: (user, m) => { told.push({ user, title: m.title, body: m.body }); },
    emailOwner: async (user, subject) => { emails.push({ user, subject }); },
  });
  const http = await new Promise<import("node:http").Server>((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
  const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const call = async (method: string, path: string, body?: unknown, user: number | null = 1, headers: Record<string, string> = {}) => {
    const raw = Buffer.isBuffer(body);
    const res = await fetch(base + path, { method, headers: { ...(user ? { "x-user": String(user) } : {}), ...(body !== undefined && !raw ? { "content-type": "application/json" } : {}), ...headers }, body: body === undefined ? undefined : raw ? (body as any) : JSON.stringify(body) });
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, body: json, text, type: res.headers.get("content-type") || "" };
  };
  /** fetch won't set Host, so a visit to the owner's own domain goes through node:http. */
  const visit = (path: string, host: string) => new Promise<{ status: number; text: string }>((ok, no) => {
    const req = request(`${base}${path}`, { headers: { host } }, (res) => { let text = ""; res.setEncoding("utf8"); res.on("data", (c) => (text += c)); res.on("end", () => ok({ status: res.statusCode || 0, text })); });
    req.on("error", no); req.end();
  });
  return { call, visit, events, income, told, emails, close: () => new Promise<void>((ok) => http.close(() => ok())) };
}

test("make a site, publish it, and visitors see it at /s/<name> and /links; drafts and others stay hidden", async () => {
  const s = await server();
  try {
    assert.equal((await s.call("GET", "/api/sites/mine", undefined, null)).status, 401);
    const empty = await s.call("GET", "/api/sites/mine");
    assert.equal(empty.body.site.name, "");
    const draft = await s.call("PUT", "/api/sites/mine", { site: salon() });
    assert.equal(draft.status, 200);
    assert.equal(draft.body.url, "https://arisetodo.com/s/mayas-hair");
    assert.equal(draft.body.linksUrl, "https://arisetodo.com/s/mayas-hair/links");
    assert.equal((await s.call("GET", "/s/mayas-hair", undefined, null)).status, 404, "a draft isn't public");
    // Publishing needs a name.
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), name: "", published: true } })).status, 400);
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), published: true } })).status, 200);
    const page = await s.call("GET", "/s/mayas-hair", undefined, null);
    assert.equal(page.status, 200);
    assert.match(page.type, /text\/html/);
    assert.match(page.text, /Maya&#39;s Hair/);
    assert.match(page.text, /og:url" content="https:\/\/arisetodo\.com\/s\/mayas-hair"/);
    assert.equal((await s.call("GET", "/s/MAYAS-HAIR/links", undefined, null)).status, 200);
    // Someone else can't take the address.
    const taken = await s.call("PUT", "/api/sites/mine", { site: { ...salon(), name: "Other" } }, 2);
    assert.equal(taken.status, 400);
    assert.match(taken.body.message, /already has that address/);
    assert.equal((await s.call("GET", "/api/sites/slug?name=Mayas Hair", undefined, 2)).body.free, false);
    assert.equal((await s.call("GET", "/api/sites/slug?name=Mayas Hair", undefined, 1)).body.free, true);
    // Moving to a new address frees the old one.
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), slug: "maya-studio", published: true } })).status, 200);
    assert.equal((await s.call("GET", "/s/mayas-hair", undefined, null)).status, 404);
    assert.equal((await s.call("GET", "/s/maya-studio", undefined, null)).status, 200);
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), name: "Other" } }, 2)).status, 200, "the old address is free again");
    // Unpublishing hides it.
    await s.call("PUT", "/api/sites/mine", { site: { ...salon(), slug: "maya-studio", published: false } });
    assert.equal((await s.call("GET", "/s/maya-studio", undefined, null)).status, 404);
  } finally { await s.close(); }
});

test("pictures: only real JPEG or PNG, served with a fingerprint name and never as a page", async () => {
  const s = await server();
  try {
    assert.equal((await s.call("POST", "/api/sites/mine/image", Buffer.from("<svg onload=alert(1)>"), 1, { "content-type": "image/png" })).status, 400);
    const up = await s.call("POST", "/api/sites/mine/image", PNG, 1, { "content-type": "image/png" });
    assert.equal(up.status, 200);
    assert.match(up.body.url, /^\/api\/sites\/img\/[a-z0-9]{24}\.png$/);
    const got = await s.call("GET", up.body.url, undefined, null);
    assert.equal(got.status, 200);
    assert.equal(got.type, "image/png");
    assert.equal((await s.call("GET", "/api/sites/img/..%2F..%2Fsite%2F1.json", undefined, null)).status, 404);
    // The picture can go on the site.
    const saved = await s.call("PUT", "/api/sites/mine", { site: { ...salon(), logo: up.body.url } });
    assert.equal(saved.body.site.logo, up.body.url);
  } finally { await s.close(); }
});

test("visitors book, order and write: the calendar, inbox, notification and Money all line up", async () => {
  const s = await server();
  try {
    await s.call("PUT", "/api/sites/mine", { site: { ...salon(), published: true } });
    // Free times leave out the calendar's 9 to 10 on Tuesday.
    const slots = await s.call("GET", "/api/sites/public/mayas-hair/slots?item=cut", undefined, null);
    assert.equal(slots.status, 200);
    const tue = slots.body.days.find((d: any) => d.date === "2026-12-15");
    assert.deepEqual(tue.times, ["10:00", "10:30", "11:00"]);
    assert.match(slots.body.zoneName, /Mountain/);
    // A robot that fills the hidden field is thanked and ignored.
    await s.call("POST", "/api/sites/public/mayas-hair/message", { name: "Bot", email: "b@x.com", message: "buy", website: "spam.example" }, null);
    // A booking at a closed time is turned away; an open one is confirmed and goes on the calendar.
    assert.equal((await s.call("POST", "/api/sites/public/mayas-hair/booking", { name: "Al", phone: "303-555-0100", itemId: "cut", date: "2026-12-15", time: "09:00" }, null)).status, 409);
    const booked = await s.call("POST", "/api/sites/public/mayas-hair/booking", { name: "Al", phone: "303-555-0100", itemId: "cut", date: "2026-12-15", time: "10:00" }, null);
    assert.equal(booked.status, 200);
    assert.match(booked.body.message, /booked for Tuesday, December 15 at 10:00 AM/);
    assert.equal(s.events.length, 1);
    assert.deepEqual([s.events[0].calendar, s.events[0].e.date, s.events[0].e.time, s.events[0].e.endTime], ["life", "2026-12-15", "10:00", "11:00"]);
    // That time is gone now, for the next visitor.
    assert.equal((await s.call("POST", "/api/sites/public/mayas-hair/booking", { name: "Bo", email: "bo@x.com", itemId: "cut", date: "2026-12-15", time: "10:30" }, null)).status, 409);
    const order = await s.call("POST", "/api/sites/public/mayas-hair/order", { name: "Cy", email: "cy@x.com", itemId: "cake", qty: 2 }, null);
    assert.equal(order.status, 200);
    const msg = await s.call("POST", "/api/sites/public/mayas-hair/message", { name: "Di", email: "di@x.com", message: "Do you do braids?" }, null);
    assert.equal(msg.status, 200);
    await new Promise((ok) => setTimeout(ok, 20));
    assert.deepEqual(s.told.map((t) => t.title), ["New booking from your website", "New order from your website", "New message from your website"]);
    assert.deepEqual(s.emails.map((e) => e.subject), ["New booking: Haircut", "New order: Gift card"], "no email for a plain message");
    // The owner's inbox, newest first; another person sees none of it.
    const inbox = (await s.call("GET", "/api/sites/mine/inbox")).body.entries;
    assert.deepEqual(inbox.map((e: any) => e.kind), ["message", "order", "booking"]);
    assert.deepEqual((await s.call("GET", "/api/sites/mine/inbox", undefined, 2)).body.entries, []);
    const o = inbox[1];
    assert.equal(o.total, 50);
    assert.equal((await s.call("POST", `/api/sites/mine/inbox/${o.id}/money`, {})).status, 400, "mark it paid first");
    assert.equal((await s.call("PATCH", `/api/sites/mine/inbox/${o.id}`, { paid: true })).body.entry.paid, true);
    const logged = await s.call("POST", `/api/sites/mine/inbox/${o.id}/money`, {});
    assert.equal(logged.status, 200);
    assert.equal(s.income.length, 1);
    assert.deepEqual([s.income[0].e.amount, s.income[0].e.date], [50, "2026-12-14"]);
    assert.match(s.income[0].e.note, /Gift card \(Cy\)/);
    assert.equal((await s.call("POST", `/api/sites/mine/inbox/${o.id}/money`, {})).body.message, "Already in Money.");
    assert.equal(s.income.length, 1, "never logged twice");
    // Deleting is the owner's alone.
    await s.call("DELETE", `/api/sites/mine/inbox/${inbox[0].id}`, undefined, 2);
    assert.equal((await s.call("GET", "/api/sites/mine/inbox")).body.entries.length, 3);
    await s.call("DELETE", `/api/sites/mine/inbox/${inbox[0].id}`);
    assert.equal((await s.call("GET", "/api/sites/mine/inbox")).body.entries.length, 2);
  } finally { await s.close(); }
});

test("bookings the owner approves wait, and go on the calendar when confirmed", async () => {
  const s = await server();
  try {
    await s.call("PUT", "/api/sites/mine", { site: { ...salon(), approveBookings: true, calendar: "work", published: true } });
    const asked = await s.call("POST", "/api/sites/public/mayas-hair/booking", { name: "Al", email: "al@x.com", itemId: "cut", date: "2026-12-16", time: "09:00" }, null);
    assert.equal(asked.body.status, "new");
    assert.match(asked.body.message, /will confirm/);
    assert.equal(s.events.length, 0);
    const [e] = (await s.call("GET", "/api/sites/mine/inbox")).body.entries;
    const ok = await s.call("PATCH", `/api/sites/mine/inbox/${e.id}`, { status: "confirmed" });
    assert.equal(ok.body.entry.inCalendar, true);
    assert.match(ok.body.message, /WorkHub/);
    assert.equal(s.events[0].calendar, "work");
    await s.call("PATCH", `/api/sites/mine/inbox/${e.id}`, { status: "confirmed" });
    assert.equal(s.events.length, 1, "never added twice");
  } finally { await s.close(); }
});

test("the owner's own domain shows the site at / and /links; Arise's own pages are left alone", async () => {
  const s = await server();
  try {
    await s.call("PUT", "/api/sites/mine", { site: { ...salon(), domain: "www.mayas.com", published: true } });
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), slug: "other-site", name: "Other", domain: "mayas.com", published: true } }, 2)).status, 200, "a different spelling is a different domain");
    assert.equal((await s.call("PUT", "/api/sites/mine", { site: { ...salon(), slug: "other-site", name: "Other", domain: "www.mayas.com" } }, 2)).status, 400);
    const home = await s.visit("/", "www.mayas.com");
    assert.equal(home.status, 200);
    assert.match(home.text, /Maya&#39;s Hair/);
    assert.match(home.text, /og:url" content="https:\/\/www\.mayas\.com\/?"/);
    assert.equal((await s.visit("/links", "www.mayas.com")).status, 200);
    assert.equal((await s.visit("/", "mayas.com")).status, 200, "the other spelling is the other site");
    assert.match((await s.visit("/", "mayas.com")).text, /Other/);
    assert.equal((await s.visit("/", "arisetodo.com")).status, 404, "Arise's own home page falls through to the app (no app here, so 404)");
    assert.equal((await s.visit("/", "unknown.example.com")).status, 404);
  } finally { await s.close(); }
});

test("Arise Website Maker is a Premium plugin in both hubs and opens inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = officeAppPlugin(hub, `${hub}-sites`);
    assert.ok(p, hub);
    assert.equal(p!.category, "Premium");
    assert.equal((p!.target as any).href, "#/pro?app=sites");
    assert.equal(pluginTier(officeAppPlugin(hub, `${hub}-sites`)!), "premium");
  }
  const pro = readFileSync(new URL("../client/src/pages/ProApps.tsx", import.meta.url), "utf8");
  assert.match(pro, /id === "sites"/);
  assert.match(readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8"), /Globe:/);
});
