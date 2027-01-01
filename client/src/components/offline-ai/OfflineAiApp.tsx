// Arise Offline AI, the plugin (the owner, Dec 22, 2026): Ari with no internet. It controls the app (to-dos, calendar,
// groceries, food, water, workouts, weight, sleep, notes, goals, habits, memories, plugins, themes, opening apps) and
// answers common-knowledge questions, right on the device (shared/offlineAi). Here: try it, choose "Answer on this device
// first", see what it knows, and (the admin) teach it new facts, which reach every device the next day.
import { useEffect, useState, type FormEvent } from "react";
import { Brain, Check, Globe, Loader2, Plus, Sparkles, Trash2, WifiOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { checkPackNow, isOffline, loadOfflineAi, offlineFirst, loadSavedPack, refreshFacts, refreshFoods, refreshPack, setOfflineFirst, taughtFacts } from "@/lib/offlineAi";

/** Opens Arise Intelligence and sends a message there (components/LifeAssistant.tsx OPEN_AI), answered on the device. */
const OPEN_AI = "arise-ai-open";
const askAri = (text: string) => window.dispatchEvent(new CustomEvent(OPEN_AI, { detail: { text, send: true, offline: true } }));

const EXAMPLES: { group: string; items: string[] }[] = [
  { group: "Do things", items: ["Remind me to call mom tomorrow at 3", "Add eggs, milk and bread to my grocery list", "Dentist Friday at 2:30", "I had 2 eggs and toast for breakfast", "Spent $12 on lunch", "To-dos: laundry, dishes, vacuum", "I'm feeling great", "Night mode"] },
  { group: "Your things", items: ["What's on my calendar tomorrow?", "What's overdue?", "How many calories do I have left?"] },
  { group: "Ask anything common", items: ["What's the capitol of Austrailia?", "Who won the World Series?", "Who invented the telephone?", "How do you spell neccessary?", "What does rizz mean?", "How many calories in a banana?", "2026 in Roman numerals", "How do I screenshot on iPhone?", "350 F to C", "20% tip on 45"] },
];

type Stats = { total: number; facts: number; places: number; foods: number; people: number; words: number; elements: number; health?: number; history?: number; workedOut?: number };
type Taught = { id: string; k: string; a: string; at: string };

export default function OfflineAiApp() {
  const { user, token } = useAuth();
  const [first, setFirst] = useState(offlineFirst);
  const [offline, setOffline] = useState(isOffline);
  const [stats, setStats] = useState<Stats | null>(null);
  const [taught, setTaught] = useState<Taught[]>(() => taughtFacts().facts);
  const [draft, setDraft] = useState("");
  const [checking, setChecking] = useState(false), [checked, setChecked] = useState("");
  const [ask, setAsk] = useState(""), [answer, setAnswer] = useState(""), [saving, setSaving] = useState(false), [note, setNote] = useState("");

  // The built-in knowledge plus the server's knowledge pack (kept on this device), counted together.
  const count = () => Promise.all([loadOfflineAi(), loadSavedPack()]).then(([m, saved]) => { m.installPack(saved.pack as any); setStats(m.knowledgeCount()); });
  async function checkNow() {
    setChecking(true); setChecked("");
    const r = await checkPackNow();
    if (r === "new") await count();
    setChecked(r === "new" ? "Got new knowledge. Ari knows more now." : r === "same" ? "You're up to date." : r === "offline" ? "You're offline. Try again when you're connected." : "Couldn't check right now. Try again in a bit.");
    setChecking(false);
  }

  useEffect(() => {
    // The built-in knowledge plus the server's knowledge pack (kept on this device), counted together.
    void count();
    void refreshPack().then((changed) => { if (changed) count(); });
    void refreshFacts().then(() => setTaught(taughtFacts().facts));
    void refreshFoods();
    const on = () => setOffline(isOffline());
    window.addEventListener("online", on); window.addEventListener("offline", on);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on); };
  }, []);

  const toggleFirst = () => { const next = !first; setFirst(next); setOfflineFirst(next); };
  const tryIt = (e?: FormEvent) => { e?.preventDefault(); const t = draft.trim(); if (!t) return; askAri(t); setDraft(""); };

  async function teach(e: FormEvent) {
    e.preventDefault();
    if (!ask.trim() || !answer.trim() || !token) return;
    setSaving(true); setNote("");
    try {
      const r = await fetch(`${API_BASE}/api/admin/offline-ai/facts`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ ask, answer }) });
      const b = await r.json().catch(() => null);
      if (!r.ok) throw new Error(b?.message || "Couldn't save it.");
      setAsk(""); setAnswer(""); setNote("Saved. Every device gets it the next time it's online.");
      await refreshFacts(true); setTaught(taughtFacts().facts);
    } catch (err: any) { setNote(err?.message || "Couldn't save it."); } finally { setSaving(false); }
  }
  async function forget(id: string) {
    if (!token) return;
    const r = await fetch(`${API_BASE}/api/admin/offline-ai/facts/${encodeURIComponent(id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) { await refreshFacts(true); setTaught(taughtFacts().facts); }
  }

  const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
  return <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 text-slate-900" data-testid="offline-ai-app">
    <header className="flex items-start gap-4">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6e5ae0] to-[#4f46e5] text-white shadow-[0_10px_28px_#5b53df40]"><Brain className="h-7 w-7" /></span>
      <div className="min-w-0">
        <h1 className="text-2xl font-black tracking-tight">Arise Offline AI</h1>
        <p className="mt-1 text-sm leading-6 text-slate-600">Ari, right on this device. It works with no internet: it adds and checks off your things, runs the app, and answers common questions. Nothing you say leaves your device.</p>
        <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${offline ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-700"}`} data-testid="offline-ai-status">
          {offline ? <><WifiOff className="h-3.5 w-3.5" /> You're offline: Ari answers on this device</> : <><Globe className="h-3.5 w-3.5" /> Online: Ari uses this whenever the internet drops</>}
        </p>
      </div>
    </header>

    <section className={card}>
      <form onSubmit={tryIt} className="flex gap-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Try it: remind me to water the plants Friday" className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-200 px-4 text-[15px] outline-none focus:border-[#6e5ae0] focus:ring-2 focus:ring-[#6e5ae0]/20" data-testid="offline-ai-try" aria-label="Try Arise Offline AI" />
        <button type="submit" className="inline-flex min-h-12 items-center gap-1.5 rounded-xl bg-[#5d53dc] px-5 text-sm font-extrabold text-white hover:bg-[#4940c9] disabled:opacity-50" disabled={!draft.trim()}><Sparkles className="h-4 w-4" /> Ask</button>
      </form>
      <div className="mt-4 space-y-3">
        {EXAMPLES.map((g) => <div key={g.group}>
          <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-400">{g.group}</p>
          <div className="flex flex-wrap gap-2">{g.items.map((x) => <button key={x} type="button" onClick={() => askAri(x)} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] font-semibold text-slate-700 hover:border-[#6e5ae0] hover:bg-white hover:text-[#4f46e5]">{x}</button>)}</div>
        </div>)}
      </div>
    </section>

    <section className={`${card} flex items-start justify-between gap-4`}>
      <div>
        <h2 className="font-extrabold">Answer on this device first</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">Ari tries the offline AI before the cloud, even with internet: instant and private. Anything it doesn't understand still goes to the cloud AI. Off: the offline AI answers only when the internet is down.</p>
      </div>
      <button type="button" role="switch" aria-checked={first} onClick={toggleFirst} data-testid="offline-ai-first" className={`relative mt-1 h-7 w-12 shrink-0 rounded-full transition ${first ? "bg-[#5d53dc]" : "bg-slate-300"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${first ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </section>

    <section className={card}>
      <h2 className="font-extrabold">What it can do and knows</h2>
      <ul className="mt-3 grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
        {["To-dos: add, check off, move, rename, delete", "Calendar: add, move, cancel", "Groceries, notes, goals, habits, memories", "Food (with calories), water, workouts, weight, sleep", "The app: plugins, themes, night mode, opening apps", "Your day: calendar, overdue, groceries, calories left", "Spending into your Budget", "How you feel, several to-dos at once, Potty Training", "Understands typos and shortcuts (tmrw, appt, pls)", "Talks like a person: \"okay\", \"really?\", \"what about Spain?\", jokes and small talk", "Translates words in 19 languages, from Spanish and Japanese to Swahili", "Thinks things through: \"which is bigger?\", \"how long ago?\", \"how old is…?\", city distances and time zones", "New knowledge and news arrive from Arise's server, no app update needed", "Health basics and medicines (never doses), history, 2026 news, songs and movies"].map((x) => <li key={x} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{x}</li>)}
      </ul>
      {stats && <p className="mt-4 text-center text-sm font-bold text-slate-700" data-testid="offline-ai-total"><span className="text-2xl font-black text-[#4f46e5]">{(stats.total + taught.length).toLocaleString()}</span> answers on this device{stats.workedOut ? <span className="block text-[12px] font-semibold text-slate-500">plus {stats.workedOut.toLocaleString()} more it can work out, like the distance between two cities</span> : null}</p>}
      <div className="mt-2 text-center">
        <button type="button" onClick={() => void checkNow()} disabled={checking} className="rounded-full border border-[#4f46e5]/30 bg-white px-4 py-1.5 text-[13px] font-bold text-[#4f46e5] disabled:opacity-60" data-testid="offline-ai-check-knowledge">{checking ? "Checking…" : "Check for new knowledge"}</button>
        {checked && <p className="mt-1 text-[12px] font-semibold text-slate-500" data-testid="offline-ai-check-result" aria-live="polite">{checked}</p>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-3" data-testid="offline-ai-knows">
        {stats ? [[stats.facts + taught.length, "facts & how-tos"], [stats.places, "places"], [stats.foods, "food nutrition"], [stats.words, "words & translations"], [stats.health, "health & medicines"], [stats.history, "history, news & music"], [stats.people, "people & presidents"], [stats.elements, "elements"]].map(([n, l]) => <div key={String(l)} className="rounded-xl bg-slate-50 px-2 py-3"><p className="text-xl font-black text-[#4f46e5]">{Number(n).toLocaleString()}</p><p className="text-[12px] font-semibold text-slate-500">{l}</p></div>)
          : <p className="col-span-full flex items-center justify-center gap-2 py-3 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading</p>}
      </div>
      <p className="mt-3 text-[13px] leading-5 text-slate-500">Plus a calculator (tips, percents, fractions, Roman numerals, primes), unit conversions, dates and holidays, world clocks, history, inventions, books, animals, science, how-tos, and what every Arise plugin does. Current facts (leaders, champions) were checked in December 2026; new facts arrive once a day when you're online.</p>
    </section>

    {user?.isAdmin && <section className={card} data-testid="offline-ai-teach">
      <h2 className="font-extrabold">Teach it a fact <span className="ml-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700">Admin</span></h2>
      <p className="mt-1 text-sm text-slate-600">Every device gets it the next time it's online. No app update needed.</p>
      <form onSubmit={teach} className="mt-3 space-y-2">
        <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="How people ask: pool hours, when does the pool open" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-[#6e5ae0]" aria-label="How people ask" />
        <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2} placeholder="The answer: The pool is open 9 to 6 every day from June to August." className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#6e5ae0]" aria-label="The answer" />
        <div className="flex items-center gap-3"><button type="submit" disabled={saving || !ask.trim() || !answer.trim()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#5d53dc] px-4 text-sm font-extrabold text-white disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Teach it</button>{note && <span className="text-sm text-slate-600">{note}</span>}</div>
      </form>
      {taught.length > 0 && <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100">
        {taught.map((f) => <li key={f.id} className="flex items-start gap-3 px-3 py-2.5 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold text-slate-800">{f.k.split("|").join(" · ")}</p><p className="text-slate-600">{f.a}</p></div><button type="button" onClick={() => void forget(f.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Take out ${f.k}`}><Trash2 className="h-4 w-4" /></button></li>)}
      </ul>}
    </section>}
  </div>;
}
