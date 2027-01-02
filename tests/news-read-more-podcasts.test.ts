// News, Jan 1, 2027 (the owner): "Some pics aren't showing for the news - get rid of the emojis and all emojis - add a
// read more button that allows more information about the news article - add a podcast button that shows what's in the
// podcast app about that specific news story".
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  articleMore, bareHeadline, bestBingHit, bingNewsUrl, findNewsMore, findNewsPhoto, headlineMatch, parseBingNews,
  type FetchAsk,
} from "../shared/newsStoryPhotos";
import { podcastEpisodeLink, rankStoryEpisodes, storyPodcastQueries } from "../shared/newsPodcasts";

const TITLE = "Senate passes stopgap bill to avert government shutdown";
const GLINK = "https://news.google.com/rss/articles/CBMiZ2h0dHBzOi8vZXhhbXBsZS5jb20veHh4?oc=5";
const ITEM = { link: GLINK, title: `${TITLE} - Reuters`, source: "Reuters" };
const ARTICLE = "https://www.reuters.com/world/us/senate-passes-stopgap-2027-01-01/";
const BING = `<?xml version="1.0"?><rss xmlns:News="https://www.bing.com/news/search?q=x&amp;format=rss"><channel>
<item><title>Something else entirely about sports</title><link>http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fespn.com%2fa&amp;c=1</link><News:Source>ESPN</News:Source></item>
<item><title>Senate passes stopgap bill to avert government shutdown</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fwww.reuters.com%2fworld%2fus%2fsenate-passes-stopgap-2027-01-01%2f&amp;c=2</link><News:Source>Reuters</News:Source><News:Image>http://www.bing.com/th?id=OVFT.abc123&amp;pid=News</News:Image></item>
</channel></rss>`;

function web(pages: Record<string, { status?: number; text: string } | Error>) {
  const asked: { url: string; ask?: FetchAsk }[] = [];
  const fetchText = async (url: string, ask?: FetchAsk) => {
    asked.push({ url, ask });
    const p = pages[url];
    if (!p) return { status: 404, url, text: "" };
    if (p instanceof Error) throw p;
    return { status: p.status ?? 200, url, text: p.text };
  };
  return { fetchText, asked };
}
const noCommons = { getJson: async () => ({ query: { pages: {} } }) } as any;

test("Bing News's feed gives the publisher's address and the story's picture at its own size", () => {
  const hits = parseBingNews(BING);
  assert.equal(hits.length, 2);
  assert.equal(hits[1].url, ARTICLE);
  assert.equal(hits[1].source, "Reuters");
  assert.match(hits[1].image, /^https:\/\/www\.bing\.com\/th\?id=OVFT\.abc123/);
  // At its own size, not blown up to 1000 × 560 (soft; the owner, Jan 2, 2027: "others show horrible quality"): the
  // app frames a small one sharp instead (NewsSwipeFeed.tsx SHARP_WIDTH).
  assert.doesNotMatch(hits[1].image, /[?&](w|h|c)=/);
  assert.equal(bestBingHit(hits, TITLE, "Reuters")?.url, ARTICLE);
  assert.equal(bestBingHit(hits, "Mars rover finds ancient lake bed", "NASA"), null, "a different story is never used");
  assert.equal(bareHeadline(ITEM.title, ITEM.source), TITLE);
  assert.ok(headlineMatch(TITLE, "Senate passes a stopgap bill") > 0.6);
});

test("when Google's link can't be turned into the publisher's, the photo comes through Bing News", async () => {
  const og = `<html><head><meta property="og:image" content="https://www.reuters.com/resizer/senate-vote.jpg"></head><body></body></html>`;
  const w = web({ [bingNewsUrl(TITLE)]: { text: BING }, [ARTICLE]: { text: og } });
  const p = await findNewsPhoto(ITEM, { fetchText: w.fetchText, getJson: noCommons.getJson });
  assert.deepEqual(p, { src: "https://www.reuters.com/resizer/senate-vote.jpg", kind: "article", credit: "Reuters", page: ARTICLE });
  // The publisher's page has no photo: Bing's picture of the story.
  const w2 = web({ [bingNewsUrl(TITLE)]: { text: BING }, [ARTICLE]: { status: 403, text: "" } });
  const p2 = await findNewsPhoto(ITEM, { fetchText: w2.fetchText, getJson: noCommons.getJson });
  assert.equal(p2?.kind, "article");
  assert.match(p2!.src, /bing\.com\/th\?id=OVFT\.abc123/);
});

test("Read more: the article's description and at most three short paragraphs, never the boilerplate", async () => {
  const long = "The Senate voted 77 to 21 late Thursday to keep the government open through March, sending the measure to the House. ".repeat(12);
  const html = `<html><head><meta property="og:description" content="The vote keeps agencies funded for ten more weeks."><meta property="og:image" content="https://cdn.example.com/photo.jpg"></head><body>
    <nav><p>Home News Sports Business and more links that are long enough to count as text here</p></nav>
    <article><p>Subscribe to our newsletter to get the latest headlines delivered every morning to you.</p>
    <p>Lawmakers reached the deal after two days of talks between the leaders of both parties in the chamber.</p>
    <p>${long}</p><p>The House is expected to take up the bill on Friday morning before the midnight deadline arrives.</p>
    <p>A fourth paragraph that should never be shown because only three are allowed in Read more at most.</p></article></body></html>`;
  const m = articleMore(html, ARTICLE);
  assert.equal(m.description, "The vote keeps agencies funded for ten more weeks.");
  assert.ok(m.paragraphs.length >= 1 && m.paragraphs.length <= 3);
  assert.ok(!m.paragraphs.some((p) => /subscribe|Home News/i.test(p)));
  assert.ok(m.paragraphs.join("").length <= 900, "a preview, not the article");
  assert.equal(m.image, "https://cdn.example.com/photo.jpg");
  const w = web({ [bingNewsUrl(TITLE)]: { text: BING }, [ARTICLE]: { text: html } });
  const got = await findNewsMore(ITEM, w.fetchText);
  assert.equal(got?.url, ARTICLE);
  assert.equal(w.asked.find((a) => a.url === ARTICLE)?.ask?.headOnly, undefined, "the whole page is read for Read more");
});

test("Podcasts: searches for who and what the headline names, and keeps recent episodes really about it", () => {
  const qs = storyPodcastQueries("Elon Musk says Tesla will build robotaxis in Texas - CNBC", "CNBC");
  assert.ok(qs.length >= 1 && qs.length <= 3);
  assert.ok(qs.some((q) => /Musk|Tesla/.test(q)), qs.join(" | "));
  const now = Date.parse("2027-01-02T00:00:00Z");
  const ep = (id: string, title: string, daysAgo: number, about = "") => ({ id, showId: "s" + id, show: "Show " + id, title, about, date: new Date(now - daysAgo * 86_400_000).toISOString(), audio: "https://a.example/x.mp3", secs: 1800 });
  const out = rankStoryEpisodes([
    ep("1", "Tesla robotaxis are coming to Texas, Musk says", 1),
    ep("2", "Gardening tips for winter", 1),
    ep("3", "Musk's Tesla robotaxi plan for Texas, explained", 40),
    ep("4", "Daily news: robotaxis in Texas", 2, "Elon Musk said Tesla will build robotaxis in Texas."),
    ep("1", "Tesla robotaxis are coming to Texas, Musk says", 1),
  ], "Elon Musk says Tesla will build robotaxis in Texas - CNBC", "CNBC", now);
  assert.deepEqual(out.map((e) => e.id).sort(), ["1", "4"], "on topic, recent, each once");
});

test("a podcast opens in Arise Podcasts, in this hub (LifeHub from WorkHub)", () => {
  assert.equal(podcastEpisodeLink("#/lifehub?go=news", "12", "34"), "#/lifehub?go=podster&s=12&e=34");
  assert.equal(podcastEpisodeLink("#/familyhub", "12", "34"), "#/familyhub?go=podster&s=12&e=34");
  assert.equal(podcastEpisodeLink("#/workhub?tab=news", "12", "34"), "#/lifehub?go=podster&s=12&e=34");
  assert.equal(podcastEpisodeLink("", "a b", "c"), "#/lifehub?go=podster&s=a%20b&e=c");
});

test("News has Read more and Podcasts on every story, no emoji, and pictures that ignore hotlink checks", () => {
  const feed = readFileSync("client/src/components/family-hub/NewsSwipeFeed.tsx", "utf8");
  const code = feed.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
  assert.doesNotMatch(code, /[\u2190-\u21FF\u2600-\u27BF\u25CF\u{1F300}-\u{1FAFF}\uFE0F]/u, "no emoji or symbol characters in what News shows");
  assert.match(feed, /data-testid="news-read-more"/);
  assert.match(feed, /data-testid="news-podcasts"/);
  assert.equal((feed.match(/\{storyButtons\(c\)\}/g) ?? []).length, 2, "Reels and Paper");
  // Both photos (the story's own and the one found) go through TrimmedImg, whose <img> ignores hotlink checks.
  assert.equal((feed.match(/<TrimmedImg /g) ?? []).length, 2);
  assert.match(feed, /function TrimmedImg[\s\S]*?referrerPolicy="no-referrer"/);
  const server = readFileSync("server/newsStoryPhotos.ts", "utf8");
  assert.match(server, /app\.post\("\/api\/arise-todo\/news\/more", auth,/);
  assert.match(server, /news_photo:v2:/);
});
