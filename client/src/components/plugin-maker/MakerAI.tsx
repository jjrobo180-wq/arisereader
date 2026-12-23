// Plugin Maker, rebuilt quiet and minimal like Notion (the owner, Dec 22, 2026: "the drag and drop sucks, selecting
// things suck- i want notion style minimistic plugs and builds"). A plugin is a page (PageView.tsx): its name is written
// where it stands, "/" or the + beside a line adds any of the hundreds of plugs (shared/plugs.ts), a block's handle drags
// it above, below or beside another as a column, and a click on the handle opens its menu (Ask Ari, Settings, Color,
// Duplicate, Move, Delete). Ari, the AI that only builds plugins (server/pluginMakerAI.ts), sits in a slim panel on the
// right with the plug library and a plug's settings. On the left, your plugins, like Notion's sidebar. Everything made
// is settings, never code.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, ChevronDown, ChevronsRight, Eye, Loader2, Mic, MicOff, PanelLeft, Plus, Search, ShieldCheck, Sparkles, Store, Trash2, Undo2, X } from "lucide-react";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { listen, voiceSupport, type Listening } from "@/lib/voice";
import {
  BLOCK_INFO, PAGE_BLOCKS, PLUG_FONTS, PLUG_SIZES, cleanSpec, fromTemplate, freeToPage, newText, withBlocksAt, blocksAt, allBlocks,
  type Block, type MakerRecord, type MakerSpec, type PlugLook,
} from "@shared/pluginMaker";
import { PLUGS, PLUG_CATS, addPlug, plugById, plugBlock, searchPlugs, type PlugDef } from "@shared/plugs";
import MakerRun, { type SetRecords } from "./MakerRun";
import { BGS, INKS } from "./PageView";
import { BlockSettings, Sell, Tile, type Api, type Listed } from "./MakerApp";

const ink = "text-[#37352f]";
const sub = "text-[#787774]";
const ghostBtn = "inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2 text-[13px] text-[#55534e] hover:bg-[#37352f0f] disabled:opacity-40";
const sideRow = "flex w-full min-w-0 items-center gap-2 rounded-[5px] px-2 py-[5px] text-left text-[13.5px] text-[#55534e] hover:bg-[#37352f0f]";
const lbl = "mb-1.5 block text-[11.5px] font-medium text-[#a5a29a]";

type Msg = { role: "user" | "ari"; text: string; plugs?: string[]; error?: boolean };
type Panel = "ari" | "plugs" | "settings";
const ACCENTS = ["#37352f", "#2383e2", "#6e5ae0", "#0e7490", "#448361", "#cb912f", "#d9730d", "#d44c47", "#c14c8a", "#9065b0"];
const IDEAS = ["A plant care plugin that reminds me to water", "A savings jar for a trip", "A workout tracker with a timer", "A chore chart for my kids", "A study timer with flashcards", "A party countdown with a guest list"];
const chatKey = (id: string) => `maker-chat-${id}`;
const isEmpty = (s: MakerSpec) => s.blocks.length === 0 || (s.blocks.length === 1 && s.blocks[0].type === "text" && !(s.blocks[0].text ?? "").trim());
const typingIn = (el: Element | null) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);

export default function MakerAI({ spec, save, records, setRecords, today, say, api, plugins, openPlugin, newPlugin, removePlugin, got, openGot, isAdmin, openCheck, me, setMe, listedId, listed, onListed, native, student }: {
  spec: MakerSpec; save: (s: MakerSpec) => void; records: MakerRecord[]; setRecords: SetRecords; today: string; say: (m: string) => void; api: Api;
  plugins: MakerSpec[]; openPlugin: (id: string) => void; newPlugin: (s?: MakerSpec) => void; removePlugin: (id: string) => void;
  got: Array<{ id: string; handle: string; def: any }>; openGot: (id: string) => void; isAdmin: boolean; openCheck: () => void;
  me: { handle: string } | null | undefined; setMe: (m: { handle: string } | null) => void; listedId?: string; listed?: Listed; onListed: (id: string) => void; native: boolean; student: boolean;
}) {
  // A plugin made the older ways (the free grid, columns, tabs) opens as a page, with everything in it.
  useEffect(() => { if (spec.layout !== "page") save(freeToPage(spec)); }, [spec.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem(chatKey(spec.id)) || "[]"); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem(chatKey(spec.id), JSON.stringify(msgs.slice(-40))); } catch { /* this visit */ } }, [msgs, spec.id]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(() => (typeof window !== "undefined" && window.innerWidth >= 1024 ? "ari" : null));
  // Your plugins down the left show by themselves when there's room for them and the page; the button shows or hides them.
  const shell = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1200);
  useEffect(() => { const el = shell.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); ro.observe(el); return () => ro.disconnect(); }, []);
  const [sideChoice, setSide] = useState<boolean | null>(null);
  const side = sideChoice ?? width >= 1180;
  const [sel, setSel] = useState<string | null>(null);
  const [path, setPath] = useState<string[]>([]);
  const [trying, setTrying] = useState(false);
  const [selling, setSelling] = useState(false);
  const [mine, setMine] = useState(false);
  const askBox = useRef<HTMLTextAreaElement>(null);

  // Undo: every change is a step, except typing in one place, which is one step until you pause.
  const history = useRef<MakerSpec[]>([]);
  const lastKey = useRef<{ k: string; at: number } | null>(null);
  const change = (next: MakerSpec, coalesce?: string) => {
    const now = Date.now();
    const same = coalesce && lastKey.current?.k === coalesce && now - lastKey.current.at < 1500;
    if (!same) history.current = [...history.current.slice(-59), spec];
    lastKey.current = coalesce ? { k: coalesce, at: now } : null;
    save({ ...next, updatedAt: now });
  };
  const undo = () => { const prev = history.current.pop(); lastKey.current = null; if (prev) save(prev); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typingIn(document.activeElement)) { e.preventDefault(); undo(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const okPath = blocksAt(spec.blocks, path) ? path : [];
  const setBlocks = (fn: (l: Block[]) => Block[], coalesce?: string) => change({ ...spec, blocks: withBlocksAt(spec.blocks, okPath, fn) }, coalesce);
  const flat = useMemo(() => allBlocks(spec.blocks), [spec.blocks]);
  const block = flat.find((b) => b.id === sel && !(PAGE_BLOCKS as readonly string[]).includes(b.type)) ?? null;
  const setBlock = (b: Block) => change({ ...spec, blocks: withBlocksAt(spec.blocks, okPath, (l) => l.map((x) => (x.id === b.id ? b : x))) }, `set-${b.id}`);
  const removeSel = () => { if (!block) return; setBlocks((l) => l.filter((x) => x.id !== block.id)); setSel(null); setPanel("ari"); };

  const ask = async (words: string) => {
    const said = words.trim();
    if (!said || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: said }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await api<{ reply: string; spec: unknown; plugs: string[] }>("/api/plugin-maker/ai", "POST", { messages: next.filter((m) => !m.error).map(({ role, text: t }) => ({ role, text: t })), spec });
      if (r.spec) { const got = cleanSpec({ ...(r.spec as object), id: spec.id, createdAt: spec.createdAt }); change(got.layout === "page" ? got : freeToPage(got)); setPath([]); }
      setMsgs((m) => [...m, { role: "ari", text: r.reply, plugs: r.plugs }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "ari", text: e?.message || "That didn't work. Try again, or type / on the page to add plugs.", error: true }]);
    } finally { setBusy(false); }
  };

  // Talking to Ari: the words fill the box as they come, and go once you stop.
  const [hearing, setHearing] = useState<Listening | null>(null);
  const canTalk = useMemo(() => voiceSupport() !== "", []);
  const talk = async () => {
    if (hearing) { hearing.stop(); return; }
    const l = await listen((words, final) => { setText(words); if (final) { setHearing(null); void ask(words); } }, (why) => { setHearing(null); if (why === "denied") say("Turn on the microphone for this app to talk to Ari."); });
    setHearing(l);
  };

  // A plug from the library (or one Ari suggested): under the picked block, or at the end. An empty page's first line
  // becomes the plug.
  const plugIn = (p: PlugDef) => {
    if (flat.length >= 150) { say("A plugin can hold up to 150 blocks."); return; }
    const here = blocksAt(spec.blocks, okPath) ?? spec.blocks;
    if (here.length === 1 && here[0].type === "text" && !(here[0].text ?? "").trim()) {
      const b = plugBlock(p, spec.blocks);
      setBlocks(() => [b]); setSel(b.id);
    } else if (okPath.length) {
      const b = plugBlock(p, spec.blocks);
      const after = here.some((x) => x.id === sel) ? sel : here[here.length - 1]?.id ?? null;
      setBlocks((l) => { const at = after ? l.findIndex((x) => x.id === after) + 1 : l.length; const n = [...l]; n.splice(at, 0, b); return n; }); setSel(b.id);
    } else {
      const r = addPlug(spec, p, here.some((x) => x.id === sel) ? sel : null);
      change(r.spec); setSel(r.id);
    }
    window.setTimeout(() => document.querySelector(`[data-page-block="${sel ?? ""}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 40);
  };
  const askAbout = (id: string) => {
    const b = flat.find((x) => x.id === id);
    setText(`Change the ${b?.type === "text" ? "line" : b?.title || (b ? BLOCK_INFO[b.type].name : "plug")}: `); setPanel("ari");
    window.setTimeout(() => { const el = askBox.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30);
  };

  if (trying) return <div className="space-y-3" data-testid="maker-trying">
    <button type="button" className={ghostBtn} onClick={() => setTrying(false)}><X className="h-4 w-4" />Back to editing</button>
    <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say} /></div>;

  const chat = <div className="flex h-full min-h-0 flex-col" data-testid="maker-chat">
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
      {!msgs.length && <div className={`text-[14px] leading-6 ${ink}`}>
        <p className="flex items-center gap-1.5 font-semibold"><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ari</p>
        <p className={`mt-1 ${sub}`}>Tell me the plugin you want and I'll build it on the page. Then ask for changes, like "add a timer" or "make the list blue".</p>
        <div className="mt-3 space-y-0.5">{IDEAS.map((i) => <button key={i} type="button" onClick={() => void ask(i)} className={`${sideRow} text-[13px]`}><ChevronsRight className="h-3.5 w-3.5 shrink-0 text-[#a5a29a]" /><span className="truncate">{i}</span></button>)}</div>
      </div>}
      {msgs.map((m, i) => m.role === "user"
        ? <div key={i} className="ml-auto w-fit max-w-[88%] rounded-[10px] bg-[#f1f1ef] px-3 py-2 text-[14px] leading-6 text-[#37352f]">{m.text}</div>
        : <div key={i} className={`text-[14px] leading-6 ${m.error ? "text-[#d44c47]" : ink}`}>
          <p className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-[#787774]"><Sparkles className="h-3.5 w-3.5 text-[#6e5ae0]" />Ari</p>
          {m.text}
          {!!m.plugs?.length && <div className="mt-2 flex flex-wrap gap-1" data-testid="maker-chat-plugs">{m.plugs.map((id) => { const p = plugById(id); if (!p) return null; const I = kitIcon(p.icon); return <button key={id} type="button" onClick={() => plugIn(p)}
            className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-[#e9e9e7] px-2 text-[12.5px] text-[#55534e] hover:bg-[#37352f0a]"><Plus className="h-3 w-3 text-[#a5a29a]" /><I className="h-3.5 w-3.5" aria-hidden />{p.name}</button>; })}</div>}
        </div>)}
      {busy && <p className={`flex items-center gap-2 text-[13px] ${sub}`}><Loader2 className="h-4 w-4 animate-spin" />Building…</p>}
    </div>
    <form className="m-3 mt-0 rounded-[10px] border border-[#e9e9e7] bg-white shadow-[0_1px_3px_#0000000a] focus-within:border-[#d3d1cb]" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
      <textarea ref={askBox} value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={hearing ? "Listening…" : "Ask Ari to build or change something"} aria-label="Tell Ari what to make or change"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text); } }}
        className="block max-h-36 min-h-12 w-full resize-none bg-transparent px-3 pt-2.5 text-[14px] text-[#37352f] outline-none placeholder:text-[#a5a29a]" data-testid="maker-ask" />
      <div className="flex items-center gap-1 px-2 pb-2">
        <span className="flex-1 text-[11.5px] text-[#a5a29a]">Ari only builds plugins.</span>
        {canTalk && <button type="button" onClick={() => void talk()} aria-label={hearing ? "Stop listening" : "Talk to Ari"} aria-pressed={!!hearing}
          className={`grid h-7 w-7 place-items-center rounded-full ${hearing ? "bg-[#d44c47] text-white" : "text-[#787774] hover:bg-[#37352f0f]"}`} data-testid="maker-mic">{hearing ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>}
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-7 w-7 place-items-center rounded-full bg-[#37352f] text-white disabled:bg-[#e9e9e7] disabled:text-[#a5a29a]" data-testid="maker-send"><ArrowUp className="h-4 w-4" /></button>
      </div>
    </form>
  </div>;

  const sidePanel = panel && <aside className="flex h-full min-h-0 flex-col border-l border-[#e9e9e7] bg-white" data-maker-keep data-testid="maker-panel">
    <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-[#e9e9e7] px-2">
      {([["ari", "Ari"], ["plugs", `Plugs`], ...(block ? [["settings", "Settings"]] : [])] as [Panel, string][]).map(([k, l]) =>
        <button key={k} type="button" onClick={() => setPanel(k)} aria-pressed={panel === k} className={`h-7 rounded-[5px] px-2.5 text-[13px] ${panel === k ? "bg-[#37352f0f] font-medium text-[#37352f]" : "text-[#787774] hover:bg-[#37352f0a]"}`} data-testid={`maker-side-${k}`}>{l}{k === "plugs" && <span className="ml-1 text-[#a5a29a]">{PLUGS.length}</span>}</button>)}
      <button type="button" onClick={() => setPanel(null)} aria-label="Close panel" className={`${ghostBtn} ml-auto px-1.5`}><X className="h-4 w-4" /></button>
    </div>
    <div className="min-h-0 flex-1">
      {panel === "ari" && chat}
      {panel === "plugs" && <PlugLibrary add={plugIn} />}
      {panel === "settings" && block && <PlugSettings key={block.id} b={block} spec={spec} set={setBlock} remove={removeSel} askAbout={() => askAbout(block.id)} />}
    </div>
  </aside>;

  const empty = isEmpty(spec) && !okPath.length;
  return <div ref={shell} className="overflow-hidden rounded-xl border border-[#e9e9e7] bg-white text-[#37352f] shadow-[0_1px_4px_#0000000a]" style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }} data-testid="maker-ai">
    <div className={`grid min-h-[calc(100vh-8rem)] ${side ? "lg:grid-cols-[15rem_minmax(0,1fr)]" : ""}`}>
      {/* Your plugins, down the left. */}
      {side && <nav aria-label="Your plugins" className="hidden min-h-0 flex-col border-r border-[#e9e9e7] bg-[#f7f7f5] p-2 lg:flex" data-testid="maker-sidebar">
        <div className="flex items-center gap-2 px-2 py-1.5"><span className="grid h-5 w-5 place-items-center rounded bg-[#37352f] text-white"><Sparkles className="h-3 w-3" /></span><b className="flex-1 truncate text-[13.5px] font-semibold">Plugin Maker</b>
          <button type="button" onClick={() => setSide(false)} aria-label="Hide sidebar" className={`${ghostBtn} px-1`}><PanelLeft className="h-4 w-4" /></button></div>
        <button type="button" className={`${sideRow} mt-1`} onClick={() => newPlugin()} data-testid="maker-new"><Plus className="h-4 w-4 text-[#a5a29a]" />New plugin</button>
        <button type="button" className={sideRow} onClick={() => setPanel("plugs")}><Search className="h-4 w-4 text-[#a5a29a]" />Find a plug</button>
        <button type="button" className={sideRow} onClick={() => setPanel("ari")}><Sparkles className="h-4 w-4 text-[#a5a29a]" />Ask Ari</button>
        <p className="px-2 pb-1 pt-4 text-[11.5px] font-medium text-[#a5a29a]">Your plugins</p>
        <div className="min-h-0 flex-1 space-y-px overflow-y-auto">{plugins.map((p) => <div key={p.id} className={`group/pl flex items-center rounded-[5px] ${p.id === spec.id ? "bg-[#37352f0f]" : "hover:bg-[#37352f0a]"}`}>
          <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-[5px] text-left text-[13.5px]" onClick={() => openPlugin(p.id)} aria-current={p.id === spec.id ? "page" : undefined}>
            {(() => { const I = kitIcon(p.icon); return <I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden />; })()}<span className={`truncate ${p.id === spec.id ? "font-medium text-[#37352f]" : "text-[#55534e]"}`}>{p.name || "Untitled"}</span></button>
          <button type="button" aria-label={`Delete ${p.name}`} className="mr-1 hidden rounded p-1 text-[#a5a29a] hover:bg-[#37352f14] hover:text-[#d44c47] group-hover/pl:block" onClick={() => { if (window.confirm(`Delete ${p.name} and everything in it?`)) removePlugin(p.id); }}><Trash2 className="h-3.5 w-3.5" /></button>
        </div>)}
          {got.length > 0 && <><p className="px-2 pb-1 pt-4 text-[11.5px] font-medium text-[#a5a29a]">From the Plugin Store</p>
            {got.map((g) => { const I = kitIcon(g.def.maker?.icon ?? "Sparkles"); return <button key={g.id} type="button" className={sideRow} onClick={() => openGot(g.id)}><I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden /><span className="truncate">{g.def.name}</span></button>; })}</>}
        </div>
        <div className="mt-2 space-y-px border-t border-[#e9e9e7] pt-2">
          {isAdmin && <button type="button" className={sideRow} onClick={openCheck} data-testid="maker-check-open"><ShieldCheck className="h-4 w-4 text-[#a5a29a]" />To check</button>}
          {!student && <button type="button" className={sideRow} onClick={() => setSelling(true)}><Store className="h-4 w-4 text-[#a5a29a]" />Price & submit</button>}
        </div>
      </nav>}

      <div className={`grid min-h-0 min-w-0 ${panel ? "lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}`}>
        <main className={`min-w-0 ${panel ? "hidden lg:block" : ""}`}>
          {/* The top bar: where you are, and what you can do. */}
          <div className="sticky top-0 z-30 flex h-11 items-center gap-1 border-b border-transparent bg-white/95 px-3 backdrop-blur">
            {!side && <button type="button" onClick={() => setSide(true)} aria-label="Show your plugins" className={`${ghostBtn} hidden px-1.5 lg:inline-flex`}><PanelLeft className="h-4 w-4" /></button>}
            <div className="relative min-w-0 lg:hidden">
              <button type="button" className={`${ghostBtn} max-w-[60vw]`} onClick={() => setMine(!mine)} aria-expanded={mine} data-testid="maker-mine"><Tile icon={spec.icon} color={spec.theme.accent} size={18} /><span className="truncate font-medium text-[#37352f]">{spec.name}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" /></button>
              {mine && <><div className="fixed inset-0 z-40" onClick={() => setMine(false)} /><div className="absolute left-0 z-50 mt-1 w-72 rounded-lg border border-[#e9e9e7] bg-white p-1 shadow-[0_10px_32px_#0f0f0f26]">
                <button type="button" className={sideRow} onClick={() => { setMine(false); newPlugin(); }}><Plus className="h-4 w-4 text-[#a5a29a]" />New plugin</button>
                <p className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-[#a5a29a]">Your plugins</p>
                <div className="max-h-64 overflow-y-auto">{plugins.map((p) => <button key={p.id} type="button" className={`${sideRow} ${p.id === spec.id ? "bg-[#37352f0f]" : ""}`} onClick={() => { setMine(false); openPlugin(p.id); }}>
                  {(() => { const I = kitIcon(p.icon); return <I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden />; })()}<span className="truncate">{p.name}</span></button>)}</div>
                {got.length > 0 && <><p className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-[#a5a29a]">From the Plugin Store</p>
                  {got.map((g) => <button key={g.id} type="button" className={sideRow} onClick={() => { setMine(false); openGot(g.id); }}><span className="truncate">{g.def.name}</span></button>)}</>}
                <i className="my-1 block h-px bg-[#37352f14]" />
                {!student && <button type="button" className={sideRow} onClick={() => { setMine(false); setSelling(true); }}><Store className="h-4 w-4 text-[#a5a29a]" />Price & submit</button>}
                {isAdmin && <button type="button" className={sideRow} onClick={() => { setMine(false); openCheck(); }}><ShieldCheck className="h-4 w-4 text-[#a5a29a]" />To check</button>}
              </div></>}
            </div>
            <p className={`hidden min-w-0 truncate text-[13.5px] lg:block ${sub}`}>Plugin Maker <span className="px-1 text-[#d3d1cb]">/</span><span className="text-[#37352f]">{spec.name || "Untitled"}</span></p>
            <span className="flex-1" />
            <button type="button" className={`${ghostBtn} px-1.5`} onClick={undo} disabled={!history.current.length} aria-label="Undo" title="Undo"><Undo2 className="h-4 w-4" /></button>
            <button type="button" className={ghostBtn} onClick={() => setTrying(true)} data-testid="maker-try"><Eye className="h-4 w-4" /><span className="hidden sm:inline">Preview</span></button>
            {!student && <button type="button" className={`${ghostBtn} hidden sm:inline-flex`} onClick={() => setSelling(true)} data-testid="maker-sell-open">Submit</button>}
            <button type="button" className={`${ghostBtn} ${panel === "ari" ? "bg-[#37352f0f]" : ""}`} onClick={() => setPanel(panel ? null : "ari")} aria-pressed={!!panel} data-testid="maker-ari-toggle"><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ari</button>
          </div>

          {/* The plugin, edited where it stands. */}
          <div className="px-4 pb-24 pt-6 sm:pl-[3.75rem] sm:pr-8 sm:pt-12 xl:pl-20 xl:pr-14" data-testid="maker-canvas">
            <MakerRun spec={spec.layout === "page" ? spec : freeToPage(spec)} records={records} setRecords={setRecords} today={today} say={say}
              edit={{
                selected: sel, onSelect: setSel, path: okPath, setPath, setBlocks,
                onOpen: (id) => { setSel(id); setPanel("settings"); }, onAsk: askAbout,
                setTop: (p) => change({ ...spec, ...p }, `top-${Object.keys(p)[0]}`),
                topExtra: empty ? <div className="mt-6 space-y-0.5" data-testid="maker-start">
                  <p className={lbl}>Start with Ari, or type / on the line below for any of {PLUGS.length} plugs</p>
                  {IDEAS.slice(0, 4).map((i) => <button key={i} type="button" data-maker-keep onClick={() => { setPanel("ari"); void ask(i); }} className={`${sideRow} -mx-2 w-[calc(100%+1rem)]`}><Sparkles className="h-4 w-4 shrink-0 text-[#6e5ae0]" /><span className="truncate">{i}</span></button>)}
                  <button type="button" data-maker-keep onClick={() => setPanel("plugs")} className={`${sideRow} -mx-2 w-[calc(100%+1rem)]`}><Search className="h-4 w-4 shrink-0 text-[#a5a29a]" />Browse the plugs</button>
                </div> : undefined,
              }} />
          </div>
        </main>
        {panel && <div className="min-h-[70vh] lg:sticky lg:top-0 lg:h-[calc(100vh-8rem)]">
          <div className="flex h-11 items-center border-b border-[#e9e9e7] px-2 lg:hidden"><button type="button" className={ghostBtn} onClick={() => setPanel(null)}><X className="h-4 w-4" />Back to the page</button></div>
          <div className="h-[calc(100%-2.75rem)] lg:h-full">{sidePanel}</div>
        </div>}
      </div>
    </div>

    {selling && <div className="kb-sheet fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-2 sm:items-center" onClick={() => setSelling(false)}>
      <div role="dialog" aria-modal="true" aria-label="Price and submit" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2"><h2 className={`flex-1 text-lg font-semibold ${ink}`}>Price & submit</h2><button type="button" className={`${ghostBtn} px-1.5`} onClick={() => setSelling(false)} aria-label="Close"><X className="h-4 w-4" /></button></div>
        <Sell spec={spec} api={api} me={me} setMe={setMe} listedId={listedId} listed={listed} onListed={onListed} say={say} native={native} />
      </div></div>}
  </div>;
}

/** Every plug, by group, with a search: click one to put it on the page. */
function PlugLibrary({ add }: { add: (p: PlugDef) => void }) {
  const [q, setQ] = useState("");
  const list = searchPlugs(q, "All");
  return <div className="flex h-full min-h-0 flex-col" data-testid="maker-plugs">
    <div className="p-3 pb-2"><label className="relative block"><Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a5a29a]" />
      <input className="block h-8 w-full rounded-[6px] bg-[#37352f0a] pl-8 pr-2 text-[13.5px] text-[#37352f] outline-none placeholder:text-[#a5a29a] focus:bg-white focus:ring-1 focus:ring-[#d3d1cb]" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${PLUGS.length} plugs`} aria-label="Search plugs" /></label></div>
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      {PLUG_CATS.map((c) => { const here = list.filter((p) => p.cat === c); if (!here.length) return null; return <section key={c}>
        <p className="px-2 pb-1 pt-3 text-[11.5px] font-medium text-[#a5a29a]">{c}</p>
        {here.map((p) => { const I = kitIcon(p.icon); return <button key={p.id} type="button" onClick={() => add(p)} title={BLOCK_INFO[p.block.type].line} className={sideRow} data-testid="maker-plug-option">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[5px] border border-[#e9e9e7] bg-white text-[#55534e]"><I className="h-4 w-4" aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] text-[#37352f]">{p.name}</span><span className="block truncate text-[11.5px] text-[#a5a29a]">{BLOCK_INFO[p.block.type].line}</span></span>
          <Plus className="h-3.5 w-3.5 shrink-0 text-[#d3d1cb]" /></button>; })}
      </section>; })}
      {!list.length && <p className={`px-2 py-6 text-center text-[13px] ${sub}`}>No plug matches. Ask Ari for it instead.</p>}
    </div>
  </div>;
}

/** A plug's settings: its look (color, words, background, type, size, corners) and what's in it. */
function PlugSettings({ b, spec, set, remove, askAbout }: { b: Block; spec: MakerSpec; set: (b: Block) => void; remove: () => void; askAbout: () => void }) {
  const look = b.look ?? {};
  const setLook = (patch: Partial<PlugLook>) => { const next = { ...look, ...patch }; for (const k of Object.keys(next) as (keyof PlugLook)[]) if (next[k] === undefined) delete next[k]; set({ ...b, look: Object.keys(next).length ? next : undefined }); };
  const I = kitIcon(BLOCK_INFO[b.type].icon);
  const chip = (on: boolean) => `h-7 rounded-[5px] px-2 text-[12.5px] ${on ? "bg-[#37352f] text-white" : "text-[#55534e] hover:bg-[#37352f0f]"}`;
  const dot = (on: boolean) => `h-6 w-6 rounded-[5px] border ${on ? "ring-2 ring-[#37352f] ring-offset-1" : "border-[#e9e9e7]"}`;
  return <div className="h-full overflow-y-auto px-4 py-3" data-testid="maker-plug-panel">
    <div className="flex items-center gap-2"><I className="h-4 w-4 text-[#787774]" aria-hidden /><b className="min-w-0 flex-1 truncate text-[14px] font-semibold">{b.title || BLOCK_INFO[b.type].name}</b>
      <button type="button" className={ghostBtn} onClick={askAbout}><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ask Ari</button>
      <button type="button" className={`${ghostBtn} px-1.5 hover:text-[#d44c47]`} onClick={remove} aria-label="Delete plug"><Trash2 className="h-4 w-4" /></button></div>
    <div className="mt-4 space-y-4">
      <div><span className={lbl}>Color</span><div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setLook({ color: undefined })} className={`${dot(!look.color)} bg-white text-[10px] text-[#787774]`} aria-label="Theme color">A</button>
        {ACCENTS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => setLook({ color: c })} className={dot(look.color === c)} style={{ background: c }} />)}
        <input type="color" value={look.color ?? spec.theme.accent} onChange={(e) => setLook({ color: e.target.value })} aria-label="Your own color" className="h-6 w-8 cursor-pointer rounded-[5px] border border-[#e9e9e7] bg-white p-0.5" /></div></div>
      <div><span className={lbl}>Words</span><div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setLook({ ink: undefined })} className={`${dot(!look.ink)} bg-white text-[12px] font-semibold`} aria-label="Default words">A</button>
        {INKS.map(([n, c]) => <button key={n} type="button" title={n} aria-label={`${n} words`} onClick={() => setLook({ ink: c })} className={`${dot(look.ink === c)} bg-white text-[12px] font-semibold`} style={{ color: c }}>A</button>)}</div></div>
      <div><span className={lbl}>Background</span><div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setLook({ bg: undefined })} className={`${dot(!look.bg)} bg-white`} aria-label="No background" />
        {BGS.map(([n, c]) => <button key={n} type="button" title={n} aria-label={`${n} background`} onClick={() => setLook({ bg: c })} className={dot(look.bg === c)} style={{ background: c }} />)}</div></div>
      <div><span className={lbl}>Type</span><div className="flex flex-wrap gap-1"><button type="button" className={chip(!look.font)} onClick={() => setLook({ font: undefined })}>Default</button>{(Object.keys(PLUG_FONTS) as (keyof typeof PLUG_FONTS)[]).map((f) => <button key={f} type="button" className={chip(look.font === f)} onClick={() => setLook({ font: f })}>{PLUG_FONTS[f]}</button>)}</div></div>
      <div><span className={lbl}>Size</span><div className="flex flex-wrap gap-1">{(Object.keys(PLUG_SIZES) as (keyof typeof PLUG_SIZES)[]).map((z) => <button key={z} type="button" className={chip((look.size ?? "m") === z)} onClick={() => setLook({ size: z === "m" ? undefined : z })}>{PLUG_SIZES[z]}</button>)}</div></div>
      <div><span className={lbl}>Corners</span><div className="flex flex-wrap gap-1"><button type="button" className={chip(!look.corners)} onClick={() => setLook({ corners: undefined })}>Default</button>{(["square", "soft", "round"] as const).map((c) => <button key={c} type="button" className={chip(look.corners === c)} onClick={() => setLook({ corners: c })}>{c[0].toUpperCase() + c.slice(1)}</button>)}
        <button type="button" className={chip(look.border === false)} onClick={() => setLook({ border: look.border === false ? undefined : false })}>No border</button></div></div>
      <p className="text-[12px] leading-5 text-[#a5a29a]">To make it wider or narrower, drag it beside another plug, then drag the space between them.</p>
      <div className="border-t border-[#e9e9e7] pt-4"><span className={lbl}>What's in it</span><BlockSettings b={b} spec={spec} set={set} move={() => {}} remove={remove} dupe={() => {}} /></div>
    </div>
  </div>;
}

/** A first plugin for someone with none: an empty page, ready for words, plugs or Ari. */
export const blankPlugin = (): MakerSpec => cleanSpec({ ...fromTemplate(null), name: "Untitled", layout: "page", theme: { id: "paper", corners: "square" }, blocks: [newText("p")] });
