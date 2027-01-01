// Personal Trainer Hub in a hub, the owner's pick "all" five layouts (Dec 31, 2026): B's dashboard (today's sessions,
// unread messages, who needs a check-in) over A's client list on Clients; E's day by the hour on Schedule; D's client
// page (progress rings, this week's program) and C's chat are in the client sheet (TrainerClient.tsx). Built on the
// shared iOS kit; the data is Personal Training's (server/coach.ts).
import { useMemo, useState } from "react";
import { CalendarPlus, MessageCircle, MoreHorizontal, PenLine, Search } from "lucide-react";
import { MODE_LABEL, type Mode } from "@shared/coach";
import { shortCount, stepsAverage, weekProgram, weightChange, workoutLine } from "@shared/trainerIos";
import type { Units } from "@shared/fit";
import { IosAvatar, IosCard, IosCheck, IosEmpty, IosGroup, IosHeader, IosNav, IosPage, IosRing, IosRow, IosSeg, IosSheet, IosTabs } from "@/components/ios/IosKit";
import { Chat } from "../coach/CoachUi";
import { ago, coachApi, usePoll, type ClientDetail, type ClientRow, type TrainerHome } from "../coach/coachApi";

export const TRAINER_ACCENT = { day: "#0F766E", night: "#30D158", onNight: "#000000" };
const COLORS = ["#FF375F", "#5856D6", "#FF9500", "#30B0C7", "#34C759", "#AF52DE", "#0A84FF", "#A2845E"];
export const clientColor = (id: string) => COLORS[[...id].reduce((t, ch) => t + ch.charCodeAt(0), 0) % COLORS.length];
type Appt = { c: ClientRow; at: string; mins: number; mode: Mode; place: string; requested?: boolean };

/** How a client is doing, in a word: On track, Check in or New. */
export function clientState(c: ClientRow): { word: string; color: string } {
  if (c.status === "requested") return { word: "Request", color: "var(--a)" };
  if (c.compliance.pct === null || !c.lastWorkout) return { word: "New", color: "#0A84FF" };
  return c.compliance.pct >= 70 ? { word: "On track", color: "var(--green)" } : { word: "Check in", color: "var(--orange)" };
}

/** Every client's booked and finished sessions from the start of today (what Today and Schedule show). */
export function useAppts(token: string | null, data: TrainerHome) {
  const active = data.clients.filter((c) => c.status === "active");
  return usePoll(async () => {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const out: Appt[] = [];
    await Promise.all(active.map(async (c) => {
      const d = await coachApi<{ coaching: { appts: { at: string; mins: number; mode: Mode; place: string; status: string; requested?: boolean }[] } }>(token, `/links/${c.id}/client`);
      for (const a of d.coaching.appts) if (a.status !== "cancelled" && Date.parse(a.at) >= from.getTime()) out.push({ c, at: a.at, mins: a.mins, mode: a.mode, place: a.place, requested: a.requested });
    }));
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }, [token, active.map((c) => c.id).join()], 60_000).data;
}

/** B on top, A under it. */
export function ClientsIos({ token, data, onOpen, extras }: { token: string | null; data: TrainerHome; onOpen: (c: ClientRow) => void; extras: React.ReactNode }) {
  const [q, setQ] = useState("");
  const [seg, setSeg] = useState<"all" | "needs" | "new">("all");
  const appts = useAppts(token, data);
  const today = new Date().toDateString();
  const todays = (appts ?? []).filter((a) => new Date(a.at).toDateString() === today).sort((a, b) => a.at.localeCompare(b.at));
  const unread = data.clients.filter((c) => c.unread > 0);
  const needs = data.clients.filter((c) => c.status === "requested" || c.unread > 0 || clientState(c).word === "Check in");
  const fresh = data.clients.filter((c) => clientState(c).word === "New" || c.status === "requested");
  const behind = data.clients.filter((c) => c.status === "active" && c.compliance.pct !== null && c.compliance.pct < 50).sort((a, b) => (a.compliance.pct ?? 0) - (b.compliance.pct ?? 0))[0];
  const list = (seg === "needs" ? needs : seg === "new" ? fresh : data.clients).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(b.status === "requested") - Number(a.status === "requested") || b.unread - a.unread || (a.compliance.pct ?? 101) - (b.compliance.pct ?? 101));
  const sub = (c: ClientRow) => c.status === "requested" ? "Wants you to coach them · tap to accept" : [c.phase, c.compliance.workouts[1] ? `${c.compliance.workouts[0]} of ${c.compliance.workouts[1]} workouts` : "", c.lastWorkout ? `trained ${ago(c.lastWorkout)} ago` : "no workouts yet"].filter(Boolean).join(" · ");
  return <div data-testid="tr-clients">
    <div className="ios-stack" style={{ paddingTop: 12 }}>
      <IosCard testId="tr-today">
        <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 4 }}>Today</div>
        {todays.length ? todays.map((a, i) => <button key={i} type="button" onClick={() => onOpen(a.c)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", padding: "8px 0", borderTop: i ? ".5px solid var(--sep)" : 0, textAlign: "left" }}>
          <span style={{ width: 80, fontSize: 15, color: "var(--sec)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{new Date(a.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
          <IosAvatar name={a.c.name} color={clientColor(a.c.id)} size={26} /><span style={{ flex: 1, fontSize: 17 }}>{a.c.name.split(" ")[0]}{a.requested ? " · requested" : ""}</span>
          <span style={{ fontSize: 13, color: "var(--sec)" }}>{a.place || MODE_LABEL[a.mode]}</span></button>)
          : <p style={{ fontSize: 15, color: "var(--sec)", padding: "4px 0" }}>{appts ? "No sessions today." : "Loading…"}</p>}
      </IosCard>
      <div className="ios-grid2">
        <IosCard testId="tr-unread"><div style={{ fontSize: 13, color: "var(--sec)" }}>Unread messages</div><div style={{ fontSize: 30, fontWeight: 700 }}>{unread.reduce((t, c) => t + c.unread, 0)}</div><div style={{ fontSize: 13, color: "var(--sec)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{unread.length ? unread.map((c) => c.name.split(" ")[0]).join(", ") : "All caught up"}</div></IosCard>
        <IosCard testId="tr-clients-count"><div style={{ fontSize: 13, color: "var(--sec)" }}>Clients</div><div style={{ fontSize: 30, fontWeight: 700 }}>{data.clients.filter((c) => c.status === "active").length}</div><div style={{ fontSize: 13, color: "var(--sec)" }}>{data.clients.filter((c) => c.status === "requested").length} new requests</div></IosCard>
      </div>
      {behind && <IosCard testId="tr-needs-checkin"><div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <IosAvatar name={behind.name} color={clientColor(behind.id)} size={40} />
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 12, fontWeight: 700, color: "var(--orange)", letterSpacing: ".3px" }}>NEEDS A CHECK-IN</div><div style={{ fontSize: 17, fontWeight: 600 }}>{behind.name.split(" ")[0]} did {behind.compliance.workouts[0]} of {behind.compliance.workouts[1]} workouts</div></div>
        <button type="button" className="ios-pill is-tint" onClick={() => onOpen(behind)}>Message</button></div></IosCard>}
    </div>
    <div className="ios-search" style={{ marginTop: 16 }}><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clients" aria-label="Search clients" /></div>
    <div style={{ padding: "0 16px" }}><IosSeg value={seg} onChange={setSeg} label="Which clients" options={[["all", `All ${data.clients.length}`], ["needs", `Needs You ${needs.length}`], ["new", `New ${fresh.length}`]]} /></div>
    {list.length ? <IosGroup style={{ marginTop: 12 }}>{list.map((c) => { const st = clientState(c);
      return <IosRow key={c.id} height={64} onClick={() => onOpen(c)} testId={`tr-client-${c.clientId}`} lead={<IosAvatar name={c.name} color={clientColor(c.id)} />}
        title={<span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{c.name}{c.unread > 0 && <span style={{ minWidth: 18, height: 18, borderRadius: 9, background: "var(--a)", color: "var(--ona)", fontSize: 11, fontWeight: 700, display: "inline-grid", placeItems: "center", padding: "0 5px" }}>{c.unread}</span>}</span>}
        sub={sub(c)} end={<span style={{ color: st.color, fontSize: 13, fontWeight: 600 }}>{st.word}</span>} />; })}</IosGroup>
      : <IosEmpty title={data.clients.length ? "Nobody here" : "No clients yet"}>{data.clients.length ? "Try All." : "Invite clients with your link, or get listed in the Arise trainer directory."}</IosEmpty>}
    <div className="tr-legacy" style={{ padding: "16px 16px 0" }}>{extras}</div>
  </div>;
}

export function InboxIos({ data, onOpen }: { data: TrainerHome; onOpen: (c: ClientRow) => void }) {
  const list = data.clients.filter((c) => c.last || c.status === "requested").sort((a, b) => (b.last?.at ?? b.since).localeCompare(a.last?.at ?? a.since));
  return <div data-testid="tr-inbox">{list.length ? <IosGroup style={{ marginTop: 12 }}>{list.map((c) => <IosRow key={c.id} height={64} onClick={() => onOpen(c)} lead={<IosAvatar name={c.name} color={clientColor(c.id)} />}
    title={<span style={{ fontWeight: c.unread ? 700 : 400 }}>{c.name}</span>} sub={c.last ? `${c.last.from === c.clientId ? "" : "You: "}${c.last.body || "Photo"}` : "New request"}
    end={<span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}><span style={{ fontSize: 13 }}>{c.last ? ago(c.last.at) : ""}</span>{c.unread > 0 && <span style={{ minWidth: 20, height: 20, borderRadius: 10, background: "var(--a)", color: "var(--ona)", fontSize: 12, fontWeight: 700, display: "grid", placeItems: "center", padding: "0 6px" }}>{c.unread}</span>}</span>} />)}</IosGroup>
    : <IosEmpty title="No messages yet"><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><MessageCircle size={15} />Messages from your clients show up here.</span></IosEmpty>}</div>;
}

/** E: the day by the hour, then the week or the month as lists. */
export function ScheduleIos({ token, data, onOpen }: { token: string | null; data: TrainerHome; onOpen: (c: ClientRow) => void }) {
  const [range, setRange] = useState<"day" | "week" | "month">("day");
  const appts = useAppts(token, data);
  const now = new Date();
  const todays = (appts ?? []).filter((a) => new Date(a.at).toDateString() === now.toDateString()).sort((a, b) => a.at.localeCompare(b.at));
  const horizon = now.getTime() + (range === "week" ? 7 : 31) * 864e5;
  const byDay = useMemo(() => { const m = new Map<string, Appt[]>(); for (const a of (appts ?? []).filter((x) => Date.parse(x.at) >= now.setHours(0, 0, 0, 0) && Date.parse(x.at) <= horizon).sort((x, y) => x.at.localeCompare(y.at))) { const k = new Date(a.at).toDateString(); m.set(k, [...(m.get(k) ?? []), a]); } return Array.from(m.entries()); }, [appts, range]); // eslint-disable-line react-hooks/exhaustive-deps
  const block = (a: Appt) => <button type="button" onClick={() => onOpen(a.c)} className="tr-block" style={{ background: `color-mix(in srgb, ${clientColor(a.c.id)} 16%, var(--card))` }} data-testid="tr-session">
    <IosAvatar name={a.c.name} color={clientColor(a.c.id)} size={26} />
    <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}><span style={{ display: "block", fontSize: 17, fontWeight: 600 }}>{a.c.name}</span><span style={{ display: "block", fontSize: 13, color: "var(--sec)" }}>{[a.c.phase, MODE_LABEL[a.mode], a.place, `${a.mins} min`, a.requested ? "requested" : ""].filter(Boolean).join(" · ")}</span></span></button>;
  return <div data-testid="tr-schedule">
    <div style={{ padding: "12px 16px 0" }}><IosSeg value={range} onChange={setRange} label="How far" options={[["day", "Day"], ["week", "Week"], ["month", "Month"]]} /></div>
    {!appts ? <p style={{ padding: "24px 16px", color: "var(--sec)" }}>Loading…</p> : range === "day" ? <>
      <div style={{ padding: "16px 16px 6px", fontSize: 22, fontWeight: 700 }}>{now.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</div>
      {todays.length ? <div style={{ padding: "0 16px" }}>{todays.map((a, i) => <div key={i} style={{ display: "flex", gap: 12, padding: "5px 0" }}><span style={{ width: 64, paddingTop: 12, fontSize: 13, color: "var(--sec)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{new Date(a.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>{block(a)}</div>)}</div>
        : <IosEmpty title="No sessions today">Book one from a client's page.</IosEmpty>}
    </> : byDay.length ? byDay.map(([d, list]) => <div key={d}><IosHeader>{new Date(d).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</IosHeader>
      <IosGroup>{list.map((a, i) => <IosRow key={i} onClick={() => onOpen(a.c)} lead={<IosAvatar name={a.c.name} color={clientColor(a.c.id)} size={32} />} title={a.c.name} sub={`${MODE_LABEL[a.mode]}${a.place ? ` · ${a.place}` : ""} · ${a.mins} min`} end={new Date(a.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} />)}</IosGroup></div>)
      : <IosEmpty title="Nothing booked">Sessions you book with clients show here.</IosEmpty>}
  </div>;
}

export type MoreTab = "overview" | "calendar" | "habits" | "nutrition" | "checkins" | "form" | "sessions" | "photos" | "notes";
const MORE: [MoreTab, string][] = [["calendar", "Calendar & programs"], ["sessions", "Sessions"], ["checkins", "Check-ins"], ["habits", "Habits & goals"], ["nutrition", "Nutrition"], ["form", "Form checks"], ["photos", "Photos"], ["notes", "Notes"], ["overview", "Everything they share"]];

/** D: one client, progress rings up top, this week's program in the sheet. C: their chat, with what they share this
 *  week above it. `more` opens one of the other sections (the full client sheet). */
export function ClientIos({ token, me, row, d, quick, onClose, more }: { token: string | null; me: number; row: ClientRow; d: ClientDetail; quick: string[]; onClose: () => void; more: (t: MoreTab) => void }) {
  const [face, setFace] = useState<"client" | "chat">("client");
  const [tab, setTab] = useState<"program" | "progress" | "more">("program");
  const [chatTab, setChatTab] = useState<"chat" | "program" | "progress">("chat");
  const units = ((d.snapshot.profile?.units as Units) || "lb");
  const week = weekProgram(d.coaching.assigned);
  const steps = stepsAverage(d.clientSide.health.steps);
  const kg = weightChange(d.snapshot.weights ?? [], units);
  const pct = d.compliance.pct;
  const phase = d.coaching.phase || row.phase;
  const shares = (Object.entries(d.consent) as [string, boolean][]).filter(([k, v]) => v && k !== "profile").map(([k]) => k).slice(0, 2).join(" and ");
  const program = <div data-testid="tr-week-program">
    <div style={{ padding: "16px 16px 4px", fontSize: 20, fontWeight: 700 }}>This week's program</div>
    {week.length ? <IosGroup>{week.map((w) => <IosRow key={w.id + w.date} lead={<IosCheck on={!!w.done} label={w.done ? "Done" : "Not done yet"} />} title={`${new Date(`${w.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })} · ${w.name}`} sub={workoutLine(w)} />)}</IosGroup>
      : <IosEmpty title="Nothing on their calendar">Add workouts or a program in Calendar & programs.</IosEmpty>}
  </div>;
  const progress = <div className="ios-stack" style={{ paddingTop: 12 }} data-testid="tr-progress">
    <IosGroup style={{ margin: 0 }}>
      <IosRow title="Workouts · 7 days" end={`${d.compliance.workouts[0]} of ${d.compliance.workouts[1]}`} />
      <IosRow title="Workouts · 30 days" end={d.compliance30.pct === null ? "–" : `${d.compliance30.pct}%`} />
      <IosRow title="Habits · 7 days" end={`${d.compliance.habits[0]} of ${d.compliance.habits[1]}`} />
      <IosRow title="Weight · 30 days" end={kg === null ? "–" : `${kg > 0 ? "+" : ""}${kg} ${units}`} />
      <IosRow title="Steps · daily average" end={steps === null ? "–" : steps.toLocaleString()} />
    </IosGroup>
  </div>;
  const moreList = <IosGroup style={{ marginTop: 12 }}>{MORE.map(([id, label]) => <IosRow key={id} title={label} onClick={() => more(id)} testId={`tr-more-${id}`} />)}</IosGroup>;
  if (face === "chat") return <div className="tr-full" data-testid="tr-chat">
    <IosPage accent={TRAINER_ACCENT}>
      <IosNav back left={row.name.split(" ")[0]} onLeft={() => setFace("client")} title="Personal Trainer Hub" />
      <IosTabs value={chatTab} onChange={setChatTab} label="Client" tabs={[{ id: "chat", label: "Chat" }, { id: "program", label: "Program" }, { id: "progress", label: "Progress" }]} />
      {chatTab === "chat" ? <>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 16px 8px" }}><IosAvatar name={row.name} color={clientColor(row.id)} />
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 17, fontWeight: 600 }}>{row.name}</div><div style={{ fontSize: 13, color: "var(--sec)" }}>{[phase, shares ? `shares ${shares}` : ""].filter(Boolean).join(" · ")}</div></div></div>
        <div style={{ margin: "0 16px 8px", padding: "10px 14px", borderRadius: 12, background: "var(--fill)" }} data-testid="tr-this-week">
          <div style={{ fontSize: 13, color: "var(--sec)" }}>This week</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 16px", fontSize: 15 }}><span><b>{week.filter((w) => w.done).length}</b> of {week.length} workouts</span>{steps !== null && <span><b>{shortCount(steps)}</b> steps</span>}{kg !== null && <span><b>{kg > 0 ? "+" : ""}{kg}</b> {units}</span>}</div>
        </div>
        <div className="tr-chat" style={{ padding: "0 16px" }}><Chat token={token} linkId={row.id} me={me} other={row.name.split(" ")[0]} quick={quick} disabled={d.status !== "active"} /></div>
      </> : chatTab === "program" ? program : progress}
    </IosPage>
  </div>;
  return <div className="tr-full" data-testid="tr-client-ios">
    <IosPage accent={TRAINER_ACCENT}>
      <IosNav back left="Clients" onLeft={onClose} title="Personal Trainer Hub" right={<button type="button" aria-label="More" onClick={() => setTab("more")} className="tr-round"><MoreHorizontal size={20} /></button>} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 16px 0" }}>
        <IosAvatar name={row.name} color={clientColor(row.id)} size={76} />
        <div style={{ fontSize: 24, fontWeight: 700, marginTop: 12 }}>{row.name}</div>
        <div style={{ fontSize: 15, color: "var(--sec)" }}>{phase || `Client since ${new Date(row.since).toLocaleDateString(undefined, { month: "short", year: "numeric" })}`}</div>
        <div style={{ display: "flex", gap: 22, marginTop: 16 }} data-testid="tr-rings">
          {([[pct ?? 0, pct === null ? "–" : `${pct}%`, "Workouts", "var(--a)"], [kg === null ? 0 : Math.min(100, Math.abs(kg) * 10), kg === null ? "–" : `${kg > 0 ? "+" : ""}${kg}`, `Weight ${units}`, "var(--orange)"], [steps === null ? 0 : Math.min(100, steps / 100), steps === null ? "–" : shortCount(steps), "Steps", "#5856D6"]] as [number, string, string, string][]).map(([v, t, l, c]) => <div key={l} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
            <IosRing value={v} size={72} stroke={7} color={c} label={l}><span style={{ fontSize: 15, fontWeight: 700 }}>{t}</span></IosRing><span style={{ fontSize: 13, color: "var(--sec)" }}>{l}</span></div>)}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap", justifyContent: "center" }}>
          <button type="button" className="ios-pill is-tint" onClick={() => setFace("chat")} data-testid="tr-message"><MessageCircle size={16} />Message{row.unread ? ` (${row.unread})` : ""}</button>
          <button type="button" className="ios-pill" onClick={() => more("sessions")} data-testid="tr-book"><CalendarPlus size={16} />Book</button>
          <button type="button" className="ios-pill" onClick={() => more("calendar")} data-testid="tr-edit-program"><PenLine size={16} />Edit program</button>
        </div>
      </div>
      <div style={{ height: 44 }} />
      <IosSheet>
        <IosTabs value={tab} onChange={setTab} label="Client" tabs={[{ id: "program", label: "Program" }, { id: "progress", label: "Progress" }, { id: "more", label: "More", testId: "tr-tab-more" }]} />
        {tab === "program" ? program : tab === "progress" ? progress : moreList}
        <div style={{ height: 24 }} />
      </IosSheet>
    </IosPage>
  </div>;
}

/** The page's own bits: full-screen client page, the blocks on Schedule, the round button. */
export const TRAINER_CSS = `.ios .tr-block{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px}
.tr-full>.ios{padding-bottom:24px}
.ios .tr-round{width:32px;height:32px;border-radius:16px;display:grid;place-items:center;background:var(--fill);color:var(--a)}
.tr-legacy{color:inherit}
.ios .tr-badge{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--a);color:var(--ona);font-size:11px;font-weight:700;vertical-align:1px}`;
