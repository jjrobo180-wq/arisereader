// FamilyHub's bulletin board, at the very top of Home (Dec 2, 2026, like Para Team's): notes for the whole family,
// each in a colour, some marked important, up for today, this week or until someone takes them down. Tap one to read
// it in full. Saved with the family (shared/familyHub.ts, `bulletins`), so everyone in the family sees the same board.
import { useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Pin, Plus } from "lucide-react";
import { BULLETIN_COLORS, LIMITS, addDays, bulletinsUp, type Bulletin, type BulletinColor, type Family } from "@shared/familyHub";
import { Modal, primary, shortDate } from "./ui";

const TONE: Record<BulletinColor, { paper: string; edge: string; label: string }> = {
  yellow: { paper: "#fff8d6", edge: "#f5c518", label: "Yellow" },
  blue: { paper: "#e3f0ff", edge: "#3b82f6", label: "Blue" },
  green: { paper: "#e2f7e9", edge: "#22a05a", label: "Green" },
  pink: { paper: "#fde7f1", edge: "#e8508f", label: "Pink" },
  purple: { paper: "#efe9ff", edge: "#7c5cf0", label: "Purple" },
};
const KEEP = [{ id: "today", label: "Today" }, { id: "week", label: "This week" }, { id: "always", label: "Until it's taken down" }] as const;
type Keep = (typeof KEEP)[number]["id"];
const untilFor = (keep: Keep, today: string) => (keep === "today" ? today : keep === "week" ? addDays(today, 6) : "");
const keepOf = (b: Pick<Bulletin, "until">, today: string): Keep => (!b.until ? "always" : b.until <= today ? "today" : "week");
const whenText = (b: Bulletin, today: string) => (!b.until ? "Until it's taken down" : b.until === today ? "Today only" : `Up until ${shortDate(b.until, { weekday: "short", month: "short", day: "numeric" })}`);
const second = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50";

export default function FamilyBulletins({ family, setFamily, today, makeId, say, name }: {
  family: Family; setFamily: (fn: (f: Family) => Family) => void; today: string; makeId: () => string; say: (m: string) => void; name: string;
}) {
  const up = bulletinsUp(family, today);
  const [reading, setReading] = useState<string | null>(null);
  const [editing, setEditing] = useState<Bulletin | "new" | null>(null);
  const open = reading ? up.find((b) => b.id === reading) : undefined;
  const at = open ? up.indexOf(open) : -1;
  const remove = (b: Bulletin) => {
    if (!window.confirm(`Take down "${b.title || "this note"}"?`)) return;
    setFamily((f) => ({ ...f, bulletins: (f.bulletins ?? []).filter((x) => x.id !== b.id) }));
    setReading(null); say("Taken down.");
  };

  return <section aria-labelledby="family-bulletins-title" data-testid="family-bulletins">
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 id="family-bulletins-title" className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white"><Pin size={18} className="text-violet-600" />Bulletin board</h2>
      <button type="button" onClick={() => setEditing("new")} className={`${primary} min-h-10 px-4`} data-testid="family-bulletin-new"><Plus size={16} />Post</button>
    </div>
    {!up.length ? <button type="button" onClick={() => setEditing("new")} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 p-4 text-left text-sm text-slate-500 hover:border-violet-300 dark:border-white/15 dark:text-slate-400">
      <Pin size={18} className="shrink-0 text-violet-500" />Nothing on the board. Post a note the whole family will see here.
    </button>
    : <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
      {up.slice(0, 9).map((b) => {
        const t = TONE[b.color];
        return <button key={b.id} type="button" onClick={() => setReading(b.id)} aria-label={`Read: ${b.title || "note"}`}
          className={`flex w-[78%] shrink-0 snap-start flex-col gap-1.5 rounded-xl border-t-[6px] p-4 text-left shadow-sm transition hover:shadow-md sm:w-auto ${b.important ? "ring-2 ring-rose-500" : ""}`}
          style={{ background: t.paper, borderTopColor: t.edge }} data-testid={`family-bulletin-${b.id}`}>
          <span className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
            {b.important && <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-white"><AlertTriangle size={11} />Important</span>}
            {whenText(b, today)}
          </span>
          {b.title && <span className="text-base font-extrabold leading-snug text-slate-950">{b.title}</span>}
          {b.body && <span className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-slate-800">{b.body}</span>}
          <span className="mt-auto pt-1 text-[11px] font-semibold text-slate-500">{b.by ? `${b.by} · ` : ""}Tap to read</span>
        </button>;
      })}
    </div>}

    {open && !editing && <Modal eyebrow="Bulletin board" title={open.title || "Note"} onClose={() => setReading(null)}>
      <article className={`grid gap-3 rounded-xl border-t-[6px] p-4 ${open.important ? "ring-2 ring-rose-500" : ""}`} style={{ background: TONE[open.color].paper, borderTopColor: TONE[open.color].edge }}>
        <p className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
          {open.important && <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-white"><AlertTriangle size={12} />Important</span>}
          {whenText(open, today)}{up.length > 1 && <span className="ml-auto">{at + 1} of {up.length}</span>}
        </p>
        {open.body && <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-slate-900">{open.body}</p>}
        {open.by && <p className="text-xs font-semibold text-slate-500">Posted by {open.by}</p>}
      </article>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {at > 0 && <button type="button" className={second} onClick={() => setReading(up[at - 1].id)}><ChevronLeft size={16} />Previous</button>}
        {at < up.length - 1 && <button type="button" className={second} onClick={() => setReading(up[at + 1].id)}>Next<ChevronRight size={16} /></button>}
        <span className="ml-auto flex gap-2">
          <button type="button" className={second} onClick={() => setEditing(open)}>Edit</button>
          <button type="button" className={`${second} text-rose-700`} onClick={() => remove(open)}>Take down</button>
        </span>
      </div>
    </Modal>}

    {editing && <BulletinForm initial={editing === "new" ? null : editing} today={today} onClose={() => setEditing(null)} onSave={(draft) => {
      if (editing === "new" && (family.bulletins ?? []).length >= LIMITS.bulletins) { say(`The board holds ${LIMITS.bulletins} notes. Take one down first.`); return; }
      setFamily((f) => ({ ...f, bulletins: editing === "new"
        ? [{ ...draft, id: makeId(), by: name, createdAt: new Date().toISOString() }, ...(f.bulletins ?? [])]
        : (f.bulletins ?? []).map((x) => (x.id === editing.id ? { ...x, ...draft } : x)) }));
      setEditing(null);
      say(editing === "new" ? "Posted to the board." : "Saved.");
    }} />}
  </section>;
}

function BulletinForm({ initial, today, onClose, onSave }: {
  initial: Bulletin | null; today: string; onClose: () => void;
  onSave: (d: Pick<Bulletin, "title" | "body" | "color" | "important" | "until">) => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [color, setColor] = useState<BulletinColor>(initial?.color ?? "yellow");
  const [important, setImportant] = useState(initial?.important ?? false);
  const [keep, setKeep] = useState<Keep>(initial ? keepOf(initial, today) : "week");
  const [error, setError] = useState("");
  const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[15px] text-slate-900 outline-none focus:border-violet-400";
  const pill = (on: boolean) => `inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm font-bold ${on ? "border-violet-700 bg-violet-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"}`;
  const save = () => {
    if (!title.trim() && !body.trim()) return setError("Write a headline or a message.");
    // Editing keeps a "This week" note's own end date rather than moving it.
    const until = initial && keepOf(initial, today) === keep ? initial.until : untilFor(keep, today);
    onSave({ title: title.trim(), body: body.trim(), color, important, until });
  };
  return <Modal eyebrow="Bulletin board" title={initial ? "Edit note" : "Post a note"} onClose={onClose}>
    <div className="space-y-4">
      <label className="block"><span className="mb-1 block text-sm font-bold text-slate-700">Headline</span>
        <input className={field} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Soccer moved to 5pm" autoFocus /></label>
      <label className="block"><span className="mb-1 block text-sm font-bold text-slate-700">Message</span>
        <textarea className={`${field} min-h-28`} value={body} maxLength={3000} onChange={(e) => setBody(e.target.value)} placeholder="Anything the family should know" /></label>
      <fieldset><legend className="mb-1.5 text-sm font-bold text-slate-700">Colour</legend>
        <div className="flex flex-wrap gap-2">{BULLETIN_COLORS.map((c) => <button key={c} type="button" onClick={() => setColor(c)} aria-pressed={color === c} aria-label={TONE[c].label}
          className={`h-10 w-10 rounded-full border-4 ${color === c ? "border-slate-900" : "border-white"} shadow-sm ring-1 ring-slate-200`} style={{ background: TONE[c].edge }} />)}</div></fieldset>
      <fieldset><legend className="mb-1.5 text-sm font-bold text-slate-700">Keep it up</legend>
        <div className="flex flex-wrap gap-2">{KEEP.map((k) => <button key={k.id} type="button" onClick={() => setKeep(k.id)} aria-pressed={keep === k.id} className={pill(keep === k.id)}>{k.label}</button>)}</div></fieldset>
      <label className="flex min-h-11 items-center gap-3 text-sm font-bold text-slate-700"><input type="checkbox" className="h-5 w-5" checked={important} onChange={(e) => setImportant(e.target.checked)} />Mark as important</label>
      {error && <p role="alert" className="text-sm font-bold text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" onClick={save} className={`${primary} min-h-11 px-5`}>{initial ? "Save" : "Post"}</button><button type="button" onClick={onClose} className={second}>Cancel</button></div>
    </div>
  </Modal>;
}
