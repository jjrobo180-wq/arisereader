// Arise Website Maker, round two (Dec 15, 2026, the owner: "i also want arise sites plugins to be updated with more features
// and templates"): six more templates (24), and a team, events with Add to calendar, a video, an email list to join, a
// map, a bar of buttons on phones, a countdown, and the words Google shows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SECTION_ORDER, SITE_TEMPLATES, calendarLink, cleanRequest, cleanSite, publicView, sitePage, starterSite, upcomingEvents, videoEmbed,
} from "../shared/ariseSites";

const NOW = new Date("2026-12-15T17:00:00Z"); // 10 AM in Denver
const page = (raw: any) => sitePage(publicView(cleanSite(raw)), { mode: "site", api: "/api/sites/public/maya", home: "/s/maya", origin: "https://arisetodo.com", now: NOW });

test("six new templates, each starting filled in for its kind of business", () => {
  for (const id of ["fade", "sweet", "garage", "paws", "counsel", "launch"] as const) {
    assert.ok(SITE_TEMPLATES.some((t) => t.id === id), id);
    const s = cleanSite(starterSite(id, "Test Co"));
    assert.equal(s.template, id);
    assert.ok(s.items.length >= 2, `${id} has things to book or order`);
    assert.ok(s.faq.length >= 1, `${id} has questions`);
    assert.equal(s.reviews.length, 0, "never made-up reviews");
  }
});

test("new parts are kept safe", () => {
  const s = cleanSite({
    team: [{ name: "Maya", role: "Owner", bio: "Cutting hair for 10 years", photo: "javascript:x" }, { name: "" }],
    events: [{ date: "2026-12-20", time: "18:00", title: "Open house", place: "123 Main St" }, { date: "nope", title: "x" }, { date: "2026-12-18", title: "Earlier" }],
    video: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", signup: { on: true, title: "", text: "Deals and news" },
    countdown: { date: "2026-12-31", label: "New Year's party" }, seoTitle: "Maya's Hair · Denver salon", showMap: false, actionBar: false,
  });
  assert.deepEqual(s.team.map((m) => [m.name, m.photo]), [["Maya", ""]]);
  assert.deepEqual(s.events.map((e) => e.title), ["Earlier", "Open house"], "soonest first");
  assert.equal(s.signup.title, "Join the list");
  assert.equal(s.countdown.label, "New Year's party");
  assert.equal(s.showMap, false); assert.equal(s.actionBar, false);
  assert.equal(cleanSite({ video: "https://example.com/v.mp4" }).video, "", "only YouTube or Vimeo");
  assert.equal(cleanSite({}).actionBar, true); assert.equal(cleanSite({}).showMap, true);
  for (const id of ["team", "events", "video", "signup"]) assert.ok(SECTION_ORDER.includes(id as any), id);
  assert.ok(cleanSite({ order: ["contact", "about"] }).order.includes("events"), "older sites get the new sections too");
});

test("videos, events and Add to calendar", () => {
  assert.equal(videoEmbed("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoEmbed("https://www.youtube.com/shorts/abcdefghijk"), "https://www.youtube-nocookie.com/embed/abcdefghijk");
  assert.equal(videoEmbed("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789");
  assert.equal(videoEmbed("https://evil.com/watch?v=dQw4w9WgXcQ"), "");
  const ev = [{ id: "a", date: "2026-12-10", time: "", title: "Past", place: "", text: "", link: "" }, { id: "b", date: "2026-12-15", time: "", title: "Today", place: "", text: "", link: "" }];
  assert.deepEqual(upcomingEvents(ev, "2026-12-15").map((e) => e.title), ["Today"]);
  const link = calendarLink({ id: "c", date: "2026-12-20", time: "23:30", title: "Late show", place: "The Bluebird", text: "", link: "" }, "Maya", "America/Denver");
  assert.match(link, /^https:\/\/calendar\.google\.com\/calendar\/render\?/);
  assert.match(decodeURIComponent(link), /dates=20261220T233000\/20261221T003000/);
  assert.match(decodeURIComponent(calendarLink({ id: "d", date: "2026-12-31", time: "", title: "All day", place: "", text: "", link: "" }, "", "UTC")), /dates=20261231\/20270101/);
});

test("the page shows the new sections, the map, the phone bar, the countdown and Google words", () => {
  const html = page({
    name: "Maya's Hair", tagline: "Fresh cuts", phone: "555-123-4567", address: "123 Main St, Denver", timeZone: "America/Denver",
    items: [{ id: "i1", kind: "book", name: "Haircut", price: 40, minutes: 45 }],
    team: [{ id: "t1", name: "Maya", role: "Owner" }],
    events: [{ id: "e1", date: "2026-12-20", time: "18:00", title: "Open house" }, { id: "e2", date: "2026-12-01", title: "Gone by now" }],
    video: "https://youtu.be/dQw4w9WgXcQ", signup: { on: true, title: "Get deals" }, countdown: { date: "2026-12-25", label: "Christmas" },
    seoTitle: "Maya's Hair · Denver salon", seoDescription: "Haircuts and color in Denver.",
  });
  assert.match(html, /<title>Maya&#39;s Hair · Denver salon<\/title>/);
  assert.match(html, /<meta name="description" content="Haircuts and color in Denver.">/);
  assert.match(html, /id="team"[\s\S]*Owner/);
  assert.match(html, /data-testid="site-events"[\s\S]*Open house/);
  assert.doesNotMatch(html, /Gone by now/);
  assert.match(html, /Add to calendar/);
  assert.match(html, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  assert.match(html, /data-kind="signup"[\s\S]*Get deals|Get deals[\s\S]*data-kind="signup"/);
  assert.match(html, /data-testid="site-map"/);
  assert.match(html, /data-testid="site-action-bar"[\s\S]*Call[\s\S]*Directions[\s\S]*Book now/);
  assert.match(html, /class="has-bar"/);
  assert.match(html, /<b>10<\/b> days to Christmas/);
  assert.match(html, /form\[data-kind=signup\]/, "the join form sends");
  const quiet = page({ name: "X", address: "1 A St", showMap: false, actionBar: false, countdown: { date: "2026-12-01", label: "Past" } });
  assert.doesNotMatch(quiet, /data-testid="site-map"|data-testid="site-action-bar"|site-countdown/);
});

test("joining the list: only with an email, only when it's on, and it reaches the Inbox", () => {
  const on = cleanSite({ signup: { on: true } }), off = cleanSite({});
  assert.equal(cleanRequest(off, "signup", { email: "a@b.co" }).problem, "This site doesn't have a list to join.");
  assert.equal(cleanRequest(on, "signup", { email: "nope" }).problem, "Add your email.");
  assert.deepEqual(cleanRequest(on, "signup", { email: "a@b.co", name: "Ann", message: "x" }).entry, { kind: "signup", name: "Ann", email: "a@b.co", phone: "", message: "" });
  const server = readFileSync(new URL("../server/ariseSites.ts", import.meta.url), "utf8");
  assert.match(server, /app\.post\("\/api\/sites\/public\/:slug\/signup", receive\("signup"\)\)/);
  assert.match(server, /Someone joined your list/);
  const ui = readFileSync(new URL("../client/src/components/sites/SitesApp.tsx", import.meta.url), "utf8");
  for (const id of ["sites-add-event", "sites-add-team", "sites-video", "sites-signup", "sites-countdown", "sites-seo-title", "sites-action-bar", "sites-copy-list"]) assert.ok(ui.includes(`data-testid="${id}"`), id);
  assert.match(ui, /Joined your list/);
});
