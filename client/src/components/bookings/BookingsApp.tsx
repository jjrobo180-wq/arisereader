// Arise Bookings (Dec 20, 2026): your own booking page, like Calendly. A premium plugin in every hub
// (#/pro?app=bookings, opened inside the hub by pages/ProApps.tsx). Set your meeting types and open hours; people book
// at arisetodo.com/b/<name> (pages/BookPage.tsx) and it lands on your calendar. Server: server/ariseBookings.ts.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, CalendarClock, CalendarX, Check, Clock, Copy, ExternalLink, Globe, Loader2, MapPin, Pencil, Phone, Plus, RefreshCw, Trash2, Video, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AppHead, Empty, QrCode, Seg, Sheet, Toggle, copyText, hereHub, kitApi, useToast } from "@/components/premium-kit/kit";
import {
  LOCATION_LABEL, TYPE_COLORS, cleanConfig, cleanType, configProblem, emptyConfig, slugOk, slugify, sortBookings, whenIn, zoneName,
  type Booking, type BookingConfig, type LocationKind, type MeetingType, type TimeWindow,
} from "@shared/ariseBookings";

type Tab = "bookings" | "types" | "hours" | "page";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LOC_ICON: Record<LocationKind, typeof Video> = { video: Video, phone: Phone, inperson: MapPin, custom: Globe };
const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Denver"; } catch { return "America/Denver"; } };
const ZONES = (() => { try { return (Intl as any).supportedValuesOf?.("timeZone") as string[] || []; } catch { return []; } })();
const hm = (t: string) => { const [h, m] = t.split(":").map(Number); return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };

export default function BookingsApp() {
  const { token, user } = useAuth();
  const [cfg, setCfg] = useState<BookingConfig | null>(null);
  const [saved, setSaved] = useState<BookingConfig | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [siteUrl, setSiteUrl] = useState("https://arisetodo.com");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("bookings");
  const [busy, setBusy] = useState(false);
  const { say, node: toast } = useToast();

  const load = useCallback(async () => {
    setState("loading");
    try {
      const r = await kitApi<{ config: BookingConfig | null; bookings: Booking[]; siteUrl: string }>(token, "/api/bookings/me");
      setSiteUrl(r.siteUrl || siteUrl); setBookings(r.bookings || []);
      const c = r.config ? cleanConfig(r.config) : null;
      setSaved(c); setCfg(c); setState("ready");
    } catch (e: any) { setErr(e.message); setState("error"); }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (token) void load(); }, [token, load]);

  const save = async (next: BookingConfig, msg = "Saved.") => {
    setBusy(true);
    try {
      const r = await kitApi<{ config: BookingConfig; problem: string }>(token, "/api/bookings/me", { method: "PUT", body: JSON.stringify({ config: next }) });
      const c = cleanConfig(r.config); setSaved(c); setCfg(c);
      say(r.problem ? `Saved. One more thing: ${r.problem}` : msg);
      return true;
    } catch (e: any) { say(e.message); return false; } finally { setBusy(false); }
  };
  const dirty = !!cfg && JSON.stringify(cfg) !== JSON.stringify(saved);

  if (state === "loading") return <Shell><div className="grid place-items-center py-20 pk-faint"><Loader2 className="h-6 w-6 animate-spin" /></div></Shell>;
  if (state === "error") return <Shell><Empty icon={<CalendarX className="h-6 w-6" />} title="Bookings didn't open" text={err} action={<button type="button" className="pk-btn pk-second" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</button>} /></Shell>;
  if (!saved || !cfg) return <Shell><Setup token={token} name={user?.displayName || ""} onSave={(c) => save(c, "Your booking page is live!")} busy={busy} /></Shell>;

  const link = `${siteUrl}/b/${saved.handle}`;
  const problem = configProblem(saved);
  return <Shell toast={toast}>
    <AppHead icon={<CalendarCheck className="h-6 w-6" />} title="Bookings" sub={<a href={link} target="_blank" rel="noreferrer" className="underline">{link.replace(/^https?:\/\//, "")}</a>}
      right={<><button type="button" className="pk-btn pk-second" onClick={async () => say((await copyText(link)) ? "Link copied. Send it to anyone." : link)} data-testid="bk-copy"><Copy className="h-4 w-4" />Copy link</button>
        <a className="pk-btn pk-primary" href={link} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" />View page</a></>} />
    {(problem || saved.paused) && <div className="pk-warn p-4 text-sm font-semibold" data-testid="bk-warn">{saved.paused ? "Your page is paused: nobody can book right now. Turn it back on under Page." : `Your page can't take bookings yet. ${problem}`}</div>}
    <Seg label="Bookings pages" value={tab} onChange={setTab} options={[{ id: "bookings", label: "Bookings" }, { id: "types", label: "Meeting types" }, { id: "hours", label: "Hours" }, { id: "page", label: "Page & sharing" }]} />
    {tab === "bookings" && <BookingsList list={bookings} cfg={saved} token={token} setList={setBookings} say={say} reload={load} />}
    {tab === "types" && <Types cfg={cfg} setCfg={setCfg} />}
    {tab === "hours" && <Hours cfg={cfg} setCfg={setCfg} />}
    {tab === "page" && <PageSettings cfg={cfg} setCfg={setCfg} link={link} token={token} saved={saved} />}
    {dirty && tab !== "bookings" && <div className="sticky bottom-3 z-30 flex items-center justify-end gap-2 rounded-2xl p-2 shadow-lg" style={{ background: "var(--pk-card)", border: "1px solid var(--pk-line)" }}>
      <span className="pk-sub mr-auto pl-2 text-sm font-semibold">Unsaved changes</span>
      <button type="button" className="pk-btn pk-second" onClick={() => setCfg(saved)}>Undo</button>
      <button type="button" className="pk-btn pk-primary" disabled={busy} onClick={() => void save(cfg)} data-testid="bk-save">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Save</button>
    </div>}
  </Shell>;
}

function Shell({ children, toast }: { children: React.ReactNode; toast?: React.ReactNode }) {
  return <div className="pk-root mx-auto max-w-3xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" style={{ ["--pk-accent" as any]: "#2563eb" }} data-testid="bookings-app">{children}{toast}</div>;
}

function HandleField({ value, onChange, token, mine }: { value: string; onChange: (v: string) => void; token: string | null; mine?: string }) {
  const [free, setFree] = useState<boolean | null>(null);
  useEffect(() => {
    if (!slugOk(value)) { setFree(null); return; }
    if (value === mine) { setFree(true); return; }
    const t = window.setTimeout(() => { kitApi<{ free: boolean }>(token, `/api/bookings/handle?h=${encodeURIComponent(value)}`).then((r) => setFree(r.free)).catch(() => setFree(null)); }, 350);
    return () => window.clearTimeout(t);
  }, [value, token, mine]);
  return <label className="block"><span className="pk-label">Your link</span>
    <div className="flex items-center gap-1"><span className="pk-faint shrink-0 text-sm">arisetodo.com/b/</span><input className="pk-input" value={value} onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40))} data-testid="bk-handle" /></div>
    <span className={`mt-1 block text-xs font-semibold ${!slugOk(value) || free === false ? "pk-bad" : "pk-good"}`}>{!slugOk(value) ? "3 to 40 letters, numbers and dashes." : free === false ? "That one is taken." : free ? "It's yours." : " "}</span>
  </label>;
}

function Setup({ token, name, onSave, busy }: { token: string | null; name: string; onSave: (c: BookingConfig) => Promise<boolean>; busy: boolean }) {
  const [c, setC] = useState(() => { const e = emptyConfig(name, localZone()); return { ...e, calendar: hereHub() } as BookingConfig; });
  return <div className="space-y-4" data-testid="bk-setup">
    <div className="pk-hero p-6"><span className="pk-icon mb-3 h-12 w-12"><CalendarCheck className="h-6 w-6" /></span>
      <h1 className="text-2xl font-black">Let people book time with you</h1>
      <p className="pk-sub mt-1 text-sm">Share one link. People pick a time that's free on your calendar, in their own time zone, and it lands on your calendar with their details. No more back-and-forth.</p></div>
    <div className="pk-card space-y-4 p-5">
      <label className="block"><span className="pk-label">Your name</span><input className="pk-input" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value, handle: c.handle && c.handle !== slugify(c.name) ? c.handle : slugify(e.target.value) })} placeholder="Ms. Rivera" data-testid="bk-name" /></label>
      <HandleField value={c.handle} onChange={(handle) => setC({ ...c, handle })} token={token} />
      <label className="block"><span className="pk-label">Bookings go on</span><select className="pk-input" value={c.calendar} onChange={(e) => setC({ ...c, calendar: e.target.value as "life" | "work" })}><option value="life">My LifeHub calendar</option><option value="work">My WorkHub calendar</option></select>
        <span className="pk-faint mt-1 block text-xs">Times already on that calendar are never offered.</span></label>
      <p className="pk-sub text-sm">You start with Monday to Friday, 9 to 5, and a 30-minute meeting. Change anything after.</p>
      <button type="button" className="pk-btn pk-primary w-full" disabled={busy || !c.name.trim() || !slugOk(c.handle)} onClick={() => void onSave(c)} data-testid="bk-create">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Make my booking page</button>
    </div>
  </div>;
}

function BookingsList({ list, cfg, token, setList, say, reload }: { list: Booking[]; cfg: BookingConfig; token: string | null; setList: (l: Booking[]) => void; say: (m: string) => void; reload: () => void }) {
  const [show, setShow] = useState<"up" | "past">("up");
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const { up, past } = useMemo(() => sortBookings(list), [list]);
  const shown = show === "up" ? up : past;
  const remove = async (b: Booking) => { try { await kitApi(token, `/api/bookings/me/${b.id}`, { method: "DELETE" }); setList(list.filter((x) => x.id !== b.id)); say("Removed."); } catch (e: any) { say(e.message); } };
  return <div className="space-y-3">
    <div className="flex items-center gap-2"><Seg label="Which bookings" value={show} onChange={setShow} options={[{ id: "up", label: `Upcoming (${up.filter((b) => b.status === "confirmed").length})` }, { id: "past", label: "Past" }]} /><span className="flex-1" /><button type="button" className="pk-icon-btn" aria-label="Refresh" onClick={reload}><RefreshCw className="h-5 w-5" /></button></div>
    {!shown.length ? <Empty icon={<CalendarClock className="h-6 w-6" />} title={show === "up" ? "No upcoming bookings" : "Nothing here yet"} text={show === "up" ? "Share your link: put it in your email signature, on your website or in a text. Bookings show up here and on your calendar." : "Past bookings show here."} />
      : <ul className="space-y-2">{shown.map((b) => { const LI = LOC_ICON[b.location.kind]; const t = cfg.types.find((x) => x.id === b.typeId); return <li key={b.id} className="pk-card p-4" data-testid="bk-booking" style={{ opacity: b.status === "cancelled" ? 0.6 : 1 }}>
        <div className="flex items-start gap-3">
          <span className="mt-1 h-10 w-1.5 shrink-0 rounded-full" style={{ background: t?.color || "var(--pk-accent)" }} />
          <div className="min-w-0 flex-1">
            <p className="font-black">{whenIn(b.at, cfg.timeZone, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} <span className="pk-faint text-xs font-semibold">{zoneName(cfg.timeZone, b.at)}</span></p>
            <p className="text-sm font-bold">{b.name} · {b.typeName} · {b.minutes} min{b.status === "cancelled" ? <span className="pk-bad"> · cancelled{b.cancelledBy === "guest" ? " by them" : ""}</span> : null}</p>
            <p className="pk-sub truncate text-sm"><a className="underline" href={`mailto:${b.email}`}>{b.email}</a>{b.phone ? <> · <a className="underline" href={`tel:${b.phone}`}>{b.phone}</a></> : null}</p>
            <p className="pk-faint mt-1 flex items-center gap-1 text-xs"><LI className="h-3.5 w-3.5" />{b.location.detail || LOCATION_LABEL[b.location.kind]}{b.guestZone !== cfg.timeZone ? ` · their time: ${whenIn(b.at, b.guestZone, { hour: "numeric", minute: "2-digit" })} ${zoneName(b.guestZone, b.at)}` : ""}</p>
            {(b.notes || Object.keys(b.answers).length > 0) && <div className="pk-raised mt-2 space-y-1 p-3 text-sm">{b.notes && <p className="whitespace-pre-wrap">{b.notes}</p>}{t?.questions.filter((q) => b.answers[q.id]).map((q) => <p key={q.id}><b>{q.label}:</b> {b.answers[q.id]}</p>)}</div>}
            {b.cancelReason && <p className="pk-sub mt-1 text-sm italic">“{b.cancelReason}”</p>}
          </div>
          {b.status === "confirmed" && show === "up" ? <button type="button" className="pk-btn pk-danger min-h-9 px-3" onClick={() => setCancelling(b)} data-testid="bk-cancel"><X className="h-4 w-4" />Cancel</button>
            : <button type="button" className="pk-icon-btn" aria-label="Remove from the list" onClick={() => void remove(b)}><Trash2 className="h-4 w-4" /></button>}
        </div>
      </li>; })}</ul>}
    {cancelling && <CancelSheet b={cancelling} onClose={() => setCancelling(null)} onDone={(nb) => { setList(list.map((x) => (x.id === nb.id ? nb : x))); setCancelling(null); say(`Cancelled. ${nb.name} gets an email.`); }} token={token} />}
  </div>;
}

function CancelSheet({ b, onClose, onDone, token }: { b: Booking; onClose: () => void; onDone: (b: Booking) => void; token: string | null }) {
  const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  return <Sheet title={`Cancel ${b.name}'s booking?`} onClose={onClose}>
    <p className="pk-sub text-sm">{b.name} gets an email saying it's cancelled, with a link to pick another time. It comes off your calendar.</p>
    <label className="mt-4 block"><span className="pk-label">A message for them (optional)</span><textarea className="pk-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Something came up. Please pick another time." /></label>
    {err && <p className="pk-bad mt-2 text-sm">{err}</p>}
    <div className="mt-5 flex justify-end gap-2"><button type="button" className="pk-btn pk-second" onClick={onClose}>Keep it</button>
      <button type="button" className="pk-btn pk-primary" style={{ background: "var(--pk-bad)" }} disabled={busy} onClick={async () => { setBusy(true); try { const r = await kitApi<{ booking: Booking }>(token, `/api/bookings/me/${b.id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }); onDone(r.booking); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } }} data-testid="bk-cancel-confirm">Cancel booking</button></div>
  </Sheet>;
}

function Types({ cfg, setCfg }: { cfg: BookingConfig; setCfg: (c: BookingConfig) => void }) {
  const [edit, setEdit] = useState<MeetingType | null>(null);
  const put = (t: MeetingType) => setCfg({ ...cfg, types: cfg.types.some((x) => x.id === t.id) ? cfg.types.map((x) => (x.id === t.id ? t : x)) : [...cfg.types, t] });
  const add = () => setEdit(cleanType({ id: `t${Date.now().toString(36)}`, name: "New meeting", minutes: 30, color: TYPE_COLORS[cfg.types.length % TYPE_COLORS.length] }, cfg.types.length));
  return <div className="space-y-3">
    {cfg.types.map((t) => { const LI = LOC_ICON[t.location.kind]; return <div key={t.id} className="pk-card flex items-center gap-3 p-4" data-testid="bk-type">
      <span className="h-12 w-1.5 shrink-0 rounded-full" style={{ background: t.color }} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setEdit(t)}><p className="font-black">{t.name}</p><p className="pk-sub flex items-center gap-1 text-sm"><Clock className="h-3.5 w-3.5" />{t.minutes} min · <LI className="h-3.5 w-3.5" />{t.location.detail || LOCATION_LABEL[t.location.kind]}</p></button>
      <Toggle on={t.active} onChange={(active) => put({ ...t, active })} label={`Offer ${t.name}`} />
      <button type="button" className="pk-icon-btn" aria-label={`Edit ${t.name}`} onClick={() => setEdit(t)}><Pencil className="h-4 w-4" /></button>
    </div>; })}
    <button type="button" className="pk-btn pk-second w-full" onClick={add} data-testid="bk-add-type"><Plus className="h-4 w-4" />Add a meeting type</button>
    {edit && <TypeSheet t={edit} onClose={() => setEdit(null)} onSave={(t) => { put(t); setEdit(null); }} onDelete={cfg.types.some((x) => x.id === edit.id) ? () => { setCfg({ ...cfg, types: cfg.types.filter((x) => x.id !== edit.id) }); setEdit(null); } : undefined} />}
  </div>;
}

function TypeSheet({ t: start, onSave, onClose, onDelete }: { t: MeetingType; onSave: (t: MeetingType) => void; onClose: () => void; onDelete?: () => void }) {
  const [t, setT] = useState(start);
  const set = (p: Partial<MeetingType>) => setT({ ...t, ...p });
  return <Sheet title={start.name || "Meeting type"} onClose={onClose} wide testId="bk-type-sheet">
    <div className="space-y-4">
      <label className="block"><span className="pk-label">Name</span><input className="pk-input" value={t.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} data-testid="bk-type-name" /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="pk-label">How long</span><select className="pk-input" value={t.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60, 75, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? "" : "s"}`}</option>)}</select></label>
        <label><span className="pk-label">Start times every</span><select className="pk-input" value={t.step} onChange={(e) => set({ step: Number(e.target.value) })}>{[10, 15, 20, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      </div>
      <div><span className="pk-label">Colour</span><div className="flex gap-2">{TYPE_COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={t.color === c} className="h-8 w-8 rounded-full" style={{ background: c, outline: t.color === c ? "3px solid var(--pk-text)" : "none", outlineOffset: 2 }} onClick={() => set({ color: c })} />)}</div></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="pk-label">Where</span><select className="pk-input" value={t.location.kind} onChange={(e) => set({ location: { ...t.location, kind: e.target.value as LocationKind } })}>{(Object.keys(LOCATION_LABEL) as LocationKind[]).map((k) => <option key={k} value={k}>{LOCATION_LABEL[k]}</option>)}</select></label>
        <label><span className="pk-label">{t.location.kind === "video" ? "Video link (Zoom, Meet, Teams…)" : t.location.kind === "phone" ? "Who calls whom" : t.location.kind === "inperson" ? "Address" : "Details"}</span><input className="pk-input" value={t.location.detail} onChange={(e) => set({ location: { ...t.location, detail: e.target.value } })} maxLength={300} placeholder={t.location.kind === "video" ? "https://meet.google.com/…" : t.location.kind === "phone" ? "I'll call the number you give" : t.location.kind === "inperson" ? "Room 214, 123 Main St" : ""} /></label>
      </div>
      <p className="pk-faint -mt-2 text-xs">Video links and phone details go only in the confirmation email, never on the public page.</p>
      <label className="block"><span className="pk-label">Description</span><textarea className="pk-input" value={t.description} onChange={(e) => set({ description: e.target.value })} maxLength={1000} placeholder="What this meeting is for, and anything to bring." /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="pk-label">Free time before</span><select className="pk-input" value={t.bufferBefore} onChange={(e) => set({ bufferBefore: Number(e.target.value) })}>{[0, 5, 10, 15, 30, 45, 60].map((m) => <option key={m} value={m}>{m ? `${m} minutes` : "None"}</option>)}</select></label>
        <label><span className="pk-label">Free time after</span><select className="pk-input" value={t.bufferAfter} onChange={(e) => set({ bufferAfter: Number(e.target.value) })}>{[0, 5, 10, 15, 30, 45, 60].map((m) => <option key={m} value={m}>{m ? `${m} minutes` : "None"}</option>)}</select></label>
        <label><span className="pk-label">Book at least</span><select className="pk-input" value={t.noticeHours} onChange={(e) => set({ noticeHours: Number(e.target.value) })}>{[0, 1, 2, 4, 8, 12, 24, 48, 72, 168].map((h) => <option key={h} value={h}>{h === 0 ? "Any time before" : h < 24 ? `${h} hour${h === 1 ? "" : "s"} ahead` : `${h / 24} day${h === 24 ? "" : "s"} ahead`}</option>)}</select></label>
        <label><span className="pk-label">Up to</span><select className="pk-input" value={t.daysAhead} onChange={(e) => set({ daysAhead: Number(e.target.value) })}>{[7, 14, 30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days ahead</option>)}</select></label>
        <label><span className="pk-label">Most a day</span><select className="pk-input" value={t.maxPerDay} onChange={(e) => set({ maxPerDay: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n ? `${n} a day` : "No limit"}</option>)}</select></label>
      </div>
      <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" className="pk-check" checked={t.askPhone} onChange={(e) => set({ askPhone: e.target.checked })} />Ask for a phone number</label>
      <div><span className="pk-label">Questions to ask</span>
        {t.questions.map((q, i) => <div key={q.id} className="mb-2 flex items-center gap-2"><input className="pk-input" value={q.label} onChange={(e) => set({ questions: t.questions.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} placeholder="What would you like to talk about?" maxLength={160} />
          <label className="pk-sub flex shrink-0 items-center gap-1 text-xs font-semibold"><input type="checkbox" className="pk-check" checked={q.required} onChange={(e) => set({ questions: t.questions.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)) })} />Required</label>
          <button type="button" className="pk-icon-btn" aria-label="Remove question" onClick={() => set({ questions: t.questions.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button></div>)}
        {t.questions.length < 6 && <button type="button" className="pk-btn pk-second min-h-9" onClick={() => set({ questions: [...t.questions, { id: `q${Date.now().toString(36)}`, label: "", required: false }] })}><Plus className="h-4 w-4" />Add a question</button>}</div>
    </div>
    <div className="mt-6 flex flex-wrap justify-between gap-2">{onDelete ? <button type="button" className="pk-btn pk-danger" onClick={() => { if (window.confirm(`Delete ${start.name}? Bookings already made stay.`)) onDelete(); }}><Trash2 className="h-4 w-4" />Delete</button> : <span />}
      <div className="flex gap-2"><button type="button" className="pk-btn pk-second" onClick={onClose}>Cancel</button><button type="button" className="pk-btn pk-primary" onClick={() => { const c = cleanType({ ...t, questions: t.questions.filter((q) => q.label.trim()) }, 0); if (c) onSave({ ...c, id: t.id }); }} data-testid="bk-type-done">Done</button></div></div>
  </Sheet>;
}

function WindowsEditor({ windows, onChange, label }: { windows: TimeWindow[]; onChange: (w: TimeWindow[]) => void; label: string }) {
  return <div className="space-y-2">
    {windows.map((w, i) => <div key={i} className="flex items-center gap-2">
      <input type="time" className="pk-input w-auto" step={300} value={w.start} aria-label={`${label}: from`} onChange={(e) => onChange(windows.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
      <span className="pk-faint">to</span>
      <input type="time" className="pk-input w-auto" step={300} value={w.end} aria-label={`${label}: until`} onChange={(e) => onChange(windows.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
      <button type="button" className="pk-icon-btn" aria-label="Remove these hours" onClick={() => onChange(windows.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
    </div>)}
    {windows.length < 6 && <button type="button" className="pk-chip" onClick={() => { const last = windows[windows.length - 1]; onChange([...windows, last ? { start: last.end, end: last.end < "20:00" ? `${String(Math.min(23, Number(last.end.slice(0, 2)) + 2)).padStart(2, "0")}:00` : "23:00" } : { start: "09:00", end: "17:00" }]); }}><Plus className="h-3.5 w-3.5" />{windows.length ? "More hours" : "Add hours"}</button>}
  </div>;
}

function Hours({ cfg, setCfg }: { cfg: BookingConfig; setCfg: (c: BookingConfig) => void }) {
  const [date, setDate] = useState("");
  const setDay = (d: number, w: TimeWindow[]) => setCfg({ ...cfg, weekly: cfg.weekly.map((x, i) => (i === d ? w : x)) });
  const today = new Date().toISOString().slice(0, 10);
  return <div className="space-y-4">
    <div className="pk-card p-4"><p className="font-black">Weekly hours</p><p className="pk-sub text-sm">When people can book, in {cfg.timeZone.replace(/_/g, " ")} time. Guests see times in their own zone.</p>
      <div className="mt-3 divide-y" style={{ borderColor: "var(--pk-line)" }}>{[1, 2, 3, 4, 5, 6, 0].map((d) => <div key={d} className="flex flex-wrap items-start gap-3 py-3" style={{ borderColor: "var(--pk-line)" }}>
        <label className="flex w-32 items-center gap-2 pt-2 text-sm font-bold"><input type="checkbox" className="pk-check" checked={cfg.weekly[d].length > 0} onChange={(e) => setDay(d, e.target.checked ? [{ start: "09:00", end: "17:00" }] : [])} />{DAYS[d]}</label>
        {cfg.weekly[d].length ? <WindowsEditor windows={cfg.weekly[d]} onChange={(w) => setDay(d, w)} label={DAYS[d]} /> : <span className="pk-faint pt-2 text-sm">Closed</span>}
        {cfg.weekly[d].length > 0 && <button type="button" className="pk-chip ml-auto mt-1" onClick={() => setCfg({ ...cfg, weekly: cfg.weekly.map((x, i) => (i >= 1 && i <= 5 ? cfg.weekly[d].map((y) => ({ ...y })) : x)) })} title="Copy to Monday to Friday"><Copy className="h-3.5 w-3.5" />Weekdays</button>}
      </div>)}</div></div>
    <div className="pk-card p-4"><p className="font-black">Days off and special hours</p><p className="pk-sub text-sm">A holiday, a day you're away, or a day with different hours.</p>
      <div className="mt-3 flex flex-wrap gap-2"><input type="date" className="pk-input w-auto" min={today} value={date} onChange={(e) => setDate(e.target.value)} data-testid="bk-override-date" />
        <button type="button" className="pk-btn pk-second" disabled={!date} onClick={() => { setCfg({ ...cfg, overrides: [...cfg.overrides.filter((o) => o.date !== date), { date, windows: [] }] }); setDate(""); }} data-testid="bk-day-off">Day off</button>
        <button type="button" className="pk-btn pk-second" disabled={!date} onClick={() => { setCfg({ ...cfg, overrides: [...cfg.overrides.filter((o) => o.date !== date), { date, windows: [{ start: "10:00", end: "14:00" }] }] }); setDate(""); }}>Special hours</button></div>
      {cfg.overrides.filter((o) => o.date >= today).length > 0 && <ul className="mt-3 space-y-2">{cfg.overrides.filter((o) => o.date >= today).map((o) => <li key={o.date} className="pk-raised flex flex-wrap items-start gap-3 p-3">
        <span className="w-40 pt-2 text-sm font-bold">{new Date(`${o.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}</span>
        {o.windows.length ? <WindowsEditor windows={o.windows} onChange={(w) => setCfg({ ...cfg, overrides: cfg.overrides.map((x) => (x.date === o.date ? { ...x, windows: w } : x)) })} label={o.date} /> : <span className="pk-bad pt-2 text-sm font-bold">Day off</span>}
        <button type="button" className="pk-icon-btn ml-auto" aria-label="Remove" onClick={() => setCfg({ ...cfg, overrides: cfg.overrides.filter((x) => x.date !== o.date) })}><Trash2 className="h-4 w-4" /></button>
      </li>)}</ul>}</div>
  </div>;
}

function PageSettings({ cfg, setCfg, link, token, saved }: { cfg: BookingConfig; setCfg: (c: BookingConfig) => void; link: string; token: string | null; saved: BookingConfig }) {
  const embed = `<iframe src="${link}" style="width:100%;min-height:720px;border:0" title="Book a time with ${cfg.name.replace(/"/g, "")}"></iframe>`;
  return <div className="space-y-4">
    <div className="pk-card space-y-4 p-4">
      <div className="flex items-center justify-between gap-3"><div><p className="font-black">Taking bookings</p><p className="pk-sub text-sm">Pause to stop new bookings for a while. Bookings already made stay.</p></div><Toggle on={!cfg.paused} onChange={(on) => setCfg({ ...cfg, paused: !on })} label="Taking bookings" testId="bk-live" /></div>
      <div className="flex items-center justify-between gap-3"><div><p className="font-black">Reminders</p><p className="pk-sub text-sm">Email your guest a day before, and notify you an hour before.</p></div><Toggle on={cfg.reminders !== false} onChange={(on) => setCfg({ ...cfg, reminders: on })} label="Reminders" testId="bk-reminders" /></div>
      <label className="block"><span className="pk-label">Your name</span><input className="pk-input" value={cfg.name} onChange={(e) => setCfg({ ...cfg, name: e.target.value })} maxLength={80} /></label>
      <HandleField value={cfg.handle} onChange={(handle) => setCfg({ ...cfg, handle })} token={token} mine={saved.handle} />
      <label className="block"><span className="pk-label">A few words about you</span><textarea className="pk-input" value={cfg.about} onChange={(e) => setCfg({ ...cfg, about: e.target.value })} maxLength={1000} placeholder="7th grade science teacher at DSST. Pick a time for a parent conference." /></label>
      <label className="block"><span className="pk-label">After someone books, show</span><textarea className="pk-input" value={cfg.confirmMessage} onChange={(e) => setCfg({ ...cfg, confirmMessage: e.target.value })} maxLength={500} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label><span className="pk-label">Your time zone</span><select className="pk-input" value={cfg.timeZone} onChange={(e) => setCfg({ ...cfg, timeZone: e.target.value })}>{(ZONES.length ? ZONES : [cfg.timeZone]).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select></label>
        <label><span className="pk-label">Bookings go on</span><select className="pk-input" value={cfg.calendar} onChange={(e) => setCfg({ ...cfg, calendar: e.target.value as "life" | "work" })}><option value="life">My LifeHub calendar</option><option value="work">My WorkHub calendar</option></select></label>
      </div>
    </div>
    <div className="pk-card flex flex-wrap items-center gap-4 p-4">
      <QrCode text={link} />
      <div className="min-w-0 flex-1 space-y-2"><p className="font-black">Share your page</p><p className="pk-sub break-all text-sm">{link}</p>
        <p className="pk-sub text-sm">Print the QR code for your classroom door, or put it on a flyer.</p>
        <details className="text-sm"><summary className="cursor-pointer font-bold">Put it on your website</summary><textarea readOnly className="pk-input mt-2 font-mono text-xs" value={embed} onFocus={(e) => e.currentTarget.select()} /></details></div>
    </div>
  </div>;
}
