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
