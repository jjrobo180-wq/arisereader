// Night Clock & Sleep Sounds, layout C (the owner's pick, Dec 31, 2026): sleep sounds you mix, up to three at once,
// each at its own volume, with a timer that fades them out. This is the plain logic; the sound is made on the device
// (client/src/lib/sleepMixer.ts).
export type SleepSound = "rain" | "ocean" | "fan" | "forest" | "brown" | "thunder";
export const SLEEP_SOUNDS: readonly { id: SleepSound; label: string }[] = [
  { id: "rain", label: "Rain" }, { id: "ocean", label: "Ocean" }, { id: "fan", label: "Box fan" },
  { id: "forest", label: "Forest" }, { id: "brown", label: "Brown noise" }, { id: "thunder", label: "Thunder" },
];
export const MAX_MIX = 3;
export type SleepMix = Partial<Record<SleepSound, number>>;
export const SLEEP_TIMERS = [15, 30, 45, 60, 90, 0] as const;

/** Turns a sound on (at 60%) or off. A fourth sound replaces none: it's refused, and `full` says so. */
export function toggleSound(mix: SleepMix, id: SleepSound): { mix: SleepMix; full: boolean } {
  if (mix[id] !== undefined) { const { [id]: _drop, ...rest } = mix; return { mix: rest, full: false }; }
  if (Object.keys(mix).length >= MAX_MIX) return { mix, full: true };
  return { mix: { ...mix, [id]: 60 }, full: false };
}
export function cleanMix(raw: unknown): SleepMix {
  const out: SleepMix = {};
  if (!raw || typeof raw !== "object") return out;
  for (const s of SLEEP_SOUNDS) { const v = Number((raw as any)[s.id]); if (Number.isFinite(v) && v >= 0 && v <= 100 && Object.keys(out).length < MAX_MIX) out[s.id] = Math.round(v); }
  return out;
}
/** "Rain + Box fan", for what's playing. */
export const mixName = (mix: SleepMix) => SLEEP_SOUNDS.filter((s) => mix[s.id] !== undefined).map((s) => s.label).join(" + ");
/** "stops in 38 min", or "" with no timer. */
export function stopsIn(endsAt: number | null, now = Date.now()): string {
  if (!endsAt) return "";
  const m = Math.max(0, Math.ceil((endsAt - now) / 60_000));
  return m >= 60 ? `stops in ${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `stops in ${m} min`;
}
