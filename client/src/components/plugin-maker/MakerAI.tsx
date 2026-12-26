// Plugin Maker, quiet and minimal like Notion (the owner, Dec 22, 2026: "i want notion style minimistic plugs and
// builds", then: "trying to find the plugs are difficult, it's difficult to delete, when I add something on the plug
// screen it stays on the plug screen so the user doesn't know that they actually added multiple… show it in full
// screen"). It opens full screen. A plugin is a page (PageView.tsx): its name is written where it stands, "/" or the +
// adds a plug, found by group first (PlugPicker.tsx), a block's handle drags it above, below or beside another, and a
// picked block gets a soft blue tint. Every plug added is shown: the page scrolls to it, it's picked, and a note says
// what was added with Undo. On a phone a toolbar sits at the bottom (above the keyboard, as in Notion's): add a plug,
// Ari, talk, undo; and with a block picked, move it, copy it, color it, its settings, delete it. Ari, the AI that only
// builds plugins (server/pluginMakerAI.ts), sits in a slim panel with the plug library and a plug's settings. On the
// left, your plugins. Everything made is settings, never code.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, Copy, Eye, Keyboard, Loader2, Maximize2, Mic, MicOff, Minimize2, Palette, PanelLeft, Plus, Search, ShieldCheck,
  SlidersHorizontal, Sparkles, Store, Trash2, Type, Undo2, X,
} from "lucide-react";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { listen, voiceSupport, type Listening } from "@/lib/voice";
import { lockPageScroll } from "@/lib/scrollLock";
import {
  BLOCK_INFO, PAGE_BLOCKS, PLUG_FONTS, PLUG_SIZES, TEXT_STYLES, TEXT_STYLE_INFO, allBlocks, blocksAt, cleanSpec, copyBlock, freeToPage, fromTemplate, insertAfter, moveBlock, newText, pageRows,
  removeBlock, turnInto, withBlocksAt, type Block, type MakerRecord, type MakerSpec, type PlugLook, type TextStyle,
} from "@shared/pluginMaker";
import { PLUGS, plugBlock, plugById, type PlugDef } from "@shared/plugs";
import MakerRun, { type SetRecords } from "./MakerRun";
import { BGS, INKS } from "./PageView";
import { PlugBrowser, type MenuItem } from "./PlugPicker";
import { BlockSettings, Sell, Tile, type Api, type Listed } from "./MakerApp";

const ink = "text-[#37352f]";
const sub = "text-[#787774]";
const ghostBtn = "inline-flex h-8 items-center gap-1.5 rounded-[6px] px-2 text-[13.5px] text-[#55534e] hover:bg-[#37352f0f] active:bg-[#37352f14] disabled:opacity-40";
const sideRow = "flex w-full min-w-0 items-center gap-2 rounded-[6px] px-2 py-[6px] text-left text-[13.5px] text-[#55534e] hover:bg-[#37352f0f] active:bg-[#37352f14]";
const lbl = "mb-1.5 block text-[11.5px] font-medium text-[#a5a29a]";

type Msg = { role: "user" | "ari"; text: string; plugs?: string[]; error?: boolean };
type Panel = "ari" | "plugs" | "settings";
type Sheet = { k: "plugs"; line?: string } | { k: "color" } | { k: "turn" } | null;
const ACCENTS = ["#37352f", "#2383e2", "#6e5ae0", "#0e7490", "#448361", "#cb912f", "#d9730d", "#d44c47", "#c14c8a", "#9065b0"];
const IDEAS = ["A plant care plugin that reminds me to water", "A savings jar for a trip", "A workout tracker with a timer", "A chore chart for my kids", "A study timer with flashcards", "A party countdown with a guest list"];
const chatKey = (id: string) => `maker-chat-${id}`;
const isEmpty = (s: MakerSpec) => s.blocks.length === 0 || (s.blocks.length === 1 && s.blocks[0].type === "text" && !(s.blocks[0].text ?? "").trim());
const typingIn = (el: Element | null) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el as HTMLElement).isContentEditable);
const nameOf = (b: Block) => (b.type === "text" ? TEXT_STYLE_INFO[b.style ?? "p"].name : b.title || BLOCK_INFO[b.type].name);
const readFull = () => { try { return localStorage.getItem("maker-full") !== "0"; } catch { return true; } };

export default function MakerAI({ spec, save, records, setRecords, today, say: sayOutside, api, plugins, openPlugin, newPlugin, removePlugin, got, openGot, isAdmin, openCheck, me, setMe, listedId, listed, onListed, native, student }: {
  spec: MakerSpec; save: (s: MakerSpec) => void; records: MakerRecord[]; setRecords: SetRecords; today: string; say: (m: string) => void; api: Api;
  plugins: MakerSpec[]; openPlugin: (id: string) => void; newPlugin: (s?: MakerSpec) => void; removePlugin: (id: string) => void;
  got: Array<{ id: string; handle: string; def: any }>; openGot: (id: string) => void; isAdmin: boolean; openCheck: () => void;
  me: { handle: string } | null | undefined; setMe: (m: { handle: string } | null) => void; listedId?: string; listed?: Listed; onListed: (id: string) => void; native: boolean; student: boolean;
}) {
  // A plugin made the older ways (the free grid, columns, tabs) opens as a page, with everything in it.
  useEffect(() => { if (spec.layout !== "page") save(freeToPage(spec)); }, [spec.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Full screen (the owner: "show it in full screen"): on by default; the button beside Preview leaves it.
  const [full, setFullState] = useState(readFull);
  const setFull = (on: boolean) => { setFullState(on); try { localStorage.setItem("maker-full", on ? "1" : "0"); } catch { /* this visit */ } };
  useEffect(() => (full ? lockPageScroll() : undefined), [full]);

  // Its own notes at the bottom (full screen covers the hub's), some with Undo.
  const [note, setNote] = useState<{ text: string; undo?: boolean; at: number } | null>(null);
  const say = (text: string, undo = false) => setNote({ text, undo, at: Date.now() });
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), note.undo ? 6000 : 3500); return () => window.clearTimeout(t); }, [note]);
  void sayOutside;

  const [msgs, setMsgs] = useState<Msg[]>(() => { try { return JSON.parse(localStorage.getItem(chatKey(spec.id)) || "[]"); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem(chatKey(spec.id), JSON.stringify(msgs.slice(-40))); } catch { /* this visit */ } }, [msgs, spec.id]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1200));
  useEffect(() => { const el = shell.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width)); ro.observe(el); return () => ro.disconnect(); }, [full]);
  const wide = width >= 1024;
  const [panel, setPanel] = useState<Panel | null>(() => (typeof window !== "undefined" && window.innerWidth >= 1024 ? "ari" : null));
  const [sideChoice, setSide] = useState<boolean | null>(null);
  const side = wide && (sideChoice ?? width >= 1180);
  const [sel, setSel] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [path, setPath] = useState<string[]>([]);
  const [trying, setTrying] = useState(false);
  const [selling, setSelling] = useState(false);
  const [mine, setMine] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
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
  const undo = () => { const prev = history.current.pop(); lastKey.current = null; if (prev) { save(prev); setNote(null); } };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typingIn(document.activeElement)) { e.preventDefault(); undo(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const okPath = blocksAt(spec.blocks, path) ? path : [];
  const here = blocksAt(spec.blocks, okPath) ?? spec.blocks;
  const setBlocks = (fn: (l: Block[]) => Block[], coalesce?: string) => change({ ...spec, blocks: withBlocksAt(spec.blocks, okPath, fn) }, coalesce);
  const flat = useMemo(() => allBlocks(spec.blocks), [spec.blocks]);
  const settingsFor = flat.find((b) => b.id === sel && !(PAGE_BLOCKS as readonly string[]).includes(b.type)) ?? null;
  const picked = here.find((b) => b.id === lit) ?? null;
  useEffect(() => { if (lit && !here.some((b) => b.id === lit)) setLit(null); }, [here, lit]);
  const setBlock = (b: Block) => change({ ...spec, blocks: withBlocksAt(spec.blocks, okPath, (l) => l.map((x) => (x.id === b.id ? b : x))) }, `set-${b.id}`);

  // Shows a block: scrolls the page to it and picks it, so it's plain what changed.
  const show = (id: string) => {
    setLit(id);
    window.setTimeout(() => shell.current?.querySelector(`[data-page-block="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
  };

  // What a picked block can do (the phone's toolbar, the panel, the keyboard).
  const removeOne = (id: string) => { const b = here.find((x) => x.id === id); setBlocks((l) => removeBlock(l, id)); setLit(null); if (sel === id) setSel(null); if (panel === "settings") setPanel(wide ? "ari" : null); if (b) say(`Deleted ${nameOf(b)}.`, true); };
  const dupeOne = (id: string) => { const b = here.find((x) => x.id === id); if (!b) return; const c = copyBlock(b); setBlocks((l) => insertAfter(l, id, c)); show(c.id); say(`Copied ${nameOf(b)}.`, true); };
  const shiftOne = (id: string, dir: -1 | 1) => {
    const rows = pageRows(here); const r = rows.findIndex((row) => row.some((x) => x.id === id)); const other = rows[r + dir];
    if (!other) { say(dir < 0 ? "It's already at the top." : "It's already at the bottom."); return; }
    setBlocks((l) => moveBlock(l, id, other[0].id, dir < 0 ? "before" : "after")); show(id);
  };

  const ask = async (words: string) => {
    const said = words.trim();
    if (!said || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: said }];
    setMsgs(next); setText(""); setBusy(true);
    try {
      const r = await api<{ reply: string; spec: unknown; plugs: string[] }>("/api/plugin-maker/ai", "POST", { messages: next.filter((m) => !m.error).map(({ role, text: t }) => ({ role, text: t })), spec });
      if (r.spec) {
        const made = cleanSpec({ ...(r.spec as object), id: spec.id, createdAt: spec.createdAt });
        change(made.layout === "page" ? made : freeToPage(made)); setPath([]);
        // On a phone the page is behind the chat: go back to it so the change is seen.
        if (!wide) { setPanel(null); say("Ari changed your plugin. Tap Ari to ask for more.", true); }
      }
      setMsgs((m) => [...m, { role: "ari", text: r.reply, plugs: r.plugs }]);
    } catch (e: any) {
      setMsgs((m) => [...m, { role: "ari", text: e?.message || "That didn't work. Try again, or add plugs with the + button.", error: true }]);
    } finally { setBusy(false); }
  };

  // Talking to Ari: the words fill the box as they come, and go once you stop.
  const [hearing, setHearing] = useState<Listening | null>(null);
  const canTalk = useMemo(() => voiceSupport() !== "", []);
  const talk = async () => {
    if (hearing) { hearing.stop(); return; }
    setPanel("ari");
    const l = await listen((words, final) => { setText(words); if (final) { setHearing(null); void ask(words); } }, (why) => { setHearing(null); if (why === "denied") say("Turn on the microphone for this app to talk to Ari."); });
    setHearing(l);
  };

  // A plug or a block put on the page: in place of the line it was asked from (an empty line), under the picked block,
  // or at the end. Then it's shown and picked, and a note says so, with Undo.
  const putOn = (made: Block, line?: string | null) => {
    if (flat.length >= 150) { say("A plugin can hold up to 150 blocks."); return; }
    const lone = here.length === 1 && here[0].type === "text" && !(here[0].text ?? "").trim() ? here[0].id : null;
    const into = line && here.some((x) => x.id === line && x.type === "text" && !(x.text ?? "").replace(/^\//, "").trim()) ? line : lone;
    if (into) setBlocks((l) => l.map((x) => (x.id === into ? { ...made, ...(x.beside ? { beside: true } : {}), ...(x.grow ? { grow: x.grow } : {}) } : x)));
    else setBlocks((l) => insertAfter(l, here.some((x) => x.id === lit) ? lit : (l[l.length - 1]?.id ?? null), made));
    show(made.id);
  };
  const plugIn = (p: PlugDef, line?: string | null) => { putOn(plugBlock(p, spec.blocks), line); say(`Added ${p.name}.`, true); };
  const pickItem = (it: MenuItem, line?: string | null) => {
    if (it.plug) plugIn(it.plug, line);
    else if (it.slash) { const made = turnInto(newText("p"), it.slash, here); putOn(made, line); say(`Added ${it.name}.`, true); }
    if (!wide) setSheet(null);
  };
  const askAbout = (id: string) => {
    const b = flat.find((x) => x.id === id);
    setText(`Change the ${b?.type === "text" ? "line" : b?.title || (b ? BLOCK_INFO[b.type].name : "plug")}: `); setPanel("ari");
    window.setTimeout(() => { const el = askBox.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30);
  };
  const openSettings = (id: string) => { setSel(id); setPanel("settings"); };

  // The phone's toolbar rides above the keyboard (visualViewport), and knows when a line is being typed in.
  const [kb, setKb] = useState(0);
  const [typingNow, setTypingNow] = useState(false);
  useEffect(() => {
    const vv = window.visualViewport;
    const on = () => setKb(vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0);
    const fin = () => setTypingNow(typingIn(document.activeElement) && !!shell.current?.querySelector("[data-maker-canvas]")?.contains(document.activeElement));
    const fout = () => window.setTimeout(fin, 0);
    vv?.addEventListener("resize", on); vv?.addEventListener("scroll", on);
    document.addEventListener("focusin", fin); document.addEventListener("focusout", fout);
    on();
    return () => { vv?.removeEventListener("resize", on); vv?.removeEventListener("scroll", on); document.removeEventListener("focusin", fin); document.removeEventListener("focusout", fout); };
  }, []);
  const focusedLine = typingNow ? here.find((b) => b.id === sel && b.type === "text") ?? null : null;

  if (trying) {
    const preview = <div className="space-y-3 p-3 sm:p-6" data-testid="maker-trying">
      <button type="button" className={ghostBtn} onClick={() => setTrying(false)}><ChevronLeft className="h-4 w-4" />Back to editing</button>
      <MakerRun spec={spec} records={records} setRecords={setRecords} today={today} say={say} /></div>;
    return full ? createPortal(<div className="fixed inset-0 z-[1000] overflow-y-auto bg-white" style={{ paddingTop: "var(--sat,env(safe-area-inset-top))" }}>{preview}</div>, document.body) : preview;
  }

  const chat = <div className="flex h-full min-h-0 flex-col" data-testid="maker-chat">
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
      {!msgs.length && <div className={`text-[14px] leading-6 ${ink}`}>
        <p className="flex items-center gap-1.5 font-semibold"><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ari</p>
        <p className={`mt-1 ${sub}`}>Tell me the plugin you want and I'll build it on the page. Then ask for changes, like "add a timer" or "make the list blue".</p>
        <div className="mt-3 space-y-0.5">{IDEAS.map((i) => <button key={i} type="button" onClick={() => void ask(i)} className={`${sideRow} text-[13.5px]`}><Sparkles className="h-3.5 w-3.5 shrink-0 text-[#a5a29a]" /><span className="truncate">{i}</span></button>)}</div>
      </div>}
      {msgs.map((m, i) => m.role === "user"
        ? <div key={i} className="ml-auto w-fit max-w-[88%] rounded-[10px] bg-[#f1f1ef] px-3 py-2 text-[14px] leading-6 text-[#37352f]">{m.text}</div>
        : <div key={i} className={`text-[14px] leading-6 ${m.error ? "text-[#d44c47]" : ink}`}>
          <p className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-[#787774]"><Sparkles className="h-3.5 w-3.5 text-[#6e5ae0]" />Ari</p>
          {m.text}
          {!!m.plugs?.length && <div className="mt-2 flex flex-wrap gap-1" data-testid="maker-chat-plugs">{m.plugs.map((id) => { const p = plugById(id); if (!p) return null; const I = kitIcon(p.icon); return <button key={id} type="button" onClick={() => { plugIn(p); if (!wide) setPanel(null); }}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#e9e9e7] px-2 text-[12.5px] text-[#55534e] hover:bg-[#37352f0a]"><Plus className="h-3 w-3 text-[#a5a29a]" /><I className="h-3.5 w-3.5" aria-hidden />{p.name}</button>; })}</div>}
        </div>)}
      {busy && <p className={`flex items-center gap-2 text-[13px] ${sub}`}><Loader2 className="h-4 w-4 animate-spin" />Building…</p>}
    </div>
    <form className="m-3 mt-0 rounded-[12px] border border-[#e9e9e7] bg-white shadow-[0_1px_3px_#0000000a] focus-within:border-[#d3d1cb]" onSubmit={(e) => { e.preventDefault(); void ask(text); }}>
      <textarea ref={askBox} value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={hearing ? "Listening…" : "Ask Ari to build or change something"} aria-label="Tell Ari what to make or change"
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void ask(text); } }}
        className="block max-h-36 min-h-12 w-full resize-none bg-transparent px-3 pt-2.5 text-[14px] text-[#37352f] outline-none placeholder:text-[#a5a29a]" data-testid="maker-ask" />
      <div className="flex items-center gap-1 px-2 pb-2">
        <span className="flex-1 text-[11.5px] text-[#a5a29a]">Ari only builds plugins.</span>
        {canTalk && <button type="button" onClick={() => void talk()} aria-label={hearing ? "Stop listening" : "Talk to Ari"} aria-pressed={!!hearing}
          className={`grid h-8 w-8 place-items-center rounded-full ${hearing ? "bg-[#d44c47] text-white" : "text-[#787774] hover:bg-[#37352f0f]"}`} data-testid="maker-mic">{hearing ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button>}
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="grid h-8 w-8 place-items-center rounded-full bg-[#37352f] text-white disabled:bg-[#e9e9e7] disabled:text-[#a5a29a]" data-testid="maker-send"><ArrowUp className="h-4 w-4" /></button>
      </div>
    </form>
  </div>;

  const tabs: [Panel, string][] = [["ari", "Ari"], ["plugs", "Plugs"], ...(settingsFor ? [["settings", "Settings"] as [Panel, string]] : [])];
  const sidePanel = panel && <aside className="flex h-full min-h-0 flex-col bg-white lg:border-l lg:border-[#e9e9e7]" data-maker-keep data-testid="maker-panel">
    <div className="flex h-12 shrink-0 items-center gap-0.5 border-b border-[#e9e9e7] px-2">
      {!wide && <button type="button" className={`${ghostBtn} mr-1 px-1.5`} onClick={() => setPanel(null)} aria-label="Back to the page"><ChevronLeft className="h-5 w-5" /></button>}
      {tabs.map(([k, l]) => <button key={k} type="button" onClick={() => setPanel(k)} aria-pressed={panel === k} className={`h-8 rounded-[6px] px-2.5 text-[13.5px] ${panel === k ? "bg-[#37352f0f] font-medium text-[#37352f]" : "text-[#787774] hover:bg-[#37352f0a]"}`} data-testid={`maker-side-${k}`}>{l}{k === "plugs" && <span className="ml-1 text-[#a5a29a]">{PLUGS.length}</span>}</button>)}
      {wide && <button type="button" onClick={() => setPanel(null)} aria-label="Close panel" className={`${ghostBtn} ml-auto px-1.5`}><X className="h-4 w-4" /></button>}
    </div>
    <div className="min-h-0 flex-1">
      {panel === "ari" && chat}
      {panel === "plugs" && <PlugBrowser onPick={(it) => { pickItem(it); if (!wide) setPanel(null); }} title="Add to the page" />}
      {panel === "settings" && settingsFor && <PlugSettings key={settingsFor.id} b={settingsFor} spec={spec} set={setBlock} remove={() => removeOne(settingsFor.id)} askAbout={() => askAbout(settingsFor.id)}
        dupe={() => dupeOne(settingsFor.id)} move={(by) => shiftOne(settingsFor.id, by < 0 ? -1 : 1)} />}
    </div>
  </aside>;

  const empty = isEmpty(spec) && !okPath.length;
  const plugList = (close: () => void) => <div className="max-h-64 overflow-y-auto">{plugins.map((p) => <div key={p.id} className={`group/pl flex items-center rounded-[6px] ${p.id === spec.id ? "bg-[#37352f0f]" : "hover:bg-[#37352f0a]"}`}>
    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 px-2 py-[6px] text-left text-[13.5px]" onClick={() => { close(); openPlugin(p.id); }} aria-current={p.id === spec.id ? "page" : undefined}>
      {(() => { const I = kitIcon(p.icon); return <I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden />; })()}<span className={`truncate ${p.id === spec.id ? "font-medium text-[#37352f]" : "text-[#55534e]"}`}>{p.name || "Untitled"}</span></button>
    <button type="button" aria-label={`Delete ${p.name}`} className="mr-1 rounded p-1.5 text-[#a5a29a] hover:bg-[#37352f14] hover:text-[#d44c47] lg:hidden lg:group-hover/pl:block" onClick={() => { if (window.confirm(`Delete the plugin ${p.name} and everything in it?`)) { close(); removePlugin(p.id); } }}><Trash2 className="h-3.5 w-3.5" /></button>
  </div>)}</div>;

  const body = <div ref={shell} className={`${full ? "h-full" : "overflow-hidden rounded-xl border border-[#e9e9e7] shadow-[0_1px_4px_#0000000a]"} bg-white text-[#37352f]`} style={{ fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }} data-testid="maker-ai">
    <div className={`grid ${full ? "h-full" : "min-h-[calc(100vh-8rem)]"} ${side ? "grid-cols-[15rem_minmax(0,1fr)]" : ""}`}>
      {/* Your plugins, down the left. */}
      {side && <nav aria-label="Your plugins" className="flex min-h-0 flex-col border-r border-[#e9e9e7] bg-[#f7f7f5] p-2" data-testid="maker-sidebar">
        <div className="flex items-center gap-2 px-2 py-1.5"><span className="grid h-5 w-5 place-items-center rounded bg-[#37352f] text-white"><Sparkles className="h-3 w-3" /></span><b className="flex-1 truncate text-[13.5px] font-semibold">Plugin Maker</b>
          <button type="button" onClick={() => setSide(false)} aria-label="Hide your plugins" className={`${ghostBtn} h-7 px-1`}><PanelLeft className="h-4 w-4" /></button></div>
        <button type="button" className={`${sideRow} mt-1`} onClick={() => newPlugin()} data-testid="maker-new"><Plus className="h-4 w-4 text-[#a5a29a]" />New plugin</button>
        <button type="button" className={sideRow} onClick={() => setPanel("plugs")}><Search className="h-4 w-4 text-[#a5a29a]" />Find a plug</button>
        <button type="button" className={sideRow} onClick={() => setPanel("ari")}><Sparkles className="h-4 w-4 text-[#a5a29a]" />Ask Ari</button>
        <p className="px-2 pb-1 pt-4 text-[11.5px] font-medium text-[#a5a29a]">Your plugins</p>
        <div className="min-h-0 flex-1 overflow-y-auto">{plugList(() => {})}
          {got.length > 0 && <><p className="px-2 pb-1 pt-4 text-[11.5px] font-medium text-[#a5a29a]">From the Plugin Store</p>
            {got.map((g) => { const I = kitIcon(g.def.maker?.icon ?? "Sparkles"); return <button key={g.id} type="button" className={sideRow} onClick={() => { setFull(false); openGot(g.id); }}><I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden /><span className="truncate">{g.def.name}</span></button>; })}</>}
        </div>
        <div className="mt-2 space-y-px border-t border-[#e9e9e7] pt-2">
          {isAdmin && <button type="button" className={sideRow} onClick={() => { setFull(false); openCheck(); }} data-testid="maker-check-open"><ShieldCheck className="h-4 w-4 text-[#a5a29a]" />To check</button>}
          {!student && <button type="button" className={sideRow} onClick={() => setSelling(true)}><Store className="h-4 w-4 text-[#a5a29a]" />Price & submit</button>}
        </div>
      </nav>}

      <div className={`grid min-h-0 min-w-0 ${panel && wide ? "grid-cols-[minmax(0,1fr)_21rem]" : ""}`}>
        <main className={`min-h-0 min-w-0 ${full ? "overflow-y-auto overscroll-contain" : ""} ${panel && !wide ? "hidden" : ""}`} data-maker-scroll={full ? "" : undefined}>
          {/* The top bar: where you are, and what you can do. */}
          <div className="sticky top-0 z-30 flex h-12 items-center gap-0.5 bg-white/95 px-2 backdrop-blur sm:px-3">
            {wide && !side && <button type="button" onClick={() => setSide(true)} aria-label="Show your plugins" className={`${ghostBtn} px-1.5`}><PanelLeft className="h-4 w-4" /></button>}
            {!wide && full && <button type="button" onClick={() => setFull(false)} aria-label="Leave full screen" className={`${ghostBtn} px-1.5`} data-testid="maker-exit"><ChevronLeft className="h-5 w-5" /></button>}
            {!wide && <div className="relative min-w-0">
              <button type="button" className={`${ghostBtn} max-w-[52vw]`} onClick={() => setMine(!mine)} aria-expanded={mine} data-testid="maker-mine"><Tile icon={spec.icon} color={spec.theme.accent} size={20} /><span className="truncate font-medium text-[#37352f]">{spec.name}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" /></button>
              {mine && <><div className="fixed inset-0 z-40" onClick={() => setMine(false)} /><div className="absolute left-0 z-50 mt-1 w-[min(18rem,86vw)] rounded-lg border border-[#e9e9e7] bg-white p-1 shadow-[0_10px_32px_#0f0f0f26]">
                <button type="button" className={sideRow} onClick={() => { setMine(false); newPlugin(); }}><Plus className="h-4 w-4 text-[#a5a29a]" />New plugin</button>
                <p className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-[#a5a29a]">Your plugins</p>
                {plugList(() => setMine(false))}
                {got.length > 0 && <><p className="px-2 pb-1 pt-2 text-[11.5px] font-medium text-[#a5a29a]">From the Plugin Store</p>
                  {got.map((g) => <button key={g.id} type="button" className={sideRow} onClick={() => { setMine(false); setFull(false); openGot(g.id); }}><span className="truncate">{g.def.name}</span></button>)}</>}
                <i className="my-1 block h-px bg-[#37352f14]" />
                {!student && <button type="button" className={sideRow} onClick={() => { setMine(false); setSelling(true); }}><Store className="h-4 w-4 text-[#a5a29a]" />Price & submit</button>}
                {isAdmin && <button type="button" className={sideRow} onClick={() => { setMine(false); setFull(false); openCheck(); }}><ShieldCheck className="h-4 w-4 text-[#a5a29a]" />To check</button>}
              </div></>}
            </div>}
            {wide && <p className={`min-w-0 truncate text-[13.5px] ${sub}`}>Plugin Maker <span className="px-1 text-[#d3d1cb]">/</span><span className="text-[#37352f]">{spec.name || "Untitled"}</span></p>}
            <span className="flex-1" />
            <button type="button" className={`${ghostBtn} px-1.5`} onClick={undo} disabled={!history.current.length} aria-label="Undo" title="Undo"><Undo2 className="h-4 w-4" /></button>
            <button type="button" className={`${ghostBtn} px-1.5 sm:px-2`} onClick={() => setTrying(true)} aria-label="Preview" data-testid="maker-try"><Eye className="h-4 w-4" /><span className="hidden sm:inline">Preview</span></button>
            {!student && wide && <button type="button" className={ghostBtn} onClick={() => setSelling(true)} data-testid="maker-sell-open">Submit</button>}
            <button type="button" className={`${ghostBtn} px-1.5`} onClick={() => setFull(!full)} aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"} data-testid="maker-full">{full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
            <button type="button" className={`${ghostBtn} ${panel === "ari" ? "bg-[#37352f0f]" : ""}`} onClick={() => setPanel(panel === "ari" ? null : "ari")} aria-pressed={panel === "ari"} data-testid="maker-ari-toggle"><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ari</button>
          </div>

          {/* The plugin, edited where it stands. */}
          <div className="px-4 pb-40 pt-6 sm:pl-[3.75rem] sm:pr-8 sm:pt-12 lg:pb-24 xl:pl-20 xl:pr-14" data-testid="maker-canvas" data-maker-canvas>
            <MakerRun spec={spec.layout === "page" ? spec : freeToPage(spec)} records={records} setRecords={setRecords} today={today} say={say}
              edit={{
                selected: sel, onSelect: setSel, path: okPath, setPath, setBlocks, lit, setLit, menuOnTap: wide,
                onOpen: openSettings, onAsk: askAbout, onPlugs: (line) => setSheet({ k: "plugs", line }),
                setTop: (p) => change({ ...spec, ...p }, `top-${Object.keys(p)[0]}`),
                topExtra: empty ? <div className="mt-6 space-y-0.5" data-testid="maker-start">
                  <p className={lbl}>Start with Ari, or add plugs yourself</p>
                  {IDEAS.slice(0, 4).map((i) => <button key={i} type="button" data-maker-keep onClick={() => { setPanel("ari"); void ask(i); }} className={`${sideRow} -mx-2 w-[calc(100%+1rem)]`}><Sparkles className="h-4 w-4 shrink-0 text-[#6e5ae0]" /><span className="truncate">{i}</span></button>)}
                  <button type="button" data-maker-keep onClick={() => (wide ? setPanel("plugs") : setSheet({ k: "plugs" }))} className={`${sideRow} -mx-2 w-[calc(100%+1rem)]`}><Plus className="h-4 w-4 shrink-0 text-[#a5a29a]" />Add a plug ({PLUGS.length}, in groups)</button>
                </div> : undefined,
              }} />
          </div>
        </main>
        {panel && <div className={`min-h-0 ${full ? "h-full" : wide ? "sticky top-0 h-[calc(100vh-8rem)]" : "min-h-[70vh]"}`}>{sidePanel}</div>}
      </div>
    </div>

    {/* The phone's toolbar, above the keyboard. With a block picked: move, copy, color, settings, delete. */}
    {!wide && !panel && <div className="fixed inset-x-2 z-[1015] flex justify-center" style={{ bottom: `calc(${kb ? kb + 8 : full ? 10 : 96}px + ${kb ? "0px" : "env(safe-area-inset-bottom)"})` }} data-maker-keep data-testid="maker-toolbar">
      <div className="flex h-[52px] max-w-full items-center gap-0.5 overflow-x-auto rounded-full bg-[#2f2e2bf2] px-1.5 text-white shadow-[0_10px_30px_#0000003d] backdrop-blur [scrollbar-width:none]">
        {picked ? <>
          <TB label="Move up" onClick={() => shiftOne(picked.id, -1)}><ArrowUp className="h-5 w-5" /></TB>
          <TB label="Move down" onClick={() => shiftOne(picked.id, 1)}><ArrowDown className="h-5 w-5" /></TB>
          <TB label="Copy" onClick={() => dupeOne(picked.id)}><Copy className="h-5 w-5" /></TB>
          <TB label="Color" onClick={() => setSheet({ k: "color" })}><Palette className="h-5 w-5" /></TB>
          {!(PAGE_BLOCKS as readonly string[]).includes(picked.type) && <TB label="Settings" onClick={() => openSettings(picked.id)}><SlidersHorizontal className="h-5 w-5" /></TB>}
          <TB label="Delete" onClick={() => removeOne(picked.id)} danger testid="maker-tb-delete"><Trash2 className="h-5 w-5" /></TB>
          <i className="mx-0.5 h-6 w-px shrink-0 bg-white/20" />
          <TB label="Done" onClick={() => setLit(null)}><Check className="h-5 w-5" /></TB>
        </> : <>
          <TB label="Add a plug" onClick={() => setSheet({ k: "plugs", line: focusedLine && !(focusedLine.text ?? "").trim() ? focusedLine.id : undefined })} testid="maker-tb-add"><Plus className="h-6 w-6" /></TB>
          {focusedLine && <TB label="Turn into" onClick={() => setSheet({ k: "turn" })}><Type className="h-5 w-5" /></TB>}
          <TB label="Ask Ari" onClick={() => setPanel("ari")}><Sparkles className="h-5 w-5" /></TB>
          {canTalk && <TB label={hearing ? "Stop listening" : "Talk to Ari"} onClick={() => void talk()}>{hearing ? <MicOff className="h-5 w-5 text-[#ff8a80]" /> : <Mic className="h-5 w-5" />}</TB>}
          <TB label="Undo" onClick={undo} disabled={!history.current.length}><Undo2 className="h-5 w-5" /></TB>
          {typingNow && <><i className="mx-0.5 h-6 w-px shrink-0 bg-white/20" /><TB label="Hide the keyboard" onClick={() => (document.activeElement as HTMLElement | null)?.blur()}><Keyboard className="h-5 w-5" /></TB></>}
        </>}
      </div>
    </div>}

    {/* Sheets on a phone: the plugs by group, a block's colors, a line's kind. */}
    {sheet && createPortal(<div className="kb-sheet fixed inset-0 z-[1030] flex items-end bg-black/30" onClick={() => setSheet(null)} data-maker-keep>
      <div role="dialog" aria-modal="true" aria-label={sheet.k === "plugs" ? "Add a plug" : sheet.k === "color" ? "Color" : "Turn into"} onClick={(e) => e.stopPropagation()}
        className={`w-full rounded-t-[18px] bg-white text-[#37352f] shadow-2xl ${sheet.k === "plugs" ? "h-[82dvh]" : ""}`} style={{ paddingBottom: "env(safe-area-inset-bottom)", fontFamily: "Inter, ui-sans-serif, system-ui, sans-serif" }} data-testid={`maker-sheet-${sheet.k}`}>
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-[#37352f26]" />
        {sheet.k === "plugs" && <PlugBrowser autoFocus={false} onPick={(it) => pickItem(it, sheet.line)} onClose={() => setSheet(null)} />}
        {sheet.k === "color" && picked && <ColorChoices b={picked} onLook={(p) => { const next = { ...(picked.look ?? {}), ...p }; for (const k of Object.keys(next) as (keyof PlugLook)[]) if (next[k] === undefined) delete next[k]; setBlock({ ...picked, look: Object.keys(next).length ? next : undefined }); }} done={() => setSheet(null)} />}
        {sheet.k === "turn" && focusedLine && <div className="p-3 pb-5"><p className="px-1 pb-2 text-[14px] font-semibold">Turn into</p><div className="grid grid-cols-2 gap-1">{TEXT_STYLES.map((st: TextStyle) => <button key={st} type="button" onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setBlock({ ...focusedLine, style: st }); setSheet(null); }} className={`flex items-center gap-2.5 rounded-[8px] px-2 py-2.5 text-left text-[14px] ${(focusedLine.style ?? "p") === st ? "bg-[#37352f0f] font-medium" : "active:bg-[#37352f0f]"}`}>
          <span className="grid h-7 w-7 place-items-center rounded-[6px] border border-[#e9e9e7] text-[11px] font-bold text-[#55534e]">{TEXT_STYLE_INFO[st].mark}</span>{TEXT_STYLE_INFO[st].name}</button>)}</div></div>}
      </div></div>, document.body)}

    {note && <div className="pointer-events-none fixed inset-x-0 z-[1040] flex justify-center px-4" style={{ bottom: `calc(${!wide && !panel ? (kb ? kb + 72 : full ? 74 : 160) : 24}px + env(safe-area-inset-bottom))` }}>
      <div role="status" className="pointer-events-auto flex max-w-[26rem] items-center gap-3 rounded-[10px] bg-[#2f2e2b] py-2.5 pl-4 pr-2 text-[13.5px] text-white shadow-[0_10px_30px_#00000040]" data-testid="maker-note">
        <span className="min-w-0 flex-1">{note.text}</span>
        {note.undo && <button type="button" onClick={undo} className="shrink-0 rounded-[6px] px-2.5 py-1 text-[13px] font-semibold text-[#9ec5ff] hover:bg-white/10" data-testid="maker-note-undo">Undo</button>}
        <button type="button" onClick={() => setNote(null)} aria-label="Close" className="shrink-0 rounded-[6px] p-1 text-white/60 hover:bg-white/10"><X className="h-4 w-4" /></button>
      </div></div>}

    {selling && <div className="kb-sheet fixed inset-0 z-[1050] flex items-end justify-center bg-black/40 p-2 sm:items-center" onClick={() => setSelling(false)}>
      <div role="dialog" aria-modal="true" aria-label="Price and submit" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2"><h2 className={`flex-1 text-lg font-semibold ${ink}`}>Price & submit</h2><button type="button" className={`${ghostBtn} px-1.5`} onClick={() => setSelling(false)} aria-label="Close"><X className="h-4 w-4" /></button></div>
        <Sell spec={spec} api={api} me={me} setMe={setMe} listedId={listedId} listed={listed} onListed={onListed} say={say} native={native} />
      </div></div>}
  </div>;

  return full ? createPortal(<div className="fixed inset-0 z-[1000] bg-white" style={{ paddingTop: "var(--sat,env(safe-area-inset-top))" }} data-testid="maker-full-screen">{body}</div>, document.body) : body;
}

/** A button on the phone's toolbar. */
function TB({ label, onClick, children, danger, disabled, testid }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean; disabled?: boolean; testid?: string }) {
  return <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled} aria-label={label} title={label} data-testid={testid}
    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors active:bg-white/15 disabled:opacity-35 ${danger ? "text-[#ff8a80]" : "text-white"}`}>{children}</button>;
}

/** A block's word and background colors (Notion's), for the phone's Color sheet. */
function ColorChoices({ b, onLook, done }: { b: Block; onLook: (p: Partial<PlugLook>) => void; done: () => void }) {
  const dot = (on: boolean) => `grid h-10 w-10 place-items-center rounded-[8px] border text-[15px] font-semibold ${on ? "ring-2 ring-[#37352f] ring-offset-1" : "border-[#e9e9e7]"}`;
  return <div className="p-4 pb-5" data-testid="maker-colors">
    <div className="flex items-center"><p className="flex-1 text-[14px] font-semibold">Color of {nameOf(b)}</p><button type="button" onClick={done} className="rounded-[6px] px-2 py-1 text-[14px] font-medium text-[#2383e2]">Done</button></div>
    <p className={`${lbl} mt-3`}>Words</p>
    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => onLook({ ink: undefined })} className={`${dot(!b.look?.ink)} bg-white`} aria-label="Default words">A</button>
      {INKS.map(([n, c]) => <button key={n} type="button" aria-label={`${n} words`} onClick={() => onLook({ ink: c })} className={`${dot(b.look?.ink === c)} bg-white`} style={{ color: c }}>A</button>)}</div>
    <p className={`${lbl} mt-4`}>Background</p>
    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => onLook({ bg: undefined })} className={`${dot(!b.look?.bg)} bg-white`} aria-label="No background" />
      {BGS.map(([n, c]) => <button key={n} type="button" aria-label={`${n} background`} onClick={() => onLook({ bg: c })} className={dot(b.look?.bg === c)} style={{ background: c }} />)}</div>
  </div>;
}

/** A plug's settings: its look (color, words, background, type, size, corners) and what's in it. */
function PlugSettings({ b, spec, set, remove, askAbout, dupe, move }: { b: Block; spec: MakerSpec; set: (b: Block) => void; remove: () => void; askAbout: () => void; dupe: () => void; move: (by: number) => void }) {
  const look = b.look ?? {};
  const setLook = (patch: Partial<PlugLook>) => { const next = { ...look, ...patch }; for (const k of Object.keys(next) as (keyof PlugLook)[]) if (next[k] === undefined) delete next[k]; set({ ...b, look: Object.keys(next).length ? next : undefined }); };
  const setBox = (patch: { w?: number; h?: number }) => { const next = { ...(b.box ?? {}), ...patch }; for (const k of Object.keys(next) as ("w" | "h")[]) if (next[k] === undefined) delete next[k]; const { box: _b, ...rest } = b; set((Object.keys(next).length ? { ...rest, box: next } : rest) as Block); };
  const I = kitIcon(BLOCK_INFO[b.type].icon);
  const chip = (on: boolean) => `h-8 rounded-[6px] px-2.5 text-[13px] ${on ? "bg-[#37352f] text-white" : "text-[#55534e] hover:bg-[#37352f0f]"}`;
  const dot = (on: boolean) => `h-7 w-7 rounded-[6px] border ${on ? "ring-2 ring-[#37352f] ring-offset-1" : "border-[#e9e9e7]"}`;
  return <div className="h-full overflow-y-auto px-4 py-3" data-testid="maker-plug-panel">
    <div className="flex items-center gap-2"><I className="h-4 w-4 text-[#787774]" aria-hidden /><b className="min-w-0 flex-1 truncate text-[14px] font-semibold">{b.title || BLOCK_INFO[b.type].name}</b>
      <button type="button" className={ghostBtn} onClick={askAbout}><Sparkles className="h-4 w-4 text-[#6e5ae0]" />Ask Ari</button>
      <button type="button" className={`${ghostBtn} px-1.5 hover:text-[#d44c47]`} onClick={remove} aria-label="Delete plug"><Trash2 className="h-4 w-4" /></button></div>
    <div className="mt-4 space-y-4">
      <div><span className={lbl}>Color</span><div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setLook({ color: undefined })} className={`${dot(!look.color)} bg-white text-[10px] text-[#787774]`} aria-label="Theme color">A</button>
        {ACCENTS.map((c) => <button key={c} type="button" aria-label={c} onClick={() => setLook({ color: c })} className={dot(look.color === c)} style={{ background: c }} />)}
        <input type="color" value={look.color ?? spec.theme.accent} onChange={(e) => setLook({ color: e.target.value })} aria-label="Your own color" className="h-7 w-9 cursor-pointer rounded-[6px] border border-[#e9e9e7] bg-white p-0.5" /></div></div>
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
      <div data-testid="plug-size-settings"><span className={lbl}>How wide</span><div className="flex flex-wrap items-center gap-1">
        {([[undefined, "Full"], [75, "3/4"], [66, "2/3"], [50, "Half"], [33, "1/3"]] as [number | undefined, string][]).map(([w, l]) => <button key={l} type="button" className={chip(b.box?.w === w)} onClick={() => setBox({ w })}>{l}</button>)}</div>
        <input type="range" min={20} max={100} value={b.box?.w ?? 100} onChange={(e) => setBox({ w: Number(e.target.value) >= 99 ? undefined : Number(e.target.value) })} aria-label="How wide, in percent" className="mt-2 w-full accent-[#37352f]" /></div>
      <div><span className={lbl}>How tall</span><div className="flex flex-wrap items-center gap-1">
        {([[undefined, "Fits"], [200, "Short"], [360, "Medium"], [520, "Tall"], [760, "Very tall"]] as [number | undefined, string][]).map(([h, l]) => <button key={l} type="button" className={chip(b.box?.h === h)} onClick={() => setBox({ h })}>{l}</button>)}</div>
        <input type="range" min={40} max={1200} step={8} value={b.box?.h ?? 40} onChange={(e) => setBox({ h: Number(e.target.value) <= 40 ? undefined : Number(e.target.value) })} aria-label="How tall, in pixels" className="mt-2 w-full accent-[#37352f]" /></div>
      <p className="text-[12px] leading-5 text-[#a5a29a]">On a computer you can also pick the plug and drag its blue edges, or drag it beside another plug and drag the space between them.</p>
      <div className="border-t border-[#e9e9e7] pt-4"><span className={lbl}>What's in it</span><BlockSettings b={b} spec={spec} set={set} move={move} remove={remove} dupe={dupe} /></div>
    </div>
  </div>;
}

/** A first plugin for someone with none: an empty page, ready for words, plugs or Ari. */
export const blankPlugin = (): MakerSpec => cleanSpec({ ...fromTemplate(null), name: "Untitled", layout: "page", theme: { id: "paper", corners: "square" }, blocks: [newText("p")] });
