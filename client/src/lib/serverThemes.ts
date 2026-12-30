// Themes made on the server (shared/serverThemes.ts), for every hub: kept on the device so a hub opens in its theme
// at once (also offline), then fetched again when a hub opens (at most every 2 minutes). New ones need no app update.
import { useSyncExternalStore } from "react";
import { API_BASE } from "@/lib/queryClient";
import { setServerThemes } from "@shared/appThemes";
import { cleanServerThemes, type ServerTheme } from "@shared/serverThemes";

const KEY = "arise-server-themes-v1";
let list: ServerTheme[] = (() => { try { return cleanServerThemes(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return []; } })();
setServerThemes(list);
let version = 0, fetchedAt = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((f) => f()); };

/** Puts a new list in place (from the server, or after the admin saves). */
export function setThemeList(next: ServerTheme[]): void {
  list = cleanServerThemes(next);
  setServerThemes(list);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* full or private */ }
  emit();
}
export function refreshServerThemes(force = false): void {
  if (!force && Date.now() - fetchedAt < 120_000) return;
  fetchedAt = Date.now();
  fetch(`${API_BASE}/api/themes`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((b) => {
    if (b && Array.isArray(b.themes) && JSON.stringify(b.themes) !== JSON.stringify(list)) setThemeList(b.themes);
  }).catch(() => {});
}
/** The server themes as the admin keeps them (hidden ones too), and a number that changes when they do. */
export function useServerThemes(): { themes: ServerTheme[]; version: number } {
  const v = useSyncExternalStore((f) => { listeners.add(f); refreshServerThemes(); return () => listeners.delete(f); }, () => version, () => version);
  return { themes: list, version: v };
}
