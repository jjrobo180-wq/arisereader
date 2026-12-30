// "Tables" in LifeHub, FamilyHub and WorkHub: the tables you made from Templates (shared/hubTemplates.ts), and
// the templates to start a new one. The hub keeps the list (family.tables or workspace.tables) and saves it.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { BadgeCheck, ChevronRight, Plus, Search, X } from "lucide-react";
import { blankTable, cleanTables, computeTable, showCell, showValue, tableFromTemplate, type HubTemplateDef, type TableDoc } from "@shared/hubTemplates";
import TableView from "./TableView";
import { Empty, Lines, Part, Poster, PosterGrid, PosterPage, whiteBtn } from "@/components/plugin-store/StorePosters";
import { TemplateIcon, forHub, templateIcon, useTemplateCatalog } from "./templateCatalog";

export type TablesHub = "life" | "family" | "work";

/** The templates, as cards, each opening a preview with "Use this template". Used here and in the Plugin Store. */
export function TemplateCards({ hub, onUse, query = "", tone = "hub", limit }: { hub: TablesHub; onUse: (t: HubTemplateDef) => void; query?: string; tone?: "hub" | "store"; /** Only the first few, without shelves. */ limit?: number }) {
  const list = forHub(useTemplateCatalog(), hub);
  const [open, setOpen] = useState<HubTemplateDef | null>(null);
  const q = query.trim().toLowerCase();
  const shown = (q ? list.filter((t) => `${t.name} ${t.tagline} ${t.category} ${t.columns.map((c) => c.name).join(" ")}`.toLowerCase().includes(q)) : list).slice(0, limit ?? 999);
  const cats = limit ? [""] : [...new Set(shown.map((t) => t.category))].sort((a, b) => shelfRank(hub, a) - shelfRank(hub, b));
  // In the Plugin Store they're posters, like everything else there (components/plugin-store/StorePosters.tsx).
  if (tone === "store") return <div className="space-y-8 lg:space-y-12" data-testid="template-cards">
    {!shown.length && <Empty title="No match" line="No templates match that." />}
    {cats.map((c) => <section key={c || "all"}>
      {c && <h2 className="store-poster-type mb-3 text-[32px] text-white lg:mb-5 lg:text-[44px]">{c}</h2>}
      <PosterGrid>{shown.filter((t) => !c || t.category === c).map((t) => <li key={t.id} className="min-w-0">
        <Poster name={t.name} color={t.color} icon={templateIcon(t.icon)} onOpen={() => setOpen(t)} max={38} className="aspect-[2/3]" testId="template-card" />
        <p className="mt-2 line-clamp-2 text-[15px] leading-snug text-[#c4c4cd] lg:text-[17px]">{t.tagline}</p>{t.by && <p className="mt-1 text-[14px] text-[#a9a9b2] lg:text-[16px]" data-testid="template-card-made-by">Made by {t.by}</p>}</li>)}</PosterGrid>
    </section>)}
    {open && <TemplatePoster t={open} onClose={() => setOpen(null)} onUse={() => { onUse(open); setOpen(null); }} />}
  </div>;
  const text = "text-slate-900", sub = "text-slate-500", cardCls = "bg-white ring-1 ring-slate-200";
  return <div className="space-y-7" data-testid="template-cards">
    {!shown.length && <p className={`rounded-2xl p-8 text-center ${cardCls} ${sub}`}>No templates match that.</p>}
    {cats.map((c) => <section key={c || "all"}>
      {c && <h3 className={`mb-2 text-[13px] font-bold uppercase tracking-[.12em] ${sub}`}>{c}</h3>}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{shown.filter((t) => !c || t.category === c).map((t) => <li key={t.id}>
        <button type="button" onClick={() => setOpen(t)} className={`flex h-full w-full items-start gap-3 rounded-2xl p-3.5 text-left transition hover:shadow-md ${cardCls}`} data-testid="template-card">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[0.9rem] text-white" style={{ background: t.color }}><TemplateIcon name={t.icon} className="h-6 w-6" /></span>
          <span className="min-w-0 flex-1"><span className={`block truncate text-[16px] font-bold ${text}`}>{t.name}</span><span className={`block text-[13.5px] leading-snug ${sub}`}>{t.tagline}</span>
            <span className="mt-1.5 flex flex-wrap items-center gap-1">{t.by && <MadeBy by={t.by} />}{t.views.map((v) => <span key={v.id} className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-600`}>{v.name}</span>)}</span></span>
        </button>
      </li>)}</ul>
    </section>)}
    {open && <TemplatePreview t={open} onClose={() => setOpen(null)} onUse={() => { onUse(open); setOpen(null); }} />}
  </div>;
}

/** The gallery's shelves in a sensible order for each hub: work first in WorkHub, home life first elsewhere. Unknown shelves go last. */
const SHELF_ORDER: Record<TablesHub, string[]> = {
  life: ["Personal", "Money & home", "Health & fitness", "Everyday", "Kitchen", "Fun & hobbies", "Travel & events", "Family", "School", "Work & planning", "Business & career", "Teaching"],
  family: ["Family", "Money & home", "Kitchen", "Travel & events", "Fun & hobbies", "School", "Personal", "Health & fitness", "Everyday", "Work & planning", "Business & career", "Teaching"],
  work: ["Work & planning", "Business & career", "Teaching", "School", "Personal", "Everyday", "Money & home", "Health & fitness", "Travel & events", "Fun & hobbies", "Family", "Kitchen"],
};
const shelfRank = (hub: TablesHub, c: string) => { const i = SHELF_ORDER[hub].indexOf(c); return i < 0 ? 99 : i; };

/** "Made by Arise" (or by whoever made it): a small badge on a template's card. */
function MadeBy({ by }: { by: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold bg-violet-50 text-violet-700`} data-testid="template-card-made-by">
    <BadgeCheck className="h-3 w-3" aria-hidden />Made by {by}
  </span>;
}

/** A template's own page in the Plugin Store: its poster, a few of its rows, and "Use this template". Drawn on the store
 *  itself, not inside its scrolling list, so it covers the store's menu too. */
function TemplatePoster({ t, onClose, onUse }: { t: HubTemplateDef; onClose: () => void; onUse: () => void }) {
  const k = useMemo(() => computeTable(t), [t]);
  const cols = t.columns.slice(0, 5);
  const wide = window.matchMedia?.("(min-width: 1024px)").matches ?? false;
  const line = "text-[17px] leading-relaxed text-[#dcdce2] lg:text-[22px]";
  return createPortal(<PosterPage name={t.name} color={t.color} icon={templateIcon(t.icon)} wide={wide} line={t.tagline} kicker={<span data-testid="template-made-by">Template, in {t.category}{t.by ? `. Made by ${t.by}` : ""}</span>} onClose={onClose} testId="template-preview"
    actions={<button type="button" onClick={onUse} className={whiteBtn} data-testid="template-use"><Plus className="h-5 w-5" aria-hidden />Use this template</button>}>
    {t.description && t.description !== t.tagline && <p className={line}>{t.description}</p>}
    <Part title="Look inside"><div className="overflow-x-auto bg-[#1b1b20]"><table className="w-full text-left text-[15px] lg:text-[19px]"><thead><tr>{cols.map((c) => <th key={c.id} className="whitespace-nowrap px-4 py-3 font-semibold text-[#c4c4cd]">{c.type === "formula" ? "ƒ " : ""}{c.name}</th>)}</tr></thead>
      <tbody>{t.rows.slice(0, 5).map((r, i) => <tr key={r.id} className="border-t border-[#34343a]">{cols.map((c) => <td key={c.id} className="whitespace-nowrap px-4 py-3 text-white">
        {c.type === "formula" ? showValue(k.cell(i, c.id), c.format === "bar" ? "percent" : c.format, c.decimals) : c.type === "checkbox" ? (r.cells[c.id] ? "✓" : "") : showCell(c, r.cells[c.id] ?? null)}</td>)}</tr>)}</tbody></table></div></Part>
    {t.summaries.length > 0 && <Part title="Adds up for you"><Lines items={t.summaries.map((x) => x.label)} /></Part>}
    <Part title="Ways to see it"><Lines items={t.views.map((v) => v.name)} /></Part>
    <p className="text-[15px] text-[#c4c4cd] lg:text-[19px]">You get your own copy to change any way you like.</p>
  </PosterPage>, document.querySelector("[data-plugin-store]") ?? document.body);
}

/** A template before you use it: what it's for, its columns and totals, and a few of its rows. */
function TemplatePreview({ t, onClose, onUse }: { t: HubTemplateDef; onClose: () => void; onUse: () => void }) {
  const k = useMemo(() => computeTable(t), [t]);
  const cols = t.columns.slice(0, 5);
  return <div className="fixed inset-0 kb-sheet z-[95] flex items-end justify-center bg-black/50 sm:items-center sm:p-6" onClick={onClose} data-light-island>
    <div role="dialog" aria-modal="true" aria-label={t.name} onClick={(e) => e.stopPropagation()} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" data-testid="template-preview">
      <div className="relative flex items-end gap-3 p-5 pb-4 text-white" style={{ background: `linear-gradient(135deg, ${t.color}, ${t.color}cc)` }}>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/20"><TemplateIcon name={t.icon} className="h-7 w-7" /></span>
        <div className="min-w-0"><p className="text-[12px] font-bold uppercase tracking-[.14em] text-white/80">Template · {t.category}</p><h3 className="text-[24px] font-extrabold leading-tight" style={{ color: "#fff" }}>{t.name}</h3>
          {t.by && <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[12px] font-bold text-white" data-testid="template-made-by"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Made by {t.by}</p>}</div>
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/20"><X className="h-5 w-5" /></button>
      </div>
      <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="text-[15px] leading-relaxed text-slate-700">{t.description || t.tagline}</p>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left text-[13px]"><thead className="bg-slate-50"><tr>{cols.map((c) => <th key={c.id} className="whitespace-nowrap px-2.5 py-1.5 font-bold text-slate-500">{c.type === "formula" ? "ƒ " : ""}{c.name}</th>)}</tr></thead>
            <tbody>{t.rows.slice(0, 4).map((r, i) => <tr key={r.id} className="border-t border-slate-100">{cols.map((c) => <td key={c.id} className="whitespace-nowrap px-2.5 py-1.5 text-slate-700">
              {c.type === "formula" ? showValue(k.cell(i, c.id), c.format === "bar" ? "percent" : c.format, c.decimals) : c.type === "checkbox" ? (r.cells[c.id] ? "✓" : "") : showCell(c, r.cells[c.id] ?? null)}</td>)}</tr>)}</tbody></table>
        </div>
        {t.summaries.length > 0 && <p className="text-[14px] text-slate-600"><b className="text-slate-800">Totals:</b> {t.summaries.map((s) => s.label).join(" · ")}</p>}
        <p className="text-[14px] text-slate-600"><b className="text-slate-800">Views:</b> {t.views.map((v) => v.name).join(" · ")}</p>
        <button type="button" onClick={onUse} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold text-white" style={{ background: t.color }} data-testid="template-use"><Plus className="h-5 w-5" />Use this template</button>
        <p className="text-center text-[12.5px] text-slate-500">You get your own copy to change any way you like.</p>
      </div>
    </div>
  </div>;
}

/** asApp: each table is its own app in the hub's menu (Dec 1, 2026), so it opens on its own with no way back to a
 *  list of tables; setOpenId(null) is the hub going home. */
export default function HubTables({ hub, tables: raw, setTables, openId, setOpenId, asApp }: { hub: TablesHub; tables: unknown; setTables: (update: (prev: TableDoc[]) => TableDoc[]) => void; openId: string | null; setOpenId: (id: string | null) => void; asApp?: boolean }) {
  const tables = useMemo(() => cleanTables(raw), [raw]);
  const [picking, setPicking] = useState(false);
  const [q, setQ] = useState("");
  const open = tables.find((t) => t.id === openId) ?? null;
  const add = (t: TableDoc) => { setTables((prev) => [t, ...prev]); setOpenId(t.id); setPicking(false); };

  if (open) return <TableView key={open.id} table={open} onBack={asApp ? undefined : () => setOpenId(null)}
    onChange={(next) => setTables((prev) => prev.map((x) => (x.id === next.id ? next : x)))}
    onDelete={() => { setTables((prev) => prev.filter((x) => x.id !== open.id)); setOpenId(null); }} />;

  return <div className="space-y-6" data-testid="hub-tables">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-[28px] font-extrabold leading-tight tracking-tight text-slate-900">Tables</h2>
        <p className="mt-0.5 max-w-xl text-[15px] text-slate-600">Tables with formulas: budgets, trackers, planners. Start from a template and make it yours.</p></div>
      <div className="flex gap-2">
        <button type="button" onClick={() => add(blankTable())} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-[15px] font-semibold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50" data-testid="tables-blank"><Plus className="h-4 w-4" />Blank</button>
        <button type="button" onClick={() => setPicking((v) => !v)} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-[15px] font-semibold text-white hover:bg-violet-800" data-testid="tables-from-template">{picking ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{picking ? "Close" : "From a template"}</button>
      </div>
    </header>

    {tables.length > 0 && !picking && <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{tables.map((t) => <li key={t.id}>
      <button type="button" onClick={() => setOpenId(t.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3.5 text-left ring-1 ring-slate-200 transition hover:shadow-md" data-testid="table-card">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[0.9rem] text-white" style={{ background: t.color }}><TemplateIcon name={t.icon} className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-bold text-slate-900">{t.name}</span>
          <span className="block text-[13px] text-slate-500">{t.rows.length} row{t.rows.length === 1 ? "" : "s"} · {t.views.map((v) => v.name).join(", ")}</span></span>
        <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
      </button>
    </li>)}</ul>}

    {(picking || !tables.length) && <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[20px] font-bold text-slate-900">Templates</h3>
        <label className="relative w-full sm:w-72"><span className="sr-only">Search templates</span><Search className="pointer-events-none absolute left-3 top-3 h-[18px] w-[18px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-base outline-none focus:border-violet-400" /></label>
      </div>
      <TemplateCards hub={hub} query={q} onUse={(t) => add(tableFromTemplate(t))} />
    </section>}
  </div>;
}
