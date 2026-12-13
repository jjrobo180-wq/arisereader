// The site admin sees Arise Business Hub in the hub switcher before starting a company (the owner, Dec 13, 2026:
// "im not seeing my access to business hub on admin"). canStart is true for the admin with no company.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Business Hub shows in the hub switcher on computer and phone for anyone who can start one (the admin)", () => {
  assert.match(readFileSync("client/src/components/HubSwitch.tsx", "utf8"), /const hasBusiness = current === "business" \|\| \(business\?\.workspaces\?\.length \?\? 0\) > 0 \|\| business\?\.canStart === true;/);
  assert.match(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8"), /const biz = current === "business" \|\| \(business\?\.workspaces\?\.length \?\? 0\) > 0 \|\| business\?\.canStart === true/);
  // Only the admin can start one without already owning one, so nobody else sees an empty Business Hub.
  assert.match(readFileSync("server/business/workspaces.ts", "utf8"), /canStart: \(req\.user\?\.isAdmin === true \|\| owned > 0\) && owned < BIZ_MAX_OWNED/);
});
