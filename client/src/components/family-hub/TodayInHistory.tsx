// Today in history (a premium plugin, Dec 15, 2026): what happened on this day, who was born and who died, and the
// day's observances, from Wikipedia. On the shared iOS kit (the owner's picks, Jan 1, 2027: "C & A with real pics"):
// Swipe is layout C, one story at a time as a full-screen Wikipedia picture, swipe up for the next; Live is layout A,
// everything by era with its picture. Digest and Saved as before. Any day of the year, or a surprise one.
import { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, CalendarDays, ChevronLeft, ChevronRight, ExternalLink, History, Maximize2, Minimize2, RefreshCw, Share, Shuffle } from "lucide-react";
import type { HistoryEvent } from "@shared/lifePlugins";
import { ERAS, eraOf, grouped, readId, yearsAgo, type Era } from "@shared/dailyReads";
import { bigPicture, swipeOrder } from "@shared/historyLook";
import { SwipeFeed, type SwipeFeedHandle } from "@/components/swipe/SwipeFeed";
import { useLifeFeed } from "./useLifeFeed";
import { IosChips, IosCircle, IosEmpty, IosHeader, IosLarge, IosPage, IosSwitch, IosTabs } from "@/components/ios/IosKit";
import { type SectionProps } from "./ui";
import { DigestGroup, DigestRow, Loading, SavedList, shareRead, useOpened, useReadView, useSaved, type ReadItem } from "./reads/ReadsKit";

type Feed = { selected: HistoryEvent[]; events: HistoryEvent[]; births: HistoryEvent[]; deaths?: HistoryEvent[]; holidays: HistoryEvent[]; month: number; day: number };
type Kind = "selected" | "events" | "births" | "deaths" | "holidays";
const KINDS: { id: Kind; label: string; color: string }[] = [
  { id: "selected", label: "Highlights", color: "#7c3aed" }, { id: "events", label: "Events", color: "#2563eb" }, { id: "births", label: "Born", color: "#db2777" },
  { id: "deaths", label: "Died", color: "#475569" }, { id: "holidays", label: "Observances", color: "#0d9488" },
];
const ACCENT = { day: "#A15C07", night: "#FF9F0A", onNight: "#000000" };
/** The bigger Wikipedia picture, then its own size, then nothing (the stand-in underneath shows). */
const fallBack = (url: string) => (ev: React.SyntheticEvent<HTMLImageElement>) => { const img = ev.currentTarget; if (img.src !== url) img.src = url; else img.style.display = "none"; };
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shift = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return local(d); };

export default function TodayInHistory({ family, setFamily, today, say }: SectionProps) {
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<Kind>("selected");
  const [era, setEra] = useState<Era | "all">("all");
  const [round, setRound] = useState(0);
  const [menu, setMenu] = useState(false);
  // Swipe (layout C) is the main page.
  const [view, setView] = useReadView("history", family, setFamily, "swipe");
  const saved = useSaved(family, setFamily, say);
  const { opened, mark } = useOpened("history");
  const [, m, d] = date.split("-").map(Number);
  const feed = useLifeFeed<Feed>(`/api/lifehub/history?month=${m}&day=${d}`, round);
  const dayLabel = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const guess = family.reads?.guess ?? false;
  const thisYear = new Date().getFullYear();

  const all = (k: Kind) => [...(feed.data?.[k] ?? [])].sort((a, b) => b.year - a.year);
  const list = useMemo(() => all(kind).filter((e) => era === "all" || (e.year > 0 && eraOf(e.year) === era)), [feed.data, kind, era]); // eslint-disable-line react-hooks/exhaustive-deps
  const idOf = (e: HistoryEvent) => readId("history", `${m}-${d}:${e.year}:${e.text.slice(0, 80)}`);
  const asItem = (e: HistoryEvent, k: Kind = kind): ReadItem => ({ id: idOf(e), kind: "history", title: e.year > 0 ? `${e.year}: ${e.text}` : e.text, detail: `${dayLabel} · ${KINDS.find((x) => x.id === k)!.label}`, url: e.url, source: "Wikipedia" });
  const randomDay = () => { const start = new Date(`${today.slice(0, 4)}-01-01T12:00:00`); start.setDate(start.getDate() + Math.floor(Math.random() * 365)); setDate(local(start)); setMenu(false); say(`Off to ${start.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`); };
  const eraCounts = ERAS.map((e) => ({ id: e as Era | "all", label: e, count: all(kind).filter((x) => x.year > 0 && eraOf(x.year) === e).length })).filter((e) => e.count);
  const share = (e: HistoryEvent) => shareRead(e.year > 0 ? `On ${dayLabel}, ${e.year}: ${e.text}` : e.text, e.url, say);
  const savedCount = saved.saved.filter((s) => s.kind === "history").length;

  const tabs = <IosTabs value={view === "live" || view === "swipe" || view === "digest" || view === "saved" ? view : "swipe"} onChange={setView} label="How to read"
    tabs={[{ id: "live", label: "Live", testId: "history-tab-live" }, { id: "swipe", label: "Swipe", testId: "history-tab-swipe" }, { id: "digest", label: "Digest", testId: "history-tab-digest" }, { id: "saved", label: savedCount ? `Saved ${savedCount}` : "Saved", testId: "history-tab-saved" }]} />;
  // The day: arrows, a day to pick, back to today, a surprise day, and Guess the year.
  const dayMenu = menu && <div className="hist-menu" role="dialog" aria-label="Pick a day" onClick={() => setMenu(false)}>
    <div className="hist-menu-card" onClick={(e) => e.stopPropagation()}>
      <div className="hist-menu-row">
        <IosCircle label="Day before" onClick={() => setDate(shift(date, -1))}><ChevronLeft size={20} /></IosCircle>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value || today)} aria-label="Pick a day" className="hist-date" />
        <IosCircle label="Day after" onClick={() => setDate(shift(date, 1))}><ChevronRight size={20} /></IosCircle>
      </div>
      <div className="hist-menu-btns">
        {date !== today && <button type="button" className="ios-pill" onClick={() => { setDate(today); setMenu(false); }}><CalendarDays size={15} />Today</button>}
        <button type="button" className="ios-pill is-tint" onClick={randomDay} data-testid="history-surprise"><Shuffle size={15} />Surprise me</button>
      </div>
      <label className="hist-guess">Guess the year first<IosSwitch on={guess} label="Guess the year" onChange={(on) => setFamily((f) => ({ ...f, reads: { ...f.reads, guess: on } }))} /></label>
      <button type="button" className="ios-pill" style={{ alignSelf: "center" }} onClick={() => setMenu(false)}>Done</button>
    </div>
  </div>;

  const trouble = feed.error ? <IosEmpty title="History can't be reached right now" action={<button type="button" className="ios-pill is-tint" onClick={() => setRound((r) => r + 1)}><RefreshCw size={15} />Try again</button>}>{feed.error}</IosEmpty> : null;
  const kindChips = <IosChips value={kind} onChange={(k) => { setKind(k); setEra("all"); }} label="What to show"
    options={KINDS.filter((k) => (feed.data?.[k.id]?.length ?? 0) > 0 || k.id === "selected").map((k) => [k.id, `${k.label}${feed.data?.[k.id]?.length ? ` ${feed.data[k.id]!.length}` : ""}`] as [Kind, string])} />;

  let page: React.ReactNode;
  if (view === "saved") page = <><IosLarge title="Saved" sub="Moments from history you kept" />{tabs}<div style={{ padding: "0 16px" }}><SavedList kind="history" family={family} setFamily={setFamily} say={say} /></div></>;
  else if (view === "digest") page = <><IosLarge title="Today's digest" sub={dayLabel} />{tabs}{trouble ?? (feed.busy && !feed.data ? <Loading text="Looking back in time…" /> : <div className="ios-stack" data-testid="history-digest">{KINDS.map((k) => {
    const items = all(k.id);
    if (!items.length) return null;
    const pick = k.id === "selected" ? items.slice(0, 4) : items.filter((e) => e.year > 0).slice(0, 3);
    return <DigestGroup key={k.id} title={k.label} color={k.color} count={items.length}
      more={<button type="button" onClick={() => { setKind(k.id); setEra("all"); setView("live"); }} className="ios-pill" style={{ marginTop: 8 }}>See all {items.length}</button>}>
      {pick.map((e) => <DigestRow key={idOf(e)} badge={<span className="hist-year-badge">{e.year > 0 ? e.year : "Today"}</span>}
        title={e.text} meta={e.year > 0 ? yearsAgo(e.year, thisYear) : undefined} href={e.url || undefined} onOpen={() => mark(idOf(e))} saved={saved.isSaved(idOf(e))} onSave={() => saved.toggle(asItem(e, k.id))} />)}
    </DigestGroup>;
  })}</div>)}</>;
  else if (view === "live") {
    // Layout A: everything by era, each with its picture.
    page = <>
      <IosLarge title="Today in History" sub={dayLabel} actions={<IosCircle label="Pick a day" onClick={() => setMenu(true)} testId="history-day"><CalendarDays size={19} /></IosCircle>} />
      {tabs}{kindChips}
      {eraCounts.length > 1 && <IosChips value={era} onChange={setEra} label="Era" options={[["all", "All eras"], ...eraCounts.map((e) => [e.id, e.label] as [Era, string])]} />}
      {trouble ?? (feed.busy && !feed.data ? <Loading text="Looking back in time…" /> : !list.length ? <IosEmpty title="Nothing listed here">Try another kind, another era or another day.</IosEmpty>
        : <div data-testid="history-list">{grouped(list, (e) => e.year > 0 ? eraOf(e.year) : "Every year").map((g) => <div key={g.group}>
          <IosHeader>{g.group}</IosHeader>
          <div className="ios-group">{g.items.map((e) => { const id = idOf(e);
            return <div key={id} className={`hist-row${opened.has(id) ? " is-read" : ""}`}>
              <a href={e.url || undefined} target="_blank" rel="noreferrer" onClick={() => mark(id)} className="hist-row-main">
                <span className="hist-row-text"><span className="hist-row-when"><b>{e.year > 0 ? e.year : "Today"}</b>{e.year > 0 && <span>{yearsAgo(e.year, thisYear)}</span>}</span>
                  <span className="hist-row-title">{e.text}</span></span>
                <span className="hist-thumb hist-thumb-none" aria-hidden="true"><History size={20} />{e.image && <img src={bigPicture(e.image, 240)} onError={fallBack(e.image)} alt="" loading="lazy" />}</span>
              </a>
              <button type="button" className="hist-save" aria-label={saved.isSaved(id) ? "Saved" : "Save"} aria-pressed={saved.isSaved(id)} onClick={() => saved.toggle(asItem(e))}>{saved.isSaved(id) ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}</button>
            </div>; })}</div>
        </div>)}<p className="hist-credit">From Wikipedia's “On this day”.</p></div>)}
    </>;
  } else page = <>{tabs}<SwipeStories list={swipeOrder(list)} date={dayLabel} idOf={idOf} guess={guess} thisYear={thisYear} isSaved={saved.isSaved} onSave={(e) => saved.toggle(asItem(e))} onShare={share} onOpen={(e) => mark(idOf(e))}
    onDay={() => setMenu(true)} kinds={kindChips} busy={feed.busy && !feed.data} trouble={trouble} onExit={() => setView("live")} /></>;

  return <IosPage accent={ACCENT} testId="history-ios">
    {page}
    {dayMenu}
    <style>{HIST_CSS}</style>
  </IosPage>;
}

/** Layout C: uses the exact Movie & Show Trailers vertical SwipeFeed so snapping is silky-smooth with zero drift. */
// Swipe opens full screen only (the owner, Jan 1, 2027: "Swipe should open up in full screen only - I don't want an
// option for a small screen"). The day and the kinds ride along on top; ✕ goes back to Live.
function SwipeStories({ list, date, idOf, guess, thisYear, isSaved, onSave, onShare, onOpen, onDay, kinds, busy, trouble, onExit }: {
  list: HistoryEvent[]; date: string; idOf: (e: HistoryEvent) => string; guess: boolean; thisYear: number; isSaved: (id: string) => boolean;
  onSave: (e: HistoryEvent) => void; onShare: (e: HistoryEvent) => void; onOpen: (e: HistoryEvent) => void; onDay: () => void; kinds: React.ReactNode; busy: boolean; trouble: React.ReactNode; onExit: () => void;
}) {
  const [at, setAt] = useState(0);
  const full = true;
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const feedRef = useRef<SwipeFeedHandle>(null);

  useEffect(() => { setAt(0); feedRef.current?.goTo(0, true); }, [list]);

  const pages = list.map((e, i) => {
    const id = idOf(e);
    const hide = guess && e.year > 0 && !shown[id];
    const saved = isSaved(id);
    return (
      <article key={id} className="relative h-full w-full overflow-hidden bg-[#0b0b12] text-white" data-testid={i === 0 ? "history-story" : undefined}>
        {/* Ambient blurred photo backdrop + crisp framed subject so logos/seals never crop awkwardly */}
        {e.image ? (
          <>
            <img src={bigPicture(e.image, 800)} onError={fallBack(e.image)} alt="" aria-hidden="true" loading={i < 2 ? "eager" : "lazy"} className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-35 blur-[48px] saturate-150" />
            <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[54%] items-center justify-center px-5 pt-14">
              <img src={bigPicture(e.image, 800)} onError={fallBack(e.image)} alt="" loading={i < 2 ? "eager" : "lazy"} className="max-h-full w-auto max-w-full rounded-2xl object-contain shadow-[0_20px_50px_-14px_rgba(0,0,0,.85)] ring-1 ring-white/15" />
            </div>
          </>
        ) : (
          <div className="hist-story-none absolute inset-0" aria-hidden="true"><span>{e.year > 0 ? e.year : date}</span></div>
        )}

        {/* Exact Trailers scrim */}
        <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,.04) 24%, rgba(0,0,0,.18) 46%, rgba(0,0,0,.88) 74%, rgba(0,0,0,.97) 100%)" }} />

        {/* Right action rail matching Trailers */}
        <div className={`absolute right-3 z-20 flex flex-col items-center gap-3 ${full ? "bottom-[max(6.2rem,calc(env(safe-area-inset-bottom)+5.2rem))]" : "bottom-16"}`}>
          <button type="button" onClick={() => onSave(e)} aria-label={saved ? "Saved" : "Save"} aria-pressed={saved} data-testid={i === 0 ? "history-save" : undefined} className="flex flex-col items-center gap-1 text-[11px] font-bold text-white">
            <span className={`grid h-11 w-11 place-items-center rounded-full backdrop-blur-md ${saved ? "bg-amber-400 text-zinc-950" : "bg-black/40 text-white ring-1 ring-white/20"}`}>
              {saved ? <BookmarkCheck size={20} /> : <Bookmark size={20} />}
            </span>
            <span>{saved ? "Saved" : "Save"}</span>
          </button>
          <button type="button" onClick={() => onShare(e)} aria-label="Share" className="flex flex-col items-center gap-1 text-[11px] font-bold text-white">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white ring-1 ring-white/20 backdrop-blur-md">
              <Share size={19} />
            </span>
            <span>Share</span>
          </button>
        </div>

        {/* Bottom editorial overlay matching Trailers */}
        <div className={`absolute left-4 right-[4.75rem] z-20 flex flex-col gap-2 text-white ${full ? "bottom-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))]" : "bottom-5"}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full border border-amber-300/40 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 backdrop-blur">
              {hide ? "Guess the year" : e.year > 0 ? `${e.year} · ${yearsAgo(e.year, thisYear)}` : date}
            </span>
            <span className="text-[11px] font-semibold text-white/75 tabular-nums">{i + 1} of {list.length}</span>
          </div>
          <p className="hist-story-title">{e.text}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            {hide ? (
              <button type="button" onClick={() => setShown((s) => ({ ...s, [id]: true }))} className="inline-flex min-h-10 items-center rounded-xl bg-amber-400 px-4 text-[13px] font-extrabold text-zinc-950">Show the year</button>
            ) : e.url ? (
              <a href={e.url} target="_blank" rel="noreferrer" onClick={() => onOpen(e)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-[13px] font-extrabold text-zinc-950 no-underline">
                Read on Wikipedia<ExternalLink size={13} />
              </a>
            ) : null}
            <span className="text-[11px] font-medium text-white/65">{i < list.length - 1 ? "Swipe up for next" : "End of day"}</span>
          </div>
        </div>
      </article>
    );
  });

  // Loading, trouble or an empty day: the page as usual (tabs, day and kinds), so another day or kind can be picked.
  if (trouble || busy || !list.length) return <div data-testid="history-swipe">
    <div className="hist-swipe-head">
      <button type="button" className="hist-day" onClick={onDay} data-testid="history-day">{date}<ChevronRight size={16} /></button>
    </div>
    {kinds}
    {trouble ?? (busy ? <Loading text="Looking back in time…" /> : <IosEmpty title="Nothing for this day">Try another kind or another day.</IosEmpty>)}
  </div>;
  return <div data-testid="history-swipe">
    <SwipeFeed ref={feedRef} pages={pages} onIndex={setAt} onClose={onExit} label={`Today in History · ${date}`}
      top={<div className="hist-full-top">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" onClick={onDay} data-testid="history-day" className="inline-flex min-h-11 items-center gap-0.5 rounded-full bg-black/45 px-3.5 text-sm font-bold text-white backdrop-blur">{date}<ChevronRight size={15} /></button>
          <span className="rounded-full bg-black/45 px-3 py-1.5 text-xs font-bold text-white backdrop-blur tabular-nums">{Math.min(at + 1, list.length)} of {list.length}</span>
        </div>
        <div className="hist-full-kinds">{kinds}</div>
      </div>} />
  </div>;
}

const HIST_CSS = `
.ios .hist-swipe-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 16px 10px}
.ios .hist-day{display:inline-flex;align-items:center;gap:2px;font-size:17px;font-weight:600;color:var(--label)}
.ios .hist-count{font-size:13px;color:var(--sec);font-variant-numeric:tabular-nums}
.ios .hist-full-top{display:flex;flex-direction:column;gap:8px;min-width:0}
.ios .hist-full-kinds{margin:0 -4px;min-width:0;overflow:hidden}
.ios .hist-full-kinds :is(button,[role=radio]){background:rgba(0,0,0,.45)!important;color:#fff!important;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.ios .hist-full-kinds :is(button,[role=radio])[aria-checked=true],.ios .hist-full-kinds :is(button,[role=radio])[aria-pressed=true]{background:#fbbf24!important;color:#18181b!important}
.ios .hist-deck-frame{height:clamp(440px,calc(100dvh - 300px),660px);margin:8px 16px 0;border-radius:22px;overflow:hidden;background:#0b0b12;box-shadow:0 14px 36px rgba(0,0,0,.18)}
.ios .hist-story-none{display:grid;place-items:center;background:linear-gradient(160deg,color-mix(in srgb,var(--a) 55%,#1c1c1e),#1c1c1e)}
.ios .hist-story-none span{font-size:64px;font-weight:800;color:rgba(255,255,255,.22);letter-spacing:-1px}
.ios .hist-story-title{font-size:21px;line-height:1.22;font-weight:800;letter-spacing:-.2px;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden;margin:0}
.ios .hist-row{display:flex;align-items:flex-start;gap:4px;padding:12px 8px 12px 16px;border-top:.5px solid var(--sep)}
.ios .hist-row:first-child{border-top:0}
.ios .hist-row.is-read .hist-row-title{color:var(--sec)}
.ios .hist-row-main{flex:1;min-width:0;display:flex;gap:12px;align-items:flex-start;color:inherit;text-decoration:none}
.ios .hist-row-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.ios .hist-row-when{display:flex;gap:8px;align-items:baseline;font-size:13px;color:var(--sec)}
.ios .hist-row-when b{font-size:15px;color:var(--a)}
.ios .hist-row-title{font-size:16px;line-height:1.3;color:var(--label)}
.ios .hist-thumb{width:64px;height:64px;border-radius:12px;object-fit:cover;flex:none;background:var(--fill)}
.ios .hist-thumb-none{position:relative;overflow:hidden;display:grid;place-items:center;color:var(--ter)}
.ios .hist-thumb-none img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ios .hist-save{width:36px;height:36px;display:grid;place-items:center;color:var(--a);flex:none}
.ios .hist-credit{padding:12px 16px;font-size:12px;color:var(--ter)}
.ios .hist-year-badge{display:inline-grid;place-items:center;min-width:48px;height:30px;padding:0 6px;border-radius:9px;background:var(--a);color:var(--ona);font-size:13px;font-weight:700}
.hist-menu{position:fixed;inset:0;z-index:470;background:rgba(0,0,0,.4);display:flex;align-items:flex-end;justify-content:center}
.ios .hist-menu-card{width:100%;max-width:520px;background:var(--sheet);color:var(--label);border-radius:22px 22px 0 0;padding:20px 20px calc(24px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:16px}
.ios .hist-menu-row{display:flex;align-items:center;gap:10px}
.ios .hist-date{flex:1;height:44px;border-radius:12px;background:var(--fill);border:0;padding:0 12px;font-size:17px;color:var(--label);text-align:center}
.ios .hist-menu-btns{display:flex;gap:8px;justify-content:center}
.ios .hist-guess{display:flex;align-items:center;justify-content:space-between;font-size:17px}
`;
