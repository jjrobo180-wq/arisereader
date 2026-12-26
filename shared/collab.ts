// Sharing and working together inside the plugins people already use (the owner, Dec 13, 2026: "take the already
// built plugins and just add features to it that allows collaboration, sharing etc ... no more business hub").
//
// A to-do list, a note, a calendar or a Kanban board can be shared. Once shared it is kept on its own (not in
// anyone's hub file), so everyone on it sees the same thing:
//   - Share with people (by email or username) or with a whole team (Team Chat's teams), to view or to edit.
//   - Comments with @mentions, on the whole thing or on one to-do, event or card.
//   - An activity feed: who changed what and when.
// In every hub (LifeHub, FamilyHub and WorkHub). Plain logic shared by the server (server/collab.ts) and the app
// (lib/collab.ts, components/collab/), tested in tests/collab.test.ts.

export type CollabKind = "list" | "note" | "calendar" | "board";
export const COLLAB_KINDS: readonly CollabKind[] = ["list", "note", "calendar", "board"];
export type CollabHub = "work" | "life" | "family";
export type Level = "view" | "edit";
/** What I can do with it: the owner runs it, an editor changes it, a viewer only reads (and comments). */
export type Access = "owner" | Level;

export type CollabPerson = { id: number; name: string; level: Level };
export type CollabTeam = { id: string; name: string; level: Level };
export type CollabComment = { id: string; by: number; name: string; at: string; text: string; /** "" for the whole thing, or a to-do, event or card id. */ target: string; mentions: number[] };
export type CollabEvent = { id: string; by: number; name: string; at: string; text: string };

export type ListTask = { id: string; title: string; done: boolean; due: string; assignee: number | null; notes: string; doneBy: number | null };
export type ListData = { tasks: ListTask[] };
export type NoteData = { body: string };
export type CalEvent = { id: string; title: string; date: string; start: string; end: string; notes: string; by: number | null };
export type CalendarData = { events: CalEvent[] };
export type BoardCard = { id: string; title: string; notes: string; label: string; due: string; checklist: { t: string; done: boolean }[]; assignee: number | null };
export type BoardData = { columns: { id: string; name: string; cards: BoardCard[] }[] };
export type CollabData = { list: ListData; note: NoteData; calendar: CalendarData; board: BoardData };

export type CollabItem<K extends CollabKind = CollabKind> = {
  id: string; kind: K; hub: CollabHub; title: string; color: string;
  ownerId: number; ownerName: string; people: CollabPerson[]; teams: CollabTeam[];
  data: CollabData[K]; rev: number; createdAt: string; updatedAt: string;
  comments: CollabComment[]; activity: CollabEvent[];
};
/** An item as one person sees it: what they may do, and everyone on it (for assigning and @mentions). */
export type CollabView<K extends CollabKind = CollabKind> = CollabItem<K> & { access: Access; everyone: { id: number; name: string }[] };

export const COLLAB_LIMITS = {
  title: 80, people: 100, teams: 20, comments: 500, comment: 2000, activity: 200, tasks: 500, taskTitle: 300, notes: 2000,
  body: 20000, events: 1000, columns: 12, cards: 500, checklist: 50, mine: 300,
};
export const COLLAB_COLORS = ["#7c4dff", "#2563eb", "#0f766e", "#16a34a", "#ca8a04", "#ea580c", "#db2777", "#475569"] as const;
export const KIND_NAME: Record<CollabKind, string> = { list: "list", note: "note", calendar: "calendar", board: "board" };

// --- cleaning what comes in ---
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, max) : "");
const line = (v: unknown, max: number) => str(v, max * 2).replace(/\s+/g, " ").trim().slice(0, max);
const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
const clock = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : "");
const uidOf = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null);
export const isCollabId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{6,40}$/.test(v);
const rowId = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) ? v : "");
const rows = <T>(raw: unknown, max: number, clean: (r: any) => T | null): T[] => {
  const out: T[] = []; const seen = new Set<string>();
  for (const r of Array.isArray(raw) ? raw : []) {
    const c = clean(r); const id = (c as any)?.id;
    if (!c || (id && seen.has(id))) continue;
    if (id) seen.add(id);
    out.push(c);
    if (out.length >= max) break;
  }
  return out;
};
export const isKind = (v: unknown): v is CollabKind => COLLAB_KINDS.includes(v as CollabKind);
export const isCollabHub = (v: unknown): v is CollabHub => v === "work" || v === "life" || v === "family";
export const isLevel = (v: unknown): v is Level => v === "view" || v === "edit";
export const cleanTitle = (v: unknown) => line(v, COLLAB_LIMITS.title);
export const cleanColor = (v: unknown) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : COLLAB_COLORS[0]);

export function cleanData<K extends CollabKind>(kind: K, raw: any): CollabData[K] {
  const L = COLLAB_LIMITS;
  if (kind === "list") return { tasks: rows<ListTask>(raw?.tasks, L.tasks, (t) => {
    const id = rowId(t?.id); const title = line(t?.title, L.taskTitle);
    return id && title ? { id, title, done: t.done === true, due: day(t.due), assignee: uidOf(t.assignee), notes: str(t.notes, L.notes), doneBy: t.done === true ? uidOf(t.doneBy) : null } : null;
  }) } as CollabData[K];
  if (kind === "note") return { body: str(raw?.body, L.body) } as CollabData[K];
  if (kind === "calendar") return { events: rows<CalEvent>(raw?.events, L.events, (e) => {
    const id = rowId(e?.id); const title = line(e?.title, 120); const date = day(e?.date);
    const start = clock(e?.start); const end = start ? clock(e?.end) : "";
    return id && title && date ? { id, title, date, start, end: end && end > start ? end : "", notes: str(e.notes, L.notes), by: uidOf(e.by) } : null;
  }).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)) } as CollabData[K];
  const columns = rows(raw?.columns, L.columns, (c: any) => {
    const id = rowId(c?.id);
    return id ? { id, name: line(c.name, 40) || "Column", cards: rows<BoardCard>(c.cards, L.cards, (k) => {
      const kid = rowId(k?.id); const title = line(k?.title, L.taskTitle);
      return kid && title ? { id: kid, title, notes: str(k.notes, L.notes), label: typeof k.label === "string" && /^[a-z]{0,10}$/.test(k.label) ? k.label : "", due: day(k.due),
        checklist: rows(k.checklist, L.checklist, (x: any) => (typeof x?.t === "string" ? { t: line(x.t, 200), done: x.done === true } : null)), assignee: uidOf(k.assignee) } : null;
    }) } : null;
  });
  return { columns: columns.length ? columns : starterBoard().columns } as CollabData[K];
}
export const starterBoard = (): BoardData => ({ columns: [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]].map(([id, name]) => ({ id, name, cards: [] })) });
export const emptyData = <K extends CollabKind>(kind: K): CollabData[K] =>
  (kind === "list" ? { tasks: [] } : kind === "note" ? { body: "" } : kind === "calendar" ? { events: [] } : starterBoard()) as CollabData[K];

// --- who may do what ---
/** What this person may do: owner, edit, view, or nothing. A person shared directly and through a team gets the higher. */
export function accessOf(item: Pick<CollabItem, "ownerId" | "people" | "teams">, userId: number, myTeamIds: readonly string[]): Access | null {
  if (item.ownerId === userId) return "owner";
  const levels: Level[] = [];
  const p = item.people.find((x) => x.id === userId); if (p) levels.push(p.level);
  for (const t of item.teams) if (myTeamIds.includes(t.id)) levels.push(t.level);
  return levels.includes("edit") ? "edit" : levels.length ? "view" : null;
}
export const canEdit = (a: Access | null | undefined) => a === "owner" || a === "edit";
/** The owner changes who is on it; an editor can add people (like a shared doc), never take anyone off but themselves. */
export const canShare = (a: Access | null | undefined) => a === "owner" || a === "edit";

// --- comments and @mentions ---
/** The people named with "@Name" (the longest name wins, so "@Ann Lee" beats "@Ann"). */
export function findMentions(text: string, people: { id: number; name: string }[]): number[] {
  const low = text.toLowerCase(); const out = new Set<number>();
  const sorted = [...people].filter((p) => p.name.trim()).sort((a, b) => b.name.length - a.name.length);
  let taken = low;
  for (const p of sorted) {
    const tag = `@${p.name.toLowerCase()}`;
    let at = taken.indexOf(tag);
    while (at >= 0) {
      const after = taken[at + tag.length];
      if (after === undefined || !/[a-z0-9]/.test(after)) { out.add(p.id); taken = taken.slice(0, at) + " ".repeat(tag.length) + taken.slice(at + tag.length); }
      at = taken.indexOf(tag, at + 1);
    }
  }
  return [...out];
}
export const cleanComment = (v: unknown) => str(v, COLLAB_LIMITS.comment).trim();

// --- the activity feed ---
const q = (s: string) => `“${s.length > 50 ? `${s.slice(0, 49)}…` : s}”`;
/** What changed, in a few words for the activity feed ("checked off “Milk”"). Empty when nothing worth saying changed. */
export function describeChange<K extends CollabKind>(kind: K, before: CollabData[K], after: CollabData[K], names: Map<number, string> = new Map()): string[] {
  const out: string[] = [];
  const who = (id: number | null) => (id ? names.get(id) || "someone" : "");
  if (kind === "list") {
    const a = before as ListData, b = after as ListData;
    const old = new Map(a.tasks.map((t) => [t.id, t]));
    for (const t of b.tasks) {
      const o = old.get(t.id);
      if (!o) out.push(`added ${q(t.title)}`);
      else {
        if (!o.done && t.done) out.push(`checked off ${q(t.title)}`);
        else if (o.done && !t.done) out.push(`reopened ${q(t.title)}`);
        if (o.assignee !== t.assignee) out.push(t.assignee ? `gave ${q(t.title)} to ${who(t.assignee)}` : `unassigned ${q(t.title)}`);
        if (o.due !== t.due) out.push(t.due ? `set ${q(t.title)} due ${t.due}` : `took the due date off ${q(t.title)}`);
        if (o.title !== t.title) out.push(`renamed ${q(o.title)} to ${q(t.title)}`);
      }
    }
    const now = new Set(b.tasks.map((t) => t.id));
    for (const t of a.tasks) if (!now.has(t.id)) out.push(`removed ${q(t.title)}`);
  } else if (kind === "note") {
    if ((before as NoteData).body !== (after as NoteData).body) out.push("edited the note");
  } else if (kind === "calendar") {
    const a = before as CalendarData, b = after as CalendarData;
    const old = new Map(a.events.map((e) => [e.id, e]));
    for (const e of b.events) {
      const o = old.get(e.id);
      if (!o) out.push(`added ${q(e.title)} on ${e.date}`);
      else if (o.date !== e.date || o.start !== e.start || o.end !== e.end) out.push(`moved ${q(e.title)} to ${e.date}${e.start ? ` ${e.start}` : ""}`);
      else if (o.title !== e.title || o.notes !== e.notes) out.push(`changed ${q(e.title)}`);
    }
    const now = new Set(b.events.map((e) => e.id));
    for (const e of a.events) if (!now.has(e.id)) out.push(`removed ${q(e.title)}`);
  } else {
    const a = before as BoardData, b = after as BoardData;
    const where = (d: BoardData) => { const m = new Map<string, { card: BoardCard; col: string }>(); for (const c of d.columns) for (const k of c.cards) m.set(k.id, { card: k, col: c.name }); return m; };
    const old = where(a), now = where(b);
    for (const [id, { card, col }] of now) {
      const o = old.get(id);
      if (!o) out.push(`added ${q(card.title)} to ${col}`);
      else {
        if (o.col !== col) out.push(`moved ${q(card.title)} to ${col}`);
        if (o.card.assignee !== card.assignee) out.push(card.assignee ? `gave ${q(card.title)} to ${who(card.assignee)}` : `unassigned ${q(card.title)}`);
        if (o.card.title !== card.title) out.push(`renamed ${q(o.card.title)} to ${q(card.title)}`);
        else if (o.col === col && o.card.assignee === card.assignee && JSON.stringify(o.card) !== JSON.stringify(card)) out.push(`changed ${q(card.title)}`);
      }
    }
    for (const [id, { card }] of old) if (!now.has(id)) out.push(`removed ${q(card.title)}`);
    const cols = (d: BoardData) => d.columns.map((c) => c.name).join("|");
    if (cols(a) !== cols(b)) out.push("changed the columns");
  }
  return out.slice(0, 5);
}

/** Where in the app it opens (notifications and the activity feed). */
export function collabUrl(item: Pick<CollabItem, "id" | "kind" | "hub">): string {
  const hub = item.hub === "work" ? "workhub" : item.hub === "family" ? "familyhub" : "lifehub";
  const go = item.kind === "list" ? "tasks" : item.kind === "note" ? "notes" : item.kind === "calendar" ? "calendar" : `pro&app=${item.hub === "work" ? "work" : "life"}-pro-kanban`;
  return `/#/${hub}?go=${go}&shared=${item.id}`;
}
