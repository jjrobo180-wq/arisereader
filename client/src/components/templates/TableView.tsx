// One table made from a template (shared/hubTemplates.ts): Notion-style views of the same rows (Table, Board,
// Calendar, Cards), totals at the top, and every column, cell and formula editable. Saved with the hub by its
// owner (HubTables.tsx), which passes each change back through onChange.
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, BarChart3, CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Columns3, Filter, LayoutGrid, List, MoreHorizontal, Plus, Search, Star, Table as TableIcon, Trash2, X } from "lucide-react";
import {
  COL_TYPES, FILTER_LIMIT, OPTION_COLORS, RULE_LIMIT, SETS_LIMIT, applySets, runRules, setWordsFor, boardGroups, chartBarsOf, computeTable, filterOps, newTid, rowDate, showCell, showValue, tagsOf, timelineOf, visibleRows,
  type CellValue, type ColType, type Computed, type FilterOp, type FormulaFormat, type TCol, type TFilter, type TRow, type TRule, type TSet, type TSummary, type TView, type TableDoc, type ViewKind,
} from "@shared/hubTemplates";
import { TemplateIcon } from "./templateCatalog";

const VIEW_ICON: Record<ViewKind, ReactNode> = { table: <TableIcon className="h-4 w-4" />, board: <Columns3 className="h-4 w-4" />, calendar: <CalendarDays className="h-4 w-4" />, gallery: <LayoutGrid className="h-4 w-4" />,
  list: <List className="h-4 w-4" />, timeline: <CalendarRange className="h-4 w-4" />, chart: <BarChart3 className="h-4 w-4" /> };
const VIEW_NAME: Record<ViewKind, string> = { table: "Table", board: "Board", calendar: "Calendar", gallery: "Cards", list: "List", timeline: "Timeline", chart: "Chart" };
const VIEW_KINDS: ViewKind[] = ["table", "board", "list", "gallery", "calendar", "timeline", "chart"];
const dayMs = 86_400_000;
const dayNum = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / dayMs);
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const FORMATS: { f: FormulaFormat; label: string }[] = [{ f: "number", label: "Number" }, { f: "money", label: "Money" }, { f: "percent", label: "Percent" }, { f: "bar", label: "Progress bar" }, { f: "date", label: "Date" }, { f: "text", label: "Text" }];
const field = "block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[15px] text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition";
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function Bar({ v, color }: { v: number; color: string }) {
  const p = Math.max(0, Math.min(1, v));
  return <span className="flex min-w-[90px] items-center gap-2"><span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full" style={{ width: `${p * 100}%`, background: color }} /></span><span className="w-9 text-right text-[12px] tabular-nums text-slate-600">{Math.round(p * 100)}%</span></span>;
}
const Chip = ({ text, color }: { text: string; color: string }) => <span className="inline-flex max-w-full items-center truncate rounded-md px-2 py-0.5 text-[13px] font-semibold" style={{ background: `${color}22`, color }}>{text}</span>;

/** A cell as it shows (not editing). */
function CellShow({ col, row, r, k, accent }: { col: TCol; row: TRow; r: number; k: Computed; accent: string }) {
  if (col.type === "formula") {
    const v = k.cell(r, col.id);
    if (col.format === "bar" && typeof v === "number") return <Bar v={v} color={accent} />;
    const s = showValue(v, col.format, col.decimals);
    return <span className={`tabular-nums ${typeof v === "number" && v < 0 ? "text-rose-600" : s.startsWith("#") ? "text-rose-500" : "text-slate-700"}`}>{s}</span>;
  }
  const v = row.cells[col.id] ?? null;
  if (col.type === "select" && v) { const o = col.options?.find((x) => x.name === v); return <Chip text={String(v)} color={o?.color ?? "#64748b"} />; }
  if (col.type === "tags") return <span className="flex flex-wrap gap-1">{tagsOf(v).map((x) => <Chip key={x} text={x} color={col.options?.find((o) => o.name === x)?.color ?? "#64748b"} />)}</span>;
  if (col.type === "rating" && typeof v === "number") return <span className="whitespace-nowrap text-amber-500" aria-label={`${v} of 5`}>{"★".repeat(v)}<span className="text-slate-300">{"★".repeat(5 - v)}</span></span>;
  if ((col.type === "url" || col.type === "email" || col.type === "phone") && typeof v === "string" && v)
    return <a href={col.type === "url" ? v : col.type === "email" ? `mailto:${v}` : `tel:${v.replace(/[^\d+]/g, "")}`} target={col.type === "url" ? "_blank" : undefined} rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="truncate font-medium text-violet-700 underline underline-offset-2">{showCell(col, v)}</a>;
  if (col.type === "progress" && typeof v === "number") return <Bar v={v / 100} color={accent} />;
  if (col.type === "checkbox") return <span>{v ? "✓" : ""}</span>;
  return <span className="text-slate-800">{showCell(col, v)}</span>;
}

/** The control that edits one cell. */
function CellEdit({ col, value, set, autoFocus, compact }: { col: TCol; value: CellValue; set: (v: CellValue) => void; autoFocus?: boolean; compact?: boolean }) {
  const cls = compact ? "h-10 w-full min-w-[7rem] rounded-lg border-0 bg-transparent px-2 text-[15px] text-slate-900 outline-none focus:bg-violet-50 focus:ring-2 focus:ring-violet-200" : field;
  switch (col.type) {
    case "checkbox": return <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} className="h-5 w-5 accent-violet-600" aria-label={col.name} />;
    case "select": return <select value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value || null)} className={cls} aria-label={col.name}>
      <option value="">—</option>{(col.options ?? []).map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}
    </select>;
    case "date": return <input type="date" value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value || null)} className={cls} aria-label={col.name} autoFocus={autoFocus} />;
    case "tags": { const on = tagsOf(value); const toggle = (name: string) => { const next = on.includes(name) ? on.filter((x) => x !== name) : [...on, name]; set(next.length ? next.join(", ") : null); };
      return <span className={`flex flex-wrap items-center gap-1 ${compact ? "min-h-10 min-w-[9rem] px-1.5" : ""}`} role="group" aria-label={col.name}>{(col.options ?? []).map((o) => <button key={o.name} type="button" aria-pressed={on.includes(o.name)} onClick={() => toggle(o.name)}
        className={`rounded-md px-2 py-0.5 text-[12.5px] font-semibold ring-1 ${on.includes(o.name) ? "" : "opacity-45"}`} style={{ background: `${o.color}22`, color: o.color, boxShadow: on.includes(o.name) ? `inset 0 0 0 1px ${o.color}` : undefined }}>{o.name}</button>)}
        {!(col.options ?? []).length && <span className="text-[12px] text-slate-400">Add tags in the column's settings</span>}</span>; }
    case "rating": return <span className={`flex items-center ${compact ? "h-10 px-1" : ""}`} role="group" aria-label={col.name}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => set(value === n ? null : n)} aria-label={`${n} star${n > 1 ? "s" : ""}`}
      className="grid h-8 w-7 place-items-center"><Star className={`h-[18px] w-[18px] ${typeof value === "number" && n <= value ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} /></button>)}</span>;
    case "url": case "email": case "phone": return <input type={col.type === "url" ? "url" : col.type === "email" ? "email" : "tel"} inputMode={col.type === "url" ? "url" : col.type === "email" ? "email" : "tel"} value={typeof value === "string" ? value : ""}
      onChange={(e) => set(e.target.value || null)} className={cls} aria-label={col.name} autoFocus={autoFocus} placeholder={col.type === "url" ? "example.com" : col.type === "email" ? "name@example.com" : "555 0100"} />;
    case "number": case "money": case "progress": return <input type="number" inputMode="decimal" step="any" value={typeof value === "number" ? value : ""} min={col.type === "progress" ? 0 : undefined} max={col.type === "progress" ? 100 : undefined}
      onChange={(e) => set(e.target.value === "" ? null : col.type === "progress" ? Math.max(0, Math.min(100, Number(e.target.value))) : Number(e.target.value))} className={`${cls} tabular-nums`} aria-label={col.name} autoFocus={autoFocus} placeholder={col.type === "money" ? "$0.00" : ""} />;
    default: return <input type="text" value={typeof value === "string" ? value : ""} onChange={(e) => set(e.target.value || null)} className={cls} aria-label={col.name} autoFocus={autoFocus} />;
  }
}

const WORD_LABEL: Record<string, string> = { "@today": "today", "@check": "ticked", "@uncheck": "not ticked", "@clear": "empty", "@plus1": "one more (+1)", "@filled": "anything" };
const firstTo = (c: TCol) => c.options?.[0]?.name ?? setWordsFor(c)[0] ?? "";
/** Picks what a cell is set to, or what a rule waits for: the column's choices and the @ words, or a value typed in. */
function ValuePick({ col, value, words, onChange }: { col: TCol; value: string; words: string[]; onChange: (v: string) => void }) {
  const pickOnly = col.type === "select" || col.type === "tags" || col.type === "checkbox" || col.type === "date";
  const cls = "min-h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-[14px] text-slate-900 outline-none focus:border-violet-400";
  if (pickOnly) return <select className={cls} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Value">
    {!value && <option value="">Choose…</option>}{words.map((w) => <option key={w} value={w}>{WORD_LABEL[w] ?? w}</option>)}{(col.options ?? []).map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select>;
  const word = value.startsWith("@");
  return <span className="flex min-w-0 gap-1.5">
    <select className={cls} value={word ? value : ""} onChange={(e) => onChange(e.target.value)} aria-label="Kind of value"><option value="">this:</option>{words.map((w) => <option key={w} value={w}>{WORD_LABEL[w] ?? w}</option>)}</select>
    {!word && <input className={`${cls} min-w-0 w-28`} value={value} inputMode={["number", "money", "progress", "rating"].includes(col.type) ? "decimal" : undefined} onChange={(e) => onChange(e.target.value.slice(0, 100))} aria-label="Value" placeholder="value" />}
  </span>;
}
/** The cells a button or an automation sets: "Set [column] to [value]", up to four. */
function SetsEditor({ sets, cols, exclude, onChange }: { sets: TSet[]; cols: TCol[]; exclude?: string; onChange: (s: TSet[]) => void }) {
  const targets = cols.filter((c) => c.type !== "formula" && c.type !== "button" && c.id !== exclude);
  const up = (i: number, p: Partial<TSet>) => onChange(sets.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return <div className="space-y-2" data-testid="tpl-sets">
    {sets.map((st, i) => { const c = targets.find((x) => x.id === st.col) ?? targets[0]; return c && <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-2 text-[13px] text-slate-600">
      <span>Set</span>
      <select className="min-h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-[14px] text-slate-900" value={c.id} onChange={(e) => { const nc = targets.find((x) => x.id === e.target.value)!; up(i, { col: nc.id, to: firstTo(nc) }); }} aria-label="Column">{targets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <span>to</span><ValuePick col={c} value={st.to} words={setWordsFor(c)} onChange={(to) => up(i, { to })} />
      <button type="button" onClick={() => onChange(sets.filter((_, j) => j !== i))} aria-label="Remove" className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
    </div>; })}
    {sets.length < SETS_LIMIT && targets.length > 0 && <button type="button" onClick={() => onChange([...sets, { col: targets[0].id, to: firstTo(targets[0]) }])} className={`${btn} text-violet-700 hover:bg-violet-50`}><Plus className="h-4 w-4" />{sets.length ? "And set another" : "Set a cell"}</button>}
  </div>;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="fixed inset-0 kb-sheet z-[90] flex items-end justify-center bg-black/40 sm:items-center sm:p-6" onClick={onClose} data-light-island>
    <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
      <div className="mb-4 flex items-center justify-between gap-3"><h3 className="text-[19px] font-bold text-slate-900">{title}</h3>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-slate-600"><X className="h-5 w-5" /></button></div>
      {children}
    </div>
  </div>;
}

/** compact: inside a page (Plugin Maker's database block), with a smaller title. */
export default function TableView({ table, onChange, onBack, onDelete, compact }: { table: TableDoc; onChange: (t: TableDoc) => void; onBack?: () => void; onDelete?: () => void; compact?: boolean }) {
  const t = table;
  const k = useMemo(() => computeTable(t), [t]);
  const view = t.views.find((v) => v.id === t.viewId) ?? t.views[0];
  const [rowOpen, setRowOpen] = useState<string | null>(null);
  const [colOpen, setColOpen] = useState<string | null>(null);
  const [menu, setMenuState] = useState(false);
  const [sure, setSure] = useState(false);
  const setMenu = (v: boolean) => { setMenuState(v); setSure(false); };
  const [addingView, setAddingView] = useState(false);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const save = (next: Partial<TableDoc>) => onChange({ ...t, ...next, updatedAt: Date.now() });
  const setView = (v: TView) => save({ views: t.views.map((x) => (x.id === v.id ? v : x)) });
  // Every change to a cell runs the table's automations; a button sets its cells, then the automations run too (step 4).
  const todayKey = ymd(new Date());
  const setCell = (rowId: string, colId: string, v: CellValue) => save({ rows: t.rows.map((r) => (r.id === rowId ? runRules(r, { ...r, cells: { ...r.cells, [colId]: v } }, t.columns, t.rules, todayKey) : r)) });
  const press = (rowId: string, c: TCol) => save({ rows: t.rows.map((r) => (r.id === rowId ? runRules(r, applySets(r, c.button?.sets ?? [], t.columns, todayKey), t.columns, t.rules, todayKey) : r)) });
  const RowButton = ({ rowId, c }: { rowId: string; c: TCol }) => <button type="button" onClick={(e) => { e.stopPropagation(); press(rowId, c); }} disabled={!c.button?.sets.length}
    className="inline-flex min-h-8 items-center whitespace-nowrap rounded-lg px-2.5 text-[13px] font-bold text-white disabled:opacity-40" style={{ background: t.color }} data-testid="tpl-row-button">{c.button?.label || c.name}</button>;
  const [rulesOpen, setRulesOpen] = useState(false);
  const addRow = (cells: Record<string, CellValue> = {}) => { const row = { id: newTid("r"), cells }; save({ rows: [...t.rows, row] }); return row.id; };
  const delRow = (id: string) => { save({ rows: t.rows.filter((r) => r.id !== id) }); setRowOpen(null); };
  const titleCol = t.columns.find((c) => c.type === "text") ?? t.columns[0];
  // Filters and search (step 2): every view shows only these rows, in this order.
  const [search, setSearch] = useState("");
  const [filtering, setFiltering] = useState(false);
  const order = useMemo(() => visibleRows(t, view, k, search), [t, view, k, search]);
  const shownSet = useMemo(() => new Set(order), [order]);
  const filters = view.filters ?? [];
  const setFilters = (f: TFilter[]) => setView({ ...view, filters: f.length ? f.slice(0, FILTER_LIMIT) : undefined });

  // ── Table ──
  const tableView = <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
    <table className="w-max min-w-full border-separate border-spacing-0 text-left text-[15px]" data-testid="tpl-table">
      <thead><tr>
        {t.columns.map((c) => <th key={c.id} scope="col" className="sticky top-0 border-b border-slate-200 bg-slate-50 px-2 py-2 first:rounded-tl-xl">
          <button type="button" onClick={() => setColOpen(c.id)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1 py-0.5 text-[12.5px] font-bold uppercase tracking-wide text-slate-500 hover:bg-slate-200" data-testid="tpl-col-head">
            {c.type === "formula" && <span className="font-mono text-[11px] text-violet-600">ƒ</span>}{c.name}
            {view.sort?.col === c.id && (view.sort.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
          </button>
        </th>)}
        <th className="sticky top-0 border-b border-slate-200 bg-slate-50 px-2 py-2 last:rounded-tr-xl"><button type="button" onClick={() => { const c: TCol = { id: newTid("c"), name: `Column ${t.columns.length + 1}`, type: "text" }; save({ columns: [...t.columns, c] }); setColOpen(c.id); }} aria-label="Add a column" className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-200" data-testid="tpl-add-col"><Plus className="h-4 w-4" /></button></th>
      </tr></thead>
      <tbody>{order.map((r) => { const row = t.rows[r]; return <tr key={row.id} className="group">
        {t.columns.map((c) => <td key={c.id} className="border-b border-slate-100 px-1 py-0.5 align-middle">
          {c.type === "button" ? <div className="flex h-10 items-center px-1.5"><RowButton rowId={row.id} c={c} /></div>
            : c.type === "formula" ? <div className="flex h-10 items-center px-2"><CellShow col={c} row={row} r={r} k={k} accent={t.color} /></div>
            : c.type === "checkbox" ? <div className="flex h-10 items-center px-2"><CellEdit col={c} value={row.cells[c.id] ?? null} set={(v) => setCell(row.id, c.id, v)} /></div>
            : <CellEdit compact col={c} value={row.cells[c.id] ?? null} set={(v) => setCell(row.id, c.id, v)} />}
        </td>)}
        <td className="border-b border-slate-100 px-1"><button type="button" onClick={() => setRowOpen(row.id)} aria-label="Open this row" className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><MoreHorizontal className="h-4 w-4" /></button></td>
      </tr>; })}</tbody>
    </table>
    <button type="button" onClick={() => addRow()} className={`${btn} mt-2 text-slate-600 hover:bg-slate-100`} data-testid="tpl-add-row"><Plus className="h-4 w-4" />New row</button>
  </div>;

  // ── Board ──
  const groupCol = t.columns.find((c) => c.id === view.groupBy);
  const boardChoices = t.columns.filter((c) => c.type === "select" || c.type === "checkbox" || c.type === "formula" || c.type === "text");
  const card = (r: number, extra?: ReactNode) => { const row = t.rows[r]; return <button key={row.id} type="button" onClick={() => setRowOpen(row.id)} className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:shadow-md" data-testid="tpl-card">
    <span className="block truncate text-[15px] font-semibold text-slate-900">{showCell(titleCol, row.cells[titleCol.id] ?? null) || "Untitled"}</span>
    <span className="mt-1.5 flex flex-col gap-1">{t.columns.filter((c) => c.id !== titleCol.id && c.id !== view.groupBy).slice(0, extra ? 6 : 3).map((c) => {
      const has = c.type === "formula" ? showValue(k.cell(r, c.id), c.format) !== "" : row.cells[c.id] !== undefined && row.cells[c.id] !== null && row.cells[c.id] !== "";
      return has ? <span key={c.id} className="flex items-center gap-2 text-[13px]"><span className="w-20 shrink-0 truncate text-slate-400">{c.name}</span><span className="min-w-0 flex-1 truncate"><CellShow col={c} row={row} r={r} k={k} accent={t.color} /></span></span> : null;
    })}</span>
  </button>; };
  const boardView = !groupCol ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
    <p className="font-semibold">Group the board by a column</p>
    <select className={`${field} mx-auto mt-3 max-w-xs`} value="" onChange={(e) => setView({ ...view, groupBy: e.target.value })} aria-label="Group by"><option value="">Choose a column…</option>{boardChoices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </div> : <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" data-testid="tpl-board">
    {boardGroups(t, groupCol.id, k).map((g) => ({ ...g, rows: g.rows.filter((r) => shownSet.has(r)) })).map((g) => <section key={g.key || "none"} className="w-[17rem] shrink-0 rounded-2xl bg-slate-100/80 p-2.5">
      <header className="mb-2 flex items-center justify-between gap-2 px-1"><Chip text={g.label} color={g.color} /><span className="text-[13px] font-semibold text-slate-500">{g.rows.length}</span></header>
      <div className="space-y-2">{g.rows.map((r) => card(r))}</div>
      {groupCol.type !== "formula" && <button type="button" onClick={() => setRowOpen(addRow(g.key ? { [groupCol.id]: groupCol.type === "checkbox" ? g.key === "Yes" : g.key } : {}))} className={`${btn} mt-2 w-full text-slate-600 hover:bg-white`}><Plus className="h-4 w-4" />New</button>}
    </section>)}
  </div>;

  // ── Calendar ──
  const dateCol = t.columns.find((c) => c.id === view.dateCol);
  const days = useMemo(() => {
    const first = new Date(month), start = new Date(first); start.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);
  const byDay = useMemo(() => {
    const m = new Map<string, number[]>();
    if (dateCol) t.rows.forEach((_, r) => { if (!shownSet.has(r)) return; const d = rowDate(t, r, dateCol.id, k); if (d) m.set(d, [...(m.get(d) ?? []), r]); });
    return m;
  }, [t, dateCol, k, shownSet]);
  const today = ymd(new Date());
  const calView = !dateCol ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
    <p className="font-semibold">Show rows on the calendar by a date</p>
    <select className={`${field} mx-auto mt-3 max-w-xs`} value="" onChange={(e) => setView({ ...view, dateCol: e.target.value })} aria-label="Date column"><option value="">Choose a date column…</option>{t.columns.filter((c) => c.type === "date" || (c.type === "formula" && c.format === "date")).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </div> : <div data-testid="tpl-calendar">
    <div className="mb-2 flex items-center justify-between">
      <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Last month" className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100"><ChevronLeft className="h-5 w-5" /></button>
      <p className="text-[16px] font-bold text-slate-900">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
      <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month" className="grid h-10 w-10 place-items-center rounded-full hover:bg-slate-100"><ChevronRight className="h-5 w-5" /></button>
    </div>
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 text-[12px]">
      {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="bg-slate-50 py-1 text-center font-semibold text-slate-500">{d}</div>)}
      {days.map((d) => { const key = ymd(d), list = byDay.get(key) ?? [], inMonth = d.getMonth() === month.getMonth(); return <div key={key} className={`min-h-[78px] bg-white p-1 ${inMonth ? "" : "opacity-45"}`}>
        <button type="button" onClick={() => dateCol.type === "date" && setRowOpen(addRow({ [dateCol.id]: key }))} className={`mb-0.5 grid h-6 w-6 place-items-center rounded-full text-[12px] font-semibold ${key === today ? "text-white" : "text-slate-600 hover:bg-slate-100"}`} style={key === today ? { background: t.color } : undefined} aria-label={`Add on ${d.toDateString()}`}>{d.getDate()}</button>
        <div className="space-y-0.5">{list.slice(0, 3).map((r) => <button key={t.rows[r].id} type="button" onClick={() => setRowOpen(t.rows[r].id)} className="block w-full truncate rounded px-1 py-0.5 text-left text-[11.5px] font-semibold" style={{ background: `${t.color}1f`, color: t.color }}>{showCell(titleCol, t.rows[r].cells[titleCol.id] ?? null) || "Untitled"}</button>)}
          {list.length > 3 && <span className="block px-1 text-[11px] text-slate-500">+{list.length - 3} more</span>}</div>
      </div>; })}
    </div>
  </div>;

  // ── Cards ──
  const galleryView = <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="tpl-gallery">
    {order.map((r) => card(r, true))}
    <button type="button" onClick={() => setRowOpen(addRow())} className="grid min-h-[96px] place-items-center rounded-xl border-2 border-dashed border-slate-300 text-slate-500 hover:bg-slate-50"><span className="inline-flex items-center gap-1.5 font-semibold"><Plus className="h-4 w-4" />New</span></button>
  </div>;

  // ── List ──
  const chips = (r: number) => t.columns.filter((c) => c.id !== titleCol.id && ["select", "tags", "date", "rating", "checkbox"].includes(c.type) && t.rows[r].cells[c.id] !== undefined && t.rows[r].cells[c.id] !== null).slice(0, 3);
  const listView = <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white" data-testid="tpl-list">
    {order.map((r) => { const row = t.rows[r]; return <button key={row.id} type="button" onClick={() => setRowOpen(row.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50">
      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-900">{showCell(titleCol, row.cells[titleCol.id] ?? null) || "Untitled"}</span>
      <span className="hidden shrink-0 items-center gap-2 sm:flex">{chips(r).map((c) => <span key={c.id} className="text-[13px]"><CellShow col={c} row={row} r={r} k={k} accent={t.color} /></span>)}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" /></button>; })}
    <button type="button" onClick={() => setRowOpen(addRow())} className={`${btn} w-full justify-start rounded-none text-slate-600 hover:bg-slate-50`}><Plus className="h-4 w-4" />New</button>
  </div>;

  // ── Timeline ──
  const dateCols = t.columns.filter((c) => c.type === "date" || (c.type === "formula" && c.format === "date"));
  const bars = useMemo(() => timelineOf(t, view, order, k), [t, view, order, k]);
  const timelineView = !view.dateCol ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
    <p className="font-semibold">Show rows on a timeline by their dates</p>
    <select className={`${field} mx-auto mt-3 max-w-xs`} value="" onChange={(e) => setView({ ...view, dateCol: e.target.value })} aria-label="Starts"><option value="">Choose when it starts…</option>{dateCols.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </div> : (() => {
    const lo = bars.length ? dayNum(bars[0].start) - 1 : 0;
    const hi = bars.length ? Math.max(...bars.map((b) => dayNum(b.end))) + 2 : 1;
    const span = Math.max(7, hi - lo);
    const pct = (d: string) => ((dayNum(d) - lo) / span) * 100;
    const ticks = Array.from({ length: Math.min(8, Math.ceil(span / 7)) + 1 }, (_, i) => lo + Math.round((i * span) / Math.min(8, Math.ceil(span / 7))));
    const todayPct = ((dayNum(ymd(new Date())) - lo) / span) * 100;
    return <div data-testid="tpl-timeline">
      {!bars.length ? <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-500">No rows with a date to show.</p>
        : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="relative ml-28 h-7 border-b border-slate-100 text-[11px] text-slate-400 sm:ml-40">{ticks.map((d) => <span key={d} className="absolute top-1.5 -translate-x-1/2 whitespace-nowrap" style={{ left: `${((d - lo) / span) * 100}%` }}>{shortDay(new Date(d * dayMs).toISOString().slice(0, 10))}</span>)}</div>
          {bars.map((b) => { const row = t.rows[b.r]; const left = pct(b.start), width = Math.max(1.5, pct(b.end) - left + 100 / span); return <div key={row.id} className="flex items-center border-b border-slate-50 last:border-0">
            <span className="w-28 shrink-0 truncate px-2.5 py-2 text-[13px] font-semibold text-slate-700 sm:w-40">{showCell(titleCol, row.cells[titleCol.id] ?? null) || "Untitled"}</span>
            <span className="relative h-9 min-w-0 flex-1">{todayPct >= 0 && todayPct <= 100 && <i className="absolute bottom-0 top-0 w-px bg-rose-300" style={{ left: `${todayPct}%` }} />}
              <button type="button" onClick={() => setRowOpen(row.id)} className="absolute top-1.5 h-6 truncate rounded-md px-1.5 text-left text-[11.5px] font-bold text-white shadow-sm" style={{ left: `${left}%`, width: `${Math.min(width, 100 - left)}%`, background: t.color }}
                title={`${shortDay(b.start)}${b.end !== b.start ? ` – ${shortDay(b.end)}` : ""}`}>{b.end !== b.start ? `${shortDay(b.start)} – ${shortDay(b.end)}` : shortDay(b.start)}</button></span>
          </div>; })}
        </div>}
      {order.length > bars.length && <p className="mt-2 text-[13px] text-slate-500">{order.length - bars.length} without a date aren't shown.</p>}
    </div>;
  })();

  // ── Chart ──
  const chartChoices = t.columns.filter((c) => ["select", "tags", "checkbox", "text", "date", "rating"].includes(c.type) || (c.type === "formula" && c.format === "text"));
  const numberCols = t.columns.filter((c) => ["number", "money", "progress", "rating"].includes(c.type) || (c.type === "formula" && c.format !== "text" && c.format !== "date"));
  const chartRows = useMemo(() => chartBarsOf(t, view, order, k), [t, view, order, k]);
  const chartOfCol = t.columns.find((c) => c.id === view.chartOf);
  const chartView = !view.chartBy ? <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-slate-600">
    <p className="font-semibold">Chart rows by a column</p>
    <select className={`${field} mx-auto mt-3 max-w-xs`} value="" onChange={(e) => setView({ ...view, chartBy: e.target.value })} aria-label="Bars for"><option value="">Choose a column…</option>{chartChoices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </div> : (() => { const max = Math.max(1, ...chartRows.map((x) => x.value)); return <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4" data-testid="tpl-chart">
    {!chartRows.length && <p className="text-center text-slate-500">Nothing to chart yet.</p>}
    {chartRows.map((b) => <div key={b.label} className="flex items-center gap-3">
      <span className="w-24 shrink-0 truncate text-[13px] font-semibold text-slate-700 sm:w-36">{b.label}</span>
      <span className="h-6 min-w-0 flex-1 rounded-md bg-slate-100"><span className="block h-full rounded-md" style={{ width: `${(b.value / max) * 100}%`, background: b.color }} /></span>
      <span className="w-20 shrink-0 text-right text-[13px] font-bold tabular-nums text-slate-800">{chartOfCol ? showValue(b.value, chartOfCol.type === "money" ? "money" : chartOfCol.type === "formula" ? chartOfCol.format : "number") : b.value}</span>
    </div>)}
  </div>; })();
  const viewSettings = view.kind === "timeline" && view.dateCol ? <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
    <span>From</span><select className={`${field} w-auto py-1.5 text-[13px]`} value={view.dateCol} onChange={(e) => setView({ ...view, dateCol: e.target.value })} aria-label="Starts">{dateCols.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <span>to</span><select className={`${field} w-auto py-1.5 text-[13px]`} value={view.endCol ?? ""} onChange={(e) => setView({ ...view, endCol: e.target.value || undefined })} aria-label="Ends"><option value="">One day</option>{dateCols.filter((c) => c.id !== view.dateCol).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
  </div> : view.kind === "chart" && view.chartBy ? <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
    <span>Bars for</span><select className={`${field} w-auto py-1.5 text-[13px]`} value={view.chartBy} onChange={(e) => setView({ ...view, chartBy: e.target.value })} aria-label="Bars for">{chartChoices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <span>showing</span><select className={`${field} w-auto py-1.5 text-[13px]`} value={view.chartOf ?? ""} onChange={(e) => setView({ ...view, chartOf: e.target.value || undefined })} aria-label="Showing"><option value="">How many rows</option>{numberCols.map((c) => <option key={c.id} value={c.id}>Total {c.name}</option>)}</select>
  </div> : null;

  // ── A row, a column ──
  const row = t.rows.find((r) => r.id === rowOpen);
  const rowIdx = row ? t.rows.indexOf(row) : -1;
  const col = t.columns.find((c) => c.id === colOpen);
  const setCol = (c: TCol) => save({ columns: t.columns.map((x) => (x.id === c.id ? c : x)) });
  const delCol = (id: string) => {
    if (t.columns.length <= 1) return;
    save({ columns: t.columns.filter((c) => c.id !== id), rows: t.rows.map((r) => { const { [id]: _, ...rest } = r.cells; return { ...r, cells: rest }; }), views: t.views.map((v) => ({ ...v, ...(v.groupBy === id ? { groupBy: undefined } : {}), ...(v.dateCol === id ? { dateCol: undefined } : {}), ...(v.sort?.col === id ? { sort: undefined } : {}), ...(v.endCol === id ? { endCol: undefined } : {}), ...(v.chartBy === id ? { chartBy: undefined } : {}), ...(v.chartOf === id ? { chartOf: undefined } : {}), ...(v.filters?.some((f) => f.col === id) ? { filters: v.filters.filter((f) => f.col !== id) } : {}) })) });
    setColOpen(null);
  };
  const setType = (c: TCol, type: ColType) => {
    const next: TCol = { id: c.id, name: c.name, type };
    if (type === "select" || type === "tags") next.options = c.options?.length ? c.options : [...new Set(t.rows.map((r) => r.cells[c.id]).filter((v): v is string => typeof v === "string" && !!v))].slice(0, 12).map((name, i) => ({ name, color: OPTION_COLORS[i % OPTION_COLORS.length] }));
    if (type === "formula") { next.formula = c.formula ?? ""; next.format = c.format ?? "number"; }
    if (type === "button") next.button = { label: c.name, sets: [] };
    setCol(next);
  };

  const sums = t.summaries;
  const [sumOpen, setSumOpen] = useState<TSummary | null>(null);

  return <div className="space-y-4" data-testid="template-table">
    <header className="flex items-start gap-3">
      {onBack && <button type="button" onClick={onBack} aria-label="All your tables" className="-ml-1 mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100"><ChevronLeft className="h-6 w-6" /></button>}
      {!compact && <span className="mt-0.5 grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: t.color }}><TemplateIcon name={t.icon} className="h-6 w-6" /></span>}
      <input value={t.name} onChange={(e) => save({ name: e.target.value.slice(0, 80) })} aria-label="Table name" className={`min-w-0 flex-1 truncate bg-transparent py-1.5 ${compact ? "text-[19px]" : "text-[26px]"} font-extrabold leading-tight tracking-tight text-slate-900 outline-none focus:rounded-lg focus:bg-slate-50`} data-testid="tpl-name" />
      <button type="button" onClick={() => setMenu(true)} aria-label="Table options" className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100"><MoreHorizontal className="h-5 w-5" /></button>
    </header>

    {sums.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1" data-testid="tpl-summaries">
      {sums.map((s) => { const v = k.summary(s); return <button key={s.id} type="button" onClick={() => setSumOpen(s)} className="min-w-[8.5rem] shrink-0 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-sm">
        <span className="block text-[12px] font-semibold uppercase tracking-wide text-slate-500">{s.label}</span>
        <span className={`block text-[22px] font-extrabold tabular-nums ${typeof v === "number" && v < 0 ? "text-rose-600" : "text-slate-900"}`}>{showValue(v, s.format === "bar" ? "percent" : s.format)}</span>
      </button>; })}
      <button type="button" onClick={() => setSumOpen({ id: newTid("s"), label: "", formula: "=SUM()" })} aria-label="Add a total" className="grid w-12 shrink-0 place-items-center rounded-2xl border border-dashed border-slate-300 text-slate-500"><Plus className="h-4 w-4" /></button>
    </div>}

    <nav className="flex items-center gap-1 overflow-x-auto border-b border-slate-200" aria-label="Views">
      {t.views.map((v) => <button key={v.id} type="button" onClick={() => save({ viewId: v.id })} aria-current={v.id === view.id ? "page" : undefined}
        className={`-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-[14px] font-semibold ${v.id === view.id ? "text-slate-900" : "border-transparent text-slate-500"}`} style={v.id === view.id ? { borderColor: t.color } : undefined} data-testid={`tpl-view-${v.kind}`}>{VIEW_ICON[v.kind]}{v.name}</button>)}
      <button type="button" onClick={() => setAddingView(true)} aria-label="Add a view" className="ml-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" data-testid="tpl-add-view"><Plus className="h-4 w-4" /></button>
    </nav>

    <div className="flex flex-wrap items-center gap-2" data-testid="tpl-filter-bar">
      <label className="relative min-w-[10rem] flex-1 sm:max-w-xs"><span className="sr-only">Search this table</span><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-[14px] outline-none focus:border-violet-400" data-testid="tpl-search" /></label>
      <button type="button" onClick={() => setFiltering(true)} className={`${btn} min-h-9 ${filters.length ? "bg-violet-50 text-violet-800" : "text-slate-600 hover:bg-slate-100"}`} data-testid="tpl-filter"><Filter className="h-4 w-4" />Filter{filters.length ? ` (${filters.length})` : ""}</button>
      {filters.map((f, i) => { const c = t.columns.find((x) => x.id === f.col); const op = c ? filterOps(c).find((o) => o.op === f.op) : undefined; return c && <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 py-1 pl-2.5 pr-1 text-[12.5px] font-semibold text-slate-700">
        {c.name} {op?.label ?? f.op}{f.value ? ` ${f.value}` : ""}<button type="button" onClick={() => setFilters(filters.filter((_, j) => j !== i))} aria-label="Remove this filter" className="grid h-5 w-5 place-items-center rounded hover:bg-slate-200"><X className="h-3.5 w-3.5" /></button></span>; })}
      {(search || filters.length > 0) && <span className="text-[12.5px] text-slate-500">{order.length} of {t.rows.length}</span>}
    </div>
    {viewSettings}

    {view.kind === "table" ? tableView : view.kind === "board" ? boardView : view.kind === "calendar" ? calView : view.kind === "list" ? listView : view.kind === "timeline" ? timelineView : view.kind === "chart" ? chartView : galleryView}

    {filtering && <Sheet title="Filter" onClose={() => setFiltering(false)}>
      <div className="space-y-3" data-testid="tpl-filter-sheet">
        <p className="text-[13px] text-slate-500">This view shows only rows that match every filter. Other views keep their own.</p>
        {filters.map((f, i) => { const c = t.columns.find((x) => x.id === f.col) ?? t.columns[0]; const ops = filterOps(c); const op = ops.find((o) => o.op === f.op) ?? ops[0];
          const up = (p: Partial<TFilter>) => setFilters(filters.map((x, j) => (j === i ? { ...x, ...p } : x)));
          return <div key={i} className="space-y-2 rounded-xl border border-slate-200 p-2.5">
            <div className="flex gap-2"><select className={field} value={c.id} onChange={(e) => { const nc = t.columns.find((x) => x.id === e.target.value)!; up({ col: nc.id, op: filterOps(nc)[0].op, value: undefined }); }} aria-label="Column">{t.columns.filter((x) => x.type !== "button").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <button type="button" onClick={() => setFilters(filters.filter((_, j) => j !== i))} aria-label="Remove this filter" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button></div>
            <select className={field} value={op.op} onChange={(e) => up({ op: e.target.value as FilterOp })} aria-label="Match">{ops.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}</select>
            {op.needs === "choice" ? <select className={field} value={f.value ?? ""} onChange={(e) => up({ value: e.target.value || undefined })} aria-label="Value"><option value="">Choose…</option>{(c.options ?? []).map((o) => <option key={o.name} value={o.name}>{o.name}</option>)}</select>
              : op.needs === "date" ? <div className="flex gap-2"><input type="date" className={field} value={f.value && f.value !== "today" ? f.value : ""} onChange={(e) => up({ value: e.target.value || undefined })} aria-label="Date" />
                <button type="button" aria-pressed={f.value === "today"} onClick={() => up({ value: f.value === "today" ? undefined : "today" })} className={`${btn} shrink-0 ${f.value === "today" ? "bg-violet-700 text-white" : "bg-slate-100 text-slate-700"}`}>Today</button></div>
              : op.needs ? <input className={field} type={op.needs === "number" ? "number" : "text"} inputMode={op.needs === "number" ? "decimal" : undefined} value={f.value ?? ""} onChange={(e) => up({ value: e.target.value.slice(0, 100) || undefined })} aria-label="Value" /> : null}
          </div>; })}
        {filters.length < FILTER_LIMIT && <button type="button" onClick={() => { const c = t.columns[0]; setFilters([...filters, { col: c.id, op: filterOps(c)[0].op }]); }} className={`${btn} w-full bg-slate-100 text-slate-800`} data-testid="tpl-add-filter"><Plus className="h-4 w-4" />Add a filter</button>}
        {filters.length > 0 && <button type="button" onClick={() => setFilters([])} className={`${btn} w-full text-rose-700 hover:bg-rose-50`}>Clear all filters</button>}
      </div>
    </Sheet>}

    {row && <Sheet title={showCell(titleCol, row.cells[titleCol.id] ?? null) || "Row"} onClose={() => setRowOpen(null)}>
      <div className="space-y-3" data-testid="tpl-row-sheet">{t.columns.map((c) => <label key={c.id} className="block">
        <span className="mb-1 block text-[13px] font-semibold text-slate-600">{c.name}</span>
        {c.type === "button" ? <span className="flex"><RowButton rowId={row.id} c={c} /></span>
          : c.type === "formula" ? <div className="rounded-xl bg-slate-50 px-3 py-2.5"><CellShow col={c} row={row} r={rowIdx} k={k} accent={t.color} /></div>
          : c.type === "checkbox" ? <span className="flex h-10 items-center"><CellEdit col={c} value={row.cells[c.id] ?? null} set={(v) => setCell(row.id, c.id, v)} /></span>
          : <CellEdit col={c} value={row.cells[c.id] ?? null} set={(v) => setCell(row.id, c.id, v)} />}
      </label>)}</div>
      <button type="button" onClick={() => delRow(row.id)} className={`${btn} mt-5 w-full bg-rose-50 text-rose-700 hover:bg-rose-100`} data-testid="tpl-delete-row"><Trash2 className="h-4 w-4" />Delete row</button>
    </Sheet>}

    {col && <Sheet title="Column" onClose={() => setColOpen(null)}>
      <div className="space-y-4" data-testid="tpl-col-sheet">
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Name</span><input className={field} value={col.name} onChange={(e) => setCol({ ...col, name: e.target.value.slice(0, 60) || col.name })} /></label>
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Kind</span>
          <select className={field} value={col.type} onChange={(e) => setType(col, e.target.value as ColType)}>{COL_TYPES.map((x) => <option key={x.type} value={x.type}>{x.label}</option>)}</select></label>
        {(col.type === "select" || col.type === "tags") && <div><span className="mb-1 block text-[13px] font-semibold text-slate-600">{col.type === "tags" ? "Tags" : "Choices"}</span>
          <div className="space-y-2">{(col.options ?? []).map((o, i) => <div key={i} className="flex items-center gap-2">
            <input type="color" value={o.color} onChange={(e) => setCol({ ...col, options: col.options!.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)) })} className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200" aria-label="Color" />
            <input className={field} value={o.name} onChange={(e) => { const name = e.target.value.slice(0, 40); save({ columns: t.columns.map((x) => x.id === col.id ? { ...col, options: col.options!.map((y, j) => (j === i ? { ...y, name } : y)) } : x), rows: t.rows.map((r) => col.type === "tags" ? (tagsOf(r.cells[col.id] ?? null).includes(o.name) ? { ...r, cells: { ...r.cells, [col.id]: tagsOf(r.cells[col.id] ?? null).map((x) => (x === o.name ? name.replace(/,/g, " ") : x)).filter(Boolean).join(", ") || null } } : r) : (r.cells[col.id] === o.name ? { ...r, cells: { ...r.cells, [col.id]: name || null } } : r)) }); }} />
            <button type="button" onClick={() => setCol({ ...col, options: col.options!.filter((_, j) => j !== i) })} aria-label={`Remove ${o.name}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          </div>)}</div>
          <button type="button" onClick={() => setCol({ ...col, options: [...(col.options ?? []), { name: `Choice ${(col.options?.length ?? 0) + 1}`, color: OPTION_COLORS[(col.options?.length ?? 0) % OPTION_COLORS.length] }] })} className={`${btn} mt-2 text-violet-700 hover:bg-violet-50`}><Plus className="h-4 w-4" />Add a choice</button>
        </div>}
        {col.type === "button" && <div className="space-y-3" data-testid="tpl-button-settings">
          <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Button words</span><input className={field} value={col.button?.label ?? ""} onChange={(e) => setCol({ ...col, button: { label: e.target.value.slice(0, 30), sets: col.button?.sets ?? [] } })} placeholder="Mark done" /></label>
          <div><span className="mb-1 block text-[13px] font-semibold text-slate-600">When it's tapped</span>
            <SetsEditor sets={col.button?.sets ?? []} cols={t.columns} onChange={(sets) => setCol({ ...col, button: { label: col.button?.label || col.name, sets } })} /></div>
        </div>}
        {col.type === "formula" && <div className="space-y-3">
          <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Formula</span>
            <textarea className={`${field} font-mono text-[14px]`} rows={3} value={col.formula ?? ""} onChange={(e) => setCol({ ...col, formula: e.target.value.slice(0, 500) })} placeholder="=[Price]*[Qty]" data-testid="tpl-formula" /></label>
          <p className="text-[13px] leading-snug text-slate-500">Name other columns in [brackets]. Spreadsheet formulas work: =IF([Score]&gt;=90,"A","B"), =ROUND([Total]*0.08,2), =[Due]-TODAY().</p>
          <p className="flex flex-wrap gap-1.5">{t.columns.filter((c) => c.id !== col.id).map((c) => <button key={c.id} type="button" onClick={() => setCol({ ...col, formula: `${col.formula || "="}[${c.name}]` })} className="rounded-md bg-slate-100 px-2 py-1 text-[12.5px] font-semibold text-slate-700">[{c.name}]</button>)}</p>
          <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Show the answer as</span>
            <select className={field} value={col.format ?? "number"} onChange={(e) => setCol({ ...col, format: e.target.value as FormulaFormat })}>{FORMATS.map((x) => <option key={x.f} value={x.f}>{x.label}</option>)}</select></label>
          {t.rows[0] && <p className="rounded-xl bg-slate-50 px-3 py-2 text-[14px] text-slate-700">First row: <b><CellShow col={col} row={t.rows[0]} r={0} k={k} accent={t.color} /></b></p>}
        </div>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setView({ ...view, sort: { col: col.id } }); setColOpen(null); }} className={`${btn} bg-slate-100 text-slate-800`}><ArrowUp className="h-4 w-4" />Sort up</button>
          <button type="button" onClick={() => { setView({ ...view, sort: { col: col.id, desc: true } }); setColOpen(null); }} className={`${btn} bg-slate-100 text-slate-800`}><ArrowDown className="h-4 w-4" />Sort down</button>
        </div>
        {t.columns.length > 1 && <button type="button" onClick={() => delCol(col.id)} className={`${btn} w-full bg-rose-50 text-rose-700 hover:bg-rose-100`} data-testid="tpl-delete-col"><Trash2 className="h-4 w-4" />Delete column</button>}
      </div>
    </Sheet>}

    {sumOpen && <Sheet title="Total" onClose={() => setSumOpen(null)}>
      <div className="space-y-3">
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Label</span><input className={field} value={sumOpen.label} onChange={(e) => setSumOpen({ ...sumOpen, label: e.target.value.slice(0, 40) })} placeholder="Total spent" /></label>
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Formula</span><input className={`${field} font-mono`} value={sumOpen.formula} onChange={(e) => setSumOpen({ ...sumOpen, formula: e.target.value.slice(0, 500) })} placeholder="=SUM([Spent])" /></label>
        <p className="text-[13px] text-slate-500">[Column] means the whole column here: =SUM([Spent]), =AVERAGE([Score]), =COUNTIF([Status],"Done").</p>
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Show it as</span>
          <select className={field} value={sumOpen.format ?? "number"} onChange={(e) => setSumOpen({ ...sumOpen, format: e.target.value as FormulaFormat })}>{FORMATS.filter((x) => x.f !== "bar").map((x) => <option key={x.f} value={x.f}>{x.label}</option>)}</select></label>
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-[15px]">= <b>{showValue(k.summary(sumOpen), sumOpen.format)}</b></p>
        <div className="flex gap-2">
          {sums.some((s) => s.id === sumOpen.id) && <button type="button" onClick={() => { save({ summaries: sums.filter((s) => s.id !== sumOpen.id) }); setSumOpen(null); }} className={`${btn} bg-rose-50 text-rose-700`}><Trash2 className="h-4 w-4" />Remove</button>}
          <button type="button" disabled={!sumOpen.label.trim()} onClick={() => { save({ summaries: sums.some((s) => s.id === sumOpen.id) ? sums.map((s) => (s.id === sumOpen.id ? sumOpen : s)) : [...sums, sumOpen].slice(0, 8) }); setSumOpen(null); }} className={`${btn} flex-1 text-white disabled:opacity-50`} style={{ background: t.color }}>Save</button>
        </div>
      </div>
    </Sheet>}

    {addingView && <Sheet title="Add a view" onClose={() => setAddingView(false)}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{VIEW_KINDS.map((kind) => <button key={kind} type="button" data-testid={`tpl-new-view-${kind}`}
        onClick={() => { const dates = t.columns.filter((c) => c.type === "date"); const v: TView = { id: newTid("v"), name: VIEW_NAME[kind], kind, ...(kind === "board" ? { groupBy: t.columns.find((c) => c.type === "select")?.id } : {}), ...(kind === "calendar" || kind === "timeline" ? { dateCol: dates[0]?.id } : {}), ...(kind === "timeline" && dates[1] ? { endCol: dates[1].id } : {}), ...(kind === "chart" ? { chartBy: t.columns.find((c) => c.type === "select" || c.type === "tags" || c.type === "checkbox")?.id } : {}) }; save({ views: [...t.views, v].slice(0, 8), viewId: v.id }); setAddingView(false); }}
        className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 p-4 font-semibold text-slate-800 hover:bg-slate-50">{VIEW_ICON[kind]}{VIEW_NAME[kind]}</button>)}</div>
      {t.views.length > 1 && <button type="button" onClick={() => { const rest = t.views.filter((v) => v.id !== view.id); save({ views: rest, viewId: rest[0].id }); setAddingView(false); }} className={`${btn} mt-4 w-full bg-rose-50 text-rose-700`}><Trash2 className="h-4 w-4" />Remove the “{view.name}” view</button>}
    </Sheet>}

    {rulesOpen && <Sheet title="Automations" onClose={() => setRulesOpen(false)}>
      <div className="space-y-3" data-testid="tpl-rules">
        <p className="text-[13px] text-slate-500">When a cell is changed to a value, other cells in the same row change by themselves. Like: when Status becomes Done, set Finished to today.</p>
        {(t.rules ?? []).map((rule, i) => { const whenCols = t.columns.filter((c) => c.type !== "formula" && c.type !== "button"); const wc = whenCols.find((c) => c.id === rule.when.col) ?? whenCols[0];
          const upRule = (p: Partial<TRule>) => save({ rules: (t.rules ?? []).map((x, j) => (j === i ? { ...x, ...p } : x)) });
          return wc && <div key={rule.id} className="space-y-2 rounded-2xl border border-slate-200 p-2.5">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600"><b className="text-slate-800">When</b>
              <select className="min-h-10 rounded-xl border border-slate-200 bg-white px-2.5 text-[14px] text-slate-900" value={wc.id} onChange={(e) => { const nc = whenCols.find((x) => x.id === e.target.value)!; upRule({ when: { col: nc.id, is: nc.type === "checkbox" ? "@check" : nc.options?.[0]?.name ?? "@filled" }, then: rule.then.filter((x) => x.col !== nc.id) }); }} aria-label="When">{whenCols.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <span>becomes</span><ValuePick col={wc} value={rule.when.is} words={wc.type === "checkbox" ? ["@check", "@uncheck"] : ["@filled"]} onChange={(is) => upRule({ when: { ...rule.when, is } })} />
              <button type="button" onClick={() => save({ rules: (t.rules ?? []).filter((_, j) => j !== i) })} aria-label="Remove this automation" className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button></div>
            <SetsEditor sets={rule.then} cols={t.columns} exclude={wc.id} onChange={(then) => upRule({ then })} />
          </div>; })}
        {(t.rules?.length ?? 0) < RULE_LIMIT && <button type="button" onClick={() => { const wc = t.columns.find((c) => c.type === "select" || c.type === "checkbox") ?? t.columns.find((c) => c.type !== "formula" && c.type !== "button"); if (!wc) return; const target = t.columns.find((c) => c.id !== wc.id && c.type !== "formula" && c.type !== "button");
          save({ rules: [...(t.rules ?? []), { id: newTid("u"), when: { col: wc.id, is: wc.type === "checkbox" ? "@check" : wc.options?.[0]?.name ?? "@filled" }, then: target ? [{ col: target.id, to: firstTo(target) }] : [] }] }); }}
          className={`${btn} w-full bg-slate-100 text-slate-800`} data-testid="tpl-add-rule"><Plus className="h-4 w-4" />Add an automation</button>}
      </div>
    </Sheet>}

    {menu && <Sheet title={t.name} onClose={() => setMenu(false)}>
      <div className="space-y-2">
        <button type="button" onClick={() => { setMenu(false); setRulesOpen(true); }} className={`${btn} w-full justify-start bg-slate-100 text-slate-800`} data-testid="tpl-automations"><Plus className="h-4 w-4" />Automations{t.rules?.length ? ` (${t.rules.length})` : ""}</button>
        {!sums.length && <button type="button" onClick={() => { setMenu(false); setSumOpen({ id: newTid("s"), label: "", formula: "=SUM()" }); }} className={`${btn} w-full justify-start bg-slate-100 text-slate-800`}><Plus className="h-4 w-4" />Add a total</button>}
        <label className="block"><span className="mb-1 block text-[13px] font-semibold text-slate-600">Color</span><input type="color" value={t.color} onChange={(e) => save({ color: e.target.value })} className="h-11 w-full cursor-pointer rounded-xl border border-slate-200" /></label>
        {onDelete && <button type="button" onClick={() => { if (sure) { setMenu(false); onDelete(); } else setSure(true); }} className={`${btn} w-full ${sure ? "bg-rose-600 text-white" : "bg-rose-50 text-rose-700"}`} data-testid="tpl-delete-table"><Trash2 className="h-4 w-4" />{sure ? "Tap again to delete it and everything in it" : "Delete this table"}</button>}
      </div>
    </Sheet>}
  </div>;
}
