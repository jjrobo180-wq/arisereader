// The phone looks (Dec 3, 2026): each computer menu style has its phone side, the bottom bar kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PHONE_ACCENT, PHONE_LOOK_SWATCHES, phoneLookOf, phoneMenuAZ } from "../shared/hubLayout";

test("each menu style has its phone look; Classic keeps the phone as it was", () => {
  assert.equal(phoneLookOf(undefined, false), "quiet");
  assert.equal(phoneLookOf("quiet", false), "quiet");
  assert.equal(phoneLookOf("finder", false), "finder");
  assert.equal(phoneLookOf("ipad", false), "ipad");
  assert.equal(phoneLookOf("lilac", false), "lilac");
  assert.equal(phoneLookOf("rail", false), "rail");
  assert.equal(phoneLookOf("right", false), "quiet");
  assert.equal(phoneLookOf("list", false), "quiet");
  assert.equal(phoneLookOf("classic", false), null);
  assert.equal(phoneLookOf("classic", true), null);
});

test("night mode is the Night look in every quiet style but Lilac", () => {
  for (const look of ["quiet", "finder", "ipad", "rail"] as const) assert.equal(phoneLookOf(look, true), "night");
});

test("Lilac keeps its slide-aside menu at night, in its night colors, in every hub (Dec 8, 2026)", () => {
  assert.equal(phoneLookOf("lilac", true), "lilac");
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src, /data-phone-night=\{phoneLook && night \? "" : undefined\}/, page);
    assert.match(src, /look=\{phoneLook\} night=\{night\}/, page);
  }
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  assert.match(bar, /darkYou = look === "night" \|\| \(night && look === "lilac"\)/);
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /html:has\(\[data-phone-look="lilac"\]\[data-phone-night\]\) \.plm-lilac \{ background: var\(--lilac-night\)/);
  assert.match(css, /\[data-phone-look="lilac"\]\[data-phone-night\] main\[data-tour\] \{ background: #191919/);
});

test("Finder and iPad use Apple's blue for the + button", () => {
  assert.equal(PHONE_ACCENT.finder, "#0a84ff");
  assert.equal(PHONE_ACCENT.ipad, "#007aff");
  assert.equal(PHONE_ACCENT.quiet, "#7968e5");
  assert.deepEqual(PHONE_LOOK_SWATCHES.map((s) => s.id), ["quiet", "finder", "lilac", "spotlight", "night"]); // Spotlight, Dec 25, 2026
});

test("the iPad sheet lists plugins A–Z and searches them", () => {
  const items = [{ label: "Tasks" }, { label: "arise Classroom" }, { label: "Calendar" }];
  assert.deepEqual(phoneMenuAZ(items).map((i) => i.label), ["arise Classroom", "Calendar", "Tasks"]);
  assert.deepEqual(phoneMenuAZ(items, " cal ").map((i) => i.label), ["Calendar"]);
  assert.deepEqual(phoneMenuAZ(items, "zzz"), []);
});

test("every hub opens its look's menu from the bottom bar", () => {
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src, /<PhoneLookMenu look=\{phoneLook === "side" \? \(night \? "night" : "quiet"\) : phoneLook\}/, page); // Side hubs (Dec 5, 2026)
    assert.match(src, /look=\{phoneLook\} night=\{night\} pluginsOpen=\{lookMenu\}/, page);
    assert.match(src, /data-phone-look=\{phoneLook \?\? undefined\}/, page);
    assert.match(src, /<PhoneRailStrip /, page); // every look since Dec 7, 2026
  }
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  for (const look of ["quiet", "finder", "ipad", "lilac", "rail"]) assert.match(menu, new RegExp(`look === "${look}"`));
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  assert.match(bar, /look && onPlugins \? onPlugins\(\)/);
  assert.match(bar, /look === "finder" &&/);
  assert.match(bar, /darkYou &&/);
});

test("a phone look drops the phone header and the You're-in line: just the crumbs, the title and the sub-hub tabs", () => {
  for (const page of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(page, "utf8");
    assert.match(src, /\{!quiet && !phoneLook && <header/, page);

    assert.match(src, /\{\(quiet \|\| phoneLook\) && (!spotHome && !spotTasks && )?<div className=\{`quiet-page-head\$\{quiet \? "" : " plm-pagehead"\}`\}/, page);
    assert.ok(!src.includes("<HubBanner "), page);
  }
  assert.match(readFileSync("client/src/quiet-menu.css", "utf8"), /\.plm-pagehead \.quiet-crumbs \{ display: none; \}/);
});

test("a phone look never recolors a page's own headers (the Tasks page's purple top washed out in Lilac)", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.doesNotMatch(css, /\[data-phone-look[^\]]*\]\s+header\b/);
});

test("the Plugin Store on a phone: Today, chips, and the bar kept on top, with no hubs strip (Dec 12, 2026)", () => {
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /const phoneStore = !wide && !!phoneLook;/);
  assert.match(store, /const quietStore = \(wide && !!quietLook\) \|\| phoneStore;/);
  assert.doesNotMatch(store, /quiet-store-strip|quietStrip/);
  assert.match(store, /if \(phoneStore\) return <div className="[^"]*" data-testid="phone-store-body">\{body\}<\/div>;/);
  assert.match(store, /\{\(teacher \|\| familySpace \|\| hub === "life"\) && <nav aria-label="Which hub"/);
  assert.match(store, /data-testid="phone-store-where">Adding to/);
  assert.match(store, /window\.addEventListener\(CLOSE_STORE_EVENT, f\)/);
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /body:has\(\[data-phone-store\]\) \[data-phone-bar\] \{ z-index: 83 !important; \}/);
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  assert.match(bar, /onClick=\{\(\) => \{ closeStore\(\); shut\(\); onHome\(\); \}\}/);
});

test("Lilac on a phone: the page is a padded white panel on lilac, nothing reaching its edge", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\[data-phone-look="lilac"\] main\[data-tour\] \{ margin: 6px 0 0 !important; padding: 18px 14px [^;]+!important;[^}]*overflow-x: clip; \}/);
  assert.match(css, /html:has\(\[data-phone-look="lilac"\]\), html:has\(\[data-phone-look="lilac"\]\) body \{ background: var\(--lilac-bg\) !important; \}/);
  assert.match(css, /\[data-phone-hub="life"\]\[data-phone-look="lilac"\] main\[data-tour\] \{ margin: 6px 10px 0 !important; \}/);
});

// Opening was smooth and closing snapped shut (the owner, Dec 5, 2026): every look leaves the way it came in.
test("every phone menu animates closing, however it was closed", () => {
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.match(menu, /if \(!shown\) return null;/);
  assert.match(menu, /setClosing\(true\);\n\s+const t = window\.setTimeout\(\(\) => \{ setShown\(false\); setClosing\(false\); \}, look === "lilac" \? 380 : look === "spotlight" \? 400 : 260\);/);
  assert.equal((menu.match(/\$\{closing \? " plm-closing" : ""\}/g) ?? []).length, 9, "all nine looks (Spotlight came Dec 25, 2026, White's app grid and Launcher Dec 29, 2026)");
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.plm-quiet\.plm-closing \.plm-panel, \.plm-ipad\.plm-closing \.plm-panel \{ animation: plm-down/);
});

test("in the store, Back is the way home and the hub switch picks where plugins go (Dec 12, 2026: no hubs strip)", () => {
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.doesNotMatch(store, /const quietStrip = \(\) =>/);
  assert.match(store, /onClick=\{h === here \? undefined : \(\) => switchHub\(h\)\}/);
});

// Lilac's page jumped at the end of closing (the owner, Dec 5, 2026): a drawing of the page slid, then the real page
// was swapped in. Now the real page itself slides aside and back, so nothing is swapped.
test("Lilac slides the real page aside and back, with no stand-in to swap", () => {
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.match(menu, /html\.classList\.toggle\("plm-lilac-lift", shown\);/);
  assert.match(menu, /html\.classList\.toggle\("plm-lilac-on", open && shown\);/);
  assert.ok(!/plm-lilac-crumb|plm-lilac-h1|page\.title/.test(menu), "no drawing of the page");
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /html\.plm-lilac-lift \[data-phone-look="lilac"\] main\[data-tour\] \{ position: relative; z-index: 61; pointer-events: none; transition: transform/);
  assert.match(css, /html\.plm-lilac-on \[data-phone-look="lilac"\] main\[data-tour\] \{ transform: translate\(250px/);
  assert.ok(!/plm-slide-back|plm-slide-aside/.test(css));
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.ok(!/page=\{\{ crumb/.test(readFileSync(f, "utf8")), f);
});

// "Work / Home" on every page, and a gap above the title (the owner, Dec 5, 2026): both gone, in every hub.
test("no Hub / Page line on any page, and no gap above the page title on a phone", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /<div className="quiet-crumbs"><span className="flex-1" \/>/, f);
    assert.ok(!/crumb=\{`/.test(src), `${f}: no crumb in the rail strip`);
  }
  assert.ok(!/plm-railstrip-crumb/.test(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8")));
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\.plm-pagehead \{ padding: 0 4px 4px; margin-top: 0 !important; \}/);
  assert.match(css, /\[data-phone-look\] main\[data-tour\] > \.plm-side \+ \* \{ margin-top: 0 !important; \}/);
});

// A split-screen side showed the old look (the owner, Dec 5, 2026): each side now has the phone look picked, with its
// bar; the split screen's one button stands in for the bar's + and AI, and sits above the bar.
test("split-screen sides use the phone look picked, with the shared button above the bar", () => {
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /const tabBar = side === "tabs";/);
  assert.match(readFileSync("client/src/pages/AriseTodo.tsx", "utf8"), /const tabBar = osOn \|\| \(!tileMode && layout\.menuSide === "tabs" && duo\.mode !== "book"\);/);
  assert.match(readFileSync("client/src/index.css", "utf8"), /html\[data-duo-pane\] \[data-phone-bar\] :is\(\[data-testid\$="tab-add"\], \[data-testid\$="tab-add-label"\], \[data-testid\$="tab-ai"\]\) \{ display: none !important; \}/);
  const bridge = readFileSync("client/src/lib/duoPaneBridge.ts", "utf8");
  assert.match(bridge, /const ADD = \['\[data-phone-bar\] \[data-testid\$="tab-add"\]'/);
  assert.match(bridge, /const AI = \['\[data-phone-bar\] \[data-testid\$="tab-ai"\]'/);
  assert.match(readFileSync("client/src/pages/DuoSplit.tsx", "utf8"), /absolute bottom-\[5\.5rem\] right-4 z-30/);
});

// "< WorkHub" and "Adding to WorkHub" said the hub twice on a phone (the owner, Dec 5, 2026): the back button is Back.
test("the phone store names the hub once", () => {
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /<span className="truncate">\{phoneStore \? "Back" : familySpace \? "FamilyHub" : HUB_NAME\[hub\]\}<\/span>/);
  assert.match(store, /data-testid="phone-store-where">Adding to <b className="[^"]*">\{whereName\}<\/b>/);
});

// Arise Email in a hub fills the page, with a button to hide or show the hub's side menu (Dec 5, 2026).
// The owner (Dec 6, 2026): the button that hides the hub's menu lives on the menu itself, and Mail then fills the space,
// flush against the menu (or the window edge), with no card edges.
test("the hub menu hides from its own button and Arise Email blends into the space", () => {
  const mail = readFileSync("client/src/components/mail/MailApp.tsx", "utf8");
  assert.ok(!/mail-hub-menu/.test(mail), "no menu button inside Mail");
  assert.match(mail, /useHubFill\(rootRef, true, \{ attr: "data-mail-full", prefix: "amail", desktop: 900 \}\)/);
  const fill = readFileSync("client/src/lib/hubFill.ts", "utf8");
  assert.match(fill, /put\("left", /);
  const toggle = readFileSync("client/src/components/HubMenuToggle.tsx", "utf8");
  assert.match(toggle, /HUB_MENU_KEY = "hub-menu"/);
  assert.match(toggle, /useSavedChoice<"shown" \| "hidden">\(HUB_MENU_KEY/);
  assert.match(toggle, /data-testid="hub-menu-hide"/);
  assert.match(toggle, /data-testid="hub-menu-show"/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /<aside[^>]*data-hub-side=""/, f);
    assert.match(src, /<HubMenuHide onHide=\{hubMenu\.hide\} \/>/, f);
    assert.match(src, /<HubMenuShow hidden=\{hubMenu\.hidden\} onShow=\{hubMenu\.show\} \/>/, f);
    assert.match(src, /onHide=\{hubMenu\.hide\} \/>\}/, f + ": the phone side strip has it too");
  }
  // The phone's side strip has no hide button: nothing on a phone would bring it back (Dec 7, 2026).
  assert.ok(!/<HubMenuHide/.test(readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8")));
  const menu = readFileSync("client/src/quiet-menu.css", "utf8");
  // The rail look's hub strip is placed against the whole menu: the hide button must not make the menu's top a positioned box.
  assert.ok(!/\.quiet-top \{ position: relative; \}/.test(menu), "the rail strip stays full height");
  assert.match(menu, /\.quiet-ws-row \{ display: flex;/);
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(readFileSync(f, "utf8"), /<div className="quiet-ws-row">/, f);
  assert.match(menu, /html\[data-hub-menu-hidden\] \[data-hub-side\]:not\(\.hub-menu-rail\) \{ display: none !important; \}/);
  // Collapsed, the menu is a strip with a "Menu" button that covers nothing (the owner, Dec 6, 2026).
  assert.match(toggle, /<div className="hub-menu-rail" data-hub-side="" data-testid="hub-menu-rail">/);
  assert.match(toggle, /<span>Menu<\/span>/);
  assert.match(menu, /@media \(min-width: 768px\) \{ html\[data-hub-menu-hidden\] \[data-duo-grid\] \{ padding-left: 64px !important; \} \}/);
  // Mail and the Messenger tuck it away every time they open, and it comes back as it was when they close.
  assert.match(readFileSync("client/src/lib/hubFill.ts", "utf8"), /tuckHubMenu\(true\);[\s\S]*tuckHubMenu\(false\);/);
  assert.match(readFileSync("client/src/components/TeamChat.tsx", "utf8"), /tuckHubMenu\(true\); return \(\) => tuckHubMenu\(false\);/);
  assert.match(toggle, /const hidden = \(tucked \?\? menu\) === "hidden";/);
  assert.ok(!/html\[data-hub-menu-hidden\] \.plm-side \{ display: none/.test(menu), "hiding the menu never hides Side hubs on a phone");
  const css = readFileSync("client/src/components/mail/mail.css", "utf8");
  assert.match(css, /html\[data-mail-full\] \.amail \{ border: 0; border-radius: 0; box-shadow: none; \}/);
  assert.match(css, /left: var\(--amail-left, ?0px\)/);
  assert.match(readFileSync("client/src/pages/TeacherHub.tsx", "utf8"), /\[&>\*:not\(\[data-kit-view\]\):not\(\.plm-side\)\]:hidden/);
});

// Google, Apple Reminders and Docs boxes were under Tasks and on Home (the owner, Dec 5, 2026): only in Settings now.
test("Google and Apple Reminders live in Settings, not on Tasks or Home", () => {
  const hub = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  assert.ok(!/<\/WithDaily><AppleRemindersCard/.test(hub), "not under Tasks");
  assert.ok(!/tab === "overview" && <GoogleRecentDocs/.test(hub), "not on Home");
  assert.match(hub, /\{linksOpen && <HubModal title="Connected accounts"/);
  assert.match(hub, /googleApple: \(\) => setLinksOpen\(true\),/);
  assert.match(readFileSync("client/src/components/HubMoreMenu.tsx", "utf8"), /id: "google-apple", label: "Connected accounts"/);
});

// Night-mode fixes (the owner, Dec 5, 2026).
test("night mode: no Look row in You, a plain night search, the store keeps its own colors, tips go dark", () => {
  assert.ok(!/PHONE_LOOK_SWATCHES\.map/.test(readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8")), "the looks are in Customize only");
  assert.match(readFileSync("client/src/quiet-menu.css", "utf8"), /\.plm-nsearch input \{[^}]*background: transparent !important;/);
  assert.match(readFileSync("client/src/components/teacher-hub/taskDesigns.css", "utf8"), /html\[data-td-page\] \.min-h-screen:not\(\[data-phone-store\] \*\):not\(\[data-quiet-store\] \*\),/);
  assert.match(readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8"), /text-\[var\(--s-sub\)\]" data-testid="phone-store-where">Adding to <b className="font-semibold text-\[var\(--s-text\)\]">/);
  assert.match(readFileSync("client/src/index.css", "utf8"), /html\[data-hub-night="1"\] body \[data-light-island\] :is\(\[data-testid="guide-tip"\]/);
  assert.match(readFileSync("native/arise-widgets/ios/Sources/AriseWidgetsPlugin/AriseWidgetsPlugin.swift", "utf8"), /AriseEdgeEffects\.hide\(webView\.scrollView\)/);
});

// The grey band behind the clock came back (the owner, Dec 12, 2026): iOS's edge effect is now kept off for good,
// from the moment the plugin loads, every time the app comes back, and whenever the page scrolls.
test("iPhone: iOS's grey edge band behind the clock stays off", () => {
  const plugin = readFileSync("native/arise-widgets/ios/Sources/AriseWidgetsPlugin/AriseWidgetsPlugin.swift", "utf8");
  const edge = readFileSync("native/arise-widgets/ios/Sources/AriseWidgetsPlugin/AriseEdgeEffects.swift", "utf8");
  assert.match(plugin, /override public func load\(\) \{[^}]*AriseEdgeEffects\.install\(on: bridge\?\.webView\)/);
  assert.match(edge, /scroll\.topEdgeEffect\.isHidden = true/);
  assert.match(edge, /scroll\.bottomEdgeEffect\.isHidden = true/);
  assert.match(edge, /observe\(\\\.contentOffset/);
  assert.match(edge, /UIApplication\.didBecomeActiveNotification/);
});

// WorkHub's night mode (.hub-night) left Arise Email, Bank and the Notes apps light (Dec 5, 2026).
test("Mail, Bank and the Notes apps follow WorkHub's night mode too, and the app card and tips go dark", () => {
  for (const f of ["client/src/components/mail/mail.css", "client/src/components/bank/bank.css", "client/src/components/super-apps/notes-duo.css"]) {
    const css = readFileSync(f, "utf8");
    for (const m of css.matchAll(/\.todo-night ([^,{]+)/g)) assert.ok(css.includes(`.hub-night ${m[1].trim()}`), `${f}: .hub-night ${m[1].trim()}`);
  }
  const idx = readFileSync("client/src/index.css", "utf8");
  assert.match(idx, /html\[data-hub-night="1"\] body \[data-testid="get-todo-app"\] \{ background:/);
  assert.match(idx, /html\[data-hub-night="1"\] body \[data-light-island\] :is\(\[data-testid="guide-tip"\]/);
});

// The owner (Dec 6, 2026, a Messenger screenshot): on a phone the hub's line ("Life ⌄ ···") ran into the screen's edges
// and the app sat in a box with white bands. One shared fill (lib/hubFill.ts) for Mail and the Messenger's looks: the
// page keeps its side padding on a phone, the app reaches past it to the edges (or the side strip) and down to the
// bottom behind the tab bar, and the page has nothing left to scroll.
test("on a phone Mail and Messenger fill to the edges and the bottom, and the hub's line keeps its spacing", () => {
  const fill = readFileSync("client/src/lib/hubFill.ts", "utf8");
  for (const n of ['put("ml"', 'put("mr"', 'put("h"', 'put("pb"']) assert.ok(fill.includes(n), n);
  assert.match(fill, /const top = el\.getBoundingClientRect\(\)\.top \+ window\.scrollY;/);
  assert.match(fill, /querySelector<HTMLElement>\("\.plm-side"\)/);
  assert.ok(!/function useHubFill/.test(readFileSync("client/src/components/TeamChat.tsx", "utf8")), "one shared hook");
  assert.ok(!/function useHubFill/.test(readFileSync("client/src/components/mail/MailApp.tsx", "utf8")), "one shared hook");
  for (const [f, attr, pre] of [["client/src/components/mail/mail.css", "data-mail-full", "amail"], ["client/src/messengerLooks.css", "data-msg-full", "amsg"]] as const) {
    const css = readFileSync(f, "utf8");
    // The side padding is taken away on a computer only.
    const zero = css.indexOf(`html[${attr}] main[data-tour] { padding-left: 0 !important;`);
    assert.ok(zero > 0 && css.lastIndexOf("@media (min-width:", zero) > css.lastIndexOf("@media (max-width:", zero), f);
    assert.ok(css.includes(`margin-left: calc(var(--${pre}-ml, 0px) * -1)`), f);
    assert.ok(css.includes(`padding-bottom: var(--${pre}-pb, 0px)`), f);
    assert.ok(css.includes(`html[${attr}] .min-h-screen:has(main[data-tour]) { min-height: 0 !important; }`), f);
  }
});

// The owner (Dec 6, 2026): a white strip above the Messenger's chat list on a computer in WorkHub. Pinned to the window,
// the app takes no margin from the page's spacing above it.
test("on a computer Mail and Messenger sit flush at the top, with no margin from the page", () => {
  assert.match(readFileSync("client/src/messengerLooks.css", "utf8"), /html\[data-msg-full\] \[data-msg-look\]:not\(\[data-msg-look="original"\]\) \{ position: fixed;[^}]*margin: 0 !important; \}/);
  assert.match(readFileSync("client/src/components/mail/mail.css", "utf8"), /html\[data-mail-full\] \.amail \{ position: fixed;[^}]*margin: 0 !important; \}/);
});

// The owner (Dec 6, 2026, an open chat on the iPhone): one solid color. The page behind the app (and the strip under the
// clock) takes the color of what the app shows at its top right now, the chat list or an open chat, and follows it.
test("on a phone the page behind Mail and Messenger takes the color at the app's top, and follows it", () => {
  const fill = readFileSync("client/src/lib/hubFill.ts", "utf8");
  assert.match(fill, /document\.elementFromPoint\(r\.left \+ r\.width \/ 2, y\)/);
  assert.match(fill, /inside\.observe\(el, \{ childList: true, subtree: true/);
  assert.match(fill, /html\.style\.setProperty\(`--\$\{prefix\}-bg`, bg\);\n      window\.dispatchEvent\(new Event\(BACKDROP_REFRESH\)\);/);
});


test("a phone look styles the hub's own page only, not an app's <main> inside it (Dec 12, 2026)", () => {
  // Arise Messenger's open chat is a <main>: "[data-phone-look] main" made it a second card with empty space under it.
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  for (const line of css.split("\n")) {
    const box = /\[data-phone-look[^\]]*\](?:\[[^\]]*\])* main(?![\w[-])[^{]*\{[^}]*\b(margin|padding|background|border-radius|box-shadow)\b/.exec(line);
    assert.equal(box, null, `box rules aim at main[data-tour]: ${line.slice(0, 120)}`);
  }
});

test("Lilac on a phone has no lilac or violet left, day or night (the owner, Dec 13, 2026)", () => {
  const css = readFileSync(new URL("../client/src/quiet-menu.css", import.meta.url), "utf8");
  const phone = css.split("\n").filter((l) => /phone-look="lilac"|plm-lilac/.test(l)).join("\n");
  for (const c of ["#e7e1fb", "#17132a", "#221d3a", "#2a1f5a", "#ece8ff", "#332c55", "#2a2446", "rgba(42,31,90"]) assert.ok(!phone.includes(c), c);
  const bar = readFileSync(new URL("../client/src/components/family-hub/PhoneTabBar.tsx", import.meta.url), "utf8");
  assert.ok(!/#1d1a33|#2d2a45/.test(bar), "the tab bar is a plain dark gray");
});

// The owner picked "B · Big title" for the phone store (Dec 17, 2026): white and thin, plugins on the first screen.
test("the phone store is B · Big title: one thin row, the big title, sections as words, plugins first", () => {
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.match(store, /\{spotStore \? spotHeader\(\) : phoneStore \? phoneHeader\(\) : wide \? deskHeader\(\) : <div className="mx-auto max-w-\[1100px\]/);
  // Back, then a search button and the hub button with Work, Life, Family and the sub-hubs in its menu.
  assert.match(store, /data-testid="phone-store-search-btn"/);
  assert.match(store, /aria-haspopup="menu" aria-expanded=\{phoneHubs\}/);
  assert.match(store, /data-testid="phone-store-hubs"[\s\S]*hubChoices\.map[\s\S]*data-testid="plugin-store-subhubs"/);
  // The sections are plain words in the header, not grey pills in the page.
  assert.match(store, /if \(phoneStore\) return <button key=\{key\}[^>]*text-\[16px\]/);
  assert.match(store, /<div className="pt-1\.5">\{quietChips\(\)\}<\/div>/);
  // Today on a phone: no date heading, no dark card; plugins in rows first, Marketplace as one white row, every shelf.
  assert.match(store, /if \(phoneStore\) return phoneHome\(getting\);/);
  const home = store.slice(store.indexOf("const phoneHome = "), store.indexOf("const quietHome = "));
  assert.ok(home.indexOf('head("Picked by Arise")') < home.indexOf('data-testid="phone-store-market"'));
  assert.ok(!home.includes("MarketPromo") && !home.includes("todayLabel") && !home.includes("#37352f"));
  // The picked collections and every section, in Spotlight too (design 15 of 20, Dec 29, 2026).
  assert.match(home, /\{pickedCollections\(\)\}\{browseAll\(\)\}/);
  assert.match(store, /shelvesOf\("mini"\)\.map\(\(sh\): \[string, string, \(\) => void\]/, "Browse all has every shelf");
});
