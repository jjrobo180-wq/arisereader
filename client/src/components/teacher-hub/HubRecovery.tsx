// Arise WorkHub: Academic Recovery Advisory referrals. Shows the private form link to hand to other teachers, and the
// referrals they send in, neediest first. The rules are shared/recoveryReferrals.ts, the server is server/recoveryReferrals.ts.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { webOrigin } from "@/lib/nativeApp";
import {
  REFERRAL_STATUSES, REFERRAL_STATUS_LABEL, SEVERITIES, countBySeverity, referralsCsv, sortReferrals,
  type Referral, type ReferralStatus, type Severity,
} from "@shared/recoveryReferrals";

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const r = await fetch(`${API_BASE}${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || "Something went wrong. Try again.");
  return data;
}

const SEV_LOOK: Record<Severity, string> = { 3: "bg-rose-100 text-rose-900 ring-rose-300", 2: "bg-amber-100 text-amber-900 ring-amber-300", 1: "bg-emerald-100 text-emerald-900 ring-emerald-300" };

export default function HubRecovery({ say }: { say: (text: string) => void }) {
  const { token } = useAuth();
  const [formToken, setFormToken] = useState("");
  const [list, setList] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(true);
  const [filter, setFilter] = useState<0 | Severity>(0);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await call(token, "GET", "/api/teacher-hub/recovery");
      setFormToken(data.token || ""); setList(data.referrals || []);
    } catch (e: any) { say(e?.message || "Could not load referrals."); }
    setLoading(false);
  }, [token, say]);
  useEffect(() => { void load(); }, [load]);

  const link = formToken ? `${webOrigin()}/recovery/${formToken}` : "";
  const counts = useMemo(() => countBySeverity(list), [list]);
  const shown = useMemo(() => sortReferrals(list).filter((r) => (showDone || r.status !== "done") && (!filter || r.severity === filter)), [list, filter, showDone]);
  const waiting = counts[1] + counts[2] + counts[3];

  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); say(done); } catch { say("Copy didn't work here. Select the text and copy it."); }
  };
  const setStatus = async (r: Referral, status: ReferralStatus) => {
    setList((l) => l.map((x) => (x.id === r.id ? { ...x, status } : x)));
    try { await call(token, "PATCH", `/api/teacher-hub/recovery/${r.id}`, { status }); } catch (e: any) { say(e?.message || "Could not save that."); void load(); }
  };
  const remove = async (r: Referral) => {
    if (!window.confirm(`Delete the referral for ${r.student}?`)) return;
    setList((l) => l.filter((x) => x.id !== r.id));
    try { await call(token, "DELETE", `/api/teacher-hub/recovery/${r.id}`); } catch (e: any) { say(e?.message || "Could not delete that."); void load(); }
  };
  const reset = async () => {
    if (!window.confirm("Make a new link? The old link will stop working, so teachers need the new one.")) return;
    try { const d = await call(token, "POST", "/api/teacher-hub/recovery/reset"); setFormToken(d.token || ""); say("New link ready."); } catch (e: any) { say(e?.message || "Could not make a new link."); }
  };

  const pill = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;

  return (
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white" aria-label="Academic Recovery Advisory referrals">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left">
        <span><b className="text-lg text-slate-900">Academic Recovery Advisory referrals</b>
          <span className="block text-sm text-slate-600">{loading ? "Loading..." : waiting ? `${waiting} waiting: ${counts[3]} at level 3, ${counts[2]} at level 2, ${counts[1]} at level 1` : "No referrals waiting"}</span></span>
        <ChevronDown className={`h-5 w-5 shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-slate-100 p-4">
          {loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-500" aria-label="Loading" /> : (
            <>
              <div className="rounded-xl bg-violet-50 p-3 text-sm text-slate-800">
                <p className="font-semibold">Send this link to teachers. No account needed.</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input readOnly value={link} aria-label="Referral form link" onFocus={(e) => e.currentTarget.select()} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm" />
                  <button type="button" className={pill(false)} onClick={() => copy(link, "Link copied.")}><Copy className="mr-1 h-4 w-4" />Copy link</button>
                  <button type="button" className={pill(false)} onClick={reset}><RefreshCw className="mr-1 h-4 w-4" />New link</button>
                </div>
                <p className="mt-2 text-slate-600">Goal: 5 to 10 students a day. Schedule level 3 first.</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([0, 3, 2, 1] as const).map((f) => <button key={f} type="button" aria-pressed={filter === f} className={pill(filter === f)} onClick={() => setFilter(f)}>{f ? `Level ${f}` : "All"}</button>)}
                <label className="ml-1 flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />Show done</label>
                <button type="button" className={`${pill(false)} ml-auto`} onClick={() => copy(referralsCsv(sortReferrals(list)), "Copied. Paste it into a spreadsheet.")}><Copy className="mr-1 h-4 w-4" />Copy for spreadsheet</button>
              </div>

              {!shown.length ? <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-slate-600">No referrals yet. When teachers use the link, they show up here.</p> : (
                <ul className="space-y-2">
                  {shown.map((r) => (
                    <li key={r.id} className={`rounded-xl border border-slate-200 p-3 ${r.status === "done" ? "opacity-60" : ""}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-sm font-extrabold ring-1 ${SEV_LOOK[r.severity]}`} title={SEVERITIES.find((s) => s.level === r.severity)?.detail}>Level {r.severity}</span>
                        <b className="text-slate-900">{r.student}</b>
                        {r.grade && <span className="text-sm text-slate-600">Grade {r.grade}</span>}
                        <span className="text-sm text-slate-600">from {r.teacher}</span>
                        <span className="ml-auto text-xs text-slate-500">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ""}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-slate-800">{r.work}</p>
                      {(r.laptop || r.notes) && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{r.laptop && <>Laptop: {r.laptop}. </>}{r.notes}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {REFERRAL_STATUSES.map((s) => <button key={s} type="button" aria-pressed={r.status === s} className={pill(r.status === s)} onClick={() => setStatus(r, s)}>{r.status === s && <Check className="mr-1 h-4 w-4" />}{REFERRAL_STATUS_LABEL[s]}</button>)}
                        <button type="button" aria-label={`Delete the referral for ${r.student}`} className="ml-auto inline-flex min-h-10 items-center rounded-full border border-slate-200 px-3 text-slate-600 hover:bg-rose-50 hover:text-rose-700" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
