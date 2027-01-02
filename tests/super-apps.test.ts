// Cooked, Cooked PT, Arise Notes and Podster inside Todo Super App (November 2026): each is a Plugin Store
// plugin that opens in To Do's frame and look, with its menu as To Do's row of pages, signed in with the To
// Duo account (one login), with its alerts opening it inside To Do. The four App Store apps stay as they are.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUPER_APPS, SUPER_APP_IDS, cleanSuperPages, duoAppHash, duoLinkFor, isSuperApp, superAppOf, superPagesFor } from "../shared/superApps";
import { ADD_ON_SECTIONS, FAMILY_SECTIONS, TOGGLEABLE, cleanFamily, emptyFamily, isCurrentFamily, isOn } from "../shared/familyHub";
import { PLUGIN_CATEGORIES, PLUGINS, lifeInstalled, officeAppPlugin, pluginsFor, setLifePlugin } from "../shared/pluginStore";
import { countsAsApp, lifeApps } from "../shared/todoPlan";
import { podAlertUrl, runPodPush, type PodPushRow } from "../server/podPush";
import { ariseListener } from "../server/earshot";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("four apps, each a LifeHub section with known, ordered pages", () => {
  assert.deepEqual([...SUPER_APP_IDS], ["cooked", "cookedpt", "arisenotes", "podster"]);
  for (const a of SUPER_APPS) {
    assert.equal(a.section, a.id);
    assert.ok(FAMILY_SECTIONS.includes(a.id), `${a.id} is a section`);
    assert.ok(TOGGLEABLE.includes(a.id) && ADD_ON_SECTIONS.includes(a.id), `${a.id} is added from the gallery`);
    const ids = a.pages.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `${a.id}: no repeated pages`);
    for (const id of [...a.fixed, ...a.defaults]) assert.ok(ids.includes(id), `${a.id}: ${id} is a page`);
    for (const id of a.fixed) assert.ok(a.defaults.includes(id), `${a.id}: fixed ${id} is on by default`);
    assert.match(a.color, /^#[0-9a-f]{6}$/);
    assert.match(a.appStore, /^https:\/\/apps\.apple\.com\/app\/id\d+$/);
    assert.ok(a.features.length >= 3);
  }
  assert.ok(isSuperApp("podster") && !isSuperApp("earshot") && !isSuperApp(7));
});

test("the pages showing: fixed ones always, the pick or the defaults, in the app's own order", () => {
  const pod = superAppOf("podster")!;
  assert.deepEqual(superPagesFor(pod, undefined), ["home", "modes", "feed", "now", "live", "library"]);
  assert.deepEqual(superPagesFor(pod, ["library", "now", "nope", "now"]), ["home", "modes", "now", "library"], "home and modes can't be taken off; order is the app's");
  assert.deepEqual(superPagesFor(pod, []), superPagesFor(pod, undefined), "nothing picked is the defaults");
  const notes = superAppOf("arisenotes")!;
  assert.deepEqual(superPagesFor(notes, ["settings"]), ["pages", "settings"]);
  assert.deepEqual(cleanSuperPages({ podster: ["now", "now", 4, "zzz"], bogus: ["x"], arisenotes: "record" }), { podster: ["now"] });
  assert.deepEqual(cleanSuperPages(null), {});
});

test("a family keeps its picks, cleaned, and a new family starts with none", () => {
  assert.deepEqual(emptyFamily().superPages, {});
  const f = cleanFamily({ ...emptyFamily(), superPages: { podster: ["live", "live", "x"] } });
  assert.deepEqual(f.superPages, { podster: ["live"] });
  assert.ok(isCurrentFamily(f));
  const old: any = { ...emptyFamily() }; delete old.superPages;
  assert.equal(isCurrentFamily(old), false, "an older family is cleaned first, so the field is always there");
  assert.deepEqual(cleanFamily(old).superPages, {});
});

test("Plugin Store: each app is a featured Super apps plugin for everyone, and adding or removing it only switches it", () => {
  assert.ok(PLUGIN_CATEGORIES.life.includes("Super apps"));
  for (const teacher of [false, true]) {
    const life = pluginsFor("life", { teacher });
    // The all-in-one Health & Fitness app (cooked) left the gallery (Nov 29, 2026): each tracker is its own plugin.
    // Arise Notes left it too: Arise Docs replaced it (the owner, Dec 2, 2026; RETIRED_IDS in shared/pluginStore.ts).
    for (const a of SUPER_APPS.filter((x) => x.id !== "cooked" && x.id !== "arisenotes")) {
      const p = life.find((x) => x.target.kind === "section" && x.target.section === a.id);
      assert.ok(p, `${a.id} is in the gallery`);
      assert.equal(p!.category, "Super apps");
      assert.ok(p!.featured);
      // Health & Fitness shows as its bundle, since each part is its own plugin too (Nov 29, 2026).
      assert.equal(p!.name, a.id === "cooked" ? "Arise Health and Fitness plugin bundle" : a.name);
    }
    assert.ok(!pluginsFor("work", { teacher }).some((p) => p.target.kind === "section"), "WorkHub has no LifeHub sections");
  }
  // Arise Notes was an Office app that opened its own page; in LifeHub it's this plugin now (same id).
  const notes = PLUGINS.find((p) => p.id === "life-arise-notes")!;
  assert.deepEqual(notes.target, { kind: "section", section: "arisenotes" });
  assert.equal(officeAppPlugin("life", "life-arise-notes"), undefined);
  assert.ok(officeAppPlugin("work", "work-arise-notes"), "WorkHub's Arise Notes is unchanged");
  const f = emptyFamily();
  for (const a of SUPER_APPS.filter((x) => x.id !== "cooked")) {
    const p = PLUGINS.find((x) => x.target.kind === "section" && x.target.section === a.id)!;
    assert.equal(isOn(a.id, f), false, `${a.id} starts off`);
    const on = setLifePlugin(f, p, true);
    assert.ok(isOn(a.id, on) && lifeInstalled(p, on));
    assert.equal(isOn(a.id, setLifePlugin(on, p, false)), false);
  }
});

test("they're one person's own apps: not offered as Para Team apps", async () => {
  const { paraApp } = await import("../shared/paraApps");
  for (const a of SUPER_APPS) assert.equal(paraApp(a.id), undefined, a.id);
});

test("they don't use one of Free's 3 plugins (each has its own free version)", () => {
  const family = emptyFamily();
  for (const a of SUPER_APPS) {
    const p = PLUGINS.find((x) => x.target.kind === "section" && x.target.section === a.id)!;
    assert.equal(countsAsApp("life", p), false, a.id);
    family.sections[a.id] = true;
  }
  assert.deepEqual(lifeApps({ family }).filter((x) => /cooked|notes|podster/.test(x)), []);
  family.sections.chores = true;
  assert.ok(lifeApps({ family }).includes("section:chores"), "ordinary plugins still count");
});

test("their alerts and links open them inside To Do", () => {
  assert.equal(duoAppHash("cooked"), "/to-do?go=cooked");
  assert.equal(duoLinkFor("#/fit"), "/to-do?go=cooked");
  assert.equal(duoLinkFor("https://arisetodo.com/#/fit?coach=1a-abcdefghij"), "/to-do?go=cooked&coach=1a-abcdefghij");
  assert.equal(duoLinkFor("#/trainer"), "/to-do?go=cookedpt");
  assert.equal(duoLinkFor("/notes/#/usage"), "/to-do?go=arisenotes");
  assert.equal(duoLinkFor("?s=123456&e=987654"), "/to-do?go=podster&s=123456&e=987654");
  assert.equal(duoLinkFor("#/lifehub?go=tasks"), null, "everything else is left alone");
  assert.equal(duoLinkFor("#/fitness"), null);
  assert.equal(duoLinkFor(""), null);
  // The To Do iPhone app maps a tapped notification before opening it.
  const push = read("client/src/lib/applePush.ts");
  assert.match(push, /const inDuo = nativeFlavor\(\) === "todo" \? duoLinkFor\(url\) : null;/);
  // To Do opens the plugin from go=… (and turns it on if it wasn't), with the page, episode or invite.
  const todo = read("client/src/pages/AriseTodo.tsx");
  assert.match(todo, /if \(isSuperApp\(go\)\) \{\s*setFamily\(\(f\) => \(f\.sections\[go\] \? f : \{ \.\.\.f, sections: \{ \.\.\.f\.sections, \[go\]: true \} \}\)\);/);
  assert.match(todo, /setSuperStart\(\{ app: go, page: params\.get\("page"\), s: params\.get\("s"\), e: params\.get\("e"\), coach: params\.get\("coach"\)/);
});

const T = "cd".repeat(32);
test("Podster's new-episode alerts reach To Do's Podster on the To Do iPhone app", async () => {
  assert.equal(podAlertUrl(T, "1", "2"), "?s=1&e=2");
  assert.equal(podAlertUrl("todo:" + T, "1", "2"), "/#/to-do?go=podster&s=1&e=2");
  const rows: PodPushRow[] = [
    { token: T, follows: ["9"], seen: { 9: "a" }, time_zone: "UTC", sent_day: "", sent_count: 0 },
    { token: "todo:" + T, follows: ["9"], seen: { 9: "a" }, time_zone: "UTC", sent_day: "", sent_count: 0 },
  ];
  const sent: { token: string; url: string; topic?: string }[] = [];
  const db = { save: async () => {}, forget: async () => {}, all: async () => rows.map((r) => ({ ...r, seen: { ...r.seen } })), update: async () => {} };
  const n = await runPodPush({ db, newest: async () => ({ show: "Show", episodeId: "b", title: "New" }), send: async (token, m, topic) => { sent.push({ token, url: m.url!, topic }); return { ok: true, gone: false }; } }, new Date("2026-11-13T18:00:00Z"));
  assert.equal(n, 2);
  assert.deepEqual(sent.find((x) => x.url.startsWith("?")), { token: T, url: "?s=9&e=b", topic: "com.arisereader.podplus" });
  assert.deepEqual(sent.find((x) => x.url.startsWith("/#")), { token: T, url: "/#/to-do?go=podster&s=9&e=b", topic: undefined }, "To Do's own topic, its bare token");
  const server = read("server/podPush.ts");
  assert.match(server, /const token = hex && req\.body\?\.app === "todo" \? TODO_PREFIX \+ hex : hex;/);
  // To Do signs its token up with the shows followed there, and forgets it when Podster is taken out.
  assert.match(read("client/src/components/super-apps/PodsterInDuo.tsx"), /syncDuoPodPush\(token, es\.follows\.map\(\(f\) => f\.id\)\)/);
  const link = read("client/src/components/super-apps/podsterLink.ts");
  assert.match(link, /body: JSON\.stringify\(\{ token: apns, follows, timeZone: zone\(\), app: "todo" \}\)/);
  assert.match(link, /if \(!apns \|\| !duoPodAlertsOn\(\)\) return;/, "turned off in To Do's Notifications: not sent");
  // To Do's Notifications lists what each plugin sends, with Podster's alerts as a switch.
  const settings = read("client/src/components/family-hub/NotificationSettings.tsx");
  assert.match(settings, /data-testid="notify-super-apps"/);
  assert.match(settings, /setDuoPodAlerts\(on, token, \(family\.earshot\?\.follows \?\? \[\]\)\.map\(\(f\) => f\.id\)\)/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /p\.target\.section === "podster" && !on\) forgetDuoPodPush\(token\)/);
});

test("one login: the To Do sign-in is the Podster account with the same email", async () => {
  const made: string[] = [];
  const sessions = { forEmail: async (email: string, device: string) => { made.push(`${email}|${device}`); return { id: 7, email, device: "profile-device-0001" }; } };
  const grown = await ariseListener({ id: 42, email: "Pat@Example.com", role: "todo", displayName: "Pat Lee" }, "this-device-00000001", sessions);
  // Since Jan 1, 2027 (Audiobooks: "AI counted as the 5 free tries") the answer also carries ariseId, the To Do
  // account itself, so its AI tries are counted with or without an email (server/routes.ts).
  assert.deepEqual(grown, { user: { id: "profile-device-0001", role: "public", displayName: "Pat" }, creator: { email: "Pat@Example.com", id: 7 }, ariseId: 42 });
  assert.deepEqual(made, ["Pat@Example.com|this-device-00000001"]);
  const noEmail = await ariseListener({ id: 42, email: null, role: "todo" }, "this-device-00000001", sessions);
  assert.deepEqual(noEmail.user, { id: "arise-user-0000000042", role: "public", displayName: "" });
  assert.equal(noEmail.creator, undefined);
  assert.equal(noEmail.ariseId, 42, "the To Do account, even with no email");
  assert.match(noEmail.user.id, /^[A-Za-z0-9_-]{16,40}$/, "a valid Podster device id");
  const kid = await ariseListener({ id: 3, email: "kid@example.com", role: "student" }, "this-device-00000001", sessions);
  assert.equal(kid.user.role, "student"); assert.equal(kid.creator, undefined, "students don't get a Podster account");
  const earshot = read("server/earshot.ts");
  assert.match(earshot, /Access-Control-Allow-Headers", "Content-Type, Authorization, X-Podscroll-Device, X-Podscroll-Session"/);
  assert.match(earshot, /if \(arise && more\.ariseUser\) \{/);
  assert.match(read("server/routes.ts"), /ariseUser: async \(token\) => \{ const s: any = await storage\.getSession\(token\);/);
  assert.match(read("server/podcastAccounts.ts"), /return \{ lookup, forEmail, forget:/);
  const pod = read("client/src/components/super-apps/PodsterInDuo.tsx");
  assert.match(pod, /"X-Podscroll-Device": device, \.\.\.\(token \? \{ Authorization: `Bearer \$\{token\}` \} : \{\}\)/);
  assert.match(pod, /path\.replace\(\/\^\\\/api\\\/earshot\/, "\/api\/podscroll"\)/);
});

test("each app runs inside To Do's frame: To Do's heading and row of pages, its own screens below", () => {
  const todo = read("client/src/pages/AriseTodo.tsx");
  // The old all-in-one Health & Fitness app is gone (Nov 30, 2026); its trackers open through FitTrackerInDuo.
  for (const [section, comp] of [["cookedpt", "CookedPtInDuo"], ["arisenotes", "NotesInDuo"], ["podster", "PodsterInDuo"]]) {
    assert.match(todo, new RegExp(`const ${comp} = lazy\\(\\(\\) => import\\("@/components/super-apps/${comp}"\\)\\);`), `${comp} loads when opened`);
    // Now Playing (Dec 30, 2026) draws the audio plugins through audioPage(s), so the plugin can be any name there.
    assert.match(todo, new RegExp(`(?:shown|s) === "${section}"\\s*\\? <SuperHeadExtra\\.Provider value=\\{moveButton\\}><SuperBoundary key="${section}" name="[^"]+"><Suspense fallback=\\{superWaiting\\}><${comp} `), `${section} renders in To Do, and a crash in it stays in it`);
  }
  assert.match(todo, /cooked: DumbbellNav2, cookedpt: HeartHandshake, arisenotes: NotebookPen, podster: PodcastNav3,/);
  assert.doesNotMatch(todo, /arise-fam-|arise-from-duo/, "no shortcuts that leave To Do");
  const app = read("client/src/App.tsx");
  assert.doesNotMatch(app, /FromDuoBack|PodsterEmbed/);
  // Cooked and Cooked PT: their screens, To Do's look on the page while they show.
  const ui = read("client/src/pages/fit/fitUi.tsx");
  assert.match(ui, /export const DUO_CSS = `html\[data-fit-duo="light"\]/);
  assert.match(ui, /\+ LAYOUT_CSS \+ DUO_CSS \+ PAGES_CSS;/);
  assert.match(ui, /export function useDuoLook\(mode: "light" \| "dark" \| null\)/);
  const fit = read("client/src/pages/fit/FitApp.tsx");
  assert.match(fit, /useDuoLook\(embed \? \(embed\.night \? "dark" : "light"\) : null\);/);
  assert.match(fit, /if \(embed\) return <PointsModeCtx\.Provider[^\n]*\n\s*<div className="min-w-0" style=\{\{ color: C\.text, \.\.\.font \}\} data-testid="fit-app" data-fit-embed="duo"/);
  assert.match(fit, /const tabIds: Tab\[\] = embed \? groups\.map\(\(g\) => g\.id\)/, "in To Do, Health & Fitness shows its grouped pages (Daily, Food, Training...)");
  assert.match(fit, /\{!embed && <AllAccessPopup app="fit"/, "To Do has its own All Access pop-up");
  const tr = read("client/src/pages/trainer/TrainerApp.tsx");
  assert.match(tr, /export default function TrainerApp\(\{ embed \}: \{ embed\?: TrainerEmbed \} = \{\}\)/);
  assert.match(tr, /if \(embed\) return <div className="min-w-0"[^\n]*data-testid="trainer-app" data-fit-embed="duo">/);
  // Notes: To Do's row of pages instead of Notes' own bar, To Do's Day or Night, no backdrop of its own.
  const notes = read("client/src/components/arise-notes/NotesApp.tsx");
  assert.match(notes, /if \(ctx\.duo\) return null;/);
  assert.match(notes, /if \(bare \|\| duo\) return;/);
  assert.match(notes, /\{duo\?\.top\(\{ page: notesPageOf\(route\), go: \(page\) => go\(notesRouteOf\(page\)\) \}\)\}/);
  assert.match(read("client/src/components/super-apps/notes-duo.css"), /\.an-root\.an-in-duo::before \{ display: none !important; \}/);
  // Podster: its home page without its own header, side menu or tab bar, and To Do's address kept.
  const home = read("podscroll/Home.tsx");
  assert.match(home, /\{!embed && header\}/);
  assert.match(home, /const sidebar = !embed && side && /);
  assert.match(home, /\{!embed && view\.kind !== "watch" && <nav aria-label="Podster tabs"/);
  assert.match(home, /if \(embedRef\.current\) \{ embedRef\.current\.onView\(v\); window\.scrollTo\(0, 0\); return; \}/);
  assert.match(read("client/src/components/family-hub/earshot/EarshotPlayer.tsx"), /export function forceTheme\(t: Theme \| null, quiet = false\)/);
  assert.match(read("tailwind.config.ts"), /"\.\/podscroll\/\*\.\{ts,tsx\}"/, "Podster's styles are built into To Do");
});

test("the row of pages and the picker are To Do's own (the same pills as Health Lite)", () => {
  const shell = read("client/src/components/super-apps/SuperShell.tsx");
  assert.match(shell, /role="tablist" aria-label=\{`\$\{app\.name\} pages`\}/);
  // A segmented control in the hub's own look (super-shell.css): the open page lifts out on a card.
  assert.match(shell, /role="tab" aria-selected=\{on\}[^\n]*className="sx-tab"/);
  assert.match(shell, /<NativeSheet title="Edit Tabs" onClose=\{onClose\} cancelLabel="" doneLabel="Done" testId=\{`super-picker-\$\{app\.id\}`\}>/);
  assert.match(shell, /superPages: \{ \.\.\.\(f\.superPages \?\? \{\}\), \[app\.id\]: superPagesFor\(app, ids\) \}/);
  // Anyone who had added Arise Notes from the Office apps keeps it, moved to the plugin once.
  assert.match(read("client/src/pages/AriseTodo.tsx"), /sheetsInstalled: \(f\.sheetsInstalled \?\? \[\]\)\.filter\(\(id\) => id !== "life-arise-notes"\), sections: f\.sections\.arisenotes === undefined/);
});
