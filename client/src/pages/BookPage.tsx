// Arise Bookings' public page (arisetodo.com/b/<name> → #/book/<name>): pick a meeting, a day and a time in your own
// time zone, add your details, and it's booked. No account needed. Also the guest's own page from their email
// (#/book/manage/<token>), to cancel. The rules are shared/ariseBookings.ts; the server is server/ariseBookings.ts.
import { useEffect, useMemo, useState } from "react";
import { useRoute } from "wouter";
import { ArrowLeft, CalendarCheck, CalendarX, Check, ChevronLeft, ChevronRight, Clock, Globe, Loader2, MapPin, Phone, Video } from "lucide-react";
import "@/components/premium-kit/pk.css";
import { kitApi } from "@/components/premium-kit/kit";
import { LOCATION_LABEL, type LocationKind, type PublicType, type Slot } from "@shared/ariseBookings";

type PageInfo = { name: string; about: string; timeZone: string; paused: boolean; types: PublicType[] };
const LOC_ICON: Record<LocationKind, typeof Video> = { video: Video, phone: Phone, inperson: MapPin, custom: Globe };
const myZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const ZONES = (() => { try { return ((Intl as any).supportedValuesOf?.("timeZone") as string[]) || []; } catch { return []; } })();
const dayIn = (at: number, tz: string) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(at)).map((x) => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
const timeIn = (at: number, tz: string) => new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
const longDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

function Frame({ children }: { children: React.ReactNode }) {
  return <main className="pk-root min-h-screen px-4 py-8 sm:py-12" style={{ background: "var(--pk-bg)", ["--pk-accent" as any]: "#2563eb" }}>
    <div className="mx-auto max-w-3xl">{children}
      <p className="pk-faint mt-8 text-center text-xs">Booking by <a href="/" className="underline">Arise Bookings</a> · Todo Super App</p></div>
  </main>;
}

export default function BookPage() {
  const [, manage] = useRoute("/book/manage/:token");
  const [, params] = useRoute("/book/:handle");
  if (manage?.token) return <ManageBooking token={manage.token} />;
  return <Booker handle={params?.handle || ""} />;
}

function Booker({ handle }: { handle: string }) {
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [err, setErr] = useState("");
  const [type, setType] = useState<PublicType | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [zone, setZone] = useState(myZone());
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [done, setDone] = useState<{ at: number; minutes: number; typeName: string; email: string; message: string; location: { kind: LocationKind; detail: string } } | null>(null);

  useEffect(() => {
    kitApi<PageInfo>(null, `/api/book/${encodeURIComponent(handle)}`).then((r) => { setInfo(r); document.title = `Book a time with ${r.name}`; if (r.types.length === 1) setType(r.types[0]); }).catch((e) => setErr(e.message));
  }, [handle]);
  const loadTimes = (t: PublicType) => { setSlots(null); setDay(""); setSlot(null); kitApi<{ slots: Slot[] }>(null, `/api/book/${encodeURIComponent(handle)}/times?type=${encodeURIComponent(t.id)}`).then((r) => setSlots(r.slots)).catch((e) => setErr(e.message)); };
  useEffect(() => { if (type) loadTimes(type); }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  const byDay = useMemo(() => { const m = new Map<string, Slot[]>(); for (const s of slots ?? []) { const k = dayIn(s.at, zone); m.set(k, [...(m.get(k) ?? []), s]); } return m; }, [slots, zone]);
  useEffect(() => { if (slots && !day && byDay.size) { const first = [...byDay.keys()].sort()[0]; setDay(first); setMonth(new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1)); } }, [slots, byDay, day]);

  if (err && !info) return <Frame><div className="pk-card p-8 text-center"><CalendarX className="mx-auto h-10 w-10" style={{ color: "var(--pk-faint)" }} /><p className="mt-3 text-lg font-black">{err}</p></div></Frame>;
  if (!info) return <Frame><div className="grid place-items-center py-24 pk-faint"><Loader2 className="h-7 w-7 animate-spin" /></div></Frame>;
  if (done) return <Frame><div className="pk-card p-8 text-center" data-testid="book-done">
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-full text-white" style={{ background: "var(--pk-good)" }}><Check className="h-7 w-7" /></span>
    <h1 className="mt-4 text-2xl font-black">You're booked</h1>
    <p className="mt-2 font-bold">{done.typeName} with {info.name}</p>
    <p className="pk-sub mt-1">{new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(done.at))} · {done.minutes} min</p>
    {done.message && <p className="pk-raised mx-auto mt-4 max-w-md p-3 text-sm">{done.message}</p>}
    <p className="pk-sub mt-4 text-sm">The details{done.location.kind === "video" ? " and the video link" : ""} are on their way to <b>{done.email}</b>, with a link to cancel if you need to.</p>
  </div></Frame>;
  if (info.paused || !info.types.length) return <Frame><Header info={info} /><div className="pk-card mt-4 p-8 text-center"><p className="text-lg font-black">{info.name} isn't taking bookings right now.</p><p className="pk-sub mt-1">Please check back later.</p></div></Frame>;

  return <Frame>
    <Header info={info} />
    {!type ? <div className="mt-6 grid gap-3 sm:grid-cols-2">{info.types.map((t) => { const LI = LOC_ICON[t.location.kind]; return <button key={t.id} type="button" className="pk-card p-5 text-left transition hover:shadow-md" style={{ borderTop: `5px solid ${t.color}` }} onClick={() => setType(t)} data-testid="book-type">
      <p className="text-lg font-black">{t.name}</p><p className="pk-sub mt-1 flex items-center gap-3 text-sm"><span className="flex items-center gap-1"><Clock className="h-4 w-4" />{t.minutes} min</span><span className="flex items-center gap-1"><LI className="h-4 w-4" />{LOCATION_LABEL[t.location.kind]}</span></p>
      {t.description && <p className="pk-sub mt-2 line-clamp-3 text-sm">{t.description}</p>}</button>; })}</div>
    : slot ? <Details handle={handle} type={type} slot={slot} zone={zone} onBack={() => setSlot(null)} onDone={setDone} onTaken={() => { setSlot(null); loadTimes(type); }} />
    : <div className="pk-card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b p-4" style={{ borderColor: "var(--pk-line)" }}>
        {info.types.length > 1 && <button type="button" className="pk-icon-btn" aria-label="Back to meeting types" onClick={() => { setType(null); setSlots(null); }}><ArrowLeft className="h-5 w-5" /></button>}
        <div className="min-w-0 flex-1"><p className="font-black">{type.name}</p><p className="pk-sub text-sm">{type.minutes} min · {LOCATION_LABEL[type.location.kind]}{type.location.detail ? ` · ${type.location.detail}` : ""}</p></div>
      </div>
      {type.description && <p className="pk-sub whitespace-pre-wrap border-b p-4 text-sm" style={{ borderColor: "var(--pk-line)" }}>{type.description}</p>}
      {!slots ? <div className="grid place-items-center py-16 pk-faint"><Loader2 className="h-6 w-6 animate-spin" /></div>
        : !slots.length ? <p className="p-8 text-center font-bold">No open times right now. Please check back soon.</p>
        : <div className="grid gap-0 md:grid-cols-[1fr_15rem]">
          <Month month={month} setMonth={setMonth} has={byDay} day={day} setDay={setDay} />
          <div className="border-t p-4 md:border-l md:border-t-0" style={{ borderColor: "var(--pk-line)" }}>
            <p className="font-black">{day ? longDay(day) : "Pick a day"}</p>
            <div className="mt-3 grid max-h-[22rem] grid-cols-2 gap-2 overflow-y-auto md:grid-cols-1">{(byDay.get(day) ?? []).map((s) => <button key={s.at} type="button" className="pk-btn pk-second" style={{ borderColor: "var(--pk-accent)", color: "var(--pk-soft-text)" }} onClick={() => setSlot(s)} data-testid="book-time">{timeIn(s.at, zone)}</button>)}</div>
          </div>
        </div>}
      <label className="flex flex-wrap items-center gap-2 border-t p-4 text-sm" style={{ borderColor: "var(--pk-line)" }}><Globe className="pk-faint h-4 w-4" /><span className="pk-sub">Times in</span>
        <select className="pk-input min-h-9 w-auto max-w-full py-1 text-sm" value={zone} onChange={(e) => { setZone(e.target.value); setDay(""); }}>{(ZONES.length ? ZONES : [zone]).map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select></label>
    </div>}
  </Frame>;
}

function Header({ info }: { info: PageInfo }) {
  return <header className="flex items-center gap-4">
    <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-black text-white" style={{ background: "var(--pk-accent)" }}>{info.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || <CalendarCheck />}</span>
    <div className="min-w-0"><p className="pk-sub text-sm font-bold">Book a time with</p><h1 className="text-2xl font-black">{info.name}</h1>{info.about && <p className="pk-sub mt-1 whitespace-pre-wrap text-sm">{info.about}</p>}</div>
  </header>;
}

function Month({ month, setMonth, has, day, setDay }: { month: Date; setMonth: (d: Date) => void; has: Map<string, Slot[]>; day: string; setDay: (d: string) => void }) {
  const y = month.getFullYear(), m = month.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
  const key = (d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const keys = [...has.keys()].sort();
  const canBack = keys.length && keys[0] < key(1), canNext = keys.length && keys[keys.length - 1] > key(days);
  return <div className="p-4">
    <div className="mb-3 flex items-center"><p className="flex-1 font-black">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
      <button type="button" className="pk-icon-btn" aria-label="Last month" disabled={!canBack} onClick={() => setMonth(new Date(y, m - 1, 1))}><ChevronLeft className="h-5 w-5" /></button>
      <button type="button" className="pk-icon-btn" aria-label="Next month" disabled={!canNext} onClick={() => setMonth(new Date(y, m + 1, 1))}><ChevronRight className="h-5 w-5" /></button></div>
    <div className="pk-faint grid grid-cols-7 text-center text-xs font-bold">{["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <span key={i} className="py-1">{d}</span>)}</div>
    <div className="grid grid-cols-7 gap-1">{Array.from({ length: first }, (_, i) => <span key={`b${i}`} />)}{Array.from({ length: days }, (_, i) => { const k = key(i + 1), open = has.has(k), sel = k === day; return <button key={k} type="button" disabled={!open} aria-pressed={sel} aria-label={`${longDay(k)}${open ? "" : ", no times"}`} onClick={() => setDay(k)}
      className="aspect-square rounded-full text-sm font-bold disabled:font-normal" style={{ background: sel ? "var(--pk-accent)" : open ? "var(--pk-soft)" : "transparent", color: sel ? "var(--pk-on-accent)" : open ? "var(--pk-soft-text)" : "var(--pk-faint)" }}>{i + 1}</button>; })}</div>
  </div>;
}

function Details({ handle, type, slot, zone, onBack, onDone, onTaken }: { handle: string; type: PublicType; slot: Slot; zone: string; onBack: () => void; onDone: (d: any) => void; onTaken: () => void }) {
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [phone, setPhone] = useState(""); const [notes, setNotes] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await kitApi<{ booking: any; message: string }>(null, `/api/book/${encodeURIComponent(handle)}`, { method: "POST", body: JSON.stringify({ type: type.id, at: slot.at, name, email, phone, notes, answers, guestZone: zone }) });
      onDone({ ...r.booking, message: r.message });
    } catch (x: any) { setErr(x.message); if (x.status === 409) setTimeout(onTaken, 1800); } finally { setBusy(false); }
  };
  return <form className="pk-card mt-6 space-y-4 p-5" onSubmit={send} data-testid="book-details">
    <div className="flex items-center gap-3"><button type="button" className="pk-icon-btn" aria-label="Pick another time" onClick={onBack}><ArrowLeft className="h-5 w-5" /></button>
      <div><p className="font-black">{type.name} · {type.minutes} min</p><p className="pk-accent-text text-sm font-bold">{new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(slot.at))}</p></div></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label><span className="pk-label">Your name *</span><input required className="pk-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} data-testid="book-name" /></label>
      <label><span className="pk-label">Email *</span><input required type="email" className="pk-input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" data-testid="book-email" /></label>
      {type.askPhone && <label><span className="pk-label">Phone *</span><input required type="tel" className="pk-input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" /></label>}
    </div>
    {type.questions.map((q) => <label key={q.id} className="block"><span className="pk-label">{q.label}{q.required ? " *" : ""}</span><textarea required={q.required} className="pk-input" value={answers[q.id] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} maxLength={1000} /></label>)}
    <label className="block"><span className="pk-label">Anything to share before we meet?</span><textarea className="pk-input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} /></label>
    {err && <p className="pk-bad text-sm font-semibold" role="alert">{err}</p>}
    <button type="submit" className="pk-btn pk-primary w-full" disabled={busy} data-testid="book-confirm">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Confirm booking</button>
  </form>;
}

function ManageBooking({ token }: { token: string }) {
  const [r, setR] = useState<{ booking: { typeName: string; minutes: number; at: number; location: { kind: LocationKind; detail: string }; name: string; status: string; cancelledBy?: string; guestZone: string }; owner: { name: string; handle: string } } | null>(null);
  const [err, setErr] = useState(""); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  const load = () => kitApi<any>(null, `/api/book/manage/${token}`).then(setR).catch((e) => setErr(e.message));
  useEffect(() => { void load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err && !r) return <Frame><div className="pk-card p-8 text-center"><p className="text-lg font-black">{err}</p></div></Frame>;
  if (!r) return <Frame><div className="grid place-items-center py-24 pk-faint"><Loader2 className="h-7 w-7 animate-spin" /></div></Frame>;
  const b = r.booking, zone = myZone() || b.guestZone, past = b.at < Date.now(), LI = LOC_ICON[b.location.kind];
  return <Frame><div className="pk-card p-6" data-testid="book-manage">
    <p className="pk-sub text-sm font-bold">Your booking</p>
    <h1 className="mt-1 text-2xl font-black">{b.typeName} with {r.owner.name}</h1>
    <p className="mt-2 font-bold">{new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(b.at))} · {b.minutes} min</p>
    <p className="pk-sub mt-1 flex items-center gap-1 text-sm"><LI className="h-4 w-4" />{b.location.detail || LOCATION_LABEL[b.location.kind]}</p>
    {b.status === "cancelled" ? <p className="pk-bad mt-5 font-bold">This booking is cancelled{b.cancelledBy === "owner" ? ` by ${r.owner.name}` : ""}.</p>
      : past ? <p className="pk-sub mt-5">This booking has already happened.</p>
      : <div className="mt-6 space-y-3"><label className="block"><span className="pk-label">Can't make it? Let {r.owner.name} know why (optional)</span><textarea className="pk-input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></label>
        {err && <p className="pk-bad text-sm">{err}</p>}
        <button type="button" className="pk-btn pk-primary" style={{ background: "var(--pk-bad)" }} disabled={busy} onClick={async () => { setBusy(true); try { await kitApi(null, `/api/book/manage/${token}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } }} data-testid="book-guest-cancel">Cancel my booking</button></div>}
    {r.owner.handle && (b.status === "cancelled" || past) && <a href={`#/book/${r.owner.handle}`} className="pk-btn pk-second mt-4">Book another time</a>}
  </div></Frame>;
}
