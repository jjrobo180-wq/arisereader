// Drag the computer menu's right edge to make it any width (the owner, Dec 12, 2026). One width for every hub, kept
// on this device. Double-click the edge for the usual width; arrow keys work too.
import { useEffect, useRef, useState } from "react";

const KEY = "arise-menu-width";
export const MENU_WIDTH = { min: 180, max: 560, usual: 260 } as const;
export const clampWidth = (n: number) => Math.round(Math.min(MENU_WIDTH.max, Math.max(MENU_WIDTH.min, n)));
const read = () => { try { const n = Number(localStorage.getItem(KEY)); return Number.isFinite(n) && n > 0 ? clampWidth(n) : MENU_WIDTH.usual; } catch { return MENU_WIDTH.usual; } };
const apply = (w: number) => document.documentElement.style.setProperty("--quiet-menu-w", `${w}px`);
// Set before the first paint of any hub.
if (typeof document !== "undefined") apply(read());

export default function QuietMenuResizer() {
  // A span, not a div: WorkHub's menu styles every div right inside it as the menu's body.
  const ref = useRef<HTMLSpanElement>(null);
  const [dragging, setDragging] = useState(false);
  const [width, setWidth] = useState(read);
  useEffect(() => { apply(width); }, [width]);
  // Sit on the menu's very edge, past its padding (LifeHub's menu has some; WorkHub's has none).
  useEffect(() => {
    const el = ref.current, aside = el?.parentElement;
    if (!el || !aside) return;
    const pr = parseFloat(getComputedStyle(aside).paddingRight) || 0;
    el.style.marginRight = pr ? `${-pr}px` : "";
  });
  const save = (w: number) => { const c = clampWidth(w); setWidth(c); apply(c); try { localStorage.setItem(KEY, String(c)); } catch { /* this visit only */ } };
  const start = (e: React.PointerEvent) => {
    const aside = ref.current?.parentElement;
    if (!aside) return;
    e.preventDefault();
    const box = aside.getBoundingClientRect();
    // The quiet pages are drawn a little smaller (zoom), so screen pixels are turned back into the page's.
    const scale = aside.offsetWidth ? box.width / aside.offsetWidth : 1;
    setDragging(true); document.documentElement.classList.add("quiet-resizing");
    const move = (ev: PointerEvent) => { const w = clampWidth((ev.clientX - box.left) / scale); setWidth(w); apply(w); };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      setDragging(false); document.documentElement.classList.remove("quiet-resizing");
      save((ev.clientX - box.left) / scale);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return <span ref={ref} role="separator" aria-orientation="vertical" aria-label="Resize the menu" aria-valuemin={MENU_WIDTH.min} aria-valuemax={MENU_WIDTH.max} aria-valuenow={width}
    tabIndex={0} title="Drag to resize. Double-click for the usual width." className="quiet-resizer max-lg:hidden" data-dragging={dragging ? "" : undefined} data-testid="quiet-menu-resizer"
    onPointerDown={start} onDoubleClick={() => save(MENU_WIDTH.usual)}
    onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); save(width - 16); } else if (e.key === "ArrowRight") { e.preventDefault(); save(width + 16); } }} />;
}
