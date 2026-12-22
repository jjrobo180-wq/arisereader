// The free layout of a Plugin Maker plugin (Dec 22, 2026): plugs on a 12-column grid, each where it was put and as big
// as it was made. In the maker, a picked plug can be dragged by its handle and sized from its corner to anything;
// on a narrow screen (a phone) the plugs stack in order, each as tall as what's in it; sizes are set from the plug panel.
// Each plug can have its own look (color, background, words, type, size, corners) over the plugin's theme.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { GripVertical, MoveDiagonal2 } from "lucide-react";
import { GRID_COLS, GRID_ROW, type Block, type PlugLook, type PlugPos } from "@shared/pluginMaker";

const GAP = 10;
const FONT: Record<string, string> = { sans: "Inter, system-ui, sans-serif", rounded: "ui-rounded, 'SF Pro Rounded', Nunito, system-ui, sans-serif", serif: "Georgia, 'Times New Roman', serif", mono: "ui-monospace, Menlo, monospace", display: "'Arial Black', 'Helvetica Neue', Impact, system-ui, sans-serif" };
const ZOOM: Record<string, number> = { s: 0.85, m: 1, l: 1.2, xl: 1.45 };

/** A plug's own look as CSS variables over the plugin's (--mk-…, MakerRun.tsx themeStyle). */
export function lookStyle(look: PlugLook | undefined): CSSProperties {
  if (!look) return {};
  const s: Record<string, string | number> = {};
  if (look.color) { s["--mk-a"] = look.color; s["--mk-soft"] = `color-mix(in srgb, ${look.color} 15%, ${look.bg ?? "white"})`; }
  if (look.bg) { s["--mk-card"] = look.bg; s["--mk-tint"] = `color-mix(in srgb, ${look.bg} 88%, ${look.ink ?? "#000"})`; }
  if (look.ink) { s["--mk-text"] = look.ink; s["--mk-sub"] = `color-mix(in srgb, ${look.ink} 70%, transparent)`; s.color = look.ink; }
  if (look.font) s.fontFamily = FONT[look.font] ?? FONT.sans;
  if (look.corners) s["--mk-r"] = look.corners === "square" ? "4px" : look.corners === "round" ? "24px" : "14px";
  if (look.border === false) s["--mk-line"] = "transparent";
  if (look.size && look.size !== "m") s.zoom = ZOOM[look.size];
  return s as CSSProperties;
}

export default function FreeCanvas({ blocks, draw, edit }: {
  blocks: Block[];
  draw: (b: Block) => ReactNode;
  edit?: { selected: string | null; onSelect: (id: string) => void; onPlace?: (id: string, pos: PlugPos) => void };
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = width < 560;
  const col = (width - GAP * (GRID_COLS - 1)) / GRID_COLS;
  const [drag, setDrag] = useState<{ id: string; pos: PlugPos } | null>(null);
  const start = useRef<{ id: string; kind: "move" | "size"; x: number; y: number; pos: PlugPos } | null>(null);
  const begin = (e: RPointerEvent, b: Block, kind: "move" | "size") => {
    if (!edit?.onPlace || !b.pos || narrow) return;
    e.preventDefault(); e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    start.current = { id: b.id, kind, x: e.clientX, y: e.clientY, pos: b.pos };
    setDrag({ id: b.id, pos: b.pos });
    edit.onSelect(b.id);
  };
  const move = (e: RPointerEvent) => {
    const s = start.current;
    if (!s) return;
    const dc = Math.round((e.clientX - s.x) / (col + GAP));
    const dr = Math.round((e.clientY - s.y) / GRID_ROW);
    const p = s.pos;
    const next = s.kind === "move"
      ? { ...p, x: Math.min(GRID_COLS - p.w, Math.max(0, p.x + dc)), y: Math.max(0, p.y + dr) }
      : { ...p, w: Math.min(GRID_COLS - p.x, Math.max(1, p.w + dc)), h: Math.min(80, Math.max(2, p.h + dr)) };
    setDrag({ id: s.id, pos: next });
  };
  const end = () => {
    const s = start.current;
    start.current = null;
    if (s && drag && edit?.onPlace && JSON.stringify(drag.pos) !== JSON.stringify(s.pos)) edit.onPlace(s.id, drag.pos);
    setDrag(null);
  };
  const order = [...blocks].sort((a, b) => (a.pos?.y ?? 0) - (b.pos?.y ?? 0) || (a.pos?.x ?? 0) - (b.pos?.x ?? 0));
  const rows = Math.max(8, ...blocks.map((b) => { const p = drag?.id === b.id ? drag.pos : b.pos; return p ? p.y + p.h : 0; })) + (edit ? 6 : 0);

  return <div ref={box} className="relative" data-testid="maker-free" onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    style={narrow ? { display: "flex", flexDirection: "column", gap: GAP } : { display: "grid", gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`, gridAutoRows: `${GRID_ROW}px`, columnGap: GAP, minHeight: rows * GRID_ROW }}>
    {edit && !narrow && <div aria-hidden className="pointer-events-none absolute inset-0 rounded-xl opacity-60" style={{ backgroundImage: `linear-gradient(to right, rgba(110,90,224,.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(110,90,224,.07) 1px, transparent 1px)`, backgroundSize: `${col + GAP}px ${GRID_ROW}px` }} />}
    {(narrow ? order : blocks).map((b) => {
      const p = (drag?.id === b.id ? drag.pos : b.pos) ?? { x: 0, y: 0, w: 12, h: 8 };
      const picked = edit?.selected === b.id;
      return <div key={b.id} className="relative min-w-0" data-testid="maker-plug" data-plug-id={b.id}
        style={narrow ? {} : { gridColumn: `${p.x + 1} / span ${p.w}`, gridRow: `${p.y + 1} / span ${p.h}`, zIndex: drag?.id === b.id ? 5 : picked ? 3 : 1 }}>
        <div className={`${narrow ? "" : "absolute inset-x-0 top-[5px] bottom-[5px]"} overflow-auto rounded-[var(--mk-r)] [scrollbar-width:thin] ${picked ? "outline outline-2 outline-offset-2 outline-[#6e5ae0]" : ""} ${edit && !picked ? "cursor-pointer" : ""}`}
          style={lookStyle(b.look)}
          onClickCapture={edit && !picked ? (e) => { e.preventDefault(); e.stopPropagation(); edit.onSelect(b.id); } : undefined}>
          <div className={b.look?.bg ? "h-full rounded-[var(--mk-r)] bg-[var(--mk-card)]" : "h-full"}>{draw(b)}</div>
        </div>
        {edit?.onPlace && picked && !narrow && <>
          <button type="button" aria-label="Drag to move" onPointerDown={(e) => begin(e, b, "move")} className="absolute -left-2 -top-2 z-10 grid h-7 w-7 cursor-grab touch-none place-items-center rounded-lg bg-[#6e5ae0] text-white shadow-md active:cursor-grabbing" data-testid="plug-move"><GripVertical className="h-4 w-4" /></button>
          <button type="button" aria-label="Drag to size" onPointerDown={(e) => begin(e, b, "size")} className="absolute -bottom-2 -right-2 z-10 grid h-7 w-7 cursor-nwse-resize touch-none place-items-center rounded-lg bg-[#6e5ae0] text-white shadow-md" data-testid="plug-size"><MoveDiagonal2 className="h-4 w-4" /></button>
          <span className="pointer-events-none absolute -top-2 left-7 z-10 rounded-md bg-[#232139] px-1.5 py-0.5 text-[10px] font-bold text-white">{p.w} x {p.h}</span>
        </>}
      </div>;
    })}
  </div>;
}
