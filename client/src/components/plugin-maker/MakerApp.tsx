// Plugin Maker, the plugin (#/pro?app=plugin-maker, in LifeHub, FamilyHub and WorkHub). Since Dec 22, 2026 it is
// strictly prototype 4, "Describe it" (the owner: "make it strictly 4, that uses smart AI, listens to commands and only
// can be used for creating plugins"): MakerAI.tsx, Ari's chat with the plugs beside it and the plugin being made.
// This file keeps what it shares: the block settings, Sell, using a plugin, plugins from the store and the admin's check. Then "Sell": a price, a few words, and it goes to Arise's check (the Marketplace's own
// pipeline, server/creatorStore.ts, kind "maker"). Once the admin approves it, it's in the Plugin Store.
// Everything made here is settings (shared/pluginMaker.ts), drawn by MakerRun.tsx.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Bell, Check, Copy, Eye, Loader2, Pencil, Plus, Search, ShieldCheck, Store, Trash2, Undo2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { useAppData } from "@/lib/cloudDocs";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { onMakerToOpen, takeMakerToOpen } from "@/lib/makerOpen";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import {
  ACTION_INFO, AGENDA_SCOPES, REMINDABLE, TODO_SCOPES, BLOCK_GROUPS, BLOCK_INFO, BLOCK_TYPES, CALLOUT_TONES, CORNERS, COVERS, FIELD_KEYS, FIELD_LABEL, FIELD_TYPES, FONTS, LAYOUTS, MAKER_CATEGORIES, MAKER_ICONS, MAKER_TEMPLATES, PAGE_LIMITS, SURFACES,
  TEMPLATE_CATEGORIES, TEXT_STYLES, TEXT_STYLE_INFO, THEMES, allBlocks, blankPage, blocksAt, calc, cleanMakerStore, cleanRecords, cleanSpec, copyBlock, fromTemplate, insertAfter, makerProblems, moveBlock, newBlock,
  pageFromTableTemplate, pageRows, pathTitles, removeBlock, replaceBlock, withBlocksAt,
  type Block, type BlockType, type Cover, type MakerRecord, type MakerSpec, type MakerStore, type MField, type QuickAction, type StatDef, type TextStyle,
} from "@shared/pluginMaker";
import type { HubTemplateDef } from "@shared/hubTemplates";
import { forHub, useTemplateCatalog } from "@/components/templates/templateCatalog";
import { coverStyle, smallPicture } from "./PageView";
import { CREATOR_CATEGORIES, dollars, priceFromText, priceLabel, priceProblem, sellerGets } from "@shared/creatorStore";
import MakerRun, { themeStyle, type SetRecords } from "./MakerRun";
import MakerAI, { blankPlugin } from "./MakerAI";

export type Api = <T = any>(path: string, method?: string, body?: unknown) => Promise<T>;
export function useApi(token: string | null): Api {
  return useCallback(async (path, method = "GET", body) => {
    const r = await fetch(`${API_BASE}${path}`, { method, cache: "no-store", headers: { Authorization: `Bearer ${token ?? ""}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e: any = new Error(d?.message || "That didn't work. Please try again."); e.status = r.status; throw e; }
    return d;
  }, [token]);
}

const ink = "text-[#232139]";
const card = "rounded-[1.25rem] border border-[#e7e8f0] bg-white shadow-[0_6px_22px_#17152b08]";
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500";
const primary = `${btn} bg-[#6e5ae0] text-white hover:bg-[#5948c8]`;
const soft = `${btn} bg-violet-50 text-violet-700 hover:bg-violet-100`;
const plain = `${btn} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`;
const field = "block min-h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const lbl = "mb-1 block text-[11px] font-extrabold uppercase tracking-[.12em] text-slate-500";
const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const Tile = ({ icon, color, size = 44 }: { icon: string; color: string; size?: number }) => { const I = kitIcon(icon); return <span className="flex shrink-0 items-center justify-center text-white" style={{ width: size, height: size, borderRadius: size * 0.3, background: color }}><I style={{ width: size * 0.5, height: size * 0.5 }} aria-hidden /></span>; };

export type Screen = { k: "home" } | { k: "studio"; id: string } | { k: "use"; id: string } | { k: "got"; id: string } | { k: "check" };
export type Listed = { id: string; status: string; note?: string; price: number; pending?: unknown };

export default function MakerApp() {
  const { user, token } = useAuth();
  const api = useApi(token);
  const { data, setData, loaded } = useAppData<MakerStore>("plugin-maker", cleanMakerStore);
  const [screen, setScreen] = useState<Screen>({ k: "home" });
  const [current, setCurrentState] = useState<string>(() => { try { return localStorage.getItem("maker-current") || ""; } catch { return ""; } });
  const [msg, setMsg] = useState("");
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(""), 3600); return () => window.clearTimeout(t); }, [msg]);
  const top = useRef<HTMLDivElement>(null);
  const go = (s: Screen) => { if (s.k === "studio") { try { localStorage.setItem("maker-current", s.id); } catch { /* this visit */ } setCurrentState(s.id); } setScreen(s); top.current?.scrollIntoView({ block: "start" }); };
  const today = todayStr();

  // The Marketplace side: their creator name, what they've sent, and maker plugins they got from the store.
  const [me, setMe] = useState<{ handle: string } | null | undefined>(undefined);
  const [listed, setListed] = useState<Record<string, Listed>>({});
  const [got, setGot] = useState<Array<{ id: string; handle: string; def: any }>>([]);
  const student = user?.role === "student";
  const loadMarket = useCallback(async () => {
    if (student || !token) return;
    try {
      const d = await api<{ me: { handle: string } | null; mine: Listed[]; owned: string[] }>("/api/creator/me");
      setMe(d.me);
      setListed(Object.fromEntries(d.mine.map((p) => [p.id, p])));
      const owned = (await Promise.all(d.owned.slice(0, 40).map((id) => api<{ plugin: any }>(`/api/creator/plugins/${id}`).then((r) => r.plugin).catch(() => null)))).filter((p) => p?.def?.kind === "maker");
      setGot(owned);
    } catch { setMe(null); }
  }, [api, student, token]);
  useEffect(() => { void loadMarket(); }, [loadMarket]);

  // A reminder (or the note that a plugin was sent to be checked) opens it here.
  useEffect(() => {
    const open = () => { const id = takeMakerToOpen(); if (id === "check") { if (user?.isAdmin) go({ k: "check" }); } else if (id) go({ k: "use", id }); };
    open();
    return onMakerToOpen(open);
  }, [user?.isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (spec: MakerSpec) => setData((d) => ({ ...d, plugins: d.plugins.some((p) => p.id === spec.id) ? d.plugins.map((p) => (p.id === spec.id ? { ...spec, updatedAt: Date.now() } : p)) : [{ ...spec, updatedAt: Date.now() }, ...d.plugins] }));
  const startSpec = (spec: MakerSpec) => {
    if (data.plugins.length >= 100) { setMsg("You can keep up to 100 pages and plugins. Delete one to make another."); return; }
    save(spec);
    go({ k: "studio", id: spec.id });
  };
  const start = (tid: string | null) => startSpec(fromTemplate(tid));
  const recordsOf = (id: string) => data.records[id] ?? [];
  const setRecordsOf = (id: string): SetRecords => (update) => setData((d) => ({ ...d, records: { ...d.records, [id]: cleanRecords(update(d.records[id] ?? [])) } }));
  const spec = screen.k === "studio" || screen.k === "use" ? data.plugins.find((p) => p.id === screen.id) : undefined;
  // The one being made with Ari: the one picked last, else the newest; a first visit starts a blank one.
  const setCurrent = (id: string) => { setCurrentState(id); try { localStorage.setItem("maker-current", id); } catch { /* this visit */ } };
  const making = data.plugins.find((p) => p.id === current) ?? data.plugins[0];
  useEffect(() => { if (loaded && !data.plugins.length && screen.k === "home") { const b = blankPlugin(); save(b); setCurrent(b.id); } }, [loaded, data.plugins.length, screen.k]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={top} className="scroll-mt-24 space-y-5" data-testid="plugin-maker">
    {msg && <p role="status" className="sticky top-2 z-30 rounded-xl bg-[#232139] px-4 py-2.5 text-sm font-semibold text-white shadow-lg">{msg}</p>}
    {(screen.k === "home" || screen.k === "studio") && (making ? <MakerAI key={making.id} spec={making} save={save} records={recordsOf(making.id)} setRecords={setRecordsOf(making.id)} today={today} say={setMsg} api={api}
      plugins={data.plugins} openPlugin={setCurrent} newPlugin={() => { if (data.plugins.length >= 100) { setMsg("You can keep up to 100 plugins. Delete one to make another."); return; } const b = blankPlugin(); save(b); setCurrent(b.id); }}
      removePlugin={(id) => setData((d) => { const { [id]: _r, ...records } = d.records; const { [id]: _l, ...l } = d.listed; return { ...d, plugins: d.plugins.filter((p) => p.id !== id), records, listed: l }; })}
      got={got} openGot={(id) => go({ k: "got", id })} isAdmin={!!user?.isAdmin} openCheck={() => go({ k: "check" })}
      me={me} setMe={setMe} listedId={data.listed[making.id]} listed={data.listed[making.id] ? listed[data.listed[making.id]] : undefined}
      onListed={(cid) => { setData((d) => ({ ...d, listed: { ...d.listed, [making.id]: cid } })); void loadMarket(); }} native={isNativeApp()} student={student} />
      : <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>)}
    {screen.k === "use" && spec && <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2"><button type="button" className={plain} onClick={() => go({ k: "home" })}><ArrowLeft className="h-4 w-4" />Plugin Maker</button><span className="flex-1" /><button type="button" className={soft} onClick={() => go({ k: "studio", id: spec.id })}><Pencil className="h-4 w-4" />Edit</button></div>
      <MakerRun spec={spec} records={recordsOf(spec.id)} setRecords={setRecordsOf(spec.id)} today={today} say={setMsg} setSpec={save} />
    </div>}
    {screen.k === "got" && <Got id={screen.id} api={api} today={today} say={setMsg} back={() => go({ k: "home" })} />}
    {screen.k === "check" && <Check_ api={api} today={today} say={setMsg} back={() => go({ k: "home" })} />}
    {(screen.k === "studio" || screen.k === "use") && !spec && <div className={`${card} p-6 text-sm text-slate-500`}>That plugin isn't here any more. <button type="button" className="font-bold text-violet-700" onClick={() => go({ k: "home" })}>Back to Plugin Maker</button></div>}
  </div>;
}

/* ——— Start: templates or blank, and yours ——— */
/** The start screen. `pagesOnly`: Arise Pages (its own app, Dec 22, 2026), with page and table templates only. */
export function Home({ data, loaded, listed, got, isAdmin, start, startSpec, go, remove, copy, pagesOnly }: {
  data: MakerStore; loaded: boolean; listed: Record<string, Listed>; got: Array<{ id: string; handle: string; def: any }>; isAdmin: boolean;
  start: (tid: string | null) => void; startSpec: (s: MakerSpec) => void; go: (s: Screen) => void; remove: (id: string) => void; copy: (id: string) => void; pagesOnly?: boolean;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const words = q.trim().toLowerCase();
  // The Templates (Notion-style tables) are here too, and open as a page with their database (merged Dec 22, 2026).
  const tables = forHub(useTemplateCatalog(), "life");
  const cats = pagesOnly ? ["All", "Pages", "Tables"] : ["All", "Pages", "Tables", ...TEMPLATE_CATEGORIES.slice(1)];
  const shown = MAKER_TEMPLATES.filter((t) => (!pagesOnly || t.layout === "page") && (cat === "All" || t.category === cat || (cat === "Pages" && t.layout === "page")) && cat !== "Tables" && (!words || `${t.name} ${t.tagline} ${t.line} ${t.category}`.toLowerCase().includes(words)));
  const shownTables: HubTemplateDef[] = cat === "All" || cat === "Tables" || cat === "Pages" ? tables.filter((t) => !words || `${t.name} ${t.tagline} ${t.category} ${t.columns.map((c) => c.name).join(" ")}`.toLowerCase().includes(words)) : [];
  const status = (id: string) => { const cid = data.listed[id]; const p = cid ? listed[cid] : undefined;
    if (!p) return null;
    if (p.pending) return { label: "Change being checked", tone: "bg-amber-50 text-amber-800" };
    return p.status === "live" ? { label: `In the store · ${priceLabel(p.price)}`, tone: "bg-emerald-50 text-emerald-700" } : p.status === "review" ? { label: "Being checked", tone: "bg-amber-50 text-amber-800" } : p.status === "rejected" ? { label: "Sent back", tone: "bg-rose-50 text-rose-700" } : p.status === "removed" ? { label: "Taken down", tone: "bg-slate-100 text-slate-600" } : { label: "Draft for the store", tone: "bg-slate-100 text-slate-600" }; };
  return <>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0"><p className="mb-2 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7]">{pagesOnly ? "Arise Pages" : "Plugin Maker"}</p>
        <h1 className={`text-3xl font-black tracking-tight sm:text-4xl ${ink}`}>What do you want to make<span className="text-[#7866e1]">?</span></h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{pagesOnly ? "Plans, notes, lists and tables on one page: start from a template or a blank page. Type / for any block, and drag blocks to move them or put them side by side." : "A page, a table, or a plugin: start from a template or from nothing, then use it, share it, or sell it in the Plugin Store."}</p></div>
      {isAdmin && !pagesOnly && <button type="button" className={soft} onClick={() => go({ k: "check" })} data-testid="maker-check-open"><ShieldCheck className="h-4 w-4" />Plugins to check</button>}
    </header>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <label className="relative sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${field} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${MAKER_TEMPLATES.length + tables.length} templates`} aria-label="Search templates" /></label>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none]">{cats.map((c) => <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c}
        className={`min-h-8 shrink-0 rounded-lg px-3 text-xs font-bold ${cat === c ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600"}`}>{c}</button>)}</div>
    </div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4" data-testid="maker-templates">
      <div className="flex min-h-[11rem] flex-col gap-2">
        <button type="button" onClick={() => startSpec(blankPage())} className="flex flex-1 flex-col items-center justify-center gap-1 rounded-[1.25rem] border-2 border-dashed border-violet-200 bg-violet-50/40 p-4 text-center text-violet-700" data-testid="maker-start-page">
          <Plus className="h-7 w-7" /><b className="text-sm font-extrabold">Blank page</b><span className="text-xs text-slate-500">Type, or / for any block</span></button>
        {!pagesOnly && <button type="button" onClick={() => start(null)} className="min-h-10 rounded-xl border border-violet-100 bg-white px-3 text-xs font-bold text-violet-700" data-testid="maker-start-blank">Blank plugin</button>}
      </div>
      {shown.map((t) => { const a = THEMES.find((x) => x.id === t.theme.id)!; return <article key={t.tid} className={`${card} flex flex-col overflow-hidden`}>
        <div className="flex h-20 flex-col gap-1.5 p-3" style={{ background: `color-mix(in srgb, ${t.theme.accent} 14%, white)` }}>
          <Tile icon={t.icon} color={t.theme.accent} size={32} />
          <span className="flex gap-1">{t.blocks.slice(0, 5).map((b, i) => { const I = kitIcon(BLOCK_INFO[b.type].icon); return <span key={i} className="flex h-5 w-5 items-center justify-center rounded-md bg-white/80" title={BLOCK_INFO[b.type].name} style={{ color: a.accent }}><I className="h-3 w-3" aria-hidden /></span>; })}</span>
        </div>
        <div className="flex flex-1 flex-col p-3"><b className={`text-sm font-extrabold ${ink}`}>{t.name}</b><span className="text-xs text-slate-500">{t.line}</span>
          <span className="mt-auto flex items-center pt-2"><span className="text-[11px] font-bold text-slate-400">{t.category}</span><button type="button" className={`${soft} ml-auto min-h-8 px-3 text-xs`} onClick={() => start(t.tid)} data-testid={`maker-use-${t.tid}`}>Use</button></span></div>
      </article>; })}
    </div>
    {shownTables.length > 0 && <section>
      <h2 className={`mb-2 text-base font-extrabold ${ink}`}>Tables <span className="text-xs font-bold text-slate-400">· a page with a table you can sort and total</span></h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4" data-testid="maker-table-templates">{shownTables.map((t) => <article key={t.id} className={`${card} flex flex-col p-3`}>
        <span className="flex items-center gap-2"><span className="h-8 w-8 shrink-0 rounded-lg" style={{ background: t.color }} /><b className={`min-w-0 flex-1 text-sm font-extrabold ${ink}`}>{t.name}</b></span>
        <span className="mt-1 text-xs text-slate-500">{t.tagline}</span>
        <span className="mt-auto flex items-center pt-2"><span className="truncate text-[11px] font-bold text-slate-400">{t.views.map((v) => v.name).join(" · ")}</span>
          <button type="button" className={`${soft} ml-auto min-h-8 px-3 text-xs`} onClick={() => startSpec(pageFromTableTemplate(t))} data-testid={`maker-use-table-${t.id}`}>Use</button></span>
      </article>)}</div>
    </section>}
    {!shown.length && !shownTables.length && <p className="text-sm text-slate-500">No template matches. Start with a blank page and build it your way.</p>}

    <section>
      <h2 className={`mb-2 text-base font-extrabold ${ink}`}>Yours</h2>
      {!loaded && !data.plugins.length ? <p className="text-sm text-slate-500">Loading…</p> : !data.plugins.length ? <p className={`${card} px-4 py-3 text-sm text-slate-500`}>Nothing made yet. Pick a template above or start blank.</p>
        : <ul className={`${card} divide-y divide-slate-100`}>{data.plugins.map((p) => { const st = status(p.id); return <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
          <Tile icon={p.icon} color={p.theme.accent} size={38} />
          <span className="min-w-0 flex-1"><b className={`block truncate text-sm font-extrabold ${ink}`}>{p.name}</b><span className="text-xs text-slate-500">{p.blocks.length} {p.blocks.length === 1 ? "block" : "blocks"} · {LAYOUTS[p.layout]}</span></span>
          {st && <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${st.tone}`}>{st.label}</span>}
          <span className="flex gap-1.5"><button type="button" className={`${primary} min-h-9`} onClick={() => go({ k: "use", id: p.id })}>Open</button><button type="button" className={`${soft} min-h-9`} onClick={() => go({ k: "studio", id: p.id })}><Pencil className="h-4 w-4" />Edit</button>
            <button type="button" className={`${plain} min-h-9 px-2.5`} onClick={() => copy(p.id)} aria-label={`Copy ${p.name}`}><Copy className="h-4 w-4" /></button>
            <button type="button" className={`${plain} min-h-9 px-2.5`} onClick={() => { if (window.confirm(`Delete ${p.name} and everything in it? A copy in the Plugin Store stays there.`)) remove(p.id); }} aria-label={`Delete ${p.name}`}><Trash2 className="h-4 w-4" /></button></span>
        </li>; })}</ul>}
    </section>
    {got.length > 0 && <section>
      <h2 className={`mb-2 text-base font-extrabold ${ink}`}>From the Plugin Store</h2>
      <ul className={`${card} divide-y divide-slate-100`}>{got.map((p) => <li key={p.id} className="flex items-center gap-3 px-4 py-3">
        <Tile icon={p.def.maker?.icon ?? "Sparkles"} color={p.def.maker?.theme?.accent ?? "#6e5ae0"} size={38} />
        <span className="min-w-0 flex-1"><b className={`block truncate text-sm font-extrabold ${ink}`}>{p.def.name}</b><span className="text-xs text-slate-500">Made by @{p.handle}</span></span>
        <button type="button" className={`${primary} min-h-9`} onClick={() => go({ k: "got", id: p.id })}>Open</button></li>)}</ul>
    </section>}
  </>;
}

/* ——— A plugin from the store ——— */
function Got({ id, api, today, say, back }: { id: string; api: Api; today: string; say: (m: string) => void; back: () => void }) {
  const [spec, setSpec] = useState<MakerSpec | null>(null);
  const [recs, setRecs] = useState<MakerRecord[]>([]);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => { api<{ records: MakerRecord[]; maker?: unknown }>(`/api/creator/records/${id}`).then((d) => { if (!d.maker) throw new Error("This plugin can't open here."); setSpec(cleanSpec(d.maker)); setRecs(cleanRecords(d.records)); }).catch((e) => { say(e.message); back(); }); }, [api, id, say, back]);
  const set: SetRecords = (update) => setRecs((all) => { const next = cleanRecords(update(all)); window.clearTimeout(t.current); t.current = window.setTimeout(() => { api(`/api/creator/records/${id}`, "PUT", { records: next }).catch(() => say("Couldn't save. Check your connection.")); }, 600); return next; });
  return <div className="space-y-3" data-testid="maker-got"><button type="button" className={plain} onClick={back}><ArrowLeft className="h-4 w-4" />Plugin Maker</button>
    {spec ? <MakerRun spec={spec} records={recs} setRecords={set} today={today} say={say} /> : <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>}</div>;
}

/* ——— The admin's check of plugins people made ——— */
function Check_({ api, today, say, back }: { api: Api; today: string; say: (m: string) => void; back: () => void }) {
  const [list, setList] = useState<any[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => api<{ plugins: any[] }>("/api/creator/admin/queue").then((d) => setList(d.plugins.filter((p) => (p.pending?.def ?? p.def)?.kind === "maker"))).catch((e) => { say(e.message); setList([]); }), [api, say]);
  useEffect(() => { void load(); }, [load]);
  const decide = async (id: string, ok: boolean) => { try { await api(`/api/creator/admin/${id}/decide`, "POST", { ok, note: notes[id] || "" }); say(ok ? "Approved. It's in the Plugin Store now." : "Sent back with your note."); void load(); } catch (e: any) { say(e.message); } };
  return <div className="space-y-4" data-testid="maker-check"><button type="button" className={plain} onClick={back}><ArrowLeft className="h-4 w-4" />Plugin Maker</button>
    <h1 className={`text-2xl font-black ${ink}`}>Plugins to check</h1>
    {!list ? <Loader2 className="h-6 w-6 animate-spin text-slate-400" /> : !list.length ? <p className={`${card} px-4 py-3 text-sm text-slate-500`}>Nothing waiting. New ones show up here as soon as someone sends one.</p>
      : list.map((p) => { const def = p.pending?.def ?? p.def; const spec = cleanSpec(def.maker); const price = p.pending?.price ?? p.price; return <section key={p.id} className={`${card} space-y-3 p-4`}>
        <div className="flex flex-wrap items-center gap-3"><Tile icon={spec.icon} color={spec.theme.accent} />
          <span className="min-w-0 flex-1"><b className={`block text-base font-extrabold ${ink}`}>{def.name}</b><span className="text-xs text-slate-500">@{p.handle} · {priceLabel(price)} · {spec.blocks.length} blocks{p.pending ? " · a change to a listed plugin" : ""}{p.reports ? ` · ${p.reports} reports` : ""}</span></span>
          <button type="button" className={soft} onClick={() => setOpen(open === p.id ? null : p.id)}><Eye className="h-4 w-4" />{open === p.id ? "Hide" : "Try it"}</button></div>
        <p className="text-sm text-slate-600">{def.description}</p>
        {open === p.id && <MakerRun spec={spec} records={[]} setRecords={() => {}} today={today} say={say} />}
        <input className={field} placeholder="A note if you send it back (they see it)" value={notes[p.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))} />
        <div className="flex gap-2"><button type="button" className={primary} onClick={() => void decide(p.id, true)}><Check className="h-4 w-4" />Approve: put it in the store</button><button type="button" className={plain} onClick={() => void decide(p.id, false)}><X className="h-4 w-4" />Send back</button></div>
      </section>; })}
  </div>;
}

/* ——— The Studio ——— */
type Tab = "add" | "block" | "look" | "layout" | "details" | "sell";
export function Studio({ spec, save, records, setRecords, today, say, back, api, me, setMe, listedId, listed, onListed, native, student, backLabel = "Plugin Maker" }: {
  spec: MakerSpec; save: (s: MakerSpec) => void; records: MakerRecord[]; setRecords: SetRecords; today: string; say: (m: string) => void; back: () => void; backLabel?: string;
  api: Api; me: { handle: string } | null | undefined; setMe: (m: { handle: string } | null) => void; listedId?: string; listed?: Listed; onListed: (id: string) => void; native: boolean; student: boolean;
}) {
  const [sel, setSel] = useState<string | null>(spec.blocks[0]?.id ?? null);
  const [tab, setTab] = useState<Tab>(spec.blocks.length ? "block" : "add");
  const [phonePanel, setPhonePanel] = useState(spec.layout !== "page");
  const [trying, setTrying] = useState(false);
  const history = useRef<MakerSpec[]>([]);
  const last = useRef({ key: "", at: 0 });
  // Not cleaned while typing (cleaning trims spaces off the end of a word being typed); cleaned on every load.
  // Typing in one block is one step of Undo (`coalesce`), not one step a letter.
  const change = (next: MakerSpec, coalesce?: string) => {
    const now = Date.now();
    if (!coalesce || coalesce !== last.current.key || now - last.current.at > 1500) history.current = [...history.current.slice(-49), spec];
    last.current = { key: coalesce ?? "", at: now };
    save(next);
  };
  const undo = () => { const prev = history.current.pop(); last.current = { key: "", at: 0 }; if (prev) save(prev); };
  // On a page, the Studio works on the page that's open (a page inside a page has its own blocks).
  const page = spec.layout === "page";
  const [path, setPathState] = useState<string[]>([]);
  const okPath = blocksAt(spec.blocks, path) ? path : [];
  const cur = blocksAt(spec.blocks, okPath) ?? spec.blocks;
  const flat = allBlocks(spec.blocks);
  const setPath = (p: string[]) => { setPathState(p); setSel(null); };
  const setCur = (fn: (l: Block[]) => Block[], coalesce?: string) => change({ ...spec, blocks: withBlocksAt(spec.blocks, okPath, fn) }, coalesce);
  const block = flat.find((b) => b.id === sel) ?? null;
  const setBlock = (b: Block) => change({ ...spec, blocks: replaceBlock(spec.blocks, b) }, `b-${b.id}`);
  const add = (type: BlockType) => {
    if (flat.length >= PAGE_LIMITS.total) { say(`A page can have up to ${PAGE_LIMITS.total} blocks.`); return; }
    if (cur.length >= (page ? PAGE_LIMITS.top : 24)) { say(page ? `A page can have up to ${PAGE_LIMITS.top} blocks. Put some in a page inside it.` : "A plugin can have up to 24 blocks. Make it a page to have more."); return; }
    const b = newBlock(type, flat);
    setCur((l) => insertAfter(l, l.some((x) => x.id === sel) ? sel : l[l.length - 1]?.id ?? null, b));
    setSel(b.id); setTab("block");
  };
  const move = (id: string, by: number) => {
    const rows = pageRows(cur); const r = rows.findIndex((row) => row.some((b) => b.id === id));
    const target = by < 0 ? rows[r - 1]?.[0] : rows[r + 1]?.[rows[r + 1].length - 1];
    if (r < 0 || !target) return;
    setCur((l) => moveBlock(l, id, target.id, by < 0 ? "before" : "after"));
  };
  const remove = (id: string) => { setCur((l) => removeBlock(l, id)); setSel(null); };
  const dupe = (b: Block) => { const c = copyBlock(b); c.title = b.title ? `${b.title} 2`.slice(0, 40) : ""; setCur((l) => insertAfter(l, b.id, c)); setSel(c.id); };
  /** Into a page that sits on this page, or up to the page around this one. */
  const moveTo = (b: Block, where: string | "up") => {
    const { beside: _b, ...moving } = b;
    const without = withBlocksAt(spec.blocks, okPath, (l) => removeBlock(l, b.id));
    const next = where === "up" ? withBlocksAt(without, okPath.slice(0, -1), (l) => insertAfter(l, okPath[okPath.length - 1], moving as Block))
      : withBlocksAt(without, [...okPath, where], (l) => [...l, moving as Block]);
    change({ ...spec, blocks: next }); setSel(null);
    say(where === "up" ? "Moved up a page." : "Moved into that page.");
  };

  const tabs: Array<[Tab, string]> = [["add", "Add"], ["block", "Block"], ["look", "Style"], ["layout", "Layout & buttons"], ["details", "Name & icon"], ...(!student ? [["sell", "Sell"] as [Tab, string]] : [])];
  const panel = (which: Tab) => which === "add" ? <Library add={add} />
    : which === "block" ? (block ? <BlockSettings b={block} spec={{ ...spec, blocks: flat }} set={setBlock} move={(by) => move(block.id, by)} remove={() => remove(block.id)} dupe={() => dupe(block)}
        pages={page ? cur.filter((x) => x.type === "page" && x.id !== block.id) : []} canGoUp={page && okPath.length > 0} moveTo={(w) => moveTo(block, w)} openPage={block.type === "page" ? () => setPath([...okPath, block.id]) : undefined} />
      : <p className="text-sm text-slate-500">{page ? "Click a line to type, or tap a block's handle to change it. Type / for any block." : "Tap a block in your plugin to change it, or add one."}</p>)
    : which === "look" ? <LookSettings spec={spec} change={change} />
    : which === "layout" ? <LayoutSettings spec={spec} change={change} />
    : which === "details" ? <Details spec={spec} change={change} />
    : <Sell spec={spec} api={api} me={me} setMe={setMe} listedId={listedId} listed={listed} onListed={onListed} say={say} native={native} />;
  const tabBar = (list: Array<[Tab, string]>) => <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 [scrollbar-width:none]">{list.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setPhonePanel(true); }}
    className={`min-h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`} data-testid={`maker-tab-${k}`}>{label}</button>)}</div>;

  if (trying) return <div className="space-y-3" data-testid="maker-trying"><div className="flex items-center gap-2"><button type="button" className={plain} onClick={() => setTrying(false)}><ArrowLeft className="h-4 w-4" />Back to the Studio</button><span className="text-sm text-slate-500">This is how it looks to someone using it.</span></div>
    <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say} /></div>;

  return <div className="space-y-3" data-testid="maker-studio">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={`${plain} px-2.5`} onClick={back} aria-label={`Back to ${backLabel}`}><ArrowLeft className="h-4 w-4" /></button>
      <Tile icon={spec.icon} color={spec.theme.accent} size={34} />
      <span className="min-w-0 flex-1"><span className="block text-[11px] font-extrabold uppercase tracking-[.16em] text-[#7869d7]">{page ? `Page${okPath.length ? ` · ${pathTitles(spec.blocks, okPath).join(" / ")}` : ""}` : "Plugin Maker · Studio"}</span><b className={`block truncate text-base font-extrabold ${ink}`}>{spec.name}</b></span>
      <button type="button" className={`${plain} px-2.5`} onClick={undo} disabled={!history.current.length} aria-label="Undo"><Undo2 className="h-4 w-4" /><span className="hidden sm:inline">Undo</span></button>
      <button type="button" className={plain} onClick={() => setTrying(true)} data-testid="maker-try"><Eye className="h-4 w-4" />Try it</button>
      {!student && <button type="button" className={primary} onClick={() => { setTab("sell"); setPhonePanel(true); }} data-testid="maker-sell-open"><Store className="h-4 w-4" />Price & submit</button>}
    </div>
    {/* Phone and tablet: the settings above the plugin, in tabs, folded away with one tap. */}
    <div className={`${card} p-3 lg:hidden`}>
      <div className="flex items-center gap-2">{tabBar(tabs)}<button type="button" className="ml-auto shrink-0 text-xs font-bold text-violet-700" onClick={() => setPhonePanel(!phonePanel)}>{phonePanel ? "Hide" : "Show"}</button></div>
      {phonePanel && <div className="mt-3 max-h-[55vh] overflow-y-auto">{panel(tab)}</div>}
    </div>
    <div className="grid gap-3 lg:grid-cols-[13.5rem_minmax(0,1fr)_19rem]">
      <aside className={`${card} hidden max-h-[calc(100vh-12rem)] overflow-y-auto p-3 lg:block`}><p className={lbl}>Add a block</p><Library add={add} compact /></aside>
      <div className="min-w-0 rounded-[1.25rem] border border-[#ececf2] bg-[repeating-linear-gradient(0deg,#fbfbfe_0_19px,#f1f0f7_19px_20px)] p-3 sm:p-4">
        <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say}
          edit={{ selected: sel, onSelect: (id) => { setSel(id); const b = flat.find((x) => x.id === id); if (!page || !b || !["text", "toggle", "callout", "image"].includes(b.type)) setTab("block"); }, ...(page ? { path: okPath, setPath, setBlocks: setCur } : {}) }} />
      </div>
      <aside className={`${card} hidden max-h-[calc(100vh-12rem)] overflow-y-auto p-3 lg:block`}>{tabBar(tabs.filter(([k]) => k !== "add"))}<div className="mt-3">{panel(tab === "add" ? "block" : tab)}</div></aside>
    </div>
  </div>;
}

function Library({ add, compact }: { add: (t: BlockType) => void; compact?: boolean }) {
  return <div className="space-y-3" data-testid="maker-library">{BLOCK_GROUPS.map((g) => <div key={g}>
    <p className="mb-1.5 text-[11px] font-bold text-slate-400">{g}</p>
    <div className={`grid gap-1.5 ${compact ? "grid-cols-2" : "grid-cols-3 sm:grid-cols-4"}`}>{BLOCK_TYPES.filter((t) => BLOCK_INFO[t].group === g).map((t) => { const I = kitIcon(BLOCK_INFO[t].icon); return <button key={t} type="button" onClick={() => add(t)} title={BLOCK_INFO[t].line}
      className="flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-white px-1 py-2 text-center text-[11px] font-bold text-slate-700 hover:border-violet-300 hover:bg-violet-50" data-testid={`maker-add-${t}`}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><I className="h-4 w-4" aria-hidden /></span>{BLOCK_INFO[t].name}</button>; })}</div>
  </div>)}</div>;
}

/* ——— Settings for one block ——— */
/** What a block's reminder says, for its settings. */
const REMIND_LINE: Partial<Record<BlockType, string>> = {
  list: "Names what's due today (with a repeat set), or how many are left.", table: "Names what's due today (with a repeat set), or how many are left.", board: "How many aren't in the last column yet.",
  calendar: "What's on today.", checklist: "How many are left to tick.", tracker: "How far you are from today's goal.", goal: "How close you are to the target.",
  timer: "A nudge to start, if you haven't today.", countdown: "A week before, the day before and on the day.", form: "A nudge to fill it in, if you haven't today.",
  notes: "A nudge to write.", quiz: "A nudge to take it.", cards: "A nudge to see today's card.",
};
const Row = ({ label, children }: { label: string; children: ReactNode }) => <label className="block"><span className={lbl}>{label}</span>{children}</label>;
const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
const sel = (value: string, onChange: (v: string) => void, options: Array<[string, string]>, label: string) => <select className={field} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;

export function BlockSettings({ b, spec, set, move, remove, dupe, pages = [], canGoUp, moveTo, openPage }: {
  b: Block; spec: MakerSpec; set: (b: Block) => void; move: (by: number) => void; remove: () => void; dupe: () => void;
  /** On a page: pages on this page to move the block into, whether it can go up a page, and opening a page block. */
  pages?: Block[]; canGoUp?: boolean; moveTo?: (where: string | "up") => void; openPage?: () => void;
}) {
  const p = (patch: Partial<Block>) => set({ ...b, ...patch });
  const fields = b.fields ?? [];
  const fieldOpts = (types?: MField["type"][]) => [["", "None"] as [string, string], ...fields.filter((f) => !types || types.includes(f.type)).map((f) => [f.key, f.label] as [string, string])];
  const others = spec.blocks.filter((x) => x.id !== b.id);
  const I = kitIcon(BLOCK_INFO[b.type].icon);
  return <div className="space-y-3" data-testid="maker-block-settings">
    <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700"><I className="h-4 w-4" aria-hidden /></span><b className={`flex-1 text-sm ${ink}`}>{BLOCK_INFO[b.type].name}</b>
      <button type="button" className={`${plain} min-h-8 px-2`} onClick={() => move(-1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></button><button type="button" className={`${plain} min-h-8 px-2`} onClick={() => move(1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
      <button type="button" className={`${plain} min-h-8 px-2`} onClick={dupe} aria-label="Copy block"><Copy className="h-4 w-4" /></button><button type="button" className={`${plain} min-h-8 px-2 text-rose-600`} onClick={remove} aria-label="Delete block"><Trash2 className="h-4 w-4" /></button></div>
    {!["text", "callout", "divider", "image"].includes(b.type) && <Row label={b.type === "toggle" ? "Shows" : b.type === "page" ? "Page name" : "Title"}><input className={field} value={b.title} maxLength={b.type === "toggle" ? 120 : 40} onChange={(e) => p({ title: e.target.value })} /></Row>}
    <PageBlockSettings b={b} p={p} openPage={openPage} />
    {spec.layout === "page" && <div className="space-y-2 rounded-xl bg-slate-50 p-2.5">
      <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!b.beside} onChange={(e) => p({ beside: e.target.checked || undefined })} className="h-4 w-4 accent-violet-600" data-testid="maker-beside" />Beside the block before it (columns)</label>
      <p className="text-[11px] text-slate-400">Or drag its handle onto the right side of another block. Up to three side by side; on a phone they stack.</p>
      {moveTo && (pages.length > 0 || canGoUp) && sel("", (v) => { if (v) moveTo(v); }, [["", "Move to another page…"], ...(canGoUp ? [["up", "Up to the page around this one"] as [string, string]] : []), ...pages.map((x) => [x.id, `Into ${x.title || "Untitled"}`] as [string, string])], "Move to a page")}
    </div>}
    {(spec.layout === "two" || spec.layout === "grid") && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!b.wide} onChange={(e) => p({ wide: e.target.checked })} className="h-4 w-4 accent-violet-600" />The whole width</label>}
    {REMINDABLE.includes(b.type) && <div className="rounded-xl bg-violet-50/60 p-2.5" data-testid="maker-remind">
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" checked={!!b.remind} onChange={(e) => p({ remind: e.target.checked ? { time: b.remind?.time ?? "09:00" } : undefined })} className="h-4 w-4 accent-violet-600" /><Bell className="h-4 w-4 text-violet-600" />Remind me every day</label>
      {b.remind && <><input type="time" className={`${field} mt-2`} value={b.remind.time} onChange={(e) => e.target.value && p({ remind: { time: e.target.value } })} aria-label="Reminder time" />
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{REMIND_LINE[b.type] ?? "A note at this time."} Only when there's something to say. It comes to your phones and computers with Arise notifications on.</p></>}
    </div>}

    {b.fields && <div><span className={lbl}>{b.type === "photos" ? "Caption and details" : "Fields"}</span>
      <div className="space-y-1.5">{fields.map((f, i) => <div key={f.key} className="rounded-xl border border-slate-100 p-2">
        <div className="flex gap-1.5"><input className={field} value={f.label} maxLength={30} aria-label="Field name" onChange={(e) => p({ fields: fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
          {sel(f.type, (v) => p({ fields: fields.map((x, j) => (j === i ? { ...x, type: v as MField["type"] } : x)) }), FIELD_TYPES.map((t) => [t, FIELD_LABEL[t]]), "Kind")}
          <button type="button" className={`${plain} min-h-10 px-2`} disabled={fields.length <= 1 && b.type !== "photos"} onClick={() => p({ fields: fields.filter((_, j) => j !== i) })} aria-label={`Remove ${f.label}`}><X className="h-4 w-4" /></button></div>
        {f.type === "choice" && <input className={`${field} mt-1.5`} placeholder="Choices, with commas" defaultValue={(f.options ?? []).join(", ")} onBlur={(e) => p({ fields: fields.map((x, j) => (j === i ? { ...x, options: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } : x)) })} />}
      </div>)}</div>
      {fields.length < 12 && <button type="button" className={`${soft} mt-1.5 min-h-8 text-xs`} onClick={() => p({ fields: [...fields, { key: FIELD_KEYS.find((k) => !fields.some((f) => f.key === k))!, label: "New field", type: "text" }] })}><Plus className="h-4 w-4" />Add a field</button>}
    </div>}
    {(b.type === "list" || b.type === "table" || b.type === "board") && <Row label={b.type === "board" ? "Columns, with commas" : "Stages, with commas (optional)"}><input className={field} defaultValue={(b.statuses ?? []).join(", ")} key={`${b.id}s`} onBlur={(e) => p({ statuses: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} placeholder="To do, Doing, Done" /></Row>}
    {(b.type === "list" || b.type === "table") && <>
      <div><span className={lbl}>Repeats (for a due date)</span><div className="grid grid-cols-2 gap-1.5">
        {sel(b.due?.every ?? "", (v) => p({ due: v && b.due?.last ? { every: v, last: b.due.last } : v ? { every: v, last: fields.find((f) => f.type === "date")?.key ?? "" } : undefined }), fieldOpts(["days", "number"]), "Every")}
        {sel(b.due?.last ?? "", (v) => p({ due: v && b.due?.every ? { every: b.due.every, last: v } : undefined }), fieldOpts(["date"]), "Last done")}</div>
        <p className="mt-1 text-[11px] text-slate-400">Pick an "Every … days" field and a date field: each row shows when it's due next.</p></div>
      <div><span className={lbl}>Button on each row</span><div className="grid grid-cols-2 gap-1.5">
        {sel(b.rowAction?.kind ?? "", (v) => p({ rowAction: v ? { label: b.rowAction?.label || (v === "done" ? "Done" : v === "today" ? "Did it" : "+1"), kind: v as "done", ...(v === "today" ? { field: fields.find((f) => f.type === "date")?.key } : v === "plus" ? { field: fields.find((f) => f.type === "number")?.key } : {}) } : undefined }), [["", "No button"], ["done", "Tick it done"], ["today", "Put today in a date"], ["plus", "Add 1 to a number"]], "Button")}
        {b.rowAction && <input className={field} value={b.rowAction.label} maxLength={16} onChange={(e) => p({ rowAction: { ...b.rowAction!, label: e.target.value } })} aria-label="Button words" />}</div>
        {b.rowAction && b.rowAction.kind !== "done" && <div className="mt-1.5">{sel(b.rowAction.field ?? "", (v) => p({ rowAction: { ...b.rowAction!, field: v } }), fieldOpts(b.rowAction.kind === "today" ? ["date"] : ["number"]), "Which field")}</div>}</div>
    </>}
    {b.type === "calendar" && <Row label="Date field">{sel(b.dateField ?? "", (v) => p({ dateField: v }), fieldOpts(["date"]).slice(1), "Date field")}</Row>}
    {b.fields && b.type !== "photos" && b.type !== "form" && <Row label="Add up at the bottom">{sel(b.sumField ?? "", (v) => p({ sumField: v || undefined }), fieldOpts(["number", "money"]), "Total")}</Row>}
    {(b.type === "notes" || b.type === "form") && <Row label="A line on top"><input className={field} value={b.prompt ?? ""} maxLength={120} onChange={(e) => p({ prompt: e.target.value })} /></Row>}

    {b.type === "checklist" && <Row label="Items, one a line"><textarea className={`${field} min-h-[8rem] py-2`} key={`${b.id}i`} defaultValue={(b.items ?? []).join("\n")} onBlur={(e) => p({ items: lines(e.target.value) })} /></Row>}
    {(b.type === "tracker" || b.type === "counter" || b.type === "goal") && <div className="grid grid-cols-2 gap-2">
      <Row label="Counting"><input className={field} value={b.unit ?? ""} maxLength={20} onChange={(e) => p({ unit: e.target.value })} placeholder="glasses, minutes, dollars" /></Row>
      <Row label="Each tap"><input className={field} inputMode="decimal" value={b.step ?? 1} onChange={(e) => p({ step: Number(e.target.value) || 1 })} /></Row>
      {b.type !== "counter" && <Row label={b.type === "goal" ? "Target" : "Daily goal"}><input className={field} inputMode="decimal" value={b.goal ?? ""} onChange={(e) => p({ goal: Number(e.target.value) || undefined })} /></Row>}
      {b.type === "tracker" && <label className="col-span-2 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!b.lower} onChange={(e) => p({ lower: e.target.checked })} className="h-4 w-4 accent-violet-600" />Less is better (stay under the goal)</label>}
      {b.type === "counter" && <div className="col-span-2"><Row label="Counts, one a line"><textarea className={`${field} min-h-[5rem] py-2`} key={`${b.id}c`} defaultValue={(b.counters ?? []).join("\n")} onBlur={(e) => p({ counters: lines(e.target.value) })} /></Row></div>}
    </div>}
    {b.type === "timer" && <Row label="Minutes to pick from, with commas"><input className={field} key={`${b.id}m`} defaultValue={(b.minutes ?? []).join(", ")} onBlur={(e) => p({ minutes: e.target.value.split(",").map(Number).filter((n) => n > 0) })} /></Row>}
    {b.type === "countdown" && <div><span className={lbl}>Days to count down to</span>{(b.events ?? []).map((ev, i) => <div key={i} className="mb-1.5 flex gap-1.5">
      <input className={field} value={ev.label} onChange={(e) => p({ events: b.events!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} aria-label="What" />
      <input className={field} type="date" value={ev.date} onChange={(e) => p({ events: b.events!.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} aria-label="Date" />
      <button type="button" className={`${plain} px-2`} onClick={() => p({ events: b.events!.filter((_, j) => j !== i) })} aria-label="Remove"><X className="h-4 w-4" /></button></div>)}
      <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => p({ events: [...(b.events ?? []), { label: "New day", date: todayStr() }] })}><Plus className="h-4 w-4" />Add a day</button></div>}
    {b.type === "chart" && <>
      <Row label="Chart from">{sel(b.source ?? "", (v) => p({ source: v || undefined }), [["", "Pick a block"], ...others.filter((x) => ["tracker", "counter", "goal", "list", "table", "board", "form"].includes(x.type)).map((x) => [x.id, x.title] as [string, string])], "Chart from")}</Row>
      {(() => { const src = others.find((x) => x.id === b.source); return src?.fields ? <Row label="Add up">{sel(b.sourceField ?? "", (v) => p({ sourceField: v || undefined }), [["", "How many"], ...src.fields.filter((f) => f.type === "number" || f.type === "money").map((f) => [f.key, f.label] as [string, string])], "Add up")}</Row> : null; })()}
    </>}
    {b.type === "stats" && <StatsSettings b={b} others={others} set={(stats) => p({ stats })} />}
    {b.type === "cards" && <Row label="Cards, one a line (front | back)"><textarea className={`${field} min-h-[9rem] py-2`} key={`${b.id}k`} defaultValue={(b.cards ?? []).map((c) => (c.a ? `${c.t} | ${c.a}` : c.t)).join("\n")} onBlur={(e) => p({ cards: lines(e.target.value).map((l) => { const [t, a] = l.split("|").map((s) => s.trim()); return a ? { t, a } : { t }; }) })} /></Row>}
    {b.type === "quiz" && <div className="space-y-2"><span className={lbl}>Questions</span>{(b.questions ?? []).map((q, i) => <div key={i} className="space-y-1.5 rounded-xl border border-slate-100 p-2">
      <div className="flex gap-1.5"><input className={field} value={q.q} onChange={(e) => p({ questions: b.questions!.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} aria-label="Question" /><button type="button" className={`${plain} px-2`} onClick={() => p({ questions: b.questions!.filter((_, j) => j !== i) })} aria-label="Remove question"><X className="h-4 w-4" /></button></div>
      <textarea className={`${field} min-h-[4.5rem] py-2`} key={`${b.id}q${i}`} defaultValue={q.choices.join("\n")} placeholder="Answers, one a line" onBlur={(e) => { const choices = lines(e.target.value).slice(0, 4); p({ questions: b.questions!.map((x, j) => (j === i ? { ...x, choices, answer: Math.min(x.answer, Math.max(0, choices.length - 1)) } : x)) }); }} />
      {sel(String(q.answer), (v) => p({ questions: b.questions!.map((x, j) => (j === i ? { ...x, answer: Number(v) } : x)) }), q.choices.map((c, k) => [String(k), `Right answer: ${c}`]), "Right answer")}</div>)}
      <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => p({ questions: [...(b.questions ?? []), { q: "New question?", choices: ["Yes", "No"], answer: 0 }] })}><Plus className="h-4 w-4" />Add a question</button></div>}
    {b.type === "calculator" && <CalcSettings b={b} set={p} />}
    {b.type === "links" && <div><span className={lbl}>Links</span>{(b.links ?? []).map((l, i) => <div key={i} className="mb-1.5 flex gap-1.5">
      <input className={field} value={l.label} placeholder="Button" onChange={(e) => p({ links: b.links!.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} aria-label="Button" />
      <input className={field} defaultValue={l.url} placeholder="example.com" onBlur={(e) => p({ links: b.links!.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} aria-label="Web address" />
      <button type="button" className={`${plain} px-2`} onClick={() => p({ links: b.links!.filter((_, j) => j !== i) })} aria-label="Remove"><X className="h-4 w-4" /></button></div>)}
      <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => p({ links: [...(b.links ?? []), { label: "Open", url: "https://arisetodo.com" }] })}><Plus className="h-4 w-4" />Add a link</button>
      <p className="mt-1 text-[11px] text-slate-400">For your own use. Plugins for sale can't have links.</p></div>}
  </div>;
}

/** Settings for page blocks: a text block's style, a callout's icon and color, a picture, a page, a database. */
function PageBlockSettings({ b, p, openPage }: { b: Block; p: (patch: Partial<Block>) => void; openPage?: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  if (b.type === "text") return <div className="space-y-2">
    <div><span className={lbl}>Style</span><div className="grid grid-cols-4 gap-1">{TEXT_STYLES.map((st) => <button key={st} type="button" aria-pressed={b.style === st} title={TEXT_STYLE_INFO[st].name} onClick={() => p({ style: st as TextStyle })}
      className={`min-h-9 rounded-lg text-xs font-black ${b.style === st ? "bg-[#232139] text-white" : "bg-slate-100 text-slate-600"}`}>{TEXT_STYLE_INFO[st].mark}</button>)}</div></div>
    <p className="text-[11px] text-slate-400">Shortcuts as you type: # heading, - list, 1. numbered, [] to-do, &gt; quote, / any block.</p>
  </div>;
  if (b.type === "callout") return <div className="space-y-2">
    <Row label="Color">{sel(b.tone ?? "accent", (v) => p({ tone: v as Block["tone"] }), CALLOUT_TONES.map((t) => [t, t === "accent" ? "Theme" : t[0].toUpperCase() + t.slice(1)]), "Color")}</Row>
    <div><span className={lbl}>Icon</span><div className="grid max-h-36 grid-cols-8 gap-1 overflow-y-auto">{MAKER_ICONS.map((ic) => { const I = kitIcon(ic); return <button key={ic} type="button" aria-pressed={b.icon === ic} aria-label={ic} onClick={() => p({ icon: ic })}
      className={`grid h-8 place-items-center rounded-lg ${b.icon === ic ? "bg-[#232139] text-white" : "bg-slate-50 text-slate-600"}`}><I className="h-4 w-4" aria-hidden /></button>; })}</div></div>
  </div>;
  if (b.type === "image") return <div className="space-y-2">
    <input ref={file} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const d = await smallPicture(f); if (d) p({ img: d }); }} />
    <button type="button" className={soft} onClick={() => file.current?.click()}>{b.img ? "Change the picture" : "Add a picture"}</button>
    <Row label="Caption"><input className={field} value={b.caption ?? ""} maxLength={140} onChange={(e) => p({ caption: e.target.value })} /></Row>
    <p className="text-[11px] text-slate-400">Pictures are made smaller to keep in the page (up to {PAGE_LIMITS.images} a page).</p>
  </div>;
  if (b.type === "page") return <div className="space-y-2">
    {openPage && <button type="button" className={primary} onClick={openPage} data-testid="maker-open-page">Open this page</button>}
    <div><span className={lbl}>Icon</span><div className="grid max-h-36 grid-cols-8 gap-1 overflow-y-auto">{MAKER_ICONS.map((ic) => { const I = kitIcon(ic); return <button key={ic} type="button" aria-pressed={b.icon === ic} aria-label={ic} onClick={() => p({ icon: ic })}
      className={`grid h-8 place-items-center rounded-lg ${b.icon === ic ? "bg-[#232139] text-white" : "bg-slate-50 text-slate-600"}`}><I className="h-4 w-4" aria-hidden /></button>; })}</div></div>
  </div>;
  if (b.type === "database") return <p className="rounded-xl bg-violet-50 p-2.5 text-xs leading-5 text-violet-800">Change its columns, views (table, board, calendar, cards), formulas and totals right in the table. Rows you add are kept with the page.</p>;
  if (b.type === "todos" || b.type === "agenda") { const scopes: Record<string, string> = b.type === "todos" ? TODO_SCOPES : AGENDA_SCOPES; return <div className="space-y-2">
    <Row label="Shows">{sel(b.scope ?? Object.keys(scopes)[0], (v) => p({ scope: v }), Object.entries(scopes), "Shows")}</Row>
    <p className="text-[11px] text-slate-400">{b.type === "todos" ? "Your real to-dos from the hub this page is opened in: tick them or add one, and they're on your list too." : "The real calendar of the hub this page is opened in."} In LifeHub, FamilyHub and WorkHub.</p>
  </div>; }
  if (b.type === "toggle") return <Row label="What it opens to"><textarea className={`${field} min-h-[6rem] py-2`} value={b.text ?? ""} onChange={(e) => p({ text: e.target.value })} /></Row>;
  return null;
}

function StatsSettings({ b, others, set }: { b: Block; others: Block[]; set: (s: StatDef[]) => void }) {
  const stats = b.stats ?? [];
  const whats = (of?: Block): Array<[StatDef["what"], string]> => !of ? [["count", "How many"]]
    : of.type === "tracker" ? [["today", "Today"], ["streak", "Streak (days)"], ["total", "All time"]]
    : of.type === "counter" || of.type === "goal" ? [["today", "Now"], ["total", "Total"]]
    : of.type === "checklist" ? [["count", "Items"], ["done", "Ticked"]]
    : [["count", "How many"], ["open", "Not done"], ["done", "Done"], ...(of.due ? [["due", "Due now"] as [StatDef["what"], string]] : []), ...((of.fields ?? []).some((f) => f.type === "number" || f.type === "money") ? [["sum", "Total of a field"] as [StatDef["what"], string]] : [])];
  return <div className="space-y-2"><span className={lbl}>Numbers (up to 4)</span>{stats.map((s, i) => { const of = others.find((x) => x.id === s.of); const up = (patch: Partial<StatDef>) => set(stats.map((x, j) => (j === i ? { ...x, ...patch } : x))); return <div key={i} className="space-y-1.5 rounded-xl border border-slate-100 p-2">
    <div className="flex gap-1.5"><input className={field} value={s.label} maxLength={24} onChange={(e) => up({ label: e.target.value })} aria-label="Label" /><button type="button" className={`${plain} px-2`} onClick={() => set(stats.filter((_, j) => j !== i))} aria-label="Remove"><X className="h-4 w-4" /></button></div>
    <div className="grid grid-cols-2 gap-1.5">{sel(s.of, (v) => up({ of: v, what: whats(others.find((x) => x.id === v))[0][0] }), [["", "From…"], ...others.filter((x) => x.type !== "stats").map((x) => [x.id, x.title] as [string, string])], "From")}
      {sel(s.what, (v) => up({ what: v as StatDef["what"] }), whats(of), "What")}</div>
    {s.what === "sum" && of?.fields && sel(s.field ?? "", (v) => up({ field: v }), of.fields.filter((f) => f.type === "number" || f.type === "money").map((f) => [f.key, f.label]), "Field")}
  </div>; })}
    {stats.length < 4 && <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => set([...stats, { label: "Number", of: others.find((x) => x.type !== "stats")?.id ?? "", what: "count" }])}><Plus className="h-4 w-4" />Add a number</button>}</div>;
}

function CalcSettings({ b, set }: { b: Block; set: (p: Partial<Block>) => void }) {
  const inputs = b.inputs ?? [];
  const letters = "abcdefgh".split("");
  const ok = calc(b.formula ?? "", Object.fromEntries(inputs.map((x) => [x.key, 1]))) !== null;
  return <div className="space-y-2"><span className={lbl}>Boxes to fill in</span>{inputs.map((x, i) => <div key={x.key} className="flex items-center gap-1.5">
    <span className="flex h-10 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-sm font-black text-violet-700">{x.key}</span>
    <input className={field} value={x.label} onChange={(e) => set({ inputs: inputs.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)) })} aria-label="Box name" />
    <input className={`${field} w-20`} value={x.unit ?? ""} placeholder="unit" onChange={(e) => set({ inputs: inputs.map((y, j) => (j === i ? { ...y, unit: e.target.value } : y)) })} aria-label="Unit" />
    <button type="button" className={`${plain} px-2`} onClick={() => set({ inputs: inputs.filter((_, j) => j !== i) })} aria-label="Remove"><X className="h-4 w-4" /></button></div>)}
    {inputs.length < 8 && <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => set({ inputs: [...inputs, { key: letters.find((l) => !inputs.some((x) => x.key === l))!, label: "Number" }] })}><Plus className="h-4 w-4" />Add a box</button>}
    <Row label="The math (use the letters)"><input className={`${field} font-mono`} value={b.formula ?? ""} onChange={(e) => set({ formula: e.target.value })} placeholder="a * b / 100" /></Row>
    <p className={`text-[11px] ${ok ? "text-emerald-700" : "text-rose-600"}`}>{ok ? "The math works." : "That math can't be worked out yet."} You can use + − * / ^ %, brackets, round(x, 2), min, max, sqrt and abs.</p>
    <div className="grid grid-cols-2 gap-1.5"><Row label="Answer called"><input className={field} value={b.resultLabel ?? ""} onChange={(e) => set({ resultLabel: e.target.value })} /></Row><Row label="Answer unit"><input className={field} value={b.resultUnit ?? ""} onChange={(e) => set({ resultUnit: e.target.value })} placeholder="$, %, miles" /></Row></div>
  </div>;
}

/* ——— Look, layout, buttons, name ——— */
function LookSettings({ spec, change }: { spec: MakerSpec; change: (s: MakerSpec) => void }) {
  const th = spec.theme;
  const set = (patch: Partial<MakerSpec["theme"]>) => change({ ...spec, theme: { ...th, ...patch } });
  const choice = <K extends string>(label: string, all: Record<K, string>, value: K, on: (v: K) => void) => <div><span className={lbl}>{label}</span><div className="flex flex-wrap gap-1.5">{(Object.keys(all) as K[]).map((k) =>
    <button key={k} type="button" aria-pressed={value === k} onClick={() => on(k)} className={`min-h-8 rounded-lg px-3 text-xs font-bold ${value === k ? "bg-[#232139] text-white" : "bg-slate-100 text-slate-600"}`}>{all[k]}</button>)}</div></div>;
  return <div className="space-y-4" data-testid="maker-look">
    <div><span className={lbl}>Theme</span><div className="grid grid-cols-3 gap-1.5">{THEMES.map((t) => <button key={t.id} type="button" aria-pressed={th.id === t.id} onClick={() => set({ id: t.id, accent: t.accent, surface: "dark" in t && t.dark ? "dark" : th.surface === "dark" ? "white" : th.surface })}
      className={`flex items-center gap-2 rounded-xl border p-2 text-left text-xs font-bold ${th.id === t.id ? "border-[#232139]" : "border-slate-100"}`}><i className="h-5 w-5 shrink-0 rounded-md" style={{ background: t.accent }} />{t.name}</button>)}</div></div>
    <Row label="Your own color"><input type="color" value={th.accent} onChange={(e) => set({ accent: e.target.value })} className="h-10 w-full cursor-pointer rounded-xl border border-slate-200 bg-white p-1" /></Row>
    {choice("Type", FONTS, th.font, (font) => set({ font }))}
    {choice("Corners", CORNERS, th.corners, (corners) => set({ corners }))}
    {choice("Background", SURFACES, th.surface, (surface) => set({ surface }))}
    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={th.banner} onChange={(e) => set({ banner: e.target.checked })} className="h-4 w-4 accent-violet-600" />A colored banner on top</label>
    <div className="rounded-xl p-3" style={themeStyle(spec)}><div className="rounded-[var(--mk-r)] bg-[var(--mk-soft)] p-3 text-[13px] font-bold text-[var(--mk-a)]" style={{ fontFamily: "var(--mk-font)" }}>This is how your plugin's type and color look.</div></div>
  </div>;
}

function LayoutSettings({ spec, change }: { spec: MakerSpec; change: (s: MakerSpec) => void }) {
  const acts = spec.actions;
  const setActs = (a: QuickAction[]) => change({ ...spec, actions: a });
  const fits = (k: QuickAction["kind"]) => allBlocks(spec.blocks).filter((b) => k === "open" || ACTION_INFO[k].needs.includes(b.type));
  // Leaving a page keeps every block only while it fits a plugin's 24.
  const tooBig = spec.layout === "page" && spec.blocks.length > 24;
  const iconFor: Record<QuickAction["kind"], string> = { add: "Plus", reset: "RotateCcw", random: "Shuffle", share: "Send", open: "ArrowRight" };
  return <div className="space-y-4" data-testid="maker-layout">
    <div><span className={lbl}>Layout</span><div className="grid grid-cols-2 gap-1.5">{(Object.keys(LAYOUTS) as Array<keyof typeof LAYOUTS>).map((k) => <button key={k} type="button" aria-pressed={spec.layout === k} disabled={tooBig && k !== "page"} onClick={() => change({ ...spec, layout: k })}
      className={`rounded-xl border p-2.5 text-left disabled:opacity-40 ${spec.layout === k ? "border-[#232139] bg-slate-50" : "border-slate-100"}`}><b className="block text-xs">{LAYOUTS[k]}</b><span className="text-[11px] text-slate-500">{k === "free" ? "Move and size anything" : k === "page" ? "Write, drag, columns" : k === "stack" ? "Blocks one under another" : k === "two" ? "Side by side on wide screens" : k === "tabs" ? "Each block is a tab" : "Tiles, like a dashboard"}</span></button>)}</div>
      {tooBig && <p className="mt-1 text-[11px] text-slate-400">This page has more than 24 blocks, so it stays a page.</p>}</div>
    {spec.layout === "page" && <div className="space-y-3" data-testid="maker-page-look">
      <div><span className={lbl}>Cover</span><div className="grid grid-cols-4 gap-1.5">{(Object.keys(COVERS) as Cover[]).map((c) => { const st = coverStyle(c, spec.theme.accent); return <button key={c} type="button" aria-pressed={(spec.cover ?? "none") === c} onClick={() => change({ ...spec, cover: c === "none" ? undefined : c })}
        className={`overflow-hidden rounded-xl border text-[11px] font-bold ${(spec.cover ?? "none") === c ? "border-[#232139]" : "border-slate-100"}`}><span className="block h-7 bg-slate-50" style={st ?? undefined} /><span className="block py-1">{COVERS[c]}</span></button>; })}</div></div>
      <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!spec.wide} onChange={(e) => change({ ...spec, wide: e.target.checked || undefined })} className="h-4 w-4 accent-violet-600" />Full width</label>
    </div>}
    <div><span className={lbl}>Buttons on top (up to 4)</span>
      {acts.map((a, i) => <div key={i} className="mb-1.5 space-y-1.5 rounded-xl border border-slate-100 p-2">
        <div className="flex gap-1.5"><input className={field} value={a.label} maxLength={18} onChange={(e) => setActs(acts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label="Button words" />
          <button type="button" className={`${plain} px-2`} onClick={() => setActs(acts.filter((_, j) => j !== i))} aria-label="Remove button"><X className="h-4 w-4" /></button></div>
        <div className="grid grid-cols-2 gap-1.5">{sel(a.kind, (v) => { const k = v as QuickAction["kind"]; setActs(acts.map((x, j) => (j === i ? { ...x, kind: k, icon: iconFor[k], block: k === "share" ? "" : fits(k)[0]?.id ?? "" } : x))); }, (Object.keys(ACTION_INFO) as QuickAction["kind"][]).map((k) => [k, ACTION_INFO[k].label]), "What it does")}
          {a.kind !== "share" && sel(a.block, (v) => setActs(acts.map((x, j) => (j === i ? { ...x, block: v } : x))), [["", "Which block"], ...fits(a.kind).map((b) => [b.id, b.title] as [string, string])], "Which block")}</div>
        <p className="text-[11px] text-slate-400">{ACTION_INFO[a.kind].line}</p></div>)}
      {acts.length < 4 && <button type="button" className={`${soft} min-h-8 text-xs`} onClick={() => { const b = fits("add")[0]; setActs([...acts, b ? { label: `Add`, icon: "Plus", kind: "add", block: b.id } : { label: "Share", icon: "Send", kind: "share", block: "" }]); }}><Plus className="h-4 w-4" />Add a button</button>}
    </div>
  </div>;
}

function Details({ spec, change }: { spec: MakerSpec; change: (s: MakerSpec) => void }) {
  return <div className="space-y-3" data-testid="maker-details">
    <Row label="Name"><input className={field} value={spec.name} maxLength={40} onChange={(e) => change({ ...spec, name: e.target.value })} /></Row>
    <Row label="One line about it"><input className={field} value={spec.tagline} maxLength={80} onChange={(e) => change({ ...spec, tagline: e.target.value })} placeholder="Water, feed and repot on time" /></Row>
    <Row label="Kind">{sel(spec.category, (v) => change({ ...spec, category: v }), MAKER_CATEGORIES.map((c) => [c, c]), "Kind")}</Row>
    <div><span className={lbl}>Icon</span><div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-6">{MAKER_ICONS.map((ic) => { const I = kitIcon(ic); return <button key={ic} type="button" aria-pressed={spec.icon === ic} aria-label={ic} onClick={() => change({ ...spec, icon: ic })}
      className={`flex aspect-square items-center justify-center rounded-lg ${spec.icon === ic ? "text-white" : "bg-slate-50 text-slate-600"}`} style={spec.icon === ic ? { background: spec.theme.accent } : undefined}><I className="h-4 w-4" aria-hidden /></button>; })}</div></div>
  </div>;
}

/* ——— Price & submit ——— */
const QUICK_PRICES = [0, 99, 199, 299, 499];
export function Sell({ spec, api, me, setMe, listedId, listed, onListed, say, native }: {
  spec: MakerSpec; api: Api; me: { handle: string } | null | undefined; setMe: (m: { handle: string } | null) => void; listedId?: string; listed?: Listed; onListed: (id: string) => void; say: (m: string) => void; native: boolean;
}) {
  const key = `maker-sell-${spec.id}`;
  const [form, setForm] = useState(() => { try { const s = JSON.parse(localStorage.getItem(key) || "null"); if (s) return s; } catch { /* new */ } return { description: spec.tagline, features: ["", "", ""], category: "Everyday", price: 0, other: "" }; });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(form)); } catch { /* this visit */ } }, [form, key]);
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [payouts, setPayouts] = useState(false);
  const price: number = form.other ? priceFromText(form.other) ?? -1 : form.price;
  const features = (form.features as string[]).map((f) => f.trim()).filter(Boolean);
  const issues = [...makerProblems(spec), ...(spec.tagline.trim().length < 8 ? ["a one-line tagline (in Name & icon)"] : []), ...(form.description.trim().length < 30 ? ["a description of a sentence or two"] : []), ...(features.length < 2 ? ["at least 2 things it does"] : []), ...(price < 0 ? ["a price like 2.99"] : priceProblem(price) ? [priceProblem(price)] : [])];
  const send = async () => {
    setBusy(true); setProblem(""); setPayouts(false);
    try {
      const def = { kind: "maker", name: spec.name, tagline: spec.tagline, description: form.description.trim(), features, category: form.category, icon: spec.icon, color: spec.theme.accent, maker: spec };
      let id = listedId && listed && listed.status !== "removed" ? listedId : "";
      if (id) await api(`/api/creator/plugins/${id}`, "PUT", { def, price });
      else { const r = await api<{ plugin: { id: string } }>("/api/creator/plugins", "POST", { def, price }); id = r.plugin.id; onListed(id); }
      const r = await api<{ message?: string }>(`/api/creator/plugins/${id}/submit`, "POST", {});
      onListed(id);
      say(r.message || "Sent to Arise. You'll see it in the store once it's approved.");
    } catch (e: any) { setProblem(e.message); if (/payouts/i.test(e.message)) setPayouts(true); }
    finally { setBusy(false); }
  };
  const setupPayouts = async () => { try { const r = await api<{ url: string }>("/api/creator/payouts/setup", "POST", {}); if (native) openOutside(r.url); else window.location.href = r.url; } catch (e: any) { say(e.message); } };
  const saveHandle = async () => { try { const r = await api<{ me: { handle: string } }>("/api/creator/me", "PUT", { handle }); setMe(r.me); } catch (e: any) { say(e.message); } };
  if (me === undefined) return <Loader2 className="h-5 w-5 animate-spin text-slate-400" />;
  if (!me?.handle) return <div className="space-y-2" data-testid="maker-sell-handle"><p className="text-sm text-slate-600">To sell in the Plugin Store, pick the name people will see on your plugins.</p>
    <div className="flex gap-1.5"><input className={field} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="yourname" aria-label="Creator name" /><button type="button" className={primary} onClick={() => void saveHandle()}>Save</button></div>
    <p className="text-[11px] text-slate-400">3 to 20 letters, numbers, dots or underscores.</p></div>;
  const stage = listed ? (listed.pending ? "A change is being checked. The listed one keeps selling until then." : listed.status === "live" ? "It's in the Plugin Store. Send a change and it's checked again." : listed.status === "review" ? "Arise is checking it. Most are done within a day." : listed.status === "rejected" ? `Sent back${listed.note ? `: ${listed.note}` : "."} Fix it and send it again.` : "") : "";
  return <div className="space-y-3" data-testid="maker-sell">
    {stage && <p className="rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800">{stage}</p>}
    <p className="text-xs text-slate-500">Selling as <b>@{me.handle}</b>. Arise checks every plugin before it goes in the store.</p>
    <Row label="Price"><div className="flex flex-wrap gap-1.5">{QUICK_PRICES.map((c) => <button key={c} type="button" aria-pressed={!form.other && form.price === c} onClick={() => setForm({ ...form, price: c, other: "" })} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${!form.other && form.price === c ? "bg-[#232139] text-white" : "bg-slate-100 text-slate-600"}`}>{priceLabel(c)}</button>)}
      <input className={`${field} w-24 min-h-9`} value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} placeholder="Other $" aria-label="Other price" /></div></Row>
    {price > 0 && <p className="text-xs text-slate-500">You get about {dollars(sellerGets(price))} a sale. To be paid, set up payouts once.</p>}
    <Row label="Description"><textarea className={`${field} min-h-[5rem] py-2`} value={form.description} maxLength={600} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What it's for and who'll love it, in a sentence or two." /></Row>
    <div><span className={lbl}>What it does (2 or 3)</span>{[0, 1, 2].map((i) => <input key={i} className={`${field} mb-1.5`} value={form.features[i] ?? ""} maxLength={60} onChange={(e) => setForm({ ...form, features: (form.features as string[]).map((f: string, j: number) => (j === i ? e.target.value : f)) })} placeholder={["Reminds you when a plant needs water", "A streak to keep you going", "Works on phone and computer"][i]} />)}</div>
    <Row label="Store shelf">{sel(form.category, (v) => setForm({ ...form, category: v }), CREATOR_CATEGORIES.map((c) => [c, c]), "Shelf")}</Row>
    {issues.length > 0 && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">Before you send it, it needs {issues.join(", ")}.</p>}
    {problem && <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{problem}</p>}
    {payouts && <button type="button" className={soft} onClick={() => void setupPayouts()}>Set up payouts</button>}
    <button type="button" className={`${primary} w-full`} disabled={busy || issues.length > 0} onClick={() => void send()} data-testid="maker-submit">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}{listed && listed.status !== "removed" ? "Send the changes to Arise" : "Submit to Arise"}</button>
  </div>;
}
