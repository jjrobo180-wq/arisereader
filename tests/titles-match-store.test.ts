// Inside each renamed plugin, the title is its store name (Dec 31, 2026: "the title in the plugin is still the old name").
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const has = (f: string, s: string) => assert.ok(readFileSync(f, "utf8").includes(s), `${f}: ${s}`);
test("page titles use the store names", () => {
  has("client/src/components/family-hub/WikiFeed.tsx", "<QpHead title=\"Wikipedia Feed\"");
  has("client/src/components/family-hub/ScreenFeed.tsx", ">Movie & Show Trailers<");
  has("client/src/pages/buddy/TtsBuddy.tsx", ">Read-Aloud Worksheets<");
  has("client/src/components/family-hub/FamilySafety.tsx", ">Family Location Sharing</h2>");
  has("client/src/components/family-hub/DriveApp.tsx", '<IosLarge title="Photo & File Storage"');
  has("client/src/components/family-hub/DropApp.tsx", ">Send Files to Your Devices</h2>");
  has("client/src/components/teacher-hub/HubCoach.tsx", ">Teaching Coach</h1>");
  has("client/src/components/classroom/ClassroomApp.tsx", ">Homeschool Classroom</h2>");
  has("client/src/components/teacher-hub/HubProgress.tsx", ">Service Minutes Log</h");
  has("client/src/pages/fit/FitApps.tsx", '<Sheet title="Water Tracker" ');
  has("client/src/pages/fit/FitTrackers.tsx", '<Sheet title="Medicine Tracker" ');
  has("client/src/pages/fit/FitFasting.tsx", '<Sheet title="Fasting Timer" ');
});
