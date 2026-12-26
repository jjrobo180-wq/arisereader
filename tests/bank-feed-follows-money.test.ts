// Money moved from LifeHub to FamilyHub (or back): Arise Bank fills the hub it went to (the owner, Dec 13, 2026:
// "after I switched money to family hub, the amount in my bank updated on Arise Bank but didn't on the Money tab").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const calls: { url: string; body?: any }[] = [];
let bankHubs: string[] = ["life"];
(globalThis as any).window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout, clearTimeout, setInterval, clearInterval };
(globalThis as any).fetch = async (url: string, init?: any) => {
  const body = init?.body ? JSON.parse(init.body) : undefined;
  calls.push({ url, body });
  if (url.endsWith("/api/bank/feed-hubs")) { bankHubs = body.hubs; return new Response(JSON.stringify({ feedHubs: bankHubs })); }
  if (url.endsWith("/api/bank")) return new Response(JSON.stringify({ feedHubs: bankHubs }));
  return new Response("{}", { status: 404 });
};

test("moving the feed: the hub Money left goes, the hub it went to comes in, other hubs stay", async () => {
  const { moveBankFeed } = await import("../client/src/lib/bankBridge");
  bankHubs = ["life", "custom:abc"];
  assert.equal(await moveBankFeed("tok", null, "life", "family"), true);
  assert.deepEqual(bankHubs, ["custom:abc", "family"]);
  assert.equal(await moveBankFeed("tok", bankHubs, "life", "family"), false, "already there: nothing sent");
});

test("the hub with Money takes the feed over only when the other hub's Money is gone, and moving Money moves the feed", () => {
  const bridge = readFileSync("client/src/lib/bankBridge.tsx", "utf8");
  assert.match(bridge, /if \(!j\.on && j\.connected && moneyOn && !tookOver && \(space === "life" \|\| space === "family"\)\)/);
  assert.match(bridge, /if \(!feedHubs\.includes\(other\)\) return false;/, "a hub left out on purpose stays out");
  assert.match(bridge, /if \(!got\?\.workspace \|\| got\.workspace\.family\?\.sections\?\.money === true\) return false;/, "Money still in the other hub: nothing changes");
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /useBankFeed\(space, token, setFamily, sync\.loaded && !sync\.recovery, !!data\.family\.sections\.money\)/);
  assert.match(readFileSync("client/src/lib/useFamilyTransfer.ts", "utf8"), /if \(item\.kind === "section" && item\.section === "money"\) void moveBankFeed\(token, null, space, otherHub\(space\)\)/);
});
