// Arise Admin: send a notification yourself, and run the "update the app" pop-up (server/appMessages.ts).
import { useCallback, useEffect, useState } from "react";
import { Bell, Download, Send } from "lucide-react";
import { NOTIFY_PLACES, type NotifyTo, type UpdateSettings } from "@shared/appUpdate";

type Api = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<T>;
type Data = {
  update: UpdateSettings;
  appStore: { version: string; url: string } | null;
  devices: { iphone: number; web: number; people: number; parents?: number; parentPeople?: number; parentsTotal?: number };
  sent: { at: string; title: string; body: string; to: string; delivered: number; people: number }[];
};

const card = "space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200";
const btn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-50";

export default function AdminMessages({ api }: { api: Api }) {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => { try { setData(await api<Data>("/api/admin/app-messages")); setErr(""); } catch (e: any) { setErr(e.message); } }, [api]);
  useEffect(() => { void load(); }, [load]);

  // the notification
  const [title, setTitle] = useState(""); const [body, setBody] = useState("");
  const [path, setPath] = useState(NOTIFY_PLACES[0].path); const [to, setTo] = useState<NotifyTo>("iphone");
  const [busy, setBusy] = useState(false); const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const reach = data ? (to === "iphone" ? data.devices.iphone : to === "parents" ? data.devices.parents ?? 0 : data.devices.iphone + data.devices.web) : 0;
  async function send(test: boolean) {
    if (!test && !window.confirm(`Send this to ${reach} device${reach === 1 ? "" : "s"}?\n\n${title}\n${body}`)) return;
    setBusy(true); setNote(null);
    try {
      const r = await api<{ delivered: number; people: number }>("/api/admin/notify", { method: "POST", body: { title, body, path, to, test } });
      setNote({ ok: true, text: test ? (r.delivered ? `Sent to your ${r.delivered} device${r.delivered === 1 ? "" : "s"}. Check your phone.` : "None of your devices has notifications on.") : `Sent to ${r.delivered} device${r.delivered === 1 ? "" : "s"} (${r.people} ${r.people === 1 ? "person" : "people"}).` });
      if (!test) { setTitle(""); setBody(""); void load(); }
    } catch (e: any) { setNote({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  }

  // the update pop-up
  const [up, setUp] = useState<UpdateSettings | null>(null);
  useEffect(() => { if (data) setUp(data.update); }, [data]);
  const [upNote, setUpNote] = useState("");
  async function saveUpdate() {
    if (!up) return;
    setUpNote("");
    try { const r = await api<{ update: UpdateSettings }>("/api/admin/app-update", { method: "PUT", body: up }); setUp(r.update); setUpNote("Saved."); }
    catch (e: any) { setUpNote(e.message); }
  }

  if (err) return <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{err}</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="admin-messages">
      <section className={card} aria-label="Send a notification">
        <div className="flex items-center gap-2"><Bell className="h-5 w-5 text-violet-600" /><h2 className="text-lg font-black text-slate-900">Send a notification</h2></div>
        <p className="text-sm text-slate-500">Goes to everyone who turned on notifications{data ? `: ${data.devices.iphone} iPhone app device${data.devices.iphone === 1 ? "" : "s"}, ${data.devices.web} on the web, ${data.devices.people} people` : ""}. Keep it to news about the app.</p>
        <input className={field} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Title, like “New in Todo Super App”" aria-label="Title" />
        <textarea className={`${field} min-h-[88px]`} value={body} maxLength={200} onChange={(e) => setBody(e.target.value)} placeholder="Message (up to 200 characters)" aria-label="Message" />
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-500">Opens<select className={`${field} mt-1`} value={path} onChange={(e) => setPath(e.target.value)}>{NOTIFY_PLACES.map((p) => <option key={p.path} value={p.path}>{p.label}</option>)}</select></label>
          <label className="text-xs font-bold text-slate-500">Send to<select className={`${field} mt-1`} value={to} onChange={(e) => { const v = e.target.value as NotifyTo; setTo(v); if (v === "parents") setPath("/#/reader"); }} data-testid="admin-notify-to"><option value="iphone">The iPhone app</option><option value="all">The iPhone app and the web</option><option value="parents">Arise Reader parents</option></select></label>
        </div>
        {to === "parents" && data && <p className="text-sm text-slate-500" data-testid="admin-notify-parents">Only Arise Reader parents: {data.devices.parentPeople ?? 0} of {data.devices.parentsTotal ?? 0} parents have notifications on ({data.devices.parents ?? 0} device{data.devices.parents === 1 ? "" : "s"}). To reach the rest, send an email to Parents in Emails.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`${btn} border border-slate-300 text-slate-700`} disabled={busy || !title.trim() || !body.trim()} onClick={() => void send(true)}>Send to me first</button>
          <button type="button" className={`${btn} bg-violet-600 text-white`} disabled={busy || !title.trim() || !body.trim() || !reach} onClick={() => void send(false)}><Send className="h-4 w-4" />{to === "parents" ? "Send to parents" : "Send to everyone"}</button>
        </div>
        {note && <p className={`text-sm ${note.ok ? "text-emerald-700" : "text-rose-700"}`} role="status">{note.text}</p>}
        {!!data?.sent.length && <div className="space-y-1 border-t border-slate-100 pt-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Sent</p>
          {data.sent.slice(0, 5).map((s) => <p key={s.at} className="truncate text-sm text-slate-600"><b>{s.title}</b> · {new Date(s.at).toLocaleString()} · {s.delivered} devices</p>)}</div>}
      </section>

      <section className={card} aria-label="Update pop-up">
        <div className="flex items-center gap-2"><Download className="h-5 w-5 text-violet-600" /><h2 className="text-lg font-black text-slate-900">Update pop-up</h2></div>
        <p className="text-sm text-slate-500">When Apple approves a new version, everyone on an older one sees “Update available” in the iPhone app, with a button to the App Store. Nothing to do for each release.</p>
        <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">App Store version now: <b>{data?.appStore?.version || "can't reach Apple right now"}</b></p>
        {up && <>
          <label className="flex items-center gap-3 text-[15px] font-semibold text-slate-800"><input type="checkbox" className="h-5 w-5 accent-violet-600" checked={up.on} onChange={(e) => setUp({ ...up, on: e.target.checked })} />Show the pop-up</label>
          <label className="block text-xs font-bold text-slate-500">What's new (optional)<textarea className={`${field} mt-1 min-h-[70px]`} maxLength={240} value={up.message} onChange={(e) => setUp({ ...up, message: e.target.value })} placeholder="Like: Faster scrolling and a new Plugin Store." /></label>
          <label className="block text-xs font-bold text-slate-500">Must update below version (optional)<input className={`${field} mt-1`} value={up.minVersion} onChange={(e) => setUp({ ...up, minVersion: e.target.value.trim() })} placeholder="Like 1.0.16. Empty: everyone can choose “Not now”." /></label>
          <div className="flex items-center gap-3"><button type="button" className={`${btn} bg-violet-600 text-white`} onClick={() => void saveUpdate()}>Save</button>{upNote && <span className="text-sm text-slate-600" role="status">{upNote}</span>}</div>
        </>}
      </section>
    </div>
  );
}
