// A plugin made with Plugin Maker, drawn from its settings (shared/pluginMaker.ts): its look, its layout, its buttons
// and every block. The same screen shows it in the maker's Studio (with blocks to pick), in "Try it", and wherever
// someone uses it, theirs or one they got from the Plugin Store. Nothing here runs anything the plugin brings: every
// block is drawn by the code below from plain settings and saved things.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Minus, Pause, Play, Plus, RotateCcw, Send, Shuffle, Star, Trash2, X } from "lucide-react";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { isNativeApp, openOutside } from "@/lib/nativeApp";
import { useNight } from "@/lib/useNight";
import {
  BLOCK_INFO, PAGE_BLOCKS, THEMES, allBlocks, blocksAt, calc, chartBars, dayAdd, dayValue, dueLabel, dueOf, replaceBlock, shareText, statValue, streak,
  type Block, type MField, type MakerRecord, type MakerSpec, type QuickAction,
} from "@shared/pluginMaker";
import { PageBlock, PageBody, PageTop, type PageEdit } from "./PageView";
import FreeCanvas from "./FreeCanvas";
import type { PlugPos } from "@shared/pluginMaker";

export type SetRecords = (update: (all: MakerRecord[]) => MakerRecord[]) => void;
const rid = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const ACTION_ICONS: Record<string, typeof Plus> = { Plus, RotateCcw, Shuffle, Send, ArrowRight };
const Icon = ({ name, className }: { name: string; className?: string }) => { const I = ACTION_ICONS[name] ?? kitIcon(name); return <I className={className} aria-hidden />; };

/** The plugin's colors and type as CSS variables (--mk-…), read by every block. In the hub's night mode a plugin is
 *  drawn in its dark colours too (the audit, Dec 25, 2026: the page stayed white, with black boxes behind its words). */
export function themeStyle(s: MakerSpec, night = false): CSSProperties {
  const preset = THEMES.find((x) => x.id === s.theme.id) ?? THEMES[0];
  const a = s.theme.accent;
  const dark = s.theme.surface === "dark" || night;
  const paper = s.theme.id === "paper" && !dark;
  const r = s.theme.corners === "square" ? "6px" : s.theme.corners === "round" ? "22px" : "14px";
  const font = s.theme.font === "serif" ? "Georgia, 'Times New Roman', serif" : s.theme.font === "mono" ? "ui-monospace, Menlo, monospace" : s.theme.font === "rounded" ? "ui-rounded, 'SF Pro Rounded', Nunito, system-ui, sans-serif" : "Inter, system-ui, sans-serif";
  return {
    "--mk-a": a, "--mk-soft": dark ? `color-mix(in srgb, ${a} 22%, #17152b)` : `color-mix(in srgb, ${a} 13%, white)`,
    "--mk-tint": dark ? "#1e1b33" : s.theme.surface === "tint" ? preset.tint : "#ffffff",
    "--mk-bg": dark ? "#17152b" : s.theme.surface === "tint" ? `color-mix(in srgb, ${a} 5%, white)` : "#ffffff",
    "--mk-card": dark ? "#211e38" : "#ffffff", "--mk-line": dark ? "#36315a" : paper ? "#e9e9e7" : "#ecebf2", "--mk-text": dark ? "#f1effa" : paper ? "#37352f" : "#1f1d2b", "--mk-sub": dark ? "#b3aed0" : paper ? "#787774" : "#6b6880",
    "--mk-r": r, "--mk-font": font, "--mk-on": "#ffffff",
  } as CSSProperties;
}

const box = "rounded-[var(--mk-r)] border border-[var(--mk-line)] bg-[var(--mk-card)]";
const inp = "min-h-10 w-full min-w-0 rounded-[calc(var(--mk-r)*0.6)] border border-[var(--mk-line)] bg-[var(--mk-tint)] px-3 text-[14px] text-[var(--mk-text)] outline-none focus:border-[var(--mk-a)]";
const btnA = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[calc(var(--mk-r)*0.6)] bg-[var(--mk-a)] px-3 text-[13px] font-bold text-[var(--mk-on)] disabled:opacity-50";
const btnS = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[calc(var(--mk-r)*0.6)] bg-[var(--mk-soft)] px-3 text-[13px] font-bold text-[var(--mk-a)] disabled:opacity-50";
const btnG = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[calc(var(--mk-r)*0.6)] px-2.5 text-[13px] font-semibold text-[var(--mk-sub)] hover:bg-[var(--mk-soft)]";
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US");
const money = (n: number) => `$${(Math.round(n * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Shared between blocks: which add box is open, and a message. */
type Ctx = { spec: MakerSpec; flat: Block[]; recs: MakerRecord[]; set: SetRecords; today: string; adding: string | null; setAdding: (b: string | null) => void; say: (m: string) => void; demo?: boolean };

export default function MakerRun({ spec, records, setRecords, today, say, edit, setSpec }: {
  spec: MakerSpec; records: MakerRecord[]; setRecords: SetRecords; today: string; say: (m: string) => void;
  /** In the Studio: the picked block, and picking one; on a page also the page open (path) and changing its blocks. */
  edit?: { selected: string | null; onSelect: (id: string) => void; path?: string[]; setPath?: (p: string[]) => void; setBlocks?: PageEdit["setBlocks"]; onPlace?: (id: string, pos: PlugPos) => void;
    onOpen?: (id: string) => void; onAsk?: (id: string) => void;
    lit?: string | null; setLit?: (id: string | null) => void; onPlugs?: (lineId: string) => void; menuOnTap?: boolean;
    /** Renames the page where it stands (its name and line), in Plugin Maker. */
    setTop?: (p: { name?: string; tagline?: string }) => void; topExtra?: ReactNode };
  /** Keeps a change to the plugin itself (a database's columns and views) where it's theirs to change. */
  setSpec?: (s: MakerSpec) => void;
}) {
  const night = useNight("life");
  const [adding, setAdding] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const flat = useMemo(() => allBlocks(spec.blocks), [spec.blocks]);
  const ctx: Ctx = { spec, flat, recs: records, set: setRecords, today, adding, setAdding, say };
  const [ownPath, setOwnPath] = useState<string[]>([]);
  const path = edit?.path ?? ownPath;
  const setPath = edit?.setPath ?? setOwnPath;
  const saveBlock = edit?.setBlocks ? (b: Block) => edit.setBlocks!((l) => replaceBlock(l, b)) : setSpec ? (b: Block) => setSpec({ ...spec, blocks: replaceBlock(spec.blocks, b) }) : undefined;
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const blocks = spec.blocks;
  const tabIndex = Math.min(tab, Math.max(0, blocks.length - 1));
  useEffect(() => { if (edit?.selected && spec.layout === "tabs") { const i = blocks.findIndex((b) => b.id === edit.selected); if (i >= 0) setTab(i); } }, [edit?.selected, spec.layout, blocks]);

  const run = (a: QuickAction) => {
    const b = flat.find((x) => x.id === a.block);
    const focus = () => { const i = blocks.findIndex((x) => x.id === a.block); if (spec.layout === "tabs" && i >= 0) setTab(i); window.setTimeout(() => (refs.current[a.block] ?? document.querySelector(`[data-page-block="${a.block}"]`))?.scrollIntoView({ behavior: "smooth", block: "center" }), 30); };
    if (a.kind === "share") {
      const text = shareText(spec, records, today);
      if (navigator.share) void navigator.share({ title: spec.name, text }).catch(() => {});
      else void navigator.clipboard?.writeText(text).then(() => say("Copied. Paste it anywhere.")).catch(() => say(text));
      return;
    }
    if (!b) return;
    if (a.kind === "open") return focus();
    if (a.kind === "add") { focus(); setAdding(b.id); return; }
    if (a.kind === "reset") {
      if (b.type === "checklist") setRecords((all) => all.filter((r) => !(r.b === b.id && r.v.tick === true && !r.v.label)).map((r) => (r.b === b.id && r.v.label ? { ...r, v: { ...r.v, tick: false } } : r)));
      if (b.type === "counter") setRecords((all) => all.filter((r) => r.b !== b.id));
      if (b.type === "tracker") setRecords((all) => all.filter((r) => !(r.b === b.id && r.d === today)));
      say(`${b.title}: started over.`);
      return;
    }
    if (a.kind === "random") {
      const pool = b.type === "cards" ? (b.cards ?? []).map((c) => c.t) : records.filter((r) => r.b === b.id && !r.d).map((r) => String(r.v[b.fields?.[0]?.key ?? "f0"] ?? "")).filter(Boolean);
      setPicked(pool.length ? pool[Math.floor(Math.random() * pool.length)] : `Nothing in ${b.title} yet.`);
    }
  };

  const wrap = (b: Block, inner: ReactNode) => <div key={b.id} ref={(el) => { refs.current[b.id] = el; }}
    className={`${b.wide && spec.layout !== "stack" && spec.layout !== "tabs" ? "col-span-full" : ""} ${edit ? "relative cursor-pointer rounded-[var(--mk-r)]" : ""} ${edit?.selected === b.id ? "outline outline-2 outline-offset-4 outline-[#6e5ae0]" : ""}`}
    onClickCapture={edit ? (e) => { if (edit.selected !== b.id) { e.preventDefault(); e.stopPropagation(); edit.onSelect(b.id); } } : undefined}
    data-testid={`maker-block-${b.type}`}>
    {edit?.selected === b.id && <span className="absolute -top-[1.35rem] left-0 rounded-t-md bg-[#6e5ae0] px-2 py-0.5 text-[10px] font-extrabold text-white">{BLOCK_INFO[b.type].name}</span>}
    {inner}
  </div>;
  const draw = (b: Block) => wrap(b, <BlockView b={b} ctx={ctx} />);
  const grid = spec.layout === "two" ? "grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))]" : spec.layout === "grid" ? "grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))]" : "flex flex-col gap-3";

  const actionButtons = spec.actions.length > 0 ? <div className="flex flex-wrap gap-1.5">{spec.actions.map((a, i) => <button key={i} type="button" onClick={() => run(a)} className={i ? btnS : btnA} data-testid="maker-action"><Icon name={a.icon} className="h-4 w-4" />{a.label}</button>)}</div> : null;
  if (spec.layout === "page") {
    const here = blocksAt(spec.blocks, path);
    const okPath = here ? path : [];
    const list = here ?? spec.blocks;
    const trail = okPath.map((id, i) => { const b = blocksAt(spec.blocks, okPath.slice(0, i))?.find((x) => x.id === id); return { id, title: b?.title ?? "", icon: b?.icon ?? "FileText" }; });
    return <div className="text-[var(--mk-text)]" style={{ ...themeStyle(spec, night), fontFamily: "var(--mk-font)" }} data-testid="maker-run">
      <div className="rounded-[calc(var(--mk-r)+6px)] bg-[var(--mk-bg)] p-3 sm:p-4">
        <div className={spec.wide ? "" : "mx-auto max-w-[46rem]"}>
          <PageTop spec={spec} trail={trail} onCrumb={(d) => setPath(okPath.slice(0, d))} actions={!trail.length ? <div className="ml-auto pb-1">{actionButtons}</div> : null}
            onTop={edit?.setTop} extra={edit?.topExtra} />
          {picked && <div role="status" className={`${box} mb-3 flex items-center gap-3 px-4 py-3`}><Shuffle className="h-4 w-4 shrink-0 text-[var(--mk-a)]" /><b className="min-w-0 flex-1 text-[15px]">{picked}</b><button type="button" className={btnG} onClick={() => setPicked(null)} aria-label="Close"><X className="h-4 w-4" /></button></div>}
          <PageBody key={okPath.join("/")} blocks={list} recs={records} set={setRecords} openPage={(id) => setPath([...okPath, id])} saveBlock={saveBlock}
            edit={edit?.setBlocks ? { selected: edit.selected, onSelect: edit.onSelect, setBlocks: edit.setBlocks, onOpen: edit.onOpen, onAsk: edit.onAsk, lit: edit.lit, setLit: edit.setLit, onPlugs: edit.onPlugs, menuOnTap: edit.menuOnTap } : undefined}
            renderPlugin={(b) => <div ref={(el) => { refs.current[b.id] = el; }}><BlockView b={b} ctx={ctx} /></div>} />
        </div>
      </div>
    </div>;
  }

  const header = <header className={`mb-3 flex flex-wrap items-center gap-3 ${spec.theme.banner ? "rounded-[var(--mk-r)] bg-[var(--mk-a)] p-4 text-[var(--mk-on)]" : ""}`}>
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[calc(var(--mk-r)*0.8)] ${spec.theme.banner ? "bg-white/20" : "bg-[var(--mk-soft)] text-[var(--mk-a)]"}`}><Icon name={spec.icon} className="h-6 w-6" /></span>
    <div className="min-w-0 flex-1"><h2 className="truncate text-[20px] font-black leading-tight tracking-[-.01em]">{spec.name}</h2>{spec.tagline && <p className={`truncate text-[13px] ${spec.theme.banner ? "text-white/85" : "text-[var(--mk-sub)]"}`}>{spec.tagline}</p>}</div>
    {actionButtons}
  </header>;
  // The free layout (plugs): everything where it was put, as big as it was made (FreeCanvas.tsx).
  if (spec.layout === "free") return <div className="text-[var(--mk-text)]" style={{ ...themeStyle(spec, night), fontFamily: "var(--mk-font)" }} data-testid="maker-run">
    <div className="rounded-[calc(var(--mk-r)+6px)] bg-[var(--mk-bg)] p-3 sm:p-4">
      {header}
      {picked && <div role="status" className={`${box} mb-3 flex items-center gap-3 px-4 py-3`}><Shuffle className="h-4 w-4 shrink-0 text-[var(--mk-a)]" /><b className="min-w-0 flex-1 text-[15px]">{picked}</b><button type="button" className={btnG} onClick={() => setPicked(null)} aria-label="Close"><X className="h-4 w-4" /></button></div>}
      {!blocks.length ? <div className={`${box} px-5 py-12 text-center text-[14px] text-[var(--mk-sub)]`}>{edit ? "Tell Ari what to make, or add a plug." : "This plugin has nothing in it yet."}</div>
        : <FreeCanvas blocks={blocks} draw={(b) => <div ref={(el) => { refs.current[b.id] = el; }} className="h-full"><BlockView b={b} ctx={ctx} /></div>}
          edit={edit ? { selected: edit.selected, onSelect: edit.onSelect, onPlace: edit.onPlace } : undefined} />}
    </div>
  </div>;

  return <div className="text-[var(--mk-text)]" style={{ ...themeStyle(spec, night), fontFamily: "var(--mk-font)" }} data-testid="maker-run">
    <div className="rounded-[calc(var(--mk-r)+6px)] bg-[var(--mk-bg)] p-3 sm:p-4">
      <header className={`mb-3 flex flex-wrap items-center gap-3 ${spec.theme.banner ? "rounded-[var(--mk-r)] bg-[var(--mk-a)] p-4 text-[var(--mk-on)]" : ""}`}>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[calc(var(--mk-r)*0.8)] ${spec.theme.banner ? "bg-white/20" : "bg-[var(--mk-soft)] text-[var(--mk-a)]"}`}><Icon name={spec.icon} className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1"><h2 className="truncate text-[20px] font-black leading-tight tracking-[-.01em]">{spec.name}</h2>{spec.tagline && <p className={`truncate text-[13px] ${spec.theme.banner ? "text-white/85" : "text-[var(--mk-sub)]"}`}>{spec.tagline}</p>}</div>
        {spec.actions.length > 0 && <div className="flex flex-wrap gap-1.5">{spec.actions.map((a, i) => <button key={i} type="button" onClick={() => run(a)} className={spec.theme.banner ? "inline-flex min-h-9 items-center gap-1.5 rounded-[calc(var(--mk-r)*0.6)] bg-white px-3 text-[13px] font-bold text-[var(--mk-a)]" : i ? btnS : btnA} data-testid="maker-action"><Icon name={a.icon} className="h-4 w-4" />{a.label}</button>)}</div>}
      </header>
      {picked && <div role="status" className={`${box} mb-3 flex items-center gap-3 px-4 py-3`}><Shuffle className="h-4 w-4 shrink-0 text-[var(--mk-a)]" /><b className="min-w-0 flex-1 text-[15px]">{picked}</b><button type="button" className={btnG} onClick={() => setPicked(null)} aria-label="Close"><X className="h-4 w-4" /></button></div>}
      {!blocks.length ? <div className={`${box} px-5 py-10 text-center text-[14px] text-[var(--mk-sub)]`}>{edit ? "Add a block to start: pick one from the list." : "This plugin has nothing in it yet."}</div>
        : spec.layout === "tabs" ? <>
          <div role="tablist" className="mb-3 flex gap-1 overflow-x-auto rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] p-1 [scrollbar-width:none]">
            {blocks.map((b, i) => <button key={b.id} type="button" role="tab" aria-selected={i === tabIndex} onClick={() => setTab(i)}
              className={`min-h-9 shrink-0 rounded-[calc(var(--mk-r)*0.6)] px-3.5 text-[13px] font-bold ${i === tabIndex ? "bg-[var(--mk-card)] text-[var(--mk-text)] shadow-sm" : "text-[var(--mk-a)]"}`}>{b.title}</button>)}
          </div>
          {draw(blocks[tabIndex])}
        </> : <div className={grid}>{blocks.map(draw)}</div>}
    </div>
  </div>;
}

function Title({ b, right }: { b: Block; right?: ReactNode }) {
  return <div className="mb-2 flex items-center gap-2"><h3 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{b.title}</h3>{right}</div>;
}

function BlockView({ b, ctx }: { b: Block; ctx: Ctx }) {
  switch (b.type) {
    case "stats": return <Stats b={b} ctx={ctx} />;
    case "list": case "table": case "board": case "calendar": case "photos": return <Rows b={b} ctx={ctx} />;
    case "form": return <FormBlock b={b} ctx={ctx} />;
    case "checklist": return <Checklist b={b} ctx={ctx} />;
    case "tracker": return <Tracker b={b} ctx={ctx} />;
    case "counter": return <Counter b={b} ctx={ctx} />;
    case "goal": return <Goal b={b} ctx={ctx} />;
    case "timer": return <TimerBlock b={b} ctx={ctx} />;
    case "countdown": return <Countdown b={b} ctx={ctx} />;
    case "chart": return <Chart b={b} ctx={ctx} />;
    case "cards": return <Cards b={b} ctx={ctx} />;
    case "quiz": return <Quiz b={b} ctx={ctx} />;
    case "notes": return <Notes b={b} ctx={ctx} />;
    case "calculator": return <CalcBlock b={b} ctx={ctx} />;
    case "links": return <Links b={b} />;
    case "clock": return <ClockBlock b={b} />;
    case "stopwatch": return <StopwatchBlock b={b} />;
    case "dice": return <DiceBlock b={b} />;
    case "picker": return <PickerBlock b={b} />;
    default:
      // Page blocks in a plugin that isn't a page: shown one under another (a page inside shows its blocks in a box).
      if (b.type === "page") return <section className={`${box} p-3`}><Title b={b} /><div className="space-y-2">{(b.blocks ?? []).map((x) => <BlockView key={x.id} b={x} ctx={ctx} />)}</div></section>;
      if ((PAGE_BLOCKS as readonly string[]).includes(b.type)) return <PageBlock b={b} recs={ctx.recs} set={ctx.set} renderPlugin={(x) => <BlockView b={x} ctx={ctx} />} />;
      return null;
  }
}

/* ——— Big numbers ——— */
function Stats({ b, ctx }: { b: Block; ctx: Ctx }) {
  const list = b.stats ?? [];
  if (!list.length) return <div className={`${box} p-4 text-[13px] text-[var(--mk-sub)]`}>{b.title}: pick what to count in its settings.</div>;
  return <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(4, list.length)}, minmax(0,1fr))` }}>
    {list.map((s, i) => { const of = ctx.flat.find((x) => x.id === s.of); const v = statValue(s, ctx.flat, ctx.recs, ctx.today);
      const isMoney = s.what === "sum" && of?.fields?.find((f) => f.key === (s.field ?? of.sumField))?.type === "money";
      return <div key={i} className="rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-3 py-2.5"><span className="block truncate text-[11.5px] font-bold text-[var(--mk-sub)]">{s.label}</span>
        <b className="text-[22px] font-black leading-tight text-[var(--mk-a)]">{isMoney ? money(v) : fmt(v)}{s.what === "streak" ? <span className="text-[13px] font-bold"> d</span> : null}</b></div>; })}
  </div>;
}

/* ——— Fields ——— */
function FieldInput({ f, value, onChange }: { f: MField; value: unknown; onChange: (v: string | number | boolean) => void }) {
  if (f.type === "check") return <label className="flex min-h-10 items-center gap-2 text-[14px]"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[var(--mk-a)]" />{f.label}</label>;
  if (f.type === "choice") return <select className={inp} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} aria-label={f.label}><option value="">{f.label}</option>{(f.options ?? []).map((o) => <option key={o}>{o}</option>)}</select>;
  if (f.type === "rating") return <span className="flex min-h-10 items-center gap-1" aria-label={f.label}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} stars`}><Star className={`h-6 w-6 ${Number(value) >= n ? "fill-[var(--mk-a)] text-[var(--mk-a)]" : "text-[var(--mk-line)]"}`} /></button>)}</span>;
  const type = f.type === "date" ? "date" : f.type === "number" || f.type === "money" || f.type === "days" ? "number" : f.type === "phone" ? "tel" : "text";
  return <input className={inp} type={type} inputMode={type === "number" ? "decimal" : undefined} placeholder={f.type === "days" ? `${f.label} (days)` : f.type === "money" ? `${f.label} ($)` : f.label} aria-label={f.label}
    value={value === undefined || value === null ? "" : String(value)} onChange={(e) => onChange(type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />;
}
function show(f: MField, v: unknown): string {
  if (v === undefined || v === "" || v === null) return "";
  if (f.type === "money") return money(Number(v));
  if (f.type === "date") return typeof v === "string" ? shortDay(v) : "";
  if (f.type === "check") return v === true ? f.label : "";
  if (f.type === "rating") return `${"★".repeat(Math.max(0, Math.min(5, Number(v))))}`;
  if (f.type === "days") return `every ${v} days`;
  return String(v);
}

/** The box to add (or change) one row. */
function AddBox({ b, ctx, start, onDone, img }: { b: Block; ctx: Ctx; start?: MakerRecord; onDone: () => void; img?: boolean }) {
  const [v, setV] = useState<Record<string, string | number | boolean>>(() => start?.v ?? (b.type === "board" && b.statuses?.length ? { s: b.statuses[0] } : {}));
  const [pic, setPic] = useState(start?.img ?? "");
  const fields = b.fields ?? [];
  const save = () => {
    const vals = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));
    if (!fields.some((f) => vals[f.key] !== undefined) && !pic) { ctx.say("Fill in at least one box."); return; }
    if (start) ctx.set((all) => all.map((r) => (r.id === start.id ? { ...r, v: vals, ...(pic ? { img: pic } : {}) } : r)));
    else ctx.set((all) => [...all, { id: rid(), b: b.id, v: vals, ...(pic ? { img: pic } : {}), at: Date.now() }]);
    onDone();
  };
  const pickImage = (file: File | undefined) => { if (file) void shrink(file).then(setPic).catch(() => ctx.say("That picture couldn't be used. Try another.")); };
  return <div className={`${box} mb-2 space-y-2 p-3`} data-testid="maker-add-box">
    {img && <label className={`${btnS} w-full cursor-pointer`}>{pic ? <img src={pic} alt="" className="h-16 w-16 rounded object-cover" /> : "Choose a photo"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => pickImage(e.target.files?.[0])} /></label>}
    <div className="grid gap-2 sm:grid-cols-2">{fields.map((f) => <FieldInput key={f.key} f={f} value={v[f.key]} onChange={(x) => setV((o) => ({ ...o, [f.key]: x }))} />)}
      {b.statuses?.length ? <select className={inp} value={String(v.s ?? "")} onChange={(e) => setV((o) => ({ ...o, s: e.target.value }))} aria-label="Stage"><option value="">Stage</option>{b.statuses.map((s) => <option key={s}>{s}</option>)}</select> : null}</div>
    <div className="flex gap-2"><button type="button" className={btnA} onClick={save}><Check className="h-4 w-4" />{start ? "Save" : "Add"}</button><button type="button" className={btnG} onClick={onDone}>Cancel</button>
      {start && <button type="button" className={`${btnG} ml-auto text-rose-600`} onClick={() => { ctx.set((all) => all.filter((r) => r.id !== start.id)); onDone(); }}><Trash2 className="h-4 w-4" />Delete</button>}</div>
  </div>;
}
/** A photo made small enough to keep: at most 640 pixels across, as a WebP or JPEG. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    for (const size of [640, 480, 360]) {
      const k = Math.min(1, size / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.72, 0.55]) { const d = c.toDataURL("image/webp", q); const out = d.startsWith("data:image/webp") ? d : c.toDataURL("image/jpeg", q); if (out.length < 88_000) return out; }
    }
    throw new Error("too big");
  } finally { URL.revokeObjectURL(url); }
}

/* ——— List, table, board, calendar, photos ——— */
function Rows({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [month, setMonth] = useState(() => ctx.today.slice(0, 7));
  const fields = b.fields ?? [];
  const first = fields[0];
  let rows = ctx.recs.filter((r) => r.b === b.id && !r.d);
  if (b.due) rows = [...rows].sort((x, y) => (dueOf(b, x, ctx.today)?.inDays ?? 9999) - (dueOf(b, y, ctx.today)?.inDays ?? 9999));
  else if (b.dateField) rows = [...rows].sort((x, y) => String(x.v[b.dateField!] ?? "9").localeCompare(String(y.v[b.dateField!] ?? "9")));
  const adding = ctx.adding === b.id;
  const act = (r: MakerRecord) => {
    const a = b.rowAction!;
    ctx.set((all) => all.map((x) => (x.id !== r.id ? x : { ...x, v: { ...x.v, ...(a.kind === "done" ? { done: x.v.done !== true } : a.kind === "today" ? { [a.field!]: ctx.today } : { [a.field!]: (Number(x.v[a.field!]) || 0) + 1 }) } })));
    // A tracker in the same plugin counts it too (watering a plant adds to Waterings).
    const tr = ctx.flat.find((x) => x.type === "tracker");
    if (a.kind === "today" && tr) ctx.set((all) => { const id = `d-${tr.id}-${ctx.today}`; const had = all.find((x) => x.id === id); return had ? all.map((x) => (x.id === id ? { ...x, v: { n: (Number(x.v.n) || 0) + 1 } } : x)) : [...all, { id, b: tr.id, d: ctx.today, v: { n: 1 }, at: Date.now() }]; });
  };
  const sub = (r: MakerRecord) => fields.slice(1).map((f) => show(f, r.v[f.key])).filter(Boolean).join(" · ");
  const rowBits = (r: MakerRecord) => { const d = dueOf(b, r, ctx.today); return <>
    {b.statuses?.length && b.type !== "board" && r.v.s ? <span className="shrink-0 rounded-md bg-[var(--mk-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--mk-a)]">{String(r.v.s)}</span> : null}
    {d && <span className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-extrabold ${d.inDays <= 0 ? "bg-amber-100 text-amber-800" : "bg-[var(--mk-soft)] text-[var(--mk-a)]"}`}>{dueLabel(d.inDays)}</span>}
    {b.rowAction && <button type="button" onClick={(e) => { e.stopPropagation(); act(r); }} className={b.rowAction.kind === "done" && r.v.done === true ? btnS : btnA} data-testid="maker-row-action">{b.rowAction.kind === "done" && r.v.done === true ? <Check className="h-4 w-4" /> : null}{b.rowAction.label}</button>}
  </>; };
  const addBtn = <button type="button" className={btnS} onClick={() => ctx.setAdding(adding ? null : b.id)} data-testid="maker-add"><Plus className="h-4 w-4" />Add</button>;
  const sum = b.sumField ? rows.reduce((n, r) => n + (Number(r.v[b.sumField!]) || 0), 0) : null;
  const sumF = fields.find((f) => f.key === b.sumField);
  const empty = !rows.length && !adding && <p className="px-1 py-3 text-[13px] text-[var(--mk-sub)]">Nothing here yet. Tap Add.</p>;
  const edit = (r: MakerRecord) => editing === r.id ? <AddBox key={r.id} b={b} ctx={ctx} start={r} img={b.type === "photos"} onDone={() => setEditing(null)} /> : null;

  let body: ReactNode;
  if (b.type === "table") body = <div className="overflow-x-auto"><table className="w-full min-w-[26rem] text-[13px]">
    <thead><tr className="text-left text-[11px] font-bold uppercase tracking-wide text-[var(--mk-sub)]">{fields.map((f) => <th key={f.key} className="px-2 py-1.5 font-bold">{f.label}</th>)}{(b.due || b.rowAction) && <th />}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id} className={`cursor-pointer border-t border-[var(--mk-line)] ${r.v.done === true ? "opacity-55" : ""}`} onClick={() => setEditing(r.id)}>
      {fields.map((f) => <td key={f.key} className="px-2 py-2">{show(f, r.v[f.key])}</td>)}{(b.due || b.rowAction) && <td className="px-2 py-1.5"><span className="flex justify-end gap-1.5">{rowBits(r)}</span></td>}</tr>)}</tbody>
  </table>{rows.map(edit)}</div>;
  else if (b.type === "board") body = <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{(b.statuses ?? []).map((s, si) => { const col = rows.filter((r) => (r.v.s || b.statuses![0]) === s); return <div key={s} className="w-[min(78%,15rem)] shrink-0 rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] p-2">
    <p className="flex justify-between px-1 pb-1.5 text-[12.5px] font-extrabold">{s}<span className="text-[var(--mk-sub)]">{col.length}</span></p>
    <div className="space-y-1.5">{col.map((r) => editing === r.id ? edit(r) : <div key={r.id} className="rounded-[calc(var(--mk-r)*0.6)] bg-[var(--mk-card)] p-2.5 shadow-sm" onClick={() => setEditing(r.id)}>
      <b className="block truncate text-[13px]">{first ? show(first, r.v[first.key]) : ""}</b>{sub(r) && <span className="block truncate text-[11.5px] text-[var(--mk-sub)]">{sub(r)}</span>}
      <span className="mt-1.5 flex gap-1">{si > 0 && <button type="button" className={btnG} aria-label={`Move to ${b.statuses![si - 1]}`} onClick={(e) => { e.stopPropagation(); ctx.set((all) => all.map((x) => (x.id === r.id ? { ...x, v: { ...x.v, s: b.statuses![si - 1] } } : x))); }}><ChevronLeft className="h-4 w-4" /></button>}
        {si < b.statuses!.length - 1 && <button type="button" className={`${btnS} ml-auto`} aria-label={`Move to ${b.statuses![si + 1]}`} onClick={(e) => { e.stopPropagation(); ctx.set((all) => all.map((x) => (x.id === r.id ? { ...x, v: { ...x.v, s: b.statuses![si + 1] } } : x))); }}>{b.statuses![si + 1]}<ChevronRight className="h-4 w-4" /></button>}</span>
    </div>)}</div></div>; })}</div>;
  else if (b.type === "photos") body = <><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{rows.map((r) => <button key={r.id} type="button" onClick={() => setEditing(r.id)} className="overflow-hidden rounded-[calc(var(--mk-r)*0.8)] border border-[var(--mk-line)] text-left">
    {r.img ? <img src={r.img} alt={first ? String(r.v[first.key] ?? "") : ""} className="aspect-square w-full object-cover" /> : <span className="flex aspect-square w-full items-center justify-center bg-[var(--mk-soft)] text-[12px] text-[var(--mk-sub)]">No photo</span>}
    <span className="block truncate px-2 py-1.5 text-[12.5px] font-bold">{first ? show(first, r.v[first.key]) : ""}</span></button>)}</div>{rows.map(edit)}</>;
  else if (b.type === "calendar") {
    const [y, m] = month.split("-").map(Number);
    const firstDay = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const on = (d: string) => rows.filter((r) => r.v[b.dateField!] === d);
    const next = rows.filter((r) => String(r.v[b.dateField!] ?? "") >= ctx.today).slice(0, 5);
    const shift = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setMonth(d.toISOString().slice(0, 7)); };
    body = <><div className="mb-2 flex items-center gap-2"><button type="button" className={btnG} onClick={() => shift(-1)} aria-label="Last month"><ArrowLeft className="h-4 w-4" /></button>
      <b className="flex-1 text-center text-[13.5px]">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</b>
      <button type="button" className={btnG} onClick={() => shift(1)} aria-label="Next month"><ArrowRight className="h-4 w-4" /></button></div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px]">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="font-bold text-[var(--mk-sub)]">{d}</span>)}
        {Array.from({ length: firstDay }, (_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, "0")}`; const n = on(d).length; return <span key={d} className={`flex aspect-square flex-col items-center justify-center rounded-md text-[12px] ${d === ctx.today ? "bg-[var(--mk-a)] font-black text-[var(--mk-on)]" : n ? "bg-[var(--mk-soft)] font-bold" : ""}`}>{i + 1}{n ? <i className={`mt-0.5 h-1 w-1 rounded-full ${d === ctx.today ? "bg-white" : "bg-[var(--mk-a)]"}`} /> : null}</span>; })}</div>
      {next.length > 0 && <ul className="mt-2">{next.map((r) => editing === r.id ? edit(r) : <li key={r.id} onClick={() => setEditing(r.id)} className="flex cursor-pointer items-center gap-2 border-t border-[var(--mk-line)] py-2 text-[13px]">
        <span className="w-14 shrink-0 font-bold text-[var(--mk-a)]">{show({ key: "", label: "", type: "date" }, r.v[b.dateField!])}</span><span className="min-w-0 flex-1 truncate">{first ? show(first, r.v[first.key]) : ""}</span></li>)}</ul>}</>;
  }
  else body = <ul>{rows.map((r) => editing === r.id ? <li key={r.id}>{edit(r)}</li> : <li key={r.id} onClick={() => setEditing(r.id)} className={`flex cursor-pointer items-center gap-2.5 border-t border-[var(--mk-line)] py-2.5 first:border-t-0 ${r.v.done === true ? "opacity-55" : ""}`}>
    <span className="min-w-0 flex-1"><b className={`block truncate text-[14px] ${r.v.done === true ? "line-through" : ""}`}>{first ? show(first, r.v[first.key]) || "(no name)" : ""}</b>{sub(r) && <span className="block truncate text-[12px] text-[var(--mk-sub)]">{sub(r)}</span>}</span>
    {rowBits(r)}</li>)}</ul>;

  return <section className={`${box} p-3`}>
    <Title b={b} right={addBtn} />
    {adding && <AddBox b={b} ctx={ctx} img={b.type === "photos"} onDone={() => ctx.setAdding(null)} />}
    {empty || body}
    {sum !== null && rows.length > 0 && <p className="mt-2 flex justify-between border-t border-[var(--mk-line)] pt-2 text-[13px] font-bold"><span className="text-[var(--mk-sub)]">Total {sumF?.label.toLowerCase()}</span>{sumF?.type === "money" ? money(sum) : fmt(sum)}</p>}
  </section>;
}

/* ——— Form ——— */
function FormBlock({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [v, setV] = useState<Record<string, string | number | boolean>>({});
  const rows = ctx.recs.filter((r) => r.b === b.id).sort((x, y) => y.at - x.at);
  const fields = b.fields ?? [];
  const save = () => {
    const vals = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== ""));
    if (!Object.keys(vals).length) { ctx.say("Fill in at least one box."); return; }
    ctx.set((all) => [...all, { id: rid(), b: b.id, d: ctx.today, v: vals, at: Date.now() }]);
    setV({}); ctx.say("Saved.");
  };
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] text-[var(--mk-sub)]">{rows.length} saved</span>} />
    {b.prompt && <p className="mb-2 text-[13.5px] text-[var(--mk-sub)]">{b.prompt}</p>}
    <div className="grid gap-2 sm:grid-cols-2">{fields.map((f) => <FieldInput key={f.key} f={f} value={v[f.key]} onChange={(x) => setV((o) => ({ ...o, [f.key]: x }))} />)}</div>
    <button type="button" className={`${btnA} mt-2`} onClick={save}><Check className="h-4 w-4" />Save</button>
    {rows.length > 0 && <ul className="mt-3">{rows.slice(0, 5).map((r) => <li key={r.id} className="flex items-center gap-2 border-t border-[var(--mk-line)] py-2 text-[12.5px]">
      <span className="w-14 shrink-0 font-bold text-[var(--mk-a)]">{r.d ? shortDay(r.d) : ""}</span><span className="min-w-0 flex-1 truncate">{fields.map((f) => show(f, r.v[f.key])).filter(Boolean).join(" · ")}</span>
      <button type="button" className={btnG} aria-label="Delete" onClick={() => ctx.set((all) => all.filter((x) => x.id !== r.id))}><Trash2 className="h-3.5 w-3.5" /></button></li>)}</ul>}
  </section>;
}

/* ——— Checklist ——— */
function Checklist({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [adding, setAdding] = useState("");
  const own = ctx.recs.filter((r) => r.b === b.id && typeof r.v.label === "string");
  const ticked = (i: number) => ctx.recs.some((r) => r.id === `t-${b.id}-${i}` && r.v.tick === true);
  const items = [...(b.items ?? []).map((label, i) => ({ key: `t-${b.id}-${i}`, label, on: ticked(i), own: null as MakerRecord | null })), ...own.map((r) => ({ key: r.id, label: String(r.v.label), on: r.v.tick === true, own: r }))];
  const done = items.filter((x) => x.on).length;
  const toggle = (x: (typeof items)[number]) => ctx.set((all) => x.own ? all.map((r) => (r.id === x.key ? { ...r, v: { ...r.v, tick: !x.on } } : r)) : x.on ? all.filter((r) => r.id !== x.key) : [...all, { id: x.key, b: b.id, v: { tick: true }, at: Date.now() }]);
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] font-bold text-[var(--mk-sub)]">{done} of {items.length}</span>} />
    <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-[var(--mk-soft)]"><i className="block h-full rounded-full bg-[var(--mk-a)] transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
    <ul>{items.map((x) => <li key={x.key} className="flex items-center gap-2.5 border-t border-[var(--mk-line)] py-2 first:border-t-0">
      <button type="button" role="checkbox" aria-checked={x.on} onClick={() => toggle(x)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[calc(var(--mk-r)*0.4)] border-2 ${x.on ? "border-[var(--mk-a)] bg-[var(--mk-a)] text-white" : "border-[var(--mk-line)]"}`}>{x.on && <Check className="h-4 w-4" />}</button>
      <span className={`min-w-0 flex-1 text-[14px] ${x.on ? "text-[var(--mk-sub)] line-through" : ""}`}>{x.label}</span>
      {x.own && <button type="button" className={btnG} aria-label={`Remove ${x.label}`} onClick={() => ctx.set((all) => all.filter((r) => r.id !== x.key))}><X className="h-3.5 w-3.5" /></button>}</li>)}</ul>
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const label = adding.trim().slice(0, 120); if (!label) return; ctx.set((all) => [...all, { id: rid(), b: b.id, v: { label, tick: false }, at: Date.now() }]); setAdding(""); }}>
      <input className={inp} value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Add an item" aria-label="Add an item" /><button type="submit" className={btnS} aria-label="Add"><Plus className="h-4 w-4" /></button></form>
    {done > 0 && <button type="button" className={`${btnG} mt-1`} onClick={() => ctx.set((all) => all.filter((r) => !(r.b === b.id && r.v.tick === true && typeof r.v.label !== "string")).map((r) => (r.b === b.id && typeof r.v.label === "string" ? { ...r, v: { ...r.v, tick: false } } : r)))}><RotateCcw className="h-4 w-4" />Start over</button>}
  </section>;
}

/* ——— Tracker ——— */
function Tracker({ b, ctx }: { b: Block; ctx: Ctx }) {
  const today = dayValue(ctx.recs, b.id, ctx.today);
  const step = b.step ?? 1;
  const setToday = (n: number) => ctx.set((all) => { const id = `d-${b.id}-${ctx.today}`; const rest = all.filter((r) => !(r.b === b.id && r.d === ctx.today)); return n > 0 ? [...rest, { id, b: b.id, d: ctx.today, v: { n: Math.round(n * 100) / 100 }, at: Date.now() }] : rest; });
  const days = Array.from({ length: 7 }, (_, i) => dayAdd(ctx.today, i - 6));
  const vals = days.map((d) => dayValue(ctx.recs, b.id, d));
  const max = Math.max(b.goal ?? 0, ...vals, 1);
  const met = b.goal ? (b.lower ? today > 0 && today <= b.goal : today >= b.goal) : today > 0;
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] font-bold text-[var(--mk-sub)]">{streak(ctx.recs, b, ctx.today)} day streak</span>} />
    <div className="flex items-center gap-3">
      <button type="button" className={`${btnS} h-11 w-11 shrink-0 px-0`} onClick={() => setToday(Math.max(0, today - step))} aria-label="Less"><Minus className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1 text-center"><b className="text-[30px] font-black leading-none text-[var(--mk-a)]">{fmt(today)}</b><span className="block text-[12px] text-[var(--mk-sub)]">{b.unit} today{b.goal ? ` · ${b.lower ? "under" : "goal"} ${fmt(b.goal)}` : ""}{met && b.goal ? " · done" : ""}</span></div>
      <button type="button" className={`${btnA} h-11 w-11 shrink-0 px-0`} onClick={() => setToday(today + step)} aria-label="More" data-testid="maker-tracker-plus"><Plus className="h-5 w-5" /></button>
    </div>
    <div className="mt-3 flex h-14 items-end gap-1.5">{vals.map((v, i) => <span key={i} className="flex flex-1 flex-col items-center gap-1"><i className={`block w-full rounded-t-[4px] ${i === 6 ? "bg-[var(--mk-a)]" : "bg-[var(--mk-soft)]"}`} style={{ height: `${Math.max(4, (v / max) * 44)}px` }} /><span className="text-[9.5px] text-[var(--mk-sub)]">{i === 6 ? "Today" : new Date(`${days[i]}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" })}</span></span>)}</div>
  </section>;
}

/* ——— Counter ——— */
function Counter({ b, ctx }: { b: Block; ctx: Ctx }) {
  const val = (i: number) => Number(ctx.recs.find((r) => r.id === `c-${b.id}-${i}`)?.v.n) || 0;
  const setVal = (i: number, n: number) => ctx.set((all) => { const id = `c-${b.id}-${i}`; const rest = all.filter((r) => r.id !== id); return [...rest, { id, b: b.id, v: { n: Math.max(-1e9, n) }, at: Date.now() }]; });
  const step = b.step ?? 1;
  return <section className={`${box} p-3`}>
    <Title b={b} right={<button type="button" className={btnG} onClick={() => ctx.set((all) => all.filter((r) => r.b !== b.id))}><RotateCcw className="h-3.5 w-3.5" />Reset</button>} />
    <ul className="space-y-1.5">{(b.counters ?? []).map((name, i) => <li key={i} className="flex items-center gap-2 rounded-[calc(var(--mk-r)*0.7)] bg-[var(--mk-soft)] px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{name}</span>
      <button type="button" className={btnG} onClick={() => setVal(i, val(i) - step)} aria-label={`Less ${name}`}><Minus className="h-4 w-4" /></button>
      <b className="w-12 text-center text-[20px] font-black text-[var(--mk-a)]">{fmt(val(i))}</b>
      <button type="button" className={`${btnA} w-10 px-0`} onClick={() => setVal(i, val(i) + step)} aria-label={`More ${name}`}><Plus className="h-4 w-4" /></button></li>)}</ul>
    {b.unit && <p className="mt-1.5 text-[11.5px] text-[var(--mk-sub)]">In {b.unit}</p>}
  </section>;
}

/* ——— Goal ——— */
function Goal({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [amt, setAmt] = useState("");
  const adds = ctx.recs.filter((r) => r.b === b.id);
  const total = adds.reduce((n, r) => n + (Number(r.v.n) || 0), 0);
  const goal = b.goal ?? 100;
  const pct = Math.min(1, total / goal);
  const isMoney = /dollar|\$|money|usd/i.test(b.unit ?? "");
  const show = (n: number) => (isMoney ? money(n) : `${fmt(n)} ${b.unit ?? ""}`.trim());
  const add = (n: number) => { if (!n) return; ctx.set((all) => [...all, { id: rid(), b: b.id, d: ctx.today, v: { n }, at: Date.now() }]); };
  const R = 38, C = 2 * Math.PI * R;
  return <section className={`${box} p-3`}>
    <Title b={b} />
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0 -rotate-90" aria-hidden><circle cx="50" cy="50" r={R} fill="none" stroke="var(--mk-soft)" strokeWidth="12" /><circle cx="50" cy="50" r={R} fill="none" stroke="var(--mk-a)" strokeWidth="12" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} /></svg>
      <div className="min-w-0"><b className="block text-[26px] font-black leading-tight text-[var(--mk-a)]">{Math.round(pct * 100)}%</b><span className="block text-[13px] text-[var(--mk-sub)]">{show(total)} of {show(goal)}</span>
        {pct >= 1 && <span className="mt-1 inline-block rounded-md bg-[var(--mk-soft)] px-2 py-0.5 text-[12px] font-extrabold text-[var(--mk-a)]">Goal reached</span>}</div>
    </div>
    <div className="mt-3 flex flex-wrap gap-1.5">{[1, 2, 4].map((k) => <button key={k} type="button" className={btnS} onClick={() => add((b.step ?? 1) * k)}>+{isMoney ? money((b.step ?? 1) * k) : fmt((b.step ?? 1) * k)}</button>)}
      <form className="flex min-w-[9rem] flex-1 gap-1.5" onSubmit={(e) => { e.preventDefault(); add(Number(amt) || 0); setAmt(""); }}><input className={inp} inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Other amount" aria-label="Other amount" /><button type="submit" className={btnA} aria-label="Add amount"><Plus className="h-4 w-4" /></button></form></div>
    {adds.length > 0 && <button type="button" className={`${btnG} mt-1`} onClick={() => ctx.set((all) => { const last = [...all].reverse().find((r) => r.b === b.id); return last ? all.filter((r) => r.id !== last.id) : all; })}><RotateCcw className="h-3.5 w-3.5" />Undo last</button>}
  </section>;
}

/* ——— Timer ——— */
function TimerBlock({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [left, setLeft] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [length, setLength] = useState(b.minutes?.[0] ?? 5);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setLeft((l) => (l === null ? null : Math.max(0, l - 1))), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (left !== 0 || !running) return;
    setRunning(false);
    ctx.set((all) => [...all, { id: rid(), b: b.id, d: ctx.today, v: { n: length }, at: Date.now() }]);
    ctx.say(`${b.title}: time's up.`);
    try { const a = new AudioContext(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(a.currentTime + 0.6); } catch { /* no sound */ }
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* fine */ }
  }, [left, running]); // eslint-disable-line react-hooks/exhaustive-deps
  const todayMin = ctx.recs.filter((r) => r.b === b.id && r.d === ctx.today).reduce((n, r) => n + (Number(r.v.n) || 0), 0);
  const secs = left ?? length * 60;
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] font-bold text-[var(--mk-sub)]">{fmt(todayMin)} min today</span>} />
    <p className="text-center text-[40px] font-black tabular-nums leading-tight text-[var(--mk-a)]" aria-live="polite">{String(Math.floor(secs / 60)).padStart(2, "0")}:{String(secs % 60).padStart(2, "0")}</p>
    <div className="mt-2 flex flex-wrap justify-center gap-1.5">{(b.minutes ?? []).map((m) => <button key={m} type="button" disabled={running} onClick={() => { setLength(m); setLeft(null); }} className={m === length ? btnA : btnS}>{m} min</button>)}</div>
    <div className="mt-2 flex justify-center gap-2">
      <button type="button" className={btnA} onClick={() => { if (left === null || left === 0) setLeft(length * 60); setRunning(!running); }} data-testid="maker-timer-start">{running ? <><Pause className="h-4 w-4" />Pause</> : <><Play className="h-4 w-4" />Start</>}</button>
      <button type="button" className={btnG} onClick={() => { setRunning(false); setLeft(null); }}><RotateCcw className="h-4 w-4" />Reset</button></div>
  </section>;
}

/* ——— Countdown ——— */
function Countdown({ b, ctx }: { b: Block; ctx: Ctx }) {
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState(""); const [date, setDate] = useState("");
  const own = ctx.recs.filter((r) => r.b === b.id).map((r) => ({ label: String(r.v.label ?? ""), date: String(r.v.date ?? ""), id: r.id }));
  const all = [...(b.events ?? []).map((e) => ({ ...e, id: "" })), ...own].filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date)).map((e) => ({ ...e, left: Math.round((Date.parse(`${e.date}T12:00:00Z`) - Date.parse(`${ctx.today}T12:00:00Z`)) / 86_400_000) })).sort((x, y) => (x.left < 0 ? 1e6 : x.left) - (y.left < 0 ? 1e6 : y.left));
  const next = all[0];
  return <section className={`${box} p-3`}>
    <Title b={b} right={<button type="button" className={btnS} onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" />Add</button>} />
    {adding && <form className="mb-2 grid gap-2 sm:grid-cols-[1fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); if (!label.trim() || !date) return; ctx.set((x) => [...x, { id: rid(), b: b.id, v: { label: label.trim().slice(0, 40), date }, at: Date.now() }]); setLabel(""); setDate(""); setAdding(false); }}>
      <input className={inp} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="What" aria-label="What" /><input className={inp} type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" /><button type="submit" className={btnA}>Add</button></form>}
    {next ? <div className="rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-4 py-3 text-center"><b className="block text-[34px] font-black leading-none text-[var(--mk-a)]">{next.left < 0 ? "Done" : next.left}</b><span className="text-[13px] text-[var(--mk-sub)]">{next.left === 1 ? "day" : next.left < 0 ? "" : "days"} until {next.label} · {shortDay(next.date)}</span></div>
      : <p className="text-[13px] text-[var(--mk-sub)]">Add a day to count down to.</p>}
    {all.length > 1 && <ul className="mt-2">{all.slice(1, 6).map((e, i) => <li key={i} className="flex items-center gap-2 border-t border-[var(--mk-line)] py-2 text-[13px]"><span className="min-w-0 flex-1 truncate">{e.label}</span><b className="text-[var(--mk-a)]">{e.left < 0 ? "Done" : `${e.left} days`}</b>
      {e.id && <button type="button" className={btnG} aria-label={`Remove ${e.label}`} onClick={() => ctx.set((x) => x.filter((r) => r.id !== e.id))}><X className="h-3.5 w-3.5" /></button>}</li>)}</ul>}
  </section>;
}

/* ——— Chart ——— */
function Chart({ b, ctx }: { b: Block; ctx: Ctx }) {
  const bars = chartBars(b, ctx.flat, ctx.recs, ctx.today);
  const max = Math.max(1, ...bars.map((x) => x.value));
  const total = bars.reduce((n, x) => n + x.value, 0);
  return <section className={`${box} p-3`}>
    <Title b={b} right={<b className="text-[13px] text-[var(--mk-a)]">{fmt(total)}</b>} />
    {!bars.length ? <p className="text-[13px] text-[var(--mk-sub)]">Pick what to chart in its settings.</p>
      : <div className="flex h-28 items-end gap-1.5">{bars.map((x, i) => <span key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1"><span className="text-[10px] font-bold text-[var(--mk-sub)]">{x.value ? fmt(x.value) : ""}</span>
        <i className={`block w-full rounded-t-[5px] ${i === bars.length - 1 && x.label === "Today" ? "bg-[var(--mk-a)]" : "bg-[color-mix(in_srgb,var(--mk-a)_45%,transparent)]"}`} style={{ height: `${Math.max(3, (x.value / max) * 80)}px` }} /><span className="w-full truncate text-center text-[10px] text-[var(--mk-sub)]">{x.label}</span></span>)}</div>}
  </section>;
}

/* ——— Cards ——— */
function Cards({ b, ctx }: { b: Block; ctx: Ctx }) {
  const cards = b.cards ?? [];
  const daily = useMemo(() => { let h = 0; for (const c of `${ctx.today}${b.id}`) h = (h * 31 + c.charCodeAt(0)) >>> 0; return cards.length ? h % cards.length : 0; }, [ctx.today, b.id, cards.length]);
  const [i, setI] = useState(daily);
  const [open, setOpen] = useState(false);
  const c = cards[Math.min(i, cards.length - 1)];
  const favId = `f-${b.id}-${i}`;
  const fav = ctx.recs.some((r) => r.id === favId);
  if (!c) return <section className={`${box} p-3`}><Title b={b} /><p className="text-[13px] text-[var(--mk-sub)]">No cards yet.</p></section>;
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] text-[var(--mk-sub)]">{i + 1} of {cards.length}</span>} />
    <button type="button" onClick={() => setOpen(!open)} className="flex min-h-[7rem] w-full flex-col items-center justify-center rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-4 py-5 text-center">
      <b className="text-[17px] font-extrabold leading-snug">{c.t}</b>{c.a && (open ? <span className="mt-2 text-[14px] text-[var(--mk-sub)]">{c.a}</span> : <span className="mt-2 text-[12px] font-bold text-[var(--mk-a)]">Tap to show</span>)}</button>
    <div className="mt-2 flex gap-1.5"><button type="button" className={btnG} onClick={() => { setI((i - 1 + cards.length) % cards.length); setOpen(false); }} aria-label="Back"><ChevronLeft className="h-4 w-4" /></button>
      <button type="button" className={btnS} onClick={() => { setI(Math.floor(Math.random() * cards.length)); setOpen(false); }}><Shuffle className="h-4 w-4" />Shuffle</button>
      <button type="button" className={btnG} aria-pressed={fav} onClick={() => ctx.set((all) => (fav ? all.filter((r) => r.id !== favId) : [...all, { id: favId, b: b.id, v: { fav: true }, at: Date.now() }]))} aria-label="Favorite"><Star className={`h-4 w-4 ${fav ? "fill-[var(--mk-a)] text-[var(--mk-a)]" : ""}`} /></button>
      <button type="button" className={`${btnA} ml-auto`} onClick={() => { setI((i + 1) % cards.length); setOpen(false); }}>Next<ChevronRight className="h-4 w-4" /></button></div>
  </section>;
}

/* ——— Quiz ——— */
function Quiz({ b, ctx }: { b: Block; ctx: Ctx }) {
  const qs = b.questions ?? [];
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const best = Number(ctx.recs.find((r) => r.id === `q-${b.id}`)?.v.n) || 0;
  const finished = i >= qs.length;
  const finish = (s: number) => { if (s > best) ctx.set((all) => [...all.filter((r) => r.id !== `q-${b.id}`), { id: `q-${b.id}`, b: b.id, v: { n: s }, at: Date.now() }]); };
  if (!qs.length) return <section className={`${box} p-3`}><Title b={b} /><p className="text-[13px] text-[var(--mk-sub)]">No questions yet.</p></section>;
  const q = qs[i];
  return <section className={`${box} p-3`}>
    <Title b={b} right={<span className="text-[12px] text-[var(--mk-sub)]">Best {best} of {qs.length}</span>} />
    {finished ? <div className="rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-4 py-5 text-center"><b className="block text-[30px] font-black text-[var(--mk-a)]">{score} of {qs.length}</b><span className="text-[13px] text-[var(--mk-sub)]">{score === qs.length ? "Every one right." : "Nice work. Try again to beat it."}</span>
      <button type="button" className={`${btnA} mt-3`} onClick={() => { setI(0); setScore(0); setPicked(null); }}><RotateCcw className="h-4 w-4" />Again</button></div>
      : <>
        <p className="mb-1 text-[11.5px] font-bold text-[var(--mk-sub)]">Question {i + 1} of {qs.length}</p>
        <p className="mb-2 text-[16px] font-extrabold leading-snug">{q.q}</p>
        <div className="space-y-1.5">{q.choices.map((c, k) => { const right = picked !== null && k === q.answer; const wrong = picked === k && k !== q.answer;
          return <button key={k} type="button" disabled={picked !== null} onClick={() => { setPicked(k); if (k === q.answer) setScore((s) => s + 1); }}
            className={`flex min-h-11 w-full items-center rounded-[calc(var(--mk-r)*0.6)] border px-3 text-left text-[14px] font-semibold ${right ? "border-emerald-500 bg-emerald-50 text-emerald-800" : wrong ? "border-rose-400 bg-rose-50 text-rose-700" : "border-[var(--mk-line)] bg-[var(--mk-tint)]"}`}>{c}</button>; })}</div>
        {picked !== null && <button type="button" className={`${btnA} mt-2`} onClick={() => { const s = score; if (i + 1 >= qs.length) finish(s); setI(i + 1); setPicked(null); }}>{i + 1 >= qs.length ? "See my score" : "Next"}<ChevronRight className="h-4 w-4" /></button>}
      </>}
  </section>;
}

/* ——— Notes ——— */
function Notes({ b, ctx }: { b: Block; ctx: Ctx }) {
  const id = `n-${b.id}`;
  const saved = String(ctx.recs.find((r) => r.id === id)?.v.text ?? "");
  const [text, setText] = useState(saved);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => { setText(saved); }, [saved]);
  const change = (v: string) => { setText(v); window.clearTimeout(t.current); t.current = window.setTimeout(() => ctx.set((all) => [...all.filter((r) => r.id !== id), { id, b: b.id, v: { text: v.slice(0, 20000) }, at: Date.now() }]), 500); };
  return <section className={`${box} p-3`}><Title b={b} />
    <textarea value={text} onChange={(e) => change(e.target.value)} rows={5} placeholder={b.prompt || "Write here…"} aria-label={b.title} className={`${inp} min-h-[8rem] py-2 leading-relaxed`} /></section>;
}

/* ——— Calculator ——— */
function CalcBlock({ b, ctx }: { b: Block; ctx: Ctx }) {
  const id = `k-${b.id}`;
  const saved = ctx.recs.find((r) => r.id === id)?.v ?? {};
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(saved).map(([k, x]) => [k, String(x)])));
  const vars = Object.fromEntries((b.inputs ?? []).map((x) => [x.key, Number(v[x.key]) || 0]));
  const result = calc(b.formula ?? "", vars);
  const keep = (next: Record<string, string>) => { setV(next); ctx.set((all) => [...all.filter((r) => r.id !== id), { id, b: b.id, v: Object.fromEntries(Object.entries(next).filter(([, x]) => x !== "").map(([k, x]) => [k, Number(x) || 0])), at: Date.now() }]); };
  return <section className={`${box} p-3`}><Title b={b} />
    <div className="grid gap-2 sm:grid-cols-2">{(b.inputs ?? []).map((x) => <label key={x.key} className="text-[12.5px] font-bold text-[var(--mk-sub)]">{x.label}{x.unit ? ` (${x.unit})` : ""}
      <input className={`${inp} mt-1`} inputMode="decimal" value={v[x.key] ?? ""} onChange={(e) => keep({ ...v, [x.key]: e.target.value })} /></label>)}</div>
    <div className="mt-3 flex items-baseline justify-between rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-4 py-3"><span className="text-[13px] font-bold text-[var(--mk-sub)]">{b.resultLabel || "Result"}</span>
      <b className="text-[26px] font-black text-[var(--mk-a)]" data-testid="maker-calc-result">{result === null ? "—" : b.resultUnit === "$" ? money(result) : `${fmt(result)}${b.resultUnit ? ` ${b.resultUnit}` : ""}`}</b></div>
  </section>;
}

/* ——— Links ——— */
function Links({ b }: { b: Block }) {
  const open = (url: string) => (isNativeApp() ? openOutside(url) : window.open(url, "_blank", "noopener"));
  return <section className={`${box} p-3`}><Title b={b} />
    {!(b.links?.length) ? <p className="text-[13px] text-[var(--mk-sub)]">Add links in its settings.</p>
      : <div className="flex flex-wrap gap-1.5">{b.links!.map((l, i) => <button key={i} type="button" className={btnS} onClick={() => open(l.url)}>{l.label}<ArrowRight className="h-4 w-4" /></button>)}</div>}</section>;
}

/* ——— Plugs: clock, stopwatch, dice, picker ——— */
function ClockBlock({ b }: { b: Block }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(t); }, []);
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", ...(b.clockStyle !== "date" ? { second: "2-digit" } : {}), ...(b.zone ? { timeZone: b.zone } : {}) };
  let time = "", date = "";
  try { time = now.toLocaleTimeString("en-US", opts); date = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", ...(b.zone ? { timeZone: b.zone } : {}) }); } catch { time = now.toLocaleTimeString("en-US"); }
  return <section className={`${box} flex h-full flex-col justify-center p-3 text-center`} data-testid="maker-clock">
    {b.title && <p className="truncate text-[12.5px] font-bold text-[var(--mk-sub)]">{b.title}</p>}
    <b className={`font-black tabular-nums leading-tight text-[var(--mk-a)] ${b.clockStyle === "big" ? "text-[clamp(32px,8vw,64px)]" : "text-[30px]"}`}>{time}</b>
    {(b.clockStyle === "date" || b.clockStyle === "big") && <span className="text-[13px] text-[var(--mk-sub)]">{date}</span>}
  </section>;
}

function StopwatchBlock({ b }: { b: Block }) {
  const [ms, setMs] = useState(0);
  const [run, setRun] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const base = useRef(0);
  useEffect(() => { if (!run) return; base.current = Date.now() - ms; const t = window.setInterval(() => setMs(Date.now() - base.current), 50); return () => window.clearInterval(t); }, [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = (v: number) => `${String(Math.floor(v / 60000)).padStart(2, "0")}:${String(Math.floor(v / 1000) % 60).padStart(2, "0")}.${String(Math.floor(v / 100) % 10)}`;
  return <section className={`${box} h-full p-3`} data-testid="maker-stopwatch"><Title b={b} />
    <p className="text-center text-[34px] font-black tabular-nums text-[var(--mk-a)]">{show(ms)}</p>
    <div className="mt-1 flex justify-center gap-2"><button type="button" className={btnA} onClick={() => setRun(!run)}>{run ? <><Pause className="h-4 w-4" />Pause</> : <><Play className="h-4 w-4" />Start</>}</button>
      <button type="button" className={btnS} disabled={!run} onClick={() => setLaps((l) => [ms, ...l].slice(0, 20))}>Lap</button>
      <button type="button" className={btnG} onClick={() => { setRun(false); setMs(0); setLaps([]); }}><RotateCcw className="h-4 w-4" />Reset</button></div>
    {laps.length > 0 && <ol className="mt-2 max-h-28 overflow-auto text-[12.5px]">{laps.map((l, i) => <li key={i} className="flex justify-between border-t border-[var(--mk-line)] py-1"><span className="text-[var(--mk-sub)]">Lap {laps.length - i}</span><b className="tabular-nums">{show(l)}</b></li>)}</ol>}
  </section>;
}

function DiceBlock({ b }: { b: Block }) {
  const sides = b.sides ?? 6, count = b.count ?? 1;
  const [vals, setVals] = useState<number[]>(() => Array.from({ length: count }, () => 1));
  const [rolling, setRolling] = useState(false);
  useEffect(() => { setVals(Array.from({ length: count }, () => 1)); }, [count]);
  const roll = () => {
    setRolling(true);
    let n = 0;
    const t = window.setInterval(() => { setVals(Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides))); if (++n >= 8) { window.clearInterval(t); setRolling(false); } }, 70);
  };
  const total = vals.reduce((a, v) => a + v, 0);
  return <section className={`${box} flex h-full flex-col p-3`} data-testid="maker-dice"><Title b={b} right={count > 1 ? <span className="text-[12px] font-bold text-[var(--mk-sub)]">Total {total}</span> : undefined} />
    <div className="flex flex-1 flex-wrap items-center justify-center gap-2">{vals.map((v, i) => <span key={i} className={`grid h-14 w-14 place-items-center rounded-[calc(var(--mk-r)*0.7)] border-2 border-[var(--mk-a)] bg-[var(--mk-card)] text-[24px] font-black text-[var(--mk-a)] ${rolling ? "animate-pulse" : ""}`}>{v}</span>)}</div>
    <button type="button" className={`${btnA} mt-2 w-full`} onClick={roll} disabled={rolling}><Shuffle className="h-4 w-4" />Roll</button>
  </section>;
}

function PickerBlock({ b }: { b: Block }) {
  const items = b.items ?? [];
  const [i, setI] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const spin = () => {
    if (!items.length) return;
    setSpinning(true);
    let n = 0; const stop = 10 + Math.floor(Math.random() * items.length);
    const t = window.setInterval(() => { setI((x) => ((x ?? 0) + 1) % items.length); if (++n >= stop) { window.clearInterval(t); setSpinning(false); } }, 80);
  };
  return <section className={`${box} flex h-full flex-col p-3`} data-testid="maker-picker"><Title b={b} />
    <div className={`flex flex-1 items-center justify-center rounded-[calc(var(--mk-r)*0.8)] bg-[var(--mk-soft)] px-3 py-4 text-center ${spinning ? "" : ""}`}>
      <b className={`text-[22px] font-black leading-tight ${i === null ? "text-[var(--mk-sub)]" : "text-[var(--mk-a)]"}`}>{i === null ? "Tap Spin" : items[i]}</b></div>
    <button type="button" className={`${btnA} mt-2 w-full`} onClick={spin} disabled={spinning || !items.length}><Shuffle className="h-4 w-4" />{spinning ? "Spinning…" : "Spin"}</button>
  </section>;
}
