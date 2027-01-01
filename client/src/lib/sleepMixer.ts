// The sleep sounds of Night Clock (shared/sleepMix.ts): each one made on the device from noise and filters, played
// together, each at its own volume, faded in and out. One AudioContext for all of them.
import type { SleepMix, SleepSound } from "@shared/sleepMix";

type Voice = { gain: GainNode; stop: () => void };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const voices = new Map<SleepSound, Voice>();
let thunderTimer: number | null = null;

function ac(): AudioContext {
  if (!ctx) {
    const Ctor: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
    ctx = new Ctor(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  }
  return ctx;
}
function noiseBuffer(a: AudioContext, brown: boolean): AudioBuffer {
  const len = Math.floor(a.sampleRate * 6), b = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let last = 0; for (let i = 0; i < len; i++) { const n = Math.random() * 2 - 1; if (brown) { last = (last + n * 0.09) / 1.018; d[i] = Math.max(-1, Math.min(1, last * 3.4)); } else d[i] = n * 0.5; } }
  return b;
}
function make(id: SleepSound): Voice {
  const a = ac(), out = a.createGain(); out.gain.value = 0; out.connect(master!);
  const src = (brown: boolean) => { const s = a.createBufferSource(); s.buffer = noiseBuffer(a, brown); s.loop = true; return s; };
  const filt = (type: BiquadFilterType, hz: number, q = 0.7) => { const f = a.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
  const lfo = (hz: number, depth: number, target: AudioParam) => { const o = a.createOscillator(); o.frequency.value = hz; const g = a.createGain(); g.gain.value = depth; o.connect(g).connect(target); o.start(); return o; };
  const started: AudioScheduledSourceNode[] = [];
  if (id === "rain") { const s = src(false); s.connect(filt("highpass", 500)).connect(filt("lowpass", 7000)).connect(out); started.push(s); }
  else if (id === "ocean") { const swell = a.createGain(); swell.gain.value = 0.6; const s = src(true); s.connect(filt("lowpass", 650)).connect(swell).connect(out); started.push(s, lfo(0.08, 0.5, swell.gain)); }
  else if (id === "fan") { const s = src(true); s.connect(filt("lowpass", 900)).connect(filt("highpass", 80)).connect(out); const hum = a.createOscillator(); hum.frequency.value = 58; const hg = a.createGain(); hg.gain.value = 0.02; hum.connect(hg).connect(out); started.push(s, hum); }
  else if (id === "forest") { const f = filt("bandpass", 2200, 0.6); const g = a.createGain(); g.gain.value = 0.5; const s = src(false); s.connect(f).connect(g).connect(out); started.push(s, lfo(0.07, 900, f.frequency), lfo(0.11, 0.2, g.gain)); }
  else if (id === "brown") { const s = src(true); s.connect(filt("lowpass", 420)).connect(out); started.push(s); }
  else { const s = src(true); const g = a.createGain(); g.gain.value = 0.35; s.connect(filt("lowpass", 300)).connect(g).connect(out); started.push(s); }
  started.forEach((x) => { try { x.start(); } catch { /* an LFO already started */ } });
  return { gain: out, stop: () => { started.forEach((x) => { try { x.stop(); x.disconnect(); } catch { /* gone */ } }); out.disconnect(); } };
}
/** A distant roll of thunder every 20 to 50 seconds while Thunder is in the mix. */
function rumble() {
  const a = ctx, v = voices.get("thunder"); if (!a || !v) return;
  const len = Math.floor(a.sampleRate * 4), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0); let low = 0;
  for (let i = 0; i < len; i++) { low = (low + (Math.random() * 2 - 1) * 0.085) / 1.018; d[i] = Math.max(-1, Math.min(1, low * 3)); }
  const s = a.createBufferSource(); s.buffer = b; const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 110; const g = a.createGain(), t = a.currentTime;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.4, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.9);
  s.connect(f).connect(g).connect(v.gain); s.start(t); s.stop(t + 4);
}
/** Plays the mix: sounds added fade in, removed ones fade out, the rest move to their new volume. */
export async function playMix(mix: SleepMix) {
  const a = ac(); try { await a.resume(); } catch { /* the next tap */ }
  const now = a.currentTime;
  for (const [id, v] of Array.from(voices.entries())) if (mix[id] === undefined) { v.gain.gain.setTargetAtTime(0, now, 0.4); window.setTimeout(() => v.stop(), 2500); voices.delete(id); }
  for (const [id, vol] of Object.entries(mix) as [SleepSound, number][]) {
    let v = voices.get(id); if (!v) { v = make(id); voices.set(id, v); }
    v.gain.gain.setTargetAtTime((vol / 100) * (id === "rain" ? 0.55 : id === "forest" ? 0.6 : 0.8), now, 0.35);
  }
  if (mix.thunder !== undefined && thunderTimer === null) { const loop = () => { rumble(); thunderTimer = window.setTimeout(loop, 20_000 + Math.random() * 30_000); }; thunderTimer = window.setTimeout(loop, 6000); }
  if (mix.thunder === undefined && thunderTimer !== null) { window.clearTimeout(thunderTimer); thunderTimer = null; }
}
/** Fades everything out over `secs`, then stops. */
export function stopMix(secs = 1.5) {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const v of Array.from(voices.values())) v.gain.gain.setTargetAtTime(0, now, secs / 3);
  if (thunderTimer !== null) { window.clearTimeout(thunderTimer); thunderTimer = null; }
  const old = Array.from(voices.values()); voices.clear();
  window.setTimeout(() => old.forEach((v) => v.stop()), secs * 1000 + 800);
}
export const mixPlaying = () => voices.size > 0;
