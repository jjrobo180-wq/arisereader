// Tagging people on a to-do (Dec 11, 2026), in every hub's Tasks screen. Whoever makes the to-do tags people they
// already talk to in Arise (a Messenger chat or team, or their family). The to-do then shows on each tagged person's
// own Tasks screen, under "Tagged you", in every hub they use. They see that one to-do and nothing else of the
// owner's: its title, notes, due date and time, whether it's important, who tagged them, who else is on it and
// whether it's done. They can check it off (everyone on it sees that) or take themselves off it, but not change or
// delete it. Untagging someone, deleting the to-do or archiving it takes it off their list.
//
// The owner's app sends its tagged to-dos to the server (server/taskTags.ts) whenever they change; the server keeps
// one record per to-do in the site's key-value store (no new table). What tagged people do comes back to the owner's
// app, which puts it on the to-do itself (a check from Dan checks it off on the owner's list too).

export type TagPerson = { id: number; name: string };
/** A to-do's hub, as the owner's app names it: LifeHub, FamilyHub, WorkHub, or one of their own hubs. */
export type TagHub = string;

/** What the owner's app sends for one tagged to-do. */
export type TagPush = { taskId: string; title: string; notes: string; dueDate: string; dueTime: string; important: boolean; done: boolean; archived: boolean; tags: number[];
  /** The record's `updatedAt` from news this app has put on the to-do: its `done` and tags are then the ones to keep. */
  took?: string };

/** The server's record of one tagged to-do. */
export type TagRecord = {
  id: string; ownerId: number; ownerName: string; hub: TagHub; taskId: string;
  title: string; notes: string; dueDate: string; dueTime: string; important: boolean; archived: boolean;
  done: boolean; doneAt?: string; /** Who checked it off or back on last, when it wasn't the owner. */ doneBy?: string;
  /** A tagged person changed `done` and the owner's app hasn't put that on the to-do yet. */ doneWaiting?: boolean;
  tags: TagPerson[];
  /** People who took themselves off; the owner's app takes them off the to-do, then this empties. */ left: number[];
  updatedAt: string;
};

/** What a tagged person sees. */
export type TaggedView = Pick<TagRecord, "id" | "title" | "notes" | "dueDate" | "dueTime" | "important" | "done" | "doneBy" | "updatedAt"> & {
  ownerName: string; hub: "work" | "life"; others: string[];
};
/** What the owner's app hears back about its own tagged to-dos: a check from someone tagged, and who left. */
export type OwnerNews = { hub: TagHub; taskId: string; done?: boolean; doneAt?: string; doneBy?: string; left: number[]; /** The record's updatedAt, sent back as `took`. */ at: string };

export const TAG_LIMITS = { perTask: 20, perHub: 300, taggedIn: 500, title: 200, notes: 1000, name: 60 };
export const TASK_ID = /^[A-Za-z0-9_-]{1,100}$/;
export const HUB_KEY = /^(life|family|work|space-[A-Za-z0-9_-]{1,60})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The record's id: the owner, the hub and the to-do (letters, digits, - and _ only, so it is safe in a link). */
export const recordId = (ownerId: number, hub: TagHub, taskId: string) => `${ownerId}~${hub}~${taskId}`;
export const isRecordId = (v: unknown): v is string => typeof v === "string" && v.length <= 200 && /^\d{1,15}~(life|family|work|space-[A-Za-z0-9_-]{1,60})~[A-Za-z0-9_-]{1,100}$/.test(v);

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+$/, "").slice(0, max) : "");

/** One pushed to-do, cleaned; null when it can't be kept. Tag ids are whole numbers, without repeats or the owner. */
export function cleanPush(raw: any, ownerId: number): TagPush | null {
  if (!raw || typeof raw !== "object" || typeof raw.taskId !== "string" || !TASK_ID.test(raw.taskId)) return null;
  const title = text(raw.title, TAG_LIMITS.title).trim();
  if (!title) return null;
  const dueDate = typeof raw.dueDate === "string" && DAY.test(raw.dueDate) ? raw.dueDate : "";
  const tags = [...new Set((Array.isArray(raw.tags) ? raw.tags : []).map(Number).filter((n: number) => Number.isSafeInteger(n) && n > 0 && n !== ownerId))].slice(0, TAG_LIMITS.perTask) as number[];
  return {
    taskId: raw.taskId, title, notes: text(raw.notes, TAG_LIMITS.notes), dueDate, dueTime: dueDate && typeof raw.dueTime === "string" && TIME.test(raw.dueTime) ? raw.dueTime : "",
    important: raw.important === true, done: raw.done === true, archived: raw.archived === true, tags,
    ...(typeof raw.took === "string" && raw.took.length <= 40 ? { took: raw.took } : {}),
  };
}

/**
 * The record after the owner's app sent the to-do. Only people the owner may tag stay on it. A check a tagged person
 * made that the owner's app hasn't taken in yet stays (the app takes it in, then sends the same), and so does the
 * leaving of someone the app still lists.
 */
export function applyPush(was: TagRecord | null, push: TagPush, owner: TagPerson, hub: TagHub, allowed: Map<number, string>, now: string): TagRecord {
  // The app took in the news as it was: what it sends now is what it wants, even a different `done` (a repeating
  // to-do checked off moves on to its next day instead).
  const took = !!was && !!push.took && push.took === was.updatedAt;
  const left = took ? [] : (was?.left ?? []).filter((id) => push.tags.includes(id));
  const keep = (id: number) => !left.includes(id) && (allowed.has(id) || !!was?.tags.some((t) => t.id === id));
  const tags = push.tags.filter(keep).map((id) => ({ id, name: (allowed.get(id) ?? was?.tags.find((t) => t.id === id)?.name ?? "Someone").slice(0, TAG_LIMITS.name) }));
  const waiting = !took && !!was?.doneWaiting && was.done !== push.done;
  const done = waiting ? was!.done : push.done;
  const sameDone = !!was && was.done === done;
  return {
    id: recordId(owner.id, hub, push.taskId), ownerId: owner.id, ownerName: owner.name.slice(0, TAG_LIMITS.name), hub, taskId: push.taskId,
    title: push.title, notes: push.notes, dueDate: push.dueDate, dueTime: push.dueTime, important: push.important, archived: push.archived,
    done, ...(done ? { doneAt: sameDone && was!.doneAt ? was!.doneAt : now } : {}), ...(sameDone && was!.doneBy ? { doneBy: was!.doneBy } : {}),
    ...(waiting ? { doneWaiting: true } : {}), tags, left, updatedAt: now,
  };
}

/** Who on the record is newly tagged (to tell them). */
export const newlyTagged = (was: TagRecord | null, next: TagRecord) => next.tags.filter((t) => !was?.tags.some((w) => w.id === t.id));

/** A tagged person checks the to-do off, or back on. */
export function tickByTagged(rec: TagRecord, person: TagPerson, done: boolean, now: string): TagRecord {
  if (rec.done === done) return rec;
  return { ...rec, done, ...(done ? { doneAt: now } : { doneAt: undefined }), doneBy: person.name.slice(0, TAG_LIMITS.name), doneWaiting: true, updatedAt: now };
}

/** A tagged person takes themselves off. */
export function leaveByTagged(rec: TagRecord, personId: number, now: string): TagRecord {
  return { ...rec, tags: rec.tags.filter((t) => t.id !== personId), left: [...new Set([...rec.left, personId])], updatedAt: now };
}

/** The record as one tagged person sees it, or null when they aren't on it (or it's tucked away). */
export function viewFor(rec: TagRecord, personId: number): TaggedView | null {
  if (rec.archived || rec.ownerId === personId || !rec.tags.some((t) => t.id === personId)) return null;
  return {
    id: rec.id, title: rec.title, notes: rec.notes, dueDate: rec.dueDate, dueTime: rec.dueTime, important: rec.important, done: rec.done,
    ...(rec.doneBy ? { doneBy: rec.doneBy } : {}), updatedAt: rec.updatedAt, ownerName: rec.ownerName, hub: rec.hub === "work" ? "work" : "life",
    others: rec.tags.filter((t) => t.id !== personId).map((t) => t.name),
  };
}

/** What the owner's app has to take in from one of its records, or null when nothing. */
export function newsFor(rec: TagRecord): OwnerNews | null {
  if (!rec.doneWaiting && !rec.left.length) return null;
  return { hub: rec.hub, taskId: rec.taskId, at: rec.updatedAt, ...(rec.doneWaiting ? { done: rec.done, ...(rec.doneAt ? { doneAt: rec.doneAt } : {}), ...(rec.doneBy ? { doneBy: rec.doneBy } : {}) } : {}), left: rec.left };
}

/** Today's, upcoming and finished tagged to-dos, for the Tasks views. */
export function taggedForView<T extends Pick<TaggedView, "done" | "dueDate">>(list: readonly T[], view: string, today: string): T[] {
  if (view === "completed") return list.filter((t) => t.done);
  if (view === "archived") return [];
  const open = list.filter((t) => !t.done);
  if (view === "today") return open.filter((t) => !!t.dueDate && t.dueDate <= today);
  if (view === "upcoming") return open.filter((t) => !!t.dueDate && t.dueDate > today);
  return open;
}

/** "Tagged by Dana" / "Dana, with Dan and Priya". */
export function taggedLine(v: Pick<TaggedView, "ownerName" | "others">): string {
  const o = v.others;
  if (!o.length) return `From ${v.ownerName}`;
  const rest = o.length === 1 ? o[0] : o.length === 2 ? `${o[0]} and ${o[1]}` : `${o[0]}, ${o[1]} and ${o.length - 2} more`;
  return `From ${v.ownerName}, with ${rest}`;
}

// ─── The owner's side, on the to-do itself ─────────────────────────────────────────

/** The tag fields a to-do carries (shared/teacherHub.ts Task; LifeHub's to-dos keep the same, shared/hubSwap.ts). */
export type TaskTagFields = { tags?: TagPerson[]; taggedBy?: number };

/** A to-do's tags, cleaned (a saved one that is malformed reads as no tags). */
export function cleanTags(v: unknown): TagPerson[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<number>();
  const out: TagPerson[] = [];
  for (const x of v) {
    const id = Number((x as any)?.id);
    if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: text((x as any)?.name, TAG_LIMITS.name) || "Someone" });
    if (out.length >= TAG_LIMITS.perTask) break;
  }
  return out;
}

/** The to-dos this person tagged people on, as the server wants them. */
export function pushesFrom(tasks: readonly ({ id: string; title: string; notes?: string; dueDate: string; dueTime?: string; priority?: string; done: boolean; archived?: boolean } & TaskTagFields)[], me: number, took: Record<string, string> = {}): TagPush[] {
  return tasks.filter((t) => (t.taggedBy ?? me) === me && cleanTags(t.tags).length && TASK_ID.test(t.id) && t.title.trim())
    .slice(0, TAG_LIMITS.perHub)
    .map((t) => ({ taskId: t.id, title: t.title.trim().slice(0, TAG_LIMITS.title), notes: (t.notes || "").slice(0, TAG_LIMITS.notes), dueDate: t.dueDate || "", dueTime: t.dueTime || "", important: t.priority === "high", done: t.done, archived: !!t.archived, tags: cleanTags(t.tags).map((p) => p.id), ...(took[t.id] ? { took: took[t.id] } : {}) }));
}

/**
 * The owner's to-dos after taking in what tagged people did: a check from one of them checks it off (or back on), and
 * someone who left comes off its tags. The same list comes back when there is nothing to change.
 */
export function takeNews<T extends { id: string; done: boolean } & TaskTagFields>(tasks: T[], news: readonly OwnerNews[], check: (task: T, done: boolean, at?: string) => T): T[] {
  if (!news.length) return tasks;
  let changed = false;
  const next = tasks.map((t) => {
    const n = news.find((x) => x.taskId === t.id);
    if (!n) return t;
    let out = t;
    if (n.done !== undefined && n.done !== t.done) out = check(out, n.done, n.doneAt);
    if (n.left.length && (out.tags ?? []).some((p) => n.left.includes(p.id))) out = { ...out, tags: (out.tags ?? []).filter((p) => !n.left.includes(p.id)) };
    if (out !== t) changed = true;
    return out;
  });
  return changed ? next : tasks;
}
