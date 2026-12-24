// How a form looks to the people filling it in: Arise Forms' preview and the public page (pages/FillForm.tsx, /f/<token>).
// One question at a time (like Typeform: Enter to go on, letters to pick) or all on one page, in the form's own look,
// with its logic (shared/hubForms.ts formPath) deciding which questions come next.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, CheckCircle2, ChevronDown, Loader2, Star } from "lucide-react";
import { FORM_THEMES, cleanOneAnswer, cleanSettings, formPath, type FormAnswer, type FormQuestion, type FormSettings } from "@shared/hubForms";

export type RunnerForm = { title: string; intro: string; questions: FormQuestion[]; settings?: FormSettings; closed?: string };
const LETTERS = "ABCDEFGHIJKL";
const isEmpty = (a: FormAnswer | undefined) => (Array.isArray(a) ? !a.length : !String(a ?? "").trim());

export default function FormRunner({ form, onSubmit, preview }: { form: RunnerForm; onSubmit: (answers: Record<string, FormAnswer>) => Promise<void>; preview?: boolean }) {
  const s = cleanSettings(form.settings);
  const th = FORM_THEMES[s.theme];
  const [answers, setAnswers] = useState<Record<string, FormAnswer>>({});
  const [step, setStep] = useState(-1); // -1: the welcome (title and intro), one-at-a-time only
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const path = useMemo(() => formPath(form.questions, answers), [form.questions, answers]);
  const answerable = path.filter((q) => q.kind !== "statement");
  const done = answerable.filter((q) => !isEmpty(answers[q.id])).length;
  const set = (id: string, v: FormAnswer) => { setErr(""); setAnswers((a) => ({ ...a, [id]: v })); };

  const problem = (q: FormQuestion) => {
    const v = answers[q.id];
    if (q.kind === "statement") return "";
    if (isEmpty(v)) return q.required ? "Please answer this one." : "";
    const c = cleanOneAnswer(q, v);
    if (isEmpty(c)) return q.kind === "email" ? "That email doesn't look right." : q.kind === "phone" ? "That phone number looks too short." : q.kind === "number" ? "Please type a number." : "Please check this answer.";
    return "";
  };
  const send = async () => {
    const bad = path.find((q) => problem(q));
    if (bad) { setErr(`${problem(bad)} (${bad.label})`); if (s.mode === "one") setStep(path.indexOf(bad)); return; }
    setBusy(true); setErr("");
    try {
      const clean: Record<string, FormAnswer> = {};
      for (const q of path) if (!isEmpty(answers[q.id])) clean[q.id] = answers[q.id];
      await onSubmit(clean); setSent(true);
    } catch (e: any) { setErr(e?.message || "That didn't send. Please try again."); }
    finally { setBusy(false); }
  };

  const style = { background: th.bg, color: th.text, fontFamily: th.font, ["--f-accent" as any]: th.accent, ["--f-on" as any]: th.onAccent, ["--f-sub" as any]: th.sub, ["--f-card" as any]: th.card } as React.CSSProperties;
  if (sent) return <div className="grid min-h-[60vh] place-items-center p-6 text-center" style={style} data-testid="form-sent">
    <div><CheckCircle2 className="mx-auto h-14 w-14" style={{ color: th.accent }} /><h1 className="mt-4 text-3xl font-black">{s.thanksTitle}</h1>{s.thanksText && <p className="mx-auto mt-2 max-w-md whitespace-pre-wrap text-lg" style={{ color: th.sub }}>{s.thanksText}</p>}
      {!preview && <button type="button" className="mt-6 text-sm font-bold underline" style={{ color: th.sub }} onClick={() => { setAnswers({}); setSent(false); setStep(-1); }}>Send another</button>}</div>
  </div>;
  if (form.closed) return <div className="grid min-h-[60vh] place-items-center p-6 text-center" style={style}><div><h1 className="text-2xl font-black">{form.title}</h1><p className="mt-2" style={{ color: th.sub }}>{form.closed}</p></div></div>;

  if (s.mode === "all") return <div className="min-h-[60vh] px-4 py-8" style={style}>
    <form className="mx-auto max-w-2xl space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <div><h1 className="text-3xl font-black">{form.title}</h1>{form.intro && <div className="mt-2 space-y-2 text-lg" style={{ color: th.sub }}>{form.intro.split(/\n\n+/).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}</div>}</div>
      {path.map((q, i) => <div key={q.id} className="rounded-2xl p-5 shadow-sm" style={{ background: th.card, border: `1px solid color-mix(in srgb, ${th.text} 12%, transparent)` }}>
        <QuestionHead q={q} n={q.kind === "statement" ? 0 : answerable.indexOf(q) + 1} />
        <Answer q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} onEnter={() => {}} autoFocus={false} index={i} />
      </div>)}
      {err && <p role="alert" className="font-semibold" style={{ color: "#dc2626" }}>{err}</p>}
      <button type="submit" disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-lg font-bold disabled:opacity-60" style={{ background: th.accent, color: th.onAccent }} data-testid="form-send">{busy && <Loader2 className="h-5 w-5 animate-spin" />}{s.button}</button>
    </form>
  </div>;

  // One question at a time.
  const q = step >= 0 ? path[Math.min(step, path.length - 1)] : null;
  const last = step >= path.length - 1;
  const go = () => {
    if (!q) { setStep(0); return; }
    const p = problem(q); if (p) { setErr(p); return; }
    setErr("");
    if (last) void send(); else setStep(step + 1);
  };
  return <div className="relative flex min-h-[70vh] flex-col px-5 py-8" style={style} data-testid="form-one">
    <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: `color-mix(in srgb, ${th.text} 10%, transparent)` }}><div className="h-full transition-all" style={{ width: `${answerable.length ? (done / answerable.length) * 100 : 0}%`, background: th.accent }} /></div>
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
      {!q ? <div><h1 className="text-3xl font-black sm:text-4xl">{form.title}</h1>{form.intro && <div className="mt-3 space-y-2 text-lg" style={{ color: th.sub }}>{form.intro.split(/\n\n+/).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}</div>}
        <button type="button" autoFocus className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-lg font-bold" style={{ background: th.accent, color: th.onAccent }} onClick={go} data-testid="form-start">Start <span className="text-sm opacity-70">press Enter ↵</span></button></div>
        : <div key={q.id} className="animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
          <QuestionHead q={q} n={q.kind === "statement" ? 0 : answerable.indexOf(q) + 1} big />
          <Answer q={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} onEnter={go} autoFocus index={step} onPicked={() => { if (q.kind === "choice" || q.kind === "dropdown" || q.kind === "yesno" || q.kind === "rating" || q.kind === "scale") window.setTimeout(() => { if (!last) setStep((x) => x + 1); }, 320); }} />
          {err && <p role="alert" className="mt-3 font-semibold" style={{ color: "#dc2626" }}>{err}</p>}
          <div className="mt-6 flex items-center gap-3"><button type="button" disabled={busy} className="inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-lg font-bold disabled:opacity-60" style={{ background: th.accent, color: th.onAccent }} onClick={go} data-testid="form-next">{busy && <Loader2 className="h-5 w-5 animate-spin" />}{last ? s.button : q.kind === "statement" ? "Continue" : "OK"}{!last && <Check className="h-5 w-5" />}</button>
            <span className="hidden text-sm sm:inline" style={{ color: th.sub }}>press <b>Enter ↵</b></span></div>
        </div>}
    </div>
    {q && <div className="fixed bottom-4 right-4 flex overflow-hidden rounded-xl shadow-lg" style={{ background: th.accent, color: th.onAccent }}>
      <button type="button" aria-label="Back" className="grid h-10 w-10 place-items-center disabled:opacity-40" disabled={step <= 0} onClick={() => { setErr(""); setStep(step - 1); }}><ArrowUp className="h-5 w-5" /></button>
      <button type="button" aria-label="Next" className="grid h-10 w-10 place-items-center border-l disabled:opacity-40" style={{ borderColor: "rgb(255 255 255 / .25)" }} disabled={last} onClick={go}><ArrowDown className="h-5 w-5" /></button>
    </div>}
  </div>;
}

function QuestionHead({ q, n, big }: { q: FormQuestion; n: number; big?: boolean }) {
  return <div className="mb-3">
    <p className={`${big ? "text-2xl sm:text-3xl" : "text-lg"} font-bold leading-snug`}>{n > 0 && <span className="mr-2 text-base font-black" style={{ color: "var(--f-accent)" }}>{n}→</span>}{q.label}{q.required && <span style={{ color: "var(--f-accent)" }}> *</span>}</p>
    {q.hint && <p className={`${big ? "text-lg" : "text-sm"} mt-1`} style={{ color: "var(--f-sub)" }}>{q.hint}</p>}
  </div>;
}

function Answer({ q, value, onChange, onEnter, autoFocus, onPicked, index }: { q: FormQuestion; value: FormAnswer | undefined; onChange: (v: FormAnswer) => void; onEnter: () => void; autoFocus: boolean; onPicked?: () => void; index: number }) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const field = "w-full border-b-2 bg-transparent py-2 text-xl outline-none placeholder:opacity-50 focus:border-[var(--f-accent)]";
  const fieldStyle = { borderColor: "color-mix(in srgb, var(--f-accent) 45%, transparent)", color: "inherit" };
  const pick = (v: string) => { onChange(v); onPicked?.(); };
  // Letters pick a choice (one at a time only, and not while typing).
  useEffect(() => {
    if (!autoFocus || !(q.kind === "choice" || q.kind === "checks" || q.kind === "yesno")) return;
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA" || e.metaKey || e.ctrlKey) return;
      if (e.key === "Enter") { e.preventDefault(); onEnter(); return; }
      const opts = q.kind === "yesno" ? ["Yes", "No"] : q.options.map((o) => o.label);
      const i = q.kind === "yesno" ? ({ y: 0, n: 1 } as Record<string, number>)[e.key.toLowerCase()] ?? -1 : LETTERS.indexOf(e.key.toUpperCase());
      if (i < 0 || i >= opts.length) return;
      if (q.kind === "checks") { const now = Array.isArray(value) ? value : []; onChange(now.includes(opts[i]) ? now.filter((x) => x !== opts[i]) : [...now, opts[i]]); }
      else pick(opts[i]);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => { if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [autoFocus, q.id]);
  useEffect(() => {
    if (!autoFocus || !(q.kind === "rating" || q.kind === "scale" || q.kind === "statement" || q.kind === "dropdown")) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.target as HTMLElement)?.tagName !== "SELECT") { e.preventDefault(); onEnter(); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  const enter = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); onEnter(); } };

  if (q.kind === "statement") return null;
  if (q.kind === "choice" || q.kind === "checks" || q.kind === "yesno") {
    const opts = q.kind === "yesno" ? [{ label: "Yes", detail: "" }, { label: "No", detail: "" }] : q.options;
    return <div className="grid max-w-xl gap-2" role={q.kind === "checks" ? "group" : "radiogroup"} aria-label={q.label}>
      {q.kind === "checks" && <p className="text-sm" style={{ color: "var(--f-sub)" }}>Pick as many as you like</p>}
      {opts.map((o, i) => {
        const on = q.kind === "checks" ? Array.isArray(value) && value.includes(o.label) : value === o.label;
        return <button key={o.label} type="button" role={q.kind === "checks" ? "checkbox" : "radio"} aria-checked={on} data-testid={`form-opt-${index}-${i}`}
          className="flex min-h-12 items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-lg transition" style={{ borderColor: on ? "var(--f-accent)" : "color-mix(in srgb, var(--f-accent) 30%, transparent)", background: on ? "color-mix(in srgb, var(--f-accent) 14%, transparent)" : "transparent" }}
          onClick={() => { if (q.kind === "checks") { const now = Array.isArray(value) ? value : []; onChange(now.includes(o.label) ? now.filter((x) => x !== o.label) : [...now, o.label]); } else pick(o.label); }}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border text-xs font-black" style={{ borderColor: "var(--f-accent)", background: on ? "var(--f-accent)" : "transparent", color: on ? "var(--f-on)" : "var(--f-accent)" }}>{on ? <Check className="h-4 w-4" /> : q.kind === "yesno" ? o.label[0] : LETTERS[i]}</span>
          <span className="min-w-0 flex-1">{o.label}{o.detail && <span className="block text-sm" style={{ color: "var(--f-sub)" }}>{o.detail}</span>}</span>
        </button>;
      })}
    </div>;
  }
  if (q.kind === "dropdown") return <div className="relative max-w-xl"><select className={`${field} appearance-none pr-8`} style={fieldStyle} value={String(value ?? "")} onChange={(e) => pick(e.target.value)} aria-label={q.label} data-testid={`form-input-${index}`}>
    <option value="">Pick one…</option>{q.options.map((o) => <option key={o.label} value={o.label}>{o.label}</option>)}</select><ChevronDown className="pointer-events-none absolute right-1 top-1/2 h-5 w-5 -translate-y-1/2" /></div>;
  if (q.kind === "rating") return <div className="flex gap-2" role="radiogroup" aria-label={q.label}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={value === String(n)} aria-label={`${n} star${n === 1 ? "" : "s"}`} onClick={() => pick(String(n))} className="p-1" data-testid={`form-star-${index}-${n}`}>
    <Star className="h-10 w-10" style={{ color: "var(--f-accent)" }} fill={Number(value) >= n ? "currentColor" : "none"} /></button>)}</div>;
  if (q.kind === "scale") return <div className="max-w-2xl"><div className="grid grid-cols-11 gap-1" role="radiogroup" aria-label={q.label}>{Array.from({ length: 11 }, (_, n) => { const on = value === String(n); return <button key={n} type="button" role="radio" aria-checked={on} onClick={() => pick(String(n))} className="h-12 rounded-lg border-2 text-lg font-bold" style={{ borderColor: on ? "var(--f-accent)" : "color-mix(in srgb, var(--f-accent) 30%, transparent)", background: on ? "var(--f-accent)" : "transparent", color: on ? "var(--f-on)" : "inherit" }} data-testid={`form-scale-${index}-${n}`}>{n}</button>; })}</div>
    {(q.low || q.high) && <div className="mt-2 flex justify-between text-sm" style={{ color: "var(--f-sub)" }}><span>{q.low}</span><span>{q.high}</span></div>}</div>;
  if (q.kind === "long") return <textarea ref={ref} className={`${field} min-h-[6rem] resize-y`} style={fieldStyle} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} placeholder="Type your answer here…" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onEnter(); } }} data-testid={`form-input-${index}`} />;
  return <input ref={ref} className={field} style={fieldStyle} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} onKeyDown={enter} data-testid={`form-input-${index}`}
    type={q.kind === "date" ? "date" : q.kind === "email" ? "email" : q.kind === "phone" ? "tel" : "text"} inputMode={q.kind === "number" ? "decimal" : undefined} autoComplete={q.kind === "email" ? "email" : q.kind === "phone" ? "tel" : "off"}
    placeholder={q.kind === "email" ? "name@example.com" : q.kind === "phone" ? "(555) 555-5555" : q.kind === "number" ? "0" : q.kind === "date" ? undefined : "Type your answer here…"} />;
}
