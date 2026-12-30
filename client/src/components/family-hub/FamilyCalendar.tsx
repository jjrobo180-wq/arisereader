// Family calendar: a month view with one color per calendar, a filter per person,
// and switchable layers for tasks, bills and trips. Teachers can also switch on their
// Arise WorkHub calendar: its events are read live from the Hub and shown here, read-only.
import SharedSection from "@/components/collab/SharedSection";
import { useEffect, useMemo, useState, type FormEvent, useRef } from "react";
import { scrollToFocus, useIntent } from "@/lib/deepLink";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, ExternalLink, GraduationCap, Link2, MapPin, Plane, Plus, Receipt, RefreshCw, Repeat, Repeat2, StickyNote, Trash2, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { LookAgenda, useActiveLook } from "@/components/HubLook";
import { MarqueeCalendarDay } from "./MarqueeCalendarDay";
import { useMarqueeHere } from "@/lib/useMarqueeHere";
import "./marqueeCalendar.css";
import { EVENT_REPEAT_LABEL, EVENT_REPEAT_VALUES, MEMBER_COLORS, addDays, billDue, eventsOn, fromDay, toDay, type FamilyEvent, type EventRepeat } from "@shared/familyHub";
import { Avatar, FormGroup, FormRow, Label, MemberPicker, Modal, Panel, PickField, Toggle, clock12, rowInput, rowSelect, confirmed, danger, inputClass, memberOf, plain, primary, shortDate, type SectionProps } from "./ui";
import { ShareButton } from "./ShareLink";
import { FillWithAiButton } from "@/components/FillWithAi";
import { addToIphoneCalendar, inIphoneApp, readIphoneEvents, type PhoneEvent } from "@/lib/nativeCalendar";
import { isNativeApp } from "@/lib/nativeApp";
import { connectGoogle, useGoogleStatus } from "@/components/teacher-hub/HubGoogle";
import { googleEventsForCalendar } from "@shared/googleConnect";

type CalView = "month" | "week" | "agenda";
const CAL_VIEW_KEY = "arise-calendar-view";
const CAL_VIEWS: [CalView, string][] = [["month", "Month"], ["week", "Week"], ["agenda", "Agenda"]];
const readCalView = (): CalView => { try { const v = localStorage.getItem(CAL_VIEW_KEY); return v === "month" || v === "week" ? v : "agenda"; } catch { return "agenda"; } };

/** The calendar the iPhone's own events go in (Todo Super App iPhone app). */
const PHONE_CAL = { id: "iphone", name: "iPhone Calendar", color: "#64748b", show: true };

/** The family with the iPhone's events in its "iPhone Calendar" calendar (replacing the last read).
 *  Used here and by the app's first-run setup (pages/AriseTodo.tsx). */
export function withPhoneEvents<F extends { calendars: any[]; events: FamilyEvent[] }>(f: F, list: PhoneEvent[], makeId: () => string): F {
  return {
    ...f,
    calendars: f.calendars.some((c) => c.id === PHONE_CAL.id) ? f.calendars : [...f.calendars, { ...PHONE_CAL }],
    events: [...f.events.filter((e) => e.calendarId !== PHONE_CAL.id), ...list.slice(0, 1000).map((e): FamilyEvent => ({ id: makeId(), title: e.title.slice(0, 120), date: e.date, time: e.start, endTime: e.start ? e.end : "", calendarId: PHONE_CAL.id, memberIds: [], location: e.location.slice(0, 160), notes: e.notes.slice(0, 1000), repeat: "none" }))],
  };
}
/** Read once per app launch when the calendar opens; the button reads again whenever asked. */
let phoneReadThisLaunch = false;

/** The calendar Google Calendar's events go in, once Google Calendar is connected (no plugin needed). */
const GOOGLE_CAL = { id: "google", name: "Google Calendar", color: "#1a73e8", show: true };
let googleReadThisLaunch = false;

/** Linked calendars (by their .ics link) are read again when the calendar opens, at most every few hours. */
const LINK_STALE_MS = 4 * 3600_000;
let linksReadThisLaunch = false;
type LinkEvent = { title: string; date: string; start: string; end: string; location: string; notes?: string };
async function readLink(token: string | null, url: string): Promise<{ name: string; events: LinkEvent[] }> {
  let zone = "UTC"; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { /* UTC */ }
  const r = await fetch(`${API_BASE}/api/arise-todo/calendar-link`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ url, timeZone: zone }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.message || "That calendar couldn't be read right now.");
  return { name: String(body.name || ""), events: Array.isArray(body.events) ? body.events : [] };
}
const hostName = (url: string) => { try { return new URL(url.replace(/^webcals?:/i, "https:")).hostname.replace(/^www\./, "").split(".")[0].replace(/^./, (c) => c.toUpperCase()) || "Linked calendar"; } catch { return "Linked calendar"; } };

export type CalendarTask = { id: string; title: string; due: string; time: string; assignee: string; done: boolean };
type Item = { key: string; kind: "event" | "task" | "bill" | "trip" | "hub"; title: string; time: string; color: string; event?: FamilyEvent; members: string[]; hub?: HubItem };
/** An event from the teacher's Arise WorkHub calendar (GET /api/teacher-hub/calendar). */
type HubItem = { id: string; title: string; date: string; start: string; end: string; location: string; done: boolean };
const HUB_COLOR = "#0d9488";

/**
 * The teacher's Hub events for the days on screen, while the Arise WorkHub calendar is switched on.
 * `state` says why there are none: still loading, no Arise WorkHub, or the Hub couldn't be reached.
 */
function useHubEvents(on: boolean, from: string, to: string) {
  const { token } = useAuth();
  const [events, setEvents] = useState<HubItem[]>([]);
  const [state, setState] = useState<"off" | "loading" | "ok" | "locked" | "error">("off");
  useEffect(() => {
    if (!on || !token) { setEvents([]); setState("off"); return; }
    let live = true;
    setState("loading");
    fetch(`${API_BASE}/api/teacher-hub/calendar?from=${from}&to=${to}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then(async (r) => {
        if (!live) return;
        if (r.status === 402 || r.status === 403) { setEvents([]); setState("locked"); return; }
        if (!r.ok) throw new Error();
        const body = await r.json();
        setEvents(Array.isArray(body.events) ? body.events : []);
        setState("ok");
      })
      .catch(() => { if (live) { setEvents([]); setState("error"); } });
    return () => { live = false; };
  }, [on, token, from, to]);
  return { events, state };
}

const blankEvent = (date: string, calendarId: string, id: string): FamilyEvent =>
  ({ id, title: "", date, time: "", endTime: "", calendarId, memberIds: [], location: "", notes: "", repeat: "none" });

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
const WEEKDAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_ABBR = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** How an event repeats, in words: "Every week", "Mon, Wed, Fri until Jun 5". */
function repeatWords(e: FamilyEvent): string {
  const how = e.repeat === "days" ? (e.days?.length ? e.days.map((d) => WEEKDAY_ABBR[d]).join(", ") : "Certain days") : EVENT_REPEAT_LABEL[e.repeat].replace(" (birthdays)", "");
  return e.until ? `${how} until ${fromDay(e.until).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : how;
}

export default function FamilyCalendar({ family, setFamily, today, makeId, say, tasks, onOpenTasks, heading, onFill }: SectionProps & { tasks: CalendarTask[]; onOpenTasks: () => void; /** A title and line of its own, for a hub that isn't about a family (WorkHub). */ heading?: { title: string; blurb: string };
  /** WorkHub's Fill with AI, in the calendar's own heading row (Dec 7, 2026). */ onFill?: () => void }) {
  const { user } = useAuth();
  /** Teachers (and the admin) have a Arise WorkHub calendar to show. */
  const teacher = !!user && (user.role === "teacher" || !!user.isAdmin);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  // Month, Week or Agenda (the owner picked prototype 4, "Agenda and mini month", Dec 7, 2026): kept on this device.
  const [calView, setCalViewState] = useState<CalView>(readCalView);
  const setCalView = (v: CalView) => { setCalViewState(v); try { localStorage.setItem(CAL_VIEW_KEY, v); } catch { /* not kept */ } };
  const [picked, setPicked] = useState(today);
  // A tapped event reminder (shared/notifyLinks.ts eventLink): its day picked, the event lit up.
  useIntent("calendar", (i) => {
    if (i.date && /^\d{4}-\d{2}-\d{2}$/.test(i.date)) { setPicked(i.date); setMonth(i.date.slice(0, 7)); }
    if (i.focus) scrollToFocus(i.focus);
  });
  const [who, setWho] = useState<string[]>([]);
  const [editing, setEditing] = useState<FamilyEvent | null>(null);
  const [newCal, setNewCal] = useState("");
  const calColor = (id: string) => family.calendars.find((c) => c.id === id)?.color || "#94a3b8";

  // The iPhone's own calendars (iCloud, Google, Outlook, school), in the app only. Their events go in
  // the "iPhone Calendar" calendar and are replaced by a fresh read each time.
  const phone = inIphoneApp();
  const hasPhone = family.calendars.some((c) => c.id === PHONE_CAL.id);
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneNote, setPhoneNote] = useState("");
  const importPhone = async (quiet = false) => {
    if (phoneBusy) return;
    setPhoneBusy(true); if (!quiet) setPhoneNote("");
    try {
      const list = (await readIphoneEvents()).slice(0, 1000);
      setFamily((f) => withPhoneEvents(f, list, makeId));
      if (!quiet) { setPhoneNote(`${list.length} ${list.length === 1 ? "event" : "events"} from your iPhone.`); say("iPhone Calendar is up to date"); }
    } catch (e: any) { setPhoneNote(e?.message || "Your iPhone Calendar couldn't be read right now."); }
    finally { setPhoneBusy(false); }
  };
  useEffect(() => {
    if (!phone || !hasPhone || phoneReadThisLaunch) return;
    phoneReadThisLaunch = true;
    void importPhone(true);
  }, [phone, hasPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Calendars linked by their .ics link (a school calendar that can't be added to the iPhone, or the website).
  const { token } = useAuth();
  const [link, setLink] = useState("");
  const [linkBusy, setLinkBusy] = useState<string | null>(null);
  const [linkNote, setLinkNote] = useState("");
  const putLinked = (cal: { id: string; name: string; url: string }, events: LinkEvent[], isNew: boolean) => setFamily((f) => {
    const syncedAt = new Date().toISOString();
    const calendars = isNew ? [...f.calendars, { id: cal.id, name: cal.name.slice(0, 40), color: MEMBER_COLORS[f.calendars.length % MEMBER_COLORS.length], show: true, url: cal.url, syncedAt }]
      : f.calendars.map((c) => (c.id === cal.id ? { ...c, syncedAt } : c));
    const fresh = events.slice(0, 1000).map((e): FamilyEvent => ({ id: makeId(), title: String(e.title || "Event").slice(0, 120), date: e.date, time: e.start || "", endTime: e.start ? e.end || "" : "", calendarId: cal.id, memberIds: [], location: String(e.location || "").slice(0, 160), notes: String(e.notes || "").slice(0, 1000), repeat: "none" }));
    return { ...f, calendars, events: [...f.events.filter((e) => e.calendarId !== cal.id), ...fresh] };
  });
  const connectLink = async (e: FormEvent) => {
    e.preventDefault();
    const url = link.trim();
    if (!url || linkBusy) return;
    if (family.calendars.some((c) => c.url === url)) { setLinkNote("That calendar is already linked."); return; }
    setLinkBusy("new"); setLinkNote("");
    try {
      const got = await readLink(token, url);
      const name = got.name || hostName(url);
      putLinked({ id: makeId(), name, url }, got.events, true);
      setLink("");
      setLinkNote(`${name} is linked, with ${got.events.length} ${got.events.length === 1 ? "event" : "events"}. It refreshes when you open your calendar.`);
    } catch (err: any) { setLinkNote(err?.message || "That calendar couldn't be read right now."); }
    finally { setLinkBusy(null); }
  };
  const refreshLink = async (c: { id: string; name: string; url?: string }, quiet = false) => {
    if (!c.url) return;
    setLinkBusy(c.id);
    try { const got = await readLink(token, c.url); putLinked({ id: c.id, name: c.name, url: c.url }, got.events, false); if (!quiet) say(`${c.name} is up to date`); }
    catch (err: any) { if (!quiet) setLinkNote(err?.message || `${c.name} couldn't be read right now. Its events stay as they were.`); }
    finally { setLinkBusy(null); }
  };
  useEffect(() => {
    if (linksReadThisLaunch || !token) return;
    linksReadThisLaunch = true;
    void (async () => { for (const c of family.calendars) if (c.url && (!c.syncedAt || Date.now() - Date.parse(c.syncedAt) > LINK_STALE_MS)) await refreshLink(c, true); })();
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Google Calendar, connected right here: its next 30 days go in the "Google Calendar" calendar, read again
  // each time the calendar opens and as soon as it's connected (coming back from Google or Safari).
  const google = useGoogleStatus(token);
  const googleOn = !!google.status?.features?.includes("calendar");
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNote, setGoogleNote] = useState("");
  const pullGoogle = async (quiet = false) => {
    if (googleBusy || !token) return;
    setGoogleBusy(true); if (!quiet) setGoogleNote("");
    try {
      const r = await fetch(`${API_BASE}/api/google/calendar/events`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.message || "Google Calendar couldn't be read right now.");
      const list = googleEventsForCalendar(Array.isArray(body.events) ? body.events : []).slice(0, 1000);
      setFamily((f) => ({
        ...f,
        calendars: f.calendars.some((c) => c.id === GOOGLE_CAL.id) ? f.calendars : [...f.calendars, { ...GOOGLE_CAL }],
        events: [...f.events.filter((e) => e.calendarId !== GOOGLE_CAL.id), ...list.map((e): FamilyEvent => ({ id: makeId(), title: e.title.slice(0, 120), date: e.date, time: e.start, endTime: e.start ? e.end : "", calendarId: GOOGLE_CAL.id, memberIds: [], location: "", notes: e.link ? `Open in Google Calendar: ${e.link}` : "", repeat: "none" }))],
      }));
      setGoogleNote(quiet ? "" : `${list.length} ${list.length === 1 ? "event" : "events"} from Google Calendar.`);
      if (!quiet) say("Google Calendar is up to date");
    } catch (e: any) { if (!quiet) setGoogleNote(e?.message || "Google Calendar couldn't be read right now."); }
    finally { setGoogleBusy(false); }
  };
  useEffect(() => {
    if (!googleOn) return;
    setGoogleNote((n) => (/Safari|Google's page/.test(n) ? "" : n));
    if (googleReadThisLaunch) return;
    googleReadThisLaunch = true;
    void pullGoogle(true);
  }, [googleOn]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = fromDay(`${month}-01`);
  const gridStart = addDays(`${month}-01`, -first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  // The Hub is asked for everything the month grid and the next two weeks can show.
  const hubOn = teacher && family.layers.hub;
  // (Only the month on screen when it is far from today: the Hub is asked for at most 100 days.)
  const nearToday = gridStart <= addDays(today, 14) && cells[41] >= addDays(today, -45);
  const hubFrom = nearToday ? [gridStart, today].sort()[0] : gridStart;
  const hubTo = nearToday ? [cells[41], addDays(today, 14)].sort()[1] : cells[41];
  const hub = useHubEvents(hubOn, hubFrom, hubTo);
  const hubByDay = useMemo(() => {
    const m = new Map<string, HubItem[]>();
    for (const e of hub.events) m.set(e.date, [...(m.get(e.date) || []), e]);
    return m;
  }, [hub.events]);

  const itemsOn = useMemo(() => (date: string): Item[] => {
    const out: Item[] = eventsOn(family, date)
      .filter((e) => !who.length || e.memberIds.some((m) => who.includes(m)) || !e.memberIds.length)
      .map((e) => ({ key: e.id, kind: "event", title: e.title, time: e.time, color: calColor(e.calendarId), event: e, members: e.memberIds }));
    if (family.layers.tasks) for (const t of tasks) if (!t.done && t.due === date) out.push({ key: "t" + t.id, kind: "task", title: t.title, time: t.time, color: "#64748b", members: [] });
    if (family.layers.bills) for (const b of family.bills) if (billDue(b, date.slice(0, 7)) === date) out.push({ key: "b" + b.id, kind: "bill", title: `${b.name} due`, time: "", color: b.paid.includes(date.slice(0, 7)) ? "#22c55e" : "#e0645a", members: [] });
    if (family.layers.trips) for (const t of family.trips) if (t.start && t.start <= date && (t.end || t.start) >= date) out.push({ key: "tr" + t.id, kind: "trip", title: t.start === date ? `✈️ ${t.name}` : t.name, time: "", color: "#0ea5e9", members: [] });
    if (hubOn) for (const h of hubByDay.get(date) || []) out.push({ key: "h" + h.id, kind: "hub", title: h.title, time: h.start, color: HUB_COLOR, members: [], hub: h });
    return out.sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, tasks, who, hubByDay, hubOn]);
  const shiftMonth = (n: number) => { const d = fromDay(`${month}-01`); d.setMonth(d.getMonth() + n); setMonth(toDay(d).slice(0, 7)); };
  const upcoming = Array.from({ length: 14 }, (_, i) => addDays(today, i)).flatMap((d) => itemsOn(d).filter((x) => x.kind === "event" || x.kind === "hub").map((x) => ({ ...x, date: d }))).slice(0, 8);

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim() || !editing.date) return;
    // Days and an end only mean something on a repeating event; "certain days" with none picked uses the first day's weekday.
    const { days: _days, until: _until, ...base } = editing;
    const days = editing.repeat === "days" ? (editing.days?.length ? [...editing.days].sort() : [fromDay(editing.date).getDay()]) : undefined;
    const until = editing.repeat !== "none" && editing.until && editing.until >= editing.date ? editing.until : undefined;
    const clean: FamilyEvent = { ...base, title: editing.title.trim().slice(0, 120), endTime: editing.time ? editing.endTime : "", ...(days ? { days } : {}), ...(until ? { until } : {}) };
    setFamily((f) => ({ ...f, events: f.events.some((x) => x.id === clean.id) ? f.events.map((x) => (x.id === clean.id ? clean : x)) : [...f.events, clean] }));
    setPicked(clean.date);
    setMonth(clean.date.slice(0, 7));
    setEditing(null);
    say("Event saved");
  };
  const remove = (ev: FamilyEvent) => {
    if (!confirmed(ev.repeat !== "none" ? `Delete "${ev.title}" and all its repeats?` : `Delete "${ev.title}"?`)) return;
    setFamily((f) => ({ ...f, events: f.events.filter((x) => x.id !== ev.id) }));
    setEditing(null);
    say("Event deleted");
  };
  const addCalendar = (e: FormEvent) => {
    e.preventDefault();
    const name = newCal.trim();
    if (!name) return;
    setFamily((f) => ({ ...f, calendars: [...f.calendars, { id: makeId(), name: name.slice(0, 40), color: MEMBER_COLORS[f.calendars.length % MEMBER_COLORS.length], show: true }] }));
    setNewCal("");
  };
  const add = (date = picked) => setEditing(blankEvent(date, family.calendars[0]?.id || "", makeId()));
  const dayItems = itemsOn(picked);
  /** The day's events, tasks and bills as a list (the side panel and the day pop-up). `after` runs before one is opened. */
  const dayList = (list: typeof dayItems, after?: () => void) => (list.length ? <ul className="space-y-2">{list.map((it) => <li key={it.key} data-focus={it.kind === "event" ? `event:${it.key}` : undefined}>
            <button onClick={() => { after?.(); if (it.event) setEditing({ ...it.event }); else if (it.kind === "task") onOpenTasks(); else if (it.kind === "hub") window.location.assign("/#/workhub"); }} className="flex w-full items-start gap-3 rounded-xl border border-slate-100 p-3 text-left hover:border-violet-200">
              <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: it.color }} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-800">{it.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-slate-500">
                  {it.kind === "hub" && <span className="inline-flex items-center gap-1" style={{ color: HUB_COLOR }}><GraduationCap size={11} /> Arise WorkHub{it.hub?.done ? " · done" : ""}</span>}
                  {it.kind === "task" && <span>Task</span>}{it.kind === "bill" && <span className="inline-flex items-center gap-1"><Receipt size={11} /> Bill</span>}{it.kind === "trip" && <span className="inline-flex items-center gap-1"><Plane size={11} /> Trip</span>}
                  {it.time && <span>{clock12(it.time)}{it.event?.endTime ? `–${clock12(it.event.endTime)}` : it.hub?.end ? `–${clock12(it.hub.end)}` : ""}</span>}
                  {(it.event?.location || it.hub?.location) && <span className="inline-flex items-center gap-1"><MapPin size={11} />{it.event?.location || it.hub?.location}</span>}
                  {it.event && it.event.repeat !== "none" && <span className="inline-flex items-center gap-1"><Repeat2 size={11} />{repeatWords(it.event)}</span>}
                </span>
                {it.members.length > 0 && <span className="mt-1.5 flex -space-x-1">{it.members.map((m) => <Avatar key={m} member={memberOf(family, m)} size="sm" />)}</span>}
              </span>
            </button>
          </li>)}</ul> : <p className="text-sm text-slate-500">Nothing planned. Tap + on a day to add something.</p>);
  /** The day opened in a pop-up by clicking it in the month (so its events show right there, not below the calendar). */
  const [dayPop, setDayPop] = useState<string | null>(null);

  const look = useActiveLook();
  const agenda = look ? Array.from({ length: 14 }, (_, n) => {
    const date = addDays(today, n), d = new Date(`${date}T12:00:00`);
    return { date, weekday: d.toLocaleDateString(undefined, { weekday: "short" }), day: String(d.getDate()), month: d.toLocaleDateString(undefined, { month: "short" }),
      items: [...eventsOn(family, date).map((e) => ({ id: e.id, time: e.time, title: e.title })), ...tasks.filter((t) => !t.done && t.due === date).map((t) => ({ id: t.id, time: t.time, title: t.title }))] };
  }) : [];
  const title = heading?.title ?? "Family calendar";
  /** Opens what was tapped: an event to edit, a task in Tasks, a Hub event in the Hub. */
  const openItem = (it: Item) => { if (it.event) setEditing({ ...it.event }); else if (it.kind === "task") onOpenTasks(); else if (it.kind === "hub") window.location.assign("/#/workhub"); };
  const pick = (d: string) => { setPicked(d); setMonth(d.slice(0, 7)); };
  // Marquee (the owner, Dec 30, 2026): the Agenda view becomes Marquee's Day view, and the rest takes its type and colors.
  const rootRef = useRef<HTMLDivElement>(null);
  const marquee = useMarqueeHere(rootRef);
  const marqueeItems = (d: string) => itemsOn(d).map((it) => ({ key: it.key, kind: it.kind, title: it.title, time: it.time, color: it.color,
    end: it.event?.endTime || it.hub?.end || undefined, where: it.event?.location || it.hub?.location || undefined }));
  const openKey = (date: string) => (key: string) => { const it = itemsOn(date).find((x) => x.key === key); if (it) openItem(it); };
  const calendarsPanel = <>
        <Panel eyebrow="Show" title="Calendars">
          <ul className="space-y-1">{family.calendars.map((c) => <li key={c.id} className="flex min-h-10 items-center gap-3">
            <span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: c.color }} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{c.name}</span>
            {c.url && <button type="button" onClick={() => void refreshLink(c)} disabled={!!linkBusy} className="rounded-lg p-1 text-slate-400 hover:text-violet-600 disabled:opacity-40" aria-label={`Refresh ${c.name}`}><RefreshCw size={14} className={linkBusy === c.id ? "animate-spin" : ""} /></button>}
            {c.url && <button type="button" onClick={() => { if (confirmed(`Unlink ${c.name}? Its events leave your calendar.`)) setFamily((f) => ({ ...f, calendars: f.calendars.filter((x) => x.id !== c.id), events: f.events.filter((e) => e.calendarId !== c.id) })); }} className="rounded-lg p-1 text-slate-300 hover:text-rose-500" aria-label={`Unlink ${c.name}`}><Trash2 size={14} /></button>}
            {!c.url && family.calendars.length > 1 && !family.events.some((e) => e.calendarId === c.id) && <button onClick={() => setFamily((f) => ({ ...f, calendars: f.calendars.filter((x) => x.id !== c.id) }))} className="rounded-lg p-1 text-slate-300 hover:text-rose-500" aria-label={`Remove ${c.name} calendar`}><Trash2 size={14} /></button>}
            <Toggle on={c.show} label={`Show ${c.name}`} onChange={(on) => setFamily((f) => ({ ...f, calendars: f.calendars.map((x) => (x.id === c.id ? { ...x, show: on } : x)) }))} />
          </li>)}</ul>
          {teacher && <div className="mt-1 rounded-xl border border-teal-100 bg-teal-50/60 p-2.5" data-testid="todo-hub-calendar">
            <div className="flex min-h-10 items-center gap-3">
              <span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: HUB_COLOR }} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold"><GraduationCap size={14} className="mr-1 inline text-teal-700" />Arise WorkHub</span>
              <Toggle on={family.layers.hub} label="Show Arise WorkHub calendar" onChange={(on) => setFamily((f) => ({ ...f, layers: { ...f.layers, hub: on } }))} />
            </div>
            {hubOn && <p className="pl-6 text-[11px] font-semibold text-slate-500">
              {hub.state === "loading" ? "Loading your Hub calendar…"
                : hub.state === "locked" ? <>Arise WorkHub isn’t on for this account.{!isNativeApp() && <> <a href="/#/billing" className="font-bold text-teal-700 underline">Get Arise WorkHub</a></>}</>
                : hub.state === "error" ? "Couldn’t reach your Hub calendar. It will try again when you change months."
                : <>Events from your Hub, shown here read-only. <a href="/#/workhub" className="inline-flex items-center gap-0.5 font-bold text-teal-700 underline">Edit in the Hub<ExternalLink size={10} /></a></>}
            </p>}
          </div>}
          {google.status?.configured && <div className="mt-2 rounded-xl border border-blue-100 bg-blue-50/60 p-2.5" data-testid="calendar-google">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><span className="h-3.5 w-3.5 shrink-0 rounded" style={{ background: GOOGLE_CAL.color }} />Google Calendar{googleOn && <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">On</span>}</p>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500" role="status">{googleNote || (googleOn ? `Connected${google.status.email ? ` as ${google.status.email}` : ""}. Your next 30 days refresh each time you open your calendar.` : "Show your Google Calendar here. Nothing on it is changed.")}</p>
            <button type="button" onClick={() => void (googleOn ? pullGoogle() : connectGoogle(token, "calendar", setGoogleNote))} disabled={googleBusy} className={plain + " mt-2 min-h-11"} data-testid="calendar-google-button">{googleBusy ? "Reading Google Calendar…" : googleOn ? "Refresh now" : "Connect Google Calendar"}</button>
          </div>}
          {phone && <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5" data-testid="life-iphone-calendar">
            <p className="text-sm font-semibold text-slate-800">iPhone Calendar</p>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{phoneNote || (hasPhone ? "Your iPhone's events refresh each time you open the app." : "Bring in every calendar on this iPhone: iCloud, Google, Outlook and school. Nothing on your iPhone is changed.")}</p>
            <button type="button" onClick={() => void importPhone()} disabled={phoneBusy} className={plain + " mt-2 min-h-11"}>{phoneBusy ? "Reading your iPhone…" : hasPhone ? "Refresh now" : "Connect iPhone Calendar"}</button>
          </div>}
          <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5" data-testid="life-calendar-link">
            <p className="text-sm font-semibold text-slate-800">Add a calendar link</p>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">{phone ? "For a school or work calendar that can't be added to your iPhone." : "Google, Outlook, iCloud or your school's calendar."} Paste its link (it ends in .ics). Nothing on that calendar is changed.</p>
            <form onSubmit={connectLink} className="mt-2 flex gap-2">
              <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… .ics" aria-label="Calendar link" className={inputClass + " min-w-0"} data-testid="life-calendar-link-input" />
              <button type="submit" disabled={!link.trim() || !!linkBusy} className={primary} aria-label="Link calendar">{linkBusy === "new" ? <RefreshCw size={16} className="animate-spin" /> : <Link2 size={17} />}</button>
            </form>
            {linkNote && <p className="mt-2 text-[11px] font-semibold text-slate-600" role="status">{linkNote}</p>}
          </div>
          <form onSubmit={addCalendar} className="mt-3 flex gap-2"><input value={newCal} onChange={(e) => setNewCal(e.target.value)} maxLength={40} placeholder="New calendar (e.g. Soccer)" aria-label="New calendar name" className={inputClass + " min-w-0"} /><button type="submit" className={primary} aria-label="Add calendar"><Plus size={17} /></button></form>
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="mb-2 text-[11px] font-black uppercase tracking-wider text-slate-400">Also show</p>
            {([["tasks", "Tasks with due dates", CalendarDays], ["bills", "Bill due dates", Receipt], ["trips", "Trips", Plane]] as const).map(([key, label, Icon]) => <div key={key} className="flex min-h-10 items-center gap-3">
              <Icon size={15} className="text-slate-400" /><span className="flex-1 text-sm font-semibold">{label}</span>
              <Toggle on={family.layers[key]} label={`Show ${label}`} onChange={(on) => setFamily((f) => ({ ...f, layers: { ...f.layers, [key]: on } }))} />
            </div>)}
          </div>
          {family.members.length > 0 && <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-400"><Users size={12} /> Only show events for</p>
            <MemberPicker members={family.members} value={who} onChange={setWho} multi />
            {who.length > 0 && <button onClick={() => setWho([])} className="mt-2 text-xs font-bold text-violet-600">Show everyone</button>}
          </div>}
        </Panel>
  </>;
  const sideColumn = <div className="space-y-5">
        <Panel eyebrow={picked === today ? "Today" : "Selected day"} title={shortDate(picked, { weekday: "long", month: "long", day: "numeric" })} right={<button onClick={() => add()} className={plain} aria-label="Add event on this day"><Plus size={16} /></button>}>
          {dayList(dayItems)}
        </Panel>
    {calendarsPanel}
        {upcoming.length > 0 && <Panel eyebrow="Next two weeks" title="Coming up">
          <ul className="space-y-2.5">{upcoming.map((it) => <li key={it.key + it.date}><button onClick={() => { setPicked(it.date); setMonth(it.date.slice(0, 7)); }} className="flex w-full items-center gap-3 text-left">
            <span className="w-14 shrink-0 text-[11px] font-black uppercase text-violet-600">{it.date === today ? "Today" : shortDate(it.date, { weekday: "short", day: "numeric" })}</span>
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} /><span className="min-w-0 flex-1 truncate text-xs font-semibold">{it.title}</span>
            {it.time && <span className="shrink-0 text-[11px] text-slate-400">{clock12(it.time)}</span>}
          </button></li>)}</ul>
        </Panel>}
  </div>;
  // Week: the 7 days (Sunday first, like the month) of the picked day's week, each a column of what's on.
  const weekStart = addDays(picked, -fromDay(picked).getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // Agenda: two weeks from the picked day, one row a day; the mini month picks the day.
  const agendaDays = Array.from({ length: 14 }, (_, i) => addDays(picked, i));
  const itemLine = (it: Item) => <button key={it.key} type="button" onClick={() => openItem(it)} data-focus={it.kind === "event" ? `event:${it.key}` : undefined}
    className="flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50">
    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: it.color }} />
    <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium text-slate-900">{it.title}</span>
    {it.time && <span className="shrink-0 text-[12.5px] text-slate-500">{clock12(it.time)}</span>}
  </button>;
  return <div className="space-y-5" ref={rootRef} data-mq-cal={marquee ? "" : undefined}>
    {look && <LookAgenda look={look} days={agenda} onPick={setPicked} />}
    {/* One row (the owner, Dec 7, 2026): the title, then the view, Fill with AI, Copy link and New event. */}
    <div className="flex flex-wrap items-center justify-between gap-3" data-testid="calendar-head">
      <h1 className="min-w-0 text-[28px] font-bold leading-tight tracking-[-0.02em] text-slate-900 sm:text-[30px]">{title}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Calendar view" className="flex rounded-lg bg-slate-100 p-[3px]" data-testid="calendar-views">{CAL_VIEWS.map(([k, label]) =>
          <button key={k} type="button" role="tab" aria-selected={calView === k} onClick={() => setCalView(k)} data-testid={`calendar-view-${k}`}
            className={`min-h-9 rounded-md px-3 text-[13px] ${calView === k ? "bg-white font-semibold text-slate-900 shadow-sm" : "font-medium text-slate-500"}`}>{marquee && k === "agenda" ? "Day" : label}</button>)}</div>
        {onFill && <FillWithAiButton onClick={onFill} label="Calendar" />}
        <ShareButton target="calendar" title={title} say={say} label="Copy link" />
        <button onClick={() => add()} className={primary + " min-h-11 px-5"}><Plus size={18} /> New event</button>
      </div>
    </div>

    {calView === "month" && <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <Panel className="self-start" title={first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        right={<><button onClick={() => shiftMonth(-1)} className={plain} aria-label="Previous month"><ChevronLeft size={17} /></button><button onClick={() => { setMonth(today.slice(0, 7)); setPicked(today); }} className={plain}>Today</button><button onClick={() => shiftMonth(1)} className={plain} aria-label="Next month"><ChevronRight size={17} /></button></>}>
        <style>{`.fc-month{container-type:inline-size}.fc-chips{display:flex}.fc-dots{display:none}@container (max-width:520px){.fc-chips{display:none}.fc-dots{display:flex}}`}</style>
        <div className="fc-month"><div className="grid grid-cols-7 gap-px overflow-hidden rounded-2xl border border-slate-100 bg-slate-100 text-xs">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="bg-slate-50 py-2 text-center text-[11px] font-black uppercase tracking-wider text-slate-400"><span className="sm:hidden">{d[0]}</span><span className="hidden sm:inline">{d}</span></div>)}
          {cells.map((d) => {
            const items = itemsOn(d);
            const inMonth = d.slice(0, 7) === month;
            return <div key={d} className={`group relative ${inMonth ? "bg-white" : "bg-slate-50/70"}`}>
              <button type="button" onClick={(e) => { e.stopPropagation(); add(d); }} aria-label={`Add an event on ${shortDate(d)}`} title="Add an event"
                className="absolute right-1 top-1 z-10 hidden h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white opacity-0 shadow-sm transition hover:bg-violet-700 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)_and_(min-width:640px)]:inline-flex"><Plus size={14} /></button>
              <button type="button" onClick={() => { setPicked(d); setDayPop(d); }} onDoubleClick={() => { setDayPop(null); add(d); }} aria-label={`${shortDate(d)}, ${items.length} item${items.length === 1 ? "" : "s"}. Open the day`} aria-pressed={picked === d}
              className={`flex h-full w-full min-h-[64px] flex-col gap-1 p-1.5 text-left transition sm:min-h-[104px] ${inMonth ? "" : "text-slate-400"} ${picked === d ? "ring-2 ring-inset ring-violet-500" : "hover:bg-violet-50/40"}`}>
              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${d === today ? "bg-violet-600 text-white" : ""}`}>{Number(d.slice(8))}</span>
              <span className="fc-chips min-w-0 flex-col gap-0.5">{items.slice(0, 3).map((it) => <span key={it.key} title={`${it.time ? clock12(it.time) + " " : ""}${it.title}`} className="cal-chip rounded-md px-1.5 py-0.5 text-[11px] font-bold leading-tight" style={{ background: it.color + "1f", color: it.color, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{it.title}</span>)}{items.length > 3 && <span className="px-1 text-[11px] font-bold text-slate-500">+{items.length - 3} more</span>}</span>
              <span className="fc-dots flex-wrap items-center gap-0.5">{items.slice(0, 4).map((it) => <span key={it.key} className="h-2 w-2 rounded-full" style={{ background: it.color }} />)}{items.length > 4 && <span className="text-[10px] font-bold leading-none text-slate-500">+{items.length - 4}</span>}</span>
            </button></div>;
          })}
        </div></div>
      </Panel>
      {sideColumn}
    </div>}

    {calView === "week" && <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
      <Panel className="self-start" title={`${shortDate(weekDays[0], { month: "short", day: "numeric" })} – ${shortDate(weekDays[6], { month: "short", day: "numeric" })}`}
        right={<><button onClick={() => pick(addDays(picked, -7))} className={plain} aria-label="Previous week"><ChevronLeft size={17} /></button><button onClick={() => pick(today)} className={plain}>Today</button><button onClick={() => pick(addDays(picked, 7))} className={plain} aria-label="Next week"><ChevronRight size={17} /></button></>}>
        <div className="-mx-1 overflow-x-auto px-1" data-testid="calendar-week"><div className="grid min-w-[760px] grid-cols-7 gap-2">{weekDays.map((d) => {
          const items = itemsOn(d);
          return <div key={d} className={`flex min-w-0 flex-col gap-1 rounded-xl p-2 ${d === today ? "bg-violet-50" : "bg-slate-50"}`}>
            <div className="flex items-baseline justify-between gap-1 px-1 pb-1">
              <button type="button" onClick={() => setPicked(d)} className="flex items-baseline gap-1.5 text-left"><span className={`text-[11px] font-semibold uppercase ${d === today ? "text-violet-600" : "text-slate-500"}`}>{shortDate(d, { weekday: "short" })}</span><span className={`text-lg font-bold ${d === today ? "text-violet-600" : "text-slate-900"}`}>{Number(d.slice(8))}</span></button>
              <button type="button" onClick={() => add(d)} aria-label={`Add an event on ${shortDate(d)}`} className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-white hover:text-violet-600"><Plus size={14} /></button>
            </div>
            {items.length ? items.map((it) => <button key={it.key} type="button" onClick={() => openItem(it)} className="rounded-lg border border-slate-100 bg-white px-2 py-1.5 text-left text-[12.5px] font-semibold leading-snug hover:border-violet-200" style={{ color: it.color }}>
              {it.time && <span className="block text-[11px] font-medium text-slate-500">{clock12(it.time)}</span>}{it.title}</button>)
              : <p className="px-1 text-[12px] text-slate-400">Nothing</p>}
          </div>;
        })}</div></div>
      </Panel>
      {sideColumn}
    </div>}

    {/* On a phone the days you have come straight after the little month, and the list of calendars after them
        (it used to push the agenda a whole screen down; the owner's audit, Dec 13, 2026). Side by side on a big screen. */}
    {calView === "agenda" && marquee && <div className="space-y-6">
      <MarqueeCalendarDay today={today} picked={picked} onPick={pick} itemsOn={marqueeItems} onAdd={(d) => add(d)} onOpen={(key) => openKey(picked)(key)} />
      {calendarsPanel}
    </div>}
    {calView === "agenda" && !marquee && <div className="grid grid-cols-1 gap-8 lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]" data-testid="calendar-agenda">
      <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
        <section aria-label="Pick a day">
          <div className="flex items-center justify-between"><h2 className="text-[15px] font-bold text-slate-900">{first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2>
            <div className="flex"><button onClick={() => shiftMonth(-1)} aria-label="Previous month" className="grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100"><ChevronLeft size={16} /></button><button onClick={() => pick(today)} className="h-9 rounded-md px-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-100">Today</button><button onClick={() => shiftMonth(1)} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-md text-slate-500 hover:bg-slate-100"><ChevronRight size={16} /></button></div></div>
          <div className="mt-2 grid grid-cols-7 text-center" data-testid="calendar-mini-month">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="py-1 text-[11px] font-semibold text-slate-400">{d}</span>)}
            {cells.map((d) => { const has = itemsOn(d).length > 0, inMonth = d.slice(0, 7) === month;
              return <button key={d} type="button" onClick={() => setPicked(d)} aria-label={shortDate(d, { weekday: "long", month: "long", day: "numeric" })} aria-pressed={picked === d}
                className={`relative mx-auto grid h-8 w-8 place-items-center rounded-full text-[12.5px] ${d === today ? "bg-violet-600 font-bold text-white" : picked === d ? "font-semibold text-violet-700 ring-2 ring-violet-500" : inMonth ? "text-slate-800 hover:bg-slate-100" : "text-slate-300 hover:bg-slate-100"}`}>
                {Number(d.slice(8))}{has && d !== today && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-violet-500" />}</button>; })}
          </div>
        </section>
      </div>
      <div className="min-w-0 self-start lg:col-start-1 lg:row-start-2">{calendarsPanel}</div>
      <ul className="row-start-2 min-w-0 self-start border-t border-slate-100 lg:col-start-2 lg:row-span-2 lg:row-start-1" data-testid="calendar-agenda-list">{agendaDays.map((d) => { const items = itemsOn(d);
        return <li key={d} className="flex gap-5 border-b border-slate-100 py-4">
          <button type="button" onClick={() => add(d)} aria-label={`Add an event on ${shortDate(d)}`} title="Add an event" className="w-14 shrink-0 self-start pt-1 text-left">
            <span className={`block text-[12px] font-semibold uppercase ${d === today ? "text-violet-600" : "text-slate-500"}`}>{shortDate(d, { weekday: "short" })}</span>
            <span className={`block text-[26px] font-bold leading-none ${d === today ? "text-violet-600" : "text-slate-900"}`}>{Number(d.slice(8))}</span>
          </button>
          <div className="min-w-0 flex-1">{items.length ? items.map(itemLine) : <button type="button" onClick={() => add(d)} className="px-2 py-1.5 text-[14px] text-slate-400 hover:text-violet-600">Nothing planned</button>}</div>
        </li>; })}</ul>
    </div>}

    {dayPop && !editing && <Modal eyebrow={dayPop === today ? "Today" : "Day"} title={shortDate(dayPop, { weekday: "long", month: "long", day: "numeric" })} onClose={() => setDayPop(null)}>
      <div className="space-y-4">
        <button type="button" onClick={() => add(dayPop)} className={primary + " min-h-11 w-full justify-center px-5"}><Plus size={18} /> Add an event on this day</button>
        {dayList(itemsOn(dayPop), () => setDayPop(null))}
      </div>
    </Modal>}
    {editing && <Modal title={family.events.some((e) => e.id === editing.id) ? "Edit event" : "New event"} onClose={() => setEditing(null)}>
      <form onSubmit={save} className="min-w-0 space-y-5">
        <input autoFocus required maxLength={120} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} aria-label="What"
          className="block w-full min-w-0 border-0 border-b-2 border-slate-200 bg-transparent px-1 pb-2 text-[22px] font-black text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-violet-500" placeholder="What's happening?" />
        <FormGroup title="When">
          <FormRow label="Date" icon={<CalendarDays size={15} />}><PickField type="date" required label="Date" value={editing.date} onChange={(v) => setEditing({ ...editing, date: v })} /></FormRow>
          <FormRow label="Starts" icon={<Clock size={15} />}><PickField type="time" label="Starts" empty="All day" value={editing.time} onChange={(v) => setEditing({ ...editing, time: v })} /></FormRow>
          <FormRow label="Ends" icon={<Clock size={15} />}><PickField type="time" label="Ends" empty={editing.time ? "Add" : "—"} disabled={!editing.time} value={editing.endTime} onChange={(v) => setEditing({ ...editing, endTime: v })} /></FormRow>
          <FormRow label="Repeats" icon={<Repeat size={15} />}><select value={editing.repeat} data-testid="event-repeat" onChange={(e) => { const repeat = e.target.value as EventRepeat; setEditing({ ...editing, repeat, ...(repeat === "days" && !editing.days?.length ? { days: [fromDay(editing.date).getDay()] } : {}) }); }} className={rowSelect}>{EVENT_REPEAT_VALUES.map((v) => <option key={v} value={v}>{EVENT_REPEAT_LABEL[v]}</option>)}</select></FormRow>
          {editing.repeat === "days" && <div className="px-4 py-3" role="group" aria-label="Repeat on">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Repeat on</p>
            <div className="flex flex-wrap gap-1.5">{WEEKDAY_SHORT.map((d, i) => { const on = !!editing.days?.includes(i); return (
              <button key={d} type="button" aria-pressed={on} aria-label={WEEKDAY_FULL[i]} data-testid={`event-day-${i}`} onClick={() => { const next = on ? (editing.days || []).filter((x) => x !== i) : [...(editing.days || []), i]; setEditing({ ...editing, days: next.sort() }); }}
                className={`h-10 w-10 rounded-full text-sm font-bold transition ${on ? "bg-violet-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{d}</button>); })}</div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
              <button type="button" onClick={() => setEditing({ ...editing, days: [1, 2, 3, 4, 5] })} className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">Mon–Fri</button>
              <button type="button" onClick={() => setEditing({ ...editing, days: [1, 3, 5] })} className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">Mon, Wed, Fri</button>
              <button type="button" onClick={() => setEditing({ ...editing, days: [2, 4] })} className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">Tue, Thu</button>
            </div>
          </div>}
          {editing.repeat !== "none" && <FormRow label="Ends" icon={<CalendarDays size={15} />}><PickField type="date" label="Ends" empty="Never" value={editing.until || ""} onChange={(v) => setEditing({ ...editing, until: v })} /></FormRow>}
        </FormGroup>
        <FormGroup title="Details">
          <FormRow label="Calendar" icon={<CalendarDays size={15} />}><select value={editing.calendarId} onChange={(e) => setEditing({ ...editing, calendarId: e.target.value })} className={rowSelect}>{family.calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></FormRow>
          <FormRow label="Where" icon={<MapPin size={15} />}><input maxLength={160} value={editing.location} onChange={(e) => setEditing({ ...editing, location: e.target.value })} className={rowInput} placeholder="Add a place" /></FormRow>
          <FormRow label="Notes" icon={<StickyNote size={15} />} stack><textarea rows={2} maxLength={1000} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className={rowInput.replace("text-right", "text-left") + " resize-none font-medium"} placeholder="Bring shin guards and water" /></FormRow>
        </FormGroup>
        <div className="min-w-0"><p className="mb-1.5 px-1 text-[11px] font-black uppercase tracking-[.12em] text-slate-500">Who's going</p><MemberPicker members={family.members} value={editing.memberIds} onChange={(ids) => setEditing({ ...editing, memberIds: ids })} multi /></div>
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button type="submit" className={primary + " flex-1 px-5"}><Check size={17} /> Save event</button>
          <button type="button" onClick={() => setEditing(null)} className={plain}>Cancel</button>
          {phone && editing.calendarId !== PHONE_CAL.id && editing.title.trim() && editing.date && <button type="button" onClick={() => addToIphoneCalendar({ title: editing.title.trim(), date: editing.date, start: editing.time, end: editing.endTime, location: editing.location, notes: editing.notes }).catch((e) => say(e?.message || "Couldn't open the iPhone Calendar."))} className={plain} data-testid="life-event-to-iphone"><CalendarDays size={16} /> Add to iPhone Calendar</button>}
          {family.events.some((e) => e.id === editing.id) && <button type="button" onClick={() => remove(editing)} className={danger} aria-label="Delete event"><Trash2 size={17} /></button>}
        </div>
      </form>
    </Modal>}
    {/* Calendars shared with people or a team (shared/collab.ts): "Share this" moves a calendar's events into a shared copy. */}
    <SharedSection kind="calendar" seeds={family.calendars.filter((c) => c.id !== PHONE_CAL.id && family.events.some((e) => e.calendarId === c.id)).map((c) => ({ id: c.id, title: c.name,
      data: () => ({ events: family.events.filter((e) => e.calendarId === c.id).map((e) => ({ id: e.id, title: e.title, date: e.date, start: e.time || "", end: e.endTime || "", notes: e.notes || "", by: null })) }),
      moved: () => setFamily((f) => ({ ...f, events: f.events.filter((e) => e.calendarId !== c.id) })) }))}
      onKeep={(_title, data) => setFamily((f) => ({ ...f, events: [...f.events, ...data.events.map((e) => ({ id: makeId(), title: e.title, date: e.date, time: e.start, endTime: e.end, calendarId: f.calendars[0]?.id ?? "", memberIds: [], location: "", notes: e.notes, repeat: "none" as const }))] }))} />
  </div>;
}
