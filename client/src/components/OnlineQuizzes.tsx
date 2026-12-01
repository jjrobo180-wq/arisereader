// Online quizzes (shared/onlineQuiz.ts), in every hub: type what you want (or add a worksheet), the AI makes the quiz
// (OpenAI's best model, checked like every worksheet), you give kids the link or the code, they take it on their
// laptops, and their scores come back here. Kids' page: client/src/pages/TakeQuiz.tsx. Server: server/onlineQuizzes.ts.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, ClipboardCheck, Copy, ExternalLink, FileText, Loader2, Lock, Plus, Sparkles, Trash2, Unlock, Upload, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";
import { mathHtml } from "@/lib/lessonExport";
import { UPLOAD_ACCEPT, UPLOAD_LIMITS, type UploadedFile } from "@shared/uploads";
import { classSummary, quizFromWorksheet, type OnlineQuiz, type QuizKind, type QuizQ, type QuizResult } from "@shared/onlineQuiz";

type Listed = OnlineQuiz & { taken: number };
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50";
const dark = `${btn} bg-slate-900 text-white hover:bg-slate-800`;
const light = `${btn} border border-slate-200 bg-white text-slate-800 hover:bg-slate-50`;
const violet = `${btn} bg-violet-700 text-white hover:bg-violet-800`;
const panel = "rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,.04)]";
const field = "block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const KIND_LABEL: Record<QuizKind, string> = { choice: "Multiple choice", truefalse: "True or false", number: "Type a number", short: "Type an answer" };

/** Maths as maths (KaTeX), the same as on printed worksheets. */
export function useKatexCss() {
  useEffect(() => {
    if (document.getElementById("katex-css")) return;
    const l = document.createElement("link"); l.id = "katex-css"; l.rel = "stylesheet"; l.href = "/vendor/katex/katex.min.css"; document.head.appendChild(l);
  }, []);
}
export const MathText = ({ text, className = "" }: { text: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: mathHtml(text) }} />;

const fileBase64 = (file: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, "")); r.onerror = () => no(new Error("read failed")); r.readAsDataURL(file); });
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("bad image")); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally { URL.revokeObjectURL(url); }
}
/** Where kids go: arisetodo.com/q/CODE (the server sends it to the quiz page). */
export const quizLink = (code: string) => `${typeof window !== "undefined" && /^https?:/.test(window.location.origin) ? window.location.origin : "https://arisetodo.com"}/q/${code}`;

export default function OnlineQuizzes({ token }: { token: string | null }) {
  useKatexCss();
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const [list, setList] = useState<Listed[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const load = async () => {
    try {
      const r = await fetch(`${API_BASE}/api/quizzes`, { headers: auth });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Your quizzes didn't load.");
      setList(d.quizzes || []);
    } catch (e: any) { setError(e.message); setList([]); }
  };
  useEffect(() => { void load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = open ? list?.find((q) => q.code === open) : null;

  if (making) return <NewQuiz token={token} onCancel={() => setMaking(false)} onMade={(q) => { setList((l) => [q, ...(l || [])]); setMaking(false); setOpen(q.code); }} />;
  if (current) return <QuizDetail token={token} quiz={current} onBack={() => { setOpen(null); void load(); }} onChange={(q) => setList((l) => (l || []).map((x) => (x.code === q.code ? q : x)))} onDelete={() => { setList((l) => (l || []).filter((x) => x.code !== current.code)); setOpen(null); }} />;

  return (
    <div className="mx-auto max-w-4xl space-y-5" data-testid="online-quizzes">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[26px] font-bold tracking-tight text-slate-950">Online quizzes</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">Make a quiz, give kids the link or the code, and they take it on their laptops. It's graded straight away and the scores come back here. No student accounts needed.</p>
        </div>
        <button type="button" className={violet} onClick={() => setMaking(true)} data-testid="quiz-new"><Plus className="h-4 w-4" /> New quiz</button>
      </header>
      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {list === null ? <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading your quizzes…</p>
        : !list.length ? <div className={`${panel} px-6 py-12 text-center`}>
          <ClipboardCheck className="mx-auto h-8 w-8 text-violet-600" />
          <p className="mt-3 text-base font-bold text-slate-900">No quizzes yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">Type what it's on, or add a worksheet you already have, and the AI makes the quiz in about a minute.</p>
          <button type="button" className={`${violet} mt-4`} onClick={() => setMaking(true)}><Plus className="h-4 w-4" /> Make your first quiz</button>
        </div>
        : <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{list.map((q) => <li key={q.code}>
          <button type="button" onClick={() => setOpen(q.code)} className={`${panel} flex w-full items-center gap-3 p-4 text-left transition hover:border-violet-300`} data-testid="quiz-card">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold text-slate-950">{q.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono tracking-wider text-slate-700">{q.code}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{q.questions.length} questions</span>
                <span className={`rounded-full px-2 py-0.5 ${q.open ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>{q.open ? "Open" : "Closed"}</span>
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-violet-800">{q.taken} taken</span>
              </span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
          </button>
        </li>)}</ul>}
    </div>
  );
}

function NewQuiz({ token, onCancel, onMade }: { token: string | null; onCancel: () => void; onMade: (q: Listed) => void }) {
  const [ask, setAsk] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [photos, setPhotos] = useState<{ name: string; data: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const has = !!(ask.trim() || files.length || photos.length);
  async function add(list: FileList | null) {
    if (!list?.length) return;
    const f = [...files], p = [...photos];
    for (const file of [...list]) {
      if (/\.(png|jpe?g|webp)$/i.test(file.name) || file.type.startsWith("image/")) { if (p.length < 6) p.push({ name: file.name, data: await shrinkPhoto(file).catch(() => "") }); }
      else if (f.length < UPLOAD_LIMITS.files && file.size <= UPLOAD_LIMITS.fileBytes) f.push({ name: file.name, data: await fileBase64(file) });
      else setError(`“${file.name}” is too big.`);
    }
    setFiles(f); setPhotos(p.filter((x) => x.data));
  }
  async function make() {
    setBusy(true); setError("");
    try {
      const ready = await pdfsForAi(files, Math.max(0, 6 - photos.length)).catch(() => ({ files, images: [] as string[] }));
      const request = `An online quiz kids take on a laptop${ask.trim() ? `: ${ask.trim()}` : ", from the worksheet I added"}. Every question must be answerable by clicking a choice, picking True or False, typing a number, or typing a short answer (no drawing, graphing, matching or highlighting). Give every question its correct answer.`;
      const r = await fetch(`${API_BASE}/api/quizzes/ai`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ request, topic: (ask || "quiz").slice(0, 200), count: 10, ...(files.length || photos.length ? { files: ready.files, images: [...photos.map((p) => p.data), ...ready.images] } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.worksheet) throw new Error(d.message || "The quiz couldn't be made. Try again.");
      const made = quizFromWorksheet(d.worksheet);
      if (!made.questions.length) throw new Error("The AI didn't send questions a laptop can grade. Try again, or say more about what you want.");
      const s = await fetch(`${API_BASE}/api/quizzes`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ quiz: { ...made, open: true, shuffle: false, showScore: true } }) });
      const sd = await s.json().catch(() => ({}));
      if (!s.ok) throw new Error(sd.message || "The quiz couldn't be saved.");
      onMade(sd.quiz);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4" data-testid="quiz-make">
      <button type="button" onClick={onCancel} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-slate-100 pl-2 pr-3.5 text-sm font-bold text-slate-800"><ArrowLeft className="h-4 w-4" /> Quizzes</button>
      <section className={`${panel} space-y-4 p-5`}>
        <h2 className="text-xl font-bold text-slate-950">New quiz</h2>
        <label className="block">
          <span className="block text-sm font-bold text-slate-900">What should it be on?</span>
          <textarea value={ask} onChange={(e) => setAsk(e.target.value)} rows={4} maxLength={1500} autoFocus className={`${field} mt-1.5 text-[15px] leading-relaxed`} data-testid="quiz-ask"
            placeholder={"Type it the way you'd say it. For example:\n• 10 questions on adding fractions with unlike denominators, grade 5\n• A reading check on the article I added, 8 questions\n• Vocabulary quiz: photosynthesis, chlorophyll, glucose, stomata"} />
        </label>
        <div>
          <label className={`${light} cursor-pointer`}><Upload className="h-4 w-4 text-violet-700" /> Add a worksheet or test <span className="font-normal text-slate-500">(optional)</span>
            <input type="file" multiple hidden accept={UPLOAD_ACCEPT} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></label>
          {(files.length > 0 || photos.length > 0) && <ul className="mt-2 flex flex-wrap gap-2">{[...files.map((f, i) => ({ k: `f${i}`, name: f.name, drop: () => setFiles(files.filter((_, j) => j !== i)) })), ...photos.map((p, i) => ({ k: `p${i}`, name: p.name, drop: () => setPhotos(photos.filter((_, j) => j !== i)) }))].map((x) =>
            <li key={x.k} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800"><FileText className="h-3.5 w-3.5" />{x.name}<button type="button" onClick={x.drop} aria-label={`Remove ${x.name}`} className="ml-1 text-slate-500 hover:text-rose-600"><X className="h-3 w-3" /></button></li>)}</ul>}
        </div>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <button type="button" disabled={!has || busy} onClick={() => void make()} className={`${violet} min-h-12 w-full text-base`} data-testid="quiz-make-go">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Making the quiz… about a minute</> : <><Sparkles className="h-4 w-4" /> Make the quiz</>}</button>
      </section>
    </div>
  );
}

function QuizDetail({ token, quiz, onBack, onChange, onDelete }: { token: string | null; quiz: Listed; onBack: () => void; onChange: (q: Listed) => void; onDelete: () => void }) {
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const [tab, setTab] = useState<"give" | "questions" | "results">(quiz.taken ? "results" : "give");
  const [q, setQ] = useState<Listed>(quiz);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [results, setResults] = useState<QuizResult[] | null>(null);
  const [openRes, setOpenRes] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const link = quizLink(q.code);
  const save = async (next: Listed) => {
    setQ(next); setSaving(true);
    try {
      const r = await fetch(`${API_BASE}/api/quizzes/${q.code}`, { method: "PUT", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ quiz: next }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "Not saved. Try again.");
      onChange(d.quiz); setNote("Saved");
    } catch (e: any) { setNote(e.message); } finally { setSaving(false); }
  };
  const loadResults = async () => {
    const r = await fetch(`${API_BASE}/api/quizzes/${q.code}/results`, { headers: auth });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setResults(d.results || []);
  };
  useEffect(() => { if (tab === "results") void loadResults(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  // While the quiz is open, scores come in as kids hand it in.
  useEffect(() => { if (tab !== "results" || !q.open) return; const h = setInterval(() => void loadResults(), 15_000); return () => clearInterval(h); }, [tab, q.open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!note) return; const h = setTimeout(() => setNote(""), 2500); return () => clearTimeout(h); }, [note]);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setNote("Link copied"); } catch { setNote("Select the link and copy it"); } };
  const mark = async (rid: string, qid: string, m: 0 | 1) => {
    const r = await fetch(`${API_BASE}/api/quizzes/${q.code}/results/${rid}`, { method: "PUT", headers: { "Content-Type": "application/json", ...auth }, body: JSON.stringify({ question: qid, mark: m }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setResults((rs) => (rs || []).map((x) => (x.id === rid ? d.result : x)));
  };
  const summary = useMemo(() => (results ? classSummary(q, results) : null), [q, results]);
  const setQuestion = (i: number, c: Partial<QuizQ>) => setQ({ ...q, questions: q.questions.map((x, j) => (j === i ? { ...x, ...c } : x)) });

  return (
    <div className="mx-auto max-w-4xl space-y-4" data-testid="quiz-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-slate-100 pl-2 pr-3.5 text-sm font-bold text-slate-800"><ArrowLeft className="h-4 w-4" /> Quizzes</button>
        {(saving || note) && <span className="ml-auto text-xs font-semibold text-slate-500" role="status">{saving ? "Saving…" : note}</span>}
      </div>
      <input value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} onBlur={() => void save(q)} aria-label="Quiz name" className="w-full bg-transparent text-[26px] font-bold tracking-tight text-slate-950 outline-none" />
      <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="tablist">
        {([["give", "Give it to kids"], ["questions", `Questions (${q.questions.length})`], ["results", `Results${results ? ` (${results.length})` : quiz.taken ? ` (${quiz.taken})` : ""}`]] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold ${tab === id ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`}>{label}</button>)}
      </div>

      {tab === "give" && <section className={`${panel} space-y-5 p-5`} data-testid="quiz-give">
        <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="rounded-2xl bg-slate-950 px-6 py-4 text-center text-white">
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-white/60">Code</p>
            <p className="font-mono text-4xl font-bold tracking-[.2em]">{q.code}</p>
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-sm text-slate-700">Kids go to <b className="font-mono">{link.replace(/^https?:\/\//, "")}</b> on their laptops (or to <b>{link.replace(/^https?:\/\//, "").replace(/\/q\/.*$/, "/q")}</b> and type the code), put in their name and take it.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={dark} onClick={() => void copy()} data-testid="quiz-copy"><Copy className="h-4 w-4" /> Copy link</button>
              <a href={link} target="_blank" rel="noreferrer" className={light}><ExternalLink className="h-4 w-4" /> Try it as a kid</a>
            </div>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={() => void save({ ...q, open: !q.open })} aria-pressed={q.open} className={`${panel} flex items-center gap-3 p-3 text-left`} data-testid="quiz-open">
            {q.open ? <Unlock className="h-5 w-5 text-emerald-600" /> : <Lock className="h-5 w-5 text-slate-500" />}
            <span><span className="block text-sm font-bold text-slate-900">{q.open ? "Open" : "Closed"}</span><span className="block text-xs text-slate-500">{q.open ? "Kids can take it. Tap to close." : "Kids can't take it. Tap to open."}</span></span>
          </button>
          <button type="button" onClick={() => void save({ ...q, shuffle: !q.shuffle })} aria-pressed={q.shuffle} className={`${panel} flex items-center gap-3 p-3 text-left`}>
            <span className={`grid h-5 w-5 place-items-center rounded ${q.shuffle ? "bg-violet-700 text-white" : "ring-1 ring-slate-300"}`}>{q.shuffle && <Check className="h-3.5 w-3.5" />}</span>
            <span><span className="block text-sm font-bold text-slate-900">Mix up the order</span><span className="block text-xs text-slate-500">Each kid gets a different order</span></span>
          </button>
          <button type="button" onClick={() => void save({ ...q, showScore: !q.showScore })} aria-pressed={q.showScore} className={`${panel} flex items-center gap-3 p-3 text-left`}>
            <span className={`grid h-5 w-5 place-items-center rounded ${q.showScore ? "bg-violet-700 text-white" : "ring-1 ring-slate-300"}`}>{q.showScore && <Check className="h-3.5 w-3.5" />}</span>
            <span><span className="block text-sm font-bold text-slate-900">Show their score</span><span className="block text-xs text-slate-500">When they hand it in</span></span>
          </button>
        </div>
      </section>}

      {tab === "questions" && <section className="space-y-3" data-testid="quiz-questions">
        {q.questions.map((x, i) => <div key={x.id} className={`${panel} space-y-2 p-4`}>
          <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-800">{i + 1}</span><span className="text-xs font-semibold text-slate-500">{KIND_LABEL[x.kind]}</span>
            <button type="button" onClick={() => setQ({ ...q, questions: q.questions.filter((_, j) => j !== i) })} aria-label={`Delete question ${i + 1}`} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button></div>
          {x.passage && <details className="rounded-xl bg-slate-50 px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold text-slate-700">Reading shown with this question</summary><textarea value={x.passage} onChange={(e) => setQuestion(i, { passage: e.target.value })} rows={5} className={`${field} mt-2`} /></details>}
          <textarea value={x.prompt} onChange={(e) => setQuestion(i, { prompt: e.target.value })} rows={2} className={field} aria-label={`Question ${i + 1}`} />
          {x.kind === "choice" && <div className="space-y-1.5">{(x.choices || []).map((c, k) => <div key={k} className="flex items-center gap-2">
            <button type="button" onClick={() => setQuestion(i, { answer: c })} aria-label={`Make choice ${k + 1} the right answer`} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${x.answer === c ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>{x.answer === c ? <Check className="h-4 w-4" /> : String.fromCharCode(65 + k)}</button>
            <input value={c} onChange={(e) => { const choices = [...(x.choices || [])]; const was = choices[k]; choices[k] = e.target.value; setQuestion(i, { choices, ...(x.answer === was ? { answer: e.target.value } : {}) }); }} className={field} aria-label={`Choice ${k + 1}`} />
          </div>)}<p className="text-xs text-slate-500">The green one is the right answer. Tap a letter to change it.</p></div>}
          {x.kind === "truefalse" && <div className="flex gap-2">{["True", "False"].map((v) => <button key={v} type="button" onClick={() => setQuestion(i, { answer: v })} className={`${btn} min-h-9 ${x.answer === v ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"}`}>{v}</button>)}</div>}
          {(x.kind === "number" || x.kind === "short") && <label className="block text-xs font-semibold text-slate-500">Right answer{x.kind === "short" ? " (a sentence is read by you; a word or two is checked)" : ""}<input value={x.answer} onChange={(e) => setQuestion(i, { answer: e.target.value })} className={`${field} mt-1`} /></label>}
        </div>)}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={light} onClick={() => setQ({ ...q, questions: [...q.questions, { id: `q${Date.now().toString(36)}`, kind: "choice", prompt: "", choices: ["", "", "", ""], answer: "" }] })}><Plus className="h-4 w-4" /> Add a question</button>
          <button type="button" className={violet} onClick={() => void save({ ...q, questions: q.questions.filter((x) => x.prompt.trim()) })} data-testid="quiz-save"><Check className="h-4 w-4" /> Save changes</button>
        </div>
      </section>}

      {tab === "results" && <section className="space-y-3" data-testid="quiz-results">
        {!results ? <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
          : !results.length ? <div className={`${panel} px-6 py-10 text-center text-sm text-slate-600`}>No one has taken it yet. {q.open ? "Scores show up here as kids hand it in." : "It's closed: open it on Give it to kids."}</div>
          : <>
            {summary && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className={`${panel} px-4 py-3`}><span className="block text-2xl font-bold text-slate-950">{summary.taken}</span><span className="text-xs font-semibold text-slate-500">Taken</span></div>
              <div className={`${panel} px-4 py-3`}><span className="block text-2xl font-bold text-violet-700">{summary.avg}%</span><span className="text-xs font-semibold text-slate-500">Class average</span></div>
              <div className={`${panel} col-span-2 px-4 py-3 sm:col-span-1`}><span className="block text-xs font-semibold text-slate-500">Hardest</span><span className="text-sm font-bold text-slate-900">{(() => { const h = summary.perQ.filter((p) => p.of).sort((a, b) => a.right / a.of - b.right / b.of)[0]; return h ? `Question ${q.questions.findIndex((x) => x.id === h.id) + 1}: ${h.right} of ${h.of} right` : "—"; })()}</span></div>
            </div>}
            <ul className={`${panel} divide-y divide-slate-100`}>{[...results].sort((a, b) => a.name.localeCompare(b.name)).map((r) => <li key={r.id}>
              <button type="button" onClick={() => setOpenRes(openRes === r.id ? null : r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" aria-expanded={openRes === r.id}>
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-900">{r.name}</span>
                {Object.values(r.marks).some((m) => m === null) && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">To read</span>}
                <span className="text-sm font-bold tabular-nums text-slate-900">{r.score}/{r.total}</span>
                <span className="w-12 text-right text-xs font-semibold tabular-nums text-slate-500">{r.total ? Math.round((r.score / r.total) * 100) : 0}%</span>
              </button>
              {openRes === r.id && <ol className="space-y-2 bg-slate-50 px-4 py-3">{q.questions.map((x, i) => { const m = r.marks[x.id]; return <li key={x.id} className="text-sm">
                <p className="text-slate-500">{i + 1}. <MathText text={x.prompt} /></p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className={`rounded-lg px-2 py-0.5 font-semibold ${m === 1 ? "bg-emerald-100 text-emerald-900" : m === 0 ? "bg-rose-100 text-rose-900" : "bg-amber-100 text-amber-900"}`}>{r.answers[x.id] || "(no answer)"}</span>
                  {m === 0 && <span className="text-xs text-slate-500">Right: <MathText text={x.answer} /></span>}
                  {(m === null || x.kind === "short") && <span className="ml-auto flex gap-1"><button type="button" onClick={() => void mark(r.id, x.id, 1)} className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-emerald-700 ring-1 ring-slate-200">Right</button><button type="button" onClick={() => void mark(r.id, x.id, 0)} className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-rose-700 ring-1 ring-slate-200">Wrong</button></span>}
                </div>
              </li>; })}</ol>}
            </li>)}</ul>
          </>}
      </section>}

      <div className="pt-2">{confirmDelete ? <div className="flex flex-wrap items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-900"><span className="flex-1">Delete this quiz and everyone's results?</span>
        <button type="button" className={`${btn} min-h-10 bg-rose-600 text-white`} onClick={async () => { await fetch(`${API_BASE}/api/quizzes/${q.code}`, { method: "DELETE", headers: auth }); onDelete(); }}>Delete</button>
        <button type="button" className={`${btn} min-h-10`} onClick={() => setConfirmDelete(false)}>Keep</button></div>
        : <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-rose-700"><Trash2 className="h-4 w-4" /> Delete this quiz</button>}</div>
    </div>
  );
}
