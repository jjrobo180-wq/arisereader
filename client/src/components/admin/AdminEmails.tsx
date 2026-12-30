// Arise Admin › Emails: emails to everyone who uses the app, written with Ari (server/emailCampaigns.ts sends them;
// shared/emailCampaigns.ts has who gets one and how it looks). The owner, Dec 30, 2026. Say what it's about, Ari
// writes it from the app's own guide, read and change it beside a live preview, send yourself a test, then send.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, CalendarClock, Copy, Loader2, Mail, Plus, Send, Settings, Sparkles, Trash2 } from "lucide-react";
import {
  DEFAULT_AUDIENCE, EMAIL_PLACES, LIMITS, PLAN_LABEL, REST_CHOICES, SEEN_LABEL, STATUS_LABEL, WHO_LABEL, audienceWords, notReady,
  type Audience, type Campaign, type CampaignStatus, type EmailContent,
} from "@shared/emailCampaigns";

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type Data = { campaigns: Campaign[]; settings: { address: string; replyTo: string }; stopped: number; emailReady: boolean; ariReady: boolean };
type Idea = { title: string; why: string };

const card = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-200 sm:text-[15px]";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50";
const main = `${btn} bg-violet-600 text-white hover:bg-violet-700`, plain = `${btn} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`;
const label = "block text-sm font-semibold text-slate-700";
const CHIP: Record<CampaignStatus, string> = { draft: "bg-slate-100 text-slate-700", scheduled: "bg-sky-100 text-sky-800", sending: "bg-violet-100 text-violet-800", paused: "bg-amber-100 text-amber-900", sent: "bg-emerald-100 text-emerald-800", stopped: "bg-slate-100 text-slate-600" };
const EMPTY: EmailContent = { subject: "", preview: "", body: "", button: "", url: "" };
const n = (v: number) => v.toLocaleString("en-US");
const people = (v: number) => `${n(v)} ${v === 1 ? "person" : "people"}`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
/** A date and time box's own form, in this device's time. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

const STARTERS = ["Tell people about the premium widgets and how to add one", "Welcome new people and show them three things to try first", "Invite people who haven't opened the app in a while to come back", "What's new in this version"];

export default function AdminEmails({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<Campaign | "new" | null>(null);
  const load = useCallback(async () => { try { setData(await api<Data>("/api/admin/emails")); setErr(""); } catch (e: any) { setErr(e.message); } }, [api]);
  useEffect(() => { void load(); }, [load]);
  // While one is going out, its count moves.
  const moving = !!data?.campaigns.some((c) => c.status === "sending");
  useEffect(() => { if (!moving) return; const t = window.setInterval(() => void load(), 4000); return () => window.clearInterval(t); }, [moving, load]);

  if (!data) return err ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{err} <button type="button" onClick={() => void load()} className="font-bold underline">Try again</button></p>
    : <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading emails…</p>;
  if (open) return <Editor key={open === "new" ? "new" : open.id} api={api} data={data} start={open === "new" ? null : open} onBack={() => { setOpen(null); void load(); }} onSettings={(settings) => setData({ ...data, settings })} />;
  return <EmailList api={api} data={data} reload={load} onOpen={setOpen} onSettings={(settings) => setData({ ...data, settings })} />;
}

function EmailList({ api, data, reload, onOpen, onSettings }: { api: Api; data: Data; reload: () => Promise<void>; onOpen: (c: Campaign | "new") => void; onSettings: (s: Data["settings"]) => void }) {
  const [busy, setBusy] = useState(""); const [err, setErr] = useState(""); const [setting, setSetting] = useState(false);
  const act = async (id: string, path: string, method = "POST", ask?: string) => {
    if (ask && !window.confirm(ask)) return;
    setBusy(id); setErr("");
    try { await api(`/api/admin/emails/${id}${path}`, { method, ...(method === "POST" ? { body: {} } : {}) }); await reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };
  const copy = async (c: Campaign) => {
    setBusy(c.id); setErr("");
    try { const r = await api<{ campaign: Campaign }>("/api/admin/emails", { method: "POST", body: { content: c.content, audience: c.audience } }); onOpen(r.campaign); } catch (e: any) { setErr(e.message); } finally { setBusy(""); }
  };
  return <div className="space-y-4" data-testid="admin-emails">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={main} onClick={() => onOpen("new")} data-testid="email-new"><Plus className="h-4 w-4" />New email</button>
      <button type="button" className={plain} onClick={() => setSetting((v) => !v)} aria-expanded={setting}><Settings className="h-4 w-4" />Settings</button>
      <span className="text-sm text-slate-500">{data.stopped ? `${people(data.stopped)} unsubscribed` : "Nobody has unsubscribed"}</span>
    </div>
    {!data.emailReady && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Email isn't set up on the server, so nothing can be sent yet. Add RESEND_API_KEY in Render.</p>}
    {(setting || !data.settings.address) && <SettingsCard api={api} settings={data.settings} onSaved={(s) => { onSettings(s); setSetting(false); }} />}
    {err && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{err}</p>}
    {data.campaigns.length === 0
      ? <div className={`${card} py-10 text-center`}><Mail className="mx-auto h-8 w-8 text-slate-400" aria-hidden /><p className="mt-3 text-base font-bold text-slate-900">No emails yet</p><p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">Tell Ari what you want to say. It knows every plugin and price in the app, and nothing is sent until you press Send.</p></div>
      : <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="email-list">{data.campaigns.map((c) => {
        const done = c.sent + c.failed;
        return <li key={c.id} className="space-y-2 p-4">
          <div className="flex items-start gap-3">
            <button type="button" onClick={() => (c.status === "draft" ? onOpen(c) : void copy(c))} className="min-w-0 flex-1 text-left" aria-label={`${c.status === "draft" ? "Edit" : "Copy"} ${c.content.subject || "untitled email"}`}>
              <span className="block truncate text-[15px] font-bold text-slate-900">{c.content.subject || "Untitled"}</span>
              <span className="block text-sm text-slate-500">{audienceWords(c.audience)}{c.status === "scheduled" ? `. Goes out ${when(c.sendAt)}` : c.doneAt ? `. ${when(c.doneAt)}` : c.status === "draft" ? `. Edited ${when(c.updatedAt)}` : ""}</span>
            </button>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${CHIP[c.status]}`}>{STATUS_LABEL[c.status]}</span>
          </div>
          {c.startedAt && <p className="text-sm tabular-nums text-slate-700">{n(c.sent)} of {n(c.total)} sent{c.failed ? `, ${n(c.failed)} didn't go through` : ""}. {n(c.clicks)} button {c.clicks === 1 ? "tap" : "taps"}, {n(c.stops)} unsubscribed.</p>}
          {c.status === "sending" && <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={c.total} aria-valuenow={done} aria-label="Sent so far"><div className="h-full rounded-full bg-violet-600 transition-[width] duration-500" style={{ width: `${c.total ? Math.round((done / c.total) * 100) : 0}%` }} /></div>}
          {c.note && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{c.note}</p>}
          <div className="flex flex-wrap gap-2">
            {c.status === "draft" && <button type="button" className={plain} onClick={() => onOpen(c)}>Edit</button>}
            {(c.status === "sending" || c.status === "scheduled") && <button type="button" className={plain} disabled={busy === c.id} onClick={() => void act(c.id, "/stop")}>{c.status === "scheduled" ? "Take off schedule" : "Stop"}</button>}
            {(c.status === "paused" || (c.status === "stopped" && done < c.total)) && <button type="button" className={main} disabled={busy === c.id} onClick={() => void act(c.id, "/resume")}>Keep going</button>}
            {c.status !== "draft" && <button type="button" className={plain} disabled={busy === c.id} onClick={() => void copy(c)}><Copy className="h-4 w-4" />Copy to a new one</button>}
            {c.status !== "sending" && c.status !== "scheduled" && <button type="button" className={plain} disabled={busy === c.id} onClick={() => void act(c.id, "", "DELETE", `Delete "${c.content.subject || "Untitled"}"?`)} aria-label={`Delete ${c.content.subject || "untitled email"}`}><Trash2 className="h-4 w-4" /></button>}
          </div>
        </li>; })}</ul>}
  </div>;
}

function SettingsCard({ api, settings, onSaved }: { api: Api; settings: Data["settings"]; onSaved: (s: Data["settings"]) => void }) {
  const [address, setAddress] = useState(settings.address), [replyTo, setReplyTo] = useState(settings.replyTo), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return <form className={`${card} space-y-3`} data-testid="email-settings" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { onSaved((await api<{ settings: Data["settings"] }>("/api/admin/emails/settings", { method: "PUT", body: { address, replyTo } })).settings); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } }}>
    <label className={label}>Your mailing address<textarea className={`${field} mt-1 min-h-[76px]`} value={address} maxLength={240} onChange={(e) => setAddress(e.target.value)} placeholder={"Arise\n123 Main St, Chicago, IL 60601"} /></label>
    <p className="text-sm text-slate-600">US law asks for a real mailing address at the bottom of emails like these. Everyone who gets one sees it, so a PO box or business address is best.</p>
    <label className={label}>Replies go to (optional)<input className={`${field} mt-1`} type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} placeholder="you@example.com" /></label>
    {err && <p className="text-sm text-rose-700" role="alert">{err}</p>}
    <button type="submit" className={main} disabled={busy || address.trim().length < 12}>Save</button>
  </form>;
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return <section className={`${card} space-y-3`}><h3 className="text-base font-bold text-slate-900">{title}</h3>{children}</section>;
}

function Editor({ api, data, start, onBack, onSettings }: { api: Api; data: Data; start: Campaign | null; onBack: () => void; onSettings: (s: Data["settings"]) => void }) {
  const [c, setC] = useState<EmailContent>(start?.content ?? EMPTY), [a, setA] = useState<Audience>(start?.audience ?? DEFAULT_AUDIENCE);
  const id = useRef<string | null>(start?.id ?? null);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "error">("");
  const [err, setErr] = useState(""), [note, setNote] = useState("");
  // Saved as it's typed: one save at a time, always the latest.
  const latest = useRef({ c, a }); latest.current = { c, a };
  const saving = useRef<Promise<string | null>>(Promise.resolve(id.current));
  const save = useCallback(() => {
    saving.current = saving.current.catch(() => null).then(async () => {
      const x = latest.current; setSaved("saving");
      try { const r = await api<{ campaign: Campaign }>("/api/admin/emails", { method: "POST", body: { ...(id.current ? { id: id.current } : {}), content: x.c, audience: x.a } }); id.current = r.campaign.id; setSaved("saved"); return r.campaign.id; }
      catch (e: any) { setSaved("error"); setErr(e.message); return null; }
    });
    return saving.current;
  }, [api]);
  const touched = useRef(false);
  const dirty = JSON.stringify({ c, a });
  useEffect(() => { if (!touched.current) { touched.current = true; return; } if (!c.subject && !c.body) return; const t = window.setTimeout(() => void save(), 1000); return () => window.clearTimeout(t); }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<EmailContent>) => setC((v) => ({ ...v, ...patch }));

  // Ari
  const [ask, setAsk] = useState(""), [thinking, setThinking] = useState(false), [ideas, setIdeas] = useState<Idea[]>([]), [before, setBefore] = useState<EmailContent | null>(null);
  const ari = async (text: string) => {
    if (!text.trim() || thinking) return;
    setThinking(true); setErr(""); setNote("");
    try {
      const r = await api<{ reply: string; content: EmailContent | null; ideas: Idea[] }>("/api/admin/emails/ari", { method: "POST", body: { ask: text, audience: a, ...(c.body ? { content: c } : {}) } });
      if (r.content) { setBefore(c.body ? c : null); setC(r.content); setAsk(""); setIdeas([]); }
      if (r.ideas.length) setIdeas(r.ideas);
      setNote(r.reply);
    } catch (e: any) { setErr(e.message); } finally { setThinking(false); }
  };

  // The live preview and the list's size, a moment after a change.
  const [html, setHtml] = useState(""), [count, setCount] = useState<number | null>(null);
  useEffect(() => { let live = true; const t = window.setTimeout(() => { api<{ html: string }>("/api/admin/emails/preview", { method: "POST", body: { content: c } }).then((r) => { if (live) setHtml(r.html); }).catch(() => {}); }, 400); return () => { live = false; window.clearTimeout(t); }; }, [c, api, data.settings.address]);
  useEffect(() => { let live = true; setCount(null); const t = window.setTimeout(() => { api<{ people: number }>("/api/admin/emails/count", { method: "POST", body: { audience: a } }).then((r) => { if (live) setCount(r.people); }).catch((e) => { if (live) setErr(e.message); }); }, 300); return () => { live = false; window.clearTimeout(t); }; }, [a, api]);

  // Test, schedule, send
  const [busy, setBusy] = useState(""), [asking, setAsking] = useState(false), [later, setLater] = useState(false), [at, setAt] = useState(() => { const d = new Date(Date.now() + 86_400_000); d.setHours(10, 0, 0, 0); return localInput(d); });
  const why = notReady(c, data.settings.address) || (!data.emailReady ? "Email isn't set up on the server yet." : count === 0 ? "Nobody fits that list right now." : "");
  const test = async () => { setBusy("test"); setErr(""); setNote(""); try { const cid = await save(); if (!cid) return; const r = await api<{ to: string }>(`/api/admin/emails/${cid}/test`, { method: "POST", body: {} }); setNote(`Test sent to ${r.to}.`); } catch (e: any) { setErr(e.message); } finally { setBusy(""); } };
  const send = async () => {
    setBusy("send"); setErr("");
    try { const cid = await save(); if (!cid || count === null) return; await api(`/api/admin/emails/${cid}/send`, { method: "POST", body: { people: count, ...(later ? { sendAt: new Date(at).toISOString() } : {}) } }); onBack(); }
    catch (e: any) { setErr(e.message); setAsking(false); api<{ people: number }>("/api/admin/emails/count", { method: "POST", body: { audience: a } }).then((r) => setCount(r.people)).catch(() => {}); }
    finally { setBusy(""); }
  };
  const place = EMAIL_PLACES.some((p) => p.url === c.url) ? c.url : c.url ? "other" : "";
  const [typing, setTyping] = useState(false);

  return <div className="space-y-4" data-testid="email-editor">
    <div className="flex items-center gap-2">
      <button type="button" className={plain} onClick={() => { void saving.current.finally(onBack); }}><ArrowLeft className="h-4 w-4" />All emails</button>
      <span className="text-sm text-slate-500" role="status">{saved === "saving" ? "Saving…" : saved === "saved" ? "Saved as a draft" : saved === "error" ? "Not saved" : ""}</span>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="min-w-0 space-y-4">
        <Step title={c.body ? "Change it with Ari" : "What should the email say?"}>
          <textarea className={`${field} min-h-[88px]`} value={ask} maxLength={2000} onChange={(e) => setAsk(e.target.value)} disabled={thinking} aria-label="Tell Ari what to write" data-testid="email-ask"
            placeholder={c.body ? "Like: make it shorter, or add how to share a calendar" : "Like: tell people about the new widgets, and how to add one on their iPhone"} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={main} disabled={!ask.trim() || thinking || !data.ariReady} onClick={() => void ari(ask)} data-testid="email-ari">{thinking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{thinking ? "Ari is writing…" : c.body ? "Change it" : "Write it"}</button>
            {!c.body && <button type="button" className={plain} disabled={thinking || !data.ariReady} onClick={() => void ari("Give me 5 ideas for an email to send these people.")}>Give me ideas</button>}
            {before && !thinking && <button type="button" className={plain} onClick={() => { setC(before); setBefore(null); setNote(""); }}>Put back the last version</button>}
          </div>
          {!data.ariReady && <p className="text-sm text-slate-600">Ari isn't set up on this server. You can still write the email below.</p>}
          {note && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-950" role="status">{note}</p>}
          {!c.body && !thinking && <ul className="space-y-2">{(ideas.length ? ideas : STARTERS.map((title) => ({ title, why: "" }))).map((i) => <li key={i.title}><button type="button" disabled={!data.ariReady} onClick={() => void ari(`${i.title}. ${i.why}`)} className="w-full rounded-xl bg-slate-50 px-3 py-2.5 text-left text-sm hover:bg-slate-100 disabled:opacity-50"><span className="block font-semibold text-slate-900">{i.title}</span>{i.why && <span className="mt-0.5 block text-slate-600">{i.why}</span>}</button></li>)}</ul>}
        </Step>

        <Step title="The email">
          <label className={label}>Subject<input className={`${field} mt-1`} value={c.subject} maxLength={LIMITS.subject} onChange={(e) => set({ subject: e.target.value })} data-testid="email-subject" /></label>
          <label className={label}>Preview line (shows after the subject in an inbox)<input className={`${field} mt-1`} value={c.preview} maxLength={LIMITS.preview} onChange={(e) => set({ preview: e.target.value })} /></label>
          <label className={label}>Message<textarea className={`${field} mt-1 min-h-[260px] leading-relaxed`} value={c.body} maxLength={LIMITS.body} onChange={(e) => set({ body: e.target.value })} data-testid="email-body" /></label>
          <p className="text-sm text-slate-500">{"{name}"} is each person's first name. Start a line with ## for a heading or - for a list, and put ** around words to make them bold.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>Button<input className={`${field} mt-1`} value={c.button} maxLength={LIMITS.button} onChange={(e) => set({ button: e.target.value })} placeholder="Like: See the widgets" /></label>
            <label className={label}>It opens<select className={`${field} mt-1`} value={typing ? "other" : place} onChange={(e) => { const v = e.target.value; setTyping(v === "other"); if (v !== "other") set({ url: v }); }}><option value="">Choose a place</option>{EMAIL_PLACES.map((p) => <option key={p.url} value={p.url}>{p.label}</option>)}<option value="other">Another link</option></select></label>
          </div>
          {(typing || place === "other") && <label className={label}>Link<input className={`${field} mt-1`} type="url" value={c.url} maxLength={LIMITS.url} onChange={(e) => { setTyping(true); set({ url: e.target.value }); }} placeholder="https://" /></label>}
        </Step>

        <Step title="Who gets it">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>People<select className={`${field} mt-1`} value={a.who} onChange={(e) => setA({ ...a, who: e.target.value as Audience["who"] })} data-testid="email-who">{Object.entries(WHO_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={label}>Plan<select className={`${field} mt-1`} value={a.plan} onChange={(e) => setA({ ...a, plan: e.target.value as Audience["plan"] })}>{Object.entries(PLAN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={label}>Last here<select className={`${field} mt-1`} value={a.seen} onChange={(e) => setA({ ...a, seen: e.target.value as Audience["seen"] })}>{Object.entries(SEEN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={label}>Leave out anyone emailed<select className={`${field} mt-1`} value={a.restDays} onChange={(e) => setA({ ...a, restDays: Number(e.target.value) })}>{REST_CHOICES.map((d) => <option key={d} value={d}>{d ? `in the last ${d} days` : "Don't leave anyone out"}</option>)}</select></label>
          </div>
          <p className="text-[15px] text-slate-800" role="status" data-testid="email-count">{count === null ? "Counting…" : <><b className="tabular-nums">{people(count)}</b> will get this.</>}</p>
          <p className="text-sm text-slate-500">Students, people who unsubscribed and accounts that are off or not confirmed are always left out.</p>
        </Step>

        {!data.settings.address && <SettingsCard api={api} settings={data.settings} onSaved={onSettings} />}

        <Step title="Send">
          {err && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{err}</p>}
          <label className="flex min-h-11 items-center gap-3 text-[15px] font-medium text-slate-800"><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={later} onChange={(e) => setLater(e.target.checked)} />Send it later</label>
          {later && <label className={label}>Day and time<input type="datetime-local" className={`${field} mt-1`} value={at} min={localInput(new Date(Date.now() + 120_000))} onChange={(e) => setAt(e.target.value)} /></label>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={plain} disabled={!!busy || !c.subject || !c.body || !data.emailReady} onClick={() => void test()} data-testid="email-test">{busy === "test" && <Loader2 className="h-4 w-4 animate-spin" />}Send me a test</button>
            <button type="button" className={main} disabled={!!busy || !!why || count === null || (later && !at)} onClick={() => setAsking(true)} data-testid="email-send">{later ? <CalendarClock className="h-4 w-4" /> : <Send className="h-4 w-4" />}{later ? "Schedule" : "Send"}{count ? ` to ${people(count)}` : ""}</button>
          </div>
          {why && <p className="text-sm text-slate-600">{why}</p>}
        </Step>
      </div>

      <section className="min-w-0 space-y-2 lg:sticky lg:top-24" aria-label="Preview">
        <div className={`${card} !p-0 overflow-hidden`}>
          <div className="border-b border-slate-100 px-4 py-3"><p className="truncate text-[15px] font-bold text-slate-900">{c.subject || "Subject"}</p><p className="truncate text-sm text-slate-500">{c.preview || "Preview line"}</p></div>
          {/* A sealed frame: the email's HTML can't run anything or reach this page. */}
          <iframe title="How the email looks" sandbox="" srcDoc={html} className="block h-[620px] w-full border-0 bg-[#f4f4f6]" data-testid="email-preview" />
        </div>
        <p className="text-sm text-slate-500">This is how it looks on a phone, with your own name filled in.</p>
      </section>
    </div>

    {asking && <div className="fixed inset-0 kb-sheet z-50 flex items-end justify-center bg-slate-950/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Send this email" onClick={(e) => { if (e.target === e.currentTarget && !busy) setAsking(false); }}>
      <div className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl" data-testid="email-confirm">
        <h3 className="text-lg font-bold text-slate-900">{later ? `Schedule for ${when(new Date(at).toISOString())}?` : `Send to ${people(count ?? 0)}?`}</h3>
        <p className="text-[15px] text-slate-700"><b>{c.subject}</b><br />{audienceWords(a)}</p>
        <p className="text-sm text-slate-600">{later ? "The list is worked out when it goes out. You can take it off the schedule until then." : "Emails that have gone out can't be taken back. You can stop the rest while it's sending."}</p>
        <div className="flex flex-wrap justify-end gap-2"><button type="button" className={plain} disabled={!!busy} onClick={() => setAsking(false)} autoFocus>Not yet</button><button type="button" className={main} disabled={!!busy} onClick={() => void send()} data-testid="email-confirm-send">{busy === "send" && <Loader2 className="h-4 w-4 animate-spin" />}{later ? "Schedule it" : "Send it"}</button></div>
      </div>
    </div>}
  </div>;
}
