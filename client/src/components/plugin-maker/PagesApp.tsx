// Arise Pages (#/pro?app=pages, in LifeHub, FamilyHub and WorkHub). The owner, Dec 22, 2026: pages get their own app,
// since Plugin Maker is now strictly for making plugins with Ari. Pages are what Plugin Maker's page layout made:
// text, headings, lists, to-dos, toggles, callouts, pictures, pages inside pages, tables, the hub's real to-dos and
// calendar, and every plugin block (shared/pluginMaker.ts, drawn by MakerRun.tsx and PageView.tsx). They're kept in
// their own app data ("arise-pages"), so Plugin Maker's list stays plugins. Everything is settings, never code.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Pencil } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/lib/cloudDocs";
import { isNativeApp } from "@/lib/nativeApp";
import { blankPage, fromTemplate, cleanMakerStore, cleanRecords, copyBlock, type MakerSpec, type MakerStore } from "@shared/pluginMaker";
import MakerRun, { type SetRecords } from "./MakerRun";
import { Home, Studio, useApi, type Screen } from "./MakerApp";

export const PAGES_APP_DATA = "arise-pages";
const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const plain = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50";
const soft = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-violet-50 px-3.5 text-sm font-semibold text-violet-700 hover:bg-violet-100";

export default function PagesApp() {
  const { user, token } = useAuth();
  const api = useApi(token);
  const { data, setData, loaded } = useAppData<MakerStore>(PAGES_APP_DATA, cleanMakerStore);
  const [screen, setScreen] = useState<Screen>({ k: "home" });
  const [msg, setMsg] = useState("");
  const [me, setMe] = useState<{ handle: string } | null | undefined>(undefined);
  useEffect(() => { if (!msg) return; const t = window.setTimeout(() => setMsg(""), 3600); return () => window.clearTimeout(t); }, [msg]);
  const top = useRef<HTMLDivElement>(null);
  const go = (s: Screen) => { setScreen(s); top.current?.scrollIntoView({ block: "start" }); };
  const today = todayStr();
  const save = (spec: MakerSpec) => setData((d) => ({ ...d, plugins: d.plugins.some((p) => p.id === spec.id) ? d.plugins.map((p) => (p.id === spec.id ? { ...spec, updatedAt: Date.now() } : p)) : [{ ...spec, updatedAt: Date.now() }, ...d.plugins] }));
  const startSpec = (spec: MakerSpec) => {
    if (data.plugins.length >= 100) { setMsg("You can keep up to 100 pages. Delete one to make another."); return; }
    save(spec);
    go({ k: "studio", id: spec.id });
  };
  const recordsOf = (id: string) => data.records[id] ?? [];
  const setRecordsOf = (id: string): SetRecords => (update) => setData((d) => ({ ...d, records: { ...d.records, [id]: cleanRecords(update(d.records[id] ?? [])) } }));
  const spec = screen.k === "studio" || screen.k === "use" ? data.plugins.find((p) => p.id === screen.id) : undefined;
  const remove = (id: string) => setData((d) => { const { [id]: _r, ...records } = d.records; const { [id]: _l, ...listed } = d.listed; return { ...d, plugins: d.plugins.filter((p) => p.id !== id), records, listed }; });
  const copy = (id: string) => { const p = data.plugins.find((x) => x.id === id); if (!p) return; const now = Date.now(); startSpec({ ...p, id: `pg${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: `${p.name} copy`.slice(0, 40), blocks: p.blocks.map(copyBlock), createdAt: now, updatedAt: now }); };

  return <div ref={top} className="scroll-mt-24 space-y-5" data-testid="arise-pages">
    {msg && <p role="status" className="sticky top-2 z-30 rounded-xl bg-[#232139] px-4 py-2.5 text-sm font-semibold text-white shadow-lg">{msg}</p>}
    {screen.k === "home" && <Home pagesOnly data={data} loaded={loaded} listed={{}} got={[]} isAdmin={false} start={(tid) => startSpec(tid ? fromTemplate(tid) : blankPage())} startSpec={startSpec} go={go} remove={remove} copy={copy} />}
    {screen.k === "studio" && spec && <Studio spec={spec} save={save} records={recordsOf(spec.id)} setRecords={setRecordsOf(spec.id)} today={today} say={setMsg} back={() => go({ k: "home" })} backLabel="Pages"
      api={api} me={me} setMe={setMe} listedId={data.listed[spec.id]} listed={undefined} onListed={(cid) => setData((d) => ({ ...d, listed: { ...d.listed, [spec.id]: cid } }))} native={isNativeApp()} student={user?.role === "student"} />}
    {screen.k === "use" && spec && <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2"><button type="button" className={plain} onClick={() => go({ k: "home" })}><ArrowLeft className="h-4 w-4" />Pages</button><span className="flex-1" /><button type="button" className={soft} onClick={() => go({ k: "studio", id: spec.id })}><Pencil className="h-4 w-4" />Edit</button></div>
      <MakerRun spec={spec} records={recordsOf(spec.id)} setRecords={setRecordsOf(spec.id)} today={today} say={setMsg} setSpec={save} />
    </div>}
    {(screen.k === "studio" || screen.k === "use") && !spec && <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">That page isn't here any more. <button type="button" className="font-bold text-violet-700" onClick={() => go({ k: "home" })}>Back to Pages</button></p>}
  </div>;
}
