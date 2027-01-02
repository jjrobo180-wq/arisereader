// Edit the store, in the store (the owner, Jan 1, 2027: "I want full access to change whatever on the plugin store with
// a edit layout that looks just like the actual store"). The store draws itself as usual, from the admin's draft
// (shared/storeLayout.ts), with these tools on top: a bar to save or cancel, small buttons on posters, rows and
// categories, and sheets to pick a plugin or change a poster. Nothing is saved until "Save for everyone".
import { useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { storeRing } from "./StorePosters";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pill = `inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-bold ${storeRing}`;

/** The bar along the bottom while editing. */
export function EditBar({ busy, rows, setRows, changed, onCancel, onReset, onSave, onList }: { busy: boolean; rows: number; setRows: (n: number) => void; changed: boolean; onCancel: () => void; onReset: () => void; onSave: () => void; onList: () => void }) {
  return <div className="fixed inset-x-0 bottom-0 z-[86] border-t border-[var(--st-line)] bg-[var(--st-menu)] px-4 pb-[max(12px,env(safe-area-inset-bottom,0px))] pt-3 text-[var(--st-text)] shadow-[0_-12px_40px_var(--st-shadow)]" data-testid="store-edit-bar">
    <div className="mx-auto flex max-w-[1100px] flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="flex min-w-0 items-start justify-between gap-2 sm:mr-auto">
        <p className="min-w-0 text-[13px] leading-snug text-[var(--st-sub)] sm:text-[14px]"><b className="block text-[15.5px] text-[var(--st-text)] sm:text-[16px]">Editing the store</b>Tap buttons on anything to edit. Live right away on save.</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <label className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--st-field)] px-3 text-[13px] font-semibold sm:h-11 sm:gap-2 sm:px-4 sm:text-[14px]">Rows
          <select value={rows} onChange={(e) => setRows(Number(e.target.value))} className="bg-transparent font-bold outline-none" aria-label="How many rows Home shows">
            {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 24 ? "All" : n}</option>)}
          </select></label>
        <button type="button" onClick={onList} className={`${pill} !h-10 !px-3.5 !text-[13.5px] bg-[var(--st-field)] sm:!h-11 sm:!px-4 sm:!text-[15px]`} data-testid="store-edit-list">Pins &amp; list</button>
        <button type="button" onClick={onReset} disabled={busy} className={`${pill} !h-10 !px-3.5 !text-[13.5px] bg-[var(--st-field)] sm:!h-11 sm:!px-4 sm:!text-[15px]`} data-testid="store-edit-reset">Built-in</button>
        <button type="button" onClick={onCancel} disabled={busy} className={`${pill} !h-10 !px-3.5 !text-[13.5px] bg-[var(--st-field)] sm:!h-11 sm:!px-4 sm:!text-[15px]`} data-testid="store-edit-cancel">Cancel</button>
        <button type="button" onClick={onSave} disabled={busy || !changed} className={`${pill} !h-10 !px-4 !text-[14px] store-primary disabled:opacity-50 sm:!h-11 sm:!px-5 sm:!text-[15px]`} data-testid="store-edit-save">{busy ? "Saving…" : "Save for everyone"}</button>
      </div>
    </div>
  </div>;
}

/** Small round buttons laid over a poster, a row or a category. */
export const Tools = ({ children, className = "left-1.5 top-1.5" }: { children: ReactNode; className?: string }) =>
  <span className={`absolute z-[3] flex flex-wrap gap-1 ${className}`} data-testid="store-edit-tools">{children}</span>;
export function ToolBtn({ label, onClick, children, disabled, on }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; on?: boolean }) {
  return <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} disabled={disabled} aria-label={label} title={label} aria-pressed={on}
    className={`grid h-9 w-9 place-items-center rounded-full shadow-md transition active:scale-90 disabled:opacity-35 ${storeRing} ${on ? "bg-[#ffd60a] text-black" : "bg-black/75 text-white"}`}>{children}</button>;
}

/** A title to type over, drawn in the store's own letters. */
export function EditTitle({ value, onChange, label, className, placeholder }: { value: string; onChange: (v: string) => void; label: string; className: string; placeholder?: string }) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} placeholder={placeholder ?? label} maxLength={60}
    className={`store-poster-type min-w-0 rounded-lg border-2 border-dashed border-[var(--st-line)] bg-transparent px-2 text-[var(--st-text)] outline-none focus:border-[var(--st-text)] ${className}`} />;
}

/** A row's months: none means all year. */
export function MonthPicks({ months, onChange }: { months?: readonly number[]; onChange: (m: number[] | undefined) => void }) {
  return <div className="flex flex-wrap gap-1.5" role="group" aria-label="Months it shows (none: all year)">{MONTHS.map((m, k) => { const on = !!months?.includes(k);
    return <button key={m} type="button" aria-pressed={on} onClick={() => { const next = on ? (months ?? []).filter((x) => x !== k) : [...(months ?? []), k].sort((a, b) => a - b); onChange(next.length ? next : undefined); }}
      className={`h-9 rounded-full px-3 text-[13px] font-bold ${storeRing} ${on ? "store-primary" : "bg-[var(--st-field)] text-[var(--st-sub)]"}`}>{m}</button>; })}</div>;
}

/** A sheet over the store. */
function Sheet({ title, onClose, children, testId }: { title: string; onClose: () => void; children: ReactNode; testId: string }) {
  return <div className="kb-sheet fixed inset-0 z-[95] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose} data-testid={testId}>
    <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="flex max-h-[88%] w-full flex-col overflow-hidden rounded-t-3xl bg-[var(--st-menu)] text-[var(--st-text)] sm:max-w-[520px] sm:rounded-3xl">
      <div className="flex items-center gap-3 px-5 pb-2 pt-5"><h2 className="store-poster-type min-w-0 flex-1 text-[30px]">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className={`grid h-11 w-11 place-items-center rounded-full bg-[var(--st-field)] ${storeRing}`}><X className="h-5 w-5" strokeWidth={2.6} /></button></div>
      <div className="min-h-0 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom,0px))]">{children}</div>
    </div>
  </div>;
}

type Item = { id: string; name: string; tagline?: string; color?: string };
/** Find a plugin and pick it. */
export function PickPlugin({ all, title, onPick, onClose }: { all: Item[]; title: string; onPick: (p: Item) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const t = q.trim().toLowerCase();
  const hits = (t ? all.filter((p) => p.name.toLowerCase().includes(t) || (p.tagline ?? "").toLowerCase().includes(t)) : all).slice(0, 60);
  return <Sheet title={title} onClose={onClose} testId="store-edit-pick">
    <label className="relative mb-3 block"><Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--st-sub)]" aria-hidden />
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search plugins" aria-label="Search plugins" className={`h-12 w-full rounded-full bg-[var(--st-field)] pl-12 pr-4 text-[17px] outline-none ${storeRing}`} /></label>
    <ul className="space-y-1">{hits.map((p) => <li key={p.id}><button type="button" onClick={() => onPick(p)} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:bg-[var(--st-press)] ${storeRing}`}>
      <span aria-hidden className="h-10 w-7 shrink-0 rounded-md" style={{ background: p.color || "#555" }} />
      <span className="min-w-0"><span className="block truncate text-[16px] font-bold">{p.name}</span>{p.tagline && <span className="block truncate text-[13.5px] text-[var(--st-sub)]">{p.tagline}</span>}</span></button></li>)}</ul>
    {!hits.length && <p className="py-6 text-[15px] text-[var(--st-sub)]">Nothing is called that.</p>}
  </Sheet>;
}

const SWATCHES = ["#c8463b", "#e0782f", "#d9a016", "#2f9e5a", "#0f9d8f", "#0891b2", "#2563eb", "#6d3df5", "#a23fd6", "#db2777", "#475569", "#1c1c22"];
/** Change one poster: its name, its line, its color, its shelf, or hide it. */
export function PosterSheet({ name, tagline, color, shelf, shelves, shelfLabel, hidden, changed, onSave, onClose }: {
  name: string; tagline: string; color: string; shelf?: string; shelves: readonly string[]; shelfLabel: (s: string) => string; hidden: boolean; changed: boolean;
  onSave: (v: { name: string; tagline: string; color: string; shelf?: string; hidden: boolean } | null) => void; onClose: () => void;
}) {
  const [v, setV] = useState({ name, tagline, color, shelf, hidden });
  const field = `w-full rounded-2xl bg-[var(--st-field)] px-4 py-3 text-[16px] text-[var(--st-text)] outline-none ${storeRing}`;
  return <Sheet title="Change this poster" onClose={onClose} testId="store-edit-poster">
    <div className="space-y-4">
      <div className="store-poster flex h-40 items-end p-4 text-white" style={{ background: v.color }}><span className="store-poster-type text-[34px] leading-none">{v.name || name}</span></div>
      <label className="block text-[14px] font-bold">Name<input value={v.name} maxLength={60} onChange={(e) => setV({ ...v, name: e.target.value })} className={`${field} mt-1`} /></label>
      <label className="block text-[14px] font-bold">Line under it<textarea value={v.tagline} maxLength={160} rows={2} onChange={(e) => setV({ ...v, tagline: e.target.value })} className={`${field} mt-1 resize-none`} /></label>
      <div><p className="mb-1.5 text-[14px] font-bold">Color</p><div className="flex flex-wrap items-center gap-2">
        {SWATCHES.map((c) => <button key={c} type="button" onClick={() => setV({ ...v, color: c })} aria-label={`Color ${c}`} aria-pressed={v.color.toLowerCase() === c} className={`h-10 w-10 rounded-full ${storeRing} ${v.color.toLowerCase() === c ? "ring-[3px] ring-[var(--st-text)] ring-offset-2 ring-offset-[var(--st-menu)]" : ""}`} style={{ background: c }} />)}
        <label className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--st-field)] px-3 text-[13px] font-semibold">Other<input type="color" value={v.color} onChange={(e) => setV({ ...v, color: e.target.value })} className="h-6 w-8 cursor-pointer bg-transparent" /></label></div></div>
      {shelves.length > 1 && <label className="block text-[14px] font-bold">Category<select value={v.shelf} onChange={(e) => setV({ ...v, shelf: e.target.value })} className={`${field} mt-1`} data-testid="store-edit-shelf">
        {shelves.map((s) => <option key={s} value={s}>{shelfLabel(s)}</option>)}</select></label>}
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--st-field)] px-4 py-3 text-[16px] font-semibold">Hide it from the store
        <input type="checkbox" checked={v.hidden} onChange={(e) => setV({ ...v, hidden: e.target.checked })} className="h-6 w-6 accent-current" /></label>
      <p className="text-[13.5px] text-[var(--st-sub)]">Hidden plugins stay in the hubs of people who have them.</p>
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => onSave(v)} className={`${pill} store-primary flex-1`}>Done</button>
        {changed && <button type="button" onClick={() => onSave(null)} className={`${pill} bg-[var(--st-field)]`}>Back to the original</button>}
      </div>
    </div>
  </Sheet>;
}
