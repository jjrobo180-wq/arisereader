// Settings that follow the account (Dec 5, 2026): views, sorts, the Tasks design, Ari's chats, bell times and the like.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanPrefs, mergePrefs, SYNCED_PREF } from "../server/accountPrefs";

test("only the listed settings are kept with the account", () => {
  for (const k of ["arise-choice:hub-tasks-sort", "arise-ai-chats-life", "task-bells-work", "arise-hub-parent-update-parts", "hub-retake-email-tone", "arise-money-month", "arise-meal-eaters", "arise-kitchen-layout", "arise-feed-snoozed", "arise-hub-collapsed", "hub-fold-notes", "arise-store-layout", "arise-get-todo-app-hidden", "arise-guide-v1:tasks", "arise-walkthrough-v1:hub"]) assert.ok(SYNCED_PREF.test(k), k);
  for (const k of ["arise-token", "sb-auth", "arise-prefs-at", "arise-prefs-owner"]) assert.ok(!SYNCED_PREF.test(k), k);
  const c = cleanPrefs({ "arise-token": { v: "x", at: 5 }, "arise-choice:a": { v: "b", at: 5 }, "arise-choice:bad": { v: 3, at: 5 }, "arise-choice:gone": { v: null, at: 6 } });
  assert.deepEqual(c, { "arise-choice:a": { v: "b", at: 5 }, "arise-choice:gone": { v: null, at: 6 } });
  assert.deepEqual(cleanPrefs({ "arise-ai-chats-life": { v: "x".repeat(400_001), at: 1 } }), {});
});

test("every device gets the newest of each setting", () => {
  const kept = { "arise-choice:a": { v: "old", at: 10 }, "arise-choice:b": { v: "keep", at: 30 } };
  const sent = { "arise-choice:a": { v: "new", at: 20 }, "arise-choice:b": { v: "stale", at: 5 } };
  assert.deepEqual(mergePrefs(kept, sent), { "arise-choice:a": { v: "new", at: 20 }, "arise-choice:b": { v: "keep", at: 30 } });
});

test("the app sends and brings in the same settings, and open screens take them", () => {
  const client = readFileSync("client/src/lib/accountPrefs.ts", "utf8");
  const server = readFileSync("server/accountPrefs.ts", "utf8");
  assert.equal(client.match(/export const SYNCED_PREF = (.*);/)![1], server.match(/export const SYNCED_PREF = (.*);/)![1]);
  assert.match(readFileSync("client/src/App.tsx", "utf8"), /startAccountPrefs\(user \? token : null, user\?\.id\)/);
  assert.match(readFileSync("client/src/lib/useSavedChoice.ts", "utf8"), /PREFS_CHANGED/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerAccountPrefsRoutes\(app, authMiddleware/);
});
