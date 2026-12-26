// Arise WorkHub, Student schedules. Three ways to look (Nov 30, 2026: "let me see all students' schedules at once"):
//   • Everyone: one day, every student side by side on one timeline, with where each one is right now.
//   • Classes: one student's classes once each, with exact times and the days they meet; fix a time or remove one.
//   • Week: one student's week as five columns.
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { CalendarDays, Check, List, Pencil, Trash2, Users, X } from "lucide-react";
import type { ScheduleEntry, Workspace } from "@shared/teacherHub";
import { SCHEDULE_DAYS, clock12, daysText, groupBlocks, labelParts, tidyLabel, type ScheduleDay } from "@shared/hubSchedulePhoto";

type Look = "everyone" | "list" | "week";
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const range = (s: string, e: string) => (s ? `${clock12(s)}${e ? ` – ${clock12(e)}` : ""}` : "No time");
const mins = (t: string) => { const m = /^(\d{2}):(\d{2})$/.exec(t || ""); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const hhmm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const short = (name: string) => { const [f, ...r] = name.trim().split(/\s+/); return r.length ? `${f} ${r[r.length - 1].charAt(0)}.` : f; };
/** The same class looks the same for every student, and each subject has its own color. */
const SUBJECT_TINTS: [RegExp, string][] = [
  [/^(no scheduled course|free|passing|lunch|recess|break)/i, "bg-slate-50 text-slate-500 ring-slate-200"],
  [/math|algebra|geometry|calc/i, "bg-sky-50 text-sky-950 ring-sky-200"],
  [/english|ela\b|reading|writing|literacy|language arts|eld|esl/i, "bg-violet-50 text-violet-950 ring-violet-200"],
  [/science|biology|chem|physics|stem/i, "bg-emerald-50 text-emerald-950 ring-emerald-200"],
  [/social|history|civics|geography|government/i, "bg-amber-50 text-amber-950 ring-amber-200"],
  [/advisory|homeroom/i, "bg-indigo-50 text-indigo-950 ring-indigo-200"],
  [/music|band|choir|orchestra|art|drama|theat/i, "bg-rose-50 text-rose-950 ring-rose-200"],
  [/\bpe\b|physical|gym|health|sport/i, "bg-orange-50 text-orange-950 ring-orange-200"],
  [/lab|sdi|support|resource|intervention|case management|study|skills/i, "bg-teal-50 text-teal-950 ring-teal-200"],
];
const OTHER_TINTS = ["bg-lime-50 text-lime-950 ring-lime-200", "bg-fuchsia-50 text-fuchsia-950 ring-fuchsia-200", "bg-cyan-50 text-cyan-950 ring-cyan-200", "bg-stone-100 text-stone-900 ring-stone-200"];
const tint = (course: string) => { const hit = SUBJECT_TINTS.find(([re]) => re.test(course)); if (hit) return hit[1]; let h = 0; for (const c of course.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0; return OTHER_TINTS[h % OTHER_TINTS.length]; };
const todayDay = (): ScheduleDay => { const d = new Date().getDay(); return SCHEDULE_DAYS[d >= 1 && d <= 5 ? d - 1 : 0]; };
const isToday = (d: ScheduleDay) => { const n = new Date().getDay(); return n >= 1 && n <= 5 && SCHEDULE_DAYS[n - 1] === d; };

function Label({ text }: { text: string }) {
  const { main, rest } = labelParts(text);
  return <span className="min-w-0"><span className="block truncate text-[15px] font-bold text-slate-900">{main}</span>{rest && <span className="block truncate text-xs text-slate-500">{rest}</span>}</span>;
}

export default function HubScheduleBoard({ workspace, setWorkspace }: { workspace: Workspace; setWorkspace: Dispatch<SetStateAction<Workspace>> }) {
  const students = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of workspace.schedules) { const k = s.student.trim(); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.keys()].sort((a, b) => a.localeCompare(b));
  }, [workspace.schedules]);
  const [chosen, setChosen] = useState("");
  const student = students.find((n) => same(n, chosen)) ?? students[0] ?? "";
  const [look, setLookState] = useState<Look>(() => { try { const v = localStorage.getItem("hub-schedule-look"); return v === "list" || v === "week" ? v : "everyone"; } catch { return "everyone"; } });
  const setLook = (v: Look) => { setLookState(v); try { localStorage.setItem("hub-schedule-look", v); } catch { /* not remembered */ } };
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
  const openStudent = (n: string) => { setChosen(n); setLook("list"); };

  if (!students.length) return <p className="rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No schedules yet. Read one with AI, or add a class.</p>;
  const tab = (v: Look, icon: React.ReactNode, label: string) => <button type="button" role="tab" aria-selected={look === v} onClick={() => setLook(v)} data-testid={`schedule-look-${v}`}
    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-bold ${look === v ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>{icon}{label}</button>;
  return (
    <div data-testid="schedule-board">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="How to show it">
          {tab("everyone", <Users className="h-4 w-4" />, `Everyone (${students.length})`)}
          {tab("list", <List className="h-4 w-4" />, "Classes")}
          {tab("week", <CalendarDays className="h-4 w-4" />, "Week")}
        </div>
        {look !== "everyone" && <select value={student} onChange={(e) => setChosen(e.target.value)} aria-label="Student" className="min-h-11 min-w-0 max-w-full flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold sm:max-w-xs sm:flex-none">
          {students.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>}
      </div>

      {look === "everyone" && <Everyone schedules={workspace.schedules} students={students} onOpen={openStudent} />}

      {look === "list" && <>
        <p className="mt-4 text-lg font-extrabold text-slate-950">{student} <span className="text-sm font-semibold text-slate-400">{groups.length} classes</span></p>
        <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="schedule-classes">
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
                  <button type="button" onClick={() => { setEditing(k); setDraft({ start: g.start, end: g.end, label: tidyLabel(g.label) }); }} aria-label={`Change ${g.label}`} className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => removeIds(g.items.map((i) => i.id))} aria-label={`Remove ${g.label}`} className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                </span>
              </div>}
            </li>;
          })}
        </ul>
      </>}

      {look === "week" && <>
        <p className="mt-4 text-lg font-extrabold text-slate-950">{student}</p>
        <div className="mt-2 overflow-x-auto"><div className="grid min-w-[760px] grid-cols-5 gap-2" data-testid="schedule-week-grid">
          {SCHEDULE_DAYS.map((d) => <div key={d} className={`rounded-2xl p-2 ${isToday(d) ? "bg-teal-50 ring-1 ring-teal-200" : "bg-slate-50"}`}>
            <p className="px-1 pb-2 text-xs font-extrabold uppercase tracking-[.12em] text-slate-500">{d}</p>
            <div className="space-y-1.5">{mine.filter((s) => s.day === d).sort((a, b) => (a.start || "99").localeCompare(b.start || "99")).map((s) => {
              const { main, rest } = labelParts(s.label);
              return <div key={s.id} className={`rounded-xl p-2 ring-1 ${tint(main)}`}>
                <p className="text-[11px] font-bold tabular-nums opacity-80">{clock12(s.start)}{s.end ? `–${clock12(s.end)}` : ""}</p>
                <p className="text-[13px] font-bold leading-tight">{main}</p>
                {rest && <p className="mt-0.5 text-[11px] leading-tight opacity-70">{rest}</p>}
              </div>;
            })}</div>
          </div>)}
        </div></div>
      </>}
    </div>
  );
}

/** Every student on one day, side by side on one timeline; today shows a line at the time now and where each one is. */
function Everyone({ schedules, students, onOpen }: { schedules: ScheduleEntry[]; students: string[]; onOpen: (name: string) => void }) {
  const [day, setDay] = useState<ScheduleDay>(todayDay);
  const [now, setNow] = useState(() => new Date());
  const [allNow, setAllNow] = useState(false);
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(t); }, []);
  const rows = schedules.filter((s) => s.day === day && !Number.isNaN(mins(s.start)));
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const today = isToday(day);
  const first = rows.length ? Math.min(...rows.map((s) => mins(s.start))) : 8 * 60;
  const last = rows.length ? Math.max(...rows.map((s) => (Number.isNaN(mins(s.end)) ? mins(s.start) + 30 : mins(s.end)))) : 15 * 60;
  const top = Math.floor(first / 60) * 60, bottom = Math.ceil(last / 60) * 60;
  const PX = 1.5; // pixels a minute: a 30-minute class is 45px tall
  const PAD = 12; // room above the first hour for its label
  const height = (bottom - top) * PX + PAD * 2;
  const hours = Array.from({ length: (bottom - top) / 60 + 1 }, (_, i) => top + i * 60);
  // Where each student is right now (today only).
  const rightNow = today && nowMin >= top && nowMin <= bottom ? students.map((n) => {
    const b = rows.find((s) => same(s.student, n) && mins(s.start) <= nowMin && nowMin < (Number.isNaN(mins(s.end)) ? mins(s.start) + 30 : mins(s.end)));
    return { n, b };
  }) : null;
  // Side by side when a student has two blocks at once.
  const lanes = (list: ScheduleEntry[]) => {
    const out: { s: ScheduleEntry; lane: number; of: number }[] = [];
    const sorted = [...list].sort((a, b) => mins(a.start) - mins(b.start));
    for (const s of sorted) {
      const end = (x: ScheduleEntry) => (Number.isNaN(mins(x.end)) ? mins(x.start) + 30 : mins(x.end));
      const busy = out.filter((o) => mins(o.s.start) < end(s) && mins(s.start) < end(o.s)).map((o) => o.lane);
      let lane = 0; while (busy.includes(lane)) lane++;
      out.push({ s, lane, of: 1 });
    }
    for (const o of out) o.of = Math.max(1, ...out.filter((x) => mins(x.s.start) < (Number.isNaN(mins(o.s.end)) ? mins(o.s.start) + 30 : mins(o.s.end)) && mins(o.s.start) < (Number.isNaN(mins(x.s.end)) ? mins(x.s.start) + 30 : mins(x.s.end))).map((x) => x.lane + 1));
    return out;
  };
  return <div className="mt-4" data-testid="schedule-everyone">
    <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Day">
      {SCHEDULE_DAYS.map((d) => <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => setDay(d)} className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold ${d === day ? "bg-slate-950 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{d.slice(0, 3)}{isToday(d) ? " · Today" : ""}</button>)}
    </div>

    {rightNow && <div className="mt-3 rounded-2xl bg-teal-50 p-3 ring-1 ring-teal-200" data-testid="schedule-right-now">
      <p className="text-xs font-extrabold uppercase tracking-[.12em] text-teal-800">Right now · {clock12(hhmm(nowMin))}</p>
      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">{rightNow.map(({ n, b }, i) => { const p = b ? labelParts(b.label) : null; return <button key={n} type="button" onClick={() => onOpen(n)} className={`min-h-10 items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-left text-sm ring-1 ring-teal-100 hover:ring-teal-300 ${i >= 4 && !allNow ? "hidden sm:flex" : "flex"}`}>
        <span className="w-28 shrink-0 truncate font-bold text-slate-900">{short(n)}</span>
        <span className="min-w-0 flex-1 truncate text-slate-600">{p ? <>{p.main}<span className="text-slate-400">{/\bRm\s*\S+/.exec(p.rest)?.[0] ? ` · ${/\bRm\s*\S+/.exec(p.rest)![0]}` : ""}</span></> : <span className="text-slate-400">Nothing scheduled</span>}</span>
        {b?.end && <span className="shrink-0 text-xs tabular-nums text-slate-400">till {clock12(b.end)}</span>}
      </button>; })}</div>
      {rightNow.length > 4 && <button type="button" onClick={() => setAllNow(!allNow)} className="mt-1.5 min-h-9 rounded-lg px-2 text-sm font-semibold text-teal-800 hover:bg-teal-100 sm:hidden">{allNow ? "Show fewer" : `Show all ${rightNow.length}`}</button>}
    </div>}

    {!rows.length ? <p className="mt-3 rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">Nothing on {day}.</p> :
    <div className="mt-3 max-h-[78vh] overflow-auto rounded-2xl border border-slate-200 bg-white" data-testid="schedule-everyone-grid">
      <div className="relative" style={{ minWidth: 64 + students.length * 150 }}>
        {/* Names along the top. Tap one to see their classes. */}
        <div className="sticky top-0 z-20 flex border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="sticky left-0 z-30 w-16 shrink-0 bg-white" />
          {students.map((n) => <button key={n} type="button" onClick={() => onOpen(n)} title={n} className="w-[150px] shrink-0 truncate border-l border-slate-100 px-2 py-2.5 text-left text-[13px] font-bold text-slate-900 hover:bg-slate-50">{short(n)}</button>)}
        </div>
        <div className="relative flex" style={{ height }}>
          <div className="sticky left-0 z-10 w-16 shrink-0 bg-white">
            {hours.map((h) => <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] font-semibold tabular-nums text-slate-400" style={{ top: (h - top) * PX + PAD }}>{clock12(hhmm(h)).replace(":00", "")}</span>)}
          </div>
          {hours.map((h) => <div key={h} className="pointer-events-none absolute left-16 right-0 border-t border-slate-100" style={{ top: (h - top) * PX + PAD }} />)}
          {today && nowMin >= top && nowMin <= bottom && <div className="pointer-events-none absolute left-16 right-0 z-10 border-t-2 border-rose-500" style={{ top: (nowMin - top) * PX + PAD }} data-testid="schedule-now-line"><span className="absolute -left-1.5 -top-[5px] h-2 w-2 rounded-full bg-rose-500" /></div>}
          {students.map((n) => <div key={n} className="relative w-[150px] shrink-0 border-l border-slate-100">
            {lanes(rows.filter((s) => same(s.student, n))).map(({ s, lane, of }) => {
              const start = mins(s.start), end = Number.isNaN(mins(s.end)) ? start + 30 : mins(s.end);
              const { main, rest } = labelParts(s.label);
              const room = /\bRm\s*\S+/.exec(rest)?.[0] ?? "";
              const live = today && start <= nowMin && nowMin < end;
              return <div key={s.id} title={`${tidyLabel(s.label)}\n${range(s.start, s.end)}`}
                className={`absolute overflow-hidden rounded-lg px-1.5 py-1 ring-1 ${tint(main)} ${live ? "ring-2 ring-rose-400" : ""}`}
                style={{ top: (start - top) * PX + PAD + 1, height: Math.max(18, (end - start) * PX - 2), left: `calc(${(lane / of) * 100}% + 3px)`, width: `calc(${100 / of}% - 6px)` }}>
                <p className="truncate text-[12px] font-bold leading-tight">{main}</p>
                {(end - start) * PX > 32 && <p className="truncate text-[10.5px] leading-tight opacity-70">{clock12(s.start)}{room ? ` · ${room}` : ""}</p>}
              </div>;
            })}
          </div>)}
        </div>
      </div>
    </div>}
  </div>;
}
