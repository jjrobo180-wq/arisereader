// A kid takes an online quiz on their laptop (shared/onlineQuiz.ts): arisetodo.com/q/CODE, or /q and type the code.
// Their name, then the questions, then hand it in. Graded on the server; no account. Their answers are kept on this
// laptop until it's handed in, so a refresh loses nothing.
// The teacher's settings (QuizSettings) decide the rest: the layout (step by step: a short reading part on a card,
// then its question; one question at a time; or every question on one page), the colors and text size, a time limit
// and whether the clock shows, right or wrong straight away with more tries, which questions (a random set), "Read it
// to me" in an AI voice, going back, a last look before handing in, the pass mark and what shows at the end.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, Loader2, RotateCcw, Send, Square, Volume2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { sayAI, stopAiVoice } from "@/lib/aiVoice";
import { DEFAULT_SETTINGS, questionsFor, type OnlineQuiz, type QuizQ, type QuizSettings, type QuizTheme } from "@shared/onlineQuiz";
import { MathText, useKatexCss } from "@/components/OnlineQuizzes";
import { mix } from "@shared/coachBrand";
import { FONT_INFO, THEME_COLORS, ZOOM, headerUrl, isDark, quizColors } from "@shared/quizDesign";

type KidQ = Omit<QuizQ, "answer">;
type KidQuiz = Omit<OnlineQuiz, "questions"> & { questions: KidQ[] };
type CheckState = { mark: 0 | 1 | null; done: boolean; answer?: string; tries: number; wrong: string[] };
type Done = { score?: number; total?: number; marks?: Record<string, 0 | 1 | null>; right?: Record<string, string>; pass?: boolean; passPct?: number; message?: string };

/** Each theme: the band, the buttons, a soft fill for picked answers, and the page behind. */
export { THEME_COLORS, quizColors };
const big = "inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 text-lg font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
const plain = (t: string) => String(t || "").replace(/\$([^$]+)\$/g, "$1").replace(/\\[a-z]+\{?/gi, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

export default function TakeQuiz({ code: given }: { code?: string }) {
  useKatexCss();
  const [code, setCode] = useState((given || "").toUpperCase());
  const [typed, setTyped] = useState("");
  const [quiz, setQuiz] = useState<KidQuiz | null>(null);
  const [closed, setClosed] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const store = `arise-quiz:${code}`;
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(store) || "{}"); } catch { return {}; } }, [store]);
  const [name, setName] = useState<string>(saved.name || "");
  const [started, setStarted] = useState<boolean>(!!saved.started);
  const [startedAt, setStartedAt] = useState<number>(saved.startedAt || 0);
  const [answers, setAnswers] = useState<Record<string, string>>(saved.answers || {});
  const [firstTries, setFirstTries] = useState<Record<string, string>>(saved.firstTries || {});
  const [checks, setChecks] = useState<Record<string, CheckState>>(saved.checks || {});
  const [at, setAt] = useState<number>(saved.at || 0);
  const [done, setDone] = useState<Done | null>(saved.done || null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [speaking, setSpeaking] = useState("");
  useEffect(() => { try { localStorage.setItem(store, JSON.stringify({ name, started, startedAt, answers, firstTries, checks, at, done })); } catch { /* fine */ } }, [store, name, started, startedAt, answers, firstTries, checks, at, done]);
  useEffect(() => () => stopAiVoice(), []);

  useEffect(() => {
    if (!code) return;
    setLoading(true); setError(""); setClosed("");
    fetch(`${API_BASE}/api/q/${code}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "That quiz didn't open.");
      if (d.closed) setClosed(d.title || "This quiz"); else setQuiz(d.quiz);
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [code]);

  const st: QuizSettings = { ...DEFAULT_SETTINGS, ...(quiz?.settings || {}) };
  const C = quizColors(st);
  const banner = headerUrl(st.header, C.accent, st.headerImage);
  const onDark = isDark(C.ground);
  const steps = st.layout === "steps", all = st.layout === "all";
  // Each kid gets their own questions and order when the teacher asks for it (the same back after a refresh).
  const questions = useMemo(() => (quiz ? questionsFor(quiz, name) : []), [quiz, name]);
  const q = questions[at];
  const answered = questions.filter((x) => (answers[x.id] || "").trim()).length;
  const instant = st.feedback === "instant" && !all;
  const chk = q ? checks[q.id] : undefined;

  async function handIn() {
    setSending(true); setError(""); stopAiVoice();
    try {
      const r = await fetch(`${API_BASE}/api/q/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, answers, ...(instant ? { firstTries } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "It didn't send. Check the internet and try again.");
      setDone(d);
    } catch (e: any) { setError(e.message); } finally { setSending(false); }
  }

  // The time limit: it's handed in as it is when time runs out (the clock shows unless the teacher hid it).
  const left = st.minutes && startedAt ? Math.max(0, st.minutes * 60_000 - (now - startedAt)) : null;
  const sentAtZero = useRef(false);
  useEffect(() => { if (!st.minutes || !started || done) return; const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, [st.minutes, started, done]);
  useEffect(() => { if (left === 0 && started && !done && !sending && !sentAtZero.current) { sentAtZero.current = true; void handIn(); } }); // eslint-disable-line react-hooks/exhaustive-deps

  async function check() {
    if (!q) return;
    const given = (answers[q.id] || "").trim();
    if (!given) return;
    setChecking(true); setError("");
    const prev = checks[q.id];
    const tryNo = (prev?.tries || 0) + 1;
    if (!firstTries[q.id]) setFirstTries((f) => ({ ...f, [q.id]: given }));
    try {
      const r = await fetch(`${API_BASE}/api/q/${code}/check`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: q.id, answer: given, try: tryNo }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "That didn't check. Try again.");
      setChecks((c) => ({ ...c, [q.id]: { mark: d.mark, done: !!d.done, answer: d.answer, tries: tryNo, wrong: d.mark === 0 ? [...(prev?.wrong || []), given] : prev?.wrong || [] } }));
      if (d.mark === 0 && !d.done) setAnswers((a) => ({ ...a, [q.id]: q.kind === "choice" || q.kind === "truefalse" ? "" : a[q.id] }));
    } catch (e: any) { setError(e.message); } finally { setChecking(false); }
  }

  // "Read it to me": the app's AI voice (never the phone's robot voice). Tap again to stop.
  const say = (key: string, text: string) => {
    if (speaking === key) { stopAiVoice(); setSpeaking(""); return; }
    setSpeaking(key);
    void sayAI(plain(text), { voice: st.voice, fastStart: true, onEnd: () => setSpeaking((k) => (k === key ? "" : k)), onError: () => setSpeaking((k) => (k === key ? "" : k)) });
  };
  const sayBtn = (key: string, text: string) => st.readAloud ? <button type="button" onClick={() => say(key, text)} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border-2 border-slate-200 bg-white px-4 text-[15px] font-semibold text-slate-700 hover:border-slate-300" data-testid="take-read-aloud" aria-pressed={speaking === key}>
    {speaking === key ? <><Square className="h-4 w-4" /> Stop</> : <><Volume2 className="h-4 w-4" /> Read it to me</>}</button> : null;

  // The top: the teacher's banner (a drawn one or their own picture) above a title card, like Google Forms; or, with
  // no banner, a colored band with the title.
  const lead = steps ? "Read each part, then answer the question under it." : all ? "Answer every question, then hand it in at the bottom." : "One question at a time.";
  const dots = st.showProgress && started && !all && questions.length > 0;
  const shell = (body: React.ReactNode, band = false) => <div className={`min-h-screen ${onDark ? "text-white" : "text-slate-900"}`} style={{ background: C.ground, fontFamily: FONT_INFO[st.font]?.stack }}>
    <div style={{ zoom: ZOOM[st.textSize] } as React.CSSProperties}>
      {band && quiz && banner && <div className="mx-auto max-w-2xl px-4 pt-6" data-testid="take-banner">
        <img src={banner} alt="" className="aspect-[4/1] w-full rounded-[22px] object-cover shadow-[0_10px_30px_rgba(10,40,50,.12)]" />
        <div className="mt-3 rounded-[22px] border-t-[10px] bg-white px-6 py-5 text-slate-900 shadow-[0_10px_30px_rgba(10,40,50,.10)]" style={{ borderTopColor: C.accent }}>
          <h1 className="text-[clamp(22px,4vw,32px)] font-extrabold leading-tight">{quiz.title}</h1>
          <p className="mt-1 text-[15px] text-slate-600">{name && started ? `${name} · ` : ""}{lead}</p>
          {dots && <div className="mt-4 flex gap-1.5" aria-hidden>{questions.map((x, i) => <i key={x.id} className="h-2 flex-1 rounded-full" style={{ background: i < at || done ? C.accent : i === at ? mix(C.accent, "#ffffff", 0.45) : "#e2e8f0" }} />)}</div>}
        </div>
      </div>}
      {band && quiz && !banner && <div className="px-4 pb-16 pt-6 text-white" style={{ background: C.dark }}><div className="mx-auto max-w-2xl">
        <h1 className="text-[clamp(22px,4vw,32px)] font-extrabold leading-tight">{quiz.title}</h1>
        <p className="mt-1 text-[15px] text-white/80">{name && started ? `${name} · ` : ""}{lead}</p>
        {dots && <div className="mt-4 flex gap-1.5" aria-hidden>{questions.map((x, i) => <i key={x.id} className="h-2 flex-1 rounded-full" style={{ background: i < at || done ? "#fff" : i === at ? C.accent : "rgba(255,255,255,.25)" }} />)}</div>}
      </div></div>}
      <div className={`mx-auto w-full max-w-2xl px-4 ${band && !banner ? "-mt-10 pb-10" : band ? "pb-10 pt-4" : "py-8"}`}>{body}</div>
    </div>
  </div>;
  const card = "rounded-[22px] bg-white p-6 text-slate-900 shadow-[0_10px_30px_rgba(10,40,50,.12)] ring-1 ring-black/[.04] sm:p-8";
  const accentBtn = { background: C.accent, color: "#fff" };

  if (!code) return shell(<form className="mx-auto mt-16 max-w-sm rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200" onSubmit={(e) => { e.preventDefault(); setCode(typed.trim().toUpperCase()); }} data-testid="take-code">
    <h1 className="text-2xl font-extrabold">Take a quiz</h1>
    <p className="mt-1 text-slate-600">Type the code your teacher gave you.</p>
    <input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} autoFocus inputMode="text" autoCapitalize="characters" aria-label="Quiz code" placeholder="ABC123" className="mt-4 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-center font-mono text-3xl font-bold tracking-[.3em] outline-none focus:border-violet-500" />
    <button type="submit" disabled={typed.length !== 6} className={`${big} mt-4 w-full bg-violet-700 text-white`}>Go</button>
  </form>);
  if (loading) return shell(<p className="mt-20 flex items-center justify-center gap-2 text-lg text-slate-600"><Loader2 className="h-5 w-5 animate-spin" /> Opening the quiz…</p>);
  if (error && !quiz) return shell(<div className="mt-16 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200"><p className="text-lg font-bold">{error}</p><button type="button" className={`${big} mt-4 bg-slate-900 text-white`} onClick={() => { setCode(""); setTyped(""); }}>Type another code</button></div>);
  if (closed) return shell(<div className="mt-16 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200"><h1 className="text-2xl font-extrabold">{closed}</h1><p className="mt-2 text-lg text-slate-600">This quiz is closed. Ask your teacher.</p></div>);
  if (!quiz) return shell(null);

  const restart = () => { setDone(null); setStarted(false); setStartedAt(0); setName(""); setAnswers({}); setFirstTries({}); setChecks({}); setAt(0); sentAtZero.current = false; };
  if (done) {
    const pct = done.total ? Math.round(((done.score || 0) / done.total) * 100) : 0;
    return shell(<div className={`${card} text-center`} data-testid="take-done">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-8 w-8" /></span>
      <h1 className="mt-4 text-3xl font-extrabold">Handed in!</h1>
      <p className="mt-1 text-lg text-slate-600">Nice work, {name.split(" ")[0]}.</p>
      {typeof done.score === "number" && done.total ? <div className="mt-5 flex flex-wrap items-center justify-center gap-4">
        <span className="grid h-28 w-28 place-items-center rounded-full" style={{ background: `conic-gradient(${C.accent} 0 ${pct}%, #e2e8f0 ${pct}% 100%)` }}><span className="grid h-[88px] w-[88px] place-items-center rounded-full bg-white text-2xl font-extrabold">{done.score}/{done.total}</span></span>
        {typeof done.pass === "boolean" && <span className={`rounded-full px-4 py-2 text-lg font-bold ${done.pass ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>{done.pass ? "You passed!" : `Not passed yet (${done.passPct}% passes)`}</span>}
      </div> : null}
      {done.message && <p className="mx-auto mt-4 max-w-md rounded-2xl bg-slate-50 px-4 py-3 text-[16px] text-slate-700">{done.message}</p>}
      {done.marks && <ol className="mx-auto mt-6 max-w-lg space-y-1.5 text-left">{questions.map((x, i) => { const m = done.marks![x.id]; return <li key={x.id} className="rounded-xl bg-slate-50 px-3 py-2">
        <div className="flex items-center gap-3"><span className="w-6 text-sm font-bold text-slate-500">{i + 1}</span><span className="min-w-0 flex-1 text-sm"><MathText text={x.prompt} /></span><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${m === 1 ? "bg-emerald-100 text-emerald-800" : m === 0 ? "bg-rose-100 text-rose-800" : "bg-slate-200 text-slate-700"}`}>{m === 1 ? "Right" : m === 0 ? "Not yet" : "Teacher reads"}</span></div>
        {m === 0 && done.right?.[x.id] && <p className="ml-9 mt-1 text-xs text-slate-600">Right answer: <b><MathText text={done.right[x.id]} /></b></p>}
      </li>; })}</ol>}
      <button type="button" className="mt-6 text-sm font-semibold text-slate-500 underline-offset-2 hover:underline" onClick={restart} data-testid="take-next-kid">Someone else's turn on this laptop</button>
    </div>, true);
  }

  if (!started) return shell(<form className={card} onSubmit={(e) => { e.preventDefault(); if (name.trim()) { setStarted(true); setStartedAt(Date.now()); setNow(Date.now()); } }} data-testid="take-name">
    <p className="text-[17px] font-semibold text-slate-700">{st.count && st.count < quiz.questions.length ? st.count : quiz.questions.length} questions{st.minutes ? ` · ${st.minutes} minutes` : ""}</p>
    {quiz.instructions && <p className="mt-1 text-slate-600">{quiz.instructions}</p>}
    <ul className="mt-3 space-y-1 text-[15px] text-slate-600">
      {st.minutes > 0 && <li className="flex items-center gap-2"><Clock className="h-4 w-4" /> You have {st.minutes} minutes. It hands in by itself when time is up.</li>}
      {instant && <li className="flex items-center gap-2"><Check className="h-4 w-4" /> You'll see right away if each answer is right.{st.tries !== 1 ? " If not, look back and try again." : ""}</li>}
      {st.readAloud && <li className="flex items-center gap-2"><Volume2 className="h-4 w-4" /> Tap "Read it to me" to hear any part out loud.</li>}
      {st.attempts === "once" && <li className="flex items-center gap-2"><Send className="h-4 w-4" /> You can hand it in once.</li>}
    </ul>
    <label className="mt-6 block text-lg font-bold">Your name
      <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoFocus autoComplete="name" className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl font-semibold outline-none" placeholder="First and last name" /></label>
    <button type="submit" disabled={!name.trim()} className={`${big} mt-5 w-full`} style={accentBtn}>Start <ArrowRight className="h-5 w-5" /></button>
  </form>, true);

  const mm = left !== null ? `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}` : "";
  const timer = left !== null && st.showTimer && <div className={`mb-3 flex items-center justify-end gap-2 text-sm font-bold ${left < 60_000 ? "text-rose-500" : onDark ? "text-white/80" : "text-slate-600"}`} role="timer" aria-live={left < 60_000 ? "polite" : "off"} data-testid="take-timer"><Clock className="h-4 w-4" /> {mm} left</div>;

  /** One question's answer area (choices, true or false, a number, or writing). */
  const answerArea = (x: KidQ, locked: boolean, c?: CheckState) => {
    const set = (v: string) => { if (!locked) setAnswers((a) => ({ ...a, [x.id]: v })); };
    const bad = (v: string) => !!c && !c.done && c.wrong.includes(v);
    return <div className="mt-5">
      {x.kind === "choice" && <div className="grid gap-2.5">{(x.choices || []).map((ch, i) => { const on = answers[x.id] === ch, wrong = bad(ch), good = !!c?.done && c.mark === 1 && on; return <button key={i} type="button" disabled={wrong || locked} onClick={() => set(ch)} aria-pressed={on}
        className="flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg transition disabled:cursor-default" style={{ borderColor: good ? "#10b981" : wrong ? "#fda4af" : on ? C.accent : "#e2e8f0", background: good ? "#ecfdf5" : wrong ? "#fff1f2" : on ? C.soft : "#fff", opacity: wrong ? 0.7 : 1 }}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-bold" style={{ background: good ? "#059669" : wrong ? "#f43f5e" : on ? C.accent : "#f1f5f9", color: good || wrong || on ? "#fff" : "#475569" }}>{wrong ? <X className="h-4 w-4" /> : good ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + i)}</span><MathText text={ch} /></button>; })}</div>}
      {x.kind === "truefalse" && <div className="grid grid-cols-2 gap-3">{["True", "False"].map((v) => <button key={v} type="button" disabled={bad(v) || locked} onClick={() => set(v)} aria-pressed={answers[x.id] === v} className="min-h-16 rounded-2xl border-2 text-xl font-bold disabled:opacity-60" style={{ borderColor: answers[x.id] === v ? C.accent : "#e2e8f0", background: answers[x.id] === v ? C.soft : "#fff" }}>{v}</button>)}</div>}
      {x.kind === "number" && <input value={answers[x.id] || ""} disabled={locked} onChange={(e) => set(e.target.value.slice(0, 40))} inputMode="decimal" aria-label="Your answer" placeholder="Type a number (like 12, 3/4 or 2.5)" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-2xl font-semibold outline-none" />}
      {x.kind === "short" && <textarea value={answers[x.id] ?? (x.starter ? `${x.starter} ` : "")} disabled={locked} onChange={(e) => set(e.target.value.slice(0, 2000))} rows={3} aria-label="Your answer" placeholder="Type your answer" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl outline-none" />}
    </div>;
  };
  const reading = (x: KidQ) => x.passage ? <>
    <div className="mt-2">{sayBtn(`p${x.id}`, `${x.passage}. ${x.prompt}`)}</div>
    <div className={`mb-5 mt-3 max-h-[45vh] overflow-y-auto rounded-2xl p-4 ${steps ? "border-2 text-[19px] leading-[1.75]" : "text-[17px] leading-relaxed"}`} style={{ background: steps ? "#fbfcfd" : C.soft, borderColor: steps ? "#dbe3e6" : undefined }}>{x.passage.split(/\n{2,}/).map((p, k) => <p key={k} className="mb-3 last:mb-0"><MathText text={p} /></p>)}</div>
  </> : null;
  const handInBtn = (cls = "") => <button type="button" onClick={() => void handIn()} disabled={sending} className={`${big} bg-emerald-600 text-white ${cls}`} data-testid="take-hand-in">{sending ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending…</> : <><Send className="h-5 w-5" /> Hand it in</>}</button>;

  // Every question on one page.
  if (all) return shell(<div data-testid="take-quiz">
    {timer}
    <div className="space-y-4">{questions.map((x, i) => <section key={x.id} className={card}>
      <p className="text-sm font-bold" style={{ color: C.accent }}>Question {i + 1} of {questions.length}</p>
      {reading(x)}
      <div className="flex items-start gap-3"><h2 className="mt-1 flex-1 text-2xl font-bold leading-snug"><MathText text={x.prompt} /></h2>{!x.passage && sayBtn(`q${x.id}`, `${x.prompt}. ${(x.choices || []).join(". ")}`)}</div>
      {answerArea(x, false)}
    </section>)}</div>
    {error && <p className="mt-3 text-rose-700" role="alert">{error}</p>}
    <section className={`${card} mt-4`}>
      <p className="text-slate-600">{answered === questions.length ? "You answered every question." : `${questions.length - answered} not answered yet.`}</p>
      {handInBtn("mt-3 w-full")}
    </section>
  </div>, true);

  const review = at >= questions.length;
  const canNext = !instant || !!chk?.done;
  const lastQ = at === questions.length - 1;
  return shell(<div data-testid="take-quiz">
    {timer}
    {!review && q && <section className={card}>
      <p className="text-sm font-bold" style={{ color: C.accent }}>{steps && q.passage ? `Part ${questions.slice(0, at + 1).filter((x) => x.passage).length}` : `Question ${at + 1} of ${questions.length}`}</p>
      {reading(q)}
      {steps && q.passage && <p className="text-sm font-bold text-slate-500">Question {at + 1} of {questions.length}</p>}
      <div className="flex items-start gap-3">
        <h2 className="mt-1 flex-1 text-2xl font-bold leading-snug"><MathText text={q.prompt} /></h2>
        {!q.passage && sayBtn(`q${q.id}`, `${q.prompt}. ${(q.choices || []).join(". ")}`)}
      </div>
      {answerArea(q, instant && !!chk?.done, instant ? chk : undefined)}
      {instant && chk && <p className={`mt-4 rounded-xl px-4 py-3 text-[16px] font-semibold ${chk.mark === 1 ? "bg-emerald-50 text-emerald-800" : chk.mark === null ? "bg-slate-100 text-slate-700" : "bg-rose-50 text-rose-800"}`} role="status" data-testid="take-feedback">
        {chk.mark === 1 ? "✓ That's right!" : chk.mark === null ? "Saved. Your teacher will read it." : chk.done ? <>Not quite.{chk.answer ? <> The right answer is <b><MathText text={chk.answer} /></b>.</> : ""}</> : "Not quite. Look back at the reading and try again."}</p>}
      {instant && !chk?.done && <button type="button" onClick={() => void check()} disabled={checking || !(answers[q.id] || "").trim()} className={`${big} mt-4`} style={accentBtn} data-testid="take-check">{checking ? <Loader2 className="h-5 w-5 animate-spin" /> : chk ? <RotateCcw className="h-5 w-5" /> : <Check className="h-5 w-5" />} {chk ? "Check again" : "Check my answer"}</button>}
    </section>}

    {review && <section className={card} data-testid="take-review">
      <h2 className="text-2xl font-extrabold">Ready to hand it in?</h2>
      <p className="mt-1 text-slate-600">{answered === questions.length ? "You answered every question." : `${questions.length - answered} not answered yet.${st.allowBack ? " Tap one to go back to it." : ""}`}</p>
      {st.allowBack && <ol className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8">{questions.map((x, i) => <li key={x.id}><button type="button" onClick={() => setAt(i)} className={`h-12 w-full rounded-xl text-lg font-bold ${(answers[x.id] || "").trim() ? "" : "bg-amber-100 text-amber-900 ring-2 ring-amber-300"}`} style={(answers[x.id] || "").trim() ? { background: C.soft, color: C.dark } : undefined}>{i + 1}</button></li>)}</ol>}
      {error && <p className="mt-3 text-rose-700" role="alert">{error}</p>}
      {handInBtn("mt-5 w-full")}
    </section>}
    {error && !review && <p className="mt-3 text-rose-700" role="alert">{error}</p>}

    <div className="mt-4 flex justify-between gap-3">
      {st.allowBack ? <button type="button" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0} className={`${big} bg-white text-slate-800 ring-1 ring-slate-200`}><ArrowLeft className="h-5 w-5" /> Back</button> : <span />}
      {!review && (lastQ && !st.review ? (canNext ? handInBtn() : <span />)
        : <button type="button" onClick={() => { stopAiVoice(); setSpeaking(""); setAt(at + 1); }} disabled={!canNext} className={big} style={accentBtn} data-testid="take-next">{lastQ ? "Done" : "Next"} <ArrowRight className="h-5 w-5" /></button>)}
    </div>
  </div>, true);
}
