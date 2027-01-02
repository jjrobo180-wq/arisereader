// Night Clock & Sleep Sounds, layout C (the owner's pick, Dec 31, 2026; expanded Jan 1, 2027): sleep sounds you mix
// freely together, each at its own volume, with a timer that fades them out. This is the plain logic; the sound is
// made on the device (client/src/lib/sleepMixer.ts).
export type SleepSound =
  | "rain" | "ocean" | "fan" | "forest" | "brown" | "thunder"
  | "pink" | "white" | "fire" | "river" | "wind" | "crickets"
  | "train" | "cabin" | "ac" | "bowl";
export const SLEEP_SOUNDS: readonly { id: SleepSound; label: string }[] = [
  { id: "rain", label: "Rain" },
  { id: "ocean", label: "Ocean" },
  { id: "fan", label: "Box fan" },
  { id: "forest", label: "Forest" },
  { id: "brown", label: "Brown noise" },
  { id: "thunder", label: "Thunder" },
  { id: "pink", label: "Pink noise" },
  { id: "white", label: "White noise" },
  { id: "fire", label: "Campfire" },
  { id: "river", label: "River" },
  { id: "wind", label: "Wind" },
  { id: "crickets", label: "Crickets" },
  { id: "train", label: "Train" },
  { id: "cabin", label: "Airplane" },
  { id: "ac", label: "Air conditioner" },
  { id: "bowl", label: "Singing bowl" },
];
export const MAX_MIX = SLEEP_SOUNDS.length;
export type SleepMix = Partial<Record<SleepSound, number>>;
export const SLEEP_TIMERS = [15, 30, 45, 60, 90, 0] as const;

/** Turns a sound on (at 60%) or off. Returns `full` only if the mix is already at MAX_MIX. */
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
