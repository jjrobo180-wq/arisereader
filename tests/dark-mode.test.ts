// Dark mode in every hub (the owner, Dec 20, 2026: "perfect dark mode"): no white widget, no white Mail, no lighter slab.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WIDGET_THEMES, nightTheme, widgetThemeOf, themeOf } from "../shared/widgets";
import { mailLookVars, MAIL_LOOKS } from "../shared/mailLooks";

const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };

test("every light widget theme has a dark night version; dark ones stay as they are", () => {
  for (const t of WIDGET_THEMES) {
    const n = nightTheme(t);
    assert.equal(n.dark, true, t.id);
    if (t.dark) assert.deepEqual(n, t);
    else { assert.ok(lum(n.bg) < 0.05, `${t.id} night background ${n.bg}`); assert.ok(lum(n.fg) > 0.6, `${t.id} night words ${n.fg}`); assert.equal(n.font, t.font); }
  }
  assert.deepEqual(widgetThemeOf("classic", false), themeOf("classic"));
  assert.notEqual(widgetThemeOf("classic", true).bg, "#ffffff");
});

test("Mail is never white at night, whatever look is picked", () => {
  for (const l of MAIL_LOOKS) {
    if (l.id === "auto") { assert.deepEqual(mailLookVars("auto", true), {}); continue; }
    const v = mailLookVars(l.id, true);
    assert.ok(lum(v["--m-bg"]) < 0.05, `${l.id}: ${v["--m-bg"]}`);
    assert.ok(lum(v["--m-text"]) > 0.6, `${l.id}: ${v["--m-text"]}`);
  }
  assert.equal(mailLookVars("clean", false)["--m-bg"], "#ffffff");
});

test("Lilac at night: white panels are one step above the page, not a lighter slab", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\[data-phone-look="lilac"\]\[data-phone-night\] main\[data-tour\] :is\(\[class\^="bg-white"\], \[class\*=" bg-white"\][^{]*\{ background-color: #202020 !important; \}/);
  assert.doesNotMatch(css, /bg-white"\][^{]*\{ background-color: #2c2c2c !important; \}/);
  // Only a background class itself: "hover:bg-slate-100" made every calendar day a filled gray circle at night.
  assert.doesNotMatch(css, /\[class\*="bg-(white|slate-50|slate-100|\[#f|\[#e)/);
  // The store's phone sections are plain words at night too; only the chip style gets boxes.
  assert.match(css, /quiet-store-chips"\] button\.rounded-full \{/);
});

test("WorkHub's page makes every hook before its early returns (React error 310 broke every open)", () => {
  const src = readFileSync("client/src/pages/TeacherHub.tsx", "utf8");
  const start = src.indexOf("function TeacherHubPage(");
  const firstReturn = src.indexOf('if (!user) return <Redirect', start);
  const end = src.indexOf("\n  return (", firstReturn);
  const after = src.slice(firstReturn, end);
  assert.doesNotMatch(after, /\buse(State|Ref|Effect|Memo|Callback|LayoutEffect|Night|Context)\(/);
});

test("night: text boxes stand out from their card, Pro charts and recipe tiles go dark", () => {
  const css = readFileSync("client/src/quiet-menu.css", "utf8");
  assert.match(css, /\[data-quiet-store\]\[data-quiet-night\]\) :is\(input:not\(/);
  const kit = readFileSync("client/src/components/pro/kit.tsx", "utf8");
  assert.ok(kit.includes('<ChartSvg dark={night} bg={night ? "#202020" : undefined}'));
  assert.ok(kit.includes('data-card-tint={tint ? "" : undefined}'));
  assert.match(readFileSync("client/src/nightGaps.css", "utf8"), /\[data-card-tint\] \{ background: #202020 !important; \}/);
  assert.match(readFileSync("client/src/components/family-hub/recipes.css", "utf8"), /\.qp \.rcp-tile \{ filter: brightness/);
});

test("Dec 20 follow-ups: notes paper, link page card, sticky tab in Mail, Arcade header, Tips up top", async () => {
  const { paperColors, PAPER_THEMES } = await import("../shared/arisePages");
  for (const id of Object.keys(PAPER_THEMES) as (keyof typeof PAPER_THEMES)[]) {
    const c = paperColors(id, true);
    assert.ok(lum(c.bg) < 0.05, `${id} at night: ${c.bg}`);
    assert.equal(paperColors(id, false).bg, PAPER_THEMES[id].bg);
  }
  assert.ok(readFileSync("client/src/components/family-hub/LinkPageCard.tsx", "utf8").includes('night && (page.theme ?? "light") !== "dark"'));
  assert.ok(!readFileSync("client/src/components/mail/mail.css", "utf8").includes('[data-testid="page-sticky-tab"] { transform'));
  assert.ok(!readFileSync("client/src/components/plugin-store/PluginStore.tsx", "utf8").includes('data-testid="store-arcade-added"'));
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.ok(menu.includes("{inbox(cls)}{store(cls, icon)}{tips(cls, icon)}") && menu.includes('i.id !== "arise-tips"'));
});

test("phone menu: hubs in a drop-down under the hub's name, Pinned above Essentials; You opens over the Plugin Store", () => {
  const menu = readFileSync("client/src/components/family-hub/PhoneLookMenu.tsx", "utf8");
  assert.ok(menu.includes('{hubTitle("plm-lilac-title")}') && menu.includes('{hubTitle("plm-ws-title", ws)}') && menu.includes('{hubTitle("plm-rail-title")}'));
  assert.ok(menu.indexOf('data-testid="phone-look-pinned"') < menu.indexOf('data-testid="phone-look-essentials"'));
  assert.ok(menu.indexOf("const [hubsOpen, setHubsOpen] = useState(false)") < menu.indexOf("if (!shown) return null;"));
  assert.ok(readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8").includes("if (!youOpen) closeStore();"));
});

test("the + on the phone tab bar says what it is: Quick add", () => {
  const bar = readFileSync("client/src/components/family-hub/PhoneTabBar.tsx", "utf8");
  assert.ok(bar.includes('aria-label="Quick add"') && bar.includes('data-testid={id("tab-add-label")}>Quick add</span>'));
});
