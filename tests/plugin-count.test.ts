// The plugin count the sign-in screen shows is plain text (shared/pluginCount.ts) so the first screen stays small;
// this keeps it equal to the Plugin Store's own count (Dec 12, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGIN_COUNT_LABEL as plain } from "../shared/pluginCount";
import { PLUGIN_COUNT_LABEL as counted } from "../shared/pluginStore";

test("the sign-in screen's plugin count matches the Plugin Store", () => {
  assert.equal(plain, counted);
  assert.match(readFileSync("client/src/pages/NativeSignIn.tsx", "utf8"), /from "@shared\/pluginCount"/);
  assert.doesNotMatch(readFileSync("client/src/pages/NativeSignIn.tsx", "utf8"), /@shared\/pluginStore/);
});

// Dec 12, 2026, the owner: one plugin count everywhere. The app said 500+, the website 575+ and the AI 400+;
// now every "N+ plugins" in the app, the website and the server is the Plugin Store's own count.
import { execFileSync } from "node:child_process";
import { pluginTotal } from "../shared/pluginStore";

test("the count is the Plugin Store's own total, rounded down", () => {
  const n = pluginTotal();
  assert.equal(counted, `${Math.floor(n / 50) * 50}+`);
  assert.ok(Number.parseInt(counted, 10) <= n);
});

test("every page, screen and message says the same plugin count", () => {
  const files = execFileSync("git", ["ls-files", "client/public/*.html", "client/public/**/*.html", "client/src", "shared", "server", "script"], { encoding: "utf8" })
    .split("\n").filter((f) => /\.(html|tsx?)$/.test(f));
  const wrong: string[] = [];
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/\b(\d{3})\+(?=\s*(?:plugins|more are in the Plugin Store)\b)/gi)) {
      if (`${m[1]}+` !== counted) wrong.push(`${f}: ${m[0]}`);
    }
  }
  assert.deepEqual(wrong, [], `say ${counted}, or use PLUGIN_COUNT_LABEL`);
});
