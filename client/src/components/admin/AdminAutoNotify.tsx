// Arise Admin: the automatic notifications (shared/autoNotify.ts, server/autoNotify.ts). The owner, Dec 29, 2026:
// "i also want to see the automated notifications you'll send day by day in the admin area". Three views:
// Coming up (the next 14 days, kind by kind, with the exact words and about how many people), Sent (what went out
// each day, to whom), and Kinds & words (switch each kind on or off, change its words, send yourself a test).
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, History, Pencil, Plus, Send, Trash2, Zap } from "lucide-react";
import { CAMPAIGNS, PLACEHOLDERS, type AutoConfig, type CampaignId, type PlanDay } from "@shared/autoNotify";

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type LogDay = { day: string; total: number; delivered: number; by: Record<string, number>; items: { name: string; c: CampaignId; title: string; body: string; at: number; ok: number }[] };
type Data = { config: AutoConfig; plan: PlanDay[]; log: LogDay[]; reach: number; optedOut: number; today: string };
type View = "plan" | "sent" | "edit";

const card = "space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[14px] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200";
const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-bold disabled:opacity-50";
const label = (id: CampaignId) => CAMPAIGNS.find((c) => c.id === id)?.label ?? id;
const dayName = (day: string, today: string) => {
  const d = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  const diff = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return diff === 0 ? `Today · ${d}` : diff === 1 ? `Tomorrow · ${d}` : diff === -1 ? `Yesterday · ${d}` : d;
};
const SAY: Record<string, string> = { name: "first name", streak: "days in a row", next: "one more day", days: "days" };
/** Fill-in words shown as small labels, so the admin reads the message as people will. */
function Words({ text }: { text: string }) {
  return <>{text.split(/(\{(?:name|streak|next|days)\})/).map((part, i) => {
    const m = part.match(/^\{(\w+)\}$/);
    return m ? <span key={i} className="mx-0.5 rounded bg-violet-50 px-1 py-px text-[12px] font-semibold text-violet-700">{SAY[m[1]]}</span> : part;
  })}</>;
}
const DOT: Record<CampaignId, string> = { daily: "bg-violet-500", streak: "bg-orange-500", comeback: "bg-sky-500", welcome: "bg-emerald-500", weekly: "bg-slate-500", widgets: "bg-pink-500" };

function Toggle({ on, onChange, label: l, testId }: { on: boolean; onChange: (v: boolean) => void; label: string; testId?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={l} data-testid={testId} onClick={() => onChange(!on)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-slate-300"}`}>
    <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
  </button>;
}

export default function AdminAutoNotify({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [view, setView] = useState<View>("plan");
  const [draft, setDraft] = useState<AutoConfig | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [openDay, setOpenDay] = useState<string>("");
  const load = useCallback(async () => {
    try { const d = await api<Data>("/api/admin/auto-notify"); setData(d); setDraft(d.config); setErr(""); } catch (e: any) { setErr(e.message); }
  }, [api]);
  useEffect(() => { void load(); }, [load]);
  const dirty = useMemo(() => !!data && !!draft && JSON.stringify(data.config) !== JSON.stringify(draft), [data, draft]);

  async function save(next = draft) {
    if (!next) return;
    setBusy(true); setNote(null);
    try { await api("/api/admin/auto-notify", { method: "PUT", body: { config: next } }); setNote({ ok: true, text: "Saved. The next sends use these settings." }); await load(); }
    catch (e: any) { setNote({ ok: false, text: e.message }); } finally { setBusy(false); }
  }
  async function test(id: CampaignId, step?: number) {
    if (dirty) { setNote({ ok: false, text: "Save your changes first, then send yourself a test." }); return; }
    setNote(null);
    try {
      const r = await api<{ delivered: number; title: string }>("/api/admin/auto-notify/test", { method: "POST", body: { id, step } });
      setNote({ ok: r.delivered > 0, text: r.delivered ? `Sent "${r.title}" to your ${r.delivered} device${r.delivered === 1 ? "" : "s"}.` : "None of your devices has notifications on." });
    } catch (e: any) { setNote({ ok: false, text: e.message }); }
  }
  const setCampaign = (id: CampaignId, patch: Partial<AutoConfig["campaigns"][CampaignId]>) => setDraft((d) => d && ({ ...d, campaigns: { ...d.campaigns, [id]: { ...d.campaigns[id], ...patch } } }));

  if (err && !data) return <section className={card}><h2 className="text-lg font-extrabold text-slate-900">Automatic notifications</h2><p className="text-sm text-rose-700">{err}</p></section>;
  if (!data || !draft) return <section className={card}><h2 className="text-lg font-extrabold text-slate-900">Automatic notifications</h2><p className="text-sm text-slate-500">Loading…</p></section>;

  return <section className={card} data-testid="admin-auto-notify">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><Zap className="h-5 w-5 text-violet-600" /> Automatic notifications</h2>
        <p className="mt-0.5 text-sm text-slate-600">Daily reminders, streaks, comebacks, tips and a weekly recap, sent on their own at each person's own time. At most two a day per person, never between 9:30 PM and 8 AM.</p>
        <p className="mt-1 text-xs text-slate-500">{data.reach} {data.reach === 1 ? "person has" : "people have"} notifications on · {data.optedOut} turned reminders off</p>
      </div>
      <label className="flex items-center gap-2 text-sm font-bold text-slate-800">{draft.on ? "On" : "Off"}
        <Toggle on={draft.on} label="Automatic notifications" testId="auto-notify-on" onChange={(on) => { const next = { ...draft, on }; setDraft(next); void save(next); }} />
      </label>
    </div>

    <div className="flex gap-1 border-b border-slate-200" role="tablist">
      {([["plan", "Coming up", CalendarDays], ["sent", "Sent", History], ["edit", "Kinds & words", Pencil]] as const).map(([id, l, Icon]) =>
        <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} data-testid={`auto-notify-${id}`}
          className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-bold ${view === id ? "border-violet-600 text-violet-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}><Icon className="h-4 w-4" />{l}</button>)}
    </div>

    {note && <p className={`rounded-lg px-3 py-2 text-sm ${note.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{note.text}</p>}

    {view === "plan" && <div className="space-y-3">
      {!draft.on && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Automatic notifications are off, so nothing below will be sent.</p>}
      <p className="text-xs text-slate-500">Counts look ahead as if nobody opens the app again: exact for Come back and New here, at most for the others (people who open the app don't get reminded).</p>
      {data.plan.map((d) => <div key={d.day} className="overflow-hidden rounded-xl border border-slate-200">
        <div className="flex items-center justify-between bg-slate-50 px-3 py-2"><b className="text-sm text-slate-900">{dayName(d.day, data.today)}</b><span className="text-xs text-slate-500">{d.items.length} {d.items.length === 1 ? "kind" : "kinds"}</span></div>
        {d.items.length === 0 ? <p className="px-3 py-3 text-sm text-slate-500">Nothing goes out.</p> : d.items.map((it) => <div key={it.id} className="border-t border-slate-100 px-3 py-2.5 first:border-t-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={`h-2 w-2 rounded-full ${DOT[it.id]}`} aria-hidden />
            <b className="text-sm text-slate-900">{it.label}</b>
            <span className="text-xs text-slate-500">{it.when}</span>
            <span className="ml-auto text-xs font-bold text-slate-700">{it.people === 0 ? "No one yet" : `up to ${it.people} ${it.people === 1 ? "person" : "people"}`}</span>
          </div>
          <div className="mt-1.5 space-y-1 pl-5">{it.messages.map((m, i) => <p key={i} className="text-sm text-slate-700">{m.step && <span className="mr-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">{m.step}</span>}<b className="font-semibold text-slate-900"><Words text={m.title} /></b> <span className="text-slate-600"><Words text={m.body} /></span></p>)}</div>
        </div>)}
      </div>)}
    </div>}

    {view === "sent" && <div className="space-y-2">
      {data.log.map((d) => <div key={d.day} className="overflow-hidden rounded-xl border border-slate-200">
        <button type="button" onClick={() => setOpenDay(openDay === d.day ? "" : d.day)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 bg-slate-50 px-3 py-2 text-left">
          <b className="text-sm text-slate-900">{dayName(d.day, data.today)}</b>
          <span className="text-xs text-slate-600">{d.total === 0 ? "None sent" : `${d.total} sent · ${d.delivered} reached a device`}</span>
          <span className="ml-auto flex flex-wrap gap-2">{Object.entries(d.by).map(([c, n]) => <span key={c} className="inline-flex items-center gap-1 text-xs text-slate-600"><span className={`h-2 w-2 rounded-full ${DOT[c as CampaignId]}`} />{label(c as CampaignId)} {n}</span>)}</span>
        </button>
        {openDay === d.day && d.items.length > 0 && <div className="max-h-96 overflow-y-auto">{d.items.map((e, i) => <div key={i} className="flex gap-3 border-t border-slate-100 px-3 py-2 text-sm">
          <span className="w-16 shrink-0 text-xs text-slate-500">{new Date(e.at).toLocaleTimeString("en-US", { timeZone: "America/Chicago", hour: "numeric", minute: "2-digit" })}</span>
          <span className="min-w-0 flex-1"><b className="text-slate-900">{e.name || "Someone"}</b> <span className="text-xs text-slate-500">· {label(e.c)}{e.ok ? "" : " · no device answered"}</span><br /><span className="font-semibold text-slate-800">{e.title}</span> <span className="text-slate-600">{e.body}</span></span>
        </div>)}</div>}
      </div>)}
    </div>}

    {view === "edit" && <div className="space-y-4">
      <p className="text-xs text-slate-500">Words that fill in: {PLACEHOLDERS.join(", ")} (first name, days in a row, one more, days away or days this week). A kind with several messages uses a different one each day.</p>
      {CAMPAIGNS.map((c) => { const cc = draft.campaigns[c.id]; return <div key={c.id} className="rounded-xl border border-slate-200 p-3" data-testid={`auto-kind-${c.id}`}>
        <div className="flex items-start gap-3">
          <span className={`mt-1.5 h-2.5 w-2.5 rounded-full ${DOT[c.id]}`} aria-hidden />
          <div className="min-w-0 flex-1"><b className="text-[15px] text-slate-900">{c.label}</b><p className="text-xs text-slate-500">{c.who} · {c.when}</p></div>
          <Toggle on={cc.on} label={c.label} onChange={(on) => setCampaign(c.id, { on })} />
        </div>
        <div className="mt-3 space-y-2">{cc.messages.map((m, i) => <div key={i} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
          {c.steps && <span className="w-full pt-2 text-xs font-bold text-slate-500 sm:w-32 sm:shrink-0">{c.stepLabel!(c.steps[i])}</span>}
          <input className={`${field} sm:w-[38%]`} value={m.title} maxLength={70} aria-label={`${c.label} title ${i + 1}`} onChange={(e) => setCampaign(c.id, { messages: cc.messages.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
          <input className={field} value={m.body} maxLength={180} aria-label={`${c.label} message ${i + 1}`} onChange={(e) => setCampaign(c.id, { messages: cc.messages.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} />
          {c.steps ? <button type="button" className={`${btn} text-violet-700 hover:bg-violet-50`} onClick={() => test(c.id, c.steps![i])} aria-label={`Send me ${c.stepLabel!(c.steps![i])}`}><Send className="h-4 w-4" /></button>
            : <button type="button" className={`${btn} text-rose-600 hover:bg-rose-50`} disabled={cc.messages.length <= 1} onClick={() => setCampaign(c.id, { messages: cc.messages.filter((_, j) => j !== i) })} aria-label={`Remove message ${i + 1}`}><Trash2 className="h-4 w-4" /></button>}
        </div>)}</div>
        {!c.steps && <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={`${btn} text-slate-700 hover:bg-slate-100`} disabled={cc.messages.length >= 10} onClick={() => setCampaign(c.id, { messages: [...cc.messages, { title: "", body: "" }] })}><Plus className="h-4 w-4" />Add a message</button>
          <button type="button" className={`${btn} text-violet-700 hover:bg-violet-50`} onClick={() => test(c.id)}><Send className="h-4 w-4" />Send me today's</button>
        </div>}
      </div>; })}
      <div className="sticky bottom-2 flex justify-end gap-2">
        {dirty && <button type="button" className={`${btn} bg-white text-slate-700 ring-1 ring-slate-300`} onClick={() => setDraft(data.config)}>Undo changes</button>}
        <button type="button" className={`${btn} bg-violet-600 text-white hover:bg-violet-700`} disabled={!dirty || busy} onClick={() => save()} data-testid="auto-notify-save">{busy ? "Saving…" : "Save"}</button>
      </div>
    </div>}
  </section>;
}
