// Video and voice calls in Arise Chat, with the browser's own WebRTC. Everyone in a call sends to everyone else
// (a "mesh", up to 8 people). Our server (server/teamCall.ts) only passes along who's calling and how to connect; the
// sound and video go straight between people, or through our own TURN server when a school or phone network is in
// the way. No outside meeting or calling service is used or linked (tests/team-chat.test.ts checks).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Mic, MicOff, MonitorUp, MonitorX, NotebookPen, Phone, PhoneOff, Users, Video, VideoOff, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { callSignalsReady, onCallEvent, type CallEvent } from "@/lib/callSignals";
import { initials, personColor } from "@shared/teamChat";
import type { CallNotes, CallNotesState } from "@/components/notetaker/callNotes";
import { recordingLine } from "@shared/notetaker";

/** The Take notes button shows where this device can mix and record the call's sound (Arise Notetaker loads when pressed). */
const canRecordCall = () => typeof window !== "undefined" && typeof (window as any).MediaRecorder !== "undefined" && !!((window as any).AudioContext || (window as any).webkitAudioContext);

/** `rec`: recording this call for notes with Arise Notetaker (everyone in the call sees it). */
type Flags = { mic: boolean; cam: boolean; screen: boolean; rec: boolean };
type PeerView = Flags & { id: number; name: string; stream: MediaStream | null; status: "connecting" | "connected" | "failed" };
type Conn = { pc: RTCPeerConnection; ice: RTCIceCandidateInit[]; stream: MediaStream; starter: boolean; restarted: boolean };
type Cfg = { iceServers: RTCIceServer[]; relay: boolean };

const canShareScreen = () => typeof navigator !== "undefined" && !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices && !/iPhone|iPad|Android/i.test(navigator.userAgent);
const CAMERA: MediaTrackConstraints = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 }, facingMode: "user" };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** One person's picture: their video, or their initials when the camera is off (their sound plays either way). */
function Tile({ name, id, stream, showVideo, me, mic, status, big, screen }: { name: string; id: number; stream: MediaStream | null; showVideo: boolean; me?: boolean; mic: boolean; status?: PeerView["status"]; big?: boolean; screen?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const v = ref.current; if (!v) return;
    if (v.srcObject !== stream) v.srcObject = stream;
    if (stream) void v.play().catch(() => {});
  }, [stream]);
  return <div className={`relative overflow-hidden rounded-2xl bg-[#1d1e2e] ${big ? "h-full w-full" : "aspect-video w-full"}`} data-testid={me ? "call-tile-me" : "call-tile"}>
    {/* Always there, so their sound keeps playing with the camera off. Your own is muted (no echo). */}
    <video ref={ref} autoPlay playsInline muted={!!me} className={`h-full w-full ${screen ? "object-contain" : "object-cover"} ${me && !screen ? "-scale-x-100" : ""} ${showVideo ? "" : "opacity-0"}`} />
    {!showVideo && <div className="absolute inset-0 grid place-items-center">
      <span className="grid h-20 w-20 place-items-center rounded-full text-2xl font-black text-white sm:h-24 sm:w-24" style={{ background: personColor(id) }}>{initials(name)}</span>
    </div>}
    <div className="absolute bottom-2 left-2 flex max-w-[85%] items-center gap-1.5 rounded-lg bg-black/55 px-2 py-1 text-[13px] font-semibold text-white">
      {!mic && <MicOff className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-label="Muted" />}
      <span className="truncate">{me ? "You" : name}</span>
    </div>
    {status && status !== "connected" && <div className="absolute right-2 top-2 rounded-lg bg-black/55 px-2 py-1 text-xs font-semibold text-white">{status === "failed" ? "Couldn't connect" : "Connecting…"}</div>}
  </div>;
}

export default function TeamCall({ token, conv, title, me, video, isDm, onClose, onMinimize }: {
  token: string | null; conv: string; title: string; me: { id: number; name: string }; video: boolean; isDm: boolean; onClose: (why?: string) => void;
  /** Step away with the call still going (components/CallHost.tsx shows a bar to come back). */ onMinimize?: () => void;
}) {
  const enc = encodeURIComponent(conv);
  const api = useCallback(async <T,>(path: string, method = "GET", body?: unknown, keepalive = false): Promise<T> => {
    const r = await fetch(`${API_BASE}/api/team-chat/c/${enc}/call${path}`, { method, cache: "no-store", keepalive, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.message || "The call couldn't do that.");
    return j as T;
  }, [enc, token]);

  const [phase, setPhase] = useState<"starting" | "in" | "error">("starting");
  const [note, setNote] = useState("");
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [flags, setFlags] = useState<Flags>({ mic: true, cam: video, screen: false, rec: false });
  const [selfStream, setSelfStream] = useState<MediaStream | null>(null);
  const [showPeople, setShowPeople] = useState(false);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [now, setNow] = useState(Date.now());
  const [relay, setRelay] = useState(true);

  const conns = useRef(new Map<number, Conn>());
  const cfg = useRef<Cfg>({ iceServers: [], relay: false });
  const callId = useRef<string | null>(null);
  const early = useRef<CallEvent[]>([]);
  const local = useRef(new MediaStream());
  const tracks = useRef<{ mic: MediaStreamTrack | null; cam: MediaStreamTrack | null; screen: MediaStreamTrack | null }>({ mic: null, cam: null, screen: null });
  const flagsRef = useRef(flags);
  flagsRef.current = flags;
  const left = useRef(false);

  const patchPeer = (id: number, p: Partial<PeerView>) => setPeers((list) => list.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const addPeer = (p: { id: number; name: string } & Partial<Flags>) => setPeers((list) => (list.some((x) => x.id === p.id) ? list : [...list, { id: p.id, name: p.name, mic: p.mic ?? true, cam: p.cam ?? false, screen: p.screen ?? false, rec: p.rec ?? false, stream: null, status: "connecting" }]));
  const signal = (to: number, kind: "offer" | "answer" | "ice", data: unknown) => {
    if (!callId.current) return;
    void api("/signal", "POST", { callId: callId.current, to, kind, data }).catch(() => {});
  };
  const sendState = (f: Flags) => { if (callId.current) void api("/state", "POST", { callId: callId.current, ...f }).catch(() => {}); };
  /** What goes out as video: the shared screen, else the camera, else nothing. */
  const outVideo = () => tracks.current.screen ?? tracks.current.cam;
  const videoSenders = () => [...conns.current.values()].map((c) => c.pc.getTransceivers().find((t) => (t.receiver.track?.kind ?? "") === "video")?.sender).filter(Boolean) as RTCRtpSender[];
  const refreshSelf = () => { const s = new MediaStream(); const v = outVideo(); if (v) s.addTrack(v); setSelfStream(v ? s : null); };

  const closeConn = (id: number) => { const c = conns.current.get(id); if (c) { c.pc.onicecandidate = null; c.pc.ontrack = null; c.pc.onconnectionstatechange = null; c.pc.close(); } conns.current.delete(id); };
  /** A connection to one person. The newer person in a call starts it ("starter"), so two never cross. */
  const makeConn = (id: number, starter: boolean): Conn => {
    closeConn(id);
    const pc = new RTCPeerConnection({ iceServers: cfg.current.iceServers, bundlePolicy: "max-bundle" });
    const stream = new MediaStream();
    const conn: Conn = { pc, ice: [], stream, starter, restarted: false };
    conns.current.set(id, conn);
    pc.ontrack = (ev) => {
      if (!stream.getTracks().includes(ev.track)) stream.addTrack(ev.track);
      patchPeer(id, { stream: new MediaStream(stream.getTracks()) });
    };
    pc.onicecandidate = (ev) => { if (ev.candidate) signal(id, "ice", ev.candidate.toJSON()); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "connected") patchPeer(id, { status: "connected" });
      else if (s === "failed") {
        // One fresh try at finding a way through, then say so.
        if (conn.starter && !conn.restarted) { conn.restarted = true; void offer(id, true); }
        else patchPeer(id, { status: "failed" });
      }
    };
    return conn;
  };
  const offer = async (id: number, restart = false) => {
    const c = conns.current.get(id); if (!c) return;
    const o = await c.pc.createOffer(restart ? { iceRestart: true } : undefined);
    await c.pc.setLocalDescription(o);
    signal(id, "offer", c.pc.localDescription?.toJSON());
  };
  /** Calling someone already in the call: one sound and one video lane each way, so the camera and the shared
   *  screen can be switched later without starting over. */
  const callPeer = async (id: number) => {
    const c = makeConn(id, true);
    c.pc.addTransceiver(tracks.current.mic ?? "audio", { direction: "sendrecv", streams: [local.current] });
    c.pc.addTransceiver(outVideo() ?? "video", { direction: "sendrecv", streams: [local.current] });
    await offer(id);
  };
  const flushIce = async (c: Conn) => { const list = c.ice; c.ice = []; for (const cand of list) await c.pc.addIceCandidate(cand).catch(() => {}); };

  const handle = async (e: CallEvent) => {
    if (e.conv !== conv) return;
    if (!callId.current) { early.current.push(e); return; }
    if (e.callId !== callId.current || e.from === me.id) return;
    const from = e.from ?? 0;
    if (e.kind === "join") addPeer({ id: from, name: e.name || "Someone", ...(e.data || {}) });
    else if (e.kind === "leave") { closeConn(from); setPeers((l) => l.filter((p) => p.id !== from)); }
    else if (e.kind === "state") patchPeer(from, e.data || {});
    else if (e.kind === "declined") { if (isDm) setNote(`${e.name || "They"} didn't answer.`); }
    else if (e.kind === "offer") {
      addPeer({ id: from, name: e.name || "Someone" });
      const c = conns.current.get(from) ?? makeConn(from, false);
      await c.pc.setRemoteDescription(e.data);
      for (const t of c.pc.getTransceivers()) {
        const kind = t.receiver.track?.kind;
        if (kind === "audio") await t.sender.replaceTrack(tracks.current.mic);
        else if (kind === "video") await t.sender.replaceTrack(outVideo());
        t.direction = "sendrecv";
        try { (t.sender as any).setStreams?.(local.current); } catch { /* older browsers */ }
      }
      const a = await c.pc.createAnswer();
      await c.pc.setLocalDescription(a);
      signal(from, "answer", c.pc.localDescription?.toJSON());
      await flushIce(c);
    } else if (e.kind === "answer") {
      const c = conns.current.get(from);
      if (c && c.pc.signalingState === "have-local-offer") { await c.pc.setRemoteDescription(e.data); await flushIce(c); }
    } else if (e.kind === "ice") {
      const c = conns.current.get(from);
      if (!c) return;
      if (c.pc.remoteDescription) await c.pc.addIceCandidate(e.data).catch(() => {}); else c.ice.push(e.data);
    }
  };
  const handleRef = useRef(handle);
  handleRef.current = handle;

  // Arise Notetaker: everyone's voices mixed into one recording on this device, then a summary with action items.
  const [notesState, setNotesState] = useState<CallNotesState>({ phase: "idle", secs: 0, noteId: null, message: "" });
  const notes = useRef<CallNotes | null>(null);
  const notesOn = notesState.phase === "starting" || notesState.phase === "recording";
  const toggleNotes = async () => {
    if (!notes.current) { const { CallNotes } = await import("@/components/notetaker/callNotes"); notes.current = new CallNotes(token, (st) => { setNotesState(st); if ((st.phase === "done" || st.phase === "error") && st.message && !left.current) setNote(st.message); }); }
    if (notesOn) {
      setAndSend({ ...flagsRef.current, rec: false });
      await notes.current.stop();
      return;
    }
    setAndSend({ ...flagsRef.current, rec: true });
    await notes.current.start({ title, mic: tracks.current.mic, streams: peers.map((p) => p.stream) });
    if (notes.current.state.phase !== "recording") setAndSend({ ...flagsRef.current, rec: false });
  };
  // People who join while it records, and new sound from people already there, join the mix.
  useEffect(() => { if (notesState.phase === "recording") for (const p of peers) notes.current?.addStream(p.stream); }, [peers, notesState.phase]);

  const leave = useCallback((why?: string) => {
    if (left.current) return;
    left.current = true;
    // Leaving ends the recording: what was recorded is still written down and summarized.
    void notes.current?.stop();
    if (callId.current) void api("/leave", "POST", { callId: callId.current }, true).catch(() => {});
    for (const id of [...conns.current.keys()]) closeConn(id);
    for (const t of Object.values(tracks.current)) t?.stop();
    onClose(why);
  }, [api, onClose]);

  // Start: camera and mic, listen, join, then call everyone already there.
  useEffect(() => {
    let stopListening = () => {};
    let beat = 0;
    (async () => {
      try {
        let got: MediaStream | null = null;
        try { got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? CAMERA : false }); }
        catch { try { got = await navigator.mediaDevices.getUserMedia({ audio: true }); setNote(video ? "Your camera isn't available, so this is a voice call for you." : ""); } catch { setNote("Arise can't use your microphone. Allow it in your browser or iPhone settings to talk; you can still listen."); } }
        if (left.current) { got?.getTracks().forEach((t) => t.stop()); return; }
        tracks.current.mic = got?.getAudioTracks()[0] ?? null;
        tracks.current.cam = got?.getVideoTracks()[0] ?? null;
        for (const t of got?.getTracks() ?? []) local.current.addTrack(t);
        const f = { mic: !!tracks.current.mic, cam: !!tracks.current.cam, screen: false, rec: false };
        setFlags(f);
        refreshSelf();
        stopListening = onCallEvent(token, (e) => void handleRef.current(e).catch(() => {}));
        await callSignalsReady();
        const j = await api<{ call: { id: string; startedAt: string }; peers: (Flags & { id: number; name: string })[]; iceServers: RTCIceServer[]; relay: boolean }>("/join", "POST", { video, ...f });
        if (left.current) { void api("/leave", "POST", { callId: j.call.id }, true).catch(() => {}); return; }
        cfg.current = { iceServers: j.iceServers ?? [], relay: !!j.relay };
        setRelay(!!j.relay);
        callId.current = j.call.id;
        setStartedAt(Date.parse(j.call.startedAt) || Date.now());
        setPhase("in");
        for (const p of j.peers) { addPeer(p); await callPeer(p.id); }
        const waiting = early.current; early.current = [];
        for (const e of waiting) await handleRef.current(e).catch(() => {});
        beat = window.setInterval(() => sendState(flagsRef.current), 15_000);
      } catch (e: any) {
        setPhase("error");
        setNote(e?.message || "The call couldn't start.");
      }
    })();
    const bye = () => leave();
    window.addEventListener("pagehide", bye);
    return () => { window.clearInterval(beat); stopListening(); window.removeEventListener("pagehide", bye); leave(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);

  const setAndSend = (f: Flags) => { setFlags(f); sendState(f); };
  const toggleMic = () => {
    const t = tracks.current.mic;
    if (!t) { setNote("Arise can't use your microphone. Allow it in your browser or iPhone settings."); return; }
    t.enabled = !flags.mic;
    setAndSend({ ...flags, mic: !flags.mic });
  };
  const toggleCam = async () => {
    if (flags.cam && tracks.current.cam) {
      tracks.current.cam.stop(); local.current.removeTrack(tracks.current.cam); tracks.current.cam = null;
      for (const s of videoSenders()) await s.replaceTrack(outVideo()).catch(() => {});
      refreshSelf(); setAndSend({ ...flags, cam: false });
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: CAMERA });
      const t = s.getVideoTracks()[0];
      tracks.current.cam = t; local.current.addTrack(t);
      if (!tracks.current.screen) for (const snd of videoSenders()) await snd.replaceTrack(t).catch(() => {});
      refreshSelf(); setAndSend({ ...flags, cam: true });
    } catch { setNote("Arise can't use your camera. Allow it in your browser or iPhone settings."); }
  };
  const stopShare = async () => {
    const t = tracks.current.screen; if (!t) return;
    t.stop(); tracks.current.screen = null;
    for (const s of videoSenders()) await s.replaceTrack(outVideo()).catch(() => {});
    refreshSelf(); setAndSend({ ...flagsRef.current, screen: false });
  };
  const toggleShare = async () => {
    if (flags.screen) return stopShare();
    try {
      const s = await (navigator.mediaDevices as any).getDisplayMedia({ video: { frameRate: { ideal: 10, max: 15 } }, audio: false });
      const t: MediaStreamTrack = s.getVideoTracks()[0];
      tracks.current.screen = t;
      t.onended = () => void stopShare();
      for (const snd of videoSenders()) await snd.replaceTrack(t).catch(() => {});
      refreshSelf(); setAndSend({ ...flags, screen: true });
    } catch { /* they chose not to share */ }
  };

  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  const everyone = useMemo(() => [{ id: me.id, name: me.name }, ...peers], [peers, me]);
  const failed = peers.filter((p) => p.status === "failed");
  const recorders = [...(notesOn || flags.rec ? ["You"] : []), ...peers.filter((p) => p.rec).map((p) => p.name)];
  const ctl = "grid h-14 w-14 place-items-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  const one = peers.length === 1 ? peers[0] : null;
  const selfShows = !!selfStream && (flags.cam || flags.screen);

  return <div className="fixed inset-0 z-[700] flex flex-col bg-[#0f1019] text-white" role="dialog" aria-modal="true" aria-label={`Call: ${title}`} data-testid="team-call">
    <header className="flex items-center gap-3 px-4 pb-2 pt-[max(.75rem,var(--sat,env(safe-area-inset-top)))]">
      {onMinimize && <button type="button" onClick={onMinimize} aria-label="Back to the app (the call keeps going)" title="Back to the app (the call keeps going)" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 hover:bg-white/15" data-testid="call-minimize"><ChevronDown className="h-5 w-5" /></button>}
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10">{video ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-extrabold">{title}</p>
        <p className="text-xs font-semibold text-white/60" aria-live="polite">{phase === "starting" ? "Starting…" : phase === "error" ? "Couldn't start" : `${clock(secs)} · ${everyone.length} ${everyone.length === 1 ? "person" : "people"}`}</p>
      </div>
      <button type="button" onClick={() => setShowPeople((v) => !v)} aria-expanded={showPeople} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-bold" data-testid="call-people"><Users className="h-4 w-4" />{everyone.length}</button>
    </header>

    {recorders.length > 0 && <div className="mx-3 mb-2 flex items-center justify-center gap-2 rounded-xl bg-[#e5484d]/20 px-3 py-2 text-center text-[13px] font-bold text-rose-100" role="status" data-testid="call-recording">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#ff6b70]" aria-hidden />{recordingLine(recorders)}{notesState.phase === "recording" && <span className="font-semibold text-white/70">· {clock(notesState.secs)}</span>}
    </div>}

    <div className="relative flex min-h-0 flex-1 gap-3 px-3 pb-3">
      <main className="relative min-h-0 flex-1">
        {phase === "error" ? <div className="grid h-full place-items-center p-6 text-center"><div><p className="text-lg font-extrabold">The call couldn't start</p><p className="mt-2 text-sm text-white/70">{note}</p></div></div>
          : one ? <div className="relative h-full">
            <Tile big id={one.id} name={one.name} stream={one.stream} showVideo={one.cam || one.screen} mic={one.mic} status={one.status} screen={one.screen} />
            <div className="absolute bottom-3 right-3 w-32 sm:w-48"><Tile me id={me.id} name={me.name} stream={selfStream} showVideo={selfShows} mic={flags.mic} screen={flags.screen} /></div>
          </div>
          : peers.length === 0 ? <div className="relative h-full">
            <Tile big me id={me.id} name={me.name} stream={selfStream} showVideo={selfShows} mic={flags.mic} screen={flags.screen} />
            <div className="pointer-events-none absolute inset-x-0 top-6 text-center"><span className="rounded-full bg-black/55 px-4 py-2 text-sm font-bold">{phase === "starting" ? "Starting the call…" : isDm ? `Calling ${title}…` : "Waiting for others to join"}</span></div>
          </div>
          : <div className={`grid h-full content-center gap-2 ${everyone.length <= 4 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-3"} overflow-y-auto`}>
            <Tile me id={me.id} name={me.name} stream={selfStream} showVideo={selfShows} mic={flags.mic} screen={flags.screen} />
            {peers.map((p) => <Tile key={p.id} id={p.id} name={p.name} stream={p.stream} showVideo={p.cam || p.screen} mic={p.mic} status={p.status} screen={p.screen} />)}
          </div>}
        {(note || failed.length > 0) && <div className="absolute inset-x-0 top-3 mx-auto w-fit max-w-[92%] rounded-xl bg-black/70 px-4 py-2.5 text-center text-sm font-semibold" role="status">
          {note || `Couldn't connect to ${failed.map((p) => p.name.split(" ")[0]).join(", ")}.`}
          {failed.length > 0 && !relay && <span className="mt-1 block text-xs font-normal text-white/70">Their network may block direct calls. Calls across school and phone networks need Arise's own call relay, which isn't switched on yet.</span>}
          {note && <button type="button" onClick={() => setNote("")} className="ml-2 inline-grid h-6 w-6 place-items-center rounded-full bg-white/15 align-middle" aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>}
        </div>}
      </main>
      {showPeople && <aside className="absolute inset-y-0 right-3 z-10 w-64 overflow-y-auto rounded-2xl bg-[#1d1e2e] p-3 sm:static" aria-label="Who's in the call" data-testid="call-people-list">
        <p className="mb-2 text-sm font-extrabold">In the call ({everyone.length})</p>
        {[{ id: me.id, name: `${me.name} (you)`, ...flags }, ...peers].map((p) => <div key={p.id} className="flex items-center gap-2 py-1.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-black" style={{ background: personColor(p.id) }}>{initials(p.name)}</span>
          <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
          {p.screen && <MonitorUp className="h-4 w-4 text-white/70" aria-label="Sharing their screen" />}
          {p.cam ? <Video className="h-4 w-4 text-white/70" aria-label="Camera on" /> : <VideoOff className="h-4 w-4 text-white/40" aria-label="Camera off" />}
          {p.mic ? <Mic className="h-4 w-4 text-white/70" aria-label="Mic on" /> : <MicOff className="h-4 w-4 text-rose-300" aria-label="Muted" />}
        </div>)}
      </aside>}
    </div>

    <footer className="flex items-center justify-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">
      <button type="button" onClick={toggleMic} aria-pressed={!flags.mic} aria-label={flags.mic ? "Mute" : "Unmute"} className={`${ctl} ${flags.mic ? "bg-white/15 hover:bg-white/25" : "bg-white text-[#0f1019]"}`} data-testid="call-mic">{flags.mic ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}</button>
      <button type="button" onClick={() => void toggleCam()} aria-pressed={flags.cam} aria-label={flags.cam ? "Turn camera off" : "Turn camera on"} className={`${ctl} ${flags.cam ? "bg-white/15 hover:bg-white/25" : "bg-white text-[#0f1019]"}`} data-testid="call-cam">{flags.cam ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}</button>
      {canShareScreen() && <button type="button" onClick={() => void toggleShare()} aria-pressed={flags.screen} aria-label={flags.screen ? "Stop sharing your screen" : "Share your screen"} className={`${ctl} ${flags.screen ? "bg-[#6e5ae0]" : "bg-white/15 hover:bg-white/25"}`} data-testid="call-share">{flags.screen ? <MonitorX className="h-6 w-6" /> : <MonitorUp className="h-6 w-6" />}</button>}
      {canRecordCall() && phase === "in" && <button type="button" onClick={() => void toggleNotes()} disabled={notesState.phase === "starting" || notesState.phase === "saving"} aria-pressed={notesOn} aria-label={notesOn ? "Stop taking notes" : "Take notes with Arise Notetaker"} title={notesOn ? "Stop taking notes" : "Take notes"} className={`${ctl} ${notesOn ? "bg-[#e5484d]" : "bg-white/15 hover:bg-white/25"} disabled:opacity-60`} data-testid="call-notes"><NotebookPen className="h-6 w-6" /></button>}
      <button type="button" onClick={() => leave()} aria-label="Leave the call" className={`${ctl} w-20 bg-[#e5484d] hover:bg-[#d23a3f]`} data-testid="call-leave"><PhoneOff className="h-6 w-6" /></button>
    </footer>
  </div>;
}

/** Someone's calling (1:1 chats): a ring, in any hub, while the app is open. Answer opens the call in Chat. */
export function CallRinger({ token, hub, answer }: { token: string | null; hub: string; answer: (ring: { conv: string; hub: string; video: boolean }) => void }) {
  const [ring, setRing] = useState<CallEvent | null>(null);
  useEffect(() => onCallEvent(token, (e) => {
    if (e.kind === "ring") setRing(e);
    else if (e.kind === "ring-stop") setRing((r) => (r && r.callId === e.callId ? null : r));
  }), [token]);
  // A soft ring made right here (no sound file is downloaded), and a buzz on phones that can.
  useEffect(() => {
    if (!ring) return;
    let ctx: AudioContext | null = null;
    try { ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); } catch { ctx = null; }
    const beep = () => {
      try { navigator.vibrate?.([400, 200, 400]); } catch { /* no buzz here */ }
      if (!ctx) return;
      for (const [f, at] of [[880, 0], [660, 0.35]] as const) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
        g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + at + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.3);
        o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.32);
      }
    };
    beep();
    const t = window.setInterval(beep, 2500);
    const off = window.setTimeout(() => setRing(null), 45_000);
    return () => { window.clearInterval(t); window.clearTimeout(off); void ctx?.close().catch(() => {}); };
  }, [ring]);
  if (!ring) return null;
  const decline = () => {
    void fetch(`${API_BASE}/api/team-chat/c/${encodeURIComponent(ring.conv)}/call/decline`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ callId: ring.callId }) }).catch(() => {});
    setRing(null);
  };
  const name = ring.name || "Someone";
  return <div className="fixed inset-x-3 top-[max(.75rem,var(--sat,env(safe-area-inset-top)))] z-[690] mx-auto max-w-sm rounded-3xl bg-[#14152a] p-4 text-white shadow-2xl" role="alertdialog" aria-label={`${name} is calling`} data-testid="call-ringing">
    <div className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 animate-pulse place-items-center rounded-full text-lg font-black" style={{ background: personColor(ring.from ?? 0) }}>{initials(name)}</span>
      <div className="min-w-0 flex-1"><p className="truncate text-[16px] font-extrabold">{name}</p><p className="text-[13px] text-white/70">{ring.video ? "Video call" : "Calling"}{ring.hub && ring.hub !== hub ? ` · ${ring.hub === "work" ? "WorkHub" : ring.hub === "family" ? "FamilyHub" : "LifeHub"}` : ""}</p></div>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2">
      <button type="button" onClick={decline} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#e5484d] font-bold" data-testid="call-decline"><PhoneOff className="h-5 w-5" />Decline</button>
      <button type="button" onClick={() => { setRing(null); answer({ conv: ring.conv, hub: ring.hub || hub, video: !!ring.video }); }} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#22a06b] font-bold" data-testid="call-answer">{ring.video ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}Answer</button>
    </div>
  </div>;
}
