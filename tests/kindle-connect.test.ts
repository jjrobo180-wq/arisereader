// Kindle Fridge Screen, Connect (shared/kindleConnect.ts, server/kindleLink.ts): QR sign-in, people and "Show me",
// PINs, announcements, photos, the camera still and Home buttons, and that no secret ever reaches a Kindle page.
// Run with: npx tsx --test tests/kindle-connect.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import express from "express";
import {
  ANNOUNCE_MINUTES, PIN_TRIES, activeAnnouncement, activePhoto, addPerson, announce, checkAddress, checkBody, cleanConf, cleanDevice, maskAddress,
  newDevice, pinLocked, readKindleLink, pinRight, pinWrong, pingVersion, removePerson, sharePhoto, showing, startShowing,
} from "../shared/kindleConnect";
import { CONNECT_CSS, hashPin, kindleConnect, pinMatches, qrPng, sealer } from "../server/kindleLink";
import { KINDLE_JS, applyKindle, registerKindleRoutes } from "../server/kindle";
import { applyWorkTv } from "../shared/tvActions";
import { emptyFamily } from "../shared/familyHub";
import { kindlePairFromAddress } from "../client/src/lib/tvCode";

const T = Date.parse("2027-01-02T18:00:00Z");

test("whose day is showing, and it runs out", () => {
  let d = newDevice(1);
  d = addPerson(d, { id: 1, name: "Mom" })!;
  assert.equal(startShowing(d, 2, 5, T), d, "only people added to this Kindle");
  d = addPerson(d, { id: 2, name: "Sam" })!;
  d = startShowing(d, 2, 5, T);
  assert.equal(showing(d, T + 4 * 60_000)?.name, "Sam");
  assert.equal(showing(d, T + 5 * 60_000), null, "back to the family screen after 5 minutes");
  assert.equal(startShowing(d, 2, 7, T).show!.until, T + 5 * 60_000, "only 2, 5, 10 or 15 minutes");
  assert.equal(removePerson(d, 2).show, null, "removing someone stops showing their day");
  for (let i = 3; i <= 8; i++) d = addPerson(d, { id: i, name: `P${i}` })!;
  assert.equal(addPerson(d, { id: 9, name: "Too many" }), null, "8 people at most");
});

test("PINs: hashed, checked, and locked after 5 wrong tries for 10 minutes", () => {
  const saved = hashPin("4821");
  assert.match(saved, /^[0-9a-f]{32}:[0-9a-f]{64}$/);
  assert.ok(!saved.includes("4821"));
  assert.ok(pinMatches("4821", saved) && !pinMatches("4822", saved) && !pinMatches("48211", saved));
  let d = addPerson(newDevice(1), { id: 2, name: "Sam" })!;
  for (let i = 0; i < PIN_TRIES - 1; i++) d = pinWrong(d, 2, T);
  assert.equal(pinLocked(d, 2, T), false);
  d = pinWrong(d, 2, T);
  assert.equal(pinLocked(d, 2, T + 60_000), true);
  assert.equal(pinLocked(d, 2, T + 10 * 60_000 + 1), false, "unlocked after 10 minutes");
  assert.equal(pinLocked(pinRight(d, 2), 2, T), false);
  assert.equal(cleanDevice({ ...d, people: [{ id: 2, name: "Sam", pin: "1234" }] })!.people[0].pin, "", "a plain PIN is never kept");
});

test("announcements last 30 minutes; photos their time or until taken down", () => {
  let d = announce(newDevice(1), "  Dinner's   ready!  ", "Mom", T, "a1");
  assert.equal(activeAnnouncement(d, T)?.text, "Dinner's ready!");
  assert.equal(activeAnnouncement(d, T + ANNOUNCE_MINUTES * 60_000), null);
  d = sharePhoto(d, "p1", "Sam", 10, T);
  assert.ok(activePhoto(d, T + 9 * 60_000) && !activePhoto(d, T + 10 * 60_000));
  assert.ok(activePhoto(sharePhoto(d, "p2", "Sam", 0, T), T + 365 * 86_400_000), "until it's taken down");
  const a = pingVersion(d, T), b = pingVersion(announce(d, "Again", "Mom", T, "a2"), T);
  assert.notEqual(a, b, "the Kindle's little check sees a new announcement");
  assert.equal(pingVersion(d, T), pingVersion(d, T + 1000), "and nothing new is nothing new");
});

test("camera and button addresses: https, the internet only, no passwords in them", () => {
  assert.ok(checkAddress("https://abc.ui.nabu.casa/api/camera_proxy/camera.door?token=x").ok);
  assert.ok(checkAddress("https://maker.ifttt.com/trigger/lights_on/with/key/abc").ok);
  for (const bad of ["http://maker.ifttt.com/x", "https://localhost/x", "https://192.168.1.5/x", "https://10.0.0.1/x", "https://[::1]/x", "https://homeassistant.local/x",
    "https://user:pw@host.com/x", "https://host.com:22/x", "ftp://host.com/x", "javascript:alert(1)", "https://intranet/x", ""]) assert.equal(checkAddress(bad).ok, false, bad);
  assert.equal(maskAddress("https://abc.ui.nabu.casa/api/webhook/SECRET123"), "https://abc.ui.nabu.casa/…");
  assert.ok(checkBody('{"entity_id":"light.kitchen"}').ok && checkBody("").ok && !checkBody("{oops").ok);
  assert.equal(cleanConf({ buttons: Array.from({ length: 12 }, (_, i) => ({ id: `b${i}`, name: "x", url: "enc" })) }).buttons.length, 8);
});

test("secrets are sealed (AES-GCM) and a changed one doesn't open", () => {
  const s = sealer("test-secret");
  const sealed = s.seal("https://x.com/api/webhook/SECRET");
  assert.ok(!sealed.includes("SECRET"));
  assert.equal(s.open(sealed), "https://x.com/api/webhook/SECRET");
  assert.equal(s.open(sealed.slice(0, -2) + "AA"), "");
  assert.equal(sealer("other").open(sealed), "");
  assert.equal(sealer("").ready, false);
});

test("the QR code is a real PNG the old Kindle browser shows", () => {
  const png = qrPng("https://arisetodo.com/tv?code=K7QX2M");
  assert.match(png, /^data:image\/png;base64,/);
  const bytes = Buffer.from(png.split(",")[1], "base64");
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.ok(bytes.length < 4000, "small");
});

test("Siri links and the Kindle's Show-me address are read right", () => {
  assert.deepEqual(readKindleLink("arisetodo://kindle?do=add&text=oat%20milk"), { do: "add", text: "oat milk" });
  assert.deepEqual(readKindleLink("arisetodo://kindle?do=announce&text=Dinner!"), { do: "announce", text: "Dinner!" });
  assert.equal(readKindleLink("arisetodo://kindle?do=delete&text=x"), null);
  assert.equal(readKindleLink("arisetodo://kindle?do=add&text=%20"), null);
  assert.equal(kindlePairFromAddress({ search: "", hash: "#/tv?code=k%3AbcdfGHJKLM" }), "BCDFGHJKLM");
  assert.equal(kindlePairFromAddress({ search: "?k=BCDFGHJKLM", hash: "#/tv" }), "BCDFGHJKLM");
  assert.equal(kindlePairFromAddress({ search: "", hash: "#/tv?code=K7QX2M" }), "");
});

test("Connect's Kindle styles keep the 2011 browser's rules, and the page script still does", () => {
  assert.doesNotMatch(CONNECT_CSS, /flex|grid|calc\(|var\(|\drem|\d(vw|vh)|transition|animation|shadow/);
  assert.doesNotMatch(KINDLE_JS, /=>|\b(let|const|class)\s|`|fetch\(|classList|\.closest|Promise/);
  assert.match(KINDLE_JS, /\/kindle\/ping/);
});

/* ---------------- on a Kindle and a phone, together ---------------- */
const UA = "Mozilla/5.0 (X11; U; Linux armv7l like Android; en-us) AppleWebKit/531.2+ (KHTML, like Gecko) Version/5.0 Safari/533.2+ Kindle/3.0+";
async function world() {
  const app = express();
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json({ limit: "3mb" }));
  let now = T;
  const kv = new Map<string, string>();
  const hooks: { method: string; url: string; body: string }[] = [];
  const life = { version: 2, lists: [{ id: "l1", name: "Home", color: "#112233" }], tasks: [{ id: "t1", title: "Family thing", notes: "", listId: "l1", assignee: "", due: "2027-01-02", time: "", priority: "normal", repeat: "none", done: false, createdAt: "2026-12-01" }],
    family: { ...emptyFamily(), groceries: [] } };
  const sams = { ...life, tasks: [{ ...life.tasks[0], id: "s1", title: "Sam's own thing" }] };
  const connect = kindleConnect({
    store: { get: async (k) => kv.get(k) || "", set: async (k, v) => { kv.set(k, v); } }, secret: "test-secret", now: () => now,
    fetchImage: async (url) => (url.includes("cam.example.com") ? { type: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]) } : null),
    callHook: async (method, url, body) => { hooks.push({ method, url, body }); return true; },
  });
  const users: Record<string, any> = { mom: { id: 1, role: "todo", displayName: "Mom Smith" }, sam: { id: 2, role: "todo", displayName: "Sam Smith" } };
  connect.registerApi(app, (req: any, res: any, next: any) => { const u = users[String(req.headers.authorization || "").replace("Bearer ", "")]; if (!u) return res.status(401).end(); req.user = u; next(); });
  registerKindleRoutes(app, {
    signIn: async () => ({ status: 401, body: {} }),
    session: async (t) => (t === "tok" ? { user: users.mom } : null), endSession: async () => {},
    link: { start: () => ({ code: "K7QX2M", poll: "secret" }), poll: () => ({ status: "waiting" }) },
    read: { life: async (id) => ({ workspace: id === 2 ? sams : life }), family: async () => null, work: async () => ({ workspace: {} }) },
    changeLife: async (_i, a, d) => { const o = applyKindle(JSON.parse(JSON.stringify(life)), a, d, new Date(now).toISOString(), () => "n"); return "error" in o ? { ok: false, message: o.error } : { ok: true, message: o.message }; },
    changeFamily: async () => null, changeWork: async (_i, a, d) => { const o = applyWorkTv({}, a as any, d, "", () => "n"); return "error" in o ? { ok: false, message: o.error } : { ok: true, message: "" }; },
    now: () => now, settings: async () => null, connect,
  });
  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const jar = new Map<string, string>([["arise_kindle", "tok"], ["arise_kindle_auto", "America/Denver"]]);
  const kindle = async (path: string, form?: Record<string, string>) => {
    const res = await fetch(base + path, { method: form ? "POST" : "GET", redirect: "manual", body: form ? new URLSearchParams(form) : undefined, headers: { "user-agent": UA, host: "arisetodo.com", cookie: [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ") } });
    for (const c of res.headers.getSetCookie()) { const [kvp] = c.split(";"), i = kvp.indexOf("="); if (/Max-Age=0/.test(c)) jar.delete(kvp.slice(0, i)); else jar.set(kvp.slice(0, i), decodeURIComponent(kvp.slice(i + 1))); }
    return { status: res.status, to: res.headers.get("location"), text: res.headers.get("content-type")?.startsWith("image") ? "" : await res.text(), type: res.headers.get("content-type"), csp: res.headers.get("content-security-policy") };
  };
  const phone = async (who: string, path: string, method = "GET", body?: unknown) => {
    const res = await fetch(`${base}/api/kindle-link/${path}`, { method, headers: { authorization: `Bearer ${who}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return { kindle, phone, kv, hooks, jar, tick: (ms: number) => { now += ms; }, close: () => server.close() };
}
const key = (html: string) => /name="k" value="([^"]+)"/.exec(html)![1];
const pairIn = (html: string) => /data-k="([A-Z0-9]{10})"/.exec(html)?.[1];

test("signing in: a QR code, a code to type, or a password", async () => {
  const w = await world();
  try {
    w.jar.delete("arise_kindle");
    const page = await w.kindle("/kindle/code");
    assert.match(page.text, /<img alt="QR code[^"]*" src="data:image\/png;base64,/);
    assert.match(page.text, /K7QX2M/);
    assert.match(page.csp!, /img-src 'self' data:/);
    assert.match((await w.kindle("/kindle")).text, /name="password"/);
  } finally { w.close(); }
});

test("Show me: a family member scans, their day shows for a few minutes, then the family screen comes back", async () => {
  const w = await world();
  try {
    const fam = await w.kindle("/kindle/fridge");
    assert.match(fam.text, /Family thing/);
    const pair = pairIn(fam.text);
    assert.ok(pair, "the Show-me code is on the family screen");
    const info = await w.phone("sam", "pair", "POST", { pair });
    assert.equal(info.body.added, false);
    assert.equal((await w.phone("sam", "show", "POST", { pair })).status, 200);
    const mine = await w.kindle("/kindle");
    assert.match(mine.text, /Sam&#39;s own thing/);
    assert.match(mine.text, /Showing Sam's day until/);
    assert.doesNotMatch(mine.text, /Family thing/);
    w.tick(5 * 60_000 + 1);
    assert.match((await w.kindle("/kindle")).text, /Family thing/, "back after 5 minutes");
    // Now Sam's face is on the fridge screen; tapping it shows Sam's day again.
    const again = await w.kindle("/kindle/fridge");
    assert.match(again.text, /class="kc-face"[^>]*><b>S<\/b>Sam/);
    assert.equal((await w.kindle("/kindle/connect/me?to=1")).status, 303);
    assert.match((await w.kindle("/kindle")).text, /Sam&#39;s own thing/);
    assert.equal((await w.kindle("/kindle/connect/family")).status, 303);
    assert.match((await w.kindle("/kindle")).text, /Family thing/);
    assert.equal((await w.phone("sam", "pair", "POST", { pair: "BCDFGHJKLM" })).status, 404, "a made-up code doesn't work");
  } finally { w.close(); }
});

test("a PIN guards a person's day, and 5 wrong tries lock it", async () => {
  const w = await world();
  try {
    const pair = pairIn((await w.kindle("/kindle/fridge")).text)!;
    await w.phone("sam", "join", "POST", { pair });
    const id = (await w.phone("sam", "mine")).body.kindles[0].id;
    assert.equal((await w.phone("sam", "pin", "POST", { id, pin: "12a4" })).status, 400);
    assert.equal((await w.phone("sam", "pin", "POST", { id, pin: "4821" })).status, 200);
    assert.ok(![...w.kv.values()].some((v) => v.includes('"pin":"4821"')), "the PIN itself is never saved");
    const ask = await w.kindle("/kindle/connect/me?to=1");
    assert.match(ask.text, /Type your 4-digit PIN/);
    const k = key(ask.text);
    assert.equal((await w.kindle("/kindle/connect/me", { k, to: "1", pin: "0000" })).status, 403);
    assert.equal((await w.kindle("/kindle/connect/me", { k, to: "1", pin: "4821" })).status, 303);
    assert.match((await w.kindle("/kindle")).text, /Sam&#39;s own thing/);
    await w.kindle("/kindle/connect/family");
    for (let i = 0; i < 5; i++) await w.kindle("/kindle/connect/me", { k, to: "1", pin: "0000" });
    assert.equal((await w.kindle("/kindle/connect/me", { k, to: "1", pin: "4821" })).status, 429, "locked, even with the right PIN");
    assert.equal((await w.kindle("/kindle/connect/me", { k: "wrong", to: "1", pin: "4821" })).status, 303, "and a form without the page key does nothing");
  } finally { w.close(); }
});

test("announce from the phone: huge on the Kindle until OK; the little check sees it", async () => {
  const w = await world();
  try {
    await w.kindle("/kindle");
    const before = (await w.kindle("/kindle/ping")).text;
    assert.equal((await w.phone("mom", "announce", "POST", { text: "Dinner's ready!" })).body.sent, 1);
    assert.notEqual((await w.kindle("/kindle/ping")).text, before);
    const page = await w.kindle("/kindle/tasks");
    assert.match(page.text, /class="kc-ann"[\s\S]*Dinner&#39;s ready![\s\S]*From Mom/);
    await w.kindle("/kindle/connect/ok", { k: key(page.text), what: "ann", back: "/kindle" });
    assert.doesNotMatch((await w.kindle("/kindle")).text, /class="kc-ann"/);
    assert.equal((await w.phone("sam", "announce", "POST", { text: "hi" })).status, 404, "only people on a Kindle announce on it");
  } finally { w.close(); }
});

test("camera and Home buttons: addresses stay on the server, never on the Kindle", async () => {
  const w = await world();
  try {
    await w.kindle("/kindle");
    assert.equal((await w.phone("mom", "camera", "PUT", { name: "Front door", url: "http://cam.example.com/snap" })).status, 400);
    const cam = await w.phone("mom", "camera", "PUT", { name: "Front door", url: "https://cam.example.com/snap.jpg?token=CAMSECRET" });
    assert.equal(cam.body.camera.where, "https://cam.example.com/…");
    const btn = await w.phone("mom", "button", "PUT", { name: "Kitchen lights", icon: "bulb", method: "POST", url: "https://maker.ifttt.com/trigger/on/with/key/HOOKSECRET", body: '{"a":1}' });
    assert.equal(btn.status, 200);
    assert.ok(![...w.kv.values()].some((v) => /CAMSECRET|HOOKSECRET/.test(v)), "saved encrypted");
    assert.ok(!JSON.stringify((await w.phone("mom", "conf")).body).match(/CAMSECRET|HOOKSECRET/), "the phone gets them masked");
    const fam = await w.kindle("/kindle/fridge");
    assert.match(fam.text, /src="\/kindle\/camera\.jpg\?t=\d+"/);
    assert.match(fam.text, /Kitchen lights/);
    assert.doesNotMatch(fam.text, /CAMSECRET|HOOKSECRET|cam\.example|ifttt/);
    const img = await w.kindle("/kindle/camera.jpg?t=1");
    assert.equal(img.type, "image/jpeg");
    const press = await w.kindle("/kindle/connect/press", { k: key(fam.text), id: btn.body.buttons[0].id, back: "/kindle/fridge" });
    assert.equal(press.to, "/kindle/fridge?r=ok");
    assert.deepEqual(w.hooks[0], { method: "POST", url: "https://maker.ifttt.com/trigger/on/with/key/HOOKSECRET", body: '{"a":1}' });
    await w.phone("mom", "show", "PUT", { show: { home: false } });
    assert.doesNotMatch((await w.kindle("/kindle/fridge")).text, /Kitchen lights/, "turned off on the phone");
  } finally { w.close(); }
});

test("a shared photo shows full screen, then as a card; signing out forgets the Kindle", async () => {
  const w = await world();
  try {
    await w.kindle("/kindle");
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(300, 7)]).toString("base64");
    assert.equal((await w.phone("mom", "photo", "POST", { jpeg: "bm90IGEgcGhvdG8=", minutes: 10 })).status, 400);
    assert.equal((await w.phone("mom", "photo", "POST", { jpeg, minutes: 10 })).body.sent, 1);
    const full = await w.kindle("/kindle/fridge");
    assert.match(full.text, /Shared by Mom/);
    assert.match(full.text, /Show my day/);
    assert.equal((await w.kindle(`/kindle/photo.jpg?p=x`)).type, "image/jpeg");
    await w.kindle("/kindle/connect/ok", { k: key(full.text), what: "photo", back: "/kindle/fridge" });
    const after = await w.kindle("/kindle/fridge");
    assert.match(after.text, /Family thing/);
    assert.match(after.text, /class="kc-pic"><img/, "then a card");
    w.tick(10 * 60_000 + 1);
    assert.doesNotMatch((await w.kindle("/kindle/fridge")).text, /Shared by/);
    await w.kindle("/kindle/signout", { k: key(after.text) });
    assert.equal((await w.phone("mom", "mine")).body.kindles.length, 0);
  } finally { w.close(); }
});
