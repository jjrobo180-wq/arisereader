// Themes made on the server (the owner, Dec 29, 2026: "update and create new themes for arisetodo without users having
// to do an update"): shared/serverThemes.ts, server/hubTemplates.ts, client/src/lib/serverThemes.ts, ThemeMaker.tsx.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME_LAYOUTS, cleanServerTheme, cleanServerThemes, lookOf } from "../shared/serverThemes";
import { hubThemeOf, isHubThemeId, serverThemes, setServerThemes } from "../shared/appThemes";
import { cleanLayout, setTheme } from "../shared/hubLayout";
import { registerHubTemplateRoutes } from "../server/hubTemplates";
import { RETIRED_BY_ARISE, THEMES_BY_ARISE } from "../server/themesByArise";

// Two themes for these checks only (the ready-made ones were taken away, Jan 1, 2027).
const SAMPLE = cleanServerThemes([
  { id: "s-night-test", name: "Night Test", dark: true, colors: { bg: "#140f24", card: "#1f1836", accent: "#f2c14e" }, homeLayout: "cards" },
  { id: "s-sea-test", name: "Sea Test", colors: { bg: "#eef6f5", accent: "#0f766e" }, homeLayout: "bento" },
]);

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("a server theme is only data: colors, names and choices from fixed lists", () => {
  const t = cleanServerTheme({ name: "Midnight <b>Gold</b>", colors: { bg: "#140F24", ink: "#fff; background:url(https://x)", accent: "red" }, font: "comic", radius: 99, base: "nope", homeLayout: "weird", dark: true })!;
  assert.equal(t.id, "s-midnight-b-gold-b"); assert.ok(!/[<>]/.test(t.name));
  assert.equal(t.colors.bg, "#140f24"); assert.equal(t.colors.ink, "#f3f3f7", "anything but #rrggbb is the default"); assert.equal(t.colors.accent, "#8b7bff");
  assert.equal(t.font, "system"); assert.equal(t.radius, 28); assert.equal(t.base, undefined); assert.equal(t.homeLayout, "cards");
  assert.equal(cleanServerTheme({ id: "classic", name: "X" }), null, "an id that isn't a server theme's");
  assert.equal(cleanServerTheme({ name: "" }), null);
  const look = lookOf(cleanServerTheme({ name: "Ocean", base: "studio", colors: { bg: "#eeeeee" } })!);
  assert.equal(look.id, "studio", "borrowed designs keep the look's own styles"); assert.equal(look.bg, "#eeeeee"); assert.equal(look.fontUrl, undefined, "no outside fonts");
  for (const k of ["bg", "card", "line", "ink", "muted", "faint", "accent", "accentInk", "accentSoft", "onAccent"] as const) assert.match(look[k], /^#[0-9a-f]{6}$/, k);
  assert.equal(cleanServerThemes([{ name: "A" }, { name: "A" }, { name: "B" }]).length, 2);
  for (const t of THEMES_BY_ARISE) assert.deepEqual(cleanServerTheme(t), t, `${t.id} is already clean`);
});

test("a hub keeps a server theme, and finds it once the list arrives", () => {
  setServerThemes([]);
  const picked = setTheme(cleanLayout({}), "s-night-test");
  assert.equal(cleanLayout(picked).theme, "s-night-test", "kept even before the list is here");
  assert.ok(isHubThemeId("s-night-test")); assert.ok(!isHubThemeId("s-"));
  assert.equal(hubThemeOf("s-night-test").id, "classic", "the standard look until it arrives");
  setServerThemes(SAMPLE);
  assert.equal(hubThemeOf("s-night-test").name, "Night Test"); assert.equal(hubThemeOf("s-night-test").look!.bg, "#140f24");
  setServerThemes([{ ...SAMPLE[0], hidden: true }]);
  assert.equal(serverThemes().length, 0, "hidden ones aren't offered"); assert.equal(hubThemeOf("s-night-test").name, "Night Test", "but whoever has it keeps it");
  setServerThemes([]);
});

test("server: everyone reads the themes, only the admin saves them, and Claude's themes can be changed or removed", async () => {
  const settings = new Map<string, string>();
  const routes: Record<string, any[]> = {};
  const app: any = { get: (p: string, ...h: any[]) => (routes[`GET ${p}`] = h), put: (p: string, ...h: any[]) => (routes[`PUT ${p}`] = h), post: () => {}, delete: () => {} };
  registerHubTemplateRoutes(app, (_q: any, _s: any, n: any) => n(), { getSetting: async (k) => settings.get(k) ?? "", upsertSetting: async (k, v) => { settings.set(k, v); }, isAdmin: (u) => u?.admin === true });
  const call = async (key: string, req: any) => { let out: any, code = 200; const res = { set() {}, status(c: number) { code = c; return res; }, json(b: any) { out = b; return res; } }; await routes[key].at(-1)(req, res); return { code, out }; };
  const ids = async () => (await call("GET /api/themes", {})).out.themes.map((t: any) => t.id);
  assert.deepEqual(await ids(), THEMES_BY_ARISE.map((t) => t.id));
  assert.equal((await call("PUT /api/themes", { user: { admin: false }, body: { themes: [] } })).code, 403);
  const mine = { name: "Sunset", colors: { bg: "#fff4e6", accent: "#ea580c" } };
  const saved = await call("PUT /api/themes", { user: { admin: true }, body: { themes: [...SAMPLE, mine] } });
  assert.equal(saved.code, 200); assert.ok(saved.out.themes.some((t: any) => t.id === "s-sunset"));
  await call("PUT /api/themes", { user: { admin: true }, body: { themes: [SAMPLE[1], mine] } });
  assert.deepEqual(await ids(), ["s-sea-test", "s-sunset"]);
  // Changing one keeps the admin's version.
  await call("PUT /api/themes", { user: { admin: true }, body: { themes: [{ ...SAMPLE[1], name: "Sea Glass" }, mine] } });
  assert.equal((await call("GET /api/themes", {})).out.themes[0].name, "Sea Glass");
  // The five taken away stay away, even a copy the admin had saved (Jan 1, 2027).
  await call("PUT /api/themes", { user: { admin: true }, body: { themes: [{ id: "s-midnight-gold", name: "Midnight Gold", colors: { bg: "#140f24" } }, mine] } });
  assert.deepEqual(await ids(), ["s-sunset"]);
  setServerThemes([]);
});

test("every hub draws server themes, Customize offers them, and the admin has the theme maker", () => {
  assert.match(read("client/src/components/HubLook.tsx"), /useServerThemes\(\);\n  const base = hubThemeOf\(themeId\)\.look/);
  const pick = read("client/src/components/HubCustomizeExtras.tsx");
  assert.match(pick, /serverThemes\(\)\.map\(\(t\) =>/); assert.match(pick, /\{user\?\.isAdmin && <button type="button" onClick=\{\(\) => setMaking\(true\)\}/); assert.match(pick, /data-testid="theme-maker-open"/);
  const maker = read("client/src/components/ThemeMaker.tsx");
  assert.match(maker, /apiRequest\("PUT", "\/api\/themes"/); assert.match(maker, /setThemeList\(b\.themes\)/);
  const lib = read("client/src/lib/serverThemes.ts");
  assert.match(lib, /localStorage\.getItem\(KEY\)/, "kept on the device for offline"); assert.match(lib, /\/api\/themes/);
  assert.match(read("CLAUDE.md"), /Themes are data too/);
});

// The owner (Dec 29, 2026): "okay do it then" - more Home layouts, for any theme, so server themes have more to pick from.
test("nine Home layouts, every one drawn on Home and offered in the theme maker", () => {
  assert.equal(HOME_LAYOUTS.length, 9);
  const home = read("client/src/components/teacher-hub/HubHomeEdit.tsx");
  for (const { id } of HOME_LAYOUTS) {
    assert.match(home, new RegExp(`\\n  ${id}: `), `${id} has its grid`);
    if (!["cards", "tiles", "terminal"].includes(id)) assert.match(home, new RegExp(`data-home-look="${id}"`), `${id} has its own tile`);
  }
  assert.equal(cleanServerTheme({ name: "Box", homeLayout: "bento" })!.homeLayout, "bento");
  assert.equal(cleanServerTheme({ name: "Box", homeLayout: "spiral" })!.homeLayout, "cards");
  assert.match(read("client/src/components/ThemeMaker.tsx"), /HOME_LAYOUTS\.map\(\(l\) => <option/);
  for (const l of ["magazine", "bento", "list"]) assert.ok(HOME_LAYOUTS.some((x) => x.id === l), `${l} can still be picked for a theme`);
});

test("Midnight Gold, Ocean Mist, Paper Magazine, Candy Bento and Graphite List are gone (the owner, Jan 1, 2027)", () => {
  assert.equal(THEMES_BY_ARISE.length, 0);
  assert.deepEqual([...RETIRED_BY_ARISE], ["s-midnight-gold", "s-ocean-mist", "s-paper-magazine", "s-candy-bento", "s-graphite-list"]);
  setServerThemes([]);
  assert.equal(hubThemeOf("s-midnight-gold").id, "classic", "a hub still on one shows the standard look");
});
