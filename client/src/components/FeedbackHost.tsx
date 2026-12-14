// "Feedback & issues" (shared/todoFeedback.ts): opened from the ⋯ menu and the You sheet in every hub.
import { useCallback, useEffect, useState } from "react";
import { Check, MessageSquareWarning, Send, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { isNativeApp } from "@/lib/nativeApp";
import { tapFeel } from "@/lib/haptics";
import { FEEDBACK_KINDS, FEEDBACK_MAX, feedbackText, feedbackThread, type FeedbackItem, type FeedbackKind } from "@shared/todoFeedback";
import { OPEN_FEEDBACK_EVENT } from "@/components/HubMoreMenu";

export default function FeedbackHost({ hub }: { hub: string }) {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [thread, setThread] = useState<FeedbackItem[] | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`${API_BASE}/api/messages`, { headers: { Authorization: `Bearer ${token}` } });
      if (r.ok) setThread(feedbackThread(await r.json()));
    } catch { /* the list is extra: sending still works */ }
  }, [token]);

  useEffect(() => {
    const show = () => { setOpen(true); setState("idle"); void load(); };
    window.addEventListener(OPEN_FEEDBACK_EVENT, show);
    return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, show);
  }, [load]);

  const send = async () => {
    const screen = (window.location.hash || "").replace(/^#\/?/, "").split("?")[0].slice(0, 60);
    const body = feedbackText(kind, text, { hub, screen, device: isNativeApp() ? "iPhone app" : "web" });
    if (!body || !token || state === "sending") return;
    setState("sending");
    try {
      const r = await fetch(`${API_BASE}/api/messages`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ messageText: body }) });
      if (!r.ok) throw new Error(String(r.status));
      setText(""); setState("sent"); void load();
    } catch { setState("error"); }
  };

  if (!open) return null;
  return <div onClickCapture={(e) => tapFeel(e.target)} className="fixed inset-0 z-[650] flex flex-col bg-[#f6f5fb] pt-[var(--sat,env(safe-area-inset-top,0px))] text-[#111018] [color-scheme:light]" role="dialog" aria-modal="true" aria-label="Feedback & issues" data-light-island data-testid="feedback">
    <div className="mx-auto flex w-full max-w-xl min-h-0 flex-1 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between px-3">
        <span className="w-11" />
        <span className="text-[17px] font-semibold">Feedback &amp; issues</span>
        <button type="button" data-haptic="light" onClick={() => setOpen(false)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full text-[#5d5a6b] active:bg-black/5"><X className="h-5 w-5" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#efecff] text-[#5b4fe0]"><MessageSquareWarning className="h-5 w-5" /></span>
            <p className="text-[14px] leading-snug text-[#5d5a6b]">Tell us what went wrong or what you'd like. It goes straight to the Arise team, and replies show up here.</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label="What is it?">
            {FEEDBACK_KINDS.map((k) => <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} data-testid={`feedback-kind-${k.id}`}
              className={`min-h-11 rounded-xl border px-3 text-[14px] font-medium ${kind === k.id ? "border-[#5b4fe0] bg-[#efecff] text-[#3f33c4]" : "border-[#e4e2ee] bg-white text-[#3a3846]"}`}>{k.label}</button>)}
          </div>
          <label className="mt-4 block text-[13px] font-semibold text-[#5d5a6b]" htmlFor="feedback-text">{kind === "bug" ? "What happened? What were you doing?" : "Tell us more"}</label>
          <textarea id="feedback-text" data-testid="feedback-text" value={text} maxLength={FEEDBACK_MAX} onChange={(e) => { setText(e.target.value); if (state !== "sending") setState("idle"); }} rows={5}
            placeholder={kind === "bug" ? "For example: I tapped Save on a task and it disappeared." : "Write it here"}
            className="mt-1.5 w-full resize-none rounded-xl border border-[#e4e2ee] bg-[#fbfaff] p-3 text-[16px] outline-none focus:border-[#5b4fe0]" />
          <p className="mt-1 text-[12px] text-[#8a8798]">Which hub and screen you're on is added for you.</p>
          <button type="button" onClick={send} disabled={!text.trim() || state === "sending"} data-testid="feedback-send"
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5b4fe0] text-[15px] font-semibold text-white disabled:opacity-40">
            <Send className="h-4 w-4" />{state === "sending" ? "Sending…" : "Send"}
          </button>
          {state === "sent" && <p role="status" className="mt-3 flex items-center gap-2 text-[14px] font-medium text-emerald-700"><Check className="h-4 w-4" />Sent. Thank you!</p>}
          {state === "error" && <p role="alert" className="mt-3 text-[14px] text-rose-600">It didn't send. Check your connection and try again.</p>}
        </div>
        {!!thread?.length && <div className="mt-5" data-testid="feedback-thread">
          <p className="px-1 text-[12px] font-bold uppercase tracking-wide text-[#8a8798]">Your reports and replies</p>
          <div className="mt-2 space-y-2">
            {thread.slice(-30).map((m) => <div key={m.id} className={`rounded-2xl p-3 text-[14px] ${m.mine ? "ml-8 bg-white shadow-sm" : "mr-8 bg-[#efecff]"}`}>
              <p className="text-[12px] font-semibold text-[#8a8798]">{m.mine ? `You · ${m.kind}` : "Arise team"} · {new Date(m.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[#26242f]">{m.text}</p>
            </div>)}
          </div>
        </div>}
      </div>
    </div>
  </div>;
}
