import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanNotifyDraft, cleanUpdateSettings, compareVersions, updateDecision, UPDATE_LATER_MS } from "../shared/appUpdate";

// The owner (Dec 29, 2026): "put a update app pop up for arise todo and for me to send notifications out myself,
// without needing you all the time".
const info = (o: Partial<{ on: boolean; message: string; minVersion: string; version: string }> = {}) => ({ on: true, message: "", minVersion: "", version: "1.0.16", url: "https://apps.apple.com/x", ...o });

test("versions compare as numbers: 1.0.16 is newer than 1.0.9", () => {
  assert.equal(compareVersions("1.0.16", "1.0.9"), 1);
  assert.equal(compareVersions("1.1", "1.1.0"), 0);
  assert.equal(compareVersions("1.0.14", "1.0.15"), -1);
});

test("the update pop-up: only for an older version, Later waits three days, a must-update version has no Later", () => {
  const now = 1_000_000;
  assert.equal(updateDecision(info(), "1.0.16", null, now), "none", "up to date");
  assert.equal(updateDecision(info(), "1.0.17", null, now), "none", "a TestFlight build ahead of the App Store");
  assert.equal(updateDecision(info(), "1.0.14", null, now), "later");
  assert.equal(updateDecision(info({ on: false }), "1.0.14", null, now), "none", "the admin switched it off");
  assert.equal(updateDecision(info(), "1.0.14", { version: "1.0.16", until: now + UPDATE_LATER_MS }, now), "none", "Not now");
  assert.equal(updateDecision(info(), "1.0.14", { version: "1.0.16", until: now - 1 }, now), "later", "asked again after three days");
  assert.equal(updateDecision(info(), "1.0.14", { version: "1.0.15", until: now + UPDATE_LATER_MS }, now), "later", "a newer version asks at once");
  assert.equal(updateDecision(info({ minVersion: "1.0.15" }), "1.0.14", { version: "1.0.16", until: now + UPDATE_LATER_MS }, now), "required");
  assert.equal(updateDecision(null, "1.0.14", null, now), "none", "Apple not reachable");
  assert.deepEqual(cleanUpdateSettings({ on: false, minVersion: "abc", message: "  New  " }), { on: false, message: "New", minVersion: "" });
});

test("a notification needs a title and a message, within the phone's room, and opens a hub", () => {
  assert.deepEqual(cleanNotifyDraft({ title: "", body: "x" }), { error: "Add a title." });
  assert.deepEqual(cleanNotifyDraft({ title: "x".repeat(61), body: "x" }), { error: "Keep the title to 60 characters." });
  assert.deepEqual(cleanNotifyDraft({ title: "New", body: "Faster scrolling", path: "https://elsewhere.example", to: "all" }), { title: "New", body: "Faster scrolling", path: "/#/lifehub", to: "all" });
});

test("the App Store's version comes from Apple, and the routes and screens are wired", async () => {
  process.env.SUPABASE_URL ??= "http://localhost:1"; process.env.SUPABASE_SERVICE_ROLE_KEY ??= "test"; process.env.SUPABASE_ANON_KEY ??= "test";
  const { appStoreVersion } = await import("../server/appMessages");
  const fake = (async () => ({ json: async () => ({ results: [{ version: "1.0.16", trackViewUrl: "https://apps.apple.com/us/app/x/id1" }] }) })) as unknown as typeof fetch;
  assert.deepEqual(await appStoreVersion(fake), { at: (await appStoreVersion(fake))!.at, version: "1.0.16", url: "https://apps.apple.com/us/app/x/id1" } as any);
  const server = readFileSync(new URL("../server/appMessages.ts", import.meta.url), "utf8");
  for (const r of ['app.get("/api/app-update/todo"', 'app.get("/api/admin/app-messages", auth, admin', 'app.put("/api/admin/app-update", auth, admin', 'app.post("/api/admin/notify", auth, admin']) assert.ok(server.includes(r), r);
  assert.match(server, /req\.user\?\.isAdmin === true \? next\(\)/, "only the admin");
  assert.match(server, /Date\.now\(\) - lastSend < 60_000/, "a double tap never sends twice");
  assert.match(readFileSync(new URL("../server/index.ts", import.meta.url), "utf8"), /registerAppMessageRoutes\(app, authMiddleware\);/);
  const appTsx = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
  assert.match(appTsx, /const UpdatePrompt = lazy\(\(\) => import\("\.\/components\/UpdatePrompt"\)\);/, "not in the code every app loads first");
  assert.match(appTsx, /\{isNativeApp\(\) && nativeFlavor\(\) === "todo" && <Suspense fallback=\{null\}><UpdatePrompt \/><\/Suspense>\}/);
  const prompt = readFileSync(new URL("../client/src/components/UpdatePrompt.tsx", import.meta.url), "utf8");
  assert.match(prompt, /nativeCall\(\/\^App\$\/, "App", "getInfo"\)/, "the running version, from the app");
  assert.match(prompt, /openOutside\(shown\.info\.url\)/, "to the App Store; the app never downloads code");
  assert.match(readFileSync(new URL("../client/src/pages/TodoAdmin.tsx", import.meta.url), "utf8"), /<AdminMessages api=\{api\} \/>/);
});

// Jan 1, 2027: the admin can send a notification to Arise Reader parents only, and it opens their Reader page.
test("a notification can go to Arise Reader parents only", async () => {
  const { readFileSync } = await import("node:fs");
  const d = cleanNotifyDraft({ title: "A big Arise Reader update is almost here", body: "Arriving soon.", path: "/#/reader", to: "parents" });
  assert.ok(!("error" in d) && d.to === "parents" && d.path === "/#/reader");
  const other = cleanNotifyDraft({ title: "t", body: "b", to: "nope" });
  assert.ok(!("error" in other) && other.to === "iphone");
  const push = readFileSync("server/pushNotifications.ts", "utf8");
  assert.match(push, /if \(parents && !parents\.has\(Number\(row\.user_id\)\)\) continue;/);
  assert.match(push, /\.eq\("role", "parent"\)\.is\("archived_at", null\)/);
  const ui = readFileSync("client/src/components/admin/AdminMessages.tsx", "utf8");
  assert.match(ui, /<option value="parents">Arise Reader parents<\/option>/);
  assert.match(ui, /data-testid="admin-notify-parents"/);
});
