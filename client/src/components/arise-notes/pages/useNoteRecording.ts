// Recording a meeting from inside a note (the Notes tab, November 2026). Start it with the mic button,
// "Record a meeting" on the Notes tab, or by typing a command in the note:
//   @ariserecord  start (or carry on after a pause)    @arisepause  pause
//   @ariseresume  carry on                               @arisestop   stop and write it up
//   @arisemark    mark this moment as important
// It's the same recording as the Record screen (an AI note: transcript, then summary, written down as it
// goes), and when it stops the summary is added to the note you're in.
import { useEffect, useRef, useState } from "react";
import { noteHtml, type NoteForExport, type Segment } from "@shared/ariseNotes";
import { notesApi, type FullNote } from "../api";
import { NotesRecorder, canRecord } from "../recorder";
import { createSender, type Sender } from "../sender";
import { download } from "../exporters";
import type { AppCtx } from "../NotesApp";

export type NoteRecState = "idle" | "starting" | "recording" | "paused" | "finishing";
export type NoteCommand = "record" | "pause" | "resume" | "stop" | "mark";

/** "@ariserecord" (any case) as a whole word; the note's html is checked as you type. */
export const COMMAND_RE = /@arise(record|pause|resume|stop|mark)(?![a-z])/gi;

/** Takes the commands out of a note's html and says which ones were typed, in order. */
export function takeCommands(html: string): { html: string; commands: NoteCommand[] } {
  const commands: NoteCommand[] = [];
  const out = html.replace(COMMAND_RE, (_m, c: string) => { commands.push(c.toLowerCase() as NoteCommand); return ""; });
  return { html: out, commands };
}

/** What goes into the note when a recording ends: the summary (when there is one) AND the full transcript. Before Dec 2,
 *  2026 only the summary went in, so a recording without a summary left nothing but a title in the note. */
export function recordingHtml(n: NoteForExport): string {
  return noteHtml(n, true);
}

/** Merges a piece's lines into what has been heard so far, in order, without repeats. */
export function mergeHeard(heard: Segment[], add: Segment[]): Segment[] {
  const byIdx = new Map(heard.map((x) => [x.idx, x]));
  for (const x of add) byIdx.set(x.idx, x);
  return [...byIdx.values()].sort((a, b) => a.idx - b.idx);
}

export function useNoteRecording(ctx: AppCtx, onWritten: (html: string, title: string, quiet: boolean, noteId: string) => void, say: (m: string) => void) {
  const [state, setState] = useState<NoteRecState>("idle");
  const [secs, setSecs] = useState(0);
  const [level, setLevel] = useState(0);
  const [step, setStep] = useState("");
  const rec = useRef<NotesRecorder | null>(null);
  const note = useRef<FullNote | null>(null);
  const sender = useRef<Sender | null>(null);
  const marks = useRef<number[]>([]);
  /** Every line written down so far, kept here too, so the note gets the transcript even if the server can't be reached at the end. */
  const heard = useRef<Segment[]>([]);
  const started = useRef("");
  const stateRef = useRef(state); stateRef.current = state;
  const written = useRef(onWritten); written.current = onWritten;

  /** Stop, send what's left (a part that failed is tried again, then saved to the device), finish the recording, and put
   *  the summary and the whole transcript into the note. `quiet`: the note was left mid-recording, so this runs in the background. */
  const wrapUp = async (quiet: boolean) => {
    const r = rec.current, n = note.current, s = sender.current;
    if (!r || !n || !s) return;
    if (!quiet) { setState("finishing"); setStep("Saving the last part…"); }
    await r.stop();
    await s.drained();
    for (let i = 0; i < 2 && s.failed().length; i++) { if (!quiet) setStep("Sending the last part again…"); s.retryFailed(); await s.drained(); }
    const lost = s.failed();
    if (lost.length) {
      lost.forEach((p, i) => { try { download(`Arise Notes recording part ${i + 1}.${p.ext}`, p.blob, p.blob.type || "application/octet-stream"); } catch { /* not allowed here */ } });
      say(`${lost.length} part${lost.length === 1 ? "" : "s"} of the recording couldn't be sent, so ${lost.length === 1 ? "it was" : "they were"} saved to this device. Upload ${lost.length === 1 ? "it" : "them"} in Arise Notes to add ${lost.length === 1 ? "it" : "them"}.`);
    }
    let full: FullNote | null = null;
    try {
      if (!quiet) setStep("Putting the transcript together…");
      const done = (await notesApi.finish(n.id, { durationSecs: r.elapsed, highlights: marks.current })).note;
      if (done.segments.length && ctx.me.services.ai) { if (!quiet) setStep("Writing the summary…"); await notesApi.summary(n.id).catch((e) => { if (!quiet) say(e.message); }); }
      full = (await notesApi.get(n.id)).note;
    } catch (e: any) { say(e?.message ? `${e.message} The transcript is still added to your note.` : "The summary couldn't be written, but the transcript is added to your note."); }
    const segments = full?.segments.length ? full.segments : heard.current;
    if (segments.length || full?.summary) {
      written.current(recordingHtml({ title: full?.title || n.title, createdAt: full?.createdAt || started.current, durationSecs: full?.durationSecs || Math.round(r.elapsed), template: full?.template || n.template, summary: full?.summary ?? null, segments, speakers: full?.speakers ?? {} }), full?.title || n.title, quiet, n.id);
    } else if (!quiet) say("Nothing was heard in that recording, so nothing was added to the note.");
    ctx.refreshNotes();
    rec.current = null; note.current = null; sender.current = null; heard.current = [];
    if (!quiet) { setState("idle"); setStep(""); }
  };

  // Leaving the note while recording: stop and finish in the background, and still put it into the note.
  useEffect(() => () => { const r = rec.current; if (r && r.state !== "stopped") void wrapUp(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    if (stateRef.current === "paused") return resume();
    if (stateRef.current !== "idle") return;
    if (!canRecord()) { say("Recording doesn't work in this browser. Try Chrome or Safari."); return; }
    setState("starting"); setSecs(0); marks.current = []; heard.current = [];
    const now = new Date();
    const defaultTitle = `Meeting, ${now.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    try {
      const { me } = ctx;
      const template = me.templates.find((t) => t.id === me.settings.template && t.allowed)?.id ?? "general";
      const created = await notesApi.create({ source: "record", defaultTitle, template, speakers: me.features.speakers });
      note.current = created.note;
      started.current = created.note.createdAt || now.toISOString();
      sender.current = createSender(created.note.id, {
        concurrency: 1,
        onReply: (_p, r) => { if (r.segments?.length) heard.current = mergeHeard(heard.current, r.segments); if (!r.ok && (r.code === "minutes" || r.code === "cap")) say(r.message || "You're out of recording minutes."); if (r.usage) void ctx.refreshMe(); },
        onFatal: (m) => say(m),
        onProgress: () => {},
      });
      const r = new NotesRecorder({
        onPiece: (p) => sender.current?.add(p), onLevel: setLevel, onTick: setSecs,
        onAutoStop: (why) => { say(why === "limit" ? "That's the longest recording on your plan. It's saved." : "The microphone stopped. What was recorded is saved."); void stop(); },
      }, created.limits);
      await r.start();
      rec.current = r;
      setState("recording");
      if (me.settings.consent) say("Recording. Let everyone know they're being recorded.");
    } catch (e: any) {
      if (note.current) void notesApi.remove(note.current.id).catch(() => {});
      note.current = null; sender.current = null; rec.current = null;
      setState("idle");
      say(e?.message || "Couldn't start recording.");
    }
  };
  const pause = () => { if (rec.current?.state === "recording") { rec.current.pause(); setState("paused"); } };
  const resume = () => { if (rec.current?.state === "paused") { rec.current.resume(); setState("recording"); } };
  const mark = () => { const r = rec.current; if (!r || r.state === "stopped") return; const t = Math.round(r.elapsed); if (!marks.current.includes(t)) marks.current.push(t); say("Marked this moment as important."); };
  const stop = async () => {
    if (!rec.current || stateRef.current === "finishing") return;
    await wrapUp(false);
  };
  const run = (c: NoteCommand) => { if (c === "record") void start(); else if (c === "pause") pause(); else if (c === "resume") resume(); else if (c === "stop") void stop(); else mark(); };
  return { state, secs, level, step, start, pause, resume, stop, mark, run };
}
