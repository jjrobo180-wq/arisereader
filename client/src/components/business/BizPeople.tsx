// The Business Hub's People (Dec 12, 2026): everyone in the company with their role and title, open invites, inviting by
// email or link, and each person's page (role, their own permissions, title, teams, remove, hand the company on).
// What each button does is checked again on the server (server/business/workspaces.ts); these only hide what you can't do.
import { useMemo, useState, type ReactNode } from "react";
import BizTeams from "./BizTeams";
import { Link2, Mail, Search, UserPlus } from "lucide-react";
import {
  BIZ_PERMS, PERM_LABEL, ROLE_BLURB, ROLE_LABEL, can, canEditPerms, canRemove, canSetRole, canTransfer, permsOf, rolePerms, rolesYouCanGive,
  type BizActor, type BizPerm, type BizPermEdits, type BizRole,
} from "@shared/business/roles";
import type { BizInviteView, BizPerson } from "@shared/business/types";
import { Avatar, Btn, Choice, Group, RoleBadge, Row, Sheet, TextField, Toggle, shareOrCopy, useBiz } from "./ui";

const actorOf = (p: { userId: number; role: BizRole; perms?: BizPermEdits }): BizActor => ({ userId: p.userId, role: p.role, perms: p.perms, status: "active" });
const daysLeft = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));

export default function BizPeople({ start = "people" }: { start?: "people" | "teams" }) {
  const { ws, userId, go } = useBiz();
  // Teams sit beside People (one tab on the phone's bar). A guest has no teams to see.
  const segs = ws.me.role !== "guest" && <div role="tablist" className="mb-4 grid grid-cols-2 gap-1 rounded-[11px] bg-[#e4e6ec] p-1">{([["people", "People"], ["teams", "Teams"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={start === id} data-haptic="selection" onClick={() => go(id)}
    className={`h-9 rounded-[8px] text-[14.5px] font-semibold transition ${start === id ? "bg-white text-[#0f1222] shadow-[0_1px_3px_rgba(15,18,34,.14)]" : "text-[#626a80]"}`} data-testid={`biz-seg-${id}`}>{label}</button>)}</div>;
  if (start === "teams" && ws.me.role !== "guest") return <>{segs}<BizTeams /></>;
  return <PeopleList segs={segs} />;
}

function PeopleList({ segs }: { segs: ReactNode }) {
  const { ws, userId } = useBiz();
  const meActor = actorOf({ userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms });
  const [q, setQ] = useState("");
  const [inviting, setInviting] = useState(false);
  const [person, setPerson] = useState<number | null>(null);
  const [invite, setInvite] = useState<BizInviteView | null>(null);
  const canAsk = rolesYouCanGive(meActor).length > 0;
  const shown = useMemo(() => { const s = q.trim().toLowerCase(); return s ? ws.people.filter((p) => `${p.name} ${p.title} ${p.email ?? ""} ${ROLE_LABEL[p.role]}`.toLowerCase().includes(s)) : ws.people; }, [ws.people, q]);
  const open = person !== null ? ws.people.find((p) => p.userId === person) ?? null : null;
  return <div className="biz-page">
    {segs}
    <div className="mb-4 flex items-center justify-between gap-3 px-1">
      <h1 className="text-[28px] font-bold tracking-[-.02em]">People</h1>
      {canAsk && <Btn onClick={() => setInviting(true)} testId="biz-invite-open" className="h-10 px-4 text-[15px]"><UserPlus className="h-[18px] w-[18px]" />Invite</Btn>}
    </div>
    {ws.people.length > 8 && <label className="mb-4 flex h-10 items-center gap-2 rounded-[11px] bg-[#e7e9ef] px-3 text-[#7a8094]"><Search className="h-4 w-4" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" aria-label="Search people" className="h-10 min-w-0 flex-1 bg-transparent text-[16px] text-[#0f1222] outline-none placeholder:text-[#8d92a3]" /></label>}
    {ws.invites.length > 0 && <Group title={`Invited · ${ws.invites.length}`} note="An emailed invite works once. A link works for anyone who has it until it runs out.">
      {ws.invites.map((i) => <Row key={i.code} onClick={() => setInvite(i)} testId={`biz-invite-${i.code}`}
        icon={<span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#eef1fb] text-[#2f5bea]">{i.link ? <Link2 className="h-[18px] w-[18px]" /> : <Mail className="h-[18px] w-[18px]" />}</span>}
        title={i.email || "Invite link"} detail={`${ROLE_LABEL[i.role]} · ${i.link ? `${i.uses} joined · ` : ""}${daysLeft(i.expiresAt)} days left`} />)}
    </Group>}
    <Group title={`${ws.me.role === "guest" ? "In this workspace" : "Everyone"} · ${ws.people.length}`}>
      {shown.map((p) => <Row key={p.userId} onClick={() => setPerson(p.userId)} testId={`biz-person-${p.userId}`}
        icon={<Avatar id={p.userId} name={p.name} />} title={<>{p.name}{p.userId === userId && <span className="text-[#7a8094]"> (you)</span>}</>}
        detail={p.title || (p.teams.length ? p.teams.map((t) => ws.teams.find((x) => x.id === t)?.name).filter(Boolean).join(", ") : p.email || undefined)}
        right={<RoleBadge role={p.role} />} />)}
      {!shown.length && <p className="px-4 py-6 text-center text-[14px] text-[#7a8094]">Nobody matches “{q}”.</p>}
    </Group>
    {ws.people.length === 1 && canAsk && <p className="mt-4 px-4 text-center text-[14px] leading-snug text-[#7a8094]">It's just you so far. Invite your team, by email or with a link.</p>}
    {inviting && <InviteSheet onClose={() => setInviting(false)} />}
    {open && <PersonSheet p={open} onClose={() => setPerson(null)} />}
    {invite && <InviteDetail i={invite} onClose={() => setInvite(null)} />}
  </div>;
}

/** Inviting: by email (one or several addresses) or a link, with a role and, for people who aren't guests, teams. */
export function InviteSheet({ onClose, startRole }: { onClose: () => void; startRole?: BizRole }) {
  const { ws, api, run, userId, toast } = useBiz();
  const roles = rolesYouCanGive(actorOf({ userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms }));
  const [how, setHow] = useState<"email" | "link">("email");
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState<BizRole>(startRole && roles.includes(startRole) ? startRole : roles.includes("member") ? "member" : roles[0]);
  const [teams, setTeams] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ link: string; sent: string[]; notSent: string[] } | null>(null);
  const list: string[] = Array.from(new Set<string>(emails.split(/[\s,;]+/).map((e: string) => e.trim().toLowerCase()).filter((e: string) => e.length > 0)));
  const go = async () => {
    setBusy(true);
    try {
      if (how === "link") {
        const r = await run(() => api.invite(ws.id, { link: true, role, teamIds: role === "guest" ? [] : teams }));
        if (r) setMade({ link: r.link, sent: [], notSent: [] });
      } else {
        const sent: string[] = [], notSent: string[] = []; let link = "";
        for (const email of list.slice(0, 20)) {
          const r = await run(() => api.invite(ws.id, { email, role, teamIds: role === "guest" ? [] : teams }));
          if (!r) continue;
          (r.emailed ? sent : notSent).push(email); link = r.link;
        }
        if (sent.length || notSent.length) setMade({ link, sent, notSent });
        if (sent.length) toast(sent.length === 1 ? `Invite sent to ${sent[0]}` : `${sent.length} invites sent`);
      }
    } finally { setBusy(false); }
  };
  if (made) return <Sheet title={how === "link" ? "Invite link" : "Invites"} onClose={onClose} testId="biz-invite-done"
    footer={<div className="grid grid-cols-2 gap-2"><Btn kind="plain" onClick={() => { setMade(null); setEmails(""); }}>Invite more</Btn><Btn onClick={onClose}>Done</Btn></div>}>
    <div className="pt-2 text-center">
      <p className="text-[17px] font-semibold">{how === "link" ? `Anyone with this link joins as ${ROLE_LABEL[role].toLowerCase()}` : made.sent.length ? `Sent to ${made.sent.join(", ")}` : "Invite made"}</p>
      <p className="mx-auto mt-1 max-w-[22rem] text-[14px] leading-snug text-[#7a8094]">{how === "link" ? "It works for 7 days, for up to 100 people. You can cancel it any time in People." : made.notSent.length ? `We couldn't email ${made.notSent.join(", ")}. Send them this link instead (it works once, for 14 days).` : "Each invite works once, for 14 days."}</p>
    </div>
    {(how === "link" || made.notSent.length > 0) && <LinkBox link={made.link} />}
  </Sheet>;
  return <Sheet title="Invite people" onClose={onClose} testId="biz-invite"
    footer={<Btn onClick={() => void go()} busy={busy} disabled={how === "email" && !list.length} className="w-full" testId="biz-invite-send">{how === "link" ? "Make invite link" : list.length > 1 ? `Send ${list.length} invites` : "Send invite"}</Btn>}>
    <div role="radiogroup" aria-label="How to invite" className="mb-4 mt-1 grid grid-cols-2 gap-1 rounded-[11px] bg-[#e4e6ec] p-1">
      {([["email", "By email"], ["link", "With a link"]] as const).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={how === id} data-haptic="selection" onClick={() => setHow(id)}
        className={`h-9 rounded-[8px] text-[14.5px] font-semibold transition ${how === id ? "bg-white text-[#0f1222] shadow-[0_1px_3px_rgba(15,18,34,.14)]" : "text-[#626a80]"}`}>{label}</button>)}
    </div>
    {how === "email" && <Group note="Several addresses? Separate them with commas.">
      <TextField label="Email" type="email" value={emails} onChange={setEmails} placeholder="name@company.com" autoFocus maxLength={2000} testId="biz-invite-email" />
    </Group>}
    <Group title="Role"><Choice value={role} onPick={setRole} options={roles.map((r) => ({ id: r, label: ROLE_LABEL[r], detail: ROLE_BLURB[r] }))} /></Group>
    {role !== "guest" && ws.teams.length > 0 && <Group title="Teams" note="They'll be added to these teams when they join.">
      {ws.teams.map((t) => <Row key={t.id} icon={<span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color }} />} title={t.name}
        right={<Toggle label={`Add to ${t.name}`} on={teams.includes(t.id)} onChange={(on) => setTeams((x) => (on ? [...x, t.id] : x.filter((y) => y !== t.id)))} />} />)}
    </Group>}
  </Sheet>;
}

function LinkBox({ link }: { link: string }) {
  const { toast } = useBiz();
  return <div className="mt-4 rounded-[14px] bg-white p-3 ring-1 ring-black/[.05]">
    <p className="break-all rounded-[10px] bg-[#f4f5f9] px-3 py-2.5 font-mono text-[13px] text-[#30364a]" data-testid="biz-invite-link">{link}</p>
    <Btn kind="plain" className="mt-2 w-full" onClick={() => void shareOrCopy(link, "Join us on Arise").then((r) => { if (r === "copied") toast("Link copied"); else if (r === "failed") toast("Couldn't copy. Press and hold the link to copy it.", true); })}>
      <Link2 className="h-[18px] w-[18px]" />Copy or share link</Btn>
  </div>;
}

function InviteDetail({ i, onClose }: { i: BizInviteView; onClose: () => void }) {
  const { ws, api, run } = useBiz();
  const link = `https://arisetodo.com/app#/businesshub?join=${i.code}`;
  return <Sheet title={i.email || "Invite link"} onClose={onClose}
    footer={<Btn kind="danger" className="w-full" onClick={() => { if (window.confirm("Cancel this invite? The link stops working.")) void run(() => api.cancelInvite(ws.id, i.code), "Invite cancelled").then((r) => { if (r) onClose(); }); }} testId="biz-invite-cancel">Cancel invite</Btn>}>
    <Group>
      <Row title="Role" right={<RoleBadge role={i.role} />} />
      <Row title="Expires" right={<span className="text-[15px] text-[#7a8094]">{new Date(i.expiresAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>} />
      {i.link && <Row title="Joined with it" right={<span className="text-[15px] text-[#7a8094]">{i.uses} of {i.maxUses}</span>} />}
      <Row title="Code" right={<span className="font-mono text-[15px] tracking-[.12em] text-[#30364a]">{i.code}</span>} />
    </Group>
    <LinkBox link={link} />
  </Sheet>;
}

/** One person: their role, own permissions, title and teams, and removing them or handing them the company. */
function PersonSheet({ p, onClose }: { p: BizPerson; onClose: () => void }) {
  const { ws, api, run, userId } = useBiz();
  const me = actorOf({ userId, role: ws.me.role, perms: ws.people.find((x) => x.userId === userId)?.perms });
  const them = actorOf(p);
  const self = p.userId === userId;
  const [title, setTitle] = useState(p.title);
  const roleOptions = (["admin", "manager", "member", "guest"] as BizRole[]).filter((r) => r === p.role || canSetRole(me, them, r));
  const changeRole = roleOptions.length > 1;
  const have = permsOf(them);
  const base = new Set(rolePerms(p.role));
  const editable = (perm: BizPerm, on: boolean) => {
    const next = editsWith(p.perms, base, perm, on);
    return canEditPerms(me, them, next);
  };
  const setPerm = (perm: BizPerm, on: boolean) => void run(() => api.setMember(ws.id, p.userId, { perms: editsWith(p.perms, base, perm, on) }), "Permissions saved");
  const canTitle = self || can(me, "members.manage");
  const remove = canRemove(me, them);
  return <Sheet title={self ? "You" : p.name} onClose={onClose} testId="biz-person">
    <div className="flex flex-col items-center pb-2 pt-1 text-center">
      <Avatar id={p.userId} name={p.name} size={64} />
      <p className="mt-2 text-[20px] font-bold leading-tight">{p.name}</p>
      {p.email && <p className="text-[14px] text-[#7a8094]">{p.email}</p>}
      <div className="mt-2"><RoleBadge role={p.role} /></div>
    </div>
    {canTitle ? <Group title="Job title" note={title !== p.title ? undefined : "Shown under their name across the hub."}>
      <TextField label="Title" value={title} onChange={setTitle} placeholder="e.g. Crew lead" maxLength={60} testId="biz-person-title" />
      {title.trim() !== p.title && <div className="px-4 py-2"><Btn className="h-10 w-full text-[15px]" onClick={() => void run(() => api.setMember(ws.id, p.userId, { title }), "Title saved")}>Save title</Btn></div>}
    </Group> : p.title ? <Group><Row title="Title" right={<span className="text-[15px] text-[#7a8094]">{p.title}</span>} /></Group> : null}
    {changeRole && <Group title="Role" note="A new role starts with that role's permissions.">
      <Choice value={p.role} onPick={(r) => void run(() => api.setMember(ws.id, p.userId, { role: r }), `${p.name} is now ${ROLE_LABEL[r].toLowerCase()}`)} options={roleOptions.map((r) => ({ id: r, label: ROLE_LABEL[r], detail: ROLE_BLURB[r] }))} />
    </Group>}
    {p.role !== "guest" && <Group title="Permissions" note={p.role === "owner" ? "The owner can do everything." : "Turn a permission on or off for just this person. Changes from their role are marked."}>
      {BIZ_PERMS.map((perm) => { const on = have.has(perm); const changed = on !== base.has(perm) && p.role !== "owner"; const may = editable(perm, !on);
        return <Row key={perm} title={<span className="whitespace-normal">{PERM_LABEL[perm]}</span>} detail={changed ? (on ? "Added for them" : "Taken away for them") : undefined}
          right={<Toggle label={PERM_LABEL[perm]} on={on} disabled={!may} onChange={(next) => setPerm(perm, next)} />} />; })}
    </Group>}
    {p.role === "guest" && <Group note="Guests are free. They have no workspace permissions and see only what's shared with them."><Row title="Guest access" right={<span className="text-[15px] text-[#7a8094]">Shared items only</span>} /></Group>}
    {p.teams.length > 0 && <Group title="Teams">{p.teams.map((t) => { const team = ws.teams.find((x) => x.id === t); return team ? <Row key={t} icon={<span className="h-3 w-3 shrink-0 rounded-full" style={{ background: team.color }} />} title={team.name}
      right={team.members.find((m) => m.userId === p.userId)?.lead ? <span className="text-[13px] font-semibold text-[#2f5bea]">Lead</span> : undefined} /> : null; })}</Group>}
    {(canTransfer(me, them) || remove) && <Group>
      {canTransfer(me, them) && <Row title="Make them the owner" detail="You become an admin." testId="biz-person-transfer" onClick={() => { if (window.confirm(`Make ${p.name} the owner of ${ws.name}? You'll become an admin, and only they can undo it.`)) void run(() => api.transfer(ws.id, p.userId), `${p.name} is now the owner`).then((r) => { if (r) onClose(); }); }} />}
      {remove && <Row danger arrow={false} title={self ? "Leave workspace" : "Remove from workspace"} testId="biz-person-remove"
        onClick={() => { if (window.confirm(self ? `Leave ${ws.name}? You'll need a new invite to come back.` : `Remove ${p.name} from ${ws.name}?`)) void run(() => api.removeMember(ws.id, p.userId), self ? undefined : `${p.name} was removed`).then((r) => { if (r) onClose(); }); }} />}
    </Group>}
  </Sheet>;
}

/** The person's own changes after turning one permission on or off. */
function editsWith(edits: BizPermEdits, base: Set<BizPerm>, perm: BizPerm, on: boolean): BizPermEdits {
  const add = edits.add.filter((x) => x !== perm), remove = edits.remove.filter((x) => x !== perm);
  if (on && !base.has(perm)) add.push(perm);
  if (!on && base.has(perm)) remove.push(perm);
  return { add, remove };
}
