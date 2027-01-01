// The plugin switcher, like the iPhone's app switcher (the owner, Dec 30, 2026: "a multitasking plugin switcher like
// iPhone up to standard"): the plugins opened lately as big cards in a row, newest first, each with its name and icon
// on top and its picture (the real screenshot from the Plugin Store, or its color with a big icon). Tap a card to go
// back to that plugin; swipe it up, or tap its X, to take it off; tap the empty space or Done to close. The one playing
// sound says so. Opened by Recents on the bottom bar, swiping up on it or holding Plugins (PhoneTabBar.tsx), in every hub.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Volume2, X } from "lucide-react";
import { cardShotKey, cleanRecents, dropRecent, pushRecent, switcherCards } from "@shared/hubMultitask";
import { pluginShotUrls } from "@shared/pluginShotFiles";
import type { PhoneMenuItem } from "@/components/family-hub/PhoneMenu";
import { useNowPlaying } from "@/lib/nowPlaying";
import { RECENT_COUNT_EVENT } from "@/components/family-hub/PhoneTabBar";
import { haptic } from "@/lib/haptics";
import "./pluginSwitcher.css";

const keyOf = (hub: string) => `arise-recent-plugins:${hub}`;
const readRecent = (hub: string) => { try { return cleanRecents(JSON.parse(localStorage.getItem(keyOf(hub)) || "[]")); } catch { return []; } };

/** The recent plugins for this hub on this device: the one open now goes to the front each time it changes. */
export function useRecentPlugins(hub: "life" | "work" | string, openId: string | null | undefined) {
  const [recent, setRecent] = useState<string[]>(() => readRecent(hub));
  useEffect(() => { setRecent(readRecent(hub)); }, [hub]);
  useEffect(() => {
    if (!openId || openId === "home") return;
    setRecent((list) => { const next = pushRecent(list, openId); try { localStorage.setItem(keyOf(hub), JSON.stringify(next)); } catch { /* not kept */ } return next; });
  }, [hub, openId]);
  const drop = (id: string) => setRecent((list) => { const next = dropRecent(list, id); try { localStorage.setItem(keyOf(hub), JSON.stringify(next)); } catch { /* not kept */ } return next; });
  return { recent, drop };
}

function Card({ item, hub, playing, onOpen, onDrop }: { item: PhoneMenuItem; hub: "life" | "work"; playing: boolean; onOpen: () => void; onDrop: () => void }) {
  const shot = pluginShotUrls(cardShotKey(item.id, hub))[0];
  const [dy, setDy] = useState(0);
  const [gone, setGone] = useState(false);
  const start = useRef<{ y: number; x: number; id: number } | null>(null);
  const moved = useRef(false);
  const down = (e: RPointerEvent) => { start.current = { y: e.clientY, x: e.clientX, id: e.pointerId }; moved.current = false; };
  const move = (e: RPointerEvent) => {
    const s = start.current; if (!s || s.id !== e.pointerId) return;
    const y = e.clientY - s.y, x = e.clientX - s.x;
    if (!moved.current && Math.abs(y) > 10 && Math.abs(y) > Math.abs(x)) { moved.current = true; try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* fine */ } }
    if (moved.current) setDy(Math.min(0, y));
  };
  const up = () => {
    const was = moved.current; start.current = null;
    if (was && dy < -110) { haptic("light"); setGone(true); setTimeout(onDrop, 180); return; }
    setDy(0); // moved stays set until the next touch, so the click a drag ends with doesn't open the plugin
  };
  return <div className={`psw-card ${gone ? "is-gone" : ""}`} style={dy ? { transform: `translateY(${dy}px)`, opacity: Math.max(.35, 1 + dy / 400), transition: "none" } : undefined} data-testid={`switcher-card-${item.id}`}>
    <div className="psw-card-head">
      <span className="psw-card-icon" style={{ background: item.color || "#5b5bd6" }} aria-hidden>{item.icon}</span>
      <span className="psw-card-name">{item.label}</span>
      {playing && <span className="psw-card-playing"><Volume2 aria-hidden />Playing</span>}
      <button type="button" className="psw-card-x" aria-label={`Close ${item.label}`} onClick={() => { haptic("light"); setGone(true); setTimeout(onDrop, 180); }}><X aria-hidden /></button>
    </div>
    <button type="button" className="psw-card-body" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClick={(e) => { if (moved.current) { e.preventDefault(); return; } haptic("selection"); onOpen(); }} aria-label={`Open ${item.label}`} data-testid={`switcher-open-${item.id}`}>
      {shot ? <img src={shot} alt="" draggable={false} />
        : <span className="psw-card-poster" style={{ background: item.color || "#5b5bd6" }}><span className="psw-card-poster-icon" aria-hidden>{item.icon}</span><span className="psw-card-poster-name">{item.label}</span></span>}
    </button>
  </div>;
}

export function PluginSwitcher({ open, onClose, items, recent, onDrop, hub = "life", night = false }: {
  open: boolean; onClose: () => void;
  /** Every plugin the hub's menu has (PhoneMenuItem: name, icon, color, how to open it). */ items: PhoneMenuItem[];
  recent: string[]; onDrop: (id: string) => void; hub?: "life" | "work"; night?: boolean;
}) {
  const np = useNowPlaying();
  const row = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => { if (open) { setClosing(false); requestAnimationFrame(() => row.current?.scrollTo({ left: 0 })); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  if (!open) return null;
  const close = () => { setClosing(true); setTimeout(() => { setClosing(false); onClose(); }, 160); };
  const cards = switcherCards(recent, items);
  return createPortal(<div className={`psw ${closing ? "is-closing" : ""} ${night ? "is-night" : ""}`} role="dialog" aria-modal="true" aria-label="Recent plugins" data-testid="plugin-switcher"
    onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
    <div className="psw-top">
      <p className="psw-title">Recent plugins</p>
      <button type="button" className="psw-done" onClick={close} data-testid="switcher-done">Done</button>
    </div>
    {cards.length ? <div ref={row} className="psw-row" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      {cards.map((it) => <Card key={it.id} item={it} hub={hub} playing={!!np && np.playing && (np.section === it.id || it.id.endsWith(`-${np.section}`))}
        onOpen={() => { onClose(); it.onClick(); }} onDrop={() => onDrop(it.id)} />)}
    </div> : <div className="psw-empty"><p className="psw-empty-big">Nothing open yet</p><p>The plugins you open show up here, so you can jump back to one.</p></div>}
    <p className="psw-tip">{cards.length ? "Tap a card to go back to it. Swipe one up to close it." : ""}</p>
  </div>, document.body);
}

/** What a hub draws: it keeps the recent list itself (from whichever menu item is open now, else `openId`), so the hub
 *  needs no hook of its own after its early returns (WorkHub broke once that way, React error 310). */
export function PluginSwitcherHost({ hub, storeKey, items, openId, open, onClose, night = false }: {
  hub: "life" | "work"; storeKey: string; items: PhoneMenuItem[]; openId?: string | null; open: boolean; onClose: () => void; night?: boolean;
}) {
  const { recent, drop } = useRecentPlugins(storeKey, items.find((i) => i.active)?.id ?? openId ?? null);
  // The number on the bar's Recents (PhoneTabBar.tsx): the cards the switcher would show.
  const count = switcherCards(recent, items).length;
  useEffect(() => { window.__ariseRecentCount = count; window.dispatchEvent(new CustomEvent(RECENT_COUNT_EVENT, { detail: count })); }, [count]);
  return <PluginSwitcher open={open} onClose={onClose} items={items} recent={recent} onDrop={drop} hub={hub} night={night} />;
}
