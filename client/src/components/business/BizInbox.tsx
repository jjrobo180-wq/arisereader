// The Business Hub's Inbox (Dec 12, 2026): what's for me (@mentions, things shared with me, comments on my pages),
// and Activity: what's happened across the company, showing only what I can open. Tapping a line opens the page.
import { useEffect, useState } from "react";
import { AtSign, BookOpen, CheckCheck, Inbox, Loader2, MessageSquare, Search, Share2 } from "lucide-react";
import type { BizActivityView, BizInboxView } from "@/lib/business";
import { Avatar, Btn, Group, Row, Sheet, useBiz } from "./ui";

export const bizAgo = (iso: string) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "now"; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`; if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
const VERB: Record<string, string> = {
  created: "made", edited: "edited", renamed: "renamed", shared: "shared", unshared: "stopped sharing", trashed: "moved to trash",
  restored: "put back", reverted: "put back an earlier version of", commented: "commented on", moved: "moved", joined: "joined the workspace", left: "left the workspace",
};
const KIND_ICON = { mention: AtSign, share: Share2, comment: MessageSquare } as const;

export default function BizInbox() {
  const { ws, api, setUnread, openItem } = useBiz();
  const [seg, setSeg] = useState<"inbox" | "activity">("inbox");
  const [inbox, setInbox] = useState<BizInboxView[] | null>(null);
  const [activity, setActivity] = useState<{ list: BizActivityView[]; titles: Record<string, string> } | null>(null);
  const name = (id: number) => ws.people.find((p) => p.userId === id)?.name || "Someone";
  useEffect(() => { api.inbox(ws.id).then((r) => { setInbox(r.inbox); setUnread(r.unread); }, () => setInbox([])); }, [ws.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (seg === "activity" && !activity) api.activity(ws.id).then((r) => setActivity({ list: r.activity, titles: r.titles }), () => setActivity({ list: [], titles: {} })); }, [seg]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (n: BizInboxView) => {
    if (!n.read) void api.readInbox(ws.id, { ids: [n.id] }).then((r) => { setInbox(r.inbox); setUnread(r.unread); }, () => {});
    if (n.objectId) openItem(n.objectId);
  };
  const unread = inbox?.filter((n) => !n.read).length ?? 0;
  return <div className="biz-page">
    <div className="mb-3 flex items-center justify-between gap-3 px-1">
      <h1 className="text-[28px] font-bold tracking-[-.02em]">Inbox</h1>
      {seg === "inbox" && unread > 0 && <Btn kind="quiet" className="h-10 px-2 text-[15px]" testId="biz-inbox-read-all" onClick={() => void api.readInbox(ws.id, { all: true }).then((r) => { setInbox(r.inbox); setUnread(r.unread); }, () => {})}><CheckCheck className="h-[18px] w-[18px]" />Mark all read</Btn>}
    </div>
    {ws.me.role !== "guest" && <div role="tablist" className="mb-4 grid grid-cols-2 gap-1 rounded-[11px] bg-[#e4e6ec] p-1">
      {([["inbox", `For you${unread ? ` · ${unread}` : ""}`], ["activity", "Activity"]] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={seg === id} data-haptic="selection" onClick={() => setSeg(id)}
        className={`h-9 rounded-[8px] text-[14.5px] font-semibold transition ${seg === id ? "bg-white text-[#0f1222] shadow-[0_1px_3px_rgba(15,18,34,.14)]" : "text-[#626a80]"}`} data-testid={`biz-inbox-${id}`}>{label}</button>)}
    </div>}
    {seg === "inbox" && <>
      {!inbox && <div className="flex justify-center py-16 text-[#8d92a3]"><Loader2 className="h-7 w-7 animate-spin" /></div>}
      {inbox && !inbox.length && <div className="rounded-[18px] bg-white px-6 py-10 text-center ring-1 ring-black/[.04]">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-[16px] bg-[#eef1fb] text-[#2f5bea]"><Inbox className="h-7 w-7" /></span>
        <p className="mt-3 text-[17px] font-semibold">You're all caught up</p>
        <p className="mx-auto mt-1 max-w-[20rem] text-[14px] leading-snug text-[#7a8094]">When someone @mentions you, shares something with you or comments on your pages, it shows up here.</p>
      </div>}
      {inbox && inbox.length > 0 && <Group>{inbox.map((n) => { const Icon = KIND_ICON[n.kind] ?? MessageSquare;
        return <Row key={n.id} onClick={() => open(n)} arrow={false} testId={`biz-note-${n.id}`}
          icon={<span className="relative"><Avatar id={n.actor} name={name(n.actor)} size={38} /><span className="absolute -bottom-1 -right-1 grid h-[18px] w-[18px] place-items-center rounded-full bg-[#2f5bea] text-white ring-2 ring-white"><Icon className="h-2.5 w-2.5" strokeWidth={3} /></span></span>}
          title={<span className={`whitespace-normal text-[15px] leading-snug ${n.read ? "text-[#4b5267]" : "font-semibold"}`}>{n.text}</span>}
          right={<span className="flex shrink-0 flex-col items-end gap-1"><span className="text-[12px] text-[#8d92a3]">{bizAgo(n.at)}</span>{!n.read && <span className="h-2.5 w-2.5 rounded-full bg-[#2f5bea]" aria-label="Unread" />}</span>} />; })}</Group>}
    </>}
    {seg === "activity" && <>
      {!activity && <div className="flex justify-center py-16 text-[#8d92a3]"><Loader2 className="h-7 w-7 animate-spin" /></div>}
      {activity && !activity.list.length && <p className="py-12 text-center text-[14px] text-[#7a8094]">Nothing's happened yet.</p>}
      {activity && activity.list.length > 0 && <Group>{activity.list.map((a) => { const title = a.objectId ? activity.titles[a.objectId] : "";
        return <Row key={a.id} onClick={a.objectId ? () => openItem(a.objectId!) : undefined} arrow={false} icon={<Avatar id={a.actor} name={name(a.actor)} size={34} />}
          title={<span className="whitespace-normal text-[15px] leading-snug"><b className="font-semibold">{name(a.actor)}</b> {VERB[a.verb] || a.verb}{title ? <> “{title}”</> : ""}</span>}
          right={<span className="shrink-0 text-[12px] text-[#8d92a3]">{bizAgo(a.at)}</span>} />; })}</Group>}
    </>}
  </div>;
}

/** One search across the workspace: pages and docs I can open, people and teams. */
export function BizSearch({ onClose }: { onClose: () => void }) {
  const { ws, api, openItem, go } = useBiz();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.search>> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    setBusy(true);
    const t = window.setTimeout(() => { api.search(ws.id, term).then(setRes, () => setRes({ items: [], people: [], teams: [] })).finally(() => setBusy(false)); }, 220);
    return () => window.clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const none = res && !res.items.length && !res.people.length && !res.teams.length;
  return <Sheet title="Search" onClose={onClose} testId="biz-search">
    <label className="mb-2 mt-1 flex h-11 items-center gap-2 rounded-[12px] bg-white px-3 ring-1 ring-black/[.06]"><Search className="h-[18px] w-[18px] text-[#8d92a3]" />
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${ws.name}`} aria-label="Search" className="h-11 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-[#9aa0b1]" data-testid="biz-search-q" />
      {busy && <Loader2 className="h-4 w-4 animate-spin text-[#8d92a3]" />}</label>
    {!res && <p className="px-2 py-6 text-center text-[14px] text-[#7a8094]">Pages, docs, people and teams, in one place.</p>}
    {none && <p className="px-2 py-6 text-center text-[14px] text-[#7a8094]">Nothing found for “{q.trim()}”.</p>}
    {res && res.items.length > 0 && <Group title="Projects, tasks, pages and docs">{res.items.map((i) => <Row key={i.id} onClick={() => { onClose(); openItem(i.id); }} icon={<BookOpen className="h-[18px] w-[18px] shrink-0 text-[#0f766e]" />}
      title={i.title || "Untitled"} detail={i.snippet || undefined} testId={`biz-search-item-${i.id}`} />)}</Group>}
    {res && res.people.length > 0 && <Group title="People">{res.people.map((p) => <Row key={p.userId} onClick={() => { onClose(); go("people"); }} icon={<Avatar id={p.userId} name={p.name} size={32} />} title={p.name} />)}</Group>}
    {res && res.teams.length > 0 && <Group title="Teams">{res.teams.map((t) => <Row key={t.id} onClick={() => { onClose(); go("teams"); }} title={t.name} />)}</Group>}
  </Sheet>;
}
