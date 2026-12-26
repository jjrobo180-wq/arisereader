// Arise Video (the "video-editor" Plugin Kit app, every hub): a CapCut-style editor drawn to design 1 "Classic
// timeline", desktop and phone (docs/ARISE_VIDEO_HANDOFF.md). The timeline's arithmetic is shared/videoEditor.ts.
// Media stays on the device: the files and the project are kept in IndexedDB ("arise-video"), never uploaded.
// Playback draws to a 1920×1080 canvas from hidden <video>/<img> elements; sound goes through one AudioContext so the
// export (canvas.captureStream + MediaRecorder) carries it too. The saved file goes to Photos or the share sheet in the
// iPhone app, and downloads on the web (downloadBlob).
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Image as ImageIcon, Music, Pause, Play, Plus, Redo2, Scissors, SlidersHorizontal, Trash2, Type, Undo2, Upload, X } from "lucide-react";
import {
  IMAGE_SECONDS, SPEED_MAX, SPEED_MIN, addText, cleanProject, clipAt, clipSpan, clipStarts, clock, clock2, emptyProject, fadeAt,
  projectLength, removeItem, rulerStep, setClip, setText, splitAt, textsAt, trimClip, usedMedia, type VClip, type VProject,
} from "@shared/videoEditor";
import { downloadBlob, safeName } from "@/components/office/officeUi";
import type { KitProps } from "./KitPlugin";
import "./videoEditor.css";

// ── The device's store ─────────────────────────────────────────────────────────
type StoredFile = { blob: Blob; name: string; type: string };
const DB = "arise-video";
function db(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("files")) d.createObjectStore("files"); if (!d.objectStoreNames.contains("projects")) d.createObjectStore("projects"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function idb<T>(store: "files" | "projects", mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise<T>((ok, no) => {
    const tx = d.transaction(store, mode), req = run(tx.objectStore(store));
    tx.oncomplete = () => { ok(req.result as T); d.close(); };
    tx.onerror = () => { no(tx.error); d.close(); };
  });
}
const putFile = (id: string, f: StoredFile) => idb<void>("files", "readwrite", (s) => s.put(f, id));
const getFile = (id: string) => idb<StoredFile | undefined>("files", "readonly", (s) => s.get(id));
const dropFile = (id: string) => idb<void>("files", "readwrite", (s) => s.delete(id));
const fileIds = () => idb<IDBValidKey[]>("files", "readonly", (s) => s.getAllKeys());
const saveProject = (p: VProject) => idb<void>("projects", "readwrite", (s) => s.put(p, "current"));
const loadProject = () => idb<unknown>("projects", "readonly", (s) => s.get("current"));

type Media = { id: string; url: string; kind: "video" | "image" | "audio"; name: string; length: number };
const makeId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const W = 1920, H = 1080;

function mediaLength(url: string, kind: "video" | "audio"): Promise<number> {
  return new Promise((ok) => {
    const el = document.createElement(kind);
    el.preload = "metadata";
    const done = () => { const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0; el.removeAttribute("src"); ok(d); };
    el.onloadedmetadata = done; el.onerror = () => ok(0);
    el.src = url;
    window.setTimeout(() => ok(Number.isFinite(el.duration) ? el.duration : 0), 8000);
  });
}

/** One MediaRecorder type this browser can make, best first (the handoff's order). */
function recorderType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) ?? "";
}

export default function VideoEditor({ say }: KitProps) {
  // ── Project and history ──
  const [project, setProjectState] = useState<VProject>(() => emptyProject());
  const [loaded, setLoaded] = useState(false);
  const undo = useRef<VProject[]>([]), redo = useRef<VProject[]>([]);
  const [, bump] = useState(0);
  const proj = useRef(project); proj.current = project;
  const commit = useCallback((next: VProject | ((p: VProject) => VProject), snapshot = true) => {
    const prev = proj.current, value = typeof next === "function" ? next(prev) : next;
    if (value === prev) return;
    if (snapshot) { undo.current = [...undo.current, prev].slice(-50); redo.current = []; }
    setProjectState(value);
  }, []);
  const doUndo = () => { const p = undo.current.pop(); if (!p) return; redo.current.push(proj.current); setProjectState(p); bump((n) => n + 1); };
  const doRedo = () => { const p = redo.current.pop(); if (!p) return; undo.current.push(proj.current); setProjectState(p); bump((n) => n + 1); };

  const [media, setMedia] = useState<Record<string, Media>>({});
  const mediaRef = useRef(media); mediaRef.current = media;
  const [selected, setSelected] = useState<string | null>(null);
  const [t, setT] = useState(0);
  const tRef = useRef(0); tRef.current = t;
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(40);
  const [tab, setTab] = useState<"media" | "text" | "audio">("media");
  const [phone, setPhone] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const [exporting, setExporting] = useState<{ at: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const els = useRef<Record<string, HTMLVideoElement | HTMLImageElement | HTMLAudioElement>>({});
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode; gains: Record<string, GainNode> } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  const len = projectLength(project);
  const pps = 8 * 2 ** (zoom / 20);

  // ── Layout: the editor's own width decides desktop or phone ──
  useEffect(() => {
    const el = root.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setPhone(e.contentRect.width < 900));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ── Load the project and its files from the device ──
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const p = cleanProject(await loadProject());
        const want = [...usedMedia(p)];
        const got: Record<string, Media> = {};
        for (const id of want) {
          const f = await getFile(id).catch(() => undefined);
          if (!f) continue;
          const kind = f.type.startsWith("image/") ? "image" : f.type.startsWith("audio/") ? "audio" : "video";
          got[id] = { id, url: URL.createObjectURL(f.blob), kind, name: f.name, length: 0 };
        }
        if (!alive) return;
        // Clips whose file is gone (cleared by the browser) are left out.
        const fixed = { ...p, clips: p.clips.filter((c) => got[c.media]), music: p.music && got[p.music.media] ? p.music : null };
        setMedia(got);
        setProjectState(fixed);
      } catch { /* A fresh project. */ }
      if (alive) setLoaded(true);
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => () => { for (const m of Object.values(mediaRef.current)) URL.revokeObjectURL(m.url); }, []);

  // ── Save after each change, and drop files nothing uses (not even an undo step) ──
  useEffect(() => {
    if (!loaded) return;
    const h = window.setTimeout(() => {
      saveProject(project).catch(() => say("This device couldn't save the project."));
      const keep = new Set<string>();
      for (const p of [project, ...undo.current, ...redo.current]) usedMedia(p).forEach((m) => keep.add(m));
      fileIds().then((ids) => { for (const id of ids) if (!keep.has(String(id))) dropFile(String(id)).catch(() => {}); }).catch(() => {});
    }, 500);
    return () => window.clearTimeout(h);
  }, [project, loaded, say]);

  // ── Bringing files in ──
  const importFiles = async (files: FileList | null, as: "clips" | "music") => {
    if (!files?.length) return;
    const clips: VClip[] = [];
    for (const file of Array.from(files)) {
      const kind: Media["kind"] = file.type.startsWith("image/") ? "image" : file.type.startsWith("audio/") ? "audio" : file.type.startsWith("video/") ? "video" : "video";
      if (as === "clips" && kind === "audio") { say("Add sound under Audio."); continue; }
      if (as === "music" && kind !== "audio" && kind !== "video") { say("Pick a song or a sound file."); continue; }
      const id = makeId(), url = URL.createObjectURL(file);
      const length = kind === "image" ? IMAGE_SECONDS : await mediaLength(url, kind === "audio" ? "audio" : "video");
      if (kind !== "image" && !length) { URL.revokeObjectURL(url); say(`${file.name} can't be played on this device.`); continue; }
      try { await putFile(id, { blob: file, name: file.name, type: file.type || "video/mp4" }); }
      catch { URL.revokeObjectURL(url); say("There's no room on this device for that file."); continue; }
      setMedia((m) => ({ ...m, [id]: { id, url, kind, name: file.name, length } }));
      if (as === "music") { commit((p) => ({ ...p, music: { name: file.name.slice(0, 80), media: id, length, volume: 0.8 } })); say("Music added."); return; }
      clips.push({ id: makeId(), name: file.name.slice(0, 80), kind: kind === "image" ? "image" : "video", length, in: 0, out: length, speed: 1, volume: 1, opacity: 1, media: id });
    }
    if (clips.length) { commit((p) => ({ ...p, clips: [...p.clips, ...clips] })); setSelected(clips[0].id); }
  };
  const addAgain = (m: Media) => {
    if (m.kind === "audio") return;
    const c: VClip = { id: makeId(), name: m.name.slice(0, 80), kind: m.kind === "image" ? "image" : "video", length: m.length || IMAGE_SECONDS, in: 0, out: m.length || IMAGE_SECONDS, speed: 1, volume: 1, opacity: 1, media: m.id };
    commit((p) => ({ ...p, clips: [...p.clips, c] })); setSelected(c.id);
  };

  // ── Sound ──
  const ensureAudio = () => {
    if (audio.current || typeof AudioContext === "undefined") return;
    try {
      const ctx = new AudioContext(), dest = ctx.createMediaStreamDestination();
      audio.current = { ctx, dest, gains: {} };
    } catch { /* Sound plays from the elements alone. */ }
  };
  const gainFor = (id: string, el: HTMLMediaElement) => {
    const a = audio.current;
    if (!a) return null;
    if (!a.gains[id]) {
      try {
        const src = a.ctx.createMediaElementSource(el), g = a.ctx.createGain();
        src.connect(g); g.connect(a.ctx.destination); g.connect(a.dest);
        a.gains[id] = g;
      } catch { return null; }
    }
    return a.gains[id];
  };

  // ── Drawing a frame ──
  const draw = useCallback((at: number, live: boolean) => {
    const cv = canvas.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const p = proj.current, hit = clipAt(p.clips, at), fade = fadeAt(p, at);
    ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    // Every clip's element: only the one under the playhead plays.
    for (const c of p.clips) {
      const el = els.current[c.media];
      if (!(el instanceof HTMLVideoElement)) continue;
      const on = hit?.clip.id === c.id || (hit && hit.clip.media === c.media);
      if (!on) { if (!el.paused) el.pause(); continue; }
      const want = hit!.local;
      if (live) {
        el.playbackRate = hit!.clip.speed;
        if (Math.abs(el.currentTime - want) > 0.25) el.currentTime = want;
        if (el.paused) el.play().catch(() => {});
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - want) > 0.04) el.currentTime = want;
      }
      const g = gainFor(c.media, el), vol = p.muteClips ? 0 : hit!.clip.volume * fade;
      if (g) g.gain.value = vol; else el.volume = Math.max(0, Math.min(1, vol));
    }
    if (hit) {
      const el = els.current[hit.clip.media];
      const ready = el instanceof HTMLVideoElement ? el.readyState >= 2 : el instanceof HTMLImageElement ? el.complete && el.naturalWidth > 0 : false;
      if (ready && el && !(el instanceof HTMLAudioElement)) {
        const sw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth, sh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
        if (sw && sh) {
          const scale = p.fill ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh), dw = sw * scale, dh = sh * scale;
          ctx.globalAlpha = hit.clip.opacity * fade;
          ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh);
          ctx.globalAlpha = 1;
        }
      }
    }
    // Text boxes: white, rounded, near the bottom.
    const shown = textsAt(p.texts, at).filter((x) => x.text.trim());
    ctx.font = "600 64px Inter, ui-sans-serif, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    shown.forEach((x, i) => {
      const lines = x.text.split("\n").slice(0, 3);
      const w = Math.min(W - 160, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 72), h = lines.length * 80 + 40;
      const y = H - 120 - h - i * (h + 24), xx = (W - w) / 2;
      ctx.globalAlpha = fade; ctx.fillStyle = "#ffffff";
      ctx.beginPath(); const r = 24; ctx.moveTo(xx + r, y); ctx.arcTo(xx + w, y, xx + w, y + h, r); ctx.arcTo(xx + w, y + h, xx, y + h, r); ctx.arcTo(xx, y + h, xx, y, r); ctx.arcTo(xx, y, xx + w, y, r); ctx.fill();
      ctx.fillStyle = "#18181B";
      lines.forEach((l, k) => ctx.fillText(l, W / 2, y + 40 + k * 80 + 20, W - 200));
      ctx.globalAlpha = 1;
    });
    // Music follows the playhead.
    const m = p.music && els.current[p.music.media];
    if (m instanceof HTMLMediaElement && p.music) {
      const inside = at < Math.min(len || 0, p.music.length || Infinity);
      if (live && inside) {
        if (Math.abs(m.currentTime - at) > 0.3) m.currentTime = at;
        if (m.paused) m.play().catch(() => {});
      } else if (!m.paused) m.pause();
      const g = gainFor(p.music.media + ":music", m), vol = p.music.volume * fade;
      if (g) g.gain.value = vol; else m.volume = Math.max(0, Math.min(1, vol));
    }
  }, [len]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Playback: the wall clock drives time ──
  const clockRef = useRef<{ wall: number; from: number; end: number; onEnd?: () => void } | null>(null);
  useEffect(() => {
    if (!playing) { draw(tRef.current, false); return; }
    let raf = 0;
    const tick = () => {
      const c = clockRef.current;
      if (!c) return;
      const now = c.from + (performance.now() - c.wall) / 1000;
      if (now >= c.end) {
        setT(c.end); setPlaying(false); draw(c.end, false);
        const end = c.onEnd; clockRef.current = null; end?.();
        return;
      }
      setT(now); draw(now, true);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, draw]);
  // A paused editor redraws when time or the project changes, and when a video has seeked.
  useEffect(() => { if (!playing) draw(t, false); }, [t, project, media, playing, draw]);

  const play = (from = t >= len - 0.05 ? 0 : t, onEnd?: () => void) => {
    if (!project.clips.length) return;
    ensureAudio();
    audio.current?.ctx.resume().catch(() => {});
    clockRef.current = { wall: performance.now(), from, end: len, onEnd };
    setT(from); setPlaying(true);
  };
  const pause = () => {
    clockRef.current = null; setPlaying(false);
    for (const el of Object.values(els.current)) if (el instanceof HTMLMediaElement && !el.paused) el.pause();
  };
  const seek = (to: number) => { if (playing) pause(); setT(Math.max(0, Math.min(len, to))); };

  // ── Export ──
  const recorder = useRef<MediaRecorder | null>(null);
  const exportVideo = () => {
    const type = recorderType(), cv = canvas.current;
    if (!project.clips.length) return say("Add a clip first.");
    if (!type || !cv || typeof (cv as any).captureStream !== "function") return say("This device can't make a video file yet. Try Safari on a Mac or Chrome on a computer.");
    pause();
    ensureAudio();
    const a = audio.current;
    a?.ctx.resume().catch(() => {});
    const stream: MediaStream = (cv as any).captureStream(30);
    // Connect every element to the mix before recording, so all the sound is in it.
    for (const c of project.clips) { const el = els.current[c.media]; if (el instanceof HTMLMediaElement) gainFor(c.media, el); }
    if (project.music) { const el = els.current[project.music.media]; if (el instanceof HTMLMediaElement) gainFor(project.music.media + ":music", el); }
    a?.dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 }); } catch { return say("This device can't make a video file yet."); }
    recorder.current = rec;
    let cancelled = false;
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getVideoTracks().forEach((tr) => tr.stop());
      setExporting(null); recorder.current = null;
      if (cancelled) return;
      const blob = new Blob(chunks, { type: type.split(";")[0] });
      const ext = type.startsWith("video/mp4") ? "mp4" : "webm";
      const said = await downloadBlob(`${safeName(project.name)}.${ext}`, blob, blob.type).catch(() => "That couldn't be saved. Try again.");
      say(said || "Your video is ready.");
    };
    (rec as any).cancel = () => { cancelled = true; };
    setExporting({ at: 0 });
    rec.start(1000);
    play(0, () => { try { rec.stop(); } catch { /* stopped */ } });
  };
  const cancelExport = () => { const r = recorder.current as any; r?.cancel?.(); pause(); try { r?.stop(); } catch { /* stopped */ } setExporting(null); };
  useEffect(() => { if (exporting) setExporting({ at: len ? t / len : 0 }); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Edits ──
  const sel = project.clips.find((c) => c.id === selected) ?? null;
  const selText = project.texts.find((x) => x.id === selected) ?? null;
  const split = () => { const r = splitAt(project, t, makeId); if (!r.id) return say("Move the playhead inside a clip to split it."); commit(r.project); setSelected(r.id); };
  const del = () => { if (!selected) return say("Pick a clip or a text first."); commit(removeItem(project, selected)); setSelected(null); };
  const newText = () => { if (!project.clips.length) return say("Add a clip first."); const r = addText(project, t, "Your text", makeId); commit(r.project); setSelected(r.id); setTab("text"); };
  const change = (patch: Partial<Pick<VClip, "speed" | "volume" | "opacity">>, snap: boolean) => { if (sel) commit(setClip(project, sel.id, patch), snap); };
  const [sliding, setSliding] = useState(false);
  const slide = (patch: Partial<Pick<VClip, "speed" | "volume" | "opacity">>) => { change(patch, !sliding); setSliding(true); };

  // Trim handles: drag through trimClip (Δpx / pps × speed), one undo step per drag.
  const drag = useRef<{ id: string; edge: "in" | "out"; x: number; value: number } | null>(null);
  const startTrim = (e: RPointerEvent, c: VClip, edge: "in" | "out") => {
    e.stopPropagation(); e.preventDefault();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { id: c.id, edge, x: e.clientX, value: edge === "in" ? c.in : c.out };
    commit((p) => ({ ...p }), true);
  };
  const moveTrim = (e: RPointerEvent) => {
    const d = drag.current; if (!d) return;
    const c = proj.current.clips.find((x) => x.id === d.id); if (!c) return;
    commit((p) => trimClip(p, d.id, d.edge, d.value + ((e.clientX - d.x) / pps) * c.speed), false);
  };
  const endTrim = () => { drag.current = null; };

  // Keys: space plays, arrows step, delete removes, ⌘Z undoes.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA") || !root.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      if (e.key === " ") { e.preventDefault(); playing ? pause() : play(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
      else if (e.key === "ArrowRight") seek(t + 1 / 30);
      else if (e.key === "ArrowLeft") seek(t - 1 / 30);
      else if ((e.key === "Backspace" || e.key === "Delete") && selected) del();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // ── Phone timeline: the playhead stays put and the tracks scroll under it ──
  const scroller = useRef<HTMLDivElement>(null);
  const fromScroll = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!phone || !el) return;
    if (fromScroll.current) { fromScroll.current = false; return; }
    el.scrollLeft = t * pps;
  }, [t, pps, phone]);
  const onScroll = () => {
    const el = scroller.current;
    if (!phone || !el || playing) return;
    const to = el.scrollLeft / pps;
    if (Math.abs(to - t) > 0.01) { fromScroll.current = true; setT(Math.max(0, Math.min(len, to))); }
  };

  // ── Pieces ──
  const starts = clipStarts(project.clips);
  const width = Math.max(len, 10) * pps + (phone ? 0 : 40);
  const step = rulerStep(pps);
  const mediaList = Object.values(media).filter((m) => m.kind !== "audio" && m.id !== project.music?.media);
  const chip = `${project.clips.length} ${project.clips.length === 1 ? "clip" : "clips"} · ${clock(len)}`;

  const hidden = <div style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0, pointerEvents: "none" }} aria-hidden>
    {Object.values(media).map((m) => m.kind === "image"
      ? <img key={m.id} src={m.url} alt="" ref={(el) => { if (el) els.current[m.id] = el; else delete els.current[m.id]; }} onLoad={() => !playing && draw(tRef.current, false)} />
      : m.kind === "audio" ? <audio key={m.id} src={m.url} preload="auto" ref={(el) => { if (el) els.current[m.id] = el; else delete els.current[m.id]; }} />
      : <video key={m.id} src={m.url} preload="auto" playsInline muted={false} ref={(el) => { if (el) els.current[m.id] = el; else delete els.current[m.id]; }} onSeeked={() => !playing && draw(tRef.current, false)} onLoadedData={() => !playing && draw(tRef.current, false)} />)}
  </div>;
  const inputs = <>
    <input ref={fileInput} type="file" accept="video/*,image/*" multiple hidden onChange={(e) => { importFiles(e.target.files, "clips"); e.target.value = ""; }} />
    <input ref={musicInput} type="file" accept="audio/*,video/*" hidden onChange={(e) => { importFiles(e.target.files, "music"); e.target.value = ""; }} />
  </>;
  const preview = <div className="ave-preview">
    <canvas ref={canvas} width={W} height={H} aria-label="Preview" />
    {!project.clips.length && <div className="ave-empty"><Upload size={20} /><span>Import clips or photos to start.<br />Your clips stay on this device.</span></div>}
  </div>;
  const playBtn = <button type="button" className="ave-play" onClick={() => (playing ? pause() : play())} aria-label={playing ? "Pause" : "Play"} disabled={!project.clips.length}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>;

  const controls = <>
    {sel ? <>
      <span className="ave-label">Clip · {sel.name}</span>
      <label className="ave-slider"><div><span>Speed</span><span className="ave-num">{sel.speed.toFixed(2).replace(/0$/, "")}×</span></div>
        <input type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={sel.speed} onChange={(e) => slide({ speed: Number(e.target.value) })} onPointerUp={() => setSliding(false)} onKeyUp={() => setSliding(false)} /></label>
      <label className="ave-slider"><div><span>Volume</span><span className="ave-num">{Math.round(sel.volume * 100)}%</span></div>
        <input type="range" min={0} max={1} step={0.01} value={sel.volume} disabled={sel.kind === "image"} onChange={(e) => slide({ volume: Number(e.target.value) })} onPointerUp={() => setSliding(false)} onKeyUp={() => setSliding(false)} /></label>
      <label className="ave-slider"><div><span>Opacity</span><span className="ave-num">{Math.round(sel.opacity * 100)}%</span></div>
        <input type="range" min={0} max={1} step={0.01} value={sel.opacity} onChange={(e) => slide({ opacity: Number(e.target.value) })} onPointerUp={() => setSliding(false)} onKeyUp={() => setSliding(false)} /></label>
    </> : selText ? <>
      <span className="ave-label">Text</span>
      <textarea className="ave-textarea" value={selText.text} maxLength={200} onChange={(e) => commit(setText(project, selText.id, e.target.value), false)} onFocus={() => commit((p) => ({ ...p }))} aria-label="Text on screen" />
      <span className="ave-hint ave-num">Shows {clock(selText.start)} – {clock(selText.end)}</span>
    </> : <span className="ave-hint">Pick a clip on the timeline to change its speed, volume and opacity, or a text to change its words.</span>}
    {project.music && <label className="ave-slider"><div><span>Music volume</span><span className="ave-num">{Math.round(project.music.volume * 100)}%</span></div>
      <input type="range" min={0} max={1} step={0.01} value={project.music.volume} onChange={(e) => commit((p) => (p.music ? { ...p, music: { ...p.music, volume: Number(e.target.value) } } : p), false)} /></label>}
    <div className="ave-divider" />
    <span className="ave-label">Quick fixes</span>
    <label className="ave-check"><input type="checkbox" checked={project.fade} onChange={(e) => commit({ ...project, fade: e.target.checked })} />Fade in / out</label>
    <label className="ave-check"><input type="checkbox" checked={project.muteClips} onChange={(e) => commit({ ...project, muteClips: e.target.checked })} />Mute clip audio</label>
    <label className="ave-check"><input type="checkbox" checked={project.fill} onChange={(e) => commit({ ...project, fill: e.target.checked })} />Fill the frame</label>
  </>;

  const tracks = <div className="ave-lane" style={{ width }}>
    {!phone && <div className="ave-ruler" onClick={(e) => seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / pps)}>
      {Array.from({ length: Math.ceil(Math.max(len, 10) / step) + 1 }, (_, i) => <span key={i} style={{ left: i * step * pps }} className="ave-num">{clock(i * step)}</span>)}
    </div>}
    <div className="ave-track is-video" onClick={(e) => { if (e.target === e.currentTarget) { setSelected(null); seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / pps); } }}>
      {project.clips.map((c, i) => <button key={c.id} type="button" className={`ave-clip ${selected === c.id ? "is-on" : ""}`}
        style={{ left: starts[i] * pps + 2, width: Math.max(8, clipSpan(c) * pps - 4) }}
        onClick={(e) => { e.stopPropagation(); setSelected(c.id); if (!phone) seek((e.clientX - e.currentTarget.parentElement!.getBoundingClientRect().left) / pps); }}
        aria-label={`${c.name}, ${clock(clipSpan(c))}`} aria-pressed={selected === c.id}>
        {c.name}<small className="ave-num">{clock(clipSpan(c))}{c.speed !== 1 ? ` · ${c.speed}×` : ""}</small>
        {selected === c.id && <>
          <span className="ave-handle is-in" onPointerDown={(e) => startTrim(e, c, "in")} onPointerMove={moveTrim} onPointerUp={endTrim} onPointerCancel={endTrim} aria-label="Trim the start" />
          <span className="ave-handle is-out" onPointerDown={(e) => startTrim(e, c, "out")} onPointerMove={moveTrim} onPointerUp={endTrim} onPointerCancel={endTrim} aria-label="Trim the end" />
        </>}
      </button>)}
    </div>
    <div className="ave-track is-text" onClick={(e) => { if (e.target === e.currentTarget) seek((e.clientX - e.currentTarget.getBoundingClientRect().left) / pps); }}>
      {project.texts.map((x) => <button key={x.id} type="button" className={`ave-tclip ${selected === x.id ? "is-on" : ""}`} style={{ left: x.start * pps + 2, width: Math.max(8, (x.end - x.start) * pps - 4) }}
        onClick={(e) => { e.stopPropagation(); setSelected(x.id); }}>{x.text || "Text"}</button>)}
    </div>
    <div className="ave-track is-music">
      {project.music && <div className="ave-music" style={{ left: 2, width: Math.max(8, Math.min(project.music.length || len, len || project.music.length) * pps - 4) }}>{project.music.name}</div>}
    </div>
    {!phone && <div className="ave-head-line" style={{ left: t * pps }} />}
  </div>;

  const exportCover = exporting && <div className="ave-cover" role="dialog" aria-label="Exporting">
    <div><b>Making your video…</b><span className="ave-hint">It plays through once in real time. Keep this screen open.</span>
      <progress value={exporting.at} max={1} />
      <button type="button" className="ave-tool" onClick={cancelExport} style={{ alignSelf: "flex-end" }}>Cancel</button></div>
  </div>;

  const nameInput = <input className="ave-name" value={project.name} maxLength={80} aria-label="Project name"
    onChange={(e) => commit({ ...project, name: e.target.value || "" }, false)} onBlur={() => { if (!project.name.trim()) commit({ ...project, name: "Untitled video" }, false); }} />;

  if (phone) return <div ref={root} className="ave is-phone" style={{ position: "relative" }} data-testid="video-editor" data-layout="phone">
    {hidden}{inputs}
    <div className="ave-head">
      {nameInput}
      <button type="button" className="ave-ib" onClick={doUndo} disabled={!undo.current.length} aria-label="Undo"><Undo2 size={20} /></button>
      <button type="button" className="ave-ib" onClick={doRedo} disabled={!redo.current.length} aria-label="Redo"><Redo2 size={20} /></button>
      <button type="button" className="ave-export" onClick={exportVideo} disabled={!project.clips.length}>Export</button>
    </div>
    <div className="ave-chiprow"><span className="ave-chip ave-num">{chip}</span></div>
    <div className="ave-pprev">{preview}</div>
    <div className="ave-ptime"><span className="ave-num">{clock2(t)} / {clock2(len)}</span><div><span className="ave-muted">16:9 · 1080p</span>{playBtn}</div></div>
    <div className="ave-tl">
      <div className="ave-fixed-head" />
      <div ref={scroller} className="ave-scroll" onScroll={onScroll} style={{ paddingLeft: "50%", paddingRight: "50%" }}>{tracks}</div>
      <div className="ave-adds">
        <button type="button" className="ave-dashed" onClick={newText}><Type size={16} />Add text</button>
        <button type="button" className="ave-dashed" onClick={() => musicInput.current?.click()}><Music size={16} />Add audio or voiceover</button>
      </div>
    </div>
    {sel && <div className="ave-strip"><b>{sel.name}</b><span className="ave-muted" style={{ fontSize: 12 }}>Speed</span>
      <input type="range" min={SPEED_MIN} max={SPEED_MAX} step={0.05} value={sel.speed} onChange={(e) => slide({ speed: Number(e.target.value) })} onPointerUp={() => setSliding(false)} aria-label="Speed" />
      <span className="ave-num" style={{ fontSize: 12 }}>{sel.speed}×</span></div>}
    <div className="ave-bar">
      <button type="button" onClick={split}><Scissors size={20} />Split</button>
      <button type="button" onClick={() => fileInput.current?.click()}><ImageIcon size={20} />Media</button>
      <button type="button" onClick={newText}><Type size={20} />Text</button>
      <button type="button" onClick={() => musicInput.current?.click()}><Music size={20} />Music</button>
      <button type="button" aria-pressed={adjust} onClick={() => setAdjust(true)}><SlidersHorizontal size={20} />Adjust</button>
      <button type="button" onClick={del} disabled={!selected}><Trash2 size={20} />Delete</button>
    </div>
    {adjust && <div className="ave-sheet" onClick={(e) => { if (e.target === e.currentTarget) setAdjust(false); }}><div role="dialog" aria-label="Adjust">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><b>Adjust</b><button type="button" className="ave-ib" onClick={() => setAdjust(false)} aria-label="Close"><X size={18} /></button></div>
      {controls}
    </div></div>}
    {exportCover}
  </div>;

  return <div ref={root} className="ave" style={{ position: "relative" }} data-testid="video-editor" data-layout="desktop">
    {hidden}{inputs}
    <div className="ave-head">
      <span className="ave-crumb">Arise Video Editor<i>/</i></span>{nameInput}
      <span className="ave-chip ave-num">{chip}</span>
      <span className="ave-grow" />
      <button type="button" className="ave-ib" onClick={doUndo} disabled={!undo.current.length} aria-label="Undo" title="Undo"><Undo2 size={18} /></button>
      <button type="button" className="ave-ib" onClick={doRedo} disabled={!redo.current.length} aria-label="Redo" title="Redo"><Redo2 size={18} /></button>
      <button type="button" className="ave-export" onClick={exportVideo} disabled={!project.clips.length}>Export</button>
    </div>
    <div className="ave-body">
      <div className="ave-side is-left">
        <div className="ave-seg" role="tablist" aria-label="Add">
          {(["media", "text", "audio"] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x === "media" ? "Media" : x === "text" ? "Text" : "Audio"}</button>)}
        </div>
        {tab === "media" && <>
          <button type="button" className="ave-dashed" onClick={() => fileInput.current?.click()}><Upload size={16} />Import</button>
          {mediaList.length ? <div className="ave-grid">{mediaList.map((m) => <button key={m.id} type="button" className="ave-tile" onClick={() => addAgain(m)} title="Add to the end of the video">
            <span className="ave-thumb">{m.kind === "image" ? <img src={m.url} alt="" /> : <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" />}<b className="ave-badge ave-num">{clock(m.length)}</b></span>
            <span>{m.name}</span></button>)}</div>
            : <p className="ave-hint">Videos and photos you import show here. Your clips stay on this device.</p>}
        </>}
        {tab === "text" && <>
          <button type="button" className="ave-dashed" onClick={newText}><Plus size={16} />Add text at the playhead</button>
          {project.texts.length ? project.texts.map((x) => <button key={x.id} type="button" className="ave-tool" style={{ justifyContent: "space-between", width: "100%" }} onClick={() => { setSelected(x.id); seek(x.start); }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.text || "Text"}</span><span className="ave-muted ave-num">{clock(x.start)}</span></button>)
            : <p className="ave-hint">Text shows in a white box near the bottom of the video for three seconds. Drag the playhead where it should start.</p>}
        </>}
        {tab === "audio" && <>
          <button type="button" className="ave-dashed" onClick={() => musicInput.current?.click()}><Music size={16} />{project.music ? "Change the music" : "Add music"}</button>
          {project.music ? <div className="ave-tool" style={{ justifyContent: "space-between" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{project.music.name}</span>
            <button type="button" className="ave-ib" onClick={() => commit({ ...project, music: null })} aria-label="Remove the music"><Trash2 size={16} /></button></div>
            : <p className="ave-hint">One song or sound plays under the whole video. Pick a file from this device.</p>}
        </>}
      </div>
      <div className="ave-center">
        {preview}
        <div className="ave-transport"><span className="ave-num">{clock2(t)} / {clock2(len)}</span>{playBtn}<span className="ave-muted">16:9 · 1080p</span></div>
      </div>
      <div className="ave-side is-right">{controls}</div>
    </div>
    <div className="ave-tl">
      <div className="ave-tools">
        <button type="button" className="ave-tool" onClick={split} disabled={!project.clips.length}><Scissors size={16} />Split</button>
        <button type="button" className="ave-tool" onClick={del} disabled={!selected}><Trash2 size={16} />Delete</button>
        <button type="button" className="ave-tool" onClick={newText} disabled={!project.clips.length}><Type size={16} />Text</button>
        <button type="button" className="ave-tool" onClick={() => musicInput.current?.click()}><Music size={16} />Music</button>
        <span className="ave-grow" />
        <label className="ave-zoom">Zoom<input type="range" min={0} max={100} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" /></label>
      </div>
      <div className="ave-scroll">{tracks}</div>
    </div>
    {exportCover}
  </div>;
}
