// Comments on a page or doc in the Business Hub (Dec 12, 2026), with @mentions: type @ and pick someone; they get it in
// their inbox if they can open the page, and if they can't, you're told so and can share it with them.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader2, Send, Trash2 } from "lucide-react";
import { atLeast } from "@shared/business/access";
import type { BizItemView } from "@shared/business/items";
import type { BizComment } from "@/lib/business";
import { haptic } from "@/lib/haptics";
import { bizAgo } from "./BizInbox";
import { Avatar, Btn, Sheet, useBiz } from "./ui";

export default function BizComments({ item, onClose, onCount, onShare }: { item: BizItemView; onClose: () => void; onCount: (n: number) => void; onShare: () => void }) {
  const { ws, api, userId, toast } = useBiz();
  const [list, setList] = useState<BizComment[] | null>(null);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<number[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);
  const canComment = atLeast(item.level, "comment");
  const canEdit = atLeast(item.level, "edit");
  const name = (id: number) => ws.people.find((p) => p.userId === id)?.name || "Someone";
  const take = (c: BizComment[]) => { setList(c); onCount(c.filter((x) => !x.resolved).length); };
  useEffect(() => { api.comments(ws.id, item.id).then((r) => take(r.comments), () => setList([])); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // "@an" at the end of what's typed: people whose name starts with it.
  const at = /(^|\s)@([^\s@]{0,30})$/.exec(text);
  const options = useMemo(() => !at ? [] : ws.people.filter((p) => p.userId !== userId && p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(at[2].toLowerCase()))).slice(0, 6), [at?.[2], ws.people]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (id: number, n: string) => {
    haptic("selection");
    setText((t) => t.replace(/@([^\s@]{0,30})$/, `@${n} `));
    setPicked((m) => new Map(m).set(id, n));
    box.current?.focus();
  };
  const send = async () => {
    const body = text.trim();
    if (!body) return;
    const mentions = [...picked].filter(([, n]) => body.includes(`@${n}`)).map(([id]) => id);
    setBusy(true);
    try {
      const r = await api.comment(ws.id, item.id, body, mentions);
      take(r.comments); setText(""); setPicked(new Map()); setBlocked(r.cannotSee); haptic("success");
    } catch (e: any) { haptic("error"); toast(e?.message || "That didn't send.", true); }
    finally { setBusy(false); }
  };
  const act = (p: Promise<{ comments: BizComment[] }>) => p.then((r) => take(r.comments), (e) => toast(e?.message || "That didn't work.", true));
  // @Names shown in bold.
  const show = (c: BizComment) => {
    const names = c.mentions.map(name).filter(Boolean).sort((a, b) => b.length - a.length);
    if (!names.length) return c.body;
    const parts = c.body.split(new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}))`, "g"));
    return parts.map((s, k) => (k % 2 ? <b key={k} className="font-semibold text-[#2f5bea]">{s}</b> : s));
  };

  return <Sheet title="Comments" onClose={onClose} testId="biz-comments"
    footer={canComment ? <div>
      {options.length > 0 && <div className="mb-2 overflow-hidden rounded-[12px] bg-white ring-1 ring-black/[.06]" role="listbox" aria-label="Mention someone">
        {options.map((p) => <button key={p.userId} type="button" role="option" onClick={() => pick(p.userId, p.name)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left active:bg-black/[.04]" data-testid={`biz-mention-${p.userId}`}>
          <Avatar id={p.userId} name={p.name} size={28} /><span className="text-[15px]">{p.name}</span>{p.title && <span className="truncate text-[13px] text-[#8d92a3]">{p.title}</span>}</button>)}
      </div>}
      <div className="flex items-end gap-2">
        <textarea ref={box} value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder="Add a comment. Type @ to mention someone." maxLength={4000} aria-label="Comment" data-testid="biz-comment-box"
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } }}
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-[14px] bg-white px-3.5 py-2.5 text-[16px] leading-snug outline-none ring-1 ring-black/[.08] focus:ring-2 focus:ring-[#2f5bea]" />
        <button type="button" onClick={() => void send()} disabled={busy || !text.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#2f5bea] text-white disabled:opacity-40" data-testid="biz-comment-send">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}</button>
      </div>
    </div> : <p className="text-center text-[13.5px] text-[#7a8094]">You can view this page, but not comment on it.</p>}>
    {blocked.length > 0 && <div className="mb-3 rounded-[14px] bg-[#fff4e5] px-4 py-3 text-[14px] text-[#7a4100]" role="status">
      <p>{blocked.map(name).join(", ")} can't open this page, so they weren't told.</p>
      {canEdit && ws.me.role !== "guest" && <Btn kind="plain" className="mt-2 h-9 px-3 text-[14px]" onClick={() => { setBlocked([]); onShare(); }}>Share it with them</Btn>}
    </div>}
    {!list && <div className="flex justify-center py-10 text-[#8d92a3]"><Loader2 className="h-6 w-6 animate-spin" /></div>}
    {list && !list.length && <p className="py-10 text-center text-[14px] text-[#7a8094]">No comments yet.</p>}
    <div className="space-y-3">{list?.map((c) => <div key={c.id} className={`rounded-[14px] bg-white p-3 ring-1 ring-black/[.04] ${c.resolved ? "opacity-60" : ""}`} data-testid={`biz-comment-${c.id}`}>
      <div className="flex items-center gap-2"><Avatar id={c.author} name={name(c.author)} size={28} /><span className="text-[14.5px] font-semibold">{name(c.author)}</span><span className="text-[12px] text-[#8d92a3]">{bizAgo(c.at)}{c.editedAt ? " · edited" : ""}</span>
        {c.resolved && <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#e8f8ee] px-2 py-0.5 text-[11.5px] font-bold text-[#1f7a3d]"><Check className="h-3 w-3" strokeWidth={3} />Resolved</span>}</div>
      <p className="mt-1.5 whitespace-pre-wrap text-[15.5px] leading-snug text-[#1d2133]">{show(c)}</p>
      <div className="mt-2 flex gap-3 text-[13px] font-semibold">
        {(canEdit || c.author === userId) && <button type="button" data-haptic="light" onClick={() => void act(api.editComment(ws.id, item.id, c.id, { resolved: !c.resolved }))} className="text-[#2f5bea]">{c.resolved ? "Reopen" : "Resolve"}</button>}
        {(c.author === userId || item.level === "full") && <button type="button" data-haptic="light" onClick={() => { if (window.confirm("Delete this comment?")) void act(api.deleteComment(ws.id, item.id, c.id)); }} className="inline-flex items-center gap-1 text-[#c81e2c]"><Trash2 className="h-3.5 w-3.5" />Delete</button>}
      </div>
    </div>)}</div>
  </Sheet>;
}
