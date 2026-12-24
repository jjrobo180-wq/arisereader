// The page someone opens from a form link (/f/<token>, made in Arise Forms or Arise Quizzes → Forms & surveys). No
// account needed: the private link is what identifies the form. The rules are shared/hubForms.ts; how it looks is
// components/forms/FormRunner.tsx (one question at a time or all on one page, in the form's own look).
import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import FormRunner, { type RunnerForm } from "@/components/forms/FormRunner";
import { FORM_THEMES, cleanSettings, type FormAnswer } from "@shared/hubForms";

export default function FillForm() {
  const [, params] = useRoute("/f/:token");
  const token = params?.token || "";
  const [form, setForm] = useState<RunnerForm | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "bad">("loading");

  useEffect(() => {
    fetch(`${API_BASE}/api/form/${token}`).then(async (r) => {
      if (!r.ok) return setState("bad");
      const d = await r.json();
      setForm({ title: d.title, intro: d.intro, questions: d.questions, settings: d.settings, closed: d.closed || (d.open === false ? "This form isn't taking answers right now." : "") });
      setState("ok"); document.title = d.title || "Form";
    }).catch(() => setState("bad"));
  }, [token]);

  const submit = async (answers: Record<string, FormAnswer>) => {
    const r = await fetch(`${API_BASE}/api/form/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.message || "That didn't send. Please try again.");
  };

  if (state === "loading") return <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loader2 className="h-6 w-6 animate-spin text-slate-500" aria-label="Loading" /></div>;
  if (state === "bad" || !form) return (
    <div className="min-h-screen bg-slate-50 p-6"><div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-800">
      <h1 className="text-xl font-bold">This link isn't working</h1>
      <p className="mt-2 text-slate-600">Please ask the person who sent it for a new link.</p>
    </div></div>
  );
  const th = FORM_THEMES[cleanSettings(form.settings).theme];
  return <div className="min-h-screen" style={{ background: th.bg, color: th.sub }} data-testid="fill-form"><FormRunner form={form} onSubmit={submit} /><p className="pb-4 text-center text-xs opacity-70">Made with Arise Forms · Todo Super App</p></div>;
}
