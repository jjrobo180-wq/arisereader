import { useEffect } from "react";
import { READER_HANDOFF_KEY, opensReader, readerAddedKey, shouldAddReader, type HandoffHub } from "@shared/readerHandoff";

/** Arise Reader comes with a teacher, admin or parent account: the hub adds its Reader plugin once, and again each
 *  time they arrive from arisereader.com (shared/readerHandoff.ts). It isn't one of Free's 3 (shared/todoPlan.ts).
 *  Arriving from arisereader.com also opens it, inside the hub (the owner, Dec 22, 2026: "make sure it opens up the
 *  plugin once logged in from arisereader"). */
export function useReaderAutoAdd(ready: boolean, user: { id?: number | string; role?: string | null; isAdmin?: boolean | null } | null | undefined, hub: HandoffHub, installed: boolean, add: () => void, open?: () => void) {
  useEffect(() => {
    if (!ready || !user || user.id == null) return;
    const key = readerAddedKey(hub, user.id);
    let addedBefore = false, fromReader = false;
    try {
      addedBefore = !!localStorage.getItem(key);
      fromReader = sessionStorage.getItem(READER_HANDOFF_KEY) === hub;
    } catch { /* storage off: added if it isn't there */ }
    if (shouldAddReader({ user, installed, addedBefore, fromReader })) add();
    if (fromReader && opensReader(user)) open?.();
    try {
      if (installed || shouldAddReader({ user, installed, addedBefore, fromReader })) localStorage.setItem(key, "1");
      if (fromReader) sessionStorage.removeItem(READER_HANDOFF_KEY);
    } catch { /* asked again next time */ }
  }, [ready, user?.id, user?.role, user?.isAdmin, hub, installed]); // eslint-disable-line react-hooks/exhaustive-deps
}
