// Ari's offline mode (Dec 23, 2026, the owner: "a button to switch offline, and automatically switch offline when there
// is no service, and let the user know it's being switched because of the service"). Every hub's Ari is this one screen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ari = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");

test("an Online | Offline switch at the top of Ari, on the phone and the computer, kept on this device", () => {
  // Dec 23, 2026, the owner: "the wifi logo isn't obvious enough": both words, always in sight, the one in use filled.
  assert.match(ari, /const modeSwitch = \(compact: boolean\) => <div role="radiogroup" aria-label="Ari's mode" data-testid="ai-offline-toggle"/);
  assert.match(ari, /\(\[\["online", "Online", Wifi\], \["offline", "Offline", WifiOff\]\] as const\)/);
  assert.match(ari, /role="radio" aria-checked=\{on\} disabled=\{blocked && !on\}/, "with no service, Online waits for it");
  assert.match(ari, /<h1 className="sr-only">Ari<\/h1>\{modeSwitch\(true\)\}/, "the phone's bar");
  assert.match(ari, /\{!settings && modeSwitch\(false\)\}/, "the computer's corner");
  assert.doesNotMatch(ari, /<WifiOff className="h-5 w-5" \/><\/button>/, "no lone wifi icon");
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
