// One page or doc in the Business Hub (Dec 12, 2026), full screen: the title, Arise's rich text tools (the same
// editor as Notes), saving on its own a moment after each change, and what happens when two people edit at once
// (the second save is turned back, and they pick whose version to keep). Share, history with "put this version back",
// pages inside it, and the trash. People who can only view see the page as it is.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, ChevronLeft, Clock, FileText, Loader2, MessageSquare, MoreHorizontal, Plus, Share2, Trash2 } from "lucide-react";
import { LEVEL_LABEL, atLeast } from "@shared/business/access";
import type { BizItemCard, BizItemView, BizVersionView } from "@shared/business/items";
import { useRichEditor } from "@/components/notes/useRichEditor";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import ShareSheet from "./BizShare";
import BizComments from "./BizComments";
import { bizAgo } from "./BizInbox";
import type { BizActivityView } from "@/lib/business";
import { Avatar, Btn, FONT, Group, Row, Sheet, useBiz } from "./ui";

type Status = "saved" | "saving" | "unsaved" | "offline" | "conflict";
const SAVE_AFTER_MS = 1200;

export const BIZ_PROSE = `
.biz-prose { font-size: 17px; line-height: 1.6; color: #1d2133; overflow-wrap: anywhere; }
.biz-prose h1 { font-size: 1.6em; font-weight: 700; margin: .8em 0 .3em; line-height: 1.2; }
.biz-prose h2 { font-size: 1.3em; font-weight: 700; margin: .8em 0 .3em; }
.biz-prose h3 { font-size: 1.1em; font-weight: 700; margin: .7em 0 .2em; }
.biz-prose p { margin: .35em 0; } .biz-prose ul { list-style: disc; padding-left: 1.4em; } .biz-prose ol { list-style: decimal; padding-left: 1.4em; }
.biz-prose blockquote { border-left: 3px solid #d4d8e3; padding-left: .8em; color: #4b5267; } .biz-prose a { color: #2f5bea; text-decoration: underline; }
.biz-prose table { border-collapse: collapse; margin: .5em 0; } .biz-prose td, .biz-prose th { border: 1px solid #dfe2ea; padding: 4px 8px; }
.biz-prose pre { background: #f4f5f9; border-radius: 8px; padding: 10px 12px; font-size: 14px; white-space: pre-wrap; }
`;

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: s > 300 * 86400 ? "numeric" : undefined });
};

export default function BizPage({ oid, inside, onClose, onOpen, onChanged }: {
  oid: string; /** What's inside it (pages under it). */ inside: BizItemCard[];
  onClose: () => void; onOpen: (oid: string) => void; /** The list behind should reload. */ onChanged: () => void;
}) {
  const { ws, api, run, toast } = useBiz();
  const [item, setItem] = useState<BizItemView | null>(null);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState<Status>("saved");
  const [theirs, setTheirs] = useState<BizItemView | null>(null);
  const [fill, setFill] = useState(0);
  const [title, setTitle] = useState("");
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [history, setHistory] = useState(false);
  const [talking, setTalking] = useState(false);
  const [openComments, setOpenComments] = useState<number | null>(null);
  const [viewers, setViewers] = useState<number[]>([]);
  const latest = useRef({ title: "", html: "", version: 0, dirty: false });
  const timer = useRef<number | null>(null);
  const saving = useRef<Promise<void> | null>(null);
  useEffect(() => lockPageScroll({ fixed: true }), []);

  const take = (i: BizItemView, refill: boolean) => {
    setItem(i); latest.current.version = i.version;
    if (refill) { latest.current = { title: i.title, html: i.body.html || "", version: i.version, dirty: false }; setTitle(i.title); setFill((n) => n + 1); }
  };
  useEffect(() => {
    let live = true;
    api.item(ws.id, oid).then((r) => { if (live) take(r.item, true); }, (e) => { if (live) setErr(e?.message || "This didn't open."); });
    return () => { live = false; };
  }, [oid]); // eslint-disable-line react-hooks/exhaustive-deps

  const canEdit = !!item && atLeast(item.level, "edit");
  // Who else has it open: said every 20 seconds while it's open, and "leaving" on close.
  useEffect(() => {
    if (!item) return;
    let live = true;
    const ping = () => api.presence(ws.id, oid).then((r) => { if (live) setViewers(r.viewing); }, () => {});
    void ping();
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void ping(); }, 20_000);
    return () => { live = false; window.clearInterval(t); void api.presence(ws.id, oid, true).catch(() => {}); };
  }, [!!item, oid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (item && openComments === null) api.comments(ws.id, oid).then((r) => setOpenComments(r.comments.filter((c) => !c.resolved).length), () => {}); }, [!!item]); // eslint-disable-line react-hooks/exhaustive-deps
  const flush = useCallback(async (overVersion?: number): Promise<void> => {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    if (saving.current) await saving.current;
    if (!latest.current.dirty) return;
    const sent = { ...latest.current };
    latest.current.dirty = false;
    setStatus("saving");
    const p = (async () => {
      try {
        const r = await api.saveItem(ws.id, oid, { title: sent.title, html: sent.html, baseVersion: overVersion ?? sent.version });
        take(r.item, false); setTheirs(null);
        setStatus(latest.current.dirty ? "unsaved" : "saved");
        if (sent.title !== item?.title) onChanged();
      } catch (e: any) {
        latest.current.dirty = true;
        if (e?.status === 409 && e?.code === "changed") { haptic("warning"); setStatus("conflict"); api.item(ws.id, oid).then((r) => setTheirs(r.item), () => {}); }
        else { setStatus(e?.status === 0 ? "offline" : "unsaved"); if (e?.status && e.status !== 0) toast(e.message, true); }
      }
    })();
    saving.current = p;
    await p; saving.current = null;
  }, [api, ws.id, oid, item?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const later = () => { latest.current.dirty = true; setStatus("unsaved"); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(), SAVE_AFTER_MS); };
  // Saved before closing, before the app goes to the background, and tried again when it comes back online.
  useEffect(() => {
    const away = () => { if (document.visibilityState === "hidden") void flush(); };
    const online = () => { if (latest.current.dirty) void flush(); };
    document.addEventListener("visibilitychange", away); window.addEventListener("online", online);
    return () => { document.removeEventListener("visibilitychange", away); window.removeEventListener("online", online); };
  }, [flush]);
  const close = async () => { if (status !== "conflict") await flush(); onClose(); };

  const editor = useRichEditor({
    startHtml: item?.body.html || "", resetKey: `${oid}:${fill}`, onSaveKey: () => void flush(), placeholder: "Write something…", label: "Page", testId: "biz-page",
    toolbarClassName: "border-b border-black/[.06] bg-white/90 sm:justify-center", pageClassName: "biz-prose min-h-[45vh] px-1 outline-none",
    onChange: (html) => { if (!canEdit) return; latest.current.html = html; later(); },
  });
  const statusWords: Record<Status, string> = { saved: "Saved", saving: "Saving…", unsaved: "Not saved yet", offline: "Offline: saves when you're back", conflict: "Not saved" };
  const Icon = item?.kind === "doc" ? FileText : BookOpen;
  const kids = inside.filter((k) => k.parentId === oid);

  const body = <div className="fixed inset-0 z-[9000] flex flex-col bg-white text-[#0f1222]" style={{ fontFamily: FONT }} role="dialog" aria-modal="true" aria-label={item?.title || "Page"} data-testid="biz-page-screen">
    <style>{BIZ_PROSE}</style>
    <div className="shrink-0 border-b border-black/[.06] pt-[var(--sat,env(safe-area-inset-top,0px))]">
      <div className="mx-auto flex h-12 max-w-3xl items-center gap-1 px-2">
        <button type="button" data-haptic="light" onClick={() => void close()} className="flex h-11 items-center pr-2 text-[17px] text-[#2f5bea]" data-testid="biz-page-back"><ChevronLeft className="h-7 w-7" strokeWidth={2.2} />Back</button>
        <span className={`ml-1 min-w-0 flex-1 truncate text-center text-[12.5px] ${status === "conflict" || status === "offline" ? "text-[#c81e2c]" : "text-[#8d92a3]"}`} role="status" data-testid="biz-page-status">{item ? (canEdit ? statusWords[status] : LEVEL_LABEL[item.level]) : ""}</span>
        {viewers.length > 0 && <span className="flex -space-x-1.5" title={`Also here: ${viewers.map((v) => ws.people.find((p) => p.userId === v)?.name || "Someone").join(", ")}`} data-testid="biz-page-viewers">{viewers.slice(0, 3).map((v) => <span key={v} className="rounded-full ring-2 ring-white"><Avatar id={v} name={ws.people.find((p) => p.userId === v)?.name || "?"} size={26} /></span>)}</span>}
        {item && <button type="button" data-haptic="light" onClick={() => setTalking(true)} aria-label={`Comments${openComments ? `, ${openComments} open` : ""}`} className="relative grid h-10 w-10 place-items-center rounded-full text-[#4b5267] active:bg-black/5" data-testid="biz-page-comments"><MessageSquare className="h-5 w-5" />{!!openComments && <span className="absolute right-0.5 top-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-[#2f5bea] px-1 text-[10.5px] font-bold text-white">{openComments}</span>}</button>}
        {item && canEdit && ws.me.role !== "guest" && <button type="button" data-haptic="light" onClick={() => setSharing(true)} className="flex h-9 items-center gap-1.5 rounded-full bg-[#eef1fb] px-3 text-[14px] font-semibold text-[#2f5bea]" data-testid="biz-page-share"><Share2 className="h-4 w-4" />Share</button>}
        {item && <button type="button" data-haptic="light" onClick={() => setMenu(true)} aria-label="More" className="grid h-10 w-10 place-items-center rounded-full text-[#4b5267] active:bg-black/5" data-testid="biz-page-more"><MoreHorizontal className="h-5 w-5" /></button>}
      </div>
      {item && canEdit && editor.toolbar}
    </div>
    {status === "conflict" && <div className="shrink-0 border-b border-[#f5c2c7] bg-[#fff4f5] px-4 py-3" role="alert" data-testid="biz-page-conflict">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-[14px] text-[#7a1a24]"><b>Someone else changed this page</b> while you were editing.</p>
        <Btn kind="plain" className="h-9 px-3 text-[14px]" onClick={() => { if (theirs) { take(theirs, true); setStatus("saved"); setTheirs(null); } }} disabled={!theirs}>Use theirs</Btn>
        <Btn className="h-9 px-3 text-[14px]" onClick={() => { if (theirs) void flush(theirs.version); }} disabled={!theirs}>Keep mine</Btn>
      </div>
    </div>}
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-3xl px-5 pb-[calc(40px+env(safe-area-inset-bottom))] pt-6">
        {err && <div className="py-20 text-center"><p className="text-[17px] font-semibold">{err}</p><Btn kind="plain" className="mt-4" onClick={onClose}>Back</Btn></div>}
        {!item && !err && <div className="flex justify-center py-24 text-[#8d92a3]"><Loader2 className="h-7 w-7 animate-spin" /></div>}
        {item && <>
          <div className="mb-1 flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[.05em] text-[#8d92a3]"><Icon className="h-3.5 w-3.5" />{item.kind === "doc" ? "Doc" : "Wiki page"} · edited {ago(item.updatedAt)}</div>
          {canEdit ? <input value={title} onChange={(e) => { setTitle(e.target.value); latest.current.title = e.target.value; later(); }} placeholder="Untitled" maxLength={120} aria-label="Title" data-testid="biz-page-title"
            className="w-full bg-transparent text-[30px] font-bold leading-tight tracking-[-.02em] outline-none placeholder:text-[#c1c5d1]" />
            : <h1 className="text-[30px] font-bold leading-tight tracking-[-.02em]">{item.title}</h1>}
          <div className="mt-4">{canEdit ? editor.page : <div className="biz-prose" dangerouslySetInnerHTML={{ __html: item.body.html || "<p style='color:#8d92a3'>Nothing here yet.</p>" }} />}</div>
          {(kids.length > 0 || (canEdit && item.kind === "page")) && <div className="mt-10 border-t border-black/[.06] pt-4">
            <p className="mb-2 text-[12.5px] font-semibold uppercase tracking-[.05em] text-[#8d92a3]">Pages inside</p>
            {kids.map((k) => <button key={k.id} type="button" data-haptic="light" onClick={() => void flush().then(() => onOpen(k.id))} className="flex w-full items-center gap-2 rounded-[10px] px-2 py-2 text-left text-[16px] active:bg-black/[.04]"><BookOpen className="h-4 w-4 text-[#8d92a3]" />{k.title}</button>)}
            {canEdit && item.kind === "page" && <button type="button" data-haptic="medium" data-testid="biz-page-add-inside" onClick={() => void run(() => api.newItem(ws.id, { kind: "page", parentId: oid, title: "Untitled" })).then((r) => { if (r?.item) { onChanged(); void flush().then(() => onOpen(r.item.id)); } })}
              className="flex w-full items-center gap-2 rounded-[10px] px-2 py-2 text-left text-[16px] text-[#2f5bea] active:bg-black/[.04]"><Plus className="h-4 w-4" />Add a page inside</button>}
          </div>}
        </>}
      </div>
    </div>
    {menu && item && <Sheet title={item.title} onClose={() => setMenu(false)}>
      <Group>
        <Row icon={<Clock className="h-5 w-5 text-[#4b5267]" />} title="Page history" detail="Every saved version, and putting one back" onClick={() => { setMenu(false); void flush().then(() => setHistory(true)); }} testId="biz-page-history" />
        {item.level === "full" && <Row danger arrow={false} icon={<Trash2 className="h-5 w-5 text-[#d92d3a]" />} title="Move to trash" detail="Pages inside go with it. You can put it back from Trash." testId="biz-page-trash"
          onClick={() => { setMenu(false); void run(() => api.trashItem(ws.id, oid), "Moved to trash").then((r) => { if (r) { onChanged(); onClose(); } }); }} />}
      </Group>
      <p className="mt-3 px-4 text-[12.5px] text-[#7a8094]">Your access: {LEVEL_LABEL[item.level]}</p>
    </Sheet>}
    {talking && item && <BizComments item={item} onClose={() => setTalking(false)} onCount={setOpenComments} onShare={() => { setTalking(false); setSharing(true); }} />}
    {sharing && item && <ShareSheet item={item} onItem={(i) => setItem(i)} onClose={() => setSharing(false)} />}
    {history && item && <History item={item} canEdit={canEdit} onClose={() => setHistory(false)} onRestored={(i) => { take(i, true); setStatus("saved"); setHistory(false); onChanged(); }} />}
  </div>;
  return createPortal(body, document.body);
}

function History({ item, canEdit, onClose, onRestored }: { item: BizItemView; canEdit: boolean; onClose: () => void; onRestored: (i: BizItemView) => void }) {
  const { ws, api, run } = useBiz();
  const [seg, setSeg] = useState<"versions" | "activity">("versions");
  const [activity, setActivity] = useState<BizActivityView[] | null>(null);
  useEffect(() => { if (seg === "activity" && !activity) api.itemActivity(ws.id, item.id).then((r) => setActivity(r.activity), () => setActivity([])); }, [seg]); // eslint-disable-line react-hooks/exhaustive-deps
  const [versions, setVersions] = useState<BizVersionView[] | null>(null);
  const [open, setOpen] = useState<{ version: number; title: string; html: string; savedBy: number; savedAt: string } | null>(null);
  useEffect(() => { api.versions(ws.id, item.id).then((r) => setVersions(r.versions), () => setVersions([])); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (id: number) => ws.people.find((p) => p.userId === id)?.name || "Someone";
  const WORDS: Record<string, string> = { created: "made it", edited: "edited it", renamed: "renamed it", shared: "changed sharing", unshared: "stopped sharing", trashed: "moved it to trash", restored: "put it back", reverted: "put back an earlier version", commented: "commented", moved: "moved it" };
  return <Sheet title="Page history" onClose={onClose} testId="biz-history">
    <div role="tablist" className="mb-3 mt-1 grid grid-cols-2 gap-1 rounded-[11px] bg-[#e4e6ec] p-1">{([["versions", "Versions"], ["activity", "Activity"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={seg === id} data-haptic="selection" onClick={() => setSeg(id)}
      className={`h-9 rounded-[8px] text-[14.5px] font-semibold ${seg === id ? "bg-white text-[#0f1222] shadow-[0_1px_3px_rgba(15,18,34,.14)]" : "text-[#626a80]"}`}>{label}</button>)}</div>
    {seg === "activity" && <Group>
      {activity === null && <div className="flex justify-center py-6 text-[#8d92a3]"><Loader2 className="h-5 w-5 animate-spin" /></div>}
      {activity?.map((a) => <Row key={a.id} icon={<Avatar id={a.actor} name={name(a.actor)} size={30} />} title={<span className="text-[15px]"><b className="font-semibold">{name(a.actor)}</b> {WORDS[a.verb] || a.verb}</span>} right={<span className="text-[12px] text-[#8d92a3]">{bizAgo(a.at)}</span>} />)}
      {activity?.length === 0 && <p className="px-4 py-5 text-center text-[14px] text-[#7a8094]">Nothing yet.</p>}
    </Group>}
    {seg === "versions" && <><Group title="Now"><Row title={item.title} detail={`${name(item.updatedBy)} · ${ago(item.updatedAt)}`} /></Group>
    <Group title="Earlier" note="The last 50 versions are kept.">
      {versions === null && <div className="flex justify-center py-6 text-[#8d92a3]"><Loader2 className="h-5 w-5 animate-spin" /></div>}
      {versions?.map((v) => <Row key={v.version} title={v.title || "Untitled"} detail={`${name(v.savedBy)} · ${ago(v.savedAt)}`} onClick={() => void api.version(ws.id, item.id, v.version).then(setOpen, () => {})} testId={`biz-version-${v.version}`} />)}
      {versions?.length === 0 && <p className="px-4 py-5 text-center text-[14px] text-[#7a8094]">No earlier versions yet.</p>}
    </Group></>}
    {open && <Sheet title={open.title || "Untitled"} onClose={() => setOpen(null)}
      footer={canEdit ? <Btn className="w-full" testId="biz-version-restore" onClick={() => void run(() => api.restoreVersion(ws.id, item.id, open.version), "Version put back").then((r) => { if (r?.item) onRestored(r.item); })}>Put this version back</Btn> : undefined}>
      <p className="px-1 pb-2 text-[13px] text-[#7a8094]">{name(open.savedBy)} · {ago(open.savedAt)}</p>
      <style>{BIZ_PROSE}</style>
      <div className="biz-prose rounded-[14px] bg-white p-4 ring-1 ring-black/[.04]" dangerouslySetInnerHTML={{ __html: open.html || "<p style='color:#8d92a3'>Empty</p>" }} />
    </Sheet>}
  </Sheet>;
}
