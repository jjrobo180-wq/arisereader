// Handwriting and drawing in Arise Docs (Dec 2, 2026, from Arise Notes): write with an Apple Pencil (pressure), a
// finger or a mouse; pen, pencil, highlighter and shapes; lined, graph, dots, Cornell, blank or music paper; or a
// photo (a worksheet) to write on. It's Arise Notes' own ink (InkCanvas, InkToolbar), on a full screen in Docs' look.
// What you write goes into the document as a picture; tapping that picture opens it again to keep writing.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, X } from "lucide-react";
import InkCanvas, { type ToolState } from "@/components/arise-notes/pages/InkCanvas";
import InkToolbar from "@/components/arise-notes/pages/InkToolbar";
import { pageImage, strokesPng } from "@/components/arise-notes/pages/inkDraw";
import { INK_PAPERS, blankInkPage, cleanInkPage, type InkPage, type InkPaper } from "@shared/arisePages";
import { pickFile } from "./officeUi";

/** Arise Notes' violet, for the ink tools (they use Notes' colour names). */
const NOTES_VARS = { "--an-violet": "#6a55dc", "--an-violet-soft": "#efeafd", "--an-violet-ink": "#4c3bb3", "--an-bg": "#eef1f5", "--an-ink": "#1b1a26", "--an-line": "#e2e8f0" } as React.CSSProperties;
const PENCIL_ONLY = "arise-docs-pencil-only";

export const newInkId = () => `ink${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** A saved drawing, made safe (the document keeps them under content.inks). */
export const inkOf = (raw: unknown): InkPage | null => { try { const p = cleanInkPage(raw, 0); return p; } catch { return null; } };

/** A picture for the document: the whole page when it has paper lines or a photo, else just what was drawn. */
export function inkPicture(p: InkPage): string | null {
  if (!p.strokes.length && !p.bg) return null;
  return p.bg || p.paper !== "blank" ? pageImage(p, 1000, 0.85) : strokesPng(p.strokes);
}

export async function photoForInk(): Promise<string | null> {
  const f = await pickFile("image/*");
  if (!f) return null;
  return shrink(f, 1600, 0.8);
}
function shrink(f: Blob, max: number, q: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL("image/jpeg", q)); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That picture couldn't be opened.")); };
    img.src = url;
  });
}

export function InkEditor({ start, onCancel, onDone }: { start: InkPage; onCancel: () => void; onDone: (p: InkPage, png: string | null) => void }) {
  const [page, setPage] = useState<InkPage>(start);
  const [tools, setTools] = useState<ToolState>({ tool: "pen", color: "#1b1a26", width: 3, hlColor: "#fde047", shape: "line" });
  const [pencilOnly, setPencilOnlyState] = useState(() => { try { return localStorage.getItem(PENCIL_ONLY) === "1"; } catch { return false; } });
  const setPencilOnly = (v: boolean) => { setPencilOnlyState(v); try { localStorage.setItem(PENCIL_ONLY, v ? "1" : "0"); } catch { /* not kept */ } };
  const [zoom, setZoom] = useState(1);
  const undo = useRef<InkPage[]>([]), redo = useRef<InkPage[]>([]);
  const [, tick] = useState(0);
  const change = (p: InkPage) => { undo.current.push(page); if (undo.current.length > 80) undo.current.shift(); redo.current = []; setPage(p); tick((n) => n + 1); };
  useEffect(() => { const b = document.body, prev = b.style.overflow; b.style.overflow = "hidden"; return () => { b.style.overflow = prev; }; }, []);
  const addPhoto = async () => { try { const bg = await photoForInk(); if (bg) change({ ...page, bg }); } catch { /* nothing picked */ } };
  return createPortal(<div className="fixed inset-0 z-[800] flex flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[var(--sat,env(safe-area-inset-top))]" style={NOTES_VARS} role="dialog" aria-modal="true" aria-label="Handwriting" data-testid="docs-ink-editor">
    <div className="flex items-center gap-2 border-b border-slate-200 px-2 py-1.5">
      <button type="button" onClick={onCancel} aria-label="Cancel" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"><X size={20} /></button>
      <select value={page.paper} onChange={(e) => change({ ...page, paper: e.target.value as InkPaper })} aria-label="Paper" className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-700" data-testid="docs-ink-paper">
        {(Object.keys(INK_PAPERS) as InkPaper[]).map((p) => <option key={p} value={p}>{INK_PAPERS[p]}</option>)}
      </select>
      <button type="button" onClick={() => void addPhoto()} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50" data-testid="docs-ink-photo"><ImagePlus size={16} /><span className="hidden sm:inline">{page.bg ? "Change photo" : "Photo to write on"}</span></button>
      {page.bg && <button type="button" onClick={() => { const { bg: _bg, ...rest } = page; change(rest); }} className="hidden h-9 rounded-lg px-2 text-sm font-semibold text-slate-500 hover:bg-slate-100 sm:inline-flex sm:items-center">Remove photo</button>}
      <button type="button" onClick={() => onDone(page, inkPicture(page))} className="ml-auto inline-flex h-9 items-center rounded-lg bg-slate-900 px-4 text-sm font-bold text-white" data-testid="docs-ink-done">Done</button>
    </div>
    <InkToolbar compact tools={tools} setTools={setTools} canUndo={undo.current.length > 0} canRedo={redo.current.length > 0}
      onUndo={() => { const prev = undo.current.pop(); if (prev) { redo.current.push(page); setPage(prev); tick((n) => n + 1); } }}
      onRedo={() => { const next = redo.current.pop(); if (next) { undo.current.push(page); setPage(next); tick((n) => n + 1); } }}
      pencilOnly={pencilOnly} onPencilOnly={setPencilOnly} zoom={zoom} setZoom={setZoom} />
    <div className="min-h-0 flex-1 overflow-auto bg-[#eef1f5] px-2 py-3 sm:px-6 sm:py-5">
      <div className="mx-auto" style={{ width: `min(100%, ${Math.round(820 * zoom)}px)`, minWidth: zoom > 1 ? `${Math.round(820 * zoom)}px` : undefined }}>
        <InkCanvas page={page} tools={tools} pencilOnly={pencilOnly} label="Handwriting" onChange={change} onPen={() => { if (!pencilOnly) setPencilOnly(true); }} />
      </div>
      <p className="mt-2 text-center text-xs text-slate-500">Write with an Apple Pencil, a finger or a mouse. It goes into your document as a picture; tap it there to keep writing.</p>
    </div>
  </div>, document.body);
}

export const blankInk = (paper: InkPaper = "lined") => blankInkPage(paper);
