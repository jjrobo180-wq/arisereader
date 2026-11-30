// The + button's quick menu, in every hub (LifeHub, FamilyHub, WorkHub). Its Edit button lets the person choose
// what's in it and in what order: the hub's own items (Task, Event, Note…) and any app they've added, as a shortcut.
// Saved in the hub's layout (quickAdd).
import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Pencil, Plus, X } from "lucide-react";

export type QuickItem = { key: string; label: string; detail?: string; icon: ReactNode; go: () => void };

/** The items to show: the saved choice in its order (unknown keys skipped), or the defaults. */
export function quickShown(all: QuickItem[], saved: readonly string[] | undefined, defaults: readonly string[]): QuickItem[] {
  const keys = saved ?? defaults;
  return keys.map((k) => all.find((i) => i.key === k)).filter((i): i is QuickItem => !!i);
}

export default function QuickAddMenu({ all, saved, defaults, onSave, onPick, label, testId, className, prefix }: {
  /** Everything that can be in the menu: the hub's own items first, then "Open <app>" shortcuts. */ all: QuickItem[];
  saved?: string[]; defaults: string[]; onSave: (keys: string[]) => void; onPick: (item: QuickItem) => void;
  label: string; testId: string; className: string; prefix: string;
}) {
  const [editing, setEditing] = useState(false);
  const shown = quickShown(all, saved, defaults);
  const keys = shown.map((i) => i.key);
  const rest = all.filter((i) => !keys.includes(i.key));
  const move = (k: string, by: -1 | 1) => { const i = keys.indexOf(k), j = i + by; if (j < 0 || j >= keys.length) return; const next = [...keys]; [next[i], next[j]] = [next[j], next[i]]; onSave(next); };
  const row = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-slate-700";
  const iconBtn = "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30";
  return <div role="menu" aria-label={label} data-testid={testId} className={`${className} max-h-[70dvh] overflow-y-auto overscroll-contain`}>
    {!editing && shown.map((item) => <button key={item.key} type="button" role="menuitem" data-testid={`${prefix}-add-${item.key}`} onClick={() => onPick(item)} className={`${row} hover:bg-slate-50`}>
      <span className="text-slate-500 [&_svg]:h-4 [&_svg]:w-4">{item.icon}</span>
      <span className="min-w-0"><span className="block truncate">{item.label}</span>{item.detail && <span className="block truncate text-xs text-slate-500">{item.detail}</span>}</span>
    </button>)}
    {editing && <>
      <p className="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wide text-slate-500">In the menu</p>
      {shown.map((item, n) => <div key={item.key} className={row}>
        <span className="text-slate-500 [&_svg]:h-4 [&_svg]:w-4">{item.icon}</span>
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <button type="button" onClick={() => move(item.key, -1)} disabled={n === 0} aria-label={`Move ${item.label} up`} className={iconBtn}><ChevronUp className="h-4 w-4" /></button>
        <button type="button" onClick={() => move(item.key, 1)} disabled={n === shown.length - 1} aria-label={`Move ${item.label} down`} className={iconBtn}><ChevronDown className="h-4 w-4" /></button>
        <button type="button" onClick={() => onSave(keys.filter((k) => k !== item.key))} aria-label={`Take ${item.label} out of the menu`} className={`${iconBtn} text-rose-600 hover:bg-rose-50`}><X className="h-4 w-4" /></button>
      </div>)}
      {rest.length > 0 && <p className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-500">Add to the menu</p>}
      {rest.map((item) => <button key={item.key} type="button" onClick={() => onSave([...keys, item.key])} aria-label={`Add ${item.label} to the menu`} className={`${row} hover:bg-emerald-50`}>
        <span className="text-slate-500 [&_svg]:h-4 [&_svg]:w-4">{item.icon}</span>
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <Plus className="h-4 w-4 text-emerald-700" />
      </button>)}
      {saved && <button type="button" onClick={() => onSave([...defaults])} className={`${row} justify-center text-slate-500 hover:bg-slate-50`}>Back to the usual</button>}
    </>}
    <div className="mt-1 border-t border-slate-100 pt-1">
      <button type="button" onClick={() => setEditing((v) => !v)} data-testid={`${prefix}-add-edit`} className={`${row} justify-center font-semibold text-slate-600 hover:bg-slate-50`}>
        {editing ? "Done" : <><Pencil className="h-4 w-4" /> Edit this menu</>}
      </button>
    </div>
  </div>;
}
