// A choice that stays put: a sort order, a view, a filter. Once picked it is remembered, with the account (so every
// phone and computer has it, lib/accountPrefs.ts), and comes back every time the screen opens, until it is changed again.
import { useCallback, useEffect, useState } from "react";
import { PREFS_CHANGED } from "./accountPrefs";

const PREFIX = "arise-choice:";

function read<T extends string>(key: string, fallback: T, allowed?: readonly T[]): T {
  try {
    const saved = localStorage.getItem(PREFIX + key);
    if (saved !== null && (!allowed || allowed.includes(saved as T))) return saved as T;
  } catch { /* storage blocked: use the default */ }
  return fallback;
}

/** Like useState for a string choice, but remembered. `allowed` keeps an old or mistyped value from coming back. */
export function useSavedChoice<T extends string>(key: string, fallback: T, allowed?: readonly T[]): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback, allowed));
  // A choice made on another device, brought in from the account while this screen is open (lib/accountPrefs.ts).
  useEffect(() => {
    const f = (e: Event) => { if ((e as CustomEvent).detail?.keys?.includes(PREFIX + key)) setValue(read(key, fallback, allowed)); };
    window.addEventListener(PREFS_CHANGED, f);
    return () => window.removeEventListener(PREFS_CHANGED, f);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(PREFIX + key, next); } catch { /* it just isn't remembered */ }
  }, [key]);
  return [value, set];
}
