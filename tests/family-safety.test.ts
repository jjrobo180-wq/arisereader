// Arise Family Safety (Dec 11, 2026): live location sharing in the family, arrival and departure alerts for saved
// places, driving reports and SOS. These cover the rules (shared/familySafety.ts), the server side
// (server/familySafety.ts, with an in-memory store), the Plugin Store and hub wiring, and the iPhone setup.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyFix, cleanFix, distanceM, emptyMember, placesAt, setSharing, stepDrive, alertFor, sayDistance, miles,
  LOCATION_ALWAYS_REASON, SAFETY_URL, type SafetyFix, type SafetyPlace,
} from "../shared/familySafety";
import { safetyView, safetySettings, safetyLocation, safetyPlaces, safetySos, safetyForget, safetyInvite, safetyGuests, linkView, linkLocation, linkStop, type SafetyDeps } from "../server/familySafety";
import { linkPage } from "../server/familySafetyLink";
import { inviteMessage } from "../shared/familySafety";
import { createMemoryKv } from "../server/fitKv";
import { PLUGINS, pluginTier } from "../shared/pluginStore";
import { FAMILY_SECTIONS, TOGGLEABLE } from "../shared/familyHub";
import { HUB_TABS, WORK_ADD_ON_TABS } from "../shared/teacherHub";

const T0 = Date.UTC(2026, 11, 11, 15, 0, 0);
const HOME: SafetyPlace = { id: "home", name: "Home", lat: 39.7392, lng: -104.9903, radius: 150 };
const SCHOOL: SafetyPlace = { id: "school", name: "School", lat: 39.7492, lng: -104.9903, radius: 200 }; // ~1.1 km north
let n = 0;
const id = () => `id${++n}`;
const fix = (lat: number, lng: number, at: number, extra: Partial<SafetyFix> = {}): SafetyFix => ({ lat, lng, acc: 15, speed: 0, at, battery: 0.8, ...extra });
const north = (m: number) => HOME.lat + m / 111_320;

test("distance is right to within a few meters", () => {
  const d = distanceM(HOME, SCHOOL);
  assert.ok(Math.abs(d - 1112) < 5, `got ${d}`);
  assert.equal(sayDistance(80), "260 ft");
  assert.equal(miles(16.09344), 10);
});

test("cleanFix keeps good readings and drops bad ones", () => {
  assert.equal(cleanFix({ lat: 200, lng: 0 }, T0), null);
  assert.equal(cleanFix({ lat: 1, lng: 1, at: T0 + 3600_000 }, T0), null, "from the future");
  const f = cleanFix({ lat: 39.1234567, lng: -104.1, speed: -1, battery: 3 }, T0)!;
  assert.equal(f.lat, 39.123457);
  assert.equal(f.speed, null);
  assert.equal(f.battery, null);
  assert.equal(f.at, T0);
});

test("places: arriving needs to be clearly inside, leaving clearly outside", () => {
  assert.deepEqual(placesAt(fix(HOME.lat, HOME.lng, T0), [HOME], []), ["home"]);
  // At the edge: not counted as arriving, but someone already inside isn't counted as leaving.
  const edge = fix(north(160), HOME.lng, T0);
  assert.deepEqual(placesAt(edge, [HOME], []), []);
  assert.deepEqual(placesAt(edge, [HOME], ["home"]), ["home"]);
  assert.deepEqual(placesAt(fix(north(400), HOME.lng, T0), [HOME], ["home"]), []);
  // A very rough reading doesn't count as arriving.
  assert.deepEqual(placesAt(fix(HOME.lat, HOME.lng, T0, { acc: 2000 }), [HOME], []), []);
});

test("applyFix sends arrive and leave, and nothing while sharing is off", () => {
  let m = emptyMember();
  assert.deepEqual(applyFix(m, fix(HOME.lat, HOME.lng, T0), 7, [HOME], id).events, [], "not sharing: nothing kept");
  assert.equal(applyFix(m, fix(HOME.lat, HOME.lng, T0), 7, [HOME], id).member.fix, null);
  m = setSharing(m, true);
  let r = applyFix(m, fix(HOME.lat, HOME.lng, T0), 7, [HOME, SCHOOL], id);
  assert.deepEqual(r.events.map((e) => [e.kind, e.placeName]), [["arrive", "Home"]]);
  r = applyFix(r.member, fix(SCHOOL.lat, SCHOOL.lng, T0 + 600_000), 7, [HOME, SCHOOL], id);
  assert.deepEqual(r.events.map((e) => [e.kind, e.placeName]), [["leave", "Home"], ["arrive", "School"]]);
  // A late, older reading doesn't move anyone back.
  const old = applyFix(r.member, fix(HOME.lat, HOME.lng, T0 + 300_000), 7, [HOME, SCHOOL], id);
  assert.deepEqual(old.events, []);
  assert.deepEqual(old.member.inside, ["school"]);
  // Turning sharing off forgets where they were.
  const off = setSharing(r.member, false);
  assert.equal(off.fix, null);
  assert.deepEqual(off.inside, []);
});

test("drives: start when moving fast, count hard brakes, end after four slow minutes", () => {
  let s = stepDrive(null, fix(HOME.lat, HOME.lng, T0, { speed: 3 }), "Home", id);
  assert.equal(s.drive, null, "walking speed doesn't start a drive");
  s = stepDrive(null, fix(HOME.lat, HOME.lng, T0, { speed: 15 }), "Home", id);
  assert.ok(s.drive);
  let t = T0, lat = HOME.lat;
  for (let i = 0; i < 30; i++) { t += 10_000; lat += 150 / 111_320; s = stepDrive(s.drive, fix(lat, HOME.lng, t, { speed: 15 }), undefined, id); }
  // Hard brake: 15 m/s to 5 m/s in 2 seconds.
  t += 2_000; lat += 20 / 111_320; s = stepDrive(s.drive, fix(lat, HOME.lng, t, { speed: 5 }), undefined, id);
  assert.equal(s.drive!.hardBrakes, 1);
  // Stopped at School for more than four minutes.
  for (let i = 0; i < 6; i++) { t += 60_000; s = stepDrive(s.drive, fix(lat, HOME.lng, t, { speed: 0 }), "School", id); if (s.done) break; }
  assert.equal(s.drive, null);
  assert.ok(s.done);
  assert.equal(s.done!.from, "Home");
  assert.equal(s.done!.to, "School");
  assert.equal(s.done!.hardBrakes, 1);
  assert.ok(s.done!.km > 4 && s.done!.km < 5.5, `km ${s.done!.km}`);
  assert.equal(s.done!.topKph, 54);
});

test("alerts read plainly and open Family Safety; drives send none", () => {
  assert.deepEqual(alertFor({ id: "a", kind: "arrive", userId: 1, at: T0, placeName: "School" }, "Mia"), { title: "Mia got to School", body: "Mia arrived at School." });
  assert.equal(alertFor({ id: "d", kind: "drive", userId: 1, at: T0 }, "Mia"), null);
  const sos = alertFor({ id: "s", kind: "sos", userId: 1, at: T0 }, "Mia")!;
  assert.match(sos.title, /SOS/);
  assert.equal(SAFETY_URL, "/#/familyhub?go=safety");
});

function setup() {
  const kv = createMemoryKv();
  const sent: { to: number; title: string; body: string; url: string }[] = [];
  let now = T0;
  const family = { ownerId: 1, name: "The Carters", members: [{ id: 1, name: "Dana" }, { id: 2, name: "Mia" }, { id: 3, name: "Leo" }] };
  const deps: SafetyDeps = {
    kv,
    family: async (u) => (family.members.some((m) => m.id === u) ? family : null),
    notify: async (to, m) => { sent.push({ to, ...m }); },
    now: () => now,
  };
  return { deps, sent, tick: (ms: number) => { now += ms; return now; }, nowAt: () => now };
}

test("server: nobody's location is kept or shown until they turn sharing on", async () => {
  const { deps } = setup();
  const r = await safetyLocation(deps, 2, { lat: HOME.lat, lng: HOME.lng, at: T0 });
  assert.deepEqual(r.body, { sharing: false }, "the phone is told to stop");
  let v = await safetyView(deps, 1);
  const mia = v.body.members.find((m: any) => m.id === 2);
  assert.equal(mia.sharing, false);
  assert.equal(mia.fix, null);
  await safetySettings(deps, 2, { sharing: true });
  await safetyLocation(deps, 2, { lat: HOME.lat, lng: HOME.lng, at: T0 });
  v = await safetyView(deps, 1);
  assert.equal(v.body.members.find((m: any) => m.id === 2).fix.lat, HOME.lat);
  // Turning it off hides it again at once.
  await safetySettings(deps, 2, { sharing: false });
  v = await safetyView(deps, 1);
  assert.equal(v.body.members.find((m: any) => m.id === 2).fix, null);
  // Someone outside the family sees nothing of it: just their own circle, with only them in it.
  const out = await safetyView(deps, 99);
  assert.equal(out.status, 200); assert.equal(out.body.solo, true);
  assert.deepEqual(out.body.members.map((m: any) => m.id), [99]); assert.deepEqual(out.body.guests, []);
});

test("server: arrival alerts go to the others who left alerts on", async () => {
  const { deps, sent, tick } = setup();
  await safetyPlaces(deps, 1, { place: { name: "School", lat: SCHOOL.lat, lng: SCHOOL.lng, radius: 200 } });
  await safetySettings(deps, 3, { alerts: false });
  await safetySettings(deps, 2, { sharing: true });
  await safetyLocation(deps, 2, { fixes: [{ lat: HOME.lat, lng: HOME.lng, at: tick(0) }, { lat: SCHOOL.lat, lng: SCHOOL.lng, at: tick(600_000) }] });
  assert.deepEqual(sent.map((s) => [s.to, s.title]), [[1, "Mia got to School"]], "Leo turned alerts off; Mia isn't told about herself");
  assert.equal(sent[0].url, SAFETY_URL);
});

test("server: drives are private unless the driver shows them", async () => {
  const { deps, tick } = setup();
  await safetySettings(deps, 2, { sharing: true });
  let lat = HOME.lat;
  const fixes = [{ lat, lng: HOME.lng, at: tick(0), speed: 15 }];
  for (let i = 0; i < 30; i++) { lat += 150 / 111_320; fixes.push({ lat, lng: HOME.lng, at: tick(10_000), speed: 15 }); }
  for (let i = 0; i < 6; i++) fixes.push({ lat, lng: HOME.lng, at: tick(60_000), speed: 0 });
  await safetyLocation(deps, 2, { fixes });
  assert.equal((await safetyView(deps, 2)).body.members.find((m: any) => m.id === 2).drives.length, 1, "Mia sees her own drive");
  assert.equal((await safetyView(deps, 1)).body.members.find((m: any) => m.id === 2).drives.length, 0, "Dana doesn't, yet");
  await safetySettings(deps, 2, { shareDrives: true });
  assert.equal((await safetyView(deps, 1)).body.members.find((m: any) => m.id === 2).drives.length, 1);
});

test("server: places are capped at 20 and can be removed", async () => {
  const { deps } = setup();
  for (let i = 0; i < 20; i++) assert.equal((await safetyPlaces(deps, 2, { place: { name: `P${i}`, lat: 39 + i / 100, lng: -105 } })).status, 200);
  assert.equal((await safetyPlaces(deps, 2, { place: { name: "One more", lat: 40, lng: -105 } })).status, 409);
  assert.equal((await safetyPlaces(deps, 2, { place: { name: "", lat: 40, lng: -105 } })).status, 400);
  const first = (await safetyView(deps, 1)).body.places[0];
  const r = await safetyPlaces(deps, 3, { remove: first.id });
  assert.equal(r.body.places.length, 19);
});

test("server: SOS tells everyone else with where I am, and I'm safe clears it", async () => {
  const { deps, sent } = setup();
  const r = await safetySos(deps, 3, { fix: { lat: HOME.lat, lng: HOME.lng }, note: "Car broke down" });
  assert.equal(r.body.told, 2);
  assert.deepEqual(sent.map((s) => s.to).sort(), [1, 2]);
  assert.ok(sent.every((s) => /SOS/.test(s.title)));
  assert.equal((await safetyView(deps, 1)).body.members.find((m: any) => m.id === 3).sos.note, "Car broke down");
  sent.length = 0;
  await safetySos(deps, 3, { safe: true });
  assert.equal((await safetyView(deps, 1)).body.members.find((m: any) => m.id === 3).sos, null);
  assert.deepEqual(sent.map((s) => s.to).sort(), [1, 2]);
});

test("server: delete my data forgets everything", async () => {
  const { deps } = setup();
  await safetySettings(deps, 2, { sharing: true });
  await safetyLocation(deps, 2, { lat: HOME.lat, lng: HOME.lng });
  await safetyForget(deps, 2);
  const mia = (await safetyView(deps, 1)).body.members.find((m: any) => m.id === 2);
  assert.equal(mia.sharing, false);
  assert.equal(mia.fix, null);
});

test("a premium plugin in the Plugin Store, in every hub", () => {
  for (const pid of ["life-safety", "work-safety"]) {
    const p = PLUGINS.find((x) => x.id === pid);
    assert.ok(p, pid);
    assert.equal(pluginTier(p!), "premium", `${pid} is premium`);
    assert.doesNotMatch(p!.description ?? "", /calls? (911|emergency services) for you/i);
  }
  assert.ok((FAMILY_SECTIONS as readonly string[]).includes("safety") && (TOGGLEABLE as readonly string[]).includes("safety"), "LifeHub and FamilyHub");
  assert.ok((HUB_TABS as readonly string[]).includes("safety") && (WORK_ADD_ON_TABS as readonly string[]).includes("safety"), "WorkHub");
  const life = readFileSync("client/src/components/family-hub/lifeApps.tsx", "utf8");
  const work = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.match(life, /safety: \(p\) => <FamilySafety/);
  assert.match(work, /tab === "safety" && <FamilySafety inHub/);
});

test("the screen says plainly that SOS doesn't call 911, and has its own dark colors", () => {
  const ui = readFileSync("client/src/components/family-hub/FamilySafety.tsx", "utf8");
  assert.match(ui, /It does not call 911 or contact emergency services/);
  assert.match(ui, /href="tel:911"/);
  const css = readFileSync("client/src/components/family-hub/familySafety.css", "utf8");
  assert.match(css, /\.todo-night \.fsafe/);
  assert.match(css, /\.hub-night \.fsafe/);
  assert.match(css, /\.hub-look \.fsafe/);
});

test("iPhone: honest Always reason, no location background mode, and the plugin is installed", () => {
  const py = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  const m = py.match(/ALWAYS_REASON = \(?\s*"([^"]+)"/);
  assert.ok(m, "ALWAYS_REASON in configure-ios.py");
  assert.equal(m![1], LOCATION_ALWAYS_REASON);
  assert.match(py, /NSLocationAlwaysAndWhenInUseUsageDescription/);
  const pkg = JSON.parse(readFileSync("arisetodo/ios-app/package.json", "utf8"));
  assert.equal(pkg.dependencies["arise-location"], "file:../../native/arise-location");
  const swift = readFileSync("native/arise-location/ios/Sources/AriseLocationPlugin/AriseLocationPlugin.swift", "utf8");
  assert.match(swift, /jsName = "AriseLocation"/);
  // App Review 2.5.4: no continuous background updates; significant changes and the family's places wake the app.
  assert.doesNotMatch(swift, /allowsBackgroundLocationUpdates\s*=\s*(true|always)/);
  assert.match(swift, /startMonitoringSignificantLocationChanges/);
  for (const method of ["start", "stop", "status", "setPlaces", "openSettings"]) assert.match(swift, new RegExp(`CAPPluginMethod\\(name: "${method}"`));
  assert.match(readFileSync("arisetodo/ios-app/PrivacyInfo.xcprivacy", "utf8"), /NSPrivacyCollectedDataTypePreciseLocation/);
});

test("configure-ios.py takes out the location background mode and keeps the others", () => {
  try { execFileSync("python3", ["-c", "import plistlib"]); } catch { return; } // no Python here: the check above still covers the text
  const dir = mkdtempSync(join(tmpdir(), "fsafe-"));
  const plist = join(dir, "Info.plist");
  writeFileSync(plist, `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>UIBackgroundModes</key><array><string>remote-notification</string><string>location</string></array></dict></plist>`);
  execFileSync("python3", ["arisetodo/ios-app/configure-ios.py", plist], { stdio: "pipe" });
  const out = JSON.parse(execFileSync("python3", ["-c", "import plistlib,json,sys; d=plistlib.load(open(sys.argv[1],'rb')); print(json.dumps({'modes': d['UIBackgroundModes'], 'always': d['NSLocationAlwaysAndWhenInUseUsageDescription']}))", plist]).toString());
  assert.deepEqual(out.modes, ["remote-notification"]);
  assert.equal(out.always, LOCATION_ALWAYS_REASON);
});

// The owner (Dec 29, 2026): "u can't add people. i want to be able to send a message with link & the person receiving
// shouldn't have to log in, the map isn't real, the entire plugin is complicated".
test("server: someone added by link sees where the sender is, with no sign-in, and can share back", async () => {
  const { deps, sent, tick } = setup();
  const r = await safetyInvite(deps, 1, { name: "Grandma Jo" });
  assert.equal(r.status, 200); const token: string = r.body.token;
  assert.match(token, /^[A-Za-z0-9_-]{20,64}$/);
  // Only a hash of the secret is kept.
  const fam: any = await deps.kv.get("family_safety_family_1");
  assert.equal(fam.guests[0].name, "Grandma Jo"); assert.notEqual(fam.guests[0].key, token); assert.ok(!JSON.stringify(fam).includes(token));
  // The sender isn't sharing yet: the link says so, and shows no spot.
  let v = await linkView(deps, token);
  assert.equal(v.status, 200); assert.equal(v.body.from, "Dana"); assert.equal(v.body.them, null);
  await safetySettings(deps, 1, { sharing: true });
  await safetyLocation(deps, 1, { lat: HOME.lat, lng: HOME.lng, at: tick(1000) });
  v = await linkView(deps, token);
  assert.equal(v.body.them.lat, HOME.lat);
  // Grandma shares back: everyone in the family sees her, and Dana is told once.
  assert.equal((await linkLocation(deps, token, { lat: 40.1, lng: -75.2, acc: 20 })).status, 200);
  const seen = await safetyView(deps, 2);
  assert.equal(seen.body.guests[0].sharing, true); assert.equal(seen.body.guests[0].fix.lat, 40.1);
  assert.equal(sent.filter((m) => m.to === 1 && /Grandma Jo is sharing/.test(m.title)).length, 1);
  tick(20_000); await linkLocation(deps, token, { lat: 40.2, lng: -75.2 });
  assert.equal(sent.filter((m) => /Grandma Jo is sharing/.test(m.title)).length, 1, "told only the first time");
  // She stops: her spot is gone.
  await linkStop(deps, token);
  assert.equal((await safetyView(deps, 1)).body.guests[0].fix, null);
  // A wrong or old link shows nothing.
  assert.equal((await linkView(deps, "x".repeat(24))).status, 404);
  assert.equal((await linkView(deps, "bad token!")).status, 404);
  const renewed = await safetyGuests(deps, 1, { renew: fam.guests[0].id });
  assert.equal((await linkView(deps, token)).status, 404, "a new link stops the old one");
  assert.equal((await linkView(deps, renewed.body.token)).status, 200);
  await safetyGuests(deps, 1, { remove: fam.guests[0].id });
  assert.equal((await linkView(deps, renewed.body.token)).status, 404);
  assert.deepEqual((await safetyView(deps, 1)).body.guests, []);
});

test("server: it works without a FamilyHub family, and links name who sent them", async () => {
  const { deps } = setup();
  const r = await safetyInvite(deps, 50, { name: "Sam", fromName: "Jermaine" });
  const v = await linkView(deps, r.body.token);
  assert.equal(v.body.from, "Jermaine");
  const mine = await safetyView(deps, 50);
  assert.equal(mine.body.solo, true); assert.equal(mine.body.guests[0].name, "Sam");
  assert.equal((await safetyInvite(deps, 50, { name: "  " })).status, 400);
});

test("the link page needs no sign-in, keeps the secret out of its text and asks before sharing", () => {
  const html = linkPage("SECRETSECRETSECRETSECRET");
  assert.ok(!html.includes("SECRETSECRET"));
  assert.match(html, /location\.pathname\.split\("\/"\)\.pop\(\)/);
  assert.match(html, /\/api\/safety-link\//); assert.match(html, /tile\.openstreetmap\.org/); assert.match(html, /© <a href="https:\/\/www\.openstreetmap\.org\/copyright"/);
  assert.match(html, /\$\("share"\)\.onclick=function\(\)\{/, "location only after a tap");
  assert.doesNotMatch(html, /Authorization|localStorage|cookie/i);
  const msg = inviteMessage("Grandma Jo", "Dana", "https://arisetodo.com/where/abc");
  assert.match(msg, /^Grandma, /); assert.match(msg, /https:\/\/arisetodo\.com\/where\/abc/); assert.match(msg, /No app or sign-in needed/);
});

test("the plugin is one screen with a real map, Add someone, and Places, Drives and SOS as buttons", () => {
  const src = readFileSync(new URL("../client/src/components/family-hub/FamilySafety.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /role="tablist"/); assert.doesNotMatch(src, /function Radar/);
  assert.match(src, /data-testid="safety-add-person"/); assert.match(src, /data-testid="safety-map"/);
  assert.match(src, /appleMapPicture\(/); assert.match(src, /tile\.openstreetmap\.org/);
  for (const id of ["places", "drives", "sos"]) assert.match(src, new RegExp(`data-testid="safety-open-${id}"`));
  const swift = readFileSync(new URL("../native/arise-location/ios/Sources/AriseLocationPlugin/AriseLocationPlugin.swift", import.meta.url), "utf8");
  assert.match(swift, /CAPPluginMethod\(name: "snapshot"/); assert.match(swift, /MKMapSnapshotter\(options: options\)/); assert.match(swift, /import MapKit/);
});

// The owner (Dec 29, 2026): "i cant see the phone battery and other features of my family with the link".
test("server: the link shows the sender's battery, place and driving, and family members only if they chose to be seen", async () => {
  const { deps, tick } = setup();
  await safetyPlaces(deps, 1, { place: { name: "Home", lat: HOME.lat, lng: HOME.lng, radius: 150 } });
  const r = await safetyInvite(deps, 1, { name: "Grandma Jo" });
  for (const id of [1, 2]) { await safetySettings(deps, id, { sharing: true }); await safetyLocation(deps, id, { lat: HOME.lat, lng: HOME.lng, at: tick(1000), battery: 0.42 }); }
  let v = await linkView(deps, r.body.token);
  assert.equal(v.body.people.length, 1, "Mia didn't choose to be seen on links");
  assert.equal(v.body.people[0].name, "Dana"); assert.equal(v.body.people[0].battery, 0.42); assert.equal(v.body.people[0].place, "Home"); assert.equal(v.body.people[0].driving, false);
  const s = await safetySettings(deps, 2, { linkVisible: true });
  assert.equal(s.body.settings.linkVisible, true);
  v = await linkView(deps, r.body.token);
  assert.deepEqual(v.body.people.map((p: any) => p.name), ["Dana", "Mia"]);
  await safetySettings(deps, 2, { sharing: false });
  v = await linkView(deps, r.body.token);
  assert.deepEqual(v.body.people.map((p: any) => p.name), ["Dana"], "nobody shows who isn't sharing");
  // The person with the link sends their battery too, where their browser can tell.
  await linkLocation(deps, r.body.token, { lat: 40.1, lng: -75.2, battery: 0.8 });
  assert.equal((await safetyView(deps, 1)).body.guests[0].fix.battery, 0.8);
});

test("the plugin opens from what it showed last time, and keeps the last map picture", () => {
  const src = readFileSync(new URL("../client/src/components/family-hub/FamilySafety.tsx", import.meta.url), "utf8");
  assert.match(src, /useState<View \| null>\(\(\) => readCachedView\(user\?\.id\)\)/);
  assert.match(src, /keep\(MAP_CACHE, /); assert.match(src, /localStorage\.removeItem\(viewCacheKey\(user\?\.id\)\)/, "deleting my data clears it");
  const page = linkPage("x");
  assert.match(page, /p\.battery\*100/); assert.match(page, /"At "\+p\.place/); assert.match(page, /"Driving"/);
});
