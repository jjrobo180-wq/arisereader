// Arise Video (the "video-editor" Plugin Kit app): a CapCut-style editor, one video at a time. This file is the
// timeline's arithmetic, with no React or browser code, so it can be tested: clips laid end to end on the video
// track, text boxes and one music track laid over them, and the edits (split, trim, speed, delete).
// The screen is client/src/components/plugin-kit/VideoEditor.tsx. Media stays on the device (IndexedDB there).

export type VClip = {
  id: string;
  name: string;
  kind: "video" | "image";
  /** The whole file's length in seconds (a picture's is how long it shows: IMAGE_SECONDS to start). */
  length: number;
  /** The part of the file that is used, in file seconds. */
  in: number;
  out: number;
  /** 0.25 to 4. */
  speed: number;
  /** 0 to 1. */
  volume: number;
  /** 0 to 1. */
  opacity: number;
  /** The file in the device's store (several clips can share one after a split). */
  media: string;
};
export type VText = { id: string; text: string; start: number; end: number };
export type VMusic = { name: string; media: string; length: number; volume: number };
export type VProject = {
  name: string;
  clips: VClip[];
  texts: VText[];
  music: VMusic | null;
  /** Fade the picture and sound in at the start and out at the end. */
  fade: boolean;
  /** Mute the clips' own sound (keep only the music). */
  muteClips: boolean;
  /** Fill the 16:9 frame (crop) instead of fitting inside it. */
  fill: boolean;
};

export const IMAGE_SECONDS = 3;
export const MIN_CLIP = 0.2;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
export const TEXT_SECONDS = 3;
export const FADE_SECONDS = 0.6;

export const emptyProject = (name = "Untitled video"): VProject => ({ name, clips: [], texts: [], music: null, fade: true, muteClips: false, fill: false });

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** How long a clip plays on the timeline, after its trim and speed. */
export const clipSpan = (c: VClip) => Math.max(0, (c.out - c.in) / c.speed);

/** The whole video's length: the clips end to end, or the last text box if that runs later. */
export function projectLength(p: VProject): number {
  const clips = p.clips.reduce((s, c) => s + clipSpan(c), 0);
  return Math.max(clips, ...p.texts.map((t) => t.end), 0);
}

/** Where each clip starts on the timeline. */
export function clipStarts(clips: readonly VClip[]): number[] {
  const out: number[] = [];
  let at = 0;
  for (const c of clips) { out.push(at); at += clipSpan(c); }
  return out;
}

/** The clip showing at time t, and the file time inside it. Past the end: the last frame of the last clip. */
export function clipAt(clips: readonly VClip[], t: number): { index: number; clip: VClip; local: number; start: number } | null {
  if (!clips.length) return null;
  const starts = clipStarts(clips);
  for (let i = 0; i < clips.length; i++) {
    const span = clipSpan(clips[i]);
    if (t < starts[i] + span || i === clips.length - 1) {
      const into = clamp(t - starts[i], 0, span);
      return { index: i, clip: clips[i], local: clips[i].in + into * clips[i].speed, start: starts[i] };
    }
  }
  return null;
}

/** The text boxes showing at time t. */
export const textsAt = (texts: readonly VText[], t: number) => texts.filter((x) => t >= x.start && t < x.end);

/** Splits the clip under time t in two. Nothing changes when t is too close to either end of it. */
export function splitAt(p: VProject, t: number, makeId: () => string): { project: VProject; id: string | null } {
  const hit = clipAt(p.clips, t);
  if (!hit) return { project: p, id: null };
  const { index, clip, local } = hit;
  if (local - clip.in < MIN_CLIP || clip.out - local < MIN_CLIP) return { project: p, id: null };
  const right: VClip = { ...clip, id: makeId(), in: local };
  const clips = [...p.clips.slice(0, index), { ...clip, out: local }, right, ...p.clips.slice(index + 1)];
  return { project: { ...p, clips }, id: right.id };
}

/** Sets a clip's start or end in file seconds, kept inside the file and at least MIN_CLIP long. */
export function trimClip(p: VProject, id: string, edge: "in" | "out", value: number): VProject {
  return { ...p, clips: p.clips.map((c) => {
    if (c.id !== id) return c;
    if (edge === "in") return { ...c, in: clamp(value, 0, c.out - MIN_CLIP) };
    // A picture has no end of file: it can be shown as long as wanted.
    const max = c.kind === "image" ? Math.max(c.length, value) : c.length;
    return { ...c, out: clamp(value, c.in + MIN_CLIP, max), length: c.kind === "image" ? Math.max(c.length, value) : c.length };
  }) };
}

export const setClip = (p: VProject, id: string, patch: Partial<Pick<VClip, "speed" | "volume" | "opacity">>): VProject => ({
  ...p,
  clips: p.clips.map((c) => c.id !== id ? c : {
    ...c,
    ...(patch.speed !== undefined ? { speed: clamp(patch.speed, SPEED_MIN, SPEED_MAX) } : {}),
    ...(patch.volume !== undefined ? { volume: clamp(patch.volume, 0, 1) } : {}),
    ...(patch.opacity !== undefined ? { opacity: clamp(patch.opacity, 0, 1) } : {}),
  }),
});

/** Adds a text box at time t, TEXT_SECONDS long (shorter if the video ends sooner, but never under a second). */
export function addText(p: VProject, t: number, text: string, makeId: () => string): { project: VProject; id: string } {
  const id = makeId();
  const len = projectLength(p);
  const start = clamp(t, 0, Math.max(0, len - 1));
  const end = Math.max(start + 1, Math.min(start + TEXT_SECONDS, len || start + TEXT_SECONDS));
  return { project: { ...p, texts: [...p.texts, { id, text, start, end }] }, id };
}

export const setText = (p: VProject, id: string, text: string): VProject => ({ ...p, texts: p.texts.map((x) => x.id === id ? { ...x, text } : x) });

/** Removes a clip or a text box. */
export const removeItem = (p: VProject, id: string): VProject => ({ ...p, clips: p.clips.filter((c) => c.id !== id), texts: p.texts.filter((x) => x.id !== id) });

/** The files the project still uses (the rest can be dropped from the device). */
export const usedMedia = (p: VProject) => new Set([...p.clips.map((c) => c.media), ...(p.music ? [p.music.media] : [])]);

/** How loud and how see-through things are at time t, with the fade in and out. */
export function fadeAt(p: VProject, t: number): number {
  if (!p.fade) return 1;
  const len = projectLength(p);
  if (len <= FADE_SECONDS * 2) return 1;
  return clamp(Math.min(t / FADE_SECONDS, (len - t) / FADE_SECONDS), 0, 1);
}

/** 0:07, 1:04, 12:30. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds + 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
/** 00:12, 01:04: the player's own time, as in the design. */
export const clock2 = (seconds: number) => clock(seconds).padStart(5, "0");

/** The ruler's marks for a timeline drawn at pps pixels a second: about one every 90 pixels, at a round step. */
export function rulerStep(pps: number): number {
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300];
  return steps.find((s) => s * pps >= 90) ?? 600;
}

/** A saved project, read back with anything broken dropped. */
export function cleanProject(raw: any): VProject {
  const p = emptyProject(typeof raw?.name === "string" && raw.name.trim() ? raw.name.slice(0, 80) : undefined);
  const num = (v: any, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  for (const c of Array.isArray(raw?.clips) ? raw.clips : []) {
    if (!c || typeof c.id !== "string" || typeof c.media !== "string") continue;
    const length = Math.max(MIN_CLIP, num(c.length, IMAGE_SECONDS));
    const inn = clamp(num(c.in, 0), 0, length - MIN_CLIP);
    p.clips.push({ id: c.id, media: c.media, name: String(c.name || "Clip").slice(0, 80), kind: c.kind === "image" ? "image" : "video", length,
      in: inn, out: clamp(num(c.out, length), inn + MIN_CLIP, length), speed: clamp(num(c.speed, 1), SPEED_MIN, SPEED_MAX),
      volume: clamp(num(c.volume, 1), 0, 1), opacity: clamp(num(c.opacity, 1), 0, 1) });
  }
  for (const x of Array.isArray(raw?.texts) ? raw.texts : []) {
    if (!x || typeof x.id !== "string") continue;
    const start = Math.max(0, num(x.start, 0));
    p.texts.push({ id: x.id, text: String(x.text ?? "").slice(0, 200), start, end: Math.max(start + 0.2, num(x.end, start + TEXT_SECONDS)) });
  }
  const m = raw?.music;
  if (m && typeof m.media === "string") p.music = { name: String(m.name || "Music").slice(0, 80), media: m.media, length: Math.max(0, num(m.length, 0)), volume: clamp(num(m.volume, 0.8), 0, 1) };
  p.fade = raw?.fade !== false;
  p.muteClips = raw?.muteClips === true;
  p.fill = raw?.fill === true;
  return p;
}
