// The six premium plugins of Dec 20, 2026 (the owner: "do 4, 5, 6, 7, 20, 41, make them all listed under premium"):
// Arise Forms, Arise PDF, Arise Scan, Arise Read Later, Arise Bookings and Arise Quit Coach.
// Run with: npx tsx --test tests/premium-dec20.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS, pluginShelf, pluginTier, searchPlugins } from "../shared/pluginStore";
import { FORMS_APP_TEMPLATES, cleanAnswers, cleanFormDraft, cleanSettings, formClosed, formPath, questionStats } from "../shared/hubForms";
import { cleanQuit, cutAllowance, quitStats, badges, milestonesFor, cravingDays, triggerCounts } from "../shared/quitCoach";
import { cleanReadLater, dailyReview, listItems, highlightsMarkdown, overlaps } from "../shared/readLater";
import { cleanConfig, cleanGuest, configProblem, emptyConfig, freeTimes, zonedToUtc, nowIn, bookingIcs, type Booking } from "../shared/ariseBookings";
import { applyLook, findPageCorners, flatten, homography, applyH, turn } from "../shared/scanImage";
import { cleanArticleHtml, extractArticle, textArticle, registerReadLaterRoutes } from "../server/readLater";
import { registerAriseBookingsRoutes } from "../server/ariseBookings";
import { registerHubFormRoutes } from "../server/hubForms";

const SIX = ["forms", "pdf", "scan", "readlater", "bookings", "quit"];

test("all six are premium plugins on the Super apps shelf, in every hub, and open inside the hub", () => {
  for (const hub of ["life", "work"]) for (const id of SIX) {
    const p = PLUGINS.find((x) => x.id === `${hub}-${id}`);
    assert.ok(p, `${hub}-${id}`);
    assert.equal(pluginTier(p!), "premium", p!.id);
    assert.equal(pluginShelf(p!), "Super apps", p!.id);
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, `#/pro?app=${id}`);
  }
  const pro = readFileSync("client/src/pages/ProApps.tsx", "utf8");
  for (const id of SIX) assert.match(pro, new RegExp(`\\b${id}: \\{ App: \\w+App`), id);
  const icons = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  for (const i of ["ClipboardList", "FileStack", "ScanLine", "BookMarked", "CalendarCheck", "CigaretteOff"]) assert.match(icons, new RegExp(`\\b${i}: ${i}Tile7\\b`), i);
  assert.ok(searchPlugins(PLUGINS.filter((p) => p.hub === "life"), "calendly").some((p) => p.id === "life-bookings"));
  assert.ok(searchPlugins(PLUGINS.filter((p) => p.hub === "work"), "typeform").some((p) => p.id === "work-forms"));
});

test("Forms: 13 kinds, logic jumps forward only, required only on the questions shown, settings kept", () => {
  const rsvp = cleanFormDraft(FORMS_APP_TEMPLATES.find((t) => t.id === "rsvp")!.draft);
  assert.deepEqual(formPath(rsvp.questions, { coming: "No" }).map((q) => q.id), ["name", "coming", "note"]);
  assert.ok("answers" in cleanAnswers(rsvp, { name: "Ana", coming: "No" }));
  assert.deepEqual(cleanAnswers(rsvp, { name: "Ana", coming: "Yes" }), { error: "Please answer: How many people, including you?" });
  // A jump backwards can't make a loop; a jump to a question that's gone is dropped.
  const loop = cleanFormDraft({ questions: [{ id: "a", kind: "yesno", label: "A", jumps: [{ when: "Yes", to: "b" }] }, { id: "b", kind: "short", label: "B", next: "a" }, { id: "c", kind: "short", label: "C", next: "gone" }] });
  assert.equal(loop.questions[2].next, undefined);
  assert.deepEqual(formPath(loop.questions, { a: "Yes" }).map((q) => q.id), ["a", "b", "c"]);
  const f = cleanFormDraft({ questions: [{ id: "e", kind: "email", label: "Email" }, { id: "r", kind: "rating", label: "Stars" }, { id: "s", kind: "scale", label: "Score", low: "No", high: "Yes" }, { id: "t", kind: "statement", label: "Hi", required: true }] });
  assert.equal(f.questions[3].required, false);
  assert.deepEqual(cleanAnswers(f, { e: "nope" }), { error: "Please check the email address for: Email" });
  assert.deepEqual(cleanAnswers(f, { e: "a@b.co", r: "9", s: "10" }), { answers: { e: "a@b.co", s: "10" } });
  for (const t of FORMS_APP_TEMPLATES) assert.equal(cleanFormDraft(t.draft).questions.length, t.draft.questions.length, t.id);
  assert.equal(formClosed({ open: true, settings: cleanSettings({ closesOn: "2026-12-01" }), responses: [] }, "2026-12-02"), "This form closed. Thanks for your interest.");
  assert.equal(formClosed({ open: true, settings: cleanSettings({ limit: 1 }), responses: [{} as any] }, "2026-12-02"), "This form has all the answers it needs. Thanks!");
  const st = questionStats({ responses: [{ answers: { s: "10" } }, { answers: { s: "9" } }, { answers: { s: "3" } }] as any }, f.questions[2]);
  assert.ok(st.kind === "numbers" && st.nps === 33 && st.average === 7.3);
});

test("Forms server: Arise Quizzes' saves keep a form's settings, closed forms refuse answers, and the maker is notified", async () => {
  const kv = new Map<string, string>(); const told: any[] = [];
  const { app, call } = fakeApp();
  registerHubFormRoutes(app, auth, { read: async (k) => kv.get(k) ?? null, write: async (k, v) => { kv.set(k, v); }, notify: (id, m) => { told.push({ id, m }); } });
  const made = await call("POST", "/api/hub-forms", { title: "T", questions: [{ id: "n", kind: "short", label: "Name" }], settings: { theme: "ocean", mode: "one", notify: true } });
  const form = made.body.form;
  assert.equal(form.settings.theme, "ocean");
  await call("PUT", `/api/hub-forms/${form.id}`, { title: "T2", questions: [{ id: "n", kind: "short", label: "Name" }] }); // Arise Quizzes' builder: no settings
  const got = await call("GET", `/api/form/${form.token}`);
  assert.equal(got.body.settings.theme, "ocean"); assert.equal(got.body.title, "T2");
  const sent = await call("POST", `/api/form/${form.token}`, { answers: { n: "Ana" } });
  assert.equal(sent.status, 200);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(told.length, 1); assert.match(told[0].m.body, /Name: Ana/);
  await call("PUT", `/api/hub-forms/${form.id}`, { title: "T2", questions: [{ id: "n", kind: "short", label: "Name" }], settings: { limit: 1 } });
  assert.equal((await call("POST", `/api/form/${form.token}`, { answers: { n: "Bo" } })).status, 409);
});

test("Quit Coach: money, units and life back; slips count; cutting down falls to zero; milestones and badges", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const d = cleanQuit({ setup: { product: "cigarettes", mode: "quit", quitAt: "2026-12-10T12:00:00Z", perDay: 20, perPack: 20, packCost: 10 }, cravings: [
    { id: "a", at: "2026-12-12T08:00:00Z", strength: 4, trigger: "Coffee", outcome: "resisted" }, { id: "b", at: "2026-12-13T08:00:00Z", strength: 5, trigger: "Coffee", outcome: "slipped", units: 2 },
  ] });
  const st = quitStats(d, now);
  assert.equal(st.days, 10); assert.equal(st.avoided, 198); assert.equal(st.saved, 99); assert.equal(st.lifeMinutes, 198 * 11); assert.equal(st.resisted, 1); assert.equal(st.slipped, 1);
  assert.ok(badges(d, now).find((b) => b.id === "d7")!.got);
  assert.equal(milestonesFor("vape")[0].title, "1 day");
  assert.equal(triggerCounts(d.cravings)[0].trigger, "Coffee");
  assert.equal(cravingDays(d.cravings, 14, now).length, 14);
  const cut = cleanQuit({ setup: { product: "vape", mode: "cut", quitAt: "2026-12-24T00:00:00Z", cutStart: "2026-12-10T00:00:00Z", perDay: 4, perPack: 4, packCost: 20 } }).setup!;
  assert.equal(cutAllowance(cut, Date.parse("2026-12-10T00:00:00Z")), 4);
  assert.equal(cutAllowance(cut, Date.parse("2026-12-17T00:00:00Z")), 2);
  assert.equal(cutAllowance(cut, Date.parse("2026-12-24T00:00:01Z")), 0);
  assert.equal(cleanQuit({ setup: { product: "crack", quitAt: "x" } }).setup, null);
});

test("Read Later: cleaning, lists, daily review, highlights, and the article is rebuilt from an allow-list", () => {
  const d = cleanReadLater({ items: [
    { id: "aaaaaaaa11", url: "https://a.com/x", title: "One", tags: ["Cooking", "cooking"], addedAt: "2026-12-01T00:00:00Z", highlights: [{ id: "h1", start: 5, end: 12, quote: "hello", color: "green" }, { id: "bad", start: 9, end: 2 }] },
    { id: "bbbbbbbb22", url: "javascript:alert(1)", title: "Two", archived: true, addedAt: "2026-12-02T00:00:00Z" },
  ] });
  assert.deepEqual(d.items[0].tags, ["cooking"]); assert.equal(d.items[0].highlights.length, 1); assert.equal(d.items[1].url, "");
  assert.deepEqual(listItems(d.items, "unread").map((i) => i.id), ["aaaaaaaa11"]);
  assert.deepEqual(listItems(d.items, "all", "hello").map((i) => i.id), ["aaaaaaaa11"]);
  assert.deepEqual(dailyReview(d.items, "2026-12-20"), dailyReview(d.items, "2026-12-20"));
  assert.ok(overlaps(d.items[0].highlights, 10, 20) && !overlaps(d.items[0].highlights, 12, 20));
  assert.match(highlightsMarkdown(d.items[0]), /> hello/);
  const clean = cleanArticleHtml('<p onclick="x()">Hi <a href="javascript:alert(1)">no</a> <a href="/ok">ok</a><img src="http://x/a.jpg"><img src="/b.png"></p><script>alert(1)</script><iframe src="https://e"></iframe>', "https://site.com/p/");
  assert.equal(clean, '<p>Hi no <a href="https://site.com/ok" target="_blank" rel="noopener noreferrer nofollow">ok</a><img src="https://site.com/b.png" alt="" loading="lazy" referrerpolicy="no-referrer"></p>');
  const page = `<html><head><title>T</title></head><body><article><h1>Story</h1>${"<p>Words and more words for the reader to read today. ".repeat(20)}</p></article></body></html>`;
  assert.equal(extractArticle(page, "https://news.example/s").site, "news.example");
  assert.equal(textArticle("One\n\nTwo <b>").html, "<p>One</p><p>Two &lt;b&gt;</p>");
});

test("Read Later server: saves pasted text for its owner only; links go through the safe fetcher", async () => {
  const files = new Map<string, any>();
  const store = { getJson: async (p: string) => files.get(p) ?? null, putJson: async (p: string, v: unknown) => { files.set(p, v); }, remove: async (ps: string[]) => { ps.forEach((p) => files.delete(p)); } };
  const { app, call } = fakeApp();
  registerReadLaterRoutes(app, auth, { store, fetch: async (u) => ({ html: `<article><h1>Hi</h1>${"<p>A long enough paragraph of article words for Readability to keep it. </p>".repeat(12)}</article>`, url: u, type: "text/html" }) });
  const r = await call("POST", "/api/read-later/save", { text: "A pasted note with enough words in it.\n\nSecond part." });
  assert.equal(r.status, 200); assert.equal(r.body.item.site, "Pasted text");
  assert.equal((await call("GET", `/api/read-later/article/${r.body.item.id}`)).body.html, "<p>A pasted note with enough words in it.</p><p>Second part.</p>");
  assert.equal((await call("GET", `/api/read-later/article/${r.body.item.id}`, undefined, 8)).status, 404);
  const l = await call("POST", "/api/read-later/save", { url: "https://example.com/story" });
  assert.equal(l.status, 200); assert.equal(l.body.item.url, "https://example.com/story");
  assert.equal(await (await import("../server/readLater")).fetchPage("http://localhost/x").catch((e) => e.message), "That link can't be saved.");
});

test("Bookings: free times respect hours, notice, buffers, the calendar, other bookings, limits and days off", () => {
  const c = cleanConfig({ ...emptyConfig("Ms. Kay", "America/Denver"), handle: "ms-kay", overrides: [{ date: "2026-12-23", windows: [] }] });
  const t = { ...c.types[0], minutes: 30, step: 30, noticeHours: 2, daysAhead: 7, bufferBefore: 0, bufferAfter: 15, maxPerDay: 3 };
  const now = zonedToUtc("2026-12-21", "08:00", "America/Denver"); // a Monday, 8 am in Denver
  const slots = freeTimes(c, t, now, [{ date: "2026-12-21", start: "12:00", end: "13:00" }], []);
  const mon = slots.filter((s) => s.date === "2026-12-21").map((s) => s.time);
  assert.equal(mon[0], "10:00"); // 2 hours' notice
  assert.ok(!mon.includes("11:30") && !mon.includes("12:00") && mon.includes("13:00")); // 11:30 + 15 min after runs into 12:00
  assert.ok(mon.includes("16:30") && !mon.includes("17:00"));
  assert.ok(!slots.some((s) => s.date === "2026-12-23")); // a day off
  assert.ok(!slots.some((s) => s.date === "2026-12-26" || s.date === "2026-12-27")); // the weekend
  const booked = (time: string): Booking => ({ id: time, token: "", typeId: t.id, typeName: "", minutes: 30, date: "2026-12-22", start: time, end: `${time.slice(0, 3)}30`, at: 0, name: "", email: "", phone: "", notes: "", answers: {}, guestZone: "UTC", location: t.location, status: "confirmed", createdAt: "", inCalendar: true });
  assert.ok(!freeTimes(c, t, now, [], [booked("09:00"), booked("10:00"), booked("11:00")]).some((s) => s.date === "2026-12-22")); // 3 a day
  assert.equal(new Date(zonedToUtc("2026-07-01", "09:00", "America/Denver")).toISOString(), "2026-07-01T15:00:00.000Z"); // daylight time
  assert.equal(nowIn("America/Denver", Date.parse("2026-12-21T15:00:00Z")).minute, 8 * 60);
  assert.equal(configProblem(c), "");
  assert.deepEqual(cleanGuest(t, { name: "A", email: "bad" }), { error: "Please add an email address we can send the details to." });
  assert.match(bookingIcs(booked("09:00"), "Ms. Kay", "https://x/b/manage/t"), /SUMMARY:.*with Ms. Kay/);
});

test("Bookings server: a page, its times, a booking on the calendar, emails and a guest's cancel", async () => {
  const files = new Map<string, any>(); const events: any[] = []; const mail: any[] = []; const told: any[] = [];
  const store = { getJson: async (p: string) => (files.has(p) ? structuredClone(files.get(p)) : null), putJson: async (p: string, v: unknown) => { files.set(p, structuredClone(v)); }, remove: async (ps: string[]) => { ps.forEach((p) => files.delete(p)); } };
  const now = zonedToUtc("2026-12-21", "08:00", "America/Denver");
  const { app, call } = fakeApp();
  registerAriseBookingsRoutes(app, auth, {
    store, siteUrl: "https://arisetodo.com", now: () => now, ownerEmail: async () => "owner@example.test",
    hubs: { busy: async () => [], addEvent: async (_u, _c, e) => { events.push(e); }, removeEvent: async (_u, _c, m) => { const i = events.findIndex((e) => e.notes.includes(m)); if (i >= 0) events.splice(i, 1); } },
    sendEmail: async (to, subject) => { mail.push({ to, subject }); }, notify: (id, m) => { told.push(m); },
  });
  const saved = await call("PUT", "/api/bookings/me", { config: { ...emptyConfig("Ms. Kay", "America/Denver"), handle: "ms-kay" } });
  assert.equal(saved.status, 200);
  assert.equal((await call("PUT", "/api/bookings/me", { config: { ...emptyConfig("Other", "UTC"), handle: "ms-kay" } }, 9)).status, 409);
  const page = await call("GET", "/api/book/ms-kay");
  assert.equal(page.body.name, "Ms. Kay"); assert.equal(page.body.types.length, 1);
  const type = page.body.types[0].id;
  const times = await call("GET", "/api/book/ms-kay/times", undefined, 0, { type });
  const slot = times.body.slots[0];
  const b = await call("POST", "/api/book/ms-kay", { type, at: slot.at, name: "Ana", email: "ana@example.test", guestZone: "America/New_York" });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(events.length, 1); assert.match(events[0].notes, /^Booking ref /);
  await new Promise((r) => setTimeout(r, 5));
  assert.ok(mail.some((m) => m.to === "ana@example.test") && mail.some((m) => m.to === "owner@example.test")); assert.equal(told.length, 1);
  assert.equal((await call("POST", "/api/book/ms-kay", { type, at: slot.at, name: "Bo", email: "bo@example.test" })).status, 409); // taken
  const mine = await call("GET", `/api/book/manage/${b.body.booking.token}`);
  assert.equal(mine.body.booking.status, "confirmed");
  assert.equal((await call("POST", `/api/book/manage/${b.body.booking.token}/cancel`, { reason: "Sick" })).status, 200);
  assert.equal(events.length, 0);
  assert.equal((await call("GET", `/api/book/manage/${b.body.booking.token}`)).body.booking.status, "cancelled");
  assert.match((await call("GET", `/api/book/ics/${b.body.booking.token}`)).body, /STATUS:CANCELLED/);
});

test("Scan: finds a page on a dark table, flattens it and cleans it", () => {
  const W = 400, H = 500, data = new Uint8ClampedArray(W * H * 4);
  const q: [number, number][] = [[80, 60], [330, 90], [310, 440], [60, 410]];
  const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const [xi, yi] = q[i], [xj, yj] = q[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, v = inside(x, y) ? 230 : 50; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
  const { corners, found } = findPageCorners({ data, width: W, height: H });
  assert.ok(found);
  corners.forEach((c, i) => assert.ok(Math.hypot(c[0] - q[i][0], c[1] - q[i][1]) < 8, `corner ${i}`));
  const flat = flatten({ data, width: W, height: H }, corners);
  assert.ok(flat.width > 200 && flat.height > 300);
  const bw = applyLook(flat, "bw");
  assert.ok([0, 255].includes(bw.data[(Math.floor(flat.height / 2) * flat.width + Math.floor(flat.width / 2)) * 4]));
  const Hm = homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 0], [2, 0], [2, 2], [0, 2]]);
  assert.deepEqual(applyH(Hm, 0.5, 0.5).map((v) => Math.round(v * 100) / 100), [1, 1]);
  assert.equal(turn({ data: new Uint8ClampedArray(8), width: 2, height: 1 }, 90).height, 2);
  // A blank grey photo: no page stands out, so a frame inside the edges.
  assert.equal(findPageCorners({ data: new Uint8ClampedArray(W * H * 4).fill(128), width: W, height: H }).found, false);
});

test("PDF and Scan use pdf.js and pdf-lib from the app itself, not from a CDN (no remote code)", () => {
  const kit = readFileSync("client/src/lib/pdfKit.ts", "utf8");
  assert.match(kit, /import\("pdfjs-dist"\)/); assert.match(kit, /import\("pdf-lib"\)/);
  assert.ok(!/cdn\.jsdelivr|unpkg|https:\/\//.test(readFileSync("client/src/lib/pdfPages.ts", "utf8")));
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.ok(pkg.dependencies["pdf-lib"] && pkg.dependencies["pdfjs-dist"] && pkg.dependencies["@mozilla/readability"] && pkg.dependencies.linkedom);
});

// ─── A stand-in for Express ───
const auth = (req: any, _res: any, next: () => void) => { req.user = { id: req.uid ?? 7 }; next(); };
function fakeApp() {
  const routes: { method: string; parts: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string | string[], ...handlers: any[]) => { for (const p of Array.isArray(path) ? path : [path]) routes.push({ method, parts: p.split("/"), handlers }); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const call = async (method: string, path: string, body?: any, uid = 7, query: Record<string, string> = {}) => {
    const parts = path.split("/");
    const route = routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(":") || p === parts[i]));
    if (!route) return { status: 404, body: { message: "no route" } };
    const params: Record<string, string> = {};
    route.parts.forEach((p, i) => { if (p.startsWith(":")) params[p.slice(1)] = parts[i]; });
    const out: { status: number; body: any } = { status: 200, body: undefined };
    const res: any = { set() { return res; }, type() { return res; }, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, send(b: any) { out.body = b; return res; } };
    const req: any = { params, body, query, headers: {}, ip: "1.2.3.4", socket: {}, uid };
    for (const h of route.handlers) { let went = false; await h(req, res, () => { went = true; }); if (!went) break; }
    return out;
  };
  return { app, call };
}
