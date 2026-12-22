// The website editor (shared/siteEdits.ts, server/siteEdits.ts, client/public/site-editor.js): the owner changes the
// landing pages on the page itself, with ?edit, and the edits are plain-text data put back on each load (Dec 22, 2026).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanSiteEdits, editsScript, isSitePage, safeImage, safeLink, withSiteEdits, EMPTY_EDITS, SITE_PAGES } from "../shared/siteEdits";
import { readSiteEdits, registerSiteEditRoutes, type SiteEditDeps } from "../server/siteEdits";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("edits are checked: plain text, safe links and pictures, real places on the page", () => {
  const e = cleanSiteEdits({
    texts: [{ path: "4.1.0.0~0", from: "STOP PAYING", to: "QUIT PAYING" }, { path: "4.1.0.0~0", from: "x", to: "dup" }, { path: "bad path", from: "a", to: "b" }, { path: "1.2", from: "same", to: "same" }],
    links: [{ path: "1.3", from: "/a", to: "javascript:alert(1)" }, { path: "1.4", from: "/a", to: "/plugin-store/" }, { path: "1.5", from: "", to: "https://x.com/a b" }],
    images: [{ path: "2.1", from: "", to: "http://insecure.jpg" }, { path: "2.2", from: "", to: "https://cdn.example.com/a.jpg" }],
    hidden: ["#pricing", "#pricing", "<script>"], order: ["#hero", "b:ab12", "4.4"],
    blocks: [{ id: "ab12", type: "cta", after: "#hero", theme: "violet", fields: { title: "<b>Hi</b>", body: "x", button: "Go", link: "data:text/html,boo", extra: "dropped" } }, { id: "ab12", type: "text" }, { id: "zz", type: "iframe" }],
  });
  assert.deepEqual(e.texts, [{ path: "4.1.0.0~0", from: "STOP PAYING", to: "QUIT PAYING" }]);
  assert.deepEqual(e.links, [{ path: "1.4", from: "/a", to: "/plugin-store/" }]);
  assert.deepEqual(e.images, [{ path: "2.2", from: "", to: "https://cdn.example.com/a.jpg" }]);
  assert.deepEqual(e.hidden, ["#pricing"]);
  assert.deepEqual(e.order, ["#hero", "b:ab12", "4.4"]);
  assert.equal(e.blocks.length, 1);
  assert.deepEqual(e.blocks[0].fields, { title: "<b>Hi</b>", body: "x", button: "Go", link: "" }, "kept as text (the page sets it with textContent); the bad link dropped");
  for (const bad of ["javascript:x", "//evil.com", "data:x", " ", "vbscript:x"]) assert.equal(safeLink(bad), "", bad);
  for (const ok of ["https://a.com", "/app#/signin", "#pricing", "mailto:a@b.co", "tel:555"]) assert.equal(safeLink(ok), ok, ok);
  assert.equal(safeImage("/logo.png"), "/logo.png"); assert.equal(safeImage("http://x.png"), "");
  assert.ok(isSitePage("home") && !isSitePage("admin") && !isSitePage("constructor"));
});

test("the page carries its edits in a script that text can never break out of", () => {
  const html = withSiteEdits("<html><body><p>Hi</p></body></html>", "home", { ...EMPTY_EDITS, texts: [{ path: "0", from: "Hi", to: "</script><script>alert(1)</script>" }] });
  assert.ok(html.indexOf("</script><script>alert") < 0, "no closing tag from the text");
  assert.match(html, /\\u003c\/script>\\u003cscript>alert/);
  assert.match(html, /<script src="\/site-editor\.js"><\/script><\/body>/);
  assert.match(editsScript("reader", EMPTY_EDITS), /"page":"reader"/);
});

function harness() {
  const store = new Map<string, string>();
  let now = Date.parse("2026-12-22T19:00:00Z");
  const deps: SiteEditDeps = { getSetting: async (k) => store.get(k), saveSetting: async (k, v) => { store.set(k, v); }, now: () => (now += 20_000) };
  const routes: Record<string, any[]> = {};
  const app: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), put: (p: string, ...h: any[]) => (routes[`PUT ${p}`] = h), post: (p: string, ...h: any[]) => (routes[`POST ${p}`] = h) };
  registerSiteEditRoutes(app, (req: any, _res: any, next: any) => next(), deps);
  const call = async (key: string, user: any, page: string, body?: any) => {
    const out: any = { status: 200 };
    const res: any = { status(c: number) { out.status = c; return res; }, set() { return res; }, json(b: any) { out.body = b; return res; } };
    for (const h of routes[key]) { let go = false; await h({ user, body, params: { page }, query: {} }, res, () => { go = true; }); if (!go) break; }
    return out;
  };
  return { call, deps, store };
}
const admin = { id: 1, isAdmin: true, displayName: "Owner" };

test("admins save, undo (even the first save) and start over; everyone reads; others can't change it", async () => {
  const { call, deps } = harness();
  const first = { ...EMPTY_EDITS, texts: [{ path: "1", from: "A", to: "B" }] };
  assert.equal((await call("PUT /api/admin/site-edits/:page", { id: 2, role: "teacher" }, "home", { edits: first })).status, 403);
  assert.equal((await call("PUT /api/admin/site-edits/:page", admin, "nope", { edits: first })).status, 404);
  const s1 = await call("PUT /api/admin/site-edits/:page", admin, "home", { edits: first, base: null });
  assert.equal(s1.status, 200); assert.equal(s1.body.count, 1);
  assert.equal((await call("PUT /api/admin/site-edits/:page", admin, "home", { edits: first, base: null })).status, 409, "saved somewhere else since");
  const s2 = await call("PUT /api/admin/site-edits/:page", admin, "home", { edits: { ...first, hidden: ["#faq"] }, base: s1.body.updatedAt });
  assert.equal(s2.status, 200);
  const pub = await call("GET /api/site-edits/:page", null, "home");
  assert.deepEqual(pub.body.edits.hidden, ["#faq"]);
  assert.equal((await call("GET /api/admin/site-edits/:page/history", admin, "home")).body.history.length, 2);
  await call("POST /api/admin/site-edits/:page/undo", admin, "home");
  assert.deepEqual((await readSiteEdits(deps, "home")).edits.hidden, []);
  await call("POST /api/admin/site-edits/:page/undo", admin, "home");
  assert.deepEqual((await readSiteEdits(deps, "home")).edits, EMPTY_EDITS, "the first save undone: the original page");
  assert.equal((await call("POST /api/admin/site-edits/:page/undo", admin, "home")).status, 400);
  await call("PUT /api/admin/site-edits/:page", admin, "home", { edits: first });
  await call("POST /api/admin/site-edits/:page/reset", admin, "home");
  assert.deepEqual((await readSiteEdits(deps, "home")).edits, EMPTY_EDITS);
});

test("every landing page is served with its edits; ?edit shows the page to a signed-in admin", () => {
  const index = read("server/index.ts");
  assert.match(index, /void sendLanding\(res, "home", page\);/);
  assert.match(index, /void sendLanding\(res, "reader", page\);/);
  assert.match(index, /void sendLanding\(res, "notes", page\);/);
  assert.match(index, /void sendLanding\(res, site\.page, page\);/);
  assert.equal((index.match(/&& req\.query\.edit === undefined/g) || []).length, 3, "arisereader.com, Notes and Cooked");
  for (const p of Object.values(SITE_PAGES)) assert.ok(read(`client/public/${p.file}`).includes("</body>"), p.file);
  const js = read("client/public/site-editor.js");
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|document\.write|eval\(/, "only textContent");
  assert.match(js, /if \(!me\.__ok \|\| !user \|\| !user\.isAdmin\)/, "only admins get the tools");
  assert.match(read("client/src/components/admin/AdminReleases.tsx"), /data-testid="edit-website"/);
});
