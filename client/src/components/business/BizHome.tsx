// The Business Hub's Home (Dec 12, 2026): the company at a glance, the first steps for whoever sets it up (invite the
// team, make teams, give roles), and what your own role lets you do.
import { useState } from "react";
import { BookOpen, Check, ChevronRight, Shield, UserPlus, UsersRound } from "lucide-react";
import { PERM_LABEL, ROLE_BLURB, ROLE_LABEL, can, permsOf, rolesYouCanGive, type BizActor } from "@shared/business/roles";
import { Avatar, Group, Row, WorkspaceMark, useBiz } from "./ui";
import { InviteSheet } from "./BizPeople";
import { NewTeam } from "./BizTeams";

export default function BizHome({ welcome }: { welcome: boolean }) {
  const { ws, userId, go } = useBiz();
  const actor: BizActor = { userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms, status: "active" };
  const [inviting, setInviting] = useState(false);
  const [teaming, setTeaming] = useState(false);
  const mine = permsOf(actor);
  const invites = rolesYouCanGive(actor).some((r) => r !== "guest");
  const teams = can(actor, "teams.manage");
  const roles = can(actor, "members.manage");
  const steps = [
    invites && { id: "invite", done: ws.people.length > 1 || ws.invites.length > 0, title: "Invite your team", detail: "By email or with a link", icon: UserPlus, run: () => setInviting(true) },
    teams && { id: "team", done: ws.teams.length > 0, title: "Make a team", detail: "A crew, a shift, a department", icon: UsersRound, run: () => setTeaming(true) },
    roles && { id: "roles", done: ws.people.some((p) => p.role === "admin" || p.role === "manager" || p.perms.add.length + p.perms.remove.length > 0), title: "Give people roles", detail: "Admins, managers, members and guests", icon: Shield, run: () => go("people") },
  ].filter(Boolean) as { id: string; done: boolean; title: string; detail: string; icon: typeof UserPlus; run: () => void }[];
  const left = steps.filter((s) => !s.done).length;
  const first = (ws.people.find((p) => p.userId === userId)?.name || "").split(" ")[0];
  return <div className="biz-page">
    <div className="overflow-hidden rounded-[20px] bg-white p-5 ring-1 ring-black/[.04]" data-testid="biz-home-card">
      <div className="flex items-center gap-3.5">
        <WorkspaceMark name={ws.name} color={ws.color} size={52} />
        <div className="min-w-0">
          <p className="text-[13px] font-semibold uppercase tracking-[.05em] text-[#7a8094]">{welcome ? `Welcome${first ? `, ${first}` : ""}` : "Arise Business Hub"}</p>
          <h1 className="truncate text-[24px] font-bold leading-tight tracking-[-.02em]">{ws.name}</h1>
        </div>
      </div>
      {ws.me.role !== "guest" && <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[["People", ws.people.length, "people"], ["Teams", ws.teams.length, "teams"], ["Invited", ws.invites.length, "people"]].map(([label, n, tab]) => <button key={label as string} type="button" data-haptic="light" onClick={() => go(tab as "people" | "teams")}
          className="rounded-[14px] bg-[#f4f5f9] px-2 py-3 transition active:scale-[.98]"><span className="block text-[22px] font-bold leading-none">{n as number}</span><span className="mt-1 block text-[12.5px] text-[#7a8094]">{label as string}</span></button>)}
      </div>}
    </div>
    {steps.length > 0 && left > 0 && <Group title={`Get set up · ${steps.length - left} of ${steps.length}`}>
      {steps.map((s) => <Row key={s.id} onClick={s.done ? undefined : s.run} testId={`biz-step-${s.id}`}
        icon={<span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.done ? "bg-[#34c759] text-white" : "bg-[#eef1fb] text-[#2f5bea]"}`}>{s.done ? <Check className="h-5 w-5" strokeWidth={3} /> : <s.icon className="h-[18px] w-[18px]" />}</span>}
        title={<span className={s.done ? "text-[#9aa0b1] line-through" : ""}>{s.title}</span>} detail={s.done ? "Done" : s.detail} />)}
    </Group>}
    {ws.me.role === "guest" && <Group><Row icon={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e7f6f3] text-[#0f766e]"><BookOpen className="h-[18px] w-[18px]" /></span>} title="Shared with you" detail="The pages and docs you can open" onClick={() => go("docs")} testId="biz-home-shared" /></Group>}
    <Group title="Your role" note={ws.me.role === "guest" ? "Guests are free. People in the company share projects and files with you." : undefined}>
      <Row title={ROLE_LABEL[ws.me.role]} detail={ROLE_BLURB[ws.me.role]} />
      {[...mine].map((p) => <Row key={p} icon={<Check className="h-4 w-4 shrink-0 text-[#34c759]" strokeWidth={3} />} title={<span className="text-[15px]">{PERM_LABEL[p]}</span>} />)}
    </Group>
    {ws.me.role !== "guest" && <button type="button" data-haptic="light" onClick={() => go("people")} className="mt-6 flex w-full items-center justify-between rounded-[14px] bg-white px-4 py-3.5 text-left ring-1 ring-black/[.04] active:bg-black/[.03]">
      <span className="flex -space-x-2">{ws.people.slice(0, 6).map((p) => <span key={p.userId} className="rounded-full ring-2 ring-white"><Avatar id={p.userId} name={p.name} size={30} /></span>)}</span>
      <span className="flex items-center gap-1 text-[15px] font-semibold text-[#2f5bea]">Everyone<ChevronRight className="h-4 w-4" /></span>
    </button>}
    {inviting && <InviteSheet onClose={() => setInviting(false)} />}
    {teaming && <NewTeam onClose={() => setTeaming(false)} />}
  </div>;
}
