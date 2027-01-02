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
  assert.match(swipe, /data-testid="news-swipe-feed"[\s\S]{0,120}>\s*\{topControls\}/);
  assert.match(swipe, /arise-news-swipe-style/);

  const news = readFileSync(new URL("../client/src/components/family-hub/News.tsx", import.meta.url), "utf8");
  assert.match(news, /<NewsSwipeFeed/);
  assert.match(news, /Always show Breaking first/);
  assert.match(news, /<StorySidesSheet/);
});

// The owner, Jan 1, 2027: "I want a full swipe page, not the other stuff ... make sure to add the menu bar" (the approved
// prototype). The old page head (NEWS / the date / a blurb / Alerts / Topics / refresh / Live Swipe Digest Saved) with
// the feed in a rounded box above it is gone: News opens straight into the stories, full screen, under the hub's bar.
test("News opens as one full-screen swipe page under the hub's menu bar, in every hub", () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const news = read("client/src/components/family-hub/News.tsx");
  const swipe = read("client/src/components/family-hub/NewsSwipeFeed.tsx");
  const css = read("client/src/components/family-hub/newsSwipe.css");
  // Swipe first, with nothing drawn around it; the head is only on Live, Digest and Saved.
  assert.match(news, /if \(view === "swipe"\) \{\n\s+return <>\n\s+<NewsSwipeFeed/);
  assert.ok(news.indexOf("<ReadsHead ") > news.indexOf('if (view === "swipe")'), "no page head over the swipe page");
  // ••• holds the other ways to read, topics, town and follows, alerts, refresh and search.
  for (const id of ["news-menu-live", "news-menu-digest", "news-menu-saved", "news-menu-topics", "news-menu-alerts", "news-menu-refresh"]) assert.ok(news.includes(`data-testid="${id}"`), id);
  assert.match(news, /aria-label="Search the news" enterKeyHint="search"/);
  assert.match(swipe, /data-testid="news-more"/);
  // Full screen on a phone, under the bar (PhoneTabBar is z-[45], the hub's header z-40); beside a computer's sidebar
  // it fills the page's height instead. The bar's room is measured with the podcast feed's test for the bar.
  assert.match(css, /\.nsf-root\.nsf-screen \{ position: fixed; inset: 0; z-index: 43; \}/);
  assert.match(read("client/src/components/family-hub/PhoneTabBar.tsx"), /"z-\[45\]"/);
  assert.match(swipe, /const BAR = '\[data-phone-bar\], nav\[data-duo-chrome\]\[data-testid\$="tab-bar"\]';/);
  assert.match(css, /--nsf-top: var\(--sat, env\(safe-area-inset-top, 0px\)\);/, "under the clock, with the app's room for it");
  assert.match(css, /\.nsf-body \{[^}]*bottom: calc\(max\(var\(--nsf-bar\), env\(safe-area-inset-bottom, 0px\)\) \+ 14px\)/, "words above the bar");
  assert.match(swipe, /lockPageScroll\(\{ fixed: true \}\)/, "the hub holds still behind it");
  // One story per swipe.
  assert.match(css, /scroll-snap-type: y mandatory/);
  assert.match(css, /scroll-snap-stop: always/);
  // Breaking's live line and the quiet refresh's new stories; Blindspots' count; Local asks for the town.
  assert.match(swipe, /<b>LIVE<\/b>/);
  assert.match(swipe, /data-testid="news-new-stories"/);
  assert.match(news, /fresh=\{feed\.fresh\}\n\s+onShowNew=\{feed\.showNew\}/);
  assert.match(swipe, /data-testid="news-needs-place"/);
  // Hide mutes the outlet, with Undo.
  assert.match(swipe, /say\(`Hiding \$\{source\}`, \(\) => \{ onUnmute\(source\); \}\);/);
  // Paper: each side's own headline, or says there's none.
  assert.match(swipe, /No \{SIDE_LABEL\[lens\]\.toLowerCase\(\)\} outlets yet/);
  // Photos: the story on screen and the next few, from lib/newsPhotos.ts, with the credit; a line drawing until then.
  assert.match(swipe, /import \{ useNewsPhotos \} from "@\/lib\/newsPhotos";/);
  assert.match(swipe, /clusters\.slice\(Math\.max\(0, index - 1\), index \+ 1 \+ PHOTOS_AHEAD\)/);
  assert.match(swipe, /Photo: \{p\.credit\}/);
  assert.doesNotMatch(swipe, /function initials\(/, "no big outlet initials for a backdrop");
  // The same News in LifeHub and FamilyHub, and in WorkHub.
  assert.match(read("client/src/components/family-hub/lifeApps.tsx"), /news: \(p\) => <News \{\.\.\.p\} \/>/);
  assert.match(read("client/src/components/teacher-hub/WorkReadsApp.tsx"), /import News from "@\/components\/family-hub\/News";/);
});

test("the backdrop's drawing follows what the story is about", async () => {
  const { glyphFor } = await import("../client/src/components/family-hub/newsGlyphs");
  assert.notEqual(glyphFor("Storm floods the coast").d, glyphFor("Senate passes the bill").d);
  assert.equal(glyphFor("Something happened", "Technology").d, glyphFor("New chip", "").d);
  assert.equal(glyphFor("Something happened").d, glyphFor("Another thing", "Top stories").d, "the plain newspaper otherwise");
  assert.match(glyphFor("Storm").tint[0], /^#[0-9a-f]{6}$/);
});
