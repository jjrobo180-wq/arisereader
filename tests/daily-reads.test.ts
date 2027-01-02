// News, Today in history, What's trending and Dictionary (Dec 15, 2026): four premium plugins in one look (Live,
// Swipe, Digest and Saved), and News alerts (headlines, a morning brief, words you follow) in Notifications.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanFollows, cleanReads, eraOf, grouped, newSince, readId, timeGroup, toggleSaved, trafficNumber, yearsAgo, emptyReads } from "../shared/dailyReads";
import { cleanFamily, emptyFamily } from "../shared/familyHub";
import { cleanNotify, dailyEstimate, defaultNotify } from "../shared/todoNotify";
import { dueTodoReminders } from "../shared/todoReminders";
import { pluginsFor, pluginTier, PLUGINS } from "../shared/pluginStore";
import { parseDefinition } from "../shared/lifePlugins";

const ZONE = "America/Denver";
const at = (hm: string, date = "2026-12-16") => Date.parse(`${date}T${hm}:00-07:00`); // a Wednesday

test("the four are premium plugins on a Daily reads shelf", () => {
  const shown = pluginsFor("life", { teacher: false });
  for (const id of ["life-news", "life-history", "life-trending", "life-dictionary"]) {
    const p = shown.find((x) => x.id === id)!;
    assert.ok(p, id);
    assert.equal(pluginTier(p), "premium", id);
    assert.equal(p.shelf, "Daily reads", id);
    assert.ok((p.features?.length ?? 0) >= 6, `${id} lists what it does`);
  }
  // Weather is premium since Dec 16, 2026 (the owner), on the Super apps shelf, not with the reads.
  assert.equal(pluginTier(PLUGINS.find((p) => p.id === "life-weather")!), "premium");
});

test("saved reads, follows and muted outlets are kept safe", () => {
  const r = cleanReads({ saved: [
    { id: "news:1", kind: "news", title: "A story", url: "https://x.test/a", source: "Wire", savedAt: "2026-12-15T10:00:00Z" },
    { id: "news:1", kind: "news", title: "Again" }, { id: "x", kind: "nope", title: "bad" }, { id: "w", kind: "word", title: "serendipity", url: "javascript:alert(1)" },
  ], views: { news: "swipe", history: "nope" }, guess: true });
  assert.deepEqual(r.saved.map((s) => s.id), ["news:1", "w"]);
  assert.equal(r.saved[1].url, "");
  assert.deepEqual(r.views, { news: "swipe" });
  assert.equal(r.guess, true);
  assert.deepEqual(cleanReads(null), emptyReads());
  const on = toggleSaved(emptyReads(), { id: "a", kind: "history", title: "1969: Moon", detail: "", url: "", source: "Wikipedia" }, "2026-12-15T00:00:00Z");
  assert.equal(on.saved.length, 1);
  assert.equal(toggleSaved(on, on.saved[0]).saved.length, 0);
  assert.deepEqual(cleanFollows(["Broncos", "broncos", " Denver  Nuggets ", "<b>", "x", ...Array.from({ length: 20 }, (_, i) => `Word ${i}`)]).slice(0, 3), ["Broncos", "Denver Nuggets", "Word 0"]);
  assert.equal(cleanFollows(Array.from({ length: 20 }, (_, i) => `Word ${i}`)).length, 12);
  const f = cleanFamily({ news: { topics: ["top"], place: "Denver, CO", follows: ["Broncos"], muted: ["Some Outlet"] }, reads: { saved: [{ id: "n", kind: "news", title: "T" }] } });
  assert.deepEqual(f.news.follows, ["Broncos"]);
  assert.deepEqual(f.news.muted, ["Some Outlet"]);
  assert.equal(f.reads.saved.length, 1);
  assert.deepEqual(emptyFamily().reads, emptyReads());
});

test("timeline groups, eras, years ago, new since last time, search counts", () => {
  const now = new Date("2026-12-15T15:00:00");
  assert.equal(timeGroup(new Date("2026-12-15T14:40:00").toISOString(), now), "Just now");
  assert.equal(timeGroup(new Date("2026-12-15T09:00:00").toISOString(), now), "This morning");
  assert.equal(timeGroup(new Date("2026-12-15T13:00:00").toISOString(), now), "This afternoon");
  assert.equal(timeGroup(new Date("2026-12-14T20:00:00").toISOString(), now), "Yesterday");
  assert.equal(timeGroup("", now), "Earlier");
  assert.deepEqual(grouped([1, 2, 12, 13, 3], (n) => (n > 10 ? "big" : "small")).map((g) => g.group), ["small", "big", "small"]);
  assert.equal(eraOf(2001), "2000s"); assert.equal(eraOf(1969), "1900s"); assert.equal(eraOf(1776), "1500–1799"); assert.equal(eraOf(1066), "Before 1500");
  assert.equal(yearsAgo(1969, 2026), "57 years ago");
  assert.deepEqual([...newSince(["a", "b"], ["a", "c"])], ["c"]);
  assert.equal(newSince(null, ["a"]).size, 0, "a first visit marks nothing new");
  assert.equal(trafficNumber("2M+"), 2_000_000); assert.equal(trafficNumber("50K+"), 50_000); assert.equal(trafficNumber(""), 0);
  assert.equal(readId("news", "https://a"), readId("news", "https://a"));
  assert.notEqual(readId("news", "https://a"), readId("news", "https://b"));
});

test("News alerts: settings are kept safe and counted", () => {
  const p = cleanNotify({ news: { on: true, perDay: 3, topic: "mine", days: [1, 2, 9], brief: { on: true, time: "06:45" }, follow: { on: true, perDay: 1 } } });
  assert.equal(p.news.topic, "mine");
  assert.deepEqual(p.news.days, [1, 2]);
  assert.deepEqual(p.news.brief, { on: true, time: "06:45" });
  assert.equal(cleanNotify({ news: { follow: { perDay: 9 } } }).news.follow.perDay, 3);
  const old = cleanNotify({ news: { on: true, perDay: 2, from: "08:00", until: "18:00", topic: "top" } });
  assert.deepEqual(old.news.days, [0, 1, 2, 3, 4, 5, 6], "saved before the change: every day");
  assert.equal(old.news.brief.on, false);
  const quiet = { ...p, news: { ...p.news, on: false, brief: { ...p.news.brief, on: false }, follow: { ...p.news.follow, on: false } } };
  assert.equal(dailyEstimate(p, 1, 2) - dailyEstimate(quiet, 1, 2), 3 + 1 + 2, "3 headlines, the brief, 1 for each of 2 words");
  assert.equal(dailyEstimate(p, 3, 2) < dailyEstimate(p, 1, 2), true, "not on a day that's off");
});

test("News alerts: headlines take turns through my topics, a morning brief, and words I follow", () => {
  const family = cleanFamily({ news: { topics: ["top", "local", "SPORTS"], place: "", follows: ["Broncos", "Nuggets"] },
    notify: { ...defaultNotify(), morning: { on: false, time: "07:00" }, news: { on: true, perDay: 3, from: "08:00", until: "18:00", topic: "mine", days: [0, 1, 2, 3, 4, 5, 6], brief: { on: true, time: "07:30" }, follow: { on: true, perDay: 1 } } } });
  const due = (hm: string) => dueTodoReminders({ family, tasks: [] }, at(hm), ZONE, {});
  const brief = due("07:31").find((r) => r.key.startsWith("todo:newsbrief:"))!;
  assert.equal(brief.news?.mode, "brief");
  const eight = due("08:01");
  const headline = eight.find((r) => r.key.startsWith("todo:news:"))!;
  assert.deepEqual(headline.news, { topic: "top", place: "", index: 0, mode: "headline" });
  const follows = eight.filter((r) => r.key.startsWith("todo:newsfollow:"));
  assert.deepEqual(follows.map((r) => r.news?.place), ["Broncos", "Nuggets"]);
  assert.ok(follows.every((r) => r.news?.mode === "follow" && r.news.topic === "search"));
  // Local is skipped while no town is set: the second headline is Sports, not Local.
  const second = due("13:01").find((r) => r.key.startsWith("todo:news:"));
  assert.equal(second?.news?.topic, "SPORTS");
  // A day that's off sends no news.
  const off = cleanFamily({ ...family, notify: { ...family.notify, news: { ...family.notify.news, days: [0, 6] } } });
  assert.equal(dueTodoReminders({ family: off, tasks: [] }, at("08:01"), ZONE, {}).some((r) => r.key.includes("news")), false);
});

test("the server fills in the brief and followed words, and history has who died today", () => {
  const push = readFileSync(new URL("../server/pushNotifications.ts", import.meta.url), "utf8");
  assert.match(push, /mode === "brief"/);
  assert.match(push, /mode === "follow"/);
  assert.match(push, /24 \* 3_600_000/);
  const life = readFileSync(new URL("../server/lifehubPlugins.ts", import.meta.url), "utf8");
  assert.match(life, /deaths: parseOnThisDay\(json\?\.deaths/);
  const def = parseDefinition([{ word: "happy", meanings: [{ partOfSpeech: "adjective", definitions: [{ definition: "Feeling joy." }], synonyms: ["glad"], antonyms: ["sad"] }] }]);
  assert.deepEqual(def?.meanings[0].antonyms, ["sad"]);
});

test("all four share one look: Live, Swipe, Digest and Saved", () => {
  const read = (f: string) => readFileSync(new URL(`../client/src/components/family-hub/${f}`, import.meta.url), "utf8");
  const kit = read("reads/ReadsKit.tsx");
  for (const part of ["export function ReadsHead", "export function SwipeDeck", "export function Timeline", "export function DigestGroup", "export function SavedList", "export function NewBanner"]) assert.ok(kit.includes(part), part);
  // Today in history has its own layouts C and A on the iOS kit (the owner, Jan 1, 2027), still Live, Swipe, Digest, Saved.
  const hist = read("TodayInHistory.tsx");
  for (const id of ["history-tab-live", "history-tab-swipe", "history-tab-digest", "history-tab-saved"]) assert.ok(hist.includes(id), id);
  assert.match(hist, /<DigestGroup /); assert.match(hist, /useReadView\(/);
  for (const f of ["Trending.tsx", "Dictionary.tsx"]) {
    const src = read(f);
    assert.match(src, /<ReadsHead /, f);
    assert.match(src, /<SwipeDeck /, f);
    assert.match(src, /<DigestGroup /, f);
    assert.match(src, /useReadView\(/, f);
  }
  const news = read("News.tsx");
  assert.match(news, /<ReadsHead /, "News.tsx");
  assert.match(news, /<NewsSwipeFeed/, "News.tsx uses Reels + Paper swipe feed");
  assert.match(news, /<DigestGroup /, "News.tsx");
  // News always opens on its full-screen swipe page now (the owner, Jan 1, 2027: "I want a full swipe page, not the
  // other stuff"), so it no longer reopens the view used last (useReadView); Live, Digest and Saved are in its ••• sheet.
  assert.match(news, /const \[view, setView\] = useState<ReadView>\("swipe"\);/, "News.tsx opens on Swipe");
  assert.match(news, /goView\("live"\)[\s\S]*goView\("digest"\)[\s\S]*goView\("saved"\)/, "News.tsx: Live, Digest and Saved from •••");
  assert.match(news, /<AlertsButton /);
  assert.match(news, /follows/);
  assert.match(news, /muted/);
  assert.match(read("TodayInHistory.tsx"), /Guess the year/);
  assert.match(read("Trending.tsx"), /in News/);
  assert.match(read("Dictionary.tsx"), /Flashcards/);
  const settings = read("NotificationSettings.tsx");
  for (const s of ["Morning news brief", "Words you follow", "My topics, taking turns", "News days"]) assert.ok(settings.includes(s), s);
});
