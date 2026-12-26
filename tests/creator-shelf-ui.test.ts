// "Marketplace" in the Plugin Store: every hub's gallery (LifeHub, FamilyHub and WorkHub all use PluginStore),
// never for students, paid for by card (Stripe Checkout; in the iPhone app only for US App Store customers, in Safari),
// nothing that runs code.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(p, "utf8");

test("every hub's Plugin Store has Marketplace, except for students", () => {
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /const creators = !!token && !!user && user\.role !== "student";/);
  // In its own error boundary (Nov 29, 2026): if it ever breaks, only Marketplace says so, not the whole hub.
  assert.match(store, /view === "creators" && creators && \(CREATOR_STORE_OPEN \|\| creatorPreview\) && marketBody\(\)/);
  assert.match(store, /: <SuperBoundary name="Marketplace"><CreatorShelf /);
  // Dec 10, 2026 (the owner's screenshot: no Marketplace in the store's side list): in every layout of the store.
  assert.match(store, /\{creators && sideItem\("creators", "Marketplace", null, \(\) => goSide\(\{ view: "creators" \}\)\)\}/);
  assert.match(store, /: sideSel === "creators" && creators \? marketBody\(\)/);
  assert.match(store, /\{creators && c\("creators", "Marketplace", \(\) => goSide\(\{ view: "creators" \}\)\)\}/);
  assert.match(store, /data-testid="quiet-store-market"/);
  assert.match(store, /data-testid="plugin-store-creators">Marketplace[{<]/);
  assert.match(store, /data-testid="plugin-creators-row"/);
  for (const hub of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) assert.match(read(hub), /<PluginStore/, hub);
});

test("the shelves, plugin pages, creator pages, buying by card, using a plugin and the review queue", () => {
  const ui = read("client/src/components/plugin-store/CreatorShelf.tsx");
  for (const path of ["/api/creator/gallery", "/api/creator/plugins/${id}/get", "/api/creator/checkout", "/api/creator/checkout/settle", "/api/creator/c/${c.handle}/follow", "/api/creator/records/${id}", "/api/creator/admin/queue"])
    assert.ok(ui.includes(path), path);
  // Dec 10, 2026, in place of credit packs: a card checkout, in Safari from the iPhone app, and only for US App
  // Store customers there (the US App Store allows links to buy on the web); elsewhere the app shows free ones only.
  assert.match(ui, /const canBuy = !native \|\| country === "USA";/);
  assert.match(ui, /if \(native\) openOutside\(r\.url\); else window\.location\.href = r\.url;/);
  assert.match(ui, /const shown = \(list: CView\[\], canBuy: boolean\) => \(canBuy \? list : list\.filter\(\(p\) => p\.price === 0 \|\| p\.owned \|\| p\.mine\)\)/);
  assert.match(ui, /native \? `Buy on arisetodo\.com · \$\{priceLabel\(p\.price\)\}`/);
  assert.match(ui, /document\.addEventListener\("visibilitychange", seen\)/);
  assert.ok(!/buyCreditsWithApple|\/api\/credits\/checkout|creator-wallet/.test(ui), "no credit packs");
  // A plugin someone made is drawn by the Plugin Kit's own tools: data, never code.
  assert.match(ui, /<KitPlugin def=\{kit\}/);
  assert.doesNotMatch(ui + read("client/src/components/plugin-store/CreatorStudio.tsx"), /dangerouslySetInnerHTML|new Function|eval\(/);
});

test("the maker: kinds, live preview, prices with what the creator earns, payouts, send for review", () => {
  const st = read("client/src/components/plugin-store/CreatorStudio.tsx");
  for (const s of ["CREATOR_KINDS.map", "PRICE_TIERS.map", "sellerGets(price, founders)", "/api/creator/payouts/setup", "/api/creator/payouts/withdraw", "/submit", "Try it: this is what people get", "Founders special:</b> for a limited time Arise takes no fee"])
    assert.ok(st.includes(s), s);
});

test("the maker's preview never crashes the page: an empty card deck or a list with no fields shows a note (Nov 29, 2026)", () => {
  const kit = read("client/src/components/plugin-kit/KitPlugin.tsx");
  assert.match(kit, /if \(!items\.length\) return <p[^>]*>No \{props\.def\.noun \|\| "card"\}s yet/);
  assert.match(kit, /def\.fields\?\.length \? <ListTool/);
  assert.match(read("client/src/components/plugin-store/CreatorStudio.tsx"), /<SuperBoundary key=\{JSON\.stringify\(kit\)\} name="The preview"><KitPlugin def=\{kit\}/);
});

test("selling is open (Dec 10, 2026); Coming soon is still there if it's switched off, and admins could preview it", async () => {
  const { readFileSync } = await import("node:fs");
  const { CREATOR_STORE_OPEN } = await import("../shared/creatorStore");
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  assert.equal(CREATOR_STORE_OPEN, true);
  assert.match(store, /!CREATOR_STORE_OPEN && !creatorPreview && <CreatorComingSoon isAdmin=\{!!user\?\.isAdmin\}/);
  assert.match(store, /data-testid="plugin-creators-soon">Coming soon</);
  assert.match(readFileSync("client/src/components/plugin-store/CreatorShelf.tsx", "utf8"), /export function CreatorComingSoon[\s\S]*Coming soon[\s\S]*\{isAdmin && /);
});

test("templates in the maker and the shelf: upload files, a Google link, downloads for buyers, files for the check (Dec 10, 2026)", () => {
  const studio = read("client/src/components/plugin-store/CreatorStudio.tsx");
  const shelf = read("client/src/components/plugin-store/CreatorShelf.tsx");
  assert.match(studio, /data-testid="creator-new-template"><Upload className="h-4 w-4" \/>Upload a template or GPT</);
  assert.match(studio, /api<\{ url: string; key: string \}>\("\/api\/creator\/upload-url", "POST", \{ name: f\.name, size: f\.size \}\)/);
  assert.match(studio, /fetch\(u\.url, \{ method: "PUT"/);
  assert.match(studio, /data-testid="creator-google-link"/);
  assert.match(shelf, /if \(kind === "files"\) return <div data-testid="creator-use">/);
  assert.match(shelf, /\/api\/creator\/files\/\$\{id\}\$\{pending \? "\?pending=1" : ""\}/);
  assert.match(shelf, /<FilesView id=\{p\.id\} api=\{api\} say=\{say\} pending \/>/);
  assert.match(shelf, /if \(isNativeApp\(\)\) openOutside\(url\)/);
  assert.match(shelf, /"It isn't theirs to sell"/);
});

test("the quiet Today page opens with a Marketplace slideshow that opens the Marketplace", () => {
  const store = readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8");
  const promo = readFileSync("client/src/components/plugin-store/MarketPromo.tsx", "utf8");
  assert.match(store, /<MarketPromo onOpen=\{\(\) => goSide\(\{ view: "creators" \}\)\}/);
  assert.match(promo, /setInterval\(/);
  assert.match(promo, /prefers-reduced-motion/);
  assert.match(promo, /data-testid="market-promo-open"/);
});

test("the maker can upload their own icon, set an exact price, sell a custom GPT and edit a public page", () => {
  const studio = read("client/src/components/plugin-store/CreatorStudio.tsx");
  const shelf = read("client/src/components/plugin-store/CreatorShelf.tsx");
  for (const s of ['data-testid="creator-icon-input"', 'data-testid="creator-price-input"', 'data-testid="creator-edit-page"', 'data-testid="creator-see-page"', 'data-testid="creator-page-editor"', "cleanTemplateLink", "custom GPT"]) assert.ok(studio.includes(s), s);
  for (const s of ['data-testid="creator-own-icon"', 'data-testid="creator-about"', 'data-testid="creator-avatar"', 'data-testid="creator-site"', "Open the custom GPT in ChatGPT"]) assert.ok(shelf.includes(s), s);
});
