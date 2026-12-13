// The Business Hub's Docs & Wiki (Dec 12, 2026): the company's wiki (pages inside pages) and its docs, each saved on its
// own, shared the Business Hub's way. A guest sees only what's been shared with them. Deleted pages wait in Trash.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen, ChevronRight, FileText, Loader2, Lock, Plus, RotateCcw, Search, Trash2, Users } from "lucide-react";
import type { BizItemCard, BizItemKind } from "@shared/business/items";
import BizPage from "./BizPage";
import { Btn, Group, Row, Sheet, useBiz } from "./ui";

const DOC_KINDS: BizItemKind[] = ["page", "doc"];
const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export default function BizDocs() {
  const { ws, api, run, pendingOpen, clearPending } = useBiz();
  const guest = ws.me.role === "guest";
  const [items, setItems] = useState<BizItemCard[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [trash, setTrash] = useState(false);
  const [q, setQ] = useState("");
  const [shut, setShut] = useState<string[]>([]);
  const load = useCallback(() => api.items(ws.id).then((r) => { setItems(r.items.filter((i) => DOC_KINDS.includes(i.kind))); setErr(""); }, (e) => setErr(e?.message || "Docs didn't load.")), [api, ws.id]);
  useEffect(() => { void load(); }, [load]);
  // Opened from the inbox, search or activity.
  useEffect(() => { if (pendingOpen && items?.some((i) => i.id === pendingOpen)) { setOpen(pendingOpen); clearPending(); } }, [pendingOpen, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const visible = useMemo(() => new Set((items ?? []).map((i) => i.id)), [items]);
  // Something inside a page I can't open shows at the top level.
  const top = (items ?? []).filter((i) => !i.parentId || !visible.has(i.parentId));
  const kidsOf = (id: string) => (items ?? []).filter((i) => i.parentId === id);
  const term = q.trim().toLowerCase();
  const found = term ? (items ?? []).filter((i) => i.title.toLowerCase().includes(term)) : null;
  const make = (kind: BizItemKind) => void run(() => api.newItem(ws.id, { kind, title: "Untitled" })).then((r) => { setMaking(false); if (r?.item) { void load(); setOpen(r.item.id); } });

  const row = (i: BizItemCard, depth: number): ReactNode => {
    const kids = kidsOf(i.id), closed = shut.includes(i.id);
    const Icon = i.kind === "doc" ? FileText : BookOpen;
    return <div key={i.id}>
      <div className="flex items-center" style={{ paddingLeft: depth * 18 }}>
        {kids.length > 0 && !found ? <button type="button" aria-label={closed ? `Show pages inside ${i.title}` : `Hide pages inside ${i.title}`} aria-expanded={!closed} data-haptic="selection" onClick={() => setShut((s) => (closed ? s.filter((x) => x !== i.id) : [...s, i.id]))} className="grid h-10 w-7 shrink-0 place-items-center text-[#9aa0b1]"><ChevronRight className={`h-4 w-4 transition ${closed ? "" : "rotate-90"}`} /></button> : <span className="w-7 shrink-0" />}
        <button type="button" data-haptic="light" onClick={() => setOpen(i.id)} className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2.5 pr-3 text-left active:opacity-70" data-testid={`biz-doc-${i.id}`}>
          <Icon className={`h-[18px] w-[18px] shrink-0 ${i.kind === "doc" ? "text-[#2f5bea]" : "text-[#0f766e]"}`} />
          <span className="min-w-0 flex-1"><span className="block truncate text-[16px]">{i.title || "Untitled"}</span><span className="block truncate text-[12.5px] text-[#8d92a3]">{ago(i.updatedAt)}</span></span>
          {i.general === "none" && <Lock className="h-3.5 w-3.5 shrink-0 text-[#9aa0b1]" aria-label="Private" />}
        </button>
      </div>
      {!closed && !found && kids.map((k) => row(k, depth + 1))}
    </div>;
  };

  return <div className="biz-page">
    <div className="mb-4 flex items-center justify-between gap-3 px-1">
      <h1 className="text-[28px] font-bold tracking-[-.02em]">{guest ? "Shared with you" : "Docs & Wiki"}</h1>
      {!guest && <Btn onClick={() => setMaking(true)} testId="biz-doc-new" className="h-10 px-4 text-[15px]"><Plus className="h-[18px] w-[18px]" />New</Btn>}
    </div>
    {(items?.length ?? 0) > 6 && <label className="mb-4 flex h-10 items-center gap-2 rounded-[11px] bg-[#e7e9ef] px-3 text-[#7a8094]"><Search className="h-4 w-4" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search docs and pages" aria-label="Search docs and pages" className="h-10 min-w-0 flex-1 bg-transparent text-[16px] text-[#0f1222] outline-none placeholder:text-[#8d92a3]" /></label>}
    {err && <div className="py-12 text-center"><p className="text-[16px] font-semibold">{err}</p><Btn kind="plain" className="mt-3" onClick={() => void load()}>Try again</Btn></div>}
    {!items && !err && <div className="flex justify-center py-16 text-[#8d92a3]"><Loader2 className="h-7 w-7 animate-spin" /></div>}
    {items && !items.length && <div className="rounded-[18px] bg-white px-6 py-10 text-center ring-1 ring-black/[.04]">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#e7f6f3] text-[#0f766e]"><BookOpen className="h-7 w-7" /></span>
      <p className="mt-3 text-[17px] font-semibold">{guest ? "Nothing shared with you yet" : "Your company's wiki starts here"}</p>
      <p className="mx-auto mt-1 max-w-[21rem] text-[14px] leading-snug text-[#7a8094]">{guest ? "When someone at the company shares a page or doc with you, it shows up here." : "Write down how things are done: a handbook, prices, opening and closing, who to call. Everyone can find it."}</p>
      {!guest && <Btn className="mt-4" onClick={() => make("page")} testId="biz-doc-first"><Plus className="h-[18px] w-[18px]" />Write the first page</Btn>}
    </div>}
    {items && items.length > 0 && <div className="overflow-hidden rounded-[14px] bg-white py-1 ring-1 ring-black/[.04]">
      {(found ?? top).map((i) => row(i, 0))}
      {found && !found.length && <p className="px-4 py-6 text-center text-[14px] text-[#7a8094]">Nothing called “{q}”.</p>}
    </div>}
    {!guest && <button type="button" data-haptic="light" onClick={() => setTrash(true)} className="mx-auto mt-6 flex items-center gap-1.5 text-[14px] font-semibold text-[#7a8094]" data-testid="biz-doc-trash"><Trash2 className="h-4 w-4" />Trash</button>}
    {making && <Sheet title="New" onClose={() => setMaking(false)}>
      <Group>
        <Row icon={<span className="grid h-10 w-10 place-items-center rounded-[11px] bg-[#e7f6f3] text-[#0f766e]"><BookOpen className="h-5 w-5" /></span>} title="Wiki page" detail="How things are done. Pages can go inside pages." onClick={() => make("page")} testId="biz-new-page" />
        <Row icon={<span className="grid h-10 w-10 place-items-center rounded-[11px] bg-[#eef1fb] text-[#2f5bea]"><FileText className="h-5 w-5" /></span>} title="Doc" detail="A letter, a plan, a proposal, meeting notes." onClick={() => make("doc")} testId="biz-new-doc" />
      </Group>
      <p className="mt-3 flex items-center gap-1.5 px-4 text-[12.5px] text-[#7a8094]"><Users className="h-3.5 w-3.5" />Everyone at {ws.name} can edit new pages. Change it with Share.</p>
    </Sheet>}
    {trash && <TrashSheet onClose={() => setTrash(false)} onRestored={() => void load()} />}
    {open && <BizPage key={open} oid={open} inside={items ?? []} onClose={() => { setOpen(null); void load(); }} onOpen={(id) => setOpen(id)} onChanged={() => void load()} />}
  </div>;
}

function TrashSheet({ onClose, onRestored }: { onClose: () => void; onRestored: () => void }) {
  const { ws, api, run } = useBiz();
  const [items, setItems] = useState<BizItemCard[] | null>(null);
  const load = () => api.items(ws.id, { trash: true }).then((r) => setItems(r.items.filter((i) => DOC_KINDS.includes(i.kind))), () => setItems([]));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Sheet title="Trash" onClose={onClose} testId="biz-trash">
    <Group note="Put a page back and the pages inside it come back too.">
      {items === null && <div className="flex justify-center py-6 text-[#8d92a3]"><Loader2 className="h-5 w-5 animate-spin" /></div>}
      {items?.map((i) => <Row key={i.id} icon={i.kind === "doc" ? <FileText className="h-[18px] w-[18px] text-[#9aa0b1]" /> : <BookOpen className="h-[18px] w-[18px] text-[#9aa0b1]" />} title={i.title || "Untitled"} detail={i.deletedAt ? `Deleted ${ago(i.deletedAt)}` : undefined}
        right={<button type="button" data-haptic="medium" onClick={() => void run(() => api.restoreItem(ws.id, i.id), "Put back").then((r) => { if (r) { void load(); onRestored(); } })} className="flex h-8 items-center gap-1 rounded-full bg-[#eef1fb] px-3 text-[13px] font-semibold text-[#2f5bea]" data-testid={`biz-restore-${i.id}`}><RotateCcw className="h-3.5 w-3.5" />Put back</button>} />)}
      {items?.length === 0 && <p className="px-4 py-6 text-center text-[14px] text-[#7a8094]">The trash is empty.</p>}
    </Group>
  </Sheet>;
}
