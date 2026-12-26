// Two AI buttons under a parent message (the owner, Dec 5, 2026): "Summarize & humanize" rewrites the message shorter and
// warmer, and "Merge with …" puts another message for the same family (the weekly update, or the missing work &
// retakes update) into the same email, so one email carries both. The server keeps to the facts in the drafts
// (server/parentEmailAi.ts). The teacher can still edit the result, or undo back to the draft.
import { useState } from "react";
import { Loader2, Sparkles, Undo2 } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";

export type Draft = { label: string; subject: string; body: string };

export function AiPolish({ student, format = "email", current, other, onResult }: {
  student: string; format?: "email" | "text";
  /** The message as it is now. */ current: Draft;
  /** The other message for this family, to merge in (left out when there's none). */ other?: Draft | null;
  onResult: (subject: string, body: string) => void;
}) {
  const { token } = useAuth();
  const [busy, setBusy] = useState<"" | "polish" | "merge">("");
  const [error, setError] = useState("");
  const [before, setBefore] = useState<Draft | null>(null);
  const run = async (kind: "polish" | "merge") => {
    if (busy || !current.body.trim()) return;
    setBusy(kind); setError("");
    try {
      const drafts = kind === "merge" && other ? [current, other] : [current];
      const res = await fetch(`${API_BASE}/api/teacher-hub/parent-email/ai`, {
        method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ student, format, drafts }),
      });
      const out = await res.json().catch(() => null);
      if (!res.ok || !out?.body) throw new Error(out?.message || "The AI couldn't write the email. Try again.");
      setBefore(current);
      onResult(out.subject || current.subject, out.body);
    } catch (e: any) { setError(String(e?.message || "The AI couldn't write the email. Try again.")); }
    finally { setBusy(""); }
  };
  const btn = "inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition disabled:opacity-50";
  return <div className="space-y-1.5" data-testid="ai-polish">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => void run("polish")} disabled={!!busy} className={`${btn} bg-violet-50 text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100`} data-testid="ai-polish-humanize">
        {busy === "polish" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Summarize &amp; humanize</button>
      {other && <button type="button" onClick={() => void run("merge")} disabled={!!busy} className={`${btn} bg-violet-600 text-white hover:bg-violet-700`} data-testid="ai-polish-merge">
        {busy === "merge" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Merge with {other.label} into one email</button>}
      {before && !busy && <button type="button" onClick={() => { onResult(before.subject, before.body); setBefore(null); }} className={`${btn} text-slate-500 hover:bg-slate-100`} data-testid="ai-polish-undo"><Undo2 className="h-4 w-4" />Undo</button>}
    </div>
    {error && <p className="text-xs text-rose-700">{error}</p>}
  </div>;
}
