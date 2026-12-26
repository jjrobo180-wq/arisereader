// Arise Docs + Arise Notes (the owner, Dec 2, 2026): recording a meeting or class into a document, uploading a
// recording, the recording's transcript and AI tools, voice memos and Ask AI, all in Docs. Nothing here is a second
// copy: it's Arise Notes' own engine (useNoteRecording, the Notes screens, the same server), shown in Docs' plain look.
//
//  - The mic records into the document you're in: the summary and the whole transcript are added when you stop,
//    with a link back to the recording (play it, the transcript with times, rename speakers, and the AI tools:
//    to-dos to the planner, an IEP draft, a parent email, translation, flashcards and a quiz).
//  - Typing @ariserecord, @arisepause, @ariseresume, @arisestop or @arisemark in the document does the same.
//  - Upload, Voice memo and Ask your recordings open Arise Notes' own screens over the document; a recording made
//    there is added to the document when you come back.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Mic, Pause, Play, Send, Sparkles, Square, Star } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { API_BASE } from "@/lib/queryClient";
import { notesApi, setNotesToken, type Me } from "@/components/arise-notes/api";
import { COMMAND_RE, useNoteRecording, type NoteCommand } from "@/components/arise-notes/pages/useNoteRecording";
import type { AppCtx, NotesDuo } from "@/components/arise-notes/NotesApp";
import { answerLines, askAi, askPrefs } from "@/lib/askAi";
import { noteHtml } from "@shared/ariseNotes";
import { Dialog, btnGhost, btnPrimary, field } from "./officeUi";
import "@/components/super-apps/notes-duo.css";

const NotesApp = lazy(() => import("@/components/arise-notes/NotesApp"));

/** The link put under a recording in a document: tapping it opens the recording (Docs reads the "#arise-note:" address). */
export const NOTE_LINK = "#arise-note:";
export const noteLinkHtml = (id: string) => `<p><a href="${NOTE_LINK}${id}">▶ Open the recording: play it, see the transcript, and the AI tools</a></p>`;
export const noteIdOfHref = (href: string | null | undefined) => (href?.startsWith(NOTE_LINK) ? href.slice(NOTE_LINK.length).replace(/[^\w-]/g, "") : null);

/** Takes typed @arise commands out of the document's text where they were typed, and says which ones, in order. */
export function takeTypedCommands(root: HTMLElement): NoteCommand[] {
  if (!/@arise/i.test(root.textContent || "")) return [];
  const out: NoteCommand[] = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  let last: Text | null = null;
  while ((n = w.nextNode())) {
    const t = n as Text;
    if (!COMMAND_RE.test(t.data)) { COMMAND_RE.lastIndex = 0; continue; }
    COMMAND_RE.lastIndex = 0;
    t.data = t.data.replace(COMMAND_RE, (_m, c: string) => { out.push(c.toLowerCase() as NoteCommand); return ""; });
    last = t;
  }
  if (last) { const r = document.createRange(); r.setStart(last, last.data.length); r.collapse(true); const s = window.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
  return out;
}

/** Arise Notes' account details (plan, minutes, templates), for recording from Docs. */
export function useNotesCtx(): { ctx: AppCtx | null; error: string; refresh: () => Promise<Me | null> } {
  const { token } = useAuth();
  const tokenRef = useRef(token); tokenRef.current = token;
  useMemo(() => setNotesToken(() => tokenRef.current), []);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => { try { const m = await notesApi.me(); setMe(m); setError(""); return m; } catch (e: any) { setError(e.message || "Arise Notes couldn't be reached."); return null; } }, []);
  useEffect(() => { if (token) void refresh(); }, [token, refresh]);
  const ctx = useMemo<AppCtx | null>(() => (me ? { me, refreshMe: refresh, refreshNotes: () => {}, go: () => {}, mode: "embedded", hub: me.user.workHub ? "work" : "life", setGuard: () => {} } : null), [me, refresh]);
  return { ctx, error, refresh };
}

/** Recording into the document. `put` adds what was written to the document (or, if the document was closed mid-way, saves it there). */
export function useDocRecording(put: (html: string, quiet: boolean) => void, say: (m: string) => void) {
  const notes = useNotesCtx();
  // The recording hook reads the context only when it starts; until Notes has answered, start() asks for it first.
  const fallback = useMemo(() => ({ me: null, refreshMe: notes.refresh, refreshNotes: () => {}, go: () => {}, mode: "embedded", hub: "life", setGuard: () => {} }) as unknown as AppCtx, [notes.refresh]);
  const rec = useNoteRecording(notes.ctx ?? fallback, (html, _title, quiet, noteId) => put(`${html}${noteLinkHtml(noteId)}`, quiet), say);
  const start = async () => {
    if (!notes.ctx) { const m = await notes.refresh(); if (!m) { say(notes.error || "Arise Notes couldn't be reached, so recording can't start. Try again."); return; } }
    await rec.start();
  };
  return { ...rec, start, run: (c: NoteCommand) => (c === "record" ? void start() : rec.run(c)) };
}

/** The bar shown while recording: time, level, mark, pause and stop. */
export function RecordingBar({ r }: { r: ReturnType<typeof useDocRecording> }) {
  if (r.state === "idle") return null;
  const busy = r.state === "starting" || r.state === "finishing";
  return <div className="mx-2 mb-1.5 flex items-center gap-2 rounded-2xl bg-slate-900 px-3 py-1.5 text-white shadow-lg sm:mx-3" role="status" aria-live="polite" data-testid="docs-rec-bar">
    {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /><span className="text-[13px] font-semibold">{r.state === "starting" ? "Starting…" : r.step || "Writing it up…"}</span></> : <>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.state === "recording" ? "animate-pulse bg-rose-500" : "bg-white/40"}`} aria-hidden />
      <span className="tabular-nums text-[14px] font-semibold">{Math.floor(r.secs / 60)}:{String(Math.floor(r.secs % 60)).padStart(2, "0")}</span>
      <span className="hidden text-[12px] text-white/70 sm:inline">{r.state === "paused" ? "Paused" : "Recording into this document"}</span>
      <span className="mx-1 h-1.5 min-w-[24px] flex-1 overflow-hidden rounded-full bg-white/15" aria-hidden><span className="block h-full rounded-full bg-violet-400 transition-[width]" style={{ width: `${Math.round(Math.min(1, r.level) * 100)}%` }} /></span>
      <button type="button" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Mark this moment as important" title="This part matters" onClick={r.mark}><Star size={17} /></button>
      {r.state === "recording"
        ? <button type="button" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Pause recording" onClick={r.pause}><Pause size={17} /></button>
        : <button type="button" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Resume recording" onClick={r.resume}><Play size={17} /></button>}
      <button type="button" className="flex h-9 items-center gap-1.5 rounded-full bg-rose-500 px-3 text-[13px] font-bold" aria-label="Stop and write it up" onClick={() => void r.stop()} data-testid="docs-rec-stop"><Square size={12} fill="currentColor" />Stop</button>
    </>}
  </div>;
}

/** The mic on Docs' toolbar. */
export const MicIcon = Mic;

/** Arise Notes' own screens over the document: a recording (its transcript and AI tools), Upload, Voice memo or Ask. */
export type NotesScreen = { page: "upload" | "memo" | "ask" } | { note: string };
export function NotesOverlay({ screen, onClose }: { screen: NotesScreen; onClose: () => void }) {
  useEffect(() => { const b = document.body, prev = b.style.overflow; b.style.overflow = "hidden"; return () => { b.style.overflow = prev; }; }, []);
  const start = "note" in screen ? `note:${screen.note}` : screen.page;
  const label = "note" in screen ? "Recording" : screen.page === "upload" ? "Upload a recording" : screen.page === "memo" ? "Voice memo" : "Ask your recordings";
  const duo = useMemo<NotesDuo>(() => ({ night: false, start, top: () => null }), [start]);
  return createPortal(<div className="fixed inset-0 z-[800] flex flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[var(--sat,env(safe-area-inset-top))]" role="dialog" aria-modal="true" aria-label={label} data-testid="docs-notes-overlay">
    <div className="flex items-center gap-2 border-b border-slate-200 px-2 py-1.5">
      <button type="button" onClick={onClose} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100" data-testid="docs-notes-back"><ArrowLeft size={18} />Back to your document</button>
      <span className="ml-auto truncate pr-2 text-sm font-semibold text-slate-500">{label}</span>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="super-arisenotes mx-auto max-w-4xl px-2 py-2 sm:px-4">
        <Suspense fallback={<p className="p-8 text-center text-sm text-slate-500">Opening…</p>}><NotesApp mode="embedded" duo={duo} startNote={"note" in screen ? screen.note : undefined} /></Suspense>
      </div>
    </div>
  </div>, document.body);
}

/** A recording's summary and transcript as document HTML, with the link back to it. */
export async function recordingHtmlFor(id: string, withTranscript = true): Promise<string> {
  const { note } = await notesApi.get(id);
  return `${noteHtml({ title: note.title, createdAt: note.createdAt, durationSecs: note.durationSecs, template: note.template, summary: note.summary, segments: note.segments, speakers: note.speakers }, withTranscript)}${noteLinkHtml(id)}`;
}

/** Recordings made while Notes was open over the document (an upload), ready to add to it. */
export async function newRecordingsSince(since: number): Promise<{ ready: string[]; waiting: number }> {
  const { notes } = await notesApi.list();
  const fresh = notes.filter((n) => n.mine && n.source !== "memo" && Date.parse(n.createdAt) >= since - 5000);
  return { ready: fresh.filter((n) => n.status === "ready").map((n) => n.id), waiting: fresh.filter((n) => n.status !== "ready").length };
}

/** Insert → Recording: pick one of your recordings; its summary (and transcript, if you like) goes into the document. */
export function RecordingPicker({ onClose, onPick }: { onClose: () => void; onPick: (html: string) => void }) {
  useNotesCtx();
  const [list, setList] = useState<{ id: string; title: string; createdAt: string; durationSecs: number }[] | null>(null);
  const [err, setErr] = useState("");
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState("");
  useEffect(() => { notesApi.list().then((r) => setList(r.notes.filter((n) => n.status === "ready" && n.source !== "memo"))).catch((e) => { setErr(e.message); setList([]); }); }, []);
  const pick = async (id: string) => { setBusy(id); try { onPick(await recordingHtmlFor(id, full)); } catch (e: any) { setErr(e.message); } finally { setBusy(""); } };
  return <Dialog title="Add a recording" onClose={onClose} testId="docs-recording-picker">
    <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />Add the whole transcript too, not just the summary</label>
    {err && <p className="mb-2 text-sm text-rose-600">{err}</p>}
    {!list ? <p className="py-6 text-center text-sm text-slate-500">Loading your recordings…</p>
      : !list.length ? <p className="py-6 text-center text-sm text-slate-500">No recordings yet. Use the 🎙 button to record one into this document.</p>
      : <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto">{list.map((n) => <li key={n.id}><button type="button" disabled={!!busy} onClick={() => void pick(n.id)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-700"><Mic size={16} /></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold">{busy === n.id ? "Adding…" : n.title || "Untitled recording"}</span>
          <span className="text-xs text-slate-500">{new Date(n.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · {Math.max(1, Math.round(n.durationSecs / 60))} min</span></span>
      </button></li>)}</ul>}
  </Dialog>;
}

/** Tools → Ask AI about this document: answers from what's written here (and anything else, like the web). */
export function AskDocDialog({ text, onClose, onInsert }: { text: () => string; onClose: () => void; onInsert: (html: string) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [a, setA] = useState<string[] | null>(null);
  const [err, setErr] = useState("");
  const ask = async () => {
    if (!q.trim() || busy) return;
    setBusy(true); setErr(""); setA(null);
    try { const out = await askAi([{ role: "user", content: q.trim() }], { ...askPrefs(), context: text().slice(0, 24000) }, "docNotes"); const lines = answerLines(out); setA(lines.length ? lines : [out]); }
    catch (e: any) { setErr(e?.message || "Couldn't get an answer. Try again."); } finally { setBusy(false); }
  };
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return <Dialog title="Ask AI about this document" onClose={onClose} wide testId="docs-ask"
    footer={a ? <><button type="button" className={btnGhost} onClick={() => { setA(null); setQ(""); }}>Ask something else</button><button type="button" className={btnPrimary} onClick={() => onInsert(`<blockquote><strong>${esc(q.trim())}</strong></blockquote>${a.map((l) => `<p>${esc(l)}</p>`).join("")}`)}>Add to the document</button></> : undefined}>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. What did we decide about the field trip?" className={`${field} h-10 flex-1 text-[15px]`} maxLength={500} enterKeyHint="send" aria-label="Your question" />
      <button type="submit" className={btnPrimary} disabled={!q.trim() || busy} aria-label="Ask">{busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Send size={15} />}</button>
    </form>
    <p className="mt-2 text-xs text-slate-500">It reads this document to answer, and can look up anything else too.</p>
    {err && <p className="mt-3 text-sm text-rose-600">{err}</p>}
    {a && <div className="mt-3 space-y-2 rounded-xl bg-violet-50 p-3 text-[15px] leading-relaxed text-slate-800 ring-1 ring-violet-200" data-testid="docs-ask-answer"><p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-violet-700"><Sparkles size={13} />Answer</p>{a.map((l, i) => <p key={i}>{l}</p>)}</div>}
  </Dialog>;
}

// ─── The AI buttons from Arise Notes that Docs' AI writing helper didn't have (server/arisePages.ts /api/docs-ai) ───
export type DocsAiAction = "tidy" | "title" | "todos";
export async function docsAi(token: string | null, action: DocsAiAction, text: string): Promise<{ text?: string; items?: { title: string; due: string }[] }> {
  const res = await fetch(`${API_BASE}/api/docs-ai`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ action, text: text.slice(0, 24000) }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || "The AI couldn't do that just now. Try again.");
  return data;
}
export async function sendToPlanner(token: string | null, tasks: { title: string; due: string }[], from: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/docs-ai/planner`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ tasks, from }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || "Couldn't add them to your planner. Try again.");
}
/** AI text (paragraphs, "- " bullets) as document HTML. */
export function aiTextToHtml(t: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const out: string[] = []; let list = false;
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.trim(), b = /^[-*•]\s+(.*)/.exec(line);
    if (b) { if (!list) { out.push("<ul>"); list = true; } out.push(`<li>${esc(b[1])}</li>`); continue; }
    if (list) { out.push("</ul>"); list = false; }
    if (line) out.push(/^#{1,3}\s/.test(line) ? `<h2>${esc(line.replace(/^#+\s*/, ""))}</h2>` : `<p>${esc(line)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("") || "<p><br></p>";
}
