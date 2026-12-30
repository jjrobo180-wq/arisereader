// Eye gaze mode's setting on this device (shared/eyeGazeMode.ts says what the mode is). Kept per signed-in person,
// so a shared classroom iPad keeps each reader's choice. On by default for an eye gaze account.
import { useEffect, useState } from "react";
import { cleanGazeSettings, type EyeGazeSettings } from "@shared/eyeGazeSettings";

const EVENT = "arise-eye-gaze";
export const OPEN_GAZE_SETTINGS = "arise-eye-gaze-settings";
const key = (uid: unknown) => `arise-eye-gaze:${uid ?? "guest"}`;

export function readGaze(uid: unknown, onByDefault = false): EyeGazeSettings {
  try { return cleanGazeSettings(JSON.parse(localStorage.getItem(key(uid)) || "null"), onByDefault); }
  catch { return cleanGazeSettings(null, onByDefault); }
}

export function saveGaze(uid: unknown, s: EyeGazeSettings) {
  try { localStorage.setItem(key(uid), JSON.stringify(s)); } catch { /* kept for this visit only */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: s }));
}

/** The setting, kept up to date when it changes anywhere on the page. */
export function useEyeGaze(uid: unknown, onByDefault = false): [EyeGazeSettings, (s: EyeGazeSettings) => void] {
  const [s, setS] = useState(() => readGaze(uid, onByDefault));
  useEffect(() => {
    setS(readGaze(uid, onByDefault));
    const on = (e: Event) => setS((e as CustomEvent<EyeGazeSettings>).detail ?? readGaze(uid, onByDefault));
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [uid, onByDefault]);
  return [s, (next) => saveGaze(uid, next)];
}

/** Opens eye gaze mode's settings (the Library's menu calls this). */
export const openGazeSettings = () => window.dispatchEvent(new Event(OPEN_GAZE_SETTINGS));
