// What's inside a shared list, note, calendar or board (shared/collab.ts), for everyone on it. Editors change it
// (each change is saved at once, made again on the newest copy if someone else saved first); viewers only read.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import type { BoardCard, BoardData, CalendarData, CollabView, ListData, NoteData } from "@shared/collab";

const rid = () => Math.random().toString(36).slice(2, 10);
const input = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-[16px] outline-none focus:border-slate-400";
type Props<D> = { item: CollabView; data: D; canEdit: boolean; change: (fn: (d: D) => D) => void };
const Who = ({ item, value, onPick, disabled }: { item: CollabView; value: number | null; onPick: (id: number | null) => void; disabled: boolean }) =>
  <select value={value ?? ""} disabled={disabled} onChange={(e) => onPick(e.target.value ? Number(e.target.value) : null)} aria-label="Who's doing it" className="h-8 max-w-[8.5rem] rounded-lg bg-slate-100 px-1.5 text-[13px] disabled:opacity-60">
    <option value="">Anyone</option>{item.everyone.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>;

export function ListEditor({ item, data, canEdit, change, me }: Props<ListData> & { me: number }) {
  const [t, setT] = useState("");
  const set = (id: string, f: Partial<ListData["tasks"][number]>) => change((d) => ({ tasks: d.tasks.map((x) => (x.id === id ? { ...x, ...f } : x)) }));
  const open = data.tasks.filter((x) => !x.done), done = data.tasks.filter((x) => x.done);
  const row = (x: ListData["tasks"][number]) => <li key={x.id} className="flex items-center gap-2 border-b border-slate-100 py-2 last:border-0" data-testid={`collab-task-${x.id}`}>
    <button type="button" disabled={!canEdit} aria-label={x.done ? `Reopen ${x.title}` : `Check off ${x.title}`} onClick={() => set(x.id, { done: !x.done, doneBy: x.done ? null : me })}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 ${x.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300"} disabled:opacity-60`}>{x.done && <Check size={14} strokeWidth={3} />}</button>
    <span className={`min-w-0 flex-1 text-[15px] ${x.done ? "text-slate-400 line-through" : ""}`}>{x.title}{x.done && x.doneBy ? <span className="ml-1 text-[12px] text-slate-400">· {item.everyone.find((p) => p.id === x.doneBy)?.name}</span> : null}</span>
    <input type="date" value={x.due} disabled={!canEdit} onChange={(e) => set(x.id, { due: e.target.value })} aria-label="Due" className="h-8 w-[8.6rem] rounded-lg bg-slate-100 px-1.5 text-[13px] disabled:opacity-60" />
    <Who item={item} value={x.assignee} disabled={!canEdit} onPick={(a) => set(x.id, { assignee: a })} />
    {canEdit && <button type="button" aria-label={`Delete ${x.title}`} onClick={() => change((d) => ({ tasks: d.tasks.filter((y) => y.id !== x.id) }))} className="text-slate-400 hover:text-rose-600"><Trash2 size={16} /></button>}
  </li>;
  return <div>
    {canEdit && <form onSubmit={(e) => { e.preventDefault(); const title = t.trim(); if (!title) return; setT(""); change((d) => ({ tasks: [{ id: rid(), title, done: false, due: "", assignee: null, notes: "", doneBy: null }, ...d.tasks] })); }} className="mb-3 flex gap-2">
      <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Add a to-do" aria-label="Add a to-do" maxLength={300} className={input} data-testid="collab-add-task" />
      <button type="submit" className="h-11 shrink-0 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Add</button></form>}
    <ul>{open.map(row)}</ul>
    {!data.tasks.length && <p className="py-6 text-center text-sm text-slate-500">Nothing on this list yet.</p>}
    {done.length > 0 && <><p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">Done · {done.length}</p><ul>{done.map(row)}</ul></>}
  </div>;
}

export function NoteEditor({ data, canEdit, change }: Props<NoteData>) {
  const [body, setBody] = useState(data.body);
  const typing = useRef(false), timer = useRef<number>();
  // Someone else's newer copy shows unless I'm in the middle of typing.
  useEffect(() => { if (!typing.current) setBody(data.body); }, [data.body]);
  const save = (b: string) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => { typing.current = false; change(() => ({ body: b })); }, 900); };
  return canEdit ? <textarea value={body} onChange={(e) => { typing.current = true; setBody(e.target.value); save(e.target.value); }} onBlur={() => { if (typing.current) { window.clearTimeout(timer.current); typing.current = false; change(() => ({ body })); } }}
    rows={14} maxLength={20000} placeholder="Write here. Everyone on this note sees the same thing." aria-label="Note" className="min-h-[50vh] w-full resize-y rounded-2xl border border-slate-200 bg-white p-4 text-[16px] leading-relaxed outline-none focus:border-slate-400" data-testid="collab-note" />
    : <div className="whitespace-pre-wrap rounded-2xl bg-white p-4 text-[16px] leading-relaxed ring-1 ring-slate-200">{data.body || <span className="text-slate-400">Nothing here yet.</span>}</div>;
}

export function CalendarEditor({ item, data, canEdit, change, me }: Props<CalendarData> & { me: number }) {
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ title: "", date: today, start: "", end: "" });
  const [past, setPast] = useState(false);
  const shown = data.events.filter((e) => past || e.date >= today);
  const days = [...new Set(shown.map((e) => e.date))];
  return <div>
    {canEdit && <form onSubmit={(e) => { e.preventDefault(); if (!f.title.trim() || !f.date) return; const ev = { id: rid(), title: f.title.trim(), date: f.date, start: f.start, end: f.end, notes: "", by: me }; setF({ ...f, title: "", start: "", end: "" }); change((d) => ({ events: [...d.events, ev] })); }}
      className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:grid-cols-[1fr_auto_auto_auto_auto]">
      <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="What's happening" aria-label="Event" maxLength={120} className={`${input} col-span-2 sm:col-span-1`} data-testid="collab-add-event" />
      <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-label="Day" className={input} />
      <input type="time" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} aria-label="Starts" className={input} />
      <input type="time" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} aria-label="Ends" className={input} />
      <button type="submit" className="h-11 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Add</button></form>}
    {days.map((d) => <div key={d} className="mb-3"><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</p>
      <ul className="rounded-2xl bg-white ring-1 ring-slate-200">{shown.filter((e) => e.date === d).map((e) => <li key={e.id} className="flex items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0">
        <span className="w-24 shrink-0 text-[13px] text-slate-500">{e.start ? `${e.start}${e.end ? `–${e.end}` : ""}` : "All day"}</span>
        <span className="min-w-0 flex-1 text-[15px]">{e.title}{e.by && e.by !== me ? <span className="ml-1 text-[12px] text-slate-400">· {item.everyone.find((p) => p.id === e.by)?.name}</span> : null}</span>
        {canEdit && <button type="button" aria-label={`Delete ${e.title}`} onClick={() => change((x) => ({ events: x.events.filter((y) => y.id !== e.id) }))} className="text-slate-400 hover:text-rose-600"><Trash2 size={16} /></button>}
      </li>)}</ul></div>)}
    {!shown.length && <p className="py-6 text-center text-sm text-slate-500">Nothing coming up.</p>}
    {data.events.some((e) => e.date < today) && <button type="button" onClick={() => setPast(!past)} className="text-sm font-semibold text-slate-500">{past ? "Hide past events" : "Show past events"}</button>}
  </div>;
}

export function BoardEditor({ item, data, canEdit, change }: Props<BoardData>) {
  const [card, setCard] = useState<{ col: string; card: BoardCard } | null>(null);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const move = (id: string, from: number, to: number) => change((d) => {
    const c = d.columns[from]?.cards.find((x) => x.id === id); if (!c || !d.columns[to]) return d;
    return { columns: d.columns.map((col, i) => (i === from ? { ...col, cards: col.cards.filter((x) => x.id !== id) } : i === to ? { ...col, cards: [...col.cards, c] } : col)) };
  });
  const saveCard = (col: string, c: BoardCard) => change((d) => ({ columns: d.columns.map((x) => (x.id === col ? { ...x, cards: x.cards.some((k) => k.id === c.id) ? x.cards.map((k) => (k.id === c.id ? c : k)) : [...x.cards, c] } : x)) }));
  return <div>
    <div className="flex gap-3 overflow-x-auto pb-3">{data.columns.map((col, ci) => <div key={col.id} className="flex w-72 shrink-0 flex-col rounded-2xl bg-slate-100 p-2" data-testid={`collab-col-${col.id}`}>
      <p className="px-1.5 pb-2 text-sm font-bold">{col.name} <span className="font-normal text-slate-500">{col.cards.length}</span></p>
      <div className="flex flex-col gap-2">{col.cards.map((c) => <div key={c.id} className="rounded-xl bg-white p-2.5 shadow-sm ring-1 ring-slate-200">
        <button type="button" onClick={() => setCard({ col: col.id, card: { ...c } })} className="block w-full text-left text-[14px] font-semibold">{c.title}</button>
        <div className="mt-1 flex items-center gap-2 text-[12px] text-slate-500">{c.due && <span>📅 {c.due}</span>}{c.assignee && <span>👤 {item.everyone.find((p) => p.id === c.assignee)?.name}</span>}
          {canEdit && <span className="ml-auto flex gap-1">{ci > 0 && <button type="button" aria-label={`Move ${c.title} left`} onClick={() => move(c.id, ci, ci - 1)}><ArrowLeft size={15} /></button>}{ci < data.columns.length - 1 && <button type="button" aria-label={`Move ${c.title} right`} onClick={() => move(c.id, ci, ci + 1)}><ArrowRight size={15} /></button>}</span>}</div>
      </div>)}</div>
      {canEdit && <form onSubmit={(e) => { e.preventDefault(); const title = (adding[col.id] || "").trim(); if (!title) return; setAdding({ ...adding, [col.id]: "" }); saveCard(col.id, { id: rid(), title, notes: "", label: "", due: "", checklist: [], assignee: null }); }} className="mt-2 flex items-center gap-1">
        <Plus size={15} className="shrink-0 text-slate-400" /><input value={adding[col.id] || ""} onChange={(e) => setAdding({ ...adding, [col.id]: e.target.value })} placeholder="Add a card" aria-label={`Add a card to ${col.name}`} className="h-9 min-w-0 flex-1 bg-transparent text-[14px] outline-none" /></form>}
    </div>)}</div>
    {card && <div className="fixed inset-0 z-[9600] flex items-end justify-center bg-black/30 sm:items-center kb-sheet" role="dialog" aria-modal="true" aria-label="Card" onClick={() => setCard(null)}>
      <div className="w-full max-w-md space-y-3 rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <input value={card.card.title} disabled={!canEdit} onChange={(e) => setCard({ ...card, card: { ...card.card, title: e.target.value } })} aria-label="Card title" className={`${input} font-bold`} />
        <div className="flex gap-2"><input type="date" value={card.card.due} disabled={!canEdit} onChange={(e) => setCard({ ...card, card: { ...card.card, due: e.target.value } })} aria-label="Due" className={input} />
          <Who item={item} value={card.card.assignee} disabled={!canEdit} onPick={(a) => setCard({ ...card, card: { ...card.card, assignee: a } })} /></div>
        <textarea value={card.card.notes} disabled={!canEdit} onChange={(e) => setCard({ ...card, card: { ...card.card, notes: e.target.value } })} rows={3} placeholder="Notes" aria-label="Notes" className="w-full rounded-xl border border-slate-200 p-3 text-[16px]" />
        <div className="flex gap-2">
          {canEdit && <button type="button" onClick={() => { change((d) => ({ columns: d.columns.map((c) => ({ ...c, cards: c.cards.filter((k) => k.id !== card.card.id) })) })); setCard(null); }} className="h-11 rounded-xl bg-rose-50 px-4 text-sm font-bold text-rose-700">Delete</button>}
          <button type="button" onClick={() => { if (canEdit && card.card.title.trim()) saveCard(card.col, card.card); setCard(null); }} className="h-11 flex-1 rounded-xl bg-slate-900 text-sm font-bold text-white">{canEdit ? "Save" : "Close"}</button>
        </div>
      </div>
    </div>}
  </div>;
}
