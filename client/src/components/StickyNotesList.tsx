// The sticky notes (components/PageStickies.tsx) inside the Notes plugin, in every hub (the owner, Jan 1, 2027: "there
// needs to be a remove note option for the movable one not delete the whole note, since the user may want to see it in
// the notes plugin"). Each one shows where it is (a page, a plugin, every page, or off the screen); you can read and
// change it here, put it back on the screen, take it off, or delete it.
import { useState } from "react";
import { Eye, EyeOff, StickyNote, Trash2 } from "lucide-react";
import { useAppData } from "@/lib/cloudDocs";
import { changeSticky, cleanPageStickies, offScreen, placeWords, removeSticky, type PageStickies } from "@shared/pageStickies";

export default function StickyNotesList() {
  const { data, setData } = useAppData<PageStickies>("page-stickies", cleanPageStickies);
  const [sure, setSure] = useState<string | null>(null);
  const notes = [...data.notes].sort((a, b) => b.at - a.at);
  if (!notes.length) return null;
  return <section aria-label="Sticky notes" data-testid="notes-stickies">
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-black text-slate-900"><StickyNote size={17} aria-hidden="true" />Sticky notes</h2>
      <span className="text-xs text-slate-500">{notes.filter((n) => !n.off).length} on screen · {notes.filter((n) => n.off).length} put away</span>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {notes.map((n) => <article key={n.id} className="flex flex-col rounded-2xl border border-black/5 p-3 shadow-[0_3px_16px_#17152b0a]" style={{ background: n.color }} data-testid="notes-sticky">
        <p className="mb-1 text-[12px] font-semibold text-black/45">{placeWords(n)}</p>
        <textarea defaultValue={n.text} key={`${n.id}-${n.at}`} rows={3} maxLength={4000} aria-label="Sticky note text"
          onBlur={(e) => { const v = e.target.value; if (v !== n.text) setData((d) => changeSticky(d, n.id, { text: v }, Date.now())); }}
          placeholder="Empty note" className="min-h-[72px] w-full resize-none bg-transparent text-[15px] leading-snug text-black/85 outline-none placeholder:text-black/35" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setData((d) => offScreen(d, n.id, !n.off, Date.now()))} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-black/[.07] px-3 text-[13px] font-semibold text-black/75 hover:bg-black/[.12]" data-testid={n.off ? "notes-sticky-show" : "notes-sticky-hide"}>
            {n.off ? <><Eye size={15} aria-hidden="true" />Put on screen</> : <><EyeOff size={15} aria-hidden="true" />Take off screen</>}</button>
          <button type="button" onClick={() => (sure === n.id || !n.text.trim() ? setData((d) => removeSticky(d, n.id)) : setSure(n.id))} onBlur={() => setSure(null)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${sure === n.id ? "bg-red-600 text-white" : "bg-black/[.07] text-red-700 hover:bg-black/[.12]"}`} data-testid="notes-sticky-delete">
            <Trash2 size={15} aria-hidden="true" />{sure === n.id ? "Delete for good" : "Delete"}</button>
        </div>
      </article>)}
    </div>
  </section>;
}
