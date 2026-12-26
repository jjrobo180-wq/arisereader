// Study (Dec 16, 2026): a Quizlet-style plugin in every hub (LifeHub and FamilyHub through lifeApps.tsx, WorkHub
// through TeacherHub.tsx). The Library (Due today and the sets), Flashcards, Learn, Match, and making a set. The logic
// is in shared/study.ts; the data is saved to the account with useAppData("study"); the look is study.css on the
// Quiet plugin tokens (qp.css), with the design's phone screens under 640px.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ListPlus, Pencil, Plus, RotateCcw, Shuffle, Trash2, X } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { useHubTasks } from "@/lib/hubTasksBridge";
import {
  MATCH_PAIRS, MAX_CARDS, MAX_SETS, MISS_PENALTY_MS, SET_FILTERS, cleanStudy, dueToday, filterSets, formatTime, learnCounts,
  learnQuestion, learnQueue, learningCards, localDay, masteredPct, matchTiles, newCard, newSet, parseTerms, sampleSet, toggleDue,
  updateCard, updateSet, whenLabel, type DueItem, type MatchTile, type SetFilter, type StudyData, type StudyMode, type StudySet,
} from "@shared/study";
import { QpButton, QpHead, QpPage } from "../quiet-plugin/QuietKit";
import "./study.css";

const makeId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
type Screen = { at: "library" } | { at: "set" | "learn" | "match" | "edit"; id: string };

export default function StudyApp({ say, today: todayProp }: { say: (message: string) => void; today?: string }) {
  const { data, setData } = useAppData<StudyData>("study", cleanStudy);
  const today = todayProp || localDay();
  const [screen, setScreen] = useState<Screen>({ at: "library" });
  const set = screen.at === "library" ? undefined : data.sets.find((s) => s.id === screen.id);
  const go = (s: Screen) => { setScreen(s); try { window.scrollTo({ top: 0 }); } catch { /* fine */ } };

  // A set that was deleted (here or on another device) sends the page back to the Library.
  useEffect(() => { if (screen.at !== "library" && screen.at !== "edit" && !set) setScreen({ at: "library" }); }, [screen, set]);

  const open = (setId: string, mode: StudyMode | "") => go({ at: mode === "learn" ? "learn" : mode === "match" ? "match" : "set", id: setId });

  return <QpPage className="st" testId="study-app">
    {screen.at === "library" && <Library data={data} setData={setData} today={today} say={say} open={open}
      newSet={() => { if (data.sets.length >= MAX_SETS) return say(`You can keep up to ${MAX_SETS} sets.`); go({ at: "edit", id: "" }); }} />}
    {screen.at === "edit" && <EditSet set={set} today={today} say={say} onCancel={() => go(set ? { at: "set", id: set.id } : { at: "library" })}
      onDelete={set ? () => { setData((d) => ({ ...d, sets: d.sets.filter((s) => s.id !== set.id), todos: d.todos.filter((t) => t.setId !== set.id) })); say("Set deleted."); go({ at: "library" }); } : undefined}
      onSave={(next) => { setData((d) => (d.sets.some((s) => s.id === next.id) ? { ...d, sets: d.sets.map((s) => (s.id === next.id ? next : s)) } : { ...d, sets: [next, ...d.sets] })); go({ at: "set", id: next.id }); }} />}
    {screen.at === "set" && set && <Flashcards set={set} data={data} setData={setData} today={today} back={() => go({ at: "library" })} go={(m) => go({ at: m, id: set.id })} />}
    {screen.at === "learn" && set && <Learn set={set} setData={setData} today={today} close={() => go({ at: "set", id: set.id })} />}
    {screen.at === "match" && set && <Match set={set} setData={setData} today={today} close={() => go({ at: "set", id: set.id })} />}
  </QpPage>;
}

type SetData = (fn: (d: StudyData) => StudyData) => void;

// ------------------------------------------------------------------------------------------------ Library

function Library({ data, setData, today, say, open, newSet: startNew }: { data: StudyData; setData: SetData; today: string; say: (m: string) => void; open: (setId: string, mode: StudyMode | "") => void; newSet: () => void }) {
  const hub = useHubTasks();
  const [filter, setFilter] = useState<SetFilter>("all");
  const due = useMemo(() => dueToday(data, today), [data, today]);
  const sets = useMemo(() => filterSets(data.sets, filter, today), [data.sets, filter, today]);
  const left = due.filter((d) => !d.done).length;
  const minutes = due.filter((d) => !d.done).reduce((n, d) => n + (Number(/(\d+) min/.exec(d.meta)?.[1]) || 0), 0);
  const send = (d: DueItem) => {
    if (!hub) return;
    hub.add(d.title, d.meta);
    say(`Added to your to-do list: ${d.title}`);
  };
  const addSample = () => setData((d) => ({ ...d, sets: [sampleSet(makeId, today), ...d.sets] }));

  return <div className="st-stack">
    <QpHead title="Study" sub={data.sets.length ? `${data.sets.length} ${data.sets.length === 1 ? "set" : "sets"} · ${left ? `${left} to study today` : "nothing due today"}` : "Flashcards, Learn and Match for any set"}
      actions={<>
        <span className="st-btn-text"><QpButton kind="main" onClick={startNew} testId="study-new"><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Plus size={16} />New set</span></QpButton></span>
        <button type="button" className="st-btn-icon" onClick={startNew} aria-label="New set"><Plus size={20} /></button>
      </>} />

    <section className="st-sec" aria-labelledby="st-due-h">
      <div className="st-sec-head"><h2 id="st-due-h">Due today</h2>{due.length > 0 && <span className="st-num">{left ? `${left} left${minutes ? ` · about ${minutes} min` : ""}` : "All done"}</span>}</div>
      <div className="st-box" data-testid="study-due">
        {due.length === 0 && <p className="st-empty">{data.sets.length ? "Nothing to study today. Set a test date on a set and its reviews show up here." : "Make a set and today's study shows up here."}</p>}
        {due.map((d) => <div key={d.id} className="st-due">
          <input type="checkbox" className="st-due-check" checked={d.done} aria-label={`${d.done ? "Uncheck" : "Check off"} ${d.title}`} onChange={() => setData((x) => toggleDue(x, d, today))} />
          <button type="button" className="st-due-main" onClick={() => (d.setId ? open(d.setId, d.mode) : setData((x) => toggleDue(x, d, today)))}>
            <span className={`st-due-title ${d.done ? "is-done" : ""}`}>{d.title}</span><span className="st-due-meta">{d.meta}</span>
          </button>
          {hub && !d.done && <button type="button" className="st-due-send" onClick={() => send(d)} aria-label={`Add "${d.title}" to your to-do list`} title="Add to your to-do list"><ListPlus size={16} /></button>}
        </div>)}
      </div>
    </section>

    <section className="st-sec" aria-labelledby="st-sets-h">
      <div className="st-sec-head">
        <h2 id="st-sets-h">Your sets</h2>
        <div className="st-filters" role="tablist" aria-label="Show">
          {SET_FILTERS.map(([id, label]) => <button key={id} type="button" role="tab" className="st-filter" aria-selected={filter === id} onClick={() => setFilter(id)}>{label}</button>)}
        </div>
      </div>
      {data.sets.length === 0 ? <div className="st-box"><p className="st-empty">No sets yet. Make one, paste a list from a spreadsheet or your notes, or <button type="button" className="st-link" style={{ display: "inline", padding: 0, textDecoration: "underline" }} onClick={addSample}>try a sample set</button>.</p></div>
        : sets.length === 0 ? <div className="st-box"><p className="st-empty">No sets here.</p></div>
        : <div className="st-sets" data-testid="study-sets">
          {sets.map((s) => {
            const pct = masteredPct(s);
            return <button key={s.id} type="button" className="st-set" onClick={() => open(s.id, "")}>
              <div className="st-set-row"><span>{s.subject || "Set"}</span><span className="st-num">{s.cards.length} {s.cards.length === 1 ? "term" : "terms"}</span></div>
              <span className="st-set-name">{s.name || "Untitled set"}</span>
              <div className="st-set-row"><span className="st-bar" aria-hidden><span style={{ width: `${pct}%` }} /></span><span className="st-num">{pct}%</span></div>
              <div className="st-set-row"><span>{whenLabel(s, today)}</span><span className="st-desk-only">Mastered</span></div>
            </button>;
          })}
        </div>}
    </section>
  </div>;
}

// ------------------------------------------------------------------------------------------------ Flashcards

function Flashcards({ set, data, setData, today, back, go }: { set: StudySet; data: StudyData; setData: SetData; today: string; back: () => void; go: (m: "learn" | "match" | "edit") => void }) {
  const [order, setOrder] = useState(() => set.cards.map((c) => c.id));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [onlyLearning, setOnlyLearning] = useState(false);
  const [todo, setTodo] = useState("");
  // Cards added or removed elsewhere: the deck follows.
  const ids = set.cards.map((c) => c.id).join(",");
  useEffect(() => {
    setOrder((o) => { const have = new Set(set.cards.map((c) => c.id)); const kept = o.filter((id) => have.has(id)); return [...kept, ...set.cards.filter((c) => !kept.includes(c.id)).map((c) => c.id)]; });
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const deck = order.map((id) => set.cards.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => !!c).filter((c) => !onlyLearning || !c.known);
  const card = deck[Math.min(i, Math.max(0, deck.length - 1))];
  const done = i >= deck.length && deck.length > 0;
  const counts = learnCounts(set);
  const known = set.cards.filter((c) => c.known).length, learning = set.cards.length - known;
  const pct = masteredPct(set);
  const todos = data.todos.filter((t) => t.setId === set.id && (!t.done || t.day === today));

  const mark = (k: boolean) => {
    if (!card) return;
    setData((d) => updateCard(d, set.id, card.id, { known: k }, today));
    setFlipped(false);
    setI((n) => n + 1);
  };
  const restart = (only: boolean) => { setOnlyLearning(only); setI(0); setFlipped(false); };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === " ") { e.preventDefault(); setFlipped((f) => !f); }
      else if (e.key === "ArrowRight" && flipped) mark(true);
      else if (e.key === "ArrowLeft" && flipped) mark(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const addTodo = () => {
    const title = todo.trim();
    if (!title) return;
    setData((d) => ({ ...d, todos: [...d.todos, { id: makeId(), title: title.slice(0, 200), setId: set.id, day: today, done: false }] }));
    setTodo("");
  };

  return <div className="st-stack">
    <div className="st-phone-head">
      <button type="button" className="st-sq" onClick={back} aria-label="Back to your sets"><ArrowLeft size={20} /></button>
      <div><small>{set.subject || "Flashcards"}</small><b>{set.name || "Untitled set"}</b></div>
      <button type="button" className="st-sq" onClick={() => go("edit")} aria-label="Change this set"><Pencil size={18} /></button>
    </div>
    <div className="st-desk-only">
      <QpHead trail={<button type="button" className="st-link" onClick={back}>Study</button>} title={set.name || "Untitled set"}
        sub={`${set.subject ? `${set.subject} · ` : ""}${set.cards.length} ${set.cards.length === 1 ? "term" : "terms"} · ${pct}% mastered`}
        actions={<><QpButton onClick={() => go("edit")}>Edit</QpButton><QpButton onClick={() => go("learn")} disabled={set.cards.length < 2}>Learn</QpButton><QpButton kind="main" onClick={() => go("match")} disabled={set.cards.length < 2}>Match</QpButton></>} />
    </div>

    {set.cards.length === 0 ? <div className="st-box"><p className="st-empty">This set has no terms yet. <button type="button" className="st-link" style={{ display: "inline", padding: 0, textDecoration: "underline" }} onClick={() => go("edit")}>Add some</button>.</p></div>
      : <div className="st-study">
        <div className="st-study-main">
          {done ? <div className="st-won" data-testid="study-cards-done">
            <b className="st-won-time">{pct}%</b>
            <span className="st-muted">mastered · {known} known, {learning} still learning</span>
            <div className="st-won-row">
              {learning > 0 && <button type="button" className="st-b is-ink" onClick={() => restart(true)}>Study the {learning} still learning</button>}
              <button type="button" className="st-b is-soft" onClick={() => restart(false)}><RotateCcw size={16} />Start over</button>
              <button type="button" className="st-b is-soft" onClick={() => go("learn")} disabled={set.cards.length < 2}>Learn</button>
            </div>
          </div> : card && <>
            <button type="button" className="st-card" onClick={() => setFlipped((f) => !f)} aria-label={flipped ? "Show the term" : "Show the definition"} data-testid="study-card">
              <div className="st-card-top"><span className="st-num">{Math.min(i + 1, deck.length)} / {deck.length}</span><span>{flipped ? "Definition" : "Term"}</span></div>
              <span className={`st-card-text ${flipped ? "is-def" : ""}`}>{(flipped ? card.def : card.term) || "—"}</span>
              <span className="st-card-hint">{flipped ? "Tap to see the term" : "Tap to flip"}</span>
            </button>
            <div className="st-card-bar" aria-hidden><span style={{ width: `${(Math.min(i, deck.length) / deck.length) * 100}%` }} /></div>
            <div className="st-card-actions">
              <div>
                <button type="button" className="st-b is-soft st-back" onClick={() => { setI((n) => Math.max(0, n - 1)); setFlipped(false); }} disabled={i === 0}>Back</button>
                <button type="button" className="st-b is-soft st-back" onClick={() => { setOrder((o) => [...o].sort(() => Math.random() - 0.5)); setI(0); setFlipped(false); }} aria-label="Shuffle"><Shuffle size={16} /></button>
              </div>
              <div>
                <button type="button" className="st-b is-line" onClick={() => mark(false)}><X size={16} />Still learning<span className="st-count st-num">{learning}</span></button>
                <button type="button" className="st-b is-ink" onClick={() => mark(true)}><Check size={16} />Know it<span className="st-count st-num">{known}</span></button>
              </div>
            </div>
          </>}
        </div>
        <aside className="st-study-side">
          <div className="st-panel st-tiles-panel">
            <div className="st-panel-head"><h2>Progress</h2><span>{whenLabel(set, today)}</span></div>
            <div className="st-tiles">
              <div className="st-tile"><b className="st-num">{counts.mastered}</b><span>Mastered</span></div>
              <div className="st-tile"><b className={`st-num ${counts.familiar ? "is-bad" : ""}`}>{counts.familiar}</b><span>Still learning</span></div>
              <div className="st-tile"><b className="st-num">{counts.fresh}</b><span>Not studied</span></div>
              <div className="st-tile"><b className="st-num">{set.best ? formatTime(set.best) : "—"}</b><span>Best Match</span></div>
            </div>
          </div>
          <div className="st-panel">
            <div className="st-panel-head"><h2>Study to-dos</h2><span>{todos.filter((t) => !t.done).length || ""}</span></div>
            {todos.map((t) => <label key={t.id} className="st-todo">
              <input type="checkbox" checked={t.done} onChange={() => setData((d) => ({ ...d, todos: d.todos.map((x) => (x.id === t.id ? { ...x, done: !x.done, day: x.day || today } : x)) }))} />
              <span className={t.done ? "is-done" : ""}>{t.title}</span>
            </label>)}
            <form className="st-add" onSubmit={(e) => { e.preventDefault(); addTodo(); }}>
              <input className="st-input" value={todo} onChange={(e) => setTodo(e.target.value)} placeholder="Add a to-do, like “Practice test”" aria-label="New study to-do" maxLength={200} />
              <button type="submit" className="st-b is-soft" disabled={!todo.trim()}>Add</button>
            </form>
            <div className="st-phone-only" style={{ gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="st-b is-soft" onClick={() => go("learn")} disabled={set.cards.length < 2}>Learn</button>
              <button type="button" className="st-b is-soft" onClick={() => go("match")} disabled={set.cards.length < 2}>Match</button>
            </div>
          </div>
          {set.testDate === "" && <button type="button" className="st-link" onClick={() => go("edit")}>Add a test date</button>}
        </aside>
      </div>}
  </div>;
}

// ------------------------------------------------------------------------------------------------ Learn

function Learn({ set, setData, today, close }: { set: StudySet; setData: SetData; today: string; close: () => void }) {
  const [seed] = useState(() => Date.now() % 100000);
  const [queue, setQueue] = useState(() => learnQueue(set, learningCards(set).length === 0, seed));
  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const total = useRef(queue.length);
  const q = pos < queue.length ? learnQuestion(set, queue[pos], seed + pos) : null;
  const ok = picked !== null && q && picked === q.answer;
  const counts = learnCounts(set);

  const choose = (opt: string) => {
    if (!q || picked !== null) return;
    setPicked(opt);
    const good = opt === q.answer;
    const card = set.cards.find((c) => c.id === q.cardId);
    setData((d) => updateCard(d, set.id, q.cardId, good ? { known: true } : { known: false, misses: (card?.misses ?? 0) + 1 }, today));
    if (good) setRight((n) => n + 1);
    else setQueue((list) => [...list, q.cardId]); // asked again at the end
  };
  const next = () => { setPicked(null); setPos((n) => n + 1); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (picked !== null && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); }
      else if (q && picked === null && /^[1-4]$/.test(e.key)) { const o = q.options[Number(e.key) - 1]; if (o !== undefined) choose(o); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return <div data-testid="study-learn">
    <div className="st-bar-head">
      <div className="st-bar-head-left"><button type="button" className="st-close" onClick={close} aria-label="Close Learn"><X size={18} /></button><b>{set.name || "Untitled set"}</b><span className="st-muted">Learn</span></div>
      <div className="st-bar-head-right st-num"><span><b>{right}</b> / {total.current} right</span></div>
    </div>
    <div className="st-thin" aria-hidden><span style={{ width: `${total.current ? (Math.min(right, total.current) / total.current) * 100 : 0}%` }} /></div>
    {!q ? <div className="st-learn"><div className="st-won">
      <b className="st-won-time">Done</b>
      <span className="st-muted">Every term answered right. {masteredPct(set)}% of the set mastered.</span>
      <div className="st-won-row">
        <button type="button" className="st-b is-ink" onClick={close}>Back to flashcards</button>
        <button type="button" className="st-b is-soft" onClick={() => { const list = learnQueue(set, true, seed + 99); total.current = list.length; setQueue(list); setPos(0); setRight(0); }}>Learn every term again</button>
      </div>
    </div></div> : <div className="st-learn">
      <div><span className="st-learn-label">Definition</span><h1>{q.prompt || "—"}</h1></div>
      <div>
        <p className="st-note" style={{ marginBottom: 10 }}>Choose the matching term</p>
        <div className="st-opts">
          {q.options.map((o, n) => {
            const state = picked === null ? "" : o === q.answer ? "is-right" : o === picked ? "is-wrong" : "";
            return <button key={o + n} type="button" className={`st-opt ${state}`} disabled={picked !== null} onClick={() => choose(o)}><i>{n + 1}</i><span>{o}</span></button>;
          })}
        </div>
      </div>
      {picked !== null && <div className="st-feedback" role="status">
        <div>{ok ? <b className="is-ok">Right</b> : <b className="is-bad">Not quite</b>}<span>{ok ? "Nice work." : `The answer is “${q.answer}”. It comes back at the end.`}</span></div>
        <button type="button" className="st-b is-ink" onClick={next} autoFocus>Continue</button>
      </div>}
    </div>}
    <div className="st-foot st-num"><span><b>{counts.mastered}</b> mastered</span><span><b>{counts.familiar}</b> familiar</span><span><b>{counts.fresh}</b> not studied</span></div>
  </div>;
}

// ------------------------------------------------------------------------------------------------ Match

function Match({ set, setData, today, close }: { set: StudySet; setData: SetData; today: string; close: () => void }) {
  const [round, setRound] = useState(0);
  const tiles = useMemo<MatchTile[]>(() => matchTiles(set, Date.now() % 100000 + round), [round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [on, setOn] = useState<string | null>(null);
  const [miss, setMiss] = useState<string[]>([]);
  const [penalty, setPenalty] = useState(0);
  const [start, setStart] = useState(() => performance.now());
  const [now, setNow] = useState(() => performance.now());
  const [final, setFinal] = useState<number | null>(null);
  const [best, setBest] = useState(false);
  const pairs = tiles.length / 2;

  useEffect(() => {
    if (final !== null) return;
    const t = window.setInterval(() => setNow(performance.now()), 100);
    return () => window.clearInterval(t);
  }, [final]);

  const again = () => { setRound((r) => r + 1); setGone(new Set()); setOn(null); setMiss([]); setPenalty(0); setFinal(null); setBest(false); const t = performance.now(); setStart(t); setNow(t); };

  const tap = (tile: MatchTile) => {
    if (final !== null || gone.has(tile.id)) return;
    if (!on) { setOn(tile.id); setMiss([]); return; }
    if (on === tile.id) { setOn(null); return; }
    const first = tiles.find((x) => x.id === on)!;
    if (first.pair === tile.pair) {
      const next = new Set(gone); next.add(first.id); next.add(tile.id);
      setGone(next); setOn(null);
      setData((d) => updateCard(d, set.id, tile.pair, {}, today));
      if (next.size === tiles.length) {
        const ms = performance.now() - start + penalty;
        setFinal(ms);
        const isBest = !set.best || ms < set.best;
        setBest(isBest);
        if (isBest) setData((d) => updateSet(d, set.id, { best: Math.round(ms) }));
      }
    } else {
      setMiss([first.id, tile.id]); setOn(null); setPenalty((p) => p + MISS_PENALTY_MS);
      window.setTimeout(() => setMiss([]), 450);
    }
  };
  const elapsed = (final ?? now - start + penalty);

  return <div data-testid="study-match">
    <div className="st-bar-head">
      <div className="st-bar-head-left"><button type="button" className="st-close" onClick={close} aria-label="Close Match"><X size={18} /></button><b>{set.name || "Untitled set"}</b><span className="st-muted">Match</span></div>
      <div className="st-bar-head-right st-num"><span><b>{formatTime(elapsed)}</b></span>{set.best > 0 && <span>Best {formatTime(set.best)}</span>}</div>
    </div>
    <div className="st-thin" aria-hidden><span style={{ width: `${pairs ? (gone.size / tiles.length) * 100 : 0}%` }} /></div>
    <div className="st-match">
      {pairs < 2 ? <p className="st-note">Match needs at least two terms with definitions.</p> : final !== null ? <div className="st-won" role="status">
        <span className="st-muted">{best ? "A new best time" : "Your time"}</span>
        <b className="st-won-time st-num">{formatTime(final)}</b>
        <span className="st-muted st-num">{set.best && !best ? `Best ${formatTime(set.best)}` : `${pairs} pairs`}{penalty ? ` · ${penalty / 1000}s added for misses` : ""}</span>
        <div className="st-won-row"><button type="button" className="st-b is-ink" onClick={again}>Play again</button><button type="button" className="st-b is-soft" onClick={close}>Back to flashcards</button></div>
      </div> : <>
        <div><h1>Match the terms</h1><p className="st-note">Tap a term, then its definition. A miss adds {MISS_PENALTY_MS / 1000} second. {pairs < MATCH_PAIRS ? "" : `${MATCH_PAIRS} pairs each round.`}</p></div>
        <div className="st-grid">
          {tiles.map((t) => <button key={t.id} type="button" className={`st-tile-btn ${t.term ? "is-term" : ""} ${on === t.id ? "is-on" : ""} ${miss.includes(t.id) ? "is-miss" : ""} ${gone.has(t.id) ? "is-gone" : ""}`}
            onClick={() => tap(t)} aria-pressed={on === t.id} aria-hidden={gone.has(t.id)} tabIndex={gone.has(t.id) ? -1 : 0}>{t.text}</button>)}
        </div>
      </>}
    </div>
  </div>;
}

// ------------------------------------------------------------------------------------------------ Making a set

function EditSet({ set, today, say, onSave, onCancel, onDelete }: { set?: StudySet; today: string; say: (m: string) => void; onSave: (s: StudySet) => void; onCancel: () => void; onDelete?: () => void }) {
  const [draft, setDraft] = useState<StudySet>(() => set ?? { ...newSet(makeId(), today), cards: [newCard(makeId()), newCard(makeId()), newCard(makeId())] });
  const [paste, setPaste] = useState("");
  const [pasting, setPasting] = useState(false);
  const change = (id: string, k: "term" | "def", v: string) => setDraft((d) => ({ ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, [k]: v } : c)) }));
  const importPaste = () => {
    const got = parseTerms(paste);
    if (!got.length) return say("Nothing to add. Put one term per line, like “term - definition”.");
    setDraft((d) => {
      const kept = d.cards.filter((c) => c.term.trim() || c.def.trim());
      return { ...d, cards: [...kept, ...got.map((g) => newCard(makeId(), g.term, g.def))].slice(0, MAX_CARDS) };
    });
    say(`${got.length} ${got.length === 1 ? "term" : "terms"} added.`);
    setPaste(""); setPasting(false);
  };
  const save = () => {
    const cards = draft.cards.map((c) => ({ ...c, term: c.term.trim(), def: c.def.trim() })).filter((c) => c.term || c.def);
    if (!draft.name.trim()) return say("Give the set a name.");
    if (!cards.length) return say("Add at least one term.");
    onSave({ ...draft, name: draft.name.trim().slice(0, 120), subject: draft.subject.trim().slice(0, 60), cards });
  };

  return <div className="st-stack" data-testid="study-edit">
    <QpHead trail={<button type="button" className="st-link" onClick={onCancel}>{set ? set.name || "Untitled set" : "Study"}</button>} title={set ? "Edit set" : "New set"}
      actions={<><QpButton onClick={onCancel}>Cancel</QpButton><QpButton kind="main" onClick={save} testId="study-save">Save</QpButton></>} />
    <div className="st-form">
      <div className="st-fields">
        <label className="st-field">Name<input className="st-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Cell parts" maxLength={120} autoFocus={!set} /></label>
        <label className="st-field">Subject<input className="st-input" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} placeholder="Biology" maxLength={60} /></label>
        <label className="st-field">Test date<input className="st-input" type="date" value={draft.testDate} onChange={(e) => setDraft({ ...draft, testDate: e.target.value })} /></label>
      </div>
      <div className="st-sec">
        <div className="st-sec-head"><h2>Terms</h2><span className="st-num">{draft.cards.length} / {MAX_CARDS}</span></div>
        {pasting ? <div className="st-panel">
          <label className="st-field">Paste a list: one term per line, with a tab, “ - ” or “: ” before its definition (as study apps and spreadsheets copy them)
            <textarea className="st-input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"Mitochondria - Makes the cell's energy\nRibosome - Builds proteins"} autoFocus /></label>
          <div className="st-add" style={{ justifyContent: "flex-end" }}><button type="button" className="st-b is-soft" onClick={() => setPasting(false)}>Cancel</button><button type="button" className="st-b is-ink" onClick={importPaste} disabled={!paste.trim()}>Add {parseTerms(paste).length || ""} terms</button></div>
        </div> : <button type="button" className="st-link" onClick={() => setPasting(true)}>Paste a list of terms</button>}
        {draft.cards.map((c, n) => <div key={c.id} className="st-term">
          <b className="st-num">{n + 1}</b>
          <input className="st-input" value={c.term} onChange={(e) => change(c.id, "term", e.target.value)} placeholder="Term" aria-label={`Term ${n + 1}`} maxLength={300} />
          <input className="st-input" value={c.def} onChange={(e) => change(c.id, "def", e.target.value)} placeholder="Definition" aria-label={`Definition ${n + 1}`} maxLength={1000} />
          <button type="button" className="st-due-send" onClick={() => setDraft((d) => ({ ...d, cards: d.cards.filter((x) => x.id !== c.id) }))} aria-label={`Remove term ${n + 1}`}><Trash2 size={16} /></button>
        </div>)}
        <button type="button" className="st-b is-soft" style={{ alignSelf: "flex-start" }} disabled={draft.cards.length >= MAX_CARDS} onClick={() => setDraft((d) => ({ ...d, cards: [...d.cards, newCard(makeId())] }))}><Plus size={16} />Add a term</button>
      </div>
      {onDelete && <button type="button" className="st-b is-line" style={{ alignSelf: "flex-start" }} onClick={() => { if (window.confirm(`Delete “${set?.name || "this set"}” and its terms?`)) onDelete(); }}><Trash2 size={16} />Delete set</button>}
    </div>
  </div>;
}
