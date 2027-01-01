// Family & settings opens from the settings menu only, never as a plugin; Arise Music is Arise Classical Music (Dec 31, 2026).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLUGINS } from "../shared/pluginStore";

test("Family & settings is not in the plugin lists, and is still in the settings menu", () => {
  const s = readFileSync("client/src/pages/AriseTodo.tsx", "utf8");
  assert.match(s, /const builtInSections = sections\.filter\(\(id\) => !ADD_ON_SECTIONS\.includes\(id\) && id !== "linked" && id !== "family"\);/);
  assert.match(s, /\{ id: "family", label: "Family & settings", detail: "People, linked children and sections"/);
});

test("the music plugin is named Arise Classical Music", () => {
  assert.equal(PLUGINS.find((p) => p.id === "life-music")?.name, "Arise Classical Music");
});
