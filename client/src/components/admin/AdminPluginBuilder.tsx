// The plugin builder (Dec 22, 2026, the owner: "add features without using you"). The admin makes a new plugin for the
// Plugin Store without a developer: a Template (shared/hubTemplates.ts), a table with columns, formulas, views (table,
// board, calendar, gallery) and starting rows, designed in the same editor people use for their own tables, then
// published to every hub and every phone with no app build (server/hubTemplates.ts: PUT /api/templates/:id).
import { useEffect, useMemo, useState } from "react";
import { Check, EyeOff, Loader2, Pencil, Plus, Puzzle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { API_BASE } from "@/lib/queryClient";
import TableView from "@/components/templates/TableView";
import { TEMPLATE_ICONS, TemplateIcon } from "@/components/templates/templateCatalog";
import { blankTable, newTid, tableFromTemplate, templateFromTable as templateFrom, type HubTemplateDef, type TableDoc } from "@shared/hubTemplates";

type Meta = { tagline: string; description: string; category: string; hubs: ("life" | "family" | "work")[] };
const HUBS: { id: "life" | "family" | "work"; label: string }[] = [{ id: "life", label: "LifeHub" }, { id: "family", label: "FamilyHub" }, { id: "work", label: "WorkHub" }];
const COLORS = ["#6d28d9", "#2563eb", "#0891b2", "#16a34a", "#d97706", "#dc2626", "#db2777", "#334155"];

export default function AdminPluginBuilder({ token }: { token: string }) {
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" }), [token]);
  const [list, setList] = useState<HubTemplateDef[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ id: string; isNew: boolean; table: TableDoc; meta: Meta } | null>(null);
  const [hiding, setHiding] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const load = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/templates?fresh=${Date.now()}`, { cache: "no-store" });
      const d = await r.json();
      setList(Array.isArray(d.templates) ? d.templates : []); setError("");
    } catch { setError("The plugins couldn't be loaded."); setList((l) => l ?? []); }
  };
  useEffect(() => { void load(); }, []);
  const categories = useMemo(() => [...new Set((list ?? []).map((t) => t.category))].sort(), [list]);

  const startNew = () => {
    const t = blankTable();
    setEditing({ id: newTid("tpl"), isNew: true, table: { ...t, name: "My new plugin" }, meta: { tagline: "", description: "", category: categories[0] || "Everyday", hubs: ["life", "family", "work"] } });
  };
  const startEdit = (d: HubTemplateDef) => setEditing({ id: d.id, isNew: false, table: tableFromTemplate(d), meta: { tagline: d.tagline, description: d.description, category: d.category, hubs: d.hubs } });
  const hide = async (id: string) => {
    const r = await fetch(`${API_BASE}/api/templates/${encodeURIComponent(id)}`, { method: "DELETE", headers });
    setHiding(null);
    if (!r.ok) { setError("It couldn't be taken out of the store."); return; }
    setNote("Taken out of the Plugin Store. Copies people already added stay theirs."); void load();
  };

  if (editing) return <Builder key={editing.id} {...editing} headers={headers} categories={categories} onClose={(msg) => { setEditing(null); if (msg) setNote(msg); void load(); }} />;

  return (
    <div className="space-y-4" data-testid="admin-plugin-builder">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-black sm:text-2xl">Plugin builder</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Make a new plugin for the Plugin Store yourself: a tracker, list, planner or log with columns, formulas, a board or calendar view and starting rows. Publish it and it's in LifeHub, FamilyHub and WorkHub, on the website and the iPhone app, with no app update.</p>
        </div>
        <Button onClick={startNew} data-testid="new-plugin"><Plus className="mr-1 h-4 w-4" /> New plugin</Button>
      </div>
      {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600" role="alert">{error}</p>}
      {note && <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm" role="status">{note}</p>}
      {list === null ? <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading plugins…</div> : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="builder-list">
          {list.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 rounded-2xl border border-card-border bg-card p-4">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: t.color }}><TemplateIcon name={t.icon} /></span>
                <div className="min-w-0"><p className="font-bold">{t.name}</p><p className="text-xs text-muted-foreground">{t.category} · {t.columns.length} columns · {t.rows.length} rows</p></div>
              </div>
              {t.tagline && <p className="text-sm text-muted-foreground">{t.tagline}</p>}
              <div className="mt-auto flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => startEdit(t)}><Pencil className="mr-1 h-3.5 w-3.5" /> Edit</Button>
                {hiding === t.id
                  ? <><Button size="sm" variant="destructive" onClick={() => void hide(t.id)}>Take it out</Button><Button size="sm" variant="ghost" onClick={() => setHiding(null)}>Keep</Button></>
                  : <Button size="sm" variant="ghost" onClick={() => setHiding(t.id)}><EyeOff className="mr-1 h-3.5 w-3.5" /> Take out of the store</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Builder({ id, isNew, table: start, meta: startMeta, headers, categories, onClose }: { id: string; isNew: boolean; table: TableDoc; meta: Meta; headers: Record<string, string>; categories: string[]; onClose: (msg?: string) => void }) {
  const [table, setTable] = useState(start);
  const [meta, setMeta] = useState(startMeta);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (p: Partial<Meta>) => setMeta((m) => ({ ...m, ...p }));
  const publish = async () => {
    if (!table.name.trim()) { setError("Give the plugin a name."); return; }
    setBusy(true); setError("");
    try {
      const r = await fetch(`${API_BASE}/api/templates/${encodeURIComponent(id)}`, { method: "PUT", headers, body: JSON.stringify(templateFrom(id, table, meta)) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "It couldn't be published.");
      onClose(`${table.name} is in the Plugin Store. Everyone sees it within a few minutes.`);
    } catch (e: any) { setError(e?.message || "It couldn't be published."); setBusy(false); }
  };
  return (
    <div className="space-y-4" data-testid="plugin-builder-editor">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-xl font-black sm:text-2xl"><Puzzle className="h-6 w-6" /> {isNew ? "New plugin" : `Edit ${start.name}`}</h1>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => onClose()}>Cancel</Button>
          <Button onClick={() => void publish()} disabled={busy} data-testid="publish-plugin">{busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}{isNew ? "Publish to the Plugin Store" : "Publish changes"}</Button>
        </div>
      </div>
      {error && <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600" role="alert">{error}</p>}

      <section className="grid gap-4 rounded-2xl border border-card-border bg-card p-4 lg:grid-cols-2">
        <div className="space-y-3">
          <div><Label htmlFor="pb-name">Name</Label><Input id="pb-name" maxLength={60} value={table.name} onChange={(e) => setTable({ ...table, name: e.target.value })} /></div>
          <div><Label htmlFor="pb-tag">Tagline</Label><Input id="pb-tag" maxLength={120} placeholder="One line people see in the store" value={meta.tagline} onChange={(e) => set({ tagline: e.target.value })} /></div>
          <div><Label htmlFor="pb-desc">Description</Label><Textarea id="pb-desc" maxLength={600} rows={3} placeholder="What it helps with, in a few sentences" value={meta.description} onChange={(e) => set({ description: e.target.value })} /></div>
        </div>
        <div className="space-y-3">
          <div><Label htmlFor="pb-cat">Shelf in the store</Label><Input id="pb-cat" list="pb-cats" maxLength={40} value={meta.category} onChange={(e) => set({ category: e.target.value })} /><datalist id="pb-cats">{categories.map((c) => <option key={c} value={c} />)}</datalist></div>
          <fieldset><legend className="mb-1 text-sm font-medium">Shown first in</legend><div className="flex flex-wrap gap-3">{HUBS.map((h) => <label key={h.id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={meta.hubs.includes(h.id)} onChange={(e) => set({ hubs: e.target.checked ? [...meta.hubs, h.id] : meta.hubs.filter((x) => x !== h.id) })} />{h.label}</label>)}</div><p className="mt-1 text-xs text-muted-foreground">Every plugin is in every hub; these show it near the top.</p></fieldset>
          <div><p className="mb-1 text-sm font-medium">Colour</p><div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">{COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={table.color === c} aria-label={c} onClick={() => setTable({ ...table, color: c })} className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-background ${table.color === c ? "ring-2 ring-primary" : ""}`} style={{ background: c }} />)}</div></div>
          <div><p className="mb-1 text-sm font-medium">Icon</p><div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto" role="radiogroup" aria-label="Icon">{Object.keys(TEMPLATE_ICONS).map((n) => <button key={n} type="button" role="radio" aria-checked={table.icon === n} aria-label={n} onClick={() => setTable({ ...table, icon: n })} className={`grid h-9 w-9 place-items-center rounded-lg ${table.icon === n ? "bg-primary text-white" : "hover:bg-muted"}`}><TemplateIcon name={n} className="h-4 w-4" /></button>)}</div></div>
        </div>
      </section>

      <section className="rounded-2xl border border-card-border bg-card p-2 sm:p-4">
        <p className="px-2 pb-2 text-sm text-muted-foreground">Design it here exactly as people will get it: add columns (text, numbers, money, dates, checkboxes, choices, progress, formulas like <code>=[Budget]-[Spent]</code>), views (table, board, calendar, gallery) and any starting rows. Everyone who adds it gets their own copy.</p>
        <div className="overflow-hidden rounded-xl border border-border bg-white text-slate-900"><TableView table={table} onChange={setTable} /></div>
      </section>
    </div>
  );
}
