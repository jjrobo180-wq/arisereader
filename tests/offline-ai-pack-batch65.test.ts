// Knowledge batch 65 on the server (Dec 25, 2026): famous paintings and sculptures, classical pieces, operas and songs
// (never their words), and well-known movies. Before it, "the four seasons vivaldi", "swan lake", "venus de milo"
// and "the kiss painting" got the seasons, swans, the planet and fainting. Every entry answers two ways, and words
// that are also movie titles ("frozen chicken", "a parasite", "the titanic") keep their own answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPack } from "../server/offlineAi";
import { BATCH65, batch65Lines } from "../server/offlineAiPackBatch65";
import { offlineAnswer, installPack } from "../shared/offlineAi";
import { PACK_LIMITS } from "../shared/offlineAi/pack";

const pic = { text: "", refs: {}, more: {} } as any;
const ask = (q: string) => offlineAnswer(q, { pic, now: new Date("2026-12-24T12:00:00"), history: [] }).reply;
const twoWays = (qs: string[], a: string, what: string) => assert.ok(qs.filter((q) => ask(q) === a).length >= 2, `${what}: ${qs.map((q) => `${q} -> ${ask(q).slice(0, 50)}`).join(" | ")}`);
const title = (n: string) => n.replace(/ (movie|statue|painting|opera|vivaldi|holst|handel)$/, "");

test("batch 65 is in the pack, well formed, and every line fits on the phone", () => {
  const pack = buildPack("");
  for (const line of batch65Lines().split("\n")) { assert.ok(pack.qa.includes(line), line.slice(0, 60)); assert.ok(line.length <= PACK_LIMITS.lineChars); }
  for (const t of Object.values(BATCH65)) for (const [n, , a] of t) assert.ok(a.length >= 120 && a.length <= 500, n);
  assert.ok(Object.values(BATCH65).flat().length >= 100);
});

test("every artwork, piece of music and movie answers two ways", () => {
  installPack(buildPack(""));
  // Questions with "son" in them are taken by the app's family words before the pack, so this one needs "painting".
  const OTHER: Record<string, string[]> = { "the son of man": ["the son of man painting", "tell me about son of man magritte", "son of man painting by magritte"] };
  for (const [n, alts, a] of BATCH65.ARTWORKS) twoWays(OTHER[n] ?? [`what is ${n}`, `who painted ${title(n)}`, `tell me about ${alts.split(",")[0]}`, `who made ${n}`], a, n);
  for (const [n, alts, a] of BATCH65.MUSIC_WORKS) twoWays([`what is ${n}`, `who composed ${n}`, `tell me about ${alts.split(",")[0]}`], a, n);
  for (const [n, , a] of BATCH65.MOVIES) twoWays([`what is the movie ${title(n)} about`, `who starred in ${title(n)}`, `${title(n)} movie cast`], a, n);
});

test("the everyday meanings and the app's own answers stay", () => {
  installPack(buildPack(""));
  assert.match(ask("what is a parasite"), /lives on or inside/);
  assert.match(ask("when did the titanic sink"), /1912/);
  assert.match(ask("what is the jurassic period"), /million years/);
  assert.match(ask("what is a barbie"), /Mattel/);
  assert.match(ask("who directed jaws"), /Spielberg/);
  assert.match(ask("who painted the mona lisa"), /Leonardo/);
  assert.match(ask("who sculpted david"), /Michelangelo/);
  assert.match(ask("what is the statue of david"), /Michelangelo/);
  assert.match(ask("who composed the four seasons"), /Vivaldi/);
});
