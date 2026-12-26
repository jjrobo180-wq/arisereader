// Arise CRM (Dec 24, 2026; the owner's pick of the "Executive" Home, refined to look like Apple made it): deals,
// contacts, tasks, meetings and activity, like Pipedrive or HubSpot. A premium plugin in every hub (#/pro?app=crm,
// opened inside the hub by pages/ProApps.tsx). Everything is the person's own (their account's app data, "crm").
// The screen: client/src/components/crm/CrmApp.tsx. Tests: tests/crm-dec24.test.ts.

export type Stage = "lead" | "qualified" | "demo" | "proposal" | "negotiation" | "won" | "lost";
export const OPEN_STAGES = ["lead", "qualified", "demo", "proposal", "negotiation"] as const satisfies readonly Stage[];
export const STAGES = [...OPEN_STAGES, "won", "lost"] as const satisfies readonly Stage[];
export const STAGE_LABEL: Record<Stage, string> = { lead: "Lead", qualified: "Qualified", demo: "Demo scheduled", proposal: "Proposal", negotiation: "Negotiation", won: "Won", lost: "Lost" };

export type Deal = {
  id: string; title: string; company: string; contactId: string; value: number; stage: Stage;
  /** Expected close date (YYYY-MM-DD) or "". */
  closeOn: string;
  /** The day it was won or lost (YYYY-MM-DD), for this month's numbers and the win rate. */
  closedOn: string;
  note: string; createdAt: string;
};
export type Contact = { id: string; name: string; company: string; role: string; email: string; phone: string; createdAt: string };
export type Task = { id: string; text: string; dealId: string; due: string; time: string; done: boolean; doneOn: string };
export type Meeting = { id: string; title: string; who: string; date: string; start: string; minutes: number };
export type Activity = { id: string; at: string; text: string; dealId: string };
export type CrmData = { v: 1; deals: Deal[]; contacts: Contact[]; tasks: Task[]; meetings: Meeting[]; activity: Activity[] };

export const CRM_LIMITS = { deals: 2000, contacts: 5000, tasks: 3000, meetings: 2000, activity: 2000, text: 160, note: 4000, value: 1_000_000_000 } as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const line = (v: unknown, max: number = CRM_LIMITS.text) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const para = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, "").trim().slice(0, max);
const day = (v: unknown) => (typeof v === "string" && DAY.test(v) ? v : "");
const time = (v: unknown) => (typeof v === "string" && TIME.test(v) ? v : "");
const iso = (v: unknown, d: string) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : d);
const id = (v: unknown) => line(v, 40).replace(/[^a-zA-Z0-9_-]/g, "");
const money = (v: unknown) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) ? Math.min(CRM_LIMITS.value, Math.max(0, n)) : 0; };
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

export const emptyCrm = (): CrmData => ({ v: 1, deals: [], contacts: [], tasks: [], meetings: [], activity: [] });

/** Makes whatever comes back from storage safe to use. */
export function cleanCrm(raw: unknown): CrmData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const now = new Date(0).toISOString();
  const seen = new Set<string>();
  const uniq = <T extends { id: string }>(xs: T[]) => xs.filter((x) => x.id && !seen.has(x.id) && (seen.add(x.id), true));
  const contacts = uniq(list(r.contacts, CRM_LIMITS.contacts).map((c: any) => ({
    id: id(c?.id), name: line(c?.name), company: line(c?.company), role: line(c?.role), email: line(c?.email, 200), phone: line(c?.phone, 40), createdAt: iso(c?.createdAt, now),
  })).filter((c) => c.name || c.company));
  const contactIds = new Set(contacts.map((c) => c.id));
  const deals = uniq(list(r.deals, CRM_LIMITS.deals).map((d: any) => {
    const stage: Stage = (STAGES as readonly string[]).includes(d?.stage) ? d.stage : "lead";
    return {
      id: id(d?.id), title: line(d?.title), company: line(d?.company), contactId: contactIds.has(id(d?.contactId)) ? id(d?.contactId) : "", value: money(d?.value), stage,
      closeOn: day(d?.closeOn), closedOn: stage === "won" || stage === "lost" ? day(d?.closedOn) : "", note: para(d?.note, CRM_LIMITS.note), createdAt: iso(d?.createdAt, now),
    };
  }).filter((d) => d.title || d.company));
  const dealIds = new Set(deals.map((d) => d.id));
  const tasks = uniq(list(r.tasks, CRM_LIMITS.tasks).map((t: any) => ({
    id: id(t?.id), text: line(t?.text), dealId: dealIds.has(id(t?.dealId)) ? id(t?.dealId) : "", due: day(t?.due), time: time(t?.time), done: t?.done === true, doneOn: t?.done === true ? day(t?.doneOn) : "",
  })).filter((t) => t.text));
  const meetings = uniq(list(r.meetings, CRM_LIMITS.meetings).map((m: any) => ({
    id: id(m?.id), title: line(m?.title), who: line(m?.who), date: day(m?.date), start: time(m?.start), minutes: Math.min(600, Math.max(5, Math.round(Number(m?.minutes)) || 30)),
  })).filter((m) => m.title && m.date && m.start));
  const activity = uniq(list(r.activity, CRM_LIMITS.activity).map((a: any) => ({ id: id(a?.id), at: iso(a?.at, now), text: line(a?.text, 300), dealId: dealIds.has(id(a?.dealId)) ? id(a?.dealId) : "" })).filter((a) => a.text));
  return { v: 1, deals, contacts, tasks, meetings, activity };
}

// ─── Dates ──────────────────────────────────────────────────────────────────
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monthOf = (d: string) => d.slice(0, 7);
const prevMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthName = (m: string, long = false) => {
  const i = Number(m.slice(5, 7)) - 1;
  return long ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][i] : MONTHS[i];
};
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const timeLabel = (t: string) => { if (!t) return ""; const m = toMin(t); const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const shortDate = (d: string) => (d ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}` : "");

// ─── Money ──────────────────────────────────────────────────────────────────
export const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 && n < 1000 ? 2 : 0 });
export const usdShort = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M` : n >= 10_000 ? `$${Math.round(n / 1000)}k` : n >= 1000 ? `$${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : `$${Math.round(n)}`);

// ─── The Home screen's numbers ──────────────────────────────────────────────
export type Change = { text: string; up: boolean } | null;
const pct = (now: number, before: number): Change => (before > 0 ? { text: `${now >= before ? "+" : "−"}${Math.abs(Math.round(((now - before) / before) * 100))}%`, up: now >= before } : null);
const sum = (xs: Deal[]) => xs.reduce((a, d) => a + d.value, 0);
const isOpen = (d: Deal) => d.stage !== "won" && d.stage !== "lost";

export type Kpi = { id: string; label: string; value: string; change: Change; sub: string };

export function homeKpis(data: CrmData, today: string): Kpi[] {
  const open = data.deals.filter(isOpen);
  const m = monthOf(today), pm = prevMonth(m);
  const wonIn = (month: string) => data.deals.filter((d) => d.stage === "won" && monthOf(d.closedOn) === month);
  const won = wonIn(m), wonBefore = wonIn(pm);
  // Win rate: deals closed (won or lost) in the last 90 days, against the 90 days before.
  const closedBetween = (from: string, to: string) => data.deals.filter((d) => (d.stage === "won" || d.stage === "lost") && d.closedOn > from && d.closedOn <= to);
  const rate = (xs: Deal[]) => (xs.length ? xs.filter((d) => d.stage === "won").length / xs.length : null);
  const r = rate(closedBetween(addDays(today, -90), today)), rBefore = rate(closedBetween(addDays(today, -180), addDays(today, -90)));
  const rateChange: Change = r !== null && rBefore !== null ? { text: `${r >= rBefore ? "+" : "−"}${Math.abs(Math.round((r - rBefore) * 100))} pts`, up: r >= rBefore } : null;
  // Pipeline change: what's open now against what was open (created and not yet closed) 30 days ago.
  const monthAgo = addDays(today, -30);
  const openThen = data.deals.filter((d) => d.createdAt.slice(0, 10) <= monthAgo && (isOpen(d) || d.closedOn > monthAgo));
  const avg = (xs: Deal[]) => (xs.length ? sum(xs) / xs.length : 0);
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return [
    { id: "pipeline", label: "Open pipeline", value: usd(sum(open)), change: pct(sum(open), sum(openThen)), sub: n(open.length, "deal", "deals") },
    { id: "won", label: `Won in ${monthName(m, true)}`, value: usd(sum(won)), change: pct(sum(won), sum(wonBefore)), sub: n(won.length, "deal", "deals") },
    { id: "rate", label: "Win rate", value: r === null ? "—" : `${Math.round(r * 100)}%`, change: rateChange, sub: "Last 90 days" },
    { id: "avg", label: "Average deal", value: won.length ? usd(Math.round(avg(won))) : "—", change: won.length && wonBefore.length ? pct(avg(won), avg(wonBefore)) : null, sub: "This month" },
  ];
}

/** What was won in each of the last `n` months, oldest first. */
export function revenueByMonth(data: CrmData, today: string, n = 6): { month: string; label: string; value: number }[] {
  const months: string[] = [monthOf(today)];
  while (months.length < n) months.unshift(prevMonth(months[0]));
  return months.map((month) => ({ month, label: monthName(month), value: sum(data.deals.filter((d) => d.stage === "won" && monthOf(d.closedOn) === month)) }));
}

/** A smooth line (and the area under it) through the values, on a w×h box. */
export function chartPaths(values: number[], w = 600, h = 180, pad = 8) {
  const top = niceMax(Math.max(0, ...values));
  const pts = values.map((v, i) => [pad + (values.length > 1 ? (i * (w - 2 * pad)) / (values.length - 1) : (w - 2 * pad) / 2), h - pad - (top ? v / top : 0) * (h - 2 * pad)] as const);
  const f = (q: readonly [number, number]) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  let line = `M${f(pts[0])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    // Catmull-Rom, kept inside the box so a dip never draws below zero.
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, Math.min(h - pad, p1[1] + (p2[1] - p0[1]) / 6)] as const;
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, Math.min(h - pad, p2[1] - (p3[1] - p1[1]) / 6)] as const;
    line += ` C${f(c1)} ${f(c2)} ${f(p2)}`;
  }
  const last = pts[pts.length - 1];
  const area = `${line} L${last[0].toFixed(1)} ${h} L${pts[0][0].toFixed(1)} ${h} Z`;
  const yOf = (v: number) => h - pad - (top ? v / top : 0) * (h - 2 * pad);
  const grid = top ? [top, top / 2, 0].map((v) => ({ value: v, y: yOf(v) })) : [];
  return { line, area, last: { x: last[0], y: last[1] }, top, grid };
}
/** A round number just above the biggest value, for the chart's scale. */
export function niceMax(v: number) {
  if (v <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v) ?? 10) * p;
}

export function stageTotals(data: CrmData) {
  return OPEN_STAGES.map((s) => { const xs = data.deals.filter((d) => d.stage === s); return { stage: s, label: STAGE_LABEL[s], count: xs.length, value: sum(xs) }; });
}

export const largestOpen = (data: CrmData, n = 4) => data.deals.filter(isOpen).sort((a, b) => b.value - a.value || a.closeOn.localeCompare(b.closeOn)).slice(0, n);

/** Today's priorities: overdue first, then today's by time; what was done today stays, ticked. */
export function priorities(data: CrmData, today: string, n = 6) {
  const left = data.tasks.filter((t) => !t.done && t.due && t.due <= today);
  const doneToday = data.tasks.filter((t) => t.done && t.doneOn === today && t.due && t.due <= today);
  const rank = (t: Task) => `${t.due < today ? "0" : "1"}${t.due}${t.time || "99:99"}`;
  return { left: left.length, list: [...left.sort((a, b) => rank(a).localeCompare(rank(b))), ...doneToday].slice(0, n) };
}

export type AgendaItem = Meeting & { state: "past" | "next" | "later" };
/** Today's meetings in order; the first one that hasn't ended is "next". */
export function agenda(data: CrmData, today: string, nowMin: number): AgendaItem[] {
  const xs = data.meetings.filter((m) => m.date === today).sort((a, b) => a.start.localeCompare(b.start));
  let nextFound = false;
  return xs.map((m) => {
    const ended = toMin(m.start) + m.minutes <= nowMin;
    if (ended) return { ...m, state: "past" as const };
    if (!nextFound) { nextFound = true; return { ...m, state: "next" as const }; }
    return { ...m, state: "later" as const };
  });
}

export const greeting = (hour: number) => (hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const count = (n: number, one: string, many: string) => `${n <= 10 ? WORDS[n] : n} ${n === 1 ? one : many}`;
/** The line under the greeting: what's left today, in words. */
export function daySummary(data: CrmData, today: string, nowMin: number): string {
  const tasks = priorities(data, today).left;
  const meetings = agenda(data, today, nowMin).filter((m) => m.state !== "past").length;
  const closing = data.deals.filter((d) => isOpen(d) && d.closeOn && d.closeOn >= today && d.closeOn <= addDays(today, 7)).length;
  const parts = [
    tasks ? `${count(tasks, "task", "tasks")} left today` : "No tasks left today",
    meetings ? `${count(meetings, "meeting", "meetings")} to go` : "",
    closing ? `${count(closing, "deal", "deals")} closing this week` : "",
  ].filter(Boolean);
  const s = parts.length > 2 ? `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}` : parts.join(", and ");
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

/** Two letters for a company or person: "Cedar & Co. Law" → "CC". */
export const monogram = (s: string) => {
  const words = s.split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  const caps = words.filter((w) => /^\p{Lu}/u.test(w));
  const use = (caps.length ? caps : words).slice(0, 2);
  return use.map((w) => w[0].toUpperCase()).join("") || "·";
};

// ─── Changes ────────────────────────────────────────────────────────────────
/** Moves a deal to a stage, keeping the day it closed and logging it. */
export function moveDeal(data: CrmData, dealId: string, stage: Stage, today: string, at: string, newId: () => string): CrmData {
  const d = data.deals.find((x) => x.id === dealId);
  if (!d || d.stage === stage) return data;
  const closed = stage === "won" || stage === "lost";
  const text = stage === "won" ? `Won ${d.title || d.company}, ${usd(d.value)}` : stage === "lost" ? `Lost ${d.title || d.company}` : `Moved ${d.title || d.company} to ${STAGE_LABEL[stage]}`;
  return {
    ...data,
    deals: data.deals.map((x) => (x.id === dealId ? { ...x, stage, closedOn: closed ? today : "" } : x)),
    activity: [{ id: newId(), at, text, dealId }, ...data.activity].slice(0, CRM_LIMITS.activity),
  };
}

export function toggleTask(data: CrmData, taskId: string, today: string): CrmData {
  return { ...data, tasks: data.tasks.map((t) => (t.id === taskId ? { ...t, done: !t.done, doneOn: t.done ? "" : today } : t)) };
}

export function removeDeal(data: CrmData, dealId: string): CrmData {
  return { ...data, deals: data.deals.filter((d) => d.id !== dealId), tasks: data.tasks.map((t) => (t.dealId === dealId ? { ...t, dealId: "" } : t)), activity: data.activity.map((a) => (a.dealId === dealId ? { ...a, dealId: "" } : a)) };
}

export function removeContact(data: CrmData, contactId: string): CrmData {
  return { ...data, contacts: data.contacts.filter((c) => c.id !== contactId), deals: data.deals.map((d) => (d.contactId === contactId ? { ...d, contactId: "" } : d)) };
}

/** Deals and contacts that match a search. */
export function searchCrm(data: CrmData, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return { deals: data.deals, contacts: data.contacts };
  const has = (...xs: string[]) => xs.some((x) => x.toLowerCase().includes(s));
  return { deals: data.deals.filter((d) => has(d.title, d.company, STAGE_LABEL[d.stage])), contacts: data.contacts.filter((c) => has(c.name, c.company, c.role, c.email)) };
}

// ─── Sample data, to try it out ─────────────────────────────────────────────
/** Sample records have their own ids (sc1, sd1, st1, sm1, sa1); anything a person adds gets a random one. */
const SAMPLE_ID = /^s[cdtma]\d+$/;
export const isSampleId = (id: string) => SAMPLE_ID.test(String(id || ""));
/** The CRM still has sample deals, contacts, tasks, meetings or activity in it. */
export function hasSample(data: CrmData): boolean {
  return [data.deals, data.contacts, data.tasks, data.meetings, data.activity].some((xs) => xs.some((x) => isSampleId(x.id)));
}
/** Takes the samples out and keeps everything the person added (a task of theirs on a sample deal loses only the link). */
export function withoutSample(data: CrmData): CrmData {
  const keep = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !isSampleId(x.id));
  const unlink = <T extends { dealId?: string }>(x: T): T => (x.dealId && isSampleId(x.dealId) ? { ...x, dealId: "" } : x);
  return cleanCrm({
    ...data,
    deals: keep(data.deals).map((d) => (d.contactId && isSampleId(d.contactId) ? { ...d, contactId: "" } : d)),
    contacts: keep(data.contacts),
    tasks: keep(data.tasks).map(unlink),
    meetings: keep(data.meetings),
    activity: keep(data.activity).map(unlink),
  });
}

export function sampleCrm(today: string, nowIso: string): CrmData {
  const c = (i: number, name: string, company: string, role: string) => ({ id: `sc${i}`, name, company, role, email: `${name.split(" ")[0].toLowerCase()}@example.com`, phone: "", createdAt: nowIso });
  const contacts: Contact[] = [c(1, "Elena Cruz", "Cedar & Co. Law", "Office manager"), c(2, "Marcus Hill", "Oakline Realty", "Owner"), c(3, "Priya Shah", "Northside Fitness", "General manager"), c(4, "Dana Lee", "Bright Smiles Dental", "Practice manager"), c(5, "Sam Patel", "Maple Grove School", "Principal"), c(6, "Ben Ortiz", "Lakeview Bakery", "Owner")];
  const ago = (n: number) => addDays(today, -n);
  const d = (i: number, title: string, company: string, contactId: string, value: number, stage: Stage, closeIn: number, closedAgo = 0, createdAgo = 40): Deal => ({
    id: `sd${i}`, title, company, contactId, value, stage, closeOn: stage === "won" || stage === "lost" ? "" : addDays(today, closeIn), closedOn: stage === "won" || stage === "lost" ? ago(closedAgo) : "", note: "", createdAt: `${ago(createdAgo)}T15:00:00.000Z`,
  });
  // Won deals in each of the last five months (on set days of those months, whatever today is), so the chart has a
  // shape; a few lost long ago, so the win rate has something to compare with.
  const monthsAgo = (k: number, dd: number) => { const [y, m] = today.split("-").map(Number); const t = (y * 12 + (m - 1)) - k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`; };
  const past = (k: number, dd: number, title: string, value: number): Deal => ({ ...d(100 + k * 10 + dd, title, "Earlier clients", "", value, "won", 0), closedOn: monthsAgo(k, dd), createdAt: `${addDays(monthsAgo(k, dd), -12)}T15:00:00.000Z` });
  const won = ([[5, 9200], [4, 11400], [3, 10800], [2, 14100], [1, 16500]] as const).flatMap(([k, v]) => [past(k, 3, "Plan renewal", Math.round(v * 0.35)), past(k, 9, "New seats", Math.round(v * 0.3)), past(k, 16, "Yearly plan", Math.round(v * 0.2)), past(k, 22, "Add-on", v - Math.round(v * 0.35) - Math.round(v * 0.3) - Math.round(v * 0.2))]);
  // Lost ones too, so the win rate is a believable 40%, up a little on the 90 days before.
  const LOST = ["Trial", "Pilot", "Starter plan", "Team plan", "Add-on", "Renewal", "Quote"];
  const lostEarlier = ([[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]] as const).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => ({ ...d(300 + k * 10 + i, LOST[i], "Earlier leads", "", 900 + i * 250, "lost", 0), closedOn: monthsAgo(k, 4 + i * 3), createdAt: `${addDays(monthsAgo(k, 4 + i * 3), -8)}T15:00:00.000Z` })));
  // This month's wins happened on or before today (the 1st of the month: all today).
  const dom = Number(today.slice(8, 10)) - 1;
  const inMonth = (n: number) => Math.min(dom, n);
  const deals: Deal[] = [
    d(1, "Office plan, 30 seats", "Cedar & Co. Law", "sc1", 7200, "proposal", 5, 0, 12),
    d(2, "Website redesign", "Bright Smiles Dental", "sc4", 4800, "qualified", 36, 0, 9),
    d(3, "Member app", "Northside Fitness", "sc3", 4250, "demo", 34, 0, 20),
    d(4, "Staff scheduling", "Riverbend Dental", "", 3600, "proposal", 13, 0, 45),
    d(5, "12 seats, yearly", "Oakline Realty", "sc2", 2400, "lead", 22, 0, 6),
    d(6, "Front desk tablets", "Harbor Vet Clinic", "", 2650, "negotiation", 5, 0, 38),
    d(7, "Spring campaign", "Lakeview Bakery", "sc6", 950, "qualified", -4, 0, 50),
    d(8, "Class pack renewal", "Maple Grove School", "sc5", 3100, "won", 0, inMonth(1), 35),
    d(10, "Clinic rollout", "Summit Physical Therapy", "", 7400, "won", 0, inMonth(4), 60),
    d(11, "Yearly plan", "Copper & Pine", "", 5200, "won", 0, inMonth(9), 55),
    d(12, "Extra seats", "Greenleaf Schools", "", 2750, "won", 0, inMonth(14), 22),
    d(9, "Team onboarding", "Peak Climbing Gym", "", 1800, "lost", 0, inMonth(3), 25),
    ...won,
    ...lostEarlier,
    ...[6, 11, 18].map((n, i) => d(400 + i, LOST[i + 2], "Earlier leads", "", 1200 + i * 400, "lost", 0, inMonth(n), inMonth(n) + 8)),
  ];
  const tasks: Task[] = [
    { id: "st1", text: "Send pricing for 12 seats", dealId: "sd5", due: today, time: "10:00", done: false, doneOn: "" },
    { id: "st2", text: "Follow up on the spring campaign", dealId: "sd7", due: ago(2), time: "", done: false, doneOn: "" },
    { id: "st3", text: "Send the contract", dealId: "sd1", due: today, time: "13:00", done: false, doneOn: "" },
    { id: "st4", text: "Prepare the Northside demo", dealId: "sd3", due: today, time: "12:00", done: true, doneOn: today },
    { id: "st5", text: "Thank-you note for the renewal", dealId: "sd8", due: today, time: "16:30", done: false, doneOn: "" },
  ];
  const meetings: Meeting[] = [
    { id: "sm1", title: "Pricing call", who: "Marcus Hill · Oakline Realty", date: today, start: "10:00", minutes: 30 },
    { id: "sm2", title: "Product demo", who: "Priya Shah · Northside Fitness", date: today, start: "14:00", minutes: 45 },
    { id: "sm3", title: "Forecast review", who: "Sales team", date: today, start: "16:00", minutes: 30 },
  ];
  const activity: Activity[] = [
    { id: "sa1", at: nowIso, text: "Elena Cruz replied about the office plan", dealId: "sd1" },
    { id: "sa2", at: nowIso, text: "Moved Front desk tablets to Negotiation", dealId: "sd6" },
  ];
  return cleanCrm({ v: 1, deals, contacts, tasks, meetings, activity });
}
