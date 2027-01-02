// The owner, Jan 2, 2027 (a screenshot of Weather's Storm & rain radar): CARTO's basemaps drew "API KEY REQUIRED"
// across the map. The radar's map is OpenStreetMap's own tiles now (as Family Safety's map), toned grey or dark.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const radar = readFileSync("client/src/components/family-hub/weather/WeatherRadar.tsx", "utf8");

test("the radar's map needs no key: OpenStreetMap's tiles, not CARTO's", () => {
  assert.doesNotMatch(radar, /cartocdn/);
  assert.match(radar, /src=\{`https:\/\/tile\.openstreetmap\.org\/\$\{zoom\}\/\$\{t\.tx\}\/\$\{t\.ty\}\.png`\}/);
  assert.match(radar, /Map © OpenStreetMap contributors/);
  assert.doesNotMatch(radar, /OpenStreetMap \/ CARTO/);
});

test("the map is toned down under the radar, grey by day and dark on the poster", () => {
  assert.match(radar, /const baseTone = isPoster \? "grayscale\(1\) invert\(1\) brightness\(\.78\) contrast\(\.88\)" : "grayscale\(1\) brightness\(1\.06\) contrast\(\.86\)";/);
  assert.match(radar, /filter: baseTone,/);
});
