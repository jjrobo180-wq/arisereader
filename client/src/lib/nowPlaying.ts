// What's playing, for the Now Playing bar (components/hub-pieces/NowPlayingBar.tsx) on every page of the hub. See
// shared/hubMultitask.ts. Any plugin that plays audio is covered without wiring each player: the first time any
// audio starts (HTMLMediaElement.play, which every player in the app goes through, attached to the page or not) while
// a plugin that plays audio is the one open, and it turns out to be long (a stream, or 45 seconds or more) and not
// muted, it becomes what's playing, with the plugin it came from. The words and picture are the ones the player gives
// the phone's lock screen (navigator.mediaSession.metadata), so they match it.
// The hub keeps that plugin open, hidden, while the person uses other plugins (pages/AriseTodo.tsx), so the sound
// goes on, until the person closes the bar.
import { useSyncExternalStore } from "react";
import { isListening, playsAudio } from "@shared/hubMultitask";

export type NowPlayingState = {
  /** The plugin it plays in, and its name. */
  section: string; name: string;
  title: string; sub: string; art: string;
  playing: boolean; live: boolean; position: number; duration: number;
};

let here: { section: string; name: string } = { section: "", name: "" };
let el: HTMLMediaElement | null = null;
let state: NowPlayingState | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

function metadata(): { title: string; sub: string; art: string } {
  try {
    const m = typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession.metadata : null;
    if (m) return { title: m.title || "", sub: [m.artist, m.album].filter(Boolean)[0] || "", art: m.artwork?.[0]?.src || "" };
  } catch { /* not supported */ }
  return { title: "", sub: "", art: "" };
}

function read(): void {
  if (!el || !state) return;
  const m = metadata();
  const live = !Number.isFinite(el.duration);
  const next: NowPlayingState = { ...state, title: m.title || state.title || state.name, sub: m.sub || state.sub || "", art: m.art || state.art,
    playing: !el.paused && !el.ended, live, position: el.currentTime || 0, duration: live ? 0 : el.duration || 0 };
  if (next.title !== state.title || next.sub !== state.sub || next.art !== state.art || next.playing !== state.playing || next.live !== state.live
    || Math.floor(next.position) !== Math.floor(state.position) || Math.floor(next.duration) !== Math.floor(state.duration)) { state = next; emit(); }
}
const EVENTS = ["play", "playing", "pause", "ended", "timeupdate", "durationchange", "loadedmetadata"] as const;

function adopt(media: HTMLMediaElement, from: { section: string; name: string }) {
  if (el === media) { read(); return; }
  if (el) for (const e of EVENTS) el.removeEventListener(e, read);
  el = media;
  for (const e of EVENTS) el.addEventListener(e, read);
  state = { section: from.section, name: from.name, title: "", sub: "", art: "", playing: true, live: false, position: 0, duration: 0 };
  read();
  emit();
}

let installed = false;
/** Watches every player in the app (once). */
export function installNowPlaying() {
  if (installed || typeof HTMLMediaElement === "undefined") return;
  installed = true;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement, ...args: []) {
    const result = play.apply(this, args);
    try {
      // Started from the plugin that's open, or (another plugin open) by the one playing hidden, like its next episode.
      const from = playsAudio(here.section) ? { ...here } : state ? { section: state.section, name: state.name } : { ...here };
      if (el === this) read();
      else if (playsAudio(from.section)) {
        const media = this;
        const check = () => { if (!media.muted && media.volume > 0 && isListening(media.duration)) adopt(media, from); };
        // Now if it already has its length, and again once it's really playing (adopting twice is harmless).
        if (media.readyState >= 1) check();
        media.addEventListener("playing", check, { once: true });
      }
    } catch { /* never in the way of the sound */ }
    return result;
  };
}

/** The hub says which plugin is open now (its section id and name). */
export function setNowPlayingPlace(section: string, name: string) { here = { section, name }; }

export const nowPlaying = (): NowPlayingState | null => state;
export function useNowPlaying(): NowPlayingState | null {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => state, () => null);
}

export function nowPlayingToggle() { if (!el) return; if (el.paused) el.play().catch(() => {}); else el.pause(); }
/** Back or ahead by d seconds (not on a live stream). */
export function nowPlayingSkip(d: number) {
  if (!el || !Number.isFinite(el.duration)) return;
  try { el.currentTime = Math.max(0, Math.min(el.duration - 1, el.currentTime + d)); } catch { /* not seekable */ }
}
/** Close the bar: the sound stops, and the hub lets the plugin close (unless it's the one open). */
export function closeNowPlaying() {
  if (el) { try { el.pause(); } catch { /* gone */ } for (const e of EVENTS) el.removeEventListener(e, read); }
  el = null; state = null; emit();
}
/** The plugin it came from went away (closed, or the hub changed): forget it without touching the sound. */
export function forgetNowPlaying(section: string) { if (state?.section === section) { if (el) for (const e of EVENTS) el.removeEventListener(e, read); el = null; state = null; emit(); } }
