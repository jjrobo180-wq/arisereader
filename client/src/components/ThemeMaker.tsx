// The admin's theme maker (the owner, Dec 29, 2026: "update and create new themes for arisetodo without users having
// to do an update"): make a theme from colors, a font, corners and shadows (and, if wanted, one of the built-in looks'
// designs), see it right away, and save it for every hub and phone. Themes are data (shared/serverThemes.ts), so no
// app update is needed. Opened from Customize › Theme, only for the admin.
import { useMemo, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Plus, Trash2, X } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { setThemeList, useServerThemes } from "@/lib/serverThemes";
import { NOTES_THEMES } from "@shared/notesThemes";
import { COLOR_KEYS, DARK, LIGHT, THEME_FONTS, blankTheme, cleanServerTheme, lookOf, type ServerTheme, type ThemeColors, type ThemeFont } from "@shared/serverThemes";

const COLOR_LABEL: Record<keyof ThemeColors, string> = { bg: "Background", card: "Cards and menu", line: "Lines", ink: "Text", muted: "Soft text", accent: "Accent", onAccent: "Text on accent" };
const FONT_LABEL: Record<ThemeFont, string> = { system: "Standard", rounded: "Rounded", serif: "Serif", mono: "Typewriter" };

export default function ThemeMaker({ onClose, onUse }: { onClose: () => void; onUse: (id: string) => void }) {
  const { themes } = useServerThemes();
  const [draft, setDraft] = useState<ServerTheme | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const save = async (next: ServerTheme[], said: string) => {
    setBusy(true); setNote("");
    try {
      const r = await apiRequest("PUT", "/api/themes", { themes: next });
      const b = await r.json();
      setThemeList(b.themes); setNote(said); return true;
    } catch (e: any) { setNote(e?.message || "That didn't save. Try again."); return false; }
    finally { setBusy(false); }
  };

  return <div className="fixed inset-0 z-[80] kb-sheet flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label="Themes for everyone" data-testid="theme-maker">
    <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-slate-900 shadow-2xl sm:rounded-3xl">
      <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
        {draft && <button type="button" onClick={() => setDraft(null)} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" aria-label="Back"><ArrowLeft className="h-5 w-5" /></button>}
        <h2 className="flex-1 text-lg font-black">{draft ? (draft.id && themes.some((t) => t.id === draft.id) ? `Change ${draft.name}` : "New theme") : "Themes for everyone"}</h2>
        <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" aria-label="Close"><X className="h-5 w-5" /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {note && <p className="mb-3 rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold" role="status">{note}</p>}
        {!draft ? <div className="space-y-3">
          <p className="text-sm text-slate-500">Themes you make here show up in every hub's Customize › Theme, on every phone, with no app update.</p>
          <button type="button" onClick={() => setDraft(blankTheme())} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white" data-testid="theme-maker-new"><Plus className="h-4 w-4" />New theme</button>
          {themes.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">No themes from the server yet.</p>}
          {themes.map((t) => <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-slate-200 p-3">
            <Swatch t={t} />
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setDraft({ ...t })}>
              <p className="truncate font-bold">{t.name}{t.hidden ? " · hidden" : ""}</p><p className="truncate text-xs text-slate-500">{t.tagline}</p>
            </button>
            <button type="button" disabled={busy} title={t.hidden ? "Offer it again" : "Stop offering it (whoever has it keeps it)"} aria-label={t.hidden ? `Show ${t.name}` : `Hide ${t.name}`} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100"
              onClick={() => void save(themes.map((x) => (x.id === t.id ? { ...x, hidden: !x.hidden } : x)), t.hidden ? `${t.name} is offered again.` : `${t.name} is hidden. Whoever has it keeps it.`)}>{t.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
            <button type="button" disabled={busy} aria-label={`Delete ${t.name}`} className="grid h-10 w-10 place-items-center rounded-xl text-red-600 hover:bg-red-50"
              onClick={() => { if (window.confirm(`Delete ${t.name}? Hubs using it go back to the standard look.`)) void save(themes.filter((x) => x.id !== t.id), `${t.name} is deleted.`); }}><Trash2 className="h-4 w-4" /></button>
          </div>)}
        </div> : <Editor draft={draft} setDraft={setDraft} busy={busy} onSave={async () => {
          const clean = cleanServerTheme(draft);
          if (!clean) { setNote("Give it a name first."); return; }
          const exists = themes.some((t) => t.id === clean.id);
          if (!draft.id && (exists || themes.some((t) => t.name.toLowerCase() === clean.name.toLowerCase()))) { setNote("There's already a theme with that name. Pick another, or change that one."); return; }
          const ok = await save(exists ? themes.map((t) => (t.id === clean.id ? clean : t)) : [...themes, clean], exists ? `${clean.name} is updated for everyone.` : `${clean.name} is live for everyone.`);
          if (ok) { setDraft(null); onUse(clean.id); }
        }} />}
      </div>
    </div>
  </div>;
}

function Swatch({ t }: { t: ServerTheme }) {
  return <span className="flex h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-black/10" aria-hidden>
    {[t.colors.bg, t.colors.card, t.colors.accent].map((c, i) => <span key={i} className="h-full flex-1" style={{ background: c }} />)}
  </span>;
}

function Editor({ draft, setDraft, busy, onSave }: { draft: ServerTheme; setDraft: (t: ServerTheme) => void; busy: boolean; onSave: () => void }) {
  const set = (patch: Partial<ServerTheme>) => setDraft({ ...draft, ...patch });
  const setColor = (k: keyof ThemeColors, v: string) => set({ colors: { ...draft.colors, [k]: v } });
  const look = useMemo(() => lookOf({ ...draft, id: draft.id || "s-preview" }), [draft]);
  return <div className="space-y-4">
    <Preview look={look} />
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-bold">Name<input className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" maxLength={30} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Midnight Gold" data-testid="theme-maker-name" /></label>
      <label className="block text-sm font-bold">One line about it<input className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-3 font-normal" maxLength={80} value={draft.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="Deep purple with gold." /></label>
    </div>
    <div className="flex gap-2" role="radiogroup" aria-label="Light or dark">
      {[false, true].map((d) => <button key={String(d)} type="button" role="radio" aria-checked={draft.dark === d} onClick={() => set({ dark: d, colors: d === draft.dark ? draft.colors : { ...(d ? DARK : LIGHT), accent: draft.colors.accent } })}
        className={`min-h-11 flex-1 rounded-xl border text-sm font-bold ${draft.dark === d ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300"}`}>{d ? "Dark" : "Light"}</button>)}
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {COLOR_KEYS.map((k) => <label key={k} className="flex items-center gap-2 rounded-xl border border-slate-200 p-2 text-xs font-bold">
        <input type="color" value={draft.colors[k]} onChange={(e) => setColor(k, e.target.value)} className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" aria-label={COLOR_LABEL[k]} data-testid={`theme-maker-${k}`} />
        <span>{COLOR_LABEL[k]}</span></label>)}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-bold">Font<select className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" value={draft.font} onChange={(e) => set({ font: e.target.value as ThemeFont, heading: e.target.value as ThemeFont })}>
        {(Object.keys(THEME_FONTS) as ThemeFont[]).map((f) => <option key={f} value={f}>{FONT_LABEL[f]}</option>)}</select></label>
      <label className="block text-sm font-bold">Headings<select className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" value={draft.heading} onChange={(e) => set({ heading: e.target.value as ThemeFont })}>
        {(Object.keys(THEME_FONTS) as ThemeFont[]).map((f) => <option key={f} value={f}>{FONT_LABEL[f]}</option>)}</select></label>
      <label className="block text-sm font-bold">Corners: {draft.radius === 0 ? "square" : `${draft.radius}px`}<input type="range" min={0} max={28} value={draft.radius} onChange={(e) => set({ radius: Number(e.target.value) })} className="mt-2 w-full" /></label>
      <label className="flex items-center gap-2 pt-6 text-sm font-bold"><input type="checkbox" checked={draft.hardShadow} onChange={(e) => set({ hardShadow: e.target.checked })} className="h-5 w-5" />Bold block shadows</label>
      <label className="block text-sm font-bold">Home layout<select className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" value={draft.homeLayout} onChange={(e) => set({ homeLayout: e.target.value as ServerTheme["homeLayout"] })}>
        <option value="cards">Cards</option><option value="tiles">Tiles</option><option value="terminal">Stacked panels</option></select></label>
      <label className="block text-sm font-bold">Designs from<select className="mt-1 h-11 w-full rounded-xl border border-slate-300 px-2 font-normal" value={draft.base ?? ""} onChange={(e) => set({ base: (e.target.value || undefined) as ServerTheme["base"] })}>
        <option value="">None (just these colors)</option>{NOTES_THEMES.filter((t) => t.id !== "classic").map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
    </div>
    <button type="button" disabled={busy || !draft.name.trim()} onClick={onSave} className="min-h-12 w-full rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50" data-testid="theme-maker-save">{busy ? "Saving…" : "Save for everyone"}</button>
    <p className="text-xs text-slate-500">Saving puts it in every hub's Customize › Theme right away, and switches your hub to it.</p>
  </div>;
}

function Preview({ look: c }: { look: ReturnType<typeof lookOf> }) {
  const r = c.radius, shadow = c.hardShadow ? `3px 3px 0 ${c.ink}` : "0 2px 10px rgba(0,0,0,.08)";
  return <div className="overflow-hidden rounded-2xl border border-slate-200" style={{ background: c.bg, color: c.ink, fontFamily: c.font }} data-testid="theme-maker-preview">
    <div className="flex items-center justify-between px-4 py-3" style={{ background: c.card, borderBottom: `1px solid ${c.line}` }}>
      <span className="text-base font-black" style={{ fontFamily: c.display }}>Good morning</span>
      <span className="rounded-full px-3 py-1 text-xs font-bold" style={{ background: c.accent, color: c.onAccent }}>New</span>
    </div>
    <div className="grid grid-cols-2 gap-3 p-4">
      {["Today", "Calendar"].map((t, i) => <div key={t} className="p-3" style={{ background: c.card, border: `1px solid ${c.line}`, borderRadius: r, boxShadow: shadow }}>
        <p className="text-sm font-bold" style={{ fontFamily: c.display }}>{t}</p>
        <p className="text-xs" style={{ color: c.muted }}>{i ? "2 events" : "3 to-dos"}</p>
        <div className="mt-2 h-1.5 rounded-full" style={{ background: c.accentSoft }}><div className="h-full w-2/3 rounded-full" style={{ background: c.accent }} /></div>
      </div>)}
    </div>
  </div>;
}
