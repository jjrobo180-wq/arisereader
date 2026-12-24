// Dec 24, 2026 (the owner: "fix the things to know"): Arise PDF's and Scan's files are saved to the account so they're on
// every device, and Arise Bookings sends reminders (the guest a day before, the owner an hour before).
// Run with: npx tsx --test tests/cloud-files-and-reminders.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerCloudFileRoutes, type CloudFilesStore } from "../server/cloudFiles";
import { registerAriseBookingsRoutes } from "../server/ariseBookings";
import { cleanConfig, dueReminders, emptyConfig, zonedToUtc, REMIND } from "../shared/ariseBookings";
import { orphanScanFiles, planScanSync, readScanMeta, scanImageFile, scanMeta, scanPictureFiles } from "../shared/scanSync";

const auth = (req: any, _res: any, next: () => void) => { req.user = { id: req.uid ?? 7 }; next(); };
function fakeApp() {
  const routes: { method: string; parts: string[]; handlers: any[] }[] = [];
  const add = (method: string) => (path: string | string[], ...handlers: any[]) => { for (const p of Array.isArray(path) ? path : [path]) routes.push({ method, parts: p.split("/"), handlers }); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), delete: add("DELETE") };
  const call = async (method: string, path: string, body?: any, opts: { uid?: number; headers?: Record<string, string>; query?: any } = {}) => {
    const parts = path.split("/");
    const route = routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(":") || p === parts[i]))
      ?? routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p === parts[i] || (p.startsWith(":") && !routes.some((o) => o !== r && o.method === method && o.parts[i] === parts[i]))));
    if (!route) return { status: 404, body: { message: "no route" } };
    const params: Record<string, string> = {};
    route.parts.forEach((p, i) => { if (p.startsWith(":")) params[p.slice(1)] = parts[i]; });
    const out: { status: number; body: any } = { status: 200, body: undefined };
    const res: any = { set() { return res; }, type() { return res; }, status(c: number) { out.status = c; return res; }, json(b: any) { out.body = b; return res; }, send(b: any) { out.body = b; return res; } };
    const req: any = { params, body, query: opts.query ?? {}, headers: opts.headers ?? {}, ip: "1.2.3.4", socket: {}, uid: opts.uid ?? 7 };
    for (const h of route.handlers) { let went = false; await h(req, res, () => { went = true; }); if (!went) break; }
    return out;
  };
  return { app, call };
}
function memFiles(): CloudFilesStore & { files: Map<string, any> } {
  const files = new Map<string, any>();
  return {
    files,
    getJson: async (p) => (files.has(p) ? structuredClone(files.get(p)) : null),
    putJson: async (p, v) => { files.set(p, structuredClone(v)); },
    getFile: async (p) => files.get(p) ?? null,
    putFile: async (p, data, type) => { files.set(p, { data, type }); },
    remove: async (ps) => { ps.forEach((p) => files.delete(p)); },
  };
}

test("cloud files: save a PDF, list it on another device, open it, delete it; each person sees only their own", async () => {
  const store = memFiles();
  const { app, call } = fakeApp();
  registerCloudFileRoutes(app, auth, { store, storageLimitFor: async () => 1000 });
  const pdf = Buffer.from("%PDF-1.7 hello");
  const put = await call("PUT", "/api/cloud-files/pdf/abc.pdf", pdf, { headers: { "content-type": "application/pdf", "x-file-meta": encodeURIComponent(JSON.stringify({ name: "Permission slip.pdf" })) } });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  const list = await call("GET", "/api/cloud-files/pdf");
  assert.equal(list.body.files.length, 1);
  assert.equal(list.body.files[0].meta.name, "Permission slip.pdf");
  assert.equal(list.body.usedBytes, pdf.length); assert.equal(list.body.limitBytes, 1000);
  assert.equal(String((await call("GET", "/api/cloud-files/pdf/abc.pdf")).body), "%PDF-1.7 hello");
  // Someone else can't see it.
  assert.equal((await call("GET", "/api/cloud-files/pdf", undefined, { uid: 8 })).body.files.length, 0);
  assert.equal((await call("GET", "/api/cloud-files/pdf/abc.pdf", undefined, { uid: 8 })).status, 404);
  // Only these apps, safe names and file types.
  assert.equal((await call("GET", "/api/cloud-files/mail")).status, 404);
  assert.equal((await call("PUT", "/api/cloud-files/pdf/..%2Fx", pdf, { headers: { "content-type": "application/pdf" } })).status, 400);
  assert.equal((await call("PUT", "/api/cloud-files/pdf/x.html", Buffer.from("<script>"), { headers: { "content-type": "text/html" } })).status, 415);
  // The account's storage space counts, across PDF and Scan.
  assert.equal((await call("PUT", "/api/cloud-files/scan/big.jpg", Buffer.alloc(990), { headers: { "content-type": "image/jpeg" } })).status, 507);
  assert.equal((await call("PUT", "/api/cloud-files/pdf/abc.pdf", Buffer.alloc(900), { headers: { "content-type": "application/pdf" } })).status, 200, "replacing a file counts only the new size");
  assert.equal((await call("POST", "/api/cloud-files/pdf/delete", { names: ["abc.pdf"] })).status, 200);
  assert.equal((await call("GET", "/api/cloud-files/pdf")).body.files.length, 0);
  assert.ok(![...store.files.keys()].some((k) => k.endsWith("abc.pdf")));
});

test("cloud files are registered with the account's storage space, and the uploads are read signed in first", () => {
  const routes = readFileSync("server/routes.ts", "utf8");
  assert.match(routes, /registerCloudFileRoutes\(app, authMiddleware, \{ store: supabaseMailStore\(getAdminSupabase, "arise-files"\), storageLimitFor \}\)/);
  const index = readFileSync("server/index.ts", "utf8");
  assert.match(index, /cloud-files\\\/\(pdf\|scan\)/);
  assert.ok(index.indexOf("cloud-files") > 0 && Math.abs(index.indexOf("cloud-files") - index.indexOf('"/api/bookings/me"')) < 800, "with the other early body limits");
  // The apps no longer say files stay on the device.
  for (const f of ["client/src/components/pdf/PdfApp.tsx", "client/src/components/scan/ScanApp.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /cloudFiles\("(pdf|scan)", token\)/, f);
    assert.ok(!/stay on this device|Scans stay on|Your files stay/.test(src), f);
  }
});

test("Scan sync: what to send, fetch and drop, and which old pictures to clear", () => {
  const page = { id: "p1", corners: [[0, 0], [1, 0], [1, 1], [0, 1]] as [number, number][], look: "auto", bright: 0, rotate: 0, w: 10, h: 10, rev: "r1" };
  const doc = { id: "d1", name: "Receipt", at: "2026-12-24T10:00:00.000Z", size: "fit", pages: [page] };
  assert.deepEqual(scanPictureFiles(doc), ["d1-p1-p.jpg", "d1-p1-r1.jpg"]);
  assert.equal(scanImageFile("d1", { id: "p1" }), "d1-p1-0.jpg");
  // New here → send. Same → nothing. Newer elsewhere → fetch. Gone from the account after syncing → deleted elsewhere.
  assert.deepEqual(planScanSync([doc], []).push, ["d1"]);
  const synced = { ...doc, cloudAt: doc.at };
  assert.deepEqual(planScanSync([synced], [{ name: "d1.json", at: "x", meta: { at: doc.at } }]), { push: [], pull: [], dropLocal: [] });
  assert.deepEqual(planScanSync([synced], [{ name: "d1.json", at: "x", meta: { at: "2026-12-24T11:00:00.000Z" } }]).pull, ["d1"]);
  assert.deepEqual(planScanSync([synced], []).dropLocal, ["d1"]);
  assert.deepEqual(planScanSync([{ ...synced, at: "2026-12-24T12:00:00.000Z" }], [{ name: "d1.json", at: "x", meta: { at: doc.at } }]).push, ["d1"]);
  assert.deepEqual(planScanSync([], [{ name: "d2.json", at: "x", meta: { at: doc.at } }, { name: "d2-p-p.jpg", at: "x" }]).pull, ["d2"]);
  // A page cropped again leaves its old picture behind; scans not known here are left alone.
  assert.deepEqual(orphanScanFiles([doc], [{ name: "d1.json", at: "" }, { name: "d1-p1-p.jpg", at: "" }, { name: "d1-p1-r0.jpg", at: "" }, { name: "d1-p1-r1.jpg", at: "" }, { name: "d9-p1-r0.jpg", at: "" }]), ["d1-p1-r0.jpg"]);
  // What's saved has no pictures and nothing device-only; reading it back is careful.
  const meta = scanMeta({ ...doc, sent: ["x"], cloudAt: "y", pages: [{ ...page, photo: "blob" } as any] });
  assert.ok(!("sent" in meta) && !("photo" in meta.pages[0]));
  assert.deepEqual(readScanMeta(JSON.parse(JSON.stringify(meta))), meta);
  assert.equal(readScanMeta({ nope: 1 }), null);
  assert.equal(readScanMeta({ id: "d", pages: [{ id: "p", corners: [1] }] })!.pages.length, 0);
});

test("Bookings reminders: which are due", () => {
  const at = Date.UTC(2026, 11, 26, 15);
  const d = { owner: 1, id: "b", at, made: at - 3 * 86400_000 };
  assert.deepEqual(dueReminders([d], at - 30 * 3600_000).guest, []);
  assert.equal(dueReminders([d], at - 23 * 3600_000).guest.length, 1);
  assert.equal(dueReminders([d], at - 23 * 3600_000).host.length, 0);
  assert.equal(dueReminders([d], at - 50 * 60_000).host.length, 1);
  assert.equal(dueReminders([{ ...d, made: at - 8 * 3600_000 }], at - 3 * 3600_000).guest.length, 1, "booked 5 h before the reminder time");
  assert.equal(dueReminders([{ ...d, made: at - 4 * 3600_000 + 60_000 }], at - 3 * 3600_000 - 30_000).guest.length, 0, "just booked: they have the confirmation");
  assert.equal(dueReminders([d], at - REMIND.late + 1000).guest.length, 0, "too late for an email");
  assert.equal(dueReminders([d], at + 1).keep.length, 0, "started: dropped");
  assert.equal(dueReminders([{ ...d, guest: true, host: true }], at - 10 * 60_000).host.length, 0);
  assert.equal(cleanConfig({}).reminders, true); assert.equal(cleanConfig({ reminders: false }).reminders, false);
});

test("Bookings reminders: the guest's email a day before, the owner's notification an hour before, once each, none after a cancel", async () => {
  const files = new Map<string, any>(); const mail: any[] = []; const told: any[] = [];
  const store = { getJson: async (p: string) => (files.has(p) ? structuredClone(files.get(p)) : null), putJson: async (p: string, v: unknown) => { files.set(p, structuredClone(v)); }, remove: async (ps: string[]) => { ps.forEach((p) => files.delete(p)); } };
  let now = zonedToUtc("2026-12-21", "08:00", "America/Denver");
  const { app, call } = fakeApp();
  const { runReminders } = registerAriseBookingsRoutes(app, auth, {
    store, siteUrl: "https://arisetodo.com", now: () => now, ownerEmail: async () => "owner@example.test",
    hubs: { busy: async () => [], addEvent: async () => {}, removeEvent: async () => {} },
    sendEmail: async (to, subject, html) => { mail.push({ to, subject, html }); }, notify: (_id, m) => { told.push(m); },
  });
  await call("PUT", "/api/bookings/me", { config: { ...emptyConfig("Ms. Kay", "America/Denver"), handle: "ms-kay" } });
  const type = (await call("GET", "/api/book/ms-kay")).body.types[0].id;
  const slots = (await call("GET", "/api/book/ms-kay/times", undefined, { query: { type } })).body.slots;
  const later = slots.find((s: any) => s.at - now > 2 * 86400_000);
  const other = slots.find((s: any) => s.at - now > 2 * 86400_000 && s.at !== later.at && s.date !== later.date);
  const b = await call("POST", "/api/book/ms-kay", { type, at: later.at, name: "Ana", email: "ana@example.test", guestZone: "America/New_York" });
  const c = await call("POST", "/api/book/ms-kay", { type, at: other.at, name: "Bo", email: "bo@example.test", guestZone: "America/New_York" });
  assert.equal(b.status, 200); assert.equal(c.status, 200);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(files.get("due.json").length, 2);
  await call("POST", `/api/book/manage/${c.body.booking.token}/cancel`, { reason: "" });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(files.get("due.json").length, 1, "a cancelled booking gets no reminder");
  mail.length = 0; told.length = 0;

  now = later.at - 23 * 3600_000;
  await runReminders();
  assert.equal(mail.length, 1); assert.equal(mail[0].to, "ana@example.test"); assert.match(mail[0].subject, /^Reminder: /); assert.match(mail[0].html, /Cancel this booking/);
  await runReminders();
  assert.equal(mail.length, 1, "once");
  now = later.at - 45 * 60_000;
  await runReminders();
  assert.equal(told.length, 1); assert.match(told[0].title, /^In 45 min: /);
  await runReminders();
  assert.equal(told.length, 1, "once");
  assert.equal(files.get("due.json").length, 0, "done: off the list");
  const list = (await call("GET", "/api/bookings/me")).body.bookings;
  assert.ok(list.find((x: any) => x.name === "Ana").remindedGuest);
});

test("Bookings reminders can be turned off, and the server checks every few minutes", async () => {
  const files = new Map<string, any>(); const mail: any[] = [];
  const store = { getJson: async (p: string) => (files.has(p) ? structuredClone(files.get(p)) : null), putJson: async (p: string, v: unknown) => { files.set(p, structuredClone(v)); }, remove: async (ps: string[]) => { ps.forEach((p) => files.delete(p)); } };
  let now = zonedToUtc("2026-12-21", "08:00", "America/Denver");
  const { app, call } = fakeApp();
  const { runReminders } = registerAriseBookingsRoutes(app, auth, { store, siteUrl: "https://x", now: () => now, hubs: { busy: async () => [], addEvent: async () => {}, removeEvent: async () => {} }, sendEmail: async (to) => { mail.push(to); } });
  await call("PUT", "/api/bookings/me", { config: { ...emptyConfig("Ms. Kay", "America/Denver"), handle: "ms-kay", reminders: false } });
  const type = (await call("GET", "/api/book/ms-kay")).body.types[0].id;
  const slot = (await call("GET", "/api/book/ms-kay/times", undefined, { query: { type } })).body.slots.find((s: any) => s.at - now > 2 * 86400_000);
  await call("POST", "/api/book/ms-kay", { type, at: slot.at, name: "Ana", email: "ana@example.test" });
  await new Promise((r) => setTimeout(r, 5));
  mail.length = 0;
  now = slot.at - 23 * 3600_000;
  await runReminders();
  assert.equal(mail.length, 0);
  assert.match(readFileSync("server/routes.ts", "utf8"), /remindEveryMs: 5 \* 60_000/);
  assert.match(readFileSync("client/src/components/bookings/BookingsApp.tsx", "utf8"), /testId="bk-reminders"/);
});
