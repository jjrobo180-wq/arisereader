// Setup comes before Home, and its look pictures are phone-shaped (the owner, Jan 1, 2027).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

test("Home is covered until we know whether setup is needed", () => {
  const s = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(s, /\{!setupChecked && !setupOpen && <SetupCover onGiveUp=\{\(\) => setSetupChecked\(true\)\} \/>\}/);
});

test("every Choose your look picture has a see-through background", () => {
  for (const f of readdirSync("client/public/setup2").filter((x) => x.startsWith("look-"))) {
    const out = execFileSync("python3", ["-c", `from PIL import Image;im=Image.open("client/public/setup2/${f}");print(im.mode, im.getpixel((3,3))[-1] if im.mode=="RGBA" else -1)`]).toString().trim();
    assert.equal(out, "RGBA 0", f);
  }
});
