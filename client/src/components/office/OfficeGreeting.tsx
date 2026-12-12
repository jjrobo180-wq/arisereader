// The home of Docs, Slides, Sheets and Design (the owner picked prototype 2, "Greeting and actions", Dec 6, 2026):
// the app's name small, a "Good evening, J" greeting, search beside it, and four big ways to start: blank (in the
// app's color), from a template, write it with Arise Intelligence, or open a file. Shared by OfficeApp and DesignHome.
import type { ReactNode } from "react";
import { LayoutGrid, Plus, Search, Sparkles, Upload } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { greetingFor } from "@shared/office/greeting";
import { aiOffNow } from "@/lib/aiOff";
const OPEN_AI = "arise-ai-open"; // LifeAssistant.tsx listens for it (kept as text so Office does not load the assistant)


/** Arise Intelligence, opened with "Make a … about " typed in, ready to finish. */
export function askAiToMake(noun: string) {
  window.dispatchEvent(new CustomEvent(OPEN_AI, { detail: { text: `Make a ${noun} about ` } }));
}

export function OfficeGreeting({ title, icon, color, noun, q, setQ, busy, onBlank, onTemplates, templatesOn, onImport, importHint }: {
  title: string; icon: ReactNode; color: string; noun: string; q: string; setQ: (v: string) => void; busy: boolean;
  onBlank: () => void; onTemplates: () => void; templatesOn: boolean; onImport: () => void; importHint: string;
}) {
  const { user } = useAuth();
  const hello = greetingFor(new Date().getHours(), user?.displayName || "");
  const tiles: { id: string; label: string; sub: string; icon: ReactNode; go: () => void; main?: boolean; on?: boolean }[] = [
    { id: "blank", label: `Blank ${noun}`, sub: "Start from nothing", icon: <Plus size={20} />, go: onBlank, main: true },
    { id: "templates", label: "From a template", sub: "Ready to fill in", icon: <LayoutGrid size={20} />, go: onTemplates, on: templatesOn },
    // AI off (lib/aiOff.ts): no "Write it with AI".
    ...(aiOffNow() ? [] : [{ id: "ai", label: "Write it with AI", sub: "Describe it, get a first draft", icon: <Sparkles size={20} />, go: () => askAiToMake(noun) }]),
    { id: "import", label: "Open a file", sub: importHint, icon: <Upload size={20} />, go: onImport },
  ];
  return <div className="space-y-5" data-testid="office-greeting">
    <div className="flex flex-wrap items-end gap-3">
      <div className="mr-auto min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-slate-500"><span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-md text-white [&_svg]:h-3.5 [&_svg]:w-3.5" style={{ background: color }}>{icon}</span>{title}</p>
        <h2 className="mt-1.5 text-[30px] font-extrabold leading-tight tracking-tight text-slate-900 sm:text-4xl">{hello}</h2>
      </div>
      <label className="flex h-10 w-full items-center gap-2 rounded-[10px] bg-slate-100 px-3 text-slate-500 sm:w-72">
        <Search size={16} className="shrink-0" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${noun}s`} aria-label={`Search ${noun}s`} className="min-w-0 flex-1 bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-500" />
      </label>
    </div>
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3" data-testid="office-start-tiles">
      {tiles.map((t) => <button key={t.id} type="button" onClick={t.go} disabled={busy && t.id !== "ai"} aria-pressed={t.id === "templates" ? !!t.on : undefined} data-testid={`office-tile-${t.id}`}
        className={`flex min-h-[64px] flex-col items-start gap-2.5 rounded-[14px] p-3.5 text-left transition disabled:opacity-60 lg:flex-row lg:items-center lg:gap-3 lg:p-4 ${t.main ? "text-white shadow-sm" : `bg-white text-slate-900 ring-1 hover:ring-2 ${t.on ? "ring-2" : "ring-slate-200"}`}`}
        style={t.main ? { background: color } : t.on ? { ["--tw-ring-color" as string]: color } : undefined}>
        <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] lg:h-10 lg:w-10 ${t.main ? "bg-white/20 text-white" : ""}`} style={t.main ? undefined : { background: `${color}1a`, color }}>{t.icon}</span>
        <span className="min-w-0"><span className="block text-[14.5px] font-bold leading-tight">{t.label}</span><span className={`mt-0.5 hidden text-[12.5px] lg:block ${t.main ? "text-white/80" : "text-slate-500"}`}>{t.sub}</span></span>
      </button>)}
    </div>
  </div>;
}
