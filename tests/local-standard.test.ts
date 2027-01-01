// Arise Local up to standard (Dec 31, 2026): Open now from the map's hours, sorting, and sharing a place.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openAt } from "../shared/openingHours";

const at = (h: string, day: number, hm: string) => openAt(h, day, Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)));
test("reads the usual opening hours, past midnight too, and says unknown rather than guess", () => {
  assert.equal(at("Mo-Fr 09:00-17:00; Sa 10:00-14:00", 1, "10:00"), true);
  assert.equal(at("Mo-Fr 09:00-17:00; Sa 10:00-14:00", 0, "10:00"), false);
  assert.equal(at("Mo-Fr 09:00-17:00", 1, "17:00"), false);
  assert.equal(at("24/7", 3, "03:00"), true);
  assert.equal(at("Fr 18:00-02:00", 6, "01:00"), true);
  assert.equal(at("Fr 18:00-02:00", 6, "03:00"), false);
  assert.equal(at("Tu,Th 11:00-14:00,17:00-21:00", 4, "18:30"), true);
  assert.equal(at("Mo-Su 07:00-22:00; Su off", 0, "10:00"), false);
  assert.equal(at("10:00-18:00", 2, "11:00"), true);
  assert.equal(at("sunrise-sunset", 1, "10:00"), null);
  assert.equal(at("", 1, "10:00"), null);
});

test("wired: Open now and sorting on Explore, the badge on each place, and Share", () => {
  const s = readFileSync("client/src/components/local/LocalApp.tsx", "utf8");
  for (const t of ['data-testid="local-open-now"', '[["near", "Nearest"], ["top", "Top rated"]]', 'data-testid="local-share"', "openNow(p.hours)"]) assert.ok(s.includes(t), t);
});
