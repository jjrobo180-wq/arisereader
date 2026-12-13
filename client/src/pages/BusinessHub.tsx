// The Arise Business Hub (#/businesshub, Dec 12, 2026): the fourth hub, next to LifeHub, FamilyHub and WorkHub, for
// companies. A business signs up with "For my business" (pages/NativeSignIn.tsx, pages/SignIn.tsx), which makes its
// workspace; its owner invites the team by email or link, gives everyone a role (and, if wanted, their own permissions)
// and groups them into teams. Personal accounts don't get this hub (the owner, Dec 12, 2026); someone invited joins here.
//
// Everything here is kept row by row on the server (server/business/), which checks every change; this page shows the
// workspace exactly as the server last answered.
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Bell, BookOpen, ChevronDown, FolderKanban, Home, Link2, Loader2, MessagesSquare, Plus, Search, Settings, Users } from "lucide-react";
import HubSwitch from "@/components/HubSwitch";
import { useAuth } from "@/context/AuthContext";
import {
  bizApi, bizWelcomePending, clearBizWelcome, forgetBizJoin, joinInAddress, lastOpenWorkspace, pendingBizJoin, rememberOpenWorkspace, useBusinessMe,
} from "@/lib/business";
import { BACKDROP_REFRESH, sendBackdrop } from "@/lib/nativeBackdrop";
import { haptic, tapFeel } from "@/lib/haptics";
import { ROLE_LABEL } from "@shared/business/roles";
import { cleanInviteCode, type BizInvitePreview, type BizWorkspaceView } from "@shared/business/types";
import { BIZ_MOTION, BizContext, Btn, FONT, Group, RoleBadge, Row, Sheet, TextField, WorkspaceMark, useBiz, useToast, type BizCtx, type BizTab } from "@/components/business/ui";
import BizHome from "@/components/business/BizHome";
import BizPeople from "@/components/business/BizPeople";
import BizDocs from "@/components/business/BizDocs";
import BizProjects from "@/components/business/BizProjects";
import BizConnect from "@/components/business/BizConnect";
import BizInbox, { BizSearch } from "@/components/business/BizInbox";
import BizSettings, { StartWorkspace } from "@/components/business/BizSettings";

// Team Chat with the company's own team (its channels, threads, files, calls): the same Chat as every hub.
const TeamChat = lazy(() => import("@/components/TeamChat"));
const PAGE_BG = "#f4f5f9";
const TAB_KEY = "arise-biz-tab";
const TABS: { id: BizTab; label: string; icon: typeof Home }[] = [
  { id: "home", label: "Home", icon: Home }, { id: "chat", label: "Chat", icon: MessagesSquare }, { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "docs", label: "Docs", icon: BookOpen }, { id: "people", label: "People", icon: Users },
];

export default function BusinessHub() {
  const { user, token } = useAuth();
  const uid = user?.id ? String(user.id) : "";
  const api = useMemo(() => bizApi(token), [token]);
  const { me, loaded, refresh } = useBusinessMe();
  const toast = useToast();
  const [join, setJoin] = useState(() => joinInAddress() || pendingBizJoin());
  const [wsId, setWsId] = useState("");
  const [ws, setWs] = useState<BizWorkspaceView | null>(null);
  const [failed, setFailed] = useState("");
  const [busy, setBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  // A Chat notification opens #/businesshub?go=teamchat&c=…: straight to Chat.
  const [tab, setTab] = useState<BizTab>(() => { if (/[?&]go=teamchat\b/.test(window.location.hash)) return "chat"; try { const t = sessionStorage.getItem(TAB_KEY) as BizTab | null; return t && TABS.some((x) => x.id === t) ? t : "home"; } catch { return "home"; } });
  const [welcome] = useState(() => { const w = bizWelcomePending(); clearBizWelcome(); return w; });
  const [pendingOpen, setPendingOpen] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [searching, setSearching] = useState(false);
  const [connecting, setConnecting] = useState(false);

  // The page's own soft grey, up to the strips behind the clock and the Home indicator.
  useEffect(() => {
    const was = document.body.style.backgroundColor;
    document.body.style.backgroundColor = PAGE_BG; sendBackdrop(PAGE_BG);
    return () => { document.body.style.backgroundColor = was; window.dispatchEvent(new Event(BACKDROP_REFRESH)); };
  }, []);

  // Which workspace is open: the last one used on this device, else the first.
  useEffect(() => {
    if (!me) return;
    const ids = me.workspaces.map((w) => w.id);
    if (wsId && ids.includes(wsId)) return;
    if (ws && ws.id === wsId) return; // just made or joined: the list catches up
    const last = lastOpenWorkspace(uid);
    setWsId(ids.includes(last) ? last : ids[0] || "");
  }, [me, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async (id: string) => {
    if (!id) return;
    setFailed("");
    try {
      const r = await api.get(id);
      if (r.workspace) setWs(r.workspace);
      else { setWs(null); setWsId(""); refresh(); }
    } catch (e: any) {
      if (e?.status === 404) { setWs(null); setWsId(""); refresh(); return; }
      setFailed(e?.message || "The Business Hub didn't load.");
    }
  }, [api, refresh]);
  useEffect(() => { if (wsId) { rememberOpenWorkspace(uid, wsId); if (ws?.id !== wsId) setWs(null); void load(wsId); } }, [wsId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back to the app: what others changed meanwhile.
  useEffect(() => {
    const front = () => { if (document.visibilityState === "visible" && wsId) void load(wsId); };
    document.addEventListener("visibilitychange", front);
    return () => document.removeEventListener("visibilitychange", front);
  }, [wsId, load]);

  // The inbox's unread count, for the tab's badge: on opening, every minute, and back in the app.
  useEffect(() => {
    if (!ws?.id) return;
    let live = true;
    const check = () => { if (document.visibilityState === "visible") api.inbox(ws.id).then((r) => { if (live) setUnread(r.unread); }, () => {}); };
    check();
    const t = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => { live = false; window.clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, [ws?.id, api]);
  const go = (t: BizTab) => { setTab(t); try { sessionStorage.setItem(TAB_KEY, t); } catch { /* fine */ } window.scrollTo({ top: 0 }); };
  const afterLeft = () => { setWs(null); setWsId(""); go("home"); refresh(); };
  const run: BizCtx["run"] = async (fn, done) => {
    setBusy(true);
    try {
      const r: any = await fn();
      if (r?.workspace) { setWs(r.workspace); if (r.workspace.id !== wsId) setWsId(r.workspace.id); }
      else if (r?.gone || r?.left || r?.deleted) afterLeft();
      refresh();
      haptic("success");
      if (done) toast.show(done);
      return r;
    } catch (e: any) {
      haptic("error");
      toast.show(e?.message || "That didn't work. Try again.", true);
      return undefined;
    } finally { setBusy(false); }
  };
  const openWorkspace = (id: string) => { setSwitching(false); go("home"); setWsId(id); };
  const doneJoining = () => { forgetBizJoin(); setJoin(""); if (/[?&]join=/.test(window.location.hash)) { try { window.history.replaceState(null, "", "#/businesshub"); } catch { /* fine */ } } };

  const tabs = TABS;
  /** Teams is part of People's tab. */
  const on = (id: BizTab) => tab === id || (id === "people" && tab === "teams");
  // A task or project opens in Projects, a page or doc in Docs.
  const openItem = (oid: string) => { setPendingOpen(oid); if (!ws) return; api.item(ws.id, oid).then((r) => go(r.item.kind === "task" || r.item.kind === "project" ? "projects" : "docs"), (e) => { setPendingOpen(null); toast.show(e?.message || "That isn't here any more.", true); }); };
  const ctx: BizCtx | null = ws ? { ws, me, api, userId: Number(uid), busy, run, toast: toast.show, go, openWorkspace, openItem, pendingOpen, clearPending: () => setPendingOpen(null), unread, setUnread } : null;
  const body = join
    ? <JoinScreen code={join} api={api} onJoined={(w) => { doneJoining(); setWs(w); setWsId(w.id); go("home"); refresh(); haptic("success"); toast.show(`Welcome to ${w.name}`); }} onSkip={doneJoining} />
    : !loaded && !me ? <Loading />
    : !me ? <Problem text="The Business Hub can't be reached right now." onRetry={refresh} />
    : me && !me.workspaces.length && !ws ? <NoBusiness canStart={me.canStart} onCode={(c) => setJoin(c)} api={api} onMade={(w) => { setWs(w); setWsId(w.id); refresh(); }} />
    : failed && !ws ? <Problem text={failed} onRetry={() => void load(wsId)} />
    : !ctx ? <Loading />
    : <BizContext.Provider value={ctx}>
        {tab === "home" && <BizHome welcome={welcome} />}
        {tab === "projects" && <BizProjects />}
        {tab === "docs" && <BizDocs />}
        {tab === "inbox" && <BizInbox />}
        {tab === "chat" && (ws?.me.role === "guest"
          ? <div className="rounded-[18px] bg-white px-6 py-10 text-center ring-1 ring-black/[.04]"><p className="text-[17px] font-semibold">Chat is for people at {ws.name}</p><p className="mx-auto mt-1 max-w-[21rem] text-[14px] text-[#7a8094]">Guests talk in comments on what's shared with them.</p></div>
          : <>{(ws?.me.role === "owner" || ws?.me.role === "admin") && <div className="mb-2 flex justify-end"><button type="button" data-haptic="light" onClick={() => setConnecting(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[14px] font-semibold text-[#2f5bea] ring-1 ring-black/[.06]" data-testid="biz-connect-open"><Link2 className="h-4 w-4" />Shared channels</button></div>}
            <div className="-mx-4 md:-mx-6"><Suspense fallback={<Loading />}><TeamChat token={token} hub="business" /></Suspense></div></>)}
        {(tab === "people" || tab === "teams") && <BizPeople start={tab} />}
        {tab === "settings" && <BizSettings onLeft={afterLeft} />}
      </BizContext.Provider>;

  return <div onClickCapture={(e) => tapFeel(e.target)} className="min-h-[100dvh] text-[#0f1222]" style={{ fontFamily: FONT, background: PAGE_BG }} data-testid="business-hub">
    <style>{BIZ_MOTION}</style>
    <header className="sticky top-0 z-40 border-b border-black/[.05] bg-[#f4f5f9]/85 pt-[var(--sat,env(safe-area-inset-top,0px))] backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-3 md:px-6">
        <HubSwitch current="business" />
        {ws && <div className="flex min-w-0 items-center gap-2">
        <button type="button" data-haptic="light" onClick={() => go("inbox")} aria-label={`Inbox${unread ? `, ${unread} unread` : ""}`} className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full ring-1 ring-black/[.06] ${tab === "inbox" ? "bg-[#0f1222] text-white" : "bg-white text-[#4b5267]"}`} data-testid="biz-inbox-open"><Bell className="h-[18px] w-[18px]" />{unread > 0 && <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#e5484d] px-1 text-[11px] font-bold text-white" data-testid="biz-unread">{unread}</span>}</button>
        <button type="button" data-haptic="light" onClick={() => setSearching(true)} aria-label="Search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#4b5267] ring-1 ring-black/[.06]" data-testid="biz-search-open"><Search className="h-[18px] w-[18px]" /></button>
        <button type="button" data-haptic="light" onClick={() => setSwitching(true)} className="flex min-w-0 items-center gap-2 rounded-full bg-white py-1 pl-1 pr-2.5 ring-1 ring-black/[.06] active:scale-[.98]" aria-label={`Workspace: ${ws.name}. Switch workspace`} data-testid="biz-ws-switch">
          <WorkspaceMark name={ws.name} color={ws.color} size={28} /><span className="hidden max-w-[11rem] truncate text-[14.5px] font-semibold sm:inline">{ws.name}</span><ChevronDown className="h-4 w-4 shrink-0 text-[#7a8094]" /></button></div>}
      </div>
      {ctx && <nav aria-label="Business Hub" className="mx-auto hidden max-w-3xl gap-1 px-6 pb-2 md:flex">{tabs.map((t) => <button key={t.id} type="button" data-haptic="selection" onClick={() => go(t.id)} aria-current={on(t.id) ? "page" : undefined}
        className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[14.5px] font-semibold transition ${on(t.id) ? "bg-[#0f1222] text-white" : "text-[#4b5267] hover:bg-black/[.05]"}`} data-testid={`biz-tab-${t.id}`}><t.icon className="h-4 w-4" />{t.label}</button>)}</nav>}
    </header>
    <main className={`mx-auto px-4 md:px-6 ${tab === "chat" && ctx ? "max-w-6xl pt-2" : "max-w-3xl pt-5"} ${ctx ? "pb-[calc(100px+env(safe-area-inset-bottom))] md:pb-12" : "pb-12"}`} key={`${ws?.id || "none"}-${tab}`}>{body}</main>
    {ctx && <nav aria-label="Business Hub" className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[.06] bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" data-testid="biz-tabbar">
      <div className="mx-auto grid h-[58px] max-w-md" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>{tabs.map((t) => <button key={t.id} type="button" data-haptic="selection" onClick={() => go(t.id)} aria-current={on(t.id) ? "page" : undefined}
        className={`relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold transition ${on(t.id) ? "text-[#2f5bea]" : "text-[#8d92a3]"}`} data-testid={`biz-phone-tab-${t.id}`}>
        <t.icon className="h-[23px] w-[23px]" strokeWidth={on(t.id) ? 2.4 : 2} />{t.label}</button>)}</div>
    </nav>}
    {switching && ctx && <BizContext.Provider value={ctx}><WorkspaceSwitcher onClose={() => setSwitching(false)} /></BizContext.Provider>}
    {searching && ctx && <BizContext.Provider value={ctx}><BizSearch onClose={() => setSearching(false)} /></BizContext.Provider>}
    {connecting && ctx && <BizContext.Provider value={ctx}><BizConnect onClose={() => setConnecting(false)} /></BizContext.Provider>}
    {toast.node}
  </div>;
}

function Loading() {
  return <div className="flex flex-col items-center justify-center py-24 text-[#7a8094]" role="status"><Loader2 className="h-7 w-7 animate-spin" /><p className="mt-3 text-[15px] font-medium">Opening the Business Hub…</p></div>;
}

function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <div className="py-20 text-center"><p className="text-[17px] font-semibold">{text}</p><Btn kind="plain" className="mt-4" onClick={onRetry}>Try again</Btn></div>;
}

function WorkspaceSwitcher({ onClose }: { onClose: () => void }) {
  const { ws, me, openWorkspace, go } = useBiz();
  const [starting, setStarting] = useState(false);
  return <Sheet title="Workspaces" onClose={onClose} testId="biz-switcher">
    <Group>
      {(me?.workspaces ?? []).map((w) => <Row key={w.id} icon={<WorkspaceMark name={w.name} color={w.color} size={34} />} title={w.name} detail={ROLE_LABEL[w.role]}
        onClick={w.id === ws.id ? onClose : () => openWorkspace(w.id)} right={w.id === ws.id ? <span className="text-[13px] font-semibold text-[#2f5bea]">Open</span> : <RoleBadge role={w.role} />} />)}
      {me?.canStart && <Row icon={<span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[#eef1fb] text-[#2f5bea]"><Plus className="h-[18px] w-[18px]" /></span>} title={<span className="text-[#2f5bea]">New workspace</span>} arrow={false} onClick={() => setStarting(true)} />}
    </Group>
    <Group><Row icon={<span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-[#eef0f5] text-[#4b5267]"><Settings className="h-[18px] w-[18px]" /></span>} title="Workspace settings" detail="Name, color, leaving and deleting" onClick={() => { onClose(); go("settings"); }} testId="biz-open-settings" /></Group>
    {starting && <StartWorkspace onClose={() => { setStarting(false); onClose(); }} />}
  </Sheet>;
}

/** Someone holding an invite: who invited them, to which company, as what, and Join. */
function JoinScreen({ code, api, onJoined, onSkip }: { code: string; api: ReturnType<typeof bizApi>; onJoined: (w: BizWorkspaceView) => void; onSkip: () => void }) {
  const [preview, setPreview] = useState<BizInvitePreview | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; setErr(""); api.preview(code).then((p) => { if (live) setPreview(p); }, (e) => { if (live) setErr(e?.message || "That invite didn't open."); }); return () => { live = false; }; }, [code, api]);
  const accept = async () => {
    setBusy(true); setErr("");
    try { const r = await api.accept(code); if (r.workspace) onJoined(r.workspace); else setErr("That invite didn't work. Ask for a new one."); }
    catch (e: any) { haptic("error"); setErr(e?.message || "That invite didn't work."); }
    finally { setBusy(false); }
  };
  return <div className="biz-page mx-auto max-w-md pt-6 text-center" data-testid="biz-join">
    {!preview && !err && <Loading />}
    {err && !preview && <><p className="text-[19px] font-bold">This invite didn't open</p><p className="mx-auto mt-1.5 max-w-[22rem] text-[15px] leading-snug text-[#7a8094]">{err}</p><Btn kind="plain" className="mt-5" onClick={onSkip}>Close</Btn></>}
    {preview && <>
      <div className="mx-auto w-fit"><WorkspaceMark name={preview.workspace.name} color={preview.workspace.color} size={76} /></div>
      <p className="mt-5 text-[15px] text-[#7a8094]">{preview.from} invited you to</p>
      <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-[-.02em]">{preview.workspace.name}</h1>
      <div className="mt-3 flex justify-center"><RoleBadge role={preview.role} /></div>
      <p className="mx-auto mt-4 max-w-[22rem] text-[15px] leading-snug text-[#4b5267]">{preview.role === "guest" ? "As a guest (free), you'll see only what people there share with you." : "You'll be part of the company's Business Hub: its people, teams and shared work."}</p>
      {err && <p role="alert" className="mx-auto mt-4 max-w-[22rem] rounded-[12px] bg-[#fdecee] px-4 py-3 text-[14px] text-[#c81e2c]">{err}</p>}
      <div className="mx-auto mt-7 grid max-w-xs gap-2">
        <Btn onClick={() => void accept()} busy={busy} testId="biz-join-accept">{preview.already ? `Open ${preview.workspace.name}` : `Join ${preview.workspace.name}`}</Btn>
        <Btn kind="quiet" onClick={onSkip}>Not now</Btn>
      </div>
    </>}
  </div>;
}

/** A personal account: the Business Hub isn't part of it. Someone joining a company enters their invite code here. */
function NoBusiness({ canStart, onCode, api, onMade }: { canStart: boolean; onCode: (code: string) => void; api: ReturnType<typeof bizApi>; onMade: (w: BizWorkspaceView) => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const clean = cleanInviteCode(code);
  const start = async () => {
    setBusy(true); setErr("");
    try { const r = await api.start(name); if (r.workspace) { haptic("success"); onMade(r.workspace); } }
    catch (e: any) { haptic("error"); setErr(e?.message || "That didn't work."); }
    finally { setBusy(false); }
  };
  return <div className="biz-page mx-auto max-w-md pt-4" data-testid="biz-none">
    <div className="text-center">
      <div className="mx-auto grid h-16 w-16 place-items-center rounded-[18px] bg-[#2f5bea] text-white"><Users className="h-8 w-8" /></div>
      <h1 className="mt-4 text-[26px] font-bold tracking-[-.02em]">Arise Business Hub</h1>
      <p className="mx-auto mt-1.5 max-w-[22rem] text-[15px] leading-snug text-[#4b5267]">A company's own hub for its team: people, roles, teams and invites. It comes with business accounts, and with an invite from one.</p>
    </div>
    <Group title="Joining a company?" note="The 10-letter code is in the invite email.">
      <TextField label="Code" value={code} onChange={(v) => setCode(v.toUpperCase())} placeholder="ABCDE23456" maxLength={12} testId="biz-code" />
    </Group>
    <Btn className="mt-3 w-full" disabled={!clean} onClick={() => clean && onCode(clean)} testId="biz-code-go">Open invite</Btn>
    {canStart && <>
      <Group title="Start a workspace"><TextField label="Name" value={name} onChange={setName} placeholder="Your business's name" maxLength={60} testId="biz-start-name" /></Group>
      {err && <p role="alert" className="mt-3 rounded-[12px] bg-[#fdecee] px-4 py-3 text-[14px] text-[#c81e2c]">{err}</p>}
      <Btn kind="plain" className="mt-3 w-full" busy={busy} disabled={!name.trim()} onClick={() => void start()} testId="biz-start">Make workspace</Btn>
    </>}
    <a href="#/lifehub" className="mt-8 block text-center text-[15px] font-semibold text-[#2f5bea]">Back to LifeHub</a>
  </div>;
}
