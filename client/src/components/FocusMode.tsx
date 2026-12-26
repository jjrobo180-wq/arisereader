// The full screen buttons for the hubs (lib/focusMode.ts): one in the top bar to go full screen, and, while
// full screen, a slim header with a back button to come back. The hub renders <FocusExit /> once.
import { useEffect, useState } from "react";
import { ChevronLeft, Maximize2 } from "lucide-react";
import { setFocusMode, useFocusMode } from "@/lib/focusMode";

export function FocusButton({ className = "" }: { className?: string }) {
  return <button type="button" onClick={() => setFocusMode(true)} aria-label="Full screen" title="Full screen: just the plugin"
    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 ${className}`} data-testid="focus-on">
    <Maximize2 className="h-[18px] w-[18px]" />
  </button>;
}

/** The open section's name: the hub menu marks it (aria-current), even while the menu is hidden. */
function openSectionName(): string {
  // The side menu first (the top bar's hub switch marks the hub, not the section).
  const el = document.querySelector<HTMLElement>('aside[data-duo-chrome] [aria-current="page"]:not(nav[aria-label="Switch app"] *)')
    || [...document.querySelectorAll<HTMLElement>('[data-duo-chrome] [aria-current="page"]')].find((e) => !e.closest("header"));
  if (!el) return "";
  const label = el.getAttribute("title") || el.querySelector<HTMLElement>(".truncate")?.textContent || el.textContent || "";
  return label.replace(/\s+/g, " ").trim().slice(0, 60);
}

/** While full screen: a header like WorkHub Essentials' (Dec 2, 2026): a round back button, then "Arise" over
 *  the open section's name. Back (or Esc) brings the hub's top bar and menu back. */
export function FocusExit({ hub = "" }: { hub?: string }) {
  const on = useFocusMode();
  const [name, setName] = useState("");
  // Leaving the hub (another hub, signing out) leaves full screen too.
  useEffect(() => () => setFocusMode(false), []);
  useEffect(() => {
    if (!on) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"], [aria-modal="true"]')) setFocusMode(false); };
    document.addEventListener("keydown", esc);
    // The name follows the section, if another one is opened while full screen.
    const read = () => setName(openSectionName());
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
    return () => { document.removeEventListener("keydown", esc); watch.disconnect(); };
  }, [on]);
  if (!on) return null;
  return <header className="fixed inset-x-0 top-0 z-[640] bg-slate-50/90 pt-[var(--sat,env(safe-area-inset-top))] backdrop-blur" data-testid="focus-header">
    <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-2.5 sm:px-6 sm:py-3">
      <button type="button" onClick={() => setFocusMode(false)} aria-label="Exit full screen" title="Exit full screen" data-testid="focus-off"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100 hover:text-slate-950">
        <ChevronLeft className="h-5 w-5" strokeWidth={2.4} />
      </button>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[.16em] text-slate-500">Arise</p>
        <h1 className="truncate text-xl font-extrabold leading-tight tracking-tight text-slate-900">{name || hub || "Full screen"}</h1>
      </div>
    </div>
  </header>;
}
