// Arise Sign: the document's pages with its fields on them. Three ways it's used:
//   place: the sender puts fields on the pages (tap a page to drop the picked field, drag to move, tap to pick one)
//   fill:  a signer fills in their own fields (tap a signature box to sign, type in text boxes, tick checkboxes)
//   view:  everything as it stands (the sender's tracking, a finished document)
import { useRef, useState, type ReactNode } from "react";
import { Check, PenLine } from "lucide-react";
import { FIELD_BY_TYPE, type FieldType, type SignField, type SignPage } from "@shared/ariseSign";

export const PERSON_COLORS = ["#4f46e5", "#0d9488", "#d97706", "#db2777", "#2563eb", "#65a30d", "#9333ea", "#dc2626"];
export const colorFor = (ids: string[], id: string) => PERSON_COLORS[Math.max(0, ids.indexOf(id)) % PERSON_COLORS.length];

type Common = { pages: SignPage[]; pageSrc: (n: number) => string; fields: SignField[]; people: string[]; values: Record<string, string>; names?: Record<string, string> };
type PlaceProps = Common & { mode: "place"; picked: string | null; onPick: (id: string | null) => void; onAdd: (page: number, x: number, y: number) => void; onMove: (id: string, x: number, y: number) => void;
  /** Stretching a box by its corner handle (Dec 3, 2026). */
  onResize?: (id: string, w: number, h: number) => void };
type FillProps = Common & { mode: "fill"; me: string; onField: (f: SignField) => void; onText: (f: SignField, v: string) => void; active?: string | null };
type ViewProps = Common & { mode: "view" };

/** What a filled field shows: a signature picture, a tick, or the words. */
function Value({ f, v }: { f: SignField; v: string }) {
  if (f.type === "signature" || f.type === "initials") return <img src={v} alt={f.type === "initials" ? "Initials" : "Signature"} className="h-full w-full object-contain object-left" />;
  if (f.type === "checkbox") return <Check className="h-full w-full text-slate-900" strokeWidth={3} />;
  return <span className="block truncate leading-none text-slate-900" style={{ fontSize: "clamp(9px, 1.6cqw, 15px)" }}>{v}</span>;
}

export default function SignPages(props: PlaceProps | FillProps | ViewProps) {
  const { pages, pageSrc, fields, people, values } = props;
  const drag = useRef<{ id: string; dx: number; dy: number; el: HTMLElement; moved: boolean } | null>(null);
  const stretch = useRef<{ id: string; el: HTMLElement } | null>(null);
  const [, force] = useState(0);
  const frac = (e: React.PointerEvent | React.MouseEvent, el: HTMLElement) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const; };

  return <div className="space-y-4" data-testid="sign-pages">
    {pages.map((p, n) => {
      const onPage = fields.filter((f) => f.page === n);
      return <div key={n} className="relative mx-auto w-full overflow-hidden rounded-md bg-white shadow-[0_4px_24px_#0f172a1f] ring-1 ring-slate-200" style={{ aspectRatio: `${p.w} / ${p.h}`, containerType: "inline-size" }}
        onClick={props.mode === "place" ? (e) => { if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.page) return; const [x, y] = frac(e, e.currentTarget); props.onAdd(n, x, y); } : undefined}
        data-page={n}>
        <img src={pageSrc(n)} alt={`Page ${n + 1}`} data-page={n} className="absolute inset-0 h-full w-full select-none" draggable={false} loading={n > 1 ? "lazy" : "eager"} />
        <span className="pointer-events-none absolute bottom-1 right-2 text-[10px] font-semibold text-slate-400">{n + 1} / {pages.length}</span>
        {onPage.map((f) => {
          const color = colorFor(people, f.recipient);
          const v = values[f.id];
          const box: React.CSSProperties = { left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` };
          if (props.mode === "place") {
            const on = props.picked === f.id;
            return <button key={f.id} type="button" style={{ ...box, borderColor: color, background: `${color}22` }} data-testid={`sign-field-${f.type}`}
              className={`absolute flex touch-none items-center gap-1 rounded border-2 px-1 text-left text-[10px] font-bold ${on ? "ring-2 ring-offset-1" : ""}`}
              onClick={(e) => { e.stopPropagation(); if (!drag.current?.moved) props.onPick(on ? null : f.id); }}
              onPointerDown={(e) => { e.stopPropagation(); const parent = e.currentTarget.parentElement!; const [x, y] = frac(e, parent); drag.current = { id: f.id, dx: x - f.x, dy: y - f.y, el: parent, moved: false }; e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== f.id) return; const [x, y] = frac(e, d.el); if (!d.moved && Math.hypot(x - d.dx - f.x, y - d.dy - f.y) < 0.004) return; d.moved = true; props.onMove(f.id, Math.min(1 - f.w, Math.max(0, x - d.dx)), Math.min(1 - f.h, Math.max(0, y - d.dy))); }}
              onPointerUp={() => { setTimeout(() => { drag.current = null; force((k) => k + 1); }, 0); }}>
              {v ? <Value f={f} v={v} /> : <span style={{ color }} className="min-w-0 truncate">{f.label || FIELD_BY_TYPE.get(f.type)!.label}{f.required ? "" : " (optional)"}</span>}
              {/* The corner handle: drag it to make the box wider, narrower, taller or shorter. */}
              {props.onResize && <span role="presentation" data-testid="sign-resize" title="Drag to resize"
                className={`absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize touch-none rounded-full border-2 border-white shadow ${on ? "" : "opacity-70"}`} style={{ background: color }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); stretch.current = { id: f.id, el: e.currentTarget.parentElement!.parentElement! }; e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => { const st = stretch.current; if (!st || st.id !== f.id) return; e.stopPropagation(); const [x, y] = frac(e, st.el); props.onResize!(f.id, Math.min(1 - f.x, Math.max(0.02, x - f.x)), Math.min(1 - f.y, Math.max(0.012, y - f.y))); }}
                onPointerUp={(e) => { e.stopPropagation(); stretch.current = null; }} />}
            </button>;
          }
          if (props.mode === "fill" && f.recipient === props.me) {
            const isMark = f.type === "signature" || f.type === "initials";
            const auto = FIELD_BY_TYPE.get(f.type)!.auto;
            if (!isMark && f.type !== "checkbox" && !auto) return <input key={f.id} style={{ ...box, fontSize: "clamp(10px, 1.6cqw, 15px)" }} value={v || ""} onChange={(e) => props.onText(f, e.target.value)} aria-label={f.label || FIELD_BY_TYPE.get(f.type)!.label}
              placeholder={f.label || FIELD_BY_TYPE.get(f.type)!.label} data-field={f.id} className={`absolute rounded border-2 bg-amber-50/80 px-1 text-slate-900 outline-none focus:bg-white ${v ? "border-emerald-400" : f.required ? "border-amber-400" : "border-slate-300"}`} data-testid={`sign-input-${f.type}`} />;
            return <button key={f.id} type="button" style={box} data-field={f.id} onClick={() => props.onField(f)} aria-label={`${FIELD_BY_TYPE.get(f.type)!.label}${v ? " (done)" : ""}`} data-testid={`sign-fill-${f.type}`}
              className={`absolute flex items-center justify-center overflow-hidden rounded border-2 ${v ? "border-emerald-400 bg-white/40" : `${props.active === f.id ? "animate-pulse" : ""} border-amber-400 bg-amber-100/90`}`}>
              {v ? <Value f={f} v={v} /> : auto ? <span className="truncate px-1 text-[10px] font-bold text-amber-800">{FIELD_BY_TYPE.get(f.type)!.label}</span>
                : <span className="flex items-center gap-1 truncate px-1 text-[11px] font-bold text-amber-900">{isMark && <PenLine size={12} />}{f.type === "checkbox" ? "" : isMark ? (f.type === "initials" ? "Initial" : "Sign") : ""}</span>}
            </button>;
          }
          if (!v) return props.mode === "view" ? <div key={f.id} style={{ ...box, borderColor: color }} className="pointer-events-none absolute rounded border border-dashed opacity-70" /> : null;
          return <div key={f.id} style={box} className="pointer-events-none absolute flex items-center overflow-hidden"><Value f={f} v={v} /></div>;
        })}
      </div>;
    })}
  </div>;
}

/** The palette of field types to put on the page. */
export function FieldPalette({ value, onChange, extra }: { value: FieldType; onChange: (t: FieldType) => void; extra?: ReactNode }) {
  const types: FieldType[] = ["signature", "initials", "date", "name", "email", "text", "checkbox", "company", "title"];
  return <div className="flex flex-wrap gap-1.5" role="group" aria-label="Field to place">
    {types.map((t) => <button key={t} type="button" onClick={() => onChange(t)} aria-pressed={value === t}
      className={`min-h-9 rounded-full px-3 text-sm font-semibold ${value === t ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`} data-testid={`sign-palette-${t}`}>{FIELD_BY_TYPE.get(t)!.label}</button>)}
    {extra}
  </div>;
}
