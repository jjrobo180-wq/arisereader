// Family Photos (shared/familyPhotos.ts, server/familyPhotos.ts): the family's photo feed, a premium plugin, with a
// share link anyone can open to see the photos and add their own with no account. Videos, hearts and comments need
// an account. Run with: npx tsx --test tests/family-photos.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FP_ACCOUNT_WORDS, agoText, applyFpOp, cleanFeed, emptyFeed, feedBytes, fpPathOk, fpShareUrl, joinFeed, postHeadline, viewFeed,
  type FpFeed, type FpMedia, type FpPost,
} from "../shared/familyPhotos";
import { hashTag, homeSpace, registerFamilyPhotosRoutes } from "../server/familyPhotos";
import { pluginById, pluginShelf, pluginTier, pluginsFor, searchPlugins } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
let n = 0;
const media = (o: Partial<FpMedia> = {}): FpMedia => { n++; return { id: `m${n}`, path: `family-photos/f7/${n}.jpg`, kind: "photo", contentType: "image/jpeg", size: 1000, ...o }; };
const post = (o: Partial<FpPost> = {}): FpPost => { n++; return { id: `p${n}`, by: { kind: "member", id: 7, name: "Jermaine" }, at: "2026-12-14T10:00:00Z", caption: "", media: [media()], hearts: [], comments: [], ...o }; };
const feedOf = (posts: FpPost[], extra: Partial<FpFeed> = {}): FpFeed => ({ ...emptyFeed(), posts, ...extra });
const mia = { kind: "member" as const, id: 8, name: "Mia", owner: false };
const owner = { kind: "member" as const, id: 7, name: "Jermaine", owner: true };
const guest = { kind: "guest" as const, name: "Aunt Sue", tag: "a".repeat(40) };

test("a guest can post photos (only into the guests' folder) but never a video, a heart or a comment", () => {
  const f = emptyFeed();
  const ok = applyFpOp(f, { op: "post", id: "g1", caption: "From the party!", media: [{ id: "x", path: "family-photos/f7/g/1.jpg", contentType: "image/jpeg", size: 10 }] }, guest);
  assert.equal(ok.error, undefined);
  assert.equal(ok.feed.posts[0].by.kind, "guest");
  assert.equal(ok.feed.posts[0].by.name, "Aunt Sue");
  const video = applyFpOp(f, { op: "post", id: "g2", media: [{ id: "v", path: "family-photos/f7/g/2.mp4", contentType: "video/mp4", size: 10 }] }, guest);
  assert.equal(video.error, FP_ACCOUNT_WORDS);
  const outside = applyFpOp(f, { op: "post", id: "g3", media: [{ id: "y", path: "family-photos/f7/3.jpg", contentType: "image/jpeg", size: 10 }] }, guest);
  assert.ok(outside.error, "a guest can't post the family's own files");
  assert.equal(applyFpOp(ok.feed, { op: "heart", id: "g1", on: true }, guest).error, FP_ACCOUNT_WORDS);
  assert.equal(applyFpOp(ok.feed, { op: "comment", postId: "g1", id: "c", text: "hi" }, guest).error, FP_ACCOUNT_WORDS);
});

test("members post photos and videos, heart once, comment, and only the author or the owner deletes", () => {
  let f = applyFpOp(emptyFeed(), { op: "post", id: "p1", caption: "First bike ride", media: [{ id: "v", path: "family-photos/f7/1.mov", thumbPath: "family-photos/f7/1.thumb.jpg", contentType: "video/quicktime", size: 5000, seconds: 42 }] }, mia).feed;
  assert.equal(f.posts[0].media[0].kind, "video");
  f = applyFpOp(f, { op: "heart", id: "p1", on: true }, owner).feed;
  f = applyFpOp(f, { op: "heart", id: "p1", on: true }, owner).feed;
  assert.deepEqual(f.posts[0].hearts, [7], "a heart counts once");
  f = applyFpOp(f, { op: "comment", postId: "p1", id: "c1", text: "  So proud!  " }, owner).feed;
  assert.equal(f.posts[0].comments[0].text, "So proud!");
  assert.ok(applyFpOp(f, { op: "uncomment", postId: "p1", id: "c1" }, mia).error, "Mia can't delete Dad's comment");
  assert.ok(applyFpOp(f, { op: "remove", id: "p1" }, { ...mia, id: 9 }).error);
  const gone = applyFpOp(f, { op: "remove", id: "p1" }, owner);
  assert.equal(gone.error, undefined);
  assert.deepEqual(gone.removedPaths, ["family-photos/f7/1.mov", "family-photos/f7/1.thumb.jpg"]);
});

test("a guest can take back only their own post", () => {
  const f = feedOf([post({ id: "mine", by: { kind: "guest", name: "Sue", tag: guest.tag }, media: [media({ path: "family-photos/f7/g/a.jpg" })] }), post({ id: "theirs", by: { kind: "guest", name: "Bob", tag: "b".repeat(40) } })]);
  assert.ok(applyFpOp(f, { op: "remove", id: "theirs" }, guest).error);
  assert.equal(applyFpOp(f, { op: "remove", id: "mine" }, guest).error, undefined);
});

test("one stored file is one photo, and paths stay inside family-photos/<feed>/", () => {
  const f = feedOf([post({ media: [media({ path: "family-photos/f7/same.jpg" })] })]);
  assert.ok(applyFpOp(f, { op: "post", id: "z", media: [{ id: "q", path: "family-photos/f7/same.jpg", contentType: "image/jpeg", size: 1 }] }, owner).error);
  assert.equal(fpPathOk("family-photos/f7/a.jpg"), true);
  assert.equal(fpPathOk("family-photos/f7/g/a.jpg"), true);
  assert.equal(fpPathOk("family-photos/f7/../u9/a.jpg"), false);
  assert.equal(fpPathOk("memories/f7/a.jpg"), false);
  assert.equal(cleanFeed({ posts: [{ id: "x", by: { kind: "member", id: 1 }, media: [{ id: "m", path: "../../etc", contentType: "image/jpeg" }] }] }).posts.length, 0);
});

test("what a guest sees: counts but no account numbers, no one's secret, and Mine on their own post", () => {
  const f = feedOf([
    post({ id: "a", by: { kind: "guest", name: "Sue", tag: guest.tag }, hearts: [7, 8], comments: [{ id: "c", by: { id: 8, name: "Mia" }, at: "", text: "Love it" }] }),
    post({ id: "b" }),
  ]);
  const page = viewFeed(f, { kind: "guest", tag: guest.tag });
  const json = JSON.stringify(page);
  assert.ok(!json.includes(guest.tag), "the guest's secret is never sent");
  assert.ok(!/"id":(7|8)\b/.test(json), "no account numbers for guests");
  assert.equal(page.posts[0].mine, true);
  assert.equal(page.posts[0].canRemove, true);
  assert.equal(page.posts[0].hearts, 2);
  assert.equal(page.posts[0].hearted, false);
  assert.equal(page.posts[1].canRemove, false);
  const member = viewFeed(f, { kind: "member", id: 8, owner: false });
  assert.equal(member.posts[0].hearted, true);
  assert.deepEqual(member.posts[0].heartNames, ["Jermaine", "Mia"]);
  assert.ok(!JSON.stringify(member).includes(guest.tag));
});

test("pages: newest first, twenty at a time, and the next page starts after the last one shown", () => {
  const f = feedOf(Array.from({ length: 25 }, (_, i) => post({ id: `p${100 + i}` })));
  const one = viewFeed(f, { kind: "member", id: 7, owner: true });
  assert.equal(one.posts.length, 20);
  assert.equal(one.more, true);
  const two = viewFeed(f, { kind: "member", id: 7, owner: true }, { before: one.posts[19].id });
  assert.equal(two.posts.length, 5);
  assert.equal(two.more, false);
});

test("joining from the link adds someone once; the owner can take them out, or they can leave", () => {
  let f = joinFeed(emptyFeed(), { id: 20, name: "Grandpa Joe" }).feed;
  f = joinFeed(f, { id: 20, name: "Grandpa Joe" }).feed;
  assert.equal(f.joined.length, 1);
  assert.ok(applyFpOp(f, { op: "unjoin", userId: 20 }, mia).error);
  assert.equal(applyFpOp(f, { op: "unjoin", userId: 20 }, owner).feed.joined.length, 0);
  assert.equal(applyFpOp(f, { op: "unjoin", userId: 20 }, { kind: "member", id: 20, name: "Joe", owner: false }).feed.joined.length, 0);
});

test("the words: who added what, how long ago, and the link to give out", () => {
  assert.equal(postHeadline("Mom", [{ kind: "photo" }, { kind: "photo" }]), "Mom added 2 photos");
  assert.equal(postHeadline("Emma", [{ kind: "video" }]), "Emma added a video");
  assert.equal(postHeadline("Dad", [{ kind: "photo" }, { kind: "video" }, { kind: "video" }]), "Dad added a photo and 2 videos");
  const now = new Date("2026-12-14T12:00:00");
  assert.equal(agoText(new Date("2026-12-14T11:59:30").toISOString(), now), "Just now");
  assert.equal(agoText(new Date("2026-12-14T10:00:00").toISOString(), now), "2h ago");
  assert.equal(agoText(new Date("2026-12-13T09:00:00").toISOString(), now), "Yesterday");
  assert.equal(fpShareUrl("abc", "https://arisetodo.com"), "https://arisetodo.com/app#/family-photos/abc");
  assert.equal(fpShareUrl("abc", "capacitor://localhost"), "https://arisetodo.com/app#/family-photos/abc", "the iPhone app gives out the website's link");
  assert.equal(fpShareUrl("abc", "https://www.arisereader.com"), "https://www.arisereader.com/#/family-photos/abc");
});

// ─── The server, with a pretend app, storage and settings ────────────────────

function fakeServer(opts: { family?: { ownerId: number; name: string; members: { id: number; name: string }[] } | null; limit?: number; stored?: Record<string, number> } = {}) {
  const routes = new Map<string, Function[]>();
  const app: any = { get: (p: string, ...h: Function[]) => routes.set(`GET ${p}`, h), post: (p: string, ...h: Function[]) => routes.set(`POST ${p}`, h) };
  const settings = new Map<string, string>();
  const removed: string[] = [];
  const signedFor: string[] = [];
  const told: { to: number; title: string }[] = [];
  const stored = opts.stored || {};
  const bucket = {
    createSignedUploadUrl: async (path: string) => ({ data: { signedUrl: `https://up/${path}` }, error: null }),
    createSignedUrls: async (paths: string[]) => { signedFor.push(...paths); return { data: paths.map((path) => ({ path, signedUrl: `https://see/${path}` })), error: null }; },
    createSignedUrl: async (path: string) => { signedFor.push(path); return { data: { signedUrl: `https://see/${path}` }, error: null }; },
    remove: async (paths: string[]) => { removed.push(...paths); return { error: null }; },
    list: async (folder: string, o: { search: string }) => { const full = `${folder}/${o.search}`; return { data: full in stored ? [{ name: o.search, metadata: { size: stored[full] } }] : [], error: null }; },
  };
  const fam = opts.family === undefined ? family : opts.family;
  registerFamilyPhotosRoutes(app, (_req: any, _res: any, next: Function) => next(), {
    getAdminSupabase: () => ({ storage: { from: () => bucket } }),
    getSetting: async (k) => settings.get(k),
    upsertSetting: async (k, v) => { settings.set(k, v); },
    family: async (userId) => (fam && fam.members.some((m) => m.id === userId) ? fam : null),
    storageLimitFor: async () => opts.limit ?? 1024 ** 3,
    nameOf: async (id) => (id === 20 ? "Grandpa Joe" : `Person ${id}`),
    notify: (to, m) => { told.push({ to, title: m.title }); },
  });
  let ip = 0;
  const call = async (method: string, path: string, userId: number | null, body: any = {}, params: any = {}, query: any = {}) => {
    const key = `${method} ${path}`;
    const handlers = routes.get(key);
    assert.ok(handlers, `${key} exists`);
    let status = 200, json: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { json = j; return res; }, set() { return res; } };
    const req: any = { user: userId ? { id: userId } : undefined, body, params, query, ip: `10.0.0.${++ip % 200}`, headers: {}, socket: {} };
    for (const h of handlers!) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    return { status, json };
  };
  return { call, settings, removed, signedFor, told };
}

const family = { ownerId: 7, name: "The Robinsons", members: [{ id: 7, name: "Jermaine" }, { id: 8, name: "Mia" }] };
const secret = "guest-secret-123456789";

test("a family shares one feed; someone outside it has their own", async () => {
  assert.equal((await homeSpace(8, { family: async () => family, nameOf: async () => "" })).key, "f7");
  assert.equal((await homeSpace(9, { family: async () => null, nameOf: async () => "" })).key, "u9");
  const s = fakeServer();
  const r = await s.call("GET", "/api/family-photos", 8);
  assert.equal(r.status, 200);
  assert.equal(r.json.space.kind, "family");
  assert.equal(r.json.space.owner, false);
  assert.equal(r.json.link, null);
});

test("the server posts only files in the feed's own folder, at the size storage holds, and tells the family", async () => {
  const s = fakeServer({ stored: { "family-photos/f7/a.jpg": 5000, "family-photos/f7/a.thumb.jpg": 300 } });
  const other = await s.call("POST", "/api/family-photos/op", 8, { op: { op: "post", id: "p1", media: [{ id: "q", path: "family-photos/f99/a.jpg", contentType: "image/jpeg", size: 1 }] } });
  assert.equal(other.status, 403);
  const missing = await s.call("POST", "/api/family-photos/op", 8, { op: { op: "post", id: "p1", media: [{ id: "q", path: "family-photos/f7/nope.jpg", contentType: "image/jpeg", size: 1 }] } });
  assert.equal(missing.status, 400);
  const ok = await s.call("POST", "/api/family-photos/op", 8, { op: { op: "post", id: "p1", caption: "Snow day", media: [{ id: "q", path: "family-photos/f7/a.jpg", thumbPath: "family-photos/f7/a.thumb.jpg", contentType: "image/jpeg", size: 1 }] } });
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(s.settings.get("family_photos_f7")!).posts[0].media[0].size, 5300, "the phone's word for the size doesn't count");
  assert.equal(ok.json.feed.posts[0].by.name, "Mia");
  assert.ok(ok.json.urls["family-photos/f7/a.thumb.jpg"], "the small copy comes signed with the page");
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(s.told, [{ to: 7, title: "Mia added a photo" }]);
});

test("uploads: photos and videos for members, under the size and space limits", async () => {
  const s = fakeServer({ limit: 10_000 });
  assert.equal((await s.call("POST", "/api/family-photos/upload-url", 8, { size: 20_000, type: "image/jpeg" })).status, 413);
  assert.equal((await s.call("POST", "/api/family-photos/upload-url", 8, { size: 100, type: "application/pdf" })).status, 415);
  const video = await s.call("POST", "/api/family-photos/upload-url", 8, { size: 5000, thumbSize: 200, type: "video/quicktime" });
  assert.equal(video.status, 200);
  assert.match(video.json.path, /^family-photos\/f7\/[^/]+\.mov$/);
  assert.match(video.json.thumbPath, /^family-photos\/f7\/.+\.thumb\.jpg$/);
});

test("only the owner shares the link; the link shows the feed with no account and lets guests add photos, never videos", async () => {
  const s = fakeServer({ stored: { "family-photos/f7/a.jpg": 5000 } });
  await s.call("POST", "/api/family-photos/op", 7, { op: { op: "post", id: "p1", media: [{ id: "q", path: "family-photos/f7/a.jpg", contentType: "image/jpeg", size: 1 }] } });
  assert.equal((await s.call("POST", "/api/family-photos/link", 8, { action: "on" })).status, 403, "Mia isn't the owner");
  const on = await s.call("POST", "/api/family-photos/link", 7, { action: "on" });
  assert.equal(on.status, 200);
  const token = on.json.link.token;
  assert.equal((await s.call("GET", "/api/family-photos", 8)).json.link.token, token, "the family sees the link while it's on");

  const pub = await s.call("GET", "/api/public/family-photos/:token", null, {}, { token }, { me: secret });
  assert.equal(pub.status, 200);
  assert.equal(pub.json.name, "The Robinsons");
  assert.equal(pub.json.feed.posts.length, 1);
  assert.ok(pub.json.urls["family-photos/f7/a.jpg"]);

  const video = await s.call("POST", "/api/public/family-photos/:token/upload-url", null, { type: "video/mp4", size: 100 }, { token });
  assert.equal(video.status, 403);
  assert.equal(video.json.code, "fp_account");
  const up = await s.call("POST", "/api/public/family-photos/:token/upload-url", null, { type: "image/jpeg", size: 100 }, { token });
  assert.equal(up.status, 200);
  assert.match(up.json.path, /^family-photos\/f7\/g\//, "guests' photos go in the guests' folder");

  const noName = await s.call("POST", "/api/public/family-photos/:token/post", null, { me: secret, name: " ", media: [{ id: "g", path: up.json.path, contentType: "image/jpeg", size: 1 }] }, { token });
  assert.equal(noName.status, 400);
  const sneaky = await s.call("POST", "/api/public/family-photos/:token/post", null, { me: secret, name: "Sue", media: [{ id: "g", path: "family-photos/f7/a.jpg", contentType: "image/jpeg", size: 1 }] }, { token });
  assert.equal(sneaky.status, 403, "a guest can't repost the family's own files");
});

test("a guest's post: under their name, Mine only to them, theirs to take back; the family is told", async () => {
  const s = fakeServer({ stored: { "family-photos/f7/g/1.jpg": 900 } });
  const token = (await s.call("POST", "/api/family-photos/link", 7, { action: "on" })).json.link.token;
  const posted = await s.call("POST", "/api/public/family-photos/:token/post", null, { me: secret, name: "Aunt Sue", caption: "From the reunion", media: [{ id: "g", path: "family-photos/f7/g/1.jpg", contentType: "image/jpeg", size: 1 }] }, { token });
  assert.equal(posted.status, 200);
  assert.equal(posted.json.feed.posts[0].mine, true);
  assert.equal(posted.json.feed.posts[0].by.kind, "guest");
  assert.ok(!s.settings.get("family_photos_f7")!.includes(secret), "only a hash of the guest's secret is kept");
  assert.ok(s.settings.get("family_photos_f7")!.includes(hashTag(secret)));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(s.told.map((t) => t.to).sort(), [7, 8]);
  assert.equal(s.told[0].title, "Aunt Sue added a photo");
  const id = posted.json.feed.posts[0].id;
  const stranger = await s.call("POST", "/api/public/family-photos/:token/remove", null, { me: "someone-else-1234567890", id }, { token });
  assert.equal(stranger.status, 403);
  const back = await s.call("POST", "/api/public/family-photos/:token/remove", null, { me: secret, id }, { token });
  assert.equal(back.status, 200);
  assert.deepEqual(s.removed, ["family-photos/f7/g/1.jpg"]);
});

test("turning the link off or making a new one stops the old link at once", async () => {
  const s = fakeServer();
  const first = (await s.call("POST", "/api/family-photos/link", 7, { action: "on" })).json.link.token;
  const second = (await s.call("POST", "/api/family-photos/link", 7, { action: "new" })).json.link.token;
  assert.notEqual(first, second);
  assert.equal((await s.call("GET", "/api/public/family-photos/:token", null, {}, { token: first })).status, 404);
  assert.equal((await s.call("GET", "/api/public/family-photos/:token", null, {}, { token: second })).status, 200);
  await s.call("POST", "/api/family-photos/link", 7, { action: "off" });
  assert.equal((await s.call("GET", "/api/public/family-photos/:token", null, {}, { token: second })).status, 404);
  assert.equal((await s.call("GET", "/api/family-photos", 8)).json.link, null, "the family doesn't see a link that's off");
});

test("someone with an account joins from the link and gets everything: videos, hearts, comments; the owner can take them out", async () => {
  const s = fakeServer({ family, stored: { "family-photos/f7/v.mp4": 9000 } });
  const token = (await s.call("POST", "/api/family-photos/link", 7, { action: "on" })).json.link.token;
  assert.equal((await s.call("GET", "/api/family-photos", 20, {}, {}, { feed: "f7" })).status, 403, "not in it before joining");
  const joined = await s.call("POST", "/api/family-photos/join", 20, { token });
  assert.equal(joined.status, 200);
  assert.equal(joined.json.feed, "f7");
  const view = await s.call("GET", "/api/family-photos", 20, {}, {}, { feed: "f7" });
  assert.equal(view.status, 200);
  assert.deepEqual(view.json.feeds.map((f: any) => [f.key, f.kind]), [["u20", "me"], ["f7", "joined"]]);
  assert.equal(view.json.space.owner, false);
  const vid = await s.call("POST", "/api/family-photos/op", 20, { feed: "f7", op: { op: "post", id: "jv", media: [{ id: "v", path: "family-photos/f7/v.mp4", contentType: "video/mp4", size: 1 }] } });
  assert.equal(vid.status, 200, "videos once they have an account");
  assert.equal((await s.call("POST", "/api/family-photos/op", 20, { feed: "f7", op: { op: "heart", id: "jv", on: true } })).status, 200);
  assert.equal((await s.call("POST", "/api/family-photos/link", 20, { feed: "f7", action: "off" })).status, 403, "only the owner manages the link");
  await s.call("POST", "/api/family-photos/op", 7, { op: { op: "unjoin", userId: 20 } });
  assert.equal((await s.call("GET", "/api/family-photos", 20, {}, {}, { feed: "f7" })).status, 403, "out means out");
});

test("full-size links only for files in the feed, never anything else", async () => {
  const s = fakeServer({ stored: { "family-photos/f7/a.jpg": 10 } });
  await s.call("POST", "/api/family-photos/op", 7, { op: { op: "post", id: "p", media: [{ id: "q", path: "family-photos/f7/a.jpg", contentType: "image/jpeg", size: 1 }] } });
  s.signedFor.length = 0;
  const r = await s.call("POST", "/api/family-photos/urls", 7, { paths: ["family-photos/f7/a.jpg", "family-photos/f7/b.jpg", "memories/f7/c.jpg", "family-photos/f8/a.jpg"] });
  assert.deepEqual(Object.keys(r.json.urls), ["family-photos/f7/a.jpg"]);
  assert.deepEqual(s.signedFor, ["family-photos/f7/a.jpg"]);
  assert.equal(feedBytes(JSON.parse(s.settings.get("family_photos_f7")!)), 10);
});

// ─── The plugin ──────────────────────────────────────────────────────────────

test("Family Photos is a premium plugin in both hubs (LifeHub, FamilyHub and WorkHub) and opens inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = pluginById(hub, `${hub}-family-photos`);
    assert.ok(p, `${hub} has Family Photos`);
    assert.equal(p!.name, "Family Photos");
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
    assert.equal(p!.category, "Premium");
    assert.equal(p!.target.kind === "officeApp" && p!.target.href, "#/pro?app=family-photos");
    assert.ok(pluginsFor(hub, { teacher: hub === "work" }).some((x) => x.id === `${hub}-family-photos`));
    assert.ok(searchPlugins(pluginsFor(hub, { teacher: hub === "work" }), "share family pictures").some((x) => x.id === `${hub}-family-photos`), "found by searching");
  }
  assert.ok(read("../client/src/components/plugin-store/PluginStore.tsx").includes("Camera: CameraTile"));
  const hubApp = read("../client/src/pages/ProApps.tsx");
  assert.ok(hubApp.includes('id === "family-photos"') && hubApp.includes("components/family-photos/FamilyPhotosApp"));
  assert.ok(read("../server/routes.ts").includes("registerFamilyPhotosRoutes(app"));
});

test("the plugin is in Todo Super App's new look, and the guest page is on the website only", () => {
  const ui = read("../client/src/components/family-photos/FamilyPhotosApp.tsx");
  assert.ok(ui.includes('from "@/components/quiet-plugin/QuietKit"'), "built from the new look's pieces");
  assert.ok(ui.includes("QpPage") && ui.includes("QpSheet"));
  const app = read("../client/src/App.tsx");
  assert.ok(app.includes('<Route path="/family-photos/:token">'));
  assert.ok(read("../script/todoBundle.mjs").includes('"FamilyPhotosShare"'), "the guest page is the website's, not the iPhone app's");
  const page = read("../client/src/pages/FamilyPhotosShare.tsx");
  assert.ok(page.includes("FP_ACCOUNT_WORDS") && page.includes("/signin?create"), "guests are shown how to get an account for the rest");
  // A link opened while signed out waits; once they're signed in, LifeHub joins them and opens the plugin.
  const life = read("../client/src/pages/AriseTodo.tsx");
  assert.ok(life.includes("FP_JOIN_PENDING_KEY") && life.includes("/api/family-photos/join"));
});
