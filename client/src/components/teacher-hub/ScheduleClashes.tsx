// Arise WorkHub, Student schedules: the classes of one student at the same time (shared/hubSchedulePhoto.ts
// scheduleClashes). Nov 30, 2026: the old box listed every day of every pair, empty and alternating blocks too.
import { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { clock12, daysText, shortBlock, type ScheduleClash } from "@shared/hubSchedulePhoto";

/** Classes of one student at the same time: grouped by student, one line per pair with the days it happens. Ones that
 *  are meant to (a semester class, a pull-out) can be marked fine. Empty and alternating (Alt1/Alt2) blocks don't count. */
export default function ScheduleClashes({ clashes, onFine, onClose }: { clashes: ScheduleClash[]; onFine: (key: string) => void; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const students = Array.from(new Set(clashes.map((c) => c.student)));
  const shown = all ? students : students.slice(0, 3);
  const time = (b: { start: string; end: string }) => `${clock12(b.start)}${b.end ? `–${clock12(b.end)}` : ""}`;
  return <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4" data-testid="schedule-clashes">
    <div className="flex items-start gap-2 text-amber-950"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" /><div className="min-w-0"><p className="font-semibold">{clashes.length} time {clashes.length === 1 ? "clash" : "clashes"} for {students.length} {students.length === 1 ? "student" : "students"}</p><p className="text-xs text-amber-900/75">Two classes at the same time. Tap "It's fine" for ones that are meant to be (a semester class, a pull-out). "No Scheduled Course" and alternating Alt1/Alt2 periods aren't counted.</p></div>
      <button type="button" onClick={onClose} aria-label="Close" title="Close (it comes back only if a new clash shows up)" className="-mr-1 -mt-1 ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-xl text-amber-900/70 hover:bg-amber-100 hover:text-amber-950" data-testid="schedule-clashes-close"><X className="h-5 w-5" /></button></div>
    <div className="mt-3 space-y-2">{shown.map((st) => <div key={st} className="rounded-xl bg-white p-3 ring-1 ring-amber-100">
      <p className="text-sm font-bold text-slate-900">{st}</p>
      <ul className="mt-1 divide-y divide-slate-100">{clashes.filter((c) => c.student === st).map((c) => <li key={c.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
        <span className="min-w-0 flex-1 text-slate-700"><b className="font-semibold text-slate-900">{shortBlock(c.a.label)}</b> <span className="tabular-nums text-slate-500">({time(c.a)})</span> and <b className="font-semibold text-slate-900">{shortBlock(c.b.label)}</b> <span className="tabular-nums text-slate-500">({time(c.b)})</span></span>
        <span className="text-xs font-semibold text-amber-800">{daysText(c.days)}</span>
        <button type="button" onClick={() => onFine(c.key)} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">It's fine</button>
      </li>)}</ul>
    </div>)}</div>
    {students.length > 3 && <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-9 rounded-lg px-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">{all ? "Show fewer" : `Show all ${students.length} students`}</button>}
  </section>;
}
