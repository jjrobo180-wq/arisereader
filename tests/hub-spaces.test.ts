// Your own hubs and sub-hubs (Dec 2, 2026): make, share with a code, rename, recolour, save, and the setup a new
// hub copies (setup, not things).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanHubSpace, lifeSetup, subHubsOf, topHubs, workSetup } from "../shared/hubSpaces";
import { emptyFamily } from "../shared/familyHub";
import { registerHubSpaceRoutes } from "../server/hubSpaces";
import type { DocStore } from "../server/userDocs";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a new hub copies the setup (plugins, menu, layout, theme, settings), not the things", () => {
  const ws = { version: 3, profile: { accent: "#123456" }, visibleTabs: { lessons: true }, layout: { menuSide: "left" }, kitInstalled: ["abc-data"], aiChat: true,
    tasks: [{ id: "t" }], students: [{ name: "Ava" }], notes: [{ id: "n" }], kitRecords: [{ id: "r" }], lock: { code: "1234" }, someNewSetting: "x" };
  const w = workSetup(ws);
  assert.deepEqual(Object.keys(w).sort(), ["aiChat", "kitInstalled", "layout", "profile", "someNewSetting", "version", "visibleTabs"]);
  const data = { version: 2, lists: [{ id: "l1", name: "Inbox", color: "#4f46e5" }], tasks: [{ id: "t" }], family: { ...emptyFamily(), notes: [{ id: "n" }], kitInstalled: ["chores"], layout: { theme: "x" }, members: [{ id: "m" }] } };
  const l: any = lifeSetup(data, emptyFamily() as any);
  assert.deepEqual(l.lists, data.lists, "the lists themselves are setup");
  assert.deepEqual(l.tasks, []);
  assert.deepEqual(l.family.notes, []);
  assert.deepEqual(l.family.members, []);
  assert.deepEqual(l.family.kitInstalled, ["chores"]);
  assert.deepEqual(l.family.layout, { theme: "x" });
});

test("sub-hubs sit under their hub; hubs of your own sit beside WorkHub, LifeHub and FamilyHub", () => {
  const mk = (id: string, parent: string | null) => cleanHubSpace({ id, name: id, color: "#4f46e5", base: "work", parent, ownerId: 1, members: [{ id: 1 }] })!;
  const all = [mk("haaaaaaaaaa", null), mk("hbbbbbbbbbb", "work"), mk("hcccccccccc", "haaaaaaaaaa"), mk("hdddddddddd", "hzzzzzzzzzz")];
  assert.deepEqual(topHubs(all).map((s) => s.id), ["haaaaaaaaaa", "hdddddddddd"], "a sub-hub whose hub is gone shows on its own");
  assert.deepEqual(subHubsOf(all, "work").map((s) => s.id), ["hbbbbbbbbbb"]);
  assert.deepEqual(subHubsOf(all, "haaaaaaaaaa").map((s) => s.id), ["hcccccccccc"]);
  assert.equal(cleanHubSpace({ id: "nope", base: "work", ownerId: 1 }), null);
});

function fakeApp() {
  const routes = new Map<string, Function[]>();
  const add = (m: string) => (path: string, ...h: Function[]) => { routes.set(`${m} ${path}`, h); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  const map = new Map<string, string>();
  const store: DocStore = { read: async (p) => map.get(p) ?? null, write: async (p, b) => { map.set(p, b); }, remove: async (ps) => { ps.forEach((p) => map.delete(p)); }, list: async () => [] };
  registerHubSpaceRoutes(app, ((_q: any, _s: any, n: any) => n()) as any, store, async (ids) => new Map(ids.map((i) => [i, `Person ${i}`])));
  async function send(user: number, method: string, path: string, body?: unknown, params: Record<string, string> = {}, query: Record<string, string> = {}) {
    const h = routes.get(`${method} ${path}`)!;
    let status = 200, data: any;
    const res: any = { status(n: number) { status = n; return res; }, json(d: any) { data = d; return res; }, set() { return res; } };
    await h[h.length - 1]({ user: { id: user }, body, params, query }, res);
    return { status, data };
  }
  return { send };
}

test("make a sub-hub, share it with a code, someone joins, both save, and a stale save is turned back", async () => {
  const a = fakeApp();
  const made = await a.send(1, "POST", "/api/hub-spaces", { name: "Science Dept", color: "#db2777", base: "work", parent: "work", workspace: { version: 3, kitInstalled: ["abc-data"] } });
  assert.equal(made.status, 200);
  const s = made.data.space, id = s.id;
  assert.equal(s.parent, "work"); assert.equal(s.color, "#db2777"); assert.match(s.code, /^[A-Z2-9]{6}$/);
  // Joining with the code; the joiner doesn't get the code.
  const joined = await a.send(2, "POST", "/api/hub-spaces/join", { code: s.code.toLowerCase() });
  assert.equal(joined.data.space.members.length, 2); assert.equal(joined.data.space.code, undefined);
  assert.deepEqual((await a.send(2, "GET", "/api/hub-spaces")).data.spaces.map((x: any) => x.id), [id]);
  // A sub-hub starts empty (Dec 13, 2026): nothing of the hub it's in is copied (tests/sub-hub-own-setup.test.ts).
  const ws = await a.send(2, "GET", "/api/hub-spaces/:id/workspace", undefined, { id });
  assert.equal(ws.data.workspace.kitInstalled, undefined);
  const saved = await a.send(2, "PUT", "/api/hub-spaces/:id/workspace", { workspace: { version: 3, tasks: [{ id: "t1" }] }, baseUpdatedAt: ws.data.updatedAt }, { id });
  assert.equal(saved.status, 200);
  const stale = await a.send(1, "PUT", "/api/hub-spaces/:id/workspace", { workspace: { version: 3 }, baseUpdatedAt: ws.data.updatedAt }, { id });
  assert.equal(stale.status, 409, "someone saved in between: merge first");
  // Rename and colour; only the owner deletes; someone else can't read it.
  assert.equal((await a.send(2, "PATCH", "/api/hub-spaces/:id", { name: "Science", color: "#16a34a" }, { id })).data.space.name, "Science");
  assert.equal((await a.send(3, "GET", "/api/hub-spaces/:id/workspace", undefined, { id })).status, 404);
  assert.equal((await a.send(2, "DELETE", "/api/hub-spaces/:id", undefined, { id })).status, 403);
  assert.equal((await a.send(2, "POST", "/api/hub-spaces/:id/leave", undefined, { id })).status, 200);
  assert.equal((await a.send(1, "DELETE", "/api/hub-spaces/:id", undefined, { id })).status, 200);
  assert.deepEqual((await a.send(1, "GET", "/api/hub-spaces")).data.spaces, []);
});

test("a LifeHub-like hub with nothing to copy opens fresh, and must be a real LifeHub when it's saved", async () => {
  const a = fakeApp();
  const s = (await a.send(1, "POST", "/api/hub-spaces", { name: "Home 2", base: "life", parent: null })).data.space;
  assert.equal((await a.send(1, "GET", "/api/hub-spaces/:id/workspace", undefined, { id: s.id })).data.workspace, null);
  assert.equal((await a.send(1, "PUT", "/api/hub-spaces/:id/workspace", { workspace: { nope: 1 }, baseUpdatedAt: null }, { id: s.id })).status, 400);
});

test("the switch has a +, your hubs and sub-hubs; a sub-hub says so; your own hubs leave the phone's reminders and Arise Link to the real hubs", () => {
  const sw = read("client/src/components/HubSwitch.tsx");
  assert.match(sw, /data-testid="hub-switch-add"/);
  assert.match(sw, /\{topHubs\(spaces\)\.map/);
  // In the top bar's switch sub-hubs aren't listed: they're in a row under the top bar, and the hub they're in stays lit.
  // The quiet side menu (list) lists them under their hub, with an arrow (Dec 3, 2026).
  assert.match(sw, /const all = ordered\(subHubsOf\(spaces, root\)\), open = isOpen\(root\);/);
  assert.match(sw, /if \(!list\) return row;/);
  assert.match(sw, /const on = current === cur \|\| \(!list && inside === hub\)/);
  // The quiet side menu has no top bar and no tabs on the page: sub-hubs are in the menu under their hub.
  // (On a phone in a phone look the page has no top bar either, so the sub-hub tabs go under the title there, never
  // in the quiet computer layout: tests/phone-looks.test.ts.)
  for (const page of ["client/src/pages/TeacherHub.tsx", "client/src/pages/AriseTodo.tsx"]) {
    const src = read(page);
    // Since Dec 7, 2026 no hub shows the banner or the sub-hub tabs: the hub line's menu lists the sub-hubs.
    assert.ok(!src.includes("<HubBanner "), page);
  }
  const lib = read("client/src/lib/hubSpaces.tsx");
  assert.match(lib, /\{parentName \? `, a sub-hub of \$\{parentName\}` : shared\}/);
  const work = read("client/src/pages/TeacherHub.tsx");
  assert.match(work, /if \(!loaded \|\| !isNativeApp\(\) \|\| space\) return;/);
  assert.match(work, /\{canUseHub && !needsPlan && !space && <AriseLink hub="work"/);
  const life = read("client/src/pages/AriseTodo.tsx");
  assert.match(life, /if \(!user \|\| !isNativeApp\(\) \|\| custom\) return;/);
  assert.match(life, /\{!custom && <AriseLink/);
  assert.match(read("client/src/lib/useTodoCloud.ts"), /arise-hubspace-draft-v1:\$\{id\}:\$\{custom\}/);
  assert.match(read("client/src/components/teacher-hub/useHubWorkspace.ts"), /const copyId = space && userId \? `\$\{userId\}~\$\{space\}` : userId;/);
});

test("the Hubs pop-up fits on a phone without scrolling: tabs in the header, one-line choices, the button pinned, no keyboard on open", () => {
  const lib = read("client/src/lib/hubSpaces.tsx");
  assert.ok(!lib.includes("autoFocus"), "the keyboard doesn't cover it as it opens");
  assert.match(lib, /<SwitchRow on=\{inside\}/);
  assert.match(lib, /role="radiogroup" aria-label="What's it for\?"/);
  assert.ok(!lib.includes("Like WorkHub") && !lib.includes("but empty"), "plain words, not \"Like WorkHub … but empty\"");
  assert.match(lib, /border-t border-slate-100 px-4 pb-\[max\(\.75rem,env\(safe-area-inset-bottom\)\)\] pt-3/);
});

test("LifeHub's server still has its save check (it uses it itself, not only passes it on)", () => {
  const s = read("server/ariseTodo.ts");
  assert.match(s, /^import \{ validateWorkspace \} from "\.\.\/shared\/todoWorkspace";$/m);
  assert.ok(!/^export \{ validateWorkspace \} from/m.test(s), "a bare re-export leaves it undefined in this file");
});

test("sub-hubs show as underlined tabs (All, each sub-hub, +) under the top bar and on a sub-hub's coloured bar", () => {
  const lib = read("client/src/lib/hubSpaces.tsx");
  assert.match(lib, /function SubHubTabs\(/);
  assert.doesNotMatch(lib, /SubHubChips|rounded-full px-2\.5 text-xs font-bold transition/, "no chips left");
  assert.match(lib, /aria-label=\{`All of \$\{rootName\}`\} className=\{tab\(openId === root\)\} style=\{tabStyle\(openId === root\)\}>All<\/a>/);
  assert.match(lib, /on \? \{ borderColor: night \? "#c4b5fd" : "#7c3aed"/, "the open one is underlined, in day and night");
  assert.match(lib, /aria-label="New sub-hub"/);
  assert.match(lib, /\{tabs && <div className="-mt-1[^"]*"><SubHubTabs root=\{root\} rootName=\{rootName\}/, "in the banner, for a hub and for a sub-hub");
});

test("every hub has the banner (You're in <hub>.), blended into the top bar in day and night; a hub's colour is only on its icon (Dec 3, 2026)", () => {
  const lib = read("client/src/lib/hubSpaces.tsx");
  assert.match(lib, /<div className=\{`\$\{barBg\} px-4`\} style=\{\{ borderTop: `1px solid \$\{ink\.line\}`/);
  assert.match(lib, /You're in <b style=\{\{ color: ink\.strong \}\}>\{name\}<\/b>/);
  assert.ok(!/style=\{\{ background: space\.color \}\}/.test(lib), "no coloured bar");
  assert.ok(!/dark:/.test(lib.slice(lib.indexOf("function SubHubTabs"), lib.indexOf("/** The + screen"))), "no dark: classes (they never switch on in the hubs)");
  const sw = read("client/src/components/HubSwitch.tsx");
  assert.match(sw, /<HubMark tone=\{tone\} accent=\{look\?\.color \|\| undefined\}/);
  assert.ok(!/style=\{\{ background: on \? /.test(sw) && !/item\(on, /.test(sw), "the open hub is lit the same way for every hub");
  assert.match(read("client/src/pages/TeacherHub.tsx"), /<HubMark tone="work" accent=\{space \? space\.color : hubLooks\.work\?\.color \|\| undefined\}/);
  assert.match(read("client/src/components/HubMark.tsx"), /fill=\{accent \|\| ACCENT\[tone\]\}/);
});

test("the Plugin Store picks the sub-hub plugins go into: All or a sub-hub, which reopens the store inside it", () => {
  const src = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(src, /const subRoot: string = inSpace \? \(inSpace\.parent \|\| inSpace\.id\) : here;/);
  assert.match(src, /data-testid="plugin-store-subhubs"/);
  assert.match(src, /onClick=\{on \? \(\) => setHubsOn\(false\) : \(\) => openStoreIn\(t\.href\)\}/);
  assert.match(src, /sessionStorage\.setItem\(OPEN_STORE_KEY, "1"\); \} catch \{ \/\* it just opens the hub \*\/ \} replaceHub\(href\)/);
  assert.match(src, /Adding to \$\{whereName\}/);
  // Each sub-hub is its own page that opens the store when asked, so Add saves into that sub-hub.
  assert.match(read("client/src/pages/HubSpacePage.tsx"), /<TeacherHub key=\{space\.id\} \/>/);
  assert.match(read("client/src/pages/TeacherHub.tsx"), /sessionStorage\.getItem\(OPEN_STORE_KEY\) === "1"/);
  assert.match(read("client/src/pages/AriseTodo.tsx"), /sessionStorage\.getItem\(OPEN_STORE_KEY\) === "1"/);
});

test("on a computer the hub banner and its sub-hub tabs are one row; phones keep two (Dec 3, 2026)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/lib/hubSpaces.tsx", import.meta.url), "utf8");
  const b = s.slice(s.indexOf("export function HubBanner"), s.indexOf("export function HubsSheetHost"));
  assert.match(b, /className="lg:flex lg:items-center lg:gap-4" data-testid="hub-banner-row"/);
  assert.match(b, /hidden h-5 w-px shrink-0 lg:block/, "a thin line between the name and the tabs, on a computer only");
  assert.match(b, /-mt-1 lg:mt-0 lg:min-w-0 lg:flex-1/);
  assert.match(s, /ml-auto inline-flex h-10 w-10 lg:ml-0/, "the + sits right after the tabs on a computer");
});

test("a hub code can't be guessed: after 10 wrong codes the next try waits, even with the right code", async () => {
  const a = fakeApp();
  const made = await a.send(1, "POST", "/api/hub-spaces", { name: "Home", color: "#db2777", base: "life", parent: "life", workspace: null });
  const code = made.data.space.code as string;
  const wrong = code === "AAAAAA" ? "BBBBBB" : "AAAAAA";
  for (let i = 0; i < 10; i++) assert.equal((await a.send(3, "POST", "/api/hub-spaces/join", { code: wrong })).status, 404);
  const blocked = await a.send(3, "POST", "/api/hub-spaces/join", { code });
  assert.equal(blocked.status, 429);
  assert.match(blocked.data.message, /Too many wrong codes/);
});

test("family and Drop codes are guarded the same way", () => {
  const family = read("server/familySpace.ts"), drop = read("server/dropApp.ts");
  assert.match(family, /wrongByPerson\.fail\(String\(id\)\); wrongByPlace\.fail\(place\)/);
  assert.match(family, /status\(429\)/);
  assert.equal((drop.match(/missed\(req\)/g) || []).length >= 5, true, "every Drop lookup counts a wrong code");
  assert.equal((drop.match(/tooMany\(req\)/g) || []).length >= 4, true, "every Drop lookup checks the count first");
});
