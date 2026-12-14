// Arise To Do's Home Screen widgets: a tap opens that widget's section, and a link on the Link page widget opens
// that link (in Safari), not just the app's home screen.
// Run with: npx tsx --test tests/duo-widget-links.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readDuoLink } from "../client/src/lib/duoLinks";
import { duoLink, duoOpen, duoWidgetSlots } from "../client/src/lib/duoWidgets";
import { cleanSlots, widgetLinkOk } from "../client/src/lib/widgets";
import { emptyFamily } from "../shared/familyHub";

test("widget links are read back to a section or a web address; anything else is ignored", () => {
  assert.deepEqual(readDuoLink(duoOpen("calendar")), { kind: "section", section: "calendar" });
  assert.deepEqual(readDuoLink(duoLink("https://docs.google.com/spreadsheets/d/1X/edit?gid=0#gid=0")), { kind: "web", url: "https://docs.google.com/spreadsheets/d/1X/edit?gid=0#gid=0" });
  assert.equal(readDuoLink(duoLink("javascript:alert(1)")), null);
  assert.equal(readDuoLink("arisetodo://open?s=../../x"), null);
  assert.equal(readDuoLink("arisetodo://focus/stop"), null, "focus links are the focus timer's");
  assert.equal(readDuoLink("https://example.com"), null);
});

test("slots keep a safe tap address and one per line", () => {
  const [s] = cleanSlots([{ id: "duo.linkpage", title: "My links", value: "JR", lines: ["Google", "Bad"], urls: [duoLink("https://google.com"), "javascript:alert(1)"], open: duoOpen("links") }]);
  assert.equal(s.open, "arisetodo://open?s=links");
  assert.deepEqual(s.urls, ["arisetodo://link?u=https%3A%2F%2Fgoogle.com", ""]);
  assert.equal(widgetLinkOk("data:text/html,x"), false);
  assert.deepEqual(cleanSlots([{ id: "x", title: "", value: "", open: "javascript:x" } as any])[0].open, undefined);
});

test("every To Do widget opens its own section", () => {
  const f = emptyFamily();
  const slots = duoWidgetSlots(f, [], "2026-11-18", null);
  assert.ok(slots.length > 0);
  for (const s of slots) assert.match(s.open || "", /^arisetodo:\/\/open\?s=[a-z]+$/, s.id);
  const card = readFileSync(new URL("../client/src/components/family-hub/LinkPageCard.tsx", import.meta.url), "utf8");
  assert.ok(card.includes("urls: page.links.slice(0, 8).map((l) => (/^https?:\\/\\//i.test(l.url) ? duoLink(l.url) : duoOpen(\"links\")))"));
});

test("the widget extension uses the tap addresses, and the app listens for them", () => {
  const swift = readFileSync(new URL("../native/widget-extension/AriseWidgets.swift", import.meta.url), "utf8");
  assert.equal((swift.match(/\.widgetURL\(tapURL\(entry\.slot\)\)/g) || []).length, 4, "simple, detailed, link page and checklist widgets");
  assert.ok(swift.includes("if let url = lineURL(s, i) { Link(destination: url) { row } } else { row }"));
  assert.ok(swift.includes("var open: String?") && swift.includes("var urls: [String]?"));
  const app = readFileSync(new URL("../client/src/pages/AriseTodo.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("listenForDuoLinks((section, page) => {"));
});

test("switching Work and Life replaces the page, so Back never flips hubs", () => {
  const sw = readFileSync(new URL("../client/src/components/HubSwitch.tsx", import.meta.url), "utf8");
  assert.ok(sw.includes("replaceHub(hash);"));
  assert.match(readFileSync(new URL("../client/src/lib/inAppBack.ts", import.meta.url), "utf8"), /hubSwitchAt = Date\.now\(\);\n  window\.location\.replace\(hash\);/);
  assert.ok(sw.includes('onClick={(e) => switchHub(href, e)}') && sw.includes('builtIn("work", "hub", "#/workhub", "work")') && sw.includes('builtIn("life", "todo", "#/lifehub", "life")'));
});

test("Link widget taps open Safari from anywhere in the app, through the app's own Safari opener", async () => {
  const { readDuoLink, widgetWebUrl } = await import("../client/src/lib/duoLinks");
  assert.deepEqual(readDuoLink("arisetodo://link?u=https%3A%2F%2Fexample.com%2Fa"), { kind: "web", url: "https://example.com/a" });
  assert.equal(widgetWebUrl("https://example.com/x"), "https://example.com/x", "an older widget's plain link still opens");
  assert.equal(widgetWebUrl("https://arisetodo.com/app#/lifehub"), "", "the app's own site never bounces to Safari");
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.ok(read("../client/src/main.tsx").includes("listenForWidgetWebLinks()"), "listened for app-wide, not only in LifeHub");
  assert.ok(read("../client/src/lib/nativeApp.ts").includes('"openExternal"'));
  assert.ok(read("../native/arise-native/ios/Sources/AriseNativePlugin/AriseNativePlugin.swift").includes("UIApplication.shared.open(url"));
  assert.ok(read("../native/widget-extension/DuoDesigns.swift").includes("if let url = link.open { Link(destination: url)"));
});

test("the Arise Intelligence widget opens the chat: plain, with a question typed in, or to attach a file", () => {
  const none = { send: false, talk: false, voice: false };
  assert.deepEqual(readDuoLink("arisetodo://ai"), { kind: "ai", text: "", attach: false, ...none });
  assert.deepEqual(readDuoLink("arisetodo://ai?q=What%27s%20left%20for%20me%20today%3F"), { kind: "ai", text: "What's left for me today?", attach: false, ...none });
  assert.deepEqual(readDuoLink("arisetodo://ai?attach=1"), { kind: "ai", text: "", attach: true, ...none });
  const swift = readFileSync("native/widget-extension/DuoDesigns.swift", "utf8");
  assert.ok(swift.includes('kind: "Arise.duo.ai"') && swift.includes("struct DuoMoreWidgets: WidgetBundle"));
  // The bundle's list stays at ten or fewer: Links and Arise Intelligence go in together.
  const rb = readFileSync(".github/scripts/add_widget.rb", "utf8");
  assert.ok(rb.includes("DuoMoreWidgets().body") && !rb.includes("DuoLinkWidget()\\n"));
});

test("Siri, Spotlight, the Action Button and Control Center open Arise Intelligence", () => {
  // Siri's question is sent right away and the answer read aloud; talk mode listens.
  assert.deepEqual(readDuoLink("arisetodo://ai?q=How%20did%20I%20sleep&send=1&voice=1"), { kind: "ai", text: "How did I sleep", attach: false, send: true, talk: false, voice: true });
  assert.deepEqual(readDuoLink("arisetodo://ai?talk=1"), { kind: "ai", text: "", attach: false, send: false, talk: true, voice: false });
  assert.equal((readDuoLink("arisetodo://ai?send=1") as any).send, false); // nothing to send
  const open = readFileSync("native/arise-intents/AriseOpenIntent.swift", "utf8");
  const shortcuts = readFileSync("native/arise-intents/AriseShortcuts.swift", "utf8");
  assert.ok(open.includes("struct OpenAriseIntelligenceIntent: AppIntent") && open.includes("openAppWhenRun: Bool = true"));
  assert.ok(shortcuts.includes("AppShortcutsProvider") && shortcuts.includes('"Ask \\(.applicationName)"'));
  // Every phrase names the app (Siri requires it).
  for (const m of shortcuts.matchAll(/^\s+"([^"]+)",?$/gm)) assert.ok(m[1].includes("\\(.applicationName)"), m[1]);
  const rb = readFileSync(".github/scripts/add_widget.rb", "utf8");
  assert.ok(rb.includes("native/arise-intents/AriseOpenIntent.swift") && rb.includes("AriseShortcuts.swift"));
  // In the widget extension the app-only part is left out (Capacitor can be found there but isn't linked).
  assert.ok(rb.includes('.gsub("#if canImport(Capacitor)", "#if false")') && open.includes("#if canImport(Capacitor)"));
  assert.ok(readFileSync("native/widget-extension/DuoDesigns.swift", "utf8").includes("ControlWidgetButton(action: OpenAriseIntelligenceIntent())"));
  const plist = readFileSync("arisetodo/ios-app/configure-ios.py", "utf8");
  assert.ok(plist.includes("NSSpeechRecognitionUsageDescription") && plist.includes("INAlternativeAppNames"));
});

test("switching hubs from the Plugin Store keeps the store on screen: no flash of the old hub's page", async () => {
  // The address change reports a "Back" (popstate). The store and the hub's Start step ignore it during a hub switch,
  // so the old hub neither closes its store nor jumps Home before the new hub draws its own store (Dec 12, 2026).
  const { isHubSwitch } = await import("../client/src/lib/inAppBack");
  assert.equal(isHubSwitch(), false);
  const store = readFileSync(new URL("../client/src/components/plugin-store/PluginStore.tsx", import.meta.url), "utf8");
  assert.match(store, /replaceHub\(to === "work" \? "#\/workhub" : to === "life" \? "#\/lifehub" : "#\/familyhub"\)/);
  assert.match(store, /const onPop = \(e: PopStateEvent\) => \{\n      if \(isHubSwitch\(\)\) return;/);
  assert.ok(!/window\.location\.replace\((href|to ===)/.test(store));
  assert.match(readFileSync(new URL("../client/src/lib/useBackToStart.ts", import.meta.url), "utf8"), /if \(!pushed\.current \|\| isHubSwitch\(\)\) return;/);
  assert.match(readFileSync(new URL("../client/src/context/AuthContext.tsx", import.meta.url), "utf8"), /if \(isHubSwitch\(\)\) return;/);
});
