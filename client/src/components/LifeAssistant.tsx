// Arise AI: the LifeHub assistant that knows the person and changes their things (shared/lifeAssistant.ts).
// The ✦ button opens a full-screen chat. Each message goes with a short picture of the person (only the areas
// they share, in Settings here); the changes the AI makes show under its reply, each with Undo.
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Brain, Check, Globe, Loader2, Send, Settings2, Smartphone, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useFitData } from "@/pages/fit/fitStore";
import { downloadComputerAi, localAiStatus, localAsk, localWhy, type LocalStatus } from "@/lib/localAi";
import { AREAS, LOCAL_SYSTEM, applyAll, emptyAssistant, isAppAction, localAnswerOk, localPrompt, picture, quickCommand, readAnswer, shares, wantsLocal, type Action, type AppAction, type AppInfo, type AcctData, type AssistantPrefs, type ATask, type AList, type Done, type World } from "@shared/lifeAssistant";
import type { Family } from "@shared/familyHub";
import type { Ref } from "@shared/lifeAssistant";

type Change = { label: string; done: Done; undone?: boolean; /** Nothing to undo (an app was opened). */ fixed?: boolean };
type Turn = { role: "user" | "assistant"; content: string; changes?: Change[]; searched?: string; /** Answered by the device itself. */ onPhone?: false | "iphone" | "computer" };
type Workspace = { tasks: ATask[]; lists: AList[]; family: Family };
/** The app around the chat: what's in the menu and the gallery, and how to change them. */
export type AssistantApp = {
  info: AppInfo;
  /** Adds or removes a Plugin Gallery plugin; says what happened, or why it couldn't (ok false). */
  setPlugin: (id: string, on: boolean) => { ok: boolean; label: string };
  setTheme: (id: string) => void;
  setNight: (on: boolean) => void;
  open: (id: string) => boolean;
};

const KEY = "arise-ai-chat";
const WORK_STARTERS = ["What's on my plate today?", "What meetings do I have this week?", "Remind me to email the team Friday at 9", "Which emails need a reply?", "Switch to night mode"];
const STARTERS = [
  "What's on my plate today?",
  "I had 2 eggs and toast for breakfast",
  "How many calories do I have left?",
  "How much money do I have left for fun?",
  "Remind me to call mom Friday at 5pm",
  "Which plugins would help me most?",
  "Switch to night mode",
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** What another hub adds (WorkHub): its own picture, and its own data changes ("work.meetings"). */
export type AssistantExtra = {
  picture: (prefs: AssistantPrefs) => { text: string; more: Record<string, string>; refs: Record<string, Ref> };
  apply: (a: Action, refs: Record<string, Ref>, prefs: AssistantPrefs) => { label: string; undo: () => void } | null;
};

export function LifeAssistant({ token, accent, lift = false, raiseRem = 0, name, data, setData, app, hub = "life", extra }: {
  token: string | null; accent: string; lift?: boolean; raiseRem?: number; name: string;
  data: Workspace; setData: (fn: (d: any) => any) => void; app?: AssistantApp;
  /** life: LifeHub. family: a FamilyHub shared with the family (what it remembers is shared too). work: WorkHub. */
  hub?: "life" | "family" | "work"; extra?: AssistantExtra;
}) {
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  // Only what was said is kept on this device (for this session); the changes' Undo lasts while the chat is open.
  const [turns, setTurns] = useState<Turn[]>(() => { try { return (JSON.parse(sessionStorage.getItem(`${KEY}-${hub}`) || "[]") as Turn[]).map((t) => ({ role: t.role, content: t.content })); } catch { return []; } });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = useFitData(hub === "work" ? null : token);
  const prefs: AssistantPrefs = data.family.assistant ?? emptyAssistant();
  const latest = useRef({ data, fit: fit.data, prefs, app });
  const acctCache = useRef<{ at: number; data: AcctData | null } | null>(null);
  latest.current = { data, fit: fit.data, prefs, app };

  useEffect(() => { try { sessionStorage.setItem(`${KEY}-${hub}`, JSON.stringify(turns.slice(-40).map((t) => ({ role: t.role, content: t.content })))); } catch { /* not kept */ } }, [turns]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [turns, busy, open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { if (settings) setSettings(false); else setOpen(false); } };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, settings]);

  /** Puts a changed world back into the app: to-dos and the family in LifeHub, the diary in Health & Fitness. */
  const commit = (before: World, after: World, nextPrefs: AssistantPrefs) => {
    if (after.tasks !== before.tasks || after.family !== before.family || nextPrefs !== latest.current.prefs) {
      setData((p: any) => ({ ...p, tasks: after.tasks, family: { ...after.family, assistant: nextPrefs } }));
    }
    if (after.fit && after.fit !== before.fit) { const nf = after.fit; fit.update(() => nf); }
  };
  // WorkHub: no personal fitness data in the picture.
  const worldNow = (): World => ({ tasks: latest.current.data.tasks, lists: latest.current.data.lists, family: latest.current.data.family, fit: hub === "work" ? null : latest.current.fit });

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    const next = [...turns, { role: "user" as const, content }];
    setTurns(next); setDraft(""); setError(""); setBusy(true);
    const now = new Date();
    const appNow = latest.current.app;
    // Instant: night/day mode, a theme, opening an app, adding a plugin by name. No AI, no wait.
    const quick = appNow && shares(latest.current.prefs, "app") ? quickCommand(content, appNow.info) : null;
    if (quick) {
      const changes = quick.map((a) => appChange(a)).filter((c): c is Change => !!c);
      if (changes.length) {
        setTurns((t) => [...t, { role: "assistant", content: "", changes }]);
        if (quick.some((a) => a.type === "open_app")) window.setTimeout(() => setOpen(false), 700);
        setBusy(false);
        return;
      }
    }
    // Accountability lives on the server (shared with the people they invited): fetched only when the question is
    // about it, or kept from the last 2 minutes, so other messages don't wait on it.
    let acct: AcctData | null = acctCache.current && Date.now() - acctCache.current.at < 120_000 ? acctCache.current.data : null;
    if (token && !acct && hub !== "work" && /\b(accountab|wife|husband|partner|buddy|spouse|check-?in|did (she|he|they)|my (son|daughter|kid|family))/i.test(content)) {
      try {
        const r = await fetch(`${API_BASE}/api/accountability?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4000) });
        if (r.ok) { const b = await r.json(); if (Array.isArray(b?.spaces) && b.spaces.length) acct = { me: b.me, tasks: b.tasks || [], checkins: b.checkins || [], spaces: b.spaces }; acctCache.current = { at: Date.now(), data: acct }; }
      } catch { /* not reachable: answered without it */ }
    }
    const pic = picture({ ...worldNow(), acct }, { name, now, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, latest.current.prefs, appNow && shares(latest.current.prefs, "app") ? appNow.info : undefined);
    if (extra) { const x = extra.picture(latest.current.prefs); pic.text = `${pic.text}\n\n${x.text}`.slice(0, 12000); Object.assign(pic.more, x.more); Object.assign(pic.refs, x.refs); }
    try {
      // First, the iPhone itself (Apple's on-device model): free, private, offline. Quick everyday things only;
      // anything it can't do well, or doesn't answer properly, goes to the cloud AI.
      let body: any = null;
      let onPhone: false | "iphone" | "computer" = false;
      const here = latest.current.prefs.local !== false && wantsLocal(content) ? await localAiStatus() : null;
      if (here?.available) {
        // A few seconds at most: if the device is slow, the cloud answers instead.
        const raw = await localAsk(LOCAL_SYSTEM, localPrompt(pic.text, next.slice(-4).map((t) => ({ role: t.role, content: t.content }))), 400, 8000);
        const a = raw ? readAnswer(raw) : null;
        if (a && localAnswerOk(a, content)) { body = { reply: a.reply, actions: a.actions }; onPhone = here.where ?? "iphone"; }
      }
      if (!body) {
        const res = await fetch(`${API_BASE}/api/assistant`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ hub, today: today(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, place: latest.current.data.family.weather?.place || "", about: pic.text, more: pic.more, messages: next.slice(-20).map((t) => ({ role: t.role, content: t.content })) }),
        });
        body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.message || "Arise AI couldn't answer right now.");
      }
      const actions: Action[] = Array.isArray(body?.actions) ? body.actions : [];
      let changes: Change[] = [];
      if (actions.length) {
        const before = worldNow();
        const r = applyAll(actions, before, latest.current.prefs, pic.refs, new Date(), uid);
        if (r.done.length) { commit(before, r.world, r.prefs); changes = r.done.map((d) => ({ label: d.label, done: d })); }
        // Another hub's own data (WorkHub's meetings, lessons…).
        if (extra) for (const a of actions) {
          if (!("key" in a && String((a as any).key).startsWith("work.")) && !("ref" in a && pic.refs[(a as any).ref]?.key?.startsWith("work."))) continue;
          const d = extra.apply(a, pic.refs, latest.current.prefs);
          if (d) changes.push({ label: d.label, done: { label: d.label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { d.undo(); return { world: w, prefs: p }; } } });
        }
        // Changes to the app itself: plugins, theme, day or night, opening an app.
        let opened = false;
        for (const a of actions.filter(isAppAction)) { const c = appChange(a); if (c) { changes.push(c); if (a.type === "open_app") opened = true; } }
        if (opened) window.setTimeout(() => setOpen(false), 900);
      }
      setTurns((t) => [...t, { role: "assistant", content: String(body?.reply || (changes.length ? "Done." : "")), changes, searched: body?.searched || undefined, onPhone }]);
    } catch (e: any) {
      setError(e?.message || "Arise AI couldn't answer right now.");
    } finally { setBusy(false); }
  }
  /** One change to the app, with its Undo. */
  const appChange = (a: AppAction): Change | null => {
    const ap = latest.current.app;
    if (!ap || !shares(latest.current.prefs, "app")) return null;
    const keep = (label: string, undo: () => void): Change => ({ label, done: { label, world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => { undo(); return { world: w, prefs: p }; } } });
    if (a.type === "add_plugin" || a.type === "remove_plugin") {
      const p = ap.info.gallery.find((g) => g.id === a.id); if (!p) return null;
      const on = a.type === "add_plugin";
      const said = ap.setPlugin(p.id, on);
      if (!said.ok) return { label: said.label, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, pr) => ({ world: w, prefs: pr }) } };
      return keep(said.label, () => { latest.current.app?.setPlugin(p.id, !on); });
    }
    if (a.type === "set_theme") {
      const t = ap.info.themes.find((x) => x.id === a.id); if (!t) return null;
      const was = ap.info.theme; ap.setTheme(t.id);
      return keep(`Theme changed to ${t.name}`, () => latest.current.app?.setTheme(was));
    }
    if (a.type === "set_night") {
      const was = ap.info.night; ap.setNight(a.on);
      return keep(a.on ? "Night mode on" : "Day mode on", () => latest.current.app?.setNight(was));
    }
    if (a.type === "open_app") {
      const it = ap.info.apps.find((x) => x.id === a.id); if (!it || !ap.open(it.id)) return null;
      return { label: `Opened ${it.label}`, fixed: true, done: { label: "", world: worldNow(), prefs: latest.current.prefs, undo: (w, p) => ({ world: w, prefs: p }) } };
    }
    return null;
  };
  const undo = (ti: number, ci: number) => {
    const c = turns[ti]?.changes?.[ci];
    if (!c || c.undone) return;
    const before = worldNow();
    const r = c.done.undo(before, latest.current.prefs);
    commit(before, r.world, r.prefs);
    setTurns((all) => all.map((t, i) => (i !== ti ? t : { ...t, changes: t.changes!.map((x, j) => (j === ci ? { ...x, undone: true } : x)) })));
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void send(draft); };
  const setPrefs = (fn: (p: AssistantPrefs) => AssistantPrefs) => setData((p: any) => ({ ...p, family: { ...p.family, assistant: fn(p.family.assistant ?? emptyAssistant()) } }));
  const first = (name || "").split(" ")[0];
  const [phoneAi, setPhoneAi] = useState<LocalStatus>({ available: false, reason: "none" });
  const [dl, setDl] = useState("");
  useEffect(() => { if (open) void localAiStatus().then(setPhoneAi); }, [open, settings]);
  const sharedCount = useMemo(() => AREAS.filter((a) => shares(prefs, a.id)).length, [prefs]);

  return <>
    {!open && <button type="button" onClick={() => setOpen(true)} aria-label="Open Arise AI" data-testid="hub-chat-open" data-duo-chrome=""
      className={`fixed right-4 z-40 h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition active:scale-90 max-sm:hidden sm:inline-flex ${accent}`} style={{ bottom: `calc(max(1.25rem, env(safe-area-inset-bottom)) + ${(lift ? 4.25 : 0) + raiseRem}rem)` }}>
      <Sparkles className="h-6 w-6" />
    </button>}
    {open && <div className="fixed inset-0 kb-sheet z-[650] flex items-end justify-end bg-slate-950/20 sm:bg-transparent sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label="Arise AI" data-testid="hub-chat"
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(720px,90vh)] sm:w-[440px] sm:rounded-3xl sm:border sm:border-slate-200">
        <header className="flex items-center gap-2 border-b border-slate-100 px-3 pb-3 pt-[max(0.75rem,var(--sat,env(safe-area-inset-top,0px)))]">
          {settings
            ? <button type="button" onClick={() => setSettings(false)} aria-label="Back to the chat" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></button>
            : <span className={`ml-1 inline-flex h-9 w-9 items-center justify-center rounded-xl text-white ${accent}`}><Sparkles className="h-5 w-5" /></span>}
          <div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-900">{settings ? "What Arise AI knows" : "Arise AI"}</p><p className="truncate text-xs text-slate-500">{settings ? "Choose what it can see and change" : "Knows your day · can update your app"}</p></div>
          {!settings && turns.length > 0 && <button type="button" onClick={() => { setTurns([]); setError(""); }} aria-label="Clear the chat" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button>}
          {!settings && <button type="button" onClick={() => setSettings(true)} aria-label="What Arise AI knows" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><Settings2 className="h-5 w-5" /></button>}
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>

        {settings ? <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
          <p className="text-sm text-slate-600">Arise AI sees a short summary of what's on, each time you send a message, so it can answer about your day and make changes for you. Nothing is kept by the AI. Turn off anything you'd rather keep out.</p>
          {hub === "family" && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">This FamilyHub is shared: what Arise AI remembers here, everyone in it can see. Keep personal things in LifeHub.</p>}
          <ul className="mt-3 divide-y divide-slate-100 rounded-2xl border border-slate-200">{AREAS.filter((a) => (hub === "work" ? ["tasks", "students", "app"].includes(a.id) : a.id !== "students")).map((a) => {
            const on = shares(prefs, a.id);
            return <li key={a.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">{a.label}</span><span className="block text-xs text-slate-500">{a.about}</span></span>
              <input type="checkbox" checked={on} onChange={() => setPrefs((p) => ({ ...p, share: { ...p.share, [a.id]: !on } }))} className="h-5 w-5 accent-violet-600" />
            </label></li>;
          })}</ul>
          <p className="mt-2 text-xs text-slate-500">It never sees apps you've locked with your passcode.</p>
          {phoneAi.reason !== "none" && <label className="mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-slate-200 px-3.5 py-2">
            <Smartphone className="h-5 w-5 shrink-0 text-slate-500" />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">Answer on this {phoneAi.where === "computer" ? "computer" : "iPhone"} when it can</span>
              <span className="block text-xs text-slate-500">{phoneAi.available ? `Quick things (to-dos, food, calendar) are answered by ${phoneAi.where === "computer" ? "Chrome's" : "Apple's"} built-in AI, right on this ${phoneAi.where === "computer" ? "computer" : "iPhone"}: private, free and works offline. Bigger questions use the cloud AI.` : localWhy(phoneAi)}</span>
              {phoneAi.reason === "downloadable" && <button type="button" disabled={!!dl} onClick={(e) => { e.preventDefault(); setDl("0%"); void downloadComputerAi((p) => setDl(`${p}%`)).then((ok) => { setDl(ok ? "" : "Couldn't download it."); void localAiStatus().then(setPhoneAi); }); }} className="mt-1.5 min-h-9 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-60">{dl ? `Downloading ${dl}` : "Download it"}</button>}</span>
            <input type="checkbox" checked={prefs.local !== false} disabled={!phoneAi.available} onChange={() => setPrefs((p) => ({ ...p, local: p.local === false }))} className="h-5 w-5 accent-violet-600" />
          </label>}
          <h3 className="mt-6 flex items-center gap-2 text-sm font-bold text-slate-900"><Brain className="h-4 w-4" /> What it remembers</h3>
          <p className="mt-1 text-xs text-slate-500">Tell it things like “I'm vegetarian” or “My son Leo is 7” and it remembers. Tap × to forget one.</p>
          {prefs.memory.length ? <ul className="mt-2 space-y-1.5">{prefs.memory.map((m) => <li key={m.id} className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-800">
            <span className="flex-1">{m.text}</span>
            <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: p.memory.filter((x) => x.id !== m.id) }))} aria-label={`Forget: ${m.text}`} className="-mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200"><X className="h-4 w-4" /></button>
          </li>)}</ul> : <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">Nothing yet.</p>}
          {prefs.memory.length > 0 && <button type="button" onClick={() => setPrefs((p) => ({ ...p, memory: [] }))} className="mt-2 min-h-10 rounded-xl px-2 text-sm font-semibold text-rose-600 hover:bg-rose-50">Forget everything</button>}
          <p className="mt-6 text-xs leading-5 text-slate-500">Answers come from our AI providers and can be wrong; check what matters. Food numbers are estimates. For health, money or legal decisions, ask a professional.</p>
        </div> : <>
          <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
            {!turns.length && <div>
              <p className="text-lg font-bold text-slate-900">Hi{first ? ` ${first}` : ""} 👋</p>
              <p className="mb-3 mt-1 text-sm text-slate-600">I know your whole app: to-dos, calendar, food, workouts, sleep, money and every plugin{sharedCount < AREAS.length ? " you share with me" : ""}. I can change anything, add plugins and switch your theme. Just talk to me.</p>
              <div className="grid grid-cols-1 gap-2">{(hub === "work" ? WORK_STARTERS : STARTERS).map((s) => <button key={s} type="button" onClick={() => void send(s)} className="min-h-11 rounded-2xl border border-slate-200 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">{s}</button>)}</div>
            </div>}
            {turns.map((t, i) => t.role === "user"
              ? <div key={i} className="flex justify-end"><p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-3.5 py-2 text-sm text-white ${accent}`}>{t.content}</p></div>
              : <div key={i} className="max-w-[92%] space-y-1.5">
                  {t.searched && <p className="inline-flex items-center gap-1 text-xs text-slate-500"><Globe className="h-3.5 w-3.5" /> Looked up: {t.searched}</p>}
                  {t.onPhone && <p className="inline-flex items-center gap-1 text-xs text-slate-500" data-testid="ai-on-phone"><Smartphone className="h-3.5 w-3.5" /> Answered on {t.onPhone === "computer" ? "this computer" : "your iPhone"} · private</p>}
                  {t.content && <div className="whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-slate-100 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800">{t.content}</div>}
                  {t.changes?.map((c, j) => <div key={j} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${c.undone ? "border-slate-200 bg-white text-slate-400 line-through" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`} data-testid="ai-change">
                    <Check className="h-4 w-4 shrink-0" /><span className="flex-1">{c.label}</span>
                    {!c.undone && !c.fixed && <button type="button" onClick={() => undo(i, j)} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"><Undo2 className="h-3.5 w-3.5" /> Undo</button>}
                  </div>)}
                </div>)}
            {busy && <p className="inline-flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Thinking…</p>}
            {error && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">{error}</p>}
          </div>
          <form onSubmit={submit} className="flex items-end gap-2 border-t border-slate-100 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
            <textarea ref={box} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(draft); } }}
              rows={1} maxLength={4000} placeholder="Ask or tell Arise AI anything…" aria-label="Message"
              className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-slate-400" />
            <button type="submit" disabled={!draft.trim() || busy} aria-label="Send" className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-40 ${accent}`}><Send className="h-5 w-5" /></button>
          </form>
        </>}
      </section>
    </div>}
  </>;
}
