// Finding a plug (the owner, Dec 22, 2026: "trying to find the plugs is difficult… the plugs need categories so there
// isn't just straight scrolling"). Every place a plug is picked (the "/" menu on a computer, the Plugs panel, and the
// sheet on a phone) opens on the groups first: Basic blocks, Time, Calendars, Words and the rest, each with what's in
// it and how many. A group opens to its plugs; typing searches all of them at once. Drawn icons only, no emoji.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { BLOCK_INFO, SLASH_ITEMS, TEXT_STYLE_INFO, type SlashItem } from "@shared/pluginMaker";
import { PLUGS, PLUG_CATS, type PlugDef } from "@shared/plugs";

/** One thing that can go on the page: a basic block (a line, a heading, a to-do…) or a plug. */
export type MenuItem = { key: string; name: string; line: string; icon: string; mark?: string; section: string; slash?: SlashItem; plug?: PlugDef };
/** A group, shown before its plugs. */
export type CatRow = { key: string; cat: string; name: string; line: string; icon: string; count: number };
export type Row = MenuItem | CatRow;
export const isCat = (r: Row): r is CatRow => "cat" in r;

const BASIC: MenuItem[] = SLASH_ITEMS.filter((x) => BLOCK_INFO[x.type].group === "Page").map((x) => ({ key: x.key, name: x.name, line: x.line, icon: BLOCK_INFO[x.type].icon, mark: x.style ? TEXT_STYLE_INFO[x.style].mark : undefined, section: "Basic", slash: x }));
const PLUG_ITEMS: MenuItem[] = PLUGS.map((p) => ({ key: `plug-${p.id}`, name: p.name, line: BLOCK_INFO[p.block.type].line, icon: p.icon, section: p.cat, plug: p }));
export const ALL_ITEMS: readonly MenuItem[] = [...BASIC, ...PLUG_ITEMS];

/** What each group is, in a few words. */
const CAT_INFO: Record<string, { name: string; line: string; icon: string }> = {
  Basic: { name: "Basic blocks", line: "Text, headings, lists, to-dos, toggles, callouts", icon: "Type" },
  Time: { name: "Time", line: "Timers, stopwatches, clocks, countdowns", icon: "Clock" },
  Calendars: { name: "Calendars", line: "Month views, schedules, due dates", icon: "CalendarDays" },
  Words: { name: "Words", line: "Word boxes, quotes, callouts, sayings", icon: "PenLine" },
  Lists: { name: "Lists", line: "Checklists, lists, tables, boards", icon: "ListChecks" },
  Tracking: { name: "Tracking", line: "Habits, counters, water, sleep, moods", icon: "Activity" },
  Goals: { name: "Goals", line: "Savings, steps, reading and more", icon: "Target" },
  Charts: { name: "Charts", line: "Bars, totals and big numbers", icon: "BarChart3" },
  Fun: { name: "Fun", line: "Dice, pickers, flashcards, quizzes", icon: "Dices" },
  Tools: { name: "Tools", line: "Calculators for tips, money, cooking", icon: "Calculator" },
  "Notes and forms": { name: "Notes and forms", line: "Notes, journals, check-ins, sign-ups", icon: "NotebookPen" },
  Pictures: { name: "Pictures", line: "Photos, mood boards, a picture", icon: "Image" },
  Layout: { name: "Layout", line: "Dividers and spacing", icon: "LayoutGrid" },
};
export const CATS: readonly CatRow[] = ["Basic", ...PLUG_CATS].map((c) => ({ key: `cat-${c}`, cat: c, ...CAT_INFO[c], count: ALL_ITEMS.filter((x) => x.section === c).length }));
export const catName = (c: string) => CAT_INFO[c]?.name ?? c;

/** What to show: with words typed, every match; in a group, its plugs; otherwise the groups. */
export function pickerRows(query: string, cat: string | null): Row[] {
  const q = query.trim().toLowerCase();
  if (q) {
    const words = q.split(/\s+/);
    return ALL_ITEMS.filter((x) => { const hay = `${x.name} ${x.line} ${x.section} ${catName(x.section)}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q))).slice(0, 80);
  }
  if (cat) return ALL_ITEMS.filter((x) => x.section === cat);
  return [...CATS];
}

/** One row of a picker: a group (with how many) or a block or plug. */
export function PickerRow({ r, active, onClick, onHover, dataI }: { r: Row; active?: boolean; onClick: () => void; onHover?: () => void; dataI?: number }) {
  const I = kitIcon(r.icon);
  return <button type="button" role="option" aria-selected={!!active} data-i={dataI} onMouseDown={(e) => e.preventDefault()} onClick={onClick} onMouseEnter={onHover}
    className={`flex w-full items-center gap-3 rounded-[6px] px-2 py-1.5 text-left transition-colors ${active ? "bg-[#37352f0f]" : "hover:bg-[#37352f0a] active:bg-[#37352f14]"}`}
    data-testid={isCat(r) ? `picker-cat-${r.cat}` : `slash-${r.key}`}>
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-[6px] border border-[#e9e9e7] bg-white text-[12px] font-semibold text-[#55534e]`}>{!isCat(r) && r.mark ? r.mark : <I className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] text-[#37352f]">{r.name}</span><span className="block truncate text-[12px] text-[#a5a29a]">{r.line}</span></span>
    {isCat(r) && <><span className="shrink-0 text-[12px] tabular-nums text-[#a5a29a]">{r.count}</span><ChevronRight className="h-4 w-4 shrink-0 text-[#c7c5bf]" /></>}
  </button>;
}

/** The plug browser for the panel and the phone's sheet: a search box, the groups, a group's plugs. */
export function PlugBrowser({ onPick, onClose, autoFocus, title = "Add a plug", basic = true }: {
  onPick: (it: MenuItem) => void; onClose?: () => void; autoFocus?: boolean; title?: string;
  /** Whether lines, headings and the other basic blocks are offered too. */
  basic?: boolean;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (autoFocus) window.setTimeout(() => box.current?.focus(), 60); }, [autoFocus]);
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [cat, q]);
  const rows = useMemo(() => pickerRows(q, cat).filter((r) => basic || (isCat(r) ? r.cat !== "Basic" : r.section !== "Basic")), [q, cat, basic]);
  return <div className="flex h-full min-h-0 flex-col" data-testid="maker-plugs">
    <div className="flex items-center gap-1 px-3 pb-1 pt-3">
      {cat && !q ? <button type="button" onClick={() => setCat(null)} className="-ml-1 inline-flex h-8 items-center gap-0.5 rounded-[6px] pl-1 pr-2 text-[14px] font-medium text-[#37352f] hover:bg-[#37352f0f]" data-testid="picker-back"><ChevronLeft className="h-5 w-5" />{catName(cat)}</button>
        : <b className="text-[14px] font-semibold text-[#37352f]">{title}</b>}
      <span className="flex-1" />
      {onClose && <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-[6px] text-[#787774] hover:bg-[#37352f0f]"><X className="h-5 w-5" /></button>}
    </div>
    <div className="px-3 pb-2"><label className="relative block"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a5a29a]" />
      <input ref={box} className="block h-9 w-full rounded-[8px] bg-[#37352f0a] pl-8 pr-2 text-[14px] text-[#37352f] outline-none placeholder:text-[#a5a29a] focus:bg-white focus:ring-1 focus:ring-[#d3d1cb]" value={q} onChange={(e) => setQ(e.target.value)}
        placeholder={`Search ${ALL_ITEMS.length} plugs and blocks`} aria-label="Search plugs" enterKeyHint="search" onKeyDown={(e) => { if (e.key === "Enter" && rows[0] && !isCat(rows[0])) onPick(rows[0]); if (e.key === "Escape") onClose?.(); }} /></label></div>
    <div ref={list} role="listbox" aria-label={cat ? catName(cat) : "Groups"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 pb-4">
      {!q && !cat && <p className="px-2 pb-1 pt-1 text-[11.5px] font-medium text-[#a5a29a]">Groups</p>}
      {q && <p className="px-2 pb-1 pt-1 text-[11.5px] font-medium text-[#a5a29a]">{rows.length ? `${rows.length} found` : ""}</p>}
      {rows.map((r) => <PickerRow key={r.key} r={r} onClick={() => (isCat(r) ? setCat(r.cat) : onPick(r))} />)}
      {!rows.length && <p className="px-3 py-8 text-center text-[13px] text-[#787774]">Nothing called "{q}". Ask Ari to make it for you.</p>}
    </div>
  </div>;
}
