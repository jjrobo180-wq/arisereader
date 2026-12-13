// The Business Hub's Settings (Dec 12, 2026): the workspace's name and color, your workspaces, starting another company
// (for people who already run one), leaving, and deleting the workspace (the owner, after typing its name).
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { ROLE_LABEL, can, type BizActor } from "@shared/business/roles";
import { BIZ_COLORS } from "@shared/business/types";
import { Btn, Group, RoleBadge, Row, Sheet, TextField, WorkspaceMark, useBiz } from "./ui";

export default function BizSettings({ onLeft }: { onLeft: () => void }) {
  const { ws, me, api, run, userId, openWorkspace } = useBiz();
  const actor: BizActor = { userId, role: ws.me.role, perms: ws.people.find((p) => p.userId === userId)?.perms, status: "active" };
  const manage = can(actor, "workspace.manage");
  const [name, setName] = useState(ws.name);
  const [starting, setStarting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const owner = ws.me.role === "owner";
  return <div className="biz-page">
    <h1 className="mb-4 px-1 text-[28px] font-bold tracking-[-.02em]">Settings</h1>
    <Group title="Workspace" note={manage ? undefined : "Only people who can manage the workspace change these."}>
      {manage ? <>
        <TextField label="Name" value={name} onChange={setName} maxLength={60} testId="biz-settings-name" />
        {name.trim() && name.trim() !== ws.name && <div className="px-4 py-2"><Btn className="h-10 w-full text-[15px]" onClick={() => void run(() => api.update(ws.id, { name }), "Name saved")} testId="biz-settings-save">Save name</Btn></div>}
        <div className="px-4 py-3">
          <p className="mb-2 text-[13px] text-[#7a8094]">Color</p>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Workspace color">{BIZ_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={ws.color === c} aria-label={c} data-haptic="selection"
            onClick={() => void run(() => api.update(ws.id, { color: c }))} className={`grid h-8 w-8 place-items-center rounded-full transition ${ws.color === c ? "ring-2 ring-[#0f1222] ring-offset-2" : ""}`} style={{ background: c }}>{ws.color === c && <Check className="h-4 w-4 text-white" strokeWidth={3} />}</button>)}</div>
        </div>
      </> : <Row icon={<WorkspaceMark name={ws.name} color={ws.color} />} title={ws.name} detail={`Your role: ${ROLE_LABEL[ws.me.role]}`} />}
    </Group>
    <Group title="Your workspaces" note={me?.canStart ? "Run more than one business? Each workspace has its own people and teams." : undefined}>
      {(me?.workspaces ?? []).map((w) => <Row key={w.id} icon={<WorkspaceMark name={w.name} color={w.color} size={32} />} title={w.name} onClick={w.id === ws.id ? undefined : () => openWorkspace(w.id)}
        right={<div className="flex items-center gap-2"><RoleBadge role={w.role} />{w.id === ws.id && <Check className="h-5 w-5 text-[#2f5bea]" strokeWidth={2.6} />}</div>} testId={`biz-ws-${w.id}`} />)}
      {me?.canStart && <Row icon={<span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-[#eef1fb] text-[#2f5bea]"><Plus className="h-[18px] w-[18px]" /></span>} title={<span className="text-[#2f5bea]">New workspace</span>} onClick={() => setStarting(true)} arrow={false} testId="biz-ws-new" />}
    </Group>
    <Group>
      {!owner && <Row danger arrow={false} title="Leave workspace" testId="biz-leave" onClick={() => { if (window.confirm(`Leave ${ws.name}? You'll need a new invite to come back.`)) void run(() => api.removeMember(ws.id, userId)).then((r) => { if (r) onLeft(); }); }} />}
      {owner && <Row danger arrow={false} title="Delete workspace" detail="Everyone loses access. This can't be undone." testId="biz-delete" onClick={() => setDeleting(true)} />}
    </Group>
    {owner && <p className="mt-2 px-4 text-[12.5px] leading-snug text-[#7a8094]">To leave a workspace you own, make someone else the owner first (People → their name).</p>}
    {starting && <StartWorkspace onClose={() => setStarting(false)} />}
    {deleting && <DeleteWorkspace onClose={() => setDeleting(false)} onDone={onLeft} />}
  </div>;
}

export function StartWorkspace({ onClose }: { onClose: () => void }) {
  const { api, run, openWorkspace } = useBiz();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); const r = await run(() => api.start(name), "Workspace made"); setBusy(false); if (r?.workspace) { onClose(); openWorkspace(r.workspace.id); } };
  return <Sheet title="New workspace" onClose={onClose} footer={<Btn className="w-full" busy={busy} disabled={!name.trim()} onClick={() => void go()} testId="biz-ws-make">Make workspace</Btn>}>
    <Group note="You'll be its owner. Invite people to it from People."><TextField label="Name" value={name} onChange={setName} placeholder="Your business's name" autoFocus maxLength={60} testId="biz-ws-name" /></Group>
  </Sheet>;
}

function DeleteWorkspace({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { ws, api, run } = useBiz();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const ok = typed.trim().toLowerCase() === ws.name.toLowerCase();
  const go = async () => { setBusy(true); const r = await run(() => api.remove(ws.id, typed), `${ws.name} was deleted`); setBusy(false); if (r) { onClose(); onDone(); } };
  return <Sheet title="Delete workspace" onClose={onClose} footer={<Btn kind="danger" className="w-full" busy={busy} disabled={!ok} onClick={() => void go()} testId="biz-delete-go">Delete {ws.name}</Btn>}>
    <p className="px-1 pb-3 pt-1 text-[15px] leading-snug text-[#30364a]">Everyone in {ws.name} loses access, and its teams and invites are deleted. Type <b>{ws.name}</b> to confirm.</p>
    <Group><TextField label="Name" value={typed} onChange={setTyped} placeholder={ws.name} autoFocus maxLength={60} testId="biz-delete-name" /></Group>
  </Sheet>;
}
