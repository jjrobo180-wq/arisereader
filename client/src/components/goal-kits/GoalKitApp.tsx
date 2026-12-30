// The ten goal plugins (the owner, Dec 29, 2026: "10 different minimalistic premium no emoji type plugins with normal
// black and white font/background with tons of features"): Yearly Goals, Savings Goals, Habit Goals, Reading Goals,
// Fitness Goals, OKRs, Milestone Goals, Bucket List, Deadline Goals and Life Wheel. One app, ten kinds: each has its
// own Home, numbers, detail page and fields, and its own saved data (app data "goals-<kind>", on every device). Opened
// full screen over the hub (#/pro?app=goals-<kind>, pages/ProApps.tsx) in every hub. Rules: shared/goalKits.ts.
// Look: goalKits.css (black, white and greys; day and night follow the hub).
import "./goalKits.css";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAppData } from "@/lib/cloudDocs";
import { haptic } from "@/lib/haptics";
import { lockPageScroll } from "@/lib/scrollLock";
import { copyText, newId } from "@/components/premium-kit/kit";
import {
  GOAL_KIND_INFO, WHEN_LABEL, bestOf, blankItem, changeOver, cleanGoalKit, currentValue, dayOf, daysBetween, doneOn, dueWord, fmtValue, habitDays, isDate,
  keyResults, krScore, lateSteps, latestRating, localToday, moveStep, nextQuarter, nextStep, noEmoji, objectiveScore, objectivesIn, paceOf, pagesRead, pct,
  pickOne, progressOf, projectedDate, quarterOf, quarterRange, rateOver, readingYear, scoreWord, shortDay, streaks, toCsv, wheelSummary,
  type GoalItem, type GoalKind, type GoalKitData, type Shelf, type When,
} from "@shared/goalKits";
import { Bar, Chart, GkSheet, HabitGrid, I, Icon, Wheel, useGkToast } from "./parts";

type View = { kind: "home" } | { kind: "item"; id: string } | { kind: "reviews" };
type SheetState =
  | { kind: "edit"; item: GoalItem; isNew: boolean }
  | { kind: "log"; id: string; sign: 1 | -1 }
  | { kind: "review" } | { kind: "word" } | { kind: "books" } | { kind: "rate" }
  | { kind: "memory"; id: string }
  | null;
type Filter = "active" | "done" | "all";
type Sort = "due" | "progress" | "name" | "new";

export default function GoalKitApp({ kind, onClose, inline }: { kind: GoalKind; onClose?: () => void; inline?: boolean }) {
  useEffect(() => (inline ? undefined : lockPageScroll({ fixed: true })), [inline]);
  const body = <GoalKit key={kind} kind={kind} onClose={onClose} />;
  if (inline || typeof document === "undefined") return body;
  return createPortal(body, document.body);
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const round = (n: number) => (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
/** What it takes each day: "2 practice tests a day", or for steps "3 steps left". */
const dailyWord = (kind: GoalKind, g: GoalItem, today: string) => {
  if (g.track === "steps") { const left = g.steps.filter((s) => !s.done).length; return left ? `${left} step${left === 1 ? "" : "s"} left` : ""; }
  const pd = paceOf(kind, g, today).perDay;
  return pd ? `${round(pd)}${g.unit ? ` ${g.unit}` : ""} a day to make it` : "";
};
const paceWord = (s: string) => (s === "ahead" ? "Ahead" : s === "on-track" ? "On track" : s === "behind" ? "Behind" : "");

function GoalKit({ kind, onClose }: { kind: GoalKind; onClose?: () => void }) {
  const info = GOAL_KIND_INFO[kind];
  const clean = useMemo(() => cleanGoalKit(kind), [kind]);
  const { data, setData } = useAppData<GoalKitData>(`goals-${kind}`, clean);
  const today = localToday();
  const [view, setView] = useState<View>({ kind: "home" });
  const [sheet, setSheet] = useState<SheetState>(null);
  const [filter, setFilter] = useState<Filter>("active");
  const [sort, setSort] = useState<Sort>("due");
  const [q, setQ] = useState("");
  const [year, setYear] = useState(today.slice(0, 4));
  const [quarter, setQuarter] = useState(quarterOf(today));
  const [shelf, setShelf] = useState<Shelf>("reading");
  const [when, setWhen] = useState<When | "done">("year");
  const [nudge, setNudge] = useState(0);
  const [deleteArmed, setDeleteArmed] = useState("");
  const { say, node: toast } = useGkToast();

  const go = (v: View) => { haptic("light"); setView(v); document.querySelector(".gk-root")?.scrollTo({ top: 0 }); };
  const update = (itemId: string, fn: (g: GoalItem) => GoalItem) => setData((d) => ({ ...d, items: d.items.map((g) => (g.id === itemId ? fn(g) : g)) }));
  const saveItem = (g: GoalItem, isNew: boolean) => {
    setData((d) => ({ ...d, items: isNew ? [...d.items, g] : d.items.map((x) => (x.id === g.id ? g : x)) }));
    say(isNew ? (g.parentId ? "Key result added" : kind === "wheel" ? "Goal added" : `${cap(info.noun)} added`) : "Saved");
  };
  const remove = (itemId: string) => {
    setData((d) => ({ ...d, items: d.items.filter((g) => g.id !== itemId && g.parentId !== itemId) }));
    go({ kind: "home" }); say("Deleted");
  };
  const finish = (g: GoalItem, done: boolean) => {
    haptic(done ? "success" : "light");
    update(g.id, (x) => ({ ...x, status: done ? "done" : "active", doneAt: done ? today : "", shelf: kind === "reading" ? (done ? "read" : "reading") : x.shelf }));
    say(done ? (kind === "reading" ? "Finished" : kind === "bucket" ? "Done. Add a memory of it." : "Marked done") : "Opened again");
    if (done && kind === "bucket") setSheet({ kind: "memory", id: g.id });
  };
  const toggleDay = (g: GoalItem, d: string) => {
    haptic("light");
    update(g.id, (x) => doneOn(x, d) ? { ...x, entries: x.entries.filter((e) => e.date !== d) } : { ...x, entries: [...x.entries, { id: newId(), date: d, value: 1, note: "" }].sort((a, b) => (a.date < b.date ? -1 : 1)) });
  };
  const addNew = (over: Partial<GoalItem> = {}) => {
    const base = blankItem(kind, newId(), today, kind === "yearly" ? { period: year, due: `${year}-12-31` } : kind === "okrs" ? { period: quarter, due: quarterRange(quarter)[1] } : kind === "reading" ? { shelf: shelf } : kind === "bucket" && when !== "done" ? { when } : {});
    setSheet({ kind: "edit", item: { ...base, ...over }, isNew: true });
  };
  const exportCsv = async () => { const ok = await copyText(toCsv(kind, data, today)); say(ok ? "Copied as a table. Paste it into a sheet." : "Couldn't copy"); };

  const item = view.kind === "item" ? data.items.find((g) => g.id === view.id) : undefined;
  useEffect(() => { if (view.kind === "item" && !item) setView({ kind: "home" }); }, [view, item]);

  // ─── The list, filtered, searched and sorted ───────────────────────────────
  const scoped = data.items.filter((g) => !g.parentId && (kind !== "yearly" || g.period === year) && (kind !== "okrs" || g.period === quarter));
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    // Reading Goals and the Bucket List sort by shelf and by when (Done is one of them), so they have no Active filter.
    const f: Filter = kind === "reading" || kind === "bucket" ? "all" : filter;
    const list = scoped.filter((g) => (f === "all" || (f === "done" ? g.status === "done" : g.status !== "done"))
      && (!needle || `${g.title} ${g.why} ${g.area} ${g.author} ${g.place}`.toLowerCase().includes(needle)));
    const by: Record<Sort, (a: GoalItem, b: GoalItem) => number> = {
      due: (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || a.title.localeCompare(b.title),
      progress: (a, b) => progressOf(kind, b, today) - progressOf(kind, a, today),
      name: (a, b) => a.title.localeCompare(b.title),
      new: (a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    };
    return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || by[sort](a, b));
  }, [scoped, filter, q, sort, kind, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Pieces ────────────────────────────────────────────────────────────────
  const top = (back: boolean, right?: ReactNode) => <div className="gk-top">
    <button type="button" className="gk-round" onClick={() => (back ? go({ kind: "home" }) : onClose?.())} aria-label={back ? `Back to ${info.name}` : `Close ${info.name}`} data-testid={back ? "gk-back" : "gk-close"}>
      <Icon d={back ? I.back : I.close} />
    </button>
    <div className="gk-top-acts">{right}</div>
  </div>;
  const stats = (list: [ReactNode, string][]) => <div className="gk-stats" data-testid="gk-stats">{list.map(([n, l], i) => <div key={i} className="gk-stat"><p className="gk-stat-n">{n}</p><p className="gk-stat-l">{l}</p></div>)}</div>;
  const seg = <T extends string>(value: T, options: [T, string][], set: (v: T) => void, label: string) => <div className="gk-seg" role="group" aria-label={label}>
    {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => { haptic("light"); set(v); }}>{l}</button>)}
  </div>;
  const switcher = (name: string, prev: () => void, next: () => void, label: string) => <div className="gk-switch">
    <button type="button" className="gk-round" onClick={prev} aria-label={`Previous ${label}`}><Icon d={I.left} /></button>
    <span className="gk-switch-name" aria-live="polite">{name}</span>
    <button type="button" className="gk-round" onClick={next} aria-label={`Next ${label}`}><Icon d={I.right} /></button>
  </div>;
  const tools = scoped.length > 0 && <>
    {kind !== "bucket" && kind !== "reading" && seg(filter, [["active", "Active"], ["done", "Done"], ["all", "All"]], setFilter, "Show")}
    <div className="gk-tools">
      <label className="gk-search"><Icon d={I.search} size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${info.nouns}`} aria-label={`Search ${info.nouns}`} enterKeyHint="search" data-testid="gk-search" /></label>
      <select className="gk-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
        <option value="due">By date</option><option value="progress">By progress</option><option value="name">By name</option><option value="new">Newest</option>
      </select>
    </div>
  </>;

  const rowMeta = (g: GoalItem): { n: ReactNode; meta: ReactNode } => {
    const p = progressOf(kind, g, today); const pace = paceOf(kind, g, today); const now = currentValue(kind, g);
    const paused = g.status === "paused" ? "Paused · " : "";
    switch (kind) {
      case "savings": {
        const proj = projectedDate(kind, g, today);
        return { n: fmtValue(now, "$"), meta: `${paused}of ${fmtValue(g.target, "$")}${pace.perMonth && pace.perMonth > 0 ? ` · ${fmtValue(pace.perMonth, "$")} a month to make ${shortDay(g.due)}` : proj ? ` · on pace for ${shortDay(proj, true)}` : ""}` };
      }
      case "reading": return { n: g.shelf === "read" ? (g.rating ? `${g.rating} of 5` : "Read") : g.pages ? pct(p) : "", meta: [g.author, g.shelf === "read" ? (g.doneAt ? `Finished ${shortDay(g.doneAt)}` : "") : g.pages ? `${pagesRead(g).toLocaleString()} of ${g.pages.toLocaleString()} pages` : "", g.area].filter(Boolean).join(" · ") };
      case "fitness": {
        const c = changeOver(g.entries, today, 30);
        return { n: fmtValue(now, g.unit), meta: `${paused}Target ${fmtValue(g.target, g.unit)}${c !== null ? ` · ${c > 0 ? "+" : ""}${fmtValue(c, g.unit)} in 30 days` : ""}` };
      }
      case "milestones": {
        const nx = nextStep(g); const late = lateSteps(g, today).length;
        return { n: g.steps.length ? `${g.steps.filter((s) => s.done).length}/${g.steps.length}` : "", meta: g.status === "done" ? `Done ${shortDay(g.doneAt)}` : `${paused}${nx ? `Next: ${nx.title}${nx.due ? `, ${shortDay(nx.due)}` : ""}` : "No milestones yet"}${late ? ` · ${late} late` : ""}` };
      }
      case "bucket": return { n: "", meta: g.status === "done" ? `Done ${shortDay(g.doneAt, true)}${g.place ? ` · ${g.place}` : ""}` : [g.area, g.place, WHEN_LABEL[g.when]].filter(Boolean).join(" · ") };
      case "deadlines": { const w = dailyWord(kind, g, today); return { n: g.status === "done" ? "Done" : dueWord(g.due, today), meta: g.status === "done" ? `Done ${shortDay(g.doneAt)}` : `${paused}${shortDay(g.due, true)}${w ? ` · ${w}` : ""}` }; }
      default: return { n: pct(p), meta: g.status === "done" ? `Done ${shortDay(g.doneAt)}` : `${paused}${g.area}${g.track === "number" ? ` · ${fmtValue(now, g.unit)} of ${fmtValue(g.target, g.unit)}` : g.steps.length ? ` · ${g.steps.filter((s) => s.done).length} of ${g.steps.length} steps` : ""}${g.due ? ` · ${dueWord(g.due, today)}` : ""}${pace.status !== "none" ? ` · ${paceWord(pace.status)}` : ""}` };
    }
  };
  const row = (g: GoalItem) => {
    const { n, meta } = rowMeta(g); const pace = paceOf(kind, g, today);
    return <li key={g.id}><button type="button" className="gk-item" onClick={() => go({ kind: "item", id: g.id })} data-testid="gk-item">
      <span className="gk-item-top"><span className={`gk-item-title ${g.status === "done" && kind !== "reading" && kind !== "bucket" ? "gk-done" : ""}`}>{g.pinned && <span className="gk-pin">Pinned</span>}{g.title}</span>{n && <span className="gk-item-n">{n}</span>}</span>
      {kind !== "bucket" && g.status !== "done" && <Bar value={progressOf(kind, g, today)} mark={pace.status !== "none" ? pace.expected : undefined} />}
      {meta && <span className="gk-item-meta">{meta}</span>}
    </button></li>;
  };
  const list = (items: GoalItem[], title?: string, right?: ReactNode) => items.length ? <>
    {title && <p className="gk-section"><span>{title}</span><span>{right}</span></p>}
    <ul className="gk-list" data-testid="gk-list">{items.map(row)}</ul>
  </> : null;
  const addButton = (label = info.add, over?: Partial<GoalItem>) => <button type="button" className="gk-primary gk-add" onClick={() => addNew(over)} data-testid="gk-add"><Icon d={I.plus} size={17} />{label}</button>;
  const foot = <div className="gk-foot">
    <button type="button" className="gk-pill" onClick={() => go({ kind: "reviews" })} data-testid="gk-reviews">Reviews{data.reviews.length ? ` · ${data.reviews.length}` : ""}</button>
    {data.items.length > 0 && <button type="button" className="gk-pill" onClick={exportCsv} data-testid="gk-export">Copy as a table</button>}
  </div>;
  const empty = (text = info.empty) => <p className="gk-empty" data-testid="gk-empty">{q.trim() ? `Nothing matches “${q.trim()}”.` : text}</p>;

  // ─── Home, kind by kind ────────────────────────────────────────────────────
  const home = (): ReactNode => {
    const active = scoped.filter((g) => g.status !== "done");
    const done = scoped.filter((g) => g.status === "done");
    const avg = active.length ? active.reduce((s, g) => s + progressOf(kind, g, today), 0) / active.length : 0;
    const head = (sub?: string) => <>{top(false)}<p className="gk-kicker">Goals</p><h1 className="gk-h1">{info.title ?? info.name}</h1>{sub && <p className="gk-sub">{sub}</p>}</>;
    switch (kind) {
      case "yearly": {
        const start = `${year}-01-01`, end = `${year}-12-31`;
        const yearGone = today < start ? 0 : today > end ? 1 : (daysBetween(start, today) + 1) / (daysBetween(start, end) + 1);
        const inYear = (g: GoalItem) => isDate(g.due) && g.due.slice(0, 4) === year;
        const byQ = [1, 2, 3, 4].map((n) => ({ n, items: shown.filter((g) => inYear(g) && Number(quarterOf(g.due).slice(-1)) === n) }));
        const anyTime = shown.filter((g) => !inYear(g));
        return <>
          {head()}
          {switcher(year, () => setYear(String(Number(year) - 1)), () => setYear(String(Number(year) + 1)), "year")}
          <button type="button" className="gk-hero" onClick={() => setSheet({ kind: "word" })} data-testid="gk-word">
            <p className="gk-hero-label">Word for {year}</p>
            <p className="gk-hero-word">{data.words[year] || "Pick a word"}</p>
            <p className="gk-hero-line">{pct(yearGone)} of the year is gone. Your goals are {pct(avg)} of the way there{active.length ? (avg >= yearGone - 0.05 ? ": on pace." : ": behind the calendar.") : "."}</p>
            <Bar value={avg} mark={yearGone} big />
          </button>
          {stats([[`${done.length}/${scoped.length}`, "goals done"], [pct(avg), "average progress"], [active.filter((g) => paceOf(kind, g, today).status === "behind").length, "behind the calendar"]])}
          {tools}
          {byQ.map((x) => list(x.items, `Quarter ${x.n}`, `${x.items.length}`))}
          {list(anyTime, "Any time this year")}
          {!shown.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "savings": {
        const saved = scoped.reduce((s, g) => s + currentValue(kind, g), 0);
        const goal = scoped.reduce((s, g) => s + g.target, 0);
        const monthly = active.reduce((s, g) => s + (paceOf(kind, g, today).perMonth ?? 0), 0);
        const deposits = scoped.flatMap((g) => g.entries).filter((e) => e.date.slice(0, 7) === today.slice(0, 7)).reduce((s, e) => s + e.value, 0);
        return <>
          {head()}
          <div className="gk-hero" data-testid="gk-total">
            <p className="gk-hero-label">Saved across every fund</p>
            <p className="gk-hero-big">{fmtValue(saved, "$")}<small>of {fmtValue(goal, "$")}</small></p>
            <Bar value={goal ? saved / goal : 0} big />
          </div>
          {stats([[fmtValue(monthly, "$"), "a month to make every date"], [fmtValue(deposits, "$"), "saved this month"], [`${done.length}/${scoped.length}`, "funds filled"]])}
          {tools}
          {list(shown)}
          {!shown.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "habits": {
        const todayDone = active.filter((g) => doneOn(g, today)).length;
        const best = Math.max(0, ...active.map((g) => streaks(g, today).current));
        const rate = active.length ? active.reduce((s, g) => s + rateOver(g, today, 30), 0) / active.length : 0;
        return <>
          {head(new Date(today + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))}
          {stats([[`${todayDone}/${active.filter((g) => g.status === "active").length}`, "done today"], [best, "longest streak going"], [pct(rate), "of the last 30 days"]])}
          {tools}
          {shown.length ? <ul className="gk-list" data-testid="gk-list">{shown.map((g) => {
            const s = streaks(g, today); const on = doneOn(g, today);
            return <li key={g.id} className="gk-habit">
              <button type="button" className="gk-check" aria-pressed={on} aria-label={`${g.title}: ${on ? "done today" : "not done today"}`} disabled={g.status === "done"} onClick={() => toggleDay(g, today)} data-testid="gk-check"><Icon d={I.check} w={2.6} /></button>
              <div className="gk-habit-words"><button type="button" onClick={() => go({ kind: "item", id: g.id })} data-testid="gk-item">
                <span className={`gk-item-title ${g.status === "done" ? "gk-done" : ""}`}>{g.pinned && <span className="gk-pin">Pinned</span>}{g.title}</span>
                <span className="gk-item-meta" style={{ display: "block", marginTop: 3 }}>{g.status === "paused" ? "Paused · " : ""}{s.current ? `${plural(s.current, s.unit)} in a row` : "No streak yet"} · {g.perWeek >= 7 ? "Every day" : `${g.perWeek} times a week`} · {habitDays(g).length} of {g.target} days</span>
              </button></div>
            </li>;
          })}</ul> : empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "reading": {
        const goal = data.bookGoals[year] || 0;
        const y = readingYear(data.items, year, goal, today);
        const onShelf = shown.filter((b) => b.shelf === shelf);
        return <>
          {head()}
          {switcher(year, () => setYear(String(Number(year) - 1)), () => setYear(String(Number(year) + 1)), "year")}
          <button type="button" className="gk-hero" onClick={() => setSheet({ kind: "books" })} data-testid="gk-book-goal">
            <p className="gk-hero-label">{year} reading goal</p>
            <p className="gk-hero-big">{y.read}<small>{goal ? `of ${plural(goal, "book")}` : "books read · set a goal"}</small></p>
            {goal > 0 && <p className="gk-hero-line">{y.ahead > 0 ? `${plural(y.ahead, "book")} ahead of schedule.` : y.ahead < 0 ? `${plural(-y.ahead, "book")} behind schedule.` : "Right on schedule."}</p>}
            {goal > 0 && <Bar value={y.read / goal} mark={goal ? y.expected / goal : 0} big />}
          </button>
          {stats([[y.pages.toLocaleString(), `pages in ${year}`], [data.items.filter((b) => b.shelf === "reading").length, "reading now"], [y.avgRating ? `${round(y.avgRating)}/5` : "–", "average rating"]])}
          {seg(shelf, [["reading", "Reading"], ["want", "Want to read"], ["read", "Read"]], setShelf, "Shelf")}
          {tools}
          {list(onShelf)}
          {!onShelf.length && empty(shelf === "read" ? "No finished books yet." : shelf === "want" ? "Nothing on your list yet." : info.empty)}
          {addButton()}
          {foot}
        </>;
      }
      case "fitness": {
        const logged = data.items.flatMap((g) => g.entries).filter((e) => e.date >= dayOf(Date.parse(today) - 6 * 86400000)).length;
        const reached = done.length + active.filter((g) => progressOf(kind, g) >= 1).length;
        return <>
          {head()}
          {stats([[active.length, "goals going"], [logged, "logged this week"], [reached, "targets reached"]])}
          {tools}
          {list(shown)}
          {!shown.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "okrs": {
        const objs = objectivesIn(data.items, quarter).filter((o) => shown.some((s) => s.id === o.id));
        const scores = objectivesIn(data.items, quarter).map((o) => objectiveScore(data.items, o.id));
        const avgScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
        const krs = objectivesIn(data.items, quarter).flatMap((o) => keyResults(data.items, o.id));
        const [qs, qe] = quarterRange(quarter);
        const gone = today < qs ? 0 : today > qe ? 1 : (daysBetween(qs, today) + 1) / (daysBetween(qs, qe) + 1);
        return <>
          {head()}
          {switcher(quarter.replace("-", " "), () => setQuarter(nextQuarter(quarter, -1)), () => setQuarter(nextQuarter(quarter, 1)), "quarter")}
          <div className="gk-hero" data-testid="gk-quarter">
            <p className="gk-hero-label">Quarter score</p>
            <p className="gk-hero-big">{avgScore.toFixed(2)}<small>{scores.length ? scoreWord(avgScore) : "No objectives yet"}</small></p>
            <p className="gk-hero-line">{pct(gone)} of the quarter is gone. 0.7 or more is a strong quarter.</p>
            <Bar value={avgScore} mark={gone} big />
          </div>
          {stats([[scores.length, "objectives"], [krs.length, "key results"], [krs.length ? `${round(krs.reduce((s, k) => s + k.confidence, 0) / krs.length)}/10` : "–", "average confidence"]])}
          {tools}
          {objs.map((o) => {
            const sc = objectiveScore(data.items, o.id); const ks = keyResults(data.items, o.id);
            return <section key={o.id} style={{ marginTop: 26 }} data-testid="gk-objective">
              <button type="button" className="gk-item" style={{ paddingBottom: 4 }} onClick={() => go({ kind: "item", id: o.id })} data-testid="gk-item">
                <span className="gk-item-top"><span className={`gk-item-title ${o.status === "done" ? "gk-done" : ""}`} style={{ fontSize: 19 }}>{o.title}</span><span className="gk-item-n">{sc.toFixed(2)}</span></span>
                <span className="gk-item-meta">{o.area} · {plural(ks.length, "key result")} · {scoreWord(sc)}</span>
              </button>
              {ks.map((k) => <div key={k.id} className="gk-kr">
                <div className="gk-kr-top"><span className="gk-kr-name">{k.title}</span><span className="gk-kr-score">{krScore(k).toFixed(1)}</span></div>
                <Bar value={progressOf(kind, k)} mark={gone} />
                <p className="gk-kr-meta"><span>{fmtValue(currentValue(kind, k), k.unit)} of {fmtValue(k.target, k.unit)} · confidence {k.confidence}/10</span><button type="button" className="gk-pill" style={{ height: 28 }} onClick={() => setSheet({ kind: "log", id: k.id, sign: 1 })} data-testid="gk-checkin">Check in</button></p>
              </div>)}
            </section>;
          })}
          {!objs.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "milestones": {
        const upcoming = active.flatMap((g) => g.steps.filter((s) => !s.done).slice(0, 1).map((s) => ({ g, s }))).sort((a, b) => (a.s.due || "9999").localeCompare(b.s.due || "9999"));
        const late = active.reduce((n, g) => n + lateSteps(g, today).length, 0);
        const all = active.reduce((n, g) => n + g.steps.length, 0); const fin = active.reduce((n, g) => n + g.steps.filter((s) => s.done).length, 0);
        return <>
          {head()}
          {stats([[`${fin}/${all}`, "milestones done"], [late, "late"], [`${done.length}`, "goals finished"]])}
          {upcoming.length > 0 && <>
            <p className="gk-section"><span>Up next</span></p>
            <ul className="gk-list">{upcoming.slice(0, 5).map(({ g, s }) => <li key={s.id} className="gk-habit">
              <button type="button" className="gk-check gk-check-sm" aria-pressed={false} aria-label={`Mark ${s.title} done`} onClick={() => { haptic("light"); update(g.id, (x) => ({ ...x, steps: x.steps.map((y) => (y.id === s.id ? { ...y, done: true, doneAt: today } : y)) })); say("Milestone done"); }} data-testid="gk-next-done"><Icon d={I.check} size={14} w={2.8} /></button>
              <div className="gk-habit-words"><button type="button" onClick={() => go({ kind: "item", id: g.id })}><span className="gk-item-title" style={{ fontSize: 15 }}>{s.title}</span><span className="gk-item-meta" style={{ display: "block", marginTop: 2 }}>{g.title}{s.due ? ` · ${dueWord(s.due, today)}` : ""}</span></button></div>
            </li>)}</ul>
          </>}
          {tools}
          {list(shown, upcoming.length ? "Goals" : undefined)}
          {!shown.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "bucket": {
        const pick = pickOne(data.items, today, nudge);
        const thisYear = scoped.filter((g) => g.when === "year");
        const listFor = when === "done" ? shown.filter((g) => g.status === "done") : shown.filter((g) => g.status !== "done" && g.when === when);
        return <>
          {head()}
          {stats([[`${done.length}/${scoped.length}`, "done"], [`${thisYear.filter((g) => g.status === "done").length}/${thisYear.length}`, "this year's done"], [new Set(scoped.filter((g) => g.place).map((g) => g.place.toLowerCase())).size, "places"]])}
          {pick && <div className="gk-hero" data-testid="gk-pick">
            <p className="gk-hero-label">Pick one for me</p>
            <p className="gk-hero-word" style={{ fontSize: 24 }}>{pick.title}</p>
            <p className="gk-hero-line">{[pick.area, pick.place, WHEN_LABEL[pick.when]].filter(Boolean).join(" · ")}</p>
            <div className="gk-pills"><button type="button" className="gk-pill" aria-pressed onClick={() => go({ kind: "item", id: pick.id })}>Open it</button><button type="button" className="gk-pill" onClick={() => setNudge((n) => n + 1)} data-testid="gk-pick-again">Another</button></div>
          </div>}
          {seg(when, [["year", "This year"], ["five", "5 years"], ["someday", "Someday"], ["done", "Done"]], setWhen, "When")}
          {tools}
          {list(listFor)}
          {!listFor.length && empty(when === "done" ? "Nothing done yet. It's coming." : info.empty)}
          {addButton()}
          {foot}
        </>;
      }
      case "deadlines": {
        const open = active.filter((g) => isDate(g.due)).sort((a, b) => a.due.localeCompare(b.due));
        const next = open[0];
        const lateList = shown.filter((g) => g.status !== "done" && g.due && g.due < today);
        const week = shown.filter((g) => g.status !== "done" && g.due >= today && daysBetween(today, g.due) <= 7);
        const later = shown.filter((g) => g.status !== "done" && (!g.due || daysBetween(today, g.due) > 7));
        return <>
          {head()}
          {next && <button type="button" className="gk-hero" onClick={() => go({ kind: "item", id: next.id })} data-testid="gk-next">
            <p className="gk-hero-label">Next deadline · {next.title}</p>
            <p className="gk-hero-big gk-count">{Math.abs(daysBetween(today, next.due))}<small>{daysBetween(today, next.due) < 0 ? "days late" : daysBetween(today, next.due) === 1 ? "day left" : "days left"}</small></p>
            <p className="gk-hero-line">{shortDay(next.due, true)}{dailyWord(kind, next, today) ? ` · ${dailyWord(kind, next, today)}` : ""}</p>
            <Bar value={progressOf(kind, next)} mark={paceOf(kind, next, today).expected} big />
          </button>}
          {stats([[lateList.length, "late"], [week.length, "due this week"], [done.length, "made it"]])}
          {tools}
          {filter === "done" ? list(shown) : <>{list(lateList, "Late")}{list(week, "This week")}{list(later, "Later")}{filter === "all" && list(shown.filter((g) => g.status === "done"), "Done")}</>}
          {!shown.length && empty()}
          {addButton()}
          {foot}
        </>;
      }
      case "wheel": {
        const last = latestRating(data); const prev = data.ratings.length > 1 ? data.ratings[data.ratings.length - 2] : null;
        const sum = wheelSummary(data);
        return <>
          {head(last ? `Last rated ${shortDay(last.date, true)}` : "Rate each part of your life from 1 to 10. Be honest: nobody else sees it.")}
          {last ? <>
            <Wheel scores={last.scores} before={prev?.scores} />
            {stats([[`${sum.average}`, "average out of 10"], [sum.lowest.join(", "), "lowest: grow this"], [data.ratings.length, data.ratings.length === 1 ? "rating" : "ratings"]])}
          </> : <Wheel scores={{}} />}
          <button type="button" className="gk-primary gk-add" onClick={() => setSheet({ kind: "rate" })} data-testid="gk-rate">{last ? (daysBetween(last.date, today) >= 28 ? "Time to rate again" : "Rate again") : "Rate my life"}</button>
          <p className="gk-section"><span>Parts of life</span><span>{prev ? "Change" : ""}</span></p>
          <ul className="gk-areas" data-testid="gk-areas">{info.areas.map((a) => {
            const goal = data.items.find((g) => g.area === a && g.status !== "done");
            const ch = sum.change[a];
            return <li key={a}><button type="button" onClick={() => (goal ? go({ kind: "item", id: goal.id }) : addNew({ area: a, title: "" }))} data-testid="gk-area">
              <span className="gk-area-name">{a}<span className="gk-area-goal">{goal ? goal.title : "Set a goal"}</span></span>
              <span className="gk-area-change">{ch ? `${ch > 0 ? "+" : ""}${ch}` : ""}</span>
              <span className="gk-area-score">{last?.scores[a] ?? "–"}</span>
            </button></li>;
          })}</ul>
          {data.ratings.length > 1 && <>
            <p className="gk-section"><span>Average over time</span></p>
            <Chart entries={data.ratings.map((r) => ({ id: r.id, date: r.date, value: Object.values(r.scores).reduce((s, n) => s + n, 0) / Object.values(r.scores).length, note: "" }))} target={10} label="Your average rating over time" />
          </>}
          {foot}
        </>;
      }
    }
  };

  // ─── One goal ──────────────────────────────────────────────────────────────
  const detail = (g: GoalItem): ReactNode => {
    const p = progressOf(kind, g, today); const pace = paceOf(kind, g, today); const now = currentValue(kind, g);
    const krs = kind === "okrs" ? keyResults(data.items, g.id) : [];
    const parent = g.parentId ? data.items.find((x) => x.id === g.parentId) : undefined;
    const fact = (l: string, v: ReactNode) => <div className="gk-fact"><p className="gk-fact-l">{l}</p><p className="gk-fact-v">{v}</p></div>;
    const unitWord = g.track === "steps" ? "steps" : g.track === "habit" ? "days" : g.unit;
    const paceLine = pace.status !== "none" && g.status !== "done" && <p className="gk-pace" data-testid="gk-pace">
      <b>{paceWord(pace.status)}.</b> {pct(pace.actual)} done, {pct(pace.expected)} of the time gone.{g.track === "steps" ? (g.steps.some((s) => !s.done) ? <> To make {shortDay(g.due)}: <b>{plural(g.steps.filter((s) => !s.done).length, "step")} left</b>{(pace.daysLeft ?? 0) > 0 ? `, ${plural(pace.daysLeft ?? 0, "day")} to go.` : ", and the date has passed."}</> : null) : (pace.daysLeft ?? 0) < 0 ? <> The date has passed: move it, or finish strong.</> : pace.perWeek && pace.perWeek > 0 ? <> To make {shortDay(g.due)}: <b>{kind === "savings" ? `${fmtValue(pace.perMonth ?? 0, "$")} a month` : `${round(pace.perWeek)}${unitWord ? ` ${unitWord}` : ""} a week`}</b>{kind !== "savings" && pace.perDay ? `, about ${round(pace.perDay)} a day` : ""}.</> : null}
    </p>;
    const entriesList = (label: (v: number) => string) => g.entries.length > 0 && <>
      <p className="gk-section"><span>History</span><span>{g.entries.length}</span></p>
      <ul className="gk-entries" data-testid="gk-entries">{[...g.entries].reverse().slice(0, 60).map((e) => <li key={e.id}>
        <span className="gk-entry-date">{shortDay(e.date)}</span>
        <span className="gk-entry-words">{label(e.value)}{e.note && <span>{e.note}</span>}</span>
        <button type="button" className="gk-x" aria-label={`Delete the entry from ${shortDay(e.date)}`} onClick={() => { update(g.id, (x) => ({ ...x, entries: x.entries.filter((y) => y.id !== e.id) })); say("Entry deleted"); }}><Icon d={I.close} size={14} /></button>
      </li>)}</ul>
    </>;
    const stepsBlock = <StepsBlock g={g} today={today} timeline={kind === "milestones"} onChange={(steps) => update(g.id, (x) => ({ ...x, steps }))} say={say} />;
    let body: ReactNode = null;

    if (kind === "okrs" && !g.parentId) {
      const sc = objectiveScore(data.items, g.id);
      body = <>
        <p className="gk-big">{sc.toFixed(2)}<small>{scoreWord(sc)}</small></p>
        <Bar value={sc} big />
        <p className="gk-section"><span>Key results</span><span>{krs.length}</span></p>
        {krs.map((k) => <div key={k.id} className="gk-kr">
          <button type="button" style={{ width: "100%" }} onClick={() => go({ kind: "item", id: k.id })}><div className="gk-kr-top"><span className="gk-kr-name">{k.title}</span><span className="gk-kr-score">{krScore(k).toFixed(1)}</span></div></button>
          <Bar value={progressOf(kind, k)} />
          <p className="gk-kr-meta"><span>{fmtValue(currentValue(kind, k), k.unit)} of {fmtValue(k.target, k.unit)} · confidence {k.confidence}/10</span><button type="button" className="gk-pill" style={{ height: 28 }} onClick={() => setSheet({ kind: "log", id: k.id, sign: 1 })}>Check in</button></p>
        </div>)}
        {!krs.length && <p className="gk-empty">Add two to five key results you can measure.</p>}
        <button type="button" className="gk-second" style={{ marginTop: 16 }} onClick={() => setSheet({ kind: "edit", item: blankItem(kind, newId(), today, { parentId: g.id, period: g.period, area: g.area, due: g.due, startValue: 0, target: 100, unit: "%" }), isNew: true })} data-testid="gk-add-kr">Add a key result</button>
      </>;
    } else if (g.track === "habit") {
      const s = streaks(g, today); const on = doneOn(g, today);
      body = <>
        <p className="gk-big">{s.current}<small>{s.unit === "day" ? (s.current === 1 ? "day in a row" : "days in a row") : (s.current === 1 ? "week in a row" : "weeks in a row")}</small></p>
        <button type="button" className="gk-primary" style={{ marginTop: 18 }} aria-pressed={on} onClick={() => toggleDay(g, today)} disabled={g.status === "done"} data-testid="gk-today">{on ? "Done today · Undo" : "Done today"}</button>
        <div className="gk-facts">{fact("Best streak", plural(s.best, s.unit))}{fact("Last 30 days", pct(rateOver(g, today, 30)))}{fact("Days done", `${habitDays(g).length} of ${g.target}`)}{fact("How often", g.perWeek >= 7 ? "Every day" : `${g.perWeek} times a week`)}</div>
        <p className="gk-section"><span>Last 12 weeks</span><span>Tap a day to change it</span></p>
        <HabitGrid g={g} today={today} onToggle={g.status === "done" ? undefined : (d) => toggleDay(g, d)} />
        <Bar value={p} big />
      </>;
    } else if (kind === "reading") {
      const read = pagesRead(g);
      body = <>
        <p className="gk-big">{g.pages ? pct(p) : g.shelf === "read" ? "Read" : "–"}<small>{g.pages ? `${read.toLocaleString()} of ${g.pages.toLocaleString()} pages` : ""}</small></p>
        {g.pages > 0 && <Bar value={p} big />}
        {seg(g.shelf, [["want", "Want to read"], ["reading", "Reading"], ["read", "Read"]], (v) => update(g.id, (x) => ({ ...x, shelf: v, status: v === "read" ? "done" : "active", doneAt: v === "read" ? x.doneAt || today : "" })), "Shelf")}
        {g.shelf !== "want" && <button type="button" className="gk-primary" style={{ marginTop: 14 }} onClick={() => setSheet({ kind: "log", id: g.id, sign: 1 })} data-testid="gk-log">Log pages</button>}
        {g.shelf === "read" && <><p className="gk-section"><span>Your rating</span></p>
          <div className="gk-rating" role="group" aria-label="Rating">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={g.rating >= n} aria-label={`${n} of 5`} onClick={() => update(g.id, (x) => ({ ...x, rating: x.rating === n ? 0 : n }))}>{n}</button>)}</div></>}
        <div className="gk-facts">{fact("Author", g.author || "–")}{fact("Started", shortDay(g.start, true) || "–")}{fact(g.shelf === "read" ? "Finished" : "Pages left", g.shelf === "read" ? shortDay(g.doneAt, true) || "–" : g.pages ? Math.max(0, g.pages - read).toLocaleString() : "–")}{fact("Kind", g.area)}</div>
        {entriesList((v) => `${v.toLocaleString()} pages`)}
      </>;
    } else if (g.track === "number") {
      const proj = projectedDate(kind, g, today);
      const best = bestOf(g);
      const c7 = changeOver(g.entries, today, 7); const c30 = changeOver(g.entries, today, 30);
      const sign = (n: number | null) => (n === null ? "–" : `${n > 0 ? "+" : ""}${fmtValue(n, g.unit)}`);
      body = <>
        <p className="gk-big">{fmtValue(now, g.unit)}<small>{kind === "fitness" ? "target" : "of"} {fmtValue(g.target, g.unit)}</small></p>
        <Bar value={p} mark={pace.status !== "none" ? pace.expected : undefined} big />
        {paceLine}
        {kind === "savings" ? <div className="gk-row2">
          <button type="button" className="gk-primary" onClick={() => setSheet({ kind: "log", id: g.id, sign: 1 })} data-testid="gk-log">Add money</button>
          <button type="button" className="gk-second" onClick={() => setSheet({ kind: "log", id: g.id, sign: -1 })} data-testid="gk-take">Take out</button>
        </div> : <button type="button" className="gk-primary" style={{ marginTop: 18 }} onClick={() => setSheet({ kind: "log", id: g.id, sign: 1 })} disabled={g.status === "done"} data-testid="gk-log">{kind === "fitness" ? "Log a reading" : kind === "okrs" ? "Check in" : "Add progress"}</button>}
        <Chart entries={g.entries} target={g.target} start={g.startValue} running={kind !== "fitness" && kind !== "okrs"} label={`${g.title} over time`} />
        <div className="gk-facts">
          {kind === "fitness" ? <>{fact("Started at", fmtValue(g.startValue, g.unit))}{fact("Best", best === null ? "–" : fmtValue(best, g.unit))}{fact("This week", sign(c7))}{fact("This month", sign(c30))}</>
            : kind === "okrs" ? <>{fact("Score", krScore(g).toFixed(1))}{fact("Confidence", `${g.confidence}/10`)}{fact("Started at", fmtValue(g.startValue, g.unit))}{fact("Objective", parent?.title ?? "–")}</>
            : <>{fact(kind === "savings" ? "Still to save" : "To go", fmtValue(Math.max(0, g.target - now), g.unit))}{fact("Started", shortDay(g.start, true))}</>}
          {fact(g.due ? (daysBetween(today, g.due) < 0 ? "Was due" : "Due") : "Due", g.due ? `${shortDay(g.due, true)}` : "No date")}
          {fact("At this pace", proj ? shortDay(proj, true) : p >= 1 ? "Reached" : "Log more to see")}
        </div>
        {entriesList((v) => kind === "savings" ? (v < 0 ? `Took out ${fmtValue(-v, "$")}` : `Added ${fmtValue(v, "$")}`) : kind === "fitness" || kind === "okrs" ? fmtValue(v, g.unit) : `${v > 0 ? "+" : ""}${fmtValue(v, g.unit)}`)}
        {(kind === "yearly" || kind === "deadlines") && stepsBlock}
      </>;
    } else {
      // Steps: milestones, bucket list, yearly or deadline goals tracked by steps, Life Wheel goals.
      const area = kind === "wheel" ? data.ratings.filter((r) => r.scores[g.area]).map((r) => ({ id: r.id, date: r.date, value: r.scores[g.area], note: "" })) : [];
      body = <>
        {kind === "wheel" ? <p className="gk-big">{latestRating(data)?.scores[g.area] ?? "–"}<small>of 10 for {g.area}</small></p>
          : kind === "bucket" ? <p className="gk-big" style={{ fontSize: 40 }}>{g.status === "done" ? "Done" : WHEN_LABEL[g.when]}<small>{g.status === "done" ? shortDay(g.doneAt, true) : g.place}</small></p>
          : <p className="gk-big">{pct(p)}<small>{g.steps.length ? `${g.steps.filter((s) => s.done).length} of ${plural(g.steps.length, kind === "milestones" ? "milestone" : "step")}` : ""}</small></p>}
        {kind !== "bucket" && kind !== "wheel" && <Bar value={p} mark={pace.status !== "none" ? pace.expected : undefined} big />}
        {paceLine}
        {kind === "wheel" && area.length > 1 && <Chart entries={area} target={10} label={`${g.area} ratings over time`} />}
        {kind === "bucket" && <div className="gk-facts">{fact("Kind", g.area)}{fact("Where", g.place || "Anywhere")}{fact("When", WHEN_LABEL[g.when])}{fact(g.status === "done" ? "Done" : "On the list since", shortDay(g.status === "done" ? g.doneAt : g.createdAt, true))}</div>}
        {kind === "bucket" && g.status === "done" && <><p className="gk-section"><span>The memory</span><button type="button" className="gk-pill" style={{ height: 28 }} onClick={() => setSheet({ kind: "memory", id: g.id })}>{g.memory ? "Change" : "Add"}</button></p>{g.memory ? <p className="gk-why" style={{ marginTop: 8 }}>{g.memory}</p> : <p className="gk-empty" style={{ paddingTop: 8 }}>What was it like? Write it down while you remember.</p>}</>}
        {stepsBlock}
      </>;
    }

    const isKr = !!g.parentId;
    const [delArm, setDelArm] = [deleteArmed === g.id, (v: boolean) => setDeleteArmed(v ? g.id : "")];
    return <>
      {top(true, <>
        <button type="button" className="gk-pill" onClick={() => setSheet({ kind: "edit", item: { ...g, steps: g.steps.map((s) => ({ ...s })) }, isNew: false })} data-testid="gk-edit">Edit</button>
      </>)}
      <p className="gk-kicker">{isKr ? `Key result · ${parent?.title ?? ""}` : [g.area, kind === "okrs" ? g.period.replace("-", " ") : "", kind === "reading" && g.author ? g.author : "", g.due && kind !== "bucket" ? dueWord(g.due, today) : "", g.status === "paused" ? "Paused" : ""].filter(Boolean).join(" · ")}</p>
      <h1 className="gk-h1" data-testid="gk-title">{g.title}</h1>
      {g.why && <p className="gk-why" data-testid="gk-why">{g.why}</p>}
      {body}
      <div className="gk-acts">
        {!isKr && kind !== "reading" && (g.status === "done"
          ? <button type="button" className="gk-pill" onClick={() => finish(g, false)} data-testid="gk-reopen">Open again</button>
          : <button type="button" className="gk-pill" aria-pressed onClick={() => finish(g, true)} data-testid="gk-finish">{kind === "bucket" ? "I did it" : "Mark done"}</button>)}
        {g.status !== "done" && <button type="button" className="gk-pill" onClick={() => { update(g.id, (x) => ({ ...x, status: x.status === "paused" ? "active" : "paused" })); say(g.status === "paused" ? "Going again" : "Paused"); }} data-testid="gk-pause">{g.status === "paused" ? "Resume" : "Pause"}</button>}
        {!isKr && <button type="button" className="gk-pill" onClick={() => update(g.id, (x) => ({ ...x, pinned: !x.pinned }))} data-testid="gk-pin">{g.pinned ? "Unpin" : "Pin to top"}</button>}
        <button type="button" className={`gk-pill ${delArm ? "gk-danger" : ""}`} onClick={() => (delArm ? remove(g.id) : (setDelArm(true), say("Tap Delete again to delete it")))} onBlur={() => setDelArm(false)} data-testid="gk-delete">{delArm ? "Tap again to delete" : "Delete"}</button>
      </div>
    </>;
  };
  // ─── Reviews ───────────────────────────────────────────────────────────────
  const reviews = <>
    {top(true)}
    <p className="gk-kicker">{info.name}</p>
    <h1 className="gk-h1">Reviews</h1>
    <p className="gk-sub">Every week or month, look back: what went well, what didn't, and what you'll change.</p>
    <button type="button" className="gk-primary gk-add" onClick={() => setSheet({ kind: "review" })} data-testid="gk-write-review">Write a review</button>
    {data.reviews.length ? <div style={{ marginTop: 10 }}>{[...data.reviews].reverse().map((r) => <div key={r.id} className="gk-review">
      <p style={{ display: "flex", justifyContent: "space-between" }}><span>{shortDay(r.date, true)}</span><button type="button" className="gk-x" aria-label="Delete this review" onClick={() => { setData((d) => ({ ...d, reviews: d.reviews.filter((x) => x.id !== r.id) })); say("Review deleted"); }}><Icon d={I.close} size={14} /></button></p>
      <p>{r.text}</p>
    </div>)}</div> : <p className="gk-empty">No reviews yet.</p>}
  </>;

  return <div className="gk-root" data-testid={`pro-app-goals-${kind}`} data-kind={kind}>
    <div className="gk-page">{view.kind === "reviews" ? reviews : item ? detail(item) : home()}</div>
    {sheet?.kind === "edit" && <EditSheet kind={kind} start={sheet.item} isNew={sheet.isNew} today={today} onClose={() => setSheet(null)} onSave={(g) => { saveItem(g, sheet.isNew); setSheet(null); if (sheet.isNew && !g.parentId) go({ kind: "item", id: g.id }); }} />}
    {sheet?.kind === "log" && (() => { const g = data.items.find((x) => x.id === sheet.id); return g ? <LogSheet kind={kind} g={g} sign={sheet.sign} today={today} onClose={() => setSheet(null)} onLog={(e, confidence) => {
      update(g.id, (x) => ({ ...x, confidence: confidence ?? x.confidence, entries: [...x.entries, e].sort((a, b) => (a.date < b.date ? -1 : 1)) }));
      setSheet(null); haptic("light");
      const after = progressOf(kind, { ...g, entries: [...g.entries, e] });
      say(after >= 1 && progressOf(kind, g) < 1 ? "Target reached" : "Logged");
    }} /> : null; })()}
    {sheet?.kind === "review" && <TextSheet title="Write a review" label={kind === "habits" ? "Which habits stuck? Which didn't, and why?" : kind === "savings" ? "How did saving go? What will you change?" : "What went well? What didn't? What will you change?"} onClose={() => setSheet(null)} onSave={(text) => { setData((d) => ({ ...d, reviews: [...d.reviews, { id: newId(), date: today, text }] })); setSheet(null); say("Review saved"); }} />}
    {sheet?.kind === "memory" && (() => { const g = data.items.find((x) => x.id === sheet.id); return g ? <TextSheet title="The memory" label="What was it like? Who were you with?" initial={g.memory} onClose={() => setSheet(null)} onSave={(text) => { update(g.id, (x) => ({ ...x, memory: text })); setSheet(null); say("Saved"); }} /> : null; })()}
    {sheet?.kind === "word" && <TextSheet title={`Word for ${year}`} label="One word to steer the year: Focus, Brave, Health, Finish..." initial={data.words[year] ?? ""} single onClose={() => setSheet(null)} onSave={(text) => { setData((d) => ({ ...d, words: { ...d.words, [year]: text.slice(0, 30) } })); setSheet(null); say("Saved"); }} />}
    {sheet?.kind === "books" && <NumberSheet title={`${year} reading goal`} label="How many books this year?" initial={data.bookGoals[year] ?? 12} onClose={() => setSheet(null)} onSave={(n) => { setData((d) => ({ ...d, bookGoals: { ...d.bookGoals, [year]: n } })); setSheet(null); say("Goal set"); }} />}
    {sheet?.kind === "rate" && <RateSheet initial={latestRating(data)?.scores ?? {}} onClose={() => setSheet(null)} onSave={(scores) => { setData((d) => ({ ...d, ratings: [...d.ratings.filter((r) => r.date !== today), { id: newId(), date: today, scores }] })); setSheet(null); say("Rated. See your wheel."); }} />}
    {toast}
  </div>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ─── Steps (milestones and every other goal that has them) ───────────────────
function StepsBlock({ g, today, timeline, onChange, say }: { g: GoalItem; today: string; timeline: boolean; onChange: (steps: GoalItem["steps"]) => void; say: (m: string) => void }) {
  const [title, setTitle] = useState(""); const [due, setDue] = useState("");
  const add = (e: FormEvent) => { e.preventDefault(); const t = noEmoji(title).trim(); if (!t) return; onChange([...g.steps, { id: newId(), title: t.slice(0, 160), done: false, due: isDate(due) ? due : "", doneAt: "" }]); setTitle(""); setDue(""); say(timeline ? "Milestone added" : "Step added"); };
  const word = timeline ? "Milestones" : "Steps";
  return <>
    <p className="gk-section"><span>{word}</span><span>{g.steps.length ? `${g.steps.filter((s) => s.done).length} of ${g.steps.length}` : ""}</span></p>
    {g.steps.length > 0 && <ul className="gk-steps" data-testid="gk-steps">{g.steps.map((s, i) => <li key={s.id}>
      <button type="button" className="gk-check gk-check-sm" aria-pressed={s.done} aria-label={`${s.title}: ${s.done ? "done" : "not done"}`} onClick={() => { haptic("light"); onChange(g.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done, doneAt: x.done ? "" : today } : x))); }} data-testid="gk-step"><Icon d={I.check} size={14} w={2.8} /></button>
      <span className="gk-step-words"><span style={{ display: "inline", fontSize: 15, color: "inherit", textDecoration: s.done ? "line-through" : undefined, opacity: s.done ? 0.5 : 1 }}>{s.title}</span>
        {(s.due || s.doneAt) && <span className={!s.done && s.due && s.due < today ? "gk-late" : ""}>{s.done ? `Done ${shortDay(s.doneAt)}` : dueWord(s.due, today)}{!s.done && s.due ? ` · ${shortDay(s.due)}` : ""}</span>}</span>
      <button type="button" className="gk-x" aria-label={`Move ${s.title} up`} disabled={i === 0} onClick={() => onChange(moveStep(g.steps, s.id, -1))}><Icon d={I.up} size={15} /></button>
      <button type="button" className="gk-x" aria-label={`Move ${s.title} down`} disabled={i === g.steps.length - 1} onClick={() => onChange(moveStep(g.steps, s.id, 1))}><Icon d={I.down} size={15} /></button>
      <button type="button" className="gk-x" aria-label={`Delete ${s.title}`} onClick={() => onChange(g.steps.filter((x) => x.id !== s.id))}><Icon d={I.close} size={14} /></button>
    </li>)}</ul>}
    <form className="gk-step-add" onSubmit={add}>
      <input className="gk-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={timeline ? "Add a milestone" : "Add a step"} aria-label={timeline ? "New milestone" : "New step"} maxLength={160} data-testid="gk-step-input" />
      {timeline && <input className="gk-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Milestone date" />}
      <button type="submit" className="gk-pill" style={{ height: 46 }} disabled={!title.trim()} data-testid="gk-step-add">Add</button>
    </form>
    {timeline && g.steps.some((s) => s.due) && <>
      <p className="gk-section"><span>Timeline</span></p>
      <ol className="gk-timeline" data-testid="gk-timeline">{[...g.steps].filter((s) => s.due).sort((a, b) => a.due.localeCompare(b.due)).map((s) => <li key={s.id} className={s.done ? "on" : ""}><p className="gk-tl-date">{shortDay(s.due, true)}</p><p className="gk-tl-name">{s.title}</p></li>)}
        {g.due && <li><p className="gk-tl-date">{shortDay(g.due, true)}</p><p className="gk-tl-name">Goal date</p></li>}</ol>
    </>}
  </>;
}

// ─── Sheets ──────────────────────────────────────────────────────────────────
function EditSheet({ kind, start, isNew, today, onClose, onSave }: { kind: GoalKind; start: GoalItem; isNew: boolean; today: string; onClose: () => void; onSave: (g: GoalItem) => void }) {
  const info = GOAL_KIND_INFO[kind];
  const [g, setG] = useState<GoalItem>(start);
  const [lines, setLines] = useState("");
  const set = (patch: Partial<GoalItem>) => setG((x) => ({ ...x, ...patch }));
  const isKr = !!g.parentId; const isObjective = kind === "okrs" && !isKr;
  const numberish = (kind === "yearly" || kind === "deadlines") ? g.track === "number" : kind === "savings" || kind === "fitness" || isKr;
  const n = (v: string) => { const x = Number(v.replace(/[$,\s]/g, "")); return Number.isFinite(x) ? x : 0; };
  const valid = g.title.trim() && (kind !== "deadlines" || isDate(g.due)) && (!numberish || kind === "fitness" || isKr || g.target > 0) && (kind !== "fitness" || g.target !== g.startValue);
  const save = (e: FormEvent) => {
    e.preventDefault(); if (!valid) return;
    const extra = lines.split("\n").map((t) => noEmoji(t).trim()).filter(Boolean).slice(0, 30).map((t) => ({ id: newId(), title: t.slice(0, 160), done: false, due: "", doneAt: "" }));
    onSave({ ...g, title: noEmoji(g.title).trim().slice(0, 140), why: noEmoji(g.why).slice(0, 600), unit: noEmoji(g.unit).trim().slice(0, 16), down: kind === "fitness" ? g.target < g.startValue : g.down, steps: [...g.steps, ...extra] });
  };
  const titleLabel = isKr ? "Key result" : isObjective ? "Objective" : kind === "reading" ? "Book title" : kind === "bucket" ? "What you want to do" : kind === "wheel" ? `Your goal for ${g.area}` : kind === "habits" ? "Habit" : kind === "savings" ? "What you're saving for" : "Goal";
  const placeholder = isKr ? "Get 40 new customers" : isObjective ? "Make our product loved" : ({ yearly: "Run a half marathon", savings: "Emergency fund", habits: "Read 20 minutes", reading: "The Great Gatsby", fitness: "Get to 180 lb", okrs: "", milestones: "Launch my business", bucket: "See the northern lights", deadlines: "Pass the CPA exam", wheel: "Walk every day" } as Record<GoalKind, string>)[kind];
  const whyLabel = kind === "wheel" ? "What would make it a 10?" : kind === "reading" ? "Notes" : kind === "bucket" ? "Why you want to" : "Why it matters";
  return <GkSheet title={isNew ? (isKr ? "New key result" : info.add) : `Edit ${isKr ? "key result" : info.noun}`} onClose={onClose} testId="gk-edit-sheet">
    <form onSubmit={save}>
      <label className="gk-field">{titleLabel}<input value={g.title} onChange={(e) => set({ title: e.target.value })} placeholder={placeholder} maxLength={140} autoFocus={isNew} data-testid="gk-f-title" /></label>
      {kind === "reading" && <label className="gk-field">Author<input value={g.author} onChange={(e) => set({ author: e.target.value })} maxLength={100} data-testid="gk-f-author" /></label>}
      {!isKr && <label className="gk-field">{kind === "reading" ? "Kind of book" : kind === "wheel" ? "Part of life" : "Area"}<select value={g.area} onChange={(e) => set({ area: e.target.value })} data-testid="gk-f-area">{info.areas.map((a) => <option key={a}>{a}</option>)}</select></label>}

      {(kind === "yearly" || kind === "deadlines") && <label className="gk-field">Track it by<select value={g.track} onChange={(e) => set({ track: e.target.value as GoalItem["track"] })} data-testid="gk-f-track"><option value="number">A number (save $1,000, read 12 books)</option><option value="steps">Steps (a checklist)</option></select></label>}
      {numberish && kind !== "fitness" && !isKr && <div className="gk-two">
        <label className="gk-field">{kind === "savings" ? "Goal ($)" : "Target"}<input inputMode="decimal" value={g.target || ""} onChange={(e) => set({ target: n(e.target.value) })} placeholder={kind === "savings" ? "1,000" : "12"} data-testid="gk-f-target" /></label>
        {kind === "savings" ? <label className="gk-field">Already saved ($)<input inputMode="decimal" value={g.startValue || ""} onChange={(e) => set({ startValue: n(e.target.value) })} placeholder="0" data-testid="gk-f-start" /></label>
          : <label className="gk-field">Unit<input value={g.unit} onChange={(e) => set({ unit: e.target.value })} placeholder="books, miles, $" maxLength={16} data-testid="gk-f-unit" /></label>}
      </div>}
      {(kind === "fitness" || isKr) && <>
        <div className="gk-two">
          <label className="gk-field">{kind === "fitness" ? "Where you start" : "Starts at"}<input inputMode="decimal" value={String(g.startValue)} onChange={(e) => set({ startValue: n(e.target.value) })} data-testid="gk-f-start" /></label>
          <label className="gk-field">Target<input inputMode="decimal" value={g.target || ""} onChange={(e) => set({ target: n(e.target.value) })} data-testid="gk-f-target" /></label>
        </div>
        <label className="gk-field">Unit<input value={g.unit} onChange={(e) => set({ unit: e.target.value })} placeholder={kind === "fitness" ? "lb, min, reps, steps" : "%, customers, $"} maxLength={16} data-testid="gk-f-unit" /></label>
        {kind === "fitness" && g.target !== g.startValue && g.target !== 0 && <p className="gk-hint">{g.target < g.startValue ? "Going down: lower is better." : "Going up: higher is better."}</p>}
      </>}
      {kind === "habits" && <div className="gk-two">
        <label className="gk-field">How often<select value={g.perWeek} onChange={(e) => set({ perWeek: Number(e.target.value) })} data-testid="gk-f-often"><option value={7}>Every day</option>{[6, 5, 4, 3, 2, 1].map((k) => <option key={k} value={k}>{k} time{k > 1 ? "s" : ""} a week</option>)}</select></label>
        <label className="gk-field">Goal (days)<input inputMode="numeric" value={g.target || ""} onChange={(e) => set({ target: Math.round(n(e.target.value)) })} placeholder="66" data-testid="gk-f-target" /></label>
      </div>}
      {kind === "reading" && <div className="gk-two">
        <label className="gk-field">Pages<input inputMode="numeric" value={g.pages || ""} onChange={(e) => set({ pages: Math.round(n(e.target.value)) })} placeholder="320" data-testid="gk-f-pages" /></label>
        <label className="gk-field">Shelf<select value={g.shelf} onChange={(e) => set({ shelf: e.target.value as Shelf, status: e.target.value === "read" ? "done" : "active", doneAt: e.target.value === "read" ? g.doneAt || today : "" })} data-testid="gk-f-shelf"><option value="want">Want to read</option><option value="reading">Reading</option><option value="read">Read</option></select></label>
      </div>}
      {kind === "bucket" && <div className="gk-two">
        <label className="gk-field">Where<input value={g.place} onChange={(e) => set({ place: e.target.value })} placeholder="Iceland" maxLength={100} data-testid="gk-f-place" /></label>
        <label className="gk-field">When<select value={g.when} onChange={(e) => set({ when: e.target.value as When })} data-testid="gk-f-when"><option value="year">This year</option><option value="five">Next 5 years</option><option value="someday">Someday</option></select></label>
      </div>}

      {kind !== "bucket" && kind !== "habits" && kind !== "reading" && kind !== "wheel" && !isKr && <div className="gk-two">
        <label className="gk-field">Start<input type="date" value={g.start} onChange={(e) => set({ start: e.target.value })} data-testid="gk-f-startdate" /></label>
        <label className="gk-field">{kind === "deadlines" ? "Deadline" : isObjective ? "Quarter ends" : "Goal date"}<input type="date" value={g.due} onChange={(e) => set({ due: e.target.value, ...(kind === "yearly" && isDate(e.target.value) ? { period: e.target.value.slice(0, 4) } : {}), ...(isObjective && isDate(e.target.value) ? { period: quarterOf(e.target.value) } : {}) })} required={kind === "deadlines"} data-testid="gk-f-due" /></label>
      </div>}
      {kind === "deadlines" && !isDate(g.due) && <p className="gk-hint">A deadline needs a date.</p>}

      {!isKr && <label className="gk-field">{whyLabel}<textarea value={g.why} onChange={(e) => set({ why: e.target.value })} maxLength={600} rows={3} data-testid="gk-f-why" /></label>}
      {isNew && !isKr && (kind === "milestones" || g.track === "steps") && kind !== "reading" && <label className="gk-field">{kind === "milestones" ? "Milestones, one on each line" : "Steps, one on each line"}<textarea value={lines} onChange={(e) => setLines(e.target.value)} rows={4} placeholder={kind === "milestones" ? "Write the plan\nSet up the website\nFirst customer" : "Book flights\nSave $800\nGo"} data-testid="gk-f-steps" /></label>}
      <button type="submit" className="gk-primary" disabled={!valid} data-testid="gk-save">{isNew ? "Add" : "Save"}</button>
    </form>
  </GkSheet>;
}

function LogSheet({ kind, g, sign, today, onClose, onLog }: { kind: GoalKind; g: GoalItem; sign: 1 | -1; today: string; onClose: () => void; onLog: (e: { id: string; date: string; value: number; note: string }, confidence?: number) => void }) {
  const [value, setValue] = useState(kind === "fitness" || kind === "okrs" ? String(currentValue(kind, g)) : "");
  const [date, setDate] = useState(today); const [note, setNote] = useState(""); const [conf, setConf] = useState(g.confidence);
  const v = Number(value.replace(/[$,\s]/g, ""));
  const ok = value.trim() !== "" && Number.isFinite(v) && (kind === "fitness" || kind === "okrs" || v > 0) && isDate(date);
  const title = kind === "savings" ? (sign < 0 ? "Take out" : "Add money") : kind === "reading" ? "Log pages" : kind === "fitness" ? "Log a reading" : kind === "okrs" ? "Check in" : "Add progress";
  const label = kind === "savings" ? "Amount ($)" : kind === "reading" ? "Pages read" : kind === "fitness" || kind === "okrs" ? `Now (${g.unit || "number"})` : `How much${g.unit ? ` (${g.unit})` : ""}`;
  return <GkSheet title={title} onClose={onClose} testId="gk-log-sheet">
    <form onSubmit={(e) => { e.preventDefault(); if (ok) onLog({ id: newId(), date, value: kind === "savings" ? sign * Math.abs(v) : v, note: noEmoji(note).trim().slice(0, 400) }, kind === "okrs" ? conf : undefined); }}>
      <p className="gk-hint">{g.title}</p>
      <label className="gk-field">{label}<input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} autoFocus data-testid="gk-l-value" /></label>
      {kind === "okrs" && <div className="gk-field">How sure are you that you'll make it? {conf}/10<div className="gk-scale" role="group" aria-label="Confidence">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" aria-pressed={conf === n} onClick={() => setConf(n)}>{n}</button>)}</div></div>}
      <label className="gk-field">Date<input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} data-testid="gk-l-date" /></label>
      <label className="gk-field">Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "savings" ? "Paycheck" : kind === "okrs" ? "What moved it, what's in the way" : "Optional"} maxLength={400} data-testid="gk-l-note" /></label>
      <button type="submit" className="gk-primary" disabled={!ok} data-testid="gk-l-save">{title}</button>
    </form>
  </GkSheet>;
}

function TextSheet({ title, label, initial = "", single, onClose, onSave }: { title: string; label: string; initial?: string; single?: boolean; onClose: () => void; onSave: (t: string) => void }) {
  const [t, setT] = useState(initial);
  const clean = noEmoji(t).trim();
  return <GkSheet title={title} onClose={onClose} testId="gk-text-sheet">
    <form onSubmit={(e) => { e.preventDefault(); if (clean || single) onSave(clean); }}>
      <label className="gk-field">{label}{single ? <input value={t} onChange={(e) => setT(e.target.value)} maxLength={30} autoFocus data-testid="gk-t-input" /> : <textarea value={t} onChange={(e) => setT(e.target.value)} rows={8} maxLength={4000} autoFocus data-testid="gk-t-input" />}</label>
      <button type="submit" className="gk-primary" disabled={!clean && !single} data-testid="gk-t-save">Save</button>
    </form>
  </GkSheet>;
}

function NumberSheet({ title, label, initial, onClose, onSave }: { title: string; label: string; initial: number; onClose: () => void; onSave: (n: number) => void }) {
  const [t, setT] = useState(String(initial));
  const n = Math.round(Number(t));
  return <GkSheet title={title} onClose={onClose} testId="gk-number-sheet">
    <form onSubmit={(e) => { e.preventDefault(); if (n > 0) onSave(Math.min(1000, n)); }}>
      <label className="gk-field">{label}<input inputMode="numeric" value={t} onChange={(e) => setT(e.target.value)} autoFocus data-testid="gk-n-input" /></label>
      <div className="gk-pills">{[6, 12, 24, 52].map((k) => <button key={k} type="button" className="gk-pill" aria-pressed={n === k} onClick={() => setT(String(k))}>{k}</button>)}</div>
      <button type="submit" className="gk-primary" disabled={!(n > 0)} data-testid="gk-n-save">Save</button>
    </form>
  </GkSheet>;
}

function RateSheet({ initial, onClose, onSave }: { initial: Record<string, number>; onClose: () => void; onSave: (s: Record<string, number>) => void }) {
  const areas = GOAL_KIND_INFO.wheel.areas;
  const [s, setS] = useState<Record<string, number>>(() => ({ ...initial }));
  const all = areas.every((a) => s[a] >= 1);
  return <GkSheet title="Rate my life" onClose={onClose} testId="gk-rate-sheet">
    <p className="gk-hint">1 is as bad as it gets, 10 is as good as it could be. Go with your first answer.</p>
    {areas.map((a) => <div key={a} className="gk-rate-row"><p>{a}</p>
      <div className="gk-scale" role="group" aria-label={a}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button key={n} type="button" aria-pressed={s[a] === n} onClick={() => { haptic("light"); setS((x) => ({ ...x, [a]: n })); }} data-testid={`gk-rate-${a}-${n}`}>{n}</button>)}</div>
    </div>)}
    <button type="button" className="gk-primary" disabled={!all} onClick={() => onSave(s)} data-testid="gk-rate-save">{all ? "Save" : `Rate all ${areas.length}`}</button>
  </GkSheet>;
}
