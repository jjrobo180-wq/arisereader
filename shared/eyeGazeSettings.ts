// Eye gaze mode's settings: on or off, and how long a look presses (shared/eyeGazeMode.ts says what the mode is).
// Its own small file because every app reads it as it starts (client/src/lib/eyeGazeMode.ts, from App.tsx), and the
// code every app loads first stays small (tests/startup-size.test.ts); the rest of the mode loads with its screens.

export const GAZE_SPEEDS = [
  { id: "quick", label: "Quick", ms: 800 },
  { id: "normal", label: "Normal", ms: 1200 },
  { id: "slow", label: "Slow", ms: 2000 },
] as const;
export type GazeSpeed = (typeof GAZE_SPEEDS)[number]["id"];

export type EyeGazeSettings = { on: boolean; speed: GazeSpeed };
export const EYE_GAZE_OFF: EyeGazeSettings = { on: false, speed: "normal" };

/** Settings read back from storage; anything odd falls back to off and Normal. */
export function cleanGazeSettings(raw: unknown, onByDefault = false): EyeGazeSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const speed = GAZE_SPEEDS.some((s) => s.id === r.speed) ? (r.speed as GazeSpeed) : "normal";
  return { on: typeof r.on === "boolean" ? r.on : onByDefault, speed };
}

export const dwellMs = (s: EyeGazeSettings) => (GAZE_SPEEDS.find((x) => x.id === s.speed) ?? GAZE_SPEEDS[1]).ms;
/** "Keep going" after a pause needs a longer look, so it isn't pressed by accident. */
export const resumeMs = (s: EyeGazeSettings) => Math.round(dwellMs(s) * 1.5);
