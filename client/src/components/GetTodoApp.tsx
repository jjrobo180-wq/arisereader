// "Get the app" for Todo Super App: the same card as Arise Reader's (components/GetReaderApp.tsx), linking to the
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
    <section aria-label="Get the Todo Super App" data-testid="get-todo-app" data-light-island
      className={`relative overflow-hidden rounded-2xl border border-indigo-200 px-3 py-2 shadow-sm sm:py-2.5 ${className}`}
      style={{ background: "linear-gradient(135deg,#eef0ff 0%,#f7f3ff 60%,#fff 100%)" }}>
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full opacity-40 blur-2xl" style={{ background: "#a5b4fc" }} />
      {/* One row: icon, words, App Store button, then the X in its own spot so the button can never sit on top of it. */}
      <div className="relative flex items-center gap-2.5 sm:gap-3">
        {/* The icon the app has on the App Store (client/public/app-icons/todo-1024.png, the one the iOS build uses). */}
        <img src="/todo-app-icon.png" alt="" className="h-11 w-11 shrink-0 rounded-[11px]" style={{ boxShadow: "0 4px 12px #4338ca33" }} data-testid="get-todo-app-icon" />
        <div className="min-w-0 flex-1">
          <p className="hidden text-[10px] font-extrabold uppercase tracking-[.14em] sm:block" style={{ color: "#4f46e5" }}>New · Free on the App Store</p>
          <h2 className="truncate text-[15px] font-black leading-tight sm:text-[16px]" style={{ color: "#0f172a" }}><span className="sm:hidden">Todo Super App</span><span className="hidden sm:inline">Todo Super App is now an app</span></h2>
          <p className="truncate text-[11.5px] font-bold sm:hidden" style={{ color: "#4f46e5" }}>Free for iPhone</p>
          <p className="hidden truncate text-[12.5px] leading-snug sm:block" style={{ color: "#475569" }}>Your list, reminders and every plugin on your iPhone and iPad, with notifications and widgets.</p>
        </div>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Download Todo Super App on the App Store" data-testid="get-todo-app-link"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-2.5 transition active:scale-[.98] sm:h-10 sm:gap-2 sm:px-3"
          style={{ background: "#000", color: "#fff", border: "1px solid #ffffff55" }}>
          <AppleLogo className="h-4 w-4 sm:h-5 sm:w-5" />
          <span className="text-left leading-none"><span className="hidden text-[9px] font-semibold sm:block">Download on the</span><span className="block text-[15px] font-semibold tracking-tight"><span className="sm:hidden">Get</span><span className="hidden sm:inline">App Store</span></span></span>
        </a>
        <button type="button" onClick={hide} aria-label="Hide this" data-testid="get-todo-app-hide" className="-mr-1.5 grid h-9 w-8 shrink-0 place-items-center rounded-full hover:bg-black/5" style={{ color: "#475569" }}><X className="h-4 w-4" /></button>
      </div>
    </section>
  );
}
