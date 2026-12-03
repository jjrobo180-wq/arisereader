// Organizing files in Arise Docs, Sheets and Slides (Dec 2, 2026, from Arise Notes): folders, pinned files,
// a colour on a file, and the list grouped by date (Pinned, Today, Yesterday, Previous 7 Days, Previous 30 Days,
// then by month), like Arise Notes and Apple Notes. Folders live in the account (server/userDocs.ts).

export type DocFolder = { id: string; name: string };

/** A colour to mark a file with (its name → the colour shown). */
export const DOC_COLORS: Record<string, string> = {
  red: "#ef4444", orange: "#f97316", yellow: "#eab308", green: "#22c55e", blue: "#3b82f6", purple: "#8b5cf6", pink: "#ec4899", gray: "#64748b",
};
export const DOC_COLOR_NAMES: Record<string, string> = {
  red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", blue: "Blue", purple: "Purple", pink: "Pink", gray: "Gray",
};
export const isDocColor = (v: unknown): v is string => typeof v === "string" && Object.prototype.hasOwnProperty.call(DOC_COLORS, v);
export const isFolderId = (v: unknown): v is string => typeof v === "string" && /^[\w-]{1,40}$/.test(v);

/** A folder list made safe: at most 100, names of 60 characters, no repeats. */
export function cleanFolders(raw: unknown): DocFolder[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(), out: DocFolder[] = [];
  for (const f of raw) {
    if (!f || typeof f !== "object") continue;
    const id = (f as any).id, name = String((f as any).name ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!isFolderId(id) || !name || seen.has(id)) continue;
    seen.add(id); out.push({ id, name });
    if (out.length >= 100) break;
  }
  return out;
}

type Dated = { updatedAt: string; pinned?: boolean };
/** Files in groups by when they last changed, pinned ones first. `now` is for tests. */
export function dateGroups<T extends Dated>(files: T[], now = new Date()): { label: string; files: T[] }[] {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = day(now), DAY = 86_400_000;
  const groups = new Map<string, T[]>();
  const put = (k: string, f: T) => { const g = groups.get(k); if (g) g.push(f); else groups.set(k, [f]); };
  const sorted = [...files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const f of sorted) if (f.pinned) put("Pinned", f);
  for (const f of sorted) {
    if (f.pinned) continue;
    const d = new Date(f.updatedAt), t = day(d);
    if (Number.isNaN(t)) { put("Older", f); continue; }
    if (t >= today) put("Today", f);
    else if (t >= today - DAY) put("Yesterday", f);
    else if (t >= today - 7 * DAY) put("Previous 7 Days", f);
    else if (t >= today - 30 * DAY) put("Previous 30 Days", f);
    else put(d.getFullYear() === now.getFullYear() ? d.toLocaleDateString("en-US", { month: "long" }) : String(d.getFullYear()), f);
  }
  return [...groups].map(([label, list]) => ({ label, files: list }));
}
