// Audiobooks with no memberships (the owner, Jan 1, 2027: "get rid of the members shit on here - the todo app now has a
// single subscription for all the plugins - follow the 5 ai prompts but everything else should be unlocked"), and
// chapters that start right away when tapped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ui = readFileSync("podscroll/Audiobooks.tsx", "utf8");
const server = readFileSync("server/audiobooks.ts", "utf8");
const routes = readFileSync("server/routes.ts", "utf8");

test("no Members tags or member walls", () => {
  assert.doesNotMatch(ui, /MembersTag|Become a member|for Podster members|part of Podster Membership/);
  assert.doesNotMatch(ui, /&& !pro|\|\| !pro|!pro \?/);
});

test("the server locks nothing behind a membership", () => {
  assert.doesNotMatch(server, /isMember|membersOnly/);
});

test("the AI tools still need an account and count as the 5 free AI tries", () => {
  for (const kind of ["pod-audiobook-transcript", "pod-book-narrator", "pod-book-search"]) assert.match(server, new RegExp(kind));
  assert.match(routes, /left: async \(id\) => \{ const u = await storage\.getUser\(id\); if \(!u\) return 0; const use = await plans\.aiUsage\(u\); return use\.admin \|\| use\.unlimited \? 1_000_000 : use\.left; \}/);
  assert.match(routes, /await plans\.countAiUse\(u, use\.trial\)/);
  assert.match(routes, /if \(Number\.isSafeInteger\(req\.ariseId\) && req\.ariseId > 0\) return req\.ariseId;/);
  assert.match(readFileSync("server/earshot.ts", "utf8"), /ariseId \};/);
});

test("a tapped chapter starts inside the tap, with the pass fetched ahead", () => {
  assert.match(ui, /if \(k\) start\(relayUrl\(chapter, k\)\);/);
  assert.match(ui, /useEffect\(\(\) => \{ if \(shaped\) void getPass\(\)\.catch\(\(\) => \{\}\); \}, \[shaped\]\);/);
  assert.match(ui, /warmedHead/);
});
