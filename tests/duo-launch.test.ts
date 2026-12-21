// The full-screen quick launch widgets (native/widget-extension/DuoLaunch.swift, client/src/lib/duoLaunch.ts): the
// owner's ten designs (Dec 20, 2026). Every button opens a real place, in Life, Family and Work.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFocusLink, widgetGoHash, type WidgetGo } from "../client/src/lib/duoFocus";
import { launchData, launchSlot, mailTime } from "../shared/launchWidget";

const read = (f: string) => readFileSync(f, "utf8");
const swift = read("native/widget-extension/DuoLaunch.swift");

test("ten designs, each its own widget, in iOS 27's full-screen size, in the To Do app's widgets", () => {
  const bundle = swift.slice(swift.indexOf("struct DuoLaunchWidgets: WidgetBundle"));
  const names = [...bundle.matchAll(/^\s+(Launch\w+Widget)\(\)$/gm)].map((m) => m[1]);
  assert.deepEqual(names, ["LaunchGridWidget", "LaunchTodayWidget", "LaunchCommandWidget", "LaunchLilacWidget", "LaunchBentoWidget",
    "LaunchAgendaWidget", "LaunchGreetingWidget", "LaunchTypeWidget", "LaunchHubsWidget", "LaunchFocusWidget"]);
  assert.match(swift, /if #available\(iOS 27\.0, \*\) \{ return self\.supportedFamilies\(\[\.systemExtraLargePortrait\]\) \}/);
  const rb = read(".github/scripts/add_widget.rb");
  assert.ok(rb.includes('"native/widget-extension/DuoLaunch.swift"'));
  const line = rb.split("\n").find((l) => l.includes("DuoLifeWidgets().body"))!;
  assert.ok(line.includes("DuoLaunchWidgets().body"));
  // A bundle body holds at most ten entries: the designs' line and the focus timer's Live Activity.
  assert.ok(line.split("\\n").length + 1 <= 10, "at most 10 entries in the bundle body");
  // The launchers pick their own buttons in Edit Widget; every design picks its hub.
  assert.match(swift, /var picksButtons: Bool \{ self == \.grid \|\| self == \.command \|\| self == \.lilac \|\| self == \.agenda \|\| self == \.hubs \}/);
  assert.match(swift, /@Parameter\(title: "Buttons"\) var buttons: \[LaunchItem\]\?/);
  assert.match(swift, /enum LaunchHub: String, AppEnum \{\n    case life, family, work/);
});

test("every button's link is one the app opens, to the place it names", () => {
  const urlFn = swift.slice(swift.indexOf("func url(_ hub: LaunchHub) -> URL {"), swift.indexOf("/// The launcher's sixteen"));
  const calls = [...urlFn.matchAll(/case \.(\w+): return (launchGo\(hub, "(\w+)"(?:, app: "(\w+)")?\)|askAiLink\(\))/g)];
  const head = swift.slice(swift.indexOf("enum LaunchItem"));
  const cases = head.match(/case ([\w, ]+)\n/)![1].split(",").map((s) => s.trim());
  assert.equal(calls.length, cases.length, "every button has a link");
  const where: Record<string, string> = {};
  for (const c of calls) {
    if (c[2] === "askAiLink()") { where[c[1]] = "ai"; continue; }
    const [, item, , to, app] = c;
    for (const hub of ["life", "family", "work"]) {
      const link = readFocusLink(`arisetodo://focus/go?hub=${hub}&to=${to}${app ? `&app=${app}` : ""}`) as WidgetGo;
      assert.equal(link.kind, "go");
      assert.equal(link.to, to, `${item} keeps its place (${to}) in ${hub}`);
      assert.equal(link.hub, hub);
      if (app) assert.equal(link.app, app, `${item} opens ${app}`);
    }
    where[item] = app ? `${to}:${app}` : to;
  }
  assert.deepEqual(where, {
    tasks: "tasks", add: "add", mail: "pro:mail", messages: "teamchat", calendar: "calendar", notes: "notes", notetaker: "pro:notetaker",
    classroom: "pro:classroom", boards: "pro:kanban", templates: "templates", store: "market", plugins: "store", ai: "ai", search: "search",
    home: "home", you: "you", settings: "settings",
  });
  // An unknown plugin, or an unknown place, never opens something else by surprise.
  assert.deepEqual(readFocusLink("arisetodo://focus/go?hub=life&to=pro&app=evil") as WidgetGo, { kind: "go", hub: "life", to: "home", view: "", task: "" });
  assert.equal((readFocusLink("arisetodo://focus/go?hub=life&to=nowhere") as WidgetGo).to, "tasks");
});

test("each hub has its own address, and a plugin link carries the plugin", () => {
  assert.equal(widgetGoHash({ kind: "go", hub: "family", to: "teamchat", view: "", task: "" }), "#/familyhub?go=teamchat");
  assert.equal(widgetGoHash({ kind: "go", hub: "work", to: "pro", view: "", task: "", app: "mail" }), "#/workhub?go=pro&app=mail");
  assert.equal(widgetGoHash({ kind: "go", hub: "life", to: "search", view: "", task: "" }), "#/lifehub?go=search");
});

test("LifeHub, FamilyHub and WorkHub open every new place", () => {
  const life = read("client/src/pages/AriseTodo.tsx");
  for (const part of ['if (go === "search") { dismissOverlays(); setSearching(true); }', 'if (go === "you") { dismissOverlays(); setYouOpen(true); }',
    'if (go === "settings") { dismissOverlays(); setCustomizing(true); }', 'setStoreOpenApp(go === "templates" ? "@templates" : "@market")',
    'if (go === "notes") setFamily(', 'refreshLaunchWidget(familySpace ? "family" : "life", token)']) assert.ok(life.includes(part), part);
  const work = read("client/src/pages/TeacherHub.tsx");
  for (const part of ['go === "search" || go === "you" || go === "settings" || go === "store" || go === "templates" || go === "market" || go === "notes"',
    'else if (go === "notes") guideOpenNow.current("notes");', 'refreshLaunchWidget("work", token)']) assert.ok(work.includes(part), part);
  // Messenger, a plugin (Mail, Notetaker, Classroom, Boards), Calendar, Home and Tasks were already opened by both hubs.
  assert.ok(life.includes('if (go === "pro") {') && work.includes('} else if (go === "pro") {'));
  assert.ok(life.includes('go === "teamchat"') && work.includes('} else if (go === "teamchat") {'));
  for (const hub of [life, work]) assert.ok(hub.includes('storeOpenApp === "@templates" ? "templates" : storeOpenApp === "@market" ? "market"'));
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.ok(store.includes('useState(initialSection === "templates")') && store.includes('(initialSection === "market" ? "creators" : "discover")'));
});

test("Mail and Messenger's part: unread email, the newest five, unread chats (muted ones left out)", () => {
  const now = new Date("2026-12-20T15:00:00");
  const d = launchData({
    address: "jr@arisetodo.com",
    list: [
      { folder: "inbox", read: false, from: { name: "PayPal", address: "service@paypal.com" }, subject: "Your receipt", at: "2026-12-20T09:12:00" },
      { folder: "inbox", read: true, from: { address: "ms.lopez@school.org" }, subject: "Field trip   forms", at: "2026-12-20T08:40:00" },
      { folder: "sent", read: true, from: { name: "Me" }, subject: "Re: hi", at: "2026-12-20T10:00:00" },
      { folder: "inbox", read: false, from: { name: "Amazon" }, subject: "", at: "2026-12-18T07:05:00" },
    ],
  }, { summaries: { a: { unread: 2 }, b: { unread: 5 }, c: {} }, muted: ["b"] }, now);
  assert.equal(d.hasMail, true);
  assert.equal(d.mailUnread, 2);
  assert.equal(d.chatUnread, 2);
  assert.deepEqual(d.mail.map((m) => m.from), ["PayPal", "ms.lopez@school.org", "Amazon"]);
  assert.equal(d.mail[1].subject, "Field trip forms");
  assert.equal(d.mail[2].subject, "(no subject)");
  assert.equal(d.mail[2].time, "Dec 18");
  assert.equal(mailTime("2026-12-20T09:12:00", now), "9:12 AM");
  // No Mail address and nothing from Messenger: zeros, and the widget says to set Mail up.
  assert.deepEqual(launchData(null, null, now), { hasMail: false, mailUnread: 0, mail: [], chatUnread: 0 });
  assert.deepEqual(["life", "family", "work"].map((h) => launchSlot(h as any)), ["duo.launch", "duo.launch.family", "duo.launch.work"]);
  // The widget reads the same slots and keys.
  assert.ok(swift.includes('["duo.launch.work"]') && swift.includes('["duo.launch.family", "duo.launch"]') && swift.includes('slot["launch"]'));
  for (const k of ["hasMail", "mailUnread", "mail", "chatUnread"]) assert.ok(swift.includes(`case hasMail, mailUnread, mail, chatUnread`), k);
});

test("the app sends it from each hub, only in the iPhone app", () => {
  const lib = read("client/src/lib/duoLaunch.ts");
  assert.ok(lib.includes('isNativeApp() && nativeFlavor() === "todo" && hasNativePlugin(/arise.?widgets/i)'));
  assert.ok(lib.includes('get("/api/mail"), get(`/api/team-chat/state?hub=${hub}`)'));
  assert.ok(lib.includes("publishRaw({ id: launchSlot(hub), title: \"Quick launch\", value: String(data.mailUnread), launch: data })"));
});

test("the preview picture draws all ten, so they can be checked against the prototypes", () => {
  assert.ok(read("native/widget-extension/preview/RenderPreviews.swift").includes('app == "duolaunch" ? ImageRenderer(content: AnyView(DuoLaunchSheet()))'));
  assert.ok(read(".github/workflows/widget-sim-diag.yml").includes('"$RUNNER_TEMP/render" duolaunch'));
});

// The same ten on the app's own Home (the owner, Dec 20, 2026: "make the new widgets available for a widget option on
// the app"): the Widgets board in LifeHub, FamilyHub and WorkHub offers them under Quick launch.
test("the ten are on the app's Widgets board too, made for the app: any theme, Wide, Large or Tall", async () => {
  // The owner, Dec 20, 2026: "it needs to fit in with the theme and layout, not a carbon copy".
  const { WIDGET_DEFS, WIDGET_GROUPS, cleanWidgets, isLaunchWidget, sizesFor } = await import("../shared/widgets");
  const launch = WIDGET_DEFS.filter((d) => d.group === "Quick launch");
  assert.deepEqual(launch.map((d) => d.id), ["launch-grid", "launch-today", "launch-command", "launch-lilac", "launch-bento", "launch-agenda", "launch-greeting", "launch-type", "launch-hubs", "launch-focus"]);
  assert.equal(WIDGET_GROUPS[0], "Quick launch");
  assert.ok(launch.every((d) => d.size === "large" && isLaunchWidget(d.id)));
  assert.deepEqual(sizesFor("launch-bento"), ["wide", "large", "full"]);
  assert.deepEqual(sizesFor("analog"), ["small", "wide", "large"]);
  // Each kind keeps to its own sizes, and takes any theme.
  assert.deepEqual(cleanWidgets([
    { id: "a", type: "launch-bento", theme: "midnight", size: "small" }, { id: "b", type: "launch-today", theme: "paper", size: "full" },
    { id: "c", type: "analog", theme: "classic", size: "full" },
  ]).map((w) => [w.size, w.theme]), [["large", "midnight"], ["full", "paper"], ["small", "classic"]]);
  const faces = read("client/src/components/widgets/LaunchFaces.tsx");
  for (const k of ["launch-grid", "launch-today", "launch-command", "launch-lilac", "launch-bento", "launch-agenda", "launch-greeting", "launch-type", "launch-hubs", "launch-focus"]) assert.ok(faces.includes(`"${k}": `), k);
  // The theme's colours, never the iPhone design's fixed ones, and laid out for the room it has (no scaling).
  assert.ok(faces.includes("const palette = (t: WidgetTheme): Pal =>") && faces.includes("<Face c={c} p={palette(theme)} w={box.w} h={box.h} />"));
  assert.ok(!/transform: `scale\(/.test(faces) && !faces.includes("#6D5DF6"));
  // Every button goes where the iPhone widget's goes (DuoLaunch.swift LaunchItem.url).
  for (const [b, where] of [["mail", '{ to: "pro", app: "mail" }'], ["messages", '{ to: "teamchat" }'], ["notetaker", '{ to: "pro", app: "notetaker" }'], ["classroom", '{ to: "pro", app: "classroom" }'],
    ["boards", '{ to: "pro", app: "kanban" }'], ["store", '{ to: "market" }'], ["plugins", '{ to: "store" }'], ["ai", '"ai"'], ["templates", '{ to: "templates" }'], ["search", '{ to: "search" }'], ["you", '{ to: "you" }'], ["settings", '{ to: "settings" }']])
    assert.ok(faces.includes(`${b}: ${where}`), b);
  const board = read("client/src/components/widgets/WidgetBoard.tsx");
  assert.ok(board.includes('full: "col-span-2 row-span-4"') && board.includes("<LaunchWidget type={w.type} theme={themeOf(w.theme)} inert={arranging} />"));
  assert.ok(board.includes("resize.start(e, w.id, w.size, sizesFor(w.type))") && board.includes("WIDGET_SIZES.filter((s) => sizesFor(item.type).includes(s.id))"));
  // Each hub hands over its tasks, events and check-off.
  assert.ok(read("client/src/pages/AriseTodo.tsx").includes('setLaunchHub(familySpace ? "family" : "life", { board, events, check: (id) => launchToggle.current(id) });'));
  assert.ok(read("client/src/pages/TeacherHub.tsx").includes('setLaunchHub("work", { board, events, check: (tid) =>'));
});

test("a launch button's address is the hub's own ?go= address", () => {
  // LaunchFaces.tsx's launchHash builds it with widgetGoHash, the same address an iPhone widget tap opens.
  const faces = read("client/src/components/widgets/LaunchFaces.tsx");
  assert.ok(faces.includes('const go: WidgetGo = { kind: "go", hub, to: w.to as WidgetGo["to"], view: extra.view ?? "", task: extra.task ?? "", ...(w.app ? { app: w.app } : {}) };'));
  assert.ok(faces.includes("return widgetGoHash(go);") && faces.includes("if (hash === null) { openAi(); return; }"));
  assert.equal(widgetGoHash({ kind: "go", hub: "work", to: "pro", view: "", task: "", app: "mail" }), "#/workhub?go=pro&app=mail");
  assert.equal(widgetGoHash({ kind: "go", hub: "life", to: "tasks", view: "", task: "t1" }), "#/lifehub?go=tasks&task=t1");
});
