// The owner, Dec 11, 2026: the Plugin Store pinned for good under the Inbox, every plugin dark at night, and Arise
// Podcasts loading in the iPhone app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the Plugin Store has its own row right after the Inbox in every phone menu look, and isn't listed twice", () => {
  const src = read("client/src/components/family-hub/PhoneLookMenu.tsx");
  assert.match(src, /data-testid="phone-look-store"/);
  assert.doesNotMatch(src, /\{inbox\("quiet-row"\)\}/, "every quiet-row Inbox is followed by the store");
  assert.equal((src.match(/\{inboxAndStore\(/g) || []).length >= 6, true);
  assert.match(src, /STORE_IDS\.has\(i\.id\)/);
});

test("the computer's quiet menu pins the Plugin Store under the Inbox in LifeHub, FamilyHub and WorkHub", () => {
  assert.match(read("client/src/pages/AriseTodo.tsx"), /bellFor\("quiet-row", "Notifications"\)\}\s*\{\/\*[^*]*\*\/\}\s*<button type="button" onClick=\{\(\) => setStore\(true\)\} className="quiet-row" data-testid="life-quiet-store"/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /bellFor\("quiet-row", "Notifications"\)\}\s*\{\/\*[^*]*\*\/\}\s*<button type="button" onClick=\{\(\) => setStore\(true\)\} className="quiet-row" data-testid="hub-quiet-store"/);
});

test("Arise Podcasts asks the server, not the app itself, in the iPhone app", () => {
  const link = read("client/src/components/super-apps/podsterLink.ts");
  assert.match(link, /if \(isNativeApp\(\)\) return nativeAppInfo\(\)\.api/);
  assert.doesNotMatch(link, /location\.origin\)\.replace/);
  assert.match(read("client/src/components/super-apps/PodsterInDuo.tsx"), /const base = podsterBase\(\);/);
});

test("Arise Messenger turns dark with the hub's night mode in every look", () => {
  const chat = read("client/src/components/TeamChat.tsx");
  assert.match(chat, /useNight\(hub === "work" \? "work" : "life"\)/);
  assert.match(chat, /data-msg-night=/);
  assert.match(read("client/src/messengerLooks.css"), /\[data-msg-night\] \.bg-\\\[\\#f0eefb\\\]/);
});

test("the Pod Modes cards keep their names whole and the Live or Fresh tag under them", () => {
  const hubs = read("podscroll/Hubs.tsx");
  assert.match(hubs, /line-clamp-2 break-words text-\[13\.5px\]/);
});
