// Chores (a premium plugin): every chore a home has, picked from a catalog by room with how often, then done from
// Today, the task list (shared/dailyCheckins.ts shows each chore due today there, and a tick in either place is the
// same tick), the watch and widgets. XP, levels, the day streak, badges and how fresh each room is
// (shared/choreGame.ts) make it rewarding; the swipe session ("Instead of scrolling") deals one chore per screen.
// Families get owners, weekly turns, stars, a leaderboard and a reward shop to spend stars in (shared with Behavior).
// Drawn in Todo Super App's new look (components/quiet-plugin); deleting asks in the page, not with a pop-up.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { scrollToFocus, useIntent } from "@/lib/deepLink";
import { Award, Check, CheckCircle2, ChevronLeft, ChevronRight, ChevronUp, Flame, Gift, Pencil, Plus, Repeat2, Search, Sprout, Star, Timer, Trash2, Trophy, Zap } from "lucide-react";
import { addDays, choreDoneOn, choreDueOn, choreOwner, choreWindow, starBalance, toggleChore, weekStart, type Chore, type ChoreUnit, type Family, type Member } from "@shared/familyHub";
import { CHORE_CATALOG, CHORE_CATEGORIES, CHORE_PACKS, FREQ_CHOICES, FREQ_CODES, catalogById, categoryOf, choreFromCatalog, freqLabel, type CatalogChore, type ChoreFreq } from "@shared/choreCatalog";
import { badges, bestStreak, freshness, homeScore, lastDone, lastWeek, levelOf, minutesLeft, perfectDay, quickQueue, rooms, streak, totalXp, xpFor } from "@shared/choreGame";
import { memberOf, shortDate, type SectionProps } from "./ui";
import { ShareButton } from "./ShareLink";
import { SwipeFeed, type SwipeFeedHandle } from "@/components/swipe/SwipeFeed";
import { confetti, tap } from "@/lib/celebrate";
import { publishLifeWidgets } from "@/lib/duoBoard";
import { ChoreGlyph, PACK_ICON, RoomGlyph } from "./choreIcons";
import { QpAvatar, QpBar, QpButton, QpCard, QpChips, QpEmpty, QpField, QpHead, QpPage, QpRing, QpSection, QpSheet, QpStat, QpTabs, QpTag, QpWeek } from "../quiet-plugin/QuietKit";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
type Tab = "today" | "mine" | "add" | "progress" | "week" | "rewards";
const colorOf = (c: Pick<Chore, "cat"> | undefined) => categoryOf(c?.cat)?.color || "#787774";
const mins = (n: number) => (n >= 60 ? `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ""}` : `${n} min`);

type Draft = {
  id: string | null; title: string; icon: string; cat: string; mins: number;
  unit: ChoreUnit; every: number; days: number[]; flex: boolean; start: string;
  mode: "one" | "rotate"; memberId: string; rotation: string[]; points: number;
};
const draftFrom = (c: Chore, today: string): Draft => ({
  id: c.id, title: c.title, icon: c.icon || "", cat: c.cat || "", mins: c.mins || 10, unit: c.unit || "week", every: c.every || 1, days: c.days, flex: !!c.flex,
  start: c.start || today, mode: c.rotation.length ? "rotate" : "one", memberId: c.memberId, rotation: c.rotation, points: c.points,
});
const draftNew = (item: Pick<CatalogChore, "title" | "icon" | "mins" | "cat">, freq: ChoreFreq, today: string): Draft => ({
  id: null, title: item.title, icon: item.icon, cat: item.cat, mins: item.mins, unit: freq.unit, every: freq.every, days: freq.days ?? [], flex: !!freq.flex, start: today,
  mode: "one", memberId: "", rotation: [], points: Math.max(1, Math.min(10, Math.round(item.mins / 10) || 1)),
});
/** Which frequency chip a draft matches ("custom" when none). */
function choiceOf(d: Pick<Draft, "unit" | "every" | "days" | "flex">): string {
  const days = d.days.join();
  if (d.unit === "week" && d.every === 1) return d.flex ? "w" : !days ? "d" : days === "1,2,3,4,5" ? "wd" : days === "0,6" ? "we" : "w";
  if (d.unit === "week" && d.every === 2) return "2w";
  if (d.unit === "day" && (d.every === 2 || d.every === 3)) return `${d.every}d`;
  if (d.unit === "day" && d.every === 1) return "d";
  if (d.unit === "month") return d.every === 1 ? "m" : d.every === 3 ? "3m" : d.every === 6 ? "6m" : d.every === 12 ? "y" : "custom";
  return "custom";
}
/** A draft as the chore it becomes. */
export function choreFromDraft(d: Draft, today: string, makeId: () => string): Chore | null {
  const title = d.title.trim().slice(0, 120);
  if (!title) return null;
  const chore: Chore = { id: d.id || makeId(), title, memberId: d.mode === "one" ? d.memberId : "", rotation: d.mode === "rotate" ? d.rotation : [], days: d.unit === "week" && !d.flex ? d.days : [], points: Math.max(0, Math.min(100, Math.round(d.points) || 0)), start: d.start || today };
  if (d.unit !== "week" || d.every > 1) chore.unit = d.unit;
  if (d.every > 1) chore.every = Math.min(365, Math.round(d.every));
  if (d.flex && !(d.unit === "day" && d.every === 1)) chore.flex = true;
  if (d.cat) chore.cat = d.cat;
  if (d.icon) chore.icon = d.icon;
  if (d.mins) chore.mins = Math.max(1, Math.min(600, Math.round(d.mins)));
  return chore;
}

export default function Chores({ family, setFamily, today, makeId, say }: SectionProps) {
  const [tab, setTab] = useState<Tab>(() => (family.chores.length ? "today" : "add"));
  // A chore reminder (shared/notifyLinks.ts): Today, on that chore.
  useIntent("chores", (i) => { if (i.focus?.startsWith("chore:")) { setTab("today"); scrollToFocus(i.focus); } });
  const [who, setWho] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Chore | null>(null);
  const [session, setSession] = useState(false);
  const [pop, setPop] = useState<{ id: string; xp: number } | null>(null);

  const due = family.chores.filter((c) => choreDueOn(c, today, family.choreDone) && (!who || choreOwner(c, today) === who));
  const doneToday = due.filter((c) => !!choreDoneOn(family, c.id, today));
  const xp = totalXp(family, who || undefined), lvl = levelOf(xp), st = streak(family, today, who || undefined);

  // The Chores widgets (Home Screen and Lock Screen): today, this week's stars, what's next and a reward in reach.
  useEffect(() => {
    const allDue = family.chores.filter((c) => choreDueOn(c, today, family.choreDone));
    const from = weekStart(today);
    const board = family.members.map((m) => ({ name: m.name, emoji: "", points: family.choreDone.filter((d) => d.memberId === m.id && d.date >= from).reduce((s, d) => s + (d.points || 0), 0) })).sort((a, b) => b.points - a.points);
    const cheapest = [...family.rewards].sort((a, b) => a.cost - b.cost)[0];
    const leader = family.members[0];
    publishLifeWidgets({ chores: {
      done: allDue.filter((c) => !!choreDoneOn(family, c.id, today)).length, due: allDue.length, board,
      next: allDue.filter((c) => !choreDoneOn(family, c.id, today)).slice(0, 4).map((c) => ({ title: c.title, who: memberOf(family, choreOwner(c, today))?.name || "Anyone", points: xpFor(c) })),
      reward: cheapest && leader ? { name: cheapest.title, have: starBalance(family, leader.id).balance, cost: cheapest.cost } : null,
    } });
  }, [family.chores, family.choreDone, family.members, family.rewards, family.redemptions, today]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Tick or untick, with the rewards: XP, level up, a perfect day. */
  const tick = (c: Chore, date = today) => {
    const wasDone = !!choreDoneOn(family, c.id, date);
    setFamily((f) => toggleChore(f, c, date, makeId));
    if (wasDone) return;
    const gained = xpFor(c), before = levelOf(totalXp(family)).level, after = levelOf(totalXp(family) + gained).level;
    tap("light");
    setPop({ id: c.id, xp: gained });
    window.setTimeout(() => setPop((p) => (p?.id === c.id ? null : p)), 1100);
    if (after > before) { confetti(2); tap("success"); say(`Level ${after}! You're now a ${levelOf(totalXp(family) + gained).title}!`); return; }
    const all = family.chores.filter((x) => choreDueOn(x, date, family.choreDone));
    const left = all.filter((x) => x.id !== c.id && !choreDoneOn(family, x.id, date));
    if (date === today && all.length > 1 && !left.length) { confetti(); tap("success"); say("Perfect day: every chore done!"); }
    else say(`${c.title} · +${gained} XP${c.points ? ` · +${c.points} star${c.points === 1 ? "" : "s"}` : ""}`);
  };

  const quickAdd = (item: CatalogChore) => {
    const chore = choreFromCatalog(item, FREQ_CODES[item.freq], makeId(), today);
    setFamily((f) => ({ ...f, chores: [...f.chores, chore] }));
    tap("light");
    say(`Added ${item.title} · ${freqLabel(chore)}`);
  };
  const addPack = (ids: string[]) => {
    const have = new Set(family.chores.map((c) => c.title.toLowerCase()));
    const items = ids.map((id) => catalogById.get(id)).filter((x): x is CatalogChore => !!x && !have.has(x.title.toLowerCase()));
    if (!items.length) { say("You already have all of these"); return; }
    setFamily((f) => ({ ...f, chores: [...f.chores, ...items.map((i) => choreFromCatalog(i, FREQ_CODES[i.freq], makeId(), today))] }));
    confetti(); say(`Added ${items.length} chore${items.length === 1 ? "" : "s"}.`);
    setTab("today");
  };
  const save = (d: Draft) => {
    const chore = choreFromDraft(d, today, makeId);
    if (!chore) return;
    const old = family.chores.some((c) => c.id === chore.id);
    setFamily((f) => ({ ...f, chores: old ? f.chores.map((c) => (c.id === chore.id ? chore : c)) : [...f.chores, chore] }));
    setDraft(null);
    say(old ? "Chore saved" : `Added ${chore.title} · ${freqLabel(chore)}`);
  };
  const remove = (c: Chore) => {
    setFamily((f) => ({ ...f, chores: f.chores.filter((x) => x.id !== c.id) }));
    setRemoving(null); setDraft(null);
    say("Chore deleted");
  };

  const tabs: { id: Tab; label: string; count?: number; testId?: string }[] = [
    { id: "today", label: "Today", count: due.length - doneToday.length, testId: "chores-tab-today" }, { id: "mine", label: "My chores", count: family.chores.length, testId: "chores-tab-mine" },
    { id: "add", label: "Add", testId: "chores-tab-add" }, { id: "progress", label: "Progress", testId: "chores-tab-progress" }, { id: "week", label: "Week", testId: "chores-tab-week" },
    ...(family.members.length ? [{ id: "rewards" as Tab, label: "Rewards", testId: "chores-tab-rewards" }] : []),
  ];
  const home = homeScore(family, today), left = minutesLeft(family, today);

  return <QpPage testId="chores-app">
    <QpHead trail={`Chores · ${shortDate(today, { weekday: "long", month: "short", day: "numeric" })}`} title={family.chores.length ? `Level ${lvl.level} · ${lvl.title}` : "Chores"}
      sub={family.chores.length ? `${xp.toLocaleString()} XP · ${lvl.next} to level ${lvl.level + 1}` : `About ${CHORE_CATALOG.length} chores by room, any schedule. They show up in your task list on the right days.`}
      actions={<ShareButton target="chores" title="Chore chart" say={say} />} />

    {family.chores.length > 0 && <>
      <div className="qp-grid is-4" style={{ marginBottom: 12 }}>
        <div className="qp-stat" style={{ display: "flex", alignItems: "center", gap: 10 }}><QpRing value={doneToday.length} total={due.length} size={46} /><span><span className="qp-stat-label">Today</span><span className="qp-stat-value" style={{ fontSize: 18 }}>{due.length ? (doneToday.length === due.length ? "All done" : `${due.length - doneToday.length} to go`) : "Rest day"}</span></span></div>
        <QpStat label="Streak" value={<span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Flame size={16} className={st.days ? "qp-warn" : "qp-faint"} />{st.days} day{st.days === 1 ? "" : "s"}</span>} note={st.days && !st.aliveToday ? "Do one today to keep it" : st.days ? "Going strong" : "Start one today"} />
        <QpStat label="Home" value={`${home}% fresh`} note={left ? `${mins(left)} left today` : "Nothing waiting"} />
        <QpStat label="Level" value={lvl.level} note={<span style={{ display: "block", marginTop: 4 }}><QpBar value={lvl.into / lvl.need} label="Level progress" /></span>} />
      </div>
      <button type="button" className="qp-card" style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, textAlign: "left", marginBottom: 14 }} onClick={() => setSession(true)} data-testid="chores-session">
        <span style={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 8, background: "var(--q-raised)" }}><Zap size={18} /></span>
        <span style={{ flex: 1 }}><span className="qp-strong" style={{ display: "block" }}>Instead of scrolling</span><span className="qp-muted" style={{ fontSize: 13 }}>Swipe through quick chores, one at a time</span></span>
        <ChevronRight size={18} className="qp-faint" />
      </button>
    </>}

    <QpTabs value={tab} onChange={setTab} tabs={tabs} label="Chores pages" />

    {family.members.length > 0 && tab !== "add" && tab !== "rewards" && <div style={{ marginBottom: 14 }}><QpChips scroll value={who} onChange={setWho} label="Whose chores" options={[["", "Everyone"], ...family.members.map((m) => [m.id, m.name] as [string, string])]} /></div>}

    {tab === "today" && <TodayTab family={family} today={today} due={due} pop={pop} tick={tick} edit={(c) => setDraft(draftFrom(c, today))} goAdd={() => setTab("add")} onSession={() => setSession(true)} />}
    {tab === "mine" && <MineTab family={family} today={today} who={who} edit={(c) => setDraft(draftFrom(c, today))} goAdd={() => setTab("add")} />}
    {tab === "add" && <AddTab family={family} today={today} pick={(item) => setDraft(draftNew(item, FREQ_CODES[item.freq], today))} quickAdd={quickAdd} addPack={addPack}
      custom={() => setDraft(draftNew({ title: "", icon: "", mins: 10, cat: "" }, FREQ_CODES.w, today))} />}
    {tab === "progress" && <ProgressTab family={family} today={today} who={who} />}
    {tab === "week" && <WeekTab family={family} today={today} who={who} tick={tick} edit={(c) => setDraft(draftFrom(c, today))} />}
    {tab === "rewards" && <RewardsTab family={family} setFamily={setFamily} today={today} makeId={makeId} say={say} />}

    {draft && <ChoreSheet draft={draft} family={family} today={today} onClose={() => setDraft(null)} onSave={save}
      onDelete={draft.id ? () => { const c = family.chores.find((x) => x.id === draft.id); if (c) setRemoving(c); } : undefined} />}
    {removing && <QpSheet title={`Delete “${removing.title}”?`} onClose={() => setRemoving(null)} testId="chore-delete">
      <p className="qp-muted" style={{ margin: "0 0 14px" }}>It comes off your list and your task list. What you've already done still counts for XP, streaks and badges.</p>
      <div className="qp-grid is-2"><QpButton big wide onClick={() => setRemoving(null)}>Keep it</QpButton><QpButton big wide kind="danger" onClick={() => remove(removing)} testId="chore-delete-yes"><Trash2 size={15} />Delete</QpButton></div>
    </QpSheet>}
    {session && <QuickSession family={family} today={today} tick={tick} onClose={() => setSession(false)} />}
  </QpPage>;
}

/* ─── A chore row ─── */
function ChoreRow({ c, family, today, done, onTick, onEdit, pop, sub }: { c: Chore; family: Family; today: string; done: boolean; onTick: () => void; onEdit: () => void; pop?: number; sub?: ReactNode }) {
  const owner = memberOf(family, choreOwner(c, today));
  return <div className="qp-row" data-focus={done ? undefined : `chore:${c.id}`}>
    <button type="button" onClick={onTick} aria-pressed={done} aria-label={`${c.title}${done ? ", done" : ""}`} data-testid={`chore-tick-${c.id}`}
      style={{ position: "relative", display: "grid", placeItems: "center", width: 36, height: 36, flex: "none", borderRadius: 9, background: done ? "var(--q-strong)" : "var(--q-raised)", color: done ? "var(--q-bg)" : undefined, transition: "background .15s" }}>
      {done ? <Check size={18} strokeWidth={3} /> : <ChoreGlyph c={c} size={18} color={colorOf(c)} />}
      {pop ? <span style={{ position: "absolute", top: -14, left: "50%", transform: "translateX(-50%)", whiteSpace: "nowrap", borderRadius: 99, padding: "1px 7px", fontSize: 11, fontWeight: 600, background: "var(--q-strong)", color: "var(--q-bg)", animation: "xpPop 1.1s ease-out forwards" }}>+{pop} XP</span> : null}
    </button>
    <button type="button" onClick={onEdit} className="qp-row-main" style={{ textAlign: "left" }}>
      <span className={`qp-row-title ${done ? "is-done" : ""}`}>{c.title}</span>
      <span className="qp-row-sub">{freqLabel(c)}{c.mins ? ` · ${mins(c.mins)}` : ""}{owner ? ` · ${owner.name}` : ""}{sub}</span>
    </button>
    {!done && <span className="qp-row-end">+{xpFor(c)} XP</span>}
  </div>;
}

/* ─── Today ─── */
function TodayTab({ family, today, due, pop, tick, edit, goAdd, onSession }: { family: Family; today: string; due: Chore[]; pop: { id: string; xp: number } | null; tick: (c: Chore, d?: string) => void; edit: (c: Chore) => void; goAdd: () => void; onSession: () => void }) {
  if (!family.chores.length) return <QpEmpty title="Let's set up your home" action={<QpButton kind="main" big onClick={goAdd}><Plus size={16} />Pick my chores</QpButton>}>Pick chores from every room, {CHORE_CATALOG.length} to choose from, and say how often. They'll show up here and in your task list.</QpEmpty>;
  const isDone = (c: Chore) => !!choreDoneOn(family, c.id, today);
  const todo = due.filter((c) => !isDone(c)).sort((a, b) => (a.mins || 10) - (b.mins || 10)), finished = due.filter(isDone);
  const dueIds = new Set(due.map((c) => c.id));
  const stale = family.chores.filter((c) => !dueIds.has(c.id) && !choreDoneOn(family, c.id, today) && freshness(family, c, today) < 1).sort((a, b) => freshness(family, a, today) - freshness(family, b, today)).slice(0, 5);
  const quick = todo.filter((c) => (c.mins || 10) <= 5);
  return <>
    {todo.length > 0 && quick.length > 1 && <button type="button" className="qp-note is-warn" style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, textAlign: "left", marginBottom: 14 }} onClick={onSession}>
      <Zap size={16} /><span style={{ flex: 1 }}>{quick.length} chores take 5 minutes or less. Knock them out in one swipe session.</span><ChevronRight size={16} /></button>}
    <QpSection title={todo.length ? `Up next · ${todo.length}` : due.length ? "Every chore done today" : "Nothing due today"}>
      {todo.length ? <div className="qp-list">{todo.map((c) => <ChoreRow key={c.id} c={c} family={family} today={today} done={false} onTick={() => tick(c)} onEdit={() => edit(c)} pop={pop?.id === c.id ? pop.xp : 0} sub={byWhen(c, today)} />)}</div>
        : <p className="qp-note">{due.length ? "You showed up for your home today. That's how calm gets built. Come back tomorrow to keep the streak." : "A rest day. Enjoy it, or get ahead on something below."}</p>}
    </QpSection>
    {stale.length > 0 && <QpSection title="Getting stale: get ahead">
      <div className="qp-list">{stale.map((c) => <ChoreRow key={c.id} c={c} family={family} today={today} done={false} onTick={() => tick(c)} onEdit={() => edit(c)} pop={pop?.id === c.id ? pop.xp : 0}
        sub={<span className="qp-warn"> · last done {lastDone(family, c.id) ? shortDate(lastDone(family, c.id), { month: "short", day: "numeric" }) : "never"}</span>} />)}</div>
    </QpSection>}
    {finished.length > 0 && <QpSection title={`Done today · ${finished.length}`}>
      <div className="qp-list">{finished.map((c) => <ChoreRow key={c.id} c={c} family={family} today={today} done onTick={() => tick(c)} onEdit={() => edit(c)} />)}</div>
    </QpSection>}
  </>;
}
/** "today's the last day" / "by Thu, Dec 31" for an any-day chore. */
function byWhen(c: Chore, today: string) {
  const w = choreWindow(c, today);
  if (!w) return null;
  return <span className={w.to === today ? "qp-bad" : ""}> · {w.to === today ? "last day today" : `by ${shortDate(w.to, { weekday: "short", month: "short", day: "numeric" })}`}</span>;
}

/* ─── My chores, by room ─── */
function MineTab({ family, today, who, edit, goAdd }: { family: Family; today: string; who: string; edit: (c: Chore) => void; goAdd: () => void }) {
  const list = family.chores.filter((c) => !who || c.memberId === who || c.rotation.includes(who));
  const groups = useMemo(() => {
    const m = new Map<string, Chore[]>();
    for (const c of list) m.set(c.cat || "", [...(m.get(c.cat || "") || []), c]);
    return [...m].sort((a, b) => (CHORE_CATEGORIES.findIndex((x) => x.id === a[0]) + 99) % 99 - (CHORE_CATEGORIES.findIndex((x) => x.id === b[0]) + 99) % 99);
  }, [list]);
  if (!list.length) return <QpEmpty title="No chores yet" action={<QpButton kind="main" onClick={goAdd}><Plus size={15} />Add chores</QpButton>} />;
  return <>
    {groups.map(([cat, chores]) => {
      const info = categoryOf(cat), fresh = chores.reduce((s, c) => s + freshness(family, c, today), 0) / chores.length;
      return <QpSection key={cat || "other"} title={<><RoomGlyph cat={info?.id} size={15} />{info?.name || "My own"} · {chores.length}</>} end={<span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 140 }}><span style={{ flex: 1 }}><QpBar value={fresh} tone={fresh > 0.8 ? "ok" : fresh > 0.5 ? "warn" : "bad"} label={`${info?.name || "My own"} freshness`} /></span>{Math.round(fresh * 100)}%</span>}>
        <div className="qp-list">{chores.map((c) => {
          const last = lastDone(family, c.id), owner = c.rotation.length ? null : memberOf(family, c.memberId);
          return <button key={c.id} type="button" className="qp-row" onClick={() => edit(c)}>
            <ChoreGlyph c={c} size={17} color={colorOf(c)} />
            <span className="qp-row-main"><span className="qp-row-title">{c.title}</span><span className="qp-row-sub">{freqLabel(c)}{c.rotation.length ? " · takes turns" : owner ? ` · ${owner.name}` : ""}{last ? ` · last ${shortDate(last, { month: "short", day: "numeric" })}` : ""}</span></span>
            {choreDueOn(c, today, family.choreDone) && !choreDoneOn(family, c.id, today) && <QpTag tone="accent">Today</QpTag>}
            <Pencil size={14} className="qp-faint" />
          </button>;
        })}</div>
      </QpSection>;
    })}
    <div style={{ marginTop: 16 }}><QpButton wide big onClick={goAdd}><Plus size={16} />Add more chores</QpButton></div>
  </>;
}

/* ─── The catalog ─── */
function AddTab({ family, today, pick, quickAdd, addPack, custom }: { family: Family; today: string; pick: (item: CatalogChore) => void; quickAdd: (item: CatalogChore) => void; addPack: (ids: string[]) => void; custom: () => void }) {
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const have = new Set(family.chores.map((c) => c.title.toLowerCase()));
  const term = q.trim().toLowerCase();
  const items = CHORE_CATALOG.filter((c) => (!cat || c.cat === cat) && (!term || c.title.toLowerCase().includes(term) || categoryOf(c.cat)?.name.toLowerCase().includes(term)));
  return <>
    {!term && !cat && <QpSection title="Start with a pack">
      <div className="qp-grid">{CHORE_PACKS.map((p) => { const I = PACK_ICON[p.id] ?? Sprout; return <button key={p.id} type="button" className="qp-card" style={{ textAlign: "left" }} onClick={() => addPack(p.chores)}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}><I size={17} aria-hidden="true" /><span className="qp-strong" style={{ flex: 1 }}>{p.name}</span><QpTag><Plus size={11} />{p.chores.length}</QpTag></span>
        <span className="qp-muted" style={{ display: "block", marginTop: 6, fontSize: 13 }}>{p.blurb}</span>
      </button>; })}</div>
    </QpSection>}
    <div style={{ position: "relative", margin: "18px 0 10px" }}><Search size={16} className="qp-faint" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${CHORE_CATALOG.length} chores`} className="qp-field" style={{ paddingLeft: 36 }} aria-label="Search chores" data-testid="chores-search" /></div>
    <QpChips scroll value={cat} onChange={(v) => setCat(v === cat ? "" : v)} label="Rooms" options={[["", "All"], ...CHORE_CATEGORIES.map((c) => [c.id, c.name] as [string, string])]} />
    <div className="qp-list" style={{ marginTop: 10 }}>
      {items.map((item) => {
        const added = have.has(item.title.toLowerCase());
        return <div key={item.id} className="qp-row">
          <span style={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: 8, background: "var(--q-raised)", flex: "none" }}><ChoreGlyph c={item} size={16} color={colorOf(item)} /></span>
          <button type="button" className="qp-row-main" style={{ textAlign: "left" }} onClick={() => pick(item)} aria-label={`${item.title}, choose how often`}>
            <span className="qp-row-title">{item.title}</span>
            <span className="qp-row-sub">{categoryOf(item.cat)?.name} · {freqLabel({ ...FREQ_CODES[item.freq], days: FREQ_CODES[item.freq].days ?? [], start: today })} · {mins(item.mins)}</span>
          </button>
          <button type="button" onClick={() => (added ? pick(item) : quickAdd(item))} aria-label={added ? `${item.title} is added` : `Add ${item.title}`} className="qp-btn" style={added ? { background: "var(--q-ok-soft)", color: "var(--q-ok)" } : undefined}>{added ? <><Check size={14} />Added</> : <><Plus size={14} />Add</>}</button>
        </div>;
      })}
    </div>
    {!items.length && <p className="qp-muted" style={{ textAlign: "center" }}>No chore called that yet. Make your own.</p>}
    <div style={{ marginTop: 14 }}><QpButton wide big onClick={custom}><Plus size={16} />Make my own chore</QpButton></div>
  </>;
}

/* ─── Progress: level, streaks, rooms, badges, family stars ─── */
function ProgressTab({ family, today, who }: { family: Family; today: string; who: string }) {
  const id = who || undefined;
  const xp = totalXp(family, id), lvl = levelOf(xp), st = streak(family, today, id), best = Math.max(bestStreak(family, today, id), st.days);
  const done = id ? family.choreDone.filter((d) => d.memberId === id) : family.choreDone;
  const byId = new Map(family.chores.map((c) => [c.id, c]));
  const minutes = done.reduce((s, d) => s + (byId.get(d.choreId)?.mins || 10), 0);
  const perfect = [...new Set(done.map((d) => d.date))].filter((d) => perfectDay(family, d)).length;
  const week = lastWeek(family, today, id), top = Math.max(1, ...week.map((w) => w.count));
  const list = badges(family, today, id), earned = list.filter((b) => b.earned).length;
  const roomList = rooms(family, today);
  const weekFrom = weekStart(today);
  const stars = family.members.map((m) => ({ m, xp: totalXp({ chores: family.chores, choreDone: family.choreDone.filter((d) => d.date >= weekFrom) }, m.id), stars: family.choreDone.filter((d) => d.memberId === m.id && d.date >= weekFrom).reduce((s, d) => s + d.points, 0) })).sort((a, b) => b.xp - a.xp);
  return <>
    <div className="qp-grid is-4">
      <QpStat label="Chores done" value={done.length.toLocaleString()} /><QpStat label="Time invested" value={mins(minutes)} />
      <QpStat label="Best streak" value={`${best} day${best === 1 ? "" : "s"}`} /><QpStat label="Perfect days" value={perfect} />
    </div>
    <QpSection title={`Last 7 days · ${week.reduce((s, w) => s + w.count, 0)} chores`}>
      <QpCard><QpWeek label="Chores each day" days={week.map((w) => ({ label: DAY_NAMES[new Date(`${w.date}T12:00:00`).getDay()].slice(0, 2), value: w.count / top, today: w.date === today }))} /></QpCard>
    </QpSection>
    {roomList.length > 0 && <QpSection title={`Your rooms · home ${homeScore(family, today)}% fresh`}>
      <QpCard tight>{roomList.map((r) => { const info = categoryOf(r.cat), pct = Math.round(r.fresh * 100); return <div key={r.cat} className="qp-row">
        <RoomGlyph cat={info?.id} size={16} />
        <span className="qp-row-main"><span style={{ display: "flex", gap: 8 }}><span className="qp-row-title" style={{ flex: 1 }}>{info?.name || "My own"}</span><span className={pct > 80 ? "qp-ok" : pct > 50 ? "qp-warn" : "qp-bad"} style={{ fontSize: 12.5 }}>{pct}%</span></span>
          <span style={{ display: "block", marginTop: 6 }}><QpBar value={r.fresh} tone={pct > 80 ? "ok" : pct > 50 ? "warn" : "bad"} /></span>
          {r.stale.length > 0 && <span className="qp-row-sub">Needs: {r.stale.slice(0, 3).map((c) => c.title).join(", ")}</span>}</span></div>; })}</QpCard>
    </QpSection>}
    <QpSection title={`Badges · ${earned} of ${list.length} earned`}>
      <div className="qp-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>{list.map((b) => <div key={b.id} className="qp-card" style={{ textAlign: "center", padding: 12, opacity: b.earned ? 1 : 0.85 }} title={b.blurb}>
        <Award size={20} className={b.earned ? "qp-warn" : "qp-faint"} aria-hidden="true" />
        <span className="qp-strong" style={{ display: "block", marginTop: 4, fontSize: 12.5 }}>{b.name}</span>
        {!b.earned ? <><span style={{ display: "block", marginTop: 6 }}><QpBar value={b.have / b.goal} /></span><span className="qp-faint" style={{ fontSize: 11 }}>{b.have}/{b.goal}</span></> : <span className="qp-muted" style={{ fontSize: 11 }}>{b.blurb}</span>}
      </div>)}</div>
    </QpSection>
    <QpSection title={`Level ${lvl.level} · ${lvl.title}`}><p className="qp-note">{xp.toLocaleString()} XP so far. {lvl.next} more XP to level {lvl.level + 1}. Every chore earns 10 XP plus a point for each minute it takes, so the bigger jobs count for more.</p></QpSection>
    {family.members.length > 0 && <QpSection title="This week's leaderboard">
      <QpCard tight>{stars.map((row, i) => <div key={row.m.id} className="qp-row"><span className="qp-faint" style={{ width: 14, fontSize: 12 }}>{i + 1}</span><QpAvatar name={row.m.name} color={row.m.color} size={26} />
        <span className="qp-row-main"><span className="qp-row-title">{row.m.name}</span></span><span className="qp-muted" style={{ fontSize: 12.5 }}>{row.xp} XP</span>
        <span className="qp-strong" style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 13 }}><Star size={13} className="qp-warn" />{row.stars}</span></div>)}</QpCard>
    </QpSection>}
  </>;
}

/* ─── The family week chart ─── */
function WeekTab({ family, today, who, tick, edit }: { family: Family; today: string; who: string; tick: (c: Chore, d?: string) => void; edit: (c: Chore) => void }) {
  const [week, setWeek] = useState(() => weekStart(today));
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const chores = family.chores.filter((c) => !who || c.memberId === who || c.rotation.includes(who));
  const cell: React.CSSProperties = { padding: "8px 4px", boxShadow: "inset 0 1px 0 var(--q-line)", textAlign: "center" };
  return <>
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
      <span className="qp-strong" style={{ flex: 1 }}>{shortDate(days[0], { month: "short", day: "numeric" })} – {shortDate(days[6], { month: "short", day: "numeric" })}</span>
      <QpButton kind="plain" onClick={() => setWeek(addDays(week, -7))} label="Previous week"><ChevronLeft size={16} /></QpButton>
      <QpButton onClick={() => setWeek(weekStart(today))}>This week</QpButton>
      <QpButton kind="plain" onClick={() => setWeek(addDays(week, 7))} label="Next week"><ChevronRight size={16} /></QpButton>
    </div>
    {!chores.length ? <QpEmpty>No chores yet.</QpEmpty> : <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", minWidth: 640, borderCollapse: "collapse", fontSize: 13.5 }}>
        <thead><tr><th className="qp-muted" style={{ position: "sticky", left: 0, background: "var(--q-bg)", textAlign: "left", fontWeight: 500, fontSize: 12, padding: "0 0 8px" }}>Chore</th>{days.map((d) => <th key={d} style={{ fontWeight: d === today ? 600 : 500, fontSize: 12, padding: "0 0 8px", color: d === today ? "var(--q-strong)" : "var(--q-muted)" }}>{DAY_NAMES[new Date(`${d}T12:00:00`).getDay()]}<span style={{ display: "block" }}>{Number(d.slice(8))}</span></th>)}</tr></thead>
        <tbody>{chores.map((c) => <tr key={c.id}>
          <td style={{ ...cell, position: "sticky", left: 0, background: "var(--q-bg)", textAlign: "left", maxWidth: 220, paddingRight: 12 }}>
            <button type="button" onClick={() => edit(c)} style={{ display: "flex", width: "100%", alignItems: "center", gap: 8, textAlign: "left" }}><ChoreGlyph c={c} size={15} color={colorOf(c)} /><span style={{ minWidth: 0, flex: 1 }}><span className="qp-row-title" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.title}</span><span className="qp-row-sub" style={{ display: "flex", alignItems: "center", gap: 3 }}>{c.rotation.length ? <><Repeat2 size={11} /> Takes turns</> : memberOf(family, c.memberId)?.name || freqLabel(c)}{c.points ? ` · ${c.points} star${c.points === 1 ? "" : "s"}` : ""}</span></span></button>
          </td>
          {days.map((d) => {
            if (!choreDueOn(c, d, family.choreDone)) return <td key={d} className="qp-faint" style={cell}>–</td>;
            const done = !!choreDoneOn(family, c.id, d), owner = memberOf(family, choreOwner(c, d));
            return <td key={d} style={{ ...cell, background: d === today ? "var(--q-raised)" : undefined }}>
              <button type="button" onClick={() => tick(c, d)} aria-pressed={done} aria-label={`${c.title} on ${shortDate(d)}${done ? ", done" : ""}`} title={owner?.name || "Anyone"}
                style={{ display: "grid", placeItems: "center", width: 32, height: 32, margin: "0 auto", borderRadius: 8, fontSize: 12, fontWeight: 600, background: done ? "var(--q-strong)" : "var(--q-card)", color: done ? "var(--q-bg)" : owner?.color, boxShadow: done ? "none" : `inset 0 0 0 1.5px ${owner ? owner.color + "88" : "var(--q-line)"}` }}>{done ? <Check size={16} /> : owner ? owner.name[0] : ""}</button>
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>}
  </>;
}

/* ─── Rewards: spend stars from chores (and Behavior) on rewards the family sets ─── */
function RewardsTab({ family, setFamily, today, makeId, say }: Pick<SectionProps, "family" | "setFamily" | "today" | "makeId" | "say">) {
  const [title, setTitle] = useState(""); const [cost, setCost] = useState(20);
  const [cashing, setCashing] = useState<{ member: Member; reward: { id: string; title: string; cost: number } } | null>(null);
  const add = (e: FormEvent) => { e.preventDefault(); const t = title.trim().slice(0, 80); if (!t) return; setFamily((f) => ({ ...f, rewards: [...f.rewards, { id: makeId(), title: t, cost: Math.max(1, Math.min(10000, Math.round(cost) || 1)) }] })); setTitle(""); say(`Added the reward ${t}`); };
  const cash = () => { if (!cashing) return; const { member, reward } = cashing; setFamily((f) => ({ ...f, redemptions: [...f.redemptions, { id: makeId(), memberId: member.id, title: reward.title, cost: reward.cost, date: today }] })); setCashing(null); confetti(); say(`${member.name} got ${reward.title} · -${reward.cost} stars`); };
  return <div data-testid="chores-rewards">
    <p className="qp-muted" style={{ margin: "0 0 12px", fontSize: 13 }}>Each chore earns the stars you set on it. Spend them here on rewards you choose. {family.chorePointsCount ? "Stars from Behavior count too." : "Chore stars aren't counted toward rewards right now (Family settings)."}</p>
    <div className="qp-grid">{family.members.map((m) => { const b = starBalance(family, m.id); return <QpCard key={m.id}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}><QpAvatar name={m.name} color={m.color} size={30} /><span style={{ flex: 1 }}><span className="qp-strong" style={{ display: "block" }}>{m.name}</span><span className="qp-muted" style={{ fontSize: 12.5 }}>{b.chores} from chores · {b.spent} spent</span></span>
        <span className="qp-strong" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 20 }}><Star size={16} className="qp-warn" />{b.balance}</span></div>
      {family.rewards.length > 0 && <div className="qp-list" style={{ marginTop: 8 }}>{[...family.rewards].sort((a, z) => a.cost - z.cost).map((r) => { const can = b.balance >= r.cost; return <div key={r.id} className="qp-row">
        <Gift size={15} className="qp-faint" /><span className="qp-row-main"><span className="qp-row-title">{r.title}</span>{!can && <span style={{ display: "block", marginTop: 4 }}><QpBar value={b.balance / r.cost} tone="warn" /></span>}</span>
        <QpButton kind={can ? "main" : ""} disabled={!can} onClick={() => setCashing({ member: m, reward: r })}>{r.cost} <Star size={12} /></QpButton></div>; })}</div>}
    </QpCard>; })}</div>
    <QpSection title="Rewards">
      {family.rewards.length > 0 && <QpCard tight>{family.rewards.map((r) => <div key={r.id} className="qp-row"><Gift size={15} className="qp-faint" /><span className="qp-row-main"><span className="qp-row-title">{r.title}</span></span><span className="qp-muted" style={{ fontSize: 13 }}>{r.cost} stars</span>
        <QpButton kind="plain" label={`Remove ${r.title}`} onClick={() => setFamily((f) => ({ ...f, rewards: f.rewards.filter((x) => x.id !== r.id) }))}><Trash2 size={14} /></QpButton></div>)}</QpCard>}
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <input className="qp-field" style={{ flex: "2 1 180px" }} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Movie night, pick dinner, $5…" maxLength={80} aria-label="Reward" data-testid="chores-reward-title" />
        <input className="qp-field" style={{ flex: "1 1 90px" }} type="number" min={1} max={10000} value={cost} onChange={(e) => setCost(Number(e.target.value))} aria-label="Stars it costs" />
        <QpButton kind="main" type="submit" testId="chores-reward-add"><Plus size={14} />Add</QpButton>
      </form>
    </QpSection>
    {family.redemptions.length > 0 && <QpSection title="Recently earned"><QpCard tight>{family.redemptions.slice(-8).reverse().map((r) => <div key={r.id} className="qp-row"><QpAvatar name={memberOf(family, r.memberId)?.name || "?"} color={memberOf(family, r.memberId)?.color || "#787774"} size={24} /><span className="qp-row-main"><span className="qp-row-title">{r.title}</span><span className="qp-row-sub">{memberOf(family, r.memberId)?.name} · {shortDate(r.date, { month: "short", day: "numeric" })}</span></span><span className="qp-muted" style={{ fontSize: 12.5 }}>-{r.cost}</span></div>)}</QpCard></QpSection>}
    {cashing && <QpSheet title={`${cashing.reward.title} for ${cashing.member.name}?`} onClose={() => setCashing(null)}>
      <p className="qp-muted" style={{ margin: "0 0 14px" }}>That's {cashing.reward.cost} stars. {cashing.member.name} has {starBalance(family, cashing.member.id).balance}.</p>
      <div className="qp-grid is-2"><QpButton big wide onClick={() => setCashing(null)}>Not now</QpButton><QpButton big wide kind="main" onClick={cash} testId="chores-reward-cash"><Gift size={15} />Give it</QpButton></div>
    </QpSheet>}
  </div>;
}

/* ─── Add / edit: what, how often, who ─── */
function ChoreSheet({ draft: start, family, today, onClose, onSave, onDelete }: { draft: Draft; family: Family; today: string; onClose: () => void; onSave: (d: Draft) => void; onDelete?: () => void }) {
  const [d, setD] = useState(start);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const choice = choiceOf(d);
  const pickFreq = (id: string) => { const f = FREQ_CHOICES.find((x) => x.id === id)!.freq; set({ unit: f.unit, every: f.every, days: f.days ?? [], flex: !!f.flex }); };
  const canFlex = !["d", "wd", "we"].includes(choice);
  const submit = (e: FormEvent) => { e.preventDefault(); onSave(d); };
  const info = categoryOf(d.cat);
  const togglePerson = (id: string) => set({ rotation: d.rotation.includes(id) ? d.rotation.filter((x) => x !== id) : [...d.rotation, id] });
  return <QpSheet title={d.id ? "Edit chore" : d.title || "New chore"} onClose={onClose} wide testId="chore-sheet">
    <form onSubmit={submit} className="qp-form">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ display: "grid", placeItems: "center", width: 44, height: 44, borderRadius: 10, background: "var(--q-raised)", flex: "none" }}><ChoreGlyph c={{ title: d.title, cat: d.cat }} size={20} /></span>
        <input autoFocus={!d.title} required maxLength={120} value={d.title} onChange={(e) => set({ title: e.target.value })} className="qp-field" style={{ fontSize: 16, fontWeight: 600 }} placeholder="What needs doing?" aria-label="Chore" />
      </div>
      {!start.title && <QpField label="Room or area"><select value={d.cat} onChange={(e) => set({ cat: e.target.value })} className="qp-field"><option value="">My own</option>{CHORE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></QpField>}
      {info && start.title && <span className="qp-muted" style={{ fontSize: 13 }}>{info.name}</span>}

      <QpField label="How often"><div className="qp-chips">{FREQ_CHOICES.map((f) => <button type="button" key={f.id} className="qp-chip" onClick={() => pickFreq(f.id)} aria-pressed={choice === f.id} data-testid={`freq-${f.id}`}>{f.label}</button>)}
        <button type="button" className="qp-chip" onClick={() => set({ unit: d.unit, every: Math.max(2, d.every), flex: true })} aria-pressed={choice === "custom"}>Custom…</button></div>
        {choice === "custom" && <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>Every
          <input type="number" min={1} max={365} value={d.every} onChange={(e) => set({ every: Math.max(1, Math.min(365, Number(e.target.value) || 1)) })} className="qp-field" style={{ width: 80, textAlign: "center" }} aria-label="How many" />
          <select value={d.unit} onChange={(e) => set({ unit: e.target.value as ChoreUnit })} className="qp-field" style={{ width: 130 }} aria-label="Days, weeks or months"><option value="day">days</option><option value="week">weeks</option><option value="month">months</option></select></div>}
      </QpField>

      {canFlex && <QpCard raised><div className="qp-form">
        <QpChips value={d.flex ? "any" : "set"} options={[["any", "Any day"], ["set", "Set day"]]} onChange={(v) => (v === "any" ? set({ flex: true, days: [] }) : set({ flex: false, days: d.unit === "week" && !d.days.length ? [new Date(`${today}T12:00:00`).getDay()] : d.days }))} />
        <span className="qp-muted" style={{ fontSize: 13 }}>{d.flex ? "It stays on your list every day until you do it, then comes back next time round. Nothing piles up." : d.unit === "week" ? "Pick the days it's done on." : d.unit === "month" ? "It's due on the same date each time: pick the first one." : "It's due on a set rhythm from the first day."}</span>
        {!d.flex && d.unit === "week" && <div className="qp-chips">{DAY_NAMES.map((n, i) => { const on = d.days.includes(i); return <button type="button" key={n} className="qp-chip" aria-pressed={on} onClick={() => set({ days: on ? d.days.filter((x) => x !== i) : [...d.days, i].sort() })}>{n}</button>; })}</div>}
        {!d.flex && d.unit !== "week" && <QpField label="First time"><input type="date" value={d.start} onChange={(e) => set({ start: e.target.value || today })} className="qp-field" /></QpField>}
      </div></QpCard>}

      <div className="qp-grid is-2">
        <QpField label="Minutes it takes"><input type="number" min={1} max={600} value={d.mins} onChange={(e) => set({ mins: Number(e.target.value) })} className="qp-field" /></QpField>
        <QpField label="Stars each time"><input type="number" min={0} max={100} value={d.points} onChange={(e) => set({ points: Number(e.target.value) })} className="qp-field" /></QpField>
      </div>

      {family.members.length > 0 && <QpField label="Who does it">
        <QpChips value={d.mode} options={[["one", "Same person"], ["rotate", "Take turns weekly"]]} onChange={(m) => set({ mode: m })} />
        <div className="qp-chips" style={{ marginTop: 8 }}>
          {d.mode === "one" && <button type="button" className="qp-chip" aria-pressed={!d.memberId} onClick={() => set({ memberId: "" })}>Anyone</button>}
          {family.members.map((m) => { const on = d.mode === "one" ? d.memberId === m.id : d.rotation.includes(m.id); return <button key={m.id} type="button" className="qp-chip" aria-pressed={on} onClick={() => (d.mode === "one" ? set({ memberId: m.id }) : togglePerson(m.id))}>{d.mode === "rotate" && on ? `${d.rotation.indexOf(m.id) + 1}. ` : ""}{m.name}</button>; })}
        </div>
        {d.mode === "rotate" && <span className="qp-faint" style={{ fontSize: 12 }}>The turn moves to the next person each Sunday, in the order you tap them.</span>}
      </QpField>}

      <p className="qp-note is-ok">{freqLabel({ ...d, days: d.unit === "week" && !d.flex ? d.days : [] })} · {xpFor({ mins: d.mins })} XP each time · shows in your task list on the days it's due</p>

      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="qp-btn is-main is-big is-wide" data-testid="chore-save"><Check size={16} /> {d.id ? "Save" : "Add chore"}</button>
        {onDelete && <QpButton kind="danger" big onClick={onDelete} label="Delete chore" testId="chore-delete-open"><Trash2 size={16} /></QpButton>}
      </div>
    </form>
  </QpSheet>;
}

/* ─── Instead of scrolling: one chore per screen ─── */
function QuickSession({ family, today, tick, onClose }: { family: Family; today: string; tick: (c: Chore, d?: string) => void; onClose: () => void }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [queue, setQueue] = useState<Chore[]>([]);
  const [did, setDid] = useState<string[]>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [, setNow] = useState(0);
  const feed = useRef<SwipeFeedHandle>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearInterval(timer.current), []);
  const begin = (m: number) => {
    const q = quickQueue(family, today, m);
    setMinutes(m); setQueue(q); setDid([]); setStartedAt(Date.now());
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setNow(Date.now()), 1000);
    window.setTimeout(() => feed.current?.goTo(1), 60);
  };
  const close = () => { window.clearInterval(timer.current); onClose(); };
  const remain = minutes ? Math.max(0, minutes * 60 - Math.floor((Date.now() - startedAt) / 1000)) : 0;
  const gained = did.reduce((s, id) => s + xpFor(queue.find((c) => c.id === id)), 0);
  const finish = (c: Chore) => {
    if (did.includes(c.id)) return;
    tick(c);
    setDid((x) => [...x, c.id]);
    window.setTimeout(() => feed.current?.next(), 650);
  };
  // The session is a calm dark page, like the rest of the new look at night.
  const page = "flex h-full flex-col items-center justify-center px-7 text-center";
  const bg = { background: "#191919", color: "#e3e3e1", fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" } as const;
  const pick = <div className={page} style={bg}>
    <Zap size={48} strokeWidth={1.6} aria-hidden="true" style={{ color: "#e0a84a" }} />
    <h2 style={{ margin: "16px 0 0", fontSize: 30, fontWeight: 700, letterSpacing: "-.02em", color: "#fff" }}>How long have you got?</h2>
    <p style={{ margin: "8px 0 0", maxWidth: 300, fontSize: 14, color: "#9b9a97" }}>Pick a time. You'll swipe through your chores one at a time: done, swipe, done. It's the same thumb, just spent on your life.</p>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, width: "100%", maxWidth: 300, marginTop: 28 }}>{[5, 10, 15, 30].map((m) => <button key={m} type="button" onClick={() => begin(m)} data-testid={`session-${m}`} style={{ minHeight: 60, borderRadius: 12, background: "#262626", color: "#fff", fontSize: 18, fontWeight: 600 }}>{m} min</button>)}</div>
  </div>;

  const cards = queue.map((c) => {
    const info = categoryOf(c.cat), color = colorOf(c), isDone = did.includes(c.id) || !!choreDoneOn(family, c.id, today);
    return <div className={page} style={{ ...bg, background: `radial-gradient(90% 55% at 50% 18%, ${color}33, #191919 70%)` }}>
      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: ".12em", textTransform: "uppercase", color: "#9b9a97" }}>{info ? info.name : "Chore"}</p>
      <div style={{ marginTop: 24, transition: "transform .5s", transform: isDone ? "scale(1.1)" : undefined }} aria-hidden="true">{isDone ? <CheckCircle2 size={96} strokeWidth={1.5} style={{ color: "#6aae8a" }} /> : <ChoreGlyph c={c} size={96} color="#fff" />}</div>
      <h2 style={{ margin: "24px 0 0", fontSize: 32, fontWeight: 700, lineHeight: 1.15, color: "#fff" }}>{c.title}</h2>
      <p style={{ margin: "10px 0 0", fontSize: 14, color: "#9b9a97" }}>{mins(c.mins || 10)} · {freqLabel(c)} · +{xpFor(c)} XP</p>
      <button type="button" onClick={() => finish(c)} disabled={isDone} style={{ marginTop: 36, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 56, width: "100%", maxWidth: 300, borderRadius: 999, fontSize: 17, fontWeight: 600, background: isDone ? "#6aae8a" : "#fff", color: "#191919" }}>
        <Check size={20} strokeWidth={3} /> {isDone ? `Done · +${xpFor(c)} XP` : "Done"}</button>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: "max(1.5rem, env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", alignItems: "center", color: "#7f7e7b" }}><ChevronUp className="animate-bounce" size={20} /><span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".1em", textTransform: "uppercase" }}>Swipe up {isDone ? "for the next one" : "to skip"}</span></div>
    </div>;
  });

  const st = streak(family, today);
  const end = <div className={page} style={bg}>
    {did.length ? <Trophy size={72} strokeWidth={1.6} aria-hidden="true" style={{ color: "#e0a84a" }} /> : <Sprout size={72} strokeWidth={1.6} aria-hidden="true" style={{ color: "#6aae8a" }} />}
    <h2 style={{ margin: "20px 0 0", fontSize: 30, fontWeight: 700, color: "#fff" }}>{did.length ? `${did.length} chore${did.length === 1 ? "" : "s"} done` : queue.length ? "No worries" : "You're all caught up"}</h2>
    <p style={{ margin: "10px 0 0", maxWidth: 300, fontSize: 14, color: "#9b9a97" }}>{did.length ? `+${gained} XP and a ${Math.max(1, st.days)}-day streak. That's time you took back from the scroll. Your home (and your head) will feel it.` : queue.length ? "Every swipe counts as a look. Come back when you have a minute." : "Nothing's due and nothing's stale. Enjoy it, you earned the rest."}</p>
    <button type="button" onClick={close} style={{ marginTop: 36, minHeight: 52, width: "100%", maxWidth: 300, borderRadius: 999, background: "#fff", color: "#191919", fontSize: 17, fontWeight: 600 }}>Finish</button>
  </div>;

  const pages = minutes === null ? [pick] : [pick, ...cards, end];
  const top = minutes !== null ? <div style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 999, padding: "8px 14px", background: "rgba(0,0,0,.4)", fontSize: 14, fontWeight: 600, color: "#fff" }}><Timer size={15} />{Math.floor(remain / 60)}:{String(remain % 60).padStart(2, "0")}<span style={{ opacity: 0.5 }}>·</span>{did.length}/{queue.length}</div> : null;
  return <SwipeFeed ref={feed} pages={pages} onClose={close} top={top} label="Chores, one at a time"
    onIndex={(i) => { if (minutes !== null && i === pages.length - 1 && did.length) confetti(); }} />;
}
