// The call you're in (Arise Chat's video and voice calls, components/TeamCall.tsx), held for the whole app rather than
// by the chat it started in, so it keeps going when you leave Messages or switch hubs (the owner, Dec 12, 2026: "make
// sure a call is in session pop up stays with them through the arisetodo app and allows them to also go back directly
// to the call"). components/CallHost.tsx shows it: the full call screen, or, shrunk, a bar that follows you about.
import { useSyncExternalStore } from "react";

export type ActiveCall = {
  conv: string; title: string; token: string | null; me: { id: number; name: string }; video: boolean; isDm: boolean;
  /** True while you're elsewhere in the app with the call still going (the bar shows instead of the call screen). */
  small: boolean;
  startedAt: number;
  /** The chat that started it hears how it ended (a note to show, its messages to fetch again), if it's still open. */
  onEnded?: (why?: string) => void;
};
export type CallStart = Omit<ActiveCall, "small" | "startedAt">;

let current: ActiveCall | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const activeCall = (): ActiveCall | null => current;
export const useActiveCall = (): ActiveCall | null => useSyncExternalStore(subscribe, activeCall, () => null);

/** Opens the call screen for this chat. Already in this chat's call: back to it. In another chat's call: that one
 *  comes back instead (one call at a time) and this returns false. */
export function startCall(c: CallStart): boolean {
  if (current && current.conv !== c.conv) { showCall(); return false; }
  current = current ? { ...current, small: false, onEnded: c.onEnded ?? current.onEnded } : { ...c, small: false, startedAt: Date.now() };
  emit();
  return true;
}

/** Keeps the call going and steps away from its screen (the bar shows). */
export function shrinkCall(): void {
  if (!current || current.small) return;
  current = { ...current, small: true };
  emit();
}

/** Back to the full call screen. */
export function showCall(): void {
  if (!current || !current.small) return;
  current = { ...current, small: false };
  emit();
}

/** The call is over (hung up here, or it ended). Taking the call screen away also leaves the call (TeamCall). */
export function endCall(why?: string): void {
  const c = current;
  if (!c) return;
  current = null;
  emit();
  c.onEnded?.(why);
}
