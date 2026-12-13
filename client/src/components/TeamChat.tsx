// Arise Chat: Microsoft Teams-style chat in every hub (shared/teamChat.ts, server/teamChat.ts). The layout is the
// "Classic Teams" one: a rail (Activity, Chat, Teams, Saved), the list beside it, and the conversation with its tabs
// (Chat, Files, Notes, To-dos). Threads, pinned messages, people and "Catch me up" open in a panel on the right.
// On a phone it's one column at a time.
import { withSubHub } from "@/lib/hubScope";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { useHubFill } from "@/lib/hubFill";
import { tuckHubMenu } from "@/components/HubMenuToggle";
import {
  Activity as ActivityIcon, AlertTriangle, ArrowLeft, AtSign, BarChart3, Bell, BellOff, Bold, Bookmark, BookmarkCheck, CalendarClock, Check, CheckCheck, ChevronDown, ChevronRight,
  Clock, Code, Copy, Crown, Download, FileText, Frown, Hash, Heart, Italic, KeyRound, Laugh, ListTodo, Loader2, LogOut, MessageSquare, MoreHorizontal, Paperclip, Pencil,
  Palette, Phone, Pin, PinOff, Plus, Quote, RefreshCw, Reply, Search, Send, Smile, Sparkles, Strikethrough, ThumbsUp, Trash2, UserPlus, Users, Video, Wand2, X,
} from "lucide-react";
import { ChatNotifyEditor } from "@/components/PluginNotify";
import { API_BASE } from "@/lib/queryClient";
import { TEAM_CHAT_OPEN, takeTeamChatOpen } from "@/lib/teamChatLink";
import "@/messengerLooks.css";
import { DEFAULT_MESSENGER_LOOK, MESSENGER_LOOKS, MESSENGER_LOOK_KEY, isMessengerLook, lookById, lookVars, type MessengerLook } from "@shared/messengerLooks";
import { useNight } from "@/lib/useNight";
import { startCall, useActiveCall } from "@/lib/activeCall";
import { useLilacOff } from "@/lib/lilacColor";
import {
  CHAT_LIMITS, PRESENCE_LABEL, REACTIONS, REACTION_LABEL, TEAM_COLORS, callLine, channelConv, fileSize, initials, isImage, mergeMsgs, msgHtml, personColor, preview, threads,
  type Activity, type Chat, type ChatFile, type ChatHub, type ChatNotes, type ChatTask, type Member, type Msg, type Presence, type Reaction, type Summary, type Team,
  cleanChatNotify, type ChatNotify,
} from "@shared/teamChat";

type ChatRow = Chat & { title: string };
type State = {
  me: { id: number; name: string; status: string; presence: Presence }; teams: Team[]; chats: ChatRow[]; summaries: Record<string, Summary>;
  muted: string[]; saved: string[]; notify?: ChatNotify; activityUnread: number; presence: Record<string, string>; people: { id: number; name: string }[];
};
type Where = { conv: string; title: string; sub: string; members: Member[]; team?: Team; chat?: ChatRow; channelId?: string };
type View = "activity" | "chat" | "teams" | "saved";
type Panel = null | { kind: "thread"; id: string } | { kind: "people" } | { kind: "pinned" } | { kind: "catchup" };
type Found = { conv: string; where: string; hub: ChatHub; msg: Msg };

const btn = "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50";
const primary = `${btn} bg-[#6e5ae0] text-white hover:bg-[#5b4fe0]`;
const ghost = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;
const iconBtn = "inline-grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40";
const field = "block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const TEXT = "[overflow-wrap:anywhere] [&_a]:font-semibold [&_a]:text-violet-700 [&_a]:underline [&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[13px] [&_.tc-mention]:rounded [&_.tc-mention]:bg-violet-50 [&_.tc-mention]:px-0.5 [&_.tc-mention]:font-bold [&_.tc-mention]:text-violet-700";
/** With a mouse: shown when the row is pointed at or focused. On a touch screen: always there. */
const HOVER_ONLY = "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus:opacity-100";
const REACT_ICON: Record<Reaction, { icon: ReactNode; color: string }> = {
  like: { icon: <ThumbsUp className="h-4 w-4" />, color: "#2563eb" }, heart: { icon: <Heart className="h-4 w-4" />, color: "#e11d48" },
  laugh: { icon: <Laugh className="h-4 w-4" />, color: "#d97706" }, wow: { icon: <Sparkles className="h-4 w-4" />, color: "#9333ea" },
  sad: { icon: <Frown className="h-4 w-4" />, color: "#475569" }, check: { icon: <Check className="h-4 w-4" />, color: "#16a34a" },
};
const DOT: Record<string, string> = { available: "#16a34a", busy: "#dc2626", dnd: "#dc2626", away: "#d97706", offline: "#94a3b8" };
const DOT_LABEL: Record<string, string> = { available: "Available", busy: "Busy", dnd: "Do not disturb", away: "Away", offline: "Offline" };

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function when(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return time(iso);
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  return days < 6 ? d.toLocaleDateString(undefined, { weekday: "short" }) : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function dayLabel(iso: string) {
  const d = new Date(iso), now = new Date(), y = new Date(now.getTime() - 86_400_000);
  if (d.toDateString() === now.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}
const fileBase64 = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("read failed")); r.readAsDataURL(file); });

function Avatar({ id, name, size = 36, dot }: { id: number; name: string; size?: number; dot?: string }) {
  return <span className="relative inline-grid shrink-0 place-items-center rounded-full font-bold text-white" style={{ width: size, height: size, background: personColor(id), fontSize: Math.max(10, size * 0.36) }} aria-hidden="true">
    {initials(name)}
    {dot && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white" style={{ background: DOT[dot] ?? DOT.offline }} />}
  </span>;
}
const TeamMark = ({ team, size = 32 }: { team: Pick<Team, "name" | "color">; size?: number }) =>
  <span className="inline-grid shrink-0 place-items-center rounded-[10px] font-extrabold text-white" style={{ width: size, height: size, background: team.color, fontSize: size * 0.42 }} aria-hidden="true">{initials(team.name).slice(0, 1)}</span>;
const Badge = ({ n, at = false }: { n: number; at?: boolean }) => n > 0
  ? <span className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center gap-0.5 rounded-full px-1.5 text-[11px] font-black text-white ${at ? "bg-rose-600" : "bg-[#6e5ae0]"}`}>{at && <AtSign className="h-3 w-3" />}{n > 50 ? "50+" : n}</span> : null;

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="fixed inset-0 kb-sheet z-[700] flex items-end justify-center bg-slate-950/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className={`max-h-[90dvh] w-full overflow-y-auto rounded-t-[1.5rem] bg-white p-5 shadow-2xl sm:rounded-[1.5rem] ${wide ? "sm:max-w-xl" : "sm:max-w-md"}`}>
      <div className="mb-4 flex items-center gap-2"><h2 className="flex-1 text-lg font-black text-slate-900">{title}</h2><button type="button" onClick={onClose} className={iconBtn} aria-label="Close"><X className="h-5 w-5" /></button></div>
      {children}
    </div>
  </div>;
}

export default function TeamChat({ token, hub }: { token: string | null; hub: ChatHub }) {
  useLilacOff(); // the Lilac panel shows plain gray while Messages is open (the owner, Dec 13, 2026)
  // The look (shared/messengerLooks.ts), picked with the Look button and kept on this device.
  const [look, setLookState] = useState<MessengerLook>(() => { try { const v = localStorage.getItem(MESSENGER_LOOK_KEY); return isMessengerLook(v) ? v : DEFAULT_MESSENGER_LOOK; } catch { return DEFAULT_MESSENGER_LOOK; } });
  const setLook = (l: MessengerLook) => { setLookState(l); try { localStorage.setItem(MESSENGER_LOOK_KEY, l); } catch { /* this visit only */ } };
  const [lookOpen, setLookOpen] = useState(false);
  // Night mode in the hub turns the Messenger dark in every look (Dec 11, 2026: it stayed a white panel at night).
  // The layout stays the picked look's; only the colors become the night ones.
  const hubNight = useNight(hub === "work" ? "work" : "life");
  const nightColors = hubNight && !lookById(look).colors?.dark;
  const colorVars = nightColors ? lookVars(look === "lilac" ? "lilacnight" : "night") : lookVars(look);
  const auth = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);
  const api = useCallback(async <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
    // In a sub hub, its own teams and chats (shared/subHubScope.ts).
    const r = await fetch(`${API_BASE}${withSubHub(`/api/team-chat${path}`)}`, { method, cache: "no-store", headers: { ...auth, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.message || "Chat couldn't do that. Please try again.");
    return j as T;
  }, [auth]);
  const [state, setState] = useState<State | null>(null);
  // A prototype look (anything but Original) is the prototype's layout: no rail, filter pills, the whole page.
  const proto = look !== "original";
  const rootRef = useRef<HTMLDivElement>(null);
  // A prototype look fills the whole page area like Arise Mail (lib/hubFill.ts).
  useHubFill(rootRef, proto && !!state, { attr: "data-msg-full", prefix: "amsg", desktop: 1024, colorOf: "aside[data-tc-list]" });
  // Every look, Original too: the hub's menu tucks away while the Messenger is open in a hub (the owner, Dec 6, 2026).
  useEffect(() => { if (!rootRef.current?.closest("main[data-tour]")) return; tuckHubMenu(true); return () => tuckHubMenu(false); }, [!!state]); // eslint-disable-line react-hooks/exhaustive-deps
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<View>(hub === "family" ? "teams" : "chat");
  const [open, setOpen] = useState<string | null>(null);
  /** A chat whose call should open as soon as it's shown (Answer on the ringer, or a call's notification). */
  const [autoCall, setAutoCall] = useState<string | null>(null);
  const [focusMsg, setFocusMsg] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [dialog, setDialog] = useState<null | { kind: "newchat" } | { kind: "newteam" } | { kind: "join" } | { kind: "team"; id: string } | { kind: "channel"; teamId: string; channelId?: string } | { kind: "status" } | { kind: "notify" }>(null);
  const [toast, setToast] = useState("");
  const say = useCallback((t: string) => { setToast(t); window.setTimeout(() => setToast((x) => (x === t ? "" : x)), 3500); }, []);
  const [closedTeams, setClosedTeams] = useState<string[]>([]);

  const load = useCallback(async () => {
    try { const s = await api<State>(`/state?hub=${hub}`); setState(s); setLoadError(""); }
    catch (e: any) { setLoadError(e?.message || "Chat couldn't load."); }
  }, [api, hub]);
  useEffect(() => { void load(); const t = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 12_000); return () => window.clearInterval(t); }, [load]);
  // Opened from a notification or a search result: that conversation (and message).
  useEffect(() => {
    const take = () => { const p = takeTeamChatOpen(); if (p) { setOpen(p.conv); setFocusMsg(p.msg ?? null); setView(p.conv.includes(".") ? "teams" : "chat"); if (p.call) setAutoCall(p.conv); } };
    take();
    window.addEventListener(TEAM_CHAT_OPEN, take);
    return () => window.removeEventListener(TEAM_CHAT_OPEN, take);
  }, []);
  // Search: everything you're in.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound(null); return; }
    const t = window.setTimeout(() => { api<{ results: Found[] }>(`/search?q=${encodeURIComponent(term)}`).then((r) => setFound(r.results)).catch(() => setFound([])); }, 300);
    return () => window.clearTimeout(t);
  }, [q, api]);

  const where: Where | null = useMemo(() => {
    if (!state || !open) return null;
    const i = open.indexOf(".");
    if (i > 0) {
      const team = state.teams.find((t) => t.id === open.slice(0, i)), ch = team?.channels.find((c) => c.id === open.slice(i + 1));
      return team && ch ? { conv: open, title: ch.name, sub: `${team.name}${ch.topic ? ` · ${ch.topic}` : ` · ${team.members.length} ${team.members.length === 1 ? "member" : "members"}`}`, members: team.members, team, channelId: ch.id } : null;
    }
    const chat = state.chats.find((c) => c.id === open);
    return chat ? { conv: open, title: chat.title, sub: chat.members.length > 2 ? `${chat.members.length} people` : "Chat", members: chat.members, chat } : null;
  }, [state, open]);
  useEffect(() => { if (state && open && !where) setOpen(null); }, [state, open, where]);

  const chatUnread = state ? state.chats.reduce((s, c) => s + (state.summaries[c.id]?.unread ?? 0), 0) : 0;
  const teamUnread = state ? state.teams.reduce((s, t) => s + t.channels.reduce((x, c) => x + (state.summaries[channelConv(t.id, c.id)]?.unread ?? 0), 0), 0) : 0;
  const pick = (conv: string, msg?: string) => { setOpen(conv); setFocusMsg(msg ?? null); };

  if (!state) return <div className="grid min-h-[60vh] place-items-center rounded-[1.5rem] border border-[#e7e8f0] bg-white" data-testid="team-chat">
    {loadError ? <div className="max-w-sm p-6 text-center"><p className="font-bold text-slate-900">{loadError}</p><button type="button" onClick={() => void load()} className={`${ghost} mt-3`}><RefreshCw className="h-4 w-4" />Try again</button></div>
      : <Loader2 className="h-7 w-7 animate-spin text-violet-600" />}
  </div>;

  const rail: { id: View; label: string; icon: ReactNode; n: number }[] = [
    { id: "activity", label: "Activity", icon: <Bell className="h-[22px] w-[22px]" />, n: state.activityUnread },
    { id: "chat", label: "Chat", icon: <MessageSquare className="h-[22px] w-[22px]" />, n: chatUnread },
    { id: "teams", label: hub === "family" ? "Family" : "Teams", icon: <Users className="h-[22px] w-[22px]" />, n: teamUnread },
    { id: "saved", label: "Saved", icon: <Bookmark className="h-[22px] w-[22px]" />, n: 0 },
  ];
  const meDot = state.me.presence === "offline" ? "offline" : state.me.presence === "auto" ? "available" : state.me.presence === "away" ? "away" : state.me.presence;

  return (
    <div className="relative flex h-[calc(100dvh-15rem-env(safe-area-inset-bottom))] min-h-[440px] overflow-hidden rounded-[1.75rem] border border-[#e7e8f0] bg-white text-slate-900 shadow-[0_10px_34px_#17152b0d] lg:h-[calc(100dvh-9.5rem)] lg:min-h-[560px]" data-testid="team-chat" data-msg-look={look} data-msg-night={nightColors ? "" : undefined} style={colorVars as CSSProperties} ref={rootRef}>
      {/* The rail: Activity, Chat, Teams, Saved. */}
      <nav aria-label="Chat" data-tc-rail className="hidden w-[76px] shrink-0 flex-col items-center gap-1.5 bg-[#f0eefb] py-3 lg:flex">
        <button type="button" onClick={() => setDialog({ kind: "status" })} className="mb-2 rounded-full" aria-label={`Your status: ${PRESENCE_LABEL[state.me.presence]}`} title="Set your status"><Avatar id={state.me.id} name={state.me.name} size={40} dot={meDot} /></button>
        {rail.map((r) => <button key={r.id} type="button" onClick={() => setView(r.id)} aria-pressed={view === r.id} data-testid={`tc-rail-${r.id}`}
          className={`relative flex min-h-[56px] w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition ${view === r.id ? "bg-white text-[#5b4fe0] shadow-sm" : "text-slate-600 hover:bg-white/60"}`}>
          {r.icon}{r.label}{r.n > 0 && <span className="absolute right-1 top-1"><Badge n={r.n} /></span>}
        </button>)}
      </nav>

      {/* The list. */}
      <aside data-tc-list className={`${open ? "hidden lg:flex" : "flex"} w-full min-w-0 shrink-0 flex-col border-r border-[#e7e8f0] bg-[#fafafd] lg:w-[300px]`}>
        <div className="flex items-center gap-2 px-4 pb-2 pt-4">
          <button type="button" onClick={() => setDialog({ kind: "status" })} className="rounded-full lg:hidden" aria-label="Set your status"><Avatar id={state.me.id} name={state.me.name} size={34} dot={meDot} /></button>
          <h2 className="flex-1 text-[26px] font-black tracking-tight">{proto ? "Messages" : rail.find((r) => r.id === view)?.label}</h2>
          {/* Which messages ring this phone: the same setting as the hub's Notifications page (components/PluginNotify.tsx). */}
          <button type="button" onClick={() => setDialog({ kind: "notify" })} className={iconBtn} aria-label="Notifications" title="Notifications" data-testid="tc-notify"><Bell className="h-5 w-5" /></button>
          <div className="relative">
            <button type="button" onClick={() => setLookOpen((o) => !o)} className={iconBtn} aria-label="Messenger look" aria-expanded={lookOpen} title="Look" data-testid="tc-look"><Palette className="h-5 w-5" /></button>
            {lookOpen && <div className="absolute right-0 top-11 z-40 w-[280px] max-w-[calc(100vw-2rem)] max-h-[min(70vh,560px)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl" role="menu" aria-label="Messenger look" data-testid="tc-look-menu">
              <p className="px-2.5 pb-1 pt-1.5 text-[11.5px] font-bold uppercase tracking-wide text-slate-500">Look</p>
              {MESSENGER_LOOKS.map((l) => { const c = l.colors; return <button key={l.id} type="button" role="menuitemradio" aria-checked={look === l.id} onClick={() => { setLook(l.id); setLookOpen(false); }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left text-sm ${look === l.id ? "bg-slate-100 font-bold" : "font-semibold hover:bg-slate-50"}`} data-testid={`tc-look-${l.id}`}>
                <span aria-hidden className="relative h-7 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200" style={{ background: c ? c.page : "#ffffff" }}>
                  <span className="absolute inset-y-0 left-0 w-3" style={{ background: c ? (c.rail === "transparent" ? c.page : c.rail) : "#f0eefb" }} />
                  <span className="absolute bottom-1 right-1 h-2 w-4 rounded-full" style={{ background: c ? c.accent : "#6e5ae0" }} />
                </span>
                <span className="min-w-0 flex-1 truncate">{l.label}</span>{look === l.id && <Check className="h-4 w-4 shrink-0" />}
              </button>; })}
            </div>}
          </div>
          {(view === "chat") && <button type="button" onClick={() => setDialog({ kind: "newchat" })} className="inline-grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#6e5ae0] text-white shadow-[0_6px_16px_#6e5ae055] transition hover:bg-[#5b4fe0]" aria-label="New chat" title="New chat" data-testid="tc-new-chat"><Pencil className="h-[18px] w-[18px]" /></button>}
          {view === "teams" && <TeamsMenu onNew={() => setDialog({ kind: "newteam" })} onJoin={() => setDialog({ kind: "join" })} />}
        </div>
        {/* A prototype look: the rail as filter pills, on every screen size (the prototypes' All / Family / Work / Unread row). */}
        {proto && <div className="tc-pills" role="group" aria-label="Show">
          {rail.map((r) => <button key={r.id} type="button" onClick={() => setView(r.id)} aria-pressed={view === r.id} data-testid={`tc-pill-${r.id}`}>
            {r.id === "chat" ? "All chats" : r.label}{r.n > 0 && <span className="tc-pill-n">{r.n}</span>}
          </button>)}
        </div>}
        {/* Phone: the rail as a row. */}
        <div className={`mx-3 mb-3 grid grid-cols-4 gap-1 rounded-2xl bg-[#eef0f6] p-1 lg:hidden ${proto ? "!hidden" : ""}`} data-testid="tc-phone-rail">
          {rail.map((r) => <button key={r.id} type="button" onClick={() => setView(r.id)} aria-pressed={view === r.id} className={`relative flex items-center justify-center gap-1.5 rounded-xl py-2 text-[12.5px] font-bold transition ${view === r.id ? "bg-white text-[#5b4fe0] shadow-[0_1px_4px_#17152b1f]" : "text-slate-600"}`}>
            <span className="[&>svg]:h-4 [&>svg]:w-4">{r.icon}</span>{r.label}{r.n > 0 && <span className="absolute -right-0.5 -top-1"><Badge n={r.n} /></span>}
          </button>)}
        </div>
        <label className="mx-3 mb-2 flex h-11 items-center gap-2 rounded-full border border-[#e7e8f0] bg-white px-4 text-slate-500 focus-within:border-violet-300 focus-within:ring-2 focus-within:ring-violet-100">
          <Search className="h-4 w-4 shrink-0" /><span className="sr-only">Search messages</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages and files" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500" data-testid="tc-search" />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search"><X className="h-4 w-4" /></button>}
        </label>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {found ? <SearchResults found={found} q={q} hub={hub} pick={(c, m) => { setQ(""); pick(c, m); }} />
            : view === "chat" ? <ChatList state={state} open={open} pick={pick} newChat={() => setDialog({ kind: "newchat" })} />
            : view === "teams" ? <TeamList state={state} hub={hub} open={open} pick={pick} closed={closedTeams} toggle={(id) => setClosedTeams((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))}
                manage={(id) => setDialog({ kind: "team", id })} addChannel={(teamId) => setDialog({ kind: "channel", teamId })} newTeam={() => setDialog({ kind: "newteam" })} join={() => setDialog({ kind: "join" })} />
            : view === "activity" ? <ActivityList api={api} pick={pick} reload={load} />
            : <SavedList api={api} pick={pick} hub={hub} />}
        </div>
      </aside>

      {/* The conversation. */}
      <main data-tc-main className={`${open ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
        {where ? <Conversation key={where.conv} proto={proto} api={api} token={token} autoCall={autoCall === where.conv} callStarted={() => setAutoCall(null)} state={state} where={where} focusMsg={focusMsg} back={() => setOpen(null)} reload={load} say={say}
          editTeam={() => where.team && setDialog({ kind: "team", id: where.team.id })} editChannel={() => where.team && setDialog({ kind: "channel", teamId: where.team.id, channelId: where.channelId })} />
          : <Welcome hub={hub} newChat={() => setDialog({ kind: "newchat" })} newTeam={() => setDialog({ kind: "newteam" })} join={() => setDialog({ kind: "join" })} />}
      </main>

      {dialog?.kind === "newchat" && <NewChat api={api} hub={hub} people={state.people} close={() => setDialog(null)} done={(id) => { setDialog(null); setView("chat"); void load().then(() => pick(id)); }} />}
      {dialog?.kind === "newteam" && <NewTeam api={api} hub={hub} close={() => setDialog(null)} done={(t) => { setDialog(null); setView("teams"); void load().then(() => pick(channelConv(t.id, "general"))); }} />}
      {dialog?.kind === "join" && <JoinTeam api={api} close={() => setDialog(null)} done={(t) => { setDialog(null); setView("teams"); void load().then(() => pick(channelConv(t.id, "general"))); say(`You joined ${t.name}.`); }} />}
      {dialog?.kind === "team" && (() => { const t = state.teams.find((x) => x.id === dialog.id); return t ? <ManageTeam api={api} team={t} me={state.me.id} people={state.people} close={() => setDialog(null)} changed={() => void load()} gone={() => { setDialog(null); setOpen(null); void load(); }} say={say} /> : null; })()}
      {dialog?.kind === "channel" && (() => { const t = state.teams.find((x) => x.id === dialog.teamId); return t ? <ChannelDialog api={api} team={t} channelId={dialog.channelId} me={state.me.id} close={() => setDialog(null)} done={(conv) => { setDialog(null); void load().then(() => { if (conv) pick(conv); }); }} /> : null; })()}
      {dialog?.kind === "notify" && <NotifyDialog api={api} state={state} close={() => { setDialog(null); void load(); }} />}
      {dialog?.kind === "status" && <StatusDialog api={api} state={state} close={() => setDialog(null)} done={() => { setDialog(null); void load(); }} />}
      {toast && <div role="status" className="pointer-events-none absolute inset-x-0 bottom-4 z-50 flex justify-center px-4"><span className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-lg">{toast}</span></div>}
    </div>
  );
}

function TeamsMenu({ onNew, onJoin }: { onNew: () => void; onJoin: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="relative">
    <button type="button" onClick={() => setOpen((o) => !o)} className={iconBtn} aria-label="Create or join a team" aria-expanded={open} data-testid="tc-team-menu"><Plus className="h-5 w-5" /></button>
    {open && <div className="absolute right-0 top-11 z-30 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl" onMouseLeave={() => setOpen(false)}>
      <button type="button" onClick={() => { setOpen(false); onNew(); }} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-50"><Plus className="h-4 w-4" />Create a team</button>
      <button type="button" onClick={() => { setOpen(false); onJoin(); }} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-50"><KeyRound className="h-4 w-4" />Join with a code</button>
    </div>}
  </div>;
}

function Row({ active, onClick, icon, title, line, at, sum, muted, testId }: { active: boolean; onClick: () => void; icon: ReactNode; title: string; line?: string; at?: string; sum?: Summary; muted?: boolean; testId?: string }) {
  const unread = sum?.unread ?? 0;
  return <button type="button" onClick={onClick} data-testid={testId} className={`flex w-full min-w-0 items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition ${active ? "bg-[#eeeafe]" : "hover:bg-white active:bg-white"}`}>
    {icon}
    <span className="min-w-0 flex-1">
      <span className="flex items-baseline gap-2"><span className={`min-w-0 flex-1 truncate text-[15px] ${unread ? "font-black" : "font-semibold"} ${active ? "text-[#4c3fb8]" : "text-slate-900"}`}>{title}</span>{at && <span className="shrink-0 text-xs text-slate-500">{when(at)}</span>}</span>
      {line !== undefined && <span className="mt-0.5 flex items-center gap-1.5"><span className={`min-w-0 flex-1 truncate text-[13px] ${unread ? "font-semibold text-slate-700" : "text-slate-500"}`}>{line}</span>{muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="Muted" />}<Badge n={unread} at={sum?.mentioned} /></span>}
    </span>
  </button>;
}

function ChatList({ state, open, pick, newChat }: { state: State; open: string | null; pick: (c: string) => void; newChat: () => void }) {
  const rows = [...state.chats].sort((a, b) => (state.summaries[b.id]?.last?.at ?? b.createdAt).localeCompare(state.summaries[a.id]?.last?.at ?? a.createdAt));
  if (!rows.length) return <Empty icon={<MessageSquare className="h-6 w-6" />} title="No chats yet" text="Message one person or start a group chat." action={<button type="button" onClick={newChat} className={primary}><Pencil className="h-4 w-4" />New chat</button>} />;
  return <div className="space-y-0.5">{rows.map((c) => {
    const sum = state.summaries[c.id], others = c.members.filter((m) => m.id !== state.me.id);
    const icon = others.length === 1 ? <Avatar id={others[0].id} name={others[0].name} size={48} dot={state.presence[others[0].id]} /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#8b7cf6] to-[#5b4fe0] text-white"><Users className="h-5 w-5" /></span>;
    return <Row key={c.id} active={open === c.id} onClick={() => pick(c.id)} icon={icon} title={c.title} line={sum?.last ? `${sum.last.name === state.me.name ? "You" : sum.last.name.split(" ")[0]}: ${sum.last.text}` : "Say hi"} at={sum?.last?.at} sum={sum} muted={state.muted.includes(c.id)} testId="tc-chat-row" />;
  })}</div>;
}

function TeamList({ state, hub, open, pick, closed, toggle, manage, addChannel, newTeam, join }: { state: State; hub: ChatHub; open: string | null; pick: (c: string) => void; closed: string[]; toggle: (id: string) => void; manage: (id: string) => void; addChannel: (id: string) => void; newTeam: () => void; join: () => void }) {
  if (!state.teams.length) return <Empty icon={<Users className="h-6 w-6" />} title={hub === "family" ? "Start FamilyHub first" : "No teams yet"}
    text={hub === "family" ? "Your family's team appears here once you start or join a family in FamilyHub. You can also make your own teams." : "A team is a group with channels, like 7th Grade Team › General. Make one, or join one with its code."}
    action={<div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={newTeam} className={primary}><Plus className="h-4 w-4" />Create a team</button><button type="button" onClick={join} className={ghost}><KeyRound className="h-4 w-4" />Join with a code</button></div>} />;
  return <div className="space-y-1">{state.teams.map((t) => {
    const shut = closed.includes(t.id);
    return <div key={t.id} data-testid="tc-team">
      <div className="group flex items-center gap-1 rounded-xl pr-1 hover:bg-white">
        <button type="button" onClick={() => toggle(t.id)} aria-expanded={!shut} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-2 text-left">
          <TeamMark team={t} /><span className="min-w-0 flex-1 truncate text-[15px] font-extrabold">{t.name}</span>{shut ? <ChevronRight className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
        </button>
        <button type="button" onClick={() => addChannel(t.id)} className={`grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 ${HOVER_ONLY}`} aria-label={`Add a channel to ${t.name}`} title="Add a channel"><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={() => manage(t.id)} className={`grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 ${HOVER_ONLY}`} aria-label={`Manage ${t.name}`} title="Manage team"><MoreHorizontal className="h-4 w-4" /></button>
      </div>
      {!shut && <div className="ml-6 space-y-0.5">{t.channels.map((c) => {
        const conv = channelConv(t.id, c.id), sum = state.summaries[conv], on = open === conv;
        return <button key={c.id} type="button" onClick={() => pick(conv)} data-testid="tc-channel" className={`flex min-h-10 w-full items-center gap-2 rounded-xl px-2.5 text-left text-sm ${on ? "bg-[#eeeafe] font-bold text-[#4c3fb8]" : sum?.unread ? "font-black text-slate-900 hover:bg-white" : "font-medium text-slate-700 hover:bg-white"}`}>
          <Hash className="h-4 w-4 shrink-0 opacity-70" /><span className="min-w-0 flex-1 truncate">{c.name}</span>{state.muted.includes(conv) && <BellOff className="h-3.5 w-3.5 text-slate-400" aria-label="Muted" />}<Badge n={sum?.unread ?? 0} at={sum?.mentioned} />
        </button>;
      })}</div>}
    </div>;
  })}</div>;
}

function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return <div className="flex flex-col items-center px-4 py-10 text-center"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-violet-50 text-violet-700">{icon}</span>
    <p className="mt-3 text-base font-extrabold text-slate-900">{title}</p><p className="mt-1 max-w-xs text-sm leading-6 text-slate-600">{text}</p>{action && <div className="mt-4">{action}</div>}</div>;
}

function Welcome({ hub, newChat, newTeam, join }: { hub: ChatHub; newChat: () => void; newTeam: () => void; join: () => void }) {
  return <div className="grid flex-1 place-items-center p-8"><div className="max-w-md text-center">
    <span className="mx-auto grid h-16 w-16 place-items-center rounded-[1.25rem] bg-gradient-to-br from-[#7c6cf0] to-[#5b4fe0] text-white shadow-lg"><MessageSquare className="h-8 w-8" /></span>
    <h2 className="mt-4 text-2xl font-black">Arise Chat</h2>
    <p className="mt-2 text-[15px] leading-7 text-slate-600">{hub === "work" ? "Chat with your team, share files, run polls, start a meeting and turn any message into a to-do." : hub === "family" ? "Your family's chat, with channels for plans, files, polls and shared to-dos." : "Chat with anyone on Arise: one person or a group, with files, polls and meetings."}</p>
    <div className="mt-5 flex flex-wrap justify-center gap-2"><button type="button" onClick={newChat} className={primary}><Pencil className="h-4 w-4" />New chat</button><button type="button" onClick={newTeam} className={ghost}><Plus className="h-4 w-4" />Create a team</button><button type="button" onClick={join} className={ghost}><KeyRound className="h-4 w-4" />Join a team</button></div>
  </div></div>;
}

function SearchResults({ found, q, hub, pick }: { found: Found[]; q: string; hub: ChatHub; pick: (c: string, m: string) => void }) {
  if (!found.length) return <p className="px-3 py-8 text-center text-sm text-slate-600">Nothing found for “{q.trim()}”.</p>;
  return <div className="space-y-1">{found.map((f) => <button key={`${f.conv}/${f.msg.id}`} type="button" onClick={() => { if (f.hub !== hub) window.location.hash = `#/${f.hub === "work" ? "workhub" : f.hub === "family" ? "familyhub" : "lifehub"}?go=teamchat&c=${encodeURIComponent(f.conv)}&m=${f.msg.id}`; else pick(f.conv, f.msg.id); }}
    className="flex w-full gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white" data-testid="tc-found">
    <Avatar id={f.msg.by} name={f.msg.name} size={32} />
    <span className="min-w-0 flex-1"><span className="flex gap-2 text-xs text-slate-500"><span className="min-w-0 flex-1 truncate font-semibold">{f.where}</span>{when(f.msg.at)}</span><span className="block text-sm font-semibold text-slate-900">{f.msg.name}</span><span className="line-clamp-2 block text-[13px] text-slate-600">{preview(f.msg)}</span></span>
  </button>)}</div>;
}

const ACT_WORD: Record<Activity["kind"], string> = { mention: "mentioned you", reply: "replied to you", reaction: "", added: "", urgent: "sent an urgent message", task: "" };
function ActivityList({ api, pick, reload }: { api: <T>(p: string, m?: string, b?: unknown) => Promise<T>; pick: (c: string, m?: string) => void; reload: () => void }) {
  const [list, setList] = useState<Activity[] | null>(null);
  useEffect(() => { api<{ activity: Activity[] }>("/activity").then((r) => { setList(r.activity); if (r.activity.some((a) => !a.read)) void api("/activity/read", "POST", {}).then(reload); }).catch(() => setList([])); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list) return <div className="grid py-10 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-violet-600" /></div>;
  if (!list.length) return <Empty icon={<ActivityIcon className="h-6 w-6" />} title="Nothing yet" text="When someone @mentions you, replies to you, reacts or gives you a to-do, it shows here." />;
  return <div className="space-y-0.5">{list.map((a) => <button key={a.id} type="button" onClick={() => pick(a.conv, a.msg)} className={`flex w-full gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-white ${a.read ? "" : "bg-violet-50/60"}`} data-testid="tc-activity">
    <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${a.kind === "urgent" ? "bg-rose-100 text-rose-700" : "bg-violet-100 text-violet-700"}`}>{a.kind === "mention" ? <AtSign className="h-4 w-4" /> : a.kind === "reply" ? <Reply className="h-4 w-4" /> : a.kind === "reaction" ? <ThumbsUp className="h-4 w-4" /> : a.kind === "task" ? <ListTodo className="h-4 w-4" /> : a.kind === "urgent" ? <AlertTriangle className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}</span>
    <span className="min-w-0 flex-1 text-sm"><span className="font-bold text-slate-900">{a.by}</span> <span className="text-slate-700">{ACT_WORD[a.kind] || a.text}</span>{ACT_WORD[a.kind] && <span className="mt-0.5 line-clamp-2 block text-[13px] text-slate-600">{a.text}</span>}<span className="mt-0.5 block text-xs text-slate-500">{when(a.at)}</span></span>
  </button>)}</div>;
}

function SavedList({ api, pick, hub }: { api: <T>(p: string, m?: string, b?: unknown) => Promise<T>; pick: (c: string, m?: string) => void; hub: ChatHub }) {
  const [list, setList] = useState<{ conv: string; where: string; hub: ChatHub; msg: Msg }[] | null>(null);
  useEffect(() => { api<{ saved: { conv: string; where: string; hub: ChatHub; msg: Msg }[] }>("/saved").then((r) => setList(r.saved)).catch(() => setList([])); }, [api]);
  if (!list) return <div className="grid py-10 place-items-center"><Loader2 className="h-5 w-5 animate-spin text-violet-600" /></div>;
  if (!list.length) return <Empty icon={<Bookmark className="h-6 w-6" />} title="Nothing saved" text="Save a message from its ⋯ menu to find it here later." />;
  return <SearchResults found={list} q="" hub={hub} pick={pick} />;
}

// ── One conversation ──────────────────────────────────────────────────────────────────────────────
type Api = <T>(p: string, m?: string, b?: unknown) => Promise<T>;
type LiveCall = { id: string; startedAt: string; video: boolean; startedBy: string; people: { id: number; name: string }[] };
type Loaded = { msgs: Msg[]; seq: number; older: boolean; typing: string[]; seenBy: Record<string, number>; presence: Record<string, string>; status: Record<string, string>; pinned: { id: string; name: string; text: string }[]; at: string; call?: LiveCall | null };

function Conversation({ proto = false, api, token, autoCall, callStarted, state, where, focusMsg, back, reload, say, editTeam, editChannel }: { proto?: boolean; api: Api; token: string | null; autoCall: boolean; callStarted: () => void; state: State; where: Where; focusMsg: string | null; back: () => void; reload: () => void; say: (t: string) => void; editTeam: () => void; editChannel: () => void }) {
  const conv = where.conv, me = state.me;
  const enc = encodeURIComponent(conv);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [info, setInfo] = useState<Omit<Loaded, "msgs" | "at"> | null>(null);
  const [tab, setTab] = useState<"chat" | "files" | "notes" | "tasks">("chat");
  const [panel, setPanel] = useState<Panel>(null);
  const [quote, setQuote] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [lit, setLit] = useState<string | null>(focusMsg);
  /** The call you're in, if it's this chat's (lib/activeCall.ts: it carries on across the app), and the call
   *  happening in this chat (from the server). */
  const active = useActiveCall();
  const calling = active && active.conv === conv ? active : null;
  const [live, setLive] = useState<LiveCall | null>(null);
  const since = useRef("");
  const readN = useRef(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const muted = state.muted.includes(conv);
  const isChannel = !!where.team;

  const fetchMsgs = useCallback(async (first = false) => {
    const r = await api<Loaded>(`/c/${enc}/messages${!first && since.current ? `?since=${encodeURIComponent(since.current)}` : ""}`);
    since.current = r.at;
    setMsgs((have) => (first ? r.msgs : mergeMsgs(have, r.msgs)));
    setInfo((prev) => ({ seq: r.seq, older: first ? r.older : prev?.older ?? false, typing: r.typing, seenBy: r.seenBy, presence: r.presence, status: r.status ?? {}, pinned: r.pinned }));
    setLive(r.call ?? null);
  }, [api, enc]);
  useEffect(() => {
    let alive = true;
    void fetchMsgs(true).catch((e) => say(e?.message || "Couldn't load this chat."));
    const t = window.setInterval(() => { if (alive && document.visibilityState === "visible") void fetchMsgs().catch(() => {}); }, 2500);
    return () => { alive = false; window.clearInterval(t); };
  }, [fetchMsgs, say]);
  // Read: everything shown counts as read.
  const lastN = msgs.length ? msgs[msgs.length - 1].n : 0;
  useEffect(() => {
    if (tab !== "chat" || !lastN || lastN <= readN.current || document.visibilityState !== "visible") return;
    readN.current = lastN;
    void api(`/c/${enc}/read`, "POST", { n: lastN }).then(reload).catch(() => {});
  }, [lastN, tab, api, enc, reload]);
  // Stay at the newest message unless scrolled up; a message to show is scrolled to and lit up.
  useEffect(() => {
    const el = listRef.current; if (!el) return;
    if (lit) { const m = el.querySelector(`[data-msg="${lit}"]`); if (m) { m.scrollIntoView({ block: "center" }); window.setTimeout(() => setLit(null), 2500); return; } }
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, lit, tab]);
  const onScroll = () => { const el = listRef.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; };

  const act = async (path: string, body: unknown = {}, method = "POST") => {
    try { const r = await api<{ msg?: Msg }>(`/c/${enc}/messages/${path}`, method, body); if (r.msg) setMsgs((h) => mergeMsgs(h, [r.msg!])); }
    catch (e: any) { say(e?.message || "That didn't work."); }
  };
  const saveToggle = async (m: Msg) => { try { await api("/me", "POST", { save: `${conv}/${m.id}` }); reload(); say(state.saved.includes(`${conv}/${m.id}`) ? "Removed from Saved." : "Saved. Find it under Saved."); } catch (e: any) { say(e?.message); } };
  const makeTask = async (m: Msg) => { try { await api(`/c/${enc}/tasks`, "POST", { title: preview(m).slice(0, 200), fromMsg: m.id }); say("Added to this chat's To-dos."); } catch (e: any) { say(e?.message); } };
  // Meet now (video) and Call (voice): the call opens right here, inside Arise. Joining a call already going on
  // takes the kind it is.
  const openCall = (video: boolean) => {
    const ok = startCall({ token, conv, title: other ? other.name : where.title, me: { id: me.id, name: me.name }, video, isDm: !!other,
      onEnded: (why) => { if (why) say(why); void fetchMsgs().catch(() => {}); } });
    if (!ok) say("You're already in a call. Hang up there first.");
  };
  const meetNow = (video = true) => openCall(live ? live.video : video);
  useEffect(() => { if (autoCall) { callStarted(); openCall(true); } }, [autoCall, callStarted]); // eslint-disable-line react-hooks/exhaustive-deps
  const inThisCall = !!live && live.people.some((p) => p.id === me.id);

  const { roots, replies } = useMemo(() => threads(msgs), [msgs]);
  const seenNames = useMemo(() => {
    if (!where.chat || !info) return "";
    const mine = [...msgs].reverse().find((m) => m.by === me.id && !m.deleted);
    if (!mine || msgs[msgs.length - 1]?.id !== mine.id) return "";
    const who = where.members.filter((m) => m.id !== me.id && (info.seenBy[m.id] ?? 0) >= mine.n).map((m) => m.name.split(" ")[0]);
    return who.length ? (where.members.length === 2 ? "Seen" : `Seen by ${who.join(", ")}`) : "Sent";
  }, [msgs, info, where, me.id]);
  const other = where.chat && where.members.length === 2 ? where.members.find((m) => m.id !== me.id) : undefined;

  return <div className="flex min-h-0 flex-1">
    <section className={`${panel ? "hidden xl:flex" : "flex"} min-w-0 flex-1 flex-col`} aria-label={where.title}>
      <header data-tc-head className="border-b border-[#e7e8f0] bg-white/90 px-3 pt-3 backdrop-blur sm:px-5">
        <div className="flex items-center gap-2">
          <button type="button" onClick={back} className={`${iconBtn} lg:hidden`} aria-label="Back to the list"><ArrowLeft className="h-5 w-5" /></button>
          {where.team ? <TeamMark team={where.team} size={36} /> : other ? <Avatar id={other.id} name={other.name} size={36} dot={info?.presence[other.id]} /> : <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-200 text-slate-700"><Users className="h-5 w-5" /></span>}
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-1 truncate text-[17px] font-black">{where.team && <Hash className="h-4 w-4 shrink-0 text-slate-500" />}{where.title}</h1>
            <p className="truncate text-[13px] text-slate-600">{other && info ? `${DOT_LABEL[info.presence[other.id]] ?? "Offline"}${info.status[other.id] ? ` · ${info.status[other.id]}` : ""}` : where.sub}</p>
          </div>
          <button type="button" onClick={() => meetNow(false)} className={iconBtn} aria-label={other ? `Call ${other.name}` : "Start a voice call"} title="Voice call" data-testid="tc-voice"><Phone className="h-5 w-5" /></button>
          <span className="hidden sm:block"><button type="button" onClick={() => meetNow(true)} className={ghost} data-testid="tc-meet"><Video className="h-4 w-4" />Meet now</button></span>
          <span className="sm:hidden"><button type="button" onClick={() => meetNow(true)} className={iconBtn} aria-label="Meet now (video call)"><Video className="h-5 w-5" /></button></span>
          <span className="hidden items-center sm:flex">
            <button type="button" onClick={() => setPanel({ kind: "catchup" })} className={iconBtn} aria-label="Catch me up (Arise AI)" title="Catch me up" data-testid="tc-catchup"><Sparkles className="h-5 w-5" /></button>
            <button type="button" onClick={() => setPanel({ kind: "people" })} className={iconBtn} aria-label="People" title="People"><Users className="h-5 w-5" /></button>
          </span>
          <ConvMenu onCatchUp={() => setPanel({ kind: "catchup" })} onPeople={() => setPanel({ kind: "people" })} muted={muted} isChannel={isChannel} isDm={!!where.chat?.id.startsWith("dm-")}
            onMute={async () => { await api("/me", "POST", { mute: conv }); reload(); say(muted ? "Notifications on." : "Muted. You'll still hear about @mentions and urgent messages."); }}
            onPinned={() => setPanel({ kind: "pinned" })} onTeam={editTeam} onChannel={editChannel}
            onRename={async () => { const n = window.prompt("Name this group chat", where.chat?.name || ""); if (n !== null) { try { await api(`/chats/${conv}`, "PATCH", { name: n }); reload(); } catch (e: any) { say(e?.message); } } }}
            onLeave={async () => { if (!window.confirm("Leave this chat? You can be added back.")) return; try { await api(`/chats/${conv}/members/me`, "DELETE"); back(); reload(); } catch (e: any) { say(e?.message); } }} />
        </div>
        <div role="tablist" className="my-2 flex gap-1 overflow-x-auto rounded-full bg-[#eef0f6] p-1 [scrollbar-width:none] sm:inline-flex">
          {(["chat", "files", "notes", "tasks"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} data-testid={`tc-tab-${t}`}
            className={`flex-1 whitespace-nowrap rounded-full px-4 py-1.5 text-[13.5px] transition sm:flex-none ${tab === t ? "bg-white font-extrabold text-[#4c3fb8] shadow-[0_1px_4px_#17152b1f]" : "font-semibold text-slate-600 hover:text-slate-900"}`}>{t === "chat" ? (isChannel ? "Posts" : "Chat") : t === "tasks" ? "To-dos" : t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
      </header>
      {live && !calling && !inThisCall && <div className="flex items-center gap-3 border-b border-emerald-100 bg-emerald-50 px-4 py-2.5 sm:px-5" data-testid="tc-live-call">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#22a06b] text-white">{live.video ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}</span>
        <span className="min-w-0 flex-1 text-[14px] text-emerald-900"><b>{live.video ? "Video call" : "Call"} going on</b> · {live.people.map((p) => p.name.split(" ")[0]).join(", ") || "starting"}</span>
        <button type="button" onClick={() => meetNow(live.video)} className={`${btn} bg-[#22a06b] text-white hover:bg-[#1c8a5c]`} data-testid="tc-join-call">Join</button>
      </div>}
      {tab === "chat" ? <>
        {proto && <button type="button" onClick={() => setPanel({ kind: "catchup" })} className="tc-catchup-bar" data-testid="tc-catchup-bar">
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden /><span><b>Catch up:</b> Arise AI sums up what you missed in this chat.</span>
        </button>}
        {info?.pinned.length ? <button type="button" onClick={() => setPanel({ kind: "pinned" })} className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-5 py-2 text-left text-[13px] text-amber-900" data-testid="tc-pinned-bar">
          <Pin className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1 truncate"><b>{info.pinned[info.pinned.length - 1].name}:</b> {info.pinned[info.pinned.length - 1].text}</span>{info.pinned.length > 1 && <span className="font-bold">{info.pinned.length} pinned</span>}
        </button> : null}
        <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-3 py-2 sm:px-5" data-testid="tc-messages">
          {info?.older && <div className="py-2 text-center"><button type="button" className={ghost} onClick={async () => { const r = await api<Loaded>(`/c/${enc}/messages?before=${msgs[0]?.n ?? 0}`); stick.current = false; setMsgs((h) => mergeMsgs(h, r.msgs)); setInfo((i) => (i ? { ...i, older: r.older } : i)); }}>Show older messages</button></div>}
          {!msgs.length && info && <Empty icon={<MessageSquare className="h-6 w-6" />} title={isChannel ? "Start a conversation" : "Say hi"} text={isChannel ? "Post something for the whole team. Use @ to mention someone, and add a subject for a big announcement." : "Messages, files, polls and meetings all go here."} />}
          {roots.map((m, i) => {
            const prev = roots[i - 1], newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString();
            const together = !newDay && prev && prev.by === m.by && !m.subject && !prev.deleted && Date.parse(m.at) - Date.parse(prev.at) < 5 * 60_000 && !(replies.get(prev.id)?.length);
            return <div key={m.id}>
              {newDay && <div className="my-4 flex justify-center"><span className="rounded-full bg-[#eef0f6] px-3 py-1 text-[12px] font-bold text-slate-600">{dayLabel(m.at)}</span></div>}
              <MessageView bubble={!isChannel} group={where.members.length > 2} m={m} me={me.id} members={where.members} together={!!together} lit={lit === m.id} replies={replies.get(m.id) ?? []} saved={state.saved.includes(`${conv}/${m.id}`)} api={api} conv={conv}
                onReact={(r) => void act(`${m.id}/react`, { reaction: r })} onThread={() => setPanel({ kind: "thread", id: m.id })} onQuote={() => setQuote(m)} onEdit={() => setEditing(m)}
                onDelete={() => { if (window.confirm("Delete this message?")) void act(m.id, {}, "DELETE"); }} onPin={() => void act(`${m.id}/pin`)} onSave={() => void saveToggle(m)} onTask={() => void makeTask(m)}
                onVote={(o) => void act(`${m.id}/vote`, { option: o })} onClosePoll={() => void act(`${m.id}/vote`, { close: true })}
                liveCall={live?.id ?? null} onJoinCall={(v) => meetNow(v)} />
            </div>;
          })}
          {seenNames && <p className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-500" data-testid="tc-seen"><CheckCheck className="h-3.5 w-3.5" />{seenNames}</p>}
        </div>
        {info?.typing.length ? <p className="px-5 pb-1 text-xs font-semibold text-slate-500" aria-live="polite">{info.typing.join(", ")} {info.typing.length === 1 ? "is" : "are"} typing…</p> : null}
        <Composer api={api} conv={conv} members={where.members} me={me.id} isChannel={isChannel} quote={quote} clearQuote={() => setQuote(null)} editing={editing} doneEditing={() => setEditing(null)}
          sent={(m) => { stick.current = true; setMsgs((h) => mergeMsgs(h, [m])); reload(); }} say={say} placeholder={isChannel ? `Post in ${where.title}` : `Message ${where.title}`} />
      </> : tab === "files" ? <FilesTab api={api} conv={conv} />
        : tab === "notes" ? <NotesTab api={api} conv={conv} say={say} />
        : <TasksTab api={api} conv={conv} members={where.members} me={me.id} say={say} />}
    </section>
    {panel && <aside className="flex w-full min-w-0 flex-col border-l border-[#e7e8f0] bg-[#fafafd] xl:w-[360px] xl:shrink-0" aria-label="Details">
      <div className="flex items-center gap-2 border-b border-[#e7e8f0] px-4 py-3">
        <h2 className="flex-1 text-base font-black">{panel.kind === "thread" ? "Thread" : panel.kind === "people" ? `People · ${where.members.length}` : panel.kind === "pinned" ? "Pinned" : "Catch me up"}</h2>
        <button type="button" onClick={() => setPanel(null)} className={iconBtn} aria-label="Close"><X className="h-5 w-5" /></button>
      </div>
      {panel.kind === "thread" ? (() => {
        const root = msgs.find((m) => m.id === panel.id);
        if (!root) return <p className="p-4 text-sm text-slate-600">That message isn't here any more.</p>;
        return <>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <MessageView m={root} me={me.id} members={where.members} together={false} lit={false} replies={[]} saved={state.saved.includes(`${conv}/${root.id}`)} api={api} conv={conv} inThread
              onReact={(r) => void act(`${root.id}/react`, { reaction: r })} onThread={() => {}} onQuote={() => setQuote(root)} onEdit={() => setEditing(root)} onDelete={() => { if (window.confirm("Delete this message?")) void act(root.id, {}, "DELETE"); }}
              onPin={() => void act(`${root.id}/pin`)} onSave={() => void saveToggle(root)} onTask={() => void makeTask(root)} onVote={(o) => void act(`${root.id}/vote`, { option: o })} onClosePoll={() => void act(`${root.id}/vote`, { close: true })} />
            <p className="my-2 border-t border-slate-200 pt-2 text-xs font-bold uppercase tracking-wide text-slate-500">{(replies.get(root.id) ?? []).length} {(replies.get(root.id) ?? []).length === 1 ? "reply" : "replies"}</p>
            {(replies.get(root.id) ?? []).map((r) => <MessageView key={r.id} m={r} me={me.id} members={where.members} together={false} lit={false} replies={[]} saved={state.saved.includes(`${conv}/${r.id}`)} api={api} conv={conv} inThread
              onReact={(x) => void act(`${r.id}/react`, { reaction: x })} onThread={() => {}} onQuote={() => {}} onEdit={() => setEditing(r)} onDelete={() => { if (window.confirm("Delete this reply?")) void act(r.id, {}, "DELETE"); }}
              onPin={() => void act(`${r.id}/pin`)} onSave={() => void saveToggle(r)} onTask={() => void makeTask(r)} onVote={() => {}} onClosePoll={() => {}} />)}
          </div>
          <Composer api={api} conv={conv} members={where.members} me={me.id} isChannel={false} replyTo={root.id} quote={null} clearQuote={() => {}} editing={null} doneEditing={() => {}} sent={(m) => { setMsgs((h) => mergeMsgs(h, [m])); reload(); }} say={say} placeholder="Reply" compact />
        </>;
      })()
        : panel.kind === "people" ? <PeoplePanel where={where} info={info} me={me.id} api={api} reload={reload} say={say} editTeam={editTeam} />
        : panel.kind === "pinned" ? <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">{msgs.filter((m) => m.pinned && !m.deleted).length ? msgs.filter((m) => m.pinned && !m.deleted).map((m) =>
            <button key={m.id} type="button" onClick={() => { setLit(m.id); setPanel(null); setTab("chat"); }} className="block w-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm"><b>{m.name}</b> · <span className="text-xs text-slate-600">{when(m.at)}</span><span className="mt-1 line-clamp-3 block text-slate-800">{preview(m)}</span></button>)
            : <p className="p-2 text-sm text-slate-600">Nothing pinned. Pin a message from its ⋯ menu so everyone can find it.</p>}</div>
        : <CatchUp api={api} conv={conv} />}
    </aside>}
    {/* The call screen itself is components/CallHost.tsx, for the whole app. */}
  </div>;
}

function ConvMenu({ onCatchUp, onPeople, muted, isChannel, isDm, onMute, onPinned, onTeam, onChannel, onRename, onLeave }: { onCatchUp: () => void; onPeople: () => void; muted: boolean; isChannel: boolean; isDm: boolean; onMute: () => void; onPinned: () => void; onTeam: () => void; onChannel: () => void; onRename: () => void; onLeave: () => void }) {
  const [open, setOpen] = useState(false);
  const item = "flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-50";
  return <div className="relative">
    <button type="button" onClick={() => setOpen((o) => !o)} className={iconBtn} aria-label="More" aria-expanded={open} data-testid="tc-conv-menu"><MoreHorizontal className="h-5 w-5" /></button>
    {open && <div className="absolute right-0 top-11 z-40 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl" onClick={() => setOpen(false)}>
      <button type="button" className={item} onClick={onCatchUp}><Sparkles className="h-4 w-4" />Catch me up</button>
      <button type="button" className={item} onClick={onPeople}><Users className="h-4 w-4" />People</button>
      <button type="button" className={item} onClick={onMute}>{muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}{muted ? "Turn notifications on" : "Mute"}</button>
      <button type="button" className={item} onClick={onPinned}><Pin className="h-4 w-4" />Pinned messages</button>
      {isChannel ? <>
        <button type="button" className={item} onClick={onChannel}><Pencil className="h-4 w-4" />Edit channel</button>
        <button type="button" className={item} onClick={onTeam}><Users className="h-4 w-4" />Manage team</button>
      </> : <>
        {!isDm && <button type="button" className={item} onClick={onRename}><Pencil className="h-4 w-4" />Name this chat</button>}
        <button type="button" className={`${item} text-rose-600`} onClick={onLeave}><LogOut className="h-4 w-4" />{isDm ? "Hide this chat" : "Leave chat"}</button>
      </>}
    </div>}
  </div>;
}

export function MessageView({ m, me, members, together, lit, replies, saved, api, conv, inThread = false, bubble = false, group = false, onReact, onThread, onQuote, onEdit, onDelete, onPin, onSave, onTask, onVote, onClosePoll, liveCall = null, onJoinCall }: {
  m: Msg; me: number; members: Member[]; together: boolean; lit: boolean; replies: Msg[]; saved: boolean; api: Api; conv: string; inThread?: boolean;
  /** A chat (not a channel's posts): messages as bubbles, mine on the right. `group`: show who wrote each run. */ bubble?: boolean; group?: boolean;
  onReact: (r: Reaction) => void; onThread: () => void; onQuote: () => void; onEdit: () => void; onDelete: () => void; onPin: () => void; onSave: () => void; onTask: () => void; onVote: (o: number) => void; onClosePoll: () => void;
  /** The call happening in this chat now (a "call started" line for it gets a Join button), and how to join. */
  liveCall?: string | null; onJoinCall?: (video: boolean) => void;
}) {
  const [menu, setMenu] = useState<null | "react" | "more">(null);
  const [tapped, setTapped] = useState(false);
  const mine = m.by === me;
  const html = useMemo(() => msgHtml(m.text, members), [m.text, members]);
  const repliers = [...new Map(replies.map((r) => [r.by, r])).values()].slice(0, 4);
  // A call line: "Video call started" (with Join while it's on), "Call ended · 12 min", "Missed call".
  if (m.call) {
    const on = m.call.kind === "started" && liveCall === m.call.callId;
    return <div data-msg={m.id} className="my-2 flex justify-center" data-testid="tc-call-line">
      <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${m.call.missed ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
        {m.call.video ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
        {callLine(m.call)}{m.call.kind === "started" ? ` by ${m.name.split(" ")[0]}` : ""} · {time(m.at)}
        {on && onJoinCall && <button type="button" onClick={() => onJoinCall(m.call!.video)} className="ml-1 rounded-full bg-[#22a06b] px-3 py-0.5 text-xs font-bold text-white">Join</button>}
      </span>
    </div>;
  }
  if (m.deleted) return <div data-msg={m.id} className={`flex gap-3 ${together ? "pl-12" : "pt-2"} py-1`}>{!together && <Avatar id={m.by} name={m.name} size={36} />}<p className="text-sm italic text-slate-500">This message was deleted.</p></div>;
  const item = "flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-semibold hover:bg-slate-50";
  // A meeting: Join while a call is on in this chat, or for one set for later today or after. One started some time ago
  // with no call going is history: a quiet card with when it was, no Join (old ones piled up with a Join each).
  const meetAt = m.meeting?.at ? Date.parse(m.meeting.at) : NaN;
  const meetOpen = !!m.meeting && (!!liveCall || (Number.isFinite(meetAt) && meetAt > Date.now() - 2 * 3600_000));
  const meetingCard = m.meeting ? <div className={`mt-1.5 flex max-w-md items-center gap-3 rounded-2xl border p-3 ${meetOpen ? "border-violet-200 bg-violet-50" : "border-slate-200 bg-white"}`} data-testid="tc-meeting">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${meetOpen ? "bg-[#6e5ae0] text-white" : "bg-slate-100 text-slate-500"}`}><Video className="h-5 w-5" /></span>
    <span className="min-w-0 flex-1"><span className="block truncate font-bold text-slate-900">{m.meeting.title}</span><span className="block text-xs text-slate-600">{Number.isFinite(meetAt) ? new Date(meetAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : liveCall ? "Going on now" : `Started ${time(m.at)}`}</span></span>
    {meetOpen && onJoinCall && <button type="button" onClick={() => onJoinCall(true)} className={primary} data-testid="tc-meeting-join">Join</button>}
  </div> : null;
  // On a touch screen, tapping a message (not a link or button in it) shows its actions.
  const tap = (e: { target: EventTarget }) => { if (!(e.target as HTMLElement).closest("a,button,input,textarea,img")) setTapped((t) => !t); };
  const actions = <>
    <div className={`absolute -top-3 ${mine && bubble ? "left-2" : "right-2"} z-10 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 shadow-md transition ${tapped || menu ? "opacity-100" : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"}`}>
      <button type="button" onClick={() => setMenu(menu === "react" ? null : "react")} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="React"><Smile className="h-4 w-4" /></button>
      {!inThread && <button type="button" onClick={onThread} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Reply in thread"><Reply className="h-4 w-4" /></button>}
      <button type="button" onClick={() => setMenu(menu === "more" ? null : "more")} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="More actions" data-testid="tc-msg-more"><MoreHorizontal className="h-4 w-4" /></button>
    </div>
    {menu === "react" && <div className={`absolute -top-12 ${mine && bubble ? "left-2" : "right-2"} z-20 flex gap-0.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl`} onMouseLeave={() => setMenu(null)}>
      {REACTIONS.map((r) => <button key={r} type="button" onClick={() => { onReact(r); setMenu(null); }} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" style={{ color: REACT_ICON[r].color }} aria-label={REACTION_LABEL[r]} title={REACTION_LABEL[r]}>{REACT_ICON[r].icon}</button>)}
    </div>}
    {menu === "more" && <div className={`absolute ${mine && bubble ? "left-2" : "right-2"} top-7 z-20 w-52 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl`} onMouseLeave={() => setMenu(null)} onClick={() => setMenu(null)}>
      {!inThread && <button type="button" className={item} onClick={onQuote}><Quote className="h-4 w-4" />Quote in reply</button>}
      {mine && <button type="button" className={item} onClick={onEdit}><Pencil className="h-4 w-4" />Edit</button>}
      <button type="button" className={item} onClick={onPin}>{m.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}{m.pinned ? "Unpin" : "Pin for everyone"}</button>
      <button type="button" className={item} onClick={onSave}>{saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{saved ? "Unsave" : "Save"}</button>
      <button type="button" className={item} onClick={onTask}><ListTodo className="h-4 w-4" />Make a to-do</button>
      {m.text && <button type="button" className={item} onClick={() => void navigator.clipboard?.writeText(m.text)}><Copy className="h-4 w-4" />Copy text</button>}
      {mine && <button type="button" className={`${item} text-rose-600`} onClick={onDelete}><Trash2 className="h-4 w-4" />Delete</button>}
    </div>}
  </>;
  const reactionRow = Object.keys(m.reactions).length > 0 && <div className={`mt-1 flex flex-wrap gap-1.5 ${mine && bubble ? "justify-end" : ""}`}>{REACTIONS.filter((r) => m.reactions[r]?.length).map((r) => {
    const who = m.reactions[r]!, minei = who.includes(me);
    return <button key={r} type="button" onClick={() => onReact(r)} aria-pressed={minei} title={who.map((id) => members.find((x) => x.id === id)?.name.split(" ")[0] ?? "Someone").join(", ")}
      className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-bold ${minei ? "border-violet-300 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-700"}`}>
      <span style={{ color: REACT_ICON[r].color }} className="[&>svg]:h-3.5 [&>svg]:w-3.5">{REACT_ICON[r].icon}</span>{who.length}<span className="sr-only"> {REACTION_LABEL[r]}</span></button>;
  })}</div>;
  // A chat: bubbles. Mine on the right in the app's violet; theirs on the left in grey, with their picture on the first of a run.
  if (bubble && !inThread) {
    const hasBody = !!(m.text || m.subject || m.quote);
    return <div data-msg={m.id} onClick={tap} className={`group relative flex items-end gap-2 px-1 ${together ? "pt-0.5" : "pt-3"} ${mine ? "justify-end" : ""} ${lit ? "rounded-2xl bg-amber-50 ring-2 ring-amber-200" : ""}`} data-testid="tc-msg" data-bubble={mine ? "mine" : "theirs"}>
      {!mine && (together ? <span className="w-8 shrink-0" /> : <Avatar id={m.by} name={m.name} size={32} />)}
      <div className={`flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%] ${mine ? "items-end" : "items-start"}`}>
        {!together && !mine && group && <span className="mb-0.5 ml-3 text-[12px] font-bold text-slate-500">{m.name.split(" ")[0]}</span>}
        {m.important && <span className={`mb-1 inline-flex items-center gap-1 rounded-full px-2 text-[11px] font-black uppercase ${m.important === "urgent" ? "bg-rose-600 text-white" : "bg-rose-100 text-rose-700"}`}><AlertTriangle className="h-3 w-3" />{m.important}</span>}
        {hasBody && <div className={`max-w-full px-3.5 py-2 text-[15px] leading-[1.45] ${mine ? "rounded-[20px] rounded-br-[6px] bg-[#6e5ae0] text-white [&_a]:!text-white [&_.tc-mention]:!bg-white/20 [&_.tc-mention]:!text-white" : "rounded-[20px] rounded-bl-[6px] bg-[#eef0f6] text-slate-900"}`} data-testid="tc-bubble">
          {m.subject && <p className="font-black">{m.subject}</p>}
          {m.quote && <div className={`mb-1 rounded-xl border-l-4 px-2.5 py-1 text-[13px] ${mine ? "border-white/60 bg-white/15" : "border-violet-300 bg-white"}`}><b>{m.quote.name}</b><span className="line-clamp-2 block">{m.quote.text}</span></div>}
          {m.text && <div className={TEXT} dangerouslySetInnerHTML={{ __html: html }} />}
        </div>}
        {m.files.length > 0 && <div className={`mt-1 flex flex-wrap gap-2 ${mine ? "justify-end" : ""}`}>{m.files.map((f) => <FileChip key={f.id} f={f} api={api} conv={conv} />)}</div>}
        {m.poll && <PollCard poll={m.poll} me={me} mine={mine} onVote={onVote} onClose={onClosePoll} />}
        {m.meeting && meetingCard}
        {reactionRow}
        {replies.length > 0 && <button type="button" onClick={onThread} className="mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12.5px] font-bold text-violet-700 hover:bg-violet-50" data-testid="tc-replies"><Reply className="h-3.5 w-3.5" />{replies.length} {replies.length === 1 ? "reply" : "replies"}</button>}
        <span className={`mt-0.5 px-2 text-[11px] text-slate-400 ${together ? "hidden group-hover:block" : ""}`}>{time(m.at)}{m.editedAt ? " · Edited" : ""}{m.pinned ? " · Pinned" : ""}</span>
      </div>
      {actions}
    </div>;
  }
  return <div data-msg={m.id} onClick={tap} className={`group relative flex gap-3 rounded-xl px-2 transition ${together ? "py-0.5" : "pt-2.5 pb-1"} ${lit ? "bg-amber-50 ring-2 ring-amber-200" : m.important === "urgent" ? "bg-rose-50/60" : "hover:bg-slate-50"}`} data-testid="tc-msg">
    {together ? <span className="w-9 shrink-0 pt-1 text-right text-[10px] text-slate-400 opacity-0 group-hover:opacity-100">{time(m.at)}</span> : <Avatar id={m.by} name={m.name} size={36} />}
    <div className="min-w-0 flex-1">
      {!together && <div className="flex flex-wrap items-baseline gap-x-2"><span className="text-[15px] font-bold text-slate-900">{m.name}</span><span className="text-xs text-slate-500">{time(m.at)}</span>
        {m.editedAt && <span className="text-xs text-slate-500">Edited</span>}{m.pinned && <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-700"><Pin className="h-3 w-3" />Pinned</span>}
        {m.important && <span className={`inline-flex items-center gap-1 rounded-full px-2 text-[11px] font-black uppercase ${m.important === "urgent" ? "bg-rose-600 text-white" : "bg-rose-100 text-rose-700"}`}><AlertTriangle className="h-3 w-3" />{m.important}</span>}
        {saved && <BookmarkCheck className="h-3.5 w-3.5 text-violet-600" aria-label="Saved" />}</div>}
      {m.subject && <h3 className="mt-0.5 text-lg font-black leading-snug text-slate-900">{m.subject}</h3>}
      {m.quote && <div className="mt-1 rounded-lg border-l-4 border-violet-300 bg-violet-50/60 px-3 py-1.5 text-[13px] text-slate-700"><b>{m.quote.name}</b><span className="line-clamp-2 block">{m.quote.text}</span></div>}
      {m.text && <div className={`mt-0.5 text-[15px] leading-6 text-slate-800 ${TEXT}`} dangerouslySetInnerHTML={{ __html: html }} />}
      {together && m.editedAt && <span className="text-xs text-slate-500">Edited</span>}
      {m.files.length > 0 && <div className="mt-1.5 flex flex-wrap gap-2">{m.files.map((f) => <FileChip key={f.id} f={f} api={api} conv={conv} />)}</div>}
      {m.poll && <PollCard poll={m.poll} me={me} mine={mine} onVote={onVote} onClose={onClosePoll} />}
      {m.meeting && meetingCard}
      {Object.keys(m.reactions).length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{REACTIONS.filter((r) => m.reactions[r]?.length).map((r) => {
        const who = m.reactions[r]!, minei = who.includes(me);
        return <button key={r} type="button" onClick={() => onReact(r)} aria-pressed={minei} title={who.map((id) => members.find((x) => x.id === id)?.name.split(" ")[0] ?? "Someone").join(", ")}
          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs font-bold ${minei ? "border-violet-300 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-700"}`}>
          <span style={{ color: REACT_ICON[r].color }} className="[&>svg]:h-3.5 [&>svg]:w-3.5">{REACT_ICON[r].icon}</span>{who.length}<span className="sr-only"> {REACTION_LABEL[r]}</span></button>;
      })}</div>}
      {!inThread && replies.length > 0 && <button type="button" onClick={onThread} className="mt-1.5 inline-flex items-center gap-2 rounded-lg py-1 pr-2 text-sm font-bold text-violet-700 hover:bg-violet-50" data-testid="tc-replies">
        <span className="flex pl-1.5">{repliers.map((r) => <span key={r.id} className="-ml-1.5 rounded-full ring-2 ring-white"><Avatar id={r.by} name={r.name} size={22} /></span>)}</span>{replies.length} {replies.length === 1 ? "reply" : "replies"}<span className="font-medium text-slate-500">· {when(replies[replies.length - 1].at)}</span></button>}
      {!inThread && !replies.length && !together && m.subject && <button type="button" onClick={onThread} className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-violet-700"><Reply className="h-4 w-4" />Reply</button>}
    </div>
    {/* Actions: on hover with a mouse, always there on a touch screen. */}
    <div className={`absolute -top-3 right-2 z-10 flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 shadow-md transition ${tapped || menu ? "opacity-100" : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"}`}>
      <button type="button" onClick={() => setMenu(menu === "react" ? null : "react")} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="React"><Smile className="h-4 w-4" /></button>
      {!inThread && <button type="button" onClick={onThread} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Reply in thread"><Reply className="h-4 w-4" /></button>}
      <button type="button" onClick={() => setMenu(menu === "more" ? null : "more")} className="grid h-8 w-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="More actions" data-testid="tc-msg-more"><MoreHorizontal className="h-4 w-4" /></button>
    </div>
    {menu === "react" && <div className="absolute -top-12 right-2 z-20 flex gap-0.5 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl" onMouseLeave={() => setMenu(null)}>
      {REACTIONS.map((r) => <button key={r} type="button" onClick={() => { onReact(r); setMenu(null); }} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" style={{ color: REACT_ICON[r].color }} aria-label={REACTION_LABEL[r]} title={REACTION_LABEL[r]}>{REACT_ICON[r].icon}</button>)}
    </div>}
    {menu === "more" && <div className="absolute right-2 top-7 z-20 w-52 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl" onMouseLeave={() => setMenu(null)} onClick={() => setMenu(null)}>
      {!inThread && <button type="button" className={item} onClick={onQuote}><Quote className="h-4 w-4" />Quote in reply</button>}
      {mine && <button type="button" className={item} onClick={onEdit}><Pencil className="h-4 w-4" />Edit</button>}
      <button type="button" className={item} onClick={onPin}>{m.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}{m.pinned ? "Unpin" : "Pin for everyone"}</button>
      <button type="button" className={item} onClick={onSave}>{saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}{saved ? "Unsave" : "Save"}</button>
      <button type="button" className={item} onClick={onTask}><ListTodo className="h-4 w-4" />Make a to-do</button>
      {m.text && <button type="button" className={item} onClick={() => void navigator.clipboard?.writeText(m.text)}><Copy className="h-4 w-4" />Copy text</button>}
      {mine && <button type="button" className={`${item} text-rose-600`} onClick={onDelete}><Trash2 className="h-4 w-4" />Delete</button>}
    </div>}
  </div>;
}

const urlCache = new Map<string, { url: string; at: number }>();
function FileChip({ f, api, conv }: { f: ChatFile; api: Api; conv: string }) {
  const [img, setImg] = useState<string | null>(null);
  const key = `${conv}/${f.id}`;
  const get = useCallback(async () => {
    const c = urlCache.get(key);
    if (c && Date.now() - c.at < 45 * 60_000) return c.url;
    const r = await api<{ url: string }>(`/c/${encodeURIComponent(conv)}/files/${f.id}`);
    urlCache.set(key, { url: r.url, at: Date.now() });
    return r.url;
  }, [api, conv, f.id, key]);
  useEffect(() => { if (isImage(f)) void get().then(setImg).catch(() => {}); }, [f, get]);
  const openIt = async () => { try { window.open(await get(), "_blank", "noopener"); } catch { /* shown as is */ } };
  if (isImage(f) && img) return <button type="button" onClick={() => void openIt()} className="overflow-hidden rounded-xl border border-slate-200"><img src={img} alt={f.name} className="max-h-60 max-w-[min(100%,320px)] object-cover" /></button>;
  return <button type="button" onClick={() => void openIt()} className="flex max-w-xs items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50" data-testid="tc-file">
    <span className="grid h-10 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><FileText className="h-5 w-5" /></span>
    <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900">{f.name}</span><span className="block text-xs text-slate-500">{fileSize(f.size)}</span></span><Download className="h-4 w-4 shrink-0 text-slate-500" />
  </button>;
}

function PollCard({ poll, me, mine, onVote, onClose }: { poll: NonNullable<Msg["poll"]>; me: number; mine: boolean; onVote: (o: number) => void; onClose: () => void }) {
  const total = new Set(poll.votes.flat()).size;
  return <div className="mt-1.5 max-w-md rounded-2xl border border-slate-200 bg-white p-3" data-testid="tc-poll">
    <p className="flex items-center gap-2 font-bold text-slate-900"><BarChart3 className="h-4 w-4 text-violet-600" />{poll.question}</p>
    <div className="mt-2 space-y-1.5">{poll.options.map((o, i) => {
      const n = poll.votes[i]?.length ?? 0, mineV = poll.votes[i]?.includes(me), pct = total ? Math.round((n / total) * 100) : 0;
      return <button key={i} type="button" disabled={poll.closed} onClick={() => onVote(i)} aria-pressed={!!mineV} className={`relative block w-full overflow-hidden rounded-xl border px-3 py-2 text-left text-sm ${mineV ? "border-violet-400" : "border-slate-200"} disabled:cursor-default`}>
        <span className="absolute inset-y-0 left-0 bg-violet-100" style={{ width: `${pct}%` }} aria-hidden="true" />
        <span className="relative flex items-center gap-2 font-semibold">{mineV && <Check className="h-4 w-4 text-violet-700" />}<span className="flex-1">{o}</span><span className="text-xs text-slate-600">{n} · {pct}%</span></span>
      </button>;
    })}</div>
    <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">{total} {total === 1 ? "vote" : "votes"}{poll.multi ? " · pick any" : ""}{poll.closed ? " · closed" : ""}{mine && <button type="button" onClick={onClose} className="ml-auto font-bold text-violet-700">{poll.closed ? "Reopen" : "Close poll"}</button>}</p>
  </div>;
}

function Composer({ api, conv, members, me, isChannel, replyTo, quote, clearQuote, editing, doneEditing, sent, say, placeholder, compact = false }: {
  api: Api; conv: string; members: Member[]; me: number; isChannel: boolean; replyTo?: string; quote: Msg | null; clearQuote: () => void; editing: Msg | null; doneEditing: () => void;
  sent: (m: Msg) => void; say: (t: string) => void; placeholder: string; compact?: boolean;
}) {
  const enc = encodeURIComponent(conv);
  const [text, setText] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [important, setImportant] = useState<"" | "important" | "urgent">("");
  const [files, setFiles] = useState<ChatFile[]>([]);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState<null | "poll" | "later" | "ai" | "more" | "meeting">(null);
  const [scheduled, setScheduled] = useState<{ id: string; sendAt: string; text: string }[]>([]);
  const [undo, setUndo] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const fileIn = useRef<HTMLInputElement | null>(null);
  const typed = useRef(0);
  useEffect(() => { if (editing) { setText(editing.text); setSubject(editing.subject ?? null); box.current?.focus(); } }, [editing]);
  useEffect(() => { if (quote) box.current?.focus(); }, [quote]);
  useEffect(() => { if (!compact) void api<{ scheduled: typeof scheduled }>(`/c/${enc}/scheduled`).then((r) => setScheduled(r.scheduled)).catch(() => {}); }, [api, enc, compact]);
  // @ suggestions: the word being typed after an @.
  const caret = box.current?.selectionStart ?? text.length;
  const at = /(^|\s)@([\p{L}'-]{0,24})$/u.exec(text.slice(0, caret));
  const sugg = at ? [...(isChannel ? [{ id: -1, name: "team" }, { id: -2, name: "channel" }] : []), ...members.filter((m) => m.id !== me)]
    .filter((m) => m.name.toLowerCase().startsWith(at[2].toLowerCase().trim()) || m.name.split(" ").some((w) => w.toLowerCase().startsWith(at[2].toLowerCase().trim()))).slice(0, 6) : [];
  const pickMention = (name: string) => {
    if (!at) return;
    const start = caret - at[2].length;
    setText(text.slice(0, start) + name + " " + text.slice(caret));
    window.setTimeout(() => box.current?.focus(), 0);
  };
  const wrap = (mark: string) => {
    const el = box.current; if (!el) return;
    const a = el.selectionStart, b = el.selectionEnd;
    setText(text.slice(0, a) + mark + (text.slice(a, b) || "text") + mark + text.slice(b));
    window.setTimeout(() => { el.focus(); el.setSelectionRange(a + mark.length, (b > a ? b : a + 4) + mark.length); }, 0);
  };
  const onType = (v: string) => {
    setText(v);
    if (Date.now() - typed.current > 3000 && v.trim()) { typed.current = Date.now(); void api(`/c/${enc}/typing`, "POST", {}).catch(() => {}); }
  };
  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    for (const f of Array.from(list).slice(0, CHAT_LIMITS.files - files.length)) {
      if (f.size > CHAT_LIMITS.fileBytes) { say(`${f.name} is over 25 MB.`); continue; }
      setUploading((n) => n + 1);
      try { const r = await api<{ file: ChatFile }>(`/c/${enc}/files`, "POST", { name: f.name, type: f.type || "application/octet-stream", data: await fileBase64(f) }); setFiles((x) => [...x, r.file]); }
      catch (e: any) { say(e?.message || `${f.name} didn't upload.`); }
      finally { setUploading((n) => n - 1); }
    }
  };
  const send = async (extra: Record<string, unknown> = {}) => {
    if (busy || uploading) return;
    if (editing) {
      setBusy(true);
      try { const r = await api<{ msg: Msg }>(`/c/${enc}/messages/${editing.id}`, "PATCH", { text, ...(subject !== null ? { subject } : {}) }); sent(r.msg); setText(""); setSubject(null); doneEditing(); }
      catch (e: any) { say(e?.message); } finally { setBusy(false); }
      return;
    }
    if (!text.trim() && !files.length && !extra.poll && !extra.meeting) return;
    setBusy(true);
    try {
      const r = await api<{ msg?: Msg; scheduled?: { id: string; sendAt: string; text: string } }>(`/c/${enc}/messages`, "POST", {
        text, files, ...(subject ? { subject } : {}), ...(important ? { important } : {}), ...(replyTo ? { replyTo } : {}), ...(quote ? { quote: quote.id } : {}), ...extra });
      if (r.msg) sent(r.msg);
      if (r.scheduled) { setScheduled((s) => [...s, r.scheduled!]); say(`Will send ${new Date(r.scheduled.sendAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}.`); }
      setText(""); setFiles([]); setSubject(null); setImportant(""); clearQuote(); setPop(null); setUndo(null);
    } catch (e: any) { say(e?.message || "That didn't send."); } finally { setBusy(false); }
  };
  const rewrite = async (tone: string) => {
    if (!text.trim()) { say("Type a message first, then Arise can help."); return; }
    setBusy(true); setPop(null);
    try { const r = await api<{ text: string }>("/ai", "POST", { mode: "rewrite", text, tone }); setUndo(text); setText(r.text); }
    catch (e: any) { say(e?.message || "Arise couldn't help with that one."); } finally { setBusy(false); }
  };
  const tool = "grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40";
  const menuItem = "flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold hover:bg-slate-50";
  return <div className={`relative ${compact ? "p-2" : "px-3 pb-3 pt-1 sm:px-5"}`}>
    {sugg.length > 0 && <div className="absolute bottom-full left-5 z-30 mb-1 w-64 rounded-2xl border border-slate-200 bg-white p-1 shadow-xl" role="listbox" aria-label="People to mention">
      {sugg.map((s) => <button key={s.id} type="button" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pickMention(s.name); }} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-2 text-left text-sm font-semibold hover:bg-slate-50">
        {s.id > 0 ? <Avatar id={s.id} name={s.name} size={26} /> : <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-violet-100 text-violet-700"><AtSign className="h-3.5 w-3.5" /></span>}{s.id > 0 ? s.name : `@${s.name} (everyone)`}</button>)}
    </div>}
    <div data-tc-composer className={`rounded-[22px] border-[1.5px] bg-white shadow-[0_2px_10px_#17152b0a] ${important === "urgent" ? "border-rose-400" : important ? "border-rose-200" : "border-slate-200 focus-within:border-violet-400"}`}>
      {(editing || quote) && <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-xs text-slate-600">{editing ? <><Pencil className="h-3.5 w-3.5" />Editing your message</> : <><Quote className="h-3.5 w-3.5" />Replying to <b>{quote!.name}</b>: <span className="min-w-0 flex-1 truncate">{preview(quote!)}</span></>}
        <button type="button" onClick={() => { if (editing) { doneEditing(); setText(""); setSubject(null); } else clearQuote(); }} className="ml-auto" aria-label="Cancel"><X className="h-4 w-4" /></button></div>}
      {important && <p className="flex items-center gap-1.5 px-3 pt-2 text-xs font-black uppercase text-rose-700"><AlertTriangle className="h-3.5 w-3.5" />{important === "urgent" ? "Urgent: everyone is notified, even if they muted this" : "Important"}</p>}
      {isChannel && subject !== null && <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Add a subject" maxLength={CHAT_LIMITS.subject} aria-label="Subject" className="block w-full border-b border-slate-100 px-3 pt-2 pb-1.5 text-base font-bold outline-none" />}
      <label className="sr-only" htmlFor={`tc-box-${conv}-${replyTo ?? "main"}`}>{placeholder}</label>
      <textarea id={`tc-box-${conv}-${replyTo ?? "main"}`} ref={box} value={text} onChange={(e) => onType(e.target.value)} rows={1} placeholder={placeholder} data-testid="tc-compose"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { if (sugg.length) { e.preventDefault(); pickMention(sugg[0].name); return; } e.preventDefault(); void send(); } if (e.key === "Escape" && editing) { doneEditing(); setText(""); } }}
        className="block max-h-48 min-h-[44px] w-full resize-none bg-transparent px-4 py-2.5 text-[15px] leading-6 outline-none [field-sizing:content]" />
      {files.length > 0 && <div className="flex flex-wrap gap-1.5 px-3 pb-2">{files.map((f) => <span key={f.id} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-xs font-semibold"><Paperclip className="h-3.5 w-3.5" />{f.name}<button type="button" onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))} aria-label={`Remove ${f.name}`}><X className="h-3.5 w-3.5" /></button></span>)}</div>}
      {uploading > 0 && <p className="flex items-center gap-1.5 px-3 pb-2 text-xs text-slate-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />Uploading…</p>}
      {undo !== null && <p className="flex items-center gap-2 px-3 pb-2 text-xs text-violet-800"><Wand2 className="h-3.5 w-3.5" />Arise rewrote it.<button type="button" className="font-bold underline" onClick={() => { setText(undo); setUndo(null); }}>Undo</button></p>}
      <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
        {!compact && <><button type="button" className={tool} onClick={() => wrap("**")} aria-label="Bold"><Bold className="h-4 w-4" /></button>
          <button type="button" className={`${tool} hidden sm:grid`} onClick={() => wrap("*")} aria-label="Italic"><Italic className="h-4 w-4" /></button>
          <button type="button" className={`${tool} hidden sm:grid`} onClick={() => wrap("~~")} aria-label="Strikethrough"><Strikethrough className="h-4 w-4" /></button>
          <button type="button" className={`${tool} hidden sm:grid`} onClick={() => wrap("`")} aria-label="Code"><Code className="h-4 w-4" /></button></>}
        <button type="button" className={tool} onClick={() => fileIn.current?.click()} aria-label="Attach files" data-testid="tc-attach"><Paperclip className="h-4 w-4" /></button>
        <input ref={fileIn} type="file" multiple hidden onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
        <button type="button" className={tool} onClick={() => setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}@`)} aria-label="Mention someone"><AtSign className="h-4 w-4" /></button>
        <button type="button" className={tool} onClick={() => setPop(pop === "ai" ? null : "ai")} aria-label="Help me write (Arise AI)" title="Help me write" data-testid="tc-ai-write"><Wand2 className="h-4 w-4" /></button>
        {!compact && <button type="button" className={tool} onClick={() => setPop(pop === "more" ? null : "more")} aria-label="More: poll, meeting, important, send later, subject" data-testid="tc-compose-more"><Plus className="h-4 w-4" /></button>}
        <span className="flex-1" />
        {!editing && !compact && <button type="button" className={tool} onClick={() => setPop(pop === "later" ? null : "later")} aria-label="Send later" title="Send later" data-testid="tc-later"><Clock className="h-4 w-4" /></button>}
        <button type="button" onClick={() => void send()} disabled={busy || uploading > 0 || (!text.trim() && !files.length)} className="grid h-10 w-10 place-items-center rounded-full bg-[#6e5ae0] text-white shadow-[0_4px_12px_#6e5ae055] transition disabled:opacity-40 disabled:shadow-none" aria-label={editing ? "Save" : "Send"} data-testid="tc-send">{busy ? <Loader2 className="h-5 w-5 animate-spin" /> : editing ? <Check className="h-5 w-5" /> : <Send className="h-5 w-5" />}</button>
      </div>
    </div>
    {scheduled.length > 0 && !compact && <div className="mt-1.5 flex flex-wrap gap-1.5">{scheduled.map((s) => <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800"><CalendarClock className="h-3.5 w-3.5" />{new Date(s.sendAt).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}: {s.text || "message"}
      <button type="button" onClick={async () => { await api(`/scheduled/${s.id}`, "DELETE"); setScheduled((x) => x.filter((y) => y.id !== s.id)); }} aria-label="Don't send it"><X className="h-3.5 w-3.5" /></button></span>)}</div>}
    {pop === "ai" && <div className="absolute bottom-full left-5 z-30 mb-1 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
      <p className="px-3 py-1 text-[11px] font-black uppercase tracking-wide text-violet-700">Arise: help me write</p>
      {[["clearer", "Make it clearer"], ["friendlier", "Make it friendlier"], ["shorter", "Make it shorter"], ["professional", "Make it professional"], ["fix", "Fix spelling and grammar"]].map(([t, l]) => <button key={t} type="button" className={menuItem} onClick={() => void rewrite(t)}><Wand2 className="h-4 w-4" />{l}</button>)}
    </div>}
    {pop === "more" && <div className="absolute bottom-full left-5 z-30 mb-1 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl" onClick={(e) => e.stopPropagation()}>
      <button type="button" className={menuItem} onClick={() => setPop("poll")}><BarChart3 className="h-4 w-4" />Poll</button>
      <button type="button" className={menuItem} onClick={() => setPop("meeting")}><Video className="h-4 w-4" />Schedule a meeting</button>
      {isChannel && <button type="button" className={menuItem} onClick={() => { setSubject(subject === null ? "" : null); setPop(null); }}><FileText className="h-4 w-4" />{subject === null ? "Add a subject (announcement)" : "Remove the subject"}</button>}
      <button type="button" className={menuItem} onClick={() => { setImportant(important === "important" ? "" : "important"); setPop(null); }}><AlertTriangle className="h-4 w-4 text-rose-500" />{important === "important" ? "Not important" : "Mark important"}</button>
      <button type="button" className={menuItem} onClick={() => { setImportant(important === "urgent" ? "" : "urgent"); setPop(null); }}><AlertTriangle className="h-4 w-4 text-rose-700" />{important === "urgent" ? "Not urgent" : "Mark urgent"}</button>
    </div>}
    {pop === "later" && <SendLater close={() => setPop(null)} send={(iso) => void send({ sendAt: iso })} />}
    {pop === "poll" && <PollMaker close={() => setPop(null)} make={(poll) => void send({ poll })} />}
    {pop === "meeting" && <MeetingMaker close={() => setPop(null)} make={(meeting) => void send({ meeting })} />}
  </div>;
}

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
function SendLater({ close, send }: { close: () => void; send: (iso: string) => void }) {
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); tomorrow.setHours(8, 0, 0, 0);
  const [v, setV] = useState(localInput(tomorrow));
  return <Modal title="Send later" onClose={close}>
    <label className="block text-sm font-bold text-slate-700">When<input type="datetime-local" value={v} min={localInput(new Date())} onChange={(e) => setV(e.target.value)} className={`${field} mt-1`} /></label>
    <p className="mt-2 text-xs text-slate-600">It sends by itself then, even if the app is closed. Cancel it from the list under the message box.</p>
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" onClick={() => { const d = new Date(v); if (!Number.isNaN(d.getTime())) send(d.toISOString()); }} className={primary}><CalendarClock className="h-4 w-4" />Schedule</button></div>
  </Modal>;
}
function PollMaker({ close, make }: { close: () => void; make: (p: { question: string; options: string[]; multi: boolean }) => void }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multi, setMulti] = useState(false);
  const ok = question.trim() && options.filter((o) => o.trim()).length >= 2;
  return <Modal title="New poll" onClose={close}>
    <label className="block text-sm font-bold text-slate-700">Question<input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Which day works for the meeting?" className={`${field} mt-1`} maxLength={200} /></label>
    <div className="mt-3 space-y-2">{options.map((o, i) => <div key={i} className="flex gap-2"><label className="sr-only" htmlFor={`tc-opt-${i}`}>Option {i + 1}</label><input id={`tc-opt-${i}`} value={o} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Option ${i + 1}`} className={field} maxLength={100} />
      {options.length > 2 && <button type="button" onClick={() => setOptions(options.filter((_, j) => j !== i))} className={iconBtn} aria-label={`Remove option ${i + 1}`}><X className="h-4 w-4" /></button>}</div>)}</div>
    {options.length < CHAT_LIMITS.pollOptions && <button type="button" onClick={() => setOptions([...options, ""])} className="mt-2 text-sm font-bold text-violet-700">+ Add an option</button>}
    <label className="mt-3 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} className="h-4 w-4" />People can pick more than one</label>
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" disabled={!ok} onClick={() => make({ question, options: options.filter((o) => o.trim()), multi })} className={primary}><BarChart3 className="h-4 w-4" />Post poll</button></div>
  </Modal>;
}
function MeetingMaker({ close, make }: { close: () => void; make: (m: { title: string; at: string }) => void }) {
  const soon = new Date(); soon.setHours(soon.getHours() + 1, 0, 0, 0);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState(localInput(soon));
  return <Modal title="Schedule a meeting" onClose={close}>
    <label className="block text-sm font-bold text-slate-700">Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="IEP planning" className={`${field} mt-1`} maxLength={100} /></label>
    <label className="mt-3 block text-sm font-bold text-slate-700">When<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={`${field} mt-1`} /></label>
    <p className="mt-2 text-xs text-slate-600">Everyone here gets a card with a Join button for a video call in the browser. No account needed.</p>
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" disabled={!title.trim()} onClick={() => make({ title, at: new Date(at).toISOString() })} className={primary}><Video className="h-4 w-4" />Post meeting</button></div>
  </Modal>;
}

function FilesTab({ api, conv }: { api: Api; conv: string }) {
  const [files, setFiles] = useState<(ChatFile & { by: string; at: string })[] | null>(null);
  useEffect(() => { api<{ files: (ChatFile & { by: string; at: string })[] }>(`/c/${encodeURIComponent(conv)}/files`).then((r) => setFiles(r.files)).catch(() => setFiles([])); }, [api, conv]);
  if (!files) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-violet-600" /></div>;
  if (!files.length) return <Empty icon={<Paperclip className="h-6 w-6" />} title="No files yet" text="Files sent in this chat collect here, newest first." />;
  return <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5"><ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">{files.map((f) => <li key={f.id} className="flex items-center gap-3 p-3">
    <span className="grid h-10 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><FileText className="h-5 w-5" /></span>
    <span className="min-w-0 flex-1"><span className="block truncate font-bold text-slate-900">{f.name}</span><span className="block text-xs text-slate-600">{f.by} · {when(f.at)} · {fileSize(f.size)}</span></span>
    <FileChip f={f} api={api} conv={conv} />
  </li>)}</ul></div>;
}

function NotesTab({ api, conv, say }: { api: Api; conv: string; say: (t: string) => void }) {
  const [notes, setNotes] = useState<ChatNotes | null>(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState<"" | "saving" | "saved">("");
  const timer = useRef(0);
  useEffect(() => { api<{ notes: ChatNotes }>(`/c/${encodeURIComponent(conv)}/notes`).then((r) => { setNotes(r.notes); setText(r.notes.text); }).catch((e) => say(e?.message)); }, [api, conv, say]);
  const change = (v: string) => {
    setText(v); setSaving("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { api<{ notes: ChatNotes }>(`/c/${encodeURIComponent(conv)}/notes`, "PUT", { text: v }).then((r) => { setNotes(r.notes); setSaving("saved"); }).catch((e) => { say(e?.message); setSaving(""); }); }, 800);
  };
  if (!notes) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-violet-600" /></div>;
  return <div className="flex min-h-0 flex-1 flex-col p-3 sm:p-5">
    <p className="mb-2 text-xs text-slate-600">Shared notes everyone here can read and edit. {saving === "saving" ? "Saving…" : saving === "saved" ? "Saved." : notes.by ? `Last edited by ${notes.by}, ${when(notes.at)}.` : ""}</p>
    <label className="sr-only" htmlFor={`tc-notes-${conv}`}>Notes</label>
    <textarea id={`tc-notes-${conv}`} value={text} onChange={(e) => change(e.target.value)} maxLength={CHAT_LIMITS.notes} placeholder="Agendas, links, who's bringing what…" className="min-h-0 flex-1 resize-none rounded-2xl border border-slate-200 p-4 text-[15px] leading-7 outline-none focus:border-violet-400" data-testid="tc-notes" />
  </div>;
}

function TasksTab({ api, conv, members, me, say }: { api: Api; conv: string; members: Member[]; me: number; say: (t: string) => void }) {
  const enc = encodeURIComponent(conv);
  const [tasks, setTasks] = useState<ChatTask[] | null>(null);
  const [title, setTitle] = useState("");
  const [who, setWho] = useState("");
  const [due, setDue] = useState("");
  useEffect(() => { api<{ tasks: ChatTask[] }>(`/c/${enc}/tasks`).then((r) => setTasks(r.tasks)).catch(() => setTasks([])); }, [api, enc]);
  const run = async (p: Promise<{ tasks: ChatTask[] }>) => { try { setTasks((await p).tasks); } catch (e: any) { say(e?.message); } };
  const name = (id?: number) => members.find((m) => m.id === id)?.name ?? "";
  if (!tasks) return <div className="grid flex-1 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-violet-600" /></div>;
  const open = tasks.filter((t) => !t.done), done = tasks.filter((t) => t.done);
  const row = (t: ChatTask) => <li key={t.id} className="flex items-center gap-3 p-3" data-testid="tc-task">
    <button type="button" onClick={() => void run(api(`/c/${enc}/tasks/${t.id}`, "PATCH", { done: !t.done }))} aria-label={t.done ? `Mark “${t.title}” not done` : `Mark “${t.title}” done`} aria-pressed={t.done}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${t.done ? "border-[#6e5ae0] bg-[#6e5ae0] text-white" : "border-slate-300"}`}>{t.done && <Check className="h-4 w-4" />}</button>
    <span className="min-w-0 flex-1"><span className={`block font-semibold ${t.done ? "text-slate-500 line-through" : "text-slate-900"}`}>{t.title}</span>
      <span className="block text-xs text-slate-600">{t.assignee ? (t.assignee === me ? "You" : name(t.assignee)) : "Anyone"}{t.due ? ` · due ${new Date(`${t.due}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}` : ""}</span></span>
    <button type="button" onClick={() => void run(api(`/c/${enc}/tasks/${t.id}`, "DELETE"))} className={iconBtn} aria-label={`Delete “${t.title}”`}><Trash2 className="h-4 w-4" /></button>
  </li>;
  return <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
    <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; void run(api(`/c/${enc}/tasks`, "POST", { title, ...(who ? { assignee: Number(who) } : {}), ...(due ? { due } : {}) })).then(() => { setTitle(""); setWho(""); setDue(""); }); }}
      className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <label className="sr-only" htmlFor={`tc-task-${conv}`}>New to-do</label>
      <input id={`tc-task-${conv}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a to-do for everyone here" className={`${field} min-w-[200px] flex-1`} maxLength={CHAT_LIMITS.taskTitle} />
      <label className="sr-only" htmlFor={`tc-who-${conv}`}>Who</label>
      <select id={`tc-who-${conv}`} value={who} onChange={(e) => setWho(e.target.value)} className={`${field} w-auto`}><option value="">Anyone</option>{members.map((m) => <option key={m.id} value={m.id}>{m.id === me ? "Me" : m.name}</option>)}</select>
      <label className="sr-only" htmlFor={`tc-due-${conv}`}>Due</label>
      <input id={`tc-due-${conv}`} type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${field} w-auto`} />
      <button type="submit" className={primary} disabled={!title.trim()}><Plus className="h-4 w-4" />Add</button>
    </form>
    {!tasks.length ? <Empty icon={<ListTodo className="h-6 w-6" />} title="No to-dos" text="Add one here, or pick “Make a to-do” on any message." />
      : <><ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">{open.map(row)}{!open.length && <li className="p-3 text-sm text-slate-600">All done.</li>}</ul>
        {done.length > 0 && <details className="mt-3"><summary className="cursor-pointer text-sm font-bold text-slate-600">Done ({done.length})</summary><ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200">{done.map(row)}</ul></details>}</>}
  </div>;
}

function PeoplePanel({ where, info, me, api, reload, say, editTeam }: { where: Where; info: Omit<Loaded, "msgs" | "at"> | null; me: number; api: Api; reload: () => void; say: (t: string) => void; editTeam: () => void }) {
  const [who, setWho] = useState("");
  const add = async () => {
    if (!who.trim()) return;
    try {
      if (where.team) await api(`/teams/${where.team.id}/members`, "POST", { who: who.split(/[,;\s]+/).filter(Boolean) });
      else await api(`/chats/${where.conv}/members`, "POST", { who: who.split(/[,;\s]+/).filter(Boolean) });
      setWho(""); reload(); say("Added.");
    } catch (e: any) { say(e?.message); }
  };
  const canAdd = !where.team?.family && !where.chat?.id.startsWith("dm-");
  return <div className="min-h-0 flex-1 overflow-y-auto p-3">
    {canAdd && <form onSubmit={(e) => { e.preventDefault(); void add(); }} className="mb-3 flex gap-2"><label className="sr-only" htmlFor="tc-add-person">Add people by email or username</label>
      <input id="tc-add-person" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Email or username" className={field} /><button type="submit" className={primary} aria-label="Add"><UserPlus className="h-4 w-4" /></button></form>}
    {where.team && !where.team.family && <button type="button" onClick={editTeam} className={`${ghost} mb-3 w-full`}><Users className="h-4 w-4" />Manage team and invite code</button>}
    <ul className="space-y-1">{where.members.map((m) => {
      const p = info?.presence[m.id] ?? "offline";
      return <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5"><Avatar id={m.id} name={m.name} size={36} dot={p} />
        <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 font-semibold">{m.name}{m.id === me && <span className="text-xs text-slate-500">(you)</span>}{m.role === "owner" && where.team && <Crown className="h-3.5 w-3.5 text-amber-600" aria-label="Owner" />}</span>
          <span className="block truncate text-xs text-slate-600">{DOT_LABEL[p] ?? "Offline"}{info?.status[m.id] ? ` · ${info.status[m.id]}` : ""}</span></span></li>;
    })}</ul>
  </div>;
}

function CatchUp({ api, conv }: { api: Api; conv: string }) {
  const [r, setR] = useState<{ summary: string[]; actions: string[]; count?: number; unread?: number } | null>(null);
  const [err, setErr] = useState("");
  const run = useCallback(() => { setR(null); setErr(""); api<{ summary: string[]; actions: string[]; count?: number; unread?: number }>("/ai", "POST", { mode: "catchup", conv }).then(setR).catch((e) => setErr(e?.message || "Arise couldn't do that right now.")); }, [api, conv]);
  useEffect(() => { run(); }, [run]);
  return <div className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="tc-catchup-panel">
    {err ? <p className="text-sm text-rose-700">{err}</p> : !r ? <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" />Arise is reading the chat…</p> : <>
      <p className="text-xs font-bold uppercase tracking-wide text-violet-700">{r.unread ? `${r.unread} new ${r.unread === 1 ? "message" : "messages"}` : `The last ${r.count ?? 0} messages`}</p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-6 text-slate-800">{r.summary.map((s, i) => <li key={i}>{s}</li>)}</ul>
      {r.actions.length > 0 && <><p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-600">For you to do</p><ul className="mt-1 space-y-1.5">{r.actions.map((a, i) => <li key={i} className="flex gap-2 text-[15px]"><ListTodo className="mt-1 h-4 w-4 shrink-0 text-violet-600" />{a}</li>)}</ul></>}
      <button type="button" onClick={run} className={`${ghost} mt-4`}><RefreshCw className="h-4 w-4" />Again</button>
      <p className="mt-3 text-xs text-slate-500">Made by Arise's AI from the messages here. Check anything important.</p>
    </>}
  </div>;
}

// ── Dialogs ───────────────────────────────────────────────────────────────────────────────────────
function NewChat({ api, hub, people, close, done }: { api: Api; hub: ChatHub; people: { id: number; name: string }[]; close: () => void; done: (id: string) => void }) {
  const [picked, setPicked] = useState<{ id?: number; key: string; name: string }[]>([]);
  const [typed, setTyped] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const addTyped = () => { const t = typed.trim(); if (t && !picked.some((p) => p.key === t)) setPicked([...picked, { key: t, name: t }]); setTyped(""); };
  const go = async () => {
    const who = [...picked.map((p) => (p.id ? String(p.id) : p.key)), ...(typed.trim() ? [typed.trim()] : [])];
    if (!who.length) { setErr("Pick someone, or type their email or username."); return; }
    setBusy(true); setErr("");
    try { const r = await api<{ chat: Chat }>("/chats", "POST", { hub, who, ...(who.length > 1 && name.trim() ? { name } : {}) }); done(r.chat.id); }
    catch (e: any) { setErr(e?.message); } finally { setBusy(false); }
  };
  return <Modal title="New chat" onClose={close}>
    <label className="block text-sm font-bold text-slate-700" htmlFor="tc-to">To</label>
    <div className="mt-1 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 p-2 focus-within:border-violet-400">
      {picked.map((p) => <span key={p.key} className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2 py-1 text-sm font-semibold text-violet-800">{p.name}<button type="button" onClick={() => setPicked(picked.filter((x) => x.key !== p.key))} aria-label={`Remove ${p.name}`}><X className="h-3.5 w-3.5" /></button></span>)}
      <input id="tc-to" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === ",") && typed.trim()) { e.preventDefault(); addTyped(); } }} placeholder="Email or username" className="min-w-[140px] flex-1 px-1 py-1 text-sm outline-none" />
    </div>
    {people.length > 0 && <><p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-500">People you chat with</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{people.filter((p) => !picked.some((x) => x.id === p.id)).slice(0, 24).map((p) => <button key={p.id} type="button" onClick={() => setPicked([...picked, { id: p.id, key: String(p.id), name: p.name }])} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-sm font-semibold hover:bg-slate-50"><Avatar id={p.id} name={p.name} size={24} />{p.name}</button>)}</div></>}
    {picked.length + (typed.trim() ? 1 : 0) > 1 && <label className="mt-3 block text-sm font-bold text-slate-700">Group name (optional)<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Lunch crew" className={`${field} mt-1`} maxLength={CHAT_LIMITS.name} /></label>}
    {err && <p className="mt-3 text-sm font-semibold text-rose-700">{err}</p>}
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" onClick={() => void go()} disabled={busy} className={primary} data-testid="tc-start-chat">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}Start chat</button></div>
  </Modal>;
}

function NewTeam({ api, hub, close, done }: { api: Api; hub: ChatHub; close: () => void; done: (t: Team) => void }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(TEAM_COLORS[0]);
  const [channels, setChannels] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return <Modal title="Create a team" onClose={close}>
    <label className="block text-sm font-bold text-slate-700">Team name<input value={name} onChange={(e) => setName(e.target.value)} placeholder={hub === "work" ? "7th Grade Team" : hub === "family" ? "Cousins" : "Book club"} className={`${field} mt-1`} maxLength={CHAT_LIMITS.name} autoFocus /></label>
    <fieldset className="mt-3"><legend className="text-sm font-bold text-slate-700">Color</legend><div className="mt-1 flex flex-wrap gap-2">{TEAM_COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c} className={`h-9 w-9 rounded-xl ${color === c ? "ring-2 ring-slate-900 ring-offset-2" : ""}`} style={{ background: c }} />)}</div></fieldset>
    <label className="mt-3 block text-sm font-bold text-slate-700">More channels (optional)<input value={channels} onChange={(e) => setChannels(e.target.value)} placeholder="Lesson plans, Field trip" className={`${field} mt-1`} /></label>
    <p className="mt-1 text-xs text-slate-600">Every team starts with General. Separate more with commas.</p>
    {err && <p className="mt-3 text-sm font-semibold text-rose-700">{err}</p>}
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button>
      <button type="button" disabled={busy || !name.trim()} className={primary} data-testid="tc-create-team" onClick={async () => { setBusy(true); setErr(""); try { const r = await api<{ team: Team }>("/teams", "POST", { name, color, hub, channels: channels.split(",").map((c) => c.trim()).filter(Boolean) }); done(r.team); } catch (e: any) { setErr(e?.message); } finally { setBusy(false); } }}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Create</button></div>
  </Modal>;
}

function JoinTeam({ api, close, done }: { api: Api; close: () => void; done: (t: Team) => void }) {
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return <Modal title="Join a team" onClose={close}>
    <label className="block text-sm font-bold text-slate-700">Team code<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC234" maxLength={8} className={`${field} mt-1 font-mono text-lg tracking-[.3em]`} autoFocus /></label>
    <p className="mt-1 text-xs text-slate-600">Ask someone in the team for its 6-letter code (Manage team › Invite code).</p>
    {err && <p className="mt-3 text-sm font-semibold text-rose-700">{err}</p>}
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button>
      <button type="button" disabled={busy || code.trim().length < 6} className={primary} onClick={async () => { setBusy(true); setErr(""); try { const r = await api<{ team: Team }>("/join", "POST", { code }); done(r.team); } catch (e: any) { setErr(e?.message); } finally { setBusy(false); } }}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}Join</button></div>
  </Modal>;
}

function ManageTeam({ api, team, me, people, close, changed, gone, say }: { api: Api; team: Team; me: number; people: { id: number; name: string }[]; close: () => void; changed: () => void; gone: () => void; say: (t: string) => void }) {
  const owner = team.members.some((m) => m.id === me && m.role === "owner");
  const [name, setName] = useState(team.name);
  const [who, setWho] = useState("");
  const run = async (p: Promise<unknown>, ok?: string) => { try { await p; changed(); if (ok) say(ok); } catch (e: any) { say(e?.message); } };
  const fam = !!team.family;
  return <Modal title={fam ? team.name : "Manage team"} onClose={close} wide>
    {!fam && owner && <div className="flex gap-2"><label className="sr-only" htmlFor="tc-team-name">Team name</label><input id="tc-team-name" value={name} onChange={(e) => setName(e.target.value)} className={field} maxLength={CHAT_LIMITS.name} />
      <button type="button" className={ghost} disabled={!name.trim() || name === team.name} onClick={() => void run(api(`/teams/${team.id}`, "PATCH", { name }), "Renamed.")}>Rename</button></div>}
    {owner && <div className="mt-3 flex flex-wrap gap-2">{TEAM_COLORS.map((c) => <button key={c} type="button" onClick={() => void run(api(`/teams/${team.id}`, "PATCH", { color: c }))} aria-label={`Color ${c}`} aria-pressed={team.color === c} className={`h-8 w-8 rounded-lg ${team.color === c ? "ring-2 ring-slate-900 ring-offset-2" : ""}`} style={{ background: c }} />)}</div>}
    {!fam && <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50 p-3">
      <p className="text-sm font-bold text-violet-900">Invite code</p>
      <div className="mt-1 flex flex-wrap items-center gap-2"><span className="font-mono text-2xl font-black tracking-[.25em] text-violet-900" data-testid="tc-team-code">{team.code}</span>
        <button type="button" className={ghost} onClick={() => { void navigator.clipboard?.writeText(team.code); say("Code copied."); }}><Copy className="h-4 w-4" />Copy</button>
        {owner && <button type="button" className={ghost} onClick={() => { if (window.confirm("Make a new code? The old one stops working.")) void run(api(`/teams/${team.id}/code`, "POST", {}), "New code made."); }}><RefreshCw className="h-4 w-4" />New code</button>}</div>
      <p className="mt-1 text-xs text-violet-900">Anyone with an Arise account can join with it: Chat › Teams › + › Join with a code.</p>
    </div>}
    {!fam && <form onSubmit={(e) => { e.preventDefault(); if (who.trim()) void run(api(`/teams/${team.id}/members`, "POST", { who: who.split(/[,;\s]+/).filter(Boolean) }), "Added.").then(() => setWho("")); }} className="mt-4 flex gap-2">
      <label className="sr-only" htmlFor="tc-team-add">Add people by email or username</label><input id="tc-team-add" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Add by email or username" className={field} /><button type="submit" className={primary}><UserPlus className="h-4 w-4" />Add</button></form>}
    {!fam && people.filter((p) => !team.members.some((m) => m.id === p.id)).length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{people.filter((p) => !team.members.some((m) => m.id === p.id)).slice(0, 12).map((p) =>
      <button key={p.id} type="button" onClick={() => void run(api(`/teams/${team.id}/members`, "POST", { who: [String(p.id)] }), `${p.name} added.`)} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-xs font-semibold hover:bg-slate-50"><Avatar id={p.id} name={p.name} size={22} />+ {p.name}</button>)}</div>}
    <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Members · {team.members.length}</p>
    <ul className="mt-1 divide-y divide-slate-100">{team.members.map((m) => <li key={m.id} className="flex items-center gap-3 py-2"><Avatar id={m.id} name={m.name} size={32} />
      <span className="min-w-0 flex-1 font-semibold">{m.name}{m.id === me ? " (you)" : ""}<span className="block text-xs font-normal text-slate-600">{m.role === "owner" ? "Owner" : "Member"}</span></span>
      {owner && !fam && m.id !== me && <><button type="button" className="text-xs font-bold text-violet-700" onClick={() => void run(api(`/teams/${team.id}/members/${m.id}`, "PATCH", { role: m.role === "owner" ? "member" : "owner" }))}>{m.role === "owner" ? "Make member" : "Make owner"}</button>
        <button type="button" className={iconBtn} aria-label={`Remove ${m.name}`} onClick={() => { if (window.confirm(`Remove ${m.name} from ${team.name}?`)) void run(api(`/teams/${team.id}/members/${m.id}`, "DELETE")); }}><X className="h-4 w-4" /></button></>}
    </li>)}</ul>
    {fam ? <p className="mt-3 text-sm text-slate-600">Everyone in your family is here. Invite people to FamilyHub to add them.</p>
      : <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <button type="button" className={`${ghost} text-rose-700`} onClick={() => { if (window.confirm(`Leave ${team.name}?`)) void api(`/teams/${team.id}/members/me`, "DELETE").then(gone).catch((e: any) => say(e?.message)); }}><LogOut className="h-4 w-4" />Leave team</button>
        {owner && <button type="button" className={`${ghost} text-rose-700`} onClick={() => { if (window.confirm(`Delete ${team.name} for everyone? Its channels and messages go too.`)) void api(`/teams/${team.id}`, "DELETE").then(gone).catch((e: any) => say(e?.message)); }}><Trash2 className="h-4 w-4" />Delete team</button>}
      </div>}
  </Modal>;
}

function ChannelDialog({ api, team, channelId, me, close, done }: { api: Api; team: Team; channelId?: string; me: number; close: () => void; done: (conv?: string) => void }) {
  const ch = team.channels.find((c) => c.id === channelId);
  const [name, setName] = useState(ch?.name ?? "");
  const [topic, setTopic] = useState(ch?.topic ?? "");
  const [err, setErr] = useState("");
  const owner = team.members.some((m) => m.id === me && m.role === "owner");
  const save = async () => {
    setErr("");
    try {
      if (ch) { await api(`/teams/${team.id}/channels/${ch.id}`, "PATCH", { name, topic }); done(); }
      else { const r = await api<{ team: Team }>(`/teams/${team.id}/channels`, "POST", { name, topic }); const made = r.team.channels[r.team.channels.length - 1]; done(channelConv(team.id, made.id)); }
    } catch (e: any) { setErr(e?.message); }
  };
  return <Modal title={ch ? `Edit #${ch.name}` : `New channel in ${team.name}`} onClose={close}>
    <label className="block text-sm font-bold text-slate-700">Name<input value={name} onChange={(e) => setName(e.target.value)} disabled={ch?.id === "general"} placeholder="Lesson plans" className={`${field} mt-1`} maxLength={40} autoFocus /></label>
    <label className="mt-3 block text-sm font-bold text-slate-700">What it's for (optional)<input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Share plans for next week" className={`${field} mt-1`} maxLength={CHAT_LIMITS.topic} /></label>
    {err && <p className="mt-3 text-sm font-semibold text-rose-700">{err}</p>}
    <div className="mt-4 flex flex-wrap justify-end gap-2">
      {ch && ch.id !== "general" && owner && <button type="button" className={`${ghost} mr-auto text-rose-700`} onClick={async () => { if (!window.confirm(`Delete #${ch.name} and its messages?`)) return; try { await api(`/teams/${team.id}/channels/${ch.id}`, "DELETE"); done(); } catch (e: any) { setErr(e?.message); } }}><Trash2 className="h-4 w-4" />Delete</button>}
      <button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" onClick={() => void save()} disabled={!name.trim()} className={primary}>{ch ? "Save" : "Add channel"}</button></div>
  </Modal>;
}

/** Messenger's notifications, saved at once to the same place the hub's Notifications page reads. */
function NotifyDialog({ api, state, close }: { api: Api; state: State; close: () => void }) {
  const [n, setN] = useState<ChatNotify>(cleanChatNotify(state.notify));
  const [err, setErr] = useState("");
  const save = async (next: ChatNotify) => {
    setN(next); setErr("");
    try { const r = await api<{ notify?: ChatNotify }>("/me", "POST", { notify: next }); if (r?.notify) setN(cleanChatNotify(r.notify)); } catch (e: any) { setErr(e?.message || "Couldn't save that."); }
  };
  return <Modal title="Notifications" onClose={close}>
    <ChatNotifyEditor value={n} onChange={(next) => void save(next)} mutedCount={state.muted.length} />
    {err && <p className="mt-2 text-sm font-semibold text-rose-700">{err}</p>}
    <p className="mt-2 text-xs text-slate-500">Also on your hub's Notifications page. Changing it in either place changes both.</p>
    <div className="mt-4 flex justify-end"><button type="button" onClick={close} className={primary}>Done</button></div>
  </Modal>;
}

function StatusDialog({ api, state, close, done }: { api: Api; state: State; close: () => void; done: () => void }) {
  const [presence, setPresence] = useState<Presence>(state.me.presence);
  const [status, setStatus] = useState(state.me.status);
  const dots: Record<Presence, string> = { auto: DOT.available, busy: DOT.busy, dnd: DOT.dnd, away: DOT.away, offline: DOT.offline };
  return <Modal title="Your status" onClose={close}>
    <div className="flex items-center gap-3"><Avatar id={state.me.id} name={state.me.name} size={44} /><span className="font-bold">{state.me.name}</span></div>
    <fieldset className="mt-4 space-y-1"><legend className="sr-only">Presence</legend>
      {(Object.keys(PRESENCE_LABEL) as Presence[]).map((p) => <label key={p} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 ${presence === p ? "bg-violet-50" : "hover:bg-slate-50"}`}>
        <input type="radio" name="tc-presence" checked={presence === p} onChange={() => setPresence(p)} className="sr-only" /><span className="h-3 w-3 rounded-full" style={{ background: dots[p] }} /><span className="flex-1 font-semibold">{PRESENCE_LABEL[p]}</span>{presence === p && <Check className="h-4 w-4 text-violet-700" />}</label>)}
    </fieldset>
    <p className="mt-1 text-xs text-slate-600">Do not disturb: no notifications, except @mentions and urgent messages.</p>
    <label className="mt-4 block text-sm font-bold text-slate-700">Status message<input value={status} onChange={(e) => setStatus(e.target.value)} placeholder="In IEP meetings until 2" className={`${field} mt-1`} maxLength={100} /></label>
    <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={close} className={ghost}>Cancel</button><button type="button" onClick={async () => { await api("/me", "POST", { presence, status }).catch(() => {}); done(); }} className={primary}>Save</button></div>
  </Modal>;
}
