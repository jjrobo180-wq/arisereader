// Tagging people on a to-do (shared/taskTags.ts), in every hub: the "Tag people" part of the to-do sheet
// (HubTaskEdit.tsx), and "Tagged you" on the Tasks screen (HubTasks.tsx), the to-dos other people tagged you on.
import { useState } from "react";
import { AtSign, Check, ChevronDown, Plus, UserMinus, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { leaveTagged, tickTagged, useTagPeople, useTaggedTasks } from "@/lib/taskTags";
import { taggedForView, taggedLine, type TagPerson } from "@shared/taskTags";
import { friendlyDate } from "@shared/hubDates";
import { clock12 } from "@shared/teacherHub";
import { SheetGroup } from "@/components/NativeSheet";
import { DesignTail } from "./TaskDesigns";
import type { TaskDesign } from "@shared/taskDesigns";

const chip = (on: boolean) => `inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full px-3 text-[15px] font-medium ${on ? "bg-[#6e5ae0] text-white" : "bg-[#f2f2f7] text-slate-800 dark:bg-white/10 dark:text-white"}`;

/** The to-do sheet's "Tag people": who is on it, and the people who can be added. */
export function TagPicker({ value, onChange }: { value: TagPerson[]; onChange: (next: TagPerson[]) => void }) {
  const { token } = useAuth();
  const { people, failed } = useTagPeople(token);
  const [adding, setAdding] = useState(false);
  const [find, setFind] = useState("");
  const on = new Set(value.map((p) => p.id));
  const left = (people ?? []).filter((p) => !on.has(p.id) && (!find.trim() || p.name.toLowerCase().includes(find.trim().toLowerCase())));
  const note = failed ? "Couldn't load the people you can tag. Check your connection and open the to-do again."
    : people && !people.length ? "You can tag people you share a Messenger chat or team with, and your family. Start a chat with someone to tag them."
    : "They'll see this to-do on their own Tasks, and can check it off. They won't see anything else of yours.";
  return (
    <SheetGroup caption="Tag people" note={note}>
      <div className="space-y-2 p-3" data-testid="task-tags">
        {value.length > 0 && <div className="flex flex-wrap gap-1.5" aria-label="Tagged">
          {value.map((p) => <button key={p.id} type="button" className={chip(true)} onClick={() => onChange(value.filter((x) => x.id !== p.id))} aria-label={`Untag ${p.name}`} data-testid="task-tag-chip">
            <AtSign className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{p.name}</span><X className="h-3.5 w-3.5 shrink-0 opacity-80" />
          </button>)}
        </div>}
        {!adding ? <button type="button" onClick={() => setAdding(true)} disabled={!people?.length} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-1 text-[15px] font-medium text-[#6e5ae0] disabled:text-slate-400 dark:text-[#b4a8ff] dark:disabled:text-white/40" data-testid="task-tag-add">
          <Plus className="h-4 w-4" />{people === null && !failed ? "Loading people…" : value.length ? "Tag someone else" : "Tag someone"}
        </button> : <div className="space-y-2">
          {(people?.length ?? 0) > 6 && <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find someone" aria-label="Find someone to tag"
            className="min-h-10 w-full rounded-[10px] bg-[#f2f2f7] px-3 text-[16px] outline-none dark:bg-white/10 dark:text-white" />}
          <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto" role="group" aria-label="People you can tag">
            {left.map((p) => <button key={p.id} type="button" className={chip(false)} onClick={() => { onChange([...value, p]); setFind(""); }} data-testid="task-tag-person">
              <Plus className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{p.name}</span>
            </button>)}
            {!left.length && <p className="px-1 text-[14px] text-slate-500 dark:text-white/50">{find ? "Nobody by that name." : "Everyone you can tag is on it."}</p>}
          </div>
          <button type="button" onClick={() => { setAdding(false); setFind(""); }} className="min-h-9 px-1 text-[14px] font-medium text-slate-500 dark:text-white/60">Done tagging</button>
        </div>}
      </div>
    </SheetGroup>
  );
}

/** "Tagged you": the to-dos other people tagged you on, for the view that's open. */
export function TaggedYou({ design, view, today, search, toast }: { design: TaskDesign; view: string; today: string; search: string; toast: (text: string) => void }) {
  const { token } = useAuth();
  const { tagged } = useTaggedTasks(token);
  const [open, setOpen] = useState<string | null>(null);
  const q = search.trim().toLowerCase();
  const list = taggedForView(tagged, view, today).filter((t) => !q || `${t.title} ${t.notes} ${t.ownerName}`.toLowerCase().includes(q));
  if (!list.length) return null;
  const tick = (id: string, done: boolean, title: string) => tickTagged(id, done).then(() => { if (done) toast(`Checked off "${title}". Everyone on it can see that.`); }).catch((e: Error) => toast(e.message));
  const leave = (id: string, title: string) => leaveTagged(id).then(() => toast(`You're off "${title}".`)).catch((e: Error) => toast(e.message));
  return (
    <DesignTail design={design}><section aria-label="Tagged you" data-testid="tagged-you" className="space-y-2">
      <h3 className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500"><AtSign className="h-3.5 w-3.5" />Tagged you · {list.length}</h3>
      <ul className="space-y-2">
        {list.map((t) => {
          const late = !t.done && !!t.dueDate && t.dueDate < today;
          const expanded = open === t.id;
          return (
            <li key={t.id} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4" data-testid="tagged-row">
              <div className="flex items-start gap-3">
                <label className={`relative mt-0.5 flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 transition ${t.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-transparent hover:border-violet-500"}`}>
                  <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" aria-label={`Done: ${t.title}`} checked={t.done} onChange={() => void tick(t.id, !t.done, t.title)} data-testid="tagged-check" />
                  <Check className="h-[15px] w-[15px]" />
                </label>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(expanded ? null : t.id)} aria-expanded={expanded} aria-label={`${expanded ? "Hide" : "Show"} details: ${t.title}`}>
                  <span className={`block text-sm font-bold [overflow-wrap:anywhere] sm:text-base ${t.done ? "text-slate-400 line-through" : "text-slate-800"}`}>{t.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-600" data-testid="tagged-from">{taggedLine(t)}</span>
                    {t.important && !t.done && <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-600">Important</span>}
                    {t.dueDate && !t.done && <span className={`rounded-lg bg-slate-100 px-2 py-0.5 ${late ? "text-red-600" : "text-slate-600"}`}>{late ? "Overdue · " : "Due "}{friendlyDate(t.dueDate, today)}{t.dueTime ? ` · ${clock12(t.dueTime)}` : ""}</span>}
                    {t.done && t.doneBy && <span>Checked off by {t.doneBy}</span>}
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
                  </span>
                </button>
              </div>
              {expanded && <div className="mt-2 space-y-2 pl-9">
                {t.notes ? <p className="whitespace-pre-wrap text-xs text-slate-600 [overflow-wrap:anywhere]">{t.notes}</p> : <p className="text-xs text-slate-500">No notes.</p>}
                <p className="text-xs text-slate-500">Only {t.ownerName} can change or delete it.</p>
                <button type="button" onClick={() => void leave(t.id, t.title)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-slate-600 hover:text-red-600" data-testid="tagged-leave"><UserMinus className="h-4 w-4" />Take me off it</button>
              </div>}
            </li>
          );
        })}
      </ul>
    </section></DesignTail>
  );
}
