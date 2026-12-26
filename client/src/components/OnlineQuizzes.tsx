// Online quizzes (shared/onlineQuiz.ts), in every hub: type what you want (or add a worksheet), the AI makes the quiz
// (OpenAI's best model, checked like every worksheet), you give kids the link or the code, they take it on their
// laptops, and their scores come back here. Kids' page: client/src/pages/TakeQuiz.tsx. Server: server/onlineQuizzes.ts.
import HubForms from "@/components/HubForms";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, ChevronRight, CircleCheck, ClipboardCheck, Clock, ImagePlus, ListOrdered, Trophy, Volume2, Copy, ExternalLink, FileText, Footprints, Loader2, Lock, Plus, QrCode, Settings2, Sparkles, Trash2, Unlock, Upload, X } from "lucide-react";
import { qrSvg } from "@shared/pro/qr";
import { mix } from "@shared/coachBrand";
import { ACCENT_SWATCHES, BACKGROUND_SWATCHES, FONT_INFO, HEADER_LABEL, QUIZ_FONTS, QUIZ_HEADERS, headerUrl, isDark, quizColors, ZOOM } from "@shared/quizDesign";

import { API_BASE } from "@/lib/queryClient";
import { pdfsForAi } from "@/lib/pdfPages";
import { mathHtml } from "@/lib/lessonExport";
import { UPLOAD_ACCEPT, UPLOAD_LIMITS, type UploadedFile } from "@shared/uploads";
import { DEFAULT_SETTINGS, QUIZ_VOICES, STEP_SETTINGS, classSummary, quizFromWorksheet, type OnlineQuiz, type QuizKind, type QuizQ, type QuizResult, type QuizSettings, type QuizVoice } from "@shared/onlineQuiz";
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
export async function shrinkPhoto(file: File): Promise<string> {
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
  classic: { title: "Arise Quizzes", blurb: "Make a quiz, give kids the link, the QR code or the code, and they take it on their laptops. It's graded straight away and the scores come back here. No student accounts needed.", settings: DEFAULT_SETTINGS },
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
      {/* White words on a dark picture: data-on-photo keeps them white whatever the hub's look does to white text
          (index.css), and the shade behind the words is dark enough to read on any screen (Dec 1, 2026). */}
      <header className="relative overflow-hidden rounded-[26px] text-white" style={{ color: "#fff" }} data-on-photo data-testid="quizzes-hero">
        <img src={headerUrl(variant === "steps" ? "notebook" : "shapes", variant === "steps" ? "#0f766e" : "#6d28d9")} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${variant === "steps" ? "rgba(4,47,46,.96)" : "rgba(30,10,70,.96)"} 0%, ${variant === "steps" ? "rgba(4,47,46,.9)" : "rgba(30,10,70,.9)"} 60%, ${variant === "steps" ? "rgba(4,47,46,.55)" : "rgba(30,10,70,.55)"} 100%)` }} />
        <div className="relative flex min-h-[190px] flex-col justify-end gap-3 p-6 sm:p-7">
          <div>
            <h2 className="text-[30px] font-extrabold leading-tight tracking-tight" style={{ color: "#fff" }}>{info.title}</h2>
            <p className="mt-1 max-w-lg text-[16px] leading-relaxed" style={{ color: "rgba(255,255,255,.92)" }}>{info.blurb}</p>
          </div>
          <div><button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-[15px] font-bold text-slate-950 shadow-lg transition hover:bg-slate-50" onClick={() => setMaking(true)} data-testid="quiz-new"><Plus className="h-4 w-4" /> New quiz</button></div>
        </div>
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
          <button type="button" onClick={() => setOpen(q.code)} className={`${panel} flex w-full flex-col overflow-hidden text-left transition hover:border-violet-300 hover:shadow-md`} data-testid="quiz-card">
            {(() => { const s2: QuizSettings = { ...DEFAULT_SETTINGS, ...(q.settings || {}) }; const c2 = quizColors(s2); const b = headerUrl(s2.header, c2.accent, s2.headerImage); return b ? <img src={b} alt="" className="aspect-[4/1] w-full object-cover" /> : <span className="block aspect-[4/1] w-full" style={{ background: `linear-gradient(120deg, ${c2.dark}, ${c2.accent})` }} />; })()}
            <span className="flex w-full items-center gap-3 p-4">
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
            </span>
          </button>
        </li>)}</ul>}
      {/* Forms & surveys (Dec 2, 2026): forms people fill in from a link, like the Academic Recovery referral. */}
      {variant === "classic" && <HubForms token={token} />}
    </div>
  );
}

/** What the AI is asked to make: every choice a dropdown (the owner, Dec 1, 2026). */
export type MakeOpts = { count: number; types: QuizKind[]; choices: number; difficulty: string; grade: string; subject: string; language: string; reading: "none" | "short" | "long"; starters: boolean; simpler: boolean };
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
      else if (f.length < UPLOAD_LIMITS.files && file.size <= UPLOAD_LIMITS.fileBytes && f.reduce((s, x) => s + x.data.length * 0.75, 0) + file.size <= UPLOAD_LIMITS.totalBytes) f.push({ name: file.name, data: await fileBase64(file) });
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
    <div className="mx-auto max-w-5xl space-y-4" data-testid="quiz-make">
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

      <Group title="What the AI makes" about="How many questions, how hard, and what kinds" icon={<Sparkles />}>
        <Pick label="Number of questions" value={o.count} onChange={(v) => setO({ ...o, count: v })} testid="make-count" options={[3, 5, 8, 10, 12, 15, 20, 25, 30, 35, 40].map((n) => [n, `${n} questions`] as const)} />
        <Pick label="Difficulty" value={o.difficulty} onChange={(v) => setO({ ...o, difficulty: v })} testid="make-difficulty" options={DIFFICULTY} />
        <Pick label="Grade" value={o.grade} onChange={(v) => setO({ ...o, grade: v })} testid="make-grade" options={GRADES_PICK} />
        <Pick label="Subject" value={o.subject} onChange={(v) => setO({ ...o, subject: v })} options={[["", "Any subject"], ...["Reading", "ELA", "Writing", "Math", "Science", "Social Studies", "History", "Health", "Spanish", "Art", "Music", "Computer Science", "Life skills", "Social skills"].map((x) => [x, x] as const)]} />
        <Pick label="Answer choices in multiple choice" value={o.choices} onChange={(v) => setO({ ...o, choices: v })} testid="make-choices" options={[[2, "2 choices"], [3, "3 choices"], [4, "4 choices"], [5, "5 choices"]]} />
        <Seg label="Reading passage" value={o.reading} onChange={(v) => setO({ ...o, reading: v })} testid="make-reading" hint={steps ? "Step by step cuts it into short parts" : undefined} options={[["none", "None"], ["short", "Short"], ["long", "Longer"]]} />
        <Pick label="Language" value={o.language} onChange={(v) => setO({ ...o, language: v })} testid="make-language" options={LANGS.map((l) => [l, l] as const)} />
        <Switch label="Simpler wording" hint="Short sentences and everyday words" on={o.simpler} set={(v) => setO({ ...o, simpler: v })} />
        <Switch label="Sentence starters" hint="For short written answers" on={o.starters} set={(v) => setO({ ...o, starters: v })} />
        <div className="sm:col-span-2" data-testid="make-types"><span className="block text-[13px] font-semibold text-slate-700">Question types</span>
          <div className="mt-1.5 flex flex-wrap gap-2">{(Object.keys(TYPE_LABEL) as QuizKind[]).map((t) => <button key={t} type="button" onClick={() => toggleType(t)} aria-pressed={o.types.includes(t)} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ring-1 ${o.types.includes(t) ? "bg-violet-700 text-white ring-violet-700" : "bg-white text-slate-700 ring-slate-200"}`}>{o.types.includes(t) && <Check className="mr-1 inline h-3.5 w-3.5" />}{TYPE_LABEL[t]}</button>)}</div></div>
      </Group>

      <section className="space-y-3">
        <h3 className="px-1 text-lg font-bold text-slate-950">How it looks</h3>
        <QuizDesignPanel value={settings} onChange={setSettings} title={title || ask.split("\n")[0].slice(0, 60)} />
      </section>
      <section className="space-y-3">
        <h3 className="px-1 text-lg font-bold text-slate-950">How it runs</h3>
        <QuizSettingsPanel value={settings} shuffle={shuffle} onChange={(next, mix) => { setSettings(next); setShuffle(mix); }} />
      </section>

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
  const [tab, setTab] = useState<"give" | "design" | "settings" | "questions" | "results">(quiz.taken ? "results" : "give");
  const [bigQr, setBigQr] = useState(false);
  const st: QuizSettings = { ...DEFAULT_SETTINGS, ...(quiz.settings || {}) };
  const [q, setQ] = useState<Listed>(quiz);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState("");
  const [results, setResults] = useState<QuizResult[] | null>(null);
  const [openRes, setOpenRes] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Colors and pictures change many times a second while dragging: save once it settles.
  const designTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (designTimer.current) clearTimeout(designTimer.current); }, []);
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
    <div className={`mx-auto ${tab === "design" ? "max-w-5xl" : "max-w-4xl"} space-y-4`} data-testid="quiz-detail">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-slate-100 pl-2 pr-3.5 text-sm font-bold text-slate-800"><ArrowLeft className="h-4 w-4" /> Quizzes</button>
        {(saving || note) && <span className="ml-auto text-xs font-semibold text-slate-500" role="status">{saving ? "Saving…" : note}</span>}
      </div>
      <input value={q.title} onChange={(e) => setQ({ ...q, title: e.target.value })} onBlur={() => void save(q)} aria-label="Quiz name" className="w-full bg-transparent text-[26px] font-bold tracking-tight text-slate-950 outline-none" />
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1" role="tablist">
        {([["give", "Give it to kids"], ["design", "Design"], ["settings", "Settings"], ["questions", `Questions (${q.questions.length})`], ["results", `Results${results ? ` (${results.length})` : quiz.taken ? ` (${quiz.taken})` : ""}`]] as const).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-testid={`quiz-tab-${id}`} className={`min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${tab === id ? "bg-white text-slate-950 shadow-sm" : "text-slate-600"}`}>{label}</button>)}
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
          <button type="button" onClick={() => setTab("design")} className={`${panel} flex items-center gap-3 overflow-hidden p-0 text-left`} data-testid="quiz-design-summary">
            {(() => { const s2: QuizSettings = { ...DEFAULT_SETTINGS, ...(q.settings || {}) }; const c2 = quizColors(s2); const b = headerUrl(s2.header, c2.accent, s2.headerImage); return b ? <img src={b} alt="" className="h-full max-h-[64px] w-20 shrink-0 object-cover" /> : <span className="block h-16 w-20 shrink-0" style={{ background: c2.accent }} />; })()}
            <span className="min-w-0 py-2 pr-3"><span className="block text-sm font-bold text-slate-900">Design</span><span className="block text-xs text-slate-500">Banner, colors, typeface</span></span>
          </button>
          <button type="button" onClick={() => setTab("settings")} className={`${panel} flex items-center gap-3 p-3 text-left`} data-testid="quiz-settings-summary">
            <Settings2 className="h-5 w-5 text-violet-700" />
            <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">Settings</span><span className="block truncate text-xs text-slate-500">{settingsSummary({ ...DEFAULT_SETTINGS, ...(q.settings || {}) }, q.shuffle)}</span></span>
          </button>
        </div>
      </section>}

      {bigQr && <div className="fixed inset-0 z-[600] flex flex-col items-center justify-center gap-4 bg-white p-6" role="dialog" aria-modal="true" aria-label="QR code" data-testid="quiz-qr-screen">
        <button type="button" onClick={() => setBigQr(false)} className="absolute right-4 top-[max(1rem,var(--sat,env(safe-area-inset-top)))] grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-700" aria-label="Close"><X className="h-6 w-6" /></button>
        <h2 className="text-center text-3xl font-extrabold text-slate-950">{q.title}</h2>
        <div className="aspect-square w-[min(70vh,80vw)]" dangerouslySetInnerHTML={{ __html: qrSvg(link, "M", { px: 10, margin: 2 }).replace(/width="\d+" height="\d+"/, 'width="100%" height="100%"') }} />
        <p className="text-center text-xl text-slate-700">Scan it, or go to <b className="font-mono">{link.replace(/^https?:\/\//, "").replace(/\/q\/.*$/, "/q")}</b> and type <b className="font-mono tracking-[.15em]">{q.code}</b></p>
      </div>}

      {tab === "design" && <QuizDesignPanel value={{ ...DEFAULT_SETTINGS, ...(q.settings || st) }} title={q.title} sample={q.questions.find((x) => x.kind === "choice")}
        onChange={(next) => { const n = { ...q, settings: next }; setQ(n); if (designTimer.current) clearTimeout(designTimer.current); designTimer.current = setTimeout(() => void save(n), 700); }} />}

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
  return [st.layout === "steps" ? "Step by step" : st.layout === "all" ? "Every question on one page" : "One question at a time", st.header === "custom" ? "Your banner" : st.header !== "none" ? `${HEADER_LABEL[st.header]} banner` : "", st.textSize !== "normal" ? (st.textSize === "xl" ? "Extra large text" : "Large text") : "", st.minutes ? `${st.minutes} min` : "Not timed",
    st.feedback === "instant" ? `Right or wrong straight away${st.tries === 0 ? ", tries until right" : st.tries > 1 ? `, ${st.tries} tries` : ""}` : "Marked at the end",
    st.count ? `${st.count} questions each` : "", shuffle ? "Mixed order" : "", st.attempts === "once" ? "One try" : "",
    st.results === "none" ? "No score shown" : st.results === "answers" ? "Score and answers shown" : "Score shown", st.passPct ? `Pass ${st.passPct}%` : "",
    st.closesAt ? `Closes ${new Date(st.closesAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""].filter(Boolean).join(" · ");
}

/** A long list (time limits, pass marks): one tidy dropdown with its own chevron. */
function Pick<T extends string | number>({ label, hint, value, options, onChange, testid }: { label: string; hint?: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; testid?: string }) {
  return <label className="block min-w-0">
    <span className="block text-[13px] font-semibold text-slate-700">{label}</span>
    <span className="relative mt-1.5 block">
      <select value={String(value)} onChange={(e) => { const o = options.find(([v]) => String(v) === e.target.value); if (o) onChange(o[0]); }} data-testid={testid}
        className="block min-h-11 w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-[15px] font-semibold text-slate-900 shadow-[0_1px_0_rgba(15,23,42,.04)] outline-none transition hover:border-slate-300 focus:border-violet-400 focus:ring-4 focus:ring-violet-100">
        {options.map(([v, l]) => <option key={String(v)} value={String(v)}>{l}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </span>
    {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
  </label>;
}
/** A short set of choices: side-by-side pills, the picked one filled. */
function Seg<T extends string | number>({ label, hint, value, options, onChange, testid }: { label: string; hint?: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; testid?: string }) {
  return <div className="min-w-0" data-testid={testid}>
    <span className="block text-[13px] font-semibold text-slate-700">{label}</span>
    <div className="mt-1.5 inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
        className={`min-h-9 rounded-lg px-3 text-[13.5px] font-semibold transition ${value === v ? "bg-white text-slate-950 shadow-[0_1px_3px_rgba(15,23,42,.15)]" : "text-slate-600 hover:text-slate-900"}`}>{l}</button>)}
    </div>
    {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
  </div>;
}
/** Yes or no: a switch with its label and a line saying what it does. */
function Switch({ label, hint, on, set, disabled, testid }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void; disabled?: boolean; testid?: string }) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => set(!on)} data-testid={testid} className="flex w-full items-start gap-3 rounded-xl py-1 text-left disabled:opacity-45">
    <span className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-violet-700" : "bg-slate-300"}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} /></span>
    <span className="min-w-0"><span className="block text-[14px] font-semibold text-slate-900">{label}</span>{hint && <span className="block text-xs text-slate-500">{hint}</span>}</span>
  </button>;
}
/** A section of settings: an icon, a title and what it's for, then its controls. */
const Group = ({ title, about, icon, children }: { title: string; about?: string; icon: React.ReactNode; children: React.ReactNode }) => <div className="rounded-2xl border border-slate-200 bg-white p-5">
  <div className="mb-4 flex items-start gap-3">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-700 [&_svg]:h-[18px] [&_svg]:w-[18px]">{icon}</span>
    <span><span className="block text-[15px] font-bold text-slate-950">{title}</span>{about && <span className="block text-[13px] text-slate-500">{about}</span>}</span>
  </div>
  <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</div>
</div>;

/** Every setting for how the quiz runs. Used when making a quiz and on its Settings tab. How it looks is on Design. */
export function QuizSettingsPanel({ value, shuffle, onChange }: { value: QuizSettings; shuffle: boolean; onChange: (s: QuizSettings, shuffle: boolean) => void }) {
  const set = (c: Partial<QuizSettings>, mix = shuffle) => onChange({ ...value, ...c, ...(c.feedback === "instant" ? { allowBack: false } : {}), ...(c.layout === "all" ? { feedback: "end" as const } : {}) }, mix);
  const local = value.closesAt ? (() => { const d = new Date(value.closesAt); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; })() : "";
  return <section className="space-y-3" data-testid="quiz-settings">
    <Group title="Time" about="A time limit and when it closes" icon={<Clock />}>
      <Pick label="Time limit" value={value.minutes} onChange={(v) => set({ minutes: v })} testid="set-minutes" hint="When time runs out, it's handed in as it is"
        options={[[0, "Not timed"], [1, "1 minute"], [2, "2 minutes"], [3, "3 minutes"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [20, "20 minutes"], [25, "25 minutes"], [30, "30 minutes"], [40, "40 minutes"], [45, "45 minutes"], [50, "50 minutes"], [60, "1 hour"], [75, "75 minutes"], [90, "90 minutes"], [120, "2 hours"]]} />
      <div className="sm:pt-6"><Switch label="Show the clock" hint="Hidden, it still hands in when time's up" on={value.showTimer} set={(v) => set({ showTimer: v })} disabled={!value.minutes} /></div>
      <label className="block min-w-0 sm:col-span-2"><span className="block text-[13px] font-semibold text-slate-700">Closes by itself</span>
        <span className="mt-1.5 flex flex-wrap items-center gap-2"><input type="datetime-local" value={local} onChange={(e) => set({ closesAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} className="min-h-11 max-w-[260px] rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" />
        {value.closesAt ? <button type="button" onClick={() => set({ closesAt: "" })} className="text-xs font-semibold text-slate-500 underline">Stay open until I close it</button> : <span className="text-xs text-slate-500">Left empty, it's open until you close it</span>}</span></label>
    </Group>
    <Group title="Right or wrong" about="When kids find out, and how many tries they get" icon={<CircleCheck />}>
      <Seg label="When kids find out" value={value.feedback} onChange={(v) => set({ feedback: v })} testid="set-feedback" hint={value.layout === "all" ? "Every question on one page is marked at the end" : undefined}
        options={value.layout === "all" ? [["end", "At the end"]] : [["instant", "After each question"], ["end", "At the end"]]} />
      <Seg label="Tries on each question" value={value.tries} onChange={(v) => set({ tries: v })} testid="set-tries" hint={value.feedback === "instant" ? "Only the first try counts toward the score" : "Used when they find out after each question"}
        options={[[1, "1"], [2, "2"], [3, "3"], [5, "5"], [0, "Until right"]]} />
      <Switch label="Kids can go back" hint={value.feedback === "instant" ? "Off when answers are marked as they go" : "A Back button and a list to jump to any question"} on={value.allowBack} disabled={value.feedback === "instant"} set={(v) => set({ allowBack: v })} />
      <Switch label="Look over before handing in" hint="A last page with every question" on={value.review} set={(v) => set({ review: v })} />
    </Group>
    <Group title="Questions" about="Which questions each kid gets, and in what order" icon={<ListOrdered />}>
      <Pick label="How many each kid gets" value={value.count} onChange={(v) => set({ count: v })} testid="set-count" hint="A random set from your questions"
        options={[[0, "All of them"], [3, "3 questions"], [5, "5 questions"], [8, "8 questions"], [10, "10 questions"], [12, "12 questions"], [15, "15 questions"], [20, "20 questions"], [25, "25 questions"], [30, "30 questions"]]} />
      <div className="space-y-2 sm:pt-6">
        <Switch label="Mix up the order" hint="A different order for each kid" on={shuffle} set={(v) => set({}, v)} />
        <Switch label="Mix up the answer choices" hint="A, B, C and D in a different order" on={value.shuffleChoices} set={(v) => set({ shuffleChoices: v })} />
      </div>
    </Group>
    <Group title="Results" about="What kids see when they hand it in" icon={<Trophy />}>
      <Seg label="Tries at the whole quiz" value={value.attempts} onChange={(v) => set({ attempts: v })} testid="set-attempts" options={[["many", "As many as they like"], ["once", "Once per kid"]]} />
      <Pick label="Pass mark" value={value.passPct} onChange={(v) => set({ passPct: v })} options={[[0, "No pass mark"], [50, "50%"], [60, "60%"], [65, "65%"], [70, "70%"], [75, "75%"], [80, "80%"], [85, "85%"], [90, "90%"], [100, "100%"]]} />
      <div className="sm:col-span-2"><Seg label="When they hand it in, they see" value={value.results} onChange={(v) => set({ results: v })} testid="set-results" options={[["score", "Their score"], ["answers", "Score and the right answers"], ["none", "Just Handed in"]]} /></div>
      <label className="block min-w-0 sm:col-span-2"><span className="block text-[13px] font-semibold text-slate-700">Message when they finish</span>
        <input defaultValue={value.doneMessage} maxLength={300} onBlur={(e) => { if (e.target.value !== value.doneMessage) set({ doneMessage: e.target.value }); }} placeholder="Great work! Show me your score." className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-[15px] text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100" /></label>
    </Group>
  </section>;
}

/** What kids will see, small: the banner, the title card and a question, in the quiz's colors and typeface. */
export function QuizPreview({ st, title, q }: { st: QuizSettings; title: string; q?: Pick<QuizQ, "prompt" | "choices" | "passage"> }) {
  const C = quizColors(st), banner = headerUrl(st.header, C.accent, st.headerImage);
  const sample = q?.prompt ? q : { prompt: "Why was Emmett's mother nervous?", choices: ["He had never been on a train", "The Deep South was dangerous", "It was going to snow"], passage: st.layout === "steps" ? "In 1955, Emmett Till was 14. He went to visit family in Mississippi. His mother told him to be very careful." : undefined };
  const zoom = ZOOM[st.textSize];
  return <div className="overflow-hidden rounded-[20px] border border-slate-200 bg-slate-100 shadow-[0_14px_40px_-18px_rgba(15,23,42,.45)]" data-testid="quiz-preview">
    <div className="flex items-center gap-1.5 border-b border-slate-200 bg-white px-3 py-2"><i className="h-2.5 w-2.5 rounded-full bg-rose-300" /><i className="h-2.5 w-2.5 rounded-full bg-amber-300" /><i className="h-2.5 w-2.5 rounded-full bg-emerald-300" /><span className="ml-2 truncate rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">arisetodo.com/q</span></div>
    <div className="max-h-[520px] overflow-hidden p-3" style={{ background: C.ground, fontFamily: FONT_INFO[st.font].stack }}>
      <div style={{ zoom } as React.CSSProperties}>
        {banner ? <>
          <img src={banner} alt="" className="aspect-[4/1] w-full rounded-xl object-cover" />
          <div className="mt-2 rounded-xl border-t-[6px] bg-white px-3.5 py-3" style={{ borderTopColor: C.accent }}>
            <p className="text-[15px] font-extrabold leading-tight text-slate-900">{title || "Your quiz"}</p>
            {st.showProgress && st.layout !== "all" && <div className="mt-2 flex gap-1">{[0, 1, 2, 3, 4].map((i) => <i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < 2 ? C.accent : "#e2e8f0" }} />)}</div>}
          </div>
        </> : <div className="-m-3 mb-0 px-4 pb-8 pt-4 text-white" style={{ background: C.dark }}>
          <p className="text-[15px] font-extrabold leading-tight">{title || "Your quiz"}</p>
          {st.showProgress && st.layout !== "all" && <div className="mt-2 flex gap-1">{[0, 1, 2, 3, 4].map((i) => <i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < 2 ? "#fff" : i === 2 ? C.accent : "rgba(255,255,255,.25)" }} />)}</div>}
        </div>}
        {[0, ...(st.layout === "all" ? [1] : [])].map((k) => <div key={k} className={`rounded-xl bg-white p-3.5 text-slate-900 shadow-sm ${banner ? "mt-2" : k ? "mt-2" : "-mt-5"} relative`}>
          <p className="text-[10px] font-bold" style={{ color: C.accent }}>{st.layout === "steps" && sample.passage ? "Part 1" : `Question ${k + 1}`}</p>
          {st.layout === "steps" && sample.passage && !k && <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] leading-relaxed text-slate-700">{sample.passage.slice(0, 160)}</p>}
          <p className="mt-1.5 text-[12.5px] font-bold leading-snug">{k ? "Who has the pie?" : sample.prompt.slice(0, 120)}</p>
          {(sample.choices || []).slice(0, 3).map((c, i) => <div key={i} className="mt-1.5 flex items-center gap-2 rounded-lg border-[1.5px] px-2 py-1.5 text-[11px]" style={{ borderColor: i === 1 && !k ? C.accent : "#e2e8f0", background: i === 1 && !k ? C.soft : "#fff" }}>
            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-[8px] font-bold" style={{ background: i === 1 && !k ? C.accent : "#f1f5f9", color: i === 1 && !k ? "#fff" : "#64748b" }}>{"ABC"[i]}</span><span className="truncate">{c}</span></div>)}
          {st.readAloud && !k && <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[9px] font-semibold text-slate-600"><Volume2 className="h-2.5 w-2.5" /> Read it to me</span>}
        </div>)}
        <div className="mt-2 flex justify-end"><span className="rounded-lg px-3 py-1.5 text-[11px] font-bold text-white" style={{ background: st.layout === "all" ? "#059669" : C.accent }}>{st.layout === "all" ? "Hand it in" : "Next"}</span></div>
      </div>
    </div>
  </div>;
}

/** How it looks, like Google Forms: the banner (drawn ones or your own picture), the color, the page behind, the
 *  typeface, the layout and text size, with the kid's screen beside it. */
export function QuizDesignPanel({ value, onChange, title, sample }: { value: QuizSettings; onChange: (s: QuizSettings) => void; title: string; sample?: QuizQ }) {
  const set = (c: Partial<QuizSettings>) => onChange({ ...value, ...c, ...(c.layout === "all" ? { feedback: "end" as const } : {}) });
  const C = quizColors(value);
  const [note, setNote] = useState("");
  const upload = async (file?: File) => {
    if (!file) return;
    try { set({ header: "custom", headerImage: await bannerPhoto(file) }); setNote(""); } catch { setNote("That picture couldn't be used. Try a JPG or PNG."); }
  };
  const LAYOUTS: [QuizSettings["layout"], string, string][] = [["steps", "Step by step", "A reading part, then its question"], ["classic", "One at a time", "One question per screen"], ["all", "All on one page", "Scroll and hand in at the bottom"]];
  return <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]" data-testid="quiz-design">
    <div className="order-2 space-y-3 lg:order-1">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-[15px] font-bold text-slate-950">Banner</p>
        <p className="text-[13px] text-slate-500">The picture across the top. The drawn ones take your color.</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="design-headers">
          {QUIZ_HEADERS.filter((h) => h !== "none").map((h) => <button key={h} type="button" onClick={() => set({ header: h })} aria-pressed={value.header === h} className={`group overflow-hidden rounded-xl text-left ring-2 transition ${value.header === h ? "ring-violet-600" : "ring-transparent hover:ring-slate-300"}`}>
            <img src={headerUrl(h, C.accent)} alt="" className="aspect-[4/1] w-full object-cover" /><span className="block bg-slate-50 px-2 py-1 text-[12px] font-semibold text-slate-700">{HEADER_LABEL[h]}</span></button>)}
          <label className={`flex cursor-pointer flex-col overflow-hidden rounded-xl ring-2 transition ${value.header === "custom" ? "ring-violet-600" : "ring-transparent hover:ring-slate-300"}`} data-testid="design-upload">
            {value.header === "custom" && value.headerImage ? <img src={value.headerImage} alt="" className="aspect-[4/1] w-full object-cover" /> : <span className="grid aspect-[4/1] w-full place-items-center border-2 border-dashed border-slate-300 bg-white text-slate-500"><ImagePlus className="h-5 w-5" /></span>}
            <span className="block bg-slate-50 px-2 py-1 text-[12px] font-semibold text-slate-700">{value.header === "custom" ? "Change your picture" : "Upload your own"}</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
          <button type="button" onClick={() => set({ header: "none" })} aria-pressed={value.header === "none"} className={`overflow-hidden rounded-xl text-left ring-2 transition ${value.header === "none" ? "ring-violet-600" : "ring-transparent hover:ring-slate-300"}`}>
            <span className="block aspect-[4/1] w-full" style={{ background: C.dark }} /><span className="block bg-slate-50 px-2 py-1 text-[12px] font-semibold text-slate-700">Color band</span></button>
        </div>
        {note && <p className="mt-2 text-xs text-rose-700" role="alert">{note}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="design-color">
          <p className="text-[15px] font-bold text-slate-950">Color</p>
          <p className="text-[13px] text-slate-500">Buttons, picked answers and the banner</p>
          <div className="mt-3 flex flex-wrap gap-2">{ACCENT_SWATCHES.map((c) => <button key={c} type="button" onClick={() => set({ accent: c })} aria-label={`Color ${c}`} aria-pressed={C.accent === c} className={`h-9 w-9 rounded-full ring-offset-2 transition ${C.accent === c ? "ring-2 ring-slate-900" : "hover:scale-105"}`} style={{ background: c }} />)}
            <label className={`relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full ring-offset-2 ${value.accent && !(ACCENT_SWATCHES as readonly string[]).includes(value.accent) ? "text-white ring-2 ring-slate-900" : "border-2 border-dashed border-slate-300 text-slate-500"}`} style={value.accent && !(ACCENT_SWATCHES as readonly string[]).includes(value.accent) ? { background: value.accent } : undefined} title="Any color"><Plus className="h-4 w-4" /><input type="color" value={C.accent} onChange={(e) => set({ accent: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick any color" /></label></div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="design-background">
          <p className="text-[15px] font-bold text-slate-950">Page behind</p>
          <p className="text-[13px] text-slate-500">The background of the quiz page</p>
          <div className="mt-3 flex flex-wrap gap-2">{BACKGROUND_SWATCHES.map((b) => { const fill = b || mix(C.accent, "#ffffff", 0.94); const on = value.background === b; return <button key={b || "auto"} type="button" onClick={() => set({ background: b })} aria-label={b ? `Background ${b}` : "Matches the color"} aria-pressed={on} className={`h-9 w-9 rounded-full border border-slate-200 ring-offset-2 transition ${on ? "ring-2 ring-slate-900" : "hover:scale-105"}`} style={{ background: fill }}>{!b && <span className="text-[9px] font-bold text-slate-500">Auto</span>}</button>; })}
            <label className={`relative grid h-9 w-9 cursor-pointer place-items-center overflow-hidden rounded-full ring-offset-2 ${value.background && !(BACKGROUND_SWATCHES as readonly string[]).includes(value.background) ? `ring-2 ring-slate-900 ${isDark(value.background) ? "text-white" : "text-slate-700"}` : "border-2 border-dashed border-slate-300 text-slate-500"}`} style={value.background && !(BACKGROUND_SWATCHES as readonly string[]).includes(value.background) ? { background: value.background } : undefined} title="Any color"><Plus className="h-4 w-4" /><input type="color" value={value.background || "#ffffff"} onChange={(e) => set({ background: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick any background" /></label></div>
        </div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="design-font">
        <p className="text-[15px] font-bold text-slate-950">Typeface</p>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">{QUIZ_FONTS.map((f) => <button key={f} type="button" onClick={() => set({ font: f })} aria-pressed={value.font === f} className={`rounded-xl border px-2 py-2.5 text-center transition ${value.font === f ? "border-violet-600 bg-violet-50" : "border-slate-200 hover:border-slate-300"}`}>
          <span className="block text-[24px] leading-none text-slate-900" style={{ fontFamily: FONT_INFO[f].stack }}>Aa</span><span className="mt-1 block text-[11.5px] font-semibold text-slate-600">{FONT_INFO[f].label}</span></button>)}</div>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="design-layout">
        <p className="text-[15px] font-bold text-slate-950">Layout</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">{LAYOUTS.map(([id, name, about]) => <button key={id} type="button" onClick={() => set({ layout: id })} aria-pressed={value.layout === id} className={`rounded-xl border p-3 text-left transition ${value.layout === id ? "border-violet-600 bg-violet-50" : "border-slate-200 hover:border-slate-300"}`}>
          <span className="mb-2 block rounded-lg bg-white p-2 ring-1 ring-slate-200" aria-hidden>{id === "steps" ? <><i className="block h-5 rounded bg-slate-100" /><i className="mt-1.5 block h-1.5 w-3/4 rounded" style={{ background: C.accent }} /><i className="mt-1 block h-2 rounded border border-slate-200" /></> : id === "classic" ? <><i className="block h-1.5 w-1/2 rounded" style={{ background: C.accent }} /><i className="mt-1.5 block h-2 rounded border border-slate-200" /><i className="mt-1 block h-2 rounded border border-slate-200" /><i className="mt-1 block h-2 rounded border border-slate-200" /></> : <>{[0, 1, 2].map((k) => <i key={k} className="mt-1 block h-3 rounded border border-slate-200 first:mt-0" style={{ borderLeft: `3px solid ${C.accent}` }} />)}</>}</span>
          <span className="block text-[13.5px] font-bold text-slate-900">{name}</span><span className="block text-xs text-slate-500">{about}</span></button>)}</div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Seg label="Text size" value={value.textSize} onChange={(v) => set({ textSize: v })} options={[["normal", "Normal"], ["large", "Large"], ["xl", "Extra large"]]} />
          <div className="space-y-2 sm:pt-6"><Switch label="Progress bar" on={value.showProgress} set={(v) => set({ showProgress: v })} /></div>
          <Switch label="Read it to me" hint="Reads each part and question out loud" on={value.readAloud} set={(v) => set({ readAloud: v })} />
          <Pick label="Voice" value={value.voice} onChange={(v) => set({ voice: v })} options={QUIZ_VOICES.map((v) => [v, VOICE_LABEL[v]] as const)} />
        </div>
      </div>
    </div>
    <div className="order-1 lg:order-2"><div className="lg:sticky lg:top-4"><p className="mb-2 text-[13px] font-semibold text-slate-600">What kids see</p><QuizPreview st={value} title={title} q={sample} /></div></div>
  </div>;
}
/** The teacher's own banner picture, cropped to 4:1 and shrunk to 1600×400 so it stays small. */
async function bannerPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img: HTMLImageElement = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("bad image")); i.src = url; });
    const W = 1600, H = 400, k = Math.max(W / img.width, H / img.height);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const sw = W / k, sh = H / k;
    c.getContext("2d")!.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    let q = 0.82, out = c.toDataURL("image/jpeg", q);
    while (out.length > 560_000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
    return out;
  } finally { URL.revokeObjectURL(url); }
}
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
