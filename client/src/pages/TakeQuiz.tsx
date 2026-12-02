// A kid takes an online quiz on their laptop (shared/onlineQuiz.ts): arisetodo.com/q/CODE, or /q and type the code.
// Their name, then one question at a time with big buttons, then hand it in. Graded on the server; no account. Their
// answers are kept on this laptop until it's handed in, so a refresh loses nothing.
// The teacher's settings (QuizSettings) decide the rest: the step-by-step look (a short reading part on a card, then
// its question, like a scaffolded worksheet), a time limit, right or wrong straight away with another try, which
// questions (a random set), "Read it to me", going back, the pass mark and what shows at the end.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Clock, Loader2, RotateCcw, Send, Volume2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { DEFAULT_SETTINGS, questionsFor, type OnlineQuiz, type QuizQ, type QuizSettings } from "@shared/onlineQuiz";
import { MathText, useKatexCss } from "@/components/OnlineQuizzes";

type KidQ = Omit<QuizQ, "answer">;
type KidQuiz = Omit<OnlineQuiz, "questions"> & { questions: KidQ[] };
type CheckState = { mark: 0 | 1 | null; done: boolean; answer?: string; tries: number; wrong: string[] };
type Done = { score?: number; total?: number; marks?: Record<string, 0 | 1 | null>; right?: Record<string, string>; pass?: boolean; passPct?: number; message?: string };
const big = "inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 text-lg font-bold transition disabled:cursor-not-allowed disabled:opacity-40";
const plain = (t: string) => String(t || "").replace(/\$([^$]+)\$/g, "$1").replace(/\\[a-z]+\{?/gi, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

/** "Read it to me": the browser's own voice, where it has one. */
function useSpeak() {
  const ok = typeof window !== "undefined" && "speechSynthesis" in window;
  const speak = useCallback((text: string) => { if (!ok) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(plain(text)); u.rate = 0.92; speechSynthesis.speak(u); } catch { /* no voice */ } }, [ok]);
  useEffect(() => () => { try { if (ok) speechSynthesis.cancel(); } catch { /* fine */ } }, [ok]);
  return ok ? speak : null;
}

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
  const speak = useSpeak();
  useEffect(() => { try { localStorage.setItem(store, JSON.stringify({ name, started, startedAt, answers, firstTries, checks, at, done })); } catch { /* fine */ } }, [store, name, started, startedAt, answers, firstTries, checks, at, done]);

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
  const steps = st.layout === "steps";
  // Each kid gets their own questions and order when the teacher asks for it (the same back after a refresh).
  const questions = useMemo(() => (quiz ? questionsFor(quiz, name) : []), [quiz, name]);
  const q = questions[at];
  const answered = questions.filter((x) => (answers[x.id] || "").trim()).length;
  const instant = st.feedback === "instant";
  const chk = q ? checks[q.id] : undefined;

  async function handIn() {
    setSending(true); setError("");
    try {
      const r = await fetch(`${API_BASE}/api/q/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, answers, ...(instant ? { firstTries } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "It didn't send. Check the internet and try again.");
      setDone(d);
    } catch (e: any) { setError(e.message); } finally { setSending(false); }
  }

  // The time limit: a clock at the top, and it's handed in as it is when time runs out.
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

  const shell = (body: React.ReactNode, band = false) => <div className={`min-h-screen text-slate-900 ${steps ? "bg-[#eaf1f2]" : "bg-[#f6f7fc]"}`}>
    {band && steps && quiz && <div className="bg-[#0f4c5c] px-4 pb-16 pt-6 text-white"><div className="mx-auto max-w-2xl">
      <h1 className="text-[clamp(22px,4vw,32px)] font-extrabold leading-tight">{quiz.title}</h1>
      <p className="mt-1 text-[15px] text-white/80">{name ? `${name} · ` : ""}Read each part, then answer the question under it.</p>
      {started && questions.length > 0 && <div className="mt-4 flex gap-1.5" aria-hidden>{questions.map((x, i) => <i key={x.id} className={`h-2 flex-1 rounded-full ${i < at || done ? "bg-white" : i === at ? "bg-[#e36414]" : "bg-white/25"}`} />)}</div>}
    </div></div>}
    <div className={`mx-auto w-full max-w-2xl px-4 ${band && steps ? "-mt-10 pb-10" : "py-8"}`}>{body}</div>
  </div>;
  const card = steps ? "rounded-[22px] bg-white p-6 shadow-[0_10px_30px_rgba(10,40,50,.14)] sm:p-8" : "rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200";
  const accent = steps ? "bg-[#e36414] text-white" : "bg-violet-700 text-white";
  const sayBtn = (text: string) => st.readAloud && speak ? <button type="button" onClick={() => speak(text)} className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-slate-200 px-4 text-[15px] font-semibold text-slate-700 hover:border-slate-300" data-testid="take-read-aloud"><Volume2 className="h-4 w-4" /> Read it to me</button> : null;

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
    return shell(<div className={`${card} mt-2 text-center`} data-testid="take-done">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-8 w-8" /></span>
      <h1 className="mt-4 text-3xl font-extrabold">Handed in!</h1>
      <p className="mt-1 text-lg text-slate-600">Nice work, {name.split(" ")[0]}.</p>
      {typeof done.score === "number" && done.total ? <div className="mt-5 flex items-center justify-center gap-4">
        <span className="grid h-28 w-28 place-items-center rounded-full" style={{ background: `conic-gradient(${steps ? "#e36414" : "#6d28d9"} 0 ${pct}%, #e2e8f0 ${pct}% 100%)` }}><span className="grid h-[88px] w-[88px] place-items-center rounded-full bg-white text-2xl font-extrabold">{done.score}/{done.total}</span></span>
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

  if (!started) return shell(<form className={`${card} mt-2`} onSubmit={(e) => { e.preventDefault(); if (name.trim()) { setStarted(true); setStartedAt(Date.now()); setNow(Date.now()); } }} data-testid="take-name">
    {!steps && <h1 className="text-3xl font-extrabold">{quiz.title}</h1>}
    <p className="mt-1 text-slate-600">{(st.count && st.count < quiz.questions.length ? st.count : quiz.questions.length)} questions{st.minutes ? ` · ${st.minutes} minutes` : ""}{quiz.instructions ? `. ${quiz.instructions}` : ""}</p>
    <ul className="mt-3 space-y-1 text-[15px] text-slate-600">
      {st.minutes > 0 && <li className="flex items-center gap-2"><Clock className="h-4 w-4" /> You have {st.minutes} minutes. It hands in by itself when time is up.</li>}
      {instant && <li className="flex items-center gap-2"><Check className="h-4 w-4" /> You'll see right away if each answer is right.{st.tries !== 1 ? ` If not, look back and try again.` : ""}</li>}
      {st.readAloud && speak && <li className="flex items-center gap-2"><Volume2 className="h-4 w-4" /> Tap "Read it to me" to hear any part out loud.</li>}
      {st.attempts === "once" && <li className="flex items-center gap-2"><Send className="h-4 w-4" /> You can hand it in once.</li>}
    </ul>
    <label className="mt-6 block text-lg font-bold">Your name
      <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoFocus autoComplete="name" className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl font-semibold outline-none focus:border-violet-500" placeholder="First and last name" /></label>
    <button type="submit" disabled={!name.trim()} className={`${big} mt-5 w-full ${accent}`}>Start <ArrowRight className="h-5 w-5" /></button>
  </form>, true);

  const review = at >= questions.length;
  const mm = left !== null ? `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}` : "";
  const canNext = !instant || !!chk?.done;
  const pick = (v: string) => { if (instant && chk?.done) return; setAnswers({ ...answers, [q!.id]: v }); };
  const wrongPicked = (v: string) => !!chk && !chk.done && chk.wrong.includes(v);
  return shell(<div data-testid="take-quiz">
    {!steps && <><div className="mb-4 flex items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-600">{quiz.title} · {name}</span>
      <span className="text-sm font-semibold text-slate-500">{answered} of {questions.length} answered</span>
    </div>
    <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${(Math.min(at, questions.length) / questions.length) * 100}%` }} /></div></>}
    {left !== null && <div className={`mb-3 flex items-center justify-end gap-2 text-sm font-bold ${left < 60_000 ? "text-rose-700" : "text-slate-600"}`} role="timer" aria-live={left < 60_000 ? "polite" : "off"} data-testid="take-timer"><Clock className="h-4 w-4" /> {mm} left</div>}

    {!review && q && <section className={card}>
      <p className={`text-sm font-bold ${steps ? "text-[#e36414]" : "text-violet-700"}`}>{steps && q.passage ? `Part ${questions.slice(0, at + 1).filter((x) => x.passage).length}` : `Question ${at + 1} of ${questions.length}`}</p>
      {q.passage && <>
        {sayBtn(`${q.passage}. ${q.prompt}`) && <div className="mt-2">{sayBtn(`${q.passage}. ${q.prompt}`)}</div>}
        <div className={`mt-3 mb-5 max-h-[45vh] overflow-y-auto rounded-2xl p-4 ${steps ? "border-2 border-[#d3dfe2] bg-[#f4f8f9] text-[19px] leading-[1.75]" : "bg-slate-50 text-[17px] leading-relaxed"}`}>{q.passage.split(/\n{2,}/).map((p, i) => <p key={i} className="mb-3 last:mb-0"><MathText text={p} /></p>)}</div>
      </>}
      {steps && q.passage && <p className="text-sm font-bold text-slate-500">Question {at + 1} of {questions.length}</p>}
      <div className="flex items-start gap-3">
        <h2 className="mt-1 flex-1 text-2xl font-bold leading-snug"><MathText text={q.prompt} /></h2>
        {!q.passage && sayBtn(`${q.prompt}. ${(q.choices || []).join(". ")}`)}
      </div>
      <div className="mt-5">
        {q.kind === "choice" && <div className="grid gap-2.5">{(q.choices || []).map((c, i) => { const on = answers[q.id] === c, bad = wrongPicked(c), good = instant && chk?.done && chk.mark === 1 && on; return <button key={i} type="button" disabled={bad || (instant && !!chk?.done)} onClick={() => pick(c)} aria-pressed={on} className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg transition disabled:cursor-default ${good ? "border-emerald-500 bg-emerald-50" : bad ? "border-rose-300 bg-rose-50 opacity-70" : on ? (steps ? "border-[#0f4c5c] bg-[#eaf1f2]" : "border-violet-600 bg-violet-50") : "border-slate-200 bg-white hover:border-slate-300"}`}>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-bold ${good ? "bg-emerald-600 text-white" : bad ? "bg-rose-500 text-white" : on ? (steps ? "bg-[#0f4c5c] text-white" : "bg-violet-600 text-white") : "bg-slate-100 text-slate-600"}`}>{bad ? <X className="h-4 w-4" /> : good ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + i)}</span><MathText text={c} /></button>; })}</div>}
        {q.kind === "truefalse" && <div className="grid grid-cols-2 gap-3">{["True", "False"].map((v) => <button key={v} type="button" disabled={wrongPicked(v) || (instant && !!chk?.done)} onClick={() => pick(v)} aria-pressed={answers[q.id] === v} className={`min-h-16 rounded-2xl border-2 text-xl font-bold disabled:opacity-60 ${answers[q.id] === v ? "border-violet-600 bg-violet-50 text-violet-900" : "border-slate-200 bg-white"}`}>{v}</button>)}</div>}
        {q.kind === "number" && <input value={answers[q.id] || ""} disabled={instant && !!chk?.done} onChange={(e) => pick(e.target.value.slice(0, 40))} inputMode="decimal" autoFocus aria-label="Your answer" placeholder="Type a number (like 12, 3/4 or 2.5)" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-2xl font-semibold outline-none focus:border-violet-500" />}
        {q.kind === "short" && <textarea value={answers[q.id] ?? (q.starter ? `${q.starter} ` : "")} disabled={instant && !!chk?.done} onChange={(e) => pick(e.target.value.slice(0, 2000))} rows={3} autoFocus aria-label="Your answer" placeholder="Type your answer" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl outline-none focus:border-violet-500" />}
      </div>
      {instant && chk && <p className={`mt-4 rounded-xl px-4 py-3 text-[16px] font-semibold ${chk.mark === 1 ? "bg-emerald-50 text-emerald-800" : chk.mark === null ? "bg-slate-100 text-slate-700" : "bg-rose-50 text-rose-800"}`} role="status" data-testid="take-feedback">
        {chk.mark === 1 ? "✓ That's right!" : chk.mark === null ? "Saved. Your teacher will read it." : chk.done ? <>Not quite.{chk.answer ? <> The right answer is <b><MathText text={chk.answer} /></b>.</> : ""}</> : "Not quite. Look back at the reading and try again."}</p>}
      {instant && !chk?.done && <button type="button" onClick={() => void check()} disabled={checking || !(answers[q.id] || "").trim()} className={`${big} mt-4 ${accent}`} data-testid="take-check">{checking ? <Loader2 className="h-5 w-5 animate-spin" /> : chk ? <RotateCcw className="h-5 w-5" /> : <Check className="h-5 w-5" />} {chk ? "Check again" : "Check my answer"}</button>}
    </section>}

    {review && <section className={card} data-testid="take-review">
      <h2 className="text-2xl font-extrabold">Ready to hand it in?</h2>
      <p className="mt-1 text-slate-600">{answered === questions.length ? "You answered every question." : `${questions.length - answered} not answered yet.${st.allowBack ? " Tap one to go back to it." : ""}`}</p>
      {st.allowBack && <ol className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8">{questions.map((x, i) => <li key={x.id}><button type="button" onClick={() => setAt(i)} className={`h-12 w-full rounded-xl text-lg font-bold ${(answers[x.id] || "").trim() ? "bg-violet-100 text-violet-900" : "bg-amber-100 text-amber-900 ring-2 ring-amber-300"}`}>{i + 1}</button></li>)}</ol>}
      {error && <p className="mt-3 text-rose-700" role="alert">{error}</p>}
      <button type="button" onClick={() => void handIn()} disabled={sending} className={`${big} mt-5 w-full bg-emerald-600 text-white`} data-testid="take-hand-in">{sending ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending…</> : <><Send className="h-5 w-5" /> Hand it in</>}</button>
    </section>}
    {error && !review && <p className="mt-3 text-rose-700" role="alert">{error}</p>}

    <div className="mt-4 flex justify-between gap-3">
      {st.allowBack ? <button type="button" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0} className={`${big} bg-white text-slate-800 ring-1 ring-slate-200`}><ArrowLeft className="h-5 w-5" /> Back</button> : <span />}
      {!review && <button type="button" onClick={() => { try { speechSynthesis.cancel(); } catch { /* fine */ } setAt(at + 1); }} disabled={!canNext} className={`${big} ${accent}`} data-testid="take-next">{at === questions.length - 1 ? "Done" : "Next"} <ArrowRight className="h-5 w-5" /></button>}
    </div>
  </div>, true);
}
