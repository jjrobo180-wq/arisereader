// Wartime (LifeHub and FamilyHub section "wartime", WorkHub tab "wartime"): relive World War II on the same day it
// happened. Today, the same date in every year of the war, told as a story you tap through; or real-time mode,
// one war day per day from September 1, 1939. Every front on this date, where it falls in the war, a calendar of
// the days you've relived, and a journal. The day's reminder is a check-in in the hub's daily list
// (shared/wartime.ts withWarCheckin), so it reminds, sits in Today and ticks itself off when the story is read.
// The profile is kept on this device and on the account (server/wartime.ts), so every device and hub share it.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, CalendarDays, ChevronLeft, ChevronRight, Flag, Globe2, NotebookPen, Settings2, Swords, Trash2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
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
const coverOf = (s: YearStory) => COVER[(s.events[0] ?? s.near?.ev)?.f ?? "home"];
const KEY = (uid?: number) => `arise-wartime:${uid ?? "me"}`;
const readLocal = (uid?: number) => { try { const v = localStorage.getItem(KEY(uid)); return v ? cleanWarProfile(JSON.parse(v)) : null; } catch { return null; } };
const ago = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days earlier`);
const until = (s: YearStory) => s.next ? `${s.next.days === 1 ? "1 day" : `${s.next.days} days`} before ${s.next.ev.t}` : "";
const uid = () => Math.random().toString(36).slice(2, 12);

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
          <p className="text-[12px] font-semibold uppercase tracking-[.08em] text-white/60">{real ? `Real time · Day ${fmt(warDay(realDate) ?? 1)}` : view === today ? "Today, relived" : "Any day"}</p>
          <h1 className="mt-1 font-[Montserrat,Inter,sans-serif] text-[30px] font-black leading-[1.08]">{real ? longDate(realDate) : <>{monthDay(view)}<br />during the war</>}</h1>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {!real && <label className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/15" title="Go to any day">
            <CalendarDays className="h-[18px] w-[18px]" aria-hidden />
            <span className="sr-only">Go to any day</span>
            <input type="date" value={view} onChange={(e) => { if (e.target.value) { setView(e.target.value); setYear(null); setTab("today"); } }} className="absolute inset-0 cursor-pointer opacity-0" data-testid="wartime-any-day" />
          </label>}
          <button type="button" onClick={() => setSettings(true)} aria-label="Wartime settings" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/15"><Settings2 className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
      {!real && view !== today && <button type="button" onClick={() => { setView(today); setYear(null); }} className="mt-2 inline-flex min-h-9 items-center rounded-full bg-white/10 px-3 text-[13px] font-semibold">Back to today, {monthDay(today)}</button>}

      <div className="-mx-1 mt-4 flex gap-1 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Wartime">
        {tabs.map(([id, label, icon]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold ${tab === id ? "bg-white text-[#0b0d12]" : "bg-white/10 text-white/80 hover:bg-white/15"}`}>{icon}{label}</button>)}
      </div>

      <div className="mt-4">
        {tab === "today" && (story ? <TodayTab real={real} stories={stories} story={story} pick={setYear} relived={relivedToday} saved={p.saved} onRead={() => setReading(story)} onSave={toggleSave} p={p} today={today} /> : <Empty>No war day here.</Empty>)}
        {tab === "fronts" && <Fronts date={real ? realDate : view} real={real} level={level} saved={p.saved} onSave={toggleSave} />}
        {tab === "timeline" && <Timeline at={story?.date ?? realDate} level={level} />}
        {tab === "calendar" && <Calendar relived={p.relived} today={today} level={level} />}
        {tab === "journal" && <Journal p={p} onDelete={(id) => update((x) => ({ ...x, gone: [...x.gone, id], journal: x.journal.filter((j) => j.id !== id) }))} />}
      </div>

      {reading && <Reader story={reading} level={level} onClose={() => setReading(null)}
        onSaveNote={(text, prompt) => { update((x) => ({ ...x, journal: [...x.journal, { id: uid(), war: reading.date, prompt, text, at: Date.now() }] })); say("Saved to your war journal."); }}
        onDone={() => { finished(reading); setReading(null); }} />}
      {settings && <SettingsSheet p={p} today={today} onClose={() => setSettings(false)} onMode={(mode, start) => setSettingsP({ mode, ...(start ? { start } : {}) })} onLevel={(lv) => setSettingsP({ level: lv })} onTime={setTime} canRemind={!!setDaily} />}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[720px] rounded-[28px] bg-[#0b0d12] px-4 pb-8 pt-6 text-[#f2f2f2] sm:px-6" data-testid="wartime">{children}</div>;
}
const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-2xl bg-white/5 p-6 text-center text-[15px] text-white/70">{children}</p>;
const Label = ({ children }: { children: ReactNode }) => <p className="mb-2 mt-5 text-[12px] font-semibold uppercase tracking-[.08em] text-white/55">{children}</p>;
function Banner({ children }: { children: ReactNode }) {
  return <span className="inline-block bg-[#c8463b] px-3.5 pb-1.5 pt-1 font-[Montserrat,Inter,sans-serif] text-[21px] font-extrabold leading-tight text-white sm:text-[24px]">{children}</span>;
}

function TodayTab({ real, stories, story, pick, relived, saved, onRead, onSave, p, today }: { real: boolean; stories: YearStory[]; story: YearStory; pick: (y: number) => void; relived: boolean; saved: string[]; onRead: () => void; onSave: (e: WarEvent) => void; p: WarProfile; today: string }) {
  const ev = story.events[0];
  const s = streak(p.relived, today);
  return <div>
    {!real && <div className="flex gap-1.5" role="group" aria-label="Year">
      {stories.map((x) => <button key={x.year} type="button" onClick={() => pick(x.year)} aria-pressed={x.year === story.year}
        className={`min-h-11 flex-1 rounded-xl text-[14px] font-bold ${x.year === story.year ? "bg-white text-[#0b0d12]" : "border border-white/15 text-white/75"}`}>{x.year}</button>)}
    </div>}
    <div className="mt-4 overflow-hidden rounded-[20px] bg-[#151922]">
      <div className="relative h-[210px]" style={{ background: coverOf(story) }}>
        <span className="absolute left-3.5 top-3.5 rounded-full bg-black/50 px-3 py-1 text-[13px] font-semibold">{story.weekday} · Day {fmt(story.day)} of {fmt(WAR_DAYS)}</span>
        {ev && <button type="button" onClick={() => onSave(ev)} aria-label={saved.includes(eventId(ev)) ? "Saved" : "Save"} className="absolute right-2.5 top-2.5 grid h-11 w-11 place-items-center rounded-full bg-black/45">{saved.includes(eventId(ev)) ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}</button>}
        <div className="absolute bottom-4 left-0 right-6"><Banner>{ev ? ev.t : story.phase.title}</Banner></div>
      </div>
      <div className="p-4">
        <p className="text-[15.5px] leading-relaxed text-white/85">{ev ? ev.b : story.phase.text}</p>
        {story.events.slice(1).map((x) => <p key={x.t} className="mt-3 border-t border-white/10 pt-3 text-[14.5px] leading-relaxed text-white/80"><b className="text-white">{x.t}.</b> {x.b}</p>)}
        {!ev && story.near && <p className="mt-3 text-[14px] text-white/70">Closest story: <b className="text-white">{story.near.ev.t}</b>, {ago(story.near.days)} ({monthDay(story.near.ev.d)}).</p>}
        {until(story) && <p className="mt-3 text-[13.5px] font-semibold text-[#f4b740]">{until(story)}</p>}
      </div>
    </div>
    <div className="mt-4 rounded-2xl bg-[#151922] p-4">
      <p className="text-[12px] font-semibold uppercase tracking-[.08em] text-white/55">Where things stood · {story.phase.title}</p>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/80">{story.phase.text}</p>
    </div>
    <div className="mt-4 flex gap-2.5">
      <button type="button" onClick={onRead} className="min-h-12 flex-[2] rounded-2xl bg-white text-[15px] font-bold text-[#0b0d12]" data-testid="wartime-relive">{relived ? "Relive it again" : "Relive this day"}</button>
    </div>
    <p className="mt-3 text-center text-[13px] text-white/55">{relived ? "Today's day is relived." : "Read today's story to keep your streak."}{s > 0 ? ` ${s} day${s === 1 ? "" : "s"} in a row.` : ""}</p>
  </div>;
}

function Reader({ story, level, onClose, onDone, onSaveNote }: { story: YearStory; level: Level; onClose: () => void; onDone: () => void; onSaveNote: (text: string, prompt: string) => void }) {
  const prompt = promptFor(story);
  const tomorrow = storyOf(new Date(Date.UTC(+story.date.slice(0, 4), +story.date.slice(5, 7) - 1, +story.date.slice(8, 10) + 1)).toISOString().slice(0, 10), level);
  type Slide = { kind: "intro" } | { kind: "event"; ev: WarEvent; near?: number } | { kind: "ask" } | { kind: "next" };
  const slides: Slide[] = [{ kind: "intro" }, ...(story.events.length ? story.events.map((ev) => ({ kind: "event" as const, ev })) : story.near ? [{ kind: "event" as const, ev: story.near.ev, near: story.near.days }] : []), { kind: "ask" }, { kind: "next" }];
  const [i, setI] = useState(0);
  const [note, setNote] = useState("");
  const s = slides[i];
  const go = (n: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + n)));
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const bg = s.kind === "event" ? COVER[s.ev.f] : coverOf(story);
  return <div className="fixed inset-0 z-[450] flex flex-col text-white" style={{ background: `${bg}` }} role="dialog" aria-modal="true" aria-label={`Relive ${longDate(story.date)}`}>
    <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/35 to-black/85" aria-hidden />
    <div className="relative flex gap-1 px-3 pt-[max(14px,env(safe-area-inset-top))]">{slides.map((_, k) => <span key={k} className={`h-[3px] flex-1 rounded ${k <= i ? "bg-white" : "bg-white/35"}`} />)}</div>
    <div className="relative flex items-center justify-between px-4 pt-2">
      <p className="text-[14px] font-semibold">{longDate(story.date)} <span className="font-normal text-white/75">· Day {fmt(story.day)}</span></p>
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center"><X className="h-5 w-5" /></button>
    </div>
    <div className="relative mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-end px-5 pb-6">
      {s.kind === "intro" && <>
        <p className="text-[13px] font-semibold uppercase tracking-[.1em] text-white/80">{story.weekday} · {story.year}</p>
        <p className="mt-2 font-[Montserrat,Inter,sans-serif] text-[44px] font-black leading-none">Day {fmt(story.day)}</p>
        <div className="mt-3"><Banner>{story.phase.title}</Banner></div>
        <p className="mt-4 text-[16px] leading-relaxed text-white/90">{story.phase.text}</p>
      </>}
      {s.kind === "event" && <>
        <p className="text-[13px] font-semibold uppercase tracking-[.1em] text-white/80">{FRONTS[s.ev.f]}{s.near !== undefined ? ` · ${monthDay(s.ev.d)}, ${ago(s.near)}` : ""}</p>
        <div className="mt-3"><Banner>{s.ev.t}</Banner></div>
        <p className="mt-4 text-[17px] leading-relaxed text-white/95">{s.ev.b}</p>
      </>}
      {s.kind === "ask" && <>
        <p className="text-[13px] font-semibold uppercase tracking-[.1em] text-white/80">Put yourself there</p>
        <p className="mt-2 font-[Montserrat,Inter,sans-serif] text-[24px] font-extrabold leading-snug">{prompt}</p>
        <label htmlFor="war-note" className="mt-4 text-[13px] font-semibold text-white/80">Your answer, for your war journal</label>
        <textarea id="war-note" value={note} onChange={(e) => setNote(e.target.value)} rows={4} className="mt-2 w-full resize-none rounded-2xl border border-white/25 bg-black/40 p-3 text-[15px] leading-relaxed text-white outline-none focus:border-white/60" />
        <button type="button" disabled={!note.trim()} onClick={() => { onSaveNote(note.trim(), prompt); setNote(""); go(1); }} className="mt-3 min-h-11 rounded-xl bg-white/15 px-4 text-[14px] font-semibold disabled:opacity-40">Save to my journal</button>
      </>}
      {s.kind === "next" && <>
        <p className="text-[13px] font-semibold uppercase tracking-[.1em] text-white/80">Tomorrow in {story.year}</p>
        <p className="mt-2 font-[Montserrat,Inter,sans-serif] text-[26px] font-extrabold leading-snug">{tomorrow?.events[0]?.t ?? (story.next ? `${story.next.days} days until ${story.next.ev.t}` : "The war is over.")}</p>
        {tomorrow?.events[0] && <p className="mt-2 text-[15px] text-white/80">Come back tomorrow to relive it.</p>}
        <button type="button" onClick={onDone} className="mt-5 min-h-12 rounded-2xl bg-white text-[15.5px] font-bold text-[#0b0d12]" data-testid="wartime-done">Done: I relived Day {fmt(story.day)}</button>
      </>}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="Back" className="grid h-12 w-12 place-items-center rounded-2xl border border-white/30 disabled:opacity-30"><ChevronLeft className="h-5 w-5" /></button>
        {i < slides.length - 1 && <button type="button" onClick={() => go(1)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-white/90 text-[15px] font-bold text-[#0b0d12]">Next <ChevronRight className="h-5 w-5" /></button>}
      </div>
    </div>
  </div>;
}

function Fronts({ date, real, level, saved, onSave }: { date: string; real: boolean; level: Level; saved: string[]; onSave: (e: WarEvent) => void }) {
  const groups = frontsOn(date, level).map((g) => ({ ...g, events: real ? g.events.filter((e) => e.d === date) : g.events })).filter((g) => g.events.length);
  if (!groups.length) {
    const s = storyOf(date, level) ?? sameDay(date, level).slice(-1)[0];
    return <div><Empty>Nothing on {monthDay(date)} in the library yet.</Empty>{s && <p className="mt-4 text-[14.5px] leading-relaxed text-white/80"><b className="text-white">{s.year}: {s.phase.title}.</b> {s.phase.text}</p>}</div>;
  }
  return <div className="grid gap-3 sm:grid-cols-2">
    {groups.map((g) => <div key={g.front} className="overflow-hidden rounded-2xl bg-[#151922]">
      <div className="h-16 p-2.5" style={{ background: COVER[g.front] }}><span className="rounded-lg bg-black/55 px-2 py-1 text-[11.5px] font-bold uppercase tracking-wide">{g.label}</span></div>
      <div className="space-y-3 p-3.5">
        {g.events.map((e) => <div key={e.d + e.t}>
          <div className="flex items-start justify-between gap-2"><p className="text-[14.5px] font-bold leading-snug">{e.t}</p><button type="button" onClick={() => onSave(e)} aria-label={saved.includes(eventId(e)) ? "Saved" : "Save"} className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10">{saved.includes(eventId(e)) ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}</button></div>
          <p className="text-[12.5px] font-semibold text-[#f4b740]">{e.d.slice(0, 4)} · Day {fmt(warDay(e.d)!)}</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/80">{e.b}</p>
        </div>)}
      </div>
    </div>)}
  </div>;
}

function Timeline({ at, level }: { at: string; level: Level }) {
  const day = warDay(at) ?? 1;
  const ms = milestones(level);
  const nowIdx = ms.findIndex((m) => m.d > at);
  return <div>
    <div className="flex items-baseline gap-2.5"><span className="font-[Montserrat,Inter,sans-serif] text-[52px] font-black leading-none">{fmt(day)}</span><span className="text-[15px] text-white/75">of {fmt(WAR_DAYS)} days · {longDate(at)}</span></div>
    <div className="mt-3 h-3 rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${(day / WAR_DAYS) * 100}%`, background: RED }} /></div>
    <div className="mt-1.5 flex justify-between text-[12px] text-white/55"><span>Sep 1, 1939</span><span>Sep 2, 1945</span></div>
    <ol className="mt-5">
      {ms.map((m, k) => { const past = m.d <= at, now = k === (nowIdx < 0 ? ms.length : nowIdx) - 1; return <li key={m.d + m.t} className="flex gap-3.5">
        <div className="flex w-4 flex-col items-center"><span className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full ${now ? "bg-[#c8463b] shadow-[0_0_0_4px_rgba(200,70,59,.3)]" : past ? "bg-white/55" : "border-2 border-white/30"}`} /><span className="w-0.5 flex-1 bg-white/10" /></div>
        <div className="flex-1 pb-3"><p className={`text-[15px] leading-snug ${now ? "font-bold text-[#ff8a7f]" : past ? "font-semibold text-white/80" : "text-white"}`}>{m.t}</p><p className="text-[12.5px] text-white/55">{monthDay(m.d)}, {m.d.slice(0, 4)} · Day {fmt(warDay(m.d)!)}{!past ? ` · in ${fmt(warDay(m.d)! - day)} days` : ""}</p></div>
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
  return <div>
    <div className="flex items-center justify-between">
      <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><ChevronLeft className="h-5 w-5" /></button>
      <p className="font-[Montserrat,Inter,sans-serif] text-[20px] font-extrabold">{monthName(m)} {y}</p>
      <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><ChevronRight className="h-5 w-5" /></button>
    </div>
    <p className="mt-2 text-center text-[13.5px] font-semibold text-[#f4b740]">{streak(relived, today)} days in a row · {relived.length} relived in all</p>
    <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-[12px] font-semibold text-white/50">{["S", "M", "T", "W", "T", "F", "S"].map((d, k) => <span key={k}>{d}</span>)}</div>
    <div className="mt-1.5 grid grid-cols-7 gap-1.5">
      {cells.map((n, k) => { if (!n) return <span key={k} />; const d = `${ym}-${String(n).padStart(2, "0")}`; const done = set.has(d), isToday = d === today;
        return <div key={k} className={`flex h-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[14px] font-semibold ${isToday ? "bg-[#c8463b] text-white" : done ? "bg-[#3a2422]" : d > today ? "border border-dashed border-white/15 text-white/45" : "border border-white/10 text-white/60"}`} aria-label={`${monthName(m)} ${n}${done ? ", relived" : ""}`}>
          {n}<span className={`h-1.5 w-1.5 rounded-full ${big.has(n) ? (isToday ? "bg-white" : "bg-[#f4b740]") : "bg-transparent"}`} />
        </div>; })}
    </div>
    <Label>Turning points in {monthName(m)}</Label>
    {turningPoints(m, level).length ? <ul>{turningPoints(m, level).map((e) => <li key={e.d + e.t} className="flex gap-3 border-b border-white/10 py-2.5"><span className="w-[60px] shrink-0 font-[Montserrat,Inter,sans-serif] text-[14px] font-extrabold text-[#f4b740]">{monthDay(e.d).replace(/^(\w{3})\w*/, "$1")}</span><span className="text-[14px] leading-snug">{e.d.slice(0, 4)} · {e.t}</span></li>)}</ul> : <p className="text-[14px] text-white/60">No turning points fell in {monthName(m)}.</p>}
  </div>;
}

function Journal({ p, onDelete }: { p: WarProfile; onDelete: (id: string) => void }) {
  if (!p.journal.length) return <Empty>When you relive a day, the last question asks what you'd have done. Your answers are kept here.</Empty>;
  return <ul className="space-y-3">{[...p.journal].reverse().map((j) => <li key={j.id} className="rounded-2xl bg-[#151922] p-4">
    <div className="flex items-start justify-between gap-2"><p className="text-[12.5px] font-semibold text-[#f4b740]">{longDate(j.war)} · Day {fmt(warDay(j.war) ?? 0)}</p><button type="button" onClick={() => onDelete(j.id)} aria-label="Delete" className="-mr-1 -mt-1 grid h-9 w-9 place-items-center rounded-lg text-white/55 hover:bg-white/10"><Trash2 className="h-4 w-4" /></button></div>
    {j.prompt && <p className="mt-1 text-[13.5px] text-white/60">{j.prompt}</p>}
    <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed">{j.text}</p>
  </li>)}</ul>;
}

const TIMES: [string, string][] = [["", "Off"], ["07:00", "7:00 AM"], ["12:00", "Noon"], ["20:30", "8:30 PM"]];
function Choices<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <div className="flex flex-wrap gap-2">{options.map(([v, label]) => <button key={v || "off"} type="button" onClick={() => onPick(v)} aria-pressed={value === v} className={`min-h-11 flex-1 rounded-xl px-3 text-[14px] font-semibold ${value === v ? "bg-white text-[#0b0d12]" : "border border-white/20 text-white"}`}>{label}</button>)}</div>;
}
function ModeCards({ mode, onPick }: { mode: Mode; onPick: (m: Mode) => void }) {
  const opts: [Mode, string, string][] = [["date", "Same date, every year", "On November 29, see what happened on November 29 in 1939, 1940, 1941 and on."], ["real", "Real time, from day 1", "Start on September 1, 1939 and live the war one day at a time, for six years."]];
  return <div className="space-y-2">{opts.map(([v, t, b]) => <button key={v} type="button" onClick={() => onPick(v)} aria-pressed={mode === v} className={`block w-full rounded-2xl bg-[#151922] p-4 text-left ${mode === v ? "ring-2 ring-[#c8463b]" : "ring-1 ring-white/10"}`}><span className="block text-[15px] font-bold">{t}</span><span className="mt-1 block text-[13.5px] leading-relaxed text-white/70">{b}</span></button>)}</div>;
}

function Setup({ p, today, onDone }: { p: WarProfile; today: string; onDone: (patch: Partial<WarProfile>) => void }) {
  const [mode, setMode] = useState<Mode>(p.mode);
  const [level, setLevel] = useState<Level>(p.level);
  const [time, setTime] = useState(p.time || "07:00");
  return <div>
    <h1 className="font-[Montserrat,Inter,sans-serif] text-[30px] font-black leading-tight">Relive World War II</h1>
    <p className="mt-2 text-[15px] leading-relaxed text-white/75">{fmt(WAR_DAYS)} days, told on the date they happened. Today, {monthDay(today)}, in every year of the war.</p>
    <Label>How to follow it</Label><ModeCards mode={mode} onPick={setMode} />
    <Label>How much detail</Label><Choices value={level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={setLevel} />
    <Label>Send me the day's story at</Label><Choices value={time} options={TIMES} onPick={setTime} />
    <button type="button" onClick={() => onDone({ mode, level, time, start: mode === "real" ? today : p.start || today })} className="mt-6 min-h-[52px] w-full rounded-2xl bg-[#c8463b] text-[16px] font-bold text-white" data-testid="wartime-start">{mode === "date" ? `Start with ${monthDay(today)}` : "Start on Day 1"}</button>
  </div>;
}

function SettingsSheet({ p, today, onClose, onMode, onLevel, onTime, canRemind }: { p: WarProfile; today: string; onClose: () => void; onMode: (m: Mode, start?: string) => void; onLevel: (l: Level) => void; onTime: (t: string) => void; canRemind: boolean }) {
  return <div className="fixed inset-0 z-[440] flex items-end justify-center bg-black/60 sm:items-center" onClick={onClose}>
    <div className="max-h-[88dvh] w-full max-w-[520px] overflow-y-auto rounded-t-[26px] bg-[#0f1218] p-5 pb-[max(20px,env(safe-area-inset-bottom))] text-white sm:rounded-[26px]" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Wartime settings">
      <div className="flex items-center justify-between"><h2 className="font-[Montserrat,Inter,sans-serif] text-[22px] font-extrabold">Wartime settings</h2><button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-white/10"><X className="h-5 w-5" /></button></div>
      <Label>How to follow it</Label><ModeCards mode={p.mode} onPick={(m) => onMode(m, m === "real" && !p.start ? today : undefined)} />
      {p.mode === "real" && <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onMode("real", today)} className="min-h-10 rounded-xl border border-white/20 px-3 text-[13.5px] font-semibold">Start over at Day 1 today</button>
        <button type="button" onClick={() => onMode("real", startFor(`1939-${today.slice(5)}` >= "1939-09-01" ? `1939-${today.slice(5)}` : `1940-${today.slice(5)}`, today))} className="min-h-10 rounded-xl border border-white/20 px-3 text-[13.5px] font-semibold">Match today's date</button>
      </div>}
      <Label>How much detail</Label><Choices value={p.level} options={[["family", "Family-friendly"], ["full", "Full history"]]} onPick={onLevel} />
      <Label>Send me the day's story at</Label>
      {canRemind ? <Choices value={p.time} options={TIMES} onPick={onTime} /> : <p className="text-[13.5px] text-white/60">Reminders come from your hub's daily list.</p>}
      <p className="mt-2 text-[12.5px] leading-relaxed text-white/55">It's added to Today in your list as "Relive today in the war" and ticks itself off when you read the day's story. Tapping the notification opens it here.</p>
    </div>
  </div>;
}
