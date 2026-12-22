// Notion-style pages in Plugin Maker (the owner, Dec 22, 2026: "merge, start step 1"). A page is blocks in rows:
// text in every style, toggles, callouts, dividers, pictures, pages inside pages, databases and every Plugin Maker
// block. In the Studio the page is edited where it stands: type, press Enter for a new line, "/" for any block,
// "# " or "- " for a heading or a list, and drag a block's handle to move it, or beside another to make columns.
// Everything is settings (shared/pluginMaker.ts); nothing here runs anything a page brings.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { ChevronRight, GripVertical, ImagePlus, Plus } from "lucide-react";
import { useHubTasks } from "@/lib/hubTasksBridge";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import TableView from "@/components/templates/TableView";
import {
  BLOCK_INFO, PHOTO_MAX, TEXT_STYLE_INFO, agendaRange, todosFor, dbDoc, dbRecords, insertAfter, moveBlock, newText, pageRows, removeBlock, slashMatches, turnInto,
  type Block, type Cover, type MakerRecord, type MakerSpec, type SlashItem, type TextStyle,
} from "@shared/pluginMaker";

type SetRecs = (update: (all: MakerRecord[]) => MakerRecord[]) => void;
type Where = "before" | "after" | "beside";
type Caret = "start" | "end" | number;

/** The Studio's hold on the page being edited (the page at the current path). */
export type PageEdit = {
  selected: string | null;
  onSelect: (id: string) => void;
  /** Changes this page's blocks. `coalesce` keeps typing in one block as one step of Undo. */
  setBlocks: (change: (list: Block[]) => Block[], coalesce?: string) => void;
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
  p: "text-[16px] leading-[1.6]", h1: "text-[30px] font-black leading-tight tracking-[-.02em] mt-3", h2: "text-[23px] font-extrabold leading-snug mt-2", h3: "text-[18px] font-bold leading-snug mt-1",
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
function Grow({ value, onChange, onKeyDown, onFocus, className, placeholder, label, setRef }: {
  value: string; onChange: (v: string) => void; onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFocus?: () => void;
  className: string; placeholder?: string; label: string; setRef?: (el: HTMLTextAreaElement | null) => void;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; } }, [value]);
  return <textarea ref={(el) => { ref.current = el; setRef?.(el); }} rows={1} value={value} placeholder={placeholder} aria-label={label} spellCheck
    onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} onFocus={onFocus}
    className={`block w-full resize-none overflow-hidden bg-transparent p-0 text-inherit outline-none placeholder:text-[color-mix(in_srgb,var(--mk-sub)_70%,transparent)] ${className}`} />;
}

/** One page: its blocks in rows, read or edited. */
export function PageBody({ blocks, recs, set, edit, openPage, renderPlugin, saveBlock }: {
  blocks: Block[]; recs: MakerRecord[]; set: SetRecs; edit?: PageEdit; openPage: (id: string) => void;
  /** Draws a Plugin Maker block (a list, a tracker, a timer…). */
  renderPlugin: (b: Block) => ReactNode;
  /** Keeps a change to a block itself (a database's columns and views); absent when the page can't be changed. */
  saveBlock?: (b: Block) => void;
}) {
  const rows = useMemo(() => pageRows(blocks), [blocks]);
  const boxes = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [focus, setFocus] = useState<{ id: string; at: Caret } | null>(null);
  const [slash, setSlash] = useState<{ id: string; q: string; i: number } | null>(null);
  const [drag, setDrag] = useState<{ id: string; target: string | null; where: Where } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;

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

  const ticked = (b: Block) => recs.some((r) => r.id === tickId(b) && r.v.tick === true);
  const tick = (b: Block) => { const on = !ticked(b); set((all) => [...all.filter((r) => r.id !== tickId(b)), { id: tickId(b), b: b.id, v: { tick: on }, at: Date.now() }]); };

  const matches = slash ? slashMatches(slash.q).slice(0, 10) : [];
  const pick = (b: Block, item: SlashItem) => {
    setSlash(null);
    setList?.((l) => l.map((x) => (x.id === b.id ? turnInto(x, item, l) : x)));
    if (item.type === "text") setFocus({ id: b.id, at: "end" }); else edit?.onSelect(b.id);
  };

  const typed = (b: Block, v: string) => {
    if (b.style === "p" || !b.style) {
      const m = /^(#{1,3}|[-*]|1\.|\[\]|>) /.exec(v);
      if (m) {
        const style: TextStyle = m[1] === "#" ? "h1" : m[1] === "##" ? "h2" : m[1] === "###" ? "h3" : m[1] === "1." ? "number" : m[1] === "[]" ? "todo" : m[1] === ">" ? "quote" : "bullet";
        patch(b.id, { style, text: v.slice(m[0].length) }); return;
      }
    }
    if (v.startsWith("/") && !v.includes("\n") && (slash?.id === b.id || !(b.text ?? "").length || b.text === "/")) setSlash({ id: b.id, q: v.slice(1), i: 0 });
    else if (slash?.id === b.id) setSlash(null);
    patch(b.id, { text: v }, `t-${b.id}`);
  };

  const keys = (b: Block) => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const text = b.text ?? "";
    if (slash?.id === b.id && matches.length) {
      if (e.key === "ArrowDown") { e.preventDefault(); setSlash({ ...slash, i: (slash.i + 1) % matches.length }); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSlash({ ...slash, i: (slash.i - 1 + matches.length) % matches.length }); return; }
      if (e.key === "Enter") { e.preventDefault(); pick(b, matches[slash.i] ?? matches[0]); return; }
    }
    if (e.key === "Escape" && slash) { setSlash(null); return; }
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

  // Drag a block by its handle: before or after another, or beside it for columns. A tap on the handle picks the block.
  const startDrag = (id: string) => (e: ReactPointerEvent) => {
    if (!edit) return;
    e.preventDefault();
    const x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      moved = true;
      document.body.style.userSelect = "none";
      if (ev.clientY < 70) window.scrollBy(0, -14); else if (ev.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const el = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest("[data-page-block]") as HTMLElement | null;
      const target = el?.dataset.pageBlock ?? null;
      if (!el || !target || target === id) { setDrag({ id, target: null, where: "after" }); return; }
      const r = el.getBoundingClientRect();
      const where: Where = window.innerWidth >= 640 && ev.clientX > r.right - Math.min(90, r.width * 0.25) ? "beside" : ev.clientY < r.top + r.height / 2 ? "before" : "after";
      setDrag({ id, target, where });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      document.body.style.userSelect = "";
      const d = dragRef.current;
      if (!moved) edit.onSelect(id);
      else if (d?.target) edit.setBlocks((l) => moveBlock(l, d.id, d.target!, d.where));
      setDrag(null);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };

  const addBelow = (b: Block | null) => { const next = newText("p"); setList?.((l) => insertAfter(l, b?.id ?? (l[l.length - 1]?.id ?? null), next)); setFocus({ id: next.id, at: "start" }); };

  const one = (b: Block) => {
    const editingText = !!edit && (b.type === "text" || b.type === "callout" || b.type === "toggle" || b.type === "image");
    const selected = edit?.selected === b.id;
    const mark = drag?.target === b.id ? drag.where : null;
    const body = <PageBlock b={b} recs={recs} edit={editingText ? edit : undefined} number={numbers[b.id]} ticked={ticked(b)} onTick={() => tick(b)} openPage={openPage}
      renderPlugin={renderPlugin} saveBlock={saveBlock} set={set} patch={(p, c) => patch(b.id, p, c)}
      textProps={b.type === "text" ? { setRef: (el) => { boxes.current[b.id] = el; }, onChange: (v) => typed(b, v), onKeyDown: keys(b), onFocus: () => edit?.onSelect(b.id) } : undefined} />;
    return <div key={b.id} data-page-block={b.id} data-testid={`page-block-${b.type}`}
      className={`group relative min-w-0 flex-1 ${edit ? "flex items-start gap-0.5" : ""} ${drag?.id === b.id ? "opacity-40" : ""}`}>
      {mark === "before" && <i className="pointer-events-none absolute -top-[3px] left-0 right-0 h-[3px] rounded bg-[#6e5ae0]" />}
      {mark === "after" && <i className="pointer-events-none absolute -bottom-[3px] left-0 right-0 h-[3px] rounded bg-[#6e5ae0]" />}
      {mark === "beside" && <i className="pointer-events-none absolute -right-[4px] bottom-0 top-0 w-[3px] rounded bg-[#6e5ae0]" />}
      {edit && <span className={`flex shrink-0 items-center pt-[3px] transition-opacity ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-60"}`}>
        <button type="button" onClick={() => addBelow(b)} aria-label="Add a block below" className="grid h-7 w-6 place-items-center rounded-md text-[var(--mk-sub)] hover:bg-[var(--mk-soft)]" data-testid="page-add-below"><Plus className="h-4 w-4" /></button>
        <button type="button" onPointerDown={startDrag(b.id)} aria-label={`Move or pick ${BLOCK_INFO[b.type].name}`} title="Drag to move. Drop on the right side to make columns. Tap to pick."
          className="grid h-7 w-5 cursor-grab touch-none place-items-center rounded-md text-[var(--mk-sub)] hover:bg-[var(--mk-soft)] active:cursor-grabbing" data-testid="page-grip"><GripVertical className="h-4 w-4" /></button>
      </span>}
      <div className={`relative min-w-0 flex-1 rounded-[calc(var(--mk-r)*0.6)] ${selected && !editingText ? "outline outline-2 outline-offset-2 outline-[#6e5ae0]" : ""}`}
        onClickCapture={edit && !editingText ? (e) => { if (!selected) { e.preventDefault(); e.stopPropagation(); edit.onSelect(b.id); } } : undefined}>
        {body}
        {slash?.id === b.id && <SlashMenu items={matches} active={slash.i} onPick={(it) => pick(b, it)} onHover={(i) => setSlash({ ...slash, i })} />}
      </div>
    </div>;
  };

  return <div className="flex flex-col gap-1" data-testid="page-body">
    {!blocks.length && !edit && <p className="py-6 text-center text-[14px] text-[var(--mk-sub)]">This page is empty.</p>}
    {rows.map((row) => <div key={row[0].id} className={`flex flex-col gap-1 ${row.length > 1 ? "sm:flex-row sm:gap-6" : ""}`}>{row.map(one)}</div>)}
    {edit && <button type="button" onClick={() => addBelow(null)} className="mt-1 min-h-10 rounded-lg px-2 text-left text-[14px] text-[color-mix(in_srgb,var(--mk-sub)_75%,transparent)] hover:bg-[var(--mk-soft)]" data-testid="page-add-line">
      Click to write, or type / for any block</button>}
  </div>;
}

function SlashMenu({ items, active, onPick, onHover }: { items: SlashItem[]; active: number; onPick: (i: SlashItem) => void; onHover: (i: number) => void }) {
  if (!items.length) return <div className="absolute left-0 top-full z-30 mt-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-500 shadow-xl">No block by that name</div>;
  return <div role="listbox" aria-label="Blocks" className="absolute left-0 top-full z-30 mt-1 max-h-80 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-slate-800 shadow-xl" data-testid="page-slash" data-light-island>
    {items.map((it, i) => { const I = kitIcon(BLOCK_INFO[it.type].icon); return <button key={it.key} type="button" role="option" aria-selected={i === active}
      onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(it)} onMouseEnter={() => onHover(i)}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left ${i === active ? "bg-violet-50" : ""}`} data-testid={`slash-${it.key}`}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-[12px] font-black text-slate-600">{it.style ? TEXT_STYLE_INFO[it.style].mark : <I className="h-4 w-4" aria-hidden />}</span>
      <span className="min-w-0"><b className="block text-[13.5px] font-bold">{it.name}</b><span className="block truncate text-[11.5px] text-slate-500">{it.line}</span></span>
    </button>; })}
  </div>;
}

type TextProps = { setRef: (el: HTMLTextAreaElement | null) => void; onChange: (v: string) => void; onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFocus: () => void };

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
            placeholder={style === "p" ? "Type, or / for blocks" : TEXT_STYLE_INFO[style].name} {...textProps} />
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

/** A page's top: its cover, icon, name and line (or, inside, the inner page's icon and name), and the way back. */
export function PageTop({ spec, trail, onCrumb, actions }: { spec: MakerSpec; trail: { id: string; title: string; icon: string }[]; onCrumb: (depth: number) => void; actions?: ReactNode }) {
  const inner = trail[trail.length - 1];
  const cover = !inner ? coverStyle(spec.cover, spec.theme.accent) : null;
  const I = kitIcon(inner?.icon ?? spec.icon);
  return <header className="mb-4" data-testid="page-top">
    {trail.length > 0 && <nav aria-label="Pages" className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-[var(--mk-sub)]">
      <button type="button" onClick={() => onCrumb(0)} className="rounded-md px-1.5 py-0.5 font-semibold hover:bg-[var(--mk-soft)]">{spec.name}</button>
      {trail.map((t, i) => <span key={t.id} className="flex items-center gap-1"><ChevronRight className="h-3.5 w-3.5" />
        <button type="button" onClick={() => onCrumb(i + 1)} aria-current={i === trail.length - 1 ? "page" : undefined} className="rounded-md px-1.5 py-0.5 font-semibold hover:bg-[var(--mk-soft)]">{t.title || "Untitled"}</button></span>)}
    </nav>}
    {cover && <div className="-mx-3 -mt-3 mb-0 h-28 rounded-t-[calc(var(--mk-r)+6px)] sm:-mx-4 sm:-mt-4 sm:h-40" style={cover} data-testid="page-cover" />}
    <div className={`flex flex-wrap items-end gap-3 ${cover ? "-mt-8" : ""}`}>
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[calc(var(--mk-r)*0.9)] bg-[var(--mk-card)] text-[var(--mk-a)] shadow-[0_4px_18px_#0000001a] ring-1 ring-[var(--mk-line)]"><I className="h-8 w-8" aria-hidden /></span>
      {actions}
    </div>
    <h1 className="mt-3 break-words text-[32px] font-black leading-[1.1] tracking-[-.02em] sm:text-[38px]">{inner ? inner.title || "Untitled" : spec.name}</h1>
    {!inner && spec.tagline && <p className="mt-1 text-[15px] text-[var(--mk-sub)]">{spec.tagline}</p>}
  </header>;
}
