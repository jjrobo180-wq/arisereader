// Online quizzes (shared/onlineQuiz.ts), in every hub: type what you want (or add a worksheet), the AI makes the quiz
// (OpenAI's best model, checked like every worksheet), you give kids the link or the code, they take it on their
// laptops, and their scores come back here. Kids' page: client/src/pages/TakeQuiz.tsx. Server: server/onlineQuizzes.ts.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, ClipboardCheck, Copy, ExternalLink, FileText, Footprints, Loader2, Lock, Plus, QrCode, Settings2, Sparkles, Trash2, Unlock, Upload, X } from "lucide-react";
import { qrSvg } from "@shared/pro/qr";
import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";
import { mathHtml } from "@/lib/lessonExport";
import { UPLOAD_ACCEPT, UPLOAD_LIMITS, type UploadedFile } from "@shared/uploads";
import { DEFAULT_SETTINGS, QUIZ_THEMES, QUIZ_VOICES, STEP_SETTINGS, classSummary, quizFromWorksheet, type OnlineQuiz, type QuizKind, type QuizQ, type QuizResult, type QuizSettings, type QuizTheme, type QuizVoice } from "@shared/onlineQuiz";
import type { GenWorksheet } from "@shared/lessonPlanner";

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
/** The two kinds the gallery offers, so a teacher can try both and keep one (the owner, Dec 1, 2026): the classic quiz,
 *  and the step-by-step one (a short reading part, then its question, right or wrong straight away, read aloud). */
export type QuizVariant = "classic" | "steps";
export const VARIANT_INFO: Record<QuizVariant, { title: string; blurb: string; settings: QuizSettings }> = {
  classic: { title: "Online quizzes", blurb: "Make a quiz, give kids the link, the QR code or the code, and they take it on their laptops. It's graded straight away and the scores come back here. No student accounts needed.", settings: DEFAULT_SETTINGS },
  steps: { title: "Step-by-step quizzes", blurb: "A short part of the reading, then its question, one at a time, like a scaffolded worksheet. Kids see right away if they got it and look back to try again, and can have any part read to them. Scores come back here.", settings: STEP_SETTINGS },
};
/** The ask for a step-by-step quiz: the reading cut into short parts, each with its own question right after it. */
export const STEP_ASK = "Make it step by step: cut any reading into short parts of 3 to 6 sentences, each part its own section with its passage, and put one or two questions right after the part they are about (never all the questions at the end). Keep only what matters in the reading (drop extra detail). Easy, clear wording.";
/** Where kids go: arisetodo.com/q/CODE (the server sends it to the quiz page). */
export const quizLink = (code: string) => `${typeof window !== "undefined" && /^https?:/.test(window.location.origin) ? window.location.origin : "https://arisetodo.com"}/q/${code}`;

export default function OnlineQuizzes({ token, variant = "classic" }: { token: string | null; variant?: QuizVariant }) {
  const info = VARIANT_INFO[variant];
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

  if (making) return <NewQuiz token={token} variant={variant} onCancel={() => setMaking(false)} onMade={(q) => { setList((l) => [q, ...(l || [])]); setMaking(false); setOpen(q.code); }} />;
  if (current) return <QuizDetail token={token} quiz={current} onBack={() => { setOpen(null); void load(); }} onChange={(q) => setList((l) => (l || []).map((x) => (x.code === q.code ? q : x)))} onDelete={() => { setList((l) => (l || []).filter((x) => x.code !== current.code)); setOpen(null); }} />;

  return (
    <div className="mx-auto max-w-4xl space-y-5" data-testid="online-quizzes">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[26px] font-bold tracking-tight text-slate-950">{info.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">{info.blurb}</p>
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
                {q.settings?.layout === "steps" && <span className="rounded-full bg-teal-100 px-2 py-0.5 text-teal-800">Step by step</span>}
                {!!q.settings?.minutes && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{q.settings.minutes} min</span>}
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

/** What the AI is asked to make: every choice a dropdown (the owner, Dec 1, 2026). */
type MakeOpts = { count: number; types: QuizKind[]; choices: number; difficulty: string; grade: string; subject: string; language: string; reading: "none" | "short" | "long"; starters: boolean; simpler: boolean };
const DIFFICULTY = [["mixed", "Mixed: easy to hard"], ["easy", "Easy"], ["on grade level", "On grade level"], ["challenging", "Challenging"]] as const;
const GRADES_PICK = [["", "Any grade"], ["K", "Kindergarten"], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `Grade ${i + 1}`] as const), ["college", "College"], ["adult", "Adult"]] as const;
const LANGS = ["English", "Spanish", "French", "Portuguese", "Haitian Creole", "Arabic", "Chinese", "Vietnamese", "Russian", "Somali", "Tagalog", "Korean"] as const;
const TYPE_LABEL: Record<QuizKind, string> = { choice: "Multiple choice", truefalse: "True or false", number: "Type a number", short: "Short answer" };
export function quizRequest(ask: string, o: MakeOpts, steps: boolean): string {
  const types = o.types.length ? o.types : (["choice"] as QuizKind[]);
  return [`An online quiz kids take on a laptop${ask.trim() ? `: ${ask.trim()}` : ", from the worksheet I added"}.`,
    `Exactly ${o.count} questions.`,
    `Question types to use (only these): ${types.map((t) => TYPE_LABEL[t].toLowerCase()).join(", ")}.${types.includes("choice") ? ` Every multiple-choice question has exactly ${o.choices} answer choices.` : ""}`,
    `Difficulty: ${o.difficulty}.`, o.grade && `Grade: ${o.grade}.`, o.subject.trim() && `Subject: ${o.subject.trim()}.`,
    o.language !== "English" && `Write the whole quiz in ${o.language}.`,
    o.reading === "short" ? "Include a short reading passage the questions are about." : o.reading === "long" ? "Include a longer reading passage (or two) the questions are about." : "",
    o.simpler && "Use simple, clear wording (short sentences, everyday words).",
    o.starters && types.includes("short") && "Give every short-answer question a sentence starter in \"starter\".",
    "Every question must be answerable by clicking a choice, picking True or False, typing a number, or typing a short answer (no drawing, graphing, matching or highlighting). Give every question its correct answer.",
    steps ? STEP_ASK : ""].filter(Boolean).join(" ");
}

function NewQuiz({ token, variant, onCancel, onMade }: { token: string | null; variant: QuizVariant; onCancel: () => void; onMade: (q: Listed) => void }) {
  const [ask, setAsk] = useState("");
  const [o, setO] = useState<MakeOpts>({ count: 10, types: ["choice", "truefalse", "short"], choices: 4, difficulty: "mixed", grade: "", subject: "", language: "English", reading: variant === "steps" ? "short" : "none", starters: variant === "steps", simpler: false });
  const [settings, setSettings] = useState<QuizSettings>(VARIANT_INFO[variant].settings);
  const [shuffle, setShuffle] = useState(false);
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [photos, setPhotos] = useState<{ name: string; data: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // While it's being made: how long so far and what it's doing, so it never looks stuck.
  const [secs, setSecs] = useState(0);
  useEffect(() => { if (!busy) { setSecs(0); return; } const t0 = Date.now(); const h = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(h); }, [busy]);
  const stage = secs < 6 ? (files.length || photos.length ? "Reading your worksheet" : "Starting") : secs < 25 ? "Writing the questions" : secs < 45 ? "Writing the answers" : secs < 70 ? "Checking every answer" : "Almost done";
  const has = !!(ask.trim() || files.length || photos.length);
  const steps = settings.layout === "steps";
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
      const r = await fetch(`${API_BASE}/api/quizzes/ai`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ request: quizRequest(ask, o, steps), topic: (ask || "quiz").slice(0, 200), count: o.count, ...(o.grade ? { grade: o.grade } : {}), ...(o.subject ? { subject: o.subject } : {}), ...(files.length || photos.length ? { files: ready.files, images: [...photos.map((p) => p.data), ...ready.images] } : {}) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.worksheet) throw new Error(d.message || "The quiz couldn't be made. Try again.");
      const made = quizFromWorksheet(steps ? { ...d.worksheet, steps: true } : d.worksheet);
      if (!made.questions.length) throw new Error("The AI didn't send questions a laptop can grade. Try again, or say more about what you want.");
      const s = await fetch(`${API_BASE}/api/quizzes`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ quiz: { ...made, ...(title.trim() ? { title: title.trim() } : {}), open: true, shuffle, settings } }) });
      const sd = await s.json().catch(() => ({}));
      if (!s.ok) throw new Error(sd.message || "The quiz couldn't be saved.");
      onMade(sd.quiz);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const toggleType = (t: QuizKind) => setO({ ...o, types: o.types.includes(t) ? o.types.filter((x) => x !== t) : [...o.types, t] });
  return (
    <div className="mx-auto max-w-3xl space-y-4" data-testid="quiz-make">
      <button type="button" onClick={onCancel} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-slate-100 pl-2 pr-3.5 text-sm font-bold text-slate-800"><ArrowLeft className="h-4 w-4" /> Quizzes</button>
      <section className={`${panel} space-y-4 p-5`}>
        <h2 className="text-xl font-bold text-slate-950">New {variant === "steps" ? "step-by-step quiz" : "quiz"}</h2>
        <label className="block">
          <span className="block text-sm font-bold text-slate-900">What should it be on?</span>
          <textarea value={ask} onChange={(e) => setAsk(e.target.value)} rows={3} maxLength={1500} autoFocus className={`${field} mt-1.5 text-[15px] leading-relaxed`} data-testid="quiz-ask"
            placeholder={"Type it the way you'd say it. For example:\n• Adding fractions with unlike denominators\n• A reading check on the article I added"} />
        </label>
        <div>
          <label className={`${light} cursor-pointer`}><Upload className="h-4 w-4 text-violet-700" /> Add a worksheet, test or article <span className="font-normal text-slate-500">(optional)</span>
            <input type="file" multiple hidden accept={UPLOAD_ACCEPT} onChange={(e) => { void add(e.target.files); e.target.value = ""; }} /></label>
          {(files.length > 0 || photos.length > 0) && <ul className="mt-2 flex flex-wrap gap-2">{[...files.map((f, i) => ({ k: `f${i}`, name: f.name, drop: () => setFiles(files.filter((_, j) => j !== i)) })), ...photos.map((p, i) => ({ k: `p${i}`, name: p.name, drop: () => setPhotos(photos.filter((_, j) => j !== i)) }))].map((x) =>
            <li key={x.k} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800"><FileText className="h-3.5 w-3.5" />{x.name}<button type="button" onClick={x.drop} aria-label={`Remove ${x.name}`} className="ml-1 text-slate-500 hover:text-rose-600"><X className="h-3 w-3" /></button></li>)}</ul>}
        </div>
        <label className="block"><span className="block text-sm font-bold text-slate-900">Quiz name <span className="font-normal text-slate-500">(optional: the AI names it otherwise)</span></span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={`${field} mt-1.5 min-h-11`} /></label>
      </section>

      <Group title="What the AI makes">
        <Pick label="Number of questions" value={o.count} onChange={(v) => setO({ ...o, count: v })} testid="make-count" options={[3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40].map((n) => [n, `${n} questions`] as const)} />
        <Pick label="Difficulty" value={o.difficulty} onChange={(v) => setO({ ...o, difficulty: v })} testid="make-difficulty" options={DIFFICULTY} />
        <Pick label="Grade" value={o.grade} onChange={(v) => setO({ ...o, grade: v })} testid="make-grade" options={GRADES_PICK} />
        <Pick label="Subject" value={o.subject} onChange={(v) => setO({ ...o, subject: v })} options={[["", "Any subject"], ...["Reading", "ELA", "Writing", "Math", "Science", "Social Studies", "History", "Health", "Spanish", "Art", "Music", "Computer Science", "Life skills", "Social skills"].map((x) => [x, x] as const)]} />
        <Pick label="Answer choices in multiple choice" value={o.choices} onChange={(v) => setO({ ...o, choices: v })} testid="make-choices" options={[[2, "2 choices"], [3, "3 choices"], [4, "4 choices"], [5, "5 choices"]]} />
        <Pick label="Reading passage" value={o.reading} onChange={(v) => setO({ ...o, reading: v })} testid="make-reading" hint={steps ? "Step by step cuts it into short parts" : undefined} options={[["none", "None"], ["short", "A short passage"], ["long", "A longer passage"]]} />
        <Pick label="Language" value={o.language} onChange={(v) => setO({ ...o, language: v })} testid="make-language" options={LANGS.map((l) => [l, l] as const)} />
        <Pick label="Wording" value={o.simpler ? "simple" : "normal"} onChange={(v) => setO({ ...o, simpler: v === "simple" })} options={[["normal", "Normal for the grade"], ["simple", "Simpler wording"]]} />
        <Pick label="Sentence starters for written answers" value={o.starters ? "yes" : "no"} onChange={(v) => setO({ ...o, starters: v === "yes" })} options={[["yes", "Yes"], ["no", "No"]]} />
        <div className="sm:col-span-2" data-testid="make-types"><span className="block text-sm font-bold text-slate-900">Question types</span>
          <div className="mt-1.5 flex flex-wrap gap-2">{(Object.keys(TYPE_LABEL) as QuizKind[]).map((t) => <button key={t} type="button" onClick={() => toggleType(t)} aria-pressed={o.types.includes(t)} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ${o.types.includes(t) ? "bg-violet-700 text-white ring-violet-700" : "bg-white text-slate-700 ring-slate-200"}`}>{o.types.includes(t) && <Check className="mr-1 inline h-3.5 w-3.5" />}{TYPE_LABEL[t]}</button>)}</div></div>
      </Group>

      <QuizSettingsPanel value={settings} shuffle={shuffle} onChange={(next, mix) => { setSettings(next); setShuffle(mix); }} />

      <div className={`${panel} sticky bottom-3 z-10 space-y-2 p-4`}>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <button type="button" disabled={!has || busy || !o.types.length} onClick={() => void make()} className={`${violet} min-h-12 w-full text-base`} data-testid="quiz-make-go">{busy ? <><Loader2 className="h-4 w-4 animate-spin" /> {stage}… {secs}s</> : <><Sparkles className="h-4 w-4" /> Make the quiz</>}</button>
        {busy ? <div className="space-y-1.5" role="status" data-testid="quiz-making">
          <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-600 transition-all duration-1000" style={{ width: `${Math.min(95, Math.round(100 * (1 - Math.exp(-secs / 30))))}%` }} /></div>
          <p className="text-xs text-slate-500">Usually under a minute. Already have a worksheet? Open it and tap Make an online quiz: that's instant.</p>
        </div> : <p className="text-xs text-slate-500">{settingsSummary(settings, shuffle)}. You can change every setting after it's made.</p>}
      </div>
    </div>
  );
}

function QuizDetail({ token, quiz, onBack, onChange, onDelete }: { token: string | null; quiz: Listed; onBack: () => void; onChange: (q: Listed) => void; onDelete: () => void }) {
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const [tab, setTab] = useState<"give" | "settings" | "questions" | "results">(quiz.taken ? "results" : "give");
  const [bigQr, setBigQr] = useState(false);
  const st: QuizSettings = { ...DEFAULT_SETTINGS, ...(quiz.settings || {}) };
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
        {([["give", "Give it to kids"], ["settings", "Settings"], ["questions", `Questions (${q.questions.length})`], ["results", `Results${results ? ` (${results.length})` : quiz.taken ? ` (${quiz.taken})` : ""}`]] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold ${tab === id ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`}>{label}</button>)}
      </div>

      {tab === "give" && <section className={`${panel} space-y-5 p-5`} data-testid="quiz-give">
        <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-slate-950 px-6 py-4 text-center text-white">
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-white/60">Code</p>
              <p className="font-mono text-4xl font-bold tracking-[.2em]">{q.code}</p>
            </div>
            <button type="button" onClick={() => setBigQr(true)} className="grid h-[104px] w-[104px] shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-1.5 ring-1 ring-slate-200" aria-label="Show the QR code big" data-testid="quiz-qr"
              dangerouslySetInnerHTML={{ __html: qrSvg(link, "M", { px: 4, margin: 1 }).replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"') }} />
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-sm text-slate-700">Kids go to <b className="font-mono">{link.replace(/^https?:\/\//, "")}</b> on their laptops (or to <b>{link.replace(/^https?:\/\//, "").replace(/\/q\/.*$/, "/q")}</b> and type the code), put in their name and take it.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={dark} onClick={() => void copy()} data-testid="quiz-copy"><Copy className="h-4 w-4" /> Copy link</button>
              <button type="button" className={light} onClick={() => setBigQr(true)} data-testid="quiz-qr-big"><QrCode className="h-4 w-4" /> Show QR code</button>
              <a href={link} target="_blank" rel="noreferrer" className={light}><ExternalLink className="h-4 w-4" /> Try it as a kid</a>
            </div>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <button type="button" onClick={() => void save({ ...q, open: !q.open })} aria-pressed={q.open} className={`${panel} flex items-center gap-3 p-3 text-left`} data-testid="quiz-open">
            {q.open ? <Unlock className="h-5 w-5 text-emerald-600" /> : <Lock className="h-5 w-5 text-slate-500" />}
            <span><span className="block text-sm font-bold text-slate-900">{q.open ? "Open" : "Closed"}</span><span className="block text-xs text-slate-500">{q.open ? "Kids can take it. Tap to close." : "Kids can't take it. Tap to open."}</span></span>
          </button>
          <button type="button" onClick={() => setTab("settings")} className={`${panel} flex items-center gap-3 p-3 text-left sm:col-span-2`} data-testid="quiz-settings-summary">
            <Settings2 className="h-5 w-5 text-violet-700" />
            <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">Settings</span><span className="block truncate text-xs text-slate-500">{settingsSummary({ ...DEFAULT_SETTINGS, ...(q.settings || {}) }, q.shuffle)}</span></span>
          </button>
        </div>
      </section>}

      {bigQr && <div className="fixed inset-0 z-[600] flex flex-col items-center justify-center gap-4 bg-white p-6" role="dialog" aria-modal="true" aria-label="QR code" data-testid="quiz-qr-screen">
        <button type="button" onClick={() => setBigQr(false)} className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-700" aria-label="Close"><X className="h-6 w-6" /></button>
        <h2 className="text-center text-3xl font-extrabold text-slate-950">{q.title}</h2>
        <div className="aspect-square w-[min(70vh,80vw)]" dangerouslySetInnerHTML={{ __html: qrSvg(link, "M", { px: 10, margin: 2 }).replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"') }} />
        <p className="text-center text-xl text-slate-700">Scan it, or go to <b className="font-mono">{link.replace(/^https?:\/\//, "").replace(/\/q\/.*$/, "/q")}</b> and type <b className="font-mono tracking-[.15em]">{q.code}</b></p>
      </div>}

      {tab === "settings" && <QuizSettingsPanel value={{ ...DEFAULT_SETTINGS, ...(q.settings || st) }} shuffle={q.shuffle} onChange={(next, shuffle) => void save({ ...q, shuffle, settings: next, showScore: next.results !== "none" })} />}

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


/** One line saying how the quiz runs, for the Give tab. */
export function settingsSummary(st: QuizSettings, shuffle: boolean): string {
  return [st.layout === "steps" ? "Step by step" : st.layout === "all" ? "Every question on one page" : "One question at a time", THEME_LABEL[st.theme], st.textSize !== "normal" ? (st.textSize === "xl" ? "Extra large text" : "Large text") : "", st.minutes ? `${st.minutes} min` : "Not timed",
    st.feedback === "instant" ? `Right or wrong straight away${st.tries === 0 ? ", tries until right" : st.tries > 1 ? `, ${st.tries} tries` : ""}` : "Marked at the end",
    st.count ? `${st.count} questions each` : "", shuffle ? "Mixed order" : "", st.attempts === "once" ? "One try" : "",
    st.results === "none" ? "No score shown" : st.results === "answers" ? "Score and answers shown" : "Score shown", st.passPct ? `Pass ${st.passPct}%` : "",
    st.closesAt ? `Closes ${new Date(st.closesAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""].filter(Boolean).join(" · ");
}

/** A labeled dropdown (every setting is one, the owner asked for dropdowns for everything, Dec 1, 2026). */
function Pick<T extends string | number>({ label, hint, value, options, onChange, testid }: { label: string; hint?: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; testid?: string }) {
  return <label className="block min-w-0">
    <span className="block text-sm font-bold text-slate-900">{label}</span>
    <select value={String(value)} onChange={(e) => { const o = options.find(([v]) => String(v) === e.target.value); if (o) onChange(o[0]); }} className={`${field} mt-1.5 min-h-11 cursor-pointer`} data-testid={testid}>
      {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
    </select>
    {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
  </label>;
}
const YES_NO = [[true, "Yes"], [false, "No"]] as const;
const yn = (label: string, value: boolean, set: (v: boolean) => void, hint?: string, testid?: string) =>
  <Pick label={label} hint={hint} value={value ? "yes" : "no"} options={[["yes", YES_NO[0][1]], ["no", YES_NO[1][1]]] as const} onChange={(v) => set(v === "yes")} testid={testid} />;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div className={`${panel} p-5`}>
  <h3 className="mb-3 text-base font-bold text-slate-950">{title}</h3>
  <div className="grid gap-4 sm:grid-cols-2">{children}</div>
</div>;

/** Every setting a kid's quiz has, each a dropdown, grouped the way the big quiz makers do. Used when making a quiz
 *  and on its Settings tab. */
export function QuizSettingsPanel({ value, shuffle, onChange }: { value: QuizSettings; shuffle: boolean; onChange: (s: QuizSettings, shuffle: boolean) => void }) {
  const set = (c: Partial<QuizSettings>, mix = shuffle) => onChange({ ...value, ...c, ...(c.feedback === "instant" ? { allowBack: false } : {}), ...(c.layout === "all" ? { feedback: "end" as const } : {}) }, mix);
  const local = value.closesAt ? (() => { const d = new Date(value.closesAt); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; })() : "";
  return <section className="space-y-3" data-testid="quiz-settings">
    <Group title="Look and layout">
      <Pick label="Layout" value={value.layout} onChange={(v) => set({ layout: v })} testid="set-layout" options={[["steps", "Step by step: a reading part, then its question"], ["classic", "One question at a time"], ["all", "Every question on one page"]]} />
      <Pick label="Colors" value={value.theme} onChange={(v) => set({ theme: v })} testid="set-theme" options={QUIZ_THEMES.map((t) => [t, THEME_LABEL[t]] as const)} />
      <Pick label="Text size" value={value.textSize} onChange={(v) => set({ textSize: v })} options={[["normal", "Normal"], ["large", "Large"], ["xl", "Extra large"]]} />
      {yn("Progress bar", value.showProgress, (v) => set({ showProgress: v }), "How far along they are, across the top")}
    </Group>
    <Group title="Reading help">
      {yn("Read it to me button", value.readAloud, (v) => set({ readAloud: v }), "Reads each part and question out loud")}
      <Pick label="Voice" value={value.voice} onChange={(v) => set({ voice: v })} options={QUIZ_VOICES.map((v) => [v, VOICE_LABEL[v]] as const)} />
    </Group>
    <Group title="Time">
      <Pick label="Time limit" value={value.minutes} onChange={(v) => set({ minutes: v })} testid="set-minutes" hint="When time runs out, it's handed in as it is"
        options={[[0, "Not timed"], [1, "1 minute"], [2, "2 minutes"], [3, "3 minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [20, "20 minutes"], [25, "25 minutes"], [30, "30 minutes"], [40, "40 minutes"], [45, "45 minutes"], [50, "50 minutes"], [60, "1 hour"], [75, "75 minutes"], [90, "90 minutes"], [120, "2 hours"]]} />
      {yn("Show the clock", value.showTimer, (v) => set({ showTimer: v }), "Hidden, it still hands in when time's up")}
      <label className="block min-w-0 sm:col-span-2"><span className="block text-sm font-bold text-slate-900">Closes by itself</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-2"><input type="datetime-local" value={local} onChange={(e) => set({ closesAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} className={`${field} min-h-11 max-w-[260px]`} />
        {value.closesAt ? <button type="button" onClick={() => set({ closesAt: "" })} className="text-xs font-semibold text-slate-500 underline">Stay open until I close it</button> : <span className="text-xs text-slate-500">Empty: open until you close it</span>}</span></label>
    </Group>
    <Group title="Right or wrong">
      <Pick label="When kids find out" value={value.feedback} onChange={(v) => set({ feedback: v })} testid="set-feedback" hint={value.layout === "all" ? "Every question on one page is marked at the end" : undefined}
        options={value.layout === "all" ? [["end", "At the end"]] : [["instant", "Straight away, after each question"], ["end", "At the end"]]} />
      <Pick label="Tries on each question" value={value.tries} onChange={(v) => set({ tries: v })} testid="set-tries" hint={value.feedback === "instant" ? "Only the first try counts toward the score" : "Used when they find out straight away"}
        options={[[1, "1 try"], [2, "2 tries"], [3, "3 tries"], [4, "4 tries"], [5, "5 tries"], [0, "Until they get it"]]} />
      {yn("Kids can go back", value.allowBack, (v) => set({ allowBack: v }), value.feedback === "instant" ? "Off when answers are marked straight away" : "Back button and a list to jump to any question")}
      {yn("Look over before handing in", value.review, (v) => set({ review: v }), "A last page with every question before Hand it in")}
    </Group>
    <Group title="Questions">
      <Pick label="How many each kid gets" value={value.count} onChange={(v) => set({ count: v })} testid="set-count" hint="A random set from your questions"
        options={[[0, "All of them"], [3, "3"], [5, "5"], [8, "8"], [10, "10"], [12, "12"], [15, "15"], [20, "20"], [25, "25"], [30, "30"]]} />
      {yn("Mix up the order", shuffle, (v) => set({}, v), "A different order for each kid")}
      {yn("Mix up the answer choices", value.shuffleChoices, (v) => set({ shuffleChoices: v }), "A, B, C and D in a different order for each kid")}
    </Group>
    <Group title="Tries and results">
      <Pick label="Tries at the whole quiz" value={value.attempts} onChange={(v) => set({ attempts: v })} testid="set-attempts" options={[["many", "As many as they like"], ["once", "Once per kid"]]} />
      <Pick label="When they hand it in, they see" value={value.results} onChange={(v) => set({ results: v })} testid="set-results" options={[["score", "Their score"], ["answers", "Score, what they missed and the right answers"], ["none", "Nothing (just Handed in)"]]} />
      <Pick label="Pass mark" value={value.passPct} onChange={(v) => set({ passPct: v })} options={[[0, "None"], [50, "50%"], [60, "60%"], [65, "65%"], [70, "70%"], [75, "75%"], [80, "80%"], [85, "85%"], [90, "90%"], [100, "100%"]]} />
      <label className="block min-w-0"><span className="block text-sm font-bold text-slate-900">Message when they finish</span>
        <input defaultValue={value.doneMessage} maxLength={300} onBlur={(e) => { if (e.target.value !== value.doneMessage) set({ doneMessage: e.target.value }); }} placeholder="Great work! Show me your score." className={`${field} mt-1.5 min-h-11`} /></label>
    </Group>
  </section>;
}
const THEME_LABEL: Record<QuizTheme, string> = { violet: "Violet", teal: "Teal and orange", blue: "Blue", green: "Green", rose: "Rose", amber: "Amber", slate: "Slate" };
const VOICE_LABEL: Record<QuizVoice, string> = { hannah: "Hannah", autumn: "Autumn (calm)", diana: "Diana", austin: "Austin", daniel: "Daniel (deep)", troy: "Troy" };

/**
 * "Make an online quiz" on anything the AI made (a worksheet, a lesson's worksheet, a modified test): it becomes a quiz
 * kids take on their laptops, with its link, QR code and code right here. Settings are in Online quizzes.
 */
export function MakeQuizButton({ token, worksheet, className = "" }: { token: string | null; worksheet: GenWorksheet; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<OnlineQuiz | null>(null);
  const [error, setError] = useState("");
  const [steps, setSteps] = useState(true);
  const [asking, setAsking] = useState(false);
  const go = async () => {
    setBusy(true); setError("");
    try {
      const q = quizFromWorksheet(worksheet);
      if (!q.questions.length) throw new Error("Nothing on this page can be answered on a laptop (drawing and matching can't).");
      const settings = steps ? STEP_SETTINGS : DEFAULT_SETTINGS;
      const r = await fetch(`${API_BASE}/api/quizzes`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ quiz: { ...q, open: true, shuffle: false, settings } }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "The quiz couldn't be made.");
      setMade(d.quiz); setAsking(false);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  if (made) { const link = quizLink(made.code); return <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3" data-testid="made-quiz">
    <span className="h-[84px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-white p-1" dangerouslySetInnerHTML={{ __html: qrSvg(link, "M", { px: 4, margin: 1 }).replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"') }} />
    <span className="min-w-0 flex-1 text-sm text-slate-800"><b className="block text-slate-950">Online quiz ready · code <span className="font-mono tracking-wider">{made.code}</span></b>{link.replace(/^https?:\/\//, "")}<span className="block text-xs text-slate-500">Timer, tries, results and every other setting: open it in Online quizzes.</span></span>
    <button type="button" className={dark} onClick={() => { void navigator.clipboard?.writeText(link).catch(() => {}); }}><Copy className="h-4 w-4" /> Copy link</button>
  </div>; }
  return <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
    {asking ? <span className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-violet-50 p-1.5 ring-1 ring-violet-200">
      <button type="button" onClick={() => setSteps(true)} aria-pressed={steps} className={`${btn} min-h-9 ${steps ? "bg-white text-teal-800 ring-1 ring-teal-400" : "text-slate-600"}`}><Footprints className="h-4 w-4" /> Step by step</button>
      <button type="button" onClick={() => setSteps(false)} aria-pressed={!steps} className={`${btn} min-h-9 ${!steps ? "bg-white text-violet-800 ring-1 ring-violet-400" : "text-slate-600"}`}>Classic</button>
      <button type="button" onClick={() => void go()} disabled={busy} className={`${violet} min-h-9`} data-testid="make-quiz-go">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Make it</button>
    </span> : <button type="button" onClick={() => setAsking(true)} className={light} data-testid="make-quiz"><ClipboardCheck className="h-4 w-4 text-violet-700" /> Make an online quiz</button>}
    {error && <span className="text-xs text-rose-700" role="alert">{error}</span>}
  </span>;
}
