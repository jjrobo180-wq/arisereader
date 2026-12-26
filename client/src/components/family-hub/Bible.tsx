// Bible (a Plugin Store plugin in every hub; LifeHub and FamilyHub through lifeApps.tsx, WorkHub through TeacherHub.tsx).
// Design #2 of the Dec 16, 2026 Bible prototypes, "Today dashboard": today's reading from the plans you follow, your
// streak and the week, chapters read, memory verses against a goal, the verse of the day, any passage in six
// public-domain translations (bible-api.com through server/lifehubPlugins.ts), and the 66 books with a line on each.
// Reading progress is the person's own, saved to the account (useAppData("bible"), shared/bibleDaily.ts); in LifeHub
// and FamilyHub the family's saved verses still show at the bottom.
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BookMarked, Bookmark, Check, Copy, Play, RefreshCw, Search, Trash2, X } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { VERSES, forDay, type Passage } from "@shared/lifePlugins";
import {
  BIBLE_BOOKS, BIBLE_LIMITS, BIBLE_PLANS, BIBLE_TRANSLATIONS, TOTAL_CHAPTERS, bibleStreak, bibleWeek, chapterOf, chaptersRead, cleanBible,
  greeting, isTranslation, logRead, markPlanRead, planToday, startPlan, stopPlan, type BibleProgress, type BibleTranslation,
} from "@shared/bibleDaily";
import { QpButton, QpCard, QpChips, QpHead, QpPage, QpRing, QpRow, QpSection, QpStat, QpTag, QpWeek, QpBar } from "../quiet-plugin/QuietKit";
import { useLifeFeed } from "./useLifeFeed";
import type { SectionProps } from "./ui";

type Saved = { id: string; reference: string; text: string };
type Props = {
  today: string;
  say: (message: string) => void;
  /** LifeHub and FamilyHub: the family's saved verses (from before reading progress), shown and removable. */
  saved?: Saved[];
  removeSaved?: (id: string) => void;
};

/** LifeHub and FamilyHub. */
export function lifeBibleProps(p: SectionProps): Props {
  return { today: p.today, say: p.say, saved: p.family.savedVerses, removeSaved: (id) => p.setFamily((f) => ({ ...f, savedVerses: f.savedVerses.filter((v) => v.id !== id) })) };
}

const WEEKDAY = ["S", "M", "T", "W", "T", "F", "S"];
const minutesFor = (refs: string[]) => Math.max(3, refs.length * 4);
const MAIN_TRANSLATIONS = BIBLE_TRANSLATIONS.slice(0, 3);

export default function Bible({ today, say, saved = [], removeSaved }: Props) {
  const { data: b, setData } = useAppData<BibleProgress>("bible", cleanBible);
  const verse = forDay(VERSES, today);
  const [draft, setDraft] = useState("");
  const [ref, setRef] = useState("");
  const [fromPlan, setFromPlan] = useState("");
  const [book, setBook] = useState("");
  const [testament, setTestament] = useState<"OT" | "NT">("NT");
  const opened = useRef(0);
  const reader = useRef<HTMLDivElement>(null);
  const passage = useLifeFeed<Passage>(ref ? `/api/lifehub/bible?ref=${encodeURIComponent(ref)}&translation=${b.translation}` : null);
  const p = passage.data;
  const passageText = p ? p.verses.map((v) => v.text).join(" ") : "";
  const tLabel = BIBLE_TRANSLATIONS.find((t) => t.id === b.translation)?.label ?? "KJV";

  const streak = useMemo(() => bibleStreak(b.reads, today), [b.reads, today]);
  const week = useMemo(() => bibleWeek(b.reads, today), [b.reads, today]);
  const read = useMemo(() => chaptersRead(b.reads), [b.reads]);
  const todays = b.plans.map((run) => ({ run, at: planToday(b, run, today) })).filter((x) => x.at !== null) as { run: BibleProgress["plans"][number]; at: NonNullable<ReturnType<typeof planToday>> }[];
  const readToday = b.reads.some((r) => r.date === today);
  const minutesToday = week[6]?.minutes ?? 0;
  const hour = new Date().getHours();

  const open = (reference: string, planId = "") => {
    setDraft(reference); setRef(reference); setFromPlan(planId); opened.current = Date.now();
    window.setTimeout(() => reader.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const minutesSinceOpen = () => (opened.current ? Math.max(1, Math.round((Date.now() - opened.current) / 60000)) : 5);
  const look = (e: FormEvent) => { e.preventDefault(); if (draft.trim()) open(draft.trim()); };

  const finishPlanDay = (planId: string, refs: string[]) => {
    setData((x) => markPlanRead(x, planId, today, opened.current ? minutesSinceOpen() : minutesFor(refs)));
    say("Today's reading is done. Nice work.");
  };
  const logPassage = () => {
    if (!p) return;
    if (fromPlan) {
      const run = todays.find((t) => t.run.id === fromPlan);
      if (run && !run.at.doneToday) { finishPlanDay(fromPlan, run.at.refs); return; }
    }
    setData((x) => logRead(x, today, ref, minutesSinceOpen()));
    say(`${p.reference} logged as read.`);
  };
  const isMemory = (reference: string) => b.memory.some((m) => m.ref.toLowerCase() === reference.toLowerCase());
  const memorize = (reference: string, text: string) => {
    if (isMemory(reference)) return say(`${reference} is already a memory verse.`);
    if (b.memory.length >= BIBLE_LIMITS.memory) return say(`You can keep up to ${BIBLE_LIMITS.memory} memory verses.`);
    setData((x) => ({ ...x, memory: [...x.memory, { ref: reference.slice(0, 60), text: text.slice(0, 2000), added: today }] }));
    say(`${reference} added to your memory verses.`);
  };
  const copy = async (reference: string, text: string) => {
    try { await navigator.clipboard.writeText(`${text} (${reference}, ${tLabel})`); say("Copied."); } catch { say("Couldn't copy on this device."); }
  };
  const setTranslation = (t: BibleTranslation) => setData((x) => ({ ...x, translation: t }));

  // A passage opened from a plan: when the reader leaves it, nothing is logged by itself.
  useEffect(() => { if (!ref) setFromPlan(""); }, [ref]);

  const books = BIBLE_BOOKS.filter((x) => x.testament === testament);
  const openBook = BIBLE_BOOKS.find((x) => x.name === book);

  return <QpPage testId="bible-app">
    <QpHead trail="Bible" title={`${greeting(hour)}`}
      sub={readToday ? `You read ${minutesToday ? `${minutesToday} min` : ""} today${streak.current > 1 ? ` · a ${streak.current}-day streak` : ""}.` : streak.current ? `Keep your ${streak.current}-day streak going today.` : "A few minutes in the Word today."}
      actions={<QpChips label="Translation" value={b.translation} onChange={setTranslation}
        options={[...MAIN_TRANSLATIONS.map((t) => [t.id, t.label] as [BibleTranslation, string]), ...(MAIN_TRANSLATIONS.some((t) => t.id === b.translation) ? [] : [[b.translation, tLabel] as [BibleTranslation, string]])]} />} />

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 12 }}>
      <QpCard tight testId="bible-streak"><QpStat label="Streak" value={`${streak.current} ${streak.current === 1 ? "day" : "days"}`} note={`Best ${streak.best}`} /></QpCard>
      <QpCard tight><QpStat label="Chapters read" value={read.toLocaleString()} note={`of ${TOTAL_CHAPTERS.toLocaleString()}`} /><QpBar value={read / TOTAL_CHAPTERS} label="Share of the Bible read" /></QpCard>
      <QpCard tight><div style={{ display: "flex", alignItems: "center", gap: 12 }}><QpRing value={b.memory.length} total={b.memoryGoal} size={52} /><QpStat label="Memory verses" value={`${b.memory.length} of ${b.memoryGoal}`} note="Your goal" /></div></QpCard>
      <QpCard tight><span className="qp-stat-label">This week</span><QpWeek label="Days read this week" days={week.map((d, i) => ({ label: WEEKDAY[new Date(`${d.date}T12:00:00Z`).getUTCDay()], value: d.read ? Math.max(0.25, Math.min(1, d.minutes / 20)) : 0, today: i === 6 }))} /></QpCard>
    </div>

    <QpSection title="Today's reading" end={todays.length ? `${todays.filter((t) => t.at.doneToday || t.at.finished).length} of ${todays.length} done` : undefined} testId="bible-today">
      {todays.length === 0 ? <QpCard><p className="qp-sub" style={{ margin: 0 }}>Pick a reading plan below and today's chapters show up here each day.</p></QpCard>
        : <QpCard tight>{todays.map(({ run, at }) => <QpRow key={run.id}
          title={at.finished ? `${at.plan.name}: finished` : at.refs.join(", ")}
          sub={at.finished ? `All ${at.total} days read` : `${at.plan.name} · Day ${at.day} of ${at.total}`}
          done={at.doneToday || at.finished}
          end={at.finished ? <QpTag tone="ok">Done</QpTag> : at.doneToday ? <QpTag tone="ok"><Check size={12} /> Read</QpTag>
            : <span style={{ display: "flex", gap: 6 }}><QpButton onClick={() => open(at.refs[0], run.id)}><Play size={14} />Read</QpButton><QpButton kind="main" onClick={() => finishPlanDay(run.id, at.refs)}>Mark read</QpButton></span>} />)}
        </QpCard>}
    </QpSection>

    <QpSection title="Verse of the day">
      <QpCard raised>
        <blockquote style={{ margin: 0, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 22, lineHeight: 1.45, color: "var(--q-strong)" }}>{verse.text}</blockquote>
        <p className="qp-sub" style={{ marginTop: 10, fontWeight: 600 }}>{verse.reference} · KJV</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <QpButton onClick={() => memorize(verse.reference, verse.text)}><Bookmark size={14} />{isMemory(verse.reference) ? "Memorizing" : "Memorize"}</QpButton>
          <QpButton onClick={() => copy(verse.reference, verse.text)}><Copy size={14} />Copy</QpButton>
          <QpButton onClick={() => open(chapterOf(verse.reference) || verse.reference.split(":")[0])}>Read the chapter</QpButton>
        </div>
      </QpCard>
    </QpSection>

    <div ref={reader} />
    <QpSection title="Read" end={tLabel}>
      <QpCard>
        <form onSubmit={look} style={{ display: "flex", gap: 8 }}>
          <label style={{ position: "relative", flex: 1, minWidth: 0 }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--q-muted)" }} aria-hidden />
            <input className="qp-field" style={{ paddingLeft: 32 }} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} placeholder="John 3:16, Psalm 23, Romans 8:28-39" aria-label="Passage" />
          </label>
          <QpButton type="submit" kind="main" disabled={!draft.trim()}>Read</QpButton>
          {ref && <QpButton label="Close the passage" onClick={() => { setRef(""); setDraft(""); }}><X size={14} /></QpButton>}
        </form>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          <label className="qp-sub" style={{ display: "flex", alignItems: "center", gap: 6, margin: 0 }}>Translation
            <select className="qp-field" style={{ width: "auto" }} value={b.translation} onChange={(e) => { if (isTranslation(e.target.value)) setTranslation(e.target.value); }} aria-label="Translation">
              {BIBLE_TRANSLATIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        </div>
        {passage.busy && <p className="qp-sub" style={{ display: "flex", alignItems: "center", gap: 8 }}><RefreshCw size={15} className="animate-spin" />Opening {ref}…</p>}
        {passage.error && <p className="qp-sub" role="alert" style={{ color: "var(--q-bad)" }}>{passage.error}</p>}
        {p && !passage.busy && <article style={{ marginTop: 16 }} data-testid="bible-passage">
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <h2 className="qp-title" style={{ fontSize: 20, margin: 0 }}>{p.reference}</h2>
            <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <QpButton kind="main" onClick={logPassage} testId="bible-log"><Check size={14} />{fromPlan ? "Done, mark today read" : "I read this"}</QpButton>
              <QpButton onClick={() => memorize(p.reference, passageText)}><Bookmark size={14} />Memorize</QpButton>
              <QpButton onClick={() => copy(p.reference, passageText)} label="Copy"><Copy size={14} /></QpButton>
            </span>
          </div>
          <p style={{ marginTop: 12, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 17, lineHeight: 1.8, color: "var(--q-text)" }}>
            {p.verses.map((v, i) => <span key={i}><sup style={{ marginRight: 4, fontFamily: "inherit", fontSize: 10, fontWeight: 700, color: "var(--q-muted)" }}>{v.verse}</sup>{v.text} </span>)}
          </p>
          <p className="qp-sub" style={{ fontSize: 12 }}>{p.translation} · public domain</p>
        </article>}
      </QpCard>
    </QpSection>

    <QpSection title="Reading plans" end={`${b.plans.length} started`}>
      <QpCard tight>
        {BIBLE_PLANS.map((plan) => {
          const run = b.plans.find((r) => r.id === plan.id);
          return <QpRow key={plan.id} title={plan.name} sub={run ? `Day ${Math.min(run.done + 1, plan.days.length)} of ${plan.days.length}` : plan.blurb}
            tags={run ? <span style={{ display: "block", width: 160, maxWidth: "100%" }}><QpBar value={run.done / plan.days.length} label={`${plan.name} progress`} /></span> : undefined}
            end={run ? <QpButton onClick={() => { if (window.confirm(`Stop ${plan.name}? Your place in it is forgotten.`)) { setData((x) => stopPlan(x, plan.id)); say(`${plan.name} stopped.`); } }}>Stop</QpButton>
              : <QpButton kind="main" disabled={b.plans.length >= BIBLE_LIMITS.plans} onClick={() => { setData((x) => startPlan(x, plan.id, today)); say(`${plan.name} started. Day 1 is in Today's reading.`); }}>Start</QpButton>} />;
        })}
      </QpCard>
    </QpSection>

    <QpSection title="Memory verses" end={<label className="qp-sub" style={{ display: "inline-flex", alignItems: "center", gap: 6, margin: 0 }}>Goal
      <input className="qp-field" type="number" min={1} max={100} value={b.memoryGoal} style={{ width: 72, minHeight: 32, padding: "4px 8px" }} aria-label="Memory verse goal"
        onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (n >= 1 && n <= 100) setData((x) => ({ ...x, memoryGoal: n })); }} /></label>}>
      {b.memory.length === 0 ? <QpCard><p className="qp-sub" style={{ margin: 0 }}>Tap Memorize on a verse to start learning it by heart.</p></QpCard>
        : <QpCard tight>{[...b.memory].reverse().map((m) => <QpRow key={m.ref} title={m.ref} sub={m.text}
          end={<span style={{ display: "flex", gap: 4 }}><QpButton label={`Copy ${m.ref}`} onClick={() => copy(m.ref, m.text)}><Copy size={14} /></QpButton>
            <QpButton label={`Remove ${m.ref}`} kind="danger" onClick={() => setData((x) => ({ ...x, memory: x.memory.filter((y) => y.ref !== m.ref) }))}><Trash2 size={14} /></QpButton></span>} />)}
        </QpCard>}
    </QpSection>

    <QpSection title="Books" end={<QpChips label="Testament" value={testament} onChange={(t) => { setTestament(t); setBook(""); }} options={[["OT", "Old Testament"], ["NT", "New Testament"]]} />}>
      <QpCard>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {books.map((x) => <button key={x.name} type="button" className="qp-chip" aria-pressed={book === x.name} onClick={() => setBook(book === x.name ? "" : x.name)}>{x.name}</button>)}
        </div>
        {openBook && <div style={{ marginTop: 14 }} data-testid="bible-book">
          <p style={{ margin: 0, fontWeight: 600, color: "var(--q-strong)" }}>{openBook.name}</p>
          <p className="qp-sub" style={{ marginTop: 4 }}>{openBook.summary}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 10 }}>
            {Array.from({ length: openBook.chapters }, (_, i) => <button key={i} type="button" className="qp-chip" onClick={() => open(`${openBook.name} ${i + 1}`)} aria-label={`${openBook.name} chapter ${i + 1}`}>{i + 1}</button>)}
          </div>
        </div>}
      </QpCard>
    </QpSection>

    {saved.length > 0 && <QpSection title={`Saved verses · ${saved.length}`}>
      <QpCard tight>{[...saved].reverse().map((v) => <QpRow key={v.id} title={v.reference} sub={v.text}
        end={<span style={{ display: "flex", gap: 4 }}>
          <QpButton label={`Memorize ${v.reference}`} onClick={() => memorize(v.reference, v.text)}><BookMarked size={14} /></QpButton>
          {removeSaved && <QpButton label={`Remove ${v.reference}`} kind="danger" onClick={() => removeSaved(v.id)}><Trash2 size={14} /></QpButton>}
        </span>} />)}</QpCard>
    </QpSection>}
  </QpPage>;
}
