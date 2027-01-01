// Sticky notes on any page (shared/pageStickies.ts). A small tab on the right edge of every screen adds a note to the
// page you're on; drag a note by its top strip, resize it from the corner, type in it, change its color, fold it to a
// small tab, or put it on every page. Saved to the account, so the notes follow you to your phone, iPad and computer.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Globe, GripHorizontal, Minus, Palette, Plus, StickyNote, Trash2, X } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { ADD_PAGE_STICKY, onStickyScreen, stickyScreen } from "@/lib/stickyPage";
import {
  EVERY_PAGE, STICKY_COLORS, changeSticky, cleanPageStickies, movedTo, newSticky, notesOn, pageKey, placeOn, removeSticky, resizedTo, tabSpot,
  type PageSticky, type PageStickies as Stickies,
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
    {notes.map((n) => <Note key={n.id} n={n} page={page} screen={screen} focus={fresh === n.id} onChange={(p) => change(n.id, p)} onRemove={() => setData((d) => removeSticky(d, n.id))} />)}
    {data.button && <StickyTab x={data.tabX} y={data.tabY} screen={screen} menu={menu} onTap={() => setMenu((v) => !v)} count={notes.length}
      onMoved={(spot) => setData((d) => ({ ...d, ...spot }))}>
      {menu && <div className={`absolute ${data.tabX > 0.5 ? "right-12" : "left-12"} ${data.tabY > 0.6 ? "bottom-0" : "top-0"} w-56 rounded-2xl bg-white p-1.5 text-sm text-slate-800 shadow-[0_12px_32px_#0003] ring-1 ring-black/5`} role="menu">
        <button type="button" role="menuitem" onClick={add} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left font-bold hover:bg-slate-100" data-testid="page-sticky-add"><Plus size={16} aria-hidden="true" />New sticky note here</button>
        {notes.some((n) => !n.min) && <button type="button" role="menuitem" onClick={() => { setData((d) => ({ ...d, notes: d.notes.map((x) => (notes.some((y) => y.id === x.id) ? { ...x, min: true } : x)) })); setMenu(false); }} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-left hover:bg-slate-100"><Minus size={16} aria-hidden="true" />Fold the notes here</button>}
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

function Note({ n, page, screen, focus, onChange, onRemove }: { n: PageSticky; page: string; screen: { w: number; h: number }; focus: boolean; onChange: (p: Partial<Omit<PageSticky, "id">>) => void; onRemove: () => void }) {
  const at = placeOn(n, screen);
  // While dragging or resizing, the note's box lives here; it's saved once, when you let go.
  const [live, setLive] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const start = useRef<{ px: number; py: number; box: typeof at; mode: "move" | "size" } | null>(null);
  const [text, setText] = useState(n.text);
  const [sure, setSure] = useState(false);
  const typing = useRef<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (typing.current == null) setText(n.text); }, [n.text]);
  useEffect(() => { if (focus) area.current?.focus(); }, [focus]);
  const type = (v: string) => { setText(v); if (typing.current) window.clearTimeout(typing.current); typing.current = window.setTimeout(() => { typing.current = null; onChange({ text: v }); }, 400); };
  useEffect(() => () => { if (typing.current) window.clearTimeout(typing.current); }, []);

  const down = (e: ReactPointerEvent, mode: "move" | "size") => {
    if ((e.target as HTMLElement).closest("button") && mode === "move") return;
    e.preventDefault();
    start.current = { px: e.clientX, py: e.clientY, box: live ?? at, mode };
    setLive(live ?? at);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent) => {
    const s = start.current; if (!s) return;
    const dx = e.clientX - s.px, dy = e.clientY - s.py;
    if (s.mode === "move") setLive({ ...s.box, left: Math.max(0, Math.min(screen.w - 40, s.box.left + dx)), top: Math.max(0, Math.min(screen.h - 36, s.box.top + dy)) });
    else { const r = resizedTo(s.box.width + dx, s.box.height + dy); setLive({ ...s.box, width: Math.min(r.w, screen.w - s.box.left - 4), height: Math.min(r.h, screen.h - s.box.top - 4) }); }
  };
  const up = () => {
    const s = start.current; start.current = null;
    if (s && live) onChange(s.mode === "move" ? movedTo(live.left, live.top, screen) : resizedTo(live.width, live.height));
    setLive(null);
  };
  const box = live ?? at;
  const every = n.page === EVERY_PAGE;
  const nextColor = STICKY_COLORS[(STICKY_COLORS.indexOf(n.color as typeof STICKY_COLORS[number]) + 1) % STICKY_COLORS.length];
  const iconBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-black/55 hover:bg-black/5";

  if (n.min) return <button type="button" onClick={() => onChange({ min: false })} className="fixed z-[630] flex items-center gap-1.5 truncate rounded-xl px-3 text-left text-[13px] font-semibold text-black/75 shadow-[0_6px_18px_#0002] ring-1 ring-black/5"
    style={{ left: box.left, top: box.top, maxWidth: box.width, height: box.height, background: n.color }} data-testid="page-sticky-folded" aria-label={`Open sticky note: ${text.split("\n")[0] || "empty"}`}>
    <StickyNote size={14} className="shrink-0" aria-hidden="true" /><span className="truncate">{text.split("\n")[0] || "Note"}</span></button>;

  return <div className="fixed z-[630] flex flex-col rounded-xl shadow-[0_12px_30px_#17152b33] ring-1 ring-black/5" data-testid="page-sticky"
    style={{ left: box.left, top: box.top, width: box.width, height: box.height, background: n.color, transform: live && start.current?.mode === "move" ? "rotate(-1deg) scale(1.02)" : undefined }}>
    <div className="flex cursor-grab touch-none items-center gap-0.5 px-1 pt-1 active:cursor-grabbing" onPointerDown={(e) => down(e, "move")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <GripHorizontal size={16} className="mx-1 shrink-0 text-black/35" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate text-[10.5px] font-bold uppercase tracking-wide text-black/40">{every ? "Every page" : ""}</span>
      <button type="button" className={iconBtn} onClick={() => onChange({ color: nextColor })} aria-label="Change color" title="Color"><Palette size={15} aria-hidden="true" /></button>
      <button type="button" className={iconBtn} onClick={() => onChange({ page: every ? page : EVERY_PAGE })} aria-pressed={every} aria-label={every ? "Only on this page" : "Show on every page"} title={every ? "Only on this page" : "Show on every page"}><Globe size={15} className={every ? "text-black/80" : ""} aria-hidden="true" /></button>
      <button type="button" className={iconBtn} onClick={() => { if (typing.current) { window.clearTimeout(typing.current); typing.current = null; onChange({ text, min: true }); } else onChange({ min: true }); }} aria-label="Fold" title="Fold"><Minus size={15} aria-hidden="true" /></button>
      {/* Done: saves what's written, puts the keyboard away and folds the note to its tab (the owner, Jan 1, 2027:
          "There needs to be a done button when a user is done writing"). */}
      <button type="button" className="ml-0.5 h-8 shrink-0 rounded-lg bg-black/80 px-2.5 text-[13px] font-semibold text-white" onClick={() => { if (typing.current) { window.clearTimeout(typing.current); typing.current = null; } area.current?.blur(); onChange({ text, min: true }); }} data-testid="page-sticky-done">Done</button>
      {sure ? <button type="button" className="h-8 shrink-0 rounded-lg bg-red-600 px-2 text-[12px] font-bold text-white" onClick={onRemove} onBlur={() => setSure(false)} autoFocus>Delete</button>
        : <button type="button" className={iconBtn} onClick={() => (text.trim() ? setSure(true) : onRemove())} aria-label="Delete note" title="Delete"><Trash2 size={15} aria-hidden="true" /></button>}
    </div>
    <label className="sr-only" htmlFor={`ps-${n.id}`}>Sticky note</label>
    <textarea id={`ps-${n.id}`} ref={area} value={text} onChange={(e) => type(e.target.value)} onBlur={() => { if (typing.current) { window.clearTimeout(typing.current); typing.current = null; onChange({ text }); } }}
      placeholder="Write anything…" className="min-h-0 w-full flex-1 resize-none bg-transparent px-3 pb-5 pt-1 text-[14.5px] leading-snug text-black/85 outline-none placeholder:text-black/35" />
    <div className="absolute bottom-0 right-0 h-7 w-7 cursor-nwse-resize touch-none" onPointerDown={(e) => down(e, "size")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="separator" aria-label="Resize note" data-testid="page-sticky-resize">
      <svg viewBox="0 0 16 16" className="absolute bottom-1 right-1 h-3.5 w-3.5 text-black/35" aria-hidden="true"><path d="M15 6 6 15M15 11l-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
    </div>
  </div>;
}
