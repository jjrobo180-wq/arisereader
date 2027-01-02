// Today in history (a premium plugin, Dec 15, 2026): what happened on this day, who was born and who died, and the
// day's observances, from Wikipedia. On the shared iOS kit (the owner's picks, Jan 1, 2027: "C & A with real pics"):
// Swipe is layout C, one story at a time as a full-screen Wikipedia picture, swipe up for the next; Live is layout A,
// everything by era with its picture. Digest and Saved as before. Any day of the year, or a surprise one.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Bookmark, BookmarkCheck, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, History, RefreshCw, Share, Shuffle, X } from "lucide-react";
import type { HistoryEvent } from "@shared/lifePlugins";
import { ERAS, eraOf, grouped, readId, yearsAgo, type Era } from "@shared/dailyReads";
import { bigPicture, pictureMode, swipeOrder } from "@shared/historyLook";
import { lockPageScroll } from "@/lib/scrollLock";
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
  const pickKind = (k: Kind) => { setKind(k); setEra("all"); };
  const kindOptions = KINDS.filter((k) => (feed.data?.[k.id]?.length ?? 0) > 0 || k.id === "selected").map((k) => [k.id, `${k.label}${feed.data?.[k.id]?.length ? ` ${feed.data[k.id]!.length}` : ""}`] as [Kind, string]);
  const kindChips = <IosChips value={kind} onChange={pickKind} label="What to show" options={kindOptions} />;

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
    onDay={() => setMenu(true)} kind={kind} kindOptions={kindOptions} onKind={pickKind} busy={feed.busy && !feed.data} trouble={trouble} onExit={() => setView("live")} /></>;

  return <IosPage accent={ACCENT} testId="history-ios">
    {page}
    {dayMenu}
    <style>{HIST_CSS}</style>
  </IosPage>;
}

/** Layout C: one story at a time, the whole screen, swipe up for the next (the way News' Reels work). */
// Swipe opens full screen only (the owner, Jan 1, 2027: "Swipe should open up in full screen only - I don't want an
// option for a small screen"). Rebuilt Jan 2, 2027 (the owner: "I can't see the words on this the quality of this
// plugin is weak and needs to be better"): the picture fills the screen edge to edge (a logo or seal sits whole over a
// blurred copy of itself, never in a floating box), dark shades at the top and bottom keep every word readable, the
// day and the kinds are real pills in the top bar, the count shows once, and the words and buttons sit above the
// hub's menu bar, which stays on screen (the feed is under it, z-index 43, like News). Drawn on the page's body with
// its own styles (HSW_CSS), so nothing from the page around it can change how it looks.
export function SwipeStories({ list, date, idOf, guess, thisYear, isSaved, onSave, onShare, onOpen, onDay, kind, kindOptions, onKind, busy, trouble, onExit }: {
  list: HistoryEvent[]; date: string; idOf: (e: HistoryEvent) => string; guess: boolean; thisYear: number; isSaved: (id: string) => boolean;
  onSave: (e: HistoryEvent) => void; onShare: (e: HistoryEvent) => void; onOpen: (e: HistoryEvent) => void; onDay: () => void;
  kind: Kind; kindOptions: [Kind, string][]; onKind: (k: Kind) => void; busy: boolean; trouble: React.ReactNode; onExit: () => void;
}) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const feedRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bar = useHubBarRoom();
  const topRoom = useBottomOf(topRef);
  const waiting = !!trouble || busy || !list.length;

  useEffect(() => { setAt(0); feedRef.current?.scrollTo({ top: 0 }); }, [list]);
  useEffect(() => (waiting ? undefined : lockPageScroll({ fixed: true })), [waiting]);
  useEffect(() => {
    if (waiting) return;
    const go = (d: number) => { const el = feedRef.current; if (el) el.scrollTo({ top: (Math.round(el.scrollTop / el.clientHeight) + d) * el.clientHeight, behavior: "smooth" }); };
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (document.querySelector(".hist-menu")) return; // the day picker is open over the feed
      if (e.key === "Escape") onExit();
      else if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); go(-1); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [waiting, onExit]);

  // Loading, trouble or an empty day: the page as usual (tabs, day and kinds), so another day or kind can be picked.
  if (waiting) return <div data-testid="history-swipe">
    <div className="hist-swipe-head">
      <button type="button" className="hist-day" onClick={onDay} data-testid="history-day">{date}<ChevronRight size={16} /></button>
    </div>
    <IosChips value={kind} onChange={onKind} label="What to show" options={kindOptions} />
    {trouble ?? (busy ? <Loading text="Looking back in time…" /> : <IosEmpty title="Nothing for this day">Try another kind or another day.</IosEmpty>)}
  </div>;

  const onScroll = () => { const el = feedRef.current; if (el && el.clientHeight) setAt(Math.max(0, Math.min(list.length - 1, Math.round(el.scrollTop / el.clientHeight)))); };
  const tone = KINDS.find((k) => k.id === kind)?.color ?? "#7c3aed";

  const screen = <div className="hsw" data-clock-clear="" role="dialog" aria-modal="true" aria-label={`Today in History · ${date}`} data-testid="history-swipe"
    style={{ ["--hsw-bar" as string]: `${bar}px`, ["--hsw-tone" as string]: tone }}>
    <style>{HSW_CSS}</style>
    <div ref={feedRef} className="hsw-feed" onScroll={onScroll}>
      {list.map((e, i) => {
        const id = idOf(e);
        return <HistoryCard key={id} event={e} i={i} count={list.length} date={date} thisYear={thisYear} near={Math.abs(i - at) <= 2} topRoom={topRoom}
          hide={guess && e.year > 0 && !shown[id]} onReveal={() => setShown((s) => ({ ...s, [id]: true }))}
          saved={isSaved(id)} onSave={() => onSave(e)} onShare={() => onShare(e)} onOpen={() => onOpen(e)} />;
      })}
    </div>
    <div className="hsw-top" ref={topRef}>
      <div className="hsw-row">
        <button type="button" onClick={onExit} aria-label="Close" className="hsw-ib" data-testid="history-swipe-close"><X size={21} /></button>
        <button type="button" onClick={onDay} data-testid="history-day" className="hsw-day">{date}<ChevronDown size={16} aria-hidden="true" /></button>
        <span className="hsw-count" aria-live="polite">{Math.min(at + 1, list.length)} / {list.length}</span>
      </div>
      <div className="hsw-kinds" role="group" aria-label="What to show">
        {kindOptions.map(([k, t]) => <button key={k} type="button" className="hsw-kind" aria-pressed={k === kind} onClick={() => onKind(k)}>{t}</button>)}
      </div>
    </div>
  </div>;
  return typeof document !== "undefined" ? createPortal(screen, document.body) : screen;
}

/** One story. The words sit at the bottom above the hub's menu bar; a logo or seal is fitted into the room between
 *  the top bar and the words (measured), so the picture and the words never touch. */
function HistoryCard({ event: e, i, count, date, thisYear, near, topRoom, hide, onReveal, saved, onSave, onShare, onOpen }: {
  event: HistoryEvent; i: number; count: number; date: string; thisYear: number; near: boolean; topRoom: number; hide: boolean; onReveal: () => void;
  saved: boolean; onSave: () => void; onShare: () => void; onOpen: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);
  const [bodyTop, setBodyTop] = useState(0);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const body = bodyRef.current, text = textRef.current;
    if (!body) return;
    const measure = () => {
      setBodyTop(body.offsetTop);
      if (text && !open) setLong(text.scrollHeight > text.clientHeight + 2);
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(body);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  }, [e.text, open]);
  return <article className="hsw-card" data-testid={i === 0 ? "history-story" : undefined}>
    <StoryPicture event={e} label={hide ? "?" : e.year > 0 ? String(e.year) : date} load={near} eager={i < 2} room={{ top: topRoom + 12, bottom: bodyTop - 16 }} />
    <div className="hsw-shade" aria-hidden="true" />
    <div className="hsw-rail">
      <button type="button" onClick={onSave} aria-label={saved ? "Saved" : "Save"} aria-pressed={saved} data-testid={i === 0 ? "history-save" : undefined} className="hsw-act">
        <span className="hsw-c">{saved ? <BookmarkCheck size={19} /> : <Bookmark size={19} />}</span>{saved ? "Saved" : "Save"}
      </button>
      <button type="button" onClick={onShare} aria-label="Share" className="hsw-act"><span className="hsw-c"><Share size={18} /></span>Share</button>
    </div>
    <div className={`hsw-body${open ? " is-open" : ""}`} ref={bodyRef}>
      <div className="hsw-when">
        {hide ? <b className="hsw-when-day">Guess the year</b> : e.year > 0 ? <><b>{e.year}</b><span>{yearsAgo(e.year, thisYear)}</span></> : <b className="hsw-when-day">Every {date}</b>}
      </div>
      <p className="hsw-text" ref={textRef}>{e.text}</p>
      {(long || open) && <button type="button" className="hsw-more" onClick={() => setOpen((o) => !o)}>{open ? "Less" : "More"}</button>}
      {e.title && !hide && <p className="hsw-about"><BookOpen size={13} aria-hidden="true" />{e.title}</p>}
      <div className="hsw-btns">
        {hide ? <button type="button" className="hsw-go" onClick={onReveal}>Show the year</button>
          : e.url ? <a href={e.url} target="_blank" rel="noreferrer" onClick={onOpen} className="hsw-go">Read on Wikipedia<ExternalLink size={12} aria-hidden="true" /></a> : null}
        {i === 0 && count > 1 && <span className="hsw-hint"><ChevronUp size={14} aria-hidden="true" />Swipe up</span>}
        {i === count - 1 && count > 1 && <span className="hsw-hint">That's the day</span>}
      </div>
    </div>
  </article>;
}

/** The story's picture. A photo fills the screen edge to edge (when unsure, it's a photo); a logo, seal, flag or map
 *  sits whole in the room above the words, over a blurred, darkened copy of itself; no picture (or one that won't
 *  load) is the year, large, over the kind's color. Wikimedia won't make a picture bigger than its original, so the
 *  big sizes are tried one after another, then the picture's own. */
function StoryPicture({ event, label, load, eager, room }: { event: HistoryEvent; label: string; load: boolean; eager: boolean; room: { top: number; bottom: number } }) {
  const mode = event.image ? pictureMode(event.image) : "none";
  const tries = useMemo(() => (event.image ? [...new Set([bigPicture(event.image, 1080), bigPicture(event.image, 720), event.image])] : []), [event.image]);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const src = tries[step] ?? "";
  if (mode === "none" || !src || (!load && !ready)) return <div className="hsw-pic hsw-none" aria-hidden="true"><span>{label}</span></div>;
  const onError = () => setStep((n) => n + 1);
  const h = Math.max(0, room.bottom - room.top);
  const box = mode === "contain" ? { top: room.top, height: `min(${h}px, 45%)` } : undefined;
  return <div className={`hsw-pic hsw-${mode}${ready ? " is-in" : ""}`} aria-hidden="true">
    {mode === "contain" && <img className="hsw-blur" src={src} alt="" decoding="async" />}
    <img className="hsw-img" src={src} alt="" decoding="async" loading={eager ? "eager" : "lazy"} style={box} onLoad={() => setReady(true)} onError={onError} />
  </div>;
}

/** How far down the screen an element reaches (the top bar's bottom). */
function useBottomOf(ref: React.RefObject<HTMLElement | null>): number {
  const [y, setY] = useState(130);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setY(Math.round(el.getBoundingClientRect().bottom));
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); };
  });
  return y;
}

/** The hub's menu bar at the bottom (any look's), the same test News uses: how far up from the bottom it reaches. */
const HUB_BAR = '[data-phone-bar], nav[data-duo-chrome][data-testid$="tab-bar"]';
function useHubBarRoom(): number {
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      const bar = document.querySelector<HTMLElement>(HUB_BAR);
      const shown = !!bar && getComputedStyle(bar).display !== "none" && bar.getClientRects().length > 0;
      setRoom(shown && bar ? Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top)) : 0);
    };
    measure();
    const again = window.setTimeout(measure, 400);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.clearTimeout(again); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, []);
  return room;
}

// The full-screen Swipe's own look. On the page's body, so it doesn't inherit the plugin's styles.
const HSW_CSS = `
.hsw{position:fixed;inset:0;z-index:43;background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display",Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden;isolation:isolate;--hsw-top:var(--sat,env(safe-area-inset-top,0px));--hsw-low:calc(max(var(--hsw-bar),env(safe-area-inset-bottom,0px)) + 14px)}
.hsw *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:where(.hsw) :where(button){font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
:where(.hsw) :where(p){margin:0}
.hsw button:focus-visible,.hsw a:focus-visible{outline:2px solid #fff;outline-offset:2px}
.hsw-feed{position:absolute;inset:0;overflow-y:auto;scroll-snap-type:y mandatory;overscroll-behavior:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch;touch-action:pan-y}
.hsw-feed::-webkit-scrollbar{display:none}
.hsw-card{position:relative;height:100%;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden}
.hsw-pic{position:absolute;inset:0;overflow:hidden;background:#111}
.hsw-pic img{position:absolute;opacity:0;transition:opacity .4s ease}
.hsw-pic.is-in img{opacity:1}
.hsw-cover .hsw-img{inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 35%}
.hsw-contain .hsw-blur{inset:-10%;width:120%;height:120%;max-width:none;max-height:none;object-fit:cover;filter:blur(36px) saturate(1.2) brightness(.5);transform:translateZ(0)}
.hsw-contain .hsw-img{left:50%;transform:translateX(-50%);width:min(76%,360px);object-fit:contain;filter:drop-shadow(0 14px 30px rgba(0,0,0,.5))}
.hsw-none{display:grid;place-items:center;background:radial-gradient(120% 80% at 20% 15%,color-mix(in srgb,var(--hsw-tone) 65%,#000),#0b0b10 75%)}
.hsw-none span{margin-top:-60%;font-size:clamp(72px,24vw,120px);font-weight:800;letter-spacing:-.04em;color:rgba(255,255,255,.14);font-variant-numeric:tabular-nums}
.hsw-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(0,0,0,.66) 0,rgba(0,0,0,.3) calc(var(--hsw-top) + 110px),rgba(0,0,0,0) calc(var(--hsw-top) + 190px),rgba(0,0,0,0) 44%,rgba(0,0,0,.55) 62%,rgba(0,0,0,.86) 80%,rgba(0,0,0,.92) 100%)}
.hsw-top{position:absolute;inset:0 0 auto;z-index:5;padding:calc(var(--hsw-top) + 6px) 0 0;pointer-events:none}
.hsw-top>*{pointer-events:auto}
.hsw-row{display:flex;align-items:center;gap:8px;padding:0 14px}
.hsw-ib{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.16);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.hsw-day{flex:none;height:36px;padding:0 11px 0 13px;border-radius:999px;display:inline-flex;align-items:center;gap:4px;font-size:15px;font-weight:600;background:rgba(255,255,255,.16);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.hsw-count{margin-left:auto;font-size:14px;font-weight:500;color:rgba(255,255,255,.78);font-variant-numeric:tabular-nums;text-shadow:0 1px 6px rgba(0,0,0,.5)}
.hsw-kinds{display:flex;gap:6px;margin-top:10px;padding:0 14px 4px;overflow-x:auto;scrollbar-width:none}
.hsw-kinds::-webkit-scrollbar{display:none}
.hsw-kind{flex:none;height:32px;padding:0 12px;border-radius:999px;font-size:14px;font-weight:500;white-space:nowrap;background:rgba(20,20,24,.5);border:1px solid rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.hsw-kind[aria-pressed=true]{background:#fff;color:#111;border-color:#fff!important;font-weight:600}
.hsw-body{position:absolute;left:0;right:68px;bottom:var(--hsw-low);z-index:2;padding:0 0 0 16px;max-height:calc(100% - var(--hsw-low) - var(--hsw-top) - 150px);display:flex;flex-direction:column}
.hsw-body.is-open{overflow-y:auto;overscroll-behavior:contain}
.hsw-when{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;text-shadow:0 1px 10px rgba(0,0,0,.35)}
.hsw-when b{font-size:44px;line-height:1;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.hsw-when .hsw-when-day{font-size:26px;letter-spacing:-.02em}
.hsw-when span{font-size:15px;font-weight:500;color:rgba(255,255,255,.72)}
.hsw-text{margin-top:8px!important;font-size:17px;line-height:1.38;font-weight:500;text-wrap:pretty;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden;text-shadow:0 1px 10px rgba(0,0,0,.35)}
.hsw-body.is-open .hsw-text{display:block;-webkit-line-clamp:unset;overflow:visible}
.hsw-more{align-self:flex-start;margin-top:2px;font-size:15px!important;font-weight:600!important;color:rgba(255,255,255,.9)!important;text-decoration:underline;text-underline-offset:3px}
.hsw-about{margin-top:8px!important;display:flex;align-items:center;gap:5px;font-size:14px;font-weight:500;color:rgba(255,255,255,.68);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.hsw-about svg{flex:none}
.hsw-btns{display:flex;align-items:center;gap:12px;margin-top:12px}
.hsw-go{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 13px;border-radius:999px;background:#fff;color:#111!important;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap}
.hsw-hint{display:inline-flex;align-items:center;gap:3px;font-size:13px;font-weight:500;color:rgba(255,255,255,.6);white-space:nowrap}
.hsw-rail{position:absolute;right:12px;bottom:calc(var(--hsw-low) + 4px);z-index:3;display:flex;flex-direction:column;gap:14px;align-items:center}
.hsw-act{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;font-weight:600;text-shadow:0 1px 6px rgba(0,0,0,.5)}
.hsw-c{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:rgba(30,30,34,.5);border:1px solid rgba(255,255,255,.2);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.hsw-act[aria-pressed=true] .hsw-c{background:#fff;color:#111}
@media (prefers-reduced-motion:reduce){.hsw-pic img{transition:none}}
`;

const HIST_CSS = `
.ios .hist-swipe-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 16px 10px}
.ios .hist-day{display:inline-flex;align-items:center;gap:2px;font-size:17px;font-weight:600;color:var(--label)}
.ios .hist-count{font-size:13px;color:var(--sec);font-variant-numeric:tabular-nums}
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
