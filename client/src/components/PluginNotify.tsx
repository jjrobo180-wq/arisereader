// Notifications from the plugins that message you: Arise Mail and Messenger (Dec 13, 2026, the owner: "I should be
// able to change or turn off certain notifications, especially for email … spam, coupons, only flagged people …
// same with the messenger … changed in that plugin but kept in sync with the main notification hub").
//
// One place holds each choice, on the server: Mail's settings (`notify`, shared/ariseMail.ts) and Messenger's
// per-person state (`notify`, shared/teamChat.ts). The server checks it before sending anything. The same editors
// below show in the plugin (Mail's Settings, Messenger's menu) and on every hub's Notifications page, and each
// reads the server when it opens, so a change made in one place is what the other shows.
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { Loader2, Mail, MessageCircle, Plus, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { cleanMailNotify, cleanSenderKey, type MailNotify, type MailSettings } from "@shared/ariseMail";
import { cleanChatNotify, type ChatNotify } from "@shared/teamChat";

/** The track's colour is set inline: Arise Mail's own stylesheet clears every button's background
 *  (mail.css ".amail button"), which left only the white knob, so on and off looked the same (the owner, Dec 23, 2026). */
function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} data-testid="notify-switch"
    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-emerald-500" : "bg-slate-300"}`}
    style={{ background: on ? "#34c759" : "#d1d1d6" }}>
    <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.25)] transition-all duration-200 ${on ? "left-6" : "left-1"}`} />
  </button>;
}

function Row({ title, detail, on, onChange, children }: { title: string; detail?: string; on: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return <li className="py-3">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0"><p className="text-[15px] font-semibold text-slate-900">{title}</p>{detail && <p className="text-[13px] leading-5 text-slate-500">{detail}</p>}</div>
      <Switch on={on} onChange={onChange} label={title} />
    </div>
    {on && children && <div className="mt-3">{children}</div>}
  </li>;
}

/** People or @domains: add by typing, remove with ×. */
function SenderList({ list, onChange, placeholder, testid }: { list: string[]; onChange: (next: string[]) => void; placeholder: string; testid: string }) {
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);
  const add = () => {
    const k = cleanSenderKey(draft);
    if (!k) { setBad(true); return; }
    if (!list.includes(k)) onChange([...list, k]);
    setDraft(""); setBad(false);
  };
  return <div data-testid={testid}>
    {list.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5">{list.map((k) => <span key={k} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-[13px] font-medium text-slate-700">
      {k}<button type="button" onClick={() => onChange(list.filter((x) => x !== k))} aria-label={`Remove ${k}`} className="grid h-6 w-6 place-items-center rounded-full text-slate-500 hover:bg-slate-200"><X size={13} /></button></span>)}</div>}
    <form onSubmit={(e) => { e.preventDefault(); add(); }} className="flex gap-2">
      <input value={draft} onChange={(e) => { setDraft(e.target.value); setBad(false); }} placeholder={placeholder} inputMode="email" autoCapitalize="none" autoCorrect="off"
        aria-label={placeholder} className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-base text-slate-900 sm:text-sm" />
      <button type="submit" className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 text-sm font-semibold text-white" style={{ background: "#111827", color: "#ffffff" }} data-testid="notify-add"><Plus size={15} />Add</button>
    </form>
    {bad && <p className="mt-1 text-xs font-medium text-rose-600">Type an email address, or a site like @store.com.</p>}
  </div>;
}

/** Mail: which new mail rings. Spam and Trash never ring. */
export function MailNotifyEditor({ value, onChange }: { value: MailNotify; onChange: (next: MailNotify) => void }) {
  const n = value;
  const set = (p: Partial<MailNotify>) => onChange({ ...n, ...p });
  return <ul className="divide-y divide-slate-100" data-testid="mail-notify-editor">
    <Row title="New mail" detail="A notification when email arrives. Spam and Trash never notify." on={n.on} onChange={(on) => set({ on })} />
    {n.on && <>
      <Row title="Primary" detail="People writing to you" on={n.primary} onChange={(primary) => set({ primary })} />
      <Row title="Updates" detail="Receipts, orders, accounts and alerts" on={n.updates} onChange={(updates) => set({ updates })} />
      <Row title="Promotions" detail="Coupons, sales and newsletters" on={n.promotions} onChange={(promotions) => set({ promotions })} />
      <Row title="Only people I pick" detail="Nothing else rings, from any tab" on={n.vipOnly} onChange={(vipOnly) => set({ vipOnly })}>
        <SenderList list={n.vips} onChange={(vips) => set({ vips })} placeholder="name@example.com or @company.com" testid="mail-notify-vips" />
      </Row>
      <li className="py-3">
        <p className="text-[15px] font-semibold text-slate-900">Never notify me about</p>
        <p className="mb-2 text-[13px] leading-5 text-slate-500">People or whole sites. Their mail still arrives, quietly.</p>
        <SenderList list={n.muted} onChange={(muted) => set({ muted })} placeholder="name@example.com or @store.com" testid="mail-notify-muted" />
      </li>
      <Row title="Show who it's from and the subject" detail="Off: the notification says only “New email”" on={n.preview} onChange={(preview) => set({ preview })} />
    </>}
  </ul>;
}

const LEVELS: { id: ChatNotify["level"]; label: string; detail: string }[] = [
  { id: "all", label: "All messages", detail: "Every message in your chats; channels when you're named or in the thread" },
  { id: "direct", label: "Direct messages and mentions", detail: "One-to-one chats, and anywhere you're named" },
  { id: "mentions", label: "Only mentions", detail: "Only when someone names you" },
];

/** Messenger: which messages ring. Urgent messages and mentions always do while notifications are on. */
export function ChatNotifyEditor({ value, onChange, mutedCount }: { value: ChatNotify; onChange: (next: ChatNotify) => void; mutedCount?: number }) {
  const n = value;
  const set = (p: Partial<ChatNotify>) => onChange({ ...n, ...p });
  return <ul className="divide-y divide-slate-100" data-testid="chat-notify-editor">
    <Row title="Messages" detail="A notification when someone writes to you" on={n.on} onChange={(on) => set({ on })} />
    {n.on && <>
      <li className="py-3"><div className="space-y-2" role="radiogroup" aria-label="Which messages">
        {LEVELS.map((l) => { const on = n.level === l.id;
          return <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => set({ level: l.id })}
            className={`flex w-full flex-col items-start rounded-2xl border-2 px-3 py-2.5 text-left transition ${on ? "border-violet-600 bg-violet-50" : "border-slate-200 bg-white"}`}>
            <span className="text-sm font-bold text-slate-900">{l.label}</span><span className="text-xs leading-5 text-slate-500">{l.detail}</span></button>; })}
      </div>
        <p className="mt-2 text-xs leading-5 text-slate-500">Urgent messages always come through.{mutedCount ? ` ${mutedCount} muted chat${mutedCount === 1 ? "" : "s"} stay quiet; unmute one from its menu in Messenger.` : " Mute a single chat from its menu in Messenger."}</p></li>
      <Row title="Calls" detail="Ring when someone calls you" on={n.calls} onChange={(calls) => set({ calls })} />
      <Row title="Show who wrote and what" detail="Off: the notification says only “New message”" on={n.preview} onChange={(preview) => set({ preview })} />
    </>}
  </ul>;
}

/** The card on each hub's Notifications page: Mail and Messenger, read from and saved to the same place the plugins use.
 *  Shows at once (Dec 13, 2026, the owner: "the email and text settings load for seconds"): each part asks a small
 *  route for only its settings (GET /api/mail/settings, /api/team-chat/notify), appears when its own answer comes,
 *  and starts from the choices last seen on this device while the fresh ones load. */
const KEPT = (u: unknown) => `arise-plugin-notify:${u ?? "me"}`;
type Kept = { mail?: MailSettings | null; chat?: { notify: ChatNotify; muted: number } | null };
const readKept = (u: unknown): Kept => { try { return JSON.parse(localStorage.getItem(KEPT(u)) || "{}") as Kept; } catch { return {}; } };
const keep = (u: unknown, part: Kept) => { try { localStorage.setItem(KEPT(u), JSON.stringify({ ...readKept(u), ...part })); } catch { /* fine */ } };

export function PluginNotificationsCard({ Frame }: { Frame: (p: { eyebrow: string; title: string; icon: ReactNode; children: ReactNode }) => ReactElement }) {
  const { token, user } = useAuth();
  const who = user?.id;
  const kept = readKept(who);
  const [mail, setMailState] = useState<MailSettings | null | undefined>(kept.mail);
  const [chat, setChatState] = useState<{ notify: ChatNotify; muted: number } | null | undefined>(kept.chat);
  const setMail = (m: MailSettings | null) => { setMailState(m); keep(who, { mail: m }); };
  const setChat = (c: { notify: ChatNotify; muted: number } | null) => { setChatState(c); keep(who, { chat: c }); };
  const [err, setErr] = useState("");
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  useEffect(() => {
    let live = true;
    fetch(`${API_BASE}/api/mail/settings`, { headers: auth, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) setMail(j?.ready && j.settings ? j.settings : null); }).catch(() => live && setMailState((m) => m ?? null));
    fetch(`${API_BASE}/api/team-chat/notify`, { headers: auth, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (live) setChat(j ? { notify: cleanChatNotify(j.notify), muted: Number(j.muted) || 0 } : null); }).catch(() => live && setChatState((c) => c ?? null));
    return () => { live = false; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const saveMail = async (notify: MailNotify) => {
    if (!mail) return;
    const next = { ...mail, notify };
    setMail(next); setErr("");
    try {
      const r = await fetch(`${API_BASE}/api/mail/settings`, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || "Couldn't save that. Please try again.");
      if (j?.settings) setMail(j.settings);
    } catch (e: any) { setErr(e?.message || "Couldn't save that. Please try again."); }
  };
  const saveChat = async (notify: ChatNotify) => {
    if (!chat) return;
    setChat({ ...chat, notify }); setErr("");
    try {
      const r = await fetch(`${API_BASE}/api/team-chat/me`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ notify }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.message || "Couldn't save that. Please try again.");
      if (j?.notify) setChat({ ...chat, notify: cleanChatNotify(j.notify) });
    } catch (e: any) { setErr(e?.message || "Couldn't save that. Please try again."); }
  };
  // Nothing known yet on this device: a quiet line until the first answer (each part then shows on its own).
  if (mail === undefined && chat === undefined) return <p className="flex items-center gap-2 px-1 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" />Loading Mail and Messenger notifications…</p>;
  if (!mail && !chat) return null;
  return <div className="space-y-4" data-testid="plugin-notifications">
    {err && <p role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</p>}
    {mail && <Frame eyebrow="Arise Email" title="Email notifications" icon={<Mail size={18} />}><MailNotifyEditor value={cleanMailNotify(mail.notify)} onChange={(n) => void saveMail(n)} /></Frame>}
    {chat && <Frame eyebrow="Messenger" title="Message notifications" icon={<MessageCircle size={18} />}><ChatNotifyEditor value={chat.notify} mutedCount={chat.muted} onChange={(n) => void saveChat(n)} /></Frame>}
  </div>;
}

