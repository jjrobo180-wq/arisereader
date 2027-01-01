// Marquee (the owner, Dec 29, 2026: "add this as a theme looking exactly like what the prototype is … this would be a
// dark mode so … ship a day mode as well … add this theme also to the first time user setup"; canvas "Arise To Do
// poster theme"): bold poster type, a poster Home, Spotlight's flat bar in its own colors, in every hub and in setup.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MENU_LOOKS, PHONE_ACCENT, SETUP_LOOKS, phoneLookOf } from "../shared/hubLayout";
import { MARQUEE_TILES, marqueeHello, marqueeTileFor, marqueeTileLine, marqueeToday, marqueeWhen } from "../shared/marquee";

const read = (f: string) => readFileSync(f, "utf8");

test("Marquee is a look people can pick, keeps its own look at night, and is in setup", () => {
  assert.ok(MENU_LOOKS.some((m) => m.id === "marquee" && m.label === "Marquee"));
  assert.equal(phoneLookOf("marquee", false), "marquee");
  assert.equal(phoneLookOf("marquee", true), "marquee");
  assert.ok(PHONE_ACCENT.marquee);
  assert.ok(SETUP_LOOKS.some((l) => l.id === "marquee" && l.kind === "menu" && l.tagline));
  assert.match(read("client/src/components/DuoSetup.tsx"), /marquee: "Marquee"/);
});

test("Home's today: what's left, what was done today, and the banner's words", () => {
  const today = "2026-12-29";
  const tasks = [
    { id: "a", title: "Pick up groceries", dueDate: today, dueTime: "18:30", done: false },
    { id: "b", title: "Return books", dueDate: "2026-12-28", done: false },
    { id: "c", title: "Workout", dueDate: today, done: true, doneAt: new Date(2026, 11, 29, 7).toISOString() },
    { id: "d", title: "Next week", dueDate: "2027-01-04", done: false },
  ];
  const t = marqueeToday(tasks, today);
  assert.deepEqual(t.left.map((x) => x.id), ["b", "a"]);
  assert.equal(t.done, 1);
  assert.equal(t.banner, "2 left");
  assert.equal(t.line, "1 of 3 done today. Lock in.");
  assert.equal(marqueeToday([tasks[2]], today).banner, "All done");
  assert.equal(marqueeToday([], today).line, "Nothing due today. Add something to lock in.");
  assert.equal(marqueeWhen(tasks[0], today), "6:30 PM");
  assert.equal(marqueeWhen(tasks[1], today), "Overdue");
  assert.equal(marqueeHello(8), "Good morning");
  assert.equal(marqueeHello(20), "Good evening");
  assert.equal(marqueeTileFor("money"), marqueeTileFor("money"));
  assert.ok(MARQUEE_TILES.includes(marqueeTileFor("notes")));
});

test("every hub draws Marquee's Home and opens its menu Quiet's way by day and Night's at night", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /const mqHome = \(phoneLook === "marquee" \|\| \(quiet && layout\.menuLook === "marquee"\)\)/, f);
    assert.match(s, /<MarqueeHome hubLabel=/, f);
    // Marquee has its own drawer now (Shelves and Grid, Dec 30, 2026), so it's passed through as itself.
    assert.match(s, /<PhoneLookMenu look=\{phoneLook === "side" \? \(night \? "night" : "quiet"\) : phoneLook\}/, f);
  }
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  // The floating black bar, like the other looks (the owner, Dec 30, 2026: "I want this as the bar at the bottom").
  assert.match(bar, /const spot = look === "spotlight";/);
  assert.match(bar, /\(night && look === "marquee"\)/);
});

test("its night is the prototype and its day the light twin, in the Plugin Store's poster type", () => {
  const css = read("client/src/marquee.css");
  assert.match(css, /bebas-neue-latin\.woff2/);
  assert.match(css, /\[data-phone-look="marquee"\]\[data-phone-night\], \[data-quiet-look="marquee"\]\[data-quiet-night\] \{\n  --mq-bg: #0b0b0d;/);
  assert.match(css, /--mq-bg: #ffffff; --mq-ink: #0b0b0d;/); // pure white by day, not off-white (Dec 29, 2026)
  assert.match(css, /\.mq-banner \{[^}]*background: #1c3a20;/);
  assert.doesNotMatch(css, /\.spot-bar\[data-phone-bar="marquee"\]/);
  const home = read("client/src/components/marquee/MarqueeHome.tsx");
  for (const id of ["marquee-home", "marquee-banner", "marquee-next", "marquee-tiles"]) assert.match(home, new RegExp(`data-testid="${id}"`));
});

test("Marquee has no plugin drawer: its bar has no Plugins tab, since Home lists every plugin (Dec 30, 2026)", () => {
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  assert.match(bar, /\{look !== "marquee" \? <button type="button" onClick=\{\(\) => \(look && onPlugins \? onPlugins\(\) : window\.dispatchEvent\(new Event\(OPEN_APPS_EVENT\)\)\)\}/); // its Store takes the spot (Jan 1, 2027)
});

test("Home, perfected: Up next inside the green banner, contained icons, rounded everything (Dec 31, 2026)", () => {
  const home = read("client/src/components/marquee/MarqueeHome.tsx");
  const banner = home.slice(home.indexOf('className="mq-banner"'), home.indexOf("</section>"));
  assert.match(banner, /data-testid="marquee-next"/); // the rows are in the banner
  assert.match(banner, /className="mq-next-row" onClick=\{\(\) => onToggle\(t\.id\)\}/);
  assert.match(banner, /className="mq-next-all" onClick=\{onTasks\}/);
  assert.doesNotMatch(home, /mq-tile-art/);
  assert.match(home, /className="mq-tile-icon"/);
  const css = read("client/src/marquee.css");
  assert.match(css, /\.mq-tile \{[^}]*border-radius: 22px;/);
  assert.match(css, /\.mq-tile-icon \{[^}]*width: 44px; height: 44px;[^}]*border-radius: 13px;/);
  assert.match(css, /\.mq-tiles \{[^}]*gap: 12px;/);
  assert.match(read("client/src/components/teacher-hub/taskDesignMarquee.css"), /\.mqt-list \{[^}]*border-radius: 18px;/);
  assert.match(read("client/src/components/family-hub/marqueeCalendar.css"), /\.mqc-event \{[^}]*border-radius: 22px;/);
});

test("each tile's short line is real: Tasks says what's left, others their new count or nothing", () => {
  assert.equal(marqueeTileLine({ id: "tasks" }, 2), "2 to do today");
  assert.equal(marqueeTileLine({ id: "tasks" }, 0), "All done today");
  assert.equal(marqueeTileLine({ id: "photos", badge: 3 }, 1), "3 new");
  assert.equal(marqueeTileLine({ id: "notes" }, 1), "");
});

test("search and the bell's pop-up in Marquee's style, the pop-up a small popover", () => {
  const css = read("client/src/marquee.css");
  assert.match(css, /\[data-testid="hub-search"\] \{ background: var\(--mq-bg\) !important;/);
  assert.match(css, /\[data-testid="hub-search"\] \.hub-search-head input \{[^}]*border-radius: 999px; background: var\(--mq-card\);/);
  const skins = read("client/src/components/notifSkins.css");
  assert.match(skins, /\.hub-notif\[data-skin="marquee"\] \{ width: min\(320px, calc\(100vw - 24px\)\) !important; max-height: min\(58vh, 480px\) !important; \}/);
});

test("the Plugin Store is on every bottom bar, in every look and every hub (Dec 31, 2026)", () => {
  const bar = read("client/src/components/family-hub/PhoneTabBar.tsx");
  assert.equal((bar.match(/data-testid=\{id\("tab-store"\)\}/g) || []).length, 4); // Spotlight, White, Arise OS, the floating bar
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(f), /store=\{store\} onStore=\{\(\) => \{ closeApps\(\); setAddMenu\(false\); setStoreOpenApp\(null\); setStore\(true\); \}\}/, f);
  assert.match(read("client/src/spotlight.css"), /\.spot-bar \{[^}]*grid-auto-flow: column; grid-auto-columns: minmax\(0, 1fr\);/);
});
