// "Edit the store" (the admin only, Dec 28, 2026): the Plugin Store's top card, its Rows on Home and the pinned
// Plugin Maker plugins, saved on the server for everyone (shared/storeLayout.ts, client/src/lib/storeLayout.ts).
// Phones show the new layout the next time the store opens; no app update.
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Pin, Plus, Search, Trash2, X } from "lucide-react";
import { findInStore, rowStatus, type DiscoverCollection } from "@shared/storeDiscover";
import { layoutCollections, type StoreLayout } from "@shared/storeLayout";
import { saveStoreLayout } from "@/lib/storeLayout";
import { useMadeByPeople } from "./MadeByPeople";

type Item = { id: string; name: string; tagline?: string };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const field = "w-full rounded-xl border border-[var(--s-line)] bg-[var(--s-surface)] px-3 py-2 text-[14px] text-[var(--s-text)] outline-none focus:border-[var(--s-accent)]";
const small = "inline-flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold";
const move = <T,>(xs: T[], i: number, d: -1 | 1) => { const a = [...xs]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; };

/** A search box that finds plugins by name and adds one. */
function PluginFinder({ all, onPick, placeholder }: { all: Item[]; onPick: (p: Item) => void; placeholder: string }) {
  const [q, setQ] = useState("");
  const hits = q.trim() ? all.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];
  return <div className="relative">
    <label className="flex items-center gap-2 rounded-xl border border-[var(--s-line)] bg-[var(--s-surface)] px-3">
      <Search className="h-4 w-4 shrink-0 text-[var(--s-faint)]" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-10 w-full bg-transparent text-[14px] text-[var(--s-text)] outline-none" />
    </label>
    {hits.length > 0 && <ul className="absolute z-10 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[var(--s-line)] bg-[var(--s-surface)] p-1 shadow-lg">
      {hits.map((p) => <li key={p.id}><button type="button" onClick={() => { onPick(p); setQ(""); }} className="flex w-full flex-col rounded-lg px-3 py-2 text-left hover:bg-[var(--s-raised)]">
        <span className="text-[14px] font-semibold text-[var(--s-text)]">{p.name}</span>
        {p.tagline && <span className="truncate text-[12px] text-[var(--s-sub)]">{p.tagline}</span>}
      </button></li>)}
    </ul>}
  </div>;
}

export default function StoreLayoutEditor({ token, all, layout, onClose, onSaved, say }: { token: string; all: Item[]; layout: StoreLayout; onClose: () => void; onSaved?: () => void; say: (s: string) => void }) {
  const made = useMadeByPeople(token);
  const [top, setTop] = useState(layout.top ?? "");
  // The store shows every row that's ready when none is set (shared/storeDiscover.ts storeFront).
  const [rows, setRows] = useState(layout.rows ?? 24);
  const month = new Date().getMonth();
  const [cols, setCols] = useState<DiscoverCollection[]>(() => layoutCollections(layout).map((c) => ({ ...c, ids: [...c.ids] })));
  const [pinned, setPinned] = useState<string[]>(layout.pinned ?? []);
  const [busy, setBusy] = useState(false);
  const nameOf = useMemo(() => (id: string) => findInStore(all, id)?.name, [all]);
  const setCol = (i: number, patch: Partial<DiscoverCollection>) => setCols((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const save = async (next: StoreLayout, message: string) => {
    setBusy(true);
    try { await saveStoreLayout(token, next); say(message); onSaved?.(); onClose(); } catch (e: any) { say(e?.message || "That didn't save. Try again."); } finally { setBusy(false); }
  };
  const ready = cols.filter((c) => c.title.trim() && c.ids.length);
  // What this list doesn't show (names, categories, moves, posters: edited in the store itself) is kept as it is.
  const { top: _t, rows: _r, collections: _c, pinned: _p, at: _a, ...keepRest } = layout;

  return <div className="kb-sheet fixed inset-0 z-[90] flex items-end justify-center bg-black/30 sm:items-center" onClick={onClose} data-testid="store-layout-editor">
    <div role="dialog" aria-modal="true" aria-labelledby="sle-title" onClick={(e) => e.stopPropagation()} className="flex max-h-[92%] w-full flex-col overflow-hidden rounded-t-2xl bg-[var(--s-bg,var(--s-surface))] sm:max-w-[640px] sm:rounded-2xl">
      <div className="flex items-start gap-3 border-b border-[var(--s-line)] px-5 pb-3 pt-5">
        <div className="min-w-0 flex-1">
          <h2 id="sle-title" className="text-[19px] font-bold text-[var(--s-text)]">Edit the store</h2>
          <p className="mt-1 text-[13.5px] text-[var(--s-sub)]">Saved for everyone. Phones show it the next time the store opens, with no app update.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-[var(--s-sub)] hover:bg-[var(--s-raised)]"><X className="h-4 w-4" /></button>
      </div>

      <div className="space-y-6 overflow-y-auto px-5 py-4">
        <section aria-labelledby="sle-top">
          <h3 id="sle-top" className="mb-1 text-[15px] font-bold text-[var(--s-text)]">Top poster</h3>
          <p className="mb-2 text-[13px] text-[var(--s-sub)]">The big poster at the top of the store. {top ? <>Now: <b>{nameOf(top) ?? top}</b>.</> : "Now: Sports, the built-in pick."}</p>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1"><PluginFinder all={all} onPick={(p) => setTop(p.id)} placeholder="Find a plugin for the top poster" /></div>
            {top && <button type="button" onClick={() => setTop("")} className={`${small} bg-[var(--s-raised)] text-[var(--s-text)]`}>Built-in</button>}
          </div>
        </section>

        <section aria-labelledby="sle-rows">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 id="sle-rows" className="text-[15px] font-bold text-[var(--s-text)]">Rows on Home</h3>
            <label className="flex items-center gap-2 text-[13px] text-[var(--s-sub)]">Show
              <select value={rows} onChange={(e) => setRows(Number(e.target.value))} className="rounded-lg border border-[var(--s-line)] bg-[var(--s-surface)] px-2 py-1 text-[var(--s-text)]" aria-label="How many rows Discover shows">
                {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 24 ? "All" : n}</option>)}
              </select> at a time</label>
          </div>
          <p className="mb-3 text-[13px] text-[var(--s-sub)]">In order. A row shows when at least two of its plugins are in that hub, and in the months you pick (none: all year).</p>
          <ol className="space-y-3">{cols.map((c, i) => <li key={`${c.id}-${i}`} className="space-y-2 rounded-2xl border border-[var(--s-line)] p-3" data-testid="sle-row">
            <div className="flex items-center gap-2">
              <input value={c.title} onChange={(e) => setCol(i, { title: e.target.value })} placeholder="Title" aria-label="Row title" className={field} />
            </div>
            {(() => { const st = rowStatus(all, c, month); return <p className={`text-[12px] font-semibold ${st.on ? "text-[#34c759]" : "text-[var(--s-faint)]"}`} data-testid="sle-row-status">{st.text}</p>; })()}
            <div className="flex flex-wrap gap-1">{MONTHS.map((m, k) => { const on = c.months?.includes(k); return <button key={m} type="button" aria-pressed={!!on} onClick={() => setCol(i, { months: on ? (c.months ?? []).filter((x) => x !== k) : [...(c.months ?? []), k].sort((a, b) => a - b) })}
              className={`${small} h-7 px-2.5 text-[12px] ${on ? "bg-[var(--s-accent)] text-[var(--s-on-accent)]" : "bg-[var(--s-raised)] text-[var(--s-sub)]"}`}>{m}</button>; })}</div>
            <ul className="flex flex-wrap gap-1.5">{c.ids.map((id, k) => <li key={id} className="flex items-center gap-0.5 rounded-full bg-[var(--s-raised)] py-1 pl-3 pr-1 text-[13px] text-[var(--s-text)]">
              {nameOf(id) ?? <span className="text-[var(--s-faint)]">{id} (not in this hub)</span>}
              <button type="button" onClick={() => setCol(i, { ids: move(c.ids, k, -1) })} aria-label={`Move ${nameOf(id) ?? id} left`} className="grid h-6 w-6 place-items-center rounded-full hover:bg-[var(--s-line)]"><ArrowUp className="h-3 w-3 -rotate-90" /></button>
              <button type="button" onClick={() => setCol(i, { ids: c.ids.filter((x) => x !== id) })} aria-label={`Take ${nameOf(id) ?? id} out`} className="grid h-6 w-6 place-items-center rounded-full hover:bg-[var(--s-line)]"><X className="h-3 w-3" /></button>
            </li>)}</ul>
            <PluginFinder all={all.filter((p) => !c.ids.includes(p.id))} onPick={(p) => setCol(i, { ids: [...c.ids, p.id].slice(0, 30) })} placeholder="Add a plugin to this row" />
            <div className="flex justify-end gap-1">
              <button type="button" onClick={() => setCols((cs) => move(cs, i, -1))} disabled={i === 0} className={`${small} bg-[var(--s-raised)] text-[var(--s-text)] disabled:opacity-40`}><ArrowUp className="h-3.5 w-3.5" />Up</button>
              <button type="button" onClick={() => setCols((cs) => move(cs, i, 1))} disabled={i === cols.length - 1} className={`${small} bg-[var(--s-raised)] text-[var(--s-text)] disabled:opacity-40`}><ArrowDown className="h-3.5 w-3.5" />Down</button>
              <button type="button" onClick={() => setCols((cs) => cs.filter((_, j) => j !== i))} className={`${small} bg-[var(--s-raised)] text-[var(--s-text)]`}><Trash2 className="h-3.5 w-3.5" />Remove</button>
            </div>
          </li>)}</ol>
          <button type="button" onClick={() => setCols((cs) => [...cs, { id: `row-${Date.now().toString(36)}`, eyebrow: "Collection", title: "", blurb: "", ids: [] }])} className={`${small} mt-3 bg-[var(--s-raised)] text-[var(--s-text)]`} data-testid="sle-add-row"><Plus className="h-3.5 w-3.5" />Add a row</button>
        </section>

        <section aria-labelledby="sle-pins">
          <h3 id="sle-pins" className="mb-1 text-[15px] font-bold text-[var(--s-text)]">Plugin Maker plugins first</h3>
          <p className="mb-2 text-[13px] text-[var(--s-sub)]">Pin the ones to show first in "Made with Plugin Maker." To add a brand-new plugin for everyone, make it in Plugin Maker and send it: yours go live right away.</p>
          {!made.length ? <p className="text-[13px] text-[var(--s-faint)]">No Plugin Maker plugins in the store yet.</p>
            : <ul className="space-y-1.5">{made.map((m) => { const at = pinned.indexOf(m.id); return <li key={m.id} className="flex items-center gap-2 rounded-xl bg-[var(--s-raised)] px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[14px] text-[var(--s-text)]">{at >= 0 && <b className="mr-1">{at + 1}.</b>}{m.def.name} <span className="text-[12px] text-[var(--s-sub)]">@{m.handle}</span></span>
              <button type="button" aria-pressed={at >= 0} onClick={() => setPinned((ps) => (at >= 0 ? ps.filter((x) => x !== m.id) : [...ps, m.id]))} className={`${small} ${at >= 0 ? "bg-[var(--s-accent)] text-[var(--s-on-accent)]" : "bg-[var(--s-surface)] text-[var(--s-text)]"}`}><Pin className="h-3.5 w-3.5" />{at >= 0 ? "Pinned" : "Pin"}</button>
            </li>; })}</ul>}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--s-line)] px-5 py-3">
        <button type="button" disabled={busy} onClick={() => void save({}, "The store is back to its built-in layout for everyone.")} className={`${small} h-10 bg-[var(--s-raised)] px-4 text-[var(--s-text)]`}>Use the built-in layout</button>
        <button type="button" disabled={busy || !ready.length} data-testid="sle-save"
          onClick={() => void save({ ...keepRest, ...(top ? { top } : {}), rows, collections: ready.map((c) => ({ ...c, title: c.title.trim() })), ...(pinned.length ? { pinned } : {}) }, "Saved. Everyone sees the new store the next time it opens.")}
          className={`${small} h-10 bg-[var(--s-accent)] px-5 text-[var(--s-on-accent)] disabled:opacity-50`}>{busy ? "Saving…" : "Save for everyone"}</button>
      </div>
    </div>
  </div>;
}
