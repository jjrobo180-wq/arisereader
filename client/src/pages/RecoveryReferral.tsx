// The page a teacher opens from Mr. J's Academic Recovery Advisory link, to recommend a student with missing work.
// No account needed: the private link is what identifies it. The rules are shared/recoveryReferrals.ts.
import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { CheckCircle2, Loader2 } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { FORM_INTRO, LAPTOP_CHOICES, REFERRAL_LIMITS, SEVERITIES } from "@shared/recoveryReferrals";

const field = "w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-indigo-700";
const choice = (on: boolean) => `flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-left ${on ? "border-indigo-800 bg-indigo-50" : "border-slate-300 bg-white"}`;

export default function RecoveryReferral() {
  const [, params] = useRoute("/recovery/:token");
  const token = params?.token || "";
  const [state, setState] = useState<"loading" | "ok" | "bad">("loading");
  const [teacher, setTeacher] = useState("");
  const [student, setStudent] = useState("");
  const [grade, setGrade] = useState("");
  const [work, setWork] = useState("");
  const [severity, setSeverity] = useState(0);
  const [laptop, setLaptop] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(0);

  useEffect(() => {
    document.title = "Academic Recovery Advisory referral";
    fetch(`${API_BASE}/api/recovery-form/${token}`).then((r) => setState(r.ok ? "ok" : "bad")).catch(() => setState("bad"));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const missing = [!teacher.trim() && "your name", !student.trim() && "the student's name", !work.trim() && "the class and missing work", !severity && "how much the student needs this (1, 2 or 3)"].filter(Boolean);
    if (missing.length) return setError(`Please fill in: ${missing.join(", ")}.`);
    setSaving(true);
    try {
      const r = await fetch(`${API_BASE}/api/recovery-form/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacher, student, grade, work, severity, laptop, notes }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.message || "That didn't save. Please try again.");
      setStudent(""); setGrade(""); setWork(""); setSeverity(0); setLaptop(""); setNotes("");
      setSent((n) => n + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: any) {
      setError(err?.message || "That didn't save. Please try again.");
    }
    setSaving(false);
  }

  if (state === "loading") return <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loader2 className="h-6 w-6 animate-spin text-slate-500" aria-label="Loading" /></div>;
  if (state === "bad") return (
    <div className="min-h-screen bg-slate-50 p-6"><div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-800">
      <h1 className="text-xl font-bold">This link isn't working</h1>
      <p className="mt-2 text-slate-600">Please ask Mr. J for a new referral link.</p>
    </div></div>
  );

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold text-indigo-900">Academic Recovery Advisory</h1>
        <p className="text-slate-600">Teacher referral form, with Mr. J</p>

        <div className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-slate-800">
          <p>{FORM_INTRO[0]}</p>
          <p className="mt-2 font-semibold">{FORM_INTRO[1]}</p>
        </div>

        {sent > 0 && (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <p><b>Referral received.</b> Thank you! You can send in another student below.</p>
          </div>
        )}

        <form onSubmit={submit} noValidate className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <label className="block"><span className="font-semibold">Your name</span>
            <input className={field} value={teacher} maxLength={REFERRAL_LIMITS.teacher} onChange={(e) => setTeacher(e.target.value)} autoComplete="name" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="font-semibold">Student's full name</span>
              <input className={field} value={student} maxLength={REFERRAL_LIMITS.student} onChange={(e) => setStudent(e.target.value)} /></label>
            <label className="block"><span className="font-semibold">Grade level <span className="font-normal text-slate-600">(optional)</span></span>
              <input className={field} value={grade} maxLength={REFERRAL_LIMITS.grade} onChange={(e) => setGrade(e.target.value)} /></label>
          </div>
          <label className="block"><span className="font-semibold">Your class and the missing work</span>
            <span className="block text-sm text-slate-600">Example: Period 3 Science, Lab 4 and Unit 2 quiz.</span>
            <textarea className={`${field} min-h-24`} value={work} maxLength={REFERRAL_LIMITS.work} onChange={(e) => setWork(e.target.value)} /></label>

          <fieldset>
            <legend className="font-semibold">How much does this student need Academic Recovery Advisory?</legend>
            <div className="mt-2 space-y-2">
              {SEVERITIES.map((s) => (
                <label key={s.level} className={choice(severity === s.level)}>
                  <input type="radio" name="severity" className="mt-1 h-5 w-5" checked={severity === s.level} onChange={() => setSeverity(s.level)} />
                  <span><b className="block">{s.level}: {s.label}</b>{s.detail}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-semibold">Does the student usually have a working laptop and charger?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {LAPTOP_CHOICES.map((c) => (
                <label key={c} className={choice(laptop === c)}>
                  <input type="radio" name="laptop" className="mt-1 h-5 w-5" checked={laptop === c} onChange={() => setLaptop(c)} /><span>{c}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block"><span className="font-semibold">Anything else I should know? <span className="font-normal text-slate-600">(optional)</span></span>
            <textarea className={`${field} min-h-20`} value={notes} maxLength={REFERRAL_LIMITS.notes} onChange={(e) => setNotes(e.target.value)} /></label>

          {error && <p role="alert" className="font-semibold text-rose-700">{error}</p>}
          <button type="submit" disabled={saving} className="min-h-12 rounded-xl bg-indigo-900 px-6 font-bold text-white disabled:opacity-60">
            {saving ? "Sending..." : "Submit referral"}
          </button>
        </form>
      </div>
    </div>
  );
}
