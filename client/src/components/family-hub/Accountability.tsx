// Accountability (a Todo Super App feature; shared/accountability.ts, shared/accountabilityTrack.ts, server/accountability.ts):
// a space you share with your partner or family. Ask for something once or on repeat, they're nudged until it's
// done, and they check it off with a photo or video, an AI worksheet, or a quiz your child took. To-dos can be linked
// to Food, Workouts, Water, a Habit, Weigh-ins or Sleep and tick themselves off from what's logged; goals ("4 workouts
// a week", "reach 170 lb") are followed from the same numbers, and the partner hears when one slips or is reached.
// Drawn in Todo Super App's new look (components/quiet-plugin).
import { duoOpen } from "@/lib/duoWidgets";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlarmClock, Bell, Camera, Check, ChevronLeft, CircleAlert, ClipboardList, Hand, Link2, ListChecks, Loader2, MessageSquarePlus, Pencil, Plus, Printer, RotateCcw, Share2, Sparkles, Star, Target, Trash2, Video, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import {
  ACCT_LINKS, acctLinkName, NAG_CHOICES, NOTIFY_KINDS, activityDayLabel, activityWords, addDays, buildActivity, cleanNotify, builtinQuiz, builtinWorksheet, checkinFor, dueOn, isDone, localNow, minutesOf, newId, personStats, repeatWords, scoreQuiz, streak, timeWords,
  type AcctEvent, type AcctLink, type ActivityItem, type ActivityKind, type AcctTask, type Checkin, type NotifyKind, type NotifyPrefs, type Proof, type ProofKind, type Quiz, type Repeat, type Space, type TaskKind, type Worksheet, type WsItem,
} from "@shared/accountability";
import { GOAL_METRICS, goalMetric, goalState, isTrack, linkState, trackOf, type AcctGoal, type DaySnap, type GoalMetric } from "@shared/accountabilityTrack";
import { publishWidgets } from "@/lib/widgets";
import { publishLifeWidgets } from "@/lib/duoBoard";
import { isNativeApp } from "@/lib/nativeApp";
import { applePushAvailable, applePushProblem, ensureApplePush, startApplePush } from "@/lib/applePush";
import TodoNotifications from "./TodoNotifications";
import type { SectionProps } from "./ui";
import { QpAvatar, QpBar, QpButton, QpCard, QpCheck, QpChips, QpEmpty, QpField, QpHead, QpIconButton, QpPage, QpRing, QpSection, QpSheet, QpStat, QpSwitch, QpTabs, QpTag, QpWeek, qpColor } from "../quiet-plugin/QuietKit";

type Data = { me: number; spaces: Space[]; myNotify?: Record<string, NotifyPrefs>; tasks: AcctTask[]; checkins: Checkin[]; events?: AcctEvent[]; gone?: { id: string; title: string }[]; goals?: AcctGoal[]; track?: Record<string, DaySnap[]> };
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })();
const SPACE_KEY = "arise-acct-space";
const hashParam = (k: string) => { const h = window.location.hash, q = h.indexOf("?"); return q < 0 ? "" : new URLSearchParams(h.slice(q + 1)).get(k) || ""; };
const dropHashParam = (k: string) => { try { const h = window.location.hash, q = h.indexOf("?"); if (q < 0) return; const p = new URLSearchParams(h.slice(q + 1)); p.delete(k); const r = p.toString(); window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${h.slice(0, q)}${r ? `?${r}` : ""}`); } catch { /* fine */ } };

function useApi() {
  const { token } = useAuth();
  return useCallback(async <T,>(path: string, init?: { method?: string; body?: unknown }): Promise<T> => {
    const res = await fetch(`${API_BASE}/api/accountability${path}`, { method: init?.method || "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: init?.body !== undefined ? JSON.stringify(init.body) : undefined });
    const b = await res.json().catch(() => null);
    if (!res.ok) { const e: any = new Error(b?.message || "Accountability can't be reached right now."); e.status = res.status; e.builtin = b?.builtin; throw e; }
    return b as T;
  }, [token]);
}
type Api = ReturnType<typeof useApi>;

const colorOf = (space: Space, userId: number) => qpColor(Math.max(0, space.members.findIndex((m) => m.userId === userId)));
const DAY_LETTER = "SMTWTFS";
const nagWords = (n: number) => (n === 0 ? "No reminders" : n < 60 ? `${n} minutes` : n === 60 ? "Every hour" : `Every ${n / 60} hours`);

// ---------------- the app ----------------
type Tab = "today" | "goals" | "tasks" | "activity";
type SheetState = null | { kind: "new"; link?: AcctLink } | { kind: "edit"; task: AcctTask } | { kind: "do"; task: AcctTask } | { kind: "task"; task: AcctTask } | { kind: "start" } | { kind: "join"; code?: string } | { kind: "review"; checkin: Checkin } | { kind: "done" } | { kind: "notify" } | { kind: "goal"; goal?: AcctGoal } | { kind: "person"; userId: number };

export default function Accountability({ say }: SectionProps) {
  const api = useApi();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [spaceId, setSpaceId] = useState(() => { try { return localStorage.getItem(SPACE_KEY) || ""; } catch { return ""; } });
  const [tab, setTab] = useState<Tab>(() => (hashParam("tab") === "goals" ? "goals" : "today"));
  const [sheet, setSheet] = useState<SheetState>(null);
  const [kid, setKid] = useState<AcctTask | null>(null);
  const [removing, setRemoving] = useState<AcctTask | null>(null);

  const load = useCallback(async () => {
    try { const d = await api<Data>(`?tz=${encodeURIComponent(TZ)}`); setData(d); setError(""); return d; }
    catch (e: any) { setError(e.message); return null; }
  }, [api]);
  useEffect(() => { void load(); const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000); const f = () => { if (document.visibilityState === "visible") void load(); }; document.addEventListener("visibilitychange", f); return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); }; }, [load]);

  const space = data?.spaces?.find((s) => s.id === spaceId) ?? data?.spaces?.[0] ?? null;
  // Sharing with someone: the iPhone app signs up for notifications (asking iOS the first time), so "she did it",
  // "he asked you" and approvals arrive. It only did that when reminders were on, so most phones never heard.
  const sharing = !!data?.spaces?.some((s) => s.members.length > 1);
  useEffect(() => { if (sharing && isNativeApp()) void startApplePush(true); }, [sharing]);
  useEffect(() => { if (space && space.id !== spaceId) setSpaceId(space.id); if (space) { try { localStorage.setItem(SPACE_KEY, space.id); } catch { /* fine */ } } }, [space?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = localNow(Date.now(), TZ).day;
  const nowMin = localNow(Date.now(), TZ).minutes;
  const me = data?.me ?? 0;
  const tasks = useMemo(() => (data?.tasks ?? []).filter((t) => t.spaceId === space?.id), [data, space?.id]);
  const checkins = useMemo(() => (data?.checkins ?? []).filter((c) => c.spaceId === space?.id), [data, space?.id]);
  const goals = useMemo(() => (data?.goals ?? []).filter((g) => g.spaceId === space?.id && !g.archived), [data, space?.id]);
  const snapsOf = useCallback((userId: number): DaySnap[] => data?.track?.[String(userId)] ?? [], [data]);
  const todaySnap = useCallback((userId: number): DaySnap | undefined => snapsOf(userId).find((s) => s.day === today) ?? snapsOf(userId).at(-1), [snapsOf, today]);

  // Widgets (Home Screen and Lock Screen): what's due for you today, how the week is going, and goals.
  useEffect(() => {
    if (!data || !me || !space) return;
    const stats = personStats(me, tasks, checkins, today);
    const dueToday = tasks.filter((t) => t.assignee === me && !t.archived && dueOn(t, today) && !isDone(checkinFor(checkins, t.id, today)));
    publishWidgets([{ open: duoOpen("accountability"), id: "duo.accountability", title: "Accountability", value: stats.todayDue ? `${stats.todayDone}/${stats.todayDue}` : "None due", detail: stats.todayDue ? (dueToday[0]?.title ?? "All done today") : "Nothing asked of you today", tint: "#0d9488",
      progress: stats.todayDue ? stats.todayDone / stats.todayDue : 0, lines: [...dueToday.slice(0, 6).map((t) => t.title), `Week: ${stats.rate}% done`] }]);
    const partner = space.members.find((m) => m.userId !== me);
    const pst = partner ? personStats(partner.userId, tasks, checkins, today) : null;
    publishLifeWidgets({ acct: {
      space: space.name, done: stats.todayDone, due: stats.todayDue, rate: stats.rate, week: stats.week.map((d) => (d.due ? Math.round((d.done / d.due) * 100) : -1)),
      next: dueToday.slice(0, 4).map((t) => ({ title: t.title, by: timeWords(t.due), late: nowMin > minutesOf(t.due) })),
      partner: partner && pst ? { name: partner.name || "Partner", done: pst.todayDone, due: pst.todayDue, rate: pst.rate } : null,
      goals: goals.filter((g) => g.who === me || g.by === me).slice(0, 3).map((g) => { const st = goalState(g, snapsOf(g.who), today); return { title: g.title, who: g.who === me ? "You" : space.members.find((m) => m.userId === g.who)?.name || "Partner", pct: Math.round(st.pct * 100), text: st.text, onTrack: st.onTrack }; }),
      review: checkins.filter((c) => c.status === "done" && c.by !== me && tasks.find((t) => t.id === c.taskId)?.review).length,
    } });
  }, [data, tasks, checkins, goals, today, me, space]); // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (id: number) => (id === me ? "You" : space?.members.find((m) => m.userId === id)?.name || "Someone");

  // An invite link (#/lifehub?go=accountability&join=CODE) or a tapped notification (…&task=ID, …&tab=goals).
  useEffect(() => {
    const code = hashParam("join");
    if (code) { dropHashParam("join"); setSheet({ kind: "join", code }); }
    if (hashParam("tab") === "goals") { dropHashParam("tab"); setTab("goals"); }
  }, []);
  useEffect(() => {
    if (!data) return;
    // Also when a notification is tapped while Accountability is already open.
    const pick = () => {
      if (hashParam("tab") === "goals") { dropHashParam("tab"); setTab("goals"); }
      const id = hashParam("task"); if (!id) return;
      dropHashParam("task");
      const t = data.tasks.find((x) => x.id === id);
      if (t) { setSpaceId(t.spaceId); setSheet(t.assignee === data.me && !isDone(checkinFor(data.checkins, t.id, today)) && !isTrack(t.link) ? { kind: "do", task: t } : { kind: "task", task: t }); }
    };
    pick();
    window.addEventListener("hashchange", pick);
    return () => window.removeEventListener("hashchange", pick);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // Inviting happens on the one Sharing page (Settings), with "Add someone" open and Accountability on: once they
  // accept, the two of you share a space (server/accountability.ts ensureSharedSpace).
  const inviteOnSharing = () => { window.location.hash = "#/lifehub?go=linked&add=accountability"; };
  const act = async (fn: () => Promise<unknown>, done?: string) => { try { await fn(); if (done) say(done); await load(); return true; } catch (e: any) { say(e.message); return false; } };

  if (!data) return <QpPage testId="acct-loading"><div style={{ display: "grid", placeItems: "center", minHeight: "50vh" }}>{error ? <div style={{ textAlign: "center" }}><p className="qp-strong">{error}</p><div style={{ marginTop: 12 }}><QpButton onClick={() => void load()}>Try again</QpButton></div></div> : <Loader2 className="qp-spin qp-muted" />}</div></QpPage>;

  const startSheet = sheet?.kind === "start" && <StartSheet onClose={() => setSheet(null)} onDone={async (name, myName) => { const ok = await act(async () => { const r = await api<{ id: string }>("/spaces", { method: "POST", body: { name, myName, tz: TZ } }); setSpaceId(r.id); }); if (ok) inviteOnSharing(); }} />;
  const joinSheet = sheet?.kind === "join" && <JoinSheet code={sheet.code} onClose={() => setSheet(null)} onDone={async (code, myName) => { const ok = await act(async () => { const r = await api<{ id: string }>("/join", { method: "POST", body: { code, myName, tz: TZ } }); setSpaceId(r.id); }, "You're in!"); if (ok) setSheet(null); }} />;

  // ---- no space yet ----
  if (!space) return <QpPage testId="acct-welcome">
    <QpHead trail="Accountability" title="Keep each other on track" sub="Share a space with your partner, a friend or your family. Ask for something and they're reminded until it's done. Link to-dos and goals to food, workouts, water, habits and sleep, and they follow themselves." />
    <div className="qp-grid is-2">
      <button type="button" className="qp-card" style={{ textAlign: "left" }} onClick={() => setSheet({ kind: "start" })} data-testid="acct-start"><Plus size={18} /><p className="qp-strong" style={{ margin: "10px 0 2px" }}>Start a space</p><p className="qp-muted" style={{ margin: 0, fontSize: 13 }}>Then invite your partner</p></button>
      <button type="button" className="qp-card" style={{ textAlign: "left" }} onClick={() => setSheet({ kind: "join" })} data-testid="acct-join"><Share2 size={18} /><p className="qp-strong" style={{ margin: "10px 0 2px" }}>I have an invite code</p><p className="qp-muted" style={{ margin: 0, fontSize: 13 }}>Join someone's space</p></button>
    </div>
    <QpSection title="What you can do">
      <QpCard tight>{[
        ["Ask for anything", "Once or on repeat, with a time it's due. They're nudged until it's checked off."],
        ["Proof, worksheets and quizzes", "A photo or video when it's done, an AI worksheet, or a quiz your child takes on the phone."],
        ["Linked to your trackers", "Food, workouts, water, habits, weigh-ins and sleep tick to-dos off on their own."],
        ["Goals you can see", "“4 workouts a week”, “drink my water every day”, “reach 170 lb”, with a reward if you like."],
        ["Alerts that matter", "Done, missed, behind on a goal, and a short report every Sunday."],
      ].map(([t, s]) => <div key={t} className="qp-row"><span className="qp-row-main"><span className="qp-row-title qp-strong">{t}</span><span className="qp-row-sub">{s}</span></span></div>)}</QpCard>
    </QpSection>
    {startSheet}{joinSheet}
  </QpPage>;

  // ---- the dashboard ----
  const todays = tasks.filter((t) => dueOn(t, today));
  const forMe = todays.filter((t) => t.assignee === me);
  const iAsked = todays.filter((t) => t.assignee !== me && t.createdBy === me);
  const toReview = checkins.filter((c) => c.status === "done" && c.by !== me && tasks.find((t) => t.id === c.taskId)?.review);
  const members = [...space.members].sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));
  const myStats = personStats(me, tasks, checkins, today);
  const linkText = (t: AcctTask) => { if (!isTrack(t.link)) return ""; const s = todaySnap(t.assignee); return s ? linkState({ link: t.link, goal: t.linkGoal, ref: t.linkRef }, s).text : ""; };
  const row = (t: AcctTask, mine: boolean) => <TaskRow key={t.id} t={t} c={checkinFor(checkins, t.id, today)} mine={mine} nowMin={nowMin} who={nameOf(mine ? t.createdBy : t.assignee)} color={colorOf(space, mine ? t.createdBy : t.assignee)} streak={streak(t, checkins, today)} progress={linkText(t)}
    onOpen={() => setSheet({ kind: "task", task: t })} onCheck={mine ? () => (t.kind === "quiz" ? setKid(t) : setSheet({ kind: "do", task: t })) : undefined}
    onPoke={!mine ? () => void act(() => api(`/tasks/${t.id}/poke`, { method: "POST", body: {} }), `Nudged ${nameOf(t.assignee)} 👋`) : undefined} />;

  return <QpPage testId="acct-app">
    <QpHead trail={<>Accountability{data.spaces.length > 1 ? ` · ${data.spaces.length} spaces` : ""}</>} title={space.name}
      sub={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><span className="qp-avatars">{space.members.map((m) => <QpAvatar key={m.userId} name={m.name} color={colorOf(space, m.userId)} size={22} />)}</span>{space.members.map((m) => (m.userId === me ? "You" : m.name)).join(", ")}</span>}
      actions={<><QpIconButton onClick={() => setSheet({ kind: "notify" })} label="Notifications" testId="acct-notify"><Bell size={17} /></QpIconButton><QpButton onClick={() => inviteOnSharing()} testId="acct-invite"><Share2 size={15} />Invite</QpButton></>} />
    {data.spaces.length > 1 && <div style={{ margin: "-4px 0 14px" }}><QpChips scroll value={space.id} options={[...data.spaces.map((s) => [s.id, s.name] as [string, string]), ["+new", "+ New space"]]} onChange={(v) => (v === "+new" ? setSheet({ kind: "start" }) : setSpaceId(v))} label="Spaces" /></div>}

    <div className="qp-grid is-2" style={{ marginBottom: 16 }}>
      <QpButton kind="main" big wide onClick={() => setSheet({ kind: "new" })} testId="acct-ask"><Plus size={17} strokeWidth={2.5} />Ask for something</QpButton>
      <QpButton big wide onClick={() => setSheet({ kind: "done" })} testId="acct-did"><Camera size={16} />I did something</QpButton>
    </div>

    {/* everyone's progress */}
    <div className="qp-grid" data-testid="acct-dashboard">
      {members.map((m) => {
        const st = personStats(m.userId, tasks, checkins, today);
        const snap = todaySnap(m.userId);
        const myGoals = goals.filter((g) => g.who === m.userId);
        const onTrack = myGoals.filter((g) => goalState(g, snapsOf(m.userId), today).onTrack).length;
        return <button key={m.userId} type="button" className="qp-card" style={{ textAlign: "left" }} onClick={() => setSheet({ kind: "person", userId: m.userId })} data-testid="acct-person">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <QpRing value={st.todayDone} total={st.todayDue} size={52} color={colorOf(space, m.userId)} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <p className="qp-strong" style={{ margin: 0 }}>{m.userId === me ? "You" : m.name}</p>
              <p className="qp-muted" style={{ margin: "2px 0 0", fontSize: 12.5 }}>{st.todayDue ? (st.todayDone === st.todayDue ? "All done today" : `${st.todayDue - st.todayDone} left today`) : "Nothing due today"} · {st.rate}% this week</p>
              {myGoals.length > 0 && <p className="qp-muted" style={{ margin: "2px 0 0", fontSize: 12.5 }}>{onTrack} of {myGoals.length} goal{myGoals.length === 1 ? "" : "s"} on track</p>}
            </div>
          </div>
          <div style={{ marginTop: 12 }}><QpWeek label="Last 7 days" days={st.week.map((d, i) => ({ label: DAY_LETTER[new Date(`${d.day}T12:00:00Z`).getUTCDay()], value: d.due ? d.done / d.due : 0, today: i === 6 }))} /></div>
          {snap && <div className="qp-tags" style={{ marginTop: 10 }}>
            {snap.meals > 0 && <QpTag>{snap.meals} meal{snap.meals === 1 ? "" : "s"}</QpTag>}
            {snap.workouts > 0 && <QpTag tone="ok">{snap.moveMin} min moving</QpTag>}
            {snap.waterGoalMl > 0 && snap.waterMl > 0 && <QpTag tone={snap.waterMl >= snap.waterGoalMl ? "ok" : ""}>{Math.round((snap.waterMl / snap.waterGoalMl) * 100)}% water</QpTag>}
            {snap.habits.length > 0 && <QpTag>{snap.habits.length} habit{snap.habits.length === 1 ? "" : "s"}</QpTag>}
            {snap.sleepH > 0 && <QpTag>{snap.sleepH} h sleep</QpTag>}
          </div>}
        </button>;
      })}
    </div>

    {toReview.length > 0 && <QpSection title={<><Star size={14} />Ready for you to check · {toReview.length}</>} testId="acct-review">
      <QpCard tight>{toReview.slice(0, 6).map((c) => { const t = tasks.find((x) => x.id === c.taskId)!; return <button key={c.id} type="button" className="qp-row" onClick={() => setSheet({ kind: "review", checkin: c })}>
        <QpAvatar name={nameOf(c.by)} color={colorOf(space, c.by)} size={28} />
        <span className="qp-row-main"><span className="qp-row-title">{t.title}</span><span className="qp-row-sub">{nameOf(c.by)} · {c.day === today ? "today" : c.day}{c.score ? ` · ${c.score.right}/${c.score.total} right` : ""}{c.proof.length ? ` · ${c.proof.length} ${c.proof.some((p) => p.type === "video") ? "video" : "photo"}` : ""}</span></span>
        <QpTag tone="warn">Look</QpTag></button>; })}</QpCard>
    </QpSection>}

    <div style={{ marginTop: 22 }}>
      <QpTabs value={tab} onChange={setTab} tabs={[{ id: "today", label: "Today", count: forMe.length + iAsked.length }, { id: "goals", label: "Goals", count: goals.length, testId: "acct-tab-goals" }, { id: "tasks", label: "All to-dos", count: tasks.length }, { id: "activity", label: "Activity" }]} />
    </div>

    {tab === "today" && <>
      <QpSection title={`For you${myStats.todayDue ? ` · ${myStats.todayDone} of ${myStats.todayDue}` : ""}`}>{forMe.length ? <div className="qp-list">{forMe.map((t) => row(t, true))}</div> : <QpEmpty>Nothing for you today.</QpEmpty>}</QpSection>
      <QpSection title="You asked">{iAsked.length ? <div className="qp-list">{iAsked.map((t) => row(t, false))}</div> : <QpEmpty>Tap Ask to give someone something to do, or link one to their food, workouts or habits.</QpEmpty>}</QpSection>
    </>}
    {tab === "goals" && <GoalsTab space={space} me={me} goals={goals} snapsOf={snapsOf} today={today} nameOf={nameOf} onNew={() => setSheet({ kind: "goal" })} onOpen={(g) => setSheet({ kind: "goal", goal: g })} />}
    {tab === "tasks" && <div className="qp-list" data-testid="acct-all">{tasks.length ? tasks.map((t) => <button key={t.id} type="button" className="qp-row" onClick={() => setSheet({ kind: "task", task: t })}>
      <KindIcon kind={t.kind} link={t.link} />
      <span className="qp-row-main"><span className="qp-row-title">{t.title}</span><span className="qp-row-sub">{nameOf(t.assignee)} · {repeatWords(t.repeat)} · by {timeWords(t.due)}{t.link ? ` · linked to ${acctLinkName(t.link)}` : ""}</span></span>
      {streak(t, checkins, today) > 1 && <QpTag tone="warn">🔥 {streak(t, checkins, today)}</QpTag>}</button>) : <QpEmpty>No to-dos yet. Tap Ask to make the first one.</QpEmpty>}</div>}
    {tab === "activity" && <Activity items={buildActivity(tasks, checkins, (data.events ?? []), TZ, data.gone ?? [])} me={me} today={today} members={members.map((m) => m.userId)} nameOf={nameOf} colorFor={(id) => colorOf(space, id)} api={api}
      onOpen={(x) => { const t = tasks.find((y) => y.id === x.taskId); if (x.checkin) setSheet({ kind: "review", checkin: x.checkin }); else if (t) setSheet({ kind: "task", task: t }); }} />}

    <div style={{ marginTop: 22 }}><button type="button" className="qp-note" style={{ display: "flex", gap: 10, alignItems: "center", width: "100%", textAlign: "left" }} onClick={() => setSheet({ kind: "notify" })}><Bell size={15} /><span style={{ flex: 1 }}>Everyone in this space hears when something is asked, done, missed or checked, and when a goal slips or is reached. <span className="qp-link">Set up and test notifications</span></span></button></div>

    {sheet?.kind === "notify" && <NotifySheet space={space} me={me} prefs={data.myNotify?.[space.id] ?? cleanNotify({})} api={api} say={say} onClose={() => setSheet(null)} onSaved={() => void load()} />}
    {startSheet}{joinSheet}
    {(sheet?.kind === "new" || sheet?.kind === "edit") && <TaskEditor space={space} me={me} task={sheet.kind === "edit" ? sheet.task : null} startLink={sheet.kind === "new" ? sheet.link : undefined} api={api} say={say} onClose={() => setSheet(null)}
      onSave={async (task) => { const ok = await act(() => sheet.kind === "edit" ? api(`/tasks/${sheet.task.id}`, { method: "PUT", body: { task } }) : api("/tasks", { method: "POST", body: { spaceId: space.id, task } }), sheet.kind === "edit" ? "Saved." : task.assignee === me ? "Added." : `Sent to ${nameOf(task.assignee)}. They'll be reminded until it's done.`); if (ok) setSheet(null); }} />}
    {sheet?.kind === "do" && <DoSheet task={sheet.task} spaceId={space.id} today={today} api={api} say={say} asker={nameOf(sheet.task.createdBy)} progress={linkText(sheet.task)} onClose={() => setSheet(null)} onKid={() => { setKid(sheet.task); setSheet(null); }}
      onDone={async (body) => { const ok = await act(() => api("/checkins", { method: "POST", body: { taskId: sheet.task.id, day: today, ...body } }), sheet.task.createdBy === me ? "Checked off ✓" : `Checked off ✓ ${nameOf(sheet.task.createdBy)} will see it.`); if (ok) setSheet(null); }} />}
    {sheet?.kind === "task" && <TaskSheet task={sheet.task} me={me} space={space} checkins={checkins} today={today} api={api} nameOf={nameOf} progress={linkText(sheet.task)} onClose={() => setSheet(null)}
      onEdit={() => setSheet({ kind: "edit", task: sheet.task })} onDo={() => (sheet.task.kind === "quiz" ? (setKid(sheet.task), setSheet(null)) : setSheet({ kind: "do", task: sheet.task }))}
      onReview={(c) => setSheet({ kind: "review", checkin: c })}
      onDelete={() => setRemoving(sheet.task)} />}
    {removing && <QpSheet title={`Remove “${removing.title}”?`} onClose={() => setRemoving(null)}><p className="qp-muted" style={{ margin: "0 0 14px" }} data-testid="acct-remove">It stops repeating and nobody gets reminded. What was already done stays in Activity.</p>
      <div className="qp-grid is-2"><QpButton wide big onClick={() => setRemoving(null)}>Keep it</QpButton><QpButton wide big kind="danger" onClick={() => { const t = removing; setRemoving(null); void act(() => api(`/tasks/${t.id}`, { method: "DELETE" }), "Removed.").then((ok) => ok && setSheet(null)); }}>Remove</QpButton></div></QpSheet>}
    {sheet?.kind === "review" && <ReviewSheet me={me} reviewerName={sheet.checkin.reviewedBy != null ? nameOf(sheet.checkin.reviewedBy) : ""} checkin={sheet.checkin} task={tasks.find((t) => t.id === sheet.checkin.taskId)} who={nameOf(sheet.checkin.by)} api={api} onClose={() => setSheet(null)}
      onReview={async (status, feedback) => { const ok = await act(() => api(`/checkins/${sheet.checkin.id}/review`, { method: "POST", body: { status, feedback } }), status === "approved" ? "Approved ⭐" : "Sent back for a redo."); if (ok) setSheet(null); }} />}
    {sheet?.kind === "done" && <DoneSheet spaceId={space.id} today={today} api={api} say={say} others={space.members.filter((m) => m.userId !== me).map((m) => m.name || "your partner")} onClose={() => setSheet(null)}
      onSend={async (body) => { const others = space.members.filter((m) => m.userId !== me); const ok = await act(() => api("/done", { method: "POST", body: { spaceId: space.id, ...body } }), others.length ? `Sent ✓ ${others.length === 1 ? others[0].name || "Your partner" : "Everyone"} will see it.` : "Saved ✓"); if (ok) setSheet(null); }} />}
    {sheet?.kind === "goal" && <GoalSheet space={space} me={me} goal={sheet.goal} snaps={sheet.goal ? snapsOf(sheet.goal.who) : []} today={today} nameOf={nameOf} onClose={() => setSheet(null)}
      onSave={async (goal) => { const ok = await act(() => api("/goals", { method: "POST", body: { spaceId: space.id, goal } }), sheet.goal ? "Goal saved." : goal.who === me ? "Goal set. It follows what you log." : `Goal set for ${nameOf(goal.who)}. They'll hear about it.`); if (ok) { setSheet(null); setTab("goals"); } }}
      onRemove={sheet.goal ? async () => { const g = sheet.goal!; const ok = await act(() => api(`/goals/${g.id}?space=${encodeURIComponent(space.id)}`, { method: "DELETE" }), "Goal removed."); if (ok) setSheet(null); } : undefined} />}
    {sheet?.kind === "person" && <PersonSheet space={space} me={me} userId={sheet.userId} tasks={tasks} checkins={checkins} goals={goals} snaps={snapsOf(sheet.userId)} today={today} nameOf={nameOf} onClose={() => setSheet(null)}
      onAsk={(link) => setSheet({ kind: "new", link })} onGoal={() => setSheet({ kind: "goal" })} />}
    {kid?.quiz && <KidQuiz quiz={kid.quiz} onClose={() => setKid(null)} onFinish={async (answers) => { const ok = await act(() => api("/checkins", { method: "POST", body: { taskId: kid.id, day: today, answers, note: "" } }), kid.createdBy === me ? "Quiz saved ✓" : `Quiz sent to ${nameOf(kid.createdBy)} ✓`); if (ok) setKid(null); }} />}
  </QpPage>;
}

function KindIcon({ kind, link }: { kind: TaskKind; link?: AcctLink }) {
  const Icon = link ? Link2 : kind === "worksheet" ? ClipboardList : kind === "quiz" ? Sparkles : ListChecks;
  return <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 8, background: "var(--q-raised)", color: "var(--q-muted)", flex: "none" }}><Icon size={16} /></span>;
}

function TaskRow({ t, c, mine, nowMin, who, color, streak: run, progress, onOpen, onCheck, onPoke }: { t: AcctTask; c?: Checkin; mine?: boolean; nowMin: number; who: string; color: string; streak: number; progress: string; onOpen: () => void; onCheck?: () => void; onPoke?: () => void }) {
  const done = isDone(c), late = !done && nowMin > minutesOf(t.due);
  const status: [string, "" | "ok" | "warn" | "bad"] = c?.status === "approved" ? ["Approved", "ok"] : c?.status === "done" ? [t.review ? "Waiting for OK" : "Done", t.review ? "warn" : "ok"] : c?.status === "redo" ? ["Redo", "bad"] : late ? ["Overdue", "bad"] : [`By ${timeWords(t.due)}`, ""];
  return <div className="qp-row" data-testid="acct-row">
    {mine ? <QpCheck round big on={done} onClick={done ? onOpen : onCheck!} label={done ? "Done" : `Check off ${t.title}`} testId="acct-check" />
      : done ? <QpCheck round big on onClick={onOpen} label="Done" /> : <QpAvatar name={who} color={color} size={28} />}
    <button type="button" onClick={onOpen} className="qp-row-main" style={{ textAlign: "left" }}>
      <span className={`qp-row-title ${done ? "is-done" : ""}`}>{t.title}</span>
      <span className="qp-tags">
        <QpTag tone={status[1]}>{status[0]}</QpTag>
        {t.kind !== "task" && <QpTag tone="accent">{t.kind === "quiz" ? "Quiz" : "Worksheet"}</QpTag>}
        {t.link && <QpTag tone="accent"><Link2 size={11} />{acctLinkName(t.link)}</QpTag>}
        {progress && !done && <span className="qp-row-sub" style={{ margin: 0 }}>{progress}</span>}
        {done && c?.note.startsWith("Logged in ") && <span className="qp-row-sub" style={{ margin: 0 }}>{c.note.replace(/^Logged in [^:]+: /, "")}</span>}
        {t.proof !== "none" && t.kind === "task" && <QpTag>{t.proof === "video" ? <Video size={11} /> : <Camera size={11} />}{t.proof === "video" ? "Video" : t.proof === "photo" ? "Photo" : "Proof"}</QpTag>}
        {run > 1 && <QpTag tone="warn">🔥 {run}</QpTag>}
        <span className="qp-faint" style={{ fontSize: 12 }}>{mine ? `from ${who}` : who}</span>
      </span>
    </button>
    {onPoke && !done && <QpIconButton onClick={onPoke} label={`Nudge ${who}`} testId="acct-poke"><Hand size={17} /></QpIconButton>}
  </div>;
}

// ---------------- goals ----------------
function GoalCard({ g, snaps, today, who, onOpen }: { g: AcctGoal; snaps: DaySnap[]; today: string; who: string; onOpen: () => void }) {
  const st = goalState(g, snaps, today);
  return <button type="button" className="qp-card" style={{ textAlign: "left" }} onClick={onOpen} data-testid="acct-goal">
    <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
      <span style={{ flex: 1, minWidth: 0 }}><span className="qp-strong" style={{ display: "block" }}>{g.title}</span><span className="qp-muted" style={{ fontSize: 12.5 }}>{who}{g.by !== g.who ? " · set by a partner" : ""}</span></span>
      <QpTag tone={st.reached ? "ok" : st.onTrack ? "" : "bad"}>{st.reached ? "Made it" : st.onTrack ? "On track" : "Behind"}</QpTag>
    </div>
    <div style={{ margin: "12px 0 6px" }}><QpBar value={st.pct} tone={st.reached ? "ok" : st.onTrack ? "" : "bad"} label={g.title} /></div>
    <p className="qp-muted" style={{ margin: 0, fontSize: 12.5 }}>{st.text}</p>
    {st.days.length > 0 && <div style={{ display: "flex", gap: 4, marginTop: 10 }} aria-label="This week">{st.days.map((d) => <span key={d.day} title={d.day} style={{ flex: 1, height: 6, borderRadius: 3, background: d.counted ? "var(--q-ok)" : d.future ? "var(--q-sunk)" : "var(--q-line)" }} />)}</div>}
    {g.reward && <p style={{ margin: "10px 0 0", fontSize: 12.5 }}>🎁 {g.reward}</p>}
  </button>;
}

function GoalsTab({ space, me, goals, snapsOf, today, nameOf, onNew, onOpen }: { space: Space; me: number; goals: AcctGoal[]; snapsOf: (id: number) => DaySnap[]; today: string; nameOf: (id: number) => string; onNew: () => void; onOpen: (g: AcctGoal) => void }) {
  const people = [...space.members].sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : 0));
  return <div data-testid="acct-goals">
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}><p className="qp-muted" style={{ margin: 0, flex: 1, fontSize: 13 }}>Goals follow what's logged in Food, Workouts, Water, Habits, Sleep and weigh-ins. Nobody types numbers twice.</p><QpButton kind="main" onClick={onNew} testId="acct-goal-new"><Target size={15} />Set a goal</QpButton></div>
    {!goals.length ? <QpEmpty title="No goals yet" action={<QpButton kind="main" onClick={onNew}>Set the first goal</QpButton>}>Try “4 workouts a week”, “drink my water every day” or “reach 170 lb by March”. Add a reward to make it fun.</QpEmpty>
      : people.map((m) => { const mine = goals.filter((g) => g.who === m.userId); return mine.length ? <QpSection key={m.userId} title={m.userId === me ? "Your goals" : `${m.name}'s goals`}><div className="qp-grid">{mine.map((g) => <GoalCard key={g.id} g={g} snaps={snapsOf(g.who)} today={today} who={nameOf(g.who)} onOpen={() => onOpen(g)} />)}</div></QpSection> : null; })}
  </div>;
}

function GoalSheet({ space, me, goal, snaps, today, nameOf, onClose, onSave, onRemove }: { space: Space; me: number; goal?: AcctGoal; snaps: DaySnap[]; today: string; nameOf: (id: number) => string; onClose: () => void; onSave: (g: any) => Promise<void>; onRemove?: () => Promise<void> }) {
  const other = space.members.find((m) => m.userId !== me)?.userId ?? me;
  const [who, setWho] = useState(goal?.who ?? other);
  const [metric, setMetric] = useState<GoalMetric>(goal?.metric ?? "workouts");
  const m = goalMetric(metric)!;
  const [target, setTarget] = useState<number>(goal ? (goal.metric === "weight" ? Math.round(goal.target / 0.45359237) : goal.target) : m.def);
  const [ref, setRef] = useState(goal?.ref ?? "");
  const [until, setUntil] = useState(goal?.until ?? "");
  const [reward, setReward] = useState(goal?.reward ?? "");
  const [title, setTitle] = useState(goal?.title ?? "");
  const [busy, setBusy] = useState(false);
  const st = goal ? goalState(goal, snaps, today) : null;
  const pick = (id: GoalMetric) => { setMetric(id); setTarget(goalMetric(id)!.def); };
  const ok = (metric !== "habitDays" || ref.trim()) && Number.isFinite(target) && target > 0;
  return <QpSheet title={goal ? goal.title : "Set a goal"} onClose={onClose} wide testId="acct-goal-sheet">
    {st && <div style={{ marginBottom: 16 }}><QpBar value={st.pct} tone={st.reached ? "ok" : st.onTrack ? "" : "bad"} /><p className="qp-muted" style={{ margin: "6px 0 0", fontSize: 13 }}>{st.text}</p></div>}
    <div className="qp-form">
      <QpField label="Whose goal"><QpChips value={who} options={space.members.map((x) => [x.userId, x.userId === me ? "Mine" : x.name] as [number, string])} onChange={setWho} /></QpField>
      <QpField label="What to track"><div className="qp-chips">{GOAL_METRICS.map((x) => <button key={x.id} type="button" className="qp-chip" aria-pressed={metric === x.id} onClick={() => pick(x.id)} data-testid={`acct-goal-${x.id}`}>{x.name}</button>)}</div><span className="qp-faint" style={{ fontSize: 12 }}>{m.hint}</span></QpField>
      {metric === "habitDays" && <QpField label="Which habit (its name in Habits)"><input className="qp-field" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Read 20 minutes" maxLength={60} /></QpField>}
      <div className="qp-grid is-2">
        <QpField label={metric === "weight" ? "Target weight (lb)" : `Target (${m.unit} a week)`}><input className="qp-field" type="number" inputMode="decimal" value={Number.isFinite(target) ? target : ""} min={m.min} max={m.max} step={m.step} onChange={(e) => setTarget(Number(e.target.value))} data-testid="acct-goal-target" /></QpField>
        {metric === "weight" ? <QpField label="By (optional)"><input className="qp-field" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></QpField>
          : <QpField label="Name (optional)"><input className="qp-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Auto" maxLength={80} /></QpField>}
      </div>
      <QpField label="Reward when it's made (optional)"><input className="qp-field" value={reward} onChange={(e) => setReward(e.target.value)} placeholder="Pizza night, new shoes, I do the dishes…" maxLength={120} /></QpField>
      <p className="qp-note">{who === me ? "Your partner can see how it's going." : `${nameOf(who)} hears about the goal. You're told if it slips (Thursday evening), when it's made, and how the week went on Sunday.`}</p>
      <QpButton kind="main" big wide disabled={!ok || busy} onClick={async () => { setBusy(true); await onSave({ id: goal?.id, who, metric, target, unit: "lb", ref, until, reward, title: title.trim() || undefined }); setBusy(false); }} testId="acct-goal-save">{busy ? <Loader2 size={16} className="qp-spin" /> : <Check size={16} />}{goal ? "Save" : "Set the goal"}</QpButton>
      {onRemove && <QpButton kind="danger" wide onClick={() => void onRemove()}><Trash2 size={15} />Remove goal</QpButton>}
    </div>
  </QpSheet>;
}

/** One person: today's numbers from their trackers, their goals and to-dos, and quick ways to ask. */
function PersonSheet({ space, me, userId, tasks, checkins, goals, snaps, today, nameOf, onClose, onAsk, onGoal }: { space: Space; me: number; userId: number; tasks: AcctTask[]; checkins: Checkin[]; goals: AcctGoal[]; snaps: DaySnap[]; today: string; nameOf: (id: number) => string; onClose: () => void; onAsk: (link: AcctLink) => void; onGoal: () => void }) {
  const st = personStats(userId, tasks, checkins, today);
  const s = snaps.find((x) => x.day === today);
  const theirs = tasks.filter((t) => t.assignee === userId && dueOn(t, today));
  const oz = (ml: number) => Math.round(ml / 29.5735);
  return <QpSheet title={nameOf(userId)} onClose={onClose} wide testId="acct-person-sheet">
    <div className="qp-grid is-4">
      <QpStat label="Today" value={st.todayDue ? `${st.todayDone}/${st.todayDue}` : "–"} note="to-dos done" />
      <QpStat label="This week" value={`${st.rate}%`} note="of to-dos done" />
      <QpStat label="Moving" value={s ? `${s.moveMin} min` : "–"} note={s ? `${s.workouts} workout${s.workouts === 1 ? "" : "s"} today` : "Not shared yet"} />
      <QpStat label="Water" value={s && s.waterGoalMl ? `${oz(s.waterMl)} oz` : "–"} note={s && s.waterGoalMl ? `of ${oz(s.waterGoalMl)} oz` : "No goal"} />
    </div>
    {s ? <QpSection title="Logged today">
      <QpCard tight>
        <div className="qp-row"><span className="qp-row-main"><span className="qp-row-title">Food</span><span className="qp-row-sub">{s.meals ? `${s.meals} meal${s.meals === 1 ? "" : "s"} · ${s.kcal.toLocaleString("en-US")} cal${s.kcalGoal ? ` of ${s.kcalGoal.toLocaleString("en-US")}` : ""} · ${s.protein} g protein` : "Nothing logged yet"}</span></span></div>
        <div className="qp-row"><span className="qp-row-main"><span className="qp-row-title">Habits</span><span className="qp-row-sub">{s.habits.length ? s.habits.join(", ") : "None ticked yet"}</span></span></div>
        <div className="qp-row"><span className="qp-row-main"><span className="qp-row-title">Sleep and weight</span><span className="qp-row-sub">{s.sleepH ? `${s.sleepH} h last night` : "Sleep not logged"} · {s.weighedIn ? `weighed in (${Math.round(s.kg / 0.45359237)} lb)` : "no weigh-in today"}</span></span></div>
      </QpCard>
      <p className="qp-faint" style={{ fontSize: 12, margin: "6px 0 0" }}>From Health & Fitness and Habits, shared because you're in {space.name} together.</p>
    </QpSection> : <p className="qp-note" style={{ marginTop: 16 }}>Their food, workouts, water and habits show here once a to-do or goal follows them.</p>}
    {goals.filter((g) => g.who === userId).length > 0 && <QpSection title="Goals"><div className="qp-grid">{goals.filter((g) => g.who === userId).map((g) => <GoalCard key={g.id} g={g} snaps={snaps} today={today} who={nameOf(userId)} onOpen={() => {}} />)}</div></QpSection>}
    <QpSection title="Today's to-dos">{theirs.length ? <QpCard tight>{theirs.map((t) => { const c = checkinFor(checkins, t.id, today); return <div key={t.id} className="qp-row"><QpCheck round on={isDone(c)} onClick={() => {}} label={t.title} /><span className="qp-row-main"><span className={`qp-row-title ${isDone(c) ? "is-done" : ""}`}>{t.title}</span><span className="qp-row-sub">by {timeWords(t.due)}{t.link ? ` · ${acctLinkName(t.link)}` : ""}</span></span></div>; })}</QpCard> : <QpEmpty>Nothing due today.</QpEmpty>}</QpSection>
    {userId !== me && <QpSection title="Hold them to it">
      <div className="qp-chips">{(["food", "workout", "water", "habit", "sleep", "weight"] as const).map((l) => <button key={l} type="button" className="qp-chip" onClick={() => onAsk(l)}>{trackOf(l)!.title}</button>)}<button type="button" className="qp-chip" onClick={onGoal}><Target size={12} /> A weekly goal</button></div>
    </QpSection>}
  </QpSheet>;
}

// ---------------- activity ----------------
const ACT_LOOK: Record<ActivityKind, { icon: ReactNode; tone: string; chip?: [string, "warn" | "bad"] }> = {
  asked: { icon: <MessageSquarePlus size={12} />, tone: "var(--q-accent)" },
  did: { icon: <Check size={12} strokeWidth={3} />, tone: "var(--q-ok)" },
  late: { icon: <Check size={12} strokeWidth={3} />, tone: "var(--q-warn)", chip: ["Late", "warn"] },
  approved: { icon: <Star size={11} />, tone: "var(--q-warn)" },
  redo: { icon: <RotateCcw size={11} />, tone: "var(--q-bad)" },
  missed: { icon: <CircleAlert size={12} />, tone: "var(--q-bad)", chip: ["Missed", "bad"] },
  nudged: { icon: <AlarmClock size={11} />, tone: "var(--q-faint)" },
};
/** Everything that happened, by day: asks, check-ins (with their photos), approvals, redos, misses, reminders. */
function Activity({ items, me, today, members, nameOf, colorFor, api, onOpen }: { items: ActivityItem[]; me: number; today: string; members: number[]; nameOf: (id: number) => string; colorFor: (id: number) => string; api: Api; onOpen: (x: ActivityItem) => void }) {
  const [who, setWho] = useState<number | null>(null);
  const [quiet, setQuiet] = useState(true);
  const list = items.filter((x) => (who == null || x.who === who || x.by === who) && (!quiet || x.kind !== "nudged")).slice(0, 120);
  const days: [string, ActivityItem[]][] = [];
  for (const x of list) { const d = localNow(Date.parse(x.at), TZ).day; const last = days[days.length - 1]; if (last && last[0] === d) last[1].push(x); else days.push([d, [x]]); }
  return <div data-testid="acct-activity">
    <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}><QpChips scroll value={who ?? -1} options={[[-1, "Everyone"], ...(members.length > 1 ? members.map((id) => [id, id === me ? "You" : nameOf(id)] as [number, string]) : [])]} onChange={(v) => setWho(v === -1 ? null : v)} label="Whose" /></div>
      <button type="button" className="qp-chip" aria-pressed={!quiet} onClick={() => setQuiet(!quiet)}><AlarmClock size={12} /> Reminders</button>
    </div>
    {!list.length ? <QpEmpty>{items.length ? "Nothing here with these filters." : "When someone asks for something, checks it off, approves it or misses it, it shows here."}</QpEmpty>
      : days.map(([day, xs]) => <QpSection key={day} title={activityDayLabel(day, today)}>
        <div className="qp-list">{xs.map((x) => { const look = ACT_LOOK[x.kind]; const c = x.checkin; const waiting = (x.kind === "did" || x.kind === "late") && c?.status === "done" && c.by !== me;
          const actor = x.kind === "asked" || x.kind === "approved" || x.kind === "redo" ? x.by : x.who;
          return <button key={x.id} type="button" className="qp-row" onClick={() => onOpen(x)} data-testid="acct-activity-row" style={{ alignItems: "flex-start" }}>
            <span style={{ position: "relative", flex: "none" }}><QpAvatar name={nameOf(actor)} color={colorFor(actor)} size={28} />
              <span style={{ position: "absolute", right: -4, bottom: -4, display: "grid", placeItems: "center", width: 16, height: 16, borderRadius: "50%", background: "var(--q-bg)", color: look.tone, boxShadow: "0 0 0 1px var(--q-line)" }}>{look.icon}</span></span>
            <span className="qp-row-main">
              <span className="qp-row-title" style={x.kind === "nudged" ? { color: "var(--q-muted)" } : undefined}>{activityWords(x, nameOf)}{x.gone ? <span className="qp-faint"> (removed)</span> : null}</span>
              <span className="qp-tags">
                <span className="qp-faint" style={{ fontSize: 12 }}>{new Date(x.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                {look.chip && <QpTag tone={look.chip[1]}>{look.chip[0]}</QpTag>}
                {waiting && <QpTag tone="warn">Needs your OK</QpTag>}
                {(x.kind === "did" || x.kind === "late") && c?.score && <QpTag>{c.score.right}/{c.score.total} right</QpTag>}
                {(x.kind === "redo" || x.kind === "approved") && c?.feedback && <span className="qp-row-sub" style={{ margin: 0, fontStyle: "italic" }}>“{c.feedback}”</span>}
                {(x.kind === "did" || x.kind === "late") && c?.note && <span className="qp-row-sub" style={{ margin: 0 }}>“{c.note}”</span>}
              </span>
              {(x.kind === "did" || x.kind === "late") && c && c.proof.length > 0 && <ProofStrip proofs={c.proof} api={api} />}
            </span>
          </button>; })}</div>
      </QpSection>)}
  </div>;
}

function useProofUrls(api: Api, proofs: Proof[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = proofs.map((p) => p.path).join("|");
  useEffect(() => { if (!proofs.length) return; api<{ urls: Record<string, string> }>("/proof-urls", { method: "POST", body: { paths: proofs.map((p) => p.path) } }).then((b) => setUrls(b.urls)).catch(() => {}); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return urls;
}
const tile: React.CSSProperties = { position: "relative", overflow: "hidden", borderRadius: 8, background: "var(--q-raised)", aspectRatio: "1 / 1" };
function ProofView({ proofs, api }: { proofs: Proof[]; api: Api }) {
  const urls = useProofUrls(api, proofs);
  if (!proofs.length) return null;
  return <div className="qp-grid is-2">{proofs.map((p) => <div key={p.path} style={tile}>{!urls[p.path] ? <div style={{ display: "grid", placeItems: "center", height: "100%" }}><Loader2 className="qp-spin qp-faint" /></div> : p.type === "video" ? <video src={urls[p.path]} controls playsInline style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }} /> : <a href={urls[p.path]} target="_blank" rel="noreferrer"><img src={urls[p.path]} alt="Proof" style={{ width: "100%", height: "100%", objectFit: "cover" }} /></a>}</div>)}</div>;
}
function ProofStrip({ proofs, api }: { proofs: Proof[]; api: Api }) {
  const urls = useProofUrls(api, proofs);
  return <span style={{ display: "flex", gap: 6, marginTop: 8 }}>{proofs.slice(0, 4).map((p) => <span key={p.path} style={{ ...tile, width: 52, height: 52, display: "block" }}>
    {urls[p.path] ? (p.type === "video" ? <><video src={urls[p.path]} muted playsInline preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover" }} /><Video size={13} style={{ position: "absolute", right: 4, bottom: 4, color: "#fff" }} /></> : <img src={urls[p.path]} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} />) : null}
  </span>)}{proofs.length > 4 && <span className="qp-faint" style={{ fontSize: 12, alignSelf: "center" }}>+{proofs.length - 4}</span>}</span>;
}

// ---------------- sheets ----------------
type NotifyPerson = { userId: number; name: string; apple: number; web: number; known: boolean; off: NotifyKind[] };
const deviceWords = (p: { apple: number; web: number }) => [p.apple ? `${p.apple} iPhone${p.apple > 1 ? "s" : ""}` : "", p.web ? `${p.web} browser${p.web > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ");
/** Notifications for this space: turn them on for this device, see who will actually get alerts,
 *  send everyone a real test, and pick which alerts you want. */
function NotifySheet({ space, me, prefs, api, say, onClose, onSaved }: { space: Space; me: number; prefs: NotifyPrefs; api: Api; say: (m: string) => void; onClose: () => void; onSaved: () => void }) {
  const [people, setPeople] = useState<NotifyPerson[] | null>(null);
  const [mine, setMine] = useState<NotifyPrefs>(prefs);
  const [testing, setTesting] = useState(false);
  const [results, setResults] = useState<{ userId: number; name: string; delivered: number }[] | null>(null);
  const loadPeople = useCallback(() => api<{ people: NotifyPerson[] }>(`/spaces/${space.id}/notify-status`).then((b) => setPeople(b.people)).catch(() => setPeople([])), [api, space.id]);
  useEffect(() => { void loadPeople(); const t = setInterval(() => { if (document.visibilityState === "visible") void loadPeople(); }, 20000); return () => clearInterval(t); }, [loadPeople]);
  // The row for "You" updates the moment this iPhone connects (NativeRemindersPanel says when).
  useEffect(() => { const f = () => void loadPeople(); window.addEventListener("arise:push-linked", f); return () => window.removeEventListener("arise:push-linked", f); }, [loadPeople]);
  const [connecting, setConnecting] = useState(false);
  const connectMe = async () => {
    setConnecting(true);
    try { const ok = await ensureApplePush(); await loadPeople(); say(ok ? "This iPhone is connected. Alerts will reach you here." : applePushProblem() || "This iPhone couldn't connect. Check your connection and try again."); }
    finally { setConnecting(false); }
  };
  const canConnect = isNativeApp() && applePushAvailable();
  const toggle = async (kind: NotifyKind) => {
    const next = { ...mine, [kind]: !mine[kind] }; setMine(next);
    try { await api(`/spaces/${space.id}/notify`, { method: "PUT", body: { notify: next } }); onSaved(); }
    catch (e: any) { setMine(mine); say(e.message); }
  };
  const test = async () => {
    setTesting(true); setResults(null);
    try { const b = await api<{ results: { userId: number; name: string; delivered: number }[] }>(`/spaces/${space.id}/test`, { method: "POST", body: {} }); setResults(b.results); void loadPeople(); }
    catch (e: any) { say(e.message); }
    finally { setTesting(false); }
  };
  const label = (id: number, name: string) => (id === me ? "You" : name || "Partner");
  return <QpSheet title="Notifications" onClose={onClose} wide testId="acct-notify-sheet">
    <QpSection title="This device"><TodoNotifications /></QpSection>
    <QpSection title={`Who gets alerts in ${space.name}`}>
      {!people ? <div style={{ display: "grid", placeItems: "center", padding: 16 }}><Loader2 className="qp-spin qp-faint" /></div>
        : <QpCard tight>{people.map((p) => { const on = p.apple + p.web > 0, r = results?.find((x) => x.userId === p.userId);
          return <div key={p.userId} className="qp-row" data-testid="acct-notify-person">
            <QpAvatar name={p.name} color={colorOf(space, p.userId)} size={30} />
            <span className="qp-row-main">
              <span className="qp-row-title qp-strong">{label(p.userId, p.name)}</span>
              <span className={`qp-row-sub ${on ? "qp-ok" : "qp-bad"}`}>{on ? `On · ${deviceWords(p)}` : p.userId === me ? (canConnect ? "This iPhone isn't connected for alerts yet." : "Not on yet: turn it on for this device above.") : "Not set up. They won't get alerts until they open Accountability › 🔔 on their phone and turn them on."}</span>
              {p.off.length > 0 && <span className="qp-row-sub">Turned off: {p.off.map((k) => NOTIFY_KINDS.find((x) => x.kind === k)?.label.toLowerCase()).join(", ")}</span>}
            </span>
            {!on && p.userId === me && canConnect && <QpButton kind="main" onClick={() => void connectMe()} disabled={connecting} testId="acct-connect-me">{connecting ? <Loader2 size={14} className="qp-spin" /> : <Bell size={14} />}Connect</QpButton>}
            {r && (on || !(p.userId === me && canConnect)) && <span data-testid="acct-test-result"><QpTag tone={r.delivered ? "ok" : "bad"}>{r.delivered ? `Sent ✓ ${r.delivered}` : "No device"}</QpTag></span>}
          </div>; })}</QpCard>}
      <div style={{ marginTop: 10 }}><button type="button" className="qp-btn is-main is-big is-wide" onClick={() => void test()} disabled={testing} data-testid="acct-test">{testing ? <Loader2 size={16} className="qp-spin" /> : <Bell size={16} />}Send a test to everyone</button></div>
      {results && <p className="qp-muted" style={{ textAlign: "center", fontSize: 12.5 }}>{results.every((r) => r.delivered) ? "Sent to every phone. Check that it showed up on each one." : "Anyone marked “No device” needs to turn notifications on first (they can also see it in their notification bell in the app)."}</p>}
    </QpSection>
    <QpSection title="Alerts I want">
      <QpCard>{NOTIFY_KINDS.map(({ kind, label: l, detail }) => <div key={kind} className="qp-setting">
        <span style={{ flex: 1, minWidth: 0 }}><span className="qp-strong" style={{ display: "block", fontSize: 14 }}>{l}</span><span className="qp-muted" style={{ fontSize: 12.5 }}>{detail}</span></span>
        <QpSwitch on={mine[kind]} onChange={() => void toggle(kind)} label={l} testId={`acct-pref-${kind}`} />
      </div>)}</QpCard>
      <p className="qp-faint" style={{ fontSize: 12 }}>These are just for you, in this space. Your partner picks their own. Goal alerts use the same switches: behind on a goal is “They missed a deadline”, reached is “They finished something”.</p>
    </QpSection>
  </QpSheet>;
}

function StartSheet({ onClose, onDone }: { onClose: () => void; onDone: (name: string, myName: string) => Promise<void> }) {
  const [name, setName] = useState("Our family"); const [me, setMe] = useState(""); const [busy, setBusy] = useState(false);
  return <QpSheet title="Start a space" onClose={onClose}><div className="qp-form">
    <QpField label="Space name"><input className="qp-field" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></QpField>
    <QpField label="Your name (what they'll see)"><input className="qp-field" value={me} onChange={(e) => setMe(e.target.value)} placeholder="Dad, Mom, Jay…" maxLength={40} /></QpField>
    <QpButton kind="main" big wide disabled={busy} onClick={async () => { setBusy(true); await onDone(name, me); setBusy(false); }} testId="acct-start-go">{busy ? <Loader2 className="qp-spin" size={16} /> : <Plus size={16} />}Start it</QpButton>
  </div></QpSheet>;
}
function JoinSheet({ code: start, onClose, onDone }: { code?: string; onClose: () => void; onDone: (code: string, myName: string) => Promise<void> }) {
  const [code, setCode] = useState(start || ""); const [me, setMe] = useState(""); const [busy, setBusy] = useState(false);
  return <QpSheet title="Join a space" onClose={onClose}><div className="qp-form">
    <QpField label="Invite code"><input className="qp-field" style={{ textAlign: "center", fontFamily: "ui-monospace, monospace", fontSize: 24, fontWeight: 600, letterSpacing: ".3em", textTransform: "uppercase" }} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" maxLength={8} autoCapitalize="characters" data-testid="acct-code" /></QpField>
    <QpField label="Your name (what they'll see)"><input className="qp-field" value={me} onChange={(e) => setMe(e.target.value)} placeholder="Mom, Dad, Sam…" maxLength={40} /></QpField>
    <QpButton kind="main" big wide disabled={busy || code.replace(/\W/g, "").length < 6} onClick={async () => { setBusy(true); await onDone(code, me); setBusy(false); }} testId="acct-join-go">{busy ? <Loader2 className="qp-spin" size={16} /> : <Share2 size={16} />}Join</QpButton>
  </div></QpSheet>;
}

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
function TaskEditor({ space, me, task, startLink, api, say, onClose, onSave }: { space: Space; me: number; task: AcctTask | null; startLink?: AcctLink; api: Api; say: (m: string) => void; onClose: () => void; onSave: (t: any) => Promise<void> }) {
  const other = space.members.find((m) => m.userId !== me)?.userId ?? me;
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? "task");
  const [title, setTitle] = useState(task?.title ?? (startLink ? ACCT_LINKS.find((l) => l.id === startLink)?.title ?? "" : ""));
  const [notes, setNotes] = useState(task?.notes ?? "");
  const [assignee, setAssignee] = useState(task?.assignee ?? other);
  const [repeat, setRepeat] = useState<Repeat>(task?.repeat ?? { every: "daily", days: [], date: localNow(Date.now(), TZ).day });
  const [due, setDue] = useState(task?.due ?? (startLink === "sleep" || startLink === "weight" ? "10:00" : "20:00"));
  const [nag, setNag] = useState(task?.nag ?? 60);
  const [proof, setProof] = useState<ProofKind>(task?.proof ?? "photo");
  /** Linked to a tracker or Potty Training: logging there checks it off, and the one who asked hears about it. */
  const [link, setLink] = useState<AcctLink>(task?.link ?? startLink ?? "");
  const [linkGoal, setLinkGoal] = useState<number>(task?.linkGoal ?? trackOf(startLink)?.goal?.def ?? 0);
  const [linkRef, setLinkRef] = useState(task?.linkRef ?? "");
  const [review, setReview] = useState(task?.review ?? !startLink);
  const [ws, setWs] = useState<Worksheet | null>(task?.worksheet ?? null);
  const [quiz, setQuiz] = useState<Quiz | null>(task?.quiz ?? null);
  const [topic, setTopic] = useState(""); const [age, setAge] = useState(""); const [count, setCount] = useState(8);
  const [making, setMaking] = useState(false); const [busy, setBusy] = useState(false);
  const make = async () => {
    if (!topic.trim()) { say("What should it be about?"); return; }
    setMaking(true);
    const ask = { topic, age, count, extra: "" };
    try {
      if (kind === "worksheet") { const b = await api<{ worksheet: Worksheet }>("/ai/worksheet", { method: "POST", body: ask }); setWs(b.worksheet); }
      else { const b = await api<{ quiz: Quiz }>("/ai/quiz", { method: "POST", body: ask }); setQuiz(b.quiz); }
    } catch {
      // The AI isn't available (set up, busy, or none left on this plan): the built-in maker does it.
      if (kind === "worksheet") setWs(builtinWorksheet(ask)); else setQuiz(builtinQuiz(ask));
      say("Made with the built-in maker. Edit anything you like.");
    }
    if (!title.trim()) setTitle(`${kind === "quiz" ? "Quiz" : "Worksheet"}: ${topic.trim()}`.slice(0, 120));
    setMaking(false);
  };
  const track = trackOf(link);
  const canSave = title.trim() && (kind === "task" || (kind === "worksheet" ? ws?.items.length : quiz?.questions.length)) && (link !== "habit" || linkRef.trim());
  const pickLink = (v: string) => { const l = (v === "none" ? "" : v) as AcctLink; setLink(l); const t = ACCT_LINKS.find((x) => x.id === l); if (t && (!title.trim() || ACCT_LINKS.some((x) => x.title === title))) setTitle(t.title); setLinkGoal(trackOf(l)?.goal?.def ?? 0); if (l) setReview(false); };
  return <QpSheet title={task ? "Change it" : "Ask for something"} onClose={onClose} wide testId="acct-editor"><div className="qp-form">
    {!task && <div className="qp-grid is-3">{([["task", "To-do", ListChecks], ["worksheet", "AI worksheet", ClipboardList], ["quiz", "Kid quiz", Sparkles]] as const).map(([k, l, I]) => <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className="qp-card" style={{ textAlign: "center", boxShadow: kind === k ? "inset 0 0 0 1.5px var(--q-strong)" : undefined }} data-testid={`acct-kind-${k}`}><I size={18} /><span style={{ display: "block", marginTop: 6, fontSize: 13, fontWeight: 500 }}>{l}</span></button>)}</div>}
    {kind !== "task" && <QpCard raised><div className="qp-form">
      <p className="qp-strong" style={{ margin: 0, display: "flex", alignItems: "center", gap: 6 }}><Sparkles size={15} />{kind === "quiz" ? "AI makes a quick quiz your child takes on the phone" : "AI makes a worksheet they can fill in, edit or print"}</p>
      <input className="qp-field" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={kind === "quiz" ? "Letter sounds, counting to 10, colors…" : "ABCs, adding to 10, the solar system…"} data-testid="acct-topic" />
      <div className="qp-grid is-2"><input className="qp-field" value={age} onChange={(e) => setAge(e.target.value)} placeholder="Age or grade (4, K, 2nd…)" /><select className="qp-field" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[5, 8, 10, 12, 15].map((n) => <option key={n} value={n}>{n} {kind === "quiz" ? "questions" : "items"}</option>)}</select></div>
      <QpButton kind="main" wide onClick={() => void make()} disabled={making} testId="acct-make">{making ? <Loader2 className="qp-spin" size={16} /> : <Sparkles size={16} />}{(kind === "worksheet" ? ws : quiz) ? "Make a new one" : "Create with AI"}</QpButton>
    </div></QpCard>}
    {kind === "worksheet" && ws && <WorksheetEditor ws={ws} onChange={setWs} />}
    {kind === "quiz" && quiz && <QuizEditor quiz={quiz} onChange={setQuiz} />}
    <QpField label="What"><input className="qp-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Teach Ava her ABCs" maxLength={120} data-testid="acct-title" /></QpField>
    <QpField label="For"><div className="qp-chips">{space.members.map((m) => <button key={m.userId} type="button" className="qp-chip" aria-pressed={assignee === m.userId} onClick={() => setAssignee(m.userId)} style={{ display: "inline-flex", alignItems: "center", gap: 6, paddingLeft: 4 }}><QpAvatar name={m.name} color={colorOf(space, m.userId)} size={22} />{m.userId === me ? "Me" : m.name}</button>)}</div>{space.members.length < 2 && <span className="qp-faint" style={{ fontSize: 12 }}>Invite your partner to ask them for things.</span>}</QpField>
    {kind === "task" && <QpField label="Link to a tracker (ticks itself off)"><div className="qp-chips">{[["none", "No link"], ...ACCT_LINKS.map((l) => [l.id, l.name])].map(([v, l]) => <button key={v} type="button" className="qp-chip" aria-pressed={(link || "none") === v} onClick={() => pickLink(v)} data-testid={`acct-link-${v}`}>{l}</button>)}</div>
      {link && <span className="qp-faint" style={{ fontSize: 12 }}>{ACCT_LINKS.find((l) => l.id === link)?.does}. No photo needed.</span>}</QpField>}
    {kind === "task" && track?.goal && <QpField label={`${track.goal.label} (${track.goal.unit})`}><input className="qp-field" type="number" inputMode="decimal" min={track.goal.min} max={track.goal.max} step={track.goal.step} value={linkGoal} onChange={(e) => setLinkGoal(Number(e.target.value))} data-testid="acct-link-goal" /></QpField>}
    {kind === "task" && link === "habit" && <QpField label="Which habit (as it's named in Habits)"><input className="qp-field" value={linkRef} onChange={(e) => setLinkRef(e.target.value)} placeholder="Read 20 minutes" maxLength={60} data-testid="acct-link-ref" /></QpField>}
    <QpField label="When"><QpChips value={repeat.every} options={[["once", "Once"], ["daily", "Every day"], ["weekdays", "Weekdays"], ["weekly", "Pick days"]]} onChange={(every) => setRepeat((r) => ({ ...r, every, days: every === "weekly" && !r.days.length ? [1, 3, 5] : r.days }))} />
      {repeat.every === "weekly" && <div style={{ display: "flex", gap: 6, marginTop: 8 }}>{DAYS.map((d, i) => <button key={i} type="button" className="qp-chip" aria-pressed={repeat.days.includes(i)} style={{ width: 36, padding: 0 }} onClick={() => setRepeat((r) => ({ ...r, days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort() }))}>{d}</button>)}</div>}
      {repeat.every === "once" && <input type="date" className="qp-field" style={{ marginTop: 8 }} value={repeat.date} onChange={(e) => setRepeat((r) => ({ ...r, date: e.target.value }))} />}</QpField>
    <div className="qp-grid is-2"><QpField label="Done by"><input type="time" className="qp-field" value={due} onChange={(e) => setDue(e.target.value || "17:00")} /></QpField>
      <QpField label="Remind"><select className="qp-field" value={nag} onChange={(e) => setNag(Number(e.target.value))}>{NAG_CHOICES.map((n) => <option key={n} value={n}>{nagWords(n)}</option>)}</select></QpField></div>
    {kind === "task" && !link && <QpField label="Proof when it's done"><QpChips value={proof} options={[["none", "Just a check"], ["photo", "Photo"], ["video", "Video"], ["either", "Photo or video"]]} onChange={setProof} /></QpField>}
    <div className="qp-setting"><span style={{ flex: 1 }}><span className="qp-strong" style={{ display: "block", fontSize: 14 }}>I'll approve it</span><span className="qp-muted" style={{ fontSize: 12.5 }}>Look at it and OK it, or ask for a redo</span></span><QpSwitch on={review} onChange={setReview} label="I'll approve it" /></div>
    <QpField label="Notes (optional)"><textarea className="qp-field" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Use the flash cards on the fridge" maxLength={1000} /></QpField>
    <p className="qp-faint" style={{ fontSize: 12, margin: 0 }}>Reminders go out from {timeWords(due)} until it's checked off, between 7am and 9:30pm.</p>
    <QpButton kind="main" big wide disabled={!canSave || busy} onClick={async () => { setBusy(true); await onSave({ title, notes, kind, assignee, repeat, due, nag, proof: kind === "task" && !link ? proof : "none", link: kind === "task" ? link : "", linkGoal, linkRef, review, worksheet: kind === "worksheet" ? ws : null, quiz: kind === "quiz" ? quiz : null }); setBusy(false); }} testId="acct-save">{busy ? <Loader2 className="qp-spin" size={16} /> : <Check size={16} strokeWidth={3} />}{task ? "Save" : assignee === me ? "Add it" : "Send it"}</QpButton>
  </div></QpSheet>;
}

function WorksheetEditor({ ws, onChange, answers, onAnswer }: { ws: Worksheet; onChange?: (w: Worksheet) => void; answers?: Record<string, string>; onAnswer?: (id: string, v: string) => void }) {
  const edit = (id: string, patch: Partial<WsItem>) => onChange?.({ ...ws, items: ws.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  return <QpCard testId="acct-worksheet"><div className="qp-form">
    {onChange ? <input className="qp-field" style={{ fontSize: 17, fontWeight: 600 }} value={ws.title} onChange={(e) => onChange({ ...ws, title: e.target.value })} /> : <h3 className="qp-strong" style={{ margin: 0, fontSize: 17 }}>{ws.title}</h3>}
    {onChange ? <input className="qp-field" value={ws.instructions} onChange={(e) => onChange({ ...ws, instructions: e.target.value })} placeholder="Instructions" /> : ws.instructions && <p className="qp-muted" style={{ margin: 0 }}>{ws.instructions}</p>}
    <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>{ws.items.map((it, i) => <li key={it.id} className="qp-card is-raised" style={{ padding: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}><span className="qp-faint" style={{ minWidth: 18, paddingTop: 2 }}>{i + 1}.</span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {onChange ? <textarea className="qp-field" style={{ minHeight: 44 }} value={it.prompt} onChange={(e) => edit(it.id, { prompt: e.target.value })} /> : <p style={it.kind === "trace" ? { margin: 0, fontFamily: "Georgia, serif", fontSize: 32, letterSpacing: ".3em", color: "transparent", WebkitTextStroke: "1px var(--q-muted)" } : { margin: 0, fontWeight: 500 }}>{it.kind === "trace" ? it.prompt.replace(/^Trace:\s*/i, "") : it.prompt}</p>}
          {it.kind === "choice" && <div className="qp-chips">{it.choices.map((c, k) => onChange ? <input key={k} className="qp-field" style={{ width: 110 }} value={c} onChange={(e) => edit(it.id, { choices: it.choices.map((x, j) => (j === k ? e.target.value : x)) })} /> : <button key={k} type="button" className="qp-chip" aria-pressed={answers?.[it.id] === c} onClick={() => onAnswer?.(it.id, c)}>{c}</button>)}</div>}
          {onAnswer && it.kind !== "choice" && (it.kind === "draw" || it.kind === "trace" ? <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}><input type="checkbox" checked={answers?.[it.id] === "done"} onChange={(e) => onAnswer(it.id, e.target.checked ? "done" : "")} style={{ width: 18, height: 18 }} />{it.kind === "draw" ? "Drew it (on paper)" : "Traced it"}</label> : <input className="qp-field" value={answers?.[it.id] || ""} onChange={(e) => onAnswer(it.id, e.target.value)} placeholder="Answer" />)}
          {onChange && it.answer && <span className="qp-faint" style={{ fontSize: 12 }}>Answer: {it.answer}</span>}
        </div>
        {onChange && <QpIconButton onClick={() => onChange({ ...ws, items: ws.items.filter((x) => x.id !== it.id) })} label="Remove"><Trash2 size={15} /></QpIconButton>}
      </div></li>)}</ol>
    {onChange && <QpButton wide onClick={() => onChange({ ...ws, items: [...ws.items, { id: newId(), kind: "short", prompt: "New question", choices: [], answer: "" }] })}><Plus size={15} />Add an item</QpButton>}
  </div></QpCard>;
}
function QuizEditor({ quiz, onChange }: { quiz: Quiz; onChange: (q: Quiz) => void }) {
  return <QpCard testId="acct-quiz-edit"><div className="qp-form">
    <input className="qp-field" style={{ fontSize: 17, fontWeight: 600 }} value={quiz.title} onChange={(e) => onChange({ ...quiz, title: e.target.value })} />
    {quiz.questions.map((q, i) => <div key={q.id} className="qp-card is-raised" style={{ padding: 12 }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ fontSize: 22 }}>{q.emoji || "❓"}</span><input className="qp-field" value={q.prompt} onChange={(e) => onChange({ ...quiz, questions: quiz.questions.map((x) => (x.id === q.id ? { ...x, prompt: e.target.value } : x)) })} /><QpIconButton onClick={() => onChange({ ...quiz, questions: quiz.questions.filter((x) => x.id !== q.id) })} label={`Remove question ${i + 1}`}><Trash2 size={15} /></QpIconButton></div>
      <div className="qp-grid is-2" style={{ marginTop: 8 }}>{q.choices.map((c, k) => <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, borderRadius: 8, padding: "2px 6px", background: "var(--q-card)", boxShadow: q.answer === k ? "inset 0 0 0 1.5px var(--q-ok)" : "inset 0 0 0 1px var(--q-line)" }}><QpCheck round on={q.answer === k} onClick={() => onChange({ ...quiz, questions: quiz.questions.map((x) => (x.id === q.id ? { ...x, answer: k } : x)) })} label="Make this the right answer" /><input style={{ minHeight: 38, width: "100%", minWidth: 0, background: "transparent", border: 0, outline: "none", fontSize: 14 }} value={c} onChange={(e) => onChange({ ...quiz, questions: quiz.questions.map((x) => (x.id === q.id ? { ...x, choices: x.choices.map((y, j) => (j === k ? e.target.value : y)) } : x)) })} /></div>)}</div></div>)}
    <span className="qp-faint" style={{ fontSize: 12 }}>Tap the circle to set the right answer.</span>
  </div></QpCard>;
}

async function shrinkPhoto(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/") || f.size < 600_000) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((b) => r(b || f), "image/jpeg", 0.85));
  } catch { return f; }
}

/** Photos and videos of finished work: shrunk, uploaded to the space's private store, and previewed. */
function useProofUpload(api: Api, spaceId: string, say: (m: string) => void) {
  const [proof, setProof] = useState<(Proof & { preview: string })[]>([]);
  const [up, setUp] = useState("");
  const add = async (files: FileList | null) => {
    for (const f0 of Array.from(files || []).slice(0, 6 - proof.length)) {
      try {
        const isVideo = f0.type.startsWith("video/");
        const body = isVideo ? f0 : await shrinkPhoto(f0);
        const type = (isVideo ? f0.type || "video/mp4" : body.type || "image/jpeg").split(";")[0];
        setUp(isVideo ? "Uploading video…" : "Uploading photo…");
        const u = await api<{ url: string; path: string; kind: "photo" | "video" }>("/upload-url", { method: "POST", body: { spaceId, type, size: body.size } });
        const r = await fetch(u.url, { method: "PUT", headers: { "Content-Type": type, "x-upsert": "false" }, body });
        if (!r.ok) throw new Error("The upload didn't go through. Try again.");
        setProof((p) => [...p, { path: u.path, type: u.kind, preview: URL.createObjectURL(body) }]);
      } catch (e: any) { say(e.message || "That didn't upload."); }
    }
    setUp("");
  };
  return { proof, setProof, up, add };
}

function ProofPicker({ proof, setProof, up, add, kind }: ReturnType<typeof useProofUpload> & { kind: ProofKind }) {
  const input = useRef<HTMLInputElement>(null);
  const accept = kind === "video" ? "video/*" : kind === "photo" ? "image/*" : "image/*,video/*";
  return <>
    <div className="qp-grid is-3">
      {proof.map((p) => <div key={p.path} style={tile}>{p.type === "video" ? <video src={p.preview} muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <img src={p.preview} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}<button type="button" onClick={() => setProof((x) => x.filter((y) => y.path !== p.path))} aria-label="Remove" style={{ position: "absolute", top: 4, right: 4, display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: "50%", background: "rgba(0,0,0,.6)", color: "#fff" }}><X size={13} /></button></div>)}
      {proof.length < 6 && <button type="button" onClick={() => input.current?.click()} disabled={!!up} style={{ ...tile, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, boxShadow: "inset 0 0 0 1.5px var(--q-line)", fontSize: 13, fontWeight: 500 }} data-testid="acct-add-proof">{up ? <Loader2 className="qp-spin" /> : kind === "video" ? <Video size={18} /> : <Camera size={18} />}{up ? "…" : "Add"}</button>}
    </div>
    {up && <p className="qp-muted" style={{ fontSize: 12.5, margin: 0 }}>{up}</p>}
    <input ref={input} type="file" accept={accept} multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
  </>;
}

/** "I already did something": what it was, a photo or video, and a note, sent to the others in the space to approve. */
function DoneSheet({ spaceId, today, api, say, others, onClose, onSend }: { spaceId: string; today: string; api: Api; say: (m: string) => void; others: string[]; onClose: () => void; onSend: (b: { title: string; note: string; proof: Proof[]; day: string }) => Promise<void> }) {
  const [title, setTitle] = useState(""); const [note, setNote] = useState(""); const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const files = useProofUpload(api, spaceId, say);
  const ready = title.trim() && files.proof.length && !files.up;
  const to = others.length === 1 ? others[0] : others.length ? "everyone" : "";
  return <QpSheet title="I already did something" onClose={onClose} wide testId="acct-done"><div className="qp-form">
    <p className="qp-muted" style={{ margin: 0 }}>Nobody had to ask. Add a photo or video and {to ? `${to} can look and approve it` : "it's saved to your activity"}.</p>
    <QpField label="What did you do?"><input className="qp-field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Did the dishes, folded laundry, cleaned the car…" maxLength={120} autoFocus /></QpField>
    <QpField label="Photo or video"><ProofPicker {...files} kind="either" /></QpField>
    <QpField label="When"><QpChips value={day} options={[[today, "Today"], [addDays(today, -1), "Yesterday"]]} onChange={setDay} /></QpField>
    <textarea className="qp-field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note (optional)" />
    <QpButton kind="main" big wide disabled={busy || !ready} onClick={async () => { setBusy(true); await onSend({ title: title.trim(), note, day, proof: files.proof.map(({ path, type }) => ({ path, type })) }); setBusy(false); }} testId="acct-done-send">
      {busy ? <Loader2 className="qp-spin" size={16} /> : <Check size={17} strokeWidth={3} />}{!title.trim() ? "Say what you did" : !files.proof.length ? "Add a photo or video first" : to ? `Send to ${to}` : "Save it"}</QpButton>
  </div></QpSheet>;
}

function DoSheet({ task, spaceId, today, api, say, asker, progress, onClose, onKid, onDone }: { task: AcctTask; spaceId: string; today: string; api: Api; say: (m: string) => void; asker: string; progress: string; onClose: () => void; onKid: () => void; onDone: (b: { note: string; proof: Proof[]; answers: Record<string, string> }) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [ws, setWs] = useState<Worksheet | null>(task.worksheet);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const files = useProofUpload(api, spaceId, say);
  const { proof, up } = files;
  const needs = task.kind === "task" && task.proof !== "none" && !proof.length;
  return <QpSheet title={task.title} onClose={onClose} wide testId="acct-do"><div className="qp-form">
    <p className="qp-muted" style={{ margin: 0 }}>{asker === "You" ? "Your own to-do" : `${asker} asked`} · {repeatWords(task.repeat)} · by {timeWords(task.due)}</p>
    {task.link && <p className="qp-note">{progress ? `${progress}. ` : ""}This ticks itself off from {acctLinkName(task.link)}; you can also check it off here.</p>}
    {task.notes && <p className="qp-note">{task.notes}</p>}
    {task.kind === "quiz" && <QpButton kind="main" big wide onClick={onKid}><Sparkles size={16} />Hand the phone to your child</QpButton>}
    {task.kind === "worksheet" && ws && <>
      <div style={{ display: "flex", gap: 8 }}><QpButton onClick={() => setEditing((x) => !x)}><Pencil size={14} />{editing ? "Done editing" : "Edit worksheet"}</QpButton><QpButton onClick={() => printWorksheet(ws)}><Printer size={14} />Print</QpButton></div>
      {editing ? <WorksheetEditor ws={ws} onChange={setWs} /> : <WorksheetEditor ws={ws} answers={answers} onAnswer={(id, v) => setAnswers((a) => ({ ...a, [id]: v }))} />}
    </>}
    {task.kind !== "quiz" && <QpField label={task.kind === "worksheet" ? "Photo of the paper (optional)" : task.proof === "none" ? "Photo or video (optional)" : task.proof === "video" ? "Add a video" : task.proof === "photo" ? "Add a photo" : "Add a photo or video"}><ProofPicker {...files} kind={task.proof} /></QpField>}
    {task.kind !== "quiz" && <textarea className="qp-field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note (optional): how it went" />}
    {task.kind !== "quiz" && <QpButton kind="main" big wide disabled={busy || !!up || needs} onClick={async () => { setBusy(true); const extra = task.kind === "worksheet" && ws && JSON.stringify(ws) !== JSON.stringify(task.worksheet) ? { ...answers, edited: "yes" } : answers; await onDone({ note, proof: proof.map(({ path, type }) => ({ path, type })), answers: extra }); setBusy(false); }} testId="acct-submit">{busy ? <Loader2 className="qp-spin" size={16} /> : <Check size={17} strokeWidth={3} />}{needs ? (task.proof === "video" ? "Add a video first" : "Add a photo first") : asker === "You" ? "Check it off" : `Check off and send to ${asker}`}</QpButton>}
    <p className="qp-faint" style={{ textAlign: "center", fontSize: 12, margin: 0 }}>For {today}</p>
  </div></QpSheet>;
}

function printWorksheet(ws: Worksheet) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(ws.title)}</title><style>body{font-family:-apple-system,system-ui,sans-serif;padding:32px;color:#111}h1{margin:0 0 4px}p{color:#555}li{margin:22px 0;font-size:20px}.t{font-size:54px;letter-spacing:.3em;color:#ddd;-webkit-text-stroke:1.5px #888;font-family:Georgia,serif}.line{border-bottom:2px solid #bbb;height:34px;margin-top:8px}.box{border:2px dashed #bbb;height:180px;border-radius:12px;margin-top:8px}.c{display:inline-block;border:2px solid #999;border-radius:20px;padding:4px 16px;margin:6px 8px 0 0}</style><h1>${esc(ws.title)}</h1><p>Name: ________________ &nbsp; Date: __________</p><p>${esc(ws.instructions)}</p><ol>${ws.items.map((it) => `<li>${it.kind === "trace" ? `<div class="t">${esc(it.prompt.replace(/^Trace:\s*/i, ""))}</div>` : esc(it.prompt)}${it.kind === "choice" ? `<div>${it.choices.map((c) => `<span class="c">${esc(c)}</span>`).join("")}</div>` : it.kind === "draw" ? '<div class="box"></div>' : it.kind === "short" ? '<div class="line"></div>' : ""}</li>`).join("")}</ol><script>setTimeout(()=>print(),300)</script>`;
  const w = window.open("", "_blank");
  if (w) { w.document.write(html); w.document.close(); return; }
  const f = document.createElement("iframe"); f.style.cssText = "position:fixed;width:0;height:0;border:0"; document.body.appendChild(f);
  f.contentDocument!.write(html.replace("<script>setTimeout(()=>print(),300)</script>", "")); f.contentDocument!.close(); setTimeout(() => { f.contentWindow?.print(); setTimeout(() => f.remove(), 2000); }, 300);
}

function TaskSheet({ task, me, space, checkins, today, api, nameOf, progress, onClose, onEdit, onDo, onReview, onDelete }: { task: AcctTask; me: number; space: Space; checkins: Checkin[]; today: string; api: Api; nameOf: (id: number) => string; progress: string; onClose: () => void; onEdit: () => void; onDo: () => void; onReview: (c: Checkin) => void; onDelete: () => void }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const mine = checkins.filter((c) => c.taskId === task.id).slice(0, 10);
  const todayC = checkinFor(checkins, task.id, today);
  return <QpSheet title={task.title} onClose={onClose} wide testId="acct-task">
    <p className="qp-muted" style={{ margin: "0 0 12px" }}>{nameOf(task.assignee)} · {repeatWords(task.repeat)} · by {timeWords(task.due)}{task.nag ? ` · reminders ${nagWords(task.nag).toLowerCase()}` : ""}{task.link ? ` · linked to ${acctLinkName(task.link)}` : ""}</p>
    {progress && <p className="qp-note" style={{ marginBottom: 12 }}>Today: {progress}</p>}
    {task.notes && <p className="qp-note" style={{ marginBottom: 12 }}>{task.notes}</p>}
    <QpSection title="Last 2 weeks"><div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>{days.map((d) => { const due = dueOn(task, d), c = checkinFor(checkins, task.id, d), ok = isDone(c); return <div key={d} title={d} style={{ display: "grid", placeItems: "center", aspectRatio: "1 / 1", borderRadius: 8, fontSize: 12, fontWeight: 500, background: !due ? "var(--q-raised)" : ok ? "var(--q-ok)" : d === today ? "var(--q-warn-soft)" : d < today ? "var(--q-bad-soft)" : "var(--q-sunk)", color: !due ? "var(--q-faint)" : ok ? "#fff" : d < today ? "var(--q-bad)" : "var(--q-text)" }}>{ok ? <Check size={14} strokeWidth={3} /> : Number(d.slice(8))}</div>; })}</div></QpSection>
    {task.assignee === me && !isDone(todayC) && dueOn(task, today) && <div style={{ marginTop: 14 }}><QpButton kind="main" big wide onClick={onDo}><Check size={16} strokeWidth={3} />{task.kind === "quiz" ? "Start the quiz" : "Check it off"}</QpButton></div>}
    {mine.length > 0 && <QpSection title="Check-ins"><div className="qp-list">{mine.map((c) => <div key={c.id} style={{ padding: "10px 0", boxShadow: "inset 0 -1px 0 var(--q-line)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><p className="qp-strong" style={{ margin: 0, flex: 1, fontSize: 14 }}>{nameOf(c.by)} · {c.day}{c.score ? ` · ${c.score.right}/${c.score.total} right` : ""}</p><QpTag tone={c.status === "approved" ? "ok" : c.status === "redo" ? "bad" : "warn"}>{c.status === "approved" ? "Approved" : c.status === "redo" ? "Redo" : "Waiting"}</QpTag></div>
      {c.note && <p className="qp-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>{c.note}</p>}{c.feedback && <p className="qp-muted" style={{ margin: "4px 0 0", fontSize: 13, fontStyle: "italic" }}>“{c.feedback}”</p>}
      {c.proof.length > 0 && <div style={{ marginTop: 8 }}><ProofView proofs={c.proof} api={api} /></div>}
      {c.status === "done" && c.by !== me && <div style={{ marginTop: 8 }}><QpButton wide onClick={() => onReview(c)}>Approve or ask for a redo</QpButton></div>}
    </div>)}</div></QpSection>}
    {(task.createdBy === me || task.assignee === me) && <div style={{ display: "flex", gap: 8, marginTop: 16 }}><QpButton wide onClick={onEdit}><Pencil size={14} />Change</QpButton><QpButton kind="danger" onClick={onDelete}><Trash2 size={14} />Remove</QpButton></div>}
    <p className="qp-faint" style={{ textAlign: "center", fontSize: 12 }}>In {space.name}</p>
  </QpSheet>;
}

function ReviewSheet({ me, reviewerName, checkin, task, who, api, onClose, onReview }: { me: number; reviewerName: string; checkin: Checkin; task?: AcctTask; who: string; api: Api; onClose: () => void; onReview: (status: "approved" | "redo", feedback: string) => Promise<void> }) {
  const [feedback, setFeedback] = useState(""); const [busy, setBusy] = useState(false);
  const go = async (s: "approved" | "redo") => { setBusy(true); await onReview(s, feedback); setBusy(false); };
  return <QpSheet title={task?.title || "Check-in"} onClose={onClose} wide testId="acct-review-sheet"><div className="qp-form">
    <p className="qp-muted" style={{ margin: 0 }}>{who} checked this off {new Date(checkin.at).toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}</p>
    {checkin.score && <QpCard raised style={{ textAlign: "center" }}><p className="qp-strong" style={{ margin: 0, fontSize: 32 }}>{checkin.score.right}/{checkin.score.total}</p><p className="qp-muted" style={{ margin: 0 }}>right on the quiz {"⭐".repeat(Math.max(1, Math.round((checkin.score.right / Math.max(1, checkin.score.total)) * 3)))}</p></QpCard>}
    {task?.kind === "quiz" && task.quiz && <QpCard tight>{task.quiz.questions.map((q) => { const pick = Number(checkin.answers[q.id]); const right = pick === q.answer; return <div key={q.id} className="qp-row"><span>{q.emoji}</span><span className="qp-row-main"><span className="qp-row-title">{q.prompt}</span></span><span className="qp-strong" style={{ fontSize: 13 }}>{Number.isInteger(pick) ? q.choices[pick] : "–"}</span>{right ? <Check size={15} className="qp-ok" /> : <X size={15} className="qp-bad" />}</div>; })}</QpCard>}
    {task?.kind === "worksheet" && task.worksheet && <QpCard tight>{task.worksheet.items.map((it, i) => <div key={it.id} className="qp-row"><span className="qp-row-main"><span className="qp-row-title">{i + 1}. {it.prompt}</span><span className="qp-row-sub">→ {checkin.answers[it.id] || "–"}{it.answer ? ` (answer: ${it.answer})` : ""}</span></span></div>)}</QpCard>}
    {checkin.note && <p className="qp-note">“{checkin.note}”</p>}
    <ProofView proofs={checkin.proof} api={api} />
    {checkin.status !== "done" || checkin.by === me ? <p className={`qp-note ${checkin.status === "approved" ? "is-ok" : checkin.status === "redo" ? "is-bad" : ""}`} data-testid="acct-review-state">
      {checkin.status === "approved" ? `⭐ Approved${reviewerName && checkin.reviewedBy !== checkin.by ? ` by ${reviewerName}` : ""}` : checkin.status === "redo" ? `Sent back for a redo${reviewerName ? ` by ${reviewerName}` : ""}` : task?.review ? "Waiting for an OK." : "Checked off."}{checkin.feedback ? <span style={{ display: "block", marginTop: 4 }}>“{checkin.feedback}”</span> : null}</p>
    : <>
    <textarea className="qp-field" value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Say something (optional): Great job!" />
    <div className="qp-grid is-2"><QpButton kind="danger" big wide disabled={busy} onClick={() => void go("redo")} testId="acct-redo"><RotateCcw size={16} />Redo</QpButton><QpButton kind="main" big wide disabled={busy} onClick={() => void go("approved")} testId="acct-approve"><Star size={16} />Approve</QpButton></div>
    </>}
  </div></QpSheet>;
}

// ---------------- the quiz a child takes (big, bright buttons on purpose) ----------------
const KID_COLORS = ["#3b82f6", "#ec4899", "#22c55e", "#f59e0b"];
function KidQuiz({ quiz, onClose, onFinish }: { quiz: Quiz; onClose: () => void; onFinish: (answers: Record<string, string>) => Promise<void> }) {
  const [i, setI] = useState(0); const [answers, setAnswers] = useState<Record<string, string>>({}); const [picked, setPicked] = useState<number | null>(null); const [busy, setBusy] = useState(false);
  const q = quiz.questions[i]; const done = i >= quiz.questions.length;
  const score = scoreQuiz(quiz, answers);
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k); setAnswers((a) => ({ ...a, [q.id]: String(k) }));
    setTimeout(() => { setPicked(null); setI((x) => x + 1); }, k === q.answer ? 900 : 1500);
  };
  return <div className="qp" style={{ position: "fixed", inset: 0, zIndex: 600, display: "flex", flexDirection: "column", borderRadius: 0, padding: "max(var(--sat,env(safe-area-inset-top,0px)),12px) 0 env(safe-area-inset-bottom)" }} data-testid="acct-kid">
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "0 16px" }}><QpIconButton onClick={onClose} label="Close the quiz"><ChevronLeft /></QpIconButton>
      <div style={{ display: "flex", flex: 1, gap: 6 }}>{quiz.questions.map((x, k) => <span key={x.id} style={{ height: 8, flex: 1, borderRadius: 99, background: k < i ? (Number(answers[x.id]) === x.answer ? "var(--q-ok)" : "var(--q-bad)") : k === i ? "var(--q-strong)" : "var(--q-sunk)" }} />)}</div></div>
    {!done ? <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24, padding: "0 20px", textAlign: "center" }}>
      <div style={{ fontSize: 96, lineHeight: 1, animation: "kidpop .4s ease" }} key={q.id}>{q.emoji || "⭐"}</div>
      <style>{"@keyframes kidpop{from{transform:scale(.5);opacity:0}to{transform:none;opacity:1}}"}</style>
      <h2 className="qp-strong" style={{ maxWidth: 440, margin: 0, fontSize: 30, lineHeight: 1.2 }}>{q.prompt}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, width: "100%", maxWidth: 440 }}>{q.choices.map((c, k) => <button key={k} type="button" onClick={() => pick(k)} style={{ minHeight: 96, borderRadius: 22, background: KID_COLORS[k % 4], color: "#fff", fontSize: 24, fontWeight: 700, opacity: picked !== null && k !== q.answer && picked !== k ? 0.4 : picked === k && k !== q.answer ? 0.6 : 1, boxShadow: picked !== null && k === q.answer ? "0 0 0 6px #86efac" : picked === k ? "0 0 0 6px #fda4af" : "none" }} data-testid="acct-kid-choice">{c}{picked !== null && k === q.answer && " ✓"}</button>)}</div>
      {picked !== null && <p className="qp-strong" style={{ fontSize: 24, margin: 0 }}>{picked === q.answer ? "🎉 Yes!" : "Nice try! 💪"}</p>}
    </div> : <div style={{ display: "flex", flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, padding: "0 24px", textAlign: "center" }}>
      <div style={{ fontSize: 72 }}>{score.right === score.total ? "🏆" : score.right >= score.total / 2 ? "🌟" : "💪"}</div>
      <h2 className="qp-strong" style={{ margin: 0, fontSize: 36 }}>{score.right} out of {score.total}!</h2>
      <p style={{ fontSize: 24, margin: 0 }}>{"⭐".repeat(Math.max(1, Math.round((score.right / Math.max(1, score.total)) * 3)))}</p>
      <p className="qp-muted" style={{ fontSize: 17, margin: 0 }}>Great work! Give the phone back to your grown-up.</p>
      <QpButton kind="main" big disabled={busy} onClick={async () => { setBusy(true); await onFinish(answers); setBusy(false); }} testId="acct-kid-send">{busy ? <Loader2 className="qp-spin" /> : <Check strokeWidth={3} />}Save and send</QpButton>
    </div>}
  </div>;
}
