// Programs, sorted by who they're for, goal, experience and length (Dec 11, 2026; the program library is
// shared/fitPrograms.ts). Filters are chips, the list stays in the page (no pop-ups until you open one).
import { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { PROGRAM_GOALS, type FitData, type Program, type ProgramFor, type ProgramGoal } from "@shared/fit";
import { PROGRAM_LENGTHS, filterPrograms, programTag, type ProgramLength } from "@shared/fitPrograms";
import { ArtTile, programArt } from "./fitArt";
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
  return <div data-testid="fit-programs">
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
        <ArtTile kind={programArt(p)} size={52} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate text-[11px] font-bold uppercase tracking-[.1em]" style={{ color: C.lime }}>
            <span className="truncate">{programTag(p)}</span>{on && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px]" style={{ background: C.lime, color: "var(--fit-on-accent)" }}>Current</span>}</p>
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
