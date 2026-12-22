// Arise Mail (Dec 4, 2026): an email plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=mail, shared/ariseMail.ts).
// Pick your own Arise address; forward your other email accounts to it and they all land in one inbox, marked by
// account. Folders, labels, stars, pins, snooze, conversations, search with from: / has:attachment / older_than:,
// reply, reply all, forward, files, signature, templates, send later, undo send, auto-reply, rules, blocked senders,
// unsubscribe, keyboard shortcuts, Arise Intelligence summaries and replies, and Clean up for deleting in bulk
// (by sender, by tab, by age, everything selected or everything a search finds). It takes the look of the hub's theme.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent as ReactTouchEvent } from "react";
import { useHubFill } from "@/lib/hubFill";
import { MailNotifyEditor } from "@/components/PluginNotify";
import { useHubTasks } from "@/lib/hubTasksBridge";
import {
  AlarmClock, Archive, ArrowLeft, AtSign, Ban, Bold, Check, ChevronDown, ChevronUp, Clock, Copy, Download, File as FileIcon, FileText, Forward, Inbox, Italic, Link2, List,
  ListOrdered, ListTodo, Loader2, Mail, MailOpen, MoreHorizontal, Paperclip, PenSquare, Pin, Plus, RefreshCw, Reply, ReplyAll, Search, Send, Settings, ShieldAlert,
  Palette, Sparkles, Star, Tag, Trash2, Underline, Undo2, Users, Wand2, X,
} from "lucide-react";
import { useNight } from "@/lib/useNight";
import { CLEAN_MAIL_COLORS, DEFAULT_MAIL_LOOK, MAIL_LOOKS, MAIL_LOOK_KEY, isMailLook, mailLookVars, type MailLook } from "@shared/mailLooks";
import { MESSENGER_LOOKS } from "@shared/messengerLooks";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_NAME, FOLDER_NAME, LABEL_COLORS, MAIL_LIMITS, cleanLocal, escapeHtml, forwardSubject, guideFor, inView, isSnoozed, matches, parseQuery, replyAllTo,
  replySubject, senderGroups, sizeLabel, splitAddresses, textToHtml, threads, MICROSOFT_MAIL, presetFor, type MailAccountView, type MailCategory, type MailFile, type MailFolder, type MailLabel, type MailMessage,
  type MailRule, type MailSettings, type MailSummary, type MailView,
  cleanMailNotify, cleanSnippet } from "@shared/ariseMail";
import { MailError, fileData, mailApi, type MailAiSummary, type MailApi, type MailChange, type MailDraft, type MailHome } from "./mailApi";
import "./mail.css";
import { onMailToOpen, takeMailToOpen } from "@/lib/mailOpen";

/** Inside a hub, Arise Mail fills the whole page area (lib/hubFill.ts): on a computer from the hub's side menu to the
 *  edges, on a phone from the hub's top line to the screen's edges and bottom. */

// ─── Small helpers ─────────────────────────────────────────────────────────

const shortWhen = (iso: string) => {
  const d = new Date(iso), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleDateString(undefined, { month: "numeric", day: "numeric", year: "2-digit" });
};
const longWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
const initial = (s: string) => (s.trim()[0] || "?").toUpperCase();
const hueOf = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const rid = () => Math.random().toString(36).slice(2, 10);

/** When "snooze until" and "send later" choices land. */
function laterChoices(now = new Date()): { label: string; at: Date }[] {
  const at = (days: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
  const out: { label: string; at: Date }[] = [];
  if (now.getHours() < 17) out.push({ label: "Later today", at: at(0, 18) });
  out.push({ label: "Tomorrow morning", at: at(1, 8) });
  const toSat = (6 - now.getDay() + 7) % 7 || 7;
  out.push({ label: "This weekend", at: at(toSat, 9) });
  const toMon = (8 - now.getDay()) % 7 || 7;
  out.push({ label: "Next week", at: at(toMon, 8) });
  return out;
}
const whenLabel = (d: Date) => d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function Avatar({ name, email, size = 32 }: { name: string; email: string; size?: number }) {
  const h = hueOf(email || name);
  return <span className="am-avatar" style={{ width: size, height: size, background: `hsl(${h} 55% 92%)`, color: `hsl(${h} 45% 32%)`, fontSize: size * 0.42 }} aria-hidden>{initial(name || email)}</span>;
}

/** A small menu that opens under a button. */
function MenuButton({ label, icon, children, title, className = "am-icon-btn", testid }: { label?: string; icon: ReactNode; children: (close: () => void) => ReactNode; title: string; className?: string; testid?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return <div className="am-menu-wrap" ref={ref}>
    <button type="button" className={className} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" title={title} aria-label={title} data-testid={testid}>{icon}{label && <span>{label}</span>}</button>
    {open && <div className="am-menu" role="menu">{children(() => setOpen(false))}</div>}
  </div>;
}

function LaterMenu({ onPick, close, pickLabel }: { onPick: (d: Date) => void; close: () => void; pickLabel: string }) {
  const [custom, setCustom] = useState("");
  return <>
    {laterChoices().map((c) => <button key={c.label} type="button" role="menuitem" onClick={() => { onPick(c.at); close(); }}><span>{c.label}</span><span className="am-faint">{whenLabel(c.at)}</span></button>)}
    <div className="am-menu-pick">
      <label className="am-faint" htmlFor="am-later">{pickLabel}</label>
      <input id="am-later" type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} className="am-input" />
      <button type="button" className="am-btn am-btn-primary" disabled={!custom || Date.parse(custom) <= Date.now()} onClick={() => { onPick(new Date(custom)); close(); }}>Save</button>
    </div>
  </>;
}

// ─── Swiping between emails on a phone (Dec 19, 2026) ──────────────────────
/** Like Outlook: with an email open, swipe left for the next one in the list and right for the one before. The email
 *  itself sits in a frame, so the frame passes its touches here too (MailBody). Phones only (under 900px wide);
 *  screen coordinates, so the moving page doesn't change the measure. */
type SwipeApi = { start: (x: number, y: number) => void; move: (x: number, y: number) => void; end: () => void };
const SwipeContext = createContext<SwipeApi | null>(null);
function SwipeReader({ canPrev, canNext, onGo, children }: { canPrev: boolean; canNext: boolean; onGo: (d: 1 | -1) => void; children: ReactNode }) {
  const [dx, setDx] = useState(0);
  const [ease, setEase] = useState(true);
  const touch = useRef<{ x: number; y: number; lock: "x" | "y" | null } | null>(null);
  const shift = useRef(0);
  const latest = useRef({ canPrev, canNext, onGo });
  latest.current = { canPrev, canNext, onGo };
  const put = (v: number, e: boolean) => { shift.current = v; setEase(e); setDx(v); };
  const api = useMemo<SwipeApi>(() => ({
    start: (x, y) => { touch.current = window.innerWidth < 900 ? { x, y, lock: null } : null; },
    move: (x, y) => {
      const t = touch.current;
      if (!t) return;
      const ax = x - t.x, ay = y - t.y;
      if (!t.lock && (Math.abs(ax) > 10 || Math.abs(ay) > 10)) t.lock = Math.abs(ax) > Math.abs(ay) * 1.2 ? "x" : "y";
      if (t.lock !== "x") return;
      const edge = (ax > 0 && !latest.current.canPrev) || (ax < 0 && !latest.current.canNext);
      put(edge ? ax * 0.25 : ax, false);
    },
    end: () => {
      const t = touch.current;
      touch.current = null;
      if (!t || t.lock !== "x") return;
      const d = shift.current, { canPrev, canNext, onGo } = latest.current;
      const go: 1 | -1 | 0 = d < -70 && canNext ? 1 : d > 70 && canPrev ? -1 : 0;
      if (!go) { put(0, true); return; }
      let calm = false;
      try { calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* moves */ }
      if (calm) { put(0, false); onGo(go); return; }
      const w = Math.max(320, window.innerWidth);
      put(-go * w, true);
      window.setTimeout(() => { onGo(go); put(go * w, false); requestAnimationFrame(() => requestAnimationFrame(() => put(0, true))); }, 220);
    },
  }), []);
  const at = (e: ReactTouchEvent) => e.touches[0] ?? e.changedTouches[0];
  return <SwipeContext.Provider value={api}>
    <div className="am-swipe" data-testid="mail-swipe"
      onTouchStart={(e) => { const p = at(e); if (p) api.start(p.screenX, p.screenY); }}
      onTouchMove={(e) => { const p = at(e); if (p) api.move(p.screenX, p.screenY); }}
      onTouchEnd={() => api.end()} onTouchCancel={() => api.end()}
      style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: ease ? "transform .22s cubic-bezier(.2,.8,.2,1)" : "none" }}>{children}</div>
  </SwipeContext.Provider>;
}

// ─── The app ───────────────────────────────────────────────────────────────

type Panel = "mail" | "cleanup" | "settings" | "accounts";
type Toast = { text: string; undo?: () => void; id: number };
type ComposeState = { key: string; id?: string; via?: string; to: string; cc: string; bcc: string; showCc: boolean; subject: string; html: string; replyOf?: string; forwardOf?: string; newFiles: File[]; kept: MailFile[]; min?: boolean };

/** The look (shared/mailLooks.ts), picked under Look in the side menu and kept on this device. Every Mail screen
 *  (loading, setup, the mailbox) reads it, and a pick tells the others. */
const MAIL_LOOK_EVENT = "arise-mail-look";
function useMailLook() {
  const read = (): MailLook => { try { const v = localStorage.getItem(MAIL_LOOK_KEY); return isMailLook(v) ? v : DEFAULT_MAIL_LOOK; } catch { return DEFAULT_MAIL_LOOK; } };
  const [look, setLookState] = useState<MailLook>(read);
  useEffect(() => { const on = () => setLookState(read()); window.addEventListener(MAIL_LOOK_EVENT, on); return () => window.removeEventListener(MAIL_LOOK_EVENT, on); }, []);
  const setLook = (l: MailLook) => { setLookState(l); try { localStorage.setItem(MAIL_LOOK_KEY, l); } catch { /* this visit only */ } window.dispatchEvent(new Event(MAIL_LOOK_EVENT)); };
  const night = useNight("life");
  const lookAttrs = look === "auto" ? {} : { "data-mail-look": look, ...(night ? { "data-mail-night": "" } : {}), style: mailLookVars(look, night) as CSSProperties };
  return { look, setLook, lookAttrs };
}

export default function MailApp() {
  const { token } = useAuth();
  const { lookAttrs } = useMailLook();
  const api = useMemo(() => mailApi(token), [token]);
  const [home, setHome] = useState<MailHome | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try { setHome(await api.home()); setProblem(""); } catch (e: any) { setProblem(e?.message || "Couldn't open Arise Email."); } finally { setLoading(false); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  // New mail shows up by itself.
  useEffect(() => {
    const t = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 45_000);
    return () => window.clearInterval(t);
  }, [load]);

  if (loading && !home) return <div className="amail amail-center" data-testid="arise-mail" {...lookAttrs}><Loader2 className="am-spin" size={22} /><p>Opening Arise Email…</p></div>;
  if (!home) return <div className="amail amail-center" data-testid="arise-mail" {...lookAttrs}><p>{problem}</p><button type="button" className="am-btn" onClick={() => void load()}>Try again</button></div>;
  if (!home.address) return <MailSetup home={home} api={api} onDone={() => void load()} />;
  return <MailMain home={home} setHome={setHome} api={api} reload={load} />;
}

// ─── Picking an address ────────────────────────────────────────────────────

function MailSetup({ home, api, onDone }: { home: MailHome; api: MailApi; onDone: () => void }) {
  const { lookAttrs } = useMailLook();
  const first = cleanLocal(home.settings.name || home.accountEmail.split("@")[0] || "");
  const [local, setLocal] = useState(first);
  const [check, setCheck] = useState<{ free: boolean; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    const l = cleanLocal(local);
    if (!l || !home.ready) { setCheck(null); return; }
    const t = window.setTimeout(() => { api.check(l).then((r) => setCheck({ free: r.free, message: r.message })).catch(() => setCheck(null)); }, 350);
    return () => window.clearTimeout(t);
  }, [local, api, home.ready]);
  const claim = async () => {
    setBusy(true); setErr("");
    try { await api.claim(cleanLocal(local)); onDone(); } catch (e: any) { setErr(e?.message || "That didn't work."); } finally { setBusy(false); }
  };
  return <div className="amail amail-setup" data-testid="arise-mail" {...lookAttrs}>
    <div className="am-setup-card">
      <span className="am-setup-mark"><Mail size={26} /></span>
      <h2>Get your Arise address</h2>
      <p className="am-muted">One inbox for everything. Pick your address, then forward your Gmail, Outlook, iCloud, Yahoo or school email to it and every email lands here.</p>
      {home.ready ? <>
        <div className="am-address-field">
          <input value={local} onChange={(e) => setLocal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && check?.free) void claim(); }} aria-label="Your address name" placeholder="yourname" autoFocus className="am-input" data-testid="mail-local" />
          <span className="am-at">@{home.domain}</span>
        </div>
        <p className={`am-check ${check?.free ? "am-ok" : "am-bad"}`} aria-live="polite">{cleanLocal(local) && check ? (check.free ? `${cleanLocal(local)}@${home.domain} is free` : check.message) : ""}</p>
        {err && <p className="am-bad">{err}</p>}
        <button type="button" className="am-btn am-btn-primary am-btn-wide" disabled={busy || !check?.free} onClick={() => void claim()} data-testid="mail-claim">{busy ? <Loader2 className="am-spin" size={16} /> : <Check size={16} />}Get this address</button>
      </> : <p className="am-note">Arise Email isn't set up on the site yet.{home.admin ? " As the admin, set the mail domain below." : " Check back soon."}</p>}
      {home.admin && <AdminSetup api={api} onSaved={onDone} />}
    </div>
  </div>;
}

function AdminSetup({ api, onSaved }: { api: MailApi; onSaved: () => void }) {
  const [domain, setDomain] = useState("");
  const [inbox, setInbox] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => { api.adminGet().then((r) => { setDomain(r.domain); setInbox(r.inboxDomain); }).catch(() => undefined); }, [api]);
  return <details className="am-admin">
    <summary>Site setup (admin)</summary>
    <p className="am-muted">Arise addresses use this domain{inbox ? `, or the Hub's receiving domain (${inbox}) when it's empty` : ""}. Add it in Resend as a receiving and sending domain; mail comes in through the same webhook as Hub Emails.</p>
    <div className="am-hstack">
      <input className="am-input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="mail.arisetodo.com" aria-label="Mail domain" />
      <button type="button" className="am-btn" onClick={() => api.adminSet(domain).then((r) => { setMsg(r.message); onSaved(); }).catch((e) => setMsg(e.message))}>Save</button>
    </div>
    {msg && <p className="am-faint">{msg}</p>}
  </details>;
}

// ─── The mailbox ───────────────────────────────────────────────────────────

const NAV_FOLDERS: { id: MailView["folder"]; icon: ReactNode }[] = [
  { id: "inbox", icon: <Inbox size={16} /> }, { id: "starred", icon: <Star size={16} /> }, { id: "snoozed", icon: <AlarmClock size={16} /> },
  { id: "sent", icon: <Send size={16} /> }, { id: "drafts", icon: <FileText size={16} /> }, { id: "scheduled", icon: <Clock size={16} /> },
  { id: "archive", icon: <Archive size={16} /> }, { id: "spam", icon: <ShieldAlert size={16} /> }, { id: "trash", icon: <Trash2 size={16} /> }, { id: "all", icon: <Mail size={16} /> },
];
const viewName = (v: MailView, labels: MailLabel[]) => v.label ? labels.find((l) => l.id === v.label)?.name ?? "Label" : v.folder === "starred" ? "Starred" : v.folder === "snoozed" ? "Snoozed" : v.folder === "all" ? "All mail" : v.folder === "unread" ? "Unread" : FOLDER_NAME[v.folder as MailFolder];

function MailMain({ home, setHome, api, reload }: { home: MailHome; setHome: (f: (h: MailHome | null) => MailHome | null) => void; api: MailApi; reload: (quiet?: boolean) => Promise<void> }) {
  const { look, setLook, lookAttrs } = useMailLook();
  const [looksOpen, setLooksOpen] = useState(false);
  const { list, settings } = home;
  const address = home.address!;
  // Accounts the person logged in to (Gmail, iCloud, Outlook…): their mail comes in, and mail can go out from them.
  const [logins, setLogins] = useState<MailAccountView[]>([]);
  const [msReady, setMsReady] = useState(false);
  const loadLogins = useCallback(() => api.accounts().then((r) => { setLogins(Array.isArray(r.accounts) ? r.accounts : []); setMsReady(!!r.microsoft); }).catch(() => undefined), [api]);
  useEffect(() => { void loadLogins(); const t = window.setInterval(() => { if (document.visibilityState === "visible") void loadLogins(); }, 60_000); return () => window.clearInterval(t); }, [loadLogins]);
  const mine = useMemo(() => [address, ...settings.accounts, ...logins.map((l) => l.email), home.accountEmail].filter(Boolean).map((x) => x.toLowerCase()), [address, settings.accounts, logins, home.accountEmail]);
  const [panel, setPanel] = useState<Panel>("mail");
  const [view, setView] = useState<MailView>({ folder: "inbox", category: settings.tabs ? "primary" : undefined });
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [openThread, setOpenThread] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [compose, setCompose] = useState<ComposeState | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  // On a phone the checkboxes and stars hide until Select is tapped (Dec 19, 2026: the "Clean blue" layout).
  const [selecting, setSelecting] = useState(false);
  const readerRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useHubFill(rootRef, true, { attr: "data-mail-full", prefix: "amail", desktop: 900 });

  const say = useCallback((text: string, undo?: () => void) => { const id = Date.now(); setToast({ text, undo, id }); window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), undo ? 8000 : 4000); }, []);
  // Back from Microsoft's sign-in screen.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get("mailaccount");
    if (!r) return;
    say(r === "connected" ? "Outlook is connected. Your mail is on its way in." : r === "cancelled" ? "Microsoft sign-in was canceled." : "Microsoft sign-in didn't finish. Try again.");
    if (r === "connected") { setPanel("accounts"); void loadLogins(); window.setTimeout(() => void reload(true), 8000); }
    q.delete("mailaccount");
    window.history.replaceState(null, "", `${window.location.pathname}${q.toString() ? `?${q}` : ""}${window.location.hash}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // What the list shows: the view, the inbox tab, then the search.
  const q = useMemo(() => parseQuery(query), [query]);
  const searching = query.trim().length > 0;
  const shown = useMemo(() => {
    const base = searching ? list.filter((s) => (q.in.length || s.folder !== "trash" && s.folder !== "spam") && (!view.account || s.account === view.account || (view.account === "arise" && !s.account))) : inView(list, view);
    const found = searching ? base.filter((s) => matches(s, q, settings.labels)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) : base;
    return found;
  }, [list, view, q, searching, settings.labels]);
  const rows = useMemo(() => threads(shown), [shown]);
  const rowIds = useMemo(() => rows.flatMap((r) => r.ids), [rows]);
  useEffect(() => { setSelected(new Set()); setAllMatching(false); setCursor(0); setSelecting(false); }, [view, query, panel]);

  const unread = useMemo(() => {
    const n: Record<string, number> = {};
    for (const s of list) {
      if (s.read) continue;
      if (s.folder === "inbox" && !isSnoozed(s)) n.inbox = (n.inbox || 0) + 1;
      if (s.folder === "spam") n.spam = (n.spam || 0) + 1;
      for (const l of s.labels) n[`l:${l}`] = (n[`l:${l}`] || 0) + 1;
      if (s.account) n[`a:${s.account}`] = (n[`a:${s.account}`] || 0) + 1;
    }
    n.drafts = list.filter((s) => s.folder === "drafts").length;
    n.scheduled = list.filter((s) => s.folder === "scheduled").length;
    return n;
  }, [list]);
  const tabUnread = useMemo(() => {
    const n: Partial<Record<MailCategory, number>> = {};
    for (const s of list) if (s.folder === "inbox" && !s.read && !isSnoozed(s)) n[s.category] = (n[s.category] || 0) + 1;
    return n;
  }, [list]);

  // Changes show at once; the server follows.
  const patchLocal = (ids: string[], change: MailChange | "delete") => setHome((h) => {
    if (!h) return h;
    const set = new Set(ids);
    if (change === "delete") return { ...h, list: h.list.filter((s) => !set.has(s.id)) };
    return { ...h, list: h.list.map((s) => {
      if (!set.has(s.id)) return s;
      const n: MailSummary = { ...s };
      if (typeof change.read === "boolean") n.read = change.read;
      if (typeof change.starred === "boolean") n.starred = change.starred;
      if (typeof change.pinned === "boolean") n.pinned = change.pinned || undefined;
      if (change.folder) {
        let f = change.folder;
        if ((s.folder === "trash" || s.folder === "spam") && f === "inbox" && s.was && s.was !== "inbox" && s.was !== "spam") f = s.was;
        if (!((s.folder === "drafts" || s.folder === "scheduled") && f !== "trash") && !(s.folder === "sent" && (f === "inbox" || f === "spam"))) {
          if ((f === "trash" || f === "spam") && s.folder !== "trash" && s.folder !== "spam") n.was = s.folder;
          n.folder = f;
        }
      }
      if (change.addLabels) n.labels = Array.from(new Set([...n.labels, ...change.addLabels]));
      if (change.removeLabels) n.labels = n.labels.filter((l) => !change.removeLabels!.includes(l));
      if (change.snoozeUntil === null) delete n.snoozeUntil; else if (change.snoozeUntil) { n.snoozeUntil = change.snoozeUntil; if (n.folder === "archive") n.folder = "inbox"; }
      if (change.category) n.category = change.category;
      return n;
    }) };
  });
  const change = useCallback(async (ids: string[], c: MailChange, words?: string, undo?: MailChange) => {
    if (!ids.length) return;
    const before = new Map(list.filter((s) => ids.includes(s.id)).map((s) => [s.id, s]));
    patchLocal(ids, c);
    try {
      await api.update(ids, c);
      if (words) say(words, undo ? () => {
        setHome((h) => (h ? { ...h, list: h.list.map((s) => before.get(s.id) ?? s) } : h));
        // Each email goes back the way it was.
        const groups = new Map<string, string[]>();
        for (const [id, s] of before) { const k = JSON.stringify({ folder: s.folder, read: s.read, starred: s.starred }); groups.set(k, [...(groups.get(k) ?? []), id]); }
        void Promise.all(Array.from(groups, ([k, g]) => { const b = JSON.parse(k); return api.update(g, { folder: b.folder === "drafts" || b.folder === "scheduled" || b.folder === "sent" ? undefined : b.folder, read: b.read, starred: b.starred }); })).then(() => reload(true));
      } : undefined);
    } catch (e: any) { say(e?.message || "That didn't work."); void reload(true); }
  }, [api, list, reload, say, setHome]);
  const removeForever = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    patchLocal(ids, "delete");
    try { await api.remove(ids); say(`${ids.length === 1 ? "Email" : `${ids.length.toLocaleString()} emails`} deleted for good`); } catch (e: any) { say(e?.message); void reload(true); }
  }, [api, reload, say]);

  const moveWords = (n: number, where: string) => `${n === 1 ? "Conversation" : `${n.toLocaleString()} emails`} ${where}`;
  const trash = (ids: string[]) => void change(ids, { folder: "trash" }, moveWords(ids.length, "moved to Trash"), {});
  const archive = (ids: string[]) => void change(ids, { folder: "archive" }, moveWords(ids.length, "archived"), {});
  const spam = (ids: string[]) => void change(ids, { folder: "spam" }, moveWords(ids.length, "marked as spam"), {});
  const restore = (ids: string[]) => void change(ids, { folder: "inbox" }, moveWords(ids.length, "moved back"));

  // The ones a bulk action works on: every selected conversation, or everything the view or search finds.
  const target = allMatching ? rowIds : rows.filter((r) => selected.has(r.top.thread)).flatMap((r) => r.ids);
  const inFolder = searching ? "" : view.folder;

  const openRow = (thread: string) => { setOpenThread(thread); setPanel("mail"); };
  // A tapped notification: open that exact email, in its folder (lib/mailOpen.ts). Not in the list yet (Mail was
  // already open with an older list): fetch once more, then open it.
  const wanted = useRef("");
  const refetched = useRef(false);
  const openWanted = useCallback(() => {
    const id = wanted.current || takeMailToOpen();
    if (!id) return;
    const s = list.find((x) => x.id === id);
    if (!s) { wanted.current = id; if (!refetched.current) { refetched.current = true; void reload(true); } else { wanted.current = ""; say("That email isn't here anymore."); } return; }
    wanted.current = ""; refetched.current = false;
    setQuery(""); setNavOpen(false); setCompose(null);
    setView({ folder: s.folder, ...(settings.tabs && s.folder === "inbox" ? { category: s.category || "primary" } : {}) });
    window.setTimeout(() => { setOpenThread(s.thread); setPanel("mail"); }, 0); // after the view change clears the old one
  }, [list, reload, say, settings.tabs]);
  useEffect(() => { openWanted(); }, [openWanted]);
  useEffect(() => onMailToOpen(() => openWanted()), [openWanted]);
  const threadMails = useMemo(() => (openThread ? list.filter((s) => s.thread === openThread && (s.folder !== "trash" || view.folder === "trash" || searching)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) : []), [openThread, list, view.folder, searching]);
  useEffect(() => { if (openThread && !threadMails.length) setOpenThread(null); }, [openThread, threadMails.length]);
  // The emails before and after the open one in the list (drafts open in the editor, so they are passed over), for
  // swiping and the up and down arrows.
  const readable = useMemo(() => rows.filter((r) => r.top.folder !== "drafts" && r.top.folder !== "scheduled"), [rows]);
  const openAt = readable.findIndex((r) => r.top.thread === openThread);
  const goNext = (d: 1 | -1) => {
    const r = openAt < 0 ? undefined : readable[openAt + d];
    if (!r) return;
    setOpenThread(r.top.thread);
    setCursor(rows.indexOf(r));
    const top = readerRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) readerRef.current?.scrollIntoView({ block: "start" });
  };
  // While an email is open on a phone the hub's tab bar steps aside (mail.css), so it doesn't cover the email.
  useEffect(() => {
    const html = document.documentElement;
    if (openThread) html.setAttribute("data-mail-reading", ""); else html.removeAttribute("data-mail-reading");
    return () => html.removeAttribute("data-mail-reading");
  }, [openThread]);

  const startCompose = useCallback((c: Partial<ComposeState> = {}) => {
    setCompose({ key: rid(), to: "", cc: "", bcc: "", showCc: false, subject: "", html: settings.signature ? `<br><br><div class="am-sig">--<br>${settings.signature}</div>` : "", newFiles: [], kept: [], ...c });
  }, [settings.signature]);
  const openDraft = async (id: string) => {
    try {
      const { message: m } = await api.open(id);
      setCompose({ key: rid(), id: m.id, via: m.via, to: m.to.join(", "), cc: m.cc.join(", "), bcc: m.bcc.join(", "), showCc: !!(m.cc.length || m.bcc.length), subject: m.subject, html: m.html, newFiles: [], kept: m.fileList,
        replyOf: undefined, forwardOf: undefined });
      if (m.folder === "scheduled") { await api.unschedule(m.id); void reload(true); say("Scheduled send canceled: it's a draft again"); }
    } catch (e: any) { say(e?.message); }
  };

  // Keyboard shortcuts, like the popular email apps.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey || compose && !compose.min) return;
      const row = rows[cursor];
      const ids = openThread ? threadMails.map((s) => s.id) : target.length ? target : row ? row.ids : [];
      const k = e.key;
      if (k === "c") { e.preventDefault(); startCompose(); }
      else if (k === "/") { e.preventDefault(); searchRef.current?.focus(); }
      else if (k === "j" || k === "ArrowDown" && !openThread) { e.preventDefault(); setCursor((c) => Math.min(rows.length - 1, c + 1)); if (openThread && rows[cursor + 1]) setOpenThread(rows[cursor + 1].top.thread); }
      else if (k === "k" || k === "ArrowUp" && !openThread) { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); if (openThread && rows[cursor - 1]) setOpenThread(rows[cursor - 1].top.thread); }
      else if ((k === "o" || k === "Enter") && row && !openThread) openRow(row.top.thread);
      else if (k === "u" || k === "Escape") setOpenThread(null);
      else if (k === "e" && ids.length) { archive(ids); setOpenThread(null); }
      else if (k === "#" && ids.length) { trash(ids); setOpenThread(null); }
      else if (k === "!" && ids.length) spam(ids);
      else if (k === "s" && ids.length) void change(ids, { starred: !list.find((s) => s.id === ids[0])?.starred });
      else if (k === "x" && row && !openThread) setSelected((s) => { const n = new Set(s); n.has(row.top.thread) ? n.delete(row.top.thread) : n.add(row.top.thread); return n; });
      else if (k === "I" && ids.length) void change(ids, { read: true });
      else if (k === "U" && ids.length) void change(ids, { read: false });
      else if (k === "r" || k === "a" || k === "f") { const last = threadMails[threadMails.length - 1]; if (last) void respond(k === "r" ? "reply" : k === "a" ? "all" : "forward", last.id); }
      else return;
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const respond = async (how: "reply" | "all" | "forward", id: string, text?: string) => {
    try {
      const { message: opened } = await api.open(id);
      // Pictures sent inside the email ("cid:") go into the quote as the pictures themselves, so they show here and
      // for whoever gets the reply or forward.
      const m = { ...opened, html: opened.html ? await withCidPictures(opened.html, opened, api) : opened.html };
      const when = new Date(m.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      const sig = settings.signature ? `<br><div class="am-sig">--<br>${settings.signature}</div>` : "";
      const lead = text ? `<div>${textToHtml(text)}</div>` : "<br>";
      if (how === "forward") {
        startCompose({ via: logins.find((l) => l.canSend && !l.reconnect && l.email === m.account)?.id, subject: forwardSubject(m.subject), forwardOf: m.id, kept: m.fileList.filter((f) => !f.inline),
          html: `${lead}${sig}<br><div>---------- Forwarded message ---------<br>From: ${escapeHtml(m.from.name)} &lt;${escapeHtml(m.from.email)}&gt;<br>Date: ${escapeHtml(when)}<br>Subject: ${escapeHtml(m.subject)}<br>To: ${escapeHtml(m.to.join(", "))}</div><br>${m.html || textToHtml(m.text)}` });
        return;
      }
      const via = logins.find((l) => l.canSend && !l.reconnect && (l.email === m.account || m.to.includes(l.email) || m.cc.includes(l.email)))?.id;
      const sentByMe = mine.includes(m.from.email);
      const people = how === "all" ? replyAllTo(m, mine) : { to: sentByMe ? m.to : (m.replyTo.length ? m.replyTo : [m.from.email]), cc: [] };
      startCompose({ via, to: people.to.join(", "), cc: people.cc.join(", "), showCc: people.cc.length > 0, subject: replySubject(m.subject), replyOf: m.id,
        html: `${lead}${sig}<br><div>On ${escapeHtml(when)}, ${escapeHtml(m.from.name || m.from.email)} &lt;${escapeHtml(m.from.email)}&gt; wrote:</div><blockquote class="am-quote">${m.html || textToHtml(m.text)}</blockquote>` });
    } catch (e: any) { say(e?.message); }
  };

  const confirmMail = list.find((s) => s.confirmCode && s.folder === "inbox" && Date.parse(s.at) > Date.now() - 2 * 864e5);
  const accounts = settings.accounts;
  const goView = (v: MailView) => { setView(v); setQuery(""); setPanel("mail"); setOpenThread(null); setNavOpen(false); };
  const saveSettings = async (next: MailSettings, words = "Saved") => {
    setHome((h) => (h ? { ...h, settings: next } : h));
    try { const r = await api.settings(next); setHome((h) => (h ? { ...h, settings: r.settings } : h)); say(words); } catch (e: any) { say(e?.message); void reload(true); }
  };

  const nav = <nav className={`am-nav ${navOpen ? "am-nav-open" : ""}`} aria-label="Mail folders">
    <button type="button" className="am-compose-btn" onClick={() => { startCompose(); setNavOpen(false); }} data-testid="mail-compose"><PenSquare size={16} />Compose</button>
    <div className="am-nav-list">
      {NAV_FOLDERS.map((f) => {
        const on = panel === "mail" && !searching && !view.label && !view.account && view.folder === f.id;
        const n = f.id === "inbox" ? unread.inbox : f.id === "drafts" ? unread.drafts : f.id === "scheduled" ? unread.scheduled : f.id === "spam" ? unread.spam : 0;
        if (f.id === "scheduled" && !n && !on) return null;
        return <button key={f.id} type="button" className="am-nav-row" aria-current={on ? "page" : undefined} onClick={() => goView({ folder: f.id, category: f.id === "inbox" && settings.tabs ? "primary" : undefined })} data-testid={`mail-nav-${f.id}`}>
          {f.icon}<span>{viewName({ folder: f.id }, [])}</span>{n ? <em>{n.toLocaleString()}</em> : null}
        </button>;
      })}
    </div>
    <p className="am-nav-label">Labels <button type="button" className="am-nav-add" onClick={() => { const name = window.prompt("New label"); if (name?.trim()) void saveSettings({ ...settings, labels: [...settings.labels, { id: rid(), name: name.trim().slice(0, 40), color: LABEL_COLORS[settings.labels.length % LABEL_COLORS.length] }] }, "Label added"); }} aria-label="New label" title="New label"><Plus size={14} /></button></p>
    <div className="am-nav-list">
      {settings.labels.map((l) => <button key={l.id} type="button" className="am-nav-row" aria-current={panel === "mail" && view.label === l.id ? "page" : undefined} onClick={() => goView({ folder: "all", label: l.id })}>
        <span className="am-dot" style={{ background: l.color }} /><span>{l.name}</span>{unread[`l:${l.id}`] ? <em>{unread[`l:${l.id}`]}</em> : null}
      </button>)}
      {!settings.labels.length && <p className="am-nav-empty">No labels yet</p>}
    </div>
    <p className="am-nav-label">Accounts</p>
    <div className="am-nav-list">
      <button type="button" className="am-nav-row" aria-current={panel === "mail" && view.account === "arise" ? "page" : undefined} onClick={() => goView({ folder: "inbox", account: "arise" })} title={address}><AtSign size={16} /><span>{address.split("@")[0]}</span></button>
      {Array.from(new Set([...logins.map((l) => l.email), ...accounts])).map((a) => { const l = logins.find((x) => x.email === a); return <button key={a} type="button" className="am-nav-row" aria-current={panel === "mail" && view.account === a ? "page" : undefined} onClick={() => goView({ folder: "inbox", account: a })} title={l?.error || a}><Mail size={16} /><span>{a}</span>{l?.reconnect ? <em className="am-warn" aria-label="Needs you to log in again">!</em> : unread[`a:${a}`] ? <em>{unread[`a:${a}`]}</em> : null}</button>; })}
      <button type="button" className="am-nav-row am-nav-soft" aria-current={panel === "accounts" ? "page" : undefined} onClick={() => { setPanel("accounts"); setNavOpen(false); }} data-testid="mail-nav-accounts"><Plus size={16} /><span>Add an email account</span></button>
    </div>
    <p className="am-nav-label">Tools</p>
    <div className="am-nav-list">
      <button type="button" className="am-nav-row" aria-current={panel === "cleanup" ? "page" : undefined} onClick={() => { setPanel("cleanup"); setNavOpen(false); }} data-testid="mail-nav-cleanup"><Wand2 size={16} /><span>Clean up</span></button>
      <button type="button" className="am-nav-row" aria-current={panel === "settings" ? "page" : undefined} onClick={() => { setPanel("settings"); setNavOpen(false); }} data-testid="mail-nav-settings"><Settings size={16} /><span>Settings</span></button>
      <button type="button" className="am-nav-row" aria-expanded={looksOpen} onClick={() => setLooksOpen((o) => !o)} data-testid="mail-nav-look"><Palette size={16} /><span>Look</span><em>{MAIL_LOOKS.find((l) => l.id === look)?.label}</em></button>
      {looksOpen && <div className="am-look-list" role="group" aria-label="Mail look">
        {MAIL_LOOKS.map((l) => { const c = l.id === "clean" ? { card: CLEAN_MAIL_COLORS.card, rail: CLEAN_MAIL_COLORS.side, page: CLEAN_MAIL_COLORS.page, accent: CLEAN_MAIL_COLORS.accent } : MESSENGER_LOOKS.find((x) => x.id === l.id)?.colors; return <button key={l.id} type="button" className="am-nav-row" aria-pressed={look === l.id} title={l.detail} onClick={() => setLook(l.id)} data-testid={`mail-look-${l.id}`}>
          <span className="am-look-swatch" style={{ background: c ? c.card : "linear-gradient(135deg,#fff 50%,#191919 50%)" }} aria-hidden><i style={{ background: c ? (c.rail === "transparent" ? c.page : c.rail) : "transparent" }} /><b style={{ background: c ? c.accent : "#2383e2" }} /></span>
          <span>{l.label}</span>{look === l.id && <Check size={15} />}
        </button>; })}
      </div>}
    </div>
  </nav>;

  const allChecked = rows.length > 0 && (allMatching || rows.every((r) => selected.has(r.top.thread)));
  const someChecked = selected.size > 0 || allMatching;
  const count = allMatching ? rowIds.length : target.length;
  const bulk = <div className="am-bulk" role="toolbar" aria-label="Selected emails">
    <span className="am-bulk-count">{allMatching ? `All ${rows.length.toLocaleString()}` : selected.size.toLocaleString()} selected</span>
    {inFolder === "trash" || inFolder === "spam" ? <>
      <button type="button" className="am-tool" onClick={() => restore(target)}><Undo2 size={15} />{inFolder === "spam" ? "Not spam" : "Restore"}</button>
      <button type="button" className="am-tool am-danger" onClick={() => { if (window.confirm(`Delete ${count.toLocaleString()} email${count === 1 ? "" : "s"} for good? This can't be undone.`)) void removeForever(target); }} data-testid="mail-bulk-forever"><Trash2 size={15} />Delete forever</button>
    </> : <>
      {inFolder !== "archive" && <button type="button" className="am-tool" onClick={() => archive(target)} title="Archive (e)"><Archive size={15} />Archive</button>}
      <button type="button" className="am-tool am-danger" onClick={() => trash(target)} title="Delete (#)" data-testid="mail-bulk-delete"><Trash2 size={15} />Delete</button>
      <button type="button" className="am-tool" onClick={() => void change(target, { read: true })} title="Mark read (Shift+I)"><MailOpen size={15} />Read</button>
      <button type="button" className="am-tool" onClick={() => void change(target, { read: false })} title="Mark unread (Shift+U)"><Mail size={15} />Unread</button>
      <MenuButton title="Snooze" icon={<AlarmClock size={15} />} label="Snooze" className="am-tool">{(close) => <LaterMenu close={close} pickLabel="Snooze until" onPick={(d) => void change(target, { snoozeUntil: d.toISOString() }, `Snoozed until ${whenLabel(d)}`)} />}</MenuButton>
      <MenuButton title="Label" icon={<Tag size={15} />} label="Label" className="am-tool">{(close) => <>{settings.labels.map((l) => <button key={l.id} type="button" role="menuitem" onClick={() => { void change(target, { addLabels: [l.id] }, `Labeled ${l.name}`); close(); }}><span className="am-dot" style={{ background: l.color }} />{l.name}</button>)}{!settings.labels.length && <p className="am-faint am-pad">Make a label in the menu first.</p>}</>}</MenuButton>
      <MenuButton title="More" icon={<MoreHorizontal size={15} />} className="am-tool">{(close) => <>
        <button type="button" role="menuitem" onClick={() => { void change(target, { starred: true }, "Starred"); close(); }}><Star size={15} />Star</button>
        <button type="button" role="menuitem" onClick={() => { void change(target, { starred: false }); close(); }}><Star size={15} />Remove star</button>
        {view.folder === "inbox" && settings.tabs && (["primary", "updates", "promotions"] as MailCategory[]).filter((c) => c !== view.category).map((c) => <button key={c} type="button" role="menuitem" onClick={() => { void change(target, { category: c }, `Moved to ${CATEGORY_NAME[c]}`); close(); }}><Inbox size={15} />Move to {CATEGORY_NAME[c]}</button>)}
        {inFolder !== "inbox" && <button type="button" role="menuitem" onClick={() => { void change(target, { folder: "inbox" }, "Moved to Inbox"); close(); }}><Inbox size={15} />Move to Inbox</button>}
        <button type="button" role="menuitem" onClick={() => { spam(target); close(); }}><ShieldAlert size={15} />Report spam</button>
      </>}</MenuButton>
    </>}
    <button type="button" className="am-icon-btn" onClick={() => { setSelected(new Set()); setAllMatching(false); }} aria-label="Clear selection" title="Clear selection"><X size={16} /></button>
  </div>;

  const picking = selecting || someChecked;
  const list_ = <section className={`am-list ${openThread ? "am-hide-phone" : ""} ${picking ? "am-selecting" : ""} ${view.folder === "trash" || view.folder === "spam" ? "am-keep-head" : ""}`} aria-label={viewName(view, settings.labels)}>
    <div className="am-phone-head">
      <button type="button" className="am-icon-btn" onClick={() => setNavOpen(true)} aria-label="Folders" data-testid="mail-phone-folders"><List size={20} /></button>
      <h1>{searching ? "Search" : viewName(view, settings.labels)}</h1>
      <button type="button" className="am-pill" onClick={() => { if (picking) { setSelected(new Set()); setAllMatching(false); setSelecting(false); } else setSelecting(true); }} aria-pressed={picking} data-testid="mail-phone-select">{picking ? "Done" : "Select"}</button>
      <button type="button" className="am-icon-btn am-phone-compose" onClick={() => startCompose()} aria-label="Write an email" data-testid="mail-phone-compose"><PenSquare size={18} /></button>
    </div>
    <div className="am-list-top">
      <label className="am-search">
        <Search size={15} />
        <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search mail`} aria-label="Search mail" data-testid="mail-search" />
        {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X size={14} /></button>}
      </label>
      <button type="button" className="am-icon-btn" onClick={() => void reload(true).then(() => say("Up to date"))} aria-label="Refresh" title="Refresh"><RefreshCw size={16} /></button>
    </div>
    {!searching && view.folder === "inbox" && settings.tabs && !view.account && <div className="am-tabs" role="tablist">
      {(["primary", "updates", "promotions"] as MailCategory[]).map((c) => <button key={c} type="button" role="tab" aria-selected={view.category === c} onClick={() => setView({ ...view, category: c })} data-testid={`mail-tab-${c}`}>
        {CATEGORY_NAME[c]}{tabUnread[c] ? <em>{tabUnread[c]}</em> : null}
      </button>)}
    </div>}
    {confirmMail && !searching && <div className="am-banner" data-testid="mail-confirm-code">
      <Check size={16} /><span>Your Gmail forwarding code: <b>{confirmMail.confirmCode}</b></span>
      <button type="button" className="am-btn" onClick={() => { void navigator.clipboard?.writeText(confirmMail.confirmCode || ""); say("Code copied"); }}><Copy size={14} />Copy</button>
    </div>}
    <div className="am-list-head">
      <input type="checkbox" checked={allChecked} ref={(el) => { if (el) el.indeterminate = someChecked && !allChecked; }} onChange={() => { if (allChecked) { setSelected(new Set()); setAllMatching(false); } else setSelected(new Set(rows.map((r) => r.top.thread))); }} aria-label="Select all" data-testid="mail-select-all" />
      {someChecked ? bulk : <div className="am-list-title">
        <h2>{searching ? "Search results" : viewName(view, settings.labels)}{view.account && view.account !== "arise" ? <small>{view.account}</small> : null}</h2>
        <span className="am-faint">{shown.length.toLocaleString()}</span>
        {!searching && (view.folder === "trash" || view.folder === "spam") && shown.length > 0 && <button type="button" className="am-link" onClick={() => { if (window.confirm(`Delete everything in ${FOLDER_NAME[view.folder as MailFolder]} for good?`)) { const ids = list.filter((s) => s.folder === view.folder).map((s) => s.id); patchLocal(ids, "delete"); void api.empty(view.folder as "trash" | "spam").then(() => say(`${FOLDER_NAME[view.folder as MailFolder]} emptied`)); } }} data-testid="mail-empty">Empty {FOLDER_NAME[view.folder as MailFolder]} now</button>}
      </div>}
    </div>
    {someChecked && !allMatching && allChecked && rows.length > 0 && <p className="am-select-all">All {rows.length} conversations on screen are selected. <button type="button" className="am-link" onClick={() => setAllMatching(true)}>Select all {rowIds.length.toLocaleString()} emails {searching ? "this search finds" : `in ${viewName(view, settings.labels)}`}</button></p>}
    {(view.folder === "trash" || view.folder === "spam") && !searching && <p className="am-hint">Emails in {FOLDER_NAME[view.folder as MailFolder]} are deleted for good after {MAIL_LIMITS.trashDays} days.</p>}
    <ul className="am-rows" data-testid="mail-rows">
      {rows.map((r, i) => {
        const s = r.top;
        const sel = allMatching || selected.has(s.thread);
        const who = s.folder === "sent" || s.folder === "drafts" || s.folder === "scheduled" ? `To: ${s.to.join(", ") || "(no one yet)"}` : r.people.length > 1 ? r.people.slice(0, 3).join(", ") : s.from.name || s.from.email;
        return <li key={s.thread} className={`am-row ${r.unread ? "am-unread" : ""} ${sel ? "am-selected" : ""} ${openThread === s.thread ? "am-current" : ""} ${cursor === i ? "am-cursor" : ""}`} data-testid="mail-row">
          <input type="checkbox" checked={sel} onChange={() => { setAllMatching(false); setSelected((x) => { const n = new Set(x); n.has(s.thread) ? n.delete(s.thread) : n.add(s.thread); return n; }); }} aria-label={`Select ${s.subject}`} />
          <button type="button" className={`am-star ${s.starred ? "am-on" : ""}`} onClick={() => void change(r.ids.slice(0, 1), { starred: !s.starred })} aria-label={s.starred ? "Remove star" : "Star"} aria-pressed={s.starred}><Star size={16} /></button>
          <button type="button" className="am-row-main" onClick={() => { setCursor(i); if (s.folder === "drafts" || s.folder === "scheduled") void openDraft(s.id); else openRow(s.thread); }}>
            <span className="am-row-who">{who}{r.count > 1 && <span className="am-count">{r.count}</span>}</span>
            <span className="am-row-what">
              {s.pinned && <Pin size={13} className="am-pin" aria-label="Pinned" />}
              {s.labels.map((l) => { const lb = settings.labels.find((x) => x.id === l); return lb ? <span key={l} className="am-chip" style={{ background: `${lb.color}22`, color: lb.color }}>{lb.name}</span> : null; })}
              {s.account && !view.account && <span className="am-chip am-chip-acct" title={`Sent to ${s.account}`}>{s.account.split("@")[0]}</span>}
              <b>{s.subject || "(no subject)"}</b><span className="am-snippet"> — {cleanSnippet(s.snippet)}</span>
            </span>
            {/* On a phone the preview is a line of its own, under the subject (mail.css). */}
            <span className="am-row-snip">{cleanSnippet(s.snippet)}</span>
            <span className="am-row-when">
              {s.files > 0 && <Paperclip size={13} aria-label="Has files" />}
              {s.folder === "scheduled" && s.sendAt ? <span className="am-sched">{shortWhen(s.sendAt)}</span> : isSnoozed(s) ? <span className="am-sched"><AlarmClock size={12} />{shortWhen(s.snoozeUntil!)}</span> : shortWhen(s.at)}
            </span>
          </button>
          <span className="am-row-quick">
            {s.folder !== "trash" && s.folder !== "archive" && s.folder !== "drafts" && <button type="button" onClick={() => archive(r.ids)} aria-label="Archive" title="Archive"><Archive size={15} /></button>}
            <button type="button" onClick={() => (s.folder === "trash" ? (window.confirm("Delete for good?") && void removeForever(r.ids)) : trash(r.ids))} aria-label="Delete" title="Delete"><Trash2 size={15} /></button>
            <button type="button" onClick={() => void change(r.ids, { read: r.unread })} aria-label={r.unread ? "Mark read" : "Mark unread"} title={r.unread ? "Mark read" : "Mark unread"}>{r.unread ? <MailOpen size={15} /> : <Mail size={15} />}</button>
          </span>
        </li>;
      })}
    </ul>
    {!rows.length && <div className="am-empty">
      {searching ? <><Search size={26} /><p>Nothing matches. Try fewer words, or search with from:, subject:, has:attachment, is:unread, older_than:30d.</p></>
        : view.folder === "inbox" ? <><Inbox size={26} /><p>{list.length ? "You're all caught up." : <>Nothing here yet. Mail sent to <b>{address}</b> lands here.</>}</p>{!accounts.length && !logins.length && <button type="button" className="am-btn" onClick={() => setPanel("accounts")}><Plus size={15} />Bring in your other email</button>}</>
        : <><Mail size={26} /><p>Nothing in {viewName(view, settings.labels)}.</p></>}
    </div>}
  </section>;

  return <div ref={rootRef} className="amail" data-testid="arise-mail" {...lookAttrs}>
    {navOpen && <button type="button" className="am-scrim" aria-label="Close folders" onClick={() => setNavOpen(false)} />}
    {nav}
    {panel === "mail" && <>
      {list_}
      <section ref={readerRef} className={`am-reader ${openThread ? "" : "am-hide-phone"}`} aria-label="Email">
        {openThread && threadMails.length ? <SwipeReader canPrev={openAt > 0} canNext={openAt >= 0 && openAt < readable.length - 1} onGo={goNext}><MailThread key={openThread} mails={threadMails} api={api} settings={settings} mine={mine} address={address}
          place={openAt >= 0 ? `${openAt + 1} of ${readable.length}` : ""} onPrev={openAt > 0 ? () => goNext(-1) : undefined} onNext={openAt >= 0 && openAt < readable.length - 1 ? () => goNext(1) : undefined}
          onBack={() => setOpenThread(null)} change={change} trash={(ids) => { trash(ids); setOpenThread(null); }} archive={(ids) => { archive(ids); setOpenThread(null); }} spam={(ids) => { spam(ids); setOpenThread(null); }}
          respond={respond} saveSettings={saveSettings} say={say} removeForever={(ids) => { void removeForever(ids); setOpenThread(null); }} /></SwipeReader>
          : <div className="am-reader-empty"><Mail size={30} /><p>{rows.length ? "Pick an email to read it" : ""}</p><p className="am-faint">Press c to write, / to search, j and k to move.</p></div>}
      </section>
    </>}
    <BackContext.Provider value={() => setPanel("mail")}>
    {panel === "cleanup" && <CleanUp list={list} settings={settings} api={api} change={change} removeForever={removeForever} saveSettings={saveSettings} say={say} onOpenSender={(email) => { setPanel("mail"); setView({ folder: "all" }); setQuery(`from:${email}`); }} />}
    {panel === "settings" && <MailSettingsPanel home={home} api={api} save={saveSettings} reload={reload} />}
    {panel === "accounts" && <Accounts address={address} settings={settings} list={list} save={saveSettings} say={say} api={api} logins={logins} msReady={msReady} reloadLogins={loadLogins} reload={reload} />}
    </BackContext.Provider>
    {compose && <Compose key={compose.key} start={compose} api={api} settings={settings} list={list} address={address} logins={logins}
      onClose={(saved) => { setCompose(null); if (saved) void reload(true); }} onMin={(min) => setCompose((c) => (c ? { ...c, min } : c))} say={say} reload={reload} reopen={(c) => setCompose({ ...c, key: rid() })} />}
    {toast && <div className="am-toast" role="status" data-testid="mail-toast"><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { toast.undo!(); setToast(null); }} data-testid="mail-undo">Undo</button>}<button type="button" onClick={() => setToast(null)} aria-label="Close"><X size={14} /></button></div>}
  </div>;
}

/** Back to the mail from Settings, Clean up and Accounts. On a phone those fill the screen and the folders button
 *  lives on the mail list, so without this there was no way out (the owner, Dec 13, 2026). */
const BackContext = createContext<() => void>(() => {});
function PanelBack() {
  const back = useContext(BackContext);
  return <button type="button" className="am-back" onClick={back} data-testid="mail-panel-back"><ArrowLeft size={18} />Inbox</button>;
}

// ─── One conversation ──────────────────────────────────────────────────────

function MailThread({ mails, api, settings, mine, address, place, onPrev, onNext, onBack, change, trash, archive, spam, respond, saveSettings, say, removeForever }: {
  mails: MailSummary[]; api: MailApi; settings: MailSettings; mine: string[]; address: string; place: string; onPrev?: () => void; onNext?: () => void; onBack: () => void;
  change: (ids: string[], c: MailChange, words?: string, undo?: MailChange) => Promise<void>; trash: (ids: string[]) => void; archive: (ids: string[]) => void; spam: (ids: string[]) => void;
  respond: (how: "reply" | "all" | "forward", id: string, text?: string) => Promise<void>; saveSettings: (s: MailSettings, w?: string) => Promise<void>; say: (t: string) => void; removeForever: (ids: string[]) => void;
}) {
  const ids = mails.map((m) => m.id);
  const last = mails[mails.length - 1];
  const top = mails[0];
  const [full, setFull] = useState<Record<string, MailMessage>>({});
  const [open, setOpen] = useState<Set<string>>(() => new Set([last.id, ...mails.filter((m) => !m.read).map((m) => m.id)]));
  const [ai, setAi] = useState<{ busy?: "sum" | "reply"; summary?: MailAiSummary; replies?: { label: string; text: string }[]; err?: string }>({});
  // Each open email is asked for once, and its answer is kept even if the list reloads meanwhile (Dec 19, 2026: an
  // email could stay on "Opening…" because a reload threw the answer away). A failed one can be tried again.
  const asked = useRef(new Set<string>());
  const mounted = useRef(true);
  const [failed, setFailed] = useState<Record<string, string>>({});
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    for (const id of open) {
      if (full[id] || failed[id] || asked.current.has(id)) continue;
      asked.current.add(id);
      api.open(id).then((r) => { if (mounted.current) setFull((f) => ({ ...f, [id]: r.message })); })
        .catch((e) => { asked.current.delete(id); if (mounted.current) setFailed((x) => ({ ...x, [id]: e?.message || "This email couldn't open." })); });
    }
  }, [open, api, full, failed]);
  const starred = mails.some((m) => m.starred);
  const pinned = mails.some((m) => m.pinned);
  const inTrash = top.folder === "trash" || top.folder === "spam";
  const from = mails.find((m) => !mine.includes(m.from.email))?.from;
  const unsub = mails.find((m) => m.unsub);
  /** Add to tasks (the owner, Dec 7, 2026): the email goes on the open hub's to-do list (LifeHub, FamilyHub, your own
   *  hubs and WorkHub all supply it, lib/hubTasksBridge.ts), named by its subject, with who sent it in the notes. */
  const hubTasks = useHubTasks();
  const [tasked, setTasked] = useState(false);
  const addToTasks = () => {
    if (!hubTasks || tasked) return;
    const who = from ? (from.name || from.email) : top.from.name || top.from.email;
    const when = new Date(last.at);
    const notes = `Email from ${who}${isNaN(when.getTime()) ? "" : `, ${when.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`} (Arise Email)${last.snippet ? `\n\n${last.snippet}` : ""}`;
    hubTasks.add((top.subject || "(No subject)").slice(0, 200), notes);
    setTasked(true);
    say(`Added to your ${hubTasks.hub === "work" ? "to-dos" : "tasks"}`);
  };
  const block = () => {
    if (!from || !window.confirm(`Block ${from.email}? Their mail won't reach you any more, and this conversation goes to Trash.`)) return;
    void saveSettings({ ...settings, blocked: Array.from(new Set([...settings.blocked, from.email])) }, `${from.email} blocked`);
    trash(ids);
  };
  const doUnsub = async () => {
    if (!unsub) return;
    try {
      const r = await api.unsubscribe(unsub.id);
      if (r.open) window.open(r.open, "_blank", "noopener");
      say(r.done ? "Unsubscribed" : "The unsubscribe page is open");
    } catch (e: any) { say(e.message); }
  };
  const summarize = async () => { setAi({ busy: "sum" }); try { setAi({ summary: (await api.summarize(last.id)).summary }); } catch (e: any) { setAi({ err: e.message }); } };
  const suggest = async () => { setAi((a) => ({ ...a, busy: "reply" })); try { const r = await api.replies(last.id); setAi((a) => ({ ...a, busy: undefined, replies: r.replies })); } catch (e: any) { setAi((a) => ({ ...a, busy: undefined, err: e.message })); } };

  return <article className="am-thread" data-testid="mail-thread">
    <div className="am-thread-bar" role="toolbar" aria-label="Conversation">
      <button type="button" className="am-icon-btn" onClick={onBack} aria-label="Back to the list" title="Back (u)"><ArrowLeft size={17} /></button>
      {/* On a phone: the one before and after in the list, and where this one is (swiping does the same). */}
      <button type="button" className="am-icon-btn am-phone-only" onClick={onPrev} disabled={!onPrev} aria-label="Previous email" data-testid="mail-prev"><ChevronUp size={18} /></button>
      <button type="button" className="am-icon-btn am-phone-only" onClick={onNext} disabled={!onNext} aria-label="Next email" data-testid="mail-next"><ChevronDown size={18} /></button>
      {place && <span className="am-place am-phone-only">{place}</span>}
      <span className="am-grow am-phone-only" />
      {inTrash ? <>
        <button type="button" className="am-tool" onClick={() => void change(ids, { folder: "inbox" }, "Moved back")}><Undo2 size={15} />{top.folder === "spam" ? "Not spam" : "Restore"}</button>
        <button type="button" className="am-tool am-danger" onClick={() => window.confirm("Delete for good?") && removeForever(ids)}><Trash2 size={15} />Delete forever</button>
      </> : <>
        {top.folder !== "archive" && <button type="button" className="am-icon-btn" onClick={() => archive(ids)} aria-label="Archive" title="Archive (e)"><Archive size={17} /></button>}
        <button type="button" className="am-icon-btn am-hide-phone" onClick={() => spam(ids)} aria-label="Report spam" title="Report spam (!)"><ShieldAlert size={17} /></button>
        <button type="button" className="am-icon-btn" onClick={() => trash(ids)} aria-label="Delete" title="Delete (#)" data-testid="mail-thread-delete"><Trash2 size={17} /></button>
        {hubTasks && <button type="button" className="am-icon-btn am-hide-phone" onClick={addToTasks} disabled={tasked} aria-label={tasked ? "Added to tasks" : "Add to tasks"} title={tasked ? "Added to tasks" : "Add to tasks"} data-testid="mail-add-task">{tasked ? <Check size={17} /> : <ListTodo size={17} />}</button>}
        <button type="button" className="am-icon-btn am-hide-phone" onClick={() => { void change(ids, { read: false }); onBack(); }} aria-label="Mark unread" title="Mark unread"><Mail size={17} /></button>
        <MenuButton title="Snooze" icon={<AlarmClock size={17} />}>{(close) => <LaterMenu close={close} pickLabel="Snooze until" onPick={(d) => { void change(ids, { snoozeUntil: d.toISOString() }, `Snoozed until ${whenLabel(d)}`); onBack(); }} />}</MenuButton>
        <MenuButton title="Label" icon={<Tag size={17} />}>{(close) => <>{settings.labels.map((l) => { const has = mails.every((m) => m.labels.includes(l.id)); return <button key={l.id} type="button" role="menuitemcheckbox" aria-checked={has} onClick={() => { void change(ids, has ? { removeLabels: [l.id] } : { addLabels: [l.id] }); close(); }}><span className="am-dot" style={{ background: l.color }} />{l.name}{has && <Check size={14} />}</button>; })}{!settings.labels.length && <p className="am-faint am-pad">Make a label in the menu first.</p>}</>}</MenuButton>
      </>}
      <span className="am-grow am-hide-phone" />
      {/* Reply and Forward at the top too (the owner, Dec 6, 2026), so you don't have to scroll to the end. */}
      <button type="button" className="am-icon-btn am-hide-phone" onClick={() => void respond("reply", last.id)} aria-label="Reply" title="Reply (r)" data-testid="mail-top-reply"><Reply size={17} /></button>
      <button type="button" className="am-icon-btn am-hide-phone" onClick={() => void respond("forward", last.id)} aria-label="Forward" title="Forward (f)" data-testid="mail-top-forward"><Forward size={17} /></button>
      <button type="button" className={`am-icon-btn am-hide-phone ${pinned ? "am-on" : ""}`} onClick={() => void change(ids, { pinned: !pinned }, pinned ? "Unpinned" : "Pinned to the top of your inbox")} aria-pressed={pinned} aria-label={pinned ? "Unpin" : "Pin to top"} title={pinned ? "Unpin" : "Pin to the top"}><Pin size={17} /></button>
      <button type="button" className={`am-icon-btn am-hide-phone am-star ${starred ? "am-on" : ""}`} onClick={() => void change(ids, { starred: !starred })} aria-pressed={starred} aria-label={starred ? "Remove star" : "Star"} title="Star (s)"><Star size={17} /></button>
      <MenuButton title="More" icon={<MoreHorizontal size={17} />}>{(close) => <>
        {/* On a phone the buttons the bar has no room for are here. */}
        <button type="button" role="menuitem" className="am-menu-phone" onClick={() => { void change(ids, { starred: !starred }); close(); }}><Star size={15} />{starred ? "Remove star" : "Star"}</button>
        <button type="button" role="menuitem" className="am-menu-phone" onClick={() => { void change(ids, { pinned: !pinned }, pinned ? "Unpinned" : "Pinned to the top of your inbox"); close(); }}><Pin size={15} />{pinned ? "Unpin" : "Pin to the top"}</button>
        {!inTrash && <button type="button" role="menuitem" className="am-menu-phone" onClick={() => { void change(ids, { read: false }); close(); onBack(); }}><Mail size={15} />Mark unread</button>}
        {!inTrash && hubTasks && !tasked && <button type="button" role="menuitem" className="am-menu-phone" onClick={() => { addToTasks(); close(); }}><ListTodo size={15} />Add to tasks</button>}
        {!inTrash && <button type="button" role="menuitem" className="am-menu-phone" onClick={() => { spam(ids); close(); }}><ShieldAlert size={15} />Report spam</button>}
        {unsub && <button type="button" role="menuitem" onClick={() => { void doUnsub(); close(); }}><X size={15} />Unsubscribe</button>}
        {from && <button type="button" role="menuitem" onClick={() => { block(); close(); }}><Ban size={15} />Block {from.email}</button>}
        {from && <button type="button" role="menuitem" onClick={() => { void saveSettings({ ...settings, rules: [...settings.rules, { id: rid(), field: "from", contains: from.email, action: "archive" }] }, "From now on, their mail skips the inbox"); close(); }}><Archive size={15} />Always archive mail like this</button>}
        <button type="button" role="menuitem" onClick={() => { window.print(); close(); }}><FileText size={15} />Print</button>
      </>}</MenuButton>
    </div>
    <h1 className="am-subject">{top.subject || "(no subject)"}{mails.flatMap((m) => m.labels).filter((v, i, a) => a.indexOf(v) === i).map((l) => { const lb = settings.labels.find((x) => x.id === l); return lb ? <span key={l} className="am-chip" style={{ background: `${lb.color}22`, color: lb.color }}>{lb.name}</span> : null; })}</h1>
    {top.confirmCode && <div className="am-banner"><Check size={16} /><span>Gmail forwarding code: <b>{top.confirmCode}</b>. Type it in Gmail's Forwarding settings to finish.</span></div>}
    {unsub && !inTrash && <p className="am-unsub-line">This is from a mailing list. <button type="button" className="am-link" onClick={() => void doUnsub()} data-testid="mail-unsubscribe">Unsubscribe</button></p>}
    <div className="am-ai">
      {!ai.summary && <button type="button" className="am-ai-btn" onClick={() => void summarize()} disabled={!!ai.busy} data-testid="mail-ai-summary">{ai.busy === "sum" ? <Loader2 className="am-spin" size={14} /> : <Sparkles size={14} />}Summarize</button>}
      {ai.summary && <div className="am-ai-card"><p><Sparkles size={14} /> <b>{ai.summary.gist}</b></p>
        {ai.summary.points.length > 0 && <ul>{ai.summary.points.map((p) => <li key={p}>{p}</li>)}</ul>}
        {ai.summary.dates.length > 0 && <p className="am-faint">Dates: {ai.summary.dates.join(" · ")}</p>}
        {ai.summary.todo.length > 0 && <p className="am-faint">To do: {ai.summary.todo.join(" · ")}</p>}
      </div>}
      {ai.err && <p className="am-bad">{ai.err}</p>}
    </div>
    {mails.map((m) => {
      const isOpen = open.has(m.id);
      const f = full[m.id];
      return <section key={m.id} className={`am-msg ${isOpen ? "am-msg-open" : ""}`}>
        <button type="button" className="am-msg-head" onClick={() => setOpen((o) => { const n = new Set(o); n.has(m.id) && m.id !== last.id ? n.delete(m.id) : n.add(m.id); return n; })} aria-expanded={isOpen}>
          <Avatar name={m.from.name} email={m.from.email} size={36} />
          <span className="am-msg-who"><b>{m.from.name || m.from.email}</b>{m.from.name && <span className="am-faint"> &lt;{m.from.email}&gt;</span>}
            {isOpen ? <span className="am-msg-to">to {[...m.to, ...m.cc].map((t) => (mine.includes(t) ? "me" : t)).join(", ") || "me"}{m.account ? ` · via ${m.account}` : ""}</span> : <span className="am-msg-to">{cleanSnippet(m.snippet)}</span>}
          </span>
          <span className="am-faint am-msg-when">{longWhen(m.at)}</span>
        </button>
        {isOpen && (f ? <>
          <MailBody message={f} api={api} settings={settings} saveSettings={saveSettings} />
          {f.fileList.filter((x) => !x.inline).length > 0 && <div className="am-files">{f.fileList.filter((x) => !x.inline).map((x) => <button key={x.id} type="button" className="am-file" onClick={() => void api.file(f.id, x.id).then((b) => { const url = URL.createObjectURL(b); const a = document.createElement("a"); a.href = url; a.download = x.name; a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 60000); }).catch((e) => say(e.message))}>
            <FileIcon size={18} /><span><b>{x.name}</b><span className="am-faint">{sizeLabel(x.size)}</span></span><Download size={15} />
          </button>)}</div>}
          {f.confirmLink && <p><a className="am-link" href={f.confirmLink} target="_blank" rel="noreferrer noopener">Open Google's confirmation link</a></p>}
        </> : failed[m.id] ? <p className="am-faint am-pad">{failed[m.id]} <button type="button" className="am-link" onClick={() => setFailed((x) => { const n = { ...x }; delete n[m.id]; return n; })} data-testid="mail-open-retry">Try again</button></p>
          : <p className="am-faint am-pad"><Loader2 className="am-spin" size={14} /> Opening…</p>)}
      </section>;
    })}
    {!inTrash && last.folder !== "drafts" && <div className="am-reply-bar">
      <button type="button" className="am-btn" onClick={() => void respond("reply", last.id)} data-testid="mail-reply"><Reply size={15} />Reply</button>
      {last.to.length + last.cc.length > 1 && <button type="button" className="am-btn" onClick={() => void respond("all", last.id)}><ReplyAll size={15} />Reply all</button>}
      <button type="button" className="am-btn" onClick={() => void respond("forward", last.id)} data-testid="mail-forward"><Forward size={15} />Forward</button>
      {!mine.includes(last.from.email) && <button type="button" className="am-ai-btn" onClick={() => void suggest()} disabled={!!ai.busy} data-testid="mail-ai-replies">{ai.busy === "reply" ? <Loader2 className="am-spin" size={14} /> : <Sparkles size={14} />}Suggest replies</button>}
    </div>}
    {ai.replies && ai.replies.length > 0 && <div className="am-smart">
      {ai.replies.map((r) => <button key={r.label + r.text.slice(0, 20)} type="button" className="am-smart-reply" onClick={() => void respond("reply", last.id, r.text)}><b>{r.label}</b><span>{r.text}</span></button>)}
    </div>}
    <p className="am-faint am-pad">Your address: {address}</p>
  </article>;
}

/** An email's HTML with its "cid:" pictures written in as data: pictures (any that can't be fetched stay as they were). */
async function withCidPictures(html: string, m: MailMessage, api: MailApi): Promise<string> {
  const used = cidsIn(html);
  const files = m.fileList.filter((f) => f.cid && used.has(cidKey(f.cid)));
  if (!files.length) return html;
  const asData = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(b); });
  const pairs = await Promise.all(files.map(async (f) => { try { return [cidKey(f.cid!), await asData(await api.file(m.id, f.id))] as const; } catch { return null; } }));
  const data = Object.fromEntries(pairs.filter((p): p is readonly [string, string] => !!p));
  return html.replace(/cid:([^"'\s)>]+)/gi, (all, cid: string) => data[cidKey(cid)] || all);
}

/** A "cid:" picture's name as one key: mailers write the same one as "a@b", "a%40b" or "<A@B>". */
const cidKey = (cid: string) => { let c = cid.replace(/[<>]/g, "").trim(); try { c = decodeURIComponent(c); } catch { /* as written */ } return c.toLowerCase(); };
const cidsIn = (html: string) => new Set(Array.from(html.matchAll(/cid:([^"'\s)>]+)/gi), (m) => cidKey(m[1])));

/** An email's own HTML, in a frame where it can't run anything. Pictures show, unless you turned on "Hide pictures"
 *  in Settings; then they wait until you allow them. An email wider than the screen is shrunk to fit it. */
function MailBody({ message, api, settings, saveSettings }: { message: MailMessage; api: MailApi; settings: MailSettings; saveSettings: (s: MailSettings, w?: string) => Promise<void> }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const swipe = useContext(SwipeContext);
  const [inline, setInline] = useState<Record<string, string>>({});
  const [allow, setAllow] = useState(!settings.hidePictures || settings.imageSenders.includes(message.from.email));
  const html = message.html || `<pre style="white-space:pre-wrap;font:inherit">${escapeHtml(message.text)}</pre>`;
  const remote = /<img[^>]+src=["']?https?:/i.test(html) || /url\(\s*['"]?https?:/i.test(html);
  // Pictures sent inside the email ("cid:") need the sign-in, so they are fetched here.
  useEffect(() => {
    let live = true;
    const urls: string[] = [];
    const used = cidsIn(html);
    const want = message.fileList.filter((f) => f.cid && used.has(cidKey(f.cid)));
    void Promise.all(want.map(async (f) => { try { const u = URL.createObjectURL(await api.file(message.id, f.id)); urls.push(u); return [cidKey(f.cid!), u] as const; } catch { return null; } }))
      .then((pairs) => { if (live) setInline(Object.fromEntries(pairs.filter((p): p is readonly [string, string] => !!p))); });
    return () => { live = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [message.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const doc = useMemo(() => {
    const body = html.replace(/cid:([^"'\s)>]+)/gi, (all, cid: string) => inline[cidKey(cid)] || all);
    const csp = `default-src 'none'; img-src data: blob:${allow ? " https: http:" : ""}; style-src 'unsafe-inline'${allow ? " https:" : ""}; font-src data:${allow ? " https:" : ""}; media-src data: blob:`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>html{touch-action:pan-y pinch-zoom}html,body{margin:0;padding:0;background:#fff;color:#1f1f1f;font:14px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Arial,sans-serif;overflow-wrap:anywhere}body{padding:4px 2px 12px}img{max-width:100%;height:auto}blockquote{margin:0 0 0 .8ex;border-left:2px solid #ddd;padding-left:1ex;color:#555}table{max-width:100%}a{color:#1a5fd0}pre{white-space:pre-wrap}#am-fit{min-width:0}</style></head><body><div id="am-fit">${body}</div></body></html>`;
  }, [html, inline, allow]);
  // Only ever grows to the email's height: an email sized to its window (height: 100%) would otherwise grow each time.
  const fit = () => {
    const f = ref.current; const d = f?.contentDocument;
    if (!f || !d?.body) return;
    // An email laid out wider than the screen (most newsletters are 600px or more) is shrunk to fit, the way Apple Mail
    // and Gmail do it: an iPhone can't scroll sideways inside the frame, so its right side was cut off. The email keeps
    // its own width and is scaled down as a whole, and the frame takes the scaled height.
    const box = d.getElementById("am-fit");
    const room = d.body.clientWidth - 4;
    if (box && room > 0) {
      const natural = Math.max(Number(box.dataset.w || 0), box.scrollWidth);
      if (natural > room + 1) {
        const scale = Math.max(0.25, room / natural);
        box.dataset.w = String(natural);
        box.style.width = `${natural}px`;
        box.style.transformOrigin = "0 0";
        box.style.transform = `scale(${scale})`;
        d.documentElement.style.overflow = "hidden";
        f.style.height = `${Math.min(20000, Math.max(60, Math.ceil(box.offsetHeight * scale) + 16)) + 4}px`;
        return;
      }
    }
    const want = Math.min(20000, Math.max(60, d.documentElement.scrollHeight));
    if (want > f.clientHeight + 1 || !f.style.height) f.style.height = `${want + 4}px`;
  };
  useEffect(() => { const t = window.setTimeout(fit, 400); return () => window.clearTimeout(t); }, [doc]);
  // The email grows as its pictures and fonts arrive (an iPhone can't scroll inside the frame, so a frame measured too
  // early cut the rest of the email off): it is measured again each time its size changes, and as each picture loads.
  const grow = useRef<() => void>(() => {});
  const onFrameLoad = () => {
    fit();
    grow.current();
    const d = ref.current?.contentDocument;
    if (!d?.documentElement) return;
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => fit()) : null;
    ro?.observe(d.documentElement);
    if (d.body) ro?.observe(d.body);
    const fitBox = d.getElementById("am-fit");
    if (fitBox) ro?.observe(fitBox);
    const imgs = Array.from(d.images);
    for (const im of imgs) { im.addEventListener("load", fit); im.addEventListener("error", fit); }
    const late = [800, 2000, 5000].map((ms) => window.setTimeout(fit, ms));
    // Touches on the email itself still swipe to the next one on a phone.
    const pt = (e: TouchEvent) => e.touches[0] ?? e.changedTouches[0];
    const ts = (e: TouchEvent) => { const p = pt(e); if (p) swipe?.start(p.screenX, p.screenY); };
    const tm = (e: TouchEvent) => { const p = pt(e); if (p) swipe?.move(p.screenX, p.screenY); };
    const te = () => swipe?.end();
    if (swipe) { d.addEventListener("touchstart", ts, { passive: true }); d.addEventListener("touchmove", tm, { passive: true }); d.addEventListener("touchend", te); d.addEventListener("touchcancel", te); }
    grow.current = () => { if (swipe) { d.removeEventListener("touchstart", ts); d.removeEventListener("touchmove", tm); d.removeEventListener("touchend", te); d.removeEventListener("touchcancel", te); }
      ro?.disconnect(); for (const im of imgs) { im.removeEventListener("load", fit); im.removeEventListener("error", fit); } late.forEach((t) => window.clearTimeout(t)); };
  };
  useEffect(() => () => grow.current(), []);
  return <div className="am-body">
    {remote && !allow && <p className="am-pics">Pictures are hidden (Hide pictures is on in Settings). <button type="button" className="am-link" onClick={() => setAllow(true)}>Show pictures</button> · <button type="button" className="am-link" onClick={() => { setAllow(true); void saveSettings({ ...settings, imageSenders: [...settings.imageSenders, message.from.email] }, `Pictures from ${message.from.email} will always show`); }}>Always show from this sender</button></p>}
    <iframe ref={ref} title={message.subject || "Email"} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={doc} onLoad={onFrameLoad} className="am-frame" />
  </div>;
}

// ─── Writing ───────────────────────────────────────────────────────────────

function Compose({ start, api, settings, list, address, logins, onClose, onMin, say, reload, reopen }: {
  start: ComposeState; api: MailApi; settings: MailSettings; list: MailSummary[]; address: string; logins: MailAccountView[];
  onClose: (saved: boolean) => void; onMin: (min: boolean) => void; say: (t: string, undo?: () => void) => void; reload: (q?: boolean) => Promise<void>; reopen: (c: ComposeState) => void;
}) {
  const [c, setC] = useState<ComposeState>(start);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [savedAt, setSavedAt] = useState("");
  const [suggest, setSuggest] = useState<{ field: "to" | "cc" | "bcc"; items: string[] } | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirty = useRef(false);
  const idRef = useRef<string | undefined>(start.id);
  useEffect(() => { if (body.current) body.current.innerHTML = start.html; }, [start.html]);
  const contacts = useMemo(() => {
    const n = new Map<string, number>();
    for (const s of list) {
      if (s.folder === "spam" || /no-?reply|notifications?@|mailer-daemon/i.test(s.from.email)) continue;
      if (s.folder === "sent") for (const t of [...s.to, ...s.cc]) n.set(t, (n.get(t) || 0) + 3);
      else n.set(s.from.email, (n.get(s.from.email) || 0) + 1);
    }
    n.delete(address);
    return Array.from(n.entries()).sort((a, b) => b[1] - a[1]).map(([e]) => e);
  }, [list, address]);
  const set = (p: Partial<ComposeState>) => { dirty.current = true; setC((x) => ({ ...x, ...p })); };
  const draft = (): MailDraft => ({ id: idRef.current, ...(c.via ? { via: c.via } : {}), to: c.to, cc: c.cc, bcc: c.bcc, subject: c.subject, html: body.current?.innerHTML ?? c.html, replyOf: c.replyOf, forwardOf: c.forwardOf, keep: c.kept.map((f) => f.id) });
  const withFiles = async (d: MailDraft): Promise<MailDraft> => ({ ...d, files: await Promise.all(c.newFiles.map(async (f) => ({ name: f.name, type: f.type || "application/octet-stream", data: await fileData(f) }))) });
  // Saved as a draft a moment after each change.
  const save = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    try {
      const r = await api.draft(await withFiles(draft()));
      idRef.current = r.message.id;
      setC((x) => ({ ...x, id: r.message.id, newFiles: [], kept: r.message.fileList }));
      setSavedAt(new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
    } catch (e: any) { dirty.current = true; setErr(e.message); }
  }, [api, c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = window.setTimeout(() => void save(), 2500); return () => window.clearTimeout(t); }, [c, save]);

  const bad = splitAddresses(c.to).length + splitAddresses(c.cc).length + splitAddresses(c.bcc).length === 0;
  const totalSize = c.kept.reduce((n, f) => n + f.size, 0) + c.newFiles.reduce((n, f) => n + f.size, 0);
  const send = async (at?: Date) => {
    if (bad) { setErr("Add who it's to."); return; }
    if (totalSize > MAIL_LIMITS.sendBytes) { setErr("Files together can be up to 15 MB."); return; }
    if (!c.subject.trim() && !window.confirm("Send without a subject?")) return;
    setBusy(true); setErr("");
    let d: MailDraft;
    try { d = await withFiles(draft()); } catch { setBusy(false); setErr("A file couldn't be read."); return; }
    if (at) {
      try { const r = await api.send({ ...d, sendAt: at.toISOString() }); onClose(false); say(`Scheduled for ${whenLabel(at)}`); void reload(true); void r; } catch (e: any) { setErr(e.message); setBusy(false); }
      return;
    }
    // Undo send: it waits a few seconds before it goes.
    const snapshot: ComposeState = { ...c, html: d.html, id: idRef.current };
    onClose(false);
    let undone = false;
    const go = async () => {
      if (undone) return;
      try { await api.send(d); say("Sent"); void reload(true); } catch (e: any) { say(e.message || "That didn't send."); reopen({ ...snapshot, id: (e as MailError).body?.id || snapshot.id }); void reload(true); }
    };
    if (settings.undoSeconds > 0) {
      const t = window.setTimeout(() => void go(), settings.undoSeconds * 1000);
      say("Sending…", () => { undone = true; window.clearTimeout(t); reopen(snapshot); });
    } else void go();
  };
  const exec = (cmd: string, arg?: string) => { body.current?.focus(); document.execCommand(cmd, false, arg); dirty.current = true; setC((x) => ({ ...x })); };
  const onAddr = (field: "to" | "cc" | "bcc", v: string) => {
    set({ [field]: v } as Partial<ComposeState>);
    const lastPart = v.split(/[,;]/).pop()!.trim().toLowerCase();
    setSuggest(lastPart.length >= 1 ? { field, items: contacts.filter((x) => x.includes(lastPart) && !v.toLowerCase().includes(`${x},`)).slice(0, 6) } : null);
  };
  const pick = (field: "to" | "cc" | "bcc", email: string) => {
    const parts = c[field].split(/[,;]/); parts.pop();
    set({ [field]: [...parts.map((p) => p.trim()).filter(Boolean), email].join(", ") + ", " } as Partial<ComposeState>);
    setSuggest(null);
  };
  const discard = async () => {
    if (idRef.current) { try { await api.remove([idRef.current]); } catch { /* it stays in Drafts */ } }
    onClose(true); say("Draft discarded");
  };
  const addrField = (field: "to" | "cc" | "bcc", label: string) => <div className="am-field">
    <label htmlFor={`am-${field}-${c.key}`}>{label}</label>
    <input id={`am-${field}-${c.key}`} value={c[field]} onChange={(e) => onAddr(field, e.target.value)} onBlur={() => window.setTimeout(() => setSuggest(null), 150)} autoComplete="off" spellCheck={false} data-testid={`mail-compose-${field}`} autoFocus={field === "to" && !c.to} />
    {field === "to" && !c.showCc && <button type="button" className="am-link" onClick={() => set({ showCc: true })}>Cc Bcc</button>}
    {suggest?.field === field && suggest.items.length > 0 && <div className="am-suggest" role="listbox">{suggest.items.map((x) => <button key={x} type="button" role="option" aria-selected={false} onMouseDown={(e) => { e.preventDefault(); pick(field, x); }}><Avatar name="" email={x} size={22} />{x}</button>)}</div>}
  </div>;

  if (c.min) return <div className="am-compose am-compose-min"><button type="button" onClick={() => onMin(false)}>{c.subject || "New message"}</button><button type="button" onClick={() => { void save(); onClose(true); }} aria-label="Close"><X size={15} /></button></div>;
  return <div className="am-compose" role="dialog" aria-label="New message" data-testid="mail-compose-box">
    <div className="am-compose-head">
      <b>{c.replyOf ? "Reply" : c.forwardOf ? "Forward" : "New message"}</b>
      <span className="am-faint">{savedAt ? `Draft saved ${savedAt}` : ""}</span>
      <span className="am-grow" />
      <button type="button" className="am-icon-btn am-hide-phone" onClick={() => onMin(true)} aria-label="Minimize" title="Minimize"><ChevronDown size={16} /></button>
      <button type="button" className="am-icon-btn" onClick={() => { void save(); onClose(true); }} aria-label="Save and close" title="Save and close"><X size={16} /></button>
    </div>
    {logins.some((l) => l.canSend && !l.reconnect) ? <div className="am-field am-from"><label htmlFor={`am-from-${c.key}`}>From</label>
      <select id={`am-from-${c.key}`} value={c.via || ""} onChange={(e) => set({ via: e.target.value || undefined })} data-testid="mail-compose-from">
        <option value="">{settings.name ? `${settings.name} <${address}>` : address}</option>
        {logins.filter((l) => l.canSend && !l.reconnect).map((l) => <option key={l.id} value={l.id}>{settings.name ? `${settings.name} <${l.email}>` : l.email}</option>)}
      </select></div>
      : <div className="am-field am-from"><label>From</label><span>{settings.name ? `${settings.name} <${address}>` : address}</span></div>}
    {addrField("to", "To")}
    {c.showCc && addrField("cc", "Cc")}
    {c.showCc && addrField("bcc", "Bcc")}
    <div className="am-field"><label htmlFor={`am-subj-${c.key}`}>Subject</label><input id={`am-subj-${c.key}`} value={c.subject} onChange={(e) => set({ subject: e.target.value })} data-testid="mail-compose-subject" /></div>
    <div className="am-editor" ref={body} contentEditable suppressContentEditableWarning onInput={() => { dirty.current = true; setC((x) => ({ ...x })); }} role="textbox" aria-multiline="true" aria-label="Message" data-testid="mail-compose-body" />
    {(c.kept.length > 0 || c.newFiles.length > 0) && <div className="am-attach">
      {c.kept.map((f) => <span key={f.id} className="am-attach-chip"><Paperclip size={13} />{f.name}<em>{sizeLabel(f.size)}</em><button type="button" onClick={() => set({ kept: c.kept.filter((x) => x.id !== f.id) })} aria-label={`Remove ${f.name}`}><X size={13} /></button></span>)}
      {c.newFiles.map((f, i) => <span key={`${f.name}${i}`} className="am-attach-chip"><Paperclip size={13} />{f.name}<em>{sizeLabel(f.size)}</em><button type="button" onClick={() => set({ newFiles: c.newFiles.filter((_, j) => j !== i) })} aria-label={`Remove ${f.name}`}><X size={13} /></button></span>)}
      {totalSize > MAIL_LIMITS.sendBytes && <span className="am-bad">Over 15 MB</span>}
    </div>}
    {err && <p className="am-bad am-pad">{err}</p>}
    <div className="am-compose-foot">
      <div className="am-send-group">
        <button type="button" className="am-btn am-btn-primary" onClick={() => void send()} disabled={busy} data-testid="mail-send">{busy ? <Loader2 className="am-spin" size={15} /> : <Send size={15} />}Send</button>
        <MenuButton title="Send later" icon={<Clock size={15} />} className="am-btn am-btn-primary am-send-later" testid="mail-send-later">{(close) => <LaterMenu close={close} pickLabel="Send at" onPick={(d) => void send(d)} />}</MenuButton>
      </div>
      <div className="am-format" role="toolbar" aria-label="Formatting">
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("bold")} aria-label="Bold" title="Bold"><Bold size={15} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("italic")} aria-label="Italic" title="Italic"><Italic size={15} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("underline")} aria-label="Underline" title="Underline"><Underline size={15} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("insertUnorderedList")} aria-label="Bulleted list" title="Bulleted list"><List size={15} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec("insertOrderedList")} aria-label="Numbered list" title="Numbered list"><ListOrdered size={15} /></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { const u = window.prompt("Link to (https://…)"); if (u && /^(https?:|mailto:)/i.test(u.trim())) exec("createLink", u.trim()); }} aria-label="Link" title="Link"><Link2 size={15} /></button>
        <button type="button" onClick={() => fileInput.current?.click()} aria-label="Attach files" title="Attach files" data-testid="mail-attach"><Paperclip size={15} /></button>
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => { const fs = Array.from(e.target.files || []); if (fs.length) set({ newFiles: [...c.newFiles, ...fs] }); e.target.value = ""; }} />
        {settings.templates.length > 0 && <MenuButton title="Templates" icon={<FileText size={15} />} className="am-fmt-menu">{(close) => <>{settings.templates.map((t) => <button key={t.id} type="button" role="menuitem" onClick={() => { if (body.current) body.current.innerHTML = t.html + body.current.innerHTML; if (!c.subject && t.subject) set({ subject: t.subject }); dirty.current = true; close(); }}>{t.name}</button>)}</>}</MenuButton>}
      </div>
      <span className="am-grow" />
      <button type="button" className="am-icon-btn" onClick={() => void discard()} aria-label="Discard draft" title="Discard draft" data-testid="mail-discard"><Trash2 size={16} /></button>
    </div>
  </div>;
}

// ─── Clean up: deleting in bulk ────────────────────────────────────────────

function CleanUp({ list, settings, api, change, removeForever, saveSettings, say, onOpenSender }: {
  list: MailSummary[]; settings: MailSettings; api: MailApi; change: (ids: string[], c: MailChange, words?: string, undo?: MailChange) => Promise<void>; removeForever: (ids: string[]) => Promise<void>;
  saveSettings: (s: MailSettings, w?: string) => Promise<void>; say: (t: string) => void; onOpenSender: (email: string) => void;
}) {
  const groups = useMemo(() => senderGroups(list), [list]);
  const [filter, setFilter] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState("");
  const live = list.filter((s) => s.folder !== "trash" && s.folder !== "spam");
  const day = 864e5, now = Date.now();
  const quick: { id: string; label: string; ids: string[]; forever?: boolean }[] = [
    { id: "promotions", label: "Every email in Promotions", ids: live.filter((s) => s.folder === "inbox" && s.category === "promotions").map((s) => s.id) },
    { id: "updates30", label: "Updates older than 30 days", ids: live.filter((s) => s.category === "updates" && Date.parse(s.at) < now - 30 * day && (s.folder === "inbox" || s.folder === "archive")).map((s) => s.id) },
    { id: "read1y", label: "Read emails older than a year", ids: live.filter((s) => s.read && !s.starred && (s.folder === "inbox" || s.folder === "archive") && Date.parse(s.at) < now - 365 * day).map((s) => s.id) },
    { id: "lists", label: "Every mailing-list email", ids: live.filter((s) => s.unsub && (s.folder === "inbox" || s.folder === "archive")).map((s) => s.id) },
    { id: "big", label: "Emails over 5 MB", ids: live.filter((s) => s.size > 5 * 1048576 && s.folder !== "drafts").map((s) => s.id) },
    { id: "trash", label: "Empty Trash for good", ids: list.filter((s) => s.folder === "trash").map((s) => s.id), forever: true },
    { id: "spam", label: "Empty Spam for good", ids: list.filter((s) => s.folder === "spam").map((s) => s.id), forever: true },
  ];
  const shown = groups.filter((g) => !filter || `${g.name} ${g.email}`.toLowerCase().includes(filter.toLowerCase()));
  const pickedIds = groups.filter((g) => picked.has(g.email)).flatMap((g) => g.ids);
  const run = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } finally { setBusy(""); } };
  const total = list.reduce((n, s) => n + s.size, 0);
  return <section className="am-panel" aria-label="Clean up" data-testid="mail-cleanup">
    <PanelBack />
    <h2><Wand2 size={18} />Clean up</h2>
    <div className="am-stats">
      <span><b>{list.length.toLocaleString()}</b> emails</span>
      <span><b>{list.filter((s) => !s.read && s.folder === "inbox").length.toLocaleString()}</b> unread in Inbox</span>
      <span><b>{sizeLabel(total)}</b> used</span>
      <span><b>{groups.length.toLocaleString()}</b> senders</span>
    </div>
    <h3>Quick clean</h3>
    <div className="am-quick">
      {quick.map((q) => <div key={q.id} className="am-quick-row">
        <span>{q.label}</span><span className="am-faint">{q.ids.length.toLocaleString()}</span>
        <button type="button" className="am-btn am-danger" disabled={!q.ids.length || !!busy} data-testid={`mail-quick-${q.id}`} onClick={() => {
          if (!window.confirm(q.forever ? `Delete ${q.ids.length.toLocaleString()} emails for good? This can't be undone.` : `Move ${q.ids.length.toLocaleString()} emails to Trash?`)) return;
          void run(q.id, () => (q.forever ? removeForever(q.ids) : change(q.ids, { folder: "trash" }, `${q.ids.length.toLocaleString()} emails moved to Trash`, {})));
        }}>{busy === q.id ? <Loader2 className="am-spin" size={14} /> : <Trash2 size={14} />}{q.forever ? "Delete" : "Move to Trash"}</button>
      </div>)}
    </div>
    <h3>By sender <span className="am-faint">most mail first</span></h3>
    <div className="am-hstack">
      <label className="am-search"><Search size={15} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a sender" aria-label="Find a sender" /></label>
    </div>
    {picked.size > 0 && <div className="am-bulk am-bulk-panel">
      <span className="am-bulk-count">{picked.size} sender{picked.size === 1 ? "" : "s"} · {pickedIds.length.toLocaleString()} emails</span>
      <button type="button" className="am-tool am-danger" data-testid="mail-senders-delete" onClick={() => { if (window.confirm(`Move all ${pickedIds.length.toLocaleString()} emails from ${picked.size} sender${picked.size === 1 ? "" : "s"} to Trash?`)) { void change(pickedIds, { folder: "trash" }, `${pickedIds.length.toLocaleString()} emails moved to Trash`, {}); setPicked(new Set()); } }}><Trash2 size={15} />Delete all</button>
      <button type="button" className="am-tool" onClick={() => { void change(pickedIds, { folder: "archive" }, `${pickedIds.length.toLocaleString()} emails archived`, {}); setPicked(new Set()); }}><Archive size={15} />Archive all</button>
      <button type="button" className="am-tool" onClick={() => { void change(pickedIds, { read: true }, "Marked read"); }}><MailOpen size={15} />Mark read</button>
      <button type="button" className="am-tool" onClick={() => { const emails = Array.from(picked); if (!window.confirm(`Block ${emails.length} sender${emails.length === 1 ? "" : "s"} and move their mail to Trash?`)) return; void saveSettings({ ...settings, blocked: Array.from(new Set([...settings.blocked, ...emails])) }, "Blocked"); void change(pickedIds, { folder: "trash" }); setPicked(new Set()); }}><Ban size={15} />Block</button>
      <button type="button" className="am-icon-btn" onClick={() => setPicked(new Set())} aria-label="Clear"><X size={15} /></button>
    </div>}
    <table className="am-senders">
      <thead><tr><th><input type="checkbox" aria-label="Select every sender shown" checked={shown.length > 0 && shown.every((g) => picked.has(g.email))} onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((g) => g.email)) : new Set())} /></th><th>Sender</th><th>Emails</th><th className="am-hide-phone">Unread</th><th className="am-hide-phone">Size</th><th className="am-hide-phone">Latest</th><th /></tr></thead>
      <tbody>
        {shown.slice(0, 300).map((g) => <tr key={g.email}>
          <td><input type="checkbox" checked={picked.has(g.email)} onChange={() => setPicked((p) => { const n = new Set(p); n.has(g.email) ? n.delete(g.email) : n.add(g.email); return n; })} aria-label={`Select ${g.email}`} /></td>
          <td><button type="button" className="am-sender" onClick={() => onOpenSender(g.email)}><Avatar name={g.name} email={g.email} size={26} /><span><b>{g.name || g.email}</b><span className="am-faint">{g.email}</span></span></button></td>
          <td>{g.count.toLocaleString()}</td><td className="am-hide-phone">{g.unread.toLocaleString()}</td><td className="am-hide-phone">{sizeLabel(g.size)}</td><td className="am-hide-phone">{shortWhen(g.newest)}</td>
          <td className="am-sender-acts">
            <button type="button" className="am-tool am-danger" onClick={() => { if (window.confirm(`Move all ${g.count} emails from ${g.email} to Trash?`)) void change(g.ids, { folder: "trash" }, `${g.count} emails from ${g.name || g.email} moved to Trash`, {}); }} data-testid="mail-sender-delete"><Trash2 size={14} />Delete all</button>
            {g.unsub && <button type="button" className="am-tool" onClick={() => { const one = list.find((s) => s.from.email === g.email && s.unsub); if (one) void api.unsubscribe(one.id).then((r) => { if (r.open) window.open(r.open, "_blank", "noopener"); say(r.done ? `Unsubscribed from ${g.name || g.email}` : "The unsubscribe page is open"); }).catch((e) => say(e.message)); }}><X size={14} />Unsubscribe</button>}
          </td>
        </tr>)}
      </tbody>
    </table>
    {!groups.length && <p className="am-empty">No mail to clean up yet.</p>}
  </section>;
}

// ─── Bringing other accounts in ────────────────────────────────────────────

function Accounts({ address, settings, list, save, say, api, logins, msReady, reloadLogins, reload }: {
  address: string; settings: MailSettings; list: MailSummary[]; save: (s: MailSettings, w?: string) => Promise<void>; say: (t: string) => void;
  api: MailApi; logins: MailAccountView[]; msReady: boolean; reloadLogins: () => Promise<unknown>; reload: (q?: boolean) => Promise<void>;
}) {
  const [adding, setAdding] = useState("");
  const [guide, setGuide] = useState<string>(settings.accounts[0] || "");
  // Logging in
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [imapHost, setImapHost] = useState("");
  const [smtpHost, setSmtpHost] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const typed = splitAddresses(email)[0] || "";
  const preset = typed ? presetFor(typed) : null;
  const isMs = !!typed && MICROSOFT_MAIL.test(typed);
  const login = async () => {
    setBusy("login"); setErr("");
    try {
      await api.addAccount({ email: typed, password: pass, ...(preset ? {} : { imapHost, smtpHost }) });
      setEmail(""); setPass(""); setImapHost(""); setSmtpHost("");
      say(`${typed} is connected. Your newest emails are coming in now.`);
      void reloadLogins(); window.setTimeout(() => void reload(true), 6000); window.setTimeout(() => void reloadLogins(), 9000);
    } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };
  const microsoft = async () => { setBusy("ms"); setErr(""); try { window.location.href = (await api.microsoft()).url; } catch (e: any) { setErr(e.message); setBusy(""); } };
  const add = () => {
    const [e] = splitAddresses(adding);
    if (!e) { say("Type an email address, like you@gmail.com."); return; }
    if (e === address) return;
    void save({ ...settings, accounts: Array.from(new Set([...settings.accounts, e])) }, `${e} added`);
    setGuide(e); setAdding("");
  };
  const g = guide ? guideFor(guide) : null;
  return <section className="am-panel" aria-label="Email accounts" data-testid="mail-accounts">
    <PanelBack />
    <h2><Users size={18} />Your email accounts</h2>
    <p className="am-muted">Log in to the email you already have (Gmail, Outlook, iCloud, Yahoo, school or work) and it comes into Arise Email by itself, every few minutes. You can answer from that address too.</p>
    <div className="am-address-card">
      <AtSign size={18} /><span><span className="am-faint">Your Arise address</span><b>{address}</b></span>
      <button type="button" className="am-btn" onClick={() => { void navigator.clipboard?.writeText(address); say("Address copied"); }}><Copy size={14} />Copy</button>
    </div>

    <h3>Accounts you're logged in to</h3>
    <ul className="am-acct-list" data-testid="mail-logins">
      {logins.map((l) => <li key={l.id}>
        <Mail size={16} /><span><b>{l.email}</b><span className={l.error ? "am-bad" : "am-faint"}>{l.error || (l.lastSync ? `Checked ${shortWhen(l.lastSync)} · ${((n) => `${n.toLocaleString()} email${n === 1 ? "" : "s"}`)(list.filter((s) => s.account === l.email).length)}` : "Bringing your mail in…")}{!l.canSend && !l.error ? " · Can't send from it yet" : ""}</span></span>
        {l.reconnect && l.kind === "microsoft" && <button type="button" className="am-btn am-btn-primary" onClick={() => void microsoft()}>Log in again</button>}
        {l.reconnect && l.kind === "imap" && <button type="button" className="am-btn am-btn-primary" onClick={() => { const p = window.prompt(`New app password for ${l.email}`); if (p) api.newPassword(l.id, p).then(() => { say("Fixed. Mail is coming in again."); void reloadLogins(); }).catch((e) => say(e.message)); }}>Fix password</button>}
        {!l.reconnect && <button type="button" className="am-btn" disabled={busy === l.id} onClick={() => { setBusy(l.id); api.syncAccount(l.id).then((r) => { say(r.kept ? `${r.kept} new email${r.kept === 1 ? "" : "s"}` : "No new mail"); void reload(true); }).catch((e) => say(e.message)).finally(() => { setBusy(""); void reloadLogins(); }); }}>{busy === l.id ? <Loader2 className="am-spin" size={14} /> : <RefreshCw size={14} />}Check now</button>}
        <button type="button" className="am-icon-btn" onClick={() => { if (window.confirm(`Log out of ${l.email}? Its emails already here stay; new ones stop coming in.`)) api.removeAccount(l.id).then(() => { say(`${l.email} logged out`); void reloadLogins(); }).catch((e) => say(e.message)); }} aria-label={`Log out of ${l.email}`} title="Log out"><X size={15} /></button>
      </li>)}
      {!logins.length && <li className="am-faint">None yet.</li>}
    </ul>

    <div className="am-login" data-testid="mail-login">
      <label className="am-set"><span>Email address</span><input className="am-input" value={email} onChange={(e) => { setEmail(e.target.value); setErr(""); }} placeholder="you@gmail.com" autoComplete="off" spellCheck={false} data-testid="mail-login-email" /></label>
      {isMs ? <>
        <p className="am-muted">Outlook, Hotmail and Microsoft 365 log in with Microsoft. You'll come right back here.</p>
        <button type="button" className="am-btn am-btn-primary" onClick={() => void microsoft()} disabled={!msReady || busy === "ms"} data-testid="mail-login-microsoft">{busy === "ms" ? <Loader2 className="am-spin" size={15} /> : <Mail size={15} />}Log in with Microsoft</button>
        {!msReady && <p className="am-faint">Log in with Microsoft isn't set up on the site yet. Forward your Outlook mail instead (below) for now.</p>}
      </> : typed ? <>
        {preset && <div className="am-guide am-guide-tight">
          <h3>{preset.name} needs an app password</h3>
          <p className="am-faint">It's a separate password just for Arise Email. Your normal password stays private, and you can delete this one any time.</p>
          <ol>{preset.steps.map((x) => <li key={x}>{x}</li>)}</ol>
          {preset.appPasswordUrl && <a className="am-btn" href={preset.appPasswordUrl} target="_blank" rel="noreferrer noopener">Get an app password</a>}
        </div>}
        {!preset && <>
          <p className="am-faint">Find these in your email's help pages (search for "IMAP settings"). Many school and work accounts use their own.</p>
          <label className="am-set"><span>IMAP server</span><input className="am-input" value={imapHost} onChange={(e) => setImapHost(e.target.value)} placeholder="imap.school.org" /></label>
          <label className="am-set"><span>SMTP server (to send)</span><input className="am-input" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.school.org" /></label>
        </>}
        <label className="am-set"><span>{preset ? "App password" : "Password or app password"}</span><input className="am-input" type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && pass) void login(); }} autoComplete="new-password" data-testid="mail-login-password" /></label>
        <button type="button" className="am-btn am-btn-primary" onClick={() => void login()} disabled={!pass || busy === "login" || (!preset && !imapHost)} data-testid="mail-login-go">{busy === "login" ? <Loader2 className="am-spin" size={15} /> : <Check size={15} />}Log in</button>
      </> : <p className="am-faint">Type the address to see how it logs in.</p>}
      {err && <p className="am-bad">{err}</p>}
    </div>

    <h3>Or forward instead</h3>
    <p className="am-muted">Forwarding works for any email, even ones that can't log in here: everything sent there is copied to your Arise address.</p>
    <ul className="am-acct-list">
      {settings.accounts.map((a) => {
        const n = list.filter((s) => s.account === a).length;
        return <li key={a}>
          <Mail size={16} /><span><b>{a}</b><span className="am-faint">{n ? `${n.toLocaleString()} emails arrived` : "No mail from it yet: finish its forwarding steps"} · {guideFor(a).name}</span></span>
          <button type="button" className="am-btn" onClick={() => setGuide(a)}>Steps</button>
          <button type="button" className="am-icon-btn" onClick={() => void save({ ...settings, accounts: settings.accounts.filter((x) => x !== a) }, `${a} removed`)} aria-label={`Remove ${a}`}><X size={15} /></button>
        </li>;
      })}
    </ul>
    <div className="am-hstack">
      <input className="am-input" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder="you@school.org" aria-label="An email address of yours to forward from" data-testid="mail-add-account" />
      <button type="button" className="am-btn" onClick={add}><Plus size={15} />Add forwarding</button>
    </div>
    {g && <div className="am-guide" data-testid="mail-guide">
      <h3>Forward {guide} here: {g.name}</h3>
      <ol>{g.steps.map((x) => <li key={x}>{x.replace("your Arise address", address)}</li>)}</ol>
      <p className="am-faint">Mail sent before you turn forwarding on stays in that account. From then on, new mail arrives here within a minute.</p>
    </div>}
  </section>;
}

// ─── Settings ──────────────────────────────────────────────────────────────

const RULE_ACTIONS: { id: MailRule["action"]; label: string }[] = [
  { id: "label", label: "Add the label" }, { id: "archive", label: "Skip the inbox (archive)" }, { id: "read", label: "Mark as read" }, { id: "star", label: "Star it" },
  { id: "category", label: "Move to tab" }, { id: "trash", label: "Delete it" }, { id: "spam", label: "Send to Spam" },
];

function MailSettingsPanel({ home, api, save, reload }: { home: MailHome; api: MailApi; save: (s: MailSettings, w?: string) => Promise<void>; reload: (q?: boolean) => Promise<void> }) {
  const s = home.settings;
  const [draft, setDraft] = useState<MailSettings>(s);
  // Saved settings coming back: take them, but keep anything typed here and not saved yet (notifications save at once).
  const before = useRef(s);
  useEffect(() => {
    const old = before.current; before.current = s;
    setDraft((d) => (JSON.stringify({ ...d, notify: old.notify }) === JSON.stringify(old) ? s : { ...d, notify: s.notify }));
  }, [s]);
  const [rule, setRule] = useState<MailRule>({ id: "", field: "from", contains: "", action: "archive" });
  const [block, setBlock] = useState("");
  const [tpl, setTpl] = useState({ name: "", subject: "", body: "" });
  const [newAddr, setNewAddr] = useState("");
  const [addrMsg, setAddrMsg] = useState("");
  const changed = JSON.stringify(draft) !== JSON.stringify(s);
  const set = (p: Partial<MailSettings>) => setDraft((d) => ({ ...d, ...p }));
  return <section className="am-panel" aria-label="Mail settings" data-testid="mail-settings">
    <PanelBack />
    <h2><Settings size={18} />Settings</h2>
    <div className="am-set-group">
      <h3>You</h3>
      <label className="am-set"><span>Your name on mail you send</span><input className="am-input" value={draft.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="am-set"><span>Signature</span><textarea className="am-input" rows={3} value={draft.signature.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")} onChange={(e) => set({ signature: textToHtml(e.target.value) })} placeholder={"Jay Robinson\n(555) 123-4567"} /></label>
      <div className="am-set"><span>Your address</span><b>{home.address}</b></div>
      <div className="am-hstack">
        <input className="am-input" value={newAddr} onChange={(e) => setNewAddr(e.target.value)} placeholder="new address name" aria-label="New address name" />
        <button type="button" className="am-btn" onClick={() => { if (!window.confirm(`Change your address to ${cleanLocal(newAddr)}@${home.domain}? Mail sent to ${home.address} will stop arriving.`)) return; api.claim(newAddr).then((r) => { setAddrMsg(`You're now ${r.address}`); void reload(true); }).catch((e) => setAddrMsg(e.message)); }} disabled={!cleanLocal(newAddr)}>Change address</button>
      </div>
      {addrMsg && <p className="am-faint">{addrMsg}</p>}
    </div>
    {/* Which new mail rings this phone: saved at once, and the same setting the hub's Notifications page shows
        (components/PluginNotify.tsx). */}
    <div className="am-set-group" data-testid="mail-settings-notify">
      <h3>Notifications</h3>
      <MailNotifyEditor value={cleanMailNotify(s.notify)} onChange={(notify) => void save({ ...s, notify }, "Notifications saved")} />
    </div>
    <div className="am-set-group">
      <h3>Inbox</h3>
      <label className="am-check-row"><input type="checkbox" checked={draft.tabs} onChange={(e) => set({ tabs: e.target.checked })} />Split the inbox into Primary, Updates and Promotions</label>
      <label className="am-check-row"><input type="checkbox" checked={draft.hidePictures} onChange={(e) => set({ hidePictures: e.target.checked })} />Hide pictures until I ask (stops senders seeing that you opened their email)</label>
      <label className="am-set"><span>Undo send</span><select className="am-input" value={draft.undoSeconds} onChange={(e) => set({ undoSeconds: Number(e.target.value) })}>{[0, 5, 10, 20, 30].map((n) => <option key={n} value={n}>{n ? `${n} seconds` : "Off"}</option>)}</select></label>
    </div>
    <div className="am-set-group">
      <h3>Auto-reply</h3>
      <label className="am-check-row"><input type="checkbox" checked={draft.vacation.on} onChange={(e) => set({ vacation: { ...draft.vacation, on: e.target.checked } })} data-testid="mail-vacation" />Answer new mail for me while I'm away</label>
      {draft.vacation.on && <>
        <label className="am-set"><span>Subject</span><input className="am-input" value={draft.vacation.subject} onChange={(e) => set({ vacation: { ...draft.vacation, subject: e.target.value } })} /></label>
        <label className="am-set"><span>Message</span><textarea className="am-input" rows={3} value={draft.vacation.message} onChange={(e) => set({ vacation: { ...draft.vacation, message: e.target.value } })} /></label>
        <label className="am-set"><span>Until (optional)</span><input className="am-input" type="date" value={draft.vacation.until?.slice(0, 10) || ""} onChange={(e) => set({ vacation: { ...draft.vacation, until: e.target.value ? new Date(`${e.target.value}T23:59:00`).toISOString() : undefined } })} /></label>
        <p className="am-faint">Each person gets it once every 4 days. Mailing lists and no-reply senders never get it.</p>
      </>}
    </div>
    {changed && <div className="am-save-bar"><button type="button" className="am-btn am-btn-primary" onClick={() => void save(draft)} data-testid="mail-settings-save"><Check size={15} />Save changes</button><button type="button" className="am-btn" onClick={() => setDraft(s)}>Cancel</button></div>}
    <div className="am-set-group">
      <h3>Labels</h3>
      <ul className="am-plain-list">{s.labels.map((l) => <li key={l.id}><span className="am-dot" style={{ background: l.color }} /><span>{l.name}</span>
        <select className="am-input am-mini" value={l.color} onChange={(e) => void save({ ...s, labels: s.labels.map((x) => (x.id === l.id ? { ...x, color: e.target.value } : x)) })} aria-label={`${l.name} color`}>{LABEL_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <button type="button" className="am-link" onClick={() => { const n = window.prompt("Rename label", l.name); if (n?.trim()) void save({ ...s, labels: s.labels.map((x) => (x.id === l.id ? { ...x, name: n.trim() } : x)) }); }}>Rename</button>
        <button type="button" className="am-icon-btn" onClick={() => void save({ ...s, labels: s.labels.filter((x) => x.id !== l.id), rules: s.rules.filter((r) => r.label !== l.id) }, "Label removed")} aria-label={`Remove ${l.name}`}><X size={14} /></button></li>)}
        {!s.labels.length && <li className="am-faint">Add labels from the + in the menu.</li>}</ul>
    </div>
    <div className="am-set-group">
      <h3>Rules <span className="am-faint">sort new mail as it arrives</span></h3>
      <ul className="am-plain-list">{s.rules.map((r) => <li key={r.id}><span>If <b>{r.field === "any" ? "anything" : r.field}</b> has “{r.contains}”: {RULE_ACTIONS.find((a) => a.id === r.action)?.label}{r.action === "label" ? ` ${s.labels.find((l) => l.id === r.label)?.name ?? ""}` : r.action === "category" && r.category ? ` ${CATEGORY_NAME[r.category]}` : ""}</span>
        <button type="button" className="am-icon-btn" onClick={() => void save({ ...s, rules: s.rules.filter((x) => x.id !== r.id) }, "Rule removed")} aria-label="Remove rule"><X size={14} /></button></li>)}</ul>
      <div className="am-rule">
        <span>If</span>
        <select className="am-input am-mini" value={rule.field} onChange={(e) => setRule({ ...rule, field: e.target.value as MailRule["field"] })} aria-label="Where to look"><option value="from">From</option><option value="to">To</option><option value="subject">Subject</option><option value="any">Anything</option></select>
        <span>has</span>
        <input className="am-input" value={rule.contains} onChange={(e) => setRule({ ...rule, contains: e.target.value })} placeholder="school.org" aria-label="Has these words" />
        <select className="am-input am-mini" value={rule.action} onChange={(e) => setRule({ ...rule, action: e.target.value as MailRule["action"] })} aria-label="Then">{RULE_ACTIONS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
        {rule.action === "label" && <select className="am-input am-mini" value={rule.label || ""} onChange={(e) => setRule({ ...rule, label: e.target.value })} aria-label="Label"><option value="">Pick a label</option>{s.labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
        {rule.action === "category" && <select className="am-input am-mini" value={rule.category || ""} onChange={(e) => setRule({ ...rule, category: e.target.value as MailCategory })} aria-label="Tab"><option value="">Pick a tab</option>{(["primary", "updates", "promotions"] as MailCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_NAME[c]}</option>)}</select>}
        <button type="button" className="am-btn" disabled={!rule.contains.trim() || (rule.action === "label" && !rule.label) || (rule.action === "category" && !rule.category)} onClick={() => { void save({ ...s, rules: [...s.rules, { ...rule, id: rid(), contains: rule.contains.trim() }] }, "Rule added"); setRule({ id: "", field: "from", contains: "", action: "archive" }); }}><Plus size={14} />Add rule</button>
      </div>
    </div>
    <div className="am-set-group">
      <h3>Blocked senders</h3>
      <ul className="am-plain-list">{s.blocked.map((b) => <li key={b}><Ban size={14} /><span>{b}</span><button type="button" className="am-link" onClick={() => void save({ ...s, blocked: s.blocked.filter((x) => x !== b) }, `${b} unblocked`)}>Unblock</button></li>)}
        {!s.blocked.length && <li className="am-faint">Nobody is blocked.</li>}</ul>
      <div className="am-hstack"><input className="am-input" value={block} onChange={(e) => setBlock(e.target.value)} placeholder="name@site.com or @site.com" aria-label="Block an address or a whole site" />
        <button type="button" className="am-btn" onClick={() => { const v = block.trim().toLowerCase(); if (!v) return; void save({ ...s, blocked: [...s.blocked, v] }, `${v} blocked`); setBlock(""); }}>Block</button></div>
    </div>
    <div className="am-set-group">
      <h3>Templates <span className="am-faint">emails you send often</span></h3>
      <ul className="am-plain-list">{s.templates.map((t) => <li key={t.id}><FileText size={14} /><span>{t.name}</span><button type="button" className="am-icon-btn" onClick={() => void save({ ...s, templates: s.templates.filter((x) => x.id !== t.id) }, "Template removed")} aria-label={`Remove ${t.name}`}><X size={14} /></button></li>)}</ul>
      <div className="am-tpl">
        <input className="am-input" value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} placeholder="Template name" aria-label="Template name" />
        <input className="am-input" value={tpl.subject} onChange={(e) => setTpl({ ...tpl, subject: e.target.value })} placeholder="Subject (optional)" aria-label="Template subject" />
        <textarea className="am-input" rows={3} value={tpl.body} onChange={(e) => setTpl({ ...tpl, body: e.target.value })} placeholder="The email" aria-label="Template text" />
        <button type="button" className="am-btn" disabled={!tpl.name.trim() || !tpl.body.trim()} onClick={() => { void save({ ...s, templates: [...s.templates, { id: rid(), name: tpl.name.trim(), subject: tpl.subject, html: textToHtml(tpl.body) }] }, "Template saved"); setTpl({ name: "", subject: "", body: "" }); }}><Plus size={14} />Save template</button>
      </div>
    </div>
    <div className="am-set-group">
      <h3>Keyboard shortcuts</h3>
      <dl className="am-keys">{[["c", "Write an email"], ["/", "Search"], ["j / k", "Next / previous"], ["o or Enter", "Open"], ["u", "Back to the list"], ["e", "Archive"], ["#", "Delete"], ["!", "Report spam"], ["s", "Star"], ["x", "Select"], ["r / a / f", "Reply / reply all / forward"], ["Shift+I / Shift+U", "Read / unread"]].map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
    </div>
    {home.admin && <AdminSetup api={api} onSaved={() => void reload(true)} />}
  </section>;
}
