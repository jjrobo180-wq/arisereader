// Goals: personal and family goals, tracked by steps (a checklist) or by a number (save $1,000, read 12 books).
// Black and white with no emoji (the owner, Dec 29, 2026: "it's ugly"), like the ten goal plugins (goal-kits/).
import { useState, type FormEvent } from "react";
import { Check, CheckCircle2, Minus, Pencil, Plus, Target, Trash2, Trophy, X } from "lucide-react";
import { daysBetween, type Goal, type GoalCategory } from "@shared/familyHub";
import { Avatar, Bar, Label, MemberPicker, Modal, confirmed, danger, inputClass, memberOf, plain, shortDate, type SectionProps } from "./ui";
import { ShareButton } from "./ShareLink";

const CATS: Record<GoalCategory, { label: string }> = {
  personal: { label: "Personal" }, health: { label: "Health" }, money: { label: "Money" }, family: { label: "Family" },
  career: { label: "Career" }, learning: { label: "Learning" }, home: { label: "Home" },
};
// Black, white and greys only.
const INK = "#111113";
const black = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#111113] px-4 text-sm font-semibold text-white hover:bg-black active:scale-[.98]";
const ghost = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#111113] hover:border-[#111113]";
const chip = (on: boolean) => `min-h-9 rounded-full px-3.5 text-xs font-semibold ${on ? "bg-[#111113] text-white" : "border border-slate-200 bg-white text-slate-600 hover:border-[#111113]"}`;
const IDEAS: Partial<Goal>[] = [
  { title: "Save for an emergency fund", category: "money", kind: "number", target: 1000, current: 0, unit: "$" },
  { title: "Read 12 books this year", category: "learning", kind: "number", target: 12, current: 0, unit: "books" },
  { title: "Run a 5K", category: "health", kind: "steps", milestones: ["Walk 30 min 3x a week", "Run 1 mile without stopping", "Run 2 miles", "Sign up for a race", "Run the 5K"].map((t, i) => ({ id: `m${i}`, title: t, done: false })) },
  { title: "Family game night every week", category: "family", kind: "number", target: 12, current: 0, unit: "nights" },
  { title: "Clean out the garage", category: "home", kind: "steps", milestones: ["Sort into keep / donate / toss", "Drop off donations", "Put up shelves", "Organize what's left"].map((t, i) => ({ id: `m${i}`, title: t, done: false })) },
];
export const goalProgress = (g: Goal) => g.done ? 1 : g.kind === "steps" ? (g.milestones.length ? g.milestones.filter((m) => m.done).length / g.milestones.length : 0) : g.target > 0 ? Math.max(0, Math.min(1, g.current / g.target)) : 0;
const fmtNum = (n: number, unit: string) => unit === "$" ? `$${Math.round(n).toLocaleString()}` : `${Math.round(n * 10) / 10 === Math.round(n) ? Math.round(n).toLocaleString() : Math.round(n * 10) / 10}${unit ? ` ${unit}` : ""}`;

export default function Goals({ family, setFamily, today, makeId, say }: SectionProps) {
  const [editing, setEditing] = useState<Goal | null>(null);
  const [filter, setFilter] = useState<GoalCategory | "">("");
  const [showDone, setShowDone] = useState(false);
  const active = family.goals.filter((g) => !g.done && (!filter || g.category === filter));
  const done = family.goals.filter((g) => g.done);
  const update = (id: string, fn: (g: Goal) => Goal) => setFamily((f) => ({ ...f, goals: f.goals.map((g) => (g.id === id ? fn(g) : g)) }));
  const finish = (g: Goal) => { update(g.id, (x) => ({ ...x, done: true, doneAt: new Date().toISOString(), current: x.kind === "number" ? Math.max(x.current, x.target) : x.current })); say(`Goal reached: ${g.title}`); };
  const blank = (idea: Partial<Goal> = {}): Goal => ({ id: makeId(), title: "", why: "", category: "personal", memberId: "", due: "", kind: "steps", target: 0, current: 0, unit: "", done: false, createdAt: new Date().toISOString(), doneAt: "", ...idea, milestones: (idea.milestones || []).map((m) => ({ ...m, id: makeId() })) });
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    const clean = { ...editing, title: editing.title.trim().slice(0, 120), milestones: editing.milestones.filter((m) => m.title.trim()) };
    setFamily((f) => ({ ...f, goals: f.goals.some((g) => g.id === clean.id) ? f.goals.map((g) => (g.id === clean.id ? clean : g)) : [...f.goals, clean] }));
    setEditing(null);
    say("Goal saved");
  };

  const card = (g: Goal) => {
    const c = CATS[g.category];
    const p = goalProgress(g);
    const owner = memberOf(family, g.memberId);
    const left = g.due ? daysBetween(today, g.due) : null;
    return <section key={g.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">{c.label}{left !== null && !g.done ? ` · ${left < 0 ? `${-left} days past due` : left === 0 ? "due today" : `${left} days left`}` : ""}</p>
          <h3 className={`mt-1 text-[17px] font-semibold leading-snug tracking-tight text-[#111113] ${g.done ? "text-slate-400 line-through" : ""}`}>{g.title}</h3>
          {g.why && <p className="mt-1 text-xs text-slate-500">{g.why}</p>}</div>
        {owner && <Avatar member={owner} size="sm" />}
        <button onClick={() => setEditing({ ...g, milestones: g.milestones.map((m) => ({ ...m })) })} className="rounded-lg p-1.5 text-slate-400 hover:text-[#111113]" aria-label={`Edit ${g.title}`}><Pencil size={15} /></button>
      </div>
      <div className="mt-4"><div className="mb-1.5 flex justify-between text-xs font-bold"><span className="text-slate-600">{g.kind === "number" ? `${fmtNum(g.current, g.unit)} of ${fmtNum(g.target, g.unit)}` : `${g.milestones.filter((m) => m.done).length} of ${g.milestones.length} steps`}</span><span className="text-[#111113]">{Math.round(p * 100)}%</span></div><Bar value={p} max={1} color={INK} /></div>
      {!g.done && g.kind === "number" && <form onSubmit={(e) => { e.preventDefault(); const v = Number((e.currentTarget.elements.namedItem("add") as HTMLInputElement).value); if (!Number.isFinite(v) || !v) return; update(g.id, (x) => ({ ...x, current: Math.round((x.current + v) * 100) / 100 })); (e.currentTarget.elements.namedItem("add") as HTMLInputElement).value = ""; if (g.current + v >= g.target && g.target > 0) say(`You hit your target for “${g.title}”! Mark it done when you're ready.`); }} className="mt-3 flex gap-2">
        <button type="button" onClick={() => update(g.id, (x) => ({ ...x, current: Math.max(0, x.current - 1) }))} className={plain} aria-label="Minus one"><Minus size={15} /></button>
        <button type="button" onClick={() => update(g.id, (x) => ({ ...x, current: x.current + 1 }))} className={plain} aria-label="Plus one"><Plus size={15} /></button>
        <input name="add" type="number" step="any" placeholder={g.unit === "$" ? "Add $" : `Add ${g.unit || "amount"}`} aria-label="Add progress" className={inputClass + " min-h-10 min-w-0"} />
        <button type="submit" className={ghost}>Add</button>
      </form>}
      {g.kind === "steps" && g.milestones.length > 0 && <ul className="mt-3 space-y-1">{g.milestones.map((m) => <li key={m.id}>
        <button disabled={g.done} onClick={() => update(g.id, (x) => ({ ...x, milestones: x.milestones.map((y) => (y.id === m.id ? { ...y, done: !y.done } : y)) }))} aria-pressed={m.done} className="flex min-h-9 w-full items-center gap-2 rounded-lg px-1 text-left text-sm hover:bg-slate-50">
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${m.done ? "border-[#111113] bg-[#111113] text-white" : "border-slate-300 text-transparent"}`}><Check size={13} /></span>
          <span className={m.done ? "text-slate-400 line-through" : "font-medium text-[#111113]"}>{m.title}</span>
        </button></li>)}</ul>}
      <div className="mt-auto pt-4">{g.done ? <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><CheckCircle2 size={15} /> Done {g.doneAt ? shortDate(g.doneAt.slice(0, 10), { month: "short", day: "numeric", year: "numeric" }) : ""}</p>
        : p >= 1 ? <button onClick={() => finish(g)} className={black + " w-full"}><Trophy size={16} /> Mark goal done</button>
        : <button onClick={() => finish(g)} className="text-xs font-semibold text-slate-400 hover:text-[#111113]">Mark done</button>}</div>
    </section>;
  };

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4" data-page-head="">
      <div className="min-w-0"><p className="text-[13px] font-medium text-slate-500" data-page-eyebrow="">Goals</p><h1 className="mt-0.5 text-[34px] font-bold leading-tight tracking-tight text-[#111113]">Goals</h1><p className="mt-1.5 max-w-xl text-[15px] leading-6 text-slate-500">Big or small, yours or the whole family's. Break them into steps or track a number, and watch the bar fill up.</p></div>
      <div className="flex flex-wrap items-center gap-2"><ShareButton target="goals" title="Our goals" say={say} /><button onClick={() => setEditing(blank())} className={black + " min-h-11 px-5"}><Plus size={18} /> New goal</button></div>
    </header>
    {family.goals.length > 0 && <div className="flex flex-wrap gap-1.5">
      <button onClick={() => setFilter("")} aria-pressed={!filter} className={chip(!filter)}>All</button>
      {(Object.keys(CATS) as GoalCategory[]).filter((k) => family.goals.some((g) => g.category === k)).map((k) => <button key={k} onClick={() => setFilter(filter === k ? "" : k)} aria-pressed={filter === k} className={chip(filter === k)}>{CATS[k].label}</button>)}
    </div>}
    {active.length ? <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">{active.map(card)}</div>
      : <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 px-4 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#111113] text-[#111113]"><Target size={22} /></span>
        <p className="mt-4 text-[17px] font-semibold text-[#111113]">{family.goals.length ? "No open goals here" : "Set your first goal"}</p>
        <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-500">Start with one of these or tap “New goal”.</p>
        <div className="mt-4"><div className="flex flex-wrap justify-center gap-2">{IDEAS.map((i) => <button key={i.title} onClick={() => setEditing(blank(i))} className={ghost + " min-h-9 text-xs"}>{i.title}</button>)}</div></div>
      </div>}
    {done.length > 0 && <div><button onClick={() => setShowDone(!showDone)} className={plain}><Trophy size={15} /> {showDone ? "Hide" : "Show"} reached goals ({done.length})</button>
      {showDone && <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">{done.map(card)}</div>}</div>}

    {editing && <Modal title={family.goals.some((g) => g.id === editing.id) ? "Edit goal" : "New goal"} onClose={() => setEditing(null)} wide>
      <form onSubmit={save} className="space-y-4">
        <Label text="Goal"><input autoFocus required maxLength={120} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className={inputClass} placeholder="Pay off the credit card" /></Label>
        <Label text="Why it matters (optional)"><input maxLength={500} value={editing.why} onChange={(e) => setEditing({ ...editing, why: e.target.value })} className={inputClass} placeholder="So we can take a real vacation next summer" /></Label>
        <div><p className="mb-1.5 text-xs font-bold text-slate-600">Type</p><div className="flex flex-wrap gap-1.5">{(Object.keys(CATS) as GoalCategory[]).map((k) => <button type="button" key={k} onClick={() => setEditing({ ...editing, category: k })} aria-pressed={editing.category === k} className={chip(editing.category === k)}>{CATS[k].label}</button>)}</div></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><p className="mb-1.5 text-xs font-bold text-slate-600">Whose goal</p><MemberPicker members={family.members} value={editing.memberId ? [editing.memberId] : []} onChange={(ids) => setEditing({ ...editing, memberId: ids[0] || "" })} allowNone noneLabel="Mine / everyone" /></div>
          <Label text="Finish by (optional)"><input type="date" value={editing.due} onChange={(e) => setEditing({ ...editing, due: e.target.value })} className={inputClass} /></Label>
        </div>
        <div><p className="mb-1.5 text-xs font-bold text-slate-600">Track it by</p>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">{([["steps", "Steps to check off"], ["number", "A number"]] as const).map(([k, l]) => <button type="button" key={k} onClick={() => setEditing({ ...editing, kind: k })} aria-pressed={editing.kind === k} className={`min-h-9 rounded-lg px-3 ${editing.kind === k ? "bg-white text-[#111113] shadow-sm" : "text-slate-500"}`}>{l}</button>)}</div></div>
        {editing.kind === "number" ? <div className="grid grid-cols-3 gap-3">
          <Label text="Start / now"><input type="number" step="any" value={editing.current || ""} onChange={(e) => setEditing({ ...editing, current: Number(e.target.value) || 0 })} className={inputClass} placeholder="0" /></Label>
          <Label text="Target"><input type="number" step="any" required min={0.01} value={editing.target || ""} onChange={(e) => setEditing({ ...editing, target: Number(e.target.value) || 0 })} className={inputClass} placeholder="1000" /></Label>
          <Label text="Unit"><input maxLength={20} value={editing.unit} onChange={(e) => setEditing({ ...editing, unit: e.target.value })} className={inputClass} placeholder="$, books, lb" list="goal-units" /></Label>
          <datalist id="goal-units">{["$", "books", "lb", "miles", "days", "times", "hours"].map((u) => <option key={u} value={u} />)}</datalist>
        </div> : <div className="space-y-2">{editing.milestones.map((m, i) => <div key={m.id} className="flex gap-2">
          <input value={m.title} maxLength={120} onChange={(e) => setEditing({ ...editing, milestones: editing.milestones.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} placeholder={`Step ${i + 1}`} aria-label={`Step ${i + 1}`} className={inputClass} />
          <button type="button" onClick={() => setEditing({ ...editing, milestones: editing.milestones.filter((_, j) => j !== i) })} className={plain} aria-label={`Remove step ${i + 1}`}><X size={15} /></button></div>)}
          <button type="button" onClick={() => setEditing({ ...editing, milestones: [...editing.milestones, { id: makeId(), title: "", done: false }] })} className={ghost}><Plus size={15} /> Add a step</button></div>}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button type="submit" className={black + " flex-1 px-5"}><Check size={17} /> Save goal</button>
          <button type="button" onClick={() => setEditing(null)} className={plain}>Cancel</button>
          {family.goals.some((g) => g.id === editing.id) && <button type="button" onClick={() => { if (confirmed(`Delete the goal "${editing.title}"?`)) { setFamily((f) => ({ ...f, goals: f.goals.filter((g) => g.id !== editing.id) })); setEditing(null); } }} className={danger} aria-label="Delete goal"><Trash2 size={17} /></button>}
        </div>
      </form>
    </Modal>}
  </div>;
}
