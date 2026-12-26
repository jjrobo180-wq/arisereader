// Arise Classroom: building a quiz assignment (Dec 3, 2026). Questions made with AI (the same quiz maker as Arise
// Quizzes: /api/quizzes/ai, checked answers), brought in from a quiz already made in Arise Quizzes, or typed by hand;
// then the time limit, tries, mixing and whether students see the right answers afterwards.
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, ImagePlus, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { quizFromWorksheet, type OnlineQuiz, type QuizKind, type QuizQ } from "@shared/onlineQuiz";
import type { ClassQuiz } from "@shared/classPortal";
import { MathText, quizRequest, shrinkPhoto, useKatexCss, type MakeOpts } from "@/components/OnlineQuizzes";

const KIND_LABEL: Record<QuizKind, string> = { choice: "Multiple choice", truefalse: "True or false", number: "Number", short: "Short answer" };
const CHIP = (on: boolean) => `inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold ${on ? "bg-slate-900 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200"}`;
const newId = () => `q${Math.random().toString(36).slice(2, 8)}`;

export default function QuizBuilder({ value, onChange, points }: { value: ClassQuiz; onChange: (q: ClassQuiz) => void; points: number }) {
  useKatexCss();
  const { token } = useAuth();
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const [ask, setAsk] = useState("");
  const [o, setO] = useState<MakeOpts>({ count: 10, types: ["choice", "truefalse", "short"], choices: 4, difficulty: "mixed", grade: "", subject: "", language: "English", reading: "none", starters: false, simpler: false });
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState("");
  const [library, setLibrary] = useState<OnlineQuiz[] | null>(null);
  const [libOpen, setLibOpen] = useState(false);
  const qs = value.questions;
  const set = (questions: QuizQ[]) => onChange({ ...value, questions });
  const add = (more: QuizQ[]) => set([...qs, ...more.map((q) => ({ ...q, id: newId() }))].slice(0, 40));
  const edit = (id: string, patch: Partial<QuizQ>) => set(qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));

  async function make() {
    setBusy(true); setError(""); setSecs(0);
    const t0 = Date.now(); const tick = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000);
    try {
      const r = await fetch(`${API_BASE}/api/quizzes/ai`, { method: "POST", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ request: quizRequest(ask, o, false), topic: (ask || "quiz").slice(0, 200), count: o.count, ...(o.grade ? { grade: o.grade } : {}), ...(photos.length ? { images: photos } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.worksheet) throw new Error(d.message || "The questions couldn't be made. Try again.");
      const made = quizFromWorksheet(d.worksheet);
      if (!made.questions.length) throw new Error("The AI didn't send questions a laptop can grade. Try again, or say more about what you want.");
      add(made.questions);
      setAsk(""); setPhotos([]);
    } catch (e: any) { setError(e.message); } finally { clearInterval(tick); setBusy(false); }
  }
  async function openLibrary() {
    setLibOpen(true);
    if (library) return;
    try { const r = await fetch(`${API_BASE}/api/quizzes`, { headers: auth }); const d = await r.json(); setLibrary(Array.isArray(d.quizzes) ? d.quizzes : []); } catch { setLibrary([]); }
  }
  const stage = secs < 8 ? "Starting" : secs < 25 ? "Writing the questions" : secs < 45 ? "Writing the answers" : "Checking every answer";
  const per = qs.length ? Math.round((points / qs.length) * 100) / 100 : 0;

  return <div className="space-y-4" data-testid="quiz-builder">
    <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-fuchsia-50 p-4 ring-1 ring-violet-200">
      <p className="flex items-center gap-2 font-semibold text-violet-950"><Sparkles size={16} /> Make questions with AI</p>
      <textarea value={ask} onChange={(e) => setAsk(e.target.value)} rows={2} maxLength={1500} placeholder={"What's it on? For example: photosynthesis, 7th grade\nOr add a photo of a worksheet or page to quiz on."} className="mt-2 w-full rounded-xl border border-violet-200 bg-white p-3 text-base" data-testid="quiz-ai-ask" />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {(Object.keys(KIND_LABEL) as QuizKind[]).map((k) => <button key={k} type="button" aria-pressed={o.types.includes(k)} onClick={() => setO({ ...o, types: o.types.includes(k) ? o.types.filter((x) => x !== k) : [...o.types, k] })} className={CHIP(o.types.includes(k))}>{o.types.includes(k) && <Check size={13} />}{KIND_LABEL[k]}</button>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-1">Questions <select value={o.count} onChange={(e) => setO({ ...o, count: Number(e.target.value) })} className="h-9 rounded-lg border border-slate-300 bg-white px-2">{[5, 8, 10, 12, 15, 20, 25].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="flex items-center gap-1">Level <select value={o.difficulty} onChange={(e) => setO({ ...o, difficulty: e.target.value })} className="h-9 rounded-lg border border-slate-300 bg-white px-2"><option value="easy">Easier</option><option value="mixed">Mixed</option><option value="hard">Harder</option></select></label>
        <input value={o.grade} onChange={(e) => setO({ ...o, grade: e.target.value })} placeholder="Grade" className="h-9 w-20 rounded-lg border border-slate-300 bg-white px-2" aria-label="Grade" />
        <label className="flex items-center gap-1"><input type="checkbox" checked={o.simpler} onChange={(e) => setO({ ...o, simpler: e.target.checked })} /> Simpler wording</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={o.reading !== "none"} onChange={(e) => setO({ ...o, reading: e.target.checked ? "short" : "none" })} /> With a reading passage</label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {photos.map((p, i) => <span key={i} className="relative"><img src={p} alt="" className="h-12 w-12 rounded-lg object-cover ring-1 ring-slate-200" /><button type="button" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))} className="absolute -right-1.5 -top-1.5 rounded-full bg-white p-0.5 shadow" aria-label="Remove photo"><X size={12} /></button></span>)}
        {photos.length < 6 && <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-200"><ImagePlus size={15} /> Photo of a page<input type="file" hidden accept="image/*" multiple onChange={async (e) => { const list = Array.from(e.target.files || []); e.target.value = ""; const made: string[] = []; for (const f of list) { const d = await shrinkPhoto(f).catch(() => ""); if (d) made.push(d); } setPhotos((x) => [...x, ...made].slice(0, 6)); }} /></label>}
        <span className="flex-1" />
        <button type="button" onClick={make} disabled={busy || (!ask.trim() && !photos.length) || !o.types.length} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-sm font-semibold text-white disabled:opacity-50" data-testid="quiz-ai-make">{busy ? <><Loader2 size={15} className="animate-spin" /> {stage}… {secs}s</> : <><Sparkles size={15} /> Make {o.count} questions</>}</button>
      </div>
      {error && <p className="mt-2 rounded-xl bg-rose-50 p-2 text-sm font-semibold text-rose-700">{error}</p>}
    </div>

    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => add([{ id: newId(), kind: "choice", prompt: "", choices: ["", "", "", ""], answer: "" }])} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-200" data-testid="quiz-add-question"><Plus size={15} /> Add a question</button>
      <button type="button" onClick={openLibrary} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold ring-1 ring-slate-200">Bring in from Arise Quizzes</button>
    </div>
    {libOpen && <div className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
      <div className="flex items-center"><p className="flex-1 text-sm font-semibold">Your quizzes in Arise Quizzes</p><button type="button" onClick={() => setLibOpen(false)} className="text-slate-400" aria-label="Close"><X size={16} /></button></div>
      {!library ? <p className="py-3 text-sm text-slate-500"><Loader2 size={14} className="mr-1 inline animate-spin" /> Loading…</p>
        : !library.length ? <p className="py-3 text-sm text-slate-500">You haven't made any quizzes in Arise Quizzes yet.</p>
        : <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">{library.map((q) => <li key={q.code}><button type="button" onClick={() => { add(q.questions); setLibOpen(false); }} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-slate-50"><span className="min-w-0 flex-1 truncate font-medium">{q.title}</span><span className="text-xs text-slate-500">{q.questions.length} questions</span></button></li>)}</ul>}
    </div>}

    {qs.length > 0 && <p className="text-sm text-slate-500">{qs.length} {qs.length === 1 ? "question" : "questions"} · each worth {per} of {points} points. Multiple choice, true or false and numbers grade themselves; short answers do when they're a word or two, and longer ones wait for you in the SpeedGrader.</p>}
    <ol className="space-y-3">{qs.map((q, i) => <li key={q.id} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200" data-testid="quiz-question">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">{i + 1}</span>
        <select value={q.kind} onChange={(e) => { const kind = e.target.value as QuizKind; edit(q.id, { kind, ...(kind === "choice" ? { choices: q.choices?.length ? q.choices : ["", "", "", ""] } : { choices: undefined }), answer: kind === "truefalse" ? "True" : q.kind === kind ? q.answer : "" }); }} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm" aria-label="Kind of question">{(Object.keys(KIND_LABEL) as QuizKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
        <span className="flex-1" />
        <button type="button" disabled={!i} onClick={() => { const x = [...qs]; [x[i - 1], x[i]] = [x[i], x[i - 1]]; set(x); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Move up"><ArrowUp size={15} /></button>
        <button type="button" disabled={i === qs.length - 1} onClick={() => { const x = [...qs]; [x[i + 1], x[i]] = [x[i], x[i + 1]]; set(x); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Move down"><ArrowDown size={15} /></button>
        <button type="button" onClick={() => set(qs.filter((x) => x.id !== q.id))} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete question"><Trash2 size={15} /></button>
      </div>
      {q.passage && <details className="mt-2 rounded-xl bg-slate-50 p-2 text-sm"><summary className="cursor-pointer font-semibold text-slate-600">Reading passage</summary><MathText text={q.passage} className="mt-1 block whitespace-pre-wrap" /></details>}
      <textarea value={q.prompt} onChange={(e) => edit(q.id, { prompt: e.target.value })} rows={2} placeholder="The question" className="mt-2 w-full rounded-xl border border-slate-300 p-2.5 text-base" aria-label="Question" />
      {q.prompt.includes("$") && <p className="mt-1 rounded-lg bg-slate-50 px-2 py-1 text-sm"><MathText text={q.prompt} /></p>}
      {q.kind === "choice" && <div className="mt-2 space-y-1.5">{(q.choices ?? []).map((ch, j) => <div key={j} className="flex items-center gap-2">
        <button type="button" onClick={() => edit(q.id, { answer: ch })} aria-pressed={!!ch && q.answer === ch} title="The right answer" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-2 ${ch && q.answer === ch ? "bg-emerald-500 text-white ring-emerald-500" : "text-slate-300 ring-slate-200"}`}><Check size={14} /></button>
        <input value={ch} onChange={(e) => { const choices = [...(q.choices ?? [])]; const was = choices[j]; choices[j] = e.target.value; edit(q.id, { choices, ...(q.answer === was ? { answer: e.target.value } : {}) }); }} placeholder={`Choice ${String.fromCharCode(65 + j)}`} className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 px-3 text-sm" />
        {(q.choices?.length ?? 0) > 2 && <button type="button" onClick={() => edit(q.id, { choices: q.choices!.filter((_, k) => k !== j) })} className="text-slate-300 hover:text-rose-500" aria-label="Remove choice"><X size={14} /></button>}
      </div>)}
        {(q.choices?.length ?? 0) < 6 && <button type="button" onClick={() => edit(q.id, { choices: [...(q.choices ?? []), ""] })} className="text-sm font-semibold text-violet-700">+ Choice</button>}
        {!q.answer && <p className="text-xs font-semibold text-amber-700">Tap the circle next to the right answer.</p>}
      </div>}
      {q.kind === "truefalse" && <div className="mt-2 flex gap-2">{["True", "False"].map((t) => <button key={t} type="button" onClick={() => edit(q.id, { answer: t })} className={CHIP(q.answer === t)}>{q.answer === t && <Check size={13} />}{t}</button>)}</div>}
      {(q.kind === "number" || q.kind === "short") && <input value={q.answer} onChange={(e) => edit(q.id, { answer: e.target.value })} placeholder={q.kind === "number" ? "The answer, like 4.5 or 3/4" : "The right answer (a word or two grades itself; a longer model answer, you read)"} className="mt-2 min-h-10 w-full rounded-xl border border-emerald-300 bg-emerald-50/50 px-3 text-sm" aria-label="Right answer" />}
    </li>)}</ol>

    <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Time limit<select value={value.minutes} onChange={(e) => onChange({ ...value, minutes: Number(e.target.value) })} className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-2 font-normal"><option value={0}>No time limit</option>{[5, 10, 15, 20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="text-sm font-semibold">Tries<select value={value.attempts} onChange={(e) => onChange({ ...value, attempts: Number(e.target.value) })} className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-2 font-normal"><option value={1}>1 try</option><option value={2}>2 tries</option><option value={3}>3 tries</option><option value={0}>As many as they want</option></select></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.shuffle} onChange={(e) => onChange({ ...value, shuffle: e.target.checked })} /> Mix up the order for each student</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.showAnswers === "after"} onChange={(e) => onChange({ ...value, showAnswers: e.target.checked ? "after" : "score" })} /> Show right answers after they turn it in</label>
    </div>
  </div>;
}
