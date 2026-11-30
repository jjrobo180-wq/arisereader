// Arise WorkHub, Student schedules: the saved blocks, one student at a time (Nov 30, 2026: a long list of every
// block on every day, for every student, was hard to read). Pick the student; see their classes once each, with
// exact times and the days they meet, or their week as five columns. Fix a time in place, or remove a class.
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { CalendarDays, Check, List, Pencil, Trash2, X } from "lucide-react";
import type { ScheduleEntry, Workspace } from "@shared/teacherHub";
import { SCHEDULE_DAYS, clock12, daysText, groupBlocks } from "@shared/hubSchedulePhoto";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const range = (s: string, e: string) => (s ? `${clock12(s)}${e ? ` – ${clock12(e)}` : ""}` : "No time");
function Label({ text }: { text: string }) {
  const [main, ...rest] = (text || "Schedule block").split(" · ");
  return <span className="min-w-0"><span className="block truncate text-[15px] font-bold text-slate-900">{main}</span>{rest.length > 0 && <span className="block truncate text-xs text-slate-500">{rest.join(" · ")}</span>}</span>;
}

export default function HubScheduleBoard({ workspace, setWorkspace }: { workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>> }) {
  const students = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of workspace.schedules) { const k = s.student.trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [workspace.schedules]);
  const [chosen, setChosen] = useState("");
  const student = students.find(([n]) => same(n, chosen))?.[0] ?? students[0]?.[0] ?? "";
  const [look, setLook] = useState<"list" | "week">(() => { try { return localStorage.getItem("hub-schedule-look") === "week" ? "week" : "list"; } catch { return "list"; } });
  const pickLook = (v: "list" | "week") => { setLook(v); try { localStorage.setItem("hub-schedule-look", v); } catch { /* not remembered */ } };
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ start: "", end: "", label: "" });
  const mine = workspace.schedules.filter((s) => same(s.student, student));
  const groups = groupBlocks(mine);
  const keyOf = (g: { start: string; end: string; label: string }) => `${g.start}|${g.end}|${g.label}`;
  const removeIds = (ids: string[]) => setWorkspace((w) => ({ ...w, schedules: w.schedules.filter((s) => !ids.includes(s.id)) }));
  const saveEdit = (items: ScheduleEntry[]) => {
    const ids = items.map((i) => i.id);
    setWorkspace((w) => ({ ...w, schedules: w.schedules.map((s) => (ids.includes(s.id) ? { ...s, start: draft.start, end: draft.end, label: draft.label.trim() } : s)) }));
    setEditing(null);
  };

  if (!students.length) return <p className="rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No schedules yet. Read one with AI above, or add a block.</p>;
  return (
    <div data-testid="schedule-board">
      <div className="flex flex-wrap items-center gap-2">
        {students.length <= 8 ? <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Student">
          {students.map(([n, c]) => <button key={n} type="button" role="tab" aria-selected={n === student} onClick={() => setChosen(n)} className={`min-h-10 rounded-full px-3.5 text-sm font-bold ${n === student ? "bg-slate-950 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{n.split(" ")[0]} {n.split(" ").slice(1).join(" ").charAt(0)}{n.includes(" ") ? "." : ""} <span className="opacity-60">{c}</span></button>)}
        </div> : <select value={student} onChange={(e) => setChosen(e.target.value)} aria-label="Student" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold">{students.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}</select>}
        <div className="ml-auto flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="How to show it">
          <button type="button" role="tab" aria-selected={look === "list"} onClick={() => pickLook("list")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold ${look === "list" ? "bg-white shadow-sm" : "text-slate-500"}`}><List className="h-4 w-4" />Classes</button>
          <button type="button" role="tab" aria-selected={look === "week"} onClick={() => pickLook("week")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold ${look === "week" ? "bg-white shadow-sm" : "text-slate-500"}`} data-testid="schedule-week"><CalendarDays className="h-4 w-4" />Week</button>
        </div>
      </div>
      <p className="mt-4 text-lg font-extrabold text-slate-950">{student}</p>

      {look === "list" ? <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="schedule-classes">
        {groups.map((g) => {
          const k = keyOf(g);
          return <li key={k} className="px-3 py-3 sm:px-4">
            {editing === k ? <div className="flex flex-wrap items-center gap-2">
              <input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} aria-label="Starts" className="min-h-10 rounded-lg border border-slate-200 px-2 tabular-nums" />
              <span className="text-slate-400">–</span>
              <input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} aria-label="Ends" className="min-h-10 rounded-lg border border-slate-200 px-2 tabular-nums" />
              <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} aria-label="Class" className="min-h-10 min-w-[12rem] flex-1 rounded-lg border border-slate-200 px-3" />
              <button type="button" onClick={() => saveEdit(g.items)} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-slate-950 px-3 text-sm font-bold text-white"><Check className="h-4 w-4" />Save</button>
              <button type="button" onClick={() => setEditing(null)} aria-label="Cancel" className="grid h-10 w-10 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div> : <div className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[10.5rem_minmax(0,1fr)_9rem_auto]">
              <span className="text-sm font-bold tabular-nums text-slate-900">{range(g.start, g.end)}</span>
              <Label text={g.label} />
              <span className="col-start-2 row-start-2 text-xs font-semibold text-teal-700 sm:col-start-3 sm:row-start-1">{daysText(g.days)}</span>
              <span className="col-start-3 row-span-2 flex sm:col-start-4 sm:row-span-1">
                <button type="button" onClick={() => { setEditing(k); setDraft({ start: g.start, end: g.end, label: g.label }); }} aria-label={`Change ${g.label}`} className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => removeIds(g.items.map((i) => i.id))} aria-label={`Remove ${g.label}`} className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </span>
            </div>}
          </li>;
        })}
      </ul> : <div className="mt-2 overflow-x-auto"><div className="grid min-w-[760px] grid-cols-5 gap-2" data-testid="schedule-week-grid">
        {SCHEDULE_DAYS.map((d) => <div key={d} className="rounded-2xl bg-slate-50 p-2">
          <p className="px-1 pb-2 text-xs font-extrabold uppercase tracking-[.12em] text-slate-500">{d}</p>
          <div className="space-y-1.5">{mine.filter((s) => s.day === d).sort((a, b) => (a.start || "99").localeCompare(b.start || "99")).map((s) => {
            const [main, ...rest] = (s.label || "Schedule block").split(" · ");
            return <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-2">
              <p className="text-[11px] font-bold tabular-nums text-teal-700">{clock12(s.start)}{s.end ? `–${clock12(s.end)}` : ""}</p>
              <p className="text-[13px] font-bold leading-tight text-slate-900">{main}</p>
              {rest.length > 0 && <p className="mt-0.5 text-[11px] leading-tight text-slate-500">{rest.join(" · ")}</p>}
            </div>;
          })}</div>
        </div>)}
      </div></div>}
    </div>
  );
}
