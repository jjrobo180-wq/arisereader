// "Shared" inside a plugin (Dec 13, 2026, the owner: "no more business hub — just collaboration and team additions"):
// the to-do lists, notes, calendars or Kanban boards of this kind that are shared with me or that I shared, in every
// hub. "Share this" moves one of mine into a shared copy (its contents come along); then I add people (email or
// username) or a whole team from Chat, to view or to edit. Inside: the contents, comments with @mentions, and an
// activity feed. Kept on the server (server/collab.ts), not in anyone's hub file, so everyone sees the same thing.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, ChevronLeft, Loader2, MessageSquare, Plus, Share2, Trash2, Users, X } from "lucide-react";
import type { CollabData, CollabKind, CollabView, Level } from "@shared/collab";
import { emptyData } from "@shared/collab";
import { useAuth } from "@/context/AuthContext";
import { sharedInAddress, useCollab, type CollabPeople } from "@/lib/collab";
import { lockPageScroll } from "@/lib/scrollLock";
import { BoardEditor, CalendarEditor, ListEditor, NoteEditor } from "./CollabEditors";

const NAMES: Record<CollabKind, { one: string; Title: string }> = { list: { one: "list", Title: "Lists" }, note: { one: "note", Title: "Notes" }, calendar: { one: "calendar", Title: "Calendars" }, board: { one: "board", Title: "Boards" } };
const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 60 ? "now" : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };

/** One of mine that can be shared: its name, its contents, and what to do once it's in the shared copy (take it out of my own). */
export type CollabSeed<K extends CollabKind> = { id: string; title: string; data: () => CollabData[K]; moved?: () => void };

export default function SharedSection<K extends CollabKind>({ kind, seeds = [], onKeep, compact = false }: {
  kind: K; /** Mine, to share ("Share this"). */ seeds?: CollabSeed<K>[];
  /** When I stop sharing something I own: put its contents back in my own. */ onKeep?: (title: string, data: CollabData[K]) => void; compact?: boolean;
}) {
  const { user } = useAuth();
  const c = useCollab(kind);
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [say, setSay] = useState("");
  // Opened from a notification or the activity feed.
  useEffect(() => { const id = sharedInAddress(); if (id && c.items?.some((i) => i.id === id)) setOpen(id); }, [c.items?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!say) return; const t = window.setTimeout(() => setSay(""), 3000); return () => window.clearTimeout(t); }, [say]);
  if (!user) return null;
  const n = NAMES[kind];
  const start = async (title: string, data?: CollabData[K], seed?: CollabSeed<K>) => {
    try { const r = await c.api.make({ kind, hub: c.hub, title, data }); c.put(r.item as CollabView<K>); seed?.moved?.(); setMaking(false); setOpen(r.item.id); }
    catch (e: any) { setSay(e?.message || "That didn't work."); }
  };
  const item = open ? c.items?.find((i) => i.id === open) ?? null : null;
  return <section className={`rounded-3xl bg-white/80 p-4 ring-1 ring-slate-200 ${compact ? "" : "mt-4"}`} data-testid={`collab-${kind}`}>
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-[15px] font-black text-slate-800"><Users size={17} />Shared {n.Title.toLowerCase()}</h3>
      <button type="button" onClick={() => setMaking(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-[13px] font-bold text-white" data-testid={`collab-${kind}-new`}><Share2 size={14} />Share a {n.one}</button>
    </div>
    {c.items === null ? <p className="flex items-center gap-2 py-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" />Loading…</p>
      : !c.items.length ? <p className="py-1 text-sm text-slate-500">Share a {n.one} with people or a team, to view or to edit together. Things shared with you show here too.</p>
      : <ul className="divide-y divide-slate-100">{c.items.map((i) => <li key={i.id}><button type="button" onClick={() => setOpen(i.id)} className="flex w-full items-center gap-3 py-2.5 text-left" data-testid={`collab-open-${i.id}`}>
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: i.color }} />
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{i.title}</span><span className="block truncate text-[12.5px] text-slate-500">{i.access === "owner" ? `Shared with ${i.people.length + i.teams.length ? [...i.people.map((p) => p.name), ...i.teams.map((t) => t.name)].join(", ") : "nobody yet"}` : `From ${i.ownerName}${i.access === "view" ? " · view only" : ""}`}</span></span>
          {i.comments.length > 0 && <span className="flex items-center gap-1 text-[12px] text-slate-400"><MessageSquare size={13} />{i.comments.length}</span>}
          <span className="text-[12px] text-slate-400">{ago(i.updatedAt)}</span>
        </button></li>)}</ul>}
    {say && <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">{say}</p>}
    {making && <Sheet title={`Share a ${n.one}`} onClose={() => setMaking(false)}>
      <button type="button" onClick={() => void start(`Shared ${n.one}`, emptyData(kind) as CollabData[K])} className="mb-3 flex w-full items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-left text-[15px] font-bold" data-testid={`collab-${kind}-blank`}><Plus size={17} />A new, empty {n.one}</button>
      {seeds.length > 0 && <><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Or share one of yours (it moves into the shared copy)</p>
        <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">{seeds.map((s) => <li key={s.id}><button type="button" onClick={() => void start(s.title || `Shared ${n.one}`, s.data(), s)} className="w-full py-2.5 text-left text-[15px]">{s.title || "Untitled"}</button></li>)}</ul></>}
    </Sheet>}
    {item && <CollabScreen item={item} c={c} onClose={() => setOpen(null)} onKeep={onKeep} />}
  </section>;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => lockPageScroll({ fixed: true }), []);
  return createPortal(<div className="fixed inset-0 z-[9500] flex items-end justify-center bg-black/30 sm:items-center kb-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
    <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between"><h2 className="text-[17px] font-black">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full bg-slate-100"><X size={16} /></button></div>
      {children}
    </div></div>, document.body);
}

function CollabScreen<K extends CollabKind>({ item, c, onClose, onKeep }: { item: CollabView<K>; c: ReturnType<typeof useCollab<K>>; onClose: () => void; onKeep?: (title: string, data: CollabData[K]) => void }) {
  const { user } = useAuth();
  const me = Number(user?.id || 0);
  const [tab, setTab] = useState<"main" | "comments" | "activity">("main");
  const [sharing, setSharing] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => lockPageScroll({ fixed: true }), []);
  const canEdit = item.access === "owner" || item.access === "edit";
  const change = (fn: (d: any) => any) => { setErr(""); c.change(item, fn).catch((e) => setErr(e?.message || "That didn't save.")); };
  const props = { item, data: item.data as any, canEdit, change };
  return createPortal(<div className="fixed inset-0 z-[9000] flex flex-col bg-slate-50 text-slate-900" role="dialog" aria-modal="true" aria-label={item.title} data-testid="collab-screen">
    <div className="shrink-0 border-b border-slate-200 bg-white pt-[var(--sat,env(safe-area-inset-top,0px))]">
      <div className="mx-auto flex h-12 max-w-4xl items-center gap-2 px-2">
        <button type="button" onClick={onClose} className="flex h-10 items-center pr-1 text-[16px] font-semibold text-indigo-600"><ChevronLeft size={24} />Back</button>
        {item.access === "owner" ? <input defaultValue={item.title} onBlur={(e) => { const t = e.target.value.trim(); if (t && t !== item.title) c.change(item, (d) => d, { title: t }).catch(() => undefined); }} aria-label="Name" maxLength={80} className="min-w-0 flex-1 bg-transparent text-center text-[16px] font-bold outline-none" />
          : <h2 className="min-w-0 flex-1 truncate text-center text-[16px] font-bold">{item.title}</h2>}
        <button type="button" onClick={() => setSharing(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-indigo-50 px-3 text-[13px] font-bold text-indigo-700" data-testid="collab-share"><Share2 size={14} />{item.people.length + item.teams.length || "Share"}</button>
      </div>
      <div role="tablist" className="mx-auto flex max-w-md gap-1 px-3 pb-2">{([["main", NAMES[item.kind].Title.slice(0, -1), Users], ["comments", `Comments${item.comments.length ? ` · ${item.comments.length}` : ""}`, MessageSquare], ["activity", "Activity", Activity]] as const).map(([id, label, Icon]) =>
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold ${tab === id ? "bg-slate-900 text-white" : "text-slate-600"}`} data-testid={`collab-tab-${id}`}><Icon size={14} />{label}</button>)}</div>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-4xl p-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
      {!canEdit && tab === "main" && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">You can view this and comment. Ask {item.ownerName} for edit access.</p>}
      {err && <p role="alert" className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>}
      {tab === "main" && (item.kind === "list" ? <ListEditor {...props} me={me} /> : item.kind === "note" ? <NoteEditor {...props} /> : item.kind === "calendar" ? <CalendarEditor {...props} me={me} /> : <BoardEditor {...props} />)}
      {tab === "comments" && <Comments item={item} c={c} me={me} />}
      {tab === "activity" && <ul className="rounded-2xl bg-white ring-1 ring-slate-200">{item.activity.map((a) => <li key={a.id} className="flex gap-2 border-b border-slate-100 px-3 py-2.5 text-[14px] last:border-0"><span className="min-w-0 flex-1"><b>{a.by === me ? "You" : a.name}</b> {a.text}</span><span className="shrink-0 text-[12px] text-slate-400">{ago(a.at)}</span></li>)}</ul>}
    </div></div>
    {sharing && <ShareSheet item={item} c={c} me={me} onClose={() => setSharing(false)} onGone={() => { setSharing(false); onClose(); }} onKeep={onKeep} />}
  </div>, document.body);
}

function Comments<K extends CollabKind>({ item, c, me }: { item: CollabView<K>; c: ReturnType<typeof useCollab<K>>; me: number }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const at = /(^|\s)@([^\s@]{0,30})$/.exec(text);
  const picks = at ? item.everyone.filter((p) => p.id !== me && p.name.toLowerCase().startsWith(at[2].toLowerCase())).slice(0, 5) : [];
  const send = async () => { const t = text.trim(); if (!t) return; setBusy(true); try { const r = await c.api.comment(item.id, t); c.put(r.item as CollabView<K>); setText(""); } catch { /* kept in the box */ } finally { setBusy(false); } };
  return <div>
    <ul className="space-y-2">{item.comments.map((m) => <li key={m.id} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <p className="text-[13px]"><b>{m.by === me ? "You" : m.name}</b> <span className="text-slate-400">{ago(m.at)}</span>
        {(m.by === me || item.access === "owner") && <button type="button" aria-label="Delete comment" onClick={() => void c.api.uncomment(item.id, m.id).then((r) => c.put(r.item as CollabView<K>), () => undefined)} className="float-right text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>}</p>
      <p className="mt-1 whitespace-pre-wrap text-[15px]">{m.text}</p></li>)}</ul>
    {!item.comments.length && <p className="py-4 text-center text-sm text-slate-500">No comments yet. Type @ and a name to mention someone.</p>}
    {picks.length > 0 && <div className="mt-3 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">{picks.map((p) => <button key={p.id} type="button" onClick={() => setText((t) => t.replace(/@([^\s@]{0,30})$/, `@${p.name} `))} className="block w-full px-3 py-2 text-left text-[15px] hover:bg-slate-50">@{p.name}</button>)}</div>}
    <div className="mt-3 flex items-end gap-2"><textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="Add a comment. Type @ to mention someone." aria-label="Comment" className="min-h-[48px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white p-3 text-[16px]" data-testid="collab-comment" />
      <button type="button" disabled={busy || !text.trim()} onClick={() => void send()} className="h-12 rounded-2xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-40">Send</button></div>
  </div>;
}

function ShareSheet<K extends CollabKind>({ item, c, me, onClose, onGone, onKeep }: { item: CollabView<K>; c: ReturnType<typeof useCollab<K>>; me: number; onClose: () => void; onGone: () => void; onKeep?: (title: string, data: CollabData[K]) => void }) {
  const [who, setWho] = useState("");
  const [level, setLevel] = useState<Level>("edit");
  const [known, setKnown] = useState<CollabPeople | null>(null);
  const [err, setErr] = useState("");
  const owner = item.access === "owner", canShare = owner || item.access === "edit";
  useEffect(() => { c.api.people().then(setKnown, () => setKnown({ teams: [], people: [] })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (p: Promise<{ item?: CollabView } | { ok: true }>) => { setErr(""); try { const r: any = await p; if (r?.item) c.put(r.item); return r; } catch (e: any) { setErr(e?.message || "That didn't work."); return null; } };
  const onIt = new Set(item.people.map((p) => p.id));
  const sel = (v: Level, on: (l: Level) => void, disabled = false) => <select value={v} disabled={disabled} onChange={(e) => on(e.target.value as Level)} aria-label="Access" className="h-8 rounded-lg bg-slate-100 px-1.5 text-[13px] disabled:opacity-60"><option value="edit">Can edit</option><option value="view">Can view</option></select>;
  return <Sheet title={`Share “${item.title}”`} onClose={onClose}>
    {canShare && <form onSubmit={(e) => { e.preventDefault(); if (who.trim()) void run(c.api.addPerson(item.id, { who: who.trim(), level })).then((r) => { if (r) setWho(""); }); }} className="mb-3 flex gap-2">
      <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="Email or username" aria-label="Email or username" autoCapitalize="none" autoCorrect="off" className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-[16px]" data-testid="collab-who" />
      {sel(level, setLevel)}<button type="submit" className="h-11 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Add</button></form>}
    {err && <p role="alert" className="mb-2 text-sm font-semibold text-rose-600">{err}</p>}
    {canShare && known && (known.teams.some((t) => !item.teams.some((x) => x.id === t.id)) || known.people.some((p) => !onIt.has(p.id) && p.id !== item.ownerId)) && <div className="mb-3">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Quick add</p>
      <div className="flex flex-wrap gap-1.5">
        {known.teams.filter((t) => !item.teams.some((x) => x.id === t.id)).map((t) => <button key={t.id} type="button" onClick={() => void run(c.api.addTeam(item.id, t.id, level))} className="h-8 rounded-full px-3 text-[13px] font-bold text-white" style={{ background: t.color }} data-testid={`collab-team-${t.id}`}>Team: {t.name} ({t.size})</button>)}
        {known.people.filter((p) => !onIt.has(p.id) && p.id !== item.ownerId).slice(0, 12).map((p) => <button key={p.id} type="button" onClick={() => void run(c.api.addPerson(item.id, { userId: p.id, level }))} className="h-8 rounded-full bg-slate-100 px-3 text-[13px] font-semibold">{p.name}</button>)}
      </div></div>}
    <ul className="divide-y divide-slate-100 rounded-2xl ring-1 ring-slate-200">
      <li className="flex items-center gap-2 px-3 py-2.5 text-[15px]"><span className="flex-1">{item.ownerId === me ? "You" : item.ownerName}</span><span className="text-[13px] text-slate-500">Owner</span></li>
      {item.teams.map((t) => <li key={t.id} className="flex items-center gap-2 px-3 py-2.5 text-[15px]"><span className="flex-1">Team: {t.name}</span>{sel(t.level, (l) => void run(c.api.addTeam(item.id, t.id, l)), !owner)}
        {owner && <button type="button" aria-label={`Take ${t.name} off`} onClick={() => void run(c.api.removeTeam(item.id, t.id))} className="text-slate-400 hover:text-rose-600"><X size={16} /></button>}</li>)}
      {item.people.map((p) => <li key={p.id} className="flex items-center gap-2 px-3 py-2.5 text-[15px]"><span className="flex-1">{p.id === me ? "You" : p.name}</span>{sel(p.level, (l) => void run(c.api.addPerson(item.id, { userId: p.id, level: l })), !owner)}
        {(owner || p.id === me) && <button type="button" aria-label={p.id === me ? "Leave" : `Take ${p.name} off`} onClick={() => void run(c.api.removePerson(item.id, p.id)).then((r) => { if (r && p.id === me) { c.put(null, item.id); onGone(); } })} className="text-slate-400 hover:text-rose-600"><X size={16} /></button>}</li>)}
    </ul>
    {owner ? <button type="button" onClick={() => { if (!window.confirm(`Stop sharing “${item.title}”? It goes away for everyone${onKeep ? ", and its contents go back into your own" : ""}.`)) return; void run(c.api.remove(item.id)).then((r) => { if (r) { onKeep?.(item.title, item.data as CollabData[K]); c.put(null, item.id); onGone(); } }); }}
      className="mt-4 h-11 w-full rounded-xl bg-rose-50 text-sm font-bold text-rose-700" data-testid="collab-stop">Stop sharing</button>
      : !item.people.some((p) => p.id === me) ? <p className="mt-3 text-center text-[13px] text-slate-500">You're on this through a team.</p> : null}
  </Sheet>;
}
