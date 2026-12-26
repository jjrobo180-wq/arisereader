// Spotlight's Tasks on a phone (the canvas "Spotlight theme", Tasks screen), in every hub (components/teacher-hub/
// HubTasks.tsx draws it in place of the list design when the hub's phone look is Spotlight):
//   a dark header: Back, "Tasks", the list picker, "4 left today.", "12 done this week. Nice pace." and
//   Today / Upcoming / Shared / Done;
//   then "Add a task…" with a black +, and a white card for each list ("HOME 2 of 4") with round checkboxes.
// Shared (lists shared with people or a team, and to-dos you were tagged on) is drawn by HubTasks under this.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useBleed } from "./SpotlightHome";
import { SPOT_FILTERS, spotGroups, spotTasksHead, spotWhen, type SpotFilter, type SpotList, type SpotTaskLike } from "@shared/spotlight";

export default function SpotlightTasks<T extends SpotTaskLike & { location?: string }>(p: {
  tasks: T[]; lists: SpotList[]; today: string;
  listId: string; setList: (id: string) => void;
  filter: SpotFilter; setFilter: (f: SpotFilter) => void;
  search: string;
  toggle: (t: T) => void; edit: (id: string) => void;
  /** Adds a to-do from the box (an "@arise" one goes to Arise); due today when the Today chip is on. */
  add: (title: string) => void;
  placeholder: string;
  onBack?: () => void;
  /** Under the cards: Shared, the daily check-ins and the like. */
  children?: ReactNode;
}) {
  const head = spotTasksHead(p.tasks, p.today);
  const groups = p.filter === "shared" ? [] : spotGroups(p.tasks, p.lists, p.filter, p.today, p.listId, p.search);
  const listName = p.listId === "all" ? "All lists" : p.lists.find((l) => l.id === p.listId)?.name || "All lists";
  const [picking, setPicking] = useState(false);
  const pickRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picking) return;
    const away = (e: PointerEvent) => { if (!pickRef.current?.contains(e.target as Node)) setPicking(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [picking]);
  const [text, setText] = useState("");
  const submit = (e: FormEvent) => { e.preventDefault(); const t = text.trim(); if (!t) return; p.add(t); setText(""); };
  const empty = p.filter === "done" ? "Nothing checked off yet." : p.filter === "upcoming" ? "Nothing scheduled ahead." : "Nothing left for today. Add one above.";

  const bleed = useBleed<HTMLDivElement>();
  return <div ref={bleed} className="spot-tasks spot-bleed" data-testid="spot-tasks">
    <section className="spot-band spot-band-tasks">
      <div className="spot-row">
        {p.onBack && <button type="button" className="spot-round" aria-label="Back to Home" onClick={p.onBack} data-testid="spot-back">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
        </button>}
        <p className="spot-screen">Tasks</p>
        <div className="relative" ref={pickRef}>
          <button type="button" className="spot-pill" aria-haspopup="menu" aria-expanded={picking} onClick={() => setPicking((v) => !v)} data-testid="spot-lists">
            {listName}<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {picking && <div role="menu" className="spot-menu" data-testid="spot-list-menu">
            {[{ id: "all", name: "All lists", color: "" }, ...p.lists].map((l) => <button key={l.id} type="button" role="menuitemradio" aria-checked={p.listId === l.id}
              onClick={() => { p.setList(l.id); setPicking(false); }}>
              {l.color ? <span className="spot-dot" style={{ background: l.color }} /> : <span className="spot-dot spot-dot-all" />}<span className="min-w-0 flex-1 truncate">{l.name}</span>
              {p.listId === l.id && <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
            </button>)}
          </div>}
        </div>
      </div>
      <h1 className="spot-tasks-title" data-testid="spot-tasks-title">{head.title}</h1>
      <p className="spot-tasks-line">{head.line}</p>
      <div className="spot-chips" role="tablist" aria-label="Show">
        {SPOT_FILTERS.map((f) => <button key={f.id} type="button" role="tab" aria-selected={p.filter === f.id} className="spot-chip-btn" onClick={() => p.setFilter(f.id)} data-testid={`spot-filter-${f.id}`}>{f.label}</button>)}
      </div>
    </section>

    <section className="spot-tasks-body">
      {p.filter !== "shared" && p.filter !== "done" && <form className="spot-add" onSubmit={submit}>
        <input aria-label="New task" placeholder={p.placeholder} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" data-testid="spot-add-input" />
        <button type="submit" aria-label="Add task" data-testid="spot-add">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </form>}
      {p.filter !== "shared" && groups.length === 0 && <div className="spot-card spot-list"><p className="spot-empty">{p.search ? "No matching tasks." : empty}</p></div>}
      {groups.map((g) => <div key={g.id} className="spot-card spot-group" data-testid="spot-group">
        <div className="spot-group-head"><h2>{g.name}</h2><p>{p.filter === "today" ? `${g.done} of ${g.total}` : `${g.total}`}</p></div>
        {g.tasks.map((t0) => { const t = t0 as T; const sub = p.filter === "done" ? "" : [spotWhen(t, p.today), t.location || ""].filter(Boolean).join(" · ");
          return <div key={t.id} className="spot-task" data-testid="task-row" data-task-id={t.id}>
            <button type="button" role="checkbox" aria-checked={t.done} aria-label={`Done: ${t.title}`} className="spot-circle" onClick={() => p.toggle(t)}>
              {t.done && <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l4 4 10-10" /></svg>}
            </button>
            <button type="button" className="spot-task-main" onClick={() => p.edit(t.id)} aria-label={`Edit ${t.title}`}>
              <span className={t.done ? "spot-task-name spot-done" : "spot-task-name"}>{t.title}</span>
              {sub && !t.done && <span className={t.dueDate && t.dueDate < p.today ? "spot-task-sub spot-late" : "spot-task-sub"}>{sub}</span>}
            </button>
            {t.priority === "high" && !t.done && <span className="spot-tag-high">High</span>}
          </div>; })}
      </div>)}
      {p.children}
    </section>
  </div>;
}
