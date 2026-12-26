// When this device's storage is full, make room instead of quietly not saving.
// An iPhone gives the app about 5 MB of local storage, and the app keeps a copy of each plugin's data there
// (lib/cloudDocs.ts, "arise-app-data:…") to open fast and with no signal. With many plugins it fills up, and then
// every small save failed without a word: the owner's Plugins menu groups never stayed open (Dec 8, 2026), since
// "this group is open" couldn't be kept. Now a save that doesn't fit first removes those plugin copies (biggest
// first) that the server has in full, so they're simply fetched again when the plugin opens. A copy with changes
// not yet sent ("unsent") is never removed.

const REFETCHABLE = /^arise-app-data:/;

type Area = { length: number; key(i: number): string | null; getItem(k: string): string | null; removeItem(k: string): void };

/** The plugin copies that can go to make room, biggest first, never `keep` and never one with unsent changes. */
export function roomToFree(area: Area, keep: string): string[] {
  const found: { k: string; n: number }[] = [];
  for (let i = 0; i < area.length; i++) {
    const k = area.key(i);
    if (!k || k === keep || !REFETCHABLE.test(k)) continue;
    const v = area.getItem(k) ?? "";
    if (/"unsent"\s*:\s*true/.test(v)) continue;
    found.push({ k, n: v.length });
  }
  return found.sort((a, b) => b.n - a.n).map((x) => x.k);
}

/** Runs `save`; if the storage is full, removes plugin copies one at a time (biggest first) and tries again.
 *  Throws the first error if there's nothing left to remove. */
export function saveWithRoom(area: Area, key: string, save: () => void): void {
  try { save(); return; } catch (first) {
    for (const k of roomToFree(area, key)) {
      try { area.removeItem(k); } catch { /* go on */ }
      try { save(); return; } catch { /* still too big: free the next one */ }
    }
    throw first;
  }
}

/** Every localStorage save in the app makes room when it has to. Once, at start (main.tsx). */
export function installRoomyStorage(): void {
  try {
    const proto = Storage.prototype as Storage & { __roomy?: boolean };
    if (proto.__roomy) return;
    proto.__roomy = true;
    const setItem = proto.setItem;
    proto.setItem = function (this: Storage, key: string, value: string) {
      let local: Storage | null = null;
      try { local = window.localStorage; } catch { /* storage off */ }
      if (this !== local) return setItem.call(this, key, value);
      saveWithRoom(this, String(key), () => setItem.call(this, key, value));
    };
  } catch { /* no Storage here */ }
}
