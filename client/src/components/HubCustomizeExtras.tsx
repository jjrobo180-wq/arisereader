// Customize, for both hubs: where the menu sits on a computer, menu folders (group sections into a
// folder that opens with a tap, like folders of apps on a phone), and the hub's visual theme. Used
// in WorkHub's and LifeHub's Customize.
import { useState } from "react";
import { Check, Folder, FolderPlus, Trash2 } from "lucide-react";
import { DESK_SIDES, FOLDER_LIMIT, MENU_LOOKS, quietMenu, setTheme, type AnyLayout, type MenuFolder } from "@shared/hubLayout";
import { HUB_THEMES, type HubThemeId } from "@shared/appThemes";
import LookPicker from "@/components/looks/LookPicker";
import type { PreviewColors } from "@/components/looks/HubLookPreview";
import FeedThemePreview from "@/components/looks/FeedThemePreview";

/** Tile and Old Computer are not looks: their preview is drawn from the colors they set on the hub. */
function plainColors(t: (typeof HUB_THEMES)[number]): PreviewColors {
  const v = t.vars, mono = t.font === "mono" ? 'ui-monospace, "SF Mono", Menlo, monospace' : '-apple-system, "Segoe UI", system-ui, sans-serif';
  return { bg: v["--hub-bg"] ?? "#f6f7fc", card: v["--hub-surface"] ?? "#ffffff", line: v["--hub-border"] ?? "#e2e8f0", ink: v["--hub-text"] ?? "#0f172a", muted: v["--hub-text-soft"] ?? "#475569",
    accent: v["--hub-accent"] ?? "#7566e8", onAccent: v["--hub-accent-foreground"] ?? "#ffffff", font: mono, display: mono, radius: t.radius === "sharp" ? 0 : t.radius === "round" ? 22 : 14,
    hardShadow: t.shadow === "hard", dark: true };
}

export function ThemePicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  return <section>
    <h3 className="text-sm font-black text-slate-900">Theme</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">A different look for your whole hub. Extreme customization is the whole point — try a few.</p>
    <p className="mb-3 text-sm font-bold" style={{ color: "#7c5cff" }} data-testid="hub-theme-now">Using now: {(HUB_THEMES.find((t) => t.id === (layout.theme || "classic")) ?? HUB_THEMES[0]).name}</p>
    <LookPicker current={layout.theme || "classic"} onPick={(id) => setLayout(setTheme(layout, id as HubThemeId))} testPrefix="hub-theme" hub plain={HUB_THEMES.filter((t) => !t.look && t.id !== "classic").map((t) => ({ id: t.id, name: t.name, blurb: t.tagline, swatch: t.swatch, colors: plainColors(t), ...(t.id === "feed" ? { preview: (small: boolean) => <FeedThemePreview small={small} /> } : {}) }))} accent="#7c5cff" />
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

/** The menu style: Quiet (design #19, everyone's default), its variations, or Classic (the menu before it). In the Look
 *  tab of Customize, beside Theme (the owner, Dec 3, 2026). Every hub, and kept in step across hubs. */
export function MenuLookPicker<L extends AnyLayout>({ layout, setLayout, dark = "#292446" }: { layout: L; setLayout: (l: L) => void; dark?: string }) {
  const now = quietMenu(layout) ? layout.menuLook ?? "quiet" : "classic";
  return <section className="mb-5" data-testid="menu-look-picker">
    <h3 className="text-sm font-black text-slate-900">Menu style</h3>
    <p className="mb-3 mt-1 text-sm text-slate-500">How the menu looks on a computer, in every hub.</p>
    <div role="radiogroup" aria-label="Menu style" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {MENU_LOOKS.map((o) => { const on = now === o.id; return <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => setLayout({ ...layout, menuLook: o.id })} data-testid={`menu-look-${o.id}`}
        className={`flex min-h-12 items-start gap-3 rounded-xl border px-3 py-2 text-left text-sm ${on ? "bg-slate-50" : "border-slate-200 bg-white"}`} style={on ? { borderColor: dark } : undefined}>
        <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${on ? "text-white" : "border-slate-300"}`} style={on ? { background: dark, borderColor: dark } : undefined}>{on && <Check className="h-3 w-3" />}</span>
        <span><span className="block font-bold text-slate-900">{o.label}{o.id === "quiet" ? " (default)" : ""}</span><span className="block text-xs text-slate-500">{o.detail}</span></span>
      </button>; })}
    </div>
  </section>;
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
