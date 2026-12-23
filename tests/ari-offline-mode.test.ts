// Ari's offline mode (Dec 23, 2026, the owner: "a button to switch offline, and automatically switch offline when there
// is no service, and let the user know it's being switched because of the service"). Every hub's Ari is this one screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ari = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");

test("a button in Ari's header switches offline mode, on the phone and the computer, and is kept on this device", () => {
  assert.equal((ari.match(/data-testid="ai-offline-toggle"/g) || []).length, 2, "phone bar and computer corner");
  assert.match(ari, /aria-label=\{offlineOn \? "Turn off offline mode" : "Switch to offline mode"\} aria-pressed=\{offlineMode\}/);
  assert.match(ari, /const OFFLINE_MODE_KEY = "arise-ari-offline-mode";/);
  assert.match(ari, /localStorage\.getItem\(OFFLINE_MODE_KEY\) === "1"/);
});

test("in offline mode every answer comes from the device, and files wait for the internet", () => {
  assert.match(ari, /const forced = !!opts\.offline \|\| offlineRef\.current;/);
  assert.match(ari, /const useOff = !!off && \(off\.confident \|\| noNet \|\| forced\);/);
  assert.match(ari, /if \(sent\.length && \(opts\.offline \|\| offlineRef\.current\)\) \{/);
  assert.match(ari, /offlineMode \? "Offline mode · answered on this device, nothing leaves it"/);
});

test("no service switches it by itself, says why, and switches back when service returns", () => {
  assert.match(ari, /window\.addEventListener\("offline", serviceLost\); window\.addEventListener\("online", serviceBack\);/);
  assert.match(ari, /No service, so Ari switched to offline mode\. Answers come from your/);
  assert.match(ari, /You're back online, so Ari switched back to the full AI\./);
  // A request that fails for want of a connection counts too, and Ari checks for service every 20 seconds.
  assert.match(ari, /body = \{ reply: fb\.reply, actions: fb\.actions \}; onPhone = deviceWhere\(\);\n\s+serviceLost\(\);/);
  assert.match(ari, /if \(r\.ok\) serviceBack\(\);[\s\S]{0,80}\}, 20_000\);/);
});
