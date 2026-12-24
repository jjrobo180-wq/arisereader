// Arise Forms (Dec 20, 2026): forms and surveys like Typeform and Jotform. A premium plugin in every hub
// (#/pro?app=forms, opened inside the hub by pages/ProApps.tsx). Thirteen kinds of question, logic that jumps on an
// answer, eight looks, one question at a time or all on one page, a thank-you screen, a closing date and a limit, a
// notification for each answer, a share link with a QR code, results with charts and a spreadsheet download.
// The forms are the same ones Arise Quizzes → Forms & surveys makes (server/hubForms.ts, shared/hubForms.ts).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronRight, ClipboardList, Copy, Download, Eye, GitBranch, Inbox, Link2, Loader2, Palette, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AppHead, Empty, QrCode, Seg, Sheet, Toggle, ago, copyText, kitApi, safeName, saveOrShare, useToast } from "@/components/premium-kit/kit";
import FormRunner from "./FormRunner";
import {
  ALL_KIND_LABEL, FORMS_APP_TEMPLATES, FORM_LIMITS, FORM_THEMES, answerText, canJump, cleanSettings, hasOptions, questionStats, responsesByDay, responsesCsv, sortResponses,
  type FormQuestion, type FormQuestionKind, type FormSettings, type FormTheme, type HubForm,
} from "@shared/hubForms";

type Draft = Pick<HubForm, "title" | "intro" | "questions" | "open" | "sortBy"> & { settings: FormSettings };
type Tab = "build" | "design" | "share" | "results";
const qid = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const draftOf = (f: HubForm): Draft => ({ title: f.title, intro: f.intro, questions: f.questions, open: f.open, sortBy: f.sortBy, settings: cleanSettings(f.settings) });
const newQuestion = (kind: FormQuestionKind): FormQuestion => ({ id: qid(), kind, label: "", hint: "", required: false, options: hasOptions(kind) ? [{ label: "Option 1", detail: "" }, { label: "Option 2", detail: "" }] : [], ...(kind === "scale" ? { low: "Not at all", high: "Completely" } : {}) });
const KIND_ORDER: FormQuestionKind[] = ["short", "long", "choice", "checks", "dropdown", "yesno", "rating", "scale", "number", "email", "phone", "date", "statement"];

export default function FormsApp() {
  const { token } = useAuth();
  const [forms, setForms] = useState<HubForm[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const { say, node: toast } = useToast();
  const load = useCallback(async () => {
    try { const r = await kitApi<{ forms: HubForm[] }>(token, "/api/hub-forms"); setForms(r.forms); setErr(""); } catch (e: any) { setErr(e.message); }
  }, [token]);
  useEffect(() => { if (token) void load(); }, [token, load]);
  // New answers show up while it's open.
  useEffect(() => { const t = window.setInterval(() => { if (document.visibilityState === "visible" && !busy) void load(); }, 60_000); return () => window.clearInterval(t); }, [load, busy]);

  const create = async (draft: Draft) => {
    setBusy(true);
    try { const r = await kitApi<{ form: HubForm }>(token, "/api/hub-forms", { method: "POST", body: JSON.stringify(draft) }); setForms((f) => [r.form, ...(f ?? [])]); setOpen(r.form.id); setPicking(false); }
    catch (e: any) { say(e.message); } finally { setBusy(false); }
  };
  const replace = (f: HubForm) => setForms((all) => (all ?? []).map((x) => (x.id === f.id ? f : x)));
  const form = forms?.find((f) => f.id === open);

  return <div className="pk-root mx-auto max-w-4xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#7c3aed" }} data-testid="forms-app">
    {form ? <Editor key={form.id} form={form} token={token} onBack={() => { setOpen(null); void load(); }} onSaved={replace} onDeleted={() => { setForms((all) => (all ?? []).filter((x) => x.id !== form.id)); setOpen(null); say("Form deleted."); }} onDuplicate={(d) => void create(d)} say={say} />
      : <>
        <AppHead icon={<ClipboardList className="h-6 w-6" />} title="Forms" sub="Surveys, sign-ups, orders and quizzes people fill in from a link"
          right={<button type="button" className="pk-btn pk-primary" onClick={() => setPicking(true)} data-testid="forms-new"><Plus className="h-4 w-4" />New form</button>} />
        {err && !forms ? <Empty icon={<ClipboardList className="h-6 w-6" />} title="Forms didn't open" text={err} action={<button type="button" className="pk-btn pk-second" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</button>} />
          : !forms ? <div className="grid place-items-center py-16 pk-faint"><Loader2 className="h-6 w-6 animate-spin" /></div>
          : !forms.length ? <Empty icon={<ClipboardList className="h-6 w-6" />} title="Make your first form" text="Contact forms, RSVPs, order forms, feedback surveys and applications. Share a link or a QR code; answers come back here, with charts." action={<button type="button" className="pk-btn pk-primary" onClick={() => setPicking(true)}><Plus className="h-4 w-4" />New form</button>} />
          : <ul className="grid gap-3 sm:grid-cols-2">{forms.map((f) => { const s = cleanSettings(f.settings); const th = FORM_THEMES[s.theme]; const fresh = f.responses.filter((r) => r.status === "new").length; return <li key={f.id}>
            <button type="button" className="pk-card flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(f.id)} data-testid="forms-item">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl" style={{ background: th.bg, color: th.accent, border: `2px solid ${th.accent}` }}><ClipboardList className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-black">{f.title}</span>
                <span className="pk-sub block text-sm">{f.responses.length} answer{f.responses.length === 1 ? "" : "s"} · {f.questions.length} question{f.questions.length === 1 ? "" : "s"} · {f.open ? "open" : "closed"}</span></span>
              {fresh > 0 && <span className="pk-badge">{fresh} new</span>}<ChevronRight className="pk-faint h-5 w-5" />
            </button></li>; })}</ul>}
      </>}
    {picking && <Sheet title="Start a form" onClose={() => setPicking(false)} wide testId="forms-templates">
      <div className="grid gap-2 sm:grid-cols-2">{FORMS_APP_TEMPLATES.map((t) => { const th = FORM_THEMES[t.draft.settings.theme]; return <button key={t.id} type="button" disabled={busy} className="flex items-start gap-3 rounded-2xl p-3 text-left" style={{ background: th.bg, color: th.text }} onClick={() => void create({ ...t.draft, questions: t.draft.questions.map((q) => ({ ...q })) })} data-testid={`forms-tpl-${t.id}`}>
        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: th.accent }} /><span><span className="block font-black">{t.name}</span><span className="block text-sm" style={{ color: th.sub }}>{t.blurb}</span></span></button>; })}</div>
    </Sheet>}
    {toast}
  </div>;
}

function Editor({ form, token, onBack, onSaved, onDeleted, onDuplicate, say }: { form: HubForm; token: string | null; onBack: () => void; onSaved: (f: HubForm) => void; onDeleted: () => void; onDuplicate: (d: Draft) => void; say: (m: string) => void }) {
  const [d, setD] = useState<Draft>(() => draftOf(form));
  const [tab, setTab] = useState<Tab>(form.responses.length ? "results" : "build");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const saved = useMemo(() => JSON.stringify(draftOf(form)), [form]);
  const dirty = JSON.stringify(d) !== saved;
  const save = async () => {
    const bad = d.questions.findIndex((q) => !q.label.trim() || (hasOptions(q.kind) && q.options.filter((o) => o.label.trim()).length < 2));
    if (bad >= 0) { say(`Question ${bad + 1} needs ${d.questions[bad].label.trim() ? "at least two choices" : "its question"}.`); setTab("build"); return; }
    if (!d.questions.length) { say("Add at least one question."); return; }
    setBusy(true);
    try { const r = await kitApi<{ form: HubForm }>(token, `/api/hub-forms/${form.id}`, { method: "PUT", body: JSON.stringify(d) }); onSaved(r.form); setD(draftOf(r.form)); say("Saved. People with the link see it now."); }
    catch (e: any) { say(e.message); } finally { setBusy(false); }
  };
  const fresh = form.responses.filter((r) => r.status === "new").length;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="pk-icon-btn" onClick={() => { if (!dirty || window.confirm("Leave without saving your changes?")) onBack(); }} aria-label="All forms" data-testid="forms-back"><ArrowLeft className="h-5 w-5" /></button>
      <input className="pk-input min-w-0 flex-1 text-lg font-black" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={FORM_LIMITS.title} placeholder="Untitled form" aria-label="Form title" data-testid="forms-title" />
      <button type="button" className="pk-btn pk-second" onClick={() => setPreview(true)} data-testid="forms-preview"><Eye className="h-4 w-4" />Preview</button>
    </div>
    <Seg label="Form pages" value={tab} onChange={setTab} options={[{ id: "build", label: "Questions" }, { id: "design", label: "Design & settings" }, { id: "share", label: "Share" }, { id: "results", label: <>Results{fresh ? <span className="pk-badge ml-1">{fresh}</span> : null}</> }]} />
    {tab === "build" && <Builder d={d} setD={setD} />}
    {tab === "design" && <Design d={d} setD={setD} onDelete={async () => { if (!window.confirm(`Delete “${form.title}” and its ${form.responses.length} answers? This can't be undone.`)) return; try { await kitApi(token, `/api/hub-forms/${form.id}`, { method: "DELETE" }); onDeleted(); } catch (e: any) { say(e.message); } }} onDuplicate={() => onDuplicate({ ...d, title: `${d.title} (copy)` })} />}
    {tab === "share" && <Share form={form} token={token} onSaved={onSaved} say={say} dirty={dirty} />}
    {tab === "results" && <Results form={form} token={token} onSaved={onSaved} say={say} />}
    {dirty && <div className="sticky bottom-3 z-30 flex items-center justify-end gap-2 rounded-2xl p-2 shadow-lg" style={{ background: "var(--pk-card)", border: "1px solid var(--pk-line)" }}>
      <span className="pk-sub mr-auto pl-2 text-sm font-semibold">Unsaved changes</span>
      <button type="button" className="pk-btn pk-second" onClick={() => setD(draftOf(form))}>Undo</button>
      <button type="button" className="pk-btn pk-primary" disabled={busy} onClick={() => void save()} data-testid="forms-save">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Save</button></div>}
    {preview && <div className="fixed inset-0 z-[88] flex flex-col" role="dialog" aria-modal="true" aria-label="Preview">
      <div className="flex items-center gap-2 px-3 py-2" style={{ background: "var(--pk-text)", color: "var(--pk-card)" }}><Eye className="h-4 w-4" /><span className="flex-1 text-sm font-bold">Preview: answers here aren't saved</span><button type="button" className="grid h-9 w-9 place-items-center rounded-lg" aria-label="Close preview" onClick={() => setPreview(false)} data-testid="forms-preview-close"><X className="h-5 w-5" /></button></div>
      <div className="flex-1 overflow-y-auto" style={{ background: FORM_THEMES[d.settings.theme].bg }}><FormRunner preview form={{ title: d.title || "Untitled form", intro: d.intro, questions: d.questions.filter((q) => q.label.trim()), settings: d.settings }} onSubmit={async () => { await new Promise((r) => setTimeout(r, 400)); }} /></div>
    </div>}
  </div>;
}

function Builder({ d, setD }: { d: Draft; setD: (d: Draft) => void }) {
  const [adding, setAdding] = useState(false);
  const setQ = (i: number, p: Partial<FormQuestion>) => setD({ ...d, questions: d.questions.map((q, j) => (j === i ? { ...q, ...p } : q)) });
  const move = (i: number, by: number) => { const qs = [...d.questions]; const [q] = qs.splice(i, 1); qs.splice(i + by, 0, q); setD({ ...d, questions: qs }); };
  return <div className="space-y-3">
    <label className="pk-card block p-4"><span className="pk-label">Welcome text (optional)</span><textarea className="pk-input" value={d.intro} onChange={(e) => setD({ ...d, intro: e.target.value })} maxLength={FORM_LIMITS.intro} placeholder="What it's for and how long it takes." /></label>
    {d.questions.map((q, i) => <QuestionCard key={q.id} q={q} i={i} all={d.questions} set={(p) => setQ(i, p)} onUp={i > 0 ? () => move(i, -1) : undefined} onDown={i < d.questions.length - 1 ? () => move(i, 1) : undefined}
      onDelete={() => setD({ ...d, questions: d.questions.filter((_, j) => j !== i) })} onCopy={() => setD({ ...d, questions: [...d.questions.slice(0, i + 1), { ...q, id: qid(), jumps: undefined, next: undefined }, ...d.questions.slice(i + 1)] })} />)}
    {d.questions.length < FORM_LIMITS.questions && (adding
      ? <div className="pk-card p-4"><div className="mb-2 flex items-center"><p className="flex-1 font-black">Add a question</p><button type="button" className="pk-icon-btn" aria-label="Close" onClick={() => setAdding(false)}><X className="h-4 w-4" /></button></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{KIND_ORDER.map((k) => <button key={k} type="button" className="pk-btn pk-second justify-start" onClick={() => { setD({ ...d, questions: [...d.questions, newQuestion(k)] }); setAdding(false); }} data-testid={`forms-add-${k}`}>{ALL_KIND_LABEL[k]}</button>)}</div></div>
      : <button type="button" className="pk-btn pk-primary w-full" onClick={() => setAdding(true)} data-testid="forms-add-question"><Plus className="h-4 w-4" />Add a question</button>)}
  </div>;
}

function QuestionCard({ q, i, all, set, onUp, onDown, onDelete, onCopy }: { q: FormQuestion; i: number; all: FormQuestion[]; set: (p: Partial<FormQuestion>) => void; onUp?: () => void; onDown?: () => void; onDelete: () => void; onCopy: () => void }) {
  const [logic, setLogic] = useState(!!(q.jumps?.length || q.next));
  const later = all.slice(i + 1).filter((x) => x.label.trim());
  const whens = q.kind === "yesno" ? ["Yes", "No"] : q.options.map((o) => o.label).filter(Boolean);
  const target = (v: string, on: (v: string) => void, label: string) => <select className="pk-input min-h-9 w-auto max-w-[14rem] py-1 text-sm" value={v} onChange={(e) => on(e.target.value)} aria-label={label}>
    <option value="">the next question</option>{later.map((x) => <option key={x.id} value={x.id}>Q{all.indexOf(x) + 1}: {x.label.slice(0, 40)}</option>)}<option value="end">the end (send)</option></select>;
  return <div className="pk-card space-y-3 p-4" data-testid="forms-question">
    <div className="flex items-center gap-2"><span className="pk-badge">Q{i + 1} · {ALL_KIND_LABEL[q.kind]}</span><span className="flex-1" />
      <button type="button" className="pk-icon-btn h-9 w-9" aria-label="Move up" disabled={!onUp} onClick={onUp}><ArrowUp className="h-4 w-4" /></button>
      <button type="button" className="pk-icon-btn h-9 w-9" aria-label="Move down" disabled={!onDown} onClick={onDown}><ArrowDown className="h-4 w-4" /></button>
      <button type="button" className="pk-icon-btn h-9 w-9" aria-label="Copy question" onClick={onCopy}><Copy className="h-4 w-4" /></button>
      <button type="button" className="pk-icon-btn h-9 w-9" aria-label="Delete question" onClick={onDelete}><Trash2 className="h-4 w-4" /></button></div>
    <input className="pk-input font-bold" value={q.label} onChange={(e) => set({ label: e.target.value })} placeholder={q.kind === "statement" ? "A heading or a note" : "Your question"} maxLength={FORM_LIMITS.label} data-testid="forms-q-label" />
    <input className="pk-input text-sm" value={q.hint} onChange={(e) => set({ hint: e.target.value })} placeholder="Help text (optional)" maxLength={FORM_LIMITS.hint} />
    <div className="flex flex-wrap items-center gap-2"><span className="pk-label m-0">Type</span>
      <select className="pk-input min-h-9 w-auto py-1 text-sm" value={q.kind} onChange={(e) => { const k = e.target.value as FormQuestionKind; set({ kind: k, options: hasOptions(k) ? (q.options.length >= 2 ? q.options : newQuestion(k).options) : [], jumps: canJump(k) ? q.jumps : undefined, ...(k === "scale" ? { low: q.low || "Not at all", high: q.high || "Completely" } : {}) }); }}>{KIND_ORDER.map((k) => <option key={k} value={k}>{ALL_KIND_LABEL[k]}</option>)}</select>
      {q.kind !== "statement" && <label className="ml-auto flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="pk-check" checked={q.required} onChange={(e) => set({ required: e.target.checked })} />Required</label>}</div>
    {hasOptions(q.kind) && <div className="space-y-2">{q.options.map((o, k) => <div key={k} className="flex items-center gap-2">
      <span className="pk-faint w-5 text-center text-xs font-black">{"ABCDEFGHIJKL"[k]}</span>
      <input className="pk-input" value={o.label} onChange={(e) => set({ options: q.options.map((x, m) => (m === k ? { ...x, label: e.target.value } : x)), jumps: q.jumps?.map((j) => (j.when === o.label ? { ...j, when: e.target.value } : j)) })} maxLength={FORM_LIMITS.option} aria-label={`Choice ${k + 1}`} />
      <button type="button" className="pk-icon-btn" aria-label={`Remove choice ${k + 1}`} disabled={q.options.length <= 2} onClick={() => set({ options: q.options.filter((_, m) => m !== k), jumps: q.jumps?.filter((j) => j.when !== o.label) })}><X className="h-4 w-4" /></button></div>)}
      {q.options.length < FORM_LIMITS.options && <button type="button" className="pk-chip" onClick={() => set({ options: [...q.options, { label: `Option ${q.options.length + 1}`, detail: "" }] })}><Plus className="h-3.5 w-3.5" />Add a choice</button>}</div>}
    {q.kind === "scale" && <div className="grid gap-2 sm:grid-cols-2"><input className="pk-input text-sm" value={q.low ?? ""} onChange={(e) => set({ low: e.target.value })} placeholder="Words under 0" maxLength={60} /><input className="pk-input text-sm" value={q.high ?? ""} onChange={(e) => set({ high: e.target.value })} placeholder="Words under 10" maxLength={60} /></div>}
    <div><button type="button" className="pk-chip" aria-pressed={logic} onClick={() => { if (logic) set({ jumps: undefined, next: undefined }); setLogic(!logic); }}><GitBranch className="h-3.5 w-3.5" />Logic</button>
      {logic && <div className="pk-raised mt-2 space-y-2 p-3 text-sm">
        {canJump(q.kind) && whens.map((w) => { const j = q.jumps?.find((x) => x.when === w); return <div key={w} className="flex flex-wrap items-center gap-2"><span className="pk-sub">If the answer is <b>{w}</b>, go to</span>
          {target(j?.to ?? "", (to) => set({ jumps: [...(q.jumps ?? []).filter((x) => x.when !== w), ...(to ? [{ when: w, to }] : [])] }), `If ${w}, go to`)}</div>; })}
        <div className="flex flex-wrap items-center gap-2"><span className="pk-sub">{canJump(q.kind) ? "Any other answer: go to" : "After this, go to"}</span>{target(q.next ?? "", (next) => set({ next: next || undefined }), "Then go to")}</div>
      </div>}</div>
  </div>;
}

function Design({ d, setD, onDelete, onDuplicate }: { d: Draft; setD: (d: Draft) => void; onDelete: () => void; onDuplicate: () => void }) {
  const s = d.settings; const set = (p: Partial<FormSettings>) => setD({ ...d, settings: { ...s, ...p } });
  return <div className="space-y-4">
    <div className="pk-card p-4"><p className="flex items-center gap-2 font-black"><Palette className="h-4 w-4" />Look</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{(Object.keys(FORM_THEMES) as FormTheme[]).map((t) => { const th = FORM_THEMES[t]; return <button key={t} type="button" aria-pressed={s.theme === t} onClick={() => set({ theme: t })} className="rounded-2xl p-3 text-left" style={{ background: th.bg, color: th.text, fontFamily: th.font, outline: s.theme === t ? "3px solid var(--pk-accent)" : `1px solid ${th.accent}33`, outlineOffset: s.theme === t ? 2 : 0 }} data-testid={`forms-theme-${t}`}>
        <span className="block text-sm font-black">{th.name}</span><span className="mt-2 block h-6 w-16 rounded-md" style={{ background: th.accent }} /></button>; })}</div>
      <p className="pk-label mt-4">How questions show</p>
      <Seg label="How questions show" value={s.mode} onChange={(mode) => set({ mode })} options={[{ id: "one", label: "One at a time" }, { id: "all", label: "All on one page" }]} />
    </div>
    <div className="pk-card space-y-3 p-4"><p className="font-black">After sending</p>
      <input className="pk-input" value={s.thanksTitle} onChange={(e) => set({ thanksTitle: e.target.value })} maxLength={120} placeholder="Thank you!" aria-label="Thank-you title" />
      <textarea className="pk-input" value={s.thanksText} onChange={(e) => set({ thanksText: e.target.value })} maxLength={1000} placeholder="What happens next." aria-label="Thank-you message" />
      <label className="block"><span className="pk-label">Send button says</span><input className="pk-input" value={s.button} onChange={(e) => set({ button: e.target.value })} maxLength={30} /></label></div>
    <div className="pk-card space-y-4 p-4"><p className="font-black">Settings</p>
      <div className="flex items-center justify-between gap-3"><span><span className="block font-bold">Taking answers</span><span className="pk-sub text-sm">Turn off to close the form.</span></span><Toggle on={d.open} onChange={(open) => setD({ ...d, open })} label="Taking answers" testId="forms-open" /></div>
      <div className="flex items-center justify-between gap-3"><span><span className="block font-bold">Tell me about each answer</span><span className="pk-sub text-sm">A notification on your phone and computer.</span></span><Toggle on={s.notify} onChange={(notify) => set({ notify })} label="Notify me" /></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="pk-label">Close after this day</span><input type="date" className="pk-input" value={s.closesOn} onChange={(e) => set({ closesOn: e.target.value })} /></label>
        <label><span className="pk-label">Stop after this many answers</span><input inputMode="numeric" className="pk-input" value={s.limit || ""} placeholder="No limit" onChange={(e) => set({ limit: Math.min(FORM_LIMITS.responses, Number(e.target.value.replace(/\D/g, "")) || 0) })} /></label>
      </div>
      {d.questions.some((q) => (q.kind === "choice" || q.kind === "dropdown") && q.label.trim()) && <label className="block"><span className="pk-label">Sort answers by</span><select className="pk-input" value={d.sortBy} onChange={(e) => setD({ ...d, sortBy: e.target.value })}><option value="">Newest first</option>{d.questions.filter((q) => (q.kind === "choice" || q.kind === "dropdown") && q.label.trim()).map((q) => <option key={q.id} value={q.id}>{q.label} (first choice first)</option>)}</select></label>}
    </div>
    <div className="flex flex-wrap gap-2"><button type="button" className="pk-btn pk-second" onClick={onDuplicate}><Copy className="h-4 w-4" />Make a copy</button><button type="button" className="pk-btn pk-danger" onClick={onDelete} data-testid="forms-delete"><Trash2 className="h-4 w-4" />Delete form</button></div>
  </div>;
}

function useSiteUrl() {
  return typeof window !== "undefined" && /^https?:/.test(window.location.origin) && !/localhost|127\.0\.0\.1/.test(window.location.origin) ? window.location.origin : "https://arisetodo.com";
}

function Share({ form, token, onSaved, say, dirty }: { form: HubForm; token: string | null; onSaved: (f: HubForm) => void; say: (m: string) => void; dirty: boolean }) {
  const link = `${useSiteUrl()}/f/${form.token}`;
  const embed = `<iframe src="${link}" style="width:100%;min-height:640px;border:0" title="${form.title.replace(/"/g, "")}"></iframe>`;
  return <div className="space-y-4">
    {dirty && <p className="pk-warn p-3 text-sm font-semibold">Save your changes first: the link shows the last saved version.</p>}
    {!form.open && <p className="pk-warn p-3 text-sm font-semibold">This form is closed. Turn on “Taking answers” under Design & settings.</p>}
    <div className="pk-card flex flex-wrap items-center gap-4 p-4">
      <QrCode text={link} />
      <div className="min-w-0 flex-1 space-y-3"><p className="font-black">Anyone with this link can fill it in, no account needed</p>
        <p className="pk-sub break-all text-sm" data-testid="forms-link">{link}</p>
        <div className="flex flex-wrap gap-2"><button type="button" className="pk-btn pk-primary" onClick={async () => say((await copyText(link)) ? "Link copied." : link)} data-testid="forms-copy"><Link2 className="h-4 w-4" />Copy link</button>
          {typeof navigator !== "undefined" && navigator.share && <button type="button" className="pk-btn pk-second" onClick={() => { void navigator.share({ title: form.title, url: link }).catch(() => {}); }}>Share…</button>}
          <a className="pk-btn pk-second" href={link} target="_blank" rel="noreferrer"><Eye className="h-4 w-4" />Open</a></div></div>
    </div>
    <div className="pk-card p-4"><p className="font-black">Put it on a website</p><textarea readOnly className="pk-input mt-2 font-mono text-xs" value={embed} onFocus={(e) => e.currentTarget.select()} /></div>
    <div className="pk-card flex flex-wrap items-center gap-3 p-4"><div className="min-w-0 flex-1"><p className="font-black">Need a new link?</p><p className="pk-sub text-sm">The old link stops working right away. Answers you already have stay.</p></div>
      <button type="button" className="pk-btn pk-second" onClick={async () => { if (!window.confirm("Make a new link? The old one stops working.")) return; try { const r = await kitApi<{ form: HubForm }>(token, `/api/hub-forms/${form.id}/link`, { method: "POST" }); onSaved(r.form); say("New link made."); } catch (e: any) { say(e.message); } }}><RefreshCw className="h-4 w-4" />New link</button></div>
  </div>;
}

function Results({ form, token, onSaved, say }: { form: HubForm; token: string | null; onSaved: (f: HubForm) => void; say: (m: string) => void }) {
  const [view, setView] = useState<"summary" | "answers">("summary");
  const [openId, setOpenId] = useState<string | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
  const days = responsesByDay(form, 14);
  const top = Math.max(1, ...days.map((x) => x.count));
  const list = sortResponses(form).filter((r) => !onlyNew || r.status === "new");
  const setStatus = async (rid: string, status: "new" | "done") => { try { const r = await kitApi<{ form: HubForm }>(token, `/api/hub-forms/${form.id}/responses/${rid}`, { method: "PATCH", body: JSON.stringify({ status }) }); onSaved(r.form); } catch (e: any) { say(e.message); } };
  const remove = async (rid: string) => { if (!window.confirm("Delete this answer?")) return; try { const r = await kitApi<{ form: HubForm }>(token, `/api/hub-forms/${form.id}/responses/${rid}`, { method: "DELETE" }); onSaved(r.form); say("Deleted."); } catch (e: any) { say(e.message); } };
  const csv = async () => { const r = await saveOrShare(new Blob([`\ufeff${responsesCsv(form)}`], { type: "text/csv" }), safeName(form.title, "csv")); if (r !== "cancelled") say("Saved. It opens in Arise Sheets, Excel or Google Sheets."); };
  if (!form.responses.length) return <Empty icon={<Inbox className="h-6 w-6" />} title="No answers yet" text="Share the link from the Share tab. Each answer shows here with charts, and you can download them all as a spreadsheet." />;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2"><Seg label="Results view" value={view} onChange={setView} options={[{ id: "summary", label: "Summary" }, { id: "answers", label: `Answers (${form.responses.length})` }]} /><span className="flex-1" />
      <button type="button" className="pk-btn pk-second" onClick={() => void csv()} data-testid="forms-csv"><Download className="h-4 w-4" />Spreadsheet</button></div>
    {view === "summary" ? <>
      <div className="pk-card p-4"><div className="flex items-baseline gap-3"><p className="text-3xl font-black">{form.responses.length}</p><p className="pk-sub text-sm">answers · last {ago(form.responses[form.responses.length - 1].at)}</p></div>
        <div className="mt-3 flex h-20 items-end gap-1">{days.map((x) => <span key={x.day} title={`${x.day}: ${x.count}`} className="flex-1 rounded-t" style={{ height: `${(x.count / top) * 100}%`, minHeight: 2, background: x.count ? "var(--pk-accent)" : "var(--pk-line)" }} />)}</div>
        <p className="pk-faint mt-1 text-xs">The last 2 weeks</p></div>
      {form.questions.filter((q) => q.kind !== "statement").map((q, i) => { const st = questionStats(form, q); return <div key={q.id} className="pk-card p-4" data-testid="forms-stat">
        <p className="font-black">{i + 1}. {q.label}</p><p className="pk-faint text-xs">{st.total} answered</p>
        {st.kind === "counts" && <ul className="mt-3 space-y-2">{st.counts.map((c) => <li key={c.label}><div className="flex justify-between gap-2 text-sm font-semibold"><span className="truncate">{c.label}</span><span>{c.count} · {st.total ? Math.round((c.count / st.total) * 100) : 0}%</span></div><div className="pk-bar mt-1"><span style={{ width: `${st.total ? (c.count / st.total) * 100 : 0}%` }} /></div></li>)}</ul>}
        {st.kind === "numbers" && <div className="mt-3"><div className="flex flex-wrap gap-4"><p><span className="text-2xl font-black">{st.average}</span><span className="pk-sub text-sm"> average{q.kind === "rating" ? " stars" : ""}</span></p>{st.nps !== undefined && <p><span className="text-2xl font-black">{st.nps > 0 ? "+" : ""}{st.nps}</span><span className="pk-sub text-sm"> Net Promoter Score</span></p>}{q.kind === "number" && <p className="pk-sub text-sm">from {st.min} to {st.max}</p>}</div>
          {st.counts.length > 0 && <div className="mt-3 flex h-16 items-end gap-1">{st.counts.map((c) => { const m = Math.max(1, ...st.counts.map((x) => x.count)); return <div key={c.label} className="flex flex-1 flex-col items-center gap-1"><span className="w-full rounded-t" style={{ height: `${(c.count / m) * 48}px`, minHeight: 2, background: "var(--pk-accent)" }} /><span className="pk-faint text-[10px]">{c.label}</span></div>; })}</div>}</div>}
        {st.kind === "text" && <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">{st.recent.map((t, k) => <li key={k} className="pk-raised whitespace-pre-wrap p-2.5 text-sm">{t}</li>)}</ul>}
      </div>; })}
    </> : <>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="pk-check" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />Only new ones</label>
      <ul className="space-y-2">{list.map((r) => { const first = form.questions.find((q) => r.answers[q.id]); const isOpen = openId === r.id; return <li key={r.id} className="pk-card" data-testid="forms-answer">
        <button type="button" className="pk-row" onClick={() => setOpenId(isOpen ? null : r.id)} aria-expanded={isOpen}>
          {r.status === "new" ? <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: "var(--pk-accent)" }} aria-label="New" /> : <Check className="pk-good h-4 w-4 shrink-0" aria-label="Done" />}
          <span className="min-w-0 flex-1"><span className="block truncate font-bold">{first ? answerText(r.answers[first.id]) : "Answer"}</span><span className="pk-faint block text-xs">{new Date(r.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span></span>
          <ChevronRight className={`pk-faint h-5 w-5 transition ${isOpen ? "rotate-90" : ""}`} /></button>
        {isOpen && <div className="space-y-3 px-4 pb-4">
          <dl className="space-y-2">{form.questions.filter((q) => r.answers[q.id]).map((q) => <div key={q.id}><dt className="pk-sub text-xs font-bold">{q.label}</dt><dd className="whitespace-pre-wrap text-sm">{q.kind === "rating" ? "★".repeat(Number(r.answers[q.id])) : answerText(r.answers[q.id])}</dd></div>)}</dl>
          <div className="flex flex-wrap gap-2"><button type="button" className="pk-btn pk-second min-h-9" onClick={() => void setStatus(r.id, r.status === "new" ? "done" : "new")}>{r.status === "new" ? <><Check className="h-4 w-4" />Mark done</> : "Mark as new"}</button>
            <button type="button" className="pk-btn pk-danger min-h-9" onClick={() => void remove(r.id)}><Trash2 className="h-4 w-4" />Delete</button></div>
        </div>}
      </li>; })}</ul>
    </>}
  </div>;
}

