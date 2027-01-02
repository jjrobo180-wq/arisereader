// The sleep sounds of Night Clock (shared/sleepMix.ts): each one synthesized on the device from noise, filters,
// and gentle oscillators, played together at their own volumes with automatic headroom scaling so large mixes stay warm.
import type { SleepMix, SleepSound } from "@shared/sleepMix";

type Voice = { gain: GainNode; stop: () => void };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const voices = new Map<SleepSound, Voice>();
let thunderTimer: number | null = null;
let crackleTimer: number | null = null;

function ac(): AudioContext {
  if (!ctx) {
    const Ctor: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
  }
  return ctx;
}

type NoiseKind = "white" | "pink" | "brown";
function noiseBuffer(a: AudioContext, kind: NoiseKind): AudioBuffer {
  const len = Math.floor(a.sampleRate * 6);
  const b = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let last = 0;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const n = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + n * 0.09) / 1.018;
        d[i] = Math.max(-1, Math.min(1, last * 3.4));
      } else if (kind === "pink") {
        b0 = 0.99886 * b0 + n * 0.0555179;
        b1 = 0.99332 * b1 + n * 0.0750759;
        b2 = 0.96900 * b2 + n * 0.1538520;
        b3 = 0.86650 * b3 + n * 0.3104856;
        b4 = 0.55000 * b4 + n * 0.5329522;
        b5 = -0.7616 * b5 - n * 0.0168980;
        d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + n * 0.5362) * 0.11));
        b6 = n * 0.115926;
      } else {
        d[i] = n * 0.5;
      }
    }
  }
  return b;
}

function make(id: SleepSound): Voice {
  const a = ac();
  const out = a.createGain();
  out.gain.value = 0;
  out.connect(master!);
  const src = (kind: NoiseKind) => { const s = a.createBufferSource(); s.buffer = noiseBuffer(a, kind); s.loop = true; return s; };
  const filt = (type: BiquadFilterType, hz: number, q = 0.7) => { const f = a.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f; };
  const lfo = (hz: number, depth: number, target: AudioParam) => { const o = a.createOscillator(); o.frequency.value = hz; const g = a.createGain(); g.gain.value = depth; o.connect(g).connect(target); o.start(); return o; };
  const started: AudioScheduledSourceNode[] = [];

  if (id === "rain") {
    const s = src("white");
    s.connect(filt("highpass", 500)).connect(filt("lowpass", 7000)).connect(out);
    started.push(s);
  } else if (id === "ocean") {
    const swell = a.createGain(); swell.gain.value = 0.6;
    const s = src("brown");
    s.connect(filt("lowpass", 650)).connect(swell).connect(out);
    started.push(s, lfo(0.08, 0.5, swell.gain));
  } else if (id === "fan") {
    const s = src("brown");
    s.connect(filt("lowpass", 900)).connect(filt("highpass", 80)).connect(out);
    const hum = a.createOscillator(); hum.frequency.value = 58;
    const hg = a.createGain(); hg.gain.value = 0.02;
    hum.connect(hg).connect(out);
    started.push(s, hum);
  } else if (id === "forest") {
    const f = filt("bandpass", 2200, 0.6);
    const g = a.createGain(); g.gain.value = 0.5;
    const s = src("white");
    s.connect(f).connect(g).connect(out);
    started.push(s, lfo(0.07, 900, f.frequency), lfo(0.11, 0.2, g.gain));
  } else if (id === "brown") {
    const s = src("brown");
    s.connect(filt("lowpass", 420)).connect(out);
    started.push(s);
  } else if (id === "pink") {
    const s = src("pink");
    s.connect(filt("lowpass", 4200)).connect(out);
    started.push(s);
  } else if (id === "white") {
    const s = src("white");
    s.connect(filt("lowpass", 9500)).connect(out);
    started.push(s);
  } else if (id === "fire") {
    const s = src("brown");
    const g = a.createGain(); g.gain.value = 0.6;
    s.connect(filt("lowpass", 340)).connect(g).connect(out);
    started.push(s, lfo(0.18, 0.14, g.gain));
  } else if (id === "river") {
    const f1 = filt("bandpass", 900, 0.8);
    const f2 = filt("bandpass", 2400, 1.1);
    const s1 = src("pink");
    const s2 = src("white");
    const g2 = a.createGain(); g2.gain.value = 0.3;
    s1.connect(f1).connect(out);
    s2.connect(f2).connect(g2).connect(out);
    started.push(s1, s2, lfo(0.23, 260, f1.frequency), lfo(0.31, 450, f2.frequency));
  } else if (id === "wind") {
    const f = filt("bandpass", 480, 1.8);
    const g = a.createGain(); g.gain.value = 0.55;
    const s = src("pink");
    s.connect(f).connect(g).connect(out);
    started.push(s, lfo(0.06, 260, f.frequency), lfo(0.09, 0.25, g.gain));
  } else if (id === "crickets") {
    const chirpGain = a.createGain(); chirpGain.gain.value = 0;
    const env = a.createOscillator(); env.frequency.value = 3.2;
    const envDepth = a.createGain(); envDepth.gain.value = 0.04;
    env.connect(envDepth).connect(chirpGain.gain);
    const o1 = a.createOscillator(); o1.type = "sine"; o1.frequency.value = 4150;
    const o2 = a.createOscillator(); o2.type = "sine"; o2.frequency.value = 4320;
    o1.connect(chirpGain); o2.connect(chirpGain);
    chirpGain.connect(filt("highpass", 3200)).connect(out);
    started.push(o1, o2, env);
  } else if (id === "train") {
    const s = src("brown");
    const g = a.createGain(); g.gain.value = 0.55;
    s.connect(filt("lowpass", 280)).connect(g).connect(out);
    started.push(s, lfo(1.35, 0.22, g.gain));
  } else if (id === "cabin") {
    const s = src("pink");
    const hum = a.createOscillator(); hum.frequency.value = 92;
    const hg = a.createGain(); hg.gain.value = 0.03;
    s.connect(filt("bandpass", 260, 0.5)).connect(out);
    hum.connect(hg).connect(out);
    started.push(s, hum);
  } else if (id === "ac") {
    const s = src("pink");
    s.connect(filt("highpass", 140)).connect(filt("lowpass", 1600)).connect(out);
    const hum = a.createOscillator(); hum.frequency.value = 60;
    const hg = a.createGain(); hg.gain.value = 0.015;
    hum.connect(hg).connect(out);
    started.push(s, hum);
  } else if (id === "bowl") {
    const g = a.createGain(); g.gain.value = 0.14;
    g.connect(out);
    for (const [hz, amp] of [[216, 0.55], [432, 0.25], [648, 0.12]] as const) {
      const o = a.createOscillator(); o.type = "sine"; o.frequency.value = hz;
      const og = a.createGain(); og.gain.value = amp;
      o.connect(og).connect(g);
      started.push(o);
    }
    started.push(lfo(0.09, 0.05, g.gain));
  } else {
    // thunder bed
    const s = src("brown");
    const g = a.createGain(); g.gain.value = 0.35;
    s.connect(filt("lowpass", 300)).connect(g).connect(out);
    started.push(s);
  }

  started.forEach((x) => { try { x.start(); } catch { /* an LFO already started */ } });
  return {
    gain: out,
    stop: () => {
      started.forEach((x) => { try { x.stop(); x.disconnect(); } catch { /* gone */ } });
      out.disconnect();
    },
  };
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

/** Soft wood pop/crackle bursts while Campfire is in the mix. */
function firePop() {
  const a = ctx, v = voices.get("fire"); if (!a || !v) return;
  const len = Math.floor(a.sampleRate * 0.035), b = a.createBuffer(1, len, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
  const s = a.createBufferSource(); s.buffer = b;
  const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1400 + Math.random() * 2200; f.Q.value = 2;
  const g = a.createGain(); g.gain.value = 0.2 + Math.random() * 0.35;
  s.connect(f).connect(g).connect(v.gain); s.start(); s.stop(a.currentTime + 0.04);
}

const GAIN_SCALE: Partial<Record<SleepSound, number>> = {
  rain: 0.55,
  forest: 0.6,
  white: 0.32,
  pink: 0.52,
  crickets: 0.55,
  bowl: 0.72,
  river: 0.58,
  wind: 0.62,
};

/** Plays the mix: sounds added fade in, removed ones fade out, the rest move to their new volume. */
export async function playMix(mix: SleepMix) {
  const a = ac(); try { await a.resume(); } catch { /* the next tap */ }
  const now = a.currentTime;
  const entries = Object.entries(mix) as [SleepSound, number][];
  // Smooth headroom scaling so layering 4, 6, or 10+ sounds stays warm without clipping.
  if (master) master.gain.setTargetAtTime(Math.min(0.9, 1.35 / Math.sqrt(Math.max(1, entries.length))), now, 0.25);

  for (const [id, v] of Array.from(voices.entries())) {
    if (mix[id] === undefined) {
      v.gain.gain.setTargetAtTime(0, now, 0.4);
      window.setTimeout(() => v.stop(), 2500);
      voices.delete(id);
    }
  }
  for (const [id, vol] of entries) {
    let v = voices.get(id); if (!v) { v = make(id); voices.set(id, v); }
    v.gain.gain.setTargetAtTime((vol / 100) * (GAIN_SCALE[id] ?? 0.8), now, 0.35);
  }
  if (mix.thunder !== undefined && thunderTimer === null) {
    const loop = () => { rumble(); thunderTimer = window.setTimeout(loop, 20_000 + Math.random() * 30_000); };
    thunderTimer = window.setTimeout(loop, 6000);
  }
  if (mix.thunder === undefined && thunderTimer !== null) {
    window.clearTimeout(thunderTimer); thunderTimer = null;
  }
  if (mix.fire !== undefined && crackleTimer === null) {
    const loop = () => { firePop(); crackleTimer = window.setTimeout(loop, 140 + Math.random() * 720); };
    crackleTimer = window.setTimeout(loop, 260);
  }
  if (mix.fire === undefined && crackleTimer !== null) {
    window.clearTimeout(crackleTimer); crackleTimer = null;
  }
}

/** Fades everything out over `secs`, then stops. */
export function stopMix(secs = 1.5) {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const v of Array.from(voices.values())) v.gain.gain.setTargetAtTime(0, now, secs / 3);
  if (thunderTimer !== null) { window.clearTimeout(thunderTimer); thunderTimer = null; }
  if (crackleTimer !== null) { window.clearTimeout(crackleTimer); crackleTimer = null; }
  const old = Array.from(voices.values()); voices.clear();
  window.setTimeout(() => old.forEach((v) => v.stop()), secs * 1000 + 800);
}

export const mixPlaying = () => voices.size > 0;
