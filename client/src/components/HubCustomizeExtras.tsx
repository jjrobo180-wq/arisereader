// Customize, for both hubs: where the menu sits on a computer, menu folders (group sections into a
// folder that opens with a tap, like folders of apps on a phone), and the hub's visual theme. Used
// in WorkHub's and LifeHub's Customize.
import { Fragment, useRef, useState } from "react";
import { Check, Folder, FolderPlus, Trash2 } from "lucide-react";
import { DEFAULT_MENU_SORT, DESK_SIDES, FOLDER_LIMIT, LILAC_DEFAULT, LILAC_SWATCHES, MENU_LOOKS, MENU_SORTS, SHOWN_THEMES, SIDE_MARKS, lilacPalette, quietMenu, setLilacBg, setMenuLook, setSideMark, setTheme, type AnyLayout, type MenuFolder } from "@shared/hubLayout";
import { HUB_THEMES, hubThemeOf, serverThemes, type HubThemeId } from "@shared/appThemes";
import { useServerThemes } from "@/lib/serverThemes";
import { useAuth } from "@/context/AuthContext";
import ThemeMaker from "@/components/ThemeMaker";
import LookPicker from "@/components/looks/LookPicker";
import type { PreviewColors } from "@/components/looks/HubLookPreview";
import FeedThemePreview from "@/components/looks/FeedThemePreview";
import { hubNightOn } from "@/lib/hubNight";
import { THEME_SHOTS, themeShot } from "@shared/themeShots";

/** Tile and Old Computer are not looks: their preview is drawn from the colors they set on the hub, their day ones
 *  (they follow the app's day/night switch since Jan 1, 2027; `vars` is the day, `nightVars` the night). */
function plainColors(t: (typeof HUB_THEMES)[number]): PreviewColors {
  const v = t.vars, mono = t.font === "mono" ? 'ui-monospace, "SF Mono", Menlo, monospace' : '-apple-system, "Segoe UI", system-ui, sans-serif';
  return { bg: v["--hub-bg"] ?? "#f6f7fc", card: v["--hub-surface"] ?? "#ffffff", line: v["--hub-border"] ?? "#e2e8f0", ink: v["--hub-text"] ?? "#0f172a", muted: v["--hub-text-soft"] ?? "#475569",
    accent: v["--hub-accent"] ?? "#7566e8", onAccent: v["--hub-accent-foreground"] ?? "#ffffff", font: mono, display: mono, radius: t.radius === "sharp" ? 0 : t.radius === "round" ? 22 : 14,
    hardShadow: t.shadow === "hard", dark: false };
}

export function ThemePicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  return <section>
    <h3 className="text-sm font-black text-slate-900">Theme</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">A different look for your whole hub. Extreme customization is the whole point — try a few.</p>
    <p className="mb-3 text-sm font-bold" style={{ color: "#7c5cff" }} data-testid="hub-theme-now">Using now: {quietMenu(layout) ? MENU_LOOKS.find((m) => m.id === (layout.menuLook ?? "quiet"))?.label : hubThemeOf(layout.theme || "classic").name}</p>
    {/* One list, one pick (the owner, Dec 3, 2026): the menu styles, then the older themes, all as the same cards. */}
    <MenuLookPicker layout={layout} setLayout={setLayout} dark={dark} />
  </section>;
}

export function DeskSidePicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  return <section>
    <h3 className="text-sm font-black text-slate-900">Menu on a computer</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">Where the menu sits on a bigger screen.</p>
    <div role="radiogroup" aria-label="Menu on a computer" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {DESK_SIDES.map((o) => { const on = layout.deskSide === o.id; return <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setLayout({ ...layout, deskSide: o.id })} data-testid={`desk-side-${o.id}`}
        className={`flex min-h-12 items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm ${on ? "bg-slate-50" : "border-slate-200 bg-white"}`} style={on ? { borderColor: dark } : undefined}>
        <DeskIcon side={o.id} on={on} dark={dark} />
        <span><span className="block font-bold text-slate-900">{o.label}</span><span className="block text-xs text-slate-500">{o.detail}</span></span>
      </button>; })}
    </div>
  </section>;
}

/** The menu style: Quiet (design #19, everyone's default), its variations, or Classic (the menu before it). Listed
 *  first under Theme in Customize › Look (the owner, Dec 3, 2026). Every hub, and kept in step across hubs. */
/** The menu's plugins A–Z (or your order), most recent first, or most used first (the owner, Dec 4, 2026). */
export function MenuSortPicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  const now = layout.menuSort ?? DEFAULT_MENU_SORT;
  return <section>
    <h3 className="text-sm font-black text-slate-900">Order of plugins in the menu</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">On a computer and a phone. What you open is counted on each device.</p>
    <div role="radiogroup" aria-label="Order of plugins in the menu" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {MENU_SORTS.map((o) => { const on = now === o.id; return <button key={o.id} type="button" role="radio" aria-checked={on} data-testid={`menu-sort-${o.id}`}
        onClick={() => setLayout({ ...layout, menuSort: o.id })}
        className={`min-h-12 rounded-xl border px-3 py-2 text-left text-sm ${on ? "bg-slate-50" : "border-slate-200 bg-white"}`} style={on ? { borderColor: dark } : undefined}>
        <span className="block font-bold text-slate-900">{o.label}</span><span className="block text-xs text-slate-500">{o.detail}</span>
      </button>; })}
    </div>
  </section>;
}

export function MenuLookPicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  const now = quietMenu(layout) ? layout.menuLook ?? "quiet" : "classic";
  const sidePicked = useRef(false);
  // Themes made on the server (shared/serverThemes.ts): new ones show up here with no app update.
  useServerThemes();
  const { user } = useAuth() as { user?: { isAdmin?: boolean } | null };
  const [making, setMaking] = useState(false);
  return <div data-testid="menu-look-picker">
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {MENU_LOOKS.filter((o) => o.id !== "classic").map((o) => { const on = now === o.id; return <Fragment key={o.id}><button type="button" role="radio" aria-checked={on} onClick={() => { if (o.id === "side") sidePicked.current = true; setLayout(setMenuLook(layout, o.id)); }} data-testid={`menu-look-${o.id}`} title={o.detail}
        className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left ${on ? "ring-2" : "border-slate-200 bg-white hover:bg-slate-50"}`} style={on ? { borderColor: dark, ["--tw-ring-color" as any]: dark } : undefined}>
        {THEME_SHOTS.includes(o.id) ? <ThemeShot id={o.id} /> : <MenuLookPreview id={o.id} lilac={layout.lilacBg} />}
        <span className="flex items-center gap-1 px-0.5 text-[13px] font-bold text-slate-900">{o.label}{on && <Check className="h-3.5 w-3.5" style={{ color: dark }} />}</span>
        {o.id === "quiet" && <span className="-mt-1 px-0.5 text-[11px] text-slate-500">Default</span>}
      </button>
        {/* Side hubs asks right away how each hub shows: a letter in a square or a circle, or its name (Dec 5, 2026). */}
        {o.id === "side" && on && <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:col-span-4" data-testid="side-mark-picker" ref={(el) => { if (el && sidePicked.current) { sidePicked.current = false; el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }}>
          <p className="mb-1.5 text-xs font-bold text-slate-500">Show each hub down the side as</p>
          <div role="radiogroup" aria-label="Show each hub down the side as" className="flex gap-2">
            {SIDE_MARKS.map((m) => { const pick = (layout.sideMark ?? "circle") === m.id; return <button key={m.id} type="button" role="radio" aria-checked={pick} onClick={() => setLayout(setSideMark(layout, m.id))}
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-bold ${pick ? "ring-2" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`}
              style={pick ? { borderColor: dark, color: dark, ["--tw-ring-color" as any]: dark } : undefined} data-testid={`side-mark-${m.id}`}>
              {m.label}</button>; })}
          </div>
        </div>}
        {/* Lilac's background colour (the owner, Dec 13, 2026): lilac, a few soft colours, or any colour. Any pick is
            softened by day and deepened at night (shared/hubLayout.ts lilacPalette), so it always reads well. */}
        {o.id === "lilac" && on && <LilacBgPicker value={layout.lilacBg ?? LILAC_DEFAULT} dark={dark} onPick={(hex) => setLayout(setLilacBg(layout, hex))} />}</Fragment>; })}
      {OLDER_THEMES.map((o) => { const t = HUB_THEMES.find((x) => x.id === o.id); if (!t) return null; const on = now === "classic" && (layout.theme || "classic") === o.id;
        return <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setLayout(setTheme(layout, o.id as HubThemeId))} data-testid={`hub-theme-${o.id}`} title={t.tagline}
        className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left ${on ? "ring-2" : "border-slate-200 bg-white hover:bg-slate-50"}`} style={on ? { borderColor: dark, ["--tw-ring-color" as any]: dark } : undefined}>
        {THEME_SHOTS.includes(o.id) ? <ThemeShot id={o.id} /> : <ThemePreview colors={themeColors(t)} />}
        <span className="flex items-center gap-1 px-0.5 text-[13px] font-bold text-slate-900">{o.label}{on && <Check className="h-3.5 w-3.5" style={{ color: dark }} />}</span>
      </button>; })}
      {serverThemes().map((t) => { const on = now === "classic" && layout.theme === t.id;
        return <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => setLayout(setTheme(layout, t.id))} data-testid={`hub-theme-${t.id}`} title={t.tagline}
        className={`flex flex-col gap-1.5 rounded-xl border p-2 text-left ${on ? "ring-2" : "border-slate-200 bg-white hover:bg-slate-50"}`} style={on ? { borderColor: dark, ["--tw-ring-color" as any]: dark } : undefined}>
        <ThemePreview colors={themeColors(t)} />
        <span className="flex items-center gap-1 px-0.5 text-[13px] font-bold text-slate-900">{t.name}{on && <Check className="h-3.5 w-3.5" style={{ color: dark }} />}</span>
      </button>; })}
    </div>
    {/* The admin makes and changes themes for everyone, with no app update (the owner, Dec 29, 2026). */}
    {user?.isAdmin && <button type="button" onClick={() => setMaking(true)} className="mt-3 min-h-11 w-full rounded-xl border border-dashed border-slate-300 bg-white px-3 text-sm font-bold text-slate-700 hover:bg-slate-50" data-testid="theme-maker-open">Make or change themes (for everyone)</button>}
    {making && <ThemeMaker onClose={() => setMaking(false)} onUse={(id) => setLayout(setTheme(layout, id as HubThemeId))} />}
  </div>;
}

function LilacBgPicker({ value, dark, onPick }: { value: string; dark: string; onPick: (hex: string) => void }) {
  const swatch = LILAC_SWATCHES.some((w) => w.hex === value);
  return <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:col-span-4" data-testid="lilac-bg-picker">
    <p className="mb-1.5 text-xs font-bold text-slate-500">Background colour</p>
    <div role="radiogroup" aria-label="Lilac background colour" className="flex flex-wrap items-center gap-2">
      {LILAC_SWATCHES.map((w) => { const pick = value === w.hex; return <button key={w.id} type="button" role="radio" aria-checked={pick} aria-label={w.label} title={w.label} onClick={() => onPick(w.hex)}
        className={`grid h-9 w-9 place-items-center rounded-full border border-black/10 ${pick ? "ring-2 ring-offset-2" : ""}`} style={{ background: w.hex, ["--tw-ring-color" as any]: dark }} data-testid={`lilac-bg-${w.id}`}>
        {pick && <Check className="h-4 w-4" style={{ color: lilacPalette(w.hex).ink }} />}</button>; })}
      <label className={`relative grid h-9 min-w-9 cursor-pointer place-items-center rounded-full border border-dashed border-slate-300 px-2.5 text-[12px] font-bold text-slate-600 ${!swatch ? "ring-2 ring-offset-2" : ""}`} style={{ background: swatch ? "#ffffff" : lilacPalette(value).bg, ["--tw-ring-color" as any]: dark }} title="Any colour">
        Any colour
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" aria-label="Pick any background colour" data-testid="lilac-bg-any" />
      </label>
    </div>
    <p className="mt-1.5 text-[11px] text-slate-500">Arise Email and Messages stay plain gray while you're in them.</p>
  </div>;
}

/** The older themes still offered (shared/hubLayout.ts SHOWN_THEMES), with the names the theme list has always shown. */
const OLDER_THEMES: { id: string; label: string }[] = [
  { id: "classic", label: "Original" }, { id: "desktop", label: "Desktop" }, { id: "tile", label: "Tile" },
];
type ThemeColors = { bg: string; card: string; ink: string; accent: string; line: string };
const themeColors = (t: (typeof HUB_THEMES)[number]): ThemeColors => t.look
  ? { bg: t.look.bg, card: t.look.card, ink: t.look.ink, accent: t.look.accent, line: t.look.line }
  : (() => { const c = plainColors(t); return { bg: c.bg, card: c.card, ink: c.ink, accent: c.accent, line: c.line }; })();
/** The theme as it really looks (the owner, Jan 1, 2027: "the themes should show EXACTLY how it would look on mobile in
 *  the app and how it looks on desktop when on a computer. I don't want an ai generated preview"): a screenshot of the
 *  real app in that theme (shared/themeShots.ts), a phone's on a phone and a computer's on a computer, by day or night
 *  as the app is now. Themes made on the server have no screenshot yet, so they keep their drawn preview. */
function ThemeShot({ id }: { id: string }) {
  const night = hubNightOn();
  return <picture className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
    <source media="(min-width: 1024px)" srcSet={themeShot(id, "desk", night)} width={1200} height={750} />
    <img src={themeShot(id, "phone", night)} width={780} height={1688} alt="" loading="lazy" decoding="async" className="block h-auto w-full" data-testid={`theme-shot-${id}`} />
  </picture>;
}

/** The same small picture as the menu styles' (MenuLookPreview), in a theme's own colors: its top bar, menu and page. */
function ThemePreview({ colors: c }: { colors: ThemeColors }) {
  return <svg viewBox="0 0 64 40" className="h-auto w-full rounded-lg border border-slate-200" aria-hidden>
    <rect width="64" height="40" fill={c.bg} />
    <rect x="0" y="0" width="64" height="5" fill={c.card} /><rect x="3" y="1.5" width="8" height="2" rx="1" fill={c.ink} />
    <rect x="0" y="5" width="18" height="35" fill={c.card} />
    {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={3} y={9 + i * 4.5} width={3} height={3} rx={0.8} fill={i === 0 ? c.ink : c.accent} />)}
    {[0, 1, 2, 3, 4, 5].map((i) => <rect key={`l${i}`} x={7.5} y={9.6 + i * 4.5} width={8} height={1.8} rx={0.9} fill={c.line} />)}
    <rect x={24} y={9} width={14} height={3} rx={1} fill={c.ink} />
    <rect x={24} y={15} width={34} height={9} rx={1.5} fill="#33402f" />
    <rect x={24} y={26} width={16} height={6} rx={1.5} fill={c.card} stroke={c.line} strokeWidth={0.5} /><rect x={42} y={26} width={16} height={6} rx={1.5} fill={c.card} stroke={c.line} strokeWidth={0.5} />
  </svg>;
}

/** A small picture of each menu style: its side menu, rows and page. */
function MenuLookPreview({ id, lilac }: { id: string; lilac?: string }) {
  const lp = lilacPalette(lilac);
  const p: Record<string, { bg: string; side: string; row: string; on: string; page?: string; right?: boolean; rail?: boolean; top?: boolean; lights?: boolean; big?: boolean }> = {
    quiet: { bg: "#ffffff", side: "#f7f7f5", row: "#d6d5d1", on: "#e6e6e3" },
    finder: { bg: "#ffffff", side: "#e8e8ec", row: "#c8c8ce", on: "#0a84ff", lights: true },
    ipad: { bg: "#ffffff", side: "#f2f2f7", row: "#d1d1d6", on: "#ffffff", big: true },
    lilac: { bg: lp.bg, side: lp.bg, row: lp.hover, on: "#ffffff", page: "#ffffff" },
    right: { bg: "#ffffff", side: "#f7f7f5", row: "#d6d5d1", on: "#e6e6e3", right: true },
    rail: { bg: "#ffffff", side: "#f7f7f5", row: "#d6d5d1", on: "#e6e6e3", rail: true },
    side: { bg: "#ffffff", side: "#ecebe9", row: "#d6d5d1", on: "#e6e6e3", rail: true },
    list: { bg: "#ffffff", side: "#f7f7f5", row: "#d6d5d1", on: "#e6e6e3" },
    spotlight: { bg: "#f2f2f7", side: "#18181b", row: "#3a3a3f", on: "#ffffff", page: "#ffffff" },
    simple: { bg: "#ffffff", side: "#ffffff", row: "#e6e6e6", on: "#111111" },
    launcher: { bg: "#1b1f3b", side: "#2a2f5a", row: "#7c4dff", on: "#f06595", page: "#262b52" },
    marquee: { bg: "#0b0b0d", side: "#0b0b0d", row: "#232328", on: "#ffffff", page: "#16161a" },
    classic: { bg: "#f1f5f9", side: "#ffffff", row: "#a5b4fc", on: "#17162a", top: true },
  };
  const c = p[id] ?? p.quiet;
  const sx = c.right ? 46 : c.rail ? 7 : 0, sw = 18;
  const rows = [0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={sx + 3} y={(c.big ? 11 : c.lights ? 8 : 6) + i * (id === "list" ? 3.6 : 4) + (i > 2 && id !== "list" ? 2 : 0)} width={sw - 6} height={2.2} rx={1} fill={i === 0 ? c.on : c.row} />);
  return <svg viewBox="0 0 64 40" className="h-auto w-full rounded-lg border border-slate-200" aria-hidden>
    <rect width="64" height="40" fill={c.bg} />
    {c.top && <rect x="0" y="0" width="64" height="5" fill="#ffffff" />}
    {c.rail && <rect x="0" y="0" width="7" height="40" fill="#e3e3e0" />}
    <rect x={sx} y={c.top ? 5 : 0} width={sw} height={c.top ? 35 : 40} fill={c.side} />
    {c.lights && <><circle cx={4} cy={3.5} r={1.1} fill="#ff5f57" /><circle cx={7.5} cy={3.5} r={1.1} fill="#febc2e" /><circle cx={11} cy={3.5} r={1.1} fill="#28c840" /></>}
    {c.big && <rect x={sx + 3} y={4} width={12} height={3.5} rx={1} fill="#1c1c1e" />}
    {rows}
    {c.page ? <rect x={21} y={3} width={40} height={34} rx={3} fill={c.page} /> : null}
    <rect x={c.right ? 6 : 24} y={c.page ? 8 : 7} width={14} height={3} rx={1} fill="#37352f" />
    <rect x={c.right ? 6 : 24} y={c.page ? 14 : 13} width={30} height={9} rx={1.5} fill="#33402f" />
    <rect x={c.right ? 6 : 24} y={c.page ? 25 : 24} width={14} height={6} rx={1.5} fill="#e9e9e7" /><rect x={c.right ? 22 : 40} y={c.page ? 25 : 24} width={14} height={6} rx={1.5} fill="#e9e9e7" />
  </svg>;
}

/** A tiny picture of each menu position. */
function DeskIcon({ side, on, dark }: { side: string; on: boolean; dark: string }) {
  const c = on ? dark : "#94a3b8";
  return <svg viewBox="0 0 32 22" className="mt-0.5 h-6 w-9 shrink-0" aria-hidden>
    <rect x="0.5" y="0.5" width="31" height="21" rx="3" fill="white" stroke={c} />
    {side === "left" && <rect x="2" y="2" width="8" height="18" rx="1.5" fill={c} />}
    {side === "right" && <rect x="22" y="2" width="8" height="18" rx="1.5" fill={c} />}
    {side === "compact" && <rect x="2" y="2" width="3.5" height="18" rx="1" fill={c} />}
    {side === "top" && <rect x="2" y="2" width="28" height="4" rx="1" fill={c} />}
    {side === "drawer" && <circle cx="16" cy="17" r="3" fill={c} />}
  </svg>;
}

export function FolderEditor<L extends AnyLayout>({ layout, setLayout, items, makeId }: { layout: L; setLayout: (l: L) => void; items: { id: string; label: string }[]; makeId: () => string }) {
  const [name, setName] = useState("");
  const folders = layout.folders;
  const save = (next: MenuFolder[]) => setLayout({ ...layout, folders: next });
  const inFolder = (id: string) => folders.find((f) => f.items.includes(id));
  const add = () => { const n = name.trim().slice(0, 30); if (!n || folders.length >= FOLDER_LIMIT) return; save([...folders, { id: makeId(), name: n, items: [] }]); setName(""); };
  const toggle = (folder: MenuFolder, id: string, on: boolean) => save(folders.map((f) => f.id === folder.id
    ? { ...f, items: on ? [...f.items, id] : f.items.filter((x) => x !== id) }
    : { ...f, items: on ? f.items.filter((x) => x !== id) : f.items }));
  return <section>
    <h3 className="text-sm font-black text-slate-900">Folders</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">Put sections together in a folder to keep the menu short. Tap a folder in the menu to open it.</p>
    <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="New folder name (e.g. Planning)" aria-label="New folder name" className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-slate-400" />
      <button type="submit" disabled={!name.trim() || folders.length >= FOLDER_LIMIT} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-40"><FolderPlus className="h-4 w-4" />Add</button>
    </form>
    <div className="mt-3 space-y-3">{folders.map((f) => <div key={f.id} className="rounded-2xl border border-slate-200 p-3" data-testid={`folder-${f.id}`}>
      <div className="flex items-center gap-2">
        <Folder className="h-4 w-4 text-slate-500" />
        <input value={f.name} maxLength={30} onChange={(e) => save(folders.map((x) => (x.id === f.id ? { ...x, name: e.target.value } : x)))} aria-label="Folder name" className="min-h-10 min-w-0 flex-1 rounded-lg border border-transparent px-2 text-sm font-bold hover:border-slate-200 focus:border-slate-300 focus:outline-none" />
        <span className="text-xs text-slate-500">{f.items.length}</span>
        <button type="button" onClick={() => save(folders.filter((x) => x.id !== f.id))} aria-label={`Delete folder ${f.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">{items.map((it) => { const where = inFolder(it.id), on = where?.id === f.id;
        return <button key={it.id} type="button" aria-pressed={on} onClick={() => toggle(f, it.id, !on)} title={where && !on ? `In ${where.name}` : undefined}
          className={`min-h-9 rounded-full px-3 text-xs font-semibold ${on ? "bg-slate-900 text-white" : where ? "border border-dashed border-slate-300 text-slate-400" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{it.label}</button>; })}</div>
    </div>)}</div>
  </section>;
}
