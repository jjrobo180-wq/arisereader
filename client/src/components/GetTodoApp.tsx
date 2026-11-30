// "Get the app" for Arise To Do: the same card as Arise Reader's (components/GetReaderApp.tsx), linking to the
// To Do app on the App Store. Shown on the website's home in LifeHub, FamilyHub and WorkHub; never inside the app
// itself, and not until client/public/app-links.json has "todo". It can be put away for good with its X.
import { useState } from "react";
import { X } from "lucide-react";
import { useAppUrl } from "@/lib/appLinks";
import { AppleLogo } from "@/components/GetReaderApp";

const HIDE = "arise-get-todo-app-hidden";

export default function GetTodoApp({ className = "" }: { className?: string }) {
  const url = useAppUrl("todo");
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE) === "1"; } catch { return false; } });
  if (!url || hidden) return null;
  const hide = () => { setHidden(true); try { localStorage.setItem(HIDE, "1"); } catch { /* this visit only */ } };
  return (
    <section aria-label="Get the Arise To Do app" data-testid="get-todo-app" data-light-island
      className={`relative overflow-hidden rounded-2xl border border-indigo-200 p-4 shadow-sm ${className}`}
      style={{ background: "linear-gradient(135deg,#eef0ff 0%,#f7f3ff 60%,#fff 100%)" }}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full opacity-40 blur-2xl" style={{ background: "#a5b4fc" }} />
      <button type="button" onClick={hide} aria-label="Hide this" className="absolute right-1.5 top-1.5 grid h-10 w-10 place-items-center rounded-full" style={{ color: "#64748b" }}><X className="h-4 w-4" /></button>
      <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3">
        <img src="/todo-icon-192.png" alt="" className="h-14 w-14 shrink-0 rounded-[14px]" style={{ boxShadow: "0 6px 16px #4338ca33" }} />
        <div className="min-w-0 flex-[1_1_200px] pr-8">
          <p className="text-[11px] font-extrabold uppercase tracking-[.14em]" style={{ color: "#4f46e5" }}>New · Free on the App Store</p>
          <h2 className="mt-0.5 text-[19px] font-black leading-tight" style={{ color: "#0f172a" }}>Arise To Do is now an app</h2>
          <p className="mt-1 text-[13px] leading-snug" style={{ color: "#475569" }}>Your list, reminders and every plugin on your iPhone and iPad, with notifications and widgets.</p>
        </div>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Download Arise To Do on the App Store" data-testid="get-todo-app-link"
          className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl px-5 transition active:scale-[.98] sm:w-auto"
          style={{ background: "#000", color: "#fff", border: "1px solid #ffffff55" }}>
          <AppleLogo className="h-7 w-7" />
          <span className="text-left leading-none"><span className="block text-[10px] font-semibold">Download on the</span><span className="block text-[19px] font-semibold tracking-tight">App Store</span></span>
        </a>
      </div>
    </section>
  );
}
