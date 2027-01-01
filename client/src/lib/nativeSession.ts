// The sign-in, kept in the iPhone's keychain too (Todo Super App, native/arise-widgets: saveSession, readSession,
// clearSession). The web view writes its cookies and localStorage to disk only now and then, so force-closing the
// app or installing an update could lose them, and the person had to sign in again (Dec 2, 2026). The keychain
// copy brings the sign-in back before the app draws. Signing out clears it.
import { isNativeApp, nativeCall } from "@/lib/nativeApp";
import { readSessionBackup, saveSessionBackup } from "@/lib/sessionBackup";

const PLUGIN = /arise.?widgets/i;
const native = () => { try { return isNativeApp(); } catch { return false; } };

/** Saves (or, with null, clears) the keychain copy. Never waits and never fails loudly. */
export function keepNativeSession(value: string | null): void {
  if (!native()) return;
  const call = value ? nativeCall(PLUGIN, "AriseWidgets", "saveSession", { value }) : nativeCall(PLUGIN, "AriseWidgets", "clearSession");
  void call.catch(() => { /* an older build without the keychain copy: storage still works */ });
}

/** Before the app draws: when the web view lost its saved sign-in, put back the keychain's. At most `waitMs`. */
// The first start after an update can take a moment to reach the keychain, so it gets up to 2.5 seconds (was 0.8).
export async function restoreNativeSession(waitMs = 2500): Promise<void> {
  if (!native() || readSessionBackup()) return;
  try {
    const got = await Promise.race([
      nativeCall(PLUGIN, "AriseWidgets", "readSession") as Promise<{ value?: string }>,
      new Promise<null>((ok) => setTimeout(() => ok(null), waitMs)),
    ]);
    const value = got && typeof got.value === "string" ? got.value : "";
    if (value && !readSessionBackup()) saveSessionBackup(value);
  } catch { /* nothing kept: the sign-in page, as before */ }
}
