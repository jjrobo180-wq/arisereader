// A kid takes an online quiz on their laptop (shared/onlineQuiz.ts): arisetodo.com/q/CODE, or /q and type the code.
// Their name, then one question at a time with big buttons, then hand it in. Graded on the server; no account. Their
// answers are kept on this laptop until it's handed in, so a refresh loses nothing.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, Send } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { shuffled, type OnlineQuiz, type QuizQ } from "@shared/onlineQuiz";
import { MathText, useKatexCss } from "@/components/OnlineQuizzes";

type KidQ = Omit<QuizQ, "answer">;
type KidQuiz = Omit<OnlineQuiz, "questions"> & { questions: KidQ[] };
const big = "inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 text-lg font-bold transition disabled:cursor-not-allowed disabled:opacity-40";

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
  const [answers, setAnswers] = useState<Record<string, string>>(saved.answers || {});
  const [at, setAt] = useState<number>(saved.at || 0);
  const [done, setDone] = useState<{ score?: number; total?: number; marks?: Record<string, 0 | 1 | null> } | null>(saved.done || null);
  const [sending, setSending] = useState(false);
  useEffect(() => { try { localStorage.setItem(store, JSON.stringify({ name, started, answers, at, done })); } catch { /* fine */ } }, [store, name, started, answers, at, done]);

  useEffect(() => {
    if (!code) return;
    setLoading(true); setError(""); setClosed("");
    fetch(`${API_BASE}/api/q/${code}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "That quiz didn't open.");
      if (d.closed) setClosed(d.title || "This quiz"); else setQuiz(d.quiz);
    }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [code]);

  // Each kid gets their own order when the teacher asks for it (the same order back after a refresh).
  const questions = useMemo(() => {
    if (!quiz) return [];
    if (!quiz.shuffle) return quiz.questions;
    const seed = `${code}:${name.trim().toLowerCase()}`;
    return shuffled(quiz.questions, seed).map((q) => (q.choices ? { ...q, choices: shuffled(q.choices, `${seed}:${q.id}`) } : q));
  }, [quiz, code, name]);
  const q = questions[at];
  const answered = questions.filter((x) => (answers[x.id] || "").trim()).length;

  async function handIn() {
    setSending(true); setError("");
    try {
      const r = await fetch(`${API_BASE}/api/q/${code}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, answers }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "It didn't send. Check the internet and try again.");
      setDone(d);
    } catch (e: any) { setError(e.message); } finally { setSending(false); }
  }

  const shell = (body: React.ReactNode) => <div className="min-h-screen bg-[#f6f7fc] px-4 py-8 text-slate-900"><div className="mx-auto w-full max-w-2xl">{body}</div></div>;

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

  if (done) return shell(<div className="mt-10 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200" data-testid="take-done">
    <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-8 w-8" /></span>
    <h1 className="mt-4 text-3xl font-extrabold">Handed in!</h1>
    <p className="mt-1 text-lg text-slate-600">Nice work, {name.split(" ")[0]}.</p>
    {typeof done.score === "number" && done.total ? <p className="mt-5 text-5xl font-extrabold text-violet-700">{done.score}/{done.total}</p> : null}
    <button type="button" className="mt-6 text-sm font-semibold text-slate-500 underline-offset-2 hover:underline" onClick={() => { setDone(null); setStarted(false); setName(""); setAnswers({}); setAt(0); }} data-testid="take-next-kid">Someone else's turn on this laptop</button>
    {done.marks && <ol className="mx-auto mt-6 max-w-md space-y-1.5 text-left">{questions.map((x, i) => { const m = done.marks![x.id]; return <li key={x.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2"><span className="w-6 text-sm font-bold text-slate-500">{i + 1}</span><span className="min-w-0 flex-1 truncate text-sm"><MathText text={x.prompt} /></span><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${m === 1 ? "bg-emerald-100 text-emerald-800" : m === 0 ? "bg-rose-100 text-rose-800" : "bg-slate-200 text-slate-700"}`}>{m === 1 ? "Right" : m === 0 ? "Not yet" : "Teacher reads"}</span></li>; })}</ol>}
  </div>);

  if (!started) return shell(<form className="mt-10 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200" onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStarted(true); }} data-testid="take-name">
    <h1 className="text-3xl font-extrabold">{quiz.title}</h1>
    <p className="mt-1 text-slate-600">{quiz.questions.length} questions{quiz.instructions ? `. ${quiz.instructions}` : ""}</p>
    <label className="mt-6 block text-lg font-bold">Your name
      <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoFocus autoComplete="name" className="mt-2 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl font-semibold outline-none focus:border-violet-500" placeholder="First and last name" /></label>
    <button type="submit" disabled={!name.trim()} className={`${big} mt-5 w-full bg-violet-700 text-white`}>Start <ArrowRight className="h-5 w-5" /></button>
  </form>);

  const review = at >= questions.length;
  return shell(<div data-testid="take-quiz">
    <div className="mb-4 flex items-center gap-3">
      <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-600">{quiz.title} · {name}</span>
      <span className="text-sm font-semibold text-slate-500">{answered} of {questions.length} answered</span>
    </div>
    <div className="mb-5 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-violet-600 transition-all" style={{ width: `${(Math.min(at, questions.length) / questions.length) * 100}%` }} /></div>

    {!review && q && <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
      {q.passage && <div className="mb-5 max-h-[40vh] overflow-y-auto rounded-2xl bg-slate-50 p-4 text-[17px] leading-relaxed">{q.passage.split(/\n{2,}/).map((p, i) => <p key={i} className="mb-3 last:mb-0"><MathText text={p} /></p>)}</div>}
      <p className="text-sm font-bold text-violet-700">Question {at + 1} of {questions.length}</p>
      <h2 className="mt-1 text-2xl font-bold leading-snug"><MathText text={q.prompt} /></h2>
      <div className="mt-5">
        {q.kind === "choice" && <div className="grid gap-2.5">{(q.choices || []).map((c, i) => { const on = answers[q.id] === c; return <button key={i} type="button" onClick={() => setAnswers({ ...answers, [q.id]: c })} aria-pressed={on} className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-lg transition ${on ? "border-violet-600 bg-violet-50" : "border-slate-200 bg-white hover:border-violet-300"}`}>
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-base font-bold ${on ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600"}`}>{String.fromCharCode(65 + i)}</span><MathText text={c} /></button>; })}</div>}
        {q.kind === "truefalse" && <div className="grid grid-cols-2 gap-3">{["True", "False"].map((v) => <button key={v} type="button" onClick={() => setAnswers({ ...answers, [q.id]: v })} aria-pressed={answers[q.id] === v} className={`min-h-16 rounded-2xl border-2 text-xl font-bold ${answers[q.id] === v ? "border-violet-600 bg-violet-50 text-violet-900" : "border-slate-200 bg-white"}`}>{v}</button>)}</div>}
        {q.kind === "number" && <input value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value.slice(0, 40) })} inputMode="decimal" autoFocus aria-label="Your answer" placeholder="Type a number (like 12, 3/4 or 2.5)" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-2xl font-semibold outline-none focus:border-violet-500" />}
        {q.kind === "short" && <textarea value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value.slice(0, 2000) })} rows={3} autoFocus aria-label="Your answer" placeholder="Type your answer" className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-xl outline-none focus:border-violet-500" />}
      </div>
    </section>}

    {review && <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200" data-testid="take-review">
      <h2 className="text-2xl font-extrabold">Ready to hand it in?</h2>
      <p className="mt-1 text-slate-600">{answered === questions.length ? "You answered every question." : `${questions.length - answered} not answered yet. Tap one to go back to it.`}</p>
      <ol className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8">{questions.map((x, i) => <li key={x.id}><button type="button" onClick={() => setAt(i)} className={`h-12 w-full rounded-xl text-lg font-bold ${(answers[x.id] || "").trim() ? "bg-violet-100 text-violet-900" : "bg-amber-100 text-amber-900 ring-2 ring-amber-300"}`}>{i + 1}</button></li>)}</ol>
      {error && <p className="mt-3 text-rose-700" role="alert">{error}</p>}
      <button type="button" onClick={() => void handIn()} disabled={sending} className={`${big} mt-5 w-full bg-emerald-600 text-white`} data-testid="take-hand-in">{sending ? <><Loader2 className="h-5 w-5 animate-spin" /> Sending…</> : <><Send className="h-5 w-5" /> Hand it in</>}</button>
    </section>}

    <div className="mt-4 flex justify-between gap-3">
      <button type="button" onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0} className={`${big} bg-white text-slate-800 ring-1 ring-slate-200`}><ArrowLeft className="h-5 w-5" /> Back</button>
      {!review && <button type="button" onClick={() => setAt(at + 1)} className={`${big} bg-violet-700 text-white`}>{at === questions.length - 1 ? "Done" : "Next"} <ArrowRight className="h-5 w-5" /></button>}
    </div>
  </div>);
}
