// Edit tips (the owner, Dec 20, 2026): the admin adds, changes and removes Arise Tips (shared/ariseTips.ts) right
// here. Saving sends the tip to the server (server/ariseTips.ts, PUT /api/tips/:id), and it shows in every hub and
// on every phone the next time Tips opens: no app build.
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { STARTER_TIPS, TIP_ICONS, TIP_LIMITS, TIP_TOPICS, cleanTip, cleanTips, type ArisTip, type TipIcon } from "@shared/ariseTips";

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;

const COLORS = ["#6a55dc", "#4f46e5", "#7c3aed", "#0891b2", "#0f766e", "#16a34a", "#ca8a04", "#d97706", "#c2410c", "#db2777"];
const ICON_LABEL: Record<TipIcon, string> = {
  bulb: "Light bulb", spark: "Sparkle (AI)", layers: "Layers (hubs)", star: "Star", users: "People", note: "Sticky note", plus: "Plus", bag: "Shopping bag (store)",
  bell: "Bell", calendar: "Calendar", check: "Checkbox", share: "Share", lock: "Lock", search: "Search", heart: "Heart", book: "Book",
};
const OPENS: { v: string; label: string }[] = [{ v: "", label: "No button" }, { v: "store", label: "The Plugin Store" }, { v: "ai", label: "Ari (AI)" }];
const blank = (kind: ArisTip["kind"] = "tip"): ArisTip => ({ id: "", title: "", body: "", topic: "Basics", hub: "both", color: COLORS[0], icon: "bulb", opens: "", newUntil: "", version: 0, kind, when: "" });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "tip";
const field = "min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50";

export function TipsEditor({ api }: { api: Api }) {
  const [tips, setTips] = useState<ArisTip[] | null>(null);
  const [edit, setEdit] = useState<ArisTip | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/api/tips`, { cache: "no-store" });
      const d = await r.json();
      setTips(cleanTips(d?.tips));
    } catch { setTips([...STARTER_TIPS]); setErr("Couldn't reach the server, so these are the tips built into the app."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (!edit) return;
    const isNew = !edit.id;
    const taken = new Set((tips ?? []).map((t) => t.id));
    let id = edit.id || slug(edit.title);
    if (isNew) { let k = 2; const base = id; while (taken.has(id)) id = `${base}-${k++}`; }
    const ok = cleanTip({ ...edit, id });
    if (!ok) { setErr("A tip needs a title and a few words."); return; }
    setBusy(true); setErr(""); setMsg("");
    try {
      await api(`/api/tips/${encodeURIComponent(id)}`, { method: "PUT", body: ok });
      setEdit(null);
      setMsg(`${isNew ? "Added" : "Saved"} "${ok.title}"${ok.kind === "soon" ? " in Coming soon" : ""}. It's live in every hub now.`);
      await load();
    } catch (e) { setErr(e instanceof Error ? e.message : "That didn't save. Please try again."); }
    finally { setBusy(false); }
  };
  const remove = async (t: ArisTip) => {
    if (!window.confirm(`Remove the tip "${t.title}" from every hub? You can add it again later.`)) return;
    setBusy(true); setErr(""); setMsg("");
    try { await api(`/api/tips/${encodeURIComponent(t.id)}`, { method: "DELETE" }); setMsg(`Removed "${t.title}".`); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "That didn't work. Please try again."); }
    finally { setBusy(false); }
  };

  return <div className="space-y-3" data-testid="tips-editor">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm text-slate-600">{tips ? `${tips.filter((t) => t.kind !== "soon").length} tips and ${tips.filter((t) => t.kind === "soon").length} Coming soon in Arise Tips` : "Loading tips…"}</p>
      <span className="flex flex-wrap gap-2">
        <button type="button" onClick={() => { setEdit(blank()); setMsg(""); setErr(""); }} className={`${btn} bg-violet-600 text-white hover:bg-violet-700`} data-testid="tips-add"><Plus className="h-4 w-4" aria-hidden />New tip</button>
        <button type="button" onClick={() => { setEdit(blank("soon")); setMsg(""); setErr(""); }} className={`${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`} data-testid="tips-add-soon"><Plus className="h-4 w-4" aria-hidden />Coming soon</button>
      </span>
    </div>
    {msg && <p role="status" className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{msg}</p>}
    {err && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{err}</p>}

    {edit && <div className="space-y-3 rounded-2xl border-2 border-violet-300 bg-white p-4" data-testid="tips-form">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-black">{edit.kind === "soon" ? (edit.id ? "Edit Coming soon item" : "New Coming soon item") : edit.id ? "Edit tip" : "New tip"}</h3>
        <button type="button" onClick={() => setEdit(null)} aria-label="Cancel" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" aria-hidden /></button>
      </div>
      <label className="block text-sm font-semibold text-slate-700">Title
        <input className={`${field} mt-1`} value={edit.title} maxLength={TIP_LIMITS.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Ask Ari to add things for you" />
      </label>
      <label className="block text-sm font-semibold text-slate-700">What to say
        <textarea className={`${field} mt-1 min-h-24 py-2`} value={edit.body} maxLength={TIP_LIMITS.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder="One to three short sentences." />
        <span className="mt-1 block text-xs font-normal text-slate-500">{edit.body.length} of {TIP_LIMITS.body} letters</span>
      </label>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-700">Where it shows in Tips</legend>
        <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
          {([["tip", "A tip"], ["soon", "Coming soon"]] as const).map(([k, label]) =>
            <button key={k} type="button" role="radio" aria-checked={edit.kind === k} onClick={() => setEdit({ ...edit, kind: k, ...(k === "soon" ? { opens: "", newUntil: "" } : { when: "" }) })}
              className={`${btn} ${edit.kind === k ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"}`}>{label}</button>)}
        </div>
      </fieldset>
      {edit.kind === "soon" && <label className="block text-sm font-semibold text-slate-700">When (optional)
        <input className={`${field} mt-1`} value={edit.when} maxLength={TIP_LIMITS.when} onChange={(e) => setEdit({ ...edit, when: e.target.value })} placeholder="January" />
        <span className="mt-1 block text-xs font-normal text-slate-500">Shows as a little label. Left empty, it says Soon.</span>
      </label>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-700">Topic
          <select className={`${field} mt-1`} value={(TIP_TOPICS as readonly string[]).includes(edit.topic) ? edit.topic : "Basics"} onChange={(e) => setEdit({ ...edit, topic: e.target.value })}>
            {TIP_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">Show it in
          <select className={`${field} mt-1`} value={edit.hub} onChange={(e) => setEdit({ ...edit, hub: e.target.value as ArisTip["hub"] })}>
            <option value="both">Every hub</option><option value="life">LifeHub and FamilyHub</option><option value="work">WorkHub</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">Picture
          <select className={`${field} mt-1`} value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value as TipIcon })}>
            {TIP_ICONS.map((i) => <option key={i} value={i}>{ICON_LABEL[i]}</option>)}
          </select>
        </label>
        {edit.kind !== "soon" && <label className="block text-sm font-semibold text-slate-700">"Show me" button opens
          <select className={`${field} mt-1`} value={OPENS.some((o) => o.v === edit.opens) ? edit.opens : ""} onChange={(e) => setEdit({ ...edit, opens: e.target.value })}>
            {OPENS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </label>}
        {edit.kind !== "soon" && <label className="block text-sm font-semibold text-slate-700">Show a NEW badge until
          <input type="date" className={`${field} mt-1`} value={edit.newUntil} onChange={(e) => setEdit({ ...edit, newUntil: e.target.value })} />
        </label>}
      </div>
      <fieldset>
        <legend className="text-sm font-semibold text-slate-700">Colour</legend>
        <div className="mt-1 flex flex-wrap gap-2">{COLORS.map((c) =>
          <button key={c} type="button" onClick={() => setEdit({ ...edit, color: c })} aria-label={`Colour ${c}`} aria-pressed={edit.color === c}
            className={`h-11 w-11 rounded-full ${edit.color === c ? "ring-4 ring-violet-300 ring-offset-2" : ""}`} style={{ background: c }} />)}
        </div>
      </fieldset>
      <div className="rounded-2xl p-4 text-white" style={{ background: edit.color }} aria-label="Preview">
        <div className="text-[11px] font-extrabold uppercase tracking-[.12em] opacity-90">Preview{edit.kind === "soon" ? ` · Coming soon${edit.when ? ` · ${edit.when}` : ""}` : ""}</div>
        <div className="mt-1 text-lg font-extrabold leading-tight">{edit.title || "Your tip's title"}</div>
        <div className="mt-1 text-sm opacity-95">{edit.body || "What the tip says."}</div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void save()} disabled={busy || !edit.title.trim() || !edit.body.trim()} className={`${btn} bg-violet-600 text-white hover:bg-violet-700`} data-testid="tips-save">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{edit.id ? "Save tip" : "Add tip"}</button>
        <button type="button" onClick={() => setEdit(null)} className={`${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>Cancel</button>
      </div>
    </div>}

    {tips && <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="tips-admin-list">
      {tips.map((t) => <li key={t.id} className="flex items-start gap-3 p-3">
        <span className="mt-0.5 h-9 w-9 shrink-0 rounded-xl" style={{ background: t.color }} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-slate-900">{t.title}</span>
          <span className="line-clamp-2 block text-sm text-slate-600">{t.body}</span>
          <span className="mt-0.5 block text-xs text-slate-500">{t.kind === "soon" ? `Coming soon${t.when ? ` (${t.when})` : ""} · ` : ""}{t.topic} · {t.hub === "both" ? "Every hub" : t.hub === "work" ? "WorkHub" : "LifeHub and FamilyHub"}{t.newUntil ? ` · NEW until ${t.newUntil}` : ""}</span>
        </span>
        <button type="button" onClick={() => { setEdit({ ...t }); setMsg(""); setErr(""); }} aria-label={`Edit ${t.title}`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" aria-hidden /></button>
        <button type="button" onClick={() => void remove(t)} disabled={busy} aria-label={`Remove ${t.title}`} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" aria-hidden /></button>
      </li>)}
    </ul>}
  </div>;
}
