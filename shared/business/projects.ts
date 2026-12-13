// Arise Business Hub projects (Dec 12, 2026): a project is an item (biz_objects, kind "project") holding its stages,
// and each task is its own item inside it (kind "task"), so two people moving two cards never overwrite each other.
// Tasks take the project's sharing: a guest shared on a project sees its tasks. Board, list, timeline and calendar are
// four ways of showing the same tasks. Starting points are data (PROJECT_STARTS), like Templates.
export type BizStage = { id: string; name: string; color: string; done?: boolean };
export type BizProjectFields = { stages: BizStage[] };
export type BizPriority = "low" | "medium" | "high";
export type BizTaskFields = { stage: string; assignees: number[]; start: string | null; due: string | null; priority: BizPriority | null; notes: string };

export const MAX_STAGES = 12;
export const MAX_ASSIGNEES = 10;
export const TASK_NOTES_MAX = 5000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLORS = ["#94a3b8", "#2f5bea", "#ca8a04", "#7c3aed", "#db2777", "#0891b2", "#16a34a", "#ea580c"];

/** Ready-made stages to start a project from (the owner's two first customers: service businesses and offices). */
export const PROJECT_STARTS: { id: string; name: string; blurb: string; stages: string[] }[] = [
  { id: "simple", name: "Simple project", blurb: "To do, doing, done", stages: ["To do", "Doing", "Done"] },
  { id: "jobs", name: "Client jobs", blurb: "From the first call to paid", stages: ["New request", "Quoted", "Scheduled", "In progress", "Invoiced", "Paid"] },
  { id: "launch", name: "Launch or campaign", blurb: "Plan, make, review, go live", stages: ["Ideas", "Planned", "In progress", "Review", "Live"] },
  { id: "hiring", name: "Hiring", blurb: "Applicants through to first day", stages: ["Applied", "Phone screen", "Interview", "Offer", "Hired"] },
  { id: "office", name: "Office requests", blurb: "Requests your team handles", stages: ["Requested", "Approved", "Ordered", "Done"] },
];

const stageId = (i: number) => `s${i + 1}`;
export function stagesFrom(names: string[]): BizStage[] {
  return names.slice(0, MAX_STAGES).map((name, i, all) => ({ id: stageId(i), name, color: i === all.length - 1 ? "#16a34a" : COLORS[i % COLORS.length], done: i === all.length - 1 }));
}

const squash = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const cleanDay = (v: unknown): string | null => (typeof v === "string" && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : null);

export function cleanProjectFields(v: unknown): BizProjectFields {
  const raw = Array.isArray((v as any)?.stages) ? (v as any).stages : [];
  const seen = new Set<string>();
  const stages: BizStage[] = [];
  for (const s of raw) {
    const id = typeof s?.id === "string" && /^[a-z0-9]{1,12}$/.test(s.id) ? s.id : "";
    const name = squash(s?.name, 30);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    stages.push({ id, name, color: typeof s?.color === "string" && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color.toLowerCase() : COLORS[stages.length % COLORS.length], ...(s?.done === true ? { done: true } : {}) });
    if (stages.length >= MAX_STAGES) break;
  }
  return { stages: stages.length ? stages : stagesFrom(PROJECT_STARTS[0].stages) };
}

export function cleanTaskFields(v: unknown, stages: BizStage[], prev?: Partial<BizTaskFields>): BizTaskFields {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const has = (k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const stage = has("stage") && typeof o.stage === "string" && stages.some((s) => s.id === o.stage) ? o.stage : prev?.stage && stages.some((s) => s.id === prev.stage) ? prev.stage : stages[0]?.id ?? "s1";
  const assignees = has("assignees") ? [...new Set((Array.isArray(o.assignees) ? o.assignees : []).map(Number).filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, MAX_ASSIGNEES) : prev?.assignees ?? [];
  let start = has("start") ? cleanDay(o.start) : prev?.start ?? null;
  const due = has("due") ? cleanDay(o.due) : prev?.due ?? null;
  if (start && due && start > due) start = due;
  const priority = has("priority") ? (o.priority === "low" || o.priority === "medium" || o.priority === "high" ? o.priority : null) : prev?.priority ?? null;
  const notes = has("notes") ? (typeof o.notes === "string" ? o.notes.replace(/\r\n?/g, "\n").slice(0, TASK_NOTES_MAX) : "") : prev?.notes ?? "";
  return { stage, assignees, start, due, priority, notes };
}

/** Is a task finished (in a stage marked done)? */
export const taskDone = (t: Pick<BizTaskFields, "stage">, stages: BizStage[]) => !!stages.find((s) => s.id === t.stage)?.done;

/** People newly assigned (for their inbox). */
export const newlyAssigned = (before: number[], after: number[]) => after.filter((u) => !before.includes(u));
