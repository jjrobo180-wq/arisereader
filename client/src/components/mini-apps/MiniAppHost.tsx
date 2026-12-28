// A mini app on screen (shared/webPlugins.ts): its page in a sealed frame (sandbox without same origin, so it can't
// reach the app, the phone's features or anyone's data), plus "Report a problem" (App Store guideline 4.7.1). The only
// things it can ask for are its own saved data, a short message and its title.
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Flag, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { cleanMiniMessage, type MiniApp } from "@shared/webPlugins";
import { miniGet, miniPage, miniSet } from "@/lib/miniApps";

export default function MiniAppHost({ app, token, onClose }: { app: MiniApp; token: string | null; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null | undefined>(undefined);
  const [title, setTitle] = useState(app.name);
  const [toast, setToast] = useState("");
  const [report, setReport] = useState<null | "open" | "sent">(null);
  const [why, setWhy] = useState("");

  useEffect(() => { let live = true; void miniPage(app).then((h) => { if (live) setHtml(h); }); return () => { live = false; }; }, [app]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return; // only this mini app's own frame
      const m = cleanMiniMessage(e.data);
      if (!m) return;
      let value: unknown = null;
      if (m.type === "get" && m.key) value = miniGet(app.id, m.key);
      else if (m.type === "set" && m.key) value = miniSet(app.id, m.key, m.value);
      else if (m.type === "toast" && m.text) { setToast(m.text); window.setTimeout(() => setToast((t) => (t === m.text ? "" : t)), 3200); value = true; }
      else if (m.type === "title" && m.text) { setTitle(m.text); value = true; }
      (e.source as Window).postMessage({ arise: 1, n: m.n, value }, "*");
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [app.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    document.addEventListener("keydown", esc, true);
    return () => document.removeEventListener("keydown", esc, true);
  }, [onClose]);

  const send = async () => {
    try {
      await fetch(`${API_BASE}/api/mini-apps/${encodeURIComponent(app.id)}/report`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ why }) });
    } catch { /* still thank them; it's tried again next time they report */ }
    setReport("sent");
  };

  return <div className="fixed inset-0 z-[95] flex flex-col bg-[var(--s-bg,#fbf9f7)]" role="dialog" aria-modal="true" aria-label={title} data-testid="mini-app-host">
    <div className="flex items-center gap-2 border-b border-[var(--s-line,#ece8e3)] px-2 pb-2" style={{ paddingTop: "max(var(--sat, env(safe-area-inset-top)), 8px)" }}>
      <button type="button" onClick={onClose} aria-label="Back" className="grid h-10 w-10 place-items-center rounded-full text-[var(--s-text,#1d1b1a)]"><ChevronLeft className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[16px] font-bold text-[var(--s-text,#1d1b1a)]">{title}</p>
        <p className="truncate text-[11.5px] text-[var(--s-sub,#6e6763)]">Mini app by Arise · Rated {app.age}</p>
      </div>
      <button type="button" onClick={() => setReport("open")} aria-label="Report a problem" className="grid h-10 w-10 place-items-center rounded-full text-[var(--s-sub,#6e6763)]" data-testid="mini-app-report"><Flag className="h-4 w-4" /></button>
    </div>
    <div className="relative min-h-0 flex-1">
      {html === undefined ? <p className="p-6 text-center text-[14px] text-[var(--s-sub,#6e6763)]">Opening…</p>
        : html === null ? <p className="p-6 text-center text-[14px] text-[var(--s-sub,#6e6763)]">{app.name} needs the internet the first time it opens. Connect once and it works offline after that.</p>
        : <iframe ref={frame} title={app.name} srcDoc={html} sandbox="allow-scripts allow-forms" className="h-full w-full border-0" data-testid="mini-app-frame" />}
      {toast && <div role="status" className="pointer-events-none absolute inset-x-4 bottom-6 mx-auto max-w-sm rounded-2xl bg-[#1d1b1a] px-4 py-3 text-center text-[14px] font-semibold text-white shadow-lg">{toast}</div>}
    </div>
    {report && <div className="absolute inset-0 z-10 flex items-end justify-center bg-black/30 sm:items-center" onClick={() => setReport(null)}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-[var(--s-surface,#fff)] p-5 sm:rounded-2xl">
        <div className="mb-2 flex items-center justify-between"><h2 className="text-[17px] font-bold text-[var(--s-text,#1d1b1a)]">{report === "sent" ? "Thanks for telling us" : `Report a problem with ${app.name}`}</h2>
          <button type="button" onClick={() => setReport(null)} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full"><X className="h-4 w-4" /></button></div>
        {report === "sent" ? <p className="text-[14px] text-[var(--s-sub,#6e6763)]">Arise will look at it soon.</p> : <>
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={3} placeholder="What's wrong?" aria-label="What's wrong" className="w-full rounded-xl border border-[var(--s-line,#ece8e3)] p-3 text-[14px]" />
          <button type="button" onClick={() => void send()} className="mt-3 h-11 w-full rounded-full bg-[#1d1b1a] text-[15px] font-bold text-white">Send report</button></>}
      </div>
    </div>}
  </div>;
}
