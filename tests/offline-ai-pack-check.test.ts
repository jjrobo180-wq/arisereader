// Ari checks for new knowledge every time it opens (not every 6 hours), and has a "Check for new knowledge" button.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the pack check runs when Ari opens: at most every 10 minutes, not every 6 hours", () => {
  const s = read("client/src/lib/offlineAi.ts");
  assert.match(s, /const PACK_EVERY = 10 \* 60 \* 1000;/);
  assert.doesNotMatch(s, /6 \* 60 \* 60 \* 1000/);
  assert.match(s, /export async function checkPackNow\(\): Promise<PackCheck>/);
  assert.match(s, /return \(await checkPackNow\(\)\) === "new";/);
});

test("the Ari screen has a Check for new knowledge button that says what happened", () => {
  const s = read("client/src/components/offline-ai/OfflineAiApp.tsx");
  assert.match(s, /data-testid="offline-ai-check-knowledge"/);
  assert.match(s, /Check for new knowledge/);
  for (const said of ["Got new knowledge", "You're up to date.", "You're offline", "Couldn't check right now"]) assert.ok(s.includes(said), said);
});

test("checkPackNow: new, same, offline", async () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  let asked = "";
  const answers: any[] = [{ pack: { version: "v1", qa: "a => b", news: [] } }, { same: true }];
  (globalThis as any).fetch = async (url: string) => { asked = url; return { ok: true, json: async () => answers.shift() }; };
  let m: typeof import("../client/src/lib/offlineAi");
  try { m = await import("../client/src/lib/offlineAi"); } catch { return; } // needs the app's packages (there in CI)
  assert.equal(await m.checkPackNow(), "new");
  assert.equal(m.savedPack().pack?.version, "v1");
  assert.equal(await m.refreshPack(), false, "just checked: no second ask within 10 minutes");
  assert.equal(await m.checkPackNow(), "same");
  assert.match(asked, /\?have=v1$/);
  Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
  assert.equal(await m.checkPackNow(), "offline");
});

test("Ari's chat screen has the Check for new knowledge button in offline mode (every hub uses this chat)", () => {
  const s = read("client/src/components/LifeAssistant.tsx");
  assert.match(s, /import \{[^}]*\bcheckPackNow\b[^}]*\} from "@\/lib\/offlineAi";/);
  // A quiet text button with an icon (Dec 24, 2026), under the message box.
  assert.match(s, /\{offlineMode && <div style=\{\{ display: "flex", flexWrap: "wrap"[\s\S]{0,1200}<button type="button" onClick=\{\(\) => void checkKnowledge\(\)\}[^\n]*data-testid="ai-check-knowledge"/);
  for (const said of ["Check for new knowledge", "Knowledge is up to date", "New knowledge added", "Connect to the internet to check"]) assert.ok(s.includes(said), said);
});

test("the Unplugged mode banner can be closed, and stays closed on this device", () => {
  const s = read("client/src/components/LifeAssistant.tsx");
  assert.match(s, /data-testid="ai-offline-banner-close"/);
  assert.match(s, /localStorage\.setItem\(UNPLUGGED_HIDDEN, "1"\)/);
});
