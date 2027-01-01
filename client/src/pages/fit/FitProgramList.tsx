// Programs, sorted by who they're for, goal, experience and length (Dec 11, 2026; the program library is
// shared/fitPrograms.ts). Filters are chips, the list stays in the page (no pop-ups until you open one).
import { useMemo, useState } from "react";
import { ChevronRight, Pause, Play, Repeat, Square } from "lucide-react";
import { PROGRAM_BY_ID, PROGRAM_GOALS, nextProgramDay, pauseProgram, type FitData, type Program, type ProgramFor, type ProgramGoal } from "@shared/fit";
import { PROGRAM_LENGTHS, filterPrograms, programTag, type ProgramLength } from "@shared/fitPrograms";
import { ProgramPhoto } from "./fitArt";
import { DaysSheet, daysLine } from "./FitProgramDays";
import { Btn, C, Card, Chips, Title } from "./fitUi";

type Who = ProgramFor | "Anyone" | "all";
type GoalPick = ProgramGoal | "all";
type LevelPick = Program["level"] | "all";
type LengthPick = ProgramLength | "all";

const WHO: { id: Who; label: string }[] = [{ id: "all", label: "Everyone" }, { id: "Women", label: "Women" }, { id: "Men", label: "Men" }, { id: "Anyone", label: "Anyone" }];
const GOALS: { id: GoalPick; label: string }[] = [{ id: "all", label: "Any goal" }, ...PROGRAM_GOALS.map((g) => ({ id: g, label: g }))];
const LEVELS: { id: LevelPick; label: string }[] = [{ id: "all", label: "Any level" }, { id: "Beginner", label: "Beginner" }, { id: "Intermediate", label: "Intermediate" }, { id: "Advanced", label: "Advanced" }];
const LENGTHS: { id: LengthPick; label: string }[] = [{ id: "all", label: "Any length" }, ...PROGRAM_LENGTHS];

/** How many show before "Show all" (all of them when Programs was opened on its own). */
const FIRST = 6;

export function ProgramBrowser({ programs, data, onOpen, open = false }: { programs: Program[]; data: FitData; onOpen: (p: Program) => void; open?: boolean }) {
  const [who, setWho] = useState<Who>("all");
  const [goal, setGoal] = useState<GoalPick>("all");
  const [level, setLevel] = useState<LevelPick>("all");
  const [length, setLength] = useState<LengthPick>("all");
  const [all, setAll] = useState(open);
  const list = useMemo(() => {
    const out = filterPrograms(programs, { who: who === "all" ? undefined : who, goal: goal === "all" ? undefined : goal, level: level === "all" ? undefined : level, length: length === "all" ? undefined : length });
    // The one you're on first.
    return data.program ? [...out.filter((p) => p.id === data.program!.id), ...out.filter((p) => p.id !== data.program!.id)] : out;
  }, [programs, who, goal, level, length, data.program]);
  const filtered = who !== "all" || goal !== "all" || level !== "all" || length !== "all";
  const shown = all ? list : list.slice(0, FIRST);
  const clear = () => { setWho("all"); setGoal("all"); setLevel("all"); setLength("all"); };
  return <div data-testid="fit-programs" id="fit-program-list" className="scroll-mt-4">
    <Title right={<span className="text-[13px] tabular-nums" style={{ color: C.dim }}>{list.length} of {programs.length}</span>}>Programs</Title>
    <div className="space-y-2" data-testid="fit-program-filters">
      <Chips label="Who it's for" value={who} onChange={setWho} items={WHO} />
      <Chips label="Goal" value={goal} onChange={setGoal} items={GOALS} />
      <Chips label="Experience" value={level} onChange={setLevel} items={LEVELS} />
      <Chips label="Length" value={length} onChange={setLength} items={LENGTHS} />
    </div>
    {list.length ? <div className="mt-3 space-y-2">{shown.map((p) => { const on = data.program?.id === p.id; return <Card key={p.id} onClick={() => onOpen(p)} className="!p-3" testId={`fit-program-${p.id}`}
      style={on ? { boxShadow: "inset 0 0 0 2px var(--fit-accent)" } : undefined}>
      <div className="flex items-center gap-3">
        <ProgramPhoto p={p} size={64} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-[11px] font-bold uppercase tracking-[.1em]" style={{ color: C.lime }}>
            <span className="truncate">{programTag(p)}</span>{on && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px]" style={{ background: data.program?.paused ? C.card2 : C.lime, color: data.program?.paused ? C.dim : "var(--fit-on-accent)" }}>{data.program?.paused ? "Paused" : "Current"}</span>}</p>
          <p className="truncate text-[16px] font-semibold leading-tight">{p.name}</p>
          <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug" style={{ color: C.steel }}>{p.blurb}</p>
          <p className="mt-1 text-[12px] font-semibold" style={{ color: C.dim }}>{p.daysPerWeek}×/week · {p.weeks} weeks · {p.equipment}</p>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
      </div>
    </Card>; })}</div>
      : <Card className="mt-3 !p-4 text-center"><p className="text-[14px]" style={{ color: C.dim }}>No programs match all of those.</p>
        <Btn kind="soft" className="mt-3 w-full" onClick={clear} testId="fit-programs-clear">Clear filters</Btn></Card>}
    {!all && list.length > FIRST && <Btn kind="soft" className="mt-3 w-full" onClick={() => setAll(true)} testId="fit-programs-all">Show all {list.length} programs</Btn>}
    {filtered && list.length > 0 && <button type="button" onClick={clear} className="mt-2 h-10 w-full text-[14px] font-semibold" style={{ color: C.lime }}>Clear filters</button>}
  </div>;
}

type Update = (f: (d: FitData) => FitData) => void;

/** The program you're on, at the top of Workout programs: how far along, and Pause (or Resume), Switch and End
 *  (the owner, Jan 1, 2027: "have the ability for a user to end pause or switch a program"). */
export function ProgramNow({ data, update, onOpen, onStartDay }: { data: FitData; update: Update; onOpen: (p: Program) => void; onStartDay: () => void }) {
  const p = data.program ? PROGRAM_BY_ID.get(data.program.id) : undefined;
  if (!p || !data.program) return null;
  const paused = !!data.program.paused;
  const next = nextProgramDay(p, data.program.done);
  const total = p.weeks * p.days.length, done = Math.min(total, data.program.done.length);
  const [pickDays, setPickDays] = useState(false);
  const btn = "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[12px] text-[15px] font-semibold";
  return <div data-testid="fit-program-now">
    <Title>Your program</Title>
    <Card className="!p-3">
      <button type="button" onClick={() => onOpen(p)} className="flex w-full items-center gap-3 text-left">
        <ProgramPhoto p={p} size={64} />
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold" style={{ color: paused ? C.dim : C.lime }}>{paused ? `Paused ${new Date(data.program.paused!).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : `Week ${next.week} of ${p.weeks} · next: ${next.day.name}`}</span>
          <span className="block truncate text-[17px] font-semibold">{p.name}</span>
          <span className="block text-[13px]" style={{ color: C.dim }}>{done} of {total} workouts done</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: C.dim }} />
      </button>
      <button type="button" onClick={() => setPickDays(true)} className="mt-2 flex w-full items-center justify-between px-1 py-1 text-left text-[13.5px]" data-testid="fit-program-now-days"><span style={{ color: C.dim }}>Training days: <b style={{ color: C.text }}>{daysLine(data.program.days)}</b></span><span className="font-semibold" style={{ color: C.lime }}>Change</span></button>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: C.card2 }}><div className="h-full rounded-full" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: paused ? C.dim : C.lime }} /></div>
      {!paused && <Btn className="mt-3 w-full" onClick={onStartDay} testId="fit-program-now-start"><Play className="h-5 w-5" />Start {next.day.name}</Btn>}
      <div className="mt-2 flex gap-2">
        <button type="button" className={btn} style={{ background: C.card2 }} onClick={() => update((d) => pauseProgram(d, !paused))} data-testid="fit-program-now-pause">{paused ? <><Play className="h-4 w-4" />Resume</> : <><Pause className="h-4 w-4" />Pause</>}</button>
        <button type="button" className={btn} style={{ background: C.card2 }} onClick={() => document.getElementById("fit-program-list")?.scrollIntoView({ behavior: "smooth", block: "start" })} data-testid="fit-program-now-switch"><Repeat className="h-4 w-4" />Switch</button>
        <button type="button" className={btn} style={{ background: C.card2, color: C.red }} onClick={() => { if (window.confirm(`End ${p.name}? Your workouts stay in your history.`)) update((d) => ({ ...d, program: undefined })); }} data-testid="fit-program-now-end"><Square className="h-4 w-4" />End</button>
      </div>
      {pickDays && <DaysSheet title="Training days" per={p.daysPerWeek} start={data.program.days} saveLabel="Save" onClose={() => setPickDays(false)} onSave={(days) => { update((d) => (d.program ? { ...d, program: { ...d.program, days, moves: undefined } } : d)); setPickDays(false); }} />}
      {paused && <p className="mt-2 px-1 text-[12.5px]" style={{ color: C.dim }}>While it's paused, no program workouts are due. Resume picks up where you left off.</p>}
    </Card>
  </div>;
}
