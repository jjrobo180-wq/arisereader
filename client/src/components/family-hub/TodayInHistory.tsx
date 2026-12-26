// Today in history (a premium plugin, Dec 15, 2026): what happened on this day, who was born and who died, and the
// day's observances, from Wikipedia. The same three ways to read as News: Live (a timeline by era), Swipe (one card at a
// time, with "Guess the year") and Digest (a few of each), plus Saved. Any day of the year, or a surprise one.
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, History, RefreshCw, Shuffle } from "lucide-react";
import type { HistoryEvent } from "@shared/lifePlugins";
import { ERAS, eraOf, grouped, readId, yearsAgo, type Era } from "@shared/dailyReads";
import { useLifeFeed } from "./useLifeFeed";
import { Empty, Panel, Toggle, inputClass, plain, soft, type SectionProps } from "./ui";
import {
  Badge, Chips, DigestGroup, DigestRow, Loading, ReadsHead, SavedList, SwipeDeck, Timeline, TimelineRow, shareRead, useOpened, useReadView, useSaved,
  type ReadItem, type SwipeCard,
} from "./reads/ReadsKit";

type Feed = { selected: HistoryEvent[]; events: HistoryEvent[]; births: HistoryEvent[]; deaths?: HistoryEvent[]; holidays: HistoryEvent[]; month: number; day: number };
type Kind = "selected" | "events" | "births" | "deaths" | "holidays";
const KINDS: { id: Kind; label: string; color: string }[] = [
  { id: "selected", label: "Highlights", color: "#7c3aed" }, { id: "events", label: "Events", color: "#2563eb" }, { id: "births", label: "Born today", color: "#db2777" },
  { id: "deaths", label: "Died today", color: "#475569" }, { id: "holidays", label: "Observances", color: "#0d9488" },
];
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return local(d); };

export default function TodayInHistory({ family, setFamily, today, say }: SectionProps) {
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<Kind>("selected");
  const [era, setEra] = useState<Era | "all">("all");
  const [round, setRound] = useState(0);
  const [view, setView] = useReadView("history", family, setFamily);
  const saved = useSaved(family, setFamily, say);
  const { opened, mark } = useOpened("history");
  const [, m, d] = date.split("-").map(Number);
  const feed = useLifeFeed<Feed>(`/api/lifehub/history?month=${m}&day=${d}`, round);
  const dayLabel = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const guess = family.reads?.guess ?? false;
  const thisYear = new Date().getFullYear();

  const all = (k: Kind) => [...(feed.data?.[k] ?? [])].sort((a, b) => b.year - a.year);
  const list = useMemo(() => all(kind).filter((e) => era === "all" || (e.year > 0 && eraOf(e.year) === era)), [feed.data, kind, era]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = KINDS.find((k) => k.id === kind)!.color;
  const idOf = (e: HistoryEvent) => readId("history", `${m}-${d}:${e.year}:${e.text.slice(0, 80)}`);
  const asItem = (e: HistoryEvent, k: Kind = kind): ReadItem => ({ id: idOf(e), kind: "history", title: e.year > 0 ? `${e.year}: ${e.text}` : e.text, detail: `${dayLabel} · ${KINDS.find((x) => x.id === k)!.label}`, url: e.url, source: "Wikipedia" });
  const randomDay = () => { const start = new Date(`${today.slice(0, 4)}-01-01T12:00:00`); start.setDate(start.getDate() + Math.floor(Math.random() * 365)); setDate(local(start)); say(`Off to ${start.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`); };
  const counts = KINDS.map((k) => ({ id: k.id, label: k.label, count: feed.data?.[k.id]?.length ?? undefined }));
  const eraCounts = ERAS.map((e) => ({ id: e as Era | "all", label: e, count: all(kind).filter((x) => x.year > 0 && eraOf(x.year) === e).length })).filter((e) => e.count);

  const head = <ReadsHead kind="history" eyebrow="Today in history" tint="#7c3aed" view={view} setView={setView} savedCount={saved.saved.filter((s) => s.kind === "history").length}
    title={date === today ? `On this day, ${dayLabel}` : `On ${dayLabel}`}
    blurb="What happened on this day over the years, who was born, who we lost, and what's celebrated. From Wikipedia."
    action={<>
      <div className="flex items-center gap-1 rounded-xl bg-white p-1 ring-1 ring-slate-200">
        <button type="button" onClick={() => setDate(shift(date, -1))} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Day before"><ChevronLeft size={16} /></button>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || today)} className={inputClass + " !min-h-9 !w-auto border-0 px-1"} aria-label="Pick a day" />
        <button type="button" onClick={() => setDate(shift(date, 1))} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Day after"><ChevronRight size={16} /></button>
      </div>
      {date !== today && <button type="button" onClick={() => setDate(today)} className={plain}><CalendarDays size={15} />Today</button>}
      <button type="button" onClick={randomDay} className={plain}><Shuffle size={15} />Surprise me</button>
    </>} />;

  const body = (() => {
    if (view === "saved") return <SavedList kind="history" family={family} setFamily={setFamily} say={say} />;
    if (feed.busy && !feed.data) return <Loading text="Looking back in time…" />;
    if (feed.error) return <Panel><Empty icon={<History />} title="History can't be reached right now" action={<button type="button" onClick={() => setRound((r) => r + 1)} className={soft}><RefreshCw size={15} />Try again</button>}>{feed.error}</Empty></Panel>;
    if (view === "digest") return <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" data-testid="history-digest">{KINDS.map((k) => {
      const items = all(k.id);
      if (!items.length) return null;
      const pick = k.id === "selected" ? items.slice(0, 4) : items.filter((e) => e.year > 0).slice(0, 3);
      return <DigestGroup key={k.id} title={k.label} color={k.color} count={items.length}
        more={<button type="button" onClick={() => { setKind(k.id); setEra("all"); setView("live"); }} className="mt-2 min-h-9 text-xs font-bold text-violet-700 hover:underline">See all {items.length} →</button>}>
        {pick.map((e) => <DigestRow key={idOf(e)} badge={<span className="flex h-8 min-w-[3rem] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-black text-white" style={{ background: k.color }}>{e.year > 0 ? e.year : "Today"}</span>}
          title={e.text} meta={e.year > 0 ? yearsAgo(e.year, thisYear) : undefined} href={e.url || undefined} onOpen={() => mark(idOf(e))} saved={saved.isSaved(idOf(e))} onSave={() => saved.toggle(asItem(e, k.id))} />)}
      </DigestGroup>;
    })}</div>;
    if (!list.length) return <Panel><Empty icon={<History />} title="Nothing listed here.">Try another kind, another era or another day.</Empty></Panel>;
    if (view === "swipe") {
      const cards: SwipeCard[] = list.map((e) => ({
        id: idOf(e), color, tag: KINDS.find((k) => k.id === kind)!.label, image: e.image || undefined, href: e.url || undefined,
        kicker: e.year > 0 && !guess ? `${e.year} · ${yearsAgo(e.year, thisYear)}` : dayLabel,
        hidden: guess && e.year > 0 ? `${e.year}` : undefined, title: e.text, sub: e.title || undefined, item: asItem(e),
      }));
      return <SwipeDeck cards={cards} isSaved={saved.isSaved} onSave={(item) => saved.toggle(item)} onOpen={(c) => mark(c.id)} emptyText="Nothing for this day." say={say}
        footer={<label className="mx-auto mt-4 flex max-w-xs items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-700 ring-1 ring-slate-200">Guess the year first
          <Toggle on={guess} label="Guess the year" onChange={(on) => setFamily((f) => ({ ...f, reads: { ...f.reads, guess: on } }))} /></label>} />;
    }
    return <div className="rounded-[1.5rem] bg-white px-4 pb-2 pt-4 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0] sm:px-6">
      <Timeline groups={grouped(list, (e) => e.year > 0 ? eraOf(e.year) : "Every year").map((g) => ({ group: g.group, items: g.items.map((e) => {
        const id = idOf(e);
        return <TimelineRow key={id} tag={e.year > 0 ? String(e.year) : "Today"} tagColor={color} meta={e.year > 0 ? yearsAgo(e.year, thisYear) : undefined}
          title={e.text} detail={e.title && e.title !== e.text ? e.title : undefined} image={e.image || undefined} href={e.url || undefined} faded={opened.has(id)}
          saved={saved.isSaved(id)} onSave={() => saved.toggle(asItem(e))} onShare={() => shareRead(e.year > 0 ? `On ${dayLabel}, ${e.year}: ${e.text}` : e.text, e.url, say)} onOpen={() => mark(id)} />;
      }) }))} />
      <p className="pb-2 text-[11px] text-slate-400">From Wikipedia's “On this day”.</p>
    </div>;
  })();

  return <div className="space-y-5">
    {head}
    {view !== "saved" && view !== "digest" && <div className="space-y-2">
      <Chips label="What to show" value={kind} onChange={(k) => { setKind(k); setEra("all"); }} items={counts} />
      {eraCounts.length > 1 && <Chips label="Era" value={era} onChange={setEra} items={[{ id: "all", label: "All eras", count: all(kind).length }, ...eraCounts]} />}
    </div>}
    {body}
    {view !== "saved" && <TodayCard family={family} />}
  </div>;
}

/** A small card for the bottom: how many of your saved days there are. Keeps the page from ending abruptly. */
function TodayCard({ family }: { family: SectionProps["family"] }) {
  const n = (family.reads?.saved ?? []).filter((s) => s.kind === "history").length;
  if (!n) return null;
  return <div className="flex items-center gap-3 rounded-2xl bg-violet-50 px-4 py-3 text-sm text-violet-900"><Badge name="History" />You've saved {n} moment{n === 1 ? "" : "s"} from history. They're under Saved.</div>;
}
