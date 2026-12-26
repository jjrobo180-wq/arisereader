// WorkHub Essentials inside a hub (the owner, Dec 6, 2026: "it should look exactly like picture 1"): opened like any
// plugin (pages/ProApps.tsx ProAppInHub, "essentials" and "essentials-<app>"), so the hub's own menu stays beside it
// and it's drawn at the hub's size. It opens on the Launcher (prototype 1); an app opens with a way back to it.
import { Suspense, useState } from "react";
import { ChevronLeft, Sparkles } from "lucide-react";
import AiFiles from "./AiFiles";
import EssentialsLauncher from "./EssentialsLauncher";
import OfficeApp from "./OfficeApp";
import { OFFICE_KINDS } from "./officeKinds";
import type { DocKind } from "@/lib/cloudDocs";

export type EssentialsPane = DocKind | "ai" | "home";
/** The pane a plugin id opens: "essentials" the Launcher, "essentials-doc" Docs, and so on. */
export function essentialsPane(id: string): EssentialsPane {
  const k = id.replace(/^essentials-?/, "");
  return k === "doc" || k === "sheet" || k === "slides" || k === "design" || k === "ai" ? k : "home";
}

export default function Essentials({ start = "home" }: { start?: EssentialsPane }) {
  const [pane, setPane] = useState<EssentialsPane>(start);
  const openFile = (k: DocKind, id: string) => { try { sessionStorage.setItem(`arise-office-open:${k}`, id); } catch { /* opens its list */ } setPane(k); };
  // Each app is its own plugin (Dec 11, 2026): opened on one of them, it's just that app.
  if (start !== "home") return <div className="mx-auto max-w-[1500px] px-1 py-2 sm:px-2" data-testid="essentials-in-hub">
    <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening…</p>}>
      {pane === "ai" || pane === "home" ? <AiFiles onOpen={openFile} /> : <OfficeApp key={pane} config={OFFICE_KINDS[pane]} />}
    </Suspense>
  </div>;
  if (pane === "home") return <div className="mx-auto max-w-[1180px] px-1 py-2 sm:px-2 sm:py-4" data-testid="essentials-in-hub"><EssentialsLauncher openApp={setPane} openFile={openFile} /></div>;
  return <div className="mx-auto max-w-[1500px] space-y-4 px-1 py-2 sm:px-2" data-testid="essentials-in-hub">
    <header className="flex flex-wrap items-center gap-x-3 gap-y-3">
      <button type="button" onClick={() => setPane("home")} className="inline-flex min-h-10 items-center gap-1 rounded-full pl-1 pr-3 text-sm font-semibold text-slate-700 hover:bg-slate-100" data-testid="essentials-back">
        <ChevronLeft className="h-5 w-5" strokeWidth={2.4} aria-hidden />Essentials
      </button>
      <nav className="ml-auto grid w-full grid-cols-5 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-200 sm:flex sm:w-auto sm:rounded-full" aria-label="WorkHub Essentials apps">
        {(Object.keys(OFFICE_KINDS) as DocKind[]).map((k) => <button key={k} type="button" onClick={() => setPane(k)} aria-current={pane === k ? "page" : undefined} data-testid={`office-kind-${k}`}
          className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-[11px] font-bold sm:min-h-9 sm:flex-row sm:gap-1.5 sm:rounded-full sm:text-sm ${pane === k ? "text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`} style={pane === k ? { background: OFFICE_KINDS[k].color } : undefined}>
          {OFFICE_KINDS[k].icon}<span>{OFFICE_KINDS[k].title}</span>
        </button>)}
        <button type="button" onClick={() => setPane("ai")} aria-current={pane === "ai" ? "page" : undefined} data-testid="office-kind-ai"
          className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-[11px] font-bold sm:min-h-9 sm:flex-row sm:gap-1.5 sm:rounded-full sm:text-sm ${pane === "ai" ? "bg-violet-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}><Sparkles className="h-4 w-4" /><span>AI Files</span></button>
      </nav>
    </header>
    <Suspense fallback={<p className="py-10 text-center text-sm font-semibold text-slate-500">Opening…</p>}>
      {pane === "ai" ? <AiFiles onOpen={openFile} /> : <OfficeApp key={pane} config={OFFICE_KINDS[pane]} />}
    </Suspense>
  </div>;
}
