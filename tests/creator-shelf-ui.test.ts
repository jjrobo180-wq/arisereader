// "Made by people" in the Plugin Gallery: every hub's gallery (LifeHub, FamilyHub and WorkHub all use PluginStore),
// never for students, credits with Apple in the iPhone app and a card on the website, nothing that runs code.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

test("every hub's Plugin Gallery has Made by people, except for students", () => {
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /const creators = !!token && !!user && user\.role !== "student";/);
  // In its own error boundary (Nov 29, 2026): if it ever breaks, only Made by people says so, not the whole hub.
  assert.match(store, /view === "creators" && creators && \(CREATOR_STORE_OPEN \|\| creatorPreview\) && <SuperBoundary name="Made by people"><CreatorShelf /);
  assert.match(store, /data-testid="plugin-store-creators">Made by people[{<]/);
  assert.match(store, /data-testid="plugin-creators-row"/);
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(hub), /<PluginStore/, hub);
});

test("the shelves, plugin pages, creator pages, credits, using a plugin and the review queue", () => {
  const ui = read("client/src/components/plugin-store/CreatorShelf.tsx");
  for (const path of ["/api/creator/gallery", "/api/creator/plugins/${id}/get", "/api/creator/c/${c.handle}/bundle", "/api/creator/c/${c.handle}/tip", "/api/creator/c/${c.handle}/follow", "/api/creator/records/${id}", "/api/creator/admin/queue", "/api/credits/checkout"])
    assert.ok(ui.includes(path), path);
  // Apple's in-app purchase in the iPhone app; a card only on the website (no card checkout inside the app).
  assert.match(ui, /if \(apple\) \{\s*const r = await buyCreditsWithApple\(token \?\? "", p\.id\);/);
  assert.match(ui, /native && !apple \? <p/);
  // A plugin someone made is drawn by the Plugin Kit's own tools: data, never code.
  assert.match(ui, /<KitPlugin def=\{kit\}/);
  assert.doesNotMatch(ui + read("client/src/components/plugin-store/CreatorStudio.tsx"), /dangerouslySetInnerHTML|new Function|eval\(/);
});

test("the maker: kinds, live preview, prices with what the creator earns, payouts, send for review", () => {
  const st = read("client/src/components/plugin-store/CreatorStudio.tsx");
  for (const s of ["CREATOR_KINDS.map", "PRICE_TIERS.map", "creatorCut(price)", "/api/creator/payouts/setup", "/api/creator/payouts/withdraw", "/submit", "Try it: this is what people get"])
    assert.ok(st.includes(s), s);
  const apple = read("client/src/lib/appleStore.ts");
  assert.match(apple, /export async function buyCreditsWithApple/);
  assert.match(apple, /isCreditPurchase\(jws\) \? api\("\/api\/credits\/apple"/);
});

test("the maker's preview never crashes the page: an empty card deck or a list with no fields shows a note (Nov 29, 2026)", () => {
  const kit = read("client/src/components/plugin-kit/KitPlugin.tsx");
  assert.match(kit, /if \(!items\.length\) return <p[^>]*>No \{props\.def\.noun \|\| "card"\}s yet/);
  assert.match(kit, /def\.fields\?\.length \? <ListTool/);
  assert.match(read("client/src/components/plugin-store/CreatorStudio.tsx"), /<SuperBoundary key=\{JSON\.stringify\(kit\)\} name="The preview"><KitPlugin def=\{kit\}/);
});

test("selling plugins says Coming soon until it opens; admins can preview it", async () => {
  const { readFileSync } = await import("node:fs");
  const { CREATOR_STORE_OPEN } = await import("../shared/creatorStore");
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.equal(CREATOR_STORE_OPEN, false);
  assert.match(store, /!CREATOR_STORE_OPEN && !creatorPreview && <CreatorComingSoon isAdmin=\{!!user\?\.isAdmin\}/);
  assert.match(store, /data-testid="plugin-creators-soon">Coming soon</);
  assert.match(readFileSync("client/src/components/plugin-store/CreatorShelf.tsx", "utf8"), /export function CreatorComingSoon[\s\S]*Coming soon[\s\S]*\{isAdmin && /);
});
