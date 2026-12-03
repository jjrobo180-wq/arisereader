// The page someone opens from a form link (/f/<token>, made in Arise Quizzes → Forms & surveys). No account needed:
// the private link is what identifies the form. The rules are shared/hubForms.ts.
import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { CheckCircle2, Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import type { FormAnswer, FormQuestion } from "@shared/hubForms";

const field = "w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-violet-700";
const choice = (on: boolean) => `flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-left ${on ? "border-violet-800 bg-violet-50" : "border-slate-300 bg-white"}`;

export default function FillForm() {
  const [, params] = useRoute("/f/:token");
  const token = params?.token || "";
  const [form, setForm] = useState<{ title: string; intro: string; questions: FormQuestion[]; open: boolean } | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "bad">("loading");
  const [answers, setAnswers] = useState<Record<string, FormAnswer>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(0);

  useEffect(() => {
    fetch(`${API_BASE}/api/form/${token}`).then(async (r) => {
      if (!r.ok) return setState("bad");
      const d = await r.json();
      setForm(d); setState("ok"); document.title = d.title || "Form";
    }).catch(() => setState("bad"));
  }, [token]);

  const set = (id: string, v: FormAnswer) => setAnswers((a) => ({ ...a, [id]: v }));
  const toggle = (id: string, label: string) => setAnswers((a) => {
    const now = Array.isArray(a[id]) ? (a[id] as string[]) : [];
    return { ...a, [id]: now.includes(label) ? now.filter((x) => x !== label) : [...now, label] };
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError("");
    const missing = form.questions.filter((q) => q.required && (Array.isArray(answers[q.id]) ? !(answers[q.id] as string[]).length : !String(answers[q.id] ?? "").trim()));
    if (missing.length) return setError(`Please answer: ${missing.map((q) => q.label).join("; ")}.`);
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}/api/form/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.message || "That didn't send. Please try again.");
      setAnswers({}); setSent((n) => n + 1); window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) { setError(err?.message || "That didn't send. Please try again."); }
    setSaving(false);
  }

  if (state === "loading") return <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loader2 className="h-6 w-6 animate-spin text-slate-500" aria-label="Loading" /></div>;
  if (state === "bad" || !form) return (
    <div className="min-h-screen bg-slate-50 p-6"><div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-800">
      <h1 className="text-xl font-bold">This link isn't working</h1>
      <p className="mt-2 text-slate-600">Please ask the person who sent it for a new link.</p>
    </div></div>
  );

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold text-violet-950">{form.title}</h1>
        {form.intro && <div className="mt-3 space-y-2 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-slate-800">{form.intro.split(/\n\n+/).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}</div>}
        {sent > 0 && <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /><p><b>Sent.</b> Thank you! You can fill it in again below.</p></div>}
        {!form.open ? <p className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 text-slate-700">This form isn't taking answers right now.</p> : (
          <form onSubmit={submit} noValidate className="mt-4 space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
            {form.questions.map((q) => {
              const head = <><span className="font-semibold">{q.label}{q.required ? <span className="text-rose-700"> *</span> : <span className="font-normal text-slate-600"> (optional)</span>}</span>
                {q.hint && <span className="block text-sm text-slate-600">{q.hint}</span>}</>;
              if (q.kind === "choice" || q.kind === "checks") return (
                <fieldset key={q.id}><legend>{head}</legend>
                  <div className="mt-2 space-y-2">{q.options.map((o) => {
                    const on = q.kind === "checks" ? Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(o.label) : answers[q.id] === o.label;
                    return <label key={o.label} className={choice(on)}>
                      <input type={q.kind === "checks" ? "checkbox" : "radio"} name={q.id} className="mt-1 h-5 w-5" checked={on} onChange={() => (q.kind === "checks" ? toggle(q.id, o.label) : set(q.id, o.label))} />
                      <span>{o.detail ? <><b className="block">{o.label}</b>{o.detail}</> : o.label}</span>
                    </label>;
                  })}</div>
                </fieldset>
              );
              return <label key={q.id} className="block">{head}
                {q.kind === "long" ? <textarea className={`${field} mt-1 min-h-24`} value={String(answers[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} />
                  : <input className={`${field} mt-1`} type={q.kind === "date" ? "date" : "text"} value={String(answers[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} />}
              </label>;
            })}
            {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
            <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-violet-900 px-6 font-bold text-white disabled:opacity-60">{saving ? "Sending..." : "Send"}</button>
          </form>
        )}
      </div>
    </div>
  );
}
