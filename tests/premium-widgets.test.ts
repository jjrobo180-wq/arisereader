// Every premium plugin comes with its own widget (the owner, Dec 30, 2026): on the iPhone's Home and Lock Screen and on
// Home in every hub. This fails when a premium plugin is added without one: shared/premiumWidgets.json says how.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PLUGINS, RETIRED_IDS } from "../shared/pluginStore";
import { BUILT_IN_WIDGETS, CARDS, FEEDS, PREMIUM_WIDGETS, feedUrl, premiumCard, premiumKey, premiumSlot, premiumWidget, type PremiumInput } from "../shared/premiumWidgets";
import { WIDGET_DEFS, WIDGET_GROUPS, WIDGET_REPLACED, cleanWidgets, isPremiumWidget, widgetDef } from "../shared/widgets";
import { RETIRED_SECTIONS } from "../shared/familyHub";
import { premiumLinkHash } from "../client/src/lib/duoLinks";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const premium = PLUGINS.filter((p) => p.tier === "premium" && !RETIRED_IDS.has(p.id));
const input = (hub: PremiumInput["hub"], feeds: PremiumInput["feeds"] = {}): PremiumInput => ({ hub, today: "2026-12-30", now: Date.parse("2026-12-30T15:00:00Z"), family: null, fit: null, forecast: null, acct: null, played: {}, feeds });

test("every premium plugin, in every hub, has a widget", () => {
  assert.ok(premium.length > 80, String(premium.length));
  const missing = premium.filter((p) => !premiumWidget(premiumKey(p.id))).map((p) => p.id);
  assert.deepEqual(missing, [], "add a line to shared/premiumWidgets.json and a card to shared/premiumWidgets.ts");
  const keys = new Set(premium.map((p) => premiumKey(p.id)));
  assert.deepEqual(PREMIUM_WIDGETS.filter((w) => !keys.has(w.key) && !BUILT_IN_WIDGETS.includes(w.key)).map((w) => w.key), [], "a widget whose plugin is gone");
});

test("each one is complete: its own key, words, sizes, and a card unless it only starts something", () => {
  const seen = new Set<string>();
  for (const w of PREMIUM_WIDGETS) {
    assert.ok(!seen.has(w.key), w.key); seen.add(w.key);
    assert.ok(isPremiumWidget(`premium-${w.key}`), w.key);
    for (const f of ["name", "symbol", "blurb", "empty", "action"] as const) assert.ok(String(w[f] || "").trim(), `${w.key} ${f}`);
    assert.match(w.tint, /^#?[0-9a-f]{6}$/i, w.key); assert.match(w.sizes, /^[smlk]+$/, w.key);
    assert.ok(w.kind === "launch" || CARDS[w.key], `${w.key} needs a card`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(JSON.stringify(w)), w.key);
  }
});

test("a card is always safe to draw: with nothing saved, and with an answer that isn't what was expected", () => {
  for (const hub of ["life", "family", "work"] as const) for (const w of PREMIUM_WIDGETS) {
    for (const junk of [undefined, null, {}, [], "no", { data: null }, { data: {} }, { items: null }]) {
      const c = premiumCard(w.key, input(hub, junk === undefined ? {} : { [w.key]: junk }));
      assert.ok(c.value || c.title || c.rows?.length || c.action, `${hub} ${w.key} ${JSON.stringify(junk)}: ${JSON.stringify(c)}`);
      for (const r of c.rows ?? []) assert.equal(typeof r.t, "string", w.key);
      assert.ok(!/undefined|NaN|\[object/.test(JSON.stringify(c)), `${w.key}: ${JSON.stringify(c)}`);
    }
    const s = premiumSlot(w.key, input(hub));
    assert.equal(s.id, `duo.p.${w.key}`);
  }
  for (const k of Object.keys(FEEDS)) { assert.ok(premiumWidget(k), k); assert.match(feedUrl(k, { family: null, today: "2026-12-30", hub: "life" }) || "/api/", /^\/api\//, k); }
});

test("the iPhone's are written from the same list, and a tap opens the plugin", () => {
  const rb = read(".github/scripts/add_widget.rb"), swift = read("native/widget-extension/DuoPremium.swift");
  assert.match(rb, /premiumWidgets\.json/); assert.match(rb, /DuoPremiumWidgets/);
  assert.match(swift, /__PREMIUM_DEFS__/); assert.match(swift, /__PREMIUM_WIDGETS__/); assert.match(swift, /arisetodo:\/\/open\?s=p-/);
  assert.equal(premiumLinkHash("arisetodo://open?s=p-crm", "#/workhub"), "#/workhub?go=plugin&plugin=crm");
  assert.equal(premiumLinkHash("arisetodo://open?s=p-fit-water", ""), "#/lifehub?go=plugin&plugin=fit-water");
  assert.equal(premiumLinkHash("arisetodo://open?s=calendar", "#/lifehub"), null);
  assert.match(read("client/src/main.tsx"), /listenForPremiumLinks\(\)/);
});

test("every hub keeps them fresh, opens them, and shows them in the gallery", () => {
  for (const f of ["client/src/pages/AriseTodo.tsx", "client/src/pages/TeacherHub.tsx"]) {
    const s = read(f);
    assert.match(s, /usePremiumWidgets\(\{/, f); assert.match(s, /go === "plugin"/, f); assert.match(s, /openPluginNow\.current = /, f);
    assert.ok(s.indexOf("usePremiumWidgets({") < s.indexOf('if (!user) return <Redirect to="/signin" replace />;'), `${f}: above the early returns`);
  }
  assert.equal(WIDGET_GROUPS[0], "Premium");
  assert.match(read("client/src/components/widgets/WidgetFace.tsx"), /isPremiumWidget\(item\.type\)\) return <PremiumFace/);
  assert.deepEqual(cleanWidgets([{ id: "a", type: "premium-crm", theme: "paper", size: "large" }]), [{ id: "a", type: "premium-crm", theme: "paper", size: "large" }]);
});

test("the store, setup and CLAUDE.md say so", () => {
  const store = read("client/src/components/plugin-store/PluginStore.tsx");
  assert.match(store, /Every premium plugin comes with premium widgets/); assert.match(store, /Premium widgets included/);
  assert.match(read("client/src/components/DuoSetup.tsx"), /A widget for everything/);
  assert.match(read("CLAUDE.md"), /Every premium plugin comes with a widget/);
  assert.ok(WIDGET_DEFS.length + PREMIUM_WIDGETS.length > 100, "the 100 the store and setup promise");
});

test("the repeats are gone, and anyone who had one keeps the one like it", () => {
  for (const [old, now] of Object.entries(WIDGET_REPLACED)) {
    assert.ok(!WIDGET_DEFS.some((d) => d.id === old), old); assert.equal(widgetDef(old)?.id, now);
    assert.equal(cleanWidgets([{ id: "a", type: old, theme: "neon", size: "wide" }])[0].type, now);
  }
  assert.equal(widgetDef("constructor"), undefined);
});

test("Life Score is hidden, with its widgets; what it saved is kept", () => {
  assert.ok(RETIRED_IDS.has("life-lifescore")); assert.ok(RETIRED_SECTIONS.includes("lifescore"));
  assert.ok(!existsSync(new URL("../native/widget-extension/DuoScores.swift", import.meta.url)));
  assert.ok(!/publishLifeScores|duo\.scores/.test(read("client/src/lib/duoBoard.ts") + read("client/src/pages/AriseTodo.tsx")));
  assert.match(read("shared/familyHub.ts"), /cleanLifeScore\(raw\.lifeScore\)/);
});
