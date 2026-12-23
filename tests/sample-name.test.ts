// The sample profile's name (lib/sampleMode.ts): "Sample", or the one its own tab gave it (the App Store pictures
// show "Jordan", script/storeRawShots.mjs). Nothing but this tab's sample space can set it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const store = new Map<string, string>();
(globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const { sampleName, SAMPLE_USER } = await import("../client/src/lib/sampleMode");

test("the sample is called Sample unless its tab names it, with a plain name only", () => {
  assert.equal(sampleName(), "Sample");
  store.set("arise-sample:display-name", "Jordan");
  assert.equal(sampleName(), "Jordan");
  for (const bad of ["<b>x</b>", "a".repeat(41), "   ", "Jo{dan}"]) { store.set("arise-sample:display-name", bad); assert.equal(sampleName(), SAMPLE_USER.displayName, bad); }
  store.delete("arise-sample:display-name");
  assert.match(readFileSync(new URL("../client/src/lib/sampleMode.ts", import.meta.url), "utf8"), /if \(url\.pathname === "\/api\/me"\) return json\(200, \{ \.\.\.SAMPLE_USER, displayName: sampleName\(\) \}\);/);
  assert.match(readFileSync(new URL("../client/src/context/AuthContext.tsx", import.meta.url), "utf8"), /if \(isSampleMode\(\)\) return \{ user: \{ \.\.\.SAMPLE_USER, displayName: sampleName\(\) \} as AuthUser, token: SAMPLE_TOKEN \};/);
  const script = readFileSync(new URL("../script/storeRawShots.mjs", import.meta.url), "utf8");
  assert.match(script, /sessionStorage\.setItem\("arise-sample:display-name", me\.displayName\)/);
  assert.doesNotMatch(script, /defineProperty\(window, "fetch"/, "the pictures' job leaves the app's own fetch alone");
});
