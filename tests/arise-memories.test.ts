import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyMemoryOp, buildYearbook, cleanVault, emptyVault, exifDay, onThisDay, parseMemoryQuery, pathOk, searchMemories, type MemoriesVault, type MemoryPhoto,
} from "../shared/memories";
import { registerMemoriesRoutes, vaultFor } from "../server/memories";
import { pluginById, pluginTier, pluginShelf, pluginsFor } from "../shared/pluginStore";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
let n = 0;
const photo = (o: Partial<MemoryPhoto> = {}): MemoryPhoto => {
  n++;
  return { id: `p${n}`, path: `memories/f7/${n}.jpg`, name: `${n}.jpg`, size: 1000, contentType: "image/jpeg", takenAt: "2024-07-04", addedAt: "2024-07-05T00:00:00Z", addedBy: 1, addedByName: "Jo", caption: "", people: [], place: "", tags: [], albumIds: [], favorite: false, ...o };
};
const vaultOf = (photos: MemoryPhoto[]): MemoriesVault => ({ ...emptyVault(), photos });

test("“Grandma at the beach, 2024” finds Grandma's beach photos from 2024 and nothing else", () => {
  const hit = photo({ people: ["Grandma"], tags: ["beach", "ocean"], takenAt: "2024-08-02" });
  const wrongYear = photo({ people: ["Grandma"], tags: ["beach"], takenAt: "2023-08-02" });
  const wrongPlace = photo({ people: ["Grandma"], tags: ["kitchen"], takenAt: "2024-08-02" });
  const noGrandma = photo({ people: ["Mia"], tags: ["beach"], takenAt: "2024-08-02" });
  const q = parseMemoryQuery("Grandma at the beach, 2024", ["Mia"]);
  assert.equal(q.year, 2024);
  assert.deepEqual(q.people, ["grandma"]);
  assert.deepEqual(q.words, ["beach"]);
  assert.deepEqual(searchMemories(vaultOf([hit, wrongYear, wrongPlace, noGrandma]), q).map((p) => p.id), [hit.id]);
});

test("search understands Nana for Grandma, the seaside for a beach, last year and seasons", () => {
  const p = photo({ people: ["Nana"], tags: ["seaside"], takenAt: "2025-12-24", caption: "Christmas morning" });
  const v = vaultOf([p]);
  const today = new Date("2026-12-11T12:00:00");
  assert.equal(searchMemories(v, parseMemoryQuery("grandma beach", [], today)).length, 1);
  assert.equal(searchMemories(v, parseMemoryQuery("christmas last year", [], today)).length, 1);
  assert.equal(searchMemories(v, parseMemoryQuery("winter", [], today)).length, 1);
  assert.equal(searchMemories(v, parseMemoryQuery("summer", [], today)).length, 0);
  assert.equal(searchMemories(v, parseMemoryQuery("favorites", [], today)).length, 0);
});

test("On this day shows earlier years on today's date, and the same week when the day itself is empty", () => {
  const a = photo({ takenAt: "2023-12-11" }), b = photo({ takenAt: "2020-12-11" }), c = photo({ takenAt: "2026-12-11" }), d = photo({ takenAt: "2022-12-13" });
  const r = onThisDay([a, b, c, d], "2026-12-11");
  assert.equal(r.exact, true);
  assert.deepEqual(r.groups.map((g) => [g.year, g.yearsAgo]), [[2023, 3], [2020, 6]]);
  const near = onThisDay([d], "2026-12-11");
  assert.equal(near.exact, false);
  assert.equal(near.groups[0].year, 2022);
});

test("the yearbook has a cover, a page for each month with photos, and prints at 20 pages or more in pairs", () => {
  const photos = [photo({ takenAt: "2024-01-03", favorite: true }), photo({ takenAt: "2024-01-03" }), photo({ takenAt: "2024-07-04", people: ["Grandma"], place: "Lake Tahoe" }), photo({ takenAt: "2023-07-04" })];
  const book = buildYearbook(vaultOf(photos), 2024);
  assert.equal(book.title, "Our 2024");
  assert.deepEqual(book.pages.map((p) => p.kind), ["cover", "month", "month", "end"]);
  assert.equal(book.photoCount, 3);
  assert.ok(book.printPages >= 20 && book.printPages % 2 === 0);
  const cover = book.pages[0];
  assert.equal(cover.kind === "cover" && cover.photoId, photos[0].id, "a favorite goes on the cover");
  const july = book.pages[2];
  assert.ok(july.kind === "month" && july.note.includes("Grandma") && july.note.includes("Lake Tahoe"));
});

test("only the person who added a photo, or the vault's owner, can delete it; deleting an album keeps its photos", () => {
  const v = vaultOf([photo({ id: "mine", addedBy: 2 }), photo({ id: "theirs", addedBy: 3 })]);
  const kid = { id: 2, name: "Mia", owner: false };
  assert.ok(applyMemoryOp(v, { op: "remove", ids: ["theirs"] }, kid).error);
  const r = applyMemoryOp(v, { op: "remove", ids: ["mine"] }, kid);
  assert.equal(r.error, undefined);
  assert.equal(r.removedPaths.length, 1);
  assert.equal(applyMemoryOp(v, { op: "remove", ids: ["theirs"] }, { id: 1, name: "Jo", owner: true }).error, undefined);
  let w = applyMemoryOp(v, { op: "album-new", id: "a1", name: "Summer" }, kid).vault;
  w = applyMemoryOp(w, { op: "album-add", albumId: "a1", ids: ["mine", "theirs"] }, kid).vault;
  assert.equal(w.photos.filter((p) => p.albumIds.includes("a1")).length, 2);
  w = applyMemoryOp(w, { op: "album-remove", id: "a1" }, kid).vault;
  assert.equal(w.albums.length, 0);
  assert.equal(w.photos.length, 2);
});

test("a stored file can only be one photo, and paths stay inside memories/", () => {
  const v = vaultOf([photo({ id: "x", path: "memories/f7/same.jpg" })]);
  const r = applyMemoryOp(v, { op: "add", photos: [{ id: "y", path: "memories/f7/same.jpg", name: "a.jpg", size: 1, contentType: "image/jpeg", takenAt: "2024-01-01" }] }, { id: 1, name: "Jo", owner: true });
  assert.ok(r.error, "the same file can't be added twice");
  assert.equal(pathOk("memories/f7/a.jpg"), true);
  assert.equal(pathOk("memories/f7/../u9/a.jpg"), false);
  assert.equal(pathOk("drive/u1/a.jpg"), false);
  assert.equal(cleanVault({ photos: [{ id: "z", path: "../../etc" }] }).photos.length, 0);
});

test("the taken date comes from the photo's own EXIF date", () => {
  assert.equal(exifDay("xx2025:01:02 10:00:00 yy 2024:07:04 15:22:10 zz"), "2024-07-04");
  assert.equal(exifDay("no date here"), null);
});

// ─── The server, with a pretend app, storage and settings ────────────────────

function fakeServer(opts: { family?: { ownerId: number; name: string; members: { id: number; name: string }[] } | null; limit?: number; stored?: Record<string, number> } = {}) {
  const routes = new Map<string, Function[]>();
  const app: any = { get: (p: string, ...h: Function[]) => routes.set(`GET ${p}`, h), post: (p: string, ...h: Function[]) => routes.set(`POST ${p}`, h) };
  const settings = new Map<string, string>();
  const removed: string[] = [];
  const signedFor: string[] = [];
  const stored = opts.stored || {};
  const bucket = {
    createSignedUploadUrl: async (path: string) => ({ data: { signedUrl: `https://up/${path}` }, error: null }),
    createSignedUrls: async (paths: string[]) => { signedFor.push(...paths); return { data: paths.map((path) => ({ path, signedUrl: `https://see/${path}` })), error: null }; },
    createSignedUrl: async (path: string) => { signedFor.push(path); return { data: { signedUrl: `https://see/${path}` }, error: null }; },
    remove: async (paths: string[]) => { removed.push(...paths); return { error: null }; },
    list: async (folder: string, o: { search: string }) => { const full = `${folder}/${o.search}`; return { data: full in stored ? [{ name: o.search, metadata: { size: stored[full] } }] : [], error: null }; },
  };
  registerMemoriesRoutes(app, (_req: any, _res: any, next: Function) => next(), {
    getAdminSupabase: () => ({ storage: { from: () => bucket } }),
    getSetting: async (k) => settings.get(k),
    upsertSetting: async (k, v) => { settings.set(k, v); },
    family: async () => opts.family ?? null,
    storageLimitFor: async () => opts.limit ?? 1024 ** 3,
    nameOf: async (id) => `Person ${id}`,
    aiMeter: (_req: any, _res: any, next: Function) => next(),
    describe: async () => ({ caption: "Two adults on a beach", tags: ["beach", "ocean"] }),
  });
  const call = async (method: string, path: string, userId: number, body: any = {}) => {
    const handlers = routes.get(`${method} ${path}`);
    assert.ok(handlers, `${method} ${path} exists`);
    let status = 200, json: any;
    const res: any = { status(s: number) { status = s; return res; }, json(j: any) { json = j; return res; } };
    const req: any = { user: { id: userId }, body };
    for (const h of handlers!) { let next = false; await h(req, res, () => { next = true; }); if (!next) break; }
    return { status, json };
  };
  return { call, settings, removed, signedFor };
}

const family = { ownerId: 7, name: "The Robinsons", members: [{ id: 7, name: "Jermaine" }, { id: 8, name: "Mia" }] };

test("a family shares one private vault; someone outside it gets their own", async () => {
  assert.equal((await vaultFor(8, { family: async () => family, nameOf: async () => "" })).prefix, "memories/f7/");
  assert.equal((await vaultFor(9, { family: async () => null, nameOf: async () => "" })).prefix, "memories/u9/");
  const s = fakeServer({ family });
  const r = await s.call("GET", "/api/memories", 8);
  assert.equal(r.json.space.kind, "family");
  assert.equal(r.json.space.members.length, 2);
});

test("the server adds only files in the family's own folder, at the size storage holds", async () => {
  const s = fakeServer({ family, stored: { "memories/f7/a.jpg": 5000, "memories/f7/a.thumb.jpg": 300 } });
  const other = await s.call("POST", "/api/memories/op", 8, { op: { op: "add", photos: [{ id: "q", path: "memories/f99/a.jpg", name: "a", size: 1, contentType: "image/jpeg", takenAt: "2024-01-01" }] } });
  assert.equal(other.status, 403);
  const missing = await s.call("POST", "/api/memories/op", 8, { op: { op: "add", photos: [{ id: "q", path: "memories/f7/nope.jpg", name: "a", size: 1, contentType: "image/jpeg", takenAt: "2024-01-01" }] } });
  assert.equal(missing.status, 400);
  const ok = await s.call("POST", "/api/memories/op", 8, { op: { op: "add", photos: [{ id: "q", path: "memories/f7/a.jpg", thumbPath: "memories/f7/a.thumb.jpg", name: "a", size: 1, contentType: "image/jpeg", takenAt: "2024-01-01" }] } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.vault.photos[0].size, 5300, "the phone's word for the size doesn't count");
  assert.equal(ok.json.vault.photos[0].addedByName, "Mia");
});

test("the server never takes AI results from the app, and never signs links outside the vault", async () => {
  const s = fakeServer({ family });
  assert.equal((await s.call("POST", "/api/memories/op", 7, { op: { op: "ai", id: "x", caption: "hi", tags: [] } })).status, 403);
  const r = await s.call("POST", "/api/memories/urls", 7, { paths: ["memories/f7/a.jpg", "memories/f8/b.jpg", "drive/u7/c.pdf", "memories/f7/../f8/d.jpg"] });
  assert.deepEqual(Object.keys(r.json.urls), ["memories/f7/a.jpg"]);
  assert.deepEqual(s.signedFor, ["memories/f7/a.jpg"]);
});

test("uploads stop at the storage space, and only photos are taken", async () => {
  const s = fakeServer({ family, limit: 10_000 });
  assert.equal((await s.call("POST", "/api/memories/upload-url", 8, { size: 20_000, type: "image/jpeg" })).status, 413);
  assert.equal((await s.call("POST", "/api/memories/upload-url", 8, { size: 100, type: "application/pdf" })).status, 415);
  const ok = await s.call("POST", "/api/memories/upload-url", 8, { size: 5000, thumbSize: 200, type: "image/heic" });
  assert.equal(ok.status, 200);
  assert.match(ok.json.path, /^memories\/f7\/.+\.heic$/);
  assert.match(ok.json.thumbPath, /^memories\/f7\/.+\.thumb\.jpg$/);
});

test("the AI describes a photo for search, and deleting a photo deletes its files", async () => {
  const s = fakeServer({ family, stored: { "memories/f7/a.jpg": 5000 } });
  await s.call("POST", "/api/memories/op", 8, { op: { op: "add", photos: [{ id: "q", path: "memories/f7/a.jpg", name: "a", size: 1, contentType: "image/jpeg", takenAt: "2024-08-01" }] } });
  const d = await s.call("POST", "/api/memories/describe", 8, { id: "q" });
  assert.equal(d.status, 200);
  assert.deepEqual(d.json.photo.tags, ["beach", "ocean"]);
  const v = JSON.parse(s.settings.get("memories_vault_f7")!);
  assert.equal(searchMemories(v, parseMemoryQuery("beach 2024")).length, 1);
  const del = await s.call("POST", "/api/memories/op", 8, { op: { op: "remove", ids: ["q"] } });
  assert.equal(del.status, 200);
  assert.deepEqual(s.removed, ["memories/f7/a.jpg"]);
});

test("Arise Memories is a premium Super app in both hubs, and opens inside the hub", () => {
  for (const hub of ["life", "work"] as const) {
    const p = pluginById(hub, `${hub}-memories`);
    assert.ok(p, `${hub} has Memories`);
    assert.equal(pluginTier(p!), "premium");
    assert.equal(pluginShelf(p!), "Super apps");
    assert.equal(p!.icon, "Images");
    assert.ok(pluginsFor(hub, { teacher: hub === "work" }).some((x) => x.id === `${hub}-memories`));
  }
  assert.ok(read("../client/src/components/plugin-store/PluginStore.tsx").includes("Images: ImagesTile"));
  const hubApp = read("../client/src/pages/ProApps.tsx");
  assert.ok(hubApp.includes('id === "memories"') && hubApp.includes("components/memories/MemoriesApp"));
});

test("Memories follows night mode and keeps photos private: no public links", () => {
  const css = read("../client/src/components/memories/memories.css");
  assert.ok(css.includes(".todo-night .memories-app") && css.includes(".hub-night .memories-app"));
  const ui = read("../client/src/components/memories/MemoriesApp.tsx");
  const server = read("../server/memories.ts");
  assert.ok(!/getPublicUrl|public:\s*true/.test(server + ui), "no public links");
  assert.ok(server.includes("Never identify, name or guess who anyone is"));
  assert.ok(read("../server/routes.ts").includes("registerMemoriesRoutes(app"));
});
