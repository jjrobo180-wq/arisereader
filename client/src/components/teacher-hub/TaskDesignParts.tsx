// What the 15 Tasks designs (shared/taskDesigns.ts; TaskDesignsA/B/C.tsx) share: each prototype's colors and type,
// the add row (it reads "tomorrow 3pm !high"), the to-do's detail (a sheet on a phone, a panel on a computer) with
// its steps and notes, dragging (a mouse, or a finger after a short hold), menus that open on a long press or a
// right click, and keys.
import { isCheckinTask } from "@shared/checkinTasks";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, MapPin, MoreHorizontal, Plus, Sparkles, Trash2, WandSparkles, X } from "lucide-react";
import { AddDetails, draftFields, type AddDraft } from "./TaskAddDetails";
import { friendlyDate, addDays } from "@shared/hubDates";
import { clock12, type Task } from "@shared/teacherHub";
import { repeatLabel, type TaskView } from "@shared/hubTasks";
import { parseQuickTask, type DesignTheme, type TaskDesign } from "@shared/taskDesigns";

export type List = { id: string; name: string; color: string };
/** What a design can change. Every change goes through the hub's own saving, in every hub. */
export type DesignActs = {
  patch: (id: string, fields: Partial<Task>) => void;
  /** A new to-do; returns its id. */
  create: (fields: Partial<Task> & { title: string }) => string;
  remove: (id: string) => void;
  archive: (id: string) => void;
  addList: (name: string) => string;
};
export type DesignProps = {
  design: TaskDesign;
  tasks: Task[]; lists: List[]; today: string;
  listId: string; setList: (id: string) => void; listName: string;
  view: TaskView; setView: (v: TaskView) => void; views: Record<TaskView, number>;
  search: string; setSearch: (s: string) => void;
  toggle: (t: Task) => void;
  /** The full edit pop-up (repeat, links, everything). */
  edit: (id: string) => void;
  act: DesignActs;
  /** "@arise …" goes to Arise (true when it did). */
  submitAsk: (text: string) => boolean;
  quickPlaceholder: string;
  newAsks: number; onArise?: () => void;
  customize: (dark?: boolean) => ReactNode;
  /** Fill with AI (Dec 5, 2026): a paste, a photo or a file read into to-dos. */
  fill?: () => void;
  /** Which hub, for things kept on this device (the bell times). */
  hubKey: string;
  /** A message at the bottom, with Undo and the like. */
  toast: (text: string, actions?: { label: string; run: () => void }[]) => void;
  empty: string;
  /** The app is in night mode (Compact follows it). */
  night: boolean;
  /** The hub is in the Tile theme: Tile's square, flat colors, white by day and black at night (tileTok). */
  tile?: boolean;
  /** Names to tag on a to-do while adding it: students in WorkHub, the family in LifeHub and FamilyHub. */
  people?: string[];
};

// ─── Each prototype's colors and type ────────────────────────────────────────

export type Tokens = { bg: string; card: string; ink: string; muted: string; line: string; raised: string; panel: string; late: string; accent: string; accentInk: string; font: string; dark: boolean };
const INTER = "Inter, system-ui, sans-serif";
const APPLE = "var(--quiet-apple, -apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif)";
export const TOKENS: Record<DesignTheme, Tokens> = {
  quiet: { bg: "#ffffff", card: "#ffffff", ink: "#37352f", muted: "#6b6a66", line: "#f0f0ee", raised: "#f1f1ef", panel: "#f7f7f5", late: "#c4554d", accent: "#37352f", accentInk: "#ffffff", font: INTER, dark: false },
  finder: { bg: "#f2f2f7", card: "#ffffff", ink: "#1d1d1f", muted: "#6e6e73", line: "#e5e5ea", raised: "#eeeef1", panel: "#e8e8ec", late: "#d70015", accent: "#0a84ff", accentInk: "#ffffff", font: APPLE, dark: false },
  ipad: { bg: "#f2f2f7", card: "#ffffff", ink: "#1c1c1e", muted: "#8e8e93", line: "#e5e5ea", raised: "#e5e5ea", panel: "#f2f2f7", late: "#d70015", accent: "#007aff", accentInk: "#ffffff", font: APPLE, dark: false },
  lilac: { bg: "#f7f7f5", card: "#ffffff", ink: "#37352f", muted: "#6b6a66", line: "#e9e9e7", raised: "#f1f1ef", panel: "#f7f7f5", late: "#b42318", accent: "#5b4bc4", accentInk: "#ffffff", font: INTER, dark: false },
  night: { bg: "#191919", card: "#202020", ink: "#e9e8ee", muted: "#9b9a97", line: "#262626", raised: "#2a2a2a", panel: "#202020", late: "#ff8a80", accent: "#a99cff", accentInk: "#191919", font: INTER, dark: true },
};
/** Tasks in the Tile theme at night: its black page, white type, the theme's blue for the chosen view and ticks. */
export const TILE_TOKENS: Tokens = { bg: "#0a0a0a", card: "#141414", ink: "#ffffff", muted: "#9fcbe8", line: "#1c1c1c", raised: "#1c1c1c", panel: "#141414", late: "#ff6b5b", accent: "#00a2e8", accentInk: "#ffffff", font: APPLE, dark: true };
/** Tasks in the Tile theme by day (Jan 1, 2027: Tile follows day and night): its white page, near-black type, a deeper
 *  blue for the chosen view and ticks (shared/appThemes.ts TILE_DAY). */
export const TILE_DAY_TOKENS: Tokens = { bg: "#ffffff", card: "#f2f2f2", ink: "#111111", muted: "#2f5f80", line: "#e6e6e6", raised: "#ebebeb", panel: "#f2f2f2", late: "#c4281c", accent: "#0072ac", accentInk: "#ffffff", font: APPLE, dark: false };
/** Tile's Tasks colors for the mode the app is in. */
export const tileTok = (night: boolean): Tokens => (night ? TILE_TOKENS : TILE_DAY_TOKENS);
/** Each design in night mode (the owner, Dec 5, 2026: "I turned on dark mode and it's still showing it in light"):
 *  the same design, on the app's night colors, with its own accent kept where it reads on dark. */
export const NIGHT_TOKENS: Record<DesignTheme, Tokens> = {
  quiet: { ...TOKENS.night, accent: "#8b7cf6", accentInk: "#ffffff" },
  finder: { bg: "#1c1c1e", card: "#2c2c2e", ink: "#f2f2f7", muted: "#98989d", line: "#38383a", raised: "#3a3a3c", panel: "#2c2c2e", late: "#ff6961", accent: "#0a84ff", accentInk: "#ffffff", font: APPLE, dark: true },
  ipad: { bg: "#1c1c1e", card: "#2c2c2e", ink: "#f2f2f7", muted: "#98989d", line: "#38383a", raised: "#3a3a3c", panel: "#2c2c2e", late: "#ff6961", accent: "#0a84ff", accentInk: "#ffffff", font: APPLE, dark: true },
  lilac: { bg: "#202020", card: "#191919", ink: "#e3e3e1", muted: "#9b9a97", line: "#2f2f2f", raised: "#2c2c2c", panel: "#191919", late: "#ff8a80", accent: "#8f7bff", accentInk: "#ffffff", font: INTER, dark: true },
  night: TOKENS.night,
};
/** A design's colors: its own by day, its night ones in night mode. */
export const tok = (theme: DesignTheme, night: boolean): Tokens => (night ? NIGHT_TOKENS[theme] : TOKENS[theme]);

export const when = (t: Pick<Task, "dueDate" | "dueTime">, today: string) => (t.dueDate ? `${friendlyDate(t.dueDate, today)}${t.dueTime ? ` · ${clock12(t.dueTime)}` : ""}` : "");
export const isLate = (t: Pick<Task, "dueDate" | "done">, today: string) => !t.done && !!t.dueDate && t.dueDate < today;
/** Who a to-do is about: a student in WorkHub, a person in LifeHub and FamilyHub. */
export const whoLabel = (p: Pick<DesignProps, "hubKey">) => (p.hubKey === "work" ? "Student" : "Person");
export const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** The design's top-right buttons: Customize (to switch designs) and Arise. */
export function DesignTools({ p, k }: { p: DesignProps; k: Tokens }) {
  return <span className="inline-flex shrink-0 items-center gap-2">{p.fill && <button type="button" onClick={p.fill} aria-label="Fill with AI" title="Fill with AI: paste, a photo or a file" data-testid="task-fill-ai"
    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold text-white" style={{ background: "linear-gradient(135deg, #8b5cf6, #6366f1)" }}>
    <WandSparkles className="h-4 w-4" /><span className="hidden sm:inline">Fill with AI</span></button>}{p.customize(k.dark)}{p.onArise && <button type="button" onClick={p.onArise} data-testid="task-look-arise"
    className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold" style={{ background: k.raised, color: k.ink }}>
    <Sparkles className="h-4 w-4" />Arise{p.newAsks > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">{p.newAsks}</span>}</button>}</span>;
}

/** A real check box in each design's shape (round or square, the design's colors). */
export function Check2({ task, toggle, k, size = 18, square = false, color, onDark = false }: { task: Task; toggle: (t: Task) => void; k: Tokens; size?: number; square?: boolean; color?: string; onDark?: boolean }) {
  const ring = color || (isLate(task, "") ? k.late : k.dark || onDark ? "#5b587a" : "#b9b8b3");
  return <label className="relative inline-flex shrink-0 cursor-pointer items-center justify-center" style={{ width: Math.max(size, 24), height: Math.max(size, 24) }}>
    <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Done: ${task.title}`} checked={task.done} onChange={() => toggle(task)} />
    <span aria-hidden="true" className="inline-flex items-center justify-center" style={{ width: size, height: size, borderRadius: square ? 5 : 999, border: task.done ? "none" : `1.5px solid ${ring}`, background: task.done ? (onDark ? "#ffffff" : k.accent) : "transparent", color: task.done ? (onDark ? "#191919" : k.accentInk) : "transparent" }}>
      <Check style={{ width: size * 0.66, height: size * 0.66 }} strokeWidth={3} /></span>
  </label>;
}

// ─── The add row ─────────────────────────────────────────────────────────────

/** Adds what was typed: "@arise …" to Arise, else the words read for a day, a time, important and a #list. */
export function addFromText(p: DesignProps, text: string, extra: Partial<Task> = {}): string | null {
  const raw = text.trim();
  if (!raw) return null;
  if (p.submitAsk(raw)) return null;
  const q = parseQuickTask(raw, p.today, p.lists);
  const listId = q.listId || extra.listId || (p.listId !== "all" ? p.listId : "");
  return p.act.create({
    ...extra, title: q.title || raw, dueDate: q.dueDate || extra.dueDate || "", ...(q.dueTime ? { dueTime: q.dueTime } : extra.dueTime ? { dueTime: extra.dueTime } : {}),
    ...(q.priority || extra.priority === "high" ? { priority: "high" as const } : {}), ...(listId ? { listId } : {}),
  });
}

/** The add row; `highlight` shows the words it read (design 1) and what they became, as you type. Its ⋯ button
 *  (Dec 12, 2026) opens the details (TaskAddDetails.tsx): date, time, person, place and more, set before adding. */
export function AddRow({ p, k, placeholder, extra, highlight = false, className = "", style, onAdded, autoFocus = false, inputClass = "" }: {
  p: DesignProps; k: Tokens; placeholder?: string; extra?: Partial<Task>; highlight?: boolean; className?: string; style?: CSSProperties; onAdded?: (id: string | null) => void; autoFocus?: boolean; inputClass?: string;
}) {
  const [text, setText] = useState("");
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState<AddDraft>({});
  const inputRef = useRef<HTMLInputElement | null>(null);
  const q = (highlight || more) && text ? parseQuickTask(text, p.today, p.lists) : null;
  const shown = highlight ? q : null;
  const reset = () => { setText(""); setDraft({}); setMore(false); };
  const submit = (e: FormEvent) => { e.preventDefault(); const id = addFromText(p, text, { ...extra, ...draftFields(draft, p.today) }); if (text.trim()) { reset(); onAdded?.(id); } };
  const tint: Record<string, CSSProperties> = { date: { background: "var(--tdc-eef2ff,#eef2ff)", color: "#3b5bdb" }, time: { background: "var(--tdc-eef2ff,#eef2ff)", color: "#3b5bdb" }, priority: { background: "var(--tdc-fbe4e2,#fbe4e2)", color: "#b42318" }, list: { background: "var(--tdc-def7ec,#def7ec)", color: "#0f766e" } };
  return <form onSubmit={submit} className={className} style={style} data-testid="design-add">
    <div className="flex items-center gap-1">
      <div className="relative min-w-0 flex-1">
        {shown && shown.parts.length > 0 && <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre ${inputClass}`} style={{ color: "transparent" }}>
          {(() => { const out: ReactNode[] = []; let at = 0; shown.parts.forEach((x, i) => { out.push(text.slice(at, x.start)); out.push(<mark key={i} className="rounded px-0" style={{ ...tint[x.kind], color: "transparent" }}>{text.slice(x.start, x.end)}</mark>); at = x.end; }); out.push(text.slice(at)); return out; })()}
        </div>}
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder ?? p.quickPlaceholder} aria-label="Add a to-do" data-testid="tasks-quick-add" autoFocus={autoFocus}
          className={`relative w-full bg-transparent outline-none ${inputClass}`} style={{ color: k.ink, fontFamily: k.font }} />
      </div>
      <button type="button" onClick={() => { setMore((m) => !m); inputRef.current?.focus(); }} aria-expanded={more} aria-label="Add details: date, time, person, place and more" title="Date, time, person, place and more"
        data-testid="add-more" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={more ? { background: k.raised, color: k.ink } : { color: k.muted }}>
        <MoreHorizontal className="h-4 w-4" /></button>
    </div>
    {shown && !more && (shown.dueDate || shown.priority || shown.listId) && <div className="mt-2 flex flex-wrap gap-1.5" data-testid="design-add-read">
      {shown.dueDate && <span className="rounded-full px-2.5 py-1 text-[12px]" style={{ background: k.raised, color: k.ink }}>{friendlyDate(shown.dueDate, p.today)}{shown.dueTime ? ` · ${clock12(shown.dueTime)}` : ""}</span>}
      {shown.priority && <span className="rounded-full px-2.5 py-1 text-[12px]" style={{ background: k.raised, color: k.ink }}>High</span>}
      {shown.listId && <span className="rounded-full px-2.5 py-1 text-[12px]" style={{ background: k.raised, color: k.ink }}>{p.lists.find((l) => l.id === shown.listId)?.name}</span>}
    </div>}
    {more && <AddDetails p={p} k={k} draft={draft} setDraft={setDraft} read={q ? { dueDate: q.dueDate || undefined, dueTime: q.dueTime || undefined, priority: !!q.priority, listId: q.listId || undefined } : undefined} />}
    {(more || (highlight && text.trim())) && <div className="mt-2 flex justify-end gap-2"><button type="button" onClick={reset} className="min-h-9 rounded-lg px-3.5 text-[13px] font-semibold" style={{ background: k.raised, color: k.ink }}>Cancel</button>
      <button type="submit" disabled={!text.trim()} data-testid="add-submit" className="min-h-9 rounded-lg px-3.5 text-[13px] font-semibold disabled:opacity-50" style={{ background: k.accent, color: k.accentInk }}>Add</button></div>}
  </form>;
}

// ─── The detail: a sheet on a phone, a panel on a computer ───────────────────

/** A sheet that rises from the bottom on a phone and sits as a panel at the right on a computer. */
export function Sheet({ open, onClose, k, label, children, top = 96 }: { open: boolean; onClose: () => void; k: Tokens; label: string; children: ReactNode; top?: number }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, onClose]);
  const startY = useRef<number | null>(null);
  if (!open) return null;
  return createPortal(<div className="fixed inset-0 z-[70]" data-testid="design-sheet" style={{ fontFamily: k.font }}>
    <div className="absolute inset-0" style={{ background: "rgba(15,15,15,.28)" }} onClick={onClose} aria-hidden="true" />
    <div role="dialog" aria-modal="true" aria-label={label}
      className="absolute inset-x-0 bottom-0 overflow-y-auto overscroll-contain rounded-t-[22px] px-5 pb-[calc(env(safe-area-inset-bottom,0px)+7rem)] pt-2 shadow-[0_-10px_40px_rgba(0,0,0,.15)] lg:inset-y-3 lg:left-auto lg:right-3 lg:top-3 lg:w-[440px] lg:rounded-[16px] lg:pb-6 lg:pt-5"
      style={{ top, background: k.card, color: k.ink }}
      onTouchStart={(e) => { startY.current = e.touches[0].clientY; }} onTouchEnd={(e) => { if (startY.current != null && e.changedTouches[0].clientY - startY.current > 90 && (e.currentTarget.scrollTop || 0) <= 0) onClose(); startY.current = null; }}>
      <span aria-hidden="true" className="mx-auto mb-4 block h-[5px] w-[38px] rounded-full lg:hidden" style={{ background: k.dark ? "#444444" : "var(--tdc-d3d2ce,#d3d2ce)" }} />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 hidden h-9 w-9 items-center justify-center rounded-lg lg:inline-flex" style={{ color: k.muted }}><X className="h-5 w-5" /></button>
      {children}
    </div>
  </div>, document.body);
}

/** One to-do's details as quiet rows: the title, due, important, list, repeats, steps, notes, and Done / Snooze. */
export function DetailBody({ p, task, k, onDone, actions = "quiet" }: { p: DesignProps; task: Task; k: Tokens; onDone?: () => void; actions?: "quiet" | "finder" | "lilac" | "none" }) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes || "");
  const [step, setStep] = useState("");
  useEffect(() => { setTitle(task.title); setNotes(task.notes || ""); }, [task.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A check-in row (shared/checkinTasks.ts) opens its own log instead of a to-do's details.
  const checkin = isCheckinTask(task.id);
  useEffect(() => { if (checkin) { onDone?.(); p.edit(task.id); } }, [checkin, task.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (checkin) return null;
  const late = isLate(task, p.today);
  const list = p.lists.find((l) => l.id === task.listId);
  const steps = task.steps || [];
  const row = "flex min-h-11 items-center gap-3 py-1.5 text-[14px]";
  const label = "w-24 shrink-0";
  const field: CSSProperties = { background: "transparent", color: k.ink, colorScheme: k.dark ? "dark" : "light" };
  const saveTitle = () => { const v = title.trim(); if (v && v !== task.title) p.act.patch(task.id, { title: v.slice(0, 200) }); else setTitle(task.title); };
  const saveNotes = () => { if (notes !== (task.notes || "")) p.act.patch(task.id, { notes: notes.slice(0, 2000) }); };
  const setSteps = (next: NonNullable<Task["steps"]>) => p.act.patch(task.id, { steps: next.length ? next : undefined });
  const addStep = (e: FormEvent) => { e.preventDefault(); const v = step.trim(); if (!v) return; setSteps([...steps, { id: Math.random().toString(36).slice(2, 10), title: v.slice(0, 200), done: false }]); setStep(""); };
  return <div data-testid="design-detail" style={{ fontFamily: k.font, color: k.ink }}>
    <div className="flex gap-3">
      <span className="mt-1"><Check2 task={task} toggle={p.toggle} k={k} size={22} square={actions === "quiet"} color={late ? k.late : undefined} /></span>
      <textarea value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} rows={2} aria-label="To-do" className="min-w-0 flex-1 resize-none bg-transparent text-[22px] font-bold leading-snug outline-none" style={{ color: k.ink }} />
    </div>
    <div className="mt-3">
      <div className={row}><span className={label} style={{ color: k.muted }}>Due</span>
        <input type="date" value={task.dueDate} onChange={(e) => p.act.patch(task.id, { dueDate: e.target.value })} aria-label="Due date" className="min-h-9 rounded-md px-1 outline-none" style={{ ...field, color: late ? k.late : k.ink }} />
        <input type="time" value={task.dueTime || ""} onChange={(e) => p.act.patch(task.id, { dueTime: e.target.value || undefined })} aria-label="Time" className="min-h-9 rounded-md px-1 outline-none" style={field} />
        {late && <span className="text-[12px]" style={{ color: k.late }}>late</span>}</div>
      <div className={row}><span className={label} style={{ color: k.muted }}>Priority</span>
        <button type="button" onClick={() => p.act.patch(task.id, { priority: task.priority === "high" ? undefined : "high" })} aria-pressed={task.priority === "high"} className="min-h-8 rounded px-2"
          style={task.priority === "high" ? { background: k.dark ? "#3a1f1f" : "var(--tdc-fbe4e2,#fbe4e2)", color: k.dark ? "#ff8a80" : "#b42318" } : { background: k.raised, color: k.muted }}>{task.priority === "high" ? "High" : "Normal"}</button></div>
      <div className={row}><span className={label} style={{ color: k.muted }}>List</span>
        {list && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: list.color }} />}
        <select value={task.listId || ""} onChange={(e) => p.act.patch(task.id, { listId: e.target.value || undefined })} aria-label="List" className="min-h-9 min-w-0 flex-1 rounded-md bg-transparent outline-none" style={field}>
          <option value="">No list</option>{p.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
      <div className={row}><span className={label} style={{ color: k.muted }}>Repeats</span><button type="button" onClick={() => p.edit(task.id)} className="min-h-8 text-left" style={{ color: task.recurring ? k.ink : k.muted }}>{task.recurring ? repeatLabel(task.recurring) : "Never"}</button></div>
      <div className={row}><span className={label} style={{ color: k.muted }}>{whoLabel(p)}</span>
        <input key={`${task.id}-${task.student || ""}`} defaultValue={task.student || ""} placeholder="No one" aria-label={whoLabel(p)} onBlur={(e) => { const v = e.target.value.trim().slice(0, 100); if (v !== (task.student || "")) p.act.patch(task.id, { student: v || undefined }); }}
          className="min-h-9 min-w-0 flex-1 rounded-md bg-transparent outline-none placeholder:opacity-60" style={field} /></div>
      <div className={row}><span className={label} style={{ color: k.muted }}>Place</span>
        <input key={`${task.id}-${task.location || ""}`} defaultValue={task.location || ""} placeholder="Nowhere set" aria-label="Place" onBlur={(e) => { const v = e.target.value.trim().slice(0, 160); if (v !== (task.location || "")) p.act.patch(task.id, { location: v || undefined }); }}
          className="min-h-9 min-w-0 flex-1 rounded-md bg-transparent outline-none placeholder:opacity-60" style={field} />
        {task.location && <a href={`https://maps.apple.com/?q=${encodeURIComponent(task.location)}`} target="_blank" rel="noreferrer" aria-label={`Open ${task.location} in Maps`} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded" style={{ color: k.muted }}><MapPin className="h-4 w-4" /></a>}</div>
    </div>
    <p className="mb-1.5 mt-4 text-[12px] font-semibold" style={{ color: k.muted }}>Steps{steps.length ? ` · ${steps.filter((s) => s.done).length} of ${steps.length}` : ""}</p>
    <ul>{steps.map((s) => <li key={s.id} className="group flex min-h-10 items-center gap-2.5 text-[14px]">
      <label className="relative inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center"><input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={s.done} aria-label={`Step done: ${s.title}`} onChange={() => setSteps(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} />
        <span aria-hidden="true" className="inline-flex h-4 w-4 items-center justify-center rounded" style={s.done ? { background: k.accent, color: k.accentInk } : { border: `1.5px solid ${k.dark ? "#5b587a" : "#b9b8b3"}` }}>{s.done && <Check className="h-3 w-3" strokeWidth={3} />}</span></label>
      <span className="flex-1" style={s.done ? { color: k.muted, textDecoration: "line-through" } : undefined}>{s.title}</span>
      <button type="button" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))} aria-label={`Remove step ${s.title}`} className="inline-flex h-8 w-8 items-center justify-center rounded opacity-60 hover:opacity-100" style={{ color: k.muted }}><X className="h-4 w-4" /></button>
    </li>)}</ul>
    <form onSubmit={addStep} className="flex items-center gap-2"><Plus className="h-4 w-4" style={{ color: k.muted }} aria-hidden="true" /><input value={step} onChange={(e) => setStep(e.target.value)} placeholder="Add a step" aria-label="Add a step" className="min-h-10 flex-1 bg-transparent text-[14px] outline-none" style={{ color: k.ink }} /></form>
    <p className="mb-1.5 mt-4 text-[12px] font-semibold" style={{ color: k.muted }}>Notes</p>
    <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} rows={3} placeholder="Add a note…" aria-label="Notes" className="w-full resize-y rounded-lg px-3 py-2.5 text-[14px] outline-none" style={{ background: k.dark ? "#2a2a2a" : actions === "finder" ? "var(--tdc-f5f5f7,#f5f5f7)" : k.panel, color: k.ink }} />
    {actions !== "none" && <div className="mt-4 grid grid-cols-2 gap-2">
      <button type="button" onClick={() => { p.toggle(task); onDone?.(); }} className="min-h-11 rounded-lg text-[14px] font-semibold" style={{ background: actions === "lilac" ? "#5b4bc4" : k.accent, color: k.accentInk }}>{task.done ? "Mark not done" : "Mark done"}</button>
      <button type="button" onClick={() => { p.act.patch(task.id, { dueDate: addDays(p.today, 1) }); onDone?.(); }} className="min-h-11 rounded-lg text-[14px] font-semibold" style={{ background: k.raised, color: actions === "finder" ? k.accent : k.ink }}>Move to tomorrow</button>
    </div>}
    <div className="mt-3 flex items-center justify-between text-[13px]">
      <button type="button" onClick={() => p.edit(task.id)} className="min-h-10" style={{ color: k.muted }}>More: repeat, links…</button>
      <button type="button" onClick={() => { p.act.remove(task.id); onDone?.(); }} className="inline-flex min-h-10 items-center gap-1" style={{ color: k.late }}><Trash2 className="h-4 w-4" />Delete</button>
    </div>
  </div>;
}

// ─── Dragging, with a mouse or a finger ──────────────────────────────────────

type DragState = { id: string; label: string; x: number; y: number; w: number; over: string | null };
/**
 * Drag a to-do onto anything marked `data-drop="…"`. A mouse drags once it moves; a finger drags after a short hold
 * (so the page still scrolls). `onDrop(id, target)` gets the target's value. The click that ends a drag is eaten.
 */
export function useDrag(onDrop: (id: string, target: string) => void, holdMs = 280, onHold?: (id: string, x: number, y: number) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const st = useRef<{ id: string; label: string; sx: number; sy: number; w: number; touch: boolean; started: boolean; armed?: boolean; timer?: number } | null>(null);
  const ate = useRef(false);
  const dropRef = useRef(onDrop); dropRef.current = onDrop;
  const holdRef = useRef(onHold); holdRef.current = onHold;
  const targetAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null)?.dataset.drop ?? null;
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const s = st.current; if (!s) return;
      const dx = e.clientX - s.sx, dy = e.clientY - s.sy;
      if (!s.started) {
        if (!s.touch && Math.hypot(dx, dy) > 6) s.started = true;
        else if (s.touch && s.armed && Math.hypot(dx, dy) > 6) s.started = true;
        else if (s.touch && !s.armed && Math.hypot(dx, dy) > 10) { clearTimeout(s.timer); st.current = null; return; }
        else return;
      }
      setDrag({ id: s.id, label: s.label, x: e.clientX, y: e.clientY, w: s.w, over: targetAt(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const s = st.current; st.current = null; if (!s) return;
      clearTimeout(s.timer);
      if (s.started) { ate.current = true; setTimeout(() => { ate.current = false; }, 50); const t = targetAt(e.clientX, e.clientY); setDrag(null); if (t != null) dropRef.current(s.id, t); }
      else if (s.armed) { ate.current = true; setTimeout(() => { ate.current = false; }, 400); setDrag(null); holdRef.current?.(s.id, s.sx, s.sy); }
    };
    const noScroll = (e: TouchEvent) => { if (st.current?.started || st.current?.armed) e.preventDefault(); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    document.addEventListener("touchmove", noScroll, { passive: false });
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); document.removeEventListener("touchmove", noScroll); };
  }, []);
  const grab = useCallback((id: string, label: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest("input,select,textarea,label")) return;
      const w = (e.currentTarget as HTMLElement).getBoundingClientRect().width;
      const s = { id, label, sx: e.clientX, sy: e.clientY, w, touch: e.pointerType !== "mouse", started: false } as NonNullable<typeof st.current>;
      // A finger: hold, then move to drag; hold and let go for the menu (when there is one).
      if (s.touch) s.timer = window.setTimeout(() => { if (st.current === s) { navigator.vibrate?.(10); if (holdRef.current) s.armed = true; else { s.started = true; setDrag({ id, label, x: s.sx, y: s.sy, w, over: targetAt(s.sx, s.sy) }); } } }, holdMs);
      st.current = s;
    },
    onClickCapture: (e: React.MouseEvent) => { if (ate.current) { e.stopPropagation(); e.preventDefault(); } },
    onContextMenu: (e: React.MouseEvent) => { if (st.current?.touch) e.preventDefault(); else if (holdRef.current) { e.preventDefault(); holdRef.current(id, e.clientX, e.clientY); } },
    style: { touchAction: "pan-y" as const, WebkitUserSelect: "none" as const, userSelect: "none" as const },
    "data-dragging": drag?.id === id ? "" : undefined,
  }), [drag?.id, holdMs]);
  return { drag, grab };
}
/** What's being dragged, under the finger or pointer. */
export function DragGhost({ drag, k, style }: { drag: DragState | null; k: Tokens; style?: CSSProperties }) {
  if (!drag) return null;
  return createPortal(<div aria-hidden="true" className="pointer-events-none fixed z-[90] rounded-[14px] px-3 py-2.5 text-[14px] shadow-[0_22px_44px_rgba(0,0,0,.28)]"
    style={{ left: drag.x - Math.min(drag.w, 260) / 2, top: drag.y - 22, width: Math.min(drag.w, 260), background: k.card, color: k.ink, fontFamily: k.font, transform: "rotate(-3deg)", ...style }}>{drag.label}</div>, document.body);
}

// ─── Menus on a long press or a right click ──────────────────────────────────

export type MenuItem = { label: string; run: () => void; danger?: boolean; sep?: boolean; on?: boolean };
/** Opens a menu on a long press (a finger) or a right click (a mouse) at that spot. */
export function useHoldMenu(ms = 450) {
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const timer = useRef<number>();
  const at = useRef<{ x: number; y: number } | null>(null);
  const held = useRef(false);
  const bind = (id: string) => ({
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === "mouse") return; held.current = false; at.current = { x: e.clientX, y: e.clientY }; const x = e.clientX, y = e.clientY; timer.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(10); setMenu({ x, y, id }); }, ms); },
    onPointerMove: (e: React.PointerEvent) => { if (at.current && Math.hypot(e.clientX - at.current.x, e.clientY - at.current.y) > 10) clearTimeout(timer.current); },
    onPointerUp: () => clearTimeout(timer.current),
    onPointerCancel: () => clearTimeout(timer.current),
    onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, id }); },
    onClickCapture: (e: React.MouseEvent) => { if (held.current) { held.current = false; e.stopPropagation(); e.preventDefault(); } },
  });
  return { menu, setMenu, bind };
}
/** A small menu at a spot, kept on screen; the Finder look (blue on the item under the pointer) or quiet. */
export function PopMenu({ at, items, onClose, k, label, finder = false }: { at: { x: number; y: number } | null; items: MenuItem[]; onClose: () => void; k: Tokens; label: string; finder?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!at) return;
    const w = 250, h = Math.min(items.length * 36 + 16, window.innerHeight - 140);
    setPos({ left: Math.max(12, Math.min(at.x, window.innerWidth - w - 12)), top: Math.max(12, Math.min(at.y, window.innerHeight - h - 104)) });
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const t = setTimeout(() => document.addEventListener("pointerdown", away), 0);
    document.addEventListener("keydown", esc);
    return () => { clearTimeout(t); document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!at || !pos) return null;
  return createPortal(<div ref={ref} role="menu" aria-label={label} data-testid="design-menu" className="fixed z-[95] w-[250px] overflow-y-auto rounded-[12px] p-1.5 text-[14px] shadow-[0_18px_44px_rgba(0,0,0,.22)]"
    style={{ left: pos.left, top: pos.top, maxHeight: "calc(100dvh - 140px)", background: k.dark ? "#222222" : finder ? "rgba(246,246,248,.98)" : "var(--tdc-ffffff,#ffffff)", border: `1px solid ${k.dark ? "#333333" : finder ? "var(--tdc-d9d9de,#d9d9de)" : "var(--tdc-e9e9e7,#e9e9e7)"}`, color: k.ink, fontFamily: k.font }}>
    {items.map((it, i) => <div key={i}>{it.sep && <div className="my-1 h-px" style={{ background: k.dark ? "#333333" : "var(--tdc-e5e5ea,#e5e5ea)" }} />}
      <button type="button" role="menuitem" onClick={() => { it.run(); onClose(); }} className={`block w-full rounded-md px-2.5 py-[7px] text-left ${finder ? "hover:bg-[#0a84ff] hover:text-white" : k.dark ? "hover:bg-[#2c2c2c]" : "hover:bg-[#f1f1ef]"}`}
        style={{ color: it.danger ? (k.dark ? "#ff8a80" : "#d70015") : undefined, fontWeight: it.on ? 600 : undefined }}>{it.label}</button></div>)}
  </div>, document.body);
}

/** The usual menu for one to-do: Today, Tomorrow, a date, each list, High, Delete. */
export function taskMenu(p: DesignProps, t: Task, pickDate: () => void): MenuItem[] {
  return [
    { label: "Today", run: () => p.act.patch(t.id, { dueDate: p.today }) },
    { label: "Tomorrow", run: () => p.act.patch(t.id, { dueDate: addDays(p.today, 1) }) },
    { label: "Pick a date…", run: pickDate },
    ...p.lists.map((l, i) => ({ label: `Move to ${l.name}`, run: () => p.act.patch(t.id, { listId: l.id }), sep: i === 0, on: t.listId === l.id })),
    { label: t.priority === "high" ? "Not high" : "Flag as high", run: () => p.act.patch(t.id, { priority: t.priority === "high" ? undefined : "high" }), sep: true },
    { label: "Delete", run: () => p.act.remove(t.id), danger: true },
  ];
}

/** Keys while the design is on screen (not while typing). */
export function useKeys(map: Record<string, (e: KeyboardEvent) => void>, on = true) {
  const ref = useRef(map); ref.current = map;
  useEffect(() => {
    if (!on) return;
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) { if (e.key === "Escape") el.blur(); return; }
      const key = `${e.metaKey || e.ctrlKey ? "mod+" : ""}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;
      const run = ref.current[key];
      if (run && !(e.altKey)) { e.preventDefault(); run(e); }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [on]);
}

/** The time now, ticking. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

/** A date picker that opens straight away (for "Pick a date…"). */
export function useDatePick(onPick: (id: string, date: string) => void) {
  const [id, setId] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (id) { const el = input.current; if (el) { try { el.showPicker?.(); } catch { el.focus(); } } } }, [id]);
  const node = id ? <input ref={input} type="date" aria-label="Pick a date" className="fixed bottom-24 left-1/2 z-[96] -translate-x-1/2 rounded-lg border bg-white p-2 text-[15px] shadow-xl" onChange={(e) => { if (e.target.value) onPick(id, e.target.value); setId(null); }} onBlur={() => setId(null)} /> : null;
  return { pick: setId, node };
}
