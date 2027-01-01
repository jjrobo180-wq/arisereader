// Arise Notetaker (Dec 11, 2026): a premium plugin in LifeHub, FamilyHub and WorkHub (#/pro?app=notetaker, opened
// inside the hub by pages/ProApps.tsx ProAppInHub). Record a meeting or a conversation here, or a Messenger call from
// the call screen; get the transcript and a summary with decisions and action items; send the action items to Tasks
// and save the notes as an Arise Docs document. The recording, speech to text, summary and minutes are Arise Notes'
// (server/ariseNotes.ts); what's Notetaker's own is in shared/notetaker.ts. Colours: notetaker.css.
import "./notetaker.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Copy, Languages, Link2, Mail, MessageCircleQuestion, ArrowLeft, AudioLines, Check, CheckSquare, ChevronDown, FileText, Flag, Loader2, Mic, Pause, Phone, Play, RefreshCw, Search, Sparkles, Square, Trash2, Users } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { IosPage } from "@/components/ios/IosKit";
import { notesApi, setNotesToken, NotesError, type FullNote, type HubTargets, type ListNote, type Me } from "@/components/arise-notes/api";
import { NotesRecorder, canRecord } from "@/components/arise-notes/recorder";
import { createSender, type Sender } from "@/components/arise-notes/sender";
import { docsApi } from "@/lib/cloudDocs";
import { announceSaved } from "@/lib/paneSync";
import { blankDoc } from "@shared/office/docModel";
import { dayWords, fmtClock, type Segment } from "@shared/ariseNotes";
import { MEETING_KINDS, NOTETAKER_FOLDER, NOTETAKER_NAME, actionTasks, defaultTitle, isNotetakerNote, kindLabel, kindOf, notesDocHtml, tagsFor, type MeetingKind } from "@shared/notetaker";

type View = { name: "home" } | { name: "record"; kind: MeetingKind } | { name: "note"; id: string };
type Filter = "all" | MeetingKind;

/** The hub this is open in: WorkHub, or LifeHub (FamilyHub is LifeHub's family space). */
const hereHub = (): "life" | "work" => (/^#\/(workhub|teacher-hub)/.test(window.location.hash) || /[?&]hub=work\b/.test(window.location.hash) ? "work" : "life");
/** Where a hub's own links go: the hub this is open in. */
const hubBase = () => { const path = window.location.hash.split("?")[0]; return /^#\/(lifehub|workhub|familyhub|teacher-hub)/.test(path) ? path : hereHub() === "work" ? "#/workhub" : "#/lifehub"; };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const NT_ACCENT = { day: "#C2410C", night: "#FF9F0A", onNight: "#000000" };
const WAVE_BARS = 36;
const KIND_ICON: Record<MeetingKind, typeof Mic> = { call: Phone, meeting: Users, "in-person": AudioLines };

function useToast() {
  const [text, setText] = useState("");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((m: string) => { setText(m); if (t.current) clearTimeout(t.current); t.current = setTimeout(() => setText(""), 4200); }, []);
  const node = text ? <div role="status" className="nt-toast fixed inset-x-0 bottom-6 z-[80] mx-auto w-fit max-w-[92%] rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg" data-testid="notetaker-toast">{text}</div> : null;
  return { say, node };
}

export default function NotetakerApp() {
  const { token } = useAuth();
  useEffect(() => { setNotesToken(() => token ?? null); }, [token]);
  const [view, setView] = useState<View>({ name: "home" });
  const [me, setMe] = useState<Me | null>(null);
  const [notes, setNotes] = useState<ListNote[] | null>(null);
  const [error, setError] = useState("");
  const { say, node: toast } = useToast();
  const load = useCallback(async () => {
    try {
      const [m, l] = await Promise.all([notesApi.me(), notesApi.list()]);
      setMe(m); setNotes(l.notes.filter((n) => n.mine && isNotetakerNote(n))); setError("");
    } catch (e: any) { setError(e?.message || "Arise Notetaker couldn't load. Check your connection and try again."); }
  }, []);
  useEffect(() => { if (token) void load(); }, [token, load]);
  const open = (id: string) => { setView({ name: "note", id }); window.scrollTo({ top: 0 }); };
  const home = () => { setView({ name: "home" }); void load(); };

  return <div className="nt-root mx-auto max-w-3xl space-y-4 px-1 py-2 sm:px-2 sm:py-4" data-testid="notetaker">
    {error && !me ? <div className="nt-card p-6 text-center"><p className="font-bold">{error}</p><button type="button" className="nt-btn nt-second mt-4" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Try again</button></div>
      : !me || !notes ? <div role="status" className="grid place-items-center py-16 nt-faint"><Loader2 className="h-6 w-6 animate-spin" /><span className="sr-only">Opening {NOTETAKER_NAME}</span></div>
      : view.name === "record" ? <Recorder me={me} kind={view.kind} onCancel={home} onSaved={(id) => { void load(); open(id); }} say={say} />
      : view.name === "note" ? <NoteView id={view.id} me={me} onBack={home} say={say} />
      : <Home me={me} notes={notes} onRecord={(kind) => setView({ name: "record", kind })} onOpen={open} />}
    {toast}
  </div>;
}

// ─── Home: start a recording, and every recording so far ──────────────────────
function Home({ me, notes, onRecord, onOpen }: { me: Me; notes: ListNote[]; onRecord: (k: MeetingKind) => void; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const shown = useMemo(() => notes.filter((n) => (filter === "all" || kindOf(n.tags) === filter) && (!q.trim() || `${n.title} ${n.gist}`.toLowerCase().includes(q.trim().toLowerCase()))), [notes, filter, q]);
  const left = Math.max(0, Math.floor(me.usage.left ?? 0));
  return <>
    <section className="nt-hero p-5 sm:p-6" data-testid="notetaker-hero">
      <div className="flex items-start gap-3">
        <span className="nt-icon h-12 w-12"><AudioLines className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-black sm:text-2xl">{NOTETAKER_NAME}</h1>
          <p className="nt-sub mt-0.5 text-sm">Record a meeting or a conversation and get the transcript, a summary, decisions and action items. Action items go to Tasks, and notes go to Docs.</p>
        </div>
      </div>
      {!me.services.speech && <p className="nt-warn mt-4 px-4 py-3 text-sm font-semibold" data-testid="notetaker-no-speech">Writing recordings down isn't switched on for Arise yet, so recordings are saved without a transcript for now.</p>}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {MEETING_KINDS.filter((k) => k.id !== "call").map((k) => { const Icon = KIND_ICON[k.id]; return <button key={k.id} type="button" onClick={() => onRecord(k.id)} disabled={!canRecord()} className="nt-btn nt-primary !min-h-14 !justify-start !rounded-2xl !px-4 text-left" data-testid={`notetaker-record-${k.id}`}>
          <Icon className="h-5 w-5 shrink-0" /><span className="min-w-0"><span className="block">Record a {k.label.toLowerCase()}</span></span>
        </button>; })}
      </div>
      <p className="nt-sub mt-3 flex items-start gap-2 text-[13px]"><Phone className="mt-0.5 h-4 w-4 shrink-0" />To take notes on a Messenger call, tap Notes on the call screen. Everyone in the call sees that it's being recorded.</p>
      <p className="nt-faint mt-2 text-xs" data-testid="notetaker-minutes">{me.planName}: {left} AI minute{left === 1 ? "" : "s"} left this month{me.usage.resetOn ? `, more on ${dayWords(me.usage.resetOn)}` : ""}.</p>
      {!canRecord() && <p className="nt-warn mt-3 px-4 py-3 text-sm">Recording doesn't work in this browser. Try Safari or Chrome, or the Arise iPhone app.</p>}
    </section>

    {notes.length > 0 && me.services.ai && <AskNotes onOpen={onOpen} />}

    <section className="nt-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2 px-1 pb-3">
        {(["all", "meeting", "in-person", "call"] as Filter[]).map((f) => <button key={f} type="button" className="nt-chip" aria-pressed={filter === f} onClick={() => setFilter(f)} data-testid={`notetaker-filter-${f}`}>{f === "all" ? "All" : kindLabel(f)}</button>)}
        <label className="relative ml-auto w-full sm:w-56"><Search className="nt-faint pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" /><span className="sr-only">Search recordings</span><input className="nt-input !min-h-10 !pl-9 text-sm" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" data-testid="notetaker-search" /></label>
      </div>
      {shown.length === 0 ? <p className="nt-sub px-3 py-8 text-center text-sm" data-testid="notetaker-empty">{notes.length ? "Nothing matches." : "No recordings yet. Your meetings, conversations and calls will be here."}</p>
        : <ul className="space-y-1">{shown.map((n) => { const k = kindOf(n.tags); const Icon = KIND_ICON[k]; return <li key={n.id}>
          <button type="button" className="nt-row" onClick={() => onOpen(n.id)} data-testid="notetaker-item">
            <span className="nt-icon h-10 w-10"><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{n.title}</span>
              <span className="nt-sub block truncate text-[13px]">{n.gist || (n.status === "ready" ? "No summary yet" : "Writing it down…")}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="nt-faint block text-xs">{when(n.createdAt)}</span>
              {n.actions > 0 && <span className="nt-badge mt-1"><CheckSquare className="h-3 w-3" />{n.actions}</span>}
            </span>
          </button>
        </li>; })}</ul>}
    </section>
  </>;
}

// ─── Recording a meeting or a conversation on this device ────────────────────
function Recorder({ me, kind, onCancel, onSaved, say }: { me: Me; kind: MeetingKind; onCancel: () => void; onSaved: (id: string) => void; say: (m: string) => void }) {
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<"ready" | "starting" | "recording" | "paused" | "saving">("ready");
  const [secs, setSecs] = useState(0);
  const [level, setLevel] = useState(0);
  const [lines, setLines] = useState<Segment[]>([]);
  const [marks, setMarks] = useState<number[]>([]);
  const [problem, setProblem] = useState("");
  const rec = useRef<NotesRecorder | null>(null);
  const sender = useRef<Sender | null>(null);
  const noteId = useRef<string | null>(null);
  useEffect(() => () => { void rec.current?.stop(); }, []);

  const start = async () => {
    setPhase("starting"); setProblem("");
    try {
      const made = await notesApi.create({ source: "record", title: title.trim() || undefined, defaultTitle: defaultTitle(kind, new Date()), folder: NOTETAKER_FOLDER, template: "general", saveOnly: !me.services.speech });
      noteId.current = made.note.id;
      await notesApi.patch(made.note.id, { tags: tagsFor(kind) }).catch(() => {});
      sender.current = createSender(made.note.id, {
        onReply: (_p, r) => { if (r.segments?.length) setLines((l) => { const by = new Map(l.map((x) => [x.idx, x])); for (const x of r.segments!) by.set(x.idx, x); return [...by.values()].sort((a, b) => a.idx - b.idx); }); if (r.ok === false && r.message) setProblem(r.message); },
        onFatal: (m) => setProblem(m),
      });
      const r = new NotesRecorder({
        onPiece: (p) => sender.current?.add(p),
        onLevel: setLevel,
        onTick: (s) => setSecs(Math.floor(s)),
        onAutoStop: (why) => { say(why === "limit" ? "That's as long as one recording can be, so it stopped." : "The microphone stopped, so the recording did too."); void stop(); },
      }, { pieceSecs: made.limits.pieceSecs, maxSecs: made.limits.maxSecs });
      rec.current = r;
      await r.start();
      setPhase("recording");
    } catch (e: any) {
      setPhase("ready");
      setProblem(e instanceof NotesError && e.status === 402 ? `${e.message} Upgrade Arise Notes minutes in its settings, or wait until next month.` : e?.message || "Recording couldn't start.");
      if (noteId.current) { void notesApi.remove(noteId.current).catch(() => {}); noteId.current = null; }
    }
  };
  const stop = async () => {
    const r = rec.current, id = noteId.current;
    if (!r || !id || r.state === "stopped") return;
    setPhase("saving");
    const length = r.elapsed;
    await r.stop();
    await sender.current?.drained();
    try {
      await notesApi.finish(id, { durationSecs: length, highlights: marks });
      if (me.services.ai && me.services.speech) await notesApi.summary(id).catch((e: any) => say(e?.message || "The summary couldn't be made yet. Open the recording to try again."));
      if (sender.current?.failed().length) say("Some of it couldn't be sent. Open the recording and tap Write it down to try again.");
    } catch (e: any) { say(e?.message || "The recording is saved, but it couldn't be finished."); }
    onSaved(id);
  };
  const recording = phase === "recording" || phase === "paused";
  // The sound over the last few seconds, for the live waveform (a level every 90 ms).
  const [wave, setWave] = useState<number[]>(() => Array(WAVE_BARS).fill(0));
  useEffect(() => { if (phase !== "recording") return; setWave((w) => [...w.slice(1), level]); }, [level, phase]);
  const feed = useRef<HTMLDivElement | null>(null);
  useEffect(() => { feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" }); }, [lines.length]);
  const speakers = new Set(lines.map((l) => l.speaker).filter(Boolean)).size;
  const pauseOrGo = () => { if (phase === "recording") { rec.current?.pause(); setPhase("paused"); } else { rec.current?.resume(); setPhase("recording"); } };

  // Layout D (the owner's pick, Dec 31, 2026): while recording, the whole screen is the recording: the time, the live
  // sound, the transcript as people talk in a sheet, and mark, stop and pause at the bottom.
  if (recording || phase === "saving") return <div className="nt-live" data-testid="notetaker-recorder" role="region" aria-label="Recording">
    <IosPage accent={NT_ACCENT} style={{ margin: 0, padding: 0, minHeight: "100%", display: "flex", flexDirection: "column" }}>
      <div className="nt-live-top">
        <div className="nt-live-state" aria-live="polite">{phase === "saving" ? "Saving" : <><span className={phase === "recording" ? "nt-dot" : "nt-dot is-paused"} />{phase === "paused" ? "Paused" : "Recording"}</>} · {kindLabel(kind)}</div>
        <div className="nt-live-clock" aria-live="off" data-testid="notetaker-clock">{fmtClock(secs)}</div>
        <div className="nt-live-sub">{phase === "saving" ? "Writing it down and making the summary…" : `${NOTETAKER_NAME} is ${phase === "paused" ? "paused" : "listening"}${speakers > 1 ? ` · ${speakers} speakers` : ""}${marks.length ? ` · ${marks.length} marked` : ""}`}</div>
        <div className="nt-wave" aria-hidden>{phase === "saving" ? <Loader2 className="h-8 w-8 animate-spin" style={{ color: "var(--sec)" }} />
          : wave.map((v, i) => <span key={i} style={{ height: `${Math.max(6, Math.round(Math.min(1, v * (0.55 + 0.45 * Math.sin((i / WAVE_BARS) * Math.PI))) * 92))}px`, opacity: 0.35 + 0.65 * (i / WAVE_BARS) }} />)}</div>
        {problem && <p className="nt-live-problem" role="alert">{problem}</p>}
      </div>
      <section className="ios-sheet nt-live-sheet" aria-label="Transcript so far">
        <div className="ios-grabber" aria-hidden />
        <h2 style={{ fontSize: 20, fontWeight: 700, padding: "6px 20px 4px" }}>Live transcript</h2>
        <div ref={feed} className="nt-live-feed">
          {lines.length ? lines.map((l) => <div key={l.idx} style={{ padding: "6px 0" }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: "var(--a)" }}>{l.speaker ? `${l.speaker} · ` : ""}{fmtClock(l.start)}</div>
            <div style={{ fontSize: 17, lineHeight: 1.35 }}>{l.text}</div>
          </div>) : <p style={{ fontSize: 15, color: "var(--sec)", padding: "4px 0" }}>The words show up here a few moments after they're said, and the whole transcript is finished when you stop.</p>}
        </div>
        <div className="nt-live-bar">
          <button type="button" className="nt-live-side" onClick={() => { setMarks((m) => [...m, secs]); say("Marked. It goes first in the summary."); }} disabled={phase !== "recording"} aria-label="Mark this moment" data-testid="notetaker-mark"><Bookmark className="h-6 w-6" /></button>
          <button type="button" className="nt-live-stop" onClick={() => void stop()} disabled={phase === "saving"} aria-label="Stop and summarize" data-testid="notetaker-stop"><span /></button>
          <button type="button" className="nt-live-side" onClick={pauseOrGo} disabled={phase === "saving"} aria-label={phase === "recording" ? "Pause" : "Resume"} data-testid="notetaker-pause">{phase === "recording" ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="h-6 w-6" fill="currentColor" />}</button>
        </div>
      </section>
    </IosPage>
  </div>;

  return <section className="nt-card p-5 sm:p-6" data-testid="notetaker-recorder">
    <button type="button" onClick={onCancel} className="nt-sub inline-flex items-center gap-1 text-sm font-semibold hover:underline"><ArrowLeft className="h-4 w-4" />All recordings</button>
    <h2 className="mt-3 text-xl font-black">Record a {kindLabel(kind).toLowerCase()}</h2>
    <p className="nt-sub mt-1 text-sm">{MEETING_KINDS.find((k) => k.id === kind)!.blurb} Let everyone know you're recording.</p>
    <label className="mt-4 block"><span className="text-sm font-bold">Name (optional)</span><input className="nt-input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder={defaultTitle(kind, new Date())} data-testid="notetaker-title" /></label>
    <div className="mt-6 grid place-items-center gap-3">
      <button type="button" className="nt-mic" onClick={() => void start()} disabled={phase === "starting"} aria-label="Start recording" data-testid="notetaker-start">{phase === "starting" ? <Loader2 className="h-9 w-9 animate-spin" /> : <Mic className="h-10 w-10" />}</button>
      <p className="nt-sub text-sm font-semibold" aria-live="polite">{phase === "starting" ? "Starting…" : "Tap to start"}</p>
    </div>
    {problem && <p className="nt-warn mt-4 px-4 py-3 text-sm" role="alert">{problem}</p>}
  </section>;
}

// ─── One recording: summary, decisions, action items → Tasks, notes → Docs ────
function NoteView({ id, me, onBack, say }: { id: string; me: Me; onBack: () => void; say: (m: string) => void }) {
  const { token } = useAuth();
  const [note, setNote] = useState<FullNote | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<"" | "summary" | "resume" | "tasks" | "doc" | "delete" | "title">("");
  const [picked, setPicked] = useState<boolean[]>([]);
  const [targets, setTargets] = useState<HubTargets | null>(null);
  const [hub, setHub] = useState<"life" | "work">(hereHub);
  const [listId, setListId] = useState("");
  const [withTranscript, setWithTranscript] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [docId, setDocId] = useState("");
  const [title, setTitle] = useState("");
  const tasks = useMemo(() => actionTasks(note?.summary ?? null), [note?.summary]);
  const sentTitles = useMemo(() => new Set((note?.actions ?? []).filter((a) => a.sentTo).map((a) => a.text.trim().toLowerCase())), [note?.actions]);

  const take = (n: FullNote) => { setNote(n); setTitle(n.title); setPicked(actionTasks(n.summary).map((t) => !n.actions.some((a) => a.sentTo && a.text.trim().toLowerCase() === t.title.toLowerCase()))); };
  useEffect(() => { notesApi.get(id).then((r) => take(r.note)).catch((e) => setErr(e?.message || "This recording couldn't be opened.")); }, [id]);
  useEffect(() => { notesApi.targets().then((t) => { setTargets(t); setListId(t.life?.lists[0]?.id ?? ""); if (!t.work) setHub("life"); }).catch(() => {}); }, []);

  const run = async (what: typeof busy, f: () => Promise<void>) => { setBusy(what); try { await f(); } catch (e: any) { say(e?.message || "That didn't work. Try again."); } finally { setBusy(""); } };
  const makeSummary = () => run("summary", async () => { const r = await notesApi.summary(id, { force: !!note?.summary }); take(r.note); });
  const writeDown = () => run("resume", async () => { const r = await notesApi.resume(id); take(r.note); say(r.message || "Written down."); });
  const sendTasks = () => run("tasks", async () => {
    const chosen = tasks.filter((_, i) => picked[i]);
    if (!chosen.length) { say("Tick at least one action item."); return; }
    const ids = new Map((note?.actions ?? []).map((a) => [a.text.trim().toLowerCase(), a.id]));
    const r = await notesApi.send(id, { hub, listId: hub === "life" ? listId || undefined : undefined, tasks: chosen.map((t) => ({ id: ids.get(t.title.toLowerCase()), title: t.title, who: t.who, due: t.due, time: t.time, notes: `From ${NOTETAKER_NAME}: ${note?.title ?? ""}` })), events: [] });
    announceSaved(hub === "work" ? "workhub" : "todo", me.user.id);
    setNote((n) => (n ? { ...n, actions: r.actions } : n));
    setPicked((p) => p.map((on, i) => (chosen.includes(tasks[i]) ? false : on)));
    say(`Added ${r.tasks} to-do${r.tasks === 1 ? "" : "s"} to ${hub === "work" ? "WorkHub" : `LifeHub${r.list ? ` (${r.list})` : ""}`} Tasks.`);
  });
  const saveDoc = () => run("doc", async () => {
    if (!note) return;
    const d = await docsApi(token ?? null).create("doc", note.title, blankDoc(notesDocHtml(note, { transcript: withTranscript })));
    setDocId(d.id);
    say(`Saved "${note.title}" to Docs.`);
  });
  const openDoc = () => { try { sessionStorage.setItem("arise-office-open:doc", docId); } catch { /* Docs opens on its list */ } window.location.hash = `${hubBase()}?go=pro&app=essentials-doc`; };
  const rename = () => run("title", async () => { const t = title.trim(); if (!t || t === note?.title) return; const r = await notesApi.patch(id, { title: t }); take(r.note); });
  const remove = () => run("delete", async () => { if (!window.confirm("Delete this recording, its transcript and its notes? This can't be undone.")) return; await notesApi.remove(id); say("Deleted."); onBack(); });

  if (err) return <section className="nt-card p-6 text-center"><p className="font-bold">{err}</p><button type="button" className="nt-btn nt-second mt-4" onClick={onBack}><ArrowLeft className="h-4 w-4" />All recordings</button></section>;
  if (!note) return <div role="status" className="grid place-items-center py-16 nt-faint"><Loader2 className="h-6 w-6 animate-spin" /><span className="sr-only">Opening the recording</span></div>;
  const s = note.summary;
  const unwritten = note.pieces.some((p) => p.state !== "done");
  const k = kindOf(note.tags);
  return <div className="space-y-4" data-testid="notetaker-note">
    <button type="button" onClick={onBack} className="nt-sub inline-flex items-center gap-1 text-sm font-semibold hover:underline" data-testid="notetaker-back"><ArrowLeft className="h-4 w-4" />All recordings</button>
    <section className="nt-card p-5">
      <span className="nt-badge">{kindLabel(k)}</span>
      <input className="nt-input mt-2 !min-h-11 text-lg font-black" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} maxLength={140} aria-label="Name" />
      <p className="nt-faint mt-2 text-sm">{when(note.createdAt)} · {fmtClock(note.durationSecs)}</p>
      {unwritten && <div className="nt-warn mt-4 flex flex-wrap items-center gap-3 px-4 py-3 text-sm"><span className="min-w-0 flex-1">Part of this recording isn't written down yet.</span><button type="button" className="nt-btn nt-second !min-h-9" onClick={writeDown} disabled={!!busy || !me.services.speech}>{busy === "resume" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Write it down</button></div>}
    </section>

    <section className="nt-card p-5" data-testid="notetaker-summary">
      <div className="mb-3 flex items-center gap-2"><Sparkles className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Summary</h3>
        {note.segments.length > 0 && me.services.ai && <button type="button" className="nt-btn nt-second !min-h-9" onClick={makeSummary} disabled={!!busy} data-testid="notetaker-make-summary">{busy === "summary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{s ? "Make it again" : "Make the summary"}</button>}
      </div>
      {s ? <>
        <p className="whitespace-pre-line text-[15px] leading-relaxed">{s.summary}</p>
        {s.decisions.length > 0 && <><h4 className="mt-5 text-sm font-black uppercase tracking-wide nt-sub">Decisions</h4><ul className="mt-2 space-y-1.5">{s.decisions.map((d, i) => <li key={i} className="flex gap-2 text-[15px]"><Check className="nt-good mt-0.5 h-4 w-4 shrink-0" />{d.text}</li>)}</ul></>}
        {s.keyPoints.length > 0 && <><h4 className="mt-5 text-sm font-black uppercase tracking-wide nt-sub">Key points</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">{s.keyPoints.map((p, i) => <li key={i}>{p.text}</li>)}</ul></>}
        {s.questions.length > 0 && <><h4 className="mt-5 text-sm font-black uppercase tracking-wide nt-sub">Open questions</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-[15px]">{s.questions.map((p, i) => <li key={i}>{p.text}</li>)}</ul></>}
      </> : <p className="nt-sub text-sm">{note.segments.length === 0 ? (me.services.speech ? "There's no transcript yet." : "Writing recordings down isn't switched on for Arise yet, so there's no transcript or summary for this one.") : me.services.ai ? "No summary yet. Make it from the transcript." : "Summaries aren't switched on for Arise yet."}</p>}
    </section>

    <section className="nt-card p-5" data-testid="notetaker-actions">
      <div className="mb-3 flex items-center gap-2"><CheckSquare className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Action items</h3></div>
      {tasks.length === 0 ? <p className="nt-sub text-sm">{s ? "No action items in this one." : "Action items show here once the summary is made."}</p> : <>
        <ul className="space-y-1">{tasks.map((t, i) => { const sent = sentTitles.has(t.title.toLowerCase()); return <li key={i}><label className="nt-row cursor-pointer !items-start !px-2">
          <input type="checkbox" className="nt-check mt-0.5" checked={!!picked[i]} onChange={(e) => setPicked((p) => p.map((v, j) => (j === i ? e.target.checked : v)))} data-testid="notetaker-action" />
          <span className="min-w-0 flex-1 text-[15px]"><span className="block">{t.title}</span><span className="nt-faint block text-xs">{[t.who, t.due && `due ${t.due}`, sent && "already in Tasks"].filter(Boolean).join(" · ")}</span></span>
        </label></li>; })}</ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {targets?.work && <div className="flex gap-1" role="radiogroup" aria-label="Which hub's Tasks">
            {(["life", "work"] as const).map((h) => <button key={h} type="button" role="radio" aria-checked={hub === h} aria-pressed={hub === h} className="nt-chip" onClick={() => setHub(h)}>{h === "work" ? "WorkHub" : "LifeHub"}</button>)}
          </div>}
          {hub === "life" && targets?.life && targets.life.lists.length > 1 && <select className="nt-input !min-h-9 !w-auto text-sm" value={listId} onChange={(e) => setListId(e.target.value)} aria-label="List">{targets.life.lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          <button type="button" className="nt-btn nt-primary ml-auto" onClick={sendTasks} disabled={!!busy || !picked.some(Boolean)} data-testid="notetaker-send-tasks">{busy === "tasks" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}Add to Tasks</button>
        </div>
      </>}
    </section>

    <section className="nt-card p-5" data-testid="notetaker-docs">
      <div className="mb-2 flex items-center gap-2"><FileText className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Notes in Docs</h3></div>
      <p className="nt-sub text-sm">Save the summary, decisions and action items as a document in Arise Docs, to edit, share or print.</p>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" className="nt-check" checked={withTranscript} onChange={(e) => setWithTranscript(e.target.checked)} />Add the full transcript at the end</label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="nt-btn nt-primary" onClick={saveDoc} disabled={!!busy} data-testid="notetaker-save-doc">{busy === "doc" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}{docId ? "Save another copy" : "Save to Docs"}</button>
        {docId && <button type="button" className="nt-btn nt-second" onClick={openDoc} data-testid="notetaker-open-doc">Open in Docs</button>}
      </div>
    </section>

    <NoteExtras note={note} setNote={setNote} say={say} />

    <section className="nt-card p-5">
      <button type="button" className="flex w-full items-center gap-2 text-left" aria-expanded={showTranscript} onClick={() => setShowTranscript((v) => !v)} data-testid="notetaker-transcript-toggle">
        <AudioLines className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Transcript</h3><span className="nt-faint text-xs">{note.segments.length} line{note.segments.length === 1 ? "" : "s"}</span><ChevronDown className={`nt-faint h-4 w-4 transition ${showTranscript ? "rotate-180" : ""}`} />
      </button>
      {showTranscript && <div className="mt-3 space-y-2 text-[15px]" data-testid="notetaker-transcript">{note.segments.length ? note.segments.map((l) => <p key={l.idx}><span className="nt-faint mr-2 text-xs tabular-nums">{fmtClock(l.start)}</span>{l.speaker && <span className="mr-1 font-bold">{note.speakers[l.speaker]?.trim() || `Speaker ${l.speaker}`}:</span>}{l.text}</p>) : <p className="nt-sub text-sm">No transcript yet.</p>}</div>}
    </section>

    <div className="flex justify-end"><button type="button" className="nt-btn nt-danger" onClick={remove} disabled={!!busy} data-testid="notetaker-delete"><Trash2 className="h-4 w-4" />Delete recording</button></div>
  </div>;
}

// ─── Up to standard (Dec 31, 2026): share, email, copy, translate and play back a recording; ask across them all ───
const LANGS = [["es", "Spanish"], ["fr", "French"], ["pt", "Portuguese"], ["de", "German"], ["zh", "Chinese"], ["vi", "Vietnamese"], ["ar", "Arabic"], ["ko", "Korean"]] as const;
/** The notes as plain text: title, summary, decisions, action items. */
function notesText(n: FullNote): string {
  const s = n.summary as any;
  const list = (h: string, xs: unknown) => (Array.isArray(xs) && xs.length ? `\n${h}\n${xs.map((x: any) => `• ${typeof x === "string" ? x : x?.text ?? x?.title ?? ""}`).join("\n")}` : "");
  return [`${n.title}`, s?.summary || "", list("Key points", s?.points ?? s?.keyPoints), list("Decisions", s?.decisions), list("Action items", s?.actions ?? s?.actionItems), list("Open questions", s?.questions ?? s?.openQuestions)].filter(Boolean).join("\n").trim();
}

function NoteExtras({ note, setNote, say }: { note: FullNote; setNote: (f: (n: FullNote | null) => FullNote | null) => void; say: (m: string) => void }) {
  const [busy, setBusy] = useState("");
  const [lang, setLang] = useState("es");
  const [translated, setTranslated] = useState<{ language: string; summary: any } | null>(null);
  const [audio, setAudio] = useState<{ url: string; start: number }[] | null>(null);
  const run = async (what: string, f: () => Promise<void>) => { setBusy(what); try { await f(); } catch (e: any) { say(e?.message || "That didn't work. Try again."); } finally { setBusy(""); } };
  const shareUrl = note.shareToken ? `${window.location.origin}/notes/#/s/${note.shareToken}` : "";
  const copy = async (text: string, done: string) => { try { await navigator.clipboard.writeText(text); say(done); } catch { window.prompt("Copy:", text); } };
  return <section className="nt-card p-5" data-testid="notetaker-extras">
    <div className="mb-3 flex items-center gap-2"><Link2 className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Share and more</h3></div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="nt-btn nt-second" disabled={!!busy || !note.summary} onClick={() => void copy(notesText(note), "Notes copied. Paste them anywhere.")} data-testid="notetaker-copy"><Copy className="h-4 w-4" />Copy notes</button>
      <button type="button" className="nt-btn nt-second" disabled={!!busy || !note.summary} onClick={() => run("email", async () => { const r = await notesApi.email(note.id); say(`Sent to ${r.to}.`); })} data-testid="notetaker-email">{busy === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}Email them to me</button>
      <button type="button" className="nt-btn nt-second" disabled={!!busy} onClick={() => run("share", async () => { const r = await notesApi.share(note.id, !note.shareOn); setNote((n) => (n ? { ...n, shareOn: r.on, shareToken: r.token } : n)); if (r.on) await copy(`${window.location.origin}${r.path}`, "Link copied. Anyone with it can read the notes."); else say("The link is off."); })} data-testid="notetaker-share">{busy === "share" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}{note.shareOn ? "Turn the link off" : "Share a link"}</button>
      {note.audio && <button type="button" className="nt-btn nt-second" disabled={!!busy} onClick={() => run("audio", async () => { const r = await notesApi.audio(note.id); setAudio(r.pieces.map((p) => ({ url: p.url, start: p.start }))); })} data-testid="notetaker-play"><Play className="h-4 w-4" />Play the recording</button>}
    </div>
    {note.shareOn && shareUrl && <p className="nt-sub mt-2 break-all text-xs">Shared: {shareUrl}</p>}
    {audio && <div className="mt-3 space-y-2" data-testid="notetaker-audio">{audio.map((a) => <div key={a.url} className="flex items-center gap-2"><span className="nt-faint w-12 text-xs tabular-nums">{fmtClock(a.start)}</span><audio controls preload="none" src={a.url} className="w-full" /></div>)}</div>}
    {note.summary && <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2"><Languages className="nt-accent-text h-4 w-4" /><span className="text-sm font-bold">Translate the summary</span>
        <select className="nt-input !min-h-9 !w-auto" value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">{LANGS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}</select>
        <button type="button" className="nt-btn nt-second !min-h-9" disabled={!!busy} onClick={() => run("translate", async () => { setTranslated(await notesApi.translate(note.id, lang)); })} data-testid="notetaker-translate">{busy === "translate" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Translate</button></div>
      {translated && <div className="nt-sub mt-2 whitespace-pre-wrap text-sm" data-testid="notetaker-translated">{notesText({ ...note, summary: translated.summary })}</div>}
    </div>}
  </section>;
}

/** Ask a question across every recording ("what did we decide about the budget?"), with the notes it came from. */
function AskNotes({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<{ answer: string; found: boolean; cites: { noteId: string; title: string; date: string }[] } | null>(null);
  const [err, setErr] = useState("");
  const ask = async () => { const question = q.trim(); if (!question) return; setBusy(true); setErr(""); try { setReply(await notesApi.ask(question, new Date().toLocaleDateString("en-CA"))); } catch (e: any) { setErr(e?.message || "Couldn't ask just now."); } setBusy(false); };
  return <section className="nt-card p-4" data-testid="notetaker-ask">
    <div className="mb-2 flex items-center gap-2"><MessageCircleQuestion className="nt-accent-text h-5 w-5" /><h3 className="flex-1 font-black">Ask your recordings</h3></div>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
      <input className="nt-input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="What did we decide about the budget?" aria-label="Ask your recordings" data-testid="notetaker-ask-input" />
      <button type="submit" className="nt-btn nt-primary" disabled={busy || !q.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Ask</button>
    </form>
    {err && <p className="nt-warn mt-2 px-3 py-2 text-sm">{err}</p>}
    {reply && <div className="mt-3"><p className="whitespace-pre-wrap text-[15px]">{reply.answer}</p>
      {reply.cites.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{[...new Map(reply.cites.map((c) => [c.noteId, c])).values()].map((c) => <button key={c.noteId} type="button" className="nt-chip" onClick={() => onOpen(c.noteId)}>{c.title} · {c.date}</button>)}</div>}</div>}
  </section>;
}
