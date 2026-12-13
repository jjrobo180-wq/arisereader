// The Business Hub's Home (Dec 12, 2026): the company at a glance, the first steps for whoever sets it up (invite the
// team, make teams, give roles), and what your own role lets you do.
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, BookOpen, Check, ChevronRight, LayoutGrid, Plus, Shield, UserPlus, UsersRound, X } from "lucide-react";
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
  // Home's parts, which can be moved, taken off and put back (the owner, Dec 12, 2026: a small Edit button at the top of
  // Home "to make it easier for users to move and add and delete things", in every hub). Kept with the account
  // (an "arise-choice:" setting follows the account: lib/accountPrefs.ts), one arrangement per company.
  const parts: Record<BizPart, ReactNode> = {
    company: <>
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
    </>,
    setup: <>
    {steps.length > 0 && left > 0 && <Group title={`Get set up · ${steps.length - left} of ${steps.length}`}>
      {steps.map((s) => <Row key={s.id} onClick={s.done ? undefined : s.run} testId={`biz-step-${s.id}`}
        icon={<span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.done ? "bg-[#34c759] text-white" : "bg-[#eef1fb] text-[#2f5bea]"}`}>{s.done ? <Check className="h-5 w-5" strokeWidth={3} /> : <s.icon className="h-[18px] w-[18px]" />}</span>}
        title={<span className={s.done ? "text-[#9aa0b1] line-through" : ""}>{s.title}</span>} detail={s.done ? "Done" : s.detail} />)}
    </Group>}
    </>,
    shared: <>
    {ws.me.role === "guest" && <Group><Row icon={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e7f6f3] text-[#0f766e]"><BookOpen className="h-[18px] w-[18px]" /></span>} title="Shared with you" detail="The pages and docs you can open" onClick={() => go("docs")} testId="biz-home-shared" /></Group>}
    </>,
    role: <>
    <Group title="Your role" note={ws.me.role === "guest" ? "Guests are free. People in the company share projects and files with you." : undefined}>
      <Row title={ROLE_LABEL[ws.me.role]} detail={ROLE_BLURB[ws.me.role]} />
      {[...mine].map((p) => <Row key={p} icon={<Check className="h-4 w-4 shrink-0 text-[#34c759]" strokeWidth={3} />} title={<span className="text-[15px]">{PERM_LABEL[p]}</span>} />)}
    </Group>
    </>,
    everyone: <>
    {ws.me.role !== "guest" && <button type="button" data-haptic="light" onClick={() => go("people")} className="mt-6 flex w-full items-center justify-between rounded-[14px] bg-white px-4 py-3.5 text-left ring-1 ring-black/[.04] active:bg-black/[.03]">
      <span className="flex -space-x-2">{ws.people.slice(0, 6).map((p) => <span key={p.userId} className="rounded-full ring-2 ring-white"><Avatar id={p.userId} name={p.name} size={30} /></span>)}</span>
      <span className="flex items-center gap-1 text-[15px] font-semibold text-[#2f5bea]">Everyone<ChevronRight className="h-4 w-4" /></span>
    </button>}
    </>,
  };
  const [layout, setLayout] = useState<BizLayout>(() => readLayout(ws.id));
  const [editing, setEditing] = useState(false);
  const save = (next: BizLayout) => { setLayout(next); writeLayout(ws.id, next); };
  const order = arrangedParts(layout);
  const shown = order.filter((id) => !layout.hidden.includes(id));
  const hidden = order.filter((id) => layout.hidden.includes(id));
  const move = (id: BizPart, by: -1 | 1) => save(moveBizPart(layout, id, by));
  return <div className="biz-page">
    <div className="mb-2 flex justify-end">
      {editing
        ? <button type="button" data-haptic="light" onClick={() => setEditing(false)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#2f5bea] px-3.5 text-[13px] font-semibold text-white active:scale-95" data-testid="biz-home-edit-done"><Check className="h-3.5 w-3.5" strokeWidth={3} /> Done</button>
        : <button type="button" data-haptic="light" onClick={() => setEditing(true)} aria-label="Edit Home: move, add or remove things" title="Move, add or remove things on Home" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[13px] font-semibold text-[#3c4253] ring-1 ring-black/[.06] active:scale-95" data-testid="biz-home-edit"><LayoutGrid className="h-3.5 w-3.5" /> Edit</button>}
    </div>
    {editing && <p className="mb-3 px-1 text-[13px] text-[#7a8094]">Move parts up or down, take them off with ×, and add them back below.</p>}
    {shown.map((id, i) => editing
      ? <div key={id} className="relative mt-4 rounded-[22px] p-1.5 ring-2 ring-dashed ring-[#2f5bea]/35 first:mt-0" data-testid={`biz-home-part-${id}`}>
        <div className="mb-1.5 flex items-center justify-between gap-2 px-2 pt-1">
          <span className="text-[12.5px] font-semibold uppercase tracking-[.04em] text-[#2f5bea]">{BIZ_PART_LABEL[id]}</span>
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => move(id, -1)} disabled={i === 0} aria-label={`Move ${BIZ_PART_LABEL[id]} up`} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#3c4253] ring-1 ring-black/[.06] disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
            <button type="button" onClick={() => move(id, 1)} disabled={i === shown.length - 1} aria-label={`Move ${BIZ_PART_LABEL[id]} down`} className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#3c4253] ring-1 ring-black/[.06] disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
            <button type="button" onClick={() => save({ ...layout, hidden: [...layout.hidden, id] })} aria-label={`Remove ${BIZ_PART_LABEL[id]} from Home`} className="grid h-8 w-8 place-items-center rounded-full bg-[#ff3b30] text-white" data-testid={`biz-home-remove-${id}`}><X className="h-4 w-4" strokeWidth={3} /></button>
          </span>
        </div>
        <div className="pointer-events-none select-none">{parts[id] ?? <p className="rounded-[14px] bg-white px-4 py-3 text-[14px] text-[#7a8094]">Nothing here right now</p>}</div>
      </div>
      : <div key={id} className="mt-6 first:mt-0 empty:hidden">{parts[id]}</div>)}
    {editing && hidden.length > 0 && <Group title="Add to Home">
      {hidden.map((id) => <Row key={id} onClick={() => save({ ...layout, hidden: layout.hidden.filter((x) => x !== id) })} testId={`biz-home-add-${id}`}
        icon={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#eef1fb] text-[#2f5bea]"><Plus className="h-[18px] w-[18px]" /></span>} title={BIZ_PART_LABEL[id]} detail="Put it back on Home" />)}
    </Group>}
    {editing && !hidden.length && <p className="mt-5 px-1 text-[13px] text-[#9aa0b1]">Everything is on Home. Parts you take off show up here to add back.</p>}
    {inviting && <InviteSheet onClose={() => setInviting(false)} />}
    {teaming && <NewTeam onClose={() => setTeaming(false)} />}
  </div>;
}

type BizPart = "company" | "setup" | "shared" | "role" | "everyone";
type BizLayout = { order: BizPart[]; hidden: BizPart[] };
const BIZ_PARTS: BizPart[] = ["company", "setup", "shared", "role", "everyone"];
const BIZ_PART_LABEL: Record<BizPart, string> = { company: "Company", setup: "Get set up", shared: "Shared with you", role: "Your role", everyone: "Everyone" };
const layoutKey = (wsId: string) => `arise-choice:biz-home:${wsId}`;
const isPart = (x: unknown): x is BizPart => typeof x === "string" && (BIZ_PARTS as string[]).includes(x);
/** The saved arrangement, cleaned: known parts only, no repeats; parts added to Home later go at the end. */
export function cleanBizLayout(raw: unknown): BizLayout {
  const r = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const order = Array.isArray(r.order) ? Array.from(new Set(r.order.filter(isPart))) : [];
  const hidden = Array.isArray(r.hidden) ? Array.from(new Set(r.hidden.filter(isPart))) : [];
  return { order: [...order, ...BIZ_PARTS.filter((p) => !order.includes(p))], hidden };
}
const arrangedParts = (l: BizLayout) => cleanBizLayout(l).order;
/** Moves a part one place among the parts on Home (the hidden ones keep their places). */
export function moveBizPart(l: BizLayout, id: BizPart, by: -1 | 1): BizLayout {
  const order = arrangedParts(l), on = order.filter((p) => !l.hidden.includes(p));
  const i = on.indexOf(id), j = i + by;
  if (i < 0 || j < 0 || j >= on.length) return l;
  const other = on[j];
  return { ...l, order: order.map((p) => (p === id ? other : p === other ? id : p)) };
}
function readLayout(wsId: string): BizLayout { try { return cleanBizLayout(JSON.parse(localStorage.getItem(layoutKey(wsId)) || "{}")); } catch { return cleanBizLayout(null); } }
function writeLayout(wsId: string, l: BizLayout) { try { localStorage.setItem(layoutKey(wsId), JSON.stringify(l)); } catch { /* kept for this visit */ } }
