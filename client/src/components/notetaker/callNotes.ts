// Arise Notetaker in a Messenger call (components/TeamCall.tsx): everyone's voices, mixed into one recording on this
// device, recorded in pieces and written down by Arise Notes' server like any other recording. When the recording
// stops, the summary with decisions and action items is made, and the notes wait in Arise Notetaker.
//
// The mix is your own microphone plus the sound of each person in the call. Someone who joins later is added as they
// arrive. Nothing here sends sound anywhere new: the pieces go only to Arise's own server, as Arise Notes' do.
import { NotesRecorder } from "@/components/arise-notes/recorder";
import { createSender, type Sender } from "@/components/arise-notes/sender";
import { notesApi, setNotesToken } from "@/components/arise-notes/api";
import { NOTETAKER_FOLDER, defaultTitle, tagsFor } from "@shared/notetaker";

export type CallNotesState = { phase: "idle" | "starting" | "recording" | "saving" | "done" | "error"; secs: number; noteId: string | null; message: string };

export const canRecordCall = () => typeof window !== "undefined" && typeof (window as any).MediaRecorder !== "undefined" && !!((window as any).AudioContext || (window as any).webkitAudioContext);

export class CallNotes {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private rec: NotesRecorder | null = null;
  private sender: Sender | null = null;
  state: CallNotesState = { phase: "idle", secs: 0, noteId: null, message: "" };

  constructor(private token: string | null, private onChange: (s: CallNotesState) => void) {}

  private set(p: Partial<CallNotesState>) { this.state = { ...this.state, ...p }; this.onChange(this.state); }

  /** Adds one track's sound to the mix (each track once). */
  addTrack(track: MediaStreamTrack | null | undefined) {
    if (!track || track.kind !== "audio" || !this.ctx || !this.dest || this.sources.has(track.id)) return;
    try {
      const src = this.ctx.createMediaStreamSource(new MediaStream([track]));
      src.connect(this.dest);
      this.sources.set(track.id, src);
      track.addEventListener("ended", () => { try { src.disconnect(); } catch { /* gone */ } this.sources.delete(track.id); });
    } catch { /* this browser can't mix that track: the rest still records */ }
  }
  addStream(s: MediaStream | null | undefined) { for (const t of s?.getAudioTracks() ?? []) this.addTrack(t); }

  async start(o: { title: string; mic: MediaStreamTrack | null; streams: (MediaStream | null)[] }) {
    if (this.state.phase === "starting" || this.state.phase === "recording") return;
    setNotesToken(() => this.token);
    this.set({ phase: "starting", message: "", secs: 0, noteId: null });
    try {
      const AC: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
      await this.ctx!.resume().catch(() => {});
      this.dest = this.ctx!.createMediaStreamDestination();
      this.addTrack(o.mic);
      for (const s of o.streams) this.addStream(s);
      const made = await notesApi.create({ source: "record", defaultTitle: defaultTitle("call", new Date(), o.title), folder: NOTETAKER_FOLDER, template: "general" });
      const id = made.note.id;
      this.state.noteId = id;
      await notesApi.patch(id, { tags: tagsFor("call") }).catch(() => {});
      this.sender = createSender(id, {
        onReply: (_p, r) => { if (r && r.ok === false && r.message) this.set({ message: r.message }); },
        onFatal: (m) => this.set({ message: m }),
      });
      this.rec = new NotesRecorder({
        onPiece: (p) => this.sender?.add(p),
        onTick: (secs) => this.set({ secs: Math.floor(secs) }),
        onAutoStop: (why) => { this.set({ message: why === "limit" ? "That's the longest one recording can be, so it stopped." : "The call's sound stopped, so the recording did too." }); void this.stop(); },
      }, { pieceSecs: made.limits.pieceSecs, maxSecs: made.limits.maxSecs, stream: this.dest!.stream });
      await this.rec.start();
      this.set({ phase: "recording", noteId: id });
    } catch (e: any) {
      const made = this.state.noteId;
      this.cleanup();
      if (made) void notesApi.remove(made).catch(() => {});
      this.set({ phase: "error", noteId: null, message: e?.message || "Notetaker couldn't start recording this call." });
    }
  }

  /** Stops, waits for every piece to be written down, then makes the summary. Safe to call twice. */
  async stop(): Promise<void> {
    if (this.state.phase !== "recording" || !this.rec || !this.state.noteId) return;
    const id = this.state.noteId;
    this.set({ phase: "saving" });
    const secs = this.rec.elapsed;
    await this.rec.stop();
    await this.sender?.drained();
    const lost = this.sender?.failed().length ?? 0;
    try {
      await notesApi.finish(id, { durationSecs: secs, highlights: [] });
      await notesApi.summary(id).catch(() => null);
      this.set({ phase: "done", message: lost ? "Some of the call couldn't be sent. Open it in Notetaker to try again." : "Your call notes are ready in Arise Notetaker." });
    } catch (e: any) {
      this.set({ phase: "error", message: e?.message || "The notes couldn't be finished. They're saved in Arise Notetaker." });
    }
    this.cleanup();
  }

  private cleanup() {
    this.sources.forEach((s) => { try { s.disconnect(); } catch { /* gone */ } });
    this.sources.clear();
    try { void this.ctx?.close(); } catch { /* closed */ }
    this.ctx = null; this.dest = null; this.rec = null;
  }
}
