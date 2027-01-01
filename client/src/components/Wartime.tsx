// The History plugins (shared/warList.ts): World War II (LifeHub and FamilyHub section "wartime", WorkHub tab "wartime"),
// World War I ("ww1"), the Civil War ("civilwar"), the Korean War ("koreanwar") and the Vietnam War ("vietnamwar"), one
// screen for all of them: `war` says which. Relive the war on the same day it happened. Today, the same date in every
// year of the war, told as a story you tap through; or day-by-day mode, starting on Day 1 regardless of today's date.
// Every front on this date, where it falls in the war, a calendar of the days you've relived, and a journal. The day's
// reminder is a check-in in the hub's daily list (shared/wartime.ts withWarCheckin), so it reminds, sits in Today and
// ticks itself off when the story is read. The profile is kept on this device and on the account (server/wartime.ts),
// each war its own, so every device and hub share it.
// Photos: every story, slide and card has its own real photo from Wikimedia Commons (shared/warPhotos.ts), looked up by
// the server (server/wartimePhotos.ts) and credited on the photo. Never an AI picture; with no real one, a plain card.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, CalendarDays, ChevronLeft, ChevronRight, Flag, Globe2, NotebookPen, Settings2, Swords, Trash2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import type { DailySettings } from "@shared/dailySettings";
import { cleanWarProfile, mergeWarProfiles, newWarProfile, streak, tickWarCheckin, withWarCheckin, type Mode, type WarProfile } from "@shared/wartime";
import { addDays, eventId, fmt, longDate, monthDay, monthName, shortDate, type Level, type War, type WarEvent, type YearStory } from "@shared/warEngine";
import { firstYearOf, realTimeLine, type WarId } from "@shared/warList";
import { warDef, type WarDef } from "@shared/wars";
import { photoCredit, textKey, type WarPhoto } from "@shared/warPhotos";

type Props = {
  say: (m: string) => void; token?: string | null; userId?: number; today: string;
  /** Which war (World War II if left out). */
  war?: WarId;
  /** The hub's daily check-ins, for the day's reminder (LifeHub/FamilyHub `family.daily`, WorkHub `workspace.daily`). */
  daily?: DailySettings; setDaily?: (fn: (d: DailySettings | undefined) => DailySettings) => void;
};
type Tab = "today" | "fronts" | "timeline" | "calendar" | "journal";
/** World War II's covers by front; the other wars take theirs from PALETTE in the order of their fronts. */
const WW2_COVER: Record<string, string> = {
  west: "linear-gradient(180deg,#9fb6cc,#4d6a86 55%,#1c2a3a)", east: "linear-gradient(180deg,#e3e8ee,#9aa7b4 55%,#3b4652)",
  med: "linear-gradient(180deg,#f3d9a8,#c99a5c 55%,#5a3d1e)", pacific: "linear-gradient(180deg,#5fb3a6,#1f5f68 55%,#0c2a33)",
  sea: "linear-gradient(180deg,#3d6c94,#173a5a 55%,#07182a)", home: "linear-gradient(180deg,#efe3cf,#bca27c 55%,#5d4a32)",
  leaders: "linear-gradient(180deg,#c9a45a,#6b5a3a 55%,#2c2a3a)", holocaust: "linear-gradient(180deg,#5b5f66,#2e3137 55%,#121316)",
};
const PALETTE = [WW2_COVER.west, WW2_COVER.east, WW2_COVER.med, WW2_COVER.pacific, WW2_COVER.sea, WW2_COVER.home, WW2_COVER.leaders, WW2_COVER.holocaust];
const coverOf = (d: WarDef, front?: string) => {
  if (!front) return PALETTE[5];
  if (d.id === "ww2") return WW2_COVER[front] ?? PALETTE[5];
  const i = Object.keys(d.engine.FRONTS).indexOf(front);
  return PALETTE[(i < 0 ? 5 : i) % PALETTE.length];
};
const KEY = (war: WarId, uid?: number) => (war === "ww2" ? `arise-wartime:${uid ?? "me"}` : `arise-wartime:${war}:${uid ?? "me"}`);
const readLocal = (war: WarId, uid?: number) => { try { const v = localStorage.getItem(KEY(war, uid)); return v ? cleanWarProfile(JSON.parse(v)) : null; } catch { return null; } };
const warQuery = (war: WarId) => (war === "ww2" ? "" : `war=${war}`);
const ago = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days earlier`);
const until = (s: YearStory) => s.next ? `${s.next.days === 1 ? "1 day" : `${s.next.days} days`} before ${s.next.ev.t}` : "";
const uid = () => Math.random().toString(36).slice(2, 12);
/** "Day 821", or "Before the war" / "After the war" for a story from the road to war or the peace. */
const dayOf = (E: War, date: string) => E.dayLabel(date);

/* ---------------- photos ---------------- */

/** What a photo is wanted for: a story (by its id), or one line of the day's life on its date. */
type PhotoWant = { key: string; id: string } | { key: string; text: string; date: string } | { key: string; phase: string; date: string };
const wantEvent = (ev?: WarEvent | null): PhotoWant | null => (ev ? { key: `ev:${eventId(ev)}`, id: eventId(ev) } : null);
const wantText = (text: string | undefined, date: string): PhotoWant | null => (text && text.trim().length >= 8 ? { key: `tx:${date}:${textKey(text)}`, text: text.slice(0, 300), date } : null);
/** The stretch of the war a day is in (The Phoney War), for days with no story of their own. */
const wantPhase = (story?: { phase?: { title: string }; date: string } | null): PhotoWant | null => (story?.phase?.title ? { key: `ph:${textKey(story.phase.title)}`, phase: story.phase.title, date: story.date } : null);
/** Photos found, kept on this device: a photo, null for "none real", missing while it's being looked up. */
type Photos = Record<string, WarPhoto | null>;
const PHOTO_KEY = (war: WarId) => `arise-war-photos:v1:${war}`;
const photoCache = new Map<WarId, Photos>();
const cacheOf = (war: WarId): Photos => {
  let c = photoCache.get(war);
  if (!c) { try { c = JSON.parse(localStorage.getItem(PHOTO_KEY(war)) || "{}") as Photos; } catch { c = {}; } photoCache.set(war, c!); }
  return c!;
};
const keepPhotos = (war: WarId) => {
  const c = cacheOf(war), keys = Object.keys(c);
  if (keys.length > 800) for (const k of keys.slice(0, keys.length - 800)) delete c[k];
  try { localStorage.setItem(PHOTO_KEY(war), JSON.stringify(c)); } catch { /* this visit only */ }
};
const asking = new Set<string>();
/** Every screen showing photos hears when any of them arrive (the Today card and the story can ask for the same one). */
const listeners = new Set<() => void>();
function usePhotos(war: WarId, token: string | null | undefined, wants: (PhotoWant | null | undefined)[]): Photos {
  const [, setTick] = useState(0);
  useEffect(() => { const hear = () => setTick((n) => n + 1); listeners.add(hear); return () => { listeners.delete(hear); }; }, []);
  const cache = cacheOf(war);
  const need = [...new Map(wants.filter((w): w is PhotoWant => !!w && !(w.key in cache) && !asking.has(`${war}|${w.key}`)).map((w) => [w.key, w])).values()].slice(0, 48);
  const sig = need.map((w) => w.key).join("|");
  useEffect(() => {
    if (!need.length || !token) return;
    for (const w of need) asking.add(`${war}|${w.key}`);
    const batches: PhotoWant[][] = [];
    for (let i = 0; i < need.length; i += 16) batches.push(need.slice(i, i + 16));
    void Promise.all(batches.map((items) => fetch(`${API_BASE}/api/wartime/photos`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ war, items }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        const got: Photos = b?.photos && typeof b.photos === "object" ? b.photos : {};
        // Only what the server answered is kept: an item it couldn't look up is asked again next time.
        for (const w of items) if (w.key in got) cache[w.key] = got[w.key] && typeof got[w.key]!.src === "string" ? got[w.key] : null;
      })
      .catch(() => {})
      .finally(() => { for (const w of items) asking.delete(`${war}|${w.key}`); })))
      .then(() => { keepPhotos(war); for (const hear of listeners) hear(); });
  }, [sig, token, war]); // eslint-disable-line react-hooks/exhaustive-deps
  return cache;
}
const photoFor = (photos: Photos, w: PhotoWant | null | undefined): WarPhoto | null | undefined => (w ? photos[w.key] : null);
/** The first real photo among several wants, best first (a slide's own, then the day's story, then the stretch of
 *  the war), so no slide is left without a picture when its own search found none (the owner, Jan 1, 2027: "pics
 *  aren't showing"). undefined while the best one is still being looked up. */
const firstPhoto = (photos: Photos, ...wants: (PhotoWant | null | undefined)[]): WarPhoto | null | undefined => {
  for (const w of wants) { if (!w) continue; const p = photos[w.key]; if (p === undefined) return undefined; if (p) return p; }
  return null;
};

/** Who took a photo and its license, small on the photo, linking to its page on Commons. */
function Credit({ photo, className = "" }: { photo: WarPhoto; className?: string }) {
  return <a href={photo.page} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className={`block max-w-[70%] truncate rounded px-1.5 py-0.5 text-[10px] leading-tight ${className}`} style={{ color: "rgba(255,255,255,.88)", background: "rgba(0,0,0,.45)" }} data-testid="war-photo-credit">{photoCredit(photo)}</a>;
}
/** A photo with its cover color behind it (shown while it loads, and instead of it when there's no real one), darkened
 *  at the bottom so white words on it always read. */
function Cover({ photo, cover, className, children }: { photo: WarPhoto | null | undefined; cover: string; className: string; children?: ReactNode }) {
  // Faded in once it has loaded; one that fails to load leaves the plain cover.
  const [shown, setShown] = useState("");
  const src = photo?.src ?? "";
  return <div className={`relative overflow-hidden ${className}`} style={{ background: cover }} aria-busy={photo === undefined || undefined}>
    {photo && <img src={src} alt="" loading="lazy" ref={(el) => { if (el?.complete && el.naturalWidth && shown !== src) setShown(src); }} onLoad={() => setShown(src)} className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500" style={{ opacity: shown === src ? 1 : 0 }} />}
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,.55) 100%)" }} aria-hidden />
    {children}
    {photo && <div className="absolute bottom-1 right-1.5 flex justify-end">{<Credit photo={photo} />}</div>}
  </div>;
}
/** White words that stay white in every look and in night mode (the looks recolor text-white). */
const W = { color: "#ffffff" } as const;

function useWarProfile(war: WarId, token: string | null | undefined, userId: number | undefined, today: string) {
  const [profile, setProfile] = useState<WarProfile>(() => readLocal(war, userId) ?? newWarProfile(today));
  const ref = useRef(profile);
  ref.current = profile;
  const auth = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : undefined), [token]);
  const q = warQuery(war);
  useEffect(() => {
    if (!auth) return;
    let live = true;
    fetch(`${API_BASE}/api/wartime/profile${q ? `?${q}` : ""}`, { headers: auth }).then((r) => (r.ok ? r.json() : null)).then((b) => {
      if (live && b?.profile) setProfile((mine) => mergeWarProfiles(mine, cleanWarProfile(b.profile)));
    }).catch(() => {});
    return () => { live = false; };
  }, [auth, q]);
  const timer = useRef<number>();
  useEffect(() => {
    try { localStorage.setItem(KEY(war, userId), JSON.stringify(profile)); } catch { /* this visit only */ }
    if (!auth) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      void fetch(`${API_BASE}/api/wartime/profile${q ? `?${q}` : ""}`, { method: "PUT", keepalive: true, headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ war, profile: ref.current }) }).catch(() => {});
    }, 800);
  }, [profile, auth, userId, war, q]);
  const update = useCallback((fn: (p: WarProfile) => WarProfile) => setProfile((p) => cleanWarProfile(fn(p))), []);
  return [profile, update] as const;
}

/* Life on this day (server/wartimeDay.ts): the day as it was lived around the world, written from Wikipedia's month
   page for that day. Kept on this device once loaded, so a day opens instantly the next time. Only for a day of the
   war itself. */
export type WarDayLife = { date: string; headline: string; war: string[]; america: string[]; britain: string[]; world: string[]; culture: string[]; scene: string; source: string };
const LIFE_KEY = "arise-wartime-life:v1";
const lifeCache: Record<string, WarDayLife> = (() => { try { return JSON.parse(localStorage.getItem(LIFE_KEY) || "{}"); } catch { return {}; } })();
function useDayLife(war: WarId, date: string | undefined, level: Level, token: string | null | undefined) {
  const key = war === "ww2" ? `${level}:${date}` : `${war}:${level}:${date}`;
  const [state, setState] = useState<{ key: string; life: WarDayLife | null; status: "idle" | "loading" | "done" | "none" | "error" }>({ key: "", life: null, status: "idle" });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!date) { setState({ key, life: null, status: "none" }); return; }
    if (lifeCache[key]) { setState({ key, life: lifeCache[key], status: "done" }); return; }
    if (!token) { setState({ key, life: null, status: "none" }); return; }
    let live = true;
    setState({ key, life: null, status: "loading" });
    fetch(`${API_BASE}/api/wartime/day?date=${date}&level=${level}${war === "ww2" ? "" : `&war=${war}`}`, { headers: { Authorization: `Bearer ${token}` } })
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
  const now = state.key === key ? state : { key, life: lifeCache[key] ?? null, status: !date ? "none" as const : lifeCache[key] ? "done" as const : "loading" as const };
  return { ...now, retry: () => setTries((n) => n + 1) };
}
type DayLife = ReturnType<typeof useDayLife>;
export const LIFE_PARTS: [keyof WarDayLife, string][] = [["war", "The war today"], ["america", "At home in America"], ["britain", "In Britain"], ["world", "Around the world"], ["culture", "At the pictures, on the radio"]];
/** A war's accent with some see-through ("#c8463b" at .3). */
const tint = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;

/** One war's page; a different war is a page of its own (its own profile, photos and place), never this one reused. */
export default function Wartime(props: Props) {
  return <WarPage key={props.war ?? "ww2"} {...props} />;
}

function WarPage({ say, token, userId, today, daily, setDaily, war = "ww2" }: Props) {
  const d = useMemo(() => warDef(war), [war]);
  const E = d.engine;
  const RED = d.color;
  const [p, update] = useWarProfile(war, token, userId, today);
  const [tab, setTab] = useState<Tab>("today");
  const [settings, setSettings] = useState(false);
  const [view, setView] = useState(today);
  const [year, setYear] = useState<number | null>(null);
  const [reading, setReading] = useState<YearStory | null>(null);
  useEffect(() => { setView(today); setYear(null); }, [today]);

  const level: Level = p.level;
  const real = p.mode === "real";
  const realDate = real ? E.realTimeDate(p.start || today, today) : "";
  const stories = useMemo(() => (real ? [] : E.sameDay(view, level)), [E, real, view, level]);
  const story = real ? E.storyOf(realDate, level) : stories.find((s) => s.year === (year ?? E.bestYear(stories))) ?? stories[0] ?? null;
  const relivedToday = p.relived.includes(today);
  const fronts = useMemo(() => E.frontsOn(real ? realDate : view, level), [E, real, realDate, view, level]);
  const life = useDayLife(war, story?.span === "war" ? story.date : undefined, level, token);
  const lead = story ? story.events[0] ?? story.near?.ev : undefined;
  // The day's life (the loader's .life once it has arrived); any list may be missing, so each is read with care.
  const dayLife = life.life;
  const lifeWants = story && dayLife ? [(dayLife.war ?? [])[0] ?? dayLife.headline, ...LIFE_PARTS.map(([k]) => ((dayLife[k] as string[] | undefined) ?? [])[0])].map((t) => wantText(t, story.date)) : [];
  const photos = usePhotos(war, token, [wantEvent(lead), wantPhase(story), ...lifeWants, ...(story?.events ?? []).map(wantEvent), ...stories.map((x) => wantEvent(x.events[0] ?? x.near?.ev)),
    ...(tab === "fronts" ? fronts.flatMap((g) => g.events.map(wantEvent)) : []), ...(tab === "timeline" ? E.milestones(level).map(wantEvent) : [])]);

  const setSettingsP = (patch: Partial<WarProfile>) => update((x) => ({ ...x, ...patch, setAt: Date.now() }));
  const setTime = (time: string) => { setSettingsP({ time }); setDaily?.((x) => withWarCheckin(x, time, d)); };
  const finished = (s: YearStory) => {
    update((x) => ({ ...x, relived: [...x.relived, today] }));
    if (setDaily) setDaily((x) => tickWarCheckin(x, today, d) ?? (x as DailySettings));
    say(`${s.span === "war" ? dayOf(E, s.date) : monthDay(s.date) + ", " + s.year} relived.`);
  };
  const toggleSave = (ev: WarEvent) => { const id = eventId(ev); update((x) => ({ ...x, saved: x.saved.includes(id) ? x.saved.filter((y) => y !== id) : [...x.saved, id] })); };
  const ctx: Ctx = { d, E, RED, photos };

  if (!p.ready) return <Shell><Setup c={ctx} p={p} today={today} onDone={(patch) => { setSettingsP({ ...patch, ready: true }); if (patch.time) setDaily?.((x) => withWarCheckin(x, patch.time!, d)); }} /></Shell>;

  const tabs: [Tab, string, ReactNode][] = [["today", "Today", <Swords key="t" className="h-4 w-4" />], ["fronts", "Every front", <Globe2 key="f" className="h-4 w-4" />], ["timeline", "Timeline", <Flag key="l" className="h-4 w-4" />], ["calendar", "Calendar", <CalendarDays key="c" className="h-4 w-4" />], ["journal", "Journal", <NotebookPen key="j" className="h-4 w-4" />]];
  return (
    <Shell>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">{real ? `Day by day · ${dayOf(E, realDate)} of ${fmt(E.DAYS)}` : view === today ? `${d.short.replace(/^the /, "The ")}, today` : "Any day"}</p>
          <h1 className="mt-1 text-[30px] font-extrabold leading-[1.08] text-slate-900">{real ? longDate(realDate) : <>{monthDay(view)}<br />during the war</>}</h1>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {!real && <label className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full border border-slate-200 bg-white text-slate-700" title="Go to any day">
            <CalendarDays className="h-[18px] w-[18px]" aria-hidden />
            <span className="sr-only">Go to any day</span>
            <input type="date" value={view} onChange={(e) => { if (e.target.value) { setView(e.target.value); setYear(null); setTab("today"); } }} className="absolute inset-0 cursor-pointer opacity-0" data-testid="wartime-any-day" />
          </label>}
          <button type="button" onClick={() => setSettings(true)} aria-label={`${d.name} settings`} className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700"><Settings2 className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
      {!real && view !== today && <button type="button" onClick={() => { setView(today); setYear(null); }} className="mt-2 inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3 text-[13px] font-semibold text-slate-700">Back to today, {monthDay(today)}</button>}

      <div className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist" aria-label={d.name}>
        {tabs.map(([id, label, icon]) => <Pill c={ctx} key={id} on={tab === id} onClick={() => setTab(id)} role="tab">{icon}{label}</Pill>)}
      </div>

      <div className="mt-4">
        {tab === "today" && (story ? <TodayTab c={ctx} real={real} stories={stories} story={story} pick={setYear} onJump={(warDate) => setSettingsP({ start: E.startFor(warDate, today) })} relived={relivedToday} saved={p.saved} onRead={() => setReading(story)} onSave={toggleSave} p={p} today={today} life={life} /> : <Empty>No war day here.</Empty>)}
        {tab === "fronts" && <Fronts c={ctx} date={real ? realDate : view} real={real} level={level} groups={fronts} saved={p.saved} onSave={toggleSave} />}
        {tab === "timeline" && <Timeline c={ctx} at={story?.date || realDate || E.START} level={level} />}
        {tab === "calendar" && <Calendar c={ctx} relived={p.relived} today={today} level={level} />}
        {tab === "journal" && <Journal c={ctx} p={p} onDelete={(id) => update((x) => ({ ...x, gone: [...x.gone, id], journal: x.journal.filter((j) => j.id !== id) }))} />}
      </div>

      {reading && <Reader c={ctx} token={token} story={reading} level={level} life={life.life?.date === reading.date ? life.life : null} onClose={() => setReading(null)}
        onSaveNote={(text, prompt) => { update((x) => ({ ...x, journal: [...x.journal, { id: uid(), war: reading.date, prompt, text, at: Date.now() }] })); say("Saved to your war journal."); }}
        onDone={() => { finished(reading); setReading(null); }} />}
      {settings && <SettingsSheet c={ctx} p={p} today={today} onClose={() => setSettings(false)} onMode={(mode, start) => setSettingsP({ mode, ...(start ? { start } : {}) })} onLevel={(lv) => setSettingsP({ level: lv })} onTime={setTime} canRemind={!!setDaily} />}
    </Shell>
  );
}

/** What every part of the page needs: the war, its engine, its color and the photos found. */
type Ctx = { d: WarDef; E: War; RED: string; photos: Photos };

// The page uses the app's own colors (white cards, slate words), which light mode, night mode and every look
// restyle together. Only words on pictures are fixed white (style W), so they read on any photo.
function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[720px] pb-8 pt-2" data-testid="wartime">{children}</div>;
}
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-[15px] text-slate-600">{children}</p>;
const Label = ({ children }: { children: ReactNode }) => <p className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-[.08em] text-slate-500">{children}</p>;
function Banner({ c, children }: { c: Ctx; children: ReactNode }) {
  return <span className="inline-block px-3.5 pb-1.5 pt-1 text-[21px] font-extrabold leading-tight sm:text-[24px]" style={{ ...W, background: c.RED }}>{children}</span>;
}
function Pill({ c, on, onClick, children, role, wide, tight }: { c: Ctx; on: boolean; onClick: () => void; children: ReactNode; role?: string; wide?: boolean; tight?: boolean }) {
  return <button type="button" role={role} aria-selected={role === "tab" ? on : undefined} aria-pressed={role ? undefined : on} onClick={onClick}
    className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full ${tight ? "px-1" : "px-3.5"} text-[13.5px] font-bold ${wide ? "w-full" : ""} ${on ? "" : "border border-slate-200 bg-white text-slate-700"}`}
    style={on ? { ...W, background: c.RED } : undefined}>{children}</button>;
}
const RedButton = ({ c, onClick, children, testId, className = "" }: { c: Ctx; onClick: () => void; children: ReactNode; testId?: string; className?: string }) =>
  <button type="button" onClick={onClick} data-testid={testId} className={`min-h-12 w-full rounded-2xl text-[15.5px] font-bold ${className}`} style={{ ...W, background: c.RED }}>{children}</button>;

function TodayTab({ c, real, stories, story, pick, onJump, relived, saved, onRead, onSave, p, today, life }: { c: Ctx; real: boolean; stories: YearStory[]; story: YearStory; pick: (y: number) => void; onJump: (warDate: string) => void; relived: boolean; saved: string[]; onRead: () => void; onSave: (e: WarEvent) => void; p: WarProfile; today: string; life: DayLife }) {
  const { E, RED } = c;
  const ev = story.events[0];
  const lead = ev ?? story.near?.ev;
  const s = streak(p.relived, today);
  const wDay = E.warDay(story.date) ?? 1;
  // Up to seven years fit in a row; a longer war (Vietnam's twenty) scrolls.
  const many = stories.length > 7;
  return <div>
    {!real ? <div className={`flex gap-1.5 ${many ? "-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" : ""}`} role="group" aria-label="Year">
      {stories.map((x) => <div key={x.year} className={many ? "shrink-0" : "flex-1"}><Pill c={c} wide={!many} tight={!many} on={x.year === story.year} onClick={() => pick(x.year)}>{x.year}</Pill></div>)}
    </div> : <div className="flex items-center justify-between gap-2" role="group" aria-label="Day of the war">
      <button type="button" disabled={wDay <= 1} onClick={() => onJump(addDays(story.date, -1))} className="inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-[13.5px] font-bold text-slate-700 disabled:opacity-40"><ChevronLeft className="h-4 w-4" aria-hidden />{wDay <= 1 ? "Prev" : `Day ${fmt(wDay - 1)}`}</button>
      <span className="text-[13px] font-bold text-slate-600">Day {fmt(wDay)} of {fmt(E.DAYS)}</span>
      <button type="button" disabled={wDay >= E.DAYS} onClick={() => onJump(addDays(story.date, 1))} className="inline-flex min-h-10 items-center gap-1 rounded-full border border-slate-200 bg-white px-3.5 text-[13.5px] font-bold text-slate-700 disabled:opacity-40">{wDay >= E.DAYS ? "End" : `Day ${fmt(wDay + 1)}`}<ChevronRight className="h-4 w-4" aria-hidden /></button>
    </div>}
    <div className="mt-4 overflow-hidden rounded-[20px] border border-slate-200 bg-white">
      <Cover photo={firstPhoto(c.photos, wantEvent(lead), wantPhase(story))} cover={coverOf(c.d, lead?.f)} className="h-[230px]">
        <span className="absolute left-3.5 top-3.5 rounded-full px-3 py-1 text-[13px] font-semibold" style={{ ...W, background: "rgba(0,0,0,.55)" }}>{story.weekday}, {monthDay(story.date)}, {story.year} · {dayOf(E, story.date)}</span>
        {ev && <button type="button" onClick={() => onSave(ev)} aria-label={saved.includes(eventId(ev)) ? "Saved" : "Save"} className="absolute right-2.5 top-2.5 grid h-11 w-11 place-items-center rounded-full" style={{ ...W, background: "rgba(0,0,0,.5)" }}>{saved.includes(eventId(ev)) ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</button>}
        <div className="absolute bottom-6 left-0 right-6"><Banner c={c}>{ev ? ev.t : story.phase.title}</Banner></div>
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
    <RedButton c={c} onClick={onRead} testId="wartime-relive" className="mt-4">{relived ? "Relive it again" : "Relive this day"}</RedButton>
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
      {l.scene && <p className="mt-3 border-l-[3px] border-slate-300 pl-3 text-[15.5px] italic leading-relaxed text-slate-700">{l.scene}</p>}
    </div>
    {LIFE_PARTS.map(([k, label]) => {
      const items = l[k] as string[];
      return items.length ? <div key={k} className="border-t border-slate-200 px-4 py-3.5">
        <p className="text-[12.5px] font-bold uppercase tracking-[.08em] text-slate-600">{label}</p>
        <ul className="mt-1.5 space-y-1.5">{items.map((x) => <li key={x} className="flex gap-2 text-[14.5px] leading-relaxed text-slate-700"><span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden />{x}</li>)}</ul>
      </div> : null;
    })}
    <p className="border-t border-slate-200 px-4 py-2.5 text-[12px] text-slate-500">From Wikipedia's <a href={l.source} target="_blank" rel="noreferrer" className="underline">{monthName(+story.date.slice(5, 7))} {story.year}</a> page.</p>
  </div>;
}

/** The day as full-screen slides, each over its own photo: the story's for a story, the line's for a line of the day's
 *  life. Everything here is on a photo, so it's fixed white on dark. */
function Reader({ c, token, story, level, life, onClose, onDone, onSaveNote }: { c: Ctx; token: string | null | undefined; story: YearStory; level: Level; life: WarDayLife | null; onClose: () => void; onDone: () => void; onSaveNote: (text: string, prompt: string) => void }) {
  const { d, E } = c;
  const prompt = E.promptFor(story);
  const tomorrow = E.storyOf(new Date(Date.UTC(+story.date.slice(0, 4), +story.date.slice(5, 7) - 1, +story.date.slice(8, 10) + 1)).toISOString().slice(0, 10), level);
  type Slide = ({ kind: "intro" } | { kind: "scene" } | { kind: "life"; label: string; items: string[] } | { kind: "event"; ev: WarEvent; near?: number } | { kind: "ask" } | { kind: "next" }) & { photo: PhotoWant | null };
  const lead = story.events[0] ?? story.near?.ev;
  const coming = tomorrow?.events[0] ?? story.next?.ev;
  const slides: Slide[] = useMemo(() => {
    const lifeSlides: Slide[] = life ? [
      ...(life.scene ? [{ kind: "scene" as const, photo: wantText((life.war ?? [])[0] ?? life.headline, story.date) ?? wantEvent(lead) }] : []),
      ...LIFE_PARTS.filter(([k]) => k !== "war" && ((life[k] as string[] | undefined) ?? []).length).map(([k, label]) => { const items = ((life[k] as string[] | undefined) ?? []).slice(0, 4); return { kind: "life" as const, label, items, photo: wantText(items[0], story.date) }; }),
    ] : [];
    return [{ kind: "intro", photo: wantEvent(lead) }, ...lifeSlides.slice(0, 1),
      ...(story.events.length ? story.events.map((ev) => ({ kind: "event" as const, ev, photo: wantEvent(ev) })) : story.near ? [{ kind: "event" as const, ev: story.near.ev, near: story.near.days, photo: wantEvent(story.near.ev) }] : []),
      ...lifeSlides.slice(1), { kind: "ask", photo: wantEvent(lead) }, { kind: "next", photo: wantEvent(coming) }];
  }, [story, life, level]); // eslint-disable-line react-hooks/exhaustive-deps
  const photos = usePhotos(d.id, token, [...slides.map((x) => x.photo), wantEvent(lead), wantPhase(story)]);
  const [i, setI] = useState(0);
  const [note, setNote] = useState("");
  const s = slides[Math.min(i, slides.length - 1)];
  const go = (n: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + n)));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const front = s.kind === "event" ? s.ev.f : s.kind === "next" ? coming?.f : lead?.f;
  const photo = firstPhoto(photos, s.photo, wantEvent(lead), wantPhase(story));
  const [loaded, setLoaded] = useState("");
  const dim = { color: "rgba(255,255,255,.85)" };
  return <div className="fixed inset-0 z-[450] flex flex-col" style={{ ...W, background: "#0b0d12" }} role="dialog" aria-modal="true" aria-label={`Relive ${longDate(story.date)}`}>
    <div className="absolute inset-0" style={{ background: coverOf(d, front) }} aria-hidden />
    {photo && <img key={photo.src} src={photo.src} alt="" ref={(el) => { if (el?.complete && el.naturalWidth && loaded !== photo.src) setLoaded(photo.src); }} onLoad={() => setLoaded(photo.src)} className="absolute inset-0 h-full w-full object-cover transition-opacity duration-500" style={{ opacity: loaded === photo.src ? 1 : 0 }} />}
    <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.15) 30%, rgba(0,0,0,.75) 62%, rgba(0,0,0,.92) 100%)" }} aria-hidden />
    <div className="relative flex gap-1 px-3 pt-[max(14px,var(--sat,env(safe-area-inset-top)))]">{slides.map((_, k) => <span key={k} className="h-[3px] flex-1 rounded" style={{ background: k <= i ? "#fff" : "rgba(255,255,255,.35)" }} />)}</div>
    <div className="relative flex items-center justify-between px-4 pt-2">
      <p className="text-[14px] font-semibold" style={W}>{longDate(story.date)} <span className="font-normal" style={dim}>· {dayOf(E, story.date)}</span></p>
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center" style={W}><X className="h-5 w-5" /></button>
    </div>
    {photo && <div className="relative flex justify-end px-4"><Credit photo={photo} /></div>}
    <div className="relative mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-end px-5 pb-[max(24px,env(safe-area-inset-bottom))]" style={W}>
      {s.kind === "intro" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>{story.weekday} · {story.year}</p>
        <p className="mt-2 text-[48px] font-black leading-none" style={W}>{story.span === "war" ? dayOf(E, story.date) : monthDay(story.date)}</p>
        <div className="mt-3"><Banner c={c}>{story.phase.title}</Banner></div>
        <p className="mt-4 text-[16.5px] leading-relaxed" style={W}>{story.phase.text}</p>
      </>}
      {s.kind === "scene" && life && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Picture it · {monthDay(story.date)}, {story.year}</p>
        <div className="mt-3"><Banner c={c}>{life.headline}</Banner></div>
        <p className="mt-4 text-[17px] italic leading-relaxed" style={W}>{life.scene}</p>
      </>}
      {s.kind === "life" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>Life on this day</p>
        <div className="mt-3"><Banner c={c}>{s.label}</Banner></div>
        <ul className="mt-4 space-y-2.5">{s.items.map((x) => <li key={x} className="flex gap-2.5 text-[16px] leading-relaxed" style={W}><span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-white" aria-hidden />{x}</li>)}</ul>
      </>}
      {s.kind === "event" && <>
        <p className="text-[13px] font-bold uppercase tracking-[.1em]" style={dim}>{(E.FRONTS as Record<string, string>)[s.ev.f]}{s.near !== undefined ? ` · ${monthDay(s.ev.d)}, ${ago(s.near)}` : ""}</p>
        <div className="mt-3"><Banner c={c}>{s.ev.t}</Banner></div>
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
        <RedButton c={c} onClick={onDone} testId="wartime-done" className="mt-5">Done: I relived {story.span === "war" ? dayOf(E, story.date) : monthDay(story.date)}</RedButton>
      </>}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="Back" className="grid h-12 w-12 place-items-center rounded-2xl disabled:opacity-30" style={{ ...W, border: "1px solid rgba(255,255,255,.45)" }}><ChevronLeft className="h-5 w-5" /></button>
        {i < slides.length - 1 && <button type="button" onClick={() => go(1)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl text-[15px] font-bold" style={{ background: "#ffffff", color: "#0b0d12" }}>Next <ChevronRight className="h-5 w-5" /></button>}
      </div>
    </div>
  </div>;
}

function Fronts({ c, date, real, level, groups: all, saved, onSave }: { c: Ctx; date: string; real: boolean; level: Level; groups: ReturnType<War["frontsOn"]>; saved: string[]; onSave: (e: WarEvent) => void }) {
  const { E } = c;
  const groups = all.map((g) => ({ ...g, events: real ? g.events.filter((e) => e.d === date) : g.events })).filter((g) => g.events.length);
  if (!groups.length) {
    const s = E.storyOf(date, level) ?? E.sameDay(date, level).slice(-1)[0];
    return <div><Empty>Nothing on {monthDay(date)} in the library yet.</Empty>{s && <p className="mt-4 text-[14.5px] leading-relaxed text-slate-700"><b className="text-slate-900">{s.year}: {s.phase.title}.</b> {s.phase.text}</p>}</div>;
  }
  return <div className="grid gap-3 sm:grid-cols-2">
    {groups.flatMap((g) => g.events.map((e) => <div key={e.d + e.t} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <Cover photo={photoFor(c.photos, wantEvent(e))} cover={coverOf(c.d, g.front)} className="h-36">
        <span className="absolute left-2.5 top-2.5 rounded-lg px-2 py-1 text-[11.5px] font-bold uppercase tracking-wide" style={{ ...W, background: "rgba(0,0,0,.55)" }}>{g.label}</span>
        <button type="button" onClick={() => onSave(e)} aria-label={saved.includes(eventId(e)) ? "Saved" : "Save"} className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full" style={{ ...W, background: "rgba(0,0,0,.5)" }}>{saved.includes(eventId(e)) ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}</button>
        <span className="absolute bottom-6 left-3 text-[13px] font-bold" style={W}>{e.d.slice(0, 4)} · {dayOf(E, e.d)}</span>
      </Cover>
      <div className="p-3.5">
        <p className="text-[15px] font-bold leading-snug text-slate-900">{e.t}</p>
        <p className="mt-1 text-[13.5px] leading-relaxed text-slate-600">{e.b}</p>
      </div>
    </div>))}
  </div>;
}

function Timeline({ c, at, level }: { c: Ctx; at: string; level: Level }) {
  const { E, RED } = c;
  const inWar = E.warDay(at);
  const day = inWar ?? (at < E.START ? 0 : E.DAYS);
  const ms = E.milestones(level);
  const nowIdx = ms.findIndex((m) => m.d > at);
  return <div>
    <div className="flex items-baseline gap-2.5"><span className="text-[52px] font-black leading-none text-slate-900">{fmt(day)}</span><span className="text-[15px] text-slate-600">of {fmt(E.DAYS)} days · {longDate(at)}</span></div>
    <div className="mt-3 h-3 rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${(day / E.DAYS) * 100}%`, background: RED }} /></div>
    <div className="mt-1.5 flex justify-between text-[12px] text-slate-500"><span>{shortDate(E.START)}</span><span>{shortDate(E.END)}</span></div>
    <ol className="mt-5">
      {ms.map((m, k) => { const past = m.d <= at, now = k === (nowIdx < 0 ? ms.length : nowIdx) - 1, photo = photoFor(c.photos, wantEvent(m)), mDay = E.warDay(m.d); return <li key={m.d + m.t} className="flex gap-3">
        <div className="flex w-4 flex-col items-center"><span className="mt-4 h-3.5 w-3.5 shrink-0 rounded-full" style={now ? { background: RED, boxShadow: `0 0 0 4px ${tint(RED, 0.3)}` } : past ? { background: "#94a3b8" } : { border: "2px solid #94a3b8" }} /><span className="w-0.5 flex-1 bg-slate-200" /></div>
        <div className="mb-2.5 flex flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2.5">
          {photo ? <img src={photo.src} alt="" title={photoCredit(photo)} loading="lazy" className="h-14 w-14 shrink-0 rounded-xl object-cover" /> : <span className="h-14 w-14 shrink-0 rounded-xl" style={{ background: coverOf(c.d, m.f) }} aria-hidden />}
          <div className="min-w-0 flex-1"><p className={`text-[15px] leading-snug ${now ? "font-extrabold" : past ? "font-semibold text-slate-600" : "font-semibold text-slate-900"}`} style={now ? { color: RED } : undefined}>{now ? "You are here: " : ""}{m.t}</p><p className="text-[12.5px] text-slate-500">{monthDay(m.d)}, {m.d.slice(0, 4)} · {dayOf(E, m.d)}{!past && mDay && inWar ? ` · in ${fmt(mDay - inWar)} days` : ""}</p></div>
        </div>
      </li>; })}
    </ol>
  </div>;
}

function Calendar({ c, relived, today, level }: { c: Ctx; relived: string[]; today: string; level: Level }) {
  const { E, RED } = c;
  const [ym, setYm] = useState(today.slice(0, 7));
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const set = new Set(relived);
  const points = E.turningPoints(m, level);
  const big = new Set(points.map((e) => +e.d.slice(8, 10)));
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
          style={isToday ? { ...W, background: RED } : done ? { background: tint(RED, 0.18), color: RED } : undefined} aria-label={`${monthName(m)} ${n}${done ? ", relived" : ""}`}>
          {n}<span className="h-1.5 w-1.5 rounded-full" style={{ background: big.has(n) ? (isToday ? "#fff" : "#d97706") : "transparent" }} />
        </div>; })}
    </div>
    <Label>Turning points in {monthName(m)}</Label>
    {points.length ? <ul className="overflow-hidden rounded-2xl border border-slate-200 bg-white">{points.map((e) => <li key={e.d + e.t} className="flex gap-3 border-b border-slate-200 px-3.5 py-2.5 last:border-0"><span className="w-[58px] shrink-0 text-[14px] font-extrabold" style={{ color: RED }}>{monthDay(e.d).replace(/^(\w{3})\w*/, "$1")}</span><span className="text-[14px] leading-snug text-slate-800">{e.d.slice(0, 4)} · {e.t}</span></li>)}</ul> : <p className="text-[14px] text-slate-500">No turning points fell in {monthName(m)}.</p>}
  </div>;
}

function Journal({ c, p, onDelete }: { c: Ctx; p: WarProfile; onDelete: (id: string) => void }) {
  if (!p.journal.length) return <Empty>When you relive a day, the last question asks what you'd have done. Your answers are kept here.</Empty>;
  return <ul className="space-y-3">{[...p.journal].reverse().map((j) => <li key={j.id} className="rounded-2xl border border-slate-200 bg-white p-4">
    <div className="flex items-start justify-between gap-2"><p className="text-[12.5px] font-bold" style={{ color: c.RED }}>{longDate(j.war)} · {dayOf(c.E, j.war)}</p><button type="button" onClick={() => onDelete(j.id)} aria-label="Delete" className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button></div>
    {j.prompt && <p className="mt-1 text-[13.5px] text-slate-500">{j.prompt}</p>}
    <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{j.text}</p>
  </li>)}</ul>;
}

const TIMES: [string, string][] = [["", "Off"], ["07:00", "7:00 AM"], ["12:00", "Noon"], ["20:30", "8:30 PM"]];
function Choices<T extends string>({ c, value, options, onPick }: { c: Ctx; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <div className="flex flex-wrap gap-2">{options.map(([v, label]) => <div key={v || "off"} className="min-w-[30%] flex-1"><Pill c={c} wide on={value === v} onClick={() => onPick(v)}>{label}</Pill></div>)}</div>;
}
function ModeCards({ c, today, mode, onPick }: { c: Ctx; today: string; mode: Mode; onPick: (m: Mode) => void }) {
  const md = today.slice(5), y = firstYearOf(c.d, md), last = +c.d.end.slice(0, 4);
  const years = [y, y + 1, y + 2].filter((x) => x <= last);
  const opts: [Mode, string, string][] = [
    ["date", "Same date, every year", `On ${monthDay(today)}, see what happened on ${monthDay(today)} in ${years.join(", ")}${y + 2 < last ? " and on" : ""}.`],
    ["real", "Day by day, from Day 1", `Relive ${c.d.short} in order—Day 1, Day 2, Day 3—no matter today's date. ${realTimeLine(c.d)} (${fmt(c.E.DAYS)} days total).`],
  ];
  return <div className="space-y-2">{opts.map(([v, t, b]) => <button key={v} type="button" onClick={() => onPick(v)} aria-pressed={mode === v} className="block w-full rounded-2xl border bg-white p-4 text-left" style={{ borderColor: mode === v ? c.RED : undefined, borderWidth: mode === v ? 2 : 1 }}><span className="block text-[15px] font-bold text-slate-900">{t}</span><span className="mt-1 block text-[13.5px] leading-relaxed text-slate-600">{b}</span></button>)}</div>;
}

function Setup({ c, p, today, onDone }: { c: Ctx; p: WarProfile; today: string; onDone: (patch: Partial<WarProfile>) => void }) {
  const [mode, setMode] = useState<Mode>(p.mode);
  const [level, setLevel] = useState<Level>(p.level);
  const [time, setTime] = useState(p.time || "07:00");
  return <div>
    <h1 className="text-[30px] font-extrabold leading-tight text-slate-900">Relive {c.d.short}</h1>
    <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{fmt(c.E.DAYS)} days of {c.d.short}. Follow today's date across every year of the war, or relive it in order from Day 1.</p>
    <Label>How to follow it</Label><ModeCards c={c} today={today} mode={mode} onPick={setMode} />
    <Label>How much detail</Label><Choices c={c} value={level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={setLevel} />
    <Label>Send me the day's story at</Label><Choices c={c} value={time} options={TIMES} onPick={setTime} />
    <RedButton c={c} onClick={() => onDone({ mode, level, time, start: mode === "real" ? today : p.start || today })} testId="wartime-start" className="mt-6">{mode === "date" ? `Start with ${monthDay(today)}` : "Start on Day 1"}</RedButton>
  </div>;
}

function SettingsSheet({ c, p, today, onClose, onMode, onLevel, onTime, canRemind }: { c: Ctx; p: WarProfile; today: string; onClose: () => void; onMode: (m: Mode, start?: string) => void; onLevel: (l: Level) => void; onTime: (t: string) => void; canRemind: boolean }) {
  const plain = "min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13.5px] font-semibold text-slate-700";
  return <div className="fixed inset-0 kb-sheet z-[440] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
    <div className="max-h-[88dvh] w-full max-w-[520px] overflow-y-auto rounded-t-[26px] bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-[26px]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${c.d.name} settings`}>
      <div className="flex items-center justify-between"><h2 className="text-[22px] font-extrabold text-slate-900">Settings</h2><button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-700"><X className="h-5 w-5" /></button></div>
      <Label>How to follow it</Label><ModeCards c={c} today={today} mode={p.mode} onPick={(m) => onMode(m, m === "real" && !p.start ? today : undefined)} />
      {p.mode === "real" && <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMode("real", today)} className={plain}>Start over at Day 1 today</button>
      </div>}
      <Label>How much detail</Label><Choices c={c} value={p.level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={onLevel} />
      <Label>Send me the day's story at</Label>
      {canRemind ? <Choices c={c} value={p.time} options={TIMES} onPick={onTime} /> : <p className="text-[13.5px] text-slate-500">Reminders come from your hub's daily list.</p>}
      <p className="mt-2 text-[12.5px] leading-relaxed text-slate-500">It's added to Today in your list as "{c.d.checkinTitle}" and ticks itself off when you read the day's story. Tapping the notification opens it here.</p>
    </div>
  </div>;
}
