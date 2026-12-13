// Channels shared between companies (Dec 12, 2026): an owner or admin makes a code for one of the company's Chat
// channels and sends it to a partner company (a client, a supplier); their owner or admin enters it, and both companies
// talk in that channel. Either side can stop sharing. The server checks who may (server/teamChat.ts).
import { useEffect, useState } from "react";
import { Link2, Loader2, Unlink } from "lucide-react";
import type { Team } from "@shared/teamChat";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { Btn, Group, Row, Sheet, TextField, shareOrCopy, useBiz } from "./ui";

export default function BizConnect({ onClose }: { onClose: () => void }) {
  const { ws, toast } = useBiz();
  const { token } = useAuth();
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [code, setCode] = useState("");
  const [made, setMade] = useState<{ channel: string; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const call = async (path: string, method = "GET", body?: unknown) => {
    const r = await fetch(`${API_BASE}/api/team-chat${path}`, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    const data: any = await r.json().catch(() => null);
    if (!r.ok) throw new Error(data?.message || "That didn't work.");
    return data;
  };
  const load = () => call("/state?hub=business").then((r) => setTeams(r.teams ?? []), () => setTeams([]));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = teams?.find((t) => t.business === ws.id);
  const shared = (teams ?? []).filter((t) => mine && t.id !== mine.id && t.channels.some((c) => (c.partners ?? []).includes(mine.id)));
  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e: any) { toast(e?.message || "That didn't work.", true); } finally { setBusy(false); } };
  return <Sheet title="Shared channels" onClose={onClose} testId="biz-connect">
    <p className="px-1 pb-1 pt-1 text-[14px] leading-snug text-[#4b5267]">Talk with another company (a client, a supplier, a partner) in one channel. Each side keeps its own workspace.</p>
    {!teams && <div className="flex justify-center py-8 text-[#8d92a3]"><Loader2 className="h-6 w-6 animate-spin" /></div>}
    {mine && <Group title={`${ws.name}'s channels`} note="Make a code and send it to the other company's owner or admin. It works once, for 7 days.">
      {mine.channels.map((c) => <Row key={c.id} title={`# ${c.name}`} detail={(c.partners ?? []).length ? `Shared with ${(c.partners ?? []).length} ${(c.partners ?? []).length === 1 ? "company" : "companies"}` : undefined}
        right={<button type="button" data-haptic="medium" disabled={busy} onClick={() => void run(async () => { const r = await call(`/teams/${mine.id}/channels/${c.id}/connect`, "POST"); setMade({ channel: c.name, code: r.code }); })} className="h-8 rounded-full bg-[#eef1fb] px-3 text-[13px] font-semibold text-[#2f5bea]" data-testid={`biz-connect-${c.id}`}>Share</button>} />)}
    </Group>}
    {made && <div className="mt-3 rounded-[14px] bg-white p-4 text-center ring-1 ring-black/[.05]" role="status">
      <p className="text-[14px] text-[#4b5267]">Code for # {made.channel}</p>
      <p className="mt-1 font-mono text-[26px] font-bold tracking-[.2em]" data-testid="biz-connect-code">{made.code}</p>
      <Btn kind="plain" className="mt-2 h-10 text-[15px]" onClick={() => void shareOrCopy(made.code, `Join our channel # ${made.channel} on Arise: in the Business Hub, Chat → Shared channels, enter ${made.code}`).then((r) => { if (r === "copied") toast("Code copied"); })}><Link2 className="h-4 w-4" />Copy or send</Btn>
    </div>}
    {mine && <Group title="Join another company's channel">
      <TextField label="Code" value={code} onChange={(v) => setCode(v.toUpperCase())} placeholder="8 letters" maxLength={10} testId="biz-connect-code-in" />
      <div className="px-4 py-2"><Btn className="h-10 w-full text-[15px]" busy={busy} disabled={code.replace(/\W/g, "").length !== 8} testId="biz-connect-join"
        onClick={() => void run(async () => { const r = await call("/connect", "POST", { code, teamId: mine.id }); setCode(""); toast(`# ${r.channel} is shared with ${ws.name} now`); await load(); })}>Join channel</Btn></div>
    </Group>}
    {shared.length > 0 && mine && <Group title="Shared with your company">{shared.flatMap((t) => t.channels.filter((c) => (c.partners ?? []).includes(mine.id)).map((c) => <Row key={`${t.id}.${c.id}`} title={`# ${c.name}`} detail={t.name.replace(/ \(shared\)$/, "")}
      right={<button type="button" data-haptic="warning" disabled={busy} aria-label={`Stop sharing # ${c.name}`} onClick={() => { if (window.confirm(`Leave # ${c.name}? Your company stops seeing it.`)) void run(async () => { await call(`/teams/${t.id}/channels/${c.id}/partners/${mine.id}`, "DELETE"); await load(); }); }} className="grid h-8 w-8 place-items-center rounded-full text-[#c81e2c] active:bg-black/5"><Unlink className="h-4 w-4" /></button>} />))}</Group>}
    {teams && !mine && <p className="py-6 text-center text-[14px] text-[#7a8094]">Chat isn't ready for this workspace yet. Try again in a moment.</p>}
  </Sheet>;
}
