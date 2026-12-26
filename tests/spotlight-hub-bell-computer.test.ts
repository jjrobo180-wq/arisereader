// Spotlight fixes (the owner, Dec 25, 2026, from a phone screenshot and a computer one): the hub pill switches hubs,
// the bell is at the top of the band, the notifications panel matches Spotlight, and a computer gets Spotlight's Home
// and Tasks too, in LifeHub, FamilyHub and WorkHub.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const home = read("client/src/components/spotlight/SpotlightHome.tsx");
const css = read("client/src/spotlight.css");

test("tapping the hub pill opens the hubs, and one tap switches", () => {
  assert.match(home, /export function SpotHubPill/);
  assert.match(home, /<SpotHubPill label=\{p\.hubLabel\} current=\{p\.current\} \/>/);
  assert.match(home, /const hubs = useHubChips\(current\)/);
  assert.match(home, /switchHub\(h\.href as "#\/workhub", e\)/, "a hub in the menu opens it");
  assert.match(home, /aria-haspopup="menu" aria-expanded=\{open\}/);
  assert.match(home, /data-testid="spot-hub-new"/, "New hub stays at the bottom");
  assert.doesNotMatch(home, /className="spot-pill"[^>]*onClick=\{\(\) => window\.dispatchEvent\(new CustomEvent\(HUBS_OPEN_EVENT\)\)\}/, "the pill no longer only opens New hub");
  // Every hub hands over which hub is open.
  assert.match(read("client/src/pages/AriseTodo.tsx"), /current: custom \? `space:\$\{customSpace!\.id\}` : familySpace \? "family" : "todo",/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<SpotlightHome hubLabel=\{space\?\.name \?\? "Work"\} current=\{space \? `space:\$\{space\.id\}` : "hub"\}/);
  assert.match(read("client/src/components/family-hub/FamilyHome.tsx"), /current=\{spot\.current\}/);
  assert.match(css, /\.spot-hubmenu :is\(a, button\)/);
});

test("the bell is at the top of the band, beside the hub", () => {
  const band = home.slice(home.indexOf('<section className="spot-band"'), home.indexOf("</section>"));
  assert.match(band, /<span className="spot-bell spot-bell-top" data-testid="spot-bell">\{p\.bell\}<\/span>/);
  const over = home.slice(home.indexOf('<section className="spot-over">'));
  assert.doesNotMatch(over.slice(0, over.indexOf("</section>")), /spot-bell/, "not in Overview any more");
  assert.match(css, /\.spot-band \.spot-bell-top :is\(button\) \{[^}]*background: #2c2c30 !important; color: #ffffff !important;/);
});

test("the notifications panel matches Spotlight", () => {
  const skins = read("client/src/components/notifSkins.ts");
  assert.match(skins, /\[data-phone-look="spotlight"\], \[data-quiet-look="spotlight"\]'\)\) return "spotlight";/);
  assert.ok(skins.indexOf('return "spotlight"') < skins.indexOf('return "quiet"'), "before the quiet styles");
  const ncss = read("client/src/components/notifSkins.css");
  assert.match(ncss, /\.hub-notif\[data-skin="spotlight"\] \{[^}]*--nf-head: #18181b;[^}]*--nf-bg: #ffffff|\.hub-notif\[data-skin="spotlight"\] \{[^}]*--nf-bg: #ffffff;[^}]*--nf-head: #18181b;/);
  assert.match(ncss, /\.hub-notif\[data-skin="spotlight"\] \.nf-head \.nf-h \{ color: #ffffff;/);
  assert.match(ncss, /data-quiet-night\]\[data-quiet-look="spotlight"\]\) \.hub-notif\[data-skin="spotlight"\]/, "night too");
});

test("a computer gets Spotlight's Home and Tasks, in every hub", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /const spotOn = phoneLook === "spotlight" \|\| \(quiet && layout\.menuLook === "spotlight"\);/, f);
    assert.match(s, /data-spot-top=\{phoneLook && \(spotHome \|\| spotTasks \|\| \(spotOn && store\)\) \? "" : undefined\}/, `${f}: the clock strip is a phone's`);
  }
  assert.match(read("client/src/components/teacher-hub/HubTasks.tsx"), /const spotlight = useSpotlightLook\(\);/);
  assert.match(read("client/src/lib/usePhoneLook.ts"), /\[data-phone-look="spotlight"\], \[data-quiet-look="spotlight"\]/);
  assert.match(home, /if \(!el\.closest\("\[data-phone-look\]"\)\) return;/, "the band stays inside the page's panel");
  assert.match(css, /\[data-quiet-look="spotlight"\] \{ --sp-page: #f2f2f5; --sp-card: #ffffff;/);
  assert.match(css, /\[data-quiet-look="spotlight"\] \.spot-band \{ border-radius: 20px;/);
  assert.match(css, /\[data-quiet-look="spotlight"\] \.spot-stats \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\[data-quiet-look="spotlight"\] \.spot-home \.spot-band > \.spot-events \{ grid-column: 2;/);
});

test("on a computer the band and the widgets under it share one column", () => {
  assert.match(css, /\[data-quiet-look="spotlight"\] \.quiet-main:has\(\.spot-home, \.spot-tasks\) \{ padding-left: max\(40px, calc\(\(100% - 1280px\) \/ 2\)\) !important; padding-right: max\(40px, calc\(\(100% - 1280px\) \/ 2\)\) !important; \}/);
  assert.match(css, /\[data-quiet-look="spotlight"\] :is\(\.spot-home, \.spot-tasks\) \{ max-width: none; width: 100%; \}/);
  assert.match(css, /\[data-quiet-look="spotlight"\] \.spot-bleed \{ margin: 0 !important; \}/, "not centered in a narrower box");
});
