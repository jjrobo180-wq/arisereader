// Hold a plugin to move it, like apps on an iPhone (the owner, Dec 29, 2026: "Allow users to hold down a plugin to move
// it", for the Home Screen and Simple looks). The same feel as the app drawer (components/family-hub/AppDrawerGrid.tsx):
// - press and hold a tile (HOLD_MS) and every tile jiggles;
// - drag one and the others glide out of its way; let go and the new order is saved;
// - Done, or closing, stops the jiggling.
// Each tile carries data-move-key={key} and spreads pressProps(key). The order is the hub's drawerOrder (hubLayout.ts).
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { moveKey } from "@shared/hubLayout";
import { HOLD_MS } from "@/components/family-hub/AppDrawerGrid";
import { haptic } from "@/lib/haptics";

/** How far a finger may drift during the press (more is a scroll, not a hold), and how far it moves to start a drag. */
const DRIFT = 10;

export function useHoldToMove(keys: string[], onSave: ((keys: string[]) => void) | undefined, active = true) {
  const [moving, setMoving] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<string[] | null>(null);
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const dragged = useRef(false);
  const press = useRef<{ key: string; x: number; y: number; moved: boolean } | null>(null);
  const can = !!onSave && active;

  useEffect(() => { if (!active) { setMoving(false); setDragKey(null); setPreview(null); } }, [active]);
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  const stop = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  const down = (e: ReactPointerEvent, key: string) => {
    if (!can || (e.button !== 0 && e.pointerType === "mouse")) return;
    press.current = { key, x: e.clientX, y: e.clientY, moved: false };
    // A new press starts fresh: a drag that ended off its tile must not swallow the next tap.
    fired.current = false;
    dragged.current = false;
    // Keep the finger's moves on this tile even if the tiles shift under it (as a touch already does).
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (moving) return;
    stop();
    timer.current = window.setTimeout(() => { fired.current = true; setMoving(true); haptic("medium"); }, HOLD_MS);
  };
  const move = (e: ReactPointerEvent) => {
    const p = press.current;
    if (!p) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRIFT;
    if (!moving) { if (far) stop(); return; }
    if (!p.moved) {
      if (!far) return;
      p.moved = true;
      setDragKey(p.key);
      setPreview(keys);
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* fine */ }
    }
    const over = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-move-key]")?.dataset.moveKey;
    if (over && over !== p.key) setPreview((k) => (k ? moveKey(k, p.key, over) : k));
  };
  const up = () => {
    stop();
    const p = press.current;
    press.current = null;
    if (p?.moved && preview) { dragged.current = true; onSave?.(preview); haptic("light"); }
    setDragKey(null);
    setPreview(null);
  };
  const pressProps = (key: string) => ({
    "data-move-key": key,
    onPointerDown: (e: ReactPointerEvent) => down(e, key), onPointerMove: move, onPointerUp: up, onPointerCancel: up,
    onPointerLeave: () => { if (!press.current?.moved) stop(); },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  });
  /** A tap that ends a hold or a drag doesn't open the plugin. */
  const swallow = () => { if (fired.current || dragged.current) { fired.current = false; dragged.current = false; return true; } return false; };
  /** The keys in the order to draw them: the live order while dragging. */
  const order = preview ?? keys;
  return { moving, setMoving, dragKey, order, pressProps, swallow, can };
}

/** Items put in a saved order (keys missing from the order keep their place after the ordered ones). */
export function inOrder<T>(items: T[], keyOf: (t: T) => string, order: readonly string[] | undefined): T[] {
  if (!order?.length) return items;
  const at = new Map(order.map((k, i) => [k, i]));
  return items.map((item, n) => ({ item, at: at.has(keyOf(item)) ? at.get(keyOf(item))! : order.length + n })).sort((a, b) => a.at - b.at).map((x) => x.item);
}

/** The new saved order after a move: the moved keys first, then every other key the order already had. */
export function mergeOrder(moved: readonly string[], saved: readonly string[] | undefined): string[] {
  return [...moved, ...(saved ?? []).filter((k) => !moved.includes(k))];
}
