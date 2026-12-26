import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tsx = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../client/src/components/ari/ari.css", import.meta.url), "utf8");

// Dec 23, 2026, the owner: fix the Go online button and make the line funnier (picked "Unplugged mode").
test("Ari's offline banner: the Unplugged mode line and an orange Go online pill", () => {
  assert.match(tsx, /"Unplugged mode: private, free, and it never asks a data center for a drink of water\."/);
  assert.ok(!tsx.includes("Offline mode is on."));
  assert.match(tsx, /className="ari-btn is-small is-warn shrink-0" data-testid="ai-go-online">\{noService \? "Turn off" : "Go online"\}/);
  assert.match(css, /\.ari-btn\.is-warn \{[^}]*border-radius: 999px;[^}]*background: #c2410c !important; color: #ffffff !important;/);
});
