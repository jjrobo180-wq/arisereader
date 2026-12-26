// Arise Website Maker, more templates and features (Dec 15, 2026, the owner: "improve arise sites plugins to make it better
// with more features, perfected with more templates"). shared/ariseSites.ts, components/sites/SitesApp.tsx.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  SECTION_ORDER, SITE_LIMITS, SITE_TEMPLATES, cleanOrder, cleanSite, contrast, directionsUrl, hoursLines, onAccent, publicView, readableAccent, siteSchema, sitePage, socialName, starterSite,
} from "../shared/ariseSites";

const page = (raw: any, extra: Partial<Parameters<typeof sitePage>[1]> = {}) => sitePage(publicView(cleanSite(raw)), { mode: "site", api: "/api/sites/public/maya", home: "/s/maya", origin: "https://arisetodo.com", ...extra });

test("24 templates, each with its own look, readable in light and dark", () => {
  assert.equal(SITE_TEMPLATES.length, 24);
  assert.equal(new Set(SITE_TEMPLATES.map((t) => t.id)).size, 24);
  for (const id of ["iron", "bistro", "lens", "gather", "estate", "classroom", "cause", "pro", "celebrate", "stage", "calm", "folio", "fade", "sweet", "garage", "paws", "counsel", "launch"]) assert.ok(SITE_TEMPLATES.some((t) => t.id === id), id);
  assert.ok(new Set(SITE_TEMPLATES.map((t) => t.hero)).size >= 5, "five hero styles");
  for (const t of SITE_TEMPLATES) for (const p of [t.light, t.dark]) {
    assert.ok(contrast(p.ink, p.bg) >= 7, `${t.id} words`);
    assert.ok(contrast(p.muted, p.bg) >= 4.5, `${t.id} soft words`);
    const a = readableAccent(t.accent, p.bg);
    assert.ok(contrast(a, p.bg) >= 3.2 && contrast(onAccent(a), a) >= 4.5, `${t.id} accent`);
  }
});

test("every template starts filled in for its kind of business, with no made-up reviews or numbers", () => {
  for (const t of SITE_TEMPLATES) {
    const s = cleanSite(starterSite(t.id, "Maya & Co", { timeZone: "America/Denver" }));
    assert.equal(s.template, t.id);
    assert.equal(s.slug, "maya-and-co");
    assert.equal(s.reviews.length, 0, `${t.id}: reviews only come from the owner`);
    assert.equal(s.highlights.length, 0, `${t.id}: facts only come from the owner`);
    const html = page({ ...s, published: true });
    assert.match(html, /<h1>Maya &amp; Co<\/h1>/, t.id);
  }
  const gym = starterSite("iron", "Peak Fitness");
  assert.ok(gym.items.length >= 3 && gym.faq.length >= 2 && gym.openHours.length === 5);
  const bistro = starterSite("bistro", "Corner Bistro");
  assert.deepEqual(Array.from(new Set(bistro.items.map((i) => i.group))), ["Starters", "Mains", "Desserts"]);
});

test("new sections are cleaned: limits, empty ones dropped, stars 1 to 5, a safe link, any order", () => {
  const s = cleanSite({
    announce: "  Closed\nDec 24  ", announceLink: "javascript:alert(1)",
    highlights: [{ value: "10 years", label: "in Denver" }, { value: "", label: "" }, ...Array.from({ length: 6 }, (_, i) => ({ value: `${i}`, label: "x" }))],
    reviews: [{ quote: "Best cut ever", name: "Jasmine", stars: 9 }, { quote: "", name: "No words" }, { quote: "Great", name: "Ray", stars: 0 }],
    faq: [{ q: "Parking?", a: "Out back." }, { q: "No answer", a: "" }],
    openHours: [{ day: 1, start: "09:00", end: "17:00" }, { day: 9, start: "09:00", end: "17:00" }],
    order: ["faq", "faq", "bogus", "about"],
    items: [{ name: "Latte", kind: "order", price: 5, group: "  Coffee  " }],
  });
  assert.equal(s.announce, "Closed Dec 24");
  assert.equal(s.announceLink, "");
  assert.equal(s.highlights.length, SITE_LIMITS.highlights);
  assert.deepEqual(s.reviews.map((r) => [r.name, r.stars]), [["Jasmine", 5], ["Ray", 1]]);
  assert.deepEqual(s.faq.map((f) => f.q), ["Parking?"]);
  assert.equal(s.openHours.length, 1);
  assert.deepEqual(s.order.slice(0, 2), ["faq", "about"]);
  assert.equal(s.order.length, SECTION_ORDER.length);
  assert.deepEqual(cleanOrder(undefined), [...SECTION_ORDER]);
  assert.equal(s.items[0].group, "Coffee");
});

test("the page shows the new sections in the owner's order, escaped, with groups, hours, directions and socials", () => {
  const html = page({
    name: "Maya's Hair", published: true, slug: "maya", template: "iron", about: "We cut hair.",
    announce: "Holiday hours <b>", announceLink: "https://example.com/holidays",
    highlights: [{ value: "10 years", label: "in Denver" }],
    reviews: [{ quote: "Best cut <script>", name: "Jasmine", detail: "Client", stars: 4 }],
    faq: [{ q: "Parking?", a: "Out back." }],
    openHours: [{ day: 1, start: "09:00", end: "17:30" }],
    address: "123 Main St, Denver, CO", phone: "303-555-0100",
    items: [{ id: "a", name: "Cut", kind: "book", price: 40, minutes: 45, group: "Hair" }, { id: "b", name: "Shave", kind: "book", price: 20, minutes: 20, group: "Beard" }, { id: "c", name: "Gift card", kind: "order", price: 50 }],
    links: [{ label: "Insta", url: "https://www.instagram.com/maya" }, { label: "Blog", url: "https://maya.example.com" }],
    order: ["faq", "reviews", "about"],
  });
  assert.match(html, /<div class="announce" data-testid="site-announce"><a href="https:\/\/example\.com\/holidays"[^>]*>Holiday hours &lt;b&gt;<\/a><\/div>/);
  assert.ok(html.indexOf('id="faq"') < html.indexOf('id="reviews"') && html.indexOf('id="reviews"') < html.indexOf('id="about"'), "the owner's order");
  assert.ok(html.indexOf('id="about"') < html.indexOf('id="highlights"'), "the rest follow in the usual order");
  assert.match(html, /<b>10 years<\/b><span>in Denver<\/span>/);
  assert.match(html, /<span class="stars" aria-label="4 out of 5 stars">★★★★☆<\/span><blockquote>Best cut &lt;script&gt;<\/blockquote>/);
  assert.match(html, /<details><summary>Parking\?<\/summary><p>Out back\.<\/p><\/details>/);
  assert.match(html, /<div data-day="1"><span>Monday<\/span><span>9 AM – 5:30 PM<\/span><\/div>/);
  assert.match(html, /<div data-day="0"><span>Sunday<\/span><span>Closed<\/span><\/div>/);
  assert.match(html, /id="open-now" hidden/);
  assert.ok(html.indexOf("<h3 class=\"group\">Hair</h3>") > 0 && html.indexOf("<h3 class=\"group\">Beard</h3>") > html.indexOf("<h3 class=\"group\">Hair</h3>"));
  assert.ok(html.indexOf('data-item="c"') < html.indexOf("<h3 class=\"group\">Hair</h3>"), "ungrouped items first");
  assert.ok(html.includes(`href="${directionsUrl("123 Main St, Denver, CO").replace(/&/g, "&amp;")}"`), "Get directions opens the maps app");
  assert.match(html, /<div class="socials"><a href="https:\/\/www\.instagram\.com\/maya"[^>]*>Instagram<\/a><\/div>/);
  assert.match(html, /text-transform:uppercase/, "Iron's bold headings");
  assert.match(html, /class="hero band noimg"/);
  // Business details for search engines: valid JSON, nothing private, no way out of the script.
  const ld = /<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1];
  const j = JSON.parse(ld);
  assert.equal(j["@type"], "LocalBusiness");
  assert.equal(j.url, "https://arisetodo.com/s/maya");
  assert.deepEqual(j.sameAs, ["https://www.instagram.com/maya"]);
  assert.deepEqual(j.openingHoursSpecification[0], { "@type": "OpeningHoursSpecification", dayOfWeek: "Monday", opens: "09:00", closes: "17:30" });
  assert.doesNotMatch(ld, /</);
  assert.doesNotMatch(page({ name: "X" }, { preview: true }), /ld\+json/, "not in the app's preview");
});

test("helpers: social names, hours lines, schema without an address is an Organization", () => {
  assert.equal(socialName("https://youtu.be/abc"), "YouTube");
  assert.equal(socialName("https://x.com/maya"), "X");
  assert.equal(socialName("https://example.com"), "");
  assert.equal(hoursLines([{ day: 6, start: "10:00", end: "14:00" }, { day: 6, start: "16:00", end: "20:00" }]).find((l) => l.day === 6)!.text, "10 AM – 2 PM, 4 PM – 8 PM");
  assert.equal(siteSchema(publicView(cleanSite({ name: "Folio" })), "")["@type"], "Organization");
});

test("the editor: a Sections tab, page order, menu groups, and every template on the start screen", () => {
  const src = readFileSync("client/src/components/sites/SitesApp.tsx", "utf8");
  assert.match(src, /\{ id: "sections", label: "Sections"/);
  for (const t of ["sites-announce", "sites-add-highlight", "sites-add-review", "sites-add-faq", "sites-order", "sites-item-group"]) assert.match(src, new RegExp(`data-testid="${t}"`), t);
  assert.match(src, /Same as my booking hours/);
  assert.match(src, /with their permission/, "reviews are real customers' words");
  assert.match(src, /starterSite\(t, name, \{ timeZone: deviceZone\(\), newId \}\)/);
  assert.match(src, /SITE_TEMPLATES\.map\(\(t\) => <button key=\{t\.id\}/);
});
