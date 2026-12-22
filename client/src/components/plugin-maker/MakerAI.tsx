// Plugin Maker as the owner wants it (Dec 22, 2026: "make it strictly 4, that uses smart AI, listens to commands and
// only can be used for creating plugins, add plugs either on the side of the chat or within"): say or type what you
// want and Ari builds it (server/pluginMakerAI.ts); change anything by asking, or by hand. Beside the chat are the
// plugs (shared/plugs.ts, hundreds of them: timers, calendars, word boxes, trackers…); Ari suggests some in the chat
// too. On the plugin, any plug can be dragged and sized to anything, and given its own color, background, type, size
// and corners. Everything made is settings, never code.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, Copy, Eye, Loader2, Mic, MicOff, Plus, Search, ShieldCheck, Sparkles, Store, Trash2, Undo2, X } from "lucide-react";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { listen, voiceSupport, type Listening } from "@/lib/voice";
import {
  BLOCK_INFO, GRID_COLS, PLUG_FONTS, PLUG_SIZES, cleanSpec, fromTemplate, settle,
  type Block, type MakerRecord, type MakerSpec, type PlugLook, type PlugPos,
} from "@shared/pluginMaker";
import { PLUGS, PLUG_CATS, addPlug, plugById, searchPlugs, type PlugCat, type PlugDef } from "@shared/plugs";
import MakerRun, { type SetRecords } from "./MakerRun";
import { BlockSettings, Sell, Tile, type Api, type Listed } from "./MakerApp";

const ink = "text-[#232139]";
const card = "rounded-[1.25rem] border border-[#e7e8f0] bg-white shadow-[0_6px_22px_#17152b08]";
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-500";
const primary = `${btn} bg-[#6e5ae0] text-white hover:bg-[#5948c8]`;
const soft = `${btn} bg-violet-50 text-violet-700 hover:bg-violet-100`;
const plain = `${btn} border border-slate-200 bg-white text-slate-600 hover:bg-slate-50`;
const field = "block min-h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100";
const lbl = "mb-1 block text-[11px] font-extrabold uppercase tracking-[.12em] text-slate-500";

type Msg = { role: "user" | "ari"; text: string; plugs?: string[]; error?: boolean };
const SWATCHES = ["#6e5ae0", "#2563eb", "#0e7490", "#15803d", "#65a30d", "#ca8a04", "#ea580c", "#dc2626", "#be185d", "#9333ea", "#334155", "#111827"];
const BACKS = ["#ffffff", "#f8fafc", "#f5f3ff", "#eff6ff", "#ecfeff", "#f0fdf4", "#fefce8", "#fff7ed", "#fef2f2", "#fdf2f8", "#1f2937", "#17152b"];
const IDEAS = ["A plant care plugin that reminds me to water", "A savings jar for a trip", "A workout tracker with a timer", "A chore chart for my kids", "A study timer with flashcards", "A party countdown with a guest list"];
const chatKey = (id: string) => `maker-chat-${id}`;

export default function MakerAI({ spec, save, records, setRecords, today, say, api, plugins, openPlugin, newPlugin, removePlugin, got, openGot, isAdmin, openCheck, me, setMe, listedId, listed, onListed, native, student }: {
  spec: MakerSpec; save: (s: MakerSpec) => void; records: MakerRecord[]; setRecords: SetRecords; today: string; say: (m: string) => void; api: Api;
  plugins: MakerSpec[]; openPlugin: (id: string) => void; newPlugin: (s?: MakerSpec) => void; removePlugin: (id: string) => void;
  got: Array<{ id: string; handle: string; def: any }>; openGot: (id: string) => void; isAdmin: boolean; openCheck: () => void;
  me: { handle: string } | null | undefined; setMe: (m: { handle: string } | null) => void; listedId?: string; listed?: Listed; onListed: (id: string) => void; native: boolean; student: boolean;
}) {
  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem(chatKey(spec.id)) || "[]"); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem(chatKey(spec.id), JSON.stringify(msgs.slice(-40))); } catch { /* this visit */ } }, [msgs, spec.id]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState<"ari" | "plugs">("ari");
  const [phone, setPhone] = useState<"ari" | "plugs" | "plugin">("ari");
  const [sel, setSel] = useState<string | null>(null);
  const [trying, setTrying] = useState(false);
  const [selling, setSelling] = useState(false);
  const [mine, setMine] = useState(false);
  const history = useRef<MakerSpec[]>([]);
  const change = (next: MakerSpec) => { history.current = [...history.current.slice(-39), spec]; save(next); };
  const undo = () => { const prev = history.current.pop(); if (prev) save(prev); };
  const block = spec.blocks.find((b) => b.id === sel) ?? null;
  const setBlock = (b: Block) => change({ ...spec, blocks: spec.blocks.map((x) => (x.id === b.id ? b : x)) });
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length, busy]);

  const ask = async (words: string) => {
    const said = words.trim();
    if (!said || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: said }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await api<{ reply: string; spec: unknown; plugs: string[] }>("/api/plugin-maker/ai", "POST", { messages: next.filter((m) => !m.error).map(({ role, text: t }) => ({ role, text: t })), spec });
      if (r.spec) change(cleanSpec({ ...(r.spec as object), id: spec.id, createdAt: spec.createdAt }));
      setMsgs((m) => [...m, { role: "ari", text: r.reply, plugs: r.plugs }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "ari", text: e?.message || "That didn't work. Try again, or add plugs by hand.", error: true }]);
    } finally { setBusy(false); }
  };

  // Talking to Ari: the words fill the box as they come, and go once you stop.
  const [hearing, setHearing] = useState<Listening | null>(null);
  const canTalk = useMemo(() => voiceSupport() !== "", []);
  const talk = async () => {
    if (hearing) { hearing.stop(); return; }
    const l = await listen((words, final) => { setText(words); if (final) void ask(words); }, (why) => { setHearing(null); if (why === "denied") say("Turn on the microphone for this app to talk to Ari."); });
    setHearing(l);
  };

  const plugIn = (p: PlugDef) => {
    if (spec.blocks.length >= 60) { say("A plugin can hold up to 60 plugs."); return; }
    const r = addPlug(spec, p);
    change(cleanSpec(r.spec));
    setSel(r.id); setPhone("plugin");
    say(`Added ${p.name}. Drag it to move it, or pull its corner to size it.`);
  };
  // Moving or sizing a plug pushes anything it now covers down, so plugs never sit on each other.
  const place = (id: string, pos: PlugPos) => change({ ...spec, blocks: settle(spec.blocks.map((b) => (b.id === id ? { ...b, pos } : b)), id) });
  const toFree = () => change(cleanSpec({ ...spec, layout: "free" }));

  const chat = <div className="flex h-full min-h-[24rem] flex-col" data-testid="maker-chat">
    <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
      {!msgs.length && <div className="rounded-2xl bg-[#f4f2fd] p-3.5 text-sm text-[#232139]">
        <b className="block">Hi, I'm Ari.</b>Tell me the plugin you want, and I'll build it. Then ask me to change anything: "make it blue", "add a timer", "make the list bigger".
        <div className="mt-2.5 flex flex-wrap gap-1.5">{IDEAS.map((i) => <button key={i} type="button" onClick={() => void ask(i)} className="rounded-full border border-violet-200 bg-white px-3 py-1.5 text-left text-xs font-bold text-violet-700">{i}</button>)}</div>
      </div>}
      {msgs.map((m, i) => <div key={i} className={m.role === "user" ? "ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-[#232139] px-3.5 py-2.5 text-sm text-white" : `max-w-[92%] rounded-2xl rounded-bl-md px-3.5 py-2.5 text-sm ${m.error ? "bg-rose-50 text-rose-800" : "bg-[#f4f2fd] text-[#232139]"}`}>
        {m.text}
        {!!m.plugs?.length && <div className="mt-2 flex flex-wrap gap-1.5" data-testid="maker-chat-plugs">{m.plugs.map((id) => { const p = plugById(id); if (!p) return null; const I = kitIcon(p.icon); return <button key={id} type="button" onClick={() => plugIn(p)}
          className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-white px-2.5 py-1 text-xs font-bold text-violet-700"><I className="h-3.5 w-3.5" aria-hidden /><Plus className="h-3 w-3" />{p.name}</button>; })}</div>}
      </div>)}
      {busy && <div className="flex w-max items-center gap-2 rounded-2xl bg-[#f4f2fd] px-3.5 py-2.5 text-sm text-violet-700"><Loader2 className="h-4 w-4 animate-spin" />Building…</div>}
      <div ref={end} />
    </div>
    <form className="mt-2 flex items-end gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 focus-within:border-violet-400" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} placeholder={hearing ? "Listening…" : "Tell Ari what to make or change"} aria-label="Tell Ari what to make or change"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text); } }}
        className="max-h-32 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-slate-800 outline-none" data-testid="maker-ask" />
      {canTalk && <button type="button" onClick={() => void talk()} aria-label={hearing ? "Stop listening" : "Talk to Ari"} aria-pressed={!!hearing}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${hearing ? "bg-rose-500 text-white" : "bg-violet-50 text-violet-700"}`} data-testid="maker-mic">{hearing ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}</button>}
      <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#6e5ae0] text-white disabled:opacity-40" data-testid="maker-send"><ArrowUp className="h-5 w-5" /></button>
    </form>
    <p className="mt-1.5 px-1 text-[11px] text-slate-400">Ari only builds plugins. What it makes is settings, never code.</p>
  </div>;

  const plugs = <PlugShelf add={plugIn} />;

  if (trying) return <div className="space-y-3" data-testid="maker-trying"><button type="button" className={plain} onClick={() => setTrying(false)}><X className="h-4 w-4" />Back to making it</button>
    <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say} /></div>;

  return <div className="space-y-4" data-testid="maker-ai">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0"><p className="mb-1.5 text-xs font-extrabold uppercase tracking-[.2em] text-[#7869d7]">Plugin Maker</p>
        <h1 className={`text-3xl font-black tracking-tight ${ink}`}>Describe your plugin<span className="text-[#7866e1]">.</span></h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">Say or type what you want and Ari builds it. Change anything by asking, or add plugs and drag and size them yourself.</p></div>
      <div className="flex flex-wrap gap-1.5">
        <div className="relative"><button type="button" className={plain} onClick={() => setMine(!mine)} aria-expanded={mine} data-testid="maker-mine"><Tile icon={spec.icon} color={spec.theme.accent} size={22} /><span className="max-w-[9rem] truncate">{spec.name}</span><ChevronDown className="h-4 w-4" /></button>
          {mine && <><div className="fixed inset-0 z-40" onClick={() => setMine(false)} /><div className="absolute right-0 z-50 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
            <button type="button" className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-bold text-violet-700 hover:bg-violet-50" onClick={() => { setMine(false); newPlugin(); }} data-testid="maker-new"><Plus className="h-4 w-4" />New plugin</button>
            <p className="px-2.5 pb-1 pt-2 text-[11px] font-extrabold uppercase tracking-[.12em] text-slate-400">Yours</p>
            <div className="max-h-64 overflow-y-auto">{plugins.map((p) => <div key={p.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 ${p.id === spec.id ? "bg-slate-50" : ""}`}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => { setMine(false); openPlugin(p.id); }}><Tile icon={p.icon} color={p.theme.accent} size={24} /><span className="truncate font-semibold text-slate-800">{p.name}</span></button>
              <button type="button" aria-label={`Delete ${p.name}`} className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600" onClick={() => { if (window.confirm(`Delete ${p.name} and everything in it?`)) { setMine(false); removePlugin(p.id); } }}><Trash2 className="h-4 w-4" /></button></div>)}</div>
            {got.length > 0 && <><p className="px-2.5 pb-1 pt-2 text-[11px] font-extrabold uppercase tracking-[.12em] text-slate-400">From the Plugin Store</p>
              {got.map((g) => <button key={g.id} type="button" className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => { setMine(false); openGot(g.id); }}><Tile icon={g.def.maker?.icon ?? "Sparkles"} color={g.def.maker?.theme?.accent ?? "#6e5ae0"} size={24} /><span className="truncate">{g.def.name}</span></button>)}</>}
          </div></>}
        </div>
        <button type="button" className={`${plain} px-2.5`} onClick={undo} disabled={!history.current.length} aria-label="Undo"><Undo2 className="h-4 w-4" /></button>
        <button type="button" className={plain} onClick={() => setTrying(true)} data-testid="maker-try"><Eye className="h-4 w-4" />Try it</button>
        {isAdmin && <button type="button" className={soft} onClick={openCheck} data-testid="maker-check-open"><ShieldCheck className="h-4 w-4" />To check</button>}
        {!student && <button type="button" className={primary} onClick={() => setSelling(true)} data-testid="maker-sell-open"><Store className="h-4 w-4" />Price & submit</button>}
      </div>
    </header>

    {/* Phone: Ari, the plugs and the plugin are three tabs. */}
    <div role="tablist" className="flex gap-1 rounded-2xl bg-slate-100 p-1 lg:hidden">{([["ari", "Ari"], ["plugs", `Plugs · ${PLUGS.length}`], ["plugin", "Your plugin"]] as const).map(([k, l]) =>
      <button key={k} type="button" role="tab" aria-selected={phone === k} onClick={() => setPhone(k)} className={`min-h-10 flex-1 rounded-xl text-sm font-bold ${phone === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`} data-testid={`maker-phone-${k}`}>{l}</button>)}</div>

    <div className="grid gap-4 lg:grid-cols-[23rem_minmax(0,1fr)]">
      <aside className={`${card} p-3 lg:sticky lg:top-3 lg:flex lg:h-[calc(100vh-9rem)] lg:flex-col ${phone === "plugin" ? "hidden lg:flex" : ""}`}>
        <div role="tablist" className="mb-3 hidden gap-1 rounded-xl bg-slate-100 p-1 lg:flex">{([["ari", "Ari"], ["plugs", `Plugs · ${PLUGS.length}`]] as const).map(([k, l]) =>
          <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)} className={`min-h-9 flex-1 rounded-lg text-sm font-bold ${side === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`} data-testid={`maker-side-${k}`}>{l}</button>)}</div>
        <div className="min-h-0 flex-1">
          <div className={`h-full ${side === "ari" ? "lg:block" : "lg:hidden"} ${phone === "ari" ? "block" : "hidden"}`}>{chat}</div>
          <div className={`h-full ${side === "plugs" ? "lg:block" : "lg:hidden"} ${phone === "plugs" ? "block" : "hidden"}`}>{plugs}</div>
        </div>
      </aside>
      <section className={`min-w-0 space-y-3 ${phone === "plugin" ? "" : "hidden lg:block"}`}>
        {spec.layout !== "free" && spec.blocks.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">This one was made the older way.<button type="button" className="font-bold underline" onClick={toFree}>Switch it to plugs</button>to move and size anything.</div>}
        {block && <PlugPanel b={block} spec={spec} set={setBlock} place={place} close={() => setSel(null)}
          remove={() => { change({ ...spec, blocks: spec.blocks.filter((x) => x.id !== block.id) }); setSel(null); }}
          dupe={() => { const c = { ...JSON.parse(JSON.stringify(block)), id: `${block.type.slice(0, 4)}${Math.random().toString(36).slice(2, 9)}`.slice(0, 16) }; delete c.pos; const s2 = cleanSpec({ ...spec, blocks: [...spec.blocks, c] }); change(s2); setSel(c.id); }}
          askAbout={() => { setText(`Change the ${block.title || BLOCK_INFO[block.type].name}: `); setSide("ari"); setPhone("ari"); }} />}
        <div className="rounded-[1.25rem] border border-[#ececf2] bg-[#fbfbfe] p-2 sm:p-3" data-testid="maker-canvas">
          <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say} edit={{ selected: sel, onSelect: setSel, onPlace: place }} />
        </div>
      </section>
    </div>

    {selling && <div className="kb-sheet fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-2 sm:items-center" onClick={() => setSelling(false)}>
      <div role="dialog" aria-modal="true" aria-label="Price and submit" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2"><h2 className={`flex-1 text-xl font-black ${ink}`}>Price & submit</h2><button type="button" className={`${plain} px-2.5`} onClick={() => setSelling(false)} aria-label="Close"><X className="h-4 w-4" /></button></div>
        <Sell spec={spec} api={api} me={me} setMe={setMe} listedId={listedId} listed={listed} onListed={onListed} say={say} native={native} />
      </div></div>}
  </div>;
}

/** The plugs beside the chat: every one, by group, with a search. */
function PlugShelf({ add }: { add: (p: PlugDef) => void }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<PlugCat | "All">("All");
  const list = searchPlugs(q, cat);
  return <div className="flex h-full flex-col" data-testid="maker-plugs">
    <label className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className={`${field} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${PLUGS.length} plugs`} aria-label="Search plugs" /></label>
    <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">{(["All", ...PLUG_CATS] as const).map((c) => <button key={c} type="button" onClick={() => setCat(c)} aria-pressed={cat === c}
      className={`min-h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold ${cat === c ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-600"}`}>{c}</button>)}</div>
    <div className="mt-2 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-2">
      {list.map((p) => { const I = kitIcon(p.icon); return <button key={p.id} type="button" onClick={() => add(p)} title={BLOCK_INFO[p.block.type].line}
        className="flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-2 py-2 text-left hover:border-violet-300 hover:bg-violet-50" data-testid="maker-plug-option">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-700"><I className="h-4 w-4" aria-hidden /></span>
        <span className="min-w-0"><span className="block truncate text-[12.5px] font-bold text-slate-800">{p.name}</span><span className="block truncate text-[10.5px] text-slate-400">{BLOCK_INFO[p.block.type].name}</span></span></button>; })}
      {!list.length && <p className="col-span-full py-6 text-center text-sm text-slate-500">No plug matches. Ask Ari for it instead.</p>}
    </div>
  </div>;
}

/** A picked plug: its look, its size, its settings, and asking Ari about it. */
function PlugPanel({ b, spec, set, place, close, remove, dupe, askAbout }: { b: Block; spec: MakerSpec; set: (b: Block) => void; place: (id: string, pos: PlugPos) => void; close: () => void; remove: () => void; dupe: () => void; askAbout: () => void }) {
  const [tab, setTab] = useState<"look" | "size" | "settings">("look");
  const look = b.look ?? {};
  const setLook = (patch: Partial<PlugLook>) => { const next = { ...look, ...patch }; for (const k of Object.keys(next) as (keyof PlugLook)[]) if (next[k] === undefined) delete next[k]; set({ ...b, look: Object.keys(next).length ? next : undefined }); };
  const pos = b.pos ?? { x: 0, y: 0, w: 6, h: 10 };
  const setPos = (patch: Partial<PlugPos>) => { const p = { ...pos, ...patch }; p.w = Math.min(GRID_COLS - p.x, Math.max(1, p.w)); p.h = Math.min(80, Math.max(2, p.h)); place(b.id, p); };
  const I = kitIcon(BLOCK_INFO[b.type].icon);
  const chip = (on: boolean) => `min-h-8 rounded-lg px-2.5 text-xs font-bold ${on ? "bg-[#232139] text-white" : "bg-slate-100 text-slate-600"}`;
  const colorRow = (label: string, list: string[], value: string | undefined, on: (c: string | undefined) => void) => <div><span className={lbl}>{label}</span><div className="flex flex-wrap items-center gap-1.5">
    <button type="button" onClick={() => on(undefined)} aria-pressed={!value} className={`h-7 rounded-lg border px-2 text-[11px] font-bold ${!value ? "border-[#232139]" : "border-slate-200"} text-slate-500`}>Theme</button>
    {list.map((c) => <button key={c} type="button" aria-label={c} aria-pressed={value === c} onClick={() => on(c)} className={`h-7 w-7 rounded-lg border ${value === c ? "ring-2 ring-[#232139] ring-offset-1" : "border-slate-200"}`} style={{ background: c }} />)}
    <input type="color" value={value ?? "#6e5ae0"} onChange={(e) => on(e.target.value)} aria-label={`${label}: your own`} className="h-7 w-9 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5" /></div></div>;
  return <div className={`${card} p-3`} data-testid="maker-plug-panel">
    <div className="flex flex-wrap items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-violet-50 text-violet-700"><I className="h-4 w-4" aria-hidden /></span>
      <b className={`min-w-0 flex-1 truncate text-sm ${ink}`}>{b.title || BLOCK_INFO[b.type].name}</b>
      <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1">{([["look", "Look"], ["size", "Size"], ["settings", "Settings"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
        className={`min-h-8 rounded-lg px-2.5 text-xs font-bold ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`} data-testid={`plug-tab-${k}`}>{l}</button>)}</div>
      <button type="button" className={`${soft} min-h-8 px-2.5 text-xs`} onClick={askAbout}><Sparkles className="h-4 w-4" />Ask Ari</button>
      <button type="button" className={`${plain} min-h-8 px-2`} onClick={dupe} aria-label="Copy plug"><Copy className="h-4 w-4" /></button>
      <button type="button" className={`${plain} min-h-8 px-2 text-rose-600`} onClick={remove} aria-label="Delete plug"><Trash2 className="h-4 w-4" /></button>
      <button type="button" className={`${plain} min-h-8 px-2`} onClick={close} aria-label="Done"><Check className="h-4 w-4" /></button>
    </div>
    <div className="mt-3 max-h-[46vh] overflow-y-auto">
      {tab === "look" && <div className="grid gap-3 sm:grid-cols-2">
        {colorRow("Color", SWATCHES, look.color, (color) => setLook({ color }))}
        {colorRow("Background", BACKS, look.bg, (bg) => setLook({ bg }))}
        {colorRow("Words", ["#111827", "#334155", "#ffffff", "#6e5ae0", "#15803d", "#be185d"], look.ink, (c) => setLook({ ink: c }))}
        <div><span className={lbl}>Type</span><div className="flex flex-wrap gap-1.5"><button type="button" className={chip(!look.font)} onClick={() => setLook({ font: undefined })}>Theme</button>{(Object.keys(PLUG_FONTS) as (keyof typeof PLUG_FONTS)[]).map((f) => <button key={f} type="button" className={chip(look.font === f)} onClick={() => setLook({ font: f })}>{PLUG_FONTS[f]}</button>)}</div></div>
        <div><span className={lbl}>Words size</span><div className="flex flex-wrap gap-1.5">{(Object.keys(PLUG_SIZES) as (keyof typeof PLUG_SIZES)[]).map((z) => <button key={z} type="button" className={chip((look.size ?? "m") === z)} onClick={() => setLook({ size: z === "m" ? undefined : z })}>{PLUG_SIZES[z]}</button>)}</div></div>
        <div><span className={lbl}>Corners</span><div className="flex flex-wrap gap-1.5"><button type="button" className={chip(!look.corners)} onClick={() => setLook({ corners: undefined })}>Theme</button>{(["square", "soft", "round"] as const).map((c) => <button key={c} type="button" className={chip(look.corners === c)} onClick={() => setLook({ corners: c })}>{c[0].toUpperCase() + c.slice(1)}</button>)}
          <button type="button" className={chip(look.border === false)} onClick={() => setLook({ border: look.border === false ? undefined : false })}>No border</button></div></div>
      </div>}
      {tab === "size" && <div className="grid gap-3 sm:grid-cols-2" data-testid="plug-size-panel">
        {([["w", "Width", 1, GRID_COLS - pos.x, "columns of 12"], ["h", "Height", 2, 80, "rows"], ["x", "From the left", 0, GRID_COLS - pos.w, "columns"], ["y", "From the top", 0, 600, "rows"]] as const).map(([k, l, lo, hi, unit]) =>
          <div key={k}><span className={lbl}>{l}</span><div className="flex items-center gap-1.5">
            <button type="button" className={`${plain} min-h-9 w-9 px-0`} onClick={() => setPos({ [k]: Math.max(lo, pos[k] - 1) })} aria-label={`Less ${l}`}>−</button>
            <input type="range" min={lo} max={hi} value={pos[k]} onChange={(e) => setPos({ [k]: Number(e.target.value) })} className="min-w-0 flex-1 accent-violet-600" aria-label={l} />
            <button type="button" className={`${plain} min-h-9 w-9 px-0`} onClick={() => setPos({ [k]: Math.min(hi, pos[k] + 1) })} aria-label={`More ${l}`}>+</button>
            <span className="w-16 text-right text-xs text-slate-500">{pos[k]} {unit === "columns of 12" ? "of 12" : ""}</span></div></div>)}
        <div className="flex flex-wrap gap-1.5 sm:col-span-2">{([["Small", 4, 8], ["Half", 6, 12], ["Wide", 12, 10], ["Tall", 4, 20], ["Big", 8, 18], ["Full", 12, 24]] as const).map(([n, w, h]) =>
          <button key={n} type="button" className={chip(pos.w === Math.min(w, GRID_COLS - pos.x) && pos.h === h)} onClick={() => setPos({ x: Math.min(pos.x, GRID_COLS - w), w, h })}>{n}</button>)}</div>
        <p className="text-[11px] text-slate-400 sm:col-span-2">On a computer you can also drag a plug by its handle and pull its corner.</p>
      </div>}
      {tab === "settings" && <BlockSettings b={b} spec={spec} set={set} move={() => {}} remove={remove} dupe={dupe} />}
    </div>
  </div>;
}

/** A first plugin for someone with none: Ari's empty canvas, ready for words or plugs. */
export const blankPlugin = (): MakerSpec => cleanSpec({ ...fromTemplate(null), layout: "free", theme: { id: "violet" } });
