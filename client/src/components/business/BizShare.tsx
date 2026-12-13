// Sharing a page, doc or project in the Business Hub (Dec 12, 2026): who in the company can see it ("Everyone at …"),
// people and teams by name, someone outside by email (invited in as a free guest, to just this), and "anyone with the
// link" (view only, with a password and an end date if wanted). The server checks every share (server/business/items.ts).
import { useMemo, useState } from "react";
import { Globe, Link2, Lock, Trash2, UsersRound } from "lucide-react";
import { LEVEL_LABEL, canShareAt, type BizGeneral, type BizShareLevel } from "@shared/business/access";
import { can, type BizActor } from "@shared/business/roles";
import { cleanInviteEmail } from "@shared/business/types";
import type { BizItemView } from "@shared/business/items";
import { Avatar, Btn, Choice, Group, RoleBadge, Row, Sheet, TextField, shareOrCopy, useBiz } from "./ui";

const GENERAL_WORDS: Record<BizGeneral, string> = { none: "Only people it's shared with", view: "Can view", comment: "Can comment", edit: "Can edit" };

export default function ShareSheet({ item, onItem, onClose }: { item: BizItemView; onItem: (i: BizItemView) => void; onClose: () => void }) {
  const { ws, api, run, userId, toast } = useBiz();
  const me: BizActor = { userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms, status: "active" };
  const full = item.level === "full";
  const [q, setQ] = useState("");
  const [level, setLevel] = useState<BizShareLevel>("edit");
  const [until, setUntil] = useState("");
  const [linkPw, setLinkPw] = useState("");
  const [linkUntil, setLinkUntil] = useState("");
  const [makingLink, setMakingLink] = useState(false);
  const levels = (["view", "comment", "edit"] as BizShareLevel[]).filter((l) => canShareAt(item.level, l));
  const give = levels.includes(level) ? level : levels[levels.length - 1];
  const shares = item.shares.filter((s) => s.to !== "link");
  const links = item.shares.filter((s) => s.to === "link");
  const sharedUsers = new Set(shares.filter((s) => s.to === "user").map((s) => s.userId));
  const sharedTeams = new Set(shares.filter((s) => s.to === "team").map((s) => s.teamId));
  const term = q.trim().toLowerCase();
  const people = useMemo(() => ws.people.filter((p) => p.userId !== userId && !sharedUsers.has(p.userId) && (!term || `${p.name} ${p.email ?? ""} ${p.title}`.toLowerCase().includes(term))).slice(0, 8), [ws.people, term, item.shares]); // eslint-disable-line react-hooks/exhaustive-deps
  const teams = ws.teams.filter((t) => !sharedTeams.has(t.id) && (!term || t.name.toLowerCase().includes(term))).slice(0, 5);
  const email = cleanInviteEmail(q);
  const emailIsMember = !!email && ws.people.some((p) => (p.email || "").toLowerCase() === email);
  const expiresAt = until ? new Date(`${until}T23:59:59`).toISOString() : null;
  const after = (r: { item: BizItemView } | undefined) => { if (r?.item) { onItem(r.item); setQ(""); } return r; };
  const shareTo = (to: { userId?: number; teamId?: string; email?: string }, done: string) =>
    void run(() => api.share(ws.id, item.id, { to, level: give, expiresAt }), done).then((r) => { after(r); if (r?.invited) toast(r.invited.emailed ? `Invite sent to ${r.invited.email}` : `Invite made. Send ${r.invited.email} the link from People.`); });
  const name = (id: number | null) => ws.people.find((p) => p.userId === id)?.name || "Someone";
  const ends = (iso: string | null) => (iso ? ` · until ${new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "");
  const canRemove = (by: number, link: boolean) => full || (!link && by === userId);

  return <Sheet title={`Share “${item.title}”`} onClose={onClose} testId="biz-share">
    <Group title={`Everyone at ${ws.name}`} note={item.inheritedFrom && item.general === null ? "Same as the page it's inside." : ws.me.role !== "guest" ? "Guests never get this: they see only what's shared with them." : undefined}>
      {full ? <Choice<BizGeneral | "inherit"> value={item.general ?? "inherit"} onPick={(g) => void run(() => api.saveItem(ws.id, item.id, { general: g === "inherit" ? null : g }), "Saved").then(after)}
        options={[...(item.parentId ? [{ id: "inherit" as const, label: "Same as the page it's in", detail: GENERAL_WORDS[item.generalNow] }] : []), ...(["edit", "comment", "view", "none"] as BizGeneral[]).map((g) => ({ id: g, label: GENERAL_WORDS[g] }))]} />
        : <Row icon={item.generalNow === "none" ? <Lock className="h-[18px] w-[18px] text-[#7a8094]" /> : <UsersRound className="h-[18px] w-[18px] text-[#7a8094]" />} title={GENERAL_WORDS[item.generalNow]} />}
    </Group>

    <Group title="Add people or teams">
      <TextField label="Who" value={q} onChange={setQ} placeholder="Name, team or email" maxLength={160} testId="biz-share-who" />
      <div className="flex items-center gap-1 px-4 pb-3" role="radiogroup" aria-label="What they can do">{levels.map((l) => <button key={l} type="button" role="radio" aria-checked={give === l} data-haptic="selection" onClick={() => setLevel(l)}
        className={`h-8 rounded-full px-3 text-[13.5px] font-semibold ${give === l ? "bg-[#0f1222] text-white" : "bg-[#eef0f5] text-[#4b5267]"}`}>{LEVEL_LABEL[l]}</button>)}
        <label className="ml-auto flex items-center gap-1 text-[12.5px] text-[#7a8094]">Until<input type="date" value={until} onChange={(e) => setUntil(e.target.value)} min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} className="h-8 rounded-lg bg-[#eef0f5] px-1.5 text-[13px] text-[#0f1222]" aria-label="Share until" /></label>
      </div>
    </Group>
    {(term || !shares.length) && <div className="mt-2 overflow-hidden rounded-[14px] bg-white ring-1 ring-black/[.04]">
      {teams.map((t) => <Row key={t.id} icon={<span className="grid h-9 w-9 place-items-center rounded-[10px] text-white" style={{ background: t.color }}><UsersRound className="h-[18px] w-[18px]" /></span>} title={t.name} detail={`Team · ${t.members.length} people`}
        onClick={() => shareTo({ teamId: t.id }, `Shared with ${t.name}`)} arrow={false} testId={`biz-share-team-${t.id}`} />)}
      {people.map((p) => <Row key={p.userId} icon={<Avatar id={p.userId} name={p.name} />} title={p.name} detail={p.title || p.email || undefined} right={<RoleBadge role={p.role} />}
        onClick={() => shareTo({ userId: p.userId }, `Shared with ${p.name}`)} arrow={false} testId={`biz-share-person-${p.userId}`} />)}
      {email && !emailIsMember && (can(me, "guests.invite")
        ? <Row icon={<span className="grid h-9 w-9 place-items-center rounded-full bg-[#fff1e0] text-[#9a4b00]"><Globe className="h-[18px] w-[18px]" /></span>} title={`Invite ${email}`} detail="As a free guest, to just this" onClick={() => shareTo({ email }, "")} arrow={false} testId="biz-share-guest" />
        : <p className="px-4 py-3 text-[13.5px] text-[#7a8094]">{email} isn't in {ws.name}. Ask a manager to invite them as a guest.</p>)}
      {!teams.length && !people.length && !email && <p className="px-4 py-4 text-center text-[13.5px] text-[#7a8094]">{term ? "Nobody matches. Type an email to invite someone outside." : "Type a name, a team or an email."}</p>}
    </div>}

    {shares.length > 0 && <Group title="Shared with">
      {shares.map((s) => { const team = s.to === "team" ? ws.teams.find((t) => t.id === s.teamId) : null;
        return <Row key={s.id} icon={team ? <span className="grid h-9 w-9 place-items-center rounded-[10px] text-white" style={{ background: team.color }}><UsersRound className="h-[18px] w-[18px]" /></span> : <Avatar id={s.userId ?? 0} name={name(s.userId)} />}
          title={team ? team.name : name(s.userId)} detail={`${LEVEL_LABEL[s.level]}${ends(s.expiresAt)}`}
          right={canRemove(s.by, false) ? <button type="button" aria-label="Stop sharing" data-haptic="light" onClick={() => void run(() => api.unshare(ws.id, item.id, s.id), "Stopped sharing").then(after)} className="grid h-8 w-8 place-items-center rounded-full text-[#9aa0b1] active:bg-black/5"><Trash2 className="h-4 w-4" /></button> : undefined} />; })}
    </Group>}

    {can(me, "share.outside") && <Group title="Anyone with the link" note="Links are view only and need no account. Add a password or an end date to keep them tight.">
      {links.map((s) => <Row key={s.id} icon={<span className="grid h-9 w-9 place-items-center rounded-full bg-[#eef1fb] text-[#2f5bea]"><Link2 className="h-[18px] w-[18px]" /></span>}
        title="View-only link" detail={`${s.hasPassword ? "Password" : "No password"}${ends(s.expiresAt)}`}
        right={<div className="flex items-center gap-1">
          <button type="button" data-haptic="light" onClick={() => s.link && void shareOrCopy(s.link, item.title).then((r) => { if (r === "copied") toast("Link copied"); })} className="h-8 rounded-full bg-[#eef1fb] px-3 text-[13px] font-semibold text-[#2f5bea]">Copy</button>
          {canRemove(s.by, true) && <button type="button" aria-label="Turn off this link" data-haptic="light" onClick={() => void run(() => api.unshare(ws.id, item.id, s.id), "Link turned off").then(after)} className="grid h-8 w-8 place-items-center rounded-full text-[#9aa0b1] active:bg-black/5"><Trash2 className="h-4 w-4" /></button>}
        </div>} />)}
      {makingLink ? <div className="space-y-0">
        <TextField label="Password" value={linkPw} onChange={setLinkPw} placeholder="Optional" maxLength={100} testId="biz-link-password" />
        <label className="flex min-h-[52px] items-center gap-3 px-4"><span className="w-[5.5rem] shrink-0 text-[16px]">Ends</span><input type="date" value={linkUntil} onChange={(e) => setLinkUntil(e.target.value)} min={new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)} className="h-9 rounded-lg bg-[#eef0f5] px-2 text-[15px]" aria-label="Link ends" /></label>
        <div className="flex gap-2 px-4 py-3"><Btn kind="plain" className="h-10 flex-1 text-[15px]" onClick={() => setMakingLink(false)}>Cancel</Btn>
          <Btn className="h-10 flex-1 text-[15px]" testId="biz-link-make" onClick={() => void run(() => api.share(ws.id, item.id, { to: { link: true }, level: "view", password: linkPw || undefined, expiresAt: linkUntil ? new Date(`${linkUntil}T23:59:59`).toISOString() : null }), "Link made").then((r) => { after(r); if (r) { setMakingLink(false); setLinkPw(""); setLinkUntil(""); } })}>Make link</Btn></div>
      </div> : <Row icon={<span className="grid h-9 w-9 place-items-center rounded-full bg-[#eef1fb] text-[#2f5bea]"><Link2 className="h-[18px] w-[18px]" /></span>} title={<span className="text-[#2f5bea]">Make a view-only link</span>} onClick={() => setMakingLink(true)} arrow={false} testId="biz-link-new" />}
    </Group>}
  </Sheet>;
}
