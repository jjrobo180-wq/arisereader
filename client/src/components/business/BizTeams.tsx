// The Business Hub's Teams (Dec 12, 2026): groups of people (Crew A, Sales, Front desk), each with leads. Teams are who
// work gets shared with. Making and running teams needs the "Make and run teams" permission; everyone else sees them.
import { useState } from "react";
import { Plus, Trash2, UsersRound } from "lucide-react";
import { can, type BizActor } from "@shared/business/roles";
import { BIZ_COLORS, type BizTeamView } from "@shared/business/types";
import { Avatar, Btn, Group, RoleBadge, Row, Sheet, TextField, Toggle, useBiz } from "./ui";

export default function BizTeams() {
  const { ws, userId } = useBiz();
  const me: BizActor = { userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms, status: "active" };
  const runs = can(me, "teams.manage");
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const team = open ? ws.teams.find((t) => t.id === open) ?? null : null;
  const name = (id: number) => ws.people.find((p) => p.userId === id)?.name || "Member";
  return <div className="biz-page">
    <div className="mb-4 flex items-center justify-between gap-3 px-1">
      <h1 className="text-[28px] font-bold tracking-[-.02em]">Teams</h1>
      {runs && <Btn onClick={() => setMaking(true)} testId="biz-team-new" className="h-10 px-4 text-[15px]"><Plus className="h-[18px] w-[18px]" />New team</Btn>}
    </div>
    {ws.teams.length ? <Group>
      {ws.teams.map((t) => { const leads = t.members.filter((m) => m.lead).map((m) => name(m.userId));
        return <Row key={t.id} onClick={() => setOpen(t.id)} testId={`biz-team-${t.id}`}
          icon={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white" style={{ background: t.color }}><UsersRound className="h-[18px] w-[18px]" /></span>}
          title={t.name} detail={`${t.members.length} ${t.members.length === 1 ? "person" : "people"}${leads.length ? ` · Led by ${leads.join(", ")}` : ""}`} />; })}
    </Group> : <div className="rounded-[18px] bg-white px-6 py-10 text-center ring-1 ring-black/[.04]">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#eef1fb] text-[#2f5bea]"><UsersRound className="h-7 w-7" /></span>
      <p className="mt-3 text-[17px] font-semibold">No teams yet</p>
      <p className="mx-auto mt-1 max-w-[20rem] text-[14px] leading-snug text-[#7a8094]">{runs ? "Group people the way you work: a crew, a shift, a department or a location." : "Teams your company makes show up here."}</p>
      {runs && <Btn className="mt-4" onClick={() => setMaking(true)}><Plus className="h-[18px] w-[18px]" />Make a team</Btn>}
    </div>}
    {making && <NewTeam onClose={() => setMaking(false)} />}
    {team && <TeamSheet t={team} runs={runs} onClose={() => setOpen(null)} />}
  </div>;
}

export function NewTeam({ onClose }: { onClose: () => void }) {
  const { ws, api, run } = useBiz();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); const r = await run(() => api.newTeam(ws.id, name), `${name.trim()} is ready`); setBusy(false); if (r) onClose(); };
  return <Sheet title="New team" onClose={onClose} testId="biz-team-make"
    footer={<Btn className="w-full" busy={busy} disabled={!name.trim()} onClick={() => void make()} testId="biz-team-make-go">Make team</Btn>}>
    <Group note="Then add people to it, and pick its leads.">
      <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Crew A, Sales" autoFocus maxLength={40} testId="biz-team-name" />
    </Group>
    <div className="mt-4 flex flex-wrap gap-2 px-1">{["Crew A", "Front desk", "Sales", "Office", "Night shift"].map((s) => <button key={s} type="button" data-haptic="selection" onClick={() => setName(s)} className="h-8 rounded-full bg-white px-3 text-[13.5px] font-medium text-[#30364a] ring-1 ring-black/[.06]">{s}</button>)}</div>
  </Sheet>;
}

function TeamSheet({ t, runs, onClose }: { t: BizTeamView; runs: boolean; onClose: () => void }) {
  const { ws, api, run } = useBiz();
  const [name, setName] = useState(t.name);
  const [adding, setAdding] = useState(false);
  const inTeam = new Set(t.members.map((m) => m.userId));
  const people = (ids: number[]) => ids.map((id) => ws.people.find((p) => p.userId === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const outside = ws.people.filter((p) => !inTeam.has(p.userId) && p.role !== "guest");
  return <Sheet title={t.name} onClose={onClose} testId="biz-team">
    {runs && <Group title="Team">
      <TextField label="Name" value={name} onChange={setName} maxLength={40} testId="biz-team-rename" />
      {name.trim() && name.trim() !== t.name && <div className="px-4 py-2"><Btn className="h-10 w-full text-[15px]" onClick={() => void run(() => api.setTeam(ws.id, t.id, { name }), "Team renamed")}>Save name</Btn></div>}
      <div className="flex flex-wrap gap-2.5 px-4 py-3" role="radiogroup" aria-label="Team color">{BIZ_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={t.color === c} aria-label={c} data-haptic="selection"
        onClick={() => void run(() => api.setTeam(ws.id, t.id, { color: c }))} className={`h-8 w-8 rounded-full transition ${t.color === c ? "ring-2 ring-[#0f1222] ring-offset-2" : ""}`} style={{ background: c }} />)}</div>
    </Group>}
    <Group title={`People · ${t.members.length}`} action={runs && outside.length > 0 ? <button type="button" data-haptic="light" onClick={() => setAdding(true)} className="text-[14px] font-semibold text-[#2f5bea]" data-testid="biz-team-add">Add people</button> : undefined}
      note={runs ? "Leads run the team's day to day." : undefined}>
      {people(t.members.map((m) => m.userId)).map((p) => { const lead = !!t.members.find((m) => m.userId === p.userId)?.lead;
        return <Row key={p.userId} icon={<Avatar id={p.userId} name={p.name} />} title={p.name} detail={lead ? "Team lead" : p.title || undefined}
          right={runs ? <div className="flex items-center gap-2">
            <Toggle label={`${p.name} leads the team`} on={lead} onChange={(on) => void run(() => api.teamMember(ws.id, t.id, { userId: p.userId, on: true, lead: on }))} />
            <button type="button" aria-label={`Take ${p.name} off the team`} data-haptic="light" onClick={() => void run(() => api.teamMember(ws.id, t.id, { userId: p.userId, on: false }), `${p.name} is off ${t.name}`)} className="grid h-8 w-8 place-items-center rounded-full text-[#9aa0b1] active:bg-black/5"><Trash2 className="h-4 w-4" /></button>
          </div> : lead ? <span className="text-[13px] font-semibold text-[#2f5bea]">Lead</span> : undefined} />; })}
      {!t.members.length && <p className="px-4 py-5 text-center text-[14px] text-[#7a8094]">Nobody's on this team yet.</p>}
    </Group>
    {runs && <Group><Row danger arrow={false} title="Delete team" testId="biz-team-delete" onClick={() => { if (window.confirm(`Delete ${t.name}? People stay in the workspace.`)) void run(() => api.deleteTeam(ws.id, t.id), "Team deleted").then((r) => { if (r) onClose(); }); }} /></Group>}
    {adding && <Sheet title={`Add to ${t.name}`} onClose={() => setAdding(false)}>
      <Group>{outside.map((p) => <Row key={p.userId} icon={<Avatar id={p.userId} name={p.name} />} title={p.name} detail={p.title || undefined}
        right={<div className="flex items-center gap-2"><RoleBadge role={p.role} /><button type="button" data-haptic="medium" onClick={() => void run(() => api.teamMember(ws.id, t.id, { userId: p.userId, on: true }), `${p.name} added`)} className="h-8 rounded-full bg-[#2f5bea] px-3 text-[13.5px] font-semibold text-white" data-testid={`biz-team-add-${p.userId}`}>Add</button></div>} />)}
        {!outside.length && <p className="px-4 py-5 text-center text-[14px] text-[#7a8094]">Everyone's on this team.</p>}
      </Group>
    </Sheet>}
  </Sheet>;
}
