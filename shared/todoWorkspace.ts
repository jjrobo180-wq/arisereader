// What a saved LifeHub (and FamilyHub, and your own LifeHub-like hubs) must look like to be saved: used by
// server/ariseTodo.ts, server/familySpace.ts and server/hubSpaces.ts.

function validDate(value: unknown): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateWorkspace(input: unknown): input is Record<string, any> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const data = input as Record<string, any>;
  // Version 2 adds the Family Hub (chores, calendar, polls, trips, money, notes...).
  if ((data.version !== 1 && data.version !== 2) || !Array.isArray(data.lists) || !Array.isArray(data.tasks)) return false;
  if (data.version === 2 && (!data.family || typeof data.family !== "object" || Array.isArray(data.family))) return false;
  if (!data.lists.length || data.lists.length > 100 || data.tasks.length > 5000) return false;
  const listIds = new Set<string>();
  for (const row of data.lists) {
    if (!row || typeof row !== "object"
      || typeof row.id !== "string" || !row.id || row.id.length > 100
      || typeof row.name !== "string" || !row.name.trim() || row.name.length > 60
      || typeof row.color !== "string" || !/^#[a-f0-9]{6}$/i.test(row.color)
      || listIds.has(row.id)) return false;
    listIds.add(row.id);
  }
  const taskIds = new Set<string>();
  for (const row of data.tasks) {
    if (!row || typeof row !== "object"
      || typeof row.id !== "string" || !row.id || row.id.length > 100 || taskIds.has(row.id)
      || typeof row.title !== "string" || !row.title.trim() || row.title.length > 200
      || typeof row.notes !== "string" || row.notes.length > 2000
      || typeof row.listId !== "string" || !listIds.has(row.listId)
      || typeof row.assignee !== "string" || row.assignee.length > 100
      || typeof row.due !== "string" || (row.due !== "" && !validDate(row.due))
      || typeof row.time !== "string" || (row.time !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time))
      || !["low", "normal", "high"].includes(row.priority)
      || !["none", "daily", "weekly", "monthly"].includes(row.repeat)
      || typeof row.done !== "boolean"
      || typeof row.createdAt !== "string" || row.createdAt.length > 40
      || (row.completedAt !== undefined && (typeof row.completedAt !== "string" || row.completedAt.length > 40))
      // The Tasks designs' fields (shared/taskDesigns.ts): steps, Doing, the box, a card color.
      || (row.steps !== undefined && (!Array.isArray(row.steps) || row.steps.length > 50 || row.steps.some((s: any) => !s || typeof s !== "object" || typeof s.id !== "string" || s.id.length > 40 || typeof s.title !== "string" || s.title.length > 200 || typeof s.done !== "boolean")))
      || (row.status !== undefined && row.status !== "doing")
      || (row.quad !== undefined && !["now", "plan", "hand", "later"].includes(row.quad))
      || (row.color !== undefined && (typeof row.color !== "string" || !/^#[0-9a-f]{6}$/i.test(row.color)))
      // People tagged on it (shared/taskTags.ts).
      || (row.tags !== undefined && (!Array.isArray(row.tags) || row.tags.length > 20 || row.tags.some((p: any) => !p || typeof p !== "object" || !Number.isSafeInteger(p.id) || typeof p.name !== "string" || p.name.length > 60)))
      || (row.taggedBy !== undefined && !Number.isSafeInteger(row.taggedBy))) return false;
    taskIds.add(row.id);
  }
  return true;
}

