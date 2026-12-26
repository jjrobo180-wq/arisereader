// Wartime (LifeHub and FamilyHub section "wartime", WorkHub tab "wartime"): relive World War II on the same day it
// happened. Today, the same date in every year of the war, told as a story you tap through; or real-time mode,
// one war day per day from September 1, 1939. Every front on this date, where it falls in the war, a calendar of
// the days you've relived, and a journal. The day's reminder is a check-in in the hub's daily list
// (shared/wartime.ts withWarCheckin), so it reminds, sits in Today and ticks itself off when the story is read.
// The profile is kept on this device and on the account (server/wartime.ts), so every device and hub share it.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, CalendarDays, ChevronLeft, ChevronRight, Flag, Globe2, NotebookPen, Settings2, Swords, Trash2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { WAR_ARTICLES } from "@shared/wartimeEvents";
import type { DailySettings } from "@shared/dailySettings";
import {
  FRONTS, WAR_DAYS, bestYear, cleanWarProfile, eventId, fmt, frontsOn, longDate, mergeWarProfiles, milestones, monthDay, monthName, newWarProfile,
  promptFor, realTimeDate, sameDay, startFor, storyOf, streak, tickWarCheckin, turningPoints, warDay, withWarCheckin,
  type Front, type Level, type Mode, type WarEvent, type WarProfile, type YearStory,
} from "@shared/wartime";

type Props = {
  say: (m: string) => void; token?: string | null; userId?: number; today: string;
  /** The hub's daily check-ins, for the day's reminder (LifeHub/FamilyHub `family.daily`, WorkHub `workspace.daily`). */
  daily?: DailySettings; setDaily?: (fn: (d: DailySettings | undefined) => DailySettings) => void;
};
type Tab = "today" | "fronts" | "timeline" | "calendar" | "journal";
const RED = "#c8463b";
const COVER: Record<Front, string> = {
  west: "linear-gradient(180deg,#9fb6cc,#4d6a86 55%,#1c2a3a)", east: "linear-gradient(180deg,#e3e8ee,#9aa7b4 55%,#3b4652)",
  med: "linear-gradient(180deg,#f3d9a8,#c99a5c 55%,#5a3d1e)", pacific: "linear-gradient(180deg,#5fb3a6,#1f5f68 55%,#0c2a33)",
  sea: "linear-gradient(180deg,#3d6c94,#173a5a 55%,#07182a)", home: "linear-gradient(180deg,#efe3cf,#bca27c 55%,#5d4a32)",
  leaders: "linear-gradient(180deg,#c9a45a,#6b5a3a 55%,#2c2a3a)", holocaust: "linear-gradient(180deg,#5b5f66,#2e3137 55%,#121316)",
};
const KEY = (uid?: number) => `arise-wartime:${uid ?? "me"}`;
const readLocal = (uid?: number) => { try { const v = localStorage.getItem(KEY(uid)); return v ? cleanWarProfile(JSON.parse(v)) : null; } catch { return null; } };
const ago = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days earlier`);
const until = (s: YearStory) => s.next ? `${s.next.days === 1 ? "1 day" : `${s.next.days} days`} before ${s.next.ev.t}` : "";
const uid = () => Math.random().toString(36).slice(2, 12);

/* Pictures: each story's Wikipedia article's lead picture (shared/wartimeEvents.ts WAR_ARTICLES), loaded from
   Wikipedia when the story is shown, like Arise Wiki, and kept on this device. A story without one keeps its cover. */
const PIC_KEY = "arise-wartime-pics";
const picCache: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(PIC_KEY) || "{}"); } catch { return {}; } })();
const articleOf = (ev?: WarEvent | null) => (ev ? WAR_ARTICLES[ev.t] : undefined);
function usePictures(events: (WarEvent | null | undefined)[]): Record<string, string> {
  const [pics, setPics] = useState<Record<string, string>>(picCache);
  const want = [...new Set(events.map(articleOf).filter((a): a is string => !!a && !(a in picCache)))].slice(0, 50);
  const key = want.join("|");
  useEffect(() => {
    if (!want.length) return;
    let live = true;
    const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1000&titles=${encodeURIComponent(want.join("|"))}`;
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j?.query) return;
      const back = new Map<string, string>();
      for (const n of [...(j.query.normalized ?? []), ...(j.query.redirects ?? [])]) back.set(n.to, back.get(n.from) ?? n.from);
      for (const pg of Object.values<any>(j.query.pages ?? {})) {
        const asked = back.get(pg.title) ?? pg.title;
        picCache[asked] = pg.thumbnail?.source || "";
      }
      for (const a of want) if (!(a in picCache)) picCache[a] = "";
      try { localStorage.setItem(PIC_KEY, JSON.stringify(picCache)); } catch { /* this visit only */ }
      if (live) setPics({ ...picCache });
    }).catch(() => {});
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return pics;
}
const picOf = (pics: Record<string, string>, ev?: WarEvent | null) => { const a = articleOf(ev); return a ? pics[a] || "" : ""; };
/** A picture with its cover color behind it, darkened at the bottom so white words on it always read. */
function Cover({ pic, front, className, children }: { pic: string; front: Front; className: string; children?: ReactNode }) {
  return <div className={`relative overflow-hidden ${className}`} style={{ background: COVER[front] }}>
    {pic && <img src={pic} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,.55) 100%)" }} aria-hidden />
    {children}
  </div>;
}
/** White words that stay white in every look and in night mode (the looks recolor text-white). */
const W = { color: "#ffffff" } as const;

function useWarProfile(token: string | null | undefined, userId: number | undefined, today: string) {
  const [profile, setProfile] = useState<WarProfile>(() => readLocal(userId) ?? newWarProfile(today));
  const ref = useRef(profile);
  ref.current = profile;
  const auth = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : undefined), [token]);
  useEffect(() => {
    if (!auth) return;
    let live = true;
    fetch(`${API_BASE}/api/wartime/profile`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (live && b?.profile) setProfile((mine) => mergeWarProfiles(mine, cleanWarProfile(b.profile)));
    }).catch(() => {});
    return () => { live = false; };
  }, [auth]);
  const timer = useRef<number>();
  useEffect(() => {
    try { localStorage.setItem(KEY(userId), JSON.stringify(profile)); } catch { /* this visit only */ }
    if (!auth) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void fetch(`${API_BASE}/api/wartime/profile`, { method: "PUT", keepalive: true, headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ profile: ref.current }) }).catch(() => {});
    }, 800);
  }, [profile, auth, userId]);
  const update = useCallback((fn: (p: WarProfile) => WarProfile) => setProfile((p) => cleanWarProfile(fn(p))), []);
  return [profile, update] as const;
}

/* Life on this day (server/wartimeDay.ts): the day as it was lived around the world, written from Wikipedia's month
   page for that day. Kept on this device once loaded, so a day opens instantly the next time. */
export type WarDayLife = { date: string; headline: string; war: string[]; america: string[]; britain: string[]; world: string[]; culture: string[]; scene: string; source: string };
const LIFE_KEY = "arise-wartime-life:v1";
const lifeCache: Record<string, WarDayLife> = (() => { try { return JSON.parse(localStorage.getItem(LIFE_KEY) || "{}"); } catch { return {}; } })();
function useDayLife(date: string | undefined, level: Level, token: string | null | undefined) {
  const key = `${level}:${date}`;
  const [state, setState] = useState<{ key: string; life: WarDayLife | null; status: "idle" | "loading" | "done" | "none" | "error" }>({ key: "", life: null, status: "idle" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!date) return;
    if (lifeCache[key]) { setState({ key, life: lifeCache[key], status: "done" }); return; }
    if (!token) { setState({ key, life: null, status: "none" }); return; }
    let live = true;
    setState({ key, life: null, status: "loading" });
    fetch(`${API_BASE}/api/wartime/day?date=${date}&level=${level}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (!live) return;
        const life: WarDayLife | null = b?.life ?? null;
        if (life) {
          lifeCache[key] = life;
          const keys = Object.keys(lifeCache);
          if (keys.length > 120) for (const k of keys.slice(0, keys.length - 120)) delete lifeCache[k];
          try { localStorage.setItem(LIFE_KEY, JSON.stringify(lifeCache)); } catch { /* this visit only */ }
        }
        setState({ key, life, status: life ? "done" : "none" });
      })
      .catch(() => { if (live) setState({ key, life: null, status: "error" }); });
    return () => { live = false; };
  }, [key, token, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = state.key === key ? state : { key, life: lifeCache[key] ?? null, status: lifeCache[key] ? "done" as const : "loading" as const };
  return { ...now, retry: () => setTries((n) => n + 1) };
}
type DayLife = ReturnType<typeof useDayLife>;
export const LIFE_PARTS: [keyof WarDayLife, string][] = [["war", "The war today"], ["america", "At home in America"], ["britain", "In Britain"], ["world", "Around the world"], ["culture", "At the pictures, on the radio"]];

export default function Wartime({ say, token, userId, today, daily, setDaily }: Props) {
  const [p, update] = useWarProfile(token, userId, today);
  const [tab, setTab] = useState<Tab>("today");
  const [settings, setSettings] = useState(false);
  const [view, setView] = useState(today);
  const [year, setYear] = useState<number | null>(null);
  const [reading, setReading] = useState<YearStory | null>(null);
  useEffect(() => { setView(today); setYear(null); }, [today]);

  const level: Level = p.level;
  const real = p.mode === "real";
  const realDate = real ? realTimeDate(p.start || today, today) : "";
  const stories = useMemo(() => (real ? [] : sameDay(view, level)), [real, view, level]);
  const story = real ? storyOf(realDate, level) : stories.find((s) => s.year === (year ?? bestYear(stories))) ?? stories[0] ?? null;
  const relivedToday = p.relived.includes(today);
  const fronts = useMemo(() => frontsOn(real ? realDate : view, level), [real, realDate, view, level]);
  const life = useDayLife(story?.date, level, token);
  const pics = usePictures([...stories.flatMap((x) => [...x.events, x.near?.ev]), ...(story ? [...story.events, story.near?.ev] : []), ...(tab === "fronts" ? fronts.flatMap((g) => g.events) : []), ...(tab === "timeline" ? milestones(level) : [])]);

  const setSettingsP = (patch: Partial<WarProfile>) => update((x) => ({ ...x, ...patch, setAt: Date.now() }));
  const setTime = (time: string) => { setSettingsP({ time }); setDaily?.((d) => withWarCheckin(d, time)); };
  const finished = (s: YearStory) => {
    update((x) => ({ ...x, relived: [...x.relived, today] }));
    if (setDaily) setDaily((d) => tickWarCheckin(d, today) ?? (d as DailySettings));
    say(`Day ${fmt(s.day)} relived.`);
  };
  const toggleSave = (ev: WarEvent) => { const id = eventId(ev); update((x) => ({ ...x, saved: x.saved.includes(id) ? x.saved.filter((y) => y !== id) : [...x.saved, id] })); };

  if (!p.ready) return <Shell><Setup p={p} today={today} onDone={(patch) => { setSettingsP({ ...patch, ready: true }); if (patch.time) setDaily?.((d) => withWarCheckin(d, patch.time!)); }} /></Shell>;

  const tabs: [Tab, string, ReactNode][] = [["today", "Today", <Swords key="t" className="h-4 w-4" />], ["fronts", "Every front", <Globe2 key="f" className="h-4 w-4" />], ["timeline", "Timeline", <Flag key="l" className="h-4 w-4" />], ["calendar", "Calendar", <CalendarDays key="c" className="h-4 w-4" />], ["journal", "Journal", <NotebookPen key="j" className="h-4 w-4" />]];
  return (
    <Shell>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">{real ? `Real time · Day ${fmt(warDay(realDate) ?? 1)}` : view === today ? "Today, relived" : "Any day"}</p>
          <h1 className="mt-1 text-[30px] font-extrabold leading-[1.08] text-slate-900">{real ? longDate(realDate) : <>{monthDay(view)}<br />during the war</>}</h1>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {!real && <label className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-slate-200 bg-white text-slate-700" title="Go to any day">
            <CalendarDays className="h-[18px] w-[18px]" aria-hidden />
            <span className="sr-only">Go to any day</span>
            <input type="date" value={view} onChange={(e) => { if (e.target.value) { setView(e.target.value); setYear(null); setTab("today"); } }} className="absolute inset-0 cursor-pointer opacity-0" data-testid="wartime-any-day" />
          </label>}
          <button type="button" onClick={() => setSettings(true)} aria-label="Wartime settings" className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700"><Settings2 className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
      {!real && view !== today && <button type="button" onClick={() => { setView(today); setYear(null); }} className="mt-2 inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700">Back to today, {monthDay(today)}</button>}

      <div className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Wartime">
        {tabs.map(([id, label, icon]) => <Pill key={id} on={tab === id} onClick={() => setTab(id)} role="tab">{icon}{label}</Pill>)}
      </div>

      <div className="mt-4">
        {tab === "today" && (story ? <TodayTab real={real} stories={stories} story={story} pick={setYear} relived={relivedToday} saved={p.saved} pics={pics} onRead={() => setReading(story)} onSave={toggleSave} p={p} today={today} life={life} /> : <Empty>No war day here.</Empty>)}
        {tab === "fronts" && <Fronts date={real ? realDate : view} real={real} level={level} groups={fronts} pics={pics} saved={p.saved} onSave={toggleSave} />}
        {tab === "timeline" && <Timeline at={story?.date ?? realDate} level={level} pics={pics} />}
        {tab === "calendar" && <Calendar relived={p.relived} today={today} level={level} />}
        {tab === "journal" && <Journal p={p} onDelete={(id) => update((x) => ({ ...x, gone: [...x.gone, id], journal: x.journal.filter((j) => j.id !== id) }))} />}
      </div>

      {reading && <Reader story={reading} level={level} pics={pics} life={life.life?.date === reading.date ? life.life : null} onClose={() => setReading(null)}
        onSaveNote={(text, prompt) => { update((x) => ({ ...x, journal: [...x.journal, { id: uid(), war: reading.date, prompt, text, at: Date.now() }] })); say("Saved to your war journal."); }}
        onDone={() => { finished(reading); setReading(null); }} />}
      {settings && <SettingsSheet p={p} today={today} onClose={() => setSettings(false)} onMode={(mode, start) => setSettingsP({ mode, ...(start ? { start } : {}) })} onLevel={(lv) => setSettingsP({ level: lv })} onTime={setTime} canRemind={!!setDaily} />}
    </Shell>
  );
}

// The page uses the app's own colors (white cards, slate words), which light mode, night mode and every look
// restyle together. Only words on pictures are fixed white (style W), so they read on any photo.
function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[720px] pb-8 pt-2" data-testid="wartime">{children}</div>;
}
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-[15px] text-slate-600">{children}</p>;
const Label = ({ children }: { children: ReactNode }) => <p className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">{children}</p>;
function Banner({ children }: { children: ReactNode }) {
  return <span className="inline-block px-3.5 pb-1.5 pt-1 text-[21px] font-extrabold leading-tight sm:text-[24px]" style={{ ...W, background: RED }}>{children}</span>;
}
function Pill({ on, onClick, children, role, wide, tight }: { on: boolean; onClick: () => void; children: ReactNode; role?: string; wide?: boolean; tight?: boolean }) {
  return <button type="button" role={role} aria-selected={role === "tab" ? on : undefined} aria-pressed={role ? undefined : on} onClick={onClick}
    className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full ${tight ? "px-1" : "px-3.5"} text-[13.5px] font-bold ${wide ? "w-full" : ""} ${on ? "" : "border border-slate-200 bg-white text-slate-700"}`}
    style={on ? { ...W, background: RED } : undefined}>{children}</button>;
}
const RedButton = ({ onClick, children, testId, className = "" }: { onClick: () => void; children: ReactNode; testId?: string; className?: string }) =>
  <button type="button" onClick={onClick} data-testid={testId} className={`min-h-12 w-full rounded-2xl text-[15.5px] font-bold ${className}`} style={{ ...W, background: RED }}>{children}</button>;

function TodayTab({ real, stories, story, pick, relived, saved, pics, onRead, onSave, p, today, life }: { real: boolean; stories: YearStory[]; story: YearStory; pick: (y: number) => void; relived: boolean; saved: string[]; pics: Record<string, string>; onRead: () => void; onSave: (e: WarEvent) => void; p: WarProfile; today: string; life: DayLife }) {
  const ev = story.events[0];
  const lead = ev ?? story.near?.ev;
  const s = streak(p.relived, today);
  return <div>
    {!real && <div className="flex gap-1.5" role="group" aria-label="Year">
      {stories.map((x) => <div key={x.year} className="flex-1"><Pill wide tight on={x.year === story.year} onClick={() => pick(x.year)}>{x.year}</Pill></div>)}
    </div>}
    <div className="mt-4 overflow-hidden rounded-[20px] border border-slate-200 bg-white">
      <Cover pic={picOf(pics, lead)} front={lead?.f ?? "home"} className="h-[230px]">
        <span className="absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[13px] font-semibold" style={{ ...W, background: "rgba(0,0,0,.55)" }}>{story.weekday}, {monthDay(story.date)}, {story.year} · Day {fmt(story.day)}</span>
        {ev && <button type="button" onClick={() => onSave(ev)} aria-label={saved.includes(eventId(ev)) ? "Saved" : "Save"} className="absolute right-2.5 top-2.5 grid h-11 w-11 place-items-center rounded-full" style={{ ...W, background: "rgba(0,0,0,.5)" }}>{saved.includes(eventId(ev)) ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</button>}
        <div className="absolute bottom-4 left-0 right-6"><Banner>{ev ? ev.t : story.phase.title}</Banner></div>
      </Cover>
      <div className="p-4">
        <p className="text-[15.5px] leading-relaxed text-slate-700">{ev ? ev.b : story.phase.text}</p>
        {story.events.slice(1).map((x) => <p key={x.t} className="mt-3 border-t border-slate-200 pt-3 text-[14.5px] leading-relaxed text-slate-700"><b className="text-slate-900">{x.t}.</b> {x.b}</p>)}
        {!ev && story.near && <p className="mt-3 text-[14px] text-slate-600">Closest story: <b className="text-slate-900">{story.near.ev.t}</b>, {ago(story.near.days)} ({monthDay(story.near.ev.d)}).</p>}
        {until(story) && <p className="mt-3 text-[13.5px] font-bold" style={{ color: RED }}>{until(story)}</p>}
      </div>
    </div>
    <LifeOnThisDay story={story} life={life} />
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">Where things stood · {story.phase.title}</p>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-slate-700">{story.phase.text}</p>
    </div>
    <RedButton onClick={onRead} testId="wartime-relive" className="mt-4">{relived ? "Relive it again" : "Relive this day"}</RedButton>
    <p className="mt-3 text-center text-[13px] text-slate-500">{relived ? "Today's day is relived." : "Read today's story to keep your streak."}{s > 0 ? ` ${s} day${s === 1 ? "" : "s"} in a row.` : ""}</p>
  </div>;
}

/** The day as people lived it: a short scene that puts you there, then the war, home in America and Britain, the
    rest of the world, and what was showing and playing, all from that day's Wikipedia entries. */
function LifeOnThisDay({ story, life }: { story: YearStory; life: DayLife }) {
  if (life.status === "none" || life.status === "idle") return null;
  const head = <p className="text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">Life on this day · {monthDay(story.date)}, {story.year}</p>;
  if (life.status === "loading") return <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4" data-testid="wartime-life-loading" aria-busy="true">
    {head}
    <p className="mt-1.5 text-[14.5px] text-slate-500">Reading the papers for {longDate(story.date)}…</p>
    <div className="mt-3 space-y-2" aria-hidden>{[92, 80, 86, 60].map((w) => <div key={w} className="h-3 animate-pulse rounded bg-slate-200" style={{ width: `${w}%` }} />)}</div>
  </div>;
  if (life.status === "error" || !life.life) return <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
    {head}
    <p className="mt-1.5 text-[14.5px] text-slate-600">This day's life didn't load.</p>
    <button type="button" onClick={life.retry} className="mt-2 inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-3.5 text-[13.5px] font-bold text-slate-700">Try again</button>
  </div>;
  const l = life.life;
  return <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="wartime-life">
    <div className="p-4">
      {head}
      <p className="mt-1.5 text-[20px] font-extrabold leading-snug text-slate-900">{l.headline}</p>
      {l.scene && <p className="mt-3 border-l-[3px] pl-3 text-[15.5px] italic leading-relaxed text-slate-700" style={{ borderColor: RED }}>{l.scene}</p>}
    </div>
    {LIFE_PARTS.map(([k, label]) => {
      const items = l[k] as string[];
      return items.length ? <div key={k} className="border-t border-slate-200 px-4 py-3.5">
        <p className="text-[12.5px] font-bold uppercase tracking-[.08em]" style={{ color: RED }}>{label}</p>
        <ul className="mt-1.5 space-y-1.5">{items.map((x) => <li key={x} className="flex gap-2 text-[14.5px] leading-relaxed text-slate-700"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden />{x}</li>)}</ul>
      </div> : null;
    })}
    <p className="border-t border-slate-200 px-4 py-2.5 text-[12px] text-slate-500">From Wikipedia's <a href={l.source} target="_blank" rel="noreferrer" className="underline">{monthName(+story.date.slice(5, 7))} {story.year}</a> page.</p>
  </div>;
}

/** The day as full-screen slides over its pictures. Everything here is on a photo, so it's fixed white on dark. */
function Reader({ story, level, pics, life, onClose, onDone, onSaveNote }: { story: YearStory; level: Level; pics: Record<string, string>; life: WarDayLife | null; onClose: () => void; onDone: () => void; onSaveNote: (text: string, prompt: string) => void }) {
  const prompt = promptFor(story);
  const tomorrow = storyOf(new Date(Date.UTC(+story.date.slice(0, 4), +story.date.slice(5, 7) - 1, +story.date.slice(8, 10) + 1)).toISOString().slice(0, 10), level);
  type Slide = { kind: "intro" } | { kind: "scene" } | { kind: "life"; label: string; items: string[] } | { kind: "event"; ev: WarEvent; near?: number } | { kind: "ask" } | { kind: "next" };
  const lifeSlides: Slide[] = life ? [...(life.scene ? [{ kind: "scene" as const }] : []), ...LIFE_PARTS.filter(([k]) => k !== "war" && (life[k] as string[]).length).map(([k, label]) => ({ kind: "life" as const, label, items: (life[k] as string[]).slice(0, 4) }))] : [];
  const slides: Slide[] = [{ kind: "intro" }, ...lifeSlides.slice(0, 1), ...(story.events.length ? story.events.map((ev) => ({ kind: "event" as const, ev })) : story.near ? [{ kind: "event" as const, ev: story.near.ev, near: story.near.days }] : []), ...lifeSlides.slice(1), { kind: "ask" }, { kind: "next" }];
  const [i, setI] = useState(0);
  const [note, setNote] = useState("");
  const s = slides[i];
  const go = (n: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + n)));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const lead = s.kind === "event" ? s.ev : story.events[0] ?? story.near?.ev;
  const pic = picOf(pics, lead);
  const dim = { color: "rgba(255,255,255,.85)" };
  return <div className="fixed inset-0 z-[450] flex flex-col" style={{ ...W, background: "#0b0d12" }} role="dialog" aria-modal="true" aria-label={`Relive ${longDate(story.date)}`}>
    <div className="absolute inset-0" style={{ background: COVER[lead?.f ?? "home"] }} aria-hidden />
    {pic && <img src={pic} alt="" className="absolute inset-0 h-full w-full object-cover" />}
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.15) 30%, rgba(0,0,0,.75) 62%, rgba(0,0,0,.92) 100%)" }} aria-hidden />
    <div className="relative flex gap-1 px-3 pt-[max(14px,var(--sat,env(safe-area-inset-top)))]">{slides.map((_, k) => <span key={k} className="h-[3px] flex-1 rounded" style={{ background: k <= i ? "#fff" : "rgba(255,255,255,.35)" }} />)}</div>
    <div className="relative flex items-center justify-between px-4 pt-2">
      <p className="text-[14px] font-semibold" style={W}>{longDate(story.date)} <span className="font-normal" style={dim}>· Day {fmt(story.day)}</span></p>
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center" style={W}><X className="h-5 w-5" /></button>
    </div>
    <div className="relative mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-end px-5 pb-[max(24px,env(safe-area-inset-bottom))]" style={W}>
      {s.kind === "intro" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>{story.weekday} · {story.year}</p>
        <p className="mt-2 text-[48px] font-black leading-none" style={W}>Day {fmt(story.day)}</p>
        <div className="mt-3"><Banner>{story.phase.title}</Banner></div>
        <p className="mt-4 text-[16.5px] leading-relaxed" style={W}>{story.phase.text}</p>
      </>}
      {s.kind === "scene" && life && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Picture it · {monthDay(story.date)}, {story.year}</p>
        <div className="mt-3"><Banner>{life.headline}</Banner></div>
        <p className="mt-4 text-[17px] italic leading-relaxed" style={W}>{life.scene}</p>
      </>}
      {s.kind === "life" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Life on this day</p>
        <div className="mt-3"><Banner>{s.label}</Banner></div>
        <ul className="mt-4 space-y-2.5">{s.items.map((x) => <li key={x} className="flex gap-2.5 text-[16px] leading-relaxed" style={W}><span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-white" aria-hidden />{x}</li>)}</ul>
      </>}
      {s.kind === "event" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>{FRONTS[s.ev.f]}{s.near !== undefined ? ` · ${monthDay(s.ev.d)}, ${ago(s.near)}` : ""}</p>
        <div className="mt-3"><Banner>{s.ev.t}</Banner></div>
        <p className="mt-4 text-[17px] leading-relaxed" style={W}>{s.ev.b}</p>
      </>}
      {s.kind === "ask" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Put yourself there</p>
        <p className="mt-2 text-[24px] font-extrabold leading-snug" style={W}>{prompt}</p>
        <label htmlFor="war-note" className="mt-4 text-[13px] font-semibold" style={dim}>Your answer, for your war journal</label>
        <textarea id="war-note" value={note} onChange={(e) => setNote(e.target.value)} rows={4} className="mt-2 w-full resize-none rounded-2xl p-3 text-[16px] leading-relaxed outline-none" style={{ ...W, background: "rgba(0,0,0,.55)", border: "1px solid rgba(255,255,255,.35)" }} />
        <button type="button" disabled={!note.trim()} onClick={() => { onSaveNote(note.trim(), prompt); setNote(""); go(1); }} className="mt-3 min-h-11 rounded-xl px-4 text-[14px] font-semibold disabled:opacity-40" style={{ ...W, background: "rgba(255,255,255,.18)" }}>Save to my journal</button>
      </>}
      {s.kind === "next" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Tomorrow in {story.year}</p>
        <p className="mt-2 text-[26px] font-extrabold leading-snug" style={W}>{tomorrow?.events[0]?.t ?? (story.next ? `${story.next.days} days until ${story.next.ev.t}` : "The war is over.")}</p>
        {tomorrow?.events[0] && <p className="mt-2 text-[15px]" style={dim}>Come back tomorrow to relive it.</p>}
        <RedButton onClick={onDone} testId="wartime-done" className="mt-5">Done: I relived Day {fmt(story.day)}</RedButton>
      </>}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="Back" className="grid h-12 w-12 place-items-center rounded-2xl disabled:opacity-30" style={{ ...W, border: "1px solid rgba(255,255,255,.45)" }}><ChevronLeft className="h-5 w-5" /></button>
        {i < slides.length - 1 && <button type="button" onClick={() => go(1)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl text-[15px] font-bold" style={{ background: "#ffffff", color: "#0b0d12" }}>Next <ChevronRight className="h-5 w-5" /></button>}
      </div>
    </div>
  </div>;
}

function Fronts({ date, real, level, groups: all, pics, saved, onSave }: { date: string; real: boolean; level: Level; groups: ReturnType<typeof frontsOn>; pics: Record<string, string>; saved: string[]; onSave: (e: WarEvent) => void }) {
  const groups = all.map((g) => ({ ...g, events: real ? g.events.filter((e) => e.d === date) : g.events })).filter((g) => g.events.length);
  if (!groups.length) {
    const s = storyOf(date, level) ?? sameDay(date, level).slice(-1)[0];
    return <div><Empty>Nothing on {monthDay(date)} in the library yet.</Empty>{s && <p className="mt-4 text-[14.5px] leading-relaxed text-slate-700"><b className="text-slate-900">{s.year}: {s.phase.title}.</b> {s.phase.text}</p>}</div>;
  }
  return <div className="grid gap-3 sm:grid-cols-2">
    {groups.flatMap((g) => g.events.map((e) => <div key={e.d + e.t} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <Cover pic={picOf(pics, e)} front={g.front} className="h-36">
        <span className="absolute left-2.5 top-2.5 rounded-lg px-2 py-1 text-[11.5px] font-bold uppercase tracking-wide" style={{ ...W, background: "rgba(0,0,0,.55)" }}>{g.label}</span>
        <button type="button" onClick={() => onSave(e)} aria-label={saved.includes(eventId(e)) ? "Saved" : "Save"} className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full" style={{ ...W, background: "rgba(0,0,0,.5)" }}>{saved.includes(eventId(e)) ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}</button>
        <span className="absolute bottom-2.5 left-3 text-[13px] font-bold" style={W}>{e.d.slice(0, 4)} · Day {fmt(warDay(e.d)!)}</span>
      </Cover>
      <div className="p-3.5">
        <p className="text-[15px] font-bold leading-snug text-slate-900">{e.t}</p>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">{e.b}</p>
      </div>
    </div>))}
  </div>;
}

function Timeline({ at, level, pics }: { at: string; level: Level; pics: Record<string, string> }) {
  const day = warDay(at) ?? 1;
  const ms = milestones(level);
  const nowIdx = ms.findIndex((m) => m.d > at);
  return <div>
    <div className="flex items-baseline gap-2.5"><span className="text-[52px] font-black leading-none text-slate-900">{fmt(day)}</span><span className="text-[15px] text-slate-600">of {fmt(WAR_DAYS)} days · {longDate(at)}</span></div>
    <div className="mt-3 h-3 rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${(day / WAR_DAYS) * 100}%`, background: RED }} /></div>
    <div className="mt-1.5 flex justify-between text-[12px] text-slate-500"><span>Sep 1, 1939</span><span>Sep 2, 1945</span></div>
    <ol className="mt-5">
      {ms.map((m, k) => { const past = m.d <= at, now = k === (nowIdx < 0 ? ms.length : nowIdx) - 1, pic = picOf(pics, m); return <li key={m.d + m.t} className="flex gap-3">
        <div className="flex w-4 flex-col items-center"><span className="mt-4 h-3.5 w-3.5 shrink-0 rounded-full" style={now ? { background: RED, boxShadow: "0 0 0 4px rgba(200,70,59,.3)" } : past ? { background: "#94a3b8" } : { border: "2px solid #94a3b8" }} /><span className="w-0.5 flex-1 bg-slate-200" /></div>
        <div className="mb-2.5 flex flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2.5">
          {pic ? <img src={pic} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-xl" style={{ background: COVER[m.f] }} aria-hidden />}
          <div className="min-w-0 flex-1"><p className={`text-[15px] leading-snug ${now ? "font-extrabold" : past ? "font-semibold text-slate-600" : "font-semibold text-slate-900"}`} style={now ? { color: RED } : undefined}>{now ? "You are here: " : ""}{m.t}</p><p className="text-[12.5px] text-slate-500">{monthDay(m.d)}, {m.d.slice(0, 4)} · Day {fmt(warDay(m.d)!)}{!past ? ` · in ${fmt(warDay(m.d)! - day)} days` : ""}</p></div>
        </div>
      </li>; })}
    </ol>
  </div>;
}

function Calendar({ relived, today, level }: { relived: string[]; today: string; level: Level }) {
  const [ym, setYm] = useState(today.slice(0, 7));
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const set = new Set(relived);
  const big = new Set(turningPoints(m, level).map((e) => +e.d.slice(8, 10)));
  const shift = (n: number) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); setYm(d.toISOString().slice(0, 7)); };
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, k) => k + 1)];
  const nav = "grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700";
  return <div>
    <div className="flex items-center justify-between">
      <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className={nav}><ChevronLeft className="h-5 w-5" /></button>
      <p className="text-[20px] font-extrabold text-slate-900">{monthName(m)} {y}</p>
      <button type="button" onClick={() => shift(1)} aria-label="Next month" className={nav}><ChevronRight className="h-5 w-5" /></button>
    </div>
    <p className="mt-2 text-center text-[13.5px] font-bold" style={{ color: RED }}>{streak(relived, today)} days in a row · {relived.length} relived in all</p>
    <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[12px] font-semibold text-slate-500">{["S", "M", "T", "W", "T", "F", "S"].map((d, k) => <span key={k}>{d}</span>)}</div>
    <div className="mt-1.5 grid grid-cols-7 gap-1.5">
      {cells.map((n, k) => { if (!n) return <span key={k} />; const d = `${ym}-${String(n).padStart(2, "0")}`; const done = set.has(d), isToday = d === today;
        return <div key={k} className={`flex h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[14px] font-semibold ${isToday || done ? "" : d > today ? "border border-dashed border-slate-300 text-slate-400" : "border border-slate-200 bg-white text-slate-600"}`}
          style={isToday ? { ...W, background: RED } : done ? { background: "rgba(200,70,59,.18)", color: RED } : undefined} aria-label={`${monthName(m)} ${n}${done ? ", relived" : ""}`}>
          {n}<span className="h-1.5 w-1.5 rounded-full" style={{ background: big.has(n) ? (isToday ? "#fff" : "#d97706") : "transparent" }} />
        </div>; })}
    </div>
    <Label>Turning points in {monthName(m)}</Label>
    {turningPoints(m, level).length ? <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white">{turningPoints(m, level).map((e) => <li key={e.d + e.t} className="flex gap-3 border-b border-slate-200 px-3.5 py-2.5 last:border-0"><span className="w-[58px] shrink-0 text-[14px] font-extrabold" style={{ color: RED }}>{monthDay(e.d).replace(/^(\w{3})\w*/, "$1")}</span><span className="text-[14px] leading-snug text-slate-800">{e.d.slice(0, 4)} · {e.t}</span></li>)}</ul> : <p className="text-[14px] text-slate-500">No turning points fell in {monthName(m)}.</p>}
  </div>;
}

function Journal({ p, onDelete }: { p: WarProfile; onDelete: (id: string) => void }) {
  if (!p.journal.length) return <Empty>When you relive a day, the last question asks what you'd have done. Your answers are kept here.</Empty>;
  return <ul className="space-y-3">{[...p.journal].reverse().map((j) => <li key={j.id} className="rounded-2xl border border-slate-200 bg-white p-4">
    <div className="flex items-start justify-between gap-2"><p className="text-[12.5px] font-bold" style={{ color: RED }}>{longDate(j.war)} · Day {fmt(warDay(j.war) ?? 0)}</p><button type="button" onClick={() => onDelete(j.id)} aria-label="Delete" className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button></div>
    {j.prompt && <p className="mt-1 text-[13.5px] text-slate-500">{j.prompt}</p>}
    <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{j.text}</p>
  </li>)}</ul>;
}

const TIMES: [string, string][] = [["", "Off"], ["07:00", "7:00 AM"], ["12:00", "Noon"], ["20:30", "8:30 PM"]];
function Choices<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <div className="flex flex-wrap gap-2">{options.map(([v, label]) => <div key={v || "off"} className="min-w-[30%] flex-1"><Pill wide on={value === v} onClick={() => onPick(v)}>{label}</Pill></div>)}</div>;
}
function ModeCards({ mode, onPick }: { mode: Mode; onPick: (m: Mode) => void }) {
  const opts: [Mode, string, string][] = [["date", "Same date, every year", "On November 29, see what happened on November 29 in 1939, 1940, 1941 and on."], ["real", "Real time, from day 1", "Start on September 1, 1939 and live the war one day at a time, for six years."]];
  return <div className="space-y-2">{opts.map(([v, t, b]) => <button key={v} type="button" onClick={() => onPick(v)} aria-pressed={mode === v} className="block w-full rounded-2xl border bg-white p-4 text-left" style={{ borderColor: mode === v ? RED : undefined, borderWidth: mode === v ? 2 : 1 }}><span className="block text-[15px] font-bold text-slate-900">{t}</span><span className="mt-1 block text-[13.5px] leading-relaxed text-slate-600">{b}</span></button>)}</div>;
}

function Setup({ p, today, onDone }: { p: WarProfile; today: string; onDone: (patch: Partial<WarProfile>) => void }) {
  const [mode, setMode] = useState<Mode>(p.mode);
  const [level, setLevel] = useState<Level>(p.level);
  const [time, setTime] = useState(p.time || "07:00");
  return <div>
    <h1 className="text-[30px] font-extrabold leading-tight text-slate-900">Relive World War II</h1>
    <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{fmt(WAR_DAYS)} days, told on the date they happened. Today, {monthDay(today)}, in every year of the war.</p>
    <Label>How to follow it</Label><ModeCards mode={mode} onPick={setMode} />
    <Label>How much detail</Label><Choices value={level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={setLevel} />
    <Label>Send me the day's story at</Label><Choices value={time} options={TIMES} onPick={setTime} />
    <RedButton onClick={() => onDone({ mode, level, time, start: mode === "real" ? today : p.start || today })} testId="wartime-start" className="mt-6">{mode === "date" ? `Start with ${monthDay(today)}` : "Start on Day 1"}</RedButton>
  </div>;
}

function SettingsSheet({ p, today, onClose, onMode, onLevel, onTime, canRemind }: { p: WarProfile; today: string; onClose: () => void; onMode: (m: Mode, start?: string) => void; onLevel: (l: Level) => void; onTime: (t: string) => void; canRemind: boolean }) {
  const plain = "min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] font-semibold text-slate-700";
  return <div className="fixed inset-0 kb-sheet z-[440] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
    <div className="max-h-[88dvh] w-full max-w-[520px] overflow-y-auto rounded-t-[26px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[26px]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Wartime settings">
      <div className="flex items-center justify-between"><h2 className="text-[22px] font-extrabold text-slate-900">Wartime settings</h2><button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700"><X className="h-5 w-5" /></button></div>
      <Label>How to follow it</Label><ModeCards mode={p.mode} onPick={(m) => onMode(m, m === "real" && !p.start ? today : undefined)} />
      {p.mode === "real" && <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMode("real", today)} className={plain}>Start over at Day 1 today</button>
        <button type="button" onClick={() => onMode("real", startFor(`1939-${today.slice(5)}` >= "1939-09-01" ? `1939-${today.slice(5)}` : `1940-${today.slice(5)}`, today))} className={plain}>Match today's date</button>
      </div>}
      <Label>How much detail</Label><Choices value={p.level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={onLevel} />
      <Label>Send me the day's story at</Label>
      {canRemind ? <Choices value={p.time} options={TIMES} onPick={onTime} /> : <p className="text-[13.5px] text-slate-500">Reminders come from your hub's daily list.</p>}
      <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500">It's added to Today in your list as "Relive today in the war" and ticks itself off when you read the day's story. Tapping the notification opens it here.</p>
    </div>
  </div>;
}
