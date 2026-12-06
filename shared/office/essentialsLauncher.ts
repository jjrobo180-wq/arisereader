// WorkHub Essentials' Launcher (client/src/components/office/EssentialsLauncher.tsx): its apps, the edited-date wording
// and which files it lists. Kept here so it can be tested without the screen.
export type LauncherKind = "doc" | "slides" | "sheet" | "design";
type DocKind = LauncherKind;
export type LauncherFile = { id: string; kind: LauncherKind; name: string; updatedAt: string; trashedAt?: string };

/** The four apps, in the launcher's order, with what each is for and its tile's colors (prototype 1). */
export const LAUNCHER_APPS: { kind: DocKind; title: string; blurb: string; newLabel: string; soft: string; line: string; ink: string }[] = [
  { kind: "doc", title: "Docs", blurb: "Letters, lesson plans, notes", newLabel: "New doc", soft: "#f3f7fe", line: "#e3ecfd", ink: "#1d4ed8" },
  { kind: "slides", title: "Slides", blurb: "Lessons, back to school night", newLabel: "New deck", soft: "#fffaf0", line: "#fcebc8", ink: "#a35f00" },
  { kind: "sheet", title: "Sheets", blurb: "Gradebooks, budgets, trackers", newLabel: "New sheet", soft: "#f2fbf6", line: "#d3efdf", ink: "#0a7a44" },
  { kind: "design", title: "Designs", blurb: "Flyers, posts, invites", newLabel: "New design", soft: "#f8f5ff", line: "#ebe2fd", ink: "#6d28d9" },
];
export const KIND_NAME: Record<DocKind, string> = { doc: "Doc", slides: "Slides", sheet: "Sheet", design: "Design" };

/** "Today", "Yesterday", a weekday this week, else the date. */
export function editedLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((day(now) - day(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}

/** The files to show: not in the trash, newest first; with a search, every file whose name has it. */
export function launcherFiles<D extends LauncherFile>(docs: D[], query: string, limit = 8): D[] {
  const q = query.trim().toLowerCase();
  const live = docs.filter((d) => !d.trashedAt).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return q ? live.filter((d) => d.name.toLowerCase().includes(q)) : live.slice(0, limit);
}
