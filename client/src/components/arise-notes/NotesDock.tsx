// Arise Notes' bottom bar (November 2026): the same floating dark pill as Todo Super App's (family-hub/PhoneTabBar.tsx).
// Notes (the main page), Recordings, a round + in the middle (Record, Upload, Voice memo, a new note, Ask AI), Ask, and You (the menu).
// Every look uses it, so the app feels like one family with To Do. The + takes the look's own accent color.
import { useEffect, useRef, useState } from "react";
import { AudioLines, Mic, Pencil, Plus, Upload } from "lucide-react";

/** The iPhone Messages bubble: a solid oval with its tail at the bottom left. The Ask button is a text conversation, not "AI". */
export function MessagesIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden focusable="false">
    <path d="M12 2.6c-5.52 0-10 3.76-10 8.4 0 2.62 1.43 4.96 3.68 6.5-.12 1.12-.62 2.22-1.46 3.08-.24.25-.06.66.28.64 1.7-.1 3.2-.8 4.26-1.66.98.26 2 .4 3.24.4 5.52 0 10-3.76 10-8.4S17.52 2.6 12 2.6z" />
  </svg>;
}

export type DockGo = { home: () => void; notes: () => void; record: () => void; upload: () => void; memo: () => void; newNote: () => void; ask: () => void; menu: () => void };

export function NotesDock({ on, initial, go }: { on: "ai" | "pages" | "ask" | "menu"; initial: string; go: DockGo }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const tab = (active: boolean) => `relative flex min-h-12 min-w-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold tracking-wide transition active:scale-90 ${active ? "text-white" : "text-white/55"}`;
  const pick = (f: () => void) => () => { setOpen(false); f(); };
  const items: [string, string, JSX.Element, () => void][] = [
    ["record", "Record", <Mic key="r" className="h-[18px] w-[18px]" />, go.record],
    ["upload", "Upload a recording", <Upload key="u" className="h-[18px] w-[18px]" />, go.upload],
    ["memo", "Voice memo", <AudioLines key="m" className="h-[18px] w-[18px]" />, go.memo],
    ["note", "New note", <Pencil key="n" className="h-[18px] w-[18px]" />, go.newNote],
    ["ask", "Ask about your notes", <MessagesIcon key="a" className="h-[18px] w-[18px]" />, go.ask],
  ];
  return <div ref={ref} className="an-noprint">
    {open && <div role="menu" aria-label="Add" data-testid="notes-dock-menu" className="fixed inset-x-3 z-[46] mx-auto max-w-[17rem] overflow-hidden rounded-2xl bg-[#1c1c1e] p-1.5 text-white shadow-[0_18px_40px_#00000066] ring-1 ring-white/10" style={{ bottom: "calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.4rem)" }}>
      {items.map(([id, label, icon, f]) => <button key={id} type="button" role="menuitem" onClick={pick(f)} data-testid={`notes-dock-${id}`} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-semibold hover:bg-white/10">
        <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10">{icon}</span>{label}</button>)}
    </div>}
    <nav aria-label="Arise Notes" data-testid="notes-tabs"
      className="fixed inset-x-3 z-[45] mx-auto flex max-w-md items-center gap-1 rounded-full bg-[#1c1c1e] px-2 py-1.5 shadow-[0_12px_32px_#00000055] ring-1 ring-white/10"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      <button type="button" onClick={pick(go.notes)} aria-current={on === "pages" ? "page" : undefined} className={tab(on === "pages")} data-testid="notes-tab-pages"><Pencil className="h-[21px] w-[21px]" />Notes</button>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Add" aria-haspopup="menu" aria-expanded={open} data-testid="notes-tab-record"
        className="mx-1 inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-md transition active:scale-90" style={{ background: "var(--an-violet, #7968e5)", color: "var(--an-on-accent, #fff)" }}>
        <Plus className={`h-6 w-6 transition-transform ${open ? "rotate-45" : ""}`} />
      </button>
      <button type="button" onClick={pick(go.ask)} aria-current={on === "ask" ? "page" : undefined} className={tab(on === "ask")} data-testid="notes-tab-ask"><MessagesIcon className="h-[21px] w-[21px]" />Ask</button>
      <button type="button" onClick={pick(go.menu)} aria-current={on === "menu" ? "page" : undefined} className={tab(on === "menu")} data-testid="notes-tab-menu">
        <span className="inline-flex h-[21px] w-[21px] items-center justify-center rounded-full bg-white text-[11px] font-black text-[#1c1c1e]">{initial}</span>You
      </button>
    </nav>
  </div>;
}
