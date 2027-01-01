// Sticky notes on any page (shared/pageStickies.ts). A small tab on the right edge of every screen adds a note to the
// page you're on; drag a note by its top bar (or its folded tab) anywhere, resize it from the corner, type in it. Its
// menu says what everything does in words (the owner, Jan 1, 2027: "as a new user idk what the other buttons mean"):
// the color, where it shows (this page, one plugin in every hub, or every page), fold it to a tab, take it off the
// screen (it stays in the Notes plugin) or delete it. Saved to the account, so notes follow you to every device.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Check, ChevronRight, EyeOff, Globe, GripHorizontal, LayoutGrid, MapPin, Minus, MoreHorizontal, Plus, StickyNote, Trash2, X } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { ADD_PAGE_STICKY, onStickyScreen, stickyPlugins, stickyScreen } from "@/lib/stickyPage";
import {
  EVERY_PAGE, STICKY_COLORS, changeSticky, cleanPageStickies, movedTo, newSticky, notesOn, offScreen, pageKey, placeOn, placeSticky, placeWords, removeSticky, resizedTo, screenOf, tabSpot,
  type PageSticky, type PageStickies as Stickies, type StickyPlace,
} from "@shared/pageStickies";

const makeId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const screenNow = () => ({ w: window.innerWidth, h: window.innerHeight });

/** The page you're on, kept up to date as the address or a hub's screen changes. */
function usePage(): string {
  const read = () => pageKey(window.location.pathname, window.location.hash, stickyScreen());
  const [page, setPage] = useState(read);
  useEffect(() => {
    const again = () => setPage(read());
    window.addEventListener("hashchange", again); window.addEventListener("popstate", again);
    const off = onStickyScreen(again);
    // Some screens change the address with replaceState, which sends no event: look again now and then.
    const t = window.setInterval(again, 1500);
    return () => { window.removeEventListener("hashchange", again); window.removeEventListener("popstate", again); off(); window.clearInterval(t); };
  }, []);
  return page;
}
function useScreen() {
  const [s, setS] = useState(screenNow);
  useEffect(() => { const on = () => setS(screenNow()); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return s;
}

export default function PageStickies() {
  const { data, setData } = useAppData<Stickies>("page-stickies", cleanPageStickies);
  const page = usePage(), screen = useScreen();
  const [menu, setMenu] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const add = () => { const id = makeId(); setData((d) => ({ ...newSticky(d, page, id, Date.now(), screenNow()), button: true })); setFresh(id); setMenu(false); };
  const addRef = useRef(add); addRef.current = add;
  useEffect(() => { const on = () => addRef.current(); window.addEventListener(ADD_PAGE_STICKY, on); return () => window.removeEventListener(ADD_PAGE_STICKY, on); }, []);
  const change = (id: string, patch: Partial<Omit<PageSticky, "id">>) => setData((d) => changeSticky(d, id, patch, Date.now()));
  const notes = notesOn(data, page);

  return <>
    {notes.map((n) => <Note key={n.id} n={n} page={page} screen={screen} focus={fresh === n.id} onChange={(p) => change(n.id, p)} onRemove={() => setData((d) => removeSticky(d, n.id))}
      onPlace={(w) => setData((d) => placeSticky(d, n.id, w, Date.now()))} onOff={() => setData((d) => offScreen(d, n.id, true, Date.now()))} />)}
    {data.button && <StickyTab x={data.tabX} y={data.tabY} screen={screen} menu={menu} onTap={() => setMenu((v) => !v)} count={notes.length}
      onMoved={(spot) => setData((d) => ({ ...d, ...spot }))}>
      {menu && <div className={`absolute ${data.tabX > 0.5 ? "right-12" : "left-12"} ${data.tabY > 0.6 ? "bottom-0" : "top-0"} w-56 rounded-2xl bg-white p-1.5 text-sm text-slate-800 shadow-[0_12px_32px_#0003] ring-1 ring-black/5`} role="menu">
        <button type="button" role="menuitem" onClick={add} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left font-bold hover:bg-slate-100" data-testid="page-sticky-add"><Plus size={16} aria-hidden="true" />New sticky note here</button>
        {notes.some((n) => !n.min) && <button type="button" role="menuitem" onClick={() => { setData((d) => ({ ...d, notes: d.notes.map((x) => (notes.some((y) => y.id === x.id) ? { ...x, min: true } : x)) })); setMenu(false); }} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-slate-100"><Minus size={16} aria-hidden="true" />Fold the notes here</button>}
        {data.notes.filter((x) => x.off).slice(-4).reverse().map((x) => <button key={x.id} type="button" role="menuitem" onClick={() => { setData((d) => placeSticky(offScreen(d, x.id, false, Date.now()), x.id, { kind: "page", page }, Date.now())); setMenu(false); }} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-slate-100" data-testid="page-sticky-back">
          <span className="h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-black/10" style={{ background: x.color }} aria-hidden="true" /><span className="min-w-0 flex-1 truncate">Put back: {x.text.split("\n")[0] || "Empty note"}</span></button>)}
        <button type="button" role="menuitem" onClick={() => { setData((d) => ({ ...d, button: false })); setMenu(false); }} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left text-slate-500 hover:bg-slate-100"><X size={16} aria-hidden="true" />Hide this button</button>
        <p className="px-3 pb-1.5 pt-1 text-[11.5px] leading-snug text-slate-400">Bring it back from the Add menu: Sticky note.</p>
      </div>}
    </StickyTab>}
  </>;
}

/** The sticky note button. Tap: its menu. Press and drag: put it anywhere; it stays where it's let go, saved to the
 *  account. Flat against the right edge when it's there (where it starts), a round-cornered square anywhere else. */
function StickyTab({ x, y, screen, menu, onTap, onMoved, count, children }: { x: number; y: number; screen: { w: number; h: number }; menu: boolean; onTap: () => void; onMoved: (spot: { tabX: number; tabY: number }) => void; count: number; children?: ReactNode }) {
  const SIZE = 44;
  const edge = x >= 1;
  const w = edge ? 32 : SIZE;
  const at = { left: Math.round(x * Math.max(0, screen.w - w)), top: Math.round(y * screen.h - SIZE / 2) };
  const [live, setLive] = useState<{ left: number; top: number } | null>(null);
  const start = useRef<{ px: number; py: number; left: number; top: number; moved: boolean } | null>(null);
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => { start.current = { px: e.clientX, py: e.clientY, left: at.left, top: at.top, moved: false }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = start.current; if (!s) return;
    const dx = e.clientX - s.px, dy = e.clientY - s.py;
    if (!s.moved && Math.hypot(dx, dy) < 8) return;
    s.moved = true;
    setLive({ left: Math.max(0, Math.min(screen.w - SIZE, s.left + dx)), top: Math.max(0, Math.min(screen.h - SIZE, s.top + dy)) });
  };
  const up = () => {
    const s = start.current; start.current = null;
    if (!s) return;
    if (!s.moved) { onTap(); return; }
    if (live) onMoved(tabSpot(live.left, live.top, screen, { w: SIZE, h: SIZE }));
    setLive(null);
  };
  const box = live ?? at;
  const flat = !live && edge;
  return <div className="fixed z-[640]" style={{ left: flat ? undefined : box.left, right: flat ? 0 : undefined, top: box.top }} data-testid="page-sticky-tab">
    <button type="button" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setLive(null); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTap(); } }}
      aria-expanded={menu} aria-label="Sticky notes. Drag to move it."
      className={`grid touch-none select-none place-items-center bg-amber-300/90 text-amber-950 shadow-[0_4px_14px_#0002] ring-1 ring-black/5 backdrop-blur ${flat ? "h-11 w-8 rounded-l-xl" : "h-11 w-11 rounded-2xl"} ${live ? "scale-110 cursor-grabbing shadow-[0_10px_24px_#0003]" : "active:scale-95"}`}
      data-testid="page-sticky-button">
      <StickyNote size={17} aria-hidden="true" />{count > 0 && <span className="sr-only">{count} on this page</span>}
    </button>
    {children}
  </div>;
}

/** What a note's menu offers. Every row says what it does. */
function NoteMenu({ n, page, onColor, onPlace, onFold, onOff, onDelete, onClose, anchor }: {
  n: PageSticky; page: string; onColor: (c: string) => void; onPlace: (w: StickyPlace) => void; onFold: () => void; onOff: () => void; onDelete: () => void; onClose: () => void;
  anchor: { left: number; top: number; width: number };
}) {
  const [sure, setSure] = useState(false);
  const [others, setOthers] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const t = window.setTimeout(() => document.addEventListener("pointerdown", away), 0);
    document.addEventListener("keydown", esc);
    return () => { window.clearTimeout(t); document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  const here = screenOf(page);
  const list = stickyPlugins();
  const herePlugin = list.find((p) => p.key === here);
  const W = 264;
  const left = Math.max(8, Math.min(window.innerWidth - W - 8, anchor.left + anchor.width - W));
  const top = Math.max(8, Math.min(window.innerHeight - 420, anchor.top + 44));
  const on = (w: "page" | "every" | "plugin", key?: string) => (w === "every" ? !n.plugin && n.page === EVERY_PAGE : w === "page" ? !n.plugin && n.page !== EVERY_PAGE : n.plugin === key);
  const row = "flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] text-slate-800 hover:bg-slate-100";
  const pick = (label: string, icon: ReactNode, active: boolean, run: () => void, testId: string) => <button type="button" role="menuitemradio" aria-checked={active} onClick={run} className={row} data-testid={testId}>
    <span className="grid h-5 w-5 shrink-0 place-items-center text-slate-500" aria-hidden="true">{icon}</span><span className="min-w-0 flex-1 truncate">{label}</span>{active && <Check size={16} className="shrink-0 text-slate-900" aria-hidden="true" />}</button>;
  return <div ref={box} role="menu" aria-label="Note options" className="fixed z-[660] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-2xl bg-white p-1.5 shadow-[0_18px_48px_#0000003d] ring-1 ring-black/5" style={{ left, top, width: W }} data-testid="page-sticky-menu">
    <p className="px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-wide text-slate-400">Color</p>
    <div className="flex gap-2 px-3 pb-2" role="radiogroup" aria-label="Color">
      {STICKY_COLORS.map((c) => <button key={c} type="button" role="radio" aria-checked={n.color === c} aria-label={`Color ${STICKY_COLORS.indexOf(c) + 1}`} onClick={() => onColor(c)}
        className={`grid h-8 w-8 place-items-center rounded-full ring-1 ring-black/10 ${n.color === c ? "ring-2 ring-slate-900" : ""}`} style={{ background: c }}>{n.color === c && <Check size={14} className="text-black/70" aria-hidden="true" />}</button>)}
    </div>
    <p className="px-3 pb-1 pt-2 text-[12px] font-semibold uppercase tracking-wide text-slate-400">Show on</p>
    {pick("This page", <MapPin size={16} />, on("page"), () => onPlace({ kind: "page", page }), "page-sticky-on-page")}
    {herePlugin && pick(`${herePlugin.name}, in every hub`, <LayoutGrid size={16} />, on("plugin", herePlugin.key), () => onPlace({ kind: "plugin", key: herePlugin.key, name: herePlugin.name }), "page-sticky-on-plugin")}
    {pick("Every page", <Globe size={16} />, on("every"), () => onPlace({ kind: "every" }), "page-sticky-on-every")}
    {list.length > 0 && <button type="button" onClick={() => setOthers((v) => !v)} aria-expanded={others} className={row} data-testid="page-sticky-other-plugin">
      <span className="grid h-5 w-5 shrink-0 place-items-center text-slate-500" aria-hidden="true"><LayoutGrid size={16} /></span><span className="min-w-0 flex-1">Pin to a plugin…</span>
      <ChevronRight size={16} className={`shrink-0 text-slate-400 transition-transform ${others ? "rotate-90" : ""}`} aria-hidden="true" /></button>}
    {others && <div className="mx-1 mb-1 max-h-52 overflow-y-auto rounded-xl bg-slate-50 p-1" data-testid="page-sticky-plugins">
      {list.map((p) => <button key={p.key} type="button" role="menuitemradio" aria-checked={n.plugin === p.key} onClick={() => onPlace({ kind: "plugin", key: p.key, name: p.name })}
        className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-3 text-left text-[14px] text-slate-800 hover:bg-white"><span className="min-w-0 flex-1 truncate">{p.name}</span>{n.plugin === p.key && <Check size={15} aria-hidden="true" />}</button>)}
    </div>}
    <div className="my-1 h-px bg-slate-100" />
    <button type="button" role="menuitem" onClick={onFold} className={row} data-testid="page-sticky-fold"><Minus size={16} className="shrink-0 text-slate-500" aria-hidden="true" /><span>Fold to a small tab</span></button>
    <button type="button" role="menuitem" onClick={onOff} className={row} data-testid="page-sticky-off"><EyeOff size={16} className="shrink-0 text-slate-500" aria-hidden="true" />
      <span className="min-w-0"><span className="block">Take off the screen</span><span className="block text-[12px] text-slate-500">It stays in the Notes plugin</span></span></button>
    <button type="button" role="menuitem" onClick={() => (sure || !n.text.trim() ? onDelete() : setSure(true))} className={`${row} ${sure ? "bg-red-50 !text-red-700" : "!text-red-600"}`} data-testid="page-sticky-delete">
      <Trash2 size={16} className="shrink-0" aria-hidden="true" /><span>{sure ? "Tap again to delete for good" : "Delete note"}</span></button>
  </div>;
}

function Note({ n, page, screen, focus, onChange, onRemove, onPlace, onOff }: { n: PageSticky; page: string; screen: { w: number; h: number }; focus: boolean; onChange: (p: Partial<Omit<PageSticky, "id">>) => void; onRemove: () => void;
  onPlace: (w: StickyPlace) => void; onOff: () => void }) {
  const at = placeOn(n, screen);
  // While dragging or resizing, the note's box lives here; it's saved once, when you let go.
  const [live, setLive] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const start = useRef<{ px: number; py: number; box: typeof at; mode: "move" | "size"; moved: boolean } | null>(null);
  const [text, setText] = useState(n.text);
  const [menu, setMenu] = useState(false);
  const typing = useRef<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (typing.current == null) setText(n.text); }, [n.text]);
  useEffect(() => { if (focus) area.current?.focus(); }, [focus]);
  const type = (v: string) => { setText(v); if (typing.current) window.clearTimeout(typing.current); typing.current = window.setTimeout(() => { typing.current = null; onChange({ text: v }); }, 400); };
  useEffect(() => () => { if (typing.current) window.clearTimeout(typing.current); }, []);
  /** What's been typed, saved now, with anything else that changes. */
  const save = (patch: Partial<Omit<PageSticky, "id">> = {}) => { if (typing.current) { window.clearTimeout(typing.current); typing.current = null; onChange({ text, ...patch }); } else if (Object.keys(patch).length) onChange(patch); };

  const down = (e: ReactPointerEvent, mode: "move" | "size") => {
    // A press on the Options or Done chip isn't a drag; a press on the folded note's own pill is (the owner, Jan 1,
    // 2027: "I can't move this note thing and or remove it": the pill is itself a button, so it was skipped too).
    const hit = (e.target as HTMLElement).closest("button");
    if (mode === "move" && hit && hit !== e.currentTarget) return;
    e.preventDefault();
    start.current = { px: e.clientX, py: e.clientY, box: live ?? at, mode, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    const s = start.current; if (!s) return;
    const dx = e.clientX - s.px, dy = e.clientY - s.py;
    if (!s.moved && Math.hypot(dx, dy) < 4) return;
    s.moved = true;
    if (s.mode === "move") setLive({ ...s.box, left: Math.max(0, Math.min(screen.w - 40, s.box.left + dx)), top: Math.max(0, Math.min(screen.h - 36, s.box.top + dy)) });
    else { const r = resizedTo(s.box.width + dx, s.box.height + dy); setLive({ ...s.box, width: Math.min(r.w, screen.w - s.box.left - 4), height: Math.min(r.h, screen.h - s.box.top - 4) }); }
  };
  const up = () => {
    const s = start.current; start.current = null;
    const tapped = s && !s.moved;
    if (s && live) onChange(s.mode === "move" ? movedTo(live.left, live.top, screen) : resizedTo(live.width, live.height));
    setLive(null);
    return tapped;
  };
  const box = live ?? at;
  const where = placeWords(n, page);
  const dragging = !!live && start.current?.mode === "move";

  // Folded: a small tab. Drag it anywhere; tap it to open; × takes it off the screen (it stays in the Notes plugin).
  if (n.min) return <div className={`fixed z-[630] flex items-center rounded-full shadow-[0_6px_18px_#0002] ring-1 ring-black/5 ${dragging ? "scale-105" : ""}`}
    style={{ left: box.left, top: box.top, maxWidth: box.width + 34, height: box.height, background: n.color }} data-testid="page-sticky-folded-box">
    <button type="button" onPointerDown={(e) => down(e, "move")} onPointerMove={move} onPointerUp={() => { if (up()) onChange({ min: false }); }} onPointerCancel={() => { start.current = null; setLive(null); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange({ min: false }); } }}
      className={`flex h-full min-w-0 touch-none select-none items-center gap-1.5 truncate pl-3.5 pr-1 text-left text-[14px] font-semibold text-black/75 ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      data-testid="page-sticky-folded" aria-label={`Open sticky note: ${text.split("\n")[0] || "empty"}. Drag to move it.`}>
      <StickyNote size={15} className="shrink-0" aria-hidden="true" /><span className="truncate">{text.split("\n")[0] || "Note"}</span></button>
    <button type="button" onClick={() => { save(); onOff(); }} className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-black/55 hover:bg-black/[.08]"
      aria-label="Take this note off the screen (it stays in Notes)" title="Take off the screen" data-testid="page-sticky-folded-off"><X size={14} aria-hidden="true" /></button>
  </div>;

  const chip = "inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full bg-black/[.07] text-[14px] font-semibold text-black/75 hover:bg-black/[.12] active:bg-black/[.16]";
  return <div className="fixed z-[630] flex flex-col overflow-hidden rounded-2xl shadow-[0_14px_34px_#17152b38] ring-1 ring-black/5" data-testid="page-sticky"
    style={{ left: box.left, top: box.top, width: box.width, height: box.height, background: n.color, transform: dragging ? "rotate(-1deg) scale(1.02)" : undefined }}>
    {/* The top bar: hold anywhere on it and drag to move the note. */}
    <div className="flex h-11 shrink-0 cursor-grab touch-none select-none items-center gap-1.5 pl-2 pr-1.5 active:cursor-grabbing" onPointerDown={(e) => down(e, "move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      title="Drag to move" data-testid="page-sticky-bar">
      <GripHorizontal size={18} className="shrink-0 text-black/35" aria-hidden="true" />
      <span className="min-w-0 flex-1" />
      <button type="button" className={`${chip} w-8`} onClick={() => { save(); setMenu((v) => !v); }} aria-haspopup="menu" aria-expanded={menu} aria-label="Note options" title="Options" data-testid="page-sticky-more"><MoreHorizontal size={18} aria-hidden="true" /></button>
      {/* Done: saves what's written, puts the keyboard away and folds the note to its tab (the owner, Jan 1, 2027:
          "the done button doesn't fit the correct look of the other buttons"): the same round chip as Options. */}
      <button type="button" className={`${chip} px-3`} onClick={() => { area.current?.blur(); save({ min: true }); setMenu(false); }} data-testid="page-sticky-done"><Check size={16} aria-hidden="true" />Done</button>
    </div>
    <label className="sr-only" htmlFor={`ps-${n.id}`}>Sticky note</label>
    <textarea id={`ps-${n.id}`} ref={area} value={text} onChange={(e) => type(e.target.value)} onBlur={() => save()}
      placeholder="Write anything…" className="min-h-0 w-full flex-1 resize-none bg-transparent px-3.5 pb-7 pt-0.5 text-[16px] leading-snug text-black/85 outline-none placeholder:text-black/35" />
    {/* Where it shows, in words, at its foot (the menu's Show on changes it). */}
    <span className="pointer-events-none absolute bottom-1.5 left-3.5 right-9 truncate text-[12px] font-medium text-black/40" data-testid="page-sticky-where">{where}</span>
    <div className="absolute bottom-0 right-0 h-8 w-8 cursor-nwse-resize touch-none" onPointerDown={(e) => down(e, "size")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="separator" aria-label="Drag to resize the note" data-testid="page-sticky-resize">
      <svg viewBox="0 0 16 16" className="absolute bottom-1.5 right-1.5 h-3.5 w-3.5 text-black/35" aria-hidden="true"><path d="M15 6 6 15M15 11l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
    </div>
    {menu && <NoteMenu n={{ ...n, text }} page={page} anchor={box} onClose={() => setMenu(false)}
      onColor={(c) => onChange({ color: c })} onPlace={(w) => { save(); onPlace(w); }} onFold={() => { save({ min: true }); setMenu(false); }}
      onOff={() => { save(); setMenu(false); onOff(); }} onDelete={() => { setMenu(false); onRemove(); }} />}
  </div>;
}
