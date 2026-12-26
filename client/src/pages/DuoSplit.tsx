// Todo Super App split screen: /#/duo. Two views open at once, one on each side of the iPhone Duo's
// fold: LifeHub and WorkHub, or the To-Do list and Notes, or any two LifeHub sections.
// No bars across the top: a small handle on the fold opens the Duo menu (components/DuoControls.tsx,
// the same one as in Customize): what each side shows, swap, close the split, or turn Duo off.
// ONE floating button serves both sides: drag it to a side and it adds to
// (or asks the AI in) that side's hub. Each pane hides its own buttons (lib/duoPaneBridge.ts).
// Each pane is the real app in a frame named "duo-pane-left" / "duo-pane-right", so it keeps the
// phone layout that fits half the screen, remembers its own place (useStayOnRefresh), and saves
// straight to the account. When one pane saves, the other catches up at once (lib/paneSync).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { Redirect, useLocation } from "wouter";
import { GripVertical, GripHorizontal, Plus, Sparkles, X } from "lucide-react";
import type { DuoPaneAction, DuoPaneReply } from "@/lib/duoPaneBridge";
import { PANE_AUTH, PANE_AUTH_ASK, useAuth } from "@/context/AuthContext";
import { DUO_OFF_MESSAGE, splitDirection } from "@/lib/useAriseDuo";
import { PANE_OPTIONS, paneOptionsFor, useSplitPicks, type SplitSide } from "@/lib/duoSplit";
import DuoControls, { DUO_CLOSE_SPLIT_MESSAGE } from "@/components/DuoControls";
import { DUO_SWITCH_MESSAGE, type DuoSwitchMessage } from "@/components/HubSwitch";
import { useNight } from "@/lib/useNight";
import { sendBackdrop } from "@/lib/nativeBackdrop";

// Kept for anything that imported the list from here before it moved to lib/duoSplit.ts.
export { PANE_OPTIONS };

const FAB_KEY = "arise_duo_split_fab";
type Side = SplitSide;
// Where the fold is, when the browser says (otherwise the two views share the screen evenly).
const knowsFold = () => { try { return CSS.supports("width", "env(viewport-segment-width 0 0, 1px)"); } catch { return false; } };

export default function DuoSplit() {
  const { user, token } = useAuth();
  // The strips behind the iPhone's clock and Home bar: the hubs' page color, day or night (one setting for every hub).
  // The two sides sit between them; a side can't see the iPhone's safe area, so it used to run under the clock.
  const night = useNight("life");
  const strip = night ? "#111a2e" : "#f6f7fc";
  useEffect(() => { sendBackdrop(strip); document.documentElement.style.backgroundColor = strip; document.body.style.backgroundColor = strip; }, [strip]);
  const [, navigate] = useLocation();
  const canWork = !!user && (user.role === "teacher" || !!user.isAdmin);
  const [picks, setPicks] = useSplitPicks(canWork);
  const [dir, setDir] = useState<"book" | "stack">(() => splitDirection());
  const [fabSide, setFabSide] = useState<Side>(() => { try { return localStorage.getItem(FAB_KEY) === "left" ? "left" : "right"; } catch { return "right"; } });
  const [fabMenu, setFabMenu] = useState(false);
  const [foldMenu, setFoldMenu] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number; over: Side } | null>(null);
  const [toast, setToast] = useState("");
  const panes = useRef<Record<Side, HTMLElement | null>>({ left: null, right: null });
  // Every view opened here stays loaded (hidden when it isn't showing), so changing a side, swapping sides or
  // coming back to a view is instant: nothing reloads. The views sit in one layer over both sides.
  const [loaded, setLoaded] = useState<string[]>([]);
  const frameEls = useRef<Record<string, HTMLIFrameElement | null>>({});
  /** Where the fold is, as a share of the screen (drag the handle to change it; remembered on this device). */
  const [split, setSplit] = useState(() => { try { const v = Number(localStorage.getItem("arise_duo_split_at")); return v >= 0.2 && v <= 0.8 ? v : 0.5; } catch { return 0.5; } });
  const area = useRef<HTMLDivElement | null>(null);
  const handleDrag = useRef<{ moved: boolean } | null>(null);
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const before = document.title;
    document.title = "Todo Super App";
    const update = () => setDir(splitDirection());
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => { document.title = before; window.removeEventListener("resize", update); window.removeEventListener("orientationchange", update); };
  }, []);

  useEffect(() => { try { localStorage.setItem(FAB_KEY, fabSide); } catch { /* not remembered */ } }, [fabSide]);
  useEffect(() => { try { localStorage.setItem("arise_duo_split_at", String(split)); } catch { /* not remembered */ } }, [split]);
  useEffect(() => { setLoaded((was) => { const add = [picks.left, picks.right].filter((id) => !was.includes(id)); return add.length ? [...was, ...add].slice(-6) : was; }); }, [picks.left, picks.right]);

  // A pane answers when it couldn't do what the button asked (no AI assistant added there, say).
  useEffect(() => {
    const onReply = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const r = e.data as Partial<DuoPaneReply> | null;
      if (!r || r.type !== "arise-duo-result" || r.ok) return;
      setToast(r.action === "ai" ? "Arise Intelligence couldn't open on this side." : "There's nothing to add on this side.");
    };
    window.addEventListener("message", onReply);
    return () => window.removeEventListener("message", onReply);
  }, []);
  // "Turn split screen off" or "Close split screen" from the Duo menu — here, or inside either pane.
  const backTo = picks.left === "workhub" ? "/workhub" : "/lifehub";
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const t = (e.data as { type?: string } | null)?.type;
      if (t === DUO_OFF_MESSAGE || t === DUO_CLOSE_SPLIT_MESSAGE) navigate(backTo);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [backTo, navigate]);
  // The Work / Life / Family switch in a side's header changes what that side shows (components/HubSwitch.tsx).
  // If the other side already shows that hub, the two sides swap.
  useEffect(() => {
    const onSwitch = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const m = e.data as Partial<DuoSwitchMessage> | null;
      if (!m || m.type !== DUO_SWITCH_MESSAGE) return;
      const id = m.hub === "workhub" ? "workhub" : m.hub === "familyhub" ? "familyhub" : m.hub === "lifehub" ? "home" : null;
      if (!id || !paneOptionsFor(canWork).some((o) => o.id === id)) return;
      setPicks((p) => {
        const side: Side | null = frameEls.current[p.left]?.contentWindow === e.source ? "left" : frameEls.current[p.right]?.contentWindow === e.source ? "right" : null;
        if (!side) return p;
        const other: Side = side === "left" ? "right" : "left";
        return p[other] === id ? { ...p, [side]: id, [other]: p[side] } : { ...p, [side]: id };
      });
    };
    window.addEventListener("message", onSwitch);
    return () => window.removeEventListener("message", onSwitch);
  }, [canWork, setPicks]);
  // Each side is signed in as this app: a side asks when it opens, and both are told again if the sign-in changes
  // (AuthContext). Only to our own two frames.
  const auth = useRef({ user, token });
  // Our own page's origin ("*" only where the iPhone app's custom scheme reports none).
  const here = (() => { try { const o = window.location.origin; return o && o !== "null" ? o : "*"; } catch { return "*"; } })();
  auth.current = { user, token };
  useEffect(() => {
    const ours = (w: MessageEventSource | null) => Object.values(frameEls.current).some((f) => f?.contentWindow && f.contentWindow === w);
    const onAsk = (e: MessageEvent) => {
      if ((e.data as { type?: string } | null)?.type !== PANE_AUTH_ASK || !ours(e.source)) return;
      (e.source as Window).postMessage({ type: PANE_AUTH, ...auth.current }, here);
    };
    window.addEventListener("message", onAsk);
    return () => window.removeEventListener("message", onAsk);
  }, []);
  useEffect(() => {
    for (const f of Object.values(frameEls.current)) try { f?.contentWindow?.postMessage({ type: PANE_AUTH, user, token }, here); } catch { /* not open yet: it asks */ }
  }, [user, token]);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(""), 3500); return () => window.clearTimeout(t); }, [toast]);

  if (!user) return <Redirect to="/signin" replace />;

  const options = paneOptionsFor(canWork);
  const optFor = (side: Side) => options.find((o) => o.id === picks[side]) || options[0];
  const sideName = (side: Side) => (dir === "book" ? (side === "left" ? "Left side" : "Right side") : (side === "left" ? "Top" : "Bottom"));

  // The one floating button: tap for Add / Ask AI on its side, or drag it to the other side.
  const sideAt = (x: number, y: number): Side => {
    const r = panes.current.left?.getBoundingClientRect();
    if (!r) return fabSide;
    return dir === "book" ? (x <= r.right ? "left" : "right") : (y <= r.bottom ? "left" : "right");
  };
  const onDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current; if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return;
    p.moved = true;
    setFabMenu(false);
    setDrag({ x: e.clientX, y: e.clientY, over: sideAt(e.clientX, e.clientY) });
  };
  const onUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const p = press.current; press.current = null;
    if (p?.moved) { setFabSide(sideAt(e.clientX, e.clientY)); setDrag(null); return; }
    setFabMenu((v) => !v);
  };
  const act = (action: DuoPaneAction) => {
    setFabMenu(false);
    frameEls.current[picks[fabSide]]?.contentWindow?.postMessage({ type: "arise-duo-action", action }, window.location.origin);
  };

  const fab = (
    // Above each side's own bottom bar (the side's phone look, Dec 5, 2026), not over its buttons.
    <div className="pointer-events-none absolute bottom-[5.5rem] right-4 z-30 flex flex-col items-end gap-2">
      {fabMenu && <div role="menu" aria-label={`For the ${sideName(fabSide).toLowerCase()}`} className="pointer-events-auto w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl" data-testid="duo-fab-menu">
        <p className="px-3 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">{sideName(fabSide)}: {optFor(fabSide).label}</p>
        <button type="button" role="menuitem" onClick={() => act("add")} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"><Plus className="h-4 w-4 text-[#6e5ae0]" /> Add</button>
        <button type="button" role="menuitem" onClick={() => act("ai")} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"><Sparkles className="h-4 w-4 text-[#6e5ae0]" /> Ask AI</button>
        <p className="px-3 pb-1.5 pt-1 text-xs text-slate-500">Drag this button to the other side to use it there.</p>
      </div>}
      <button type="button" aria-label={`Add or ask AI on the ${sideName(fabSide).toLowerCase()}. Drag to move it.`} aria-haspopup="menu" aria-expanded={fabMenu}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { press.current = null; setDrag(null); }}
        className={`pointer-events-auto grid h-14 w-14 touch-none place-items-center rounded-full bg-[#6e5ae0] text-white shadow-xl transition active:scale-95 ${drag ? "opacity-0" : ""}`} data-testid="duo-fab">
        <Plus className={`h-6 w-6 transition-transform ${fabMenu ? "rotate-45" : ""}`} />
      </button>
    </div>
  );

  const pane = (side: Side) => {
    const opt = optFor(side);
    return (
      <section key={side} ref={(el) => { panes.current[side] = el; }} aria-label={`${sideName(side)}: ${opt.label}`}
        className="pointer-events-none relative min-h-0 min-w-0 bg-transparent"
        style={side === "left" ? { flex: `0 0 ${fold()}` } : { flex: "1 1 0" }}
        data-testid={`duo-pane-${side}`}>
        {drag && <div aria-hidden className={`pointer-events-none absolute inset-0 z-20 transition ${drag.over === side ? "bg-[#6e5ae0]/10 ring-4 ring-inset ring-[#6e5ae0]/60" : ""}`} />}
        {fabSide === side && fab}
      </section>
    );
  };

  // The fold: where the browser says it is (a folding phone), else where they dragged it.
  const fold = () => (knowsFold() && split === 0.5 ? (dir === "book" ? "env(viewport-segment-width 0 0, 50%)" : "env(viewport-segment-height 0 0, 50%)") : `${split * 100}%`);
  const place = (id: string): CSSProperties => {
    const side: Side | null = picks.left === id ? "left" : picks.right === id ? "right" : null;
    if (!side) return { display: "none" };
    const at = fold();
    // A frame is sized by its own width and height, never by left/right or top/bottom alone (those don't stretch a
    // frame: it fell back to 300 by 150, which is what made the split screen show two small boxes).
    if (dir === "book") return side === "left" ? { left: 0, top: 0, height: "100%", width: at } : { left: `calc(${at} + 1px)`, top: 0, height: "100%", width: `calc(100% - ${at} - 1px)` };
    return side === "left" ? { left: 0, top: 0, width: "100%", height: at } : { left: 0, top: `calc(${at} + 1px)`, width: "100%", height: `calc(100% - ${at} - 1px)` };
  };
  const onHandleDown = (e: ReactPointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); handleDrag.current = { moved: false }; };
  const onHandleMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!handleDrag.current || !area.current) return;
    const r = area.current.getBoundingClientRect();
    const at = dir === "book" ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    if (Math.abs(at - split) < 0.01 && !handleDrag.current.moved) return;
    handleDrag.current.moved = true;
    setSplit(Math.min(0.8, Math.max(0.2, at)));
  };
  const onHandleUp = () => { const d = handleDrag.current; handleDrag.current = null; if (d && !d.moved) setFoldMenu(true); };

  return (
    <div className="fixed inset-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[var(--sat,env(safe-area-inset-top))]" style={{ background: strip }} data-testid="duo-split-safe">
    <div ref={area} className={`relative flex h-full w-full bg-[#292446] ${dir === "book" ? "flex-row" : "flex-col"}`} data-testid="duo-split">
      {/* Every view opened here, kept loaded; each is placed over its side (or hidden). */}
      {loaded.map((id) => { const o = options.find((x) => x.id === id); if (!o) return null; const side = picks.left === id ? "left" : picks.right === id ? "right" : "hidden";
        return <iframe key={id} ref={(el) => { frameEls.current[id] = el; }} name={`duo-pane-${side === "hidden" ? "left" : side}`} title={o.label} src={`${window.location.pathname}#${o.path}`}
          className="absolute z-0 border-0 bg-white" style={place(id)} data-testid={`duo-frame-${id}`} />; })}
      {pane("left")}
      <div className={`relative z-40 shrink-0 bg-[#292446] ${dir === "book" ? "w-px" : "h-px"}`}>
        <button type="button" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={() => { handleDrag.current = null; }}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setFoldMenu(true); if (e.key === "ArrowLeft" || e.key === "ArrowUp") setSplit((v) => Math.max(0.2, v - 0.05)); if (e.key === "ArrowRight" || e.key === "ArrowDown") setSplit((v) => Math.min(0.8, v + 0.05)); }}
          aria-label="Choose what each side shows, or drag to resize" title="Tap to choose views, drag to resize"
          className={`pointer-events-auto absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-full border border-slate-300 bg-white text-slate-500 shadow-md hover:text-slate-800 ${dir === "book" ? "h-16 w-6" : "h-6 w-16"}`} data-testid="duo-fold-handle">
          {dir === "book" ? <GripVertical className="h-4 w-4" /> : <GripHorizontal className="h-4 w-4" />}
        </button>
      </div>
      {pane("right")}

      {drag && <span aria-hidden className="pointer-events-none fixed z-50 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#6e5ae0] text-white shadow-2xl" style={{ left: drag.x, top: drag.y }}><Plus className="h-6 w-6" /></span>}

      {foldMenu && <div className="fixed inset-0 kb-sheet z-50 flex items-end justify-center bg-[#16152a]/40 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setFoldMenu(false); }}>
        <div role="dialog" aria-modal="true" aria-label="Todo Super App" onKeyDown={(e) => { if (e.key === "Escape") setFoldMenu(false); }}
          className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" data-testid="duo-fold-menu">
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
            <h2 className="text-lg font-black text-slate-900">Todo Super App</h2>
            <button type="button" onClick={() => setFoldMenu(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#292446] px-4 text-sm font-bold text-white" data-autofocus><X className="h-4 w-4" /> Done</button>
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <DuoControls canWork={canWork} split={{ picks, setPicks }} onClose={() => setFoldMenu(false)} />
          </div>
        </div>
      </div>}

      {toast && <div role="status" className="fixed bottom-24 left-1/2 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-2xl bg-[#292446] px-4 py-3 text-center text-sm font-semibold text-white shadow-xl">{toast}</div>}
    </div>
    </div>
  );
}
