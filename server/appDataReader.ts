// A premium plugin's saved data, read on the server by something other than /api/app-data (the Kindle pages read the
// Kindle Fridge Screen plugin's settings and notes). server/userDocs.ts gives its store here when it starts.
let reader: ((userId: number, app: string) => Promise<string | null>) | null = null;

export function setAppDataReader(fn: (userId: number, app: string) => Promise<string | null>): void { reader = fn; }

/** The plugin's data (what it saved as `data`), or null when there's none or it can't be read. */
export async function readAppDataFor(userId: number, app: string): Promise<unknown> {
  if (!reader || !Number.isInteger(userId) || userId <= 0 || !/^[a-z0-9-]{2,60}$/.test(app)) return null;
  try { const raw = await reader(userId, app); return raw ? JSON.parse(raw).data ?? null : null; } catch { return null; }
}
