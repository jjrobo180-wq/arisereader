// Pages in Plugin Maker (Dec 22, 2026). A page is blocks in rows: text in every style, toggles, callouts, dividers,
// pictures, pages inside pages, databases and every plug (shared/plugs.ts). It's edited where it stands, minimal and
// quiet like Notion ("i want notion style minimistic plugs and builds"): type, Enter for a new line, "/" or the + for
// any plug, "# " or "- " for a heading or a list. Hover a block for its handle: drag it above, below, or to another's
// left or right edge for columns (a card follows the pointer); click it for its menu. A picked block gets a soft blue
// tint and answers Delete, Escape, the arrows and Cmd/Ctrl+D. The space between columns drags to size them.
// Everything is settings (shared/pluginMaker.ts); nothing here runs anything a page brings.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Copy, GripVertical, ImagePlus, Palette, Plus, Repeat2, SlidersHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { plugBlock } from "@shared/plugs";
import { PickerRow, catName, isCat, pickerRows, type MenuItem, type Row } from "./PlugPicker";
import { lookStyle } from "./FreeCanvas";
import { useHubTasks } from "@/lib/hubTasksBridge";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import TableView from "@/components/templates/TableView";
import {
  BLOCK_INFO, PAGE_BLOCKS, PHOTO_MAX, TEXT_STYLES, TEXT_STYLE_INFO, agendaRange, todosFor, dbDoc, dbRecords, copyBlock, insertAfter, moveBlock, newText, pageRows, removeBlock, turnInto,
  type Block, type Cover, type MakerRecord, type PlugLook, type MakerSpec, type SlashItem, type TextStyle,
} from "@shared/pluginMaker";

type SetRecs = (update: (all: MakerRecord[]) => MakerRecord[]) => void;
type Where = "before" | "after" | "beside" | "left";
type Caret = "start" | "end" | number;

/** The Studio's hold on the page being edited (the page at the current path). */
export type PageEdit = {
  selected: string | null;
  onSelect: (id: string) => void;
  /** Changes this page's blocks. `coalesce` keeps typing in one block as one step of Undo. */
  setBlocks: (change: (list: Block[]) => Block[], coalesce?: string) => void;
  /** Opens a plug's settings (its handle's menu, or a double click). */
  onOpen?: (id: string) => void;
  /** Asks Ari about a block. */
  onAsk?: (id: string) => void;
  /** The picked block (its soft blue tint), when the maker keeps it (its phone toolbar acts on it). */
  lit?: string | null;
  setLit?: (id: string | null) => void;
  /** On a phone: "/" opens the maker's plug sheet for this line instead of the little menu. */
  onPlugs?: (lineId: string) => void;
  /** Whether a tap on a block's handle opens its menu (on a phone the toolbar has the same things). */
  menuOnTap?: boolean;
};

/** A cover band, made from the page's own color. */
export function coverStyle(cover: Cover | undefined, accent: string): CSSProperties | null {
  switch (cover) {
    case "accent": return { background: `linear-gradient(135deg, ${accent}, color-mix(in srgb, ${accent} 45%, white))` };
    case "dawn": return { background: "linear-gradient(120deg, #fbc2a4, #f9e3c2 45%, #c9d6ff)" };
    case "ocean": return { background: "linear-gradient(120deg, #0e7490, #38bdf8)" };
    case "forest": return { background: "linear-gradient(120deg, #166534, #84cc16)" };
    case "dusk": return { background: "linear-gradient(120deg, #4c1d95, #db2777)" };
    case "paper": return { background: "repeating-linear-gradient(0deg, #f6f2e9 0 22px, #efe9dc 22px 23px)" };
    default: return null;
  }
}

const TONE: Record<string, string> = {
  accent: "bg-[var(--mk-soft)]", gray: "bg-[color-mix(in_srgb,var(--mk-sub)_14%,transparent)]", yellow: "bg-[#fef3c7] text-[#713f12]",
  green: "bg-[#dcfce7] text-[#14532d]", blue: "bg-[#dbeafe] text-[#1e3a8a]", red: "bg-[#fee2e2] text-[#7f1d1d]",
};
const STYLE_CLS: Record<TextStyle, string> = {
  p: "text-[16px] leading-[1.6]", h1: "text-[30px] font-black leading-tight tracking-[-.02em] mt-3", h2: "text-[23px] font-extrabold leading-snug mt-2 mb-1", h3: "text-[18px] font-bold leading-snug mt-1 mb-0.5",
  bullet: "text-[16px] leading-[1.6]", number: "text-[16px] leading-[1.6]", todo: "text-[16px] leading-[1.6]", quote: "text-[17px] leading-[1.6] italic",
};
const tickId = (b: Block) => `tk-${b.id}`;

/** A picture made small enough to keep in a page (a data address under PHOTO_MAX). */
export async function smallPicture(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    let w = Math.min(900, img.naturalWidth || 900);
    for (let tries = 0; tries < 8; tries++) {
      const h = Math.round((img.naturalHeight / img.naturalWidth) * w) || w;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      for (const q of [0.8, 0.65, 0.5]) { const d = c.toDataURL("image/jpeg", q); if (d.length <= Math.min(PHOTO_MAX, 60_000)) return d; }
      w = Math.round(w * 0.75);
    }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/** A text box that grows with what's typed in it. */
function Grow({ value, onChange, onKeyDown, onFocus, className, placeholder, label, setRef, hint }: {
  value: string; onChange: (v: string) => void; onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFocus?: () => void;
  className: string; placeholder?: string; label: string; setRef?: (el: HTMLTextAreaElement | null) => void;
  /** Shows the placeholder even when it's not being typed in (a page's only line). */
  hint?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const fit = () => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } };
  useLayoutEffect(fit, [value]);
  // Also when it's first shown or gets wider or narrower (a page drawn while hidden, a column dragged).
  useEffect(() => { const el = ref.current; if (!el || typeof ResizeObserver === "undefined") return; let w = el.clientWidth; const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit(); } }); ro.observe(el); return () => ro.disconnect(); }, []);
  // Phones write every text box at 16px so iPhone never zooms (index.css); a heading keeps its own size, which is bigger.
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const px = parseFloat(/text-\[(\d+(?:\.\d+)?)px\]/.exec(className)?.[1] ?? "0"); if (px > 16) el.style.setProperty("font-size", `${px}px`, "important"); else el.style.removeProperty("font-size"); }, [className]);
  return <textarea ref={(el) => { ref.current = el; setRef?.(el); }} rows={1} value={value} placeholder={placeholder} aria-label={label} spellCheck
    onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onFocus={onFocus}
    className={`block w-full resize-none overflow-hidden bg-transparent p-0 text-inherit outline-none placeholder:text-[color-mix(in_srgb,var(--mk-sub)_70%,transparent)] ${hint ? "" : "placeholder:opacity-0 focus:placeholder:opacity-100"} ${className}`} />;
}

// Notion-style colors for a block's words and background (the block menu's Color).
export const INKS: [string, string][] = [["Gray", "#787774"], ["Brown", "#9f6b53"], ["Orange", "#d9730d"], ["Yellow", "#cb912f"], ["Green", "#448361"], ["Blue", "#337ea9"], ["Purple", "#9065b0"], ["Pink", "#c14c8a"], ["Red", "#d44c47"]];
export const BGS: [string, string][] = [["Gray", "#f1f1ef"], ["Brown", "#f4eeee"], ["Orange", "#fbecdd"], ["Yellow", "#fbf3db"], ["Green", "#edf3ec"], ["Blue", "#e7f3f8"], ["Purple", "#f6f3f9"], ["Pink", "#faf1f5"], ["Red", "#fdebec"]];

const typing = (el: Element | null) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);
const LINE = "#2383e2";

/** One page: its blocks in rows, read or edited. */
export function PageBody({ blocks, recs, set, edit, openPage, renderPlugin, saveBlock }: {
  blocks: Block[]; recs: MakerRecord[]; set: SetRecs; edit?: PageEdit; openPage: (id: string) => void;
  /** Draws a Plugin Maker block (a list, a tracker, a timer…). */
  renderPlugin: (b: Block) => ReactNode;
  /** Keeps a change to a block itself (a database's columns and views); absent when the page can't be changed. */
  saveBlock?: (b: Block) => void;
}) {
  const rows = useMemo(() => pageRows(blocks), [blocks]);
  const root = useRef<HTMLDivElement>(null);
  const boxes = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [focus, setFocus] = useState<{ id: string; at: Caret } | null>(null);
  const [slash, setSlash] = useState<{ id: string; q: string; i: number; cat: string | null } | null>(null);
  const [drag, setDrag] = useState<{ id: string; target: string | null; where: Where; x: number; y: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  // The block picked (Notion's blue tint): by its handle, or a click on a plug. Typing in a line un-picks.
  const [ownLit, setOwnLit] = useState<string | null>(null);
  const lit = edit?.setLit ? edit.lit ?? null : ownLit;
  const setLit = edit?.setLit ?? setOwnLit;
  const [menu, setMenu] = useState<string | null>(null);
  const [live, setLive] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!focus) return;
    const el = boxes.current[focus.id];
    if (el) { el.focus(); const n = focus.at === "start" ? 0 : focus.at === "end" ? el.value.length : Math.min(focus.at, el.value.length); el.setSelectionRange(n, n); }
    setFocus(null);
  }, [focus, blocks]);

  // Numbered lists count from 1 in each run of numbered lines.
  const numbers = useMemo(() => { const out: Record<string, number> = {}; let n = 0; for (const b of blocks) { if (b.type === "text" && b.style === "number") out[b.id] = ++n; else n = 0; } return out; }, [blocks]);
  const texts = blocks.filter((b) => b.type === "text");
  const setList = edit?.setBlocks;
  const patch = (id: string, p: Partial<Block>, coalesce?: string) => setList?.((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)), coalesce);
  const pickBlock = (id: string | null) => { setLit(id); if (id) edit?.onSelect(id); };

  const ticked = (b: Block) => recs.some((r) => r.id === tickId(b) && r.v.tick === true);
  const tick = (b: Block) => { const on = !ticked(b); set((all) => [...all.filter((r) => r.id !== tickId(b)), { id: tickId(b), b: b.id, v: { tick: on }, at: Date.now() }]); };

  const matches: Row[] = slash ? pickerRows(slash.q, slash.cat) : [];
  const pick = (b: Block, row: Row) => {
    if (isCat(row)) { if (slash) setSlash({ ...slash, cat: row.cat, i: 0 }); return; }
    const item: MenuItem = row;
    setSlash(null);
    if (item.plug) {
      const fresh = plugBlock(item.plug, blocks);
      const next = { ...fresh, ...(b.beside ? { beside: true } : {}), ...(b.grow ? { grow: b.grow } : {}) };
      setList?.((l) => l.map((x) => (x.id === b.id ? next : x)));
      pickBlock(next.id);
      return;
    }
    if (!item.slash) return;
    setList?.((l) => l.map((x) => (x.id === b.id ? turnInto(x, item.slash!, l) : x)));
    if (item.slash.type === "text") setFocus({ id: b.id, at: "end" }); else pickBlock(b.id);
  };

  const typed = (b: Block, v: string) => {
    if (b.style === "p" || !b.style) {
      const m = /^(#{1,3}|[-*]|1\.|\[\]|>) /.exec(v);
      if (m) {
        const style: TextStyle = m[1] === "#" ? "h1" : m[1] === "##" ? "h2" : m[1] === "###" ? "h3" : m[1] === "1." ? "number" : m[1] === "[]" ? "todo" : m[1] === ">" ? "quote" : "bullet";
        patch(b.id, { style, text: v.slice(m[0].length) }); return;
      }
    }
    if (v === "/" && !(b.text ?? "").length && edit?.onPlugs && window.innerWidth < 640) { patch(b.id, { text: "" }); edit.onPlugs(b.id); return; }
    if (v.startsWith("/") && !v.includes("\n") && (slash?.id === b.id || !(b.text ?? "").length || b.text === "/")) setSlash({ id: b.id, q: v.slice(1), i: slash?.id === b.id && v.slice(1) === slash.q ? slash.i : 0, cat: slash?.id === b.id ? slash.cat : null });
    else if (slash?.id === b.id) setSlash(null);
    patch(b.id, { text: v }, `t-${b.id}`);
  };

  const keys = (b: Block) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const text = b.text ?? "";
    if (slash?.id === b.id && matches.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSlash({ ...slash, i: (slash.i + 1) % matches.length }); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSlash({ ...slash, i: (slash.i - 1 + matches.length) % matches.length }); return; }
      if (e.key === "Enter" || (e.key === "ArrowRight" && isCat(matches[slash.i] ?? matches[0]))) { e.preventDefault(); pick(b, matches[slash.i] ?? matches[0]); return; }
    }
    // In a group: left arrow, or Backspace on the bare "/", goes back to the groups.
    if (slash?.id === b.id && slash.cat && !slash.q && (e.key === "ArrowLeft" || e.key === "Backspace")) { e.preventDefault(); setSlash({ ...slash, cat: null, i: 0 }); return; }
    if (e.key === "Escape" && slash) { closeSlash(); return; }
    const i = texts.findIndex((x) => x.id === b.id);
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const list = b.style === "bullet" || b.style === "number" || b.style === "todo";
      if (list && !text.trim()) { patch(b.id, { style: "p" }); return; }
      const at = el.selectionStart ?? text.length;
      const next = newText(list ? b.style : "p", text.slice(at));
      setList?.((l) => insertAfter(l.map((x) => (x.id === b.id ? { ...x, text: text.slice(0, at) } : x)), b.id, next));
      setFocus({ id: next.id, at: "start" });
      return;
    }
    if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0) {
      if (b.style && b.style !== "p") { e.preventDefault(); patch(b.id, { style: "p" }); return; }
      const prev = i > 0 ? texts[i - 1] : undefined;
      const prevIsRightAbove = prev && blocks[blocks.findIndex((x) => x.id === b.id) - 1]?.id === prev.id;
      if (!text) { e.preventDefault(); setList?.((l) => removeBlock(l, b.id)); if (prev) setFocus({ id: prev.id, at: "end" }); return; }
      if (prev && prevIsRightAbove) { e.preventDefault(); const len = (prev.text ?? "").length; setList?.((l) => removeBlock(l.map((x) => (x.id === prev.id ? { ...x, text: `${x.text ?? ""}${text}` } : x)), b.id)); setFocus({ id: prev.id, at: len }); }
      return;
    }
    if (e.key === "ArrowUp" && el.selectionStart === 0 && i > 0) { e.preventDefault(); setFocus({ id: texts[i - 1].id, at: "end" }); }
    if (e.key === "ArrowDown" && el.selectionEnd === text.length && i < texts.length - 1) { e.preventDefault(); setFocus({ id: texts[i + 1].id, at: "start" }); }
  };

  // What a picked block can do: copy, move a row up or down, delete.
  const dupe = (id: string) => { const b = blocks.find((x) => x.id === id); if (!b) return; const c = copyBlock(b); setList?.((l) => insertAfter(l, id, c)); pickBlock(c.id); };
  const remove = (id: string) => {
    const at = blocks.findIndex((x) => x.id === id);
    setList?.((l) => removeBlock(l, id)); setMenu(null);
    const near = blocks[at + 1] ?? blocks[at - 1];
    setLit(near && near.id !== id ? near.id : null);
  };
  const shift = (id: string, dir: -1 | 1) => {
    const r = rows.findIndex((row) => row.some((x) => x.id === id));
    const other = rows[r + dir];
    if (!other) return;
    setList?.((l) => moveBlock(l, id, other[0].id, dir < 0 ? "before" : "after"));
  };

  useEffect(() => { if (lit && !blocks.some((x) => x.id === lit) && edit?.setLit === undefined) setOwnLit(null); }, [blocks, lit, edit?.setLit]);

  // Closing the "/" menu (Dec 23, 2026: "when i click out it should close out the pop up and there should be an exit
  // button"): its X, Escape, or a click anywhere outside it. A line that only had the "/" is left empty again.
  const closeSlash = () => { if (!slash) return; const b = blocks.find((x) => x.id === slash.id); if (b && (b.text ?? "") === "/") patch(b.id, { text: "" }); setSlash(null); };
  useEffect(() => {
    if (!slash) return;
    const onDown = (e: PointerEvent) => { const t = e.target as HTMLElement | null; if (t?.closest("[data-page-menu]") || t === boxes.current[slash.id]) return; closeSlash(); };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  });

  // Keys for a picked block, as in Notion: Delete, Escape, arrows, Cmd/Ctrl+D, Enter to write in a line.
  useEffect(() => {
    if (!edit || !lit) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (typing(document.activeElement)) return;
      const b = blocks.find((x) => x.id === lit);
      if (!b) return;
      const i = blocks.indexOf(b);
      if (e.key === "Escape") { if (menu) setMenu(null); else setLit(null); }
      else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); remove(b.id); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") { e.preventDefault(); dupe(b.id); }
      else if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); shift(b.id, e.key === "ArrowUp" ? -1 : 1); }
      else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); pickBlock(blocks[i - 1].id); }
      else if (e.key === "ArrowDown" && i < blocks.length - 1) { e.preventDefault(); pickBlock(blocks[i + 1].id); }
      else if (e.key === "Enter" && b.type === "text") { e.preventDefault(); setLit(null); setFocus({ id: b.id, at: "end" }); }
      else return;
    };
    // A click anywhere that isn't a block (or its menu) un-picks it.
    const onDown = (e: PointerEvent) => { const t = e.target as HTMLElement | null; if (!t?.closest("[data-page-block], [data-page-menu], [data-maker-keep]")) { setLit(null); setMenu(null); } };
    window.addEventListener("keydown", onKey); window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  });

  // Drag a block by its handle. The nearest block under the pointer decides: above or below it (the whole row), or at
  // its left or right edge for a new column. A small card follows the pointer. A tap on the handle opens its menu.
  const startDrag = (id: string) => (e: ReactPointerEvent) => {
    if (!edit) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!moved) { moved = true; setMenu(null); setLit(null); }
      document.body.style.userSelect = "none";
      // Near the top or bottom edge the page scrolls (the maker's own scroller when it's full screen).
      const sc = root.current?.closest<HTMLElement>("[data-maker-scroll]");
      const top = sc ? sc.getBoundingClientRect().top : 0, bottom = sc ? sc.getBoundingClientRect().bottom : window.innerHeight;
      const by = ev.clientY < top + 70 ? -16 : ev.clientY > bottom - 70 ? 16 : 0;
      if (by) (sc ?? window).scrollBy(0, by);
      const nodes = [...(root.current?.querySelectorAll<HTMLElement>("[data-page-block]") ?? [])].filter((n) => n.dataset.pageBlock !== id && n.closest("[data-page-root]") === root.current);
      let best: { el: HTMLElement; d: number } | null = null;
      for (const el of nodes) {
        const r = el.getBoundingClientRect();
        const dy = Math.max(0, r.top - ev.clientY, ev.clientY - r.bottom), dx = Math.max(0, r.left - ev.clientX, ev.clientX - r.right);
        const d = dy + dx * 0.6;
        if (!best || d < best.d) best = { el, d };
      }
      if (!best) { setDrag({ id, target: null, where: "after", x: ev.clientX, y: ev.clientY }); return; }
      const r = best.el.getBoundingClientRect();
      const wide = (root.current?.clientWidth ?? 0) >= 560;
      const edgeW = Math.min(72, r.width * 0.22);
      const inside = ev.clientY >= r.top && ev.clientY <= r.bottom;
      const where: Where = wide && inside && ev.clientX < r.left + edgeW ? "left" : wide && inside && ev.clientX > r.right - edgeW ? "beside" : ev.clientY < r.top + r.height / 2 ? "before" : "after";
      setDrag({ id, target: best.el.dataset.pageBlock ?? null, where, x: ev.clientX, y: ev.clientY });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      document.body.style.userSelect = "";
      const d = dragRef.current;
      if (!moved) { pickBlock(id); if (edit.menuOnTap !== false) setMenu((m) => (m === id ? null : id)); }
      else if (d?.target) edit.setBlocks((l) => moveBlock(l, d.id, d.target!, d.where));
      setDrag(null);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  // Dragging the space between two columns makes one wider and the other narrower.
  const startResize = (a: Block, z: Block) => (e: ReactPointerEvent) => {
    if (!edit) return;
    e.preventDefault();
    const ea = root.current?.querySelector<HTMLElement>(`[data-page-block="${a.id}"]`), ez = root.current?.querySelector<HTMLElement>(`[data-page-block="${z.id}"]`);
    if (!ea || !ez) return;
    const wa = ea.getBoundingClientRect().width, wz = ez.getBoundingClientRect().width;
    const ga = a.grow ?? 1, gz = z.grow ?? 1, sum = ga + gz, x0 = e.clientX;
    let out = { [a.id]: ga, [z.id]: gz };
    const move = (ev: PointerEvent) => {
      document.body.style.userSelect = "none"; document.body.style.cursor = "col-resize";
      const w = Math.min(wa + wz - 80, Math.max(80, wa + ev.clientX - x0));
      const na = Math.round((sum * w) / (wa + wz) * 100) / 100;
      out = { [a.id]: na, [z.id]: Math.round((sum - na) * 100) / 100 };
      setLive(out);
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      document.body.style.userSelect = ""; document.body.style.cursor = "";
      setLive({});
      const fit = (g: number) => (Math.abs(g - 1) < 0.02 ? undefined : Math.min(4, Math.max(0.25, g)));
      edit.setBlocks((l) => l.map((x) => (x.id in out ? (() => { const { grow: _g, ...rest } = x; const g = fit(out[x.id]); return (g ? { ...rest, grow: g } : rest) as Block; })() : x)));
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  // A plug's own size, dragged from its edges: how wide (a share of its place) and how tall (at least).
  const [resizing, setResizing] = useState<{ id: string; box: { w?: number; h?: number } } | null>(null);
  const fitBox = (b: Block, k: "w" | "h") => setList?.((l) => l.map((x) => { if (x.id !== b.id) return x; const nb = { ...(x.box ?? {}) }; delete nb[k]; const { box: _b, ...rest } = x; return (Object.keys(nb).length ? { ...rest, box: nb } : rest) as Block; }));
  const startSize = (b: Block, how: "w" | "h" | "wh") => (e: ReactPointerEvent) => {
    if (!edit) return;
    e.preventDefault(); e.stopPropagation();
    const el = root.current?.querySelector<HTMLElement>(`[data-page-block="${b.id}"]`);
    const inner = el?.querySelector<HTMLElement>(":scope > div.relative");
    if (!el || !inner) return;
    const place = el.getBoundingClientRect().width, r = inner.getBoundingClientRect();
    const x0 = e.clientX, y0 = e.clientY;
    let out: { w?: number; h?: number } = { ...(b.box ?? {}) };
    setResizing({ id: b.id, box: out });
    const move = (ev: PointerEvent) => {
      document.body.style.userSelect = "none"; document.body.style.cursor = how === "w" ? "ew-resize" : how === "h" ? "ns-resize" : "nwse-resize";
      const next: { w?: number; h?: number } = { ...out };
      if (how !== "h") { const w = Math.round(Math.min(100, Math.max(20, ((r.width + ev.clientX - x0) / place) * 100))); if (w >= 99) delete next.w; else next.w = w; }
      if (how !== "w") next.h = Math.round(Math.min(1600, Math.max(40, r.height + ev.clientY - y0)) / 4) * 4;
      out = next; setResizing({ id: b.id, box: next });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      document.body.style.userSelect = ""; document.body.style.cursor = "";
      setResizing(null);
      edit.setBlocks((l) => l.map((x) => { if (x.id !== b.id) return x; const { box: _b, ...rest } = x; return (Object.keys(out).length ? { ...rest, box: out } : rest) as Block; }));
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  // The + beside a line: a new line under it with the menu open, as in Notion.
  const addBelow = (b: Block | null, menuOpen = false) => {
    const next = newText("p", menuOpen ? "/" : "");
    setList?.((l) => insertAfter(l, b?.id ?? (l[l.length - 1]?.id ?? null), next));
    setFocus({ id: next.id, at: "end" });
    if (menuOpen) setSlash({ id: next.id, q: "", i: 0, cat: null });
  };

  const one = (b: Block) => {
    const editingText = !!edit && (b.type === "text" || b.type === "callout" || b.type === "toggle" || b.type === "image");
    const picked = lit === b.id;
    const mark = drag?.target === b.id && (drag.where === "left" || drag.where === "beside") ? drag.where : null;
    const plugin = !(PAGE_BLOCKS as readonly string[]).includes(b.type);
    const look = b.look;
    const body = <PageBlock b={b} recs={recs} edit={editingText ? edit : undefined} number={numbers[b.id]} ticked={ticked(b)} onTick={() => tick(b)} openPage={openPage}
      renderPlugin={renderPlugin} saveBlock={saveBlock} set={set} patch={(p, c) => patch(b.id, p, c)}
      textProps={b.type === "text" ? { setRef: (el) => { boxes.current[b.id] = el; }, onChange: (v) => typed(b, v), onKeyDown: keys(b), onFocus: () => { setLit(null); setMenu(null); edit?.onSelect(b.id); }, hint: blocks.length === 1 } : undefined} />;
    const grow = live[b.id] ?? b.grow ?? 1;
    const box = (resizing?.id === b.id ? resizing.box : b.box) ?? {};
    return <div key={b.id} data-page-block={b.id} data-testid={`page-block-${b.type}`} style={{ "--g": grow } as CSSProperties}
      onDoubleClick={edit && plugin ? () => edit.onOpen?.(b.id) : undefined}
      className={`group/blk relative min-w-0 sm:[flex:var(--g)_1_0%] ${edit ? "flex items-start gap-0.5 sm:block" : ""} ${drag?.id === b.id ? "opacity-30" : ""}`}>
      {mark === "left" && <i className="pointer-events-none absolute -left-[5px] bottom-0 top-0 z-10 w-[3px] rounded" style={{ background: LINE }} />}
      {mark === "beside" && <i className="pointer-events-none absolute -right-[5px] bottom-0 top-0 z-10 w-[3px] rounded" style={{ background: LINE }} />}
      {/* A bridge over the left margin, so the pointer can travel from the block to its handle without the handle
          going away (Dec 23, 2026: "when i try to bring my cursor to that area… it goes away"). Full height for the
          first block of a row; for a column, only its top line, so the space between columns can still be dragged. */}
      {edit && <span aria-hidden className={`absolute -left-[52px] top-0 hidden w-[52px] sm:block ${b.beside ? "h-8" : "bottom-0"}`} />}
      {/* The handle stays a moment after the pointer leaves, and can still be clicked then. */}
      {edit && <span data-maker-keep className={`z-20 flex shrink-0 items-center pt-[3px] transition-[opacity,visibility] sm:absolute sm:-left-[46px] sm:top-0 sm:pt-[2px] ${picked || menu === b.id || resizing?.id === b.id ? "visible opacity-100" : "invisible opacity-0 delay-500 duration-200 group-hover/blk:visible group-hover/blk:opacity-100 group-hover/blk:delay-0 [@media(hover:none)]:visible [@media(hover:none)]:opacity-50"}`}>
        <button type="button" onClick={() => addBelow(b, true)} aria-label="Add a plug below" title="Add below" className="hidden h-6 w-[22px] place-items-center sm:grid rounded text-[#a5a29a] hover:bg-[#37352f14] hover:text-[#55534e]" data-testid="page-add-below"><Plus className="h-[18px] w-[18px]" /></button>
        <button type="button" onPointerDown={startDrag(b.id)} aria-label={`Move or open ${BLOCK_INFO[b.type].name}`} aria-haspopup="menu" aria-expanded={menu === b.id} title="Drag to move. Click for options."
          className="grid h-6 w-[18px] cursor-grab touch-none place-items-center rounded text-[#a5a29a] hover:bg-[#37352f14] hover:text-[#55534e] active:cursor-grabbing" data-testid="page-grip"><GripVertical className="h-4 w-4" /></button>
      </span>}
      <div className={`relative min-w-0 rounded-[4px] ${box.w ? "flex-none" : "flex-1"}`} style={{ ...(!plugin && look ? { color: look.ink, background: look.bg, padding: look.bg ? "2px 6px" : undefined } : {}), ...(box.w ? { width: `${box.w}%` } : {}) }}
        onClickCapture={edit && !editingText ? (e) => { if (!picked) { e.preventDefault(); e.stopPropagation(); pickBlock(b.id); setMenu(null); } } : undefined}>
        {plugin ? <div style={{ ...lookStyle(look), ...(box.h ? { minHeight: box.h } : {}) }} className={box.h ? "flex flex-col [&>*]:flex [&>*]:flex-1 [&>*]:flex-col [&>*>*:first-child]:flex-1" : undefined}>{body}</div> : body}
        {picked && <i className="pointer-events-none absolute -inset-[3px] rounded-[5px]" style={{ background: "#2383e21f" }} data-testid="page-picked" />}
        {/* A picked plug's size handles: its right edge (how wide), its bottom (how tall), its corner (both). A
            double click on one puts it back to fitting what's in it. */}
        {edit && plugin && picked && <>
          <span role="separator" aria-label="Drag to make it wider or narrower" onPointerDown={startSize(b, "w")} onDoubleClick={() => fitBox(b, "w")}
            className="absolute -right-[7px] top-1/2 z-20 hidden h-10 w-[7px] -translate-y-1/2 cursor-ew-resize touch-none rounded-full border-2 border-white bg-[#2383e2] shadow sm:block" data-testid="plug-size-w" />
          <span role="separator" aria-label="Drag to make it taller or shorter" onPointerDown={startSize(b, "h")} onDoubleClick={() => fitBox(b, "h")}
            className="absolute -bottom-[7px] left-1/2 z-20 hidden h-[7px] w-10 -translate-x-1/2 cursor-ns-resize touch-none rounded-full border-2 border-white bg-[#2383e2] shadow sm:block" data-testid="plug-size-h" />
          <span role="separator" aria-label="Drag to size it" onPointerDown={startSize(b, "wh")} onDoubleClick={() => { fitBox(b, "w"); fitBox(b, "h"); }}
            className="absolute -bottom-[7px] -right-[7px] z-20 hidden h-3.5 w-3.5 cursor-nwse-resize touch-none rounded-[3px] border-2 border-white bg-[#2383e2] shadow sm:block" data-testid="plug-size-wh" />
          {resizing?.id === b.id && <span className="pointer-events-none absolute -top-7 right-0 z-30 rounded bg-[#37352f] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white" data-testid="plug-size-badge">
            {box.w ? `${box.w}%` : "Full width"} × {box.h ? `${box.h}px` : "Fits"}</span>}
        </>}
        {slash?.id === b.id && <SlashMenu rows={matches} query={slash.q} cat={slash.cat} active={slash.i} onPick={(it) => pick(b, it)} onHover={(i) => setSlash({ ...slash, i })} onBack={() => setSlash({ ...slash, cat: null, i: 0 })} onClose={closeSlash} />}
      </div>
      {menu === b.id && edit && <BlockMenu b={b} close={() => setMenu(null)} canUp={rows[0]?.every((x) => x.id !== b.id)} canDown={rows[rows.length - 1]?.every((x) => x.id !== b.id)}
        onAsk={edit.onAsk ? () => { setMenu(null); edit.onAsk!(b.id); } : undefined} onOpen={edit.onOpen && plugin ? () => { setMenu(null); edit.onOpen!(b.id); } : undefined}
        onDupe={() => { setMenu(null); dupe(b.id); }} onDelete={() => remove(b.id)} onUp={() => shift(b.id, -1)} onDown={() => shift(b.id, 1)}
        onStyle={b.type === "text" ? (style) => { patch(b.id, { style }); setMenu(null); } : undefined}
        onLook={(p) => { const next = { ...(b.look ?? {}), ...p }; for (const k of Object.keys(next) as (keyof typeof next)[]) if (next[k] === undefined) delete next[k]; patch(b.id, { look: Object.keys(next).length ? next : undefined }); }} />}
    </div>;
  };

  const ghost = drag && drag.target !== undefined ? blocks.find((x) => x.id === drag.id) : null;
  return <div ref={root} data-page-root className="flex flex-col gap-[3px]" data-testid="page-body">
    {!blocks.length && !edit && <p className="py-6 text-center text-[14px] text-[var(--mk-sub)]">This page is empty.</p>}
    {rows.map((row) => {
      const inRow = drag?.target && row.some((x) => x.id === drag.target) ? drag.where : null;
      return <div key={row[0].id} className={`relative flex flex-col gap-[3px] ${row.length > 1 ? "sm:flex-row sm:gap-0" : ""}`}>
        {inRow === "before" && <i className="pointer-events-none absolute -top-[3px] left-0 right-0 z-10 h-[3px] rounded" style={{ background: LINE }} />}
        {inRow === "after" && <i className="pointer-events-none absolute -bottom-[3px] left-0 right-0 z-10 h-[3px] rounded" style={{ background: LINE }} />}
        {row.map((b, i) => <Fragment key={b.id}>
          {i > 0 && <div aria-hidden className={`group/rz relative hidden w-[46px] shrink-0 self-stretch sm:block ${edit ? "cursor-col-resize" : ""}`} onPointerDown={edit ? startResize(row[i - 1], b) : undefined} data-testid={edit ? "page-col-resize" : undefined}>
            {edit && <i className="absolute bottom-1 left-1/2 top-1 w-[3px] -translate-x-1/2 rounded bg-[#37352f26] opacity-0 transition-opacity group-hover/rz:opacity-100" />}</div>}
          {one(b)}
        </Fragment>)}
      </div>;
    })}
    {edit && <button type="button" onClick={() => { const last = blocks[blocks.length - 1]; if (last?.type === "text" && !(last.text ?? "")) setFocus({ id: last.id, at: "end" }); else addBelow(null); }}
      className="mt-1 min-h-16 rounded px-0.5 text-left text-[14px] text-transparent transition-colors hover:text-[#a5a29a]" data-testid="page-add-line">Click to write, or type / for plugs</button>}
    {drag && ghost && drag.target !== null && createPortal(<div className="pointer-events-none fixed z-[1200] flex max-w-[16rem] items-center gap-2 rounded-md border border-[#e9e9e7] bg-white/95 px-2.5 py-1.5 text-[13px] text-[#37352f] shadow-[0_8px_24px_#0000001f]"
      style={{ left: drag.x + 14, top: drag.y + 8 }} data-testid="page-drag-ghost">
      {(() => { const I = kitIcon(BLOCK_INFO[ghost.type].icon); return <I className="h-4 w-4 shrink-0 text-[#787774]" aria-hidden />; })()}
      <span className="truncate">{ghost.type === "text" ? (ghost.text || "Text").slice(0, 40) : ghost.title || BLOCK_INFO[ghost.type].name}</span></div>, document.body)}
  </div>;
}

/** The menu a block's handle opens: ask Ari, its settings, color, copy, move, turn a line into another, delete. */
function BlockMenu({ b, close, canUp, canDown, onAsk, onOpen, onDupe, onDelete, onUp, onDown, onStyle, onLook }: {
  b: Block; close: () => void; canUp: boolean; canDown: boolean; onAsk?: () => void; onOpen?: () => void; onDupe: () => void; onDelete: () => void; onUp: () => void; onDown: () => void;
  onStyle?: (s: TextStyle) => void; onLook: (p: Partial<PlugLook>) => void;
}) {
  const [sub, setSub] = useState<"color" | "turn" | null>(null);
  const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
  const row = "flex w-full items-center gap-2.5 rounded-[4px] px-2 py-[5px] text-left text-[13.5px] text-[#37352f] hover:bg-[#37352f0f]";
  const ic = "h-4 w-4 shrink-0 text-[#55534e]";
  const keyHint = (k: string) => <span className="ml-auto pl-3 text-[11.5px] text-[#a5a29a]">{k}</span>;
  return <>
    <div className="fixed inset-0 z-40" onPointerDown={(e) => { e.stopPropagation(); close(); }} data-page-menu />
    <div role="menu" aria-label={`${BLOCK_INFO[b.type].name} options`} data-page-menu data-light-island onKeyDown={(e) => { if (e.key === "Escape") close(); }}
      className="absolute left-0 top-7 z-50 w-64 rounded-lg border border-[#e9e9e7] bg-white p-1 text-[#37352f] shadow-[0_10px_32px_#0f0f0f26,0_0_0_1px_#0f0f0f0a] sm:-left-[46px]" data-testid="page-block-menu">
      <div className="flex items-center pl-2"><p className="min-w-0 flex-1 truncate pb-1 pt-1.5 text-[11.5px] font-medium text-[#a5a29a]">{b.type === "text" ? TEXT_STYLE_INFO[b.style ?? "p"].name : b.title || BLOCK_INFO[b.type].name}</p>
        <button type="button" onClick={close} aria-label="Close" title="Close (Esc)" className="grid h-6 w-6 shrink-0 place-items-center rounded text-[#787774] hover:bg-[#37352f0f] hover:text-[#37352f]" data-testid="block-menu-close"><X className="h-4 w-4" /></button></div>
      {onAsk && <button type="button" role="menuitem" className={row} onClick={onAsk} data-testid="block-menu-ask"><Sparkles className="h-4 w-4 shrink-0 text-[#6e5ae0]" />Ask Ari to change it</button>}
      {onOpen && <button type="button" role="menuitem" className={row} onClick={onOpen} data-testid="block-menu-settings"><SlidersHorizontal className={ic} />Settings</button>}
      {onStyle && <button type="button" role="menuitem" className={row} onClick={() => setSub(sub === "turn" ? null : "turn")} aria-expanded={sub === "turn"}><Repeat2 className={ic} />Turn into<ChevronRight className={`ml-auto h-4 w-4 text-[#a5a29a] transition-transform ${sub === "turn" ? "rotate-90" : ""}`} /></button>}
      {sub === "turn" && onStyle && <div className="mb-1 grid grid-cols-2 gap-0.5 px-1">{TEXT_STYLES.map((st) => <button key={st} type="button" onClick={() => onStyle(st)}
        className={`flex items-center gap-2 rounded px-1.5 py-1 text-left text-[12.5px] hover:bg-[#37352f0f] ${(b.style ?? "p") === st ? "font-semibold" : ""}`}><span className="grid h-5 w-5 place-items-center rounded border border-[#e9e9e7] text-[10px] font-bold text-[#55534e]">{TEXT_STYLE_INFO[st].mark}</span>{TEXT_STYLE_INFO[st].name}</button>)}</div>}
      <button type="button" role="menuitem" className={row} onClick={() => setSub(sub === "color" ? null : "color")} aria-expanded={sub === "color"} data-testid="block-menu-color"><Palette className={ic} />Color<ChevronRight className={`ml-auto h-4 w-4 text-[#a5a29a] transition-transform ${sub === "color" ? "rotate-90" : ""}`} /></button>
      {sub === "color" && <div className="mb-1 px-2" data-testid="block-menu-colors">
        <p className="pb-1 pt-1 text-[11px] text-[#a5a29a]">Words</p>
        <div className="flex flex-wrap gap-1"><button type="button" onClick={() => onLook({ ink: undefined })} aria-label="Default words" className={`grid h-6 w-6 place-items-center rounded border text-[12px] font-semibold ${!b.look?.ink ? "border-[#37352f]" : "border-[#e9e9e7]"}`}>A</button>
          {INKS.map(([n, c]) => <button key={n} type="button" title={n} aria-label={`${n} words`} onClick={() => onLook({ ink: c })} className={`grid h-6 w-6 place-items-center rounded border text-[12px] font-semibold ${b.look?.ink === c ? "border-[#37352f]" : "border-[#e9e9e7]"}`} style={{ color: c }}>A</button>)}</div>
        <p className="pb-1 pt-2 text-[11px] text-[#a5a29a]">Background</p>
        <div className="flex flex-wrap gap-1"><button type="button" onClick={() => onLook({ bg: undefined })} aria-label="No background" className={`h-6 w-6 rounded border bg-white ${!b.look?.bg ? "border-[#37352f]" : "border-[#e9e9e7]"}`} />
          {BGS.map(([n, c]) => <button key={n} type="button" title={n} aria-label={`${n} background`} onClick={() => onLook({ bg: c })} className={`h-6 w-6 rounded border ${b.look?.bg === c ? "border-[#37352f]" : "border-[#e9e9e7]"}`} style={{ background: c }} />)}</div>
      </div>}
      <i className="my-1 block h-px bg-[#37352f14]" />
      <button type="button" role="menuitem" className={row} onClick={onDupe} data-testid="block-menu-dupe"><Copy className={ic} />Duplicate{keyHint(`${mod}D`)}</button>
      {canUp && <button type="button" role="menuitem" className={row} onClick={onUp}><ArrowUp className={ic} />Move up</button>}
      {canDown && <button type="button" role="menuitem" className={row} onClick={onDown}><ArrowDown className={ic} />Move down</button>}
      <button type="button" role="menuitem" className={`${row} hover:!bg-[#fdebec] hover:!text-[#d44c47]`} onClick={onDelete} data-testid="block-menu-delete"><Trash2 className={ic} />Delete{keyHint("Del")}</button>
    </div>
  </>;
}

/** The "/" menu on a computer: the groups first, a group's plugs, or everything that matches what's typed. */
function SlashMenu({ rows, query, cat, active, onPick, onHover, onBack, onClose }: { rows: Row[]; query: string; cat: string | null; active: number; onPick: (r: Row) => void; onHover: (i: number) => void; onBack: () => void; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);
  useEffect(() => { list.current?.scrollTo({ top: 0 }); }, [cat]);
  // Opens upward when there isn't room below.
  const [up, setUp] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = shell.current?.parentElement; if (!el) return; const r = el.getBoundingClientRect(); setUp(window.innerHeight - r.bottom < 300 && r.top > 340); }, []);
  return <div ref={shell} data-page-menu data-light-island className={`absolute left-0 z-30 w-[20rem] rounded-lg border border-[#e9e9e7] bg-white text-[#37352f] shadow-[0_10px_32px_#0f0f0f26,0_0_0_1px_#0f0f0f0a] ${up ? "bottom-full mb-1" : "top-full mt-1"}`} data-testid="page-slash">
    <div className="flex h-8 items-center border-b border-[#37352f0f] px-1.5 text-[12px] text-[#a5a29a]">
      {cat && !query ? <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onBack} className="inline-flex h-6 items-center gap-0.5 rounded px-1 font-medium text-[#55534e] hover:bg-[#37352f0f]" data-testid="picker-back"><ChevronLeft className="h-4 w-4" />{catName(cat)}</button>
        : <span className="min-w-0 truncate px-1">{query ? `Plugs and blocks matching "${query}"` : "Pick a group, or keep typing to search"}</span>}
      <span className="flex-1" />
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClose} aria-label="Close" title="Close (Esc)" className="grid h-6 w-6 shrink-0 place-items-center rounded text-[#787774] hover:bg-[#37352f0f] hover:text-[#37352f]" data-testid="slash-close"><X className="h-4 w-4" /></button>
    </div>
    <div ref={list} role="listbox" aria-label="Plugs" className="max-h-[20rem] overflow-y-auto p-1">
      {rows.map((r, i) => <PickerRow key={r.key} r={r} active={i === active} dataI={i} onClick={() => onPick(r)} onHover={() => onHover(i)} />)}
      {!rows.length && <p className="px-2 py-3 text-[13px] text-[#787774]">Nothing called "{query}". Ask Ari for it.</p>}
    </div>
  </div>;
}

type TextProps = { setRef: (el: HTMLTextAreaElement | null) => void; onChange: (v: string) => void; onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFocus: () => void; hint?: boolean };

/** One block of a page, read or (text, toggles, callouts, pictures) edited in place. */
export function PageBlock({ b, recs, set, edit, number, ticked, onTick, openPage, renderPlugin, saveBlock, patch, textProps }: {
  b: Block; recs: MakerRecord[]; set: SetRecs; edit?: PageEdit; number?: number; ticked?: boolean; onTick?: () => void; openPage?: (id: string) => void;
  renderPlugin: (b: Block) => ReactNode; saveBlock?: (b: Block) => void; patch?: (p: Partial<Block>, coalesce?: string) => void; textProps?: TextProps;
}) {
  const [open, setOpen] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  switch (b.type) {
    case "text": {
      const style = b.style ?? "p";
      const text = b.text ?? "";
      const cls = STYLE_CLS[style];
      const words = edit && textProps
        ? <Grow value={text} label={TEXT_STYLE_INFO[style].name} className={`${cls} ${style === "todo" && ticked ? "line-through opacity-60" : ""}`}
            placeholder={style === "p" ? "Type / for plugs, or just write" : TEXT_STYLE_INFO[style].name} {...textProps} />
        : <p className={`${cls} whitespace-pre-wrap break-words ${style === "todo" && ticked ? "line-through opacity-60" : ""}`}>{text || "\u00a0"}</p>;
      if (style === "bullet") return <div className="flex gap-2"><span className="mt-[0.15em] w-4 shrink-0 text-center text-[16px] leading-[1.6]">•</span><div className="min-w-0 flex-1">{words}</div></div>;
      if (style === "number") return <div className="flex gap-2"><span className="mt-[0.15em] min-w-[1.25rem] shrink-0 text-right text-[16px] leading-[1.6] tabular-nums">{number ?? 1}.</span><div className="min-w-0 flex-1">{words}</div></div>;
      if (style === "todo") return <div className="flex items-start gap-2">
        <input type="checkbox" checked={!!ticked} onChange={onTick} aria-label={text || "To-do"} className="mt-[0.35em] h-[18px] w-[18px] shrink-0 accent-[var(--mk-a)]" /><div className="min-w-0 flex-1">{words}</div></div>;
      if (style === "quote") return <div className="border-l-[3px] border-[var(--mk-text)] pl-3.5">{words}</div>;
      return words;
    }
    case "toggle": return <div>
      <div className="flex items-start gap-1">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? "Close" : "Open"} className="mt-[3px] grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-[var(--mk-soft)]">
          <ChevronRight className={`h-4 w-4 transition-transform ${open ? "rotate-90" : ""}`} /></button>
        {edit && patch ? <input value={b.title} onChange={(e) => patch({ title: e.target.value }, `t-${b.id}`)} onFocus={() => edit.onSelect(b.id)} aria-label="Toggle" placeholder="Toggle"
          className="min-w-0 flex-1 bg-transparent py-0.5 text-[16px] font-semibold leading-[1.6] outline-none" />
          : <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 py-0.5 text-left text-[16px] font-semibold leading-[1.6]">{b.title}</button>}
      </div>
      {open && <div className="ml-7 mt-0.5">{edit && patch ? <Grow value={b.text ?? ""} onChange={(v) => patch({ text: v }, `x-${b.id}`)} onFocus={() => edit.onSelect(b.id)} label="What it opens to" placeholder="What it opens to" className="text-[15px] leading-[1.6]" />
        : <p className="whitespace-pre-wrap text-[15px] leading-[1.6] text-[var(--mk-sub)]">{b.text || "Nothing inside yet."}</p>}</div>}
    </div>;
    case "callout": { const I = kitIcon(b.icon ?? "Lightbulb"); return <div className={`flex gap-3 rounded-[var(--mk-r)] px-4 py-3 ${TONE[b.tone ?? "accent"]}`}>
      <I className="mt-[3px] h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{edit && patch ? <Grow value={b.text ?? ""} onChange={(v) => patch({ text: v }, `t-${b.id}`)} onFocus={() => edit.onSelect(b.id)} label="Callout" placeholder="Write something to notice" className="text-[15.5px] leading-[1.6]" />
        : <p className="whitespace-pre-wrap text-[15.5px] leading-[1.6]">{b.text}</p>}</div></div>; }
    case "divider": return <div className="py-2.5"><hr className="border-0 border-t border-[var(--mk-line)]" /></div>;
    case "image": return <figure>
      {b.img ? <img src={b.img} alt={b.caption || "Picture"} className="w-full rounded-[var(--mk-r)] object-cover" />
        : <div className="grid min-h-[8rem] place-items-center rounded-[var(--mk-r)] border border-dashed border-[var(--mk-line)] text-[13px] text-[var(--mk-sub)]">
          {edit ? <button type="button" disabled={busy} onClick={() => file.current?.click()} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 font-bold hover:bg-[var(--mk-soft)]"><ImagePlus className="h-5 w-5" />{busy ? "Getting it ready…" : "Add a picture"}</button> : "No picture"}</div>}
      {edit && patch && <>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; setBusy(true); const d = await smallPicture(f); setBusy(false); if (d) patch({ img: d }); }} />
        <div className="mt-1 flex items-center gap-2"><input value={b.caption ?? ""} onChange={(e) => patch({ caption: e.target.value }, `c-${b.id}`)} onFocus={() => edit.onSelect(b.id)} placeholder="Add a caption" aria-label="Caption"
          className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--mk-sub)] outline-none" />{b.img && <button type="button" onClick={() => file.current?.click()} className="text-[12px] font-bold text-[var(--mk-a)]">Change</button>}</div>
      </>}
      {!edit && b.caption && <figcaption className="mt-1 text-[13px] text-[var(--mk-sub)]">{b.caption}</figcaption>}
    </figure>;
    case "page": { const I = kitIcon(b.icon ?? "FileText"); return <button type="button" onClick={() => openPage?.(b.id)} className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-[var(--mk-soft)]" data-testid="page-link">
      <I className="h-5 w-5 shrink-0 text-[var(--mk-sub)]" aria-hidden /><span className="min-w-0 flex-1 truncate text-[16px] font-semibold underline decoration-[var(--mk-line)] underline-offset-4">{b.title || "Untitled"}</span>
      <span className="text-[12px] text-[var(--mk-sub)]">{(b.blocks ?? []).length} {(b.blocks ?? []).length === 1 ? "block" : "blocks"}</span></button>; }
    case "database": return <DatabaseBlock b={b} recs={recs} set={set} saveBlock={saveBlock} />;
    case "todos": return <HubTodos b={b} />;
    case "agenda": return <HubAgenda b={b} />;
    default: return <>{renderPlugin(b)}</>;
  }
}

const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayLabel = (day: string, today: string) => { if (day === today) return "Today"; const diff = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  return diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : diff < 0 ? `${-diff} days late` : new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }); };
const time12 = (t?: string) => { if (!t || !/^\d{2}:\d{2}/.test(t)) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
/** Where a hub block is seen outside a hub (the Plugin Store's preview, the check): what it would show. */
const NoHub = ({ what }: { what: string }) => <p className="rounded-[calc(var(--mk-r)*0.6)] bg-[var(--mk-soft)] px-3 py-2.5 text-[13.5px] text-[var(--mk-sub)]">Opened in a hub, this shows {what}.</p>;

/** "My to-dos": the hub's real to-dos (HubTasksContext), ticked and added right here. */
function HubTodos({ b }: { b: Block }) {
  const hub = useHubTasks();
  const [adding, setAdding] = useState("");
  const today = localToday();
  const list = hub ? todosFor(hub.tasks, b.scope, today) : [];
  return <section className="rounded-[var(--mk-r)] border border-[var(--mk-line)] bg-[var(--mk-card)] p-3" data-testid="page-todos">
    <h3 className="mb-1.5 text-[15px] font-extrabold">{b.title}</h3>
    {!hub ? <NoHub what="your to-dos from the hub" /> : <>
      {!list.length && <p className="py-1.5 text-[14px] text-[var(--mk-sub)]">{b.scope === "all" ? "Nothing open. Nice." : "Nothing due. Add one below."}</p>}
      <ul className="space-y-0.5">{list.map((t) => <li key={t.id} className="flex items-start gap-2.5 py-1">
        <input type="checkbox" checked={t.done} disabled={!hub.toggle} onChange={() => hub.toggle?.(t.id)} aria-label={t.title} className="mt-[3px] h-[18px] w-[18px] shrink-0 accent-[var(--mk-a)]" />
        <span className={`min-w-0 flex-1 text-[15px] leading-snug ${t.done ? "line-through opacity-55" : ""}`}>{t.title}</span>
        {t.dueDate && <span className={`shrink-0 text-[12px] font-semibold ${!t.done && t.dueDate < today ? "text-rose-600" : "text-[var(--mk-sub)]"}`}>{dayLabel(t.dueDate, today)}{t.dueTime ? ` ${time12(t.dueTime)}` : ""}</span>}
      </li>)}</ul>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = adding.trim(); if (!v) return; hub.add(v.slice(0, 200), "", b.scope === "all" ? undefined : today); setAdding(""); }}>
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={b.scope === "all" ? "Add a to-do" : "Add a to-do for today"} aria-label="Add a to-do"
          className="min-h-9 min-w-0 flex-1 rounded-[calc(var(--mk-r)*0.6)] border border-[var(--mk-line)] bg-[var(--mk-tint)] px-3 text-[14px] outline-none focus:border-[var(--mk-a)]" />
        <button type="submit" className="inline-flex min-h-9 items-center gap-1 rounded-[calc(var(--mk-r)*0.6)] bg-[var(--mk-a)] px-3 text-[13px] font-bold text-white"><Plus className="h-4 w-4" />Add</button>
      </form>
    </>}
  </section>;
}

/** "My calendar": what's coming up on the hub's calendar, day by day. */
function HubAgenda({ b }: { b: Block }) {
  const hub = useHubTasks();
  const today = localToday();
  const [from, to] = agendaRange(b.scope, today);
  const events = useMemo(() => hub?.eventsBetween?.(from, to) ?? [], [hub, from, to]);
  const days = [...new Set(events.map((e) => e.date))];
  return <section className="rounded-[var(--mk-r)] border border-[var(--mk-line)] bg-[var(--mk-card)] p-3" data-testid="page-agenda">
    <h3 className="mb-1.5 text-[15px] font-extrabold">{b.title}</h3>
    {!hub?.eventsBetween ? <NoHub what="what's coming up on the hub's calendar" />
      : !events.length ? <p className="py-1.5 text-[14px] text-[var(--mk-sub)]">Nothing on the calendar {b.scope === "today" ? "today" : "coming up"}.</p>
      : <div className="space-y-2.5">{days.map((d) => <div key={d}>
        <p className="mb-1 text-[11.5px] font-extrabold uppercase tracking-[.12em] text-[var(--mk-sub)]">{dayLabel(d, today)}</p>
        <ul className="space-y-1">{events.filter((e) => e.date === d).map((e) => <li key={e.id} className="flex items-center gap-2.5">
          <i className="h-8 w-1 shrink-0 rounded-full" style={{ background: e.color || "var(--mk-a)" }} />
          <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">{e.title}</span>
          <span className="shrink-0 text-[12.5px] text-[var(--mk-sub)]">{time12(e.time) || "All day"}</span></li>)}</ul>
      </div>)}</div>}
  </section>;
}

function DatabaseBlock({ b, recs, set, saveBlock }: { b: Block; recs: MakerRecord[]; set: SetRecs; saveBlock?: (b: Block) => void }) {
  const doc = useMemo(() => dbDoc(b, recs), [b, recs]);
  const shape = (x: { columns: unknown; views: unknown; viewId: unknown; summaries: unknown; name: unknown; rules?: unknown }) => JSON.stringify([x.columns, x.views, x.viewId, x.summaries, x.name, x.rules ?? null]);
  return <div className="rounded-[var(--mk-r)] border border-[var(--mk-line)] bg-white p-3 text-slate-900 sm:p-4" data-light-island data-testid="page-database">
    <TableView compact table={doc} onChange={(next) => {
      set((all) => dbRecords(b, next.rows, all));
      if (saveBlock && shape(next) !== shape(doc)) saveBlock({ ...b, title: (next.name || b.title).slice(0, 40), db: { ...b.db!, columns: next.columns, views: next.views, viewId: next.viewId, summaries: next.summaries, rules: next.rules } });
    }} />
    {!saveBlock && <p className="mt-2 text-[12px] text-slate-500">Rows you add are kept. Its columns and views are set by who made it.</p>}
  </div>;
}

/** A page's top: its cover, icon, name and line (or, inside, the inner page's icon and name), and the way back. In
 *  Plugin Maker (onTop) the name and line are written right where they stand. */
export function PageTop({ spec, trail, onCrumb, actions, onTop, extra }: { spec: MakerSpec; trail: { id: string; title: string; icon: string }[]; onCrumb: (depth: number) => void; actions?: ReactNode;
  onTop?: (p: { name?: string; tagline?: string }) => void; extra?: ReactNode }) {
  const inner = trail[trail.length - 1];
  const cover = !inner ? coverStyle(spec.cover, spec.theme.accent) : null;
  const I = kitIcon(inner?.icon ?? spec.icon);
  return <header className="mb-3" data-testid="page-top">
    {trail.length > 0 && <nav aria-label="Pages" className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-[var(--mk-sub)]">
      <button type="button" onClick={() => onCrumb(0)} className="rounded px-1.5 py-0.5 hover:bg-[var(--mk-soft)]">{spec.name}</button>
      {trail.map((t, i) => <span key={t.id} className="flex items-center gap-1"><ChevronRight className="h-3.5 w-3.5" />
        <button type="button" onClick={() => onCrumb(i + 1)} aria-current={i === trail.length - 1 ? "page" : undefined} className="rounded px-1.5 py-0.5 hover:bg-[var(--mk-soft)]">{t.title || "Untitled"}</button></span>)}
    </nav>}
    {cover && <div className="-mx-3 -mt-3 mb-0 h-28 rounded-t-[calc(var(--mk-r)+6px)] sm:-mx-4 sm:-mt-4 sm:h-40" style={cover} data-testid="page-cover" />}
    <div className={`flex flex-wrap items-end gap-3 ${cover ? "-mt-7" : ""}`}>
      <span className={`grid shrink-0 place-items-center text-[var(--mk-a)] ${cover ? "h-[60px] w-[60px] rounded-[10px] bg-[var(--mk-card)] shadow-[0_2px_10px_#0000001a]" : "h-12 w-12"}`}><I className={cover ? "h-8 w-8" : "h-10 w-10"} strokeWidth={1.6} aria-hidden /></span>
      {actions}
    </div>
    {onTop && !inner ? <>
      <input value={spec.name} onChange={(e) => onTop({ name: e.target.value.slice(0, 40) })} placeholder="Untitled" aria-label="Plugin name" data-testid="page-title"
        ref={(el) => { el?.style.setProperty("font-size", window.innerWidth >= 640 ? "40px" : "32px", "important"); }}
        className="mt-2 block w-full bg-transparent text-[34px] font-bold leading-[1.15] tracking-[-.02em] outline-none placeholder:text-[#37352f33] sm:text-[40px]" />
      <input value={spec.tagline} onChange={(e) => onTop({ tagline: e.target.value.slice(0, 80) })} placeholder="Add a line about it" aria-label="What it's for" data-testid="page-tagline"
        className="mt-1 block w-full bg-transparent text-[15px] text-[var(--mk-sub)] outline-none placeholder:text-[#37352f40]" />
    </> : <>
      <h1 className="mt-2 break-words text-[32px] font-bold leading-[1.15] tracking-[-.02em] sm:text-[38px]">{inner ? inner.title || "Untitled" : spec.name}</h1>
      {!inner && spec.tagline && <p className="mt-1 text-[15px] text-[var(--mk-sub)]">{spec.tagline}</p>}
    </>}
    {extra}
  </header>;
}
