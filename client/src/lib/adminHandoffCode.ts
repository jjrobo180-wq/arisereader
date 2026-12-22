// The one-use sign-in code from arisereader.com (#/admin-handoff?code=…&to=…&tab=…), read the moment the app starts.
// The loading screen that redeems it (components/AdminDomainHandoff.tsx) loads a moment later, and by then the address
// can have moved on, or the screen can have been mounted twice: either way the code is kept here (Dec 22, 2026: the
// owner saw "This sign-in link is missing or expired" right after signing in on arisereader.com).
// Imported by App.tsx, so it runs at startup; kept tiny for that reason.
export type AdminHandoffStart = { code: string; tab: string; to: "work" | "life" | null };

function read(hash: string): AdminHandoffStart | null {
  if (!/^#\/admin-handoff(?:[?/]|$)/.test(hash)) return null;
  const code = hash.match(/[?&]code=([a-f0-9]{64})(?:&|$)/)?.[1] || "";
  if (!code) return null;
  return { code, tab: hash.match(/[?&]tab=([a-z0-9-]{1,24})(?:&|$)/)?.[1] || "", to: (hash.match(/[?&]to=(work|life)(?:&|$)/)?.[1] as "work" | "life" | undefined) ?? null };
}

let atStart: AdminHandoffStart | null = null;
try { atStart = typeof window === "undefined" ? null : read(window.location.hash); } catch { atStart = null; }

/** The code in the address now, or the one the app started with. */
export function adminHandoffCode(hash: string): AdminHandoffStart | null {
  return read(hash) ?? atStart;
}
export const readAdminHandoff = read;
