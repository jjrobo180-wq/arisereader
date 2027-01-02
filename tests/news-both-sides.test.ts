// Tests for Arise News combined Reels (01) + Paper (02) Swipe Feed, Breaking feed, Local visibility, and Both Sides clustering.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEWS_TOPICS, newsFeedUrl, parseNewsRss } from "../shared/todoNews";
import { biasSplit, clusterNews, isBreakingHeadline, lookupOutlet } from "../shared/newsBias";

test("Breaking news topic and RSS feed address", () => {
  assert.equal(NEWS_TOPICS[0].id, "breaking");
  assert.equal(NEWS_TOPICS[0].label, "Breaking");
  const url = newsFeedUrl("breaking");
  assert.ok(url && url.startsWith("https://news.google.com/rss/search?q="));
  assert.match(url, /breaking%20news%20when%3A6h/);
});

test("parseNewsRss extracts safe https images and related outlet coverage", () => {
  const xml = `<rss><channel><item>
    <title>Senate passes energy grid bill - Reuters</title>
    <link>https://news.google.com/rss/articles/lead1</link>
    <pubDate>Fri, 01 Jan 2027 23:00:00 GMT</pubDate>
    <source url="https://reuters.com">Reuters</source>
    <media:content url="https://cdn.example.com/grid.jpg" medium="image" />
    <description><![CDATA[
      <ol>
        <li><a href="https://news.google.com/rss/articles/rel1">Democrats hail grid bill investment</a>&nbsp;<font color="#6f6f6f">NPR</font></li>
        <li><a href="https://news.google.com/rss/articles/rel2">GOP warns energy bill raises costs</a>&nbsp;<font color="#6f6f6f">Fox News</font></li>
        <li><a href="javascript:alert(1)">Bad link dropped</a>&nbsp;<font>Bad</font></li>
      </ol>
    ]]></description>
  </item></channel></rss>`;
  const items = parseNewsRss(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].image, "https://cdn.example.com/grid.jpg");
  assert.deepEqual(items[0].related?.map((r) => [r.source, r.title]), [
    ["NPR", "Democrats hail grid bill investment"],
    ["Fox News", "GOP warns energy bill raises costs"],
  ]);
});

test("lookupOutlet classifies major outlets accurately and handles unknown local sources honestly", () => {
  assert.equal(lookupOutlet("AP News").meta.side, "C");
  assert.equal(lookupOutlet("The New York Times").meta.side, "L");
  assert.equal(lookupOutlet("Fox News").meta.side, "R");
  assert.equal(lookupOutlet("Wall Street Journal").meta.side, "R");
  assert.equal(lookupOutlet("Wall Street Journal").meta.factuality, "Very High");
  const unknown = lookupOutlet("Smalltown Gazette");
  assert.equal(unknown.known, false);
  assert.equal(unknown.meta.factuality, "Unknown");
});

test("clusterNews groups related headlines, computes L/C/R split, flags Blindspots, and keeps single sources honest", () => {
  const now = Date.parse("2027-01-02T00:00:00Z");
  const clusters = clusterNews([
    {
      title: "Senate passes energy grid bill",
      source: "Reuters",
      link: "https://example.com/reuters-grid",
      published: "2027-01-01T23:30:00Z",
      related: [
        { title: "Senate passes grid bill with climate funding", source: "NPR", link: "https://example.com/npr-grid" },
        { title: "Senate passes energy grid bill amid cost debate", source: "Fox News", link: "https://example.com/fox-grid" },
      ],
    },
    {
      title: "Border funding talks stall in late vote",
      source: "Fox News",
      link: "https://example.com/fox-border",
      published: "2027-01-01T20:00:00Z",
      related: [
        { title: "Border funding talks stall as senators split", source: "New York Post", link: "https://example.com/nyp-border" },
        { title: "Border funding talks stall ahead of deadline", source: "National Review", link: "https://example.com/nr-border" },
      ],
    },
    {
      title: "Denver library opens new reading wing",
      source: "Smalltown Gazette",
      link: "https://example.com/library",
      published: "2027-01-01T18:00:00Z",
    },
  ], "Top stories", now);

  assert.equal(clusters.length, 3);
  const grid = clusters[0];
  assert.equal(grid.outlets, 3);
  assert.deepEqual(grid.counts, { L: 1, C: 1, R: 1 });
  assert.equal(grid.blindspot, null);
  assert.equal(grid.breaking, true);

  const border = clusters[1];
  assert.equal(border.outlets, 3);
  assert.equal(border.r, 100);
  assert.equal(border.blindspot, "Blindspot for the Left");
  assert.equal(border.breaking, false);

  const library = clusters[2];
  assert.equal(library.singleSource, true);
  assert.equal(library.outlets, 1);
  assert.equal(library.blindspot, null);

  assert.equal(isBreakingHeadline("2027-01-01T23:00:00Z", now), true);
  assert.equal(isBreakingHeadline("2027-01-01T18:00:00Z", now), false);
  assert.deepEqual(biasSplit({ L: 1, C: 2, R: 1 }), { l: 25, c: 50, r: 25, total: 4 });
});

test("NewsSwipeFeed keeps Reels/Paper toggle and shows Breaking, For you, Blindspots, and Local in both modes", () => {
  const swipe = readFileSync(new URL("../client/src/components/family-hub/NewsSwipeFeed.tsx", import.meta.url), "utf8");
  assert.match(swipe, /data-testid="news-swipe-style-toggle"/);
  assert.match(swipe, /data-testid="news-style-reels"/);
  assert.match(swipe, /data-testid="news-style-paper"/);
  assert.match(swipe, /\{ id: "breaking", label: "Breaking"/);
  assert.match(swipe, /\{ id: "top", label: "For you"/);
  assert.match(swipe, /\{ id: "blindspots", label: "Blindspots"/);
  assert.match(swipe, /\{ id: "local", label: localLabel \}/);
  // topControls must render unconditionally regardless of style (reels or paper)
  assert.match(swipe, /data-testid="news-swipe-feed"[\s\S]{0,200}\{topControls\}/);
  assert.match(swipe, /arise-news-swipe-style/);

  const news = readFileSync(new URL("../client/src/components/family-hub/News.tsx", import.meta.url), "utf8");
  assert.match(news, /<NewsSwipeFeed/);
  assert.match(news, /Always show Breaking first/);
  assert.match(news, /<StorySidesSheet/);
});
