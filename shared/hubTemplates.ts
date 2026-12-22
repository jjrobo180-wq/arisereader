// Templates: Notion-style tables with formulas, offered in the Plugin Store next to Premium plugins and Mini
// plugins (the owner named them, Dec 1, 2026), in LifeHub, FamilyHub and WorkHub.
//
// A template is DATA, not code: its columns, starting rows, views and totals. The app already knows how to
// show every part (client/src/components/templates/), and formulas are worked out by Arise Sheets' formula
// engine (shared/office/formula.ts, about 140 Excel-style functions), so a new template is added on the
// server (server/hubTemplates.ts) and reaches everyone the next time they open the gallery, with no app update.
//
// Adding a template gives you your own copy (a TableDoc), saved with the hub (family.tables in LifeHub and
// FamilyHub, workspace.tables in WorkHub). You can change anything in it; the template itself never changes.
//
// Formulas name columns in square brackets, like Notion and Excel tables:
//  - a formula column works on its own row:  =[Budgeted]-[Spent]
//  - a total works on the whole column:      =SUM([Spent]),  =COUNTIF([Status],"Done")/COUNTA([Task])
import { E, colName, dateToSerial, evalFormula, formatDate, fromSerial, isErr, numToText, parseDateText, type EvalCtx, type Scalar } from "./office/formula";

export type ColType = "text" | "number" | "money" | "date" | "checkbox" | "select" | "progress" | "formula" | "tags" | "url" | "email" | "phone" | "rating" | "button";
/** How a formula's answer is shown. "bar" is a progress bar for an answer from 0 to 1. */
export type FormulaFormat = "number" | "money" | "percent" | "date" | "text" | "bar";
export type TOption = { name: string; color: string };
/** What a button or an automation does to one cell (step 4, Dec 22, 2026): a value, or "@today", "@check",
 *  "@uncheck", "@clear", "@plus1" (add 1). */
export type TSet = { col: string; to: string };
/** An automation: when a column is changed to a value ("@check", "@uncheck" or "@filled" too), set other cells. */
export type TRule = { id: string; when: { col: string; is: string }; then: TSet[] };
export type TCol = { id: string; name: string; type: ColType; options?: TOption[]; formula?: string; format?: FormulaFormat; decimals?: number;
  /** A button column: its words and what it does to the row. */
  button?: { label: string; sets: TSet[] } };
export type CellValue = string | number | boolean | null;
export type TRow = { id: string; cells: Record<string, CellValue> };
export type ViewKind = "table" | "board" | "calendar" | "gallery" | "list" | "timeline" | "chart";
/** A filter on a view: rows whose column matches (step 2, Dec 22, 2026). */
export type FilterOp = "is" | "not" | "has" | "lacks" | "empty" | "filled" | "gt" | "lt" | "checked" | "unchecked";
export type TFilter = { col: string; op: FilterOp; value?: string };
export type TView = {
  id: string; name: string; kind: ViewKind; groupBy?: string; dateCol?: string; sort?: { col: string; desc?: boolean };
  /** Timeline: the date it ends (dateCol is the start). */
  endCol?: string;
  /** Chart: bars for each value of a column, counting rows or adding up a number column. */
  chartBy?: string; chartOf?: string;
  /** Only the rows that match every filter. */
  filters?: TFilter[];
};
export type TSummary = { id: string; label: string; formula: string; format?: FormulaFormat };

/** A template as the gallery offers it. */
export type HubTemplateDef = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** A lucide icon name, looked up on the page (the gallery's own icon set). */
  icon: string;
  color: string;
  /** Its shelf in the gallery. */
  category: string;
  /** The hubs it fits best: shown first there. Every template is offered in every hub. */
  hubs: ("life" | "family" | "work")[];
  columns: TCol[];
  rows: TRow[];
  views: TView[];
  summaries: TSummary[];
  /** Automations a copy starts with (step 4). */
  rules?: TRule[];
  /** Raised when the template is changed on the server. Copies already made keep their own version. */
  version: number;
  /** Who made it. "Arise" for the gallery's own (the starters and any the admin adds); the gallery shows "Made by Arise". */
  by?: string;
};

/** Your own copy of a template. */
export type TableDoc = {
  id: string;
  templateId?: string;
  name: string;
  icon: string;
  color: string;
  columns: TCol[];
  rows: TRow[];
  views: TView[];
  viewId: string;
  summaries: TSummary[];
  /** Automations, run when a cell is changed (step 4). */
  rules?: TRule[];
  createdAt: number;
  updatedAt: number;
};

export const TEMPLATE_LIMITS = { columns: 30, rows: 1000, views: 8, summaries: 8, options: 30, tables: 60, templates: 300, text: 2000 };
export const COL_TYPES: { type: ColType; label: string }[] = [
  { type: "text", label: "Text" }, { type: "number", label: "Number" }, { type: "money", label: "Money" }, { type: "date", label: "Date" },
  { type: "checkbox", label: "Checkbox" }, { type: "select", label: "Dropdown" }, { type: "progress", label: "Progress" }, { type: "formula", label: "Formula" },
  { type: "tags", label: "Tags (pick several)" }, { type: "rating", label: "Stars" }, { type: "url", label: "Link" }, { type: "email", label: "Email" }, { type: "phone", label: "Phone" },
  { type: "button", label: "Button" },
];
export const RULE_LIMIT = 10, SETS_LIMIT = 4;
/** Words a tag can't have: tags are kept as one text, "a, b". */
export const tagsOf = (v: CellValue): string[] => (typeof v === "string" && v ? v.split(",").map((x) => x.trim()).filter(Boolean) : []);
export const FILTER_LIMIT = 5;
export const OPTION_COLORS = ["#64748b", "#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#db2777", "#0891b2"];

export const newTid = (p = "t") => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const s = (v: unknown, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").slice(0, max) : "");
const id = (v: unknown) => s(v, 40).replace(/[^\w-]/g, "");
const color = (v: unknown, d = "#6d28d9") => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const TYPES = new Set<ColType>(COL_TYPES.map((t) => t.type));
const FORMATS = new Set<FormulaFormat>(["number", "money", "percent", "date", "text", "bar"]);
const KINDS = new Set<ViewKind>(["table", "board", "calendar", "gallery", "list", "timeline", "chart"]);
const OPS = new Set<FilterOp>(["is", "not", "has", "lacks", "empty", "filled", "gt", "lt", "checked", "unchecked"]);

// ─── Cleaning (what comes from the server or a saved hub is made safe) ──────
function cleanCols(raw: unknown): TCol[] {
  const out: TCol[] = [];
  const seen = new Set<string>();
  for (const c of Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.columns) : []) {
    const cid = id((c as any)?.id), name = s((c as any)?.name, 60).trim(), type = (c as any)?.type as ColType;
    if (!cid || !name || seen.has(cid) || !TYPES.has(type)) continue;
    seen.add(cid);
    const col: TCol = { id: cid, name, type };
    if (type === "select" || type === "tags") col.options = (Array.isArray((c as any).options) ? (c as any).options : []).slice(0, TEMPLATE_LIMITS.options)
      .map((o: any, i: number) => ({ name: s(typeof o === "string" ? o : o?.name, 40).trim(), color: color(o?.color, OPTION_COLORS[i % OPTION_COLORS.length]) })).filter((o: TOption) => o.name);
    if (type === "formula") { col.formula = s((c as any).formula, 500); if (FORMATS.has((c as any).format)) col.format = (c as any).format; }
    const d = Number((c as any).decimals);
    if (Number.isInteger(d) && d >= 0 && d <= 6) col.decimals = d;
    if (type === "button") col.button = { label: s((c as any).button?.label, 30).trim() || name, sets: Array.isArray((c as any).button?.sets) ? (c as any).button.sets : [] };
    out.push(col);
  }
  // A button's sets point at columns that are there (cleaned once every column is known).
  for (const col of out) if (col.button) col.button.sets = cleanSets(col.button.sets, out);
  return out;
}
/** Sets made safe: a column that holds data, and a value that column can take (or one of the @ words). */
function cleanSets(raw: unknown, cols: TCol[]): TSet[] {
  const out: TSet[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const col = cols.find((c) => c.id === (x as any)?.col);
    if (!col || col.type === "formula" || col.type === "button" || out.some((o) => o.col === col.id)) continue;
    const to = s((x as any)?.to, 100);
    if (!to) continue;
    if (to.startsWith("@")) { if (setWordsFor(col).includes(to)) out.push({ col: col.id, to }); continue; }
    const v = cleanCell(col, to);
    if (v !== null) out.push({ col: col.id, to: String(v) });
    if (out.length >= SETS_LIMIT) break;
  }
  return out;
}
/** The @ words a column can be set to. */
export function setWordsFor(col: TCol): string[] {
  switch (col.type) {
    case "date": return ["@today", "@clear"];
    case "checkbox": return ["@check", "@uncheck"];
    case "number": case "money": case "progress": case "rating": return ["@plus1", "@clear"];
    case "formula": case "button": return [];
    default: return ["@clear"];
  }
}
function rulesOf(raw: unknown, cols: TCol[]): { rules?: TRule[] } {
  const rules: TRule[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, RULE_LIMIT) : []) {
    const col = cols.find((c) => c.id === (x as any)?.when?.col);
    if (!col || col.type === "formula" || col.type === "button") continue;
    const is = s((x as any)?.when?.is, 100);
    if (!is) continue;
    const then = cleanSets((x as any)?.then, cols).filter((t) => t.col !== col.id);
    if (!then.length) continue;
    rules.push({ id: id((x as any)?.id) || newTid("u"), when: { col: col.id, is }, then });
  }
  return rules.length ? { rules } : {};
}
/** A row after a button or an automation: each set applied ("today" is the person's own day). */
export function applySets(row: TRow, sets: readonly TSet[], cols: readonly TCol[], today: string): TRow {
  const cells = { ...row.cells };
  for (const st of sets) {
    const col = cols.find((c) => c.id === st.col);
    if (!col || col.type === "formula" || col.type === "button" || !st.to) continue;
    let v: CellValue;
    if (st.to === "@today") v = col.type === "date" ? today : null;
    else if (st.to === "@check") v = true;
    else if (st.to === "@uncheck") v = false;
    else if (st.to === "@clear") v = null;
    else if (st.to === "@plus1") v = cleanCell(col, (Number(cells[col.id]) || 0) + 1);
    else v = cleanCell(col, st.to);
    if (v === null) delete cells[col.id]; else cells[col.id] = v;
  }
  return { ...row, cells };
}
/** Whether a cell's value is what a rule waits for. */
export function ruleMatches(col: TCol, v: CellValue, is: string): boolean {
  if (is === "@check") return v === true;
  if (is === "@uncheck") return v !== true;
  if (is === "@filled") return v !== null && v !== undefined && v !== "" && v !== false;
  if (col.type === "tags") return tagsOf(v).includes(is);
  return v !== null && v !== undefined && String(v) === is;
}
/** After a change to a row: every automation whose column changed to its value, in order, once each. */
export function runRules(before: TRow, after: TRow, cols: readonly TCol[], rules: readonly TRule[] | undefined, today: string): TRow {
  let row = after;
  for (const rule of rules ?? []) {
    const col = cols.find((c) => c.id === rule.when.col);
    if (!col) continue;
    const was = before.cells[col.id] ?? null, now = row.cells[col.id] ?? null;
    if (String(was) === String(now) || !ruleMatches(col, now, rule.when.is) || ruleMatches(col, was, rule.when.is)) continue;
    row = applySets(row, rule.then, cols, today);
  }
  return row;
}
function cleanCell(col: TCol, v: unknown): CellValue {
  if (v === null || v === undefined || v === "") return null;
  switch (col.type) {
    case "number": case "money": case "progress": { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) ? (col.type === "progress" ? Math.max(0, Math.min(100, n)) : n) : null; }
    case "checkbox": return v === true || v === "true" || v === 1;
    case "rating": { const n = Math.round(typeof v === "number" ? v : Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(5, n)) || null : null; }
    case "tags": { const list = [...new Set((Array.isArray(v) ? v.map(String) : tagsOf(s(v, TEMPLATE_LIMITS.text))).map((x) => x.replace(/,/g, " ").trim().slice(0, 40)).filter(Boolean))].slice(0, 12); return list.length ? list.join(", ") : null; }
    case "url": { const t = s(v, 500).trim(); if (!t) return null; try { const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.toString() : null; } catch { return null; } }
    case "email": { const t = s(v, 200).trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? t : null; }
    case "phone": { const t = s(v, 40).replace(/[^\d+()\-. ]/g, "").trim(); return t.replace(/\D/g, "").length >= 3 ? t : null; }
    case "date": { const t = s(v, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : null; }
    case "formula": case "button": return null;
    default: return s(v, TEMPLATE_LIMITS.text);
  }
}
function cleanRows(raw: unknown, cols: TCol[]): TRow[] {
  const out: TRow[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.rows) : []) {
    const rid = id((r as any)?.id) || newTid("r");
    if (seen.has(rid)) continue;
    seen.add(rid);
    const cells: Record<string, CellValue> = {};
    const src = (r as any)?.cells && typeof (r as any).cells === "object" ? (r as any).cells : {};
    for (const c of cols) { const v = cleanCell(c, src[c.id]); if (v !== null) cells[c.id] = v; }
    out.push({ id: rid, cells });
  }
  return out;
}
function cleanViews(raw: unknown, cols: TCol[]): TView[] {
  const has = (c: unknown) => cols.some((x) => x.id === c);
  const out: TView[] = [];
  for (const v of Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.views) : []) {
    const kind = (v as any)?.kind as ViewKind;
    if (!KINDS.has(kind)) continue;
    const view: TView = { id: id((v as any).id) || newTid("v"), name: s((v as any).name, 40) || kind[0].toUpperCase() + kind.slice(1), kind };
    if (has((v as any).groupBy)) view.groupBy = (v as any).groupBy;
    if (has((v as any).dateCol)) view.dateCol = (v as any).dateCol;
    if (has((v as any).sort?.col)) view.sort = { col: (v as any).sort.col, ...((v as any).sort.desc ? { desc: true } : {}) };
    if (has((v as any).endCol)) view.endCol = (v as any).endCol;
    if (has((v as any).chartBy)) view.chartBy = (v as any).chartBy;
    if (has((v as any).chartOf)) view.chartOf = (v as any).chartOf;
    const filters = (Array.isArray((v as any).filters) ? (v as any).filters : []).filter((f: any) => has(f?.col) && OPS.has(f?.op)).slice(0, FILTER_LIMIT)
      .map((f: any): TFilter => ({ col: f.col, op: f.op, ...(typeof f.value === "string" && f.value ? { value: s(f.value, 100) } : {}) }));
    if (filters.length) view.filters = filters;
    out.push(view);
  }
  return out.length ? out : [{ id: "v-table", name: "Table", kind: "table" }];
}
function cleanSummaries(raw: unknown): TSummary[] {
  return (Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.summaries) : [])
    .map((x: any) => ({ id: id(x?.id) || newTid("s"), label: s(x?.label, 40).trim(), formula: s(x?.formula, 500), ...(FORMATS.has(x?.format) ? { format: x.format as FormulaFormat } : {}) }))
    .filter((x) => x.label && x.formula);
}

export function cleanTemplateDef(raw: unknown): HubTemplateDef | null {
  const r: any = raw && typeof raw === "object" ? raw : null;
  if (!r) return null;
  const tid = id(r.id), name = s(r.name, 60).trim();
  const columns = cleanCols(r.columns);
  if (!tid || !name || !columns.length) return null;
  const hubs = (Array.isArray(r.hubs) ? r.hubs : []).filter((h: unknown): h is "life" | "family" | "work" => h === "life" || h === "family" || h === "work");
  return {
    id: tid, name, tagline: s(r.tagline, 120), description: s(r.description, 600), icon: s(r.icon, 40).replace(/[^A-Za-z0-9]/g, "") || "Table",
    color: color(r.color), category: s(r.category, 40) || "Everyday", hubs: hubs.length ? hubs : ["life", "family", "work"],
    columns, rows: cleanRows(r.rows, columns), views: cleanViews(r.views, columns), summaries: cleanSummaries(r.summaries), ...rulesOf(r.rules, columns),
    version: Number.isInteger(r.version) && r.version > 0 ? r.version : 1,
    ...(s(r.by, 40).trim() ? { by: s(r.by, 40).trim() } : {}),
  };
}
export const cleanTemplateDefs = (raw: unknown): HubTemplateDef[] => {
  const out: HubTemplateDef[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.templates) : []) { const t = cleanTemplateDef(x); if (t && !out.some((o) => o.id === t.id)) out.push(t); }
  return out;
};

export function cleanTable(raw: unknown): TableDoc | null {
  const r: any = raw && typeof raw === "object" ? raw : null;
  if (!r) return null;
  const tid = id(r.id), columns = cleanCols(r.columns);
  if (!tid || !columns.length) return null;
  const views = cleanViews(r.views, columns);
  const at = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : Date.now());
  return {
    id: tid, ...(id(r.templateId) ? { templateId: id(r.templateId) } : {}), name: s(r.name, 80).trim() || "Untitled", icon: s(r.icon, 40).replace(/[^A-Za-z0-9]/g, "") || "Table", color: color(r.color),
    columns, rows: cleanRows(r.rows, columns), views, viewId: views.some((v) => v.id === r.viewId) ? r.viewId : views[0].id, summaries: cleanSummaries(r.summaries), ...rulesOf(r.rules, columns),
    createdAt: at(r.createdAt), updatedAt: at(r.updatedAt),
  };
}
export const cleanTables = (raw: unknown): TableDoc[] => {
  const out: TableDoc[] = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, TEMPLATE_LIMITS.tables) : []) { const t = cleanTable(x); if (t && !out.some((o) => o.id === t.id)) out.push(t); }
  return out;
};

/** Your own copy of a template: every row gets a new id, so two copies never share rows. */
export function tableFromTemplate(t: HubTemplateDef, now = Date.now()): TableDoc {
  const views = t.views.map((v) => ({ ...v }));
  return {
    id: newTid("tb"), templateId: t.id, name: t.name, icon: t.icon, color: t.color,
    columns: t.columns.map((c) => ({ ...c, ...(c.options ? { options: c.options.map((o) => ({ ...o })) } : {}) })),
    rows: t.rows.map((r) => ({ id: newTid("r"), cells: { ...r.cells } })),
    views, viewId: views[0]?.id ?? "v-table", summaries: t.summaries.map((x) => ({ ...x })), ...(t.rules?.length ? { rules: t.rules.map((x) => ({ ...x, then: x.then.map((y) => ({ ...y })) })) } : {}), createdAt: now, updatedAt: now,
  };
}
/** A table made in the admin's plugin builder (client/src/components/admin/AdminPluginBuilder.tsx) as a template for
 *  the Plugin Store: its design and starting rows, with the store's words (Dec 22, 2026). */
export function templateFromTable(id: string, table: TableDoc, meta: { tagline: string; description: string; category: string; hubs: ("life" | "family" | "work")[] }) {
  return {
    id, name: table.name, tagline: meta.tagline, description: meta.description, icon: table.icon, color: table.color, category: meta.category || "Everyday",
    hubs: meta.hubs.length ? meta.hubs : (["life", "family", "work"] as ("life" | "family" | "work")[]), columns: table.columns, rows: table.rows, views: table.views, summaries: table.summaries, ...(table.rules?.length ? { rules: table.rules } : {}),
  };
}
/** An empty table to start from scratch. */
export function blankTable(now = Date.now()): TableDoc {
  const cols: TCol[] = [{ id: "c-name", name: "Name", type: "text" }, { id: "c-status", name: "Status", type: "select", options: [{ name: "To do", color: "#64748b" }, { name: "Doing", color: "#2563eb" }, { name: "Done", color: "#16a34a" }] }, { id: "c-date", name: "Date", type: "date" }];
  return { id: newTid("tb"), name: "Untitled table", icon: "Table", color: "#6d28d9", columns: cols, rows: [{ id: newTid("r"), cells: {} }],
    views: [{ id: "v-table", name: "Table", kind: "table" }, { id: "v-board", name: "Board", kind: "board", groupBy: "c-status" }], viewId: "v-table", summaries: [], createdAt: now, updatedAt: now };
}

// ─── Formulas ────────────────────────────────────────────────────────────────
// Each column is a spreadsheet column (A, B, C…) and each row a spreadsheet row, so the formula engine reads the
// table like a sheet. [Name] becomes that column's cell in the same row, or the whole column in a total.
const colIndexOf = (cols: TCol[], name: string) => {
  const n = name.trim().toLowerCase();
  return cols.findIndex((c) => c.name.trim().toLowerCase() === n || c.id.toLowerCase() === n);
};
/** A formula with [Column] names put in as A1-style cells (row = the row's index), or as whole columns (row = null). Text in quotes is left alone. */
export function toSheetFormula(formula: string, cols: TCol[], row: number | null, rowCount: number): string | null {
  const f = formula.trim().replace(/^=?/, "=");
  let bad = false;
  const out = f.split(/("(?:[^"]|"")*")/).map((part, i) => i % 2 ? part : part.replace(/\[([^\]]{1,60})\]/g, (_, name: string) => {
    const k = colIndexOf(cols, name);
    if (k < 0) { bad = true; return "#REF!"; }
    const L = colName(k);
    return row === null ? `${L}1:${L}${Math.max(1, rowCount)}` : `${L}${row + 1}`;
  })).join("");
  return bad ? null : out;
}

/** A cell as the formula engine sees it: numbers, dates as day numbers, true/false, text. */
function engineValue(col: TCol, v: CellValue): Scalar {
  if (v === null || v === undefined) return col.type === "checkbox" ? false : null;
  if (col.type === "date") return typeof v === "string" ? parseDateText(v) : null;
  if (col.type === "rating") return typeof v === "number" ? v : null;
  return v as Scalar;
}

export type Computed = { cell(rowIdx: number, colId: string): Scalar; summary(sm: TSummary): Scalar };
/** Works out every formula in a table, each cell once (and a formula that refers to itself shows #CYCLE!). */
export function computeTable(t: Pick<TableDoc, "columns" | "rows">, now = new Date()): Computed {
  const cols = t.columns, rows = t.rows;
  const memo = new Map<string, Scalar>();
  const busy = new Set<string>();
  const valueAt = (r: number, c: number): Scalar => {
    const col = cols[c], row = rows[r];
    if (!col || !row) return null;
    if (col.type !== "formula") return engineValue(col, row.cells[col.id] ?? null);
    const key = `${r}:${c}`;
    if (memo.has(key)) return memo.get(key)!;
    if (busy.has(key)) return E.CYCLE;
    busy.add(key);
    const f = col.formula ? toSheetFormula(col.formula, cols, r, rows.length) : null;
    const v = !col.formula ? null : f === null ? E.REF : evalFormula(f, ctxAt(r, c));
    busy.delete(key);
    memo.set(key, v);
    return v;
  };
  const ctxAt = (r: number, c: number): EvalCtx => ({
    cell: (sheet, rr, cc) => (sheet ? E.REF : valueAt(rr, cc)),
    bounds: (sheet) => (sheet ? null : { rows: rows.length, cols: cols.length }),
    here: { r, c }, now, rand: () => 0.5,
  });
  return {
    cell: (r, colId) => valueAt(r, cols.findIndex((c) => c.id === colId)),
    summary: (sm) => {
      const f = toSheetFormula(sm.formula, cols, null, rows.length);
      return f === null ? E.REF : evalFormula(f, ctxAt(0, 0));
    },
  };
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A formula's answer (or a total) as words on the screen. */
export function showValue(v: Scalar, format?: FormulaFormat, decimals?: number): string {
  if (v === null || v === "") return "";
  if (isErr(v)) return v.err;
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") {
    switch (format) {
      case "money": return money(v);
      case "percent": case "bar": return `${(v * 100).toFixed(decimals ?? 0)}%`;
      case "date": return formatDate(v, "mmm d, yyyy");
      case "text": return numToText(v);
      default: return decimals !== undefined ? v.toFixed(decimals) : numToText(Math.round(v * 100) / 100);
    }
  }
  return String(v);
}
/** A stored cell as words on the screen (for the board, the calendar and cards). */
export function showCell(col: TCol, v: CellValue): string {
  if (v === null || v === undefined || v === "") return "";
  if (col.type === "money" && typeof v === "number") return money(v);
  if (col.type === "progress" && typeof v === "number") return `${Math.round(v)}%`;
  if (col.type === "checkbox") return v ? "Yes" : "No";
  if (col.type === "date" && typeof v === "string") { const n = parseDateText(v); return n === null ? v : formatDate(n, "mmm d, yyyy"); }
  if (col.type === "number" && typeof v === "number") return col.decimals !== undefined ? v.toFixed(col.decimals) : numToText(v);
  if (col.type === "rating" && typeof v === "number") return "★".repeat(v) + "☆".repeat(5 - v);
  if (col.type === "url" && typeof v === "string") return v.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  return String(v);
}

// ─── Filters, search, timeline and chart (step 2, Dec 22, 2026) ─────────────
/** The filters each kind of column offers, in plain words. */
export function filterOps(col: TCol): { op: FilterOp; label: string; needs?: "text" | "number" | "date" | "choice" }[] {
  switch (col.type) {
    case "checkbox": return [{ op: "checked", label: "is ticked" }, { op: "unchecked", label: "is not ticked" }];
    case "select": return [{ op: "is", label: "is", needs: "choice" }, { op: "not", label: "is not", needs: "choice" }, { op: "empty", label: "is empty" }, { op: "filled", label: "is not empty" }];
    case "tags": return [{ op: "has", label: "has", needs: "choice" }, { op: "lacks", label: "doesn't have", needs: "choice" }, { op: "empty", label: "is empty" }, { op: "filled", label: "is not empty" }];
    case "number": case "money": case "progress": case "rating": return [{ op: "gt", label: "is more than", needs: "number" }, { op: "lt", label: "is less than", needs: "number" }, { op: "is", label: "is", needs: "number" }, { op: "empty", label: "is empty" }, { op: "filled", label: "is not empty" }];
    case "date": return [{ op: "lt", label: "is before", needs: "date" }, { op: "gt", label: "is after", needs: "date" }, { op: "is", label: "is on", needs: "date" }, { op: "empty", label: "is empty" }, { op: "filled", label: "is not empty" }];
    default: return [{ op: "has", label: "contains", needs: "text" }, { op: "lacks", label: "doesn't contain", needs: "text" }, { op: "is", label: "is", needs: "text" }, { op: "empty", label: "is empty" }, { op: "filled", label: "is not empty" }];
  }
}
/** Whether a row passes one filter. A date filter's value "today" means today. */
export function rowMatches(t: Pick<TableDoc, "columns" | "rows">, r: number, f: TFilter, k: Computed, now = new Date()): boolean {
  const col = t.columns.find((c) => c.id === f.col);
  if (!col) return true;
  const raw: Scalar = col.type === "formula" ? k.cell(r, col.id) : (t.rows[r].cells[col.id] ?? null) as Scalar;
  const empty = raw === null || raw === "" || isErr(raw) || (col.type === "checkbox" && !raw);
  const want = (f.value ?? "").trim();
  if (f.op === "empty") return empty;
  if (f.op === "filled") return !empty;
  if (f.op === "checked") return raw === true;
  if (f.op === "unchecked") return raw !== true;
  if (col.type === "tags" && (f.op === "has" || f.op === "lacks")) { const has = tagsOf(raw as CellValue).some((x) => x.toLowerCase() === want.toLowerCase()); return f.op === "has" ? has : !has; }
  if (col.type === "date" || (col.type === "formula" && col.format === "date")) {
    const day = rowDate(t, r, col.id, k);
    const target = want === "today" ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}` : want;
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return false;
    return f.op === "lt" ? day < target : f.op === "gt" ? day > target : day === target;
  }
  if (f.op === "gt" || f.op === "lt" || (f.op === "is" && ["number", "money", "progress", "rating"].includes(col.type))) {
    const n = Number(want), v = typeof raw === "number" ? raw : Number(raw);
    if (!want || !Number.isFinite(n) || empty || !Number.isFinite(v)) return false;
    return f.op === "gt" ? v > n : f.op === "lt" ? v < n : v === n;
  }
  const text = (col.type === "formula" ? showValue(raw, col.format, col.decimals) : String(raw ?? "")).toLowerCase();
  const w = want.toLowerCase();
  if (f.op === "is") return text === w;
  if (f.op === "not") return text !== w;
  if (f.op === "has") return !w || text.includes(w);
  if (f.op === "lacks") return !w || !text.includes(w);
  return true;
}
/** The rows a view shows, in its order: sorted, then only those passing every filter and matching the search. */
export function visibleRows(t: Pick<TableDoc, "columns" | "rows">, view: TView, k: Computed, search = "", now = new Date()): number[] {
  const q = search.trim().toLowerCase();
  return sortedRows(t, view.sort, k).filter((r) => (view.filters ?? []).every((f) => rowMatches(t, r, f, k, now))
    && (!q || t.columns.some((c) => (c.type === "formula" ? showValue(k.cell(r, c.id), c.format, c.decimals) : showCell(c, t.rows[r].cells[c.id] ?? null)).toLowerCase().includes(q))));
}
/** A chart view's bars: one for each value of its column (each tag counts once), counting rows or adding up a number column. */
export function chartBarsOf(t: Pick<TableDoc, "columns" | "rows">, view: TView, rows: number[], k: Computed): { label: string; color: string; value: number }[] {
  const by = t.columns.find((c) => c.id === view.chartBy);
  if (!by) return [];
  const of = t.columns.find((c) => c.id === view.chartOf);
  const out = new Map<string, number>();
  const order: string[] = by.type === "select" || by.type === "tags" ? (by.options ?? []).map((o) => o.name) : by.type === "checkbox" ? ["Yes", "No"] : [];
  for (const o of order) out.set(o, 0);
  for (const r of rows) {
    const v = by.type === "formula" ? showValue(k.cell(r, by.id), by.format, by.decimals) : t.rows[r].cells[by.id] ?? null;
    const keys = by.type === "tags" ? tagsOf(v as CellValue) : by.type === "checkbox" ? [v ? "Yes" : "No"] : by.type === "date" && typeof v === "string" ? [v.slice(0, 7)] : [v === null || v === "" ? "None" : showCell(by, v as CellValue)];
    const add = of ? Number(of.type === "formula" ? k.cell(r, of.id) : t.rows[r].cells[of.id]) || 0 : 1;
    for (const key of keys.length ? keys : ["None"]) out.set(key, (out.get(key) ?? 0) + add);
  }
  const color = (label: string, i: number) => by.options?.find((o) => o.name === label)?.color ?? OPTION_COLORS[i % OPTION_COLORS.length];
  const list = [...out.entries()].map(([label, value], i) => ({ label, value: Math.round(value * 100) / 100, color: color(label, i) }));
  return (by.type === "date" ? list.sort((a, b) => a.label.localeCompare(b.label)) : list).slice(0, 40);
}
/** A timeline view's bars: each row from its start date to its end date (or one day), with the days it covers. */
export function timelineOf(t: Pick<TableDoc, "columns" | "rows">, view: TView, rows: number[], k: Computed): { r: number; start: string; end: string }[] {
  if (!view.dateCol) return [];
  const out: { r: number; start: string; end: string }[] = [];
  for (const r of rows) {
    const start = rowDate(t, r, view.dateCol, k);
    if (!start) continue;
    const end = view.endCol ? rowDate(t, r, view.endCol, k) : null;
    out.push({ r, start, end: end && end >= start ? end : start });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** A board's columns: one per dropdown choice (or Yes/No, or each answer of a formula), then "None". */
export function boardGroups(t: Pick<TableDoc, "columns" | "rows">, colId: string, computed?: Computed): { key: string; label: string; color: string; rows: number[] }[] {
  const col = t.columns.find((c) => c.id === colId);
  if (!col) return [];
  const keyOf = (r: number): string => {
    if (col.type === "formula") { const v = (computed ?? computeTable(t)).cell(r, col.id); return showValue(v, col.format, col.decimals); }
    const v = t.rows[r].cells[col.id];
    return col.type === "checkbox" ? (v ? "Yes" : "No") : v === null || v === undefined ? "" : String(v);
  };
  const groups: { key: string; label: string; color: string; rows: number[] }[] =
    col.type === "select" ? (col.options ?? []).map((o) => ({ key: o.name, label: o.name, color: o.color, rows: [] }))
    : col.type === "checkbox" ? [{ key: "No", label: "Not done", color: "#64748b", rows: [] }, { key: "Yes", label: "Done", color: "#16a34a", rows: [] }] : [];
  t.rows.forEach((_, r) => {
    const k = keyOf(r);
    let g = groups.find((x) => x.key === k);
    if (!g) { g = { key: k, label: k || "None", color: OPTION_COLORS[groups.length % OPTION_COLORS.length], rows: [] }; if (k) groups.push(g); else { const none = groups.find((x) => x.key === ""); if (none) g = none; else groups.push(g); } }
    g.rows.push(r);
  });
  // "None" last.
  return [...groups.filter((g) => g.key !== ""), ...groups.filter((g) => g.key === "")];
}

/** Rows in a table's sort order (dates and numbers by value, text alphabetically, blanks last). */
export function sortedRows(t: Pick<TableDoc, "columns" | "rows">, sort: TView["sort"], computed?: Computed): number[] {
  const idx = t.rows.map((_, i) => i);
  const col = sort && t.columns.find((c) => c.id === sort.col);
  if (!col || !sort) return idx;
  const c = computed ?? computeTable(t);
  const val = (r: number): string | number | null => {
    const v = c.cell(r, col.id);
    if (v === null || v === "" || isErr(v)) return null;
    return typeof v === "boolean" ? (v ? 1 : 0) : typeof v === "number" ? v : String(v).toLowerCase();
  };
  return idx.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === null || y === null) return x === null ? (y === null ? 0 : 1) : -1;
    const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sort.desc ? -d : d;
  });
}

/** The date a row sits on in a calendar view, as "YYYY-MM-DD" (a date column or a formula that gives a date). */
export function rowDate(t: Pick<TableDoc, "columns" | "rows">, r: number, colId: string, computed?: Computed): string | null {
  const col = t.columns.find((c) => c.id === colId);
  if (!col) return null;
  if (col.type === "date") { const v = t.rows[r].cells[col.id]; return typeof v === "string" ? v : null; }
  const v = (computed ?? computeTable(t)).cell(r, colId);
  if (typeof v !== "number") return null;
  const d = fromSerial(v);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
export const todaySerial = (now = new Date()) => Math.floor(dateToSerial(now));
