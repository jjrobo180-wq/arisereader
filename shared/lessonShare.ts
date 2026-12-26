// A no-login link a teacher gives their school (or anyone who asks) to see their lesson plans: what each lesson
// is and how it's taught, with the files and links, and every worksheet and slide deck made in the app (to view,
// print or present). Students, the teacher's notes and answer keys go out only when the teacher turns each on for
// the link (Nov 30, 2026: "allow the viewer to have access to the links and documents, the notes, students");
// each is off until then.
import { ownedPath } from "./ownedPath";
import {
  BEHAVIOR_LABEL, CHECK_LABEL, PARTICIPATION_LABEL, abDayOf, addDays, cleanAbCalendar, cleanClasses, cleanLessons, rosterOf, withCalendar, type AbType,
  type GenSlide, type GenWorksheet, type LessonClass, type LessonMaterial, type LessonPlan, MATERIAL_LABEL,
} from "./lessonPlanner";

/** What the teacher chose to show on the link, besides the plans and files. All off unless turned on. */
export type ShareShow = { students: boolean; notes: boolean; keys: boolean };
export const SHARE_SHOW_NONE: ShareShow = { students: false, notes: false, keys: false };
export const cleanShow = (v: any): ShareShow => ({ students: v?.students === true, notes: v?.notes === true, keys: v?.keys === true });

export type ShareMaterial = {
  id: string; kind: LessonMaterial["kind"]; kindLabel: string; name: string; url?: string; file?: boolean; text?: string;
  /** Made in the app: the whole worksheet (to view and print) or the slides (to present or download). */
  worksheet?: GenWorksheet; slides?: GenSlide[];
};
export type ShareStudent = { name: string; status?: string; score?: string; note?: string; participation?: string; behavior?: string };
export type ShareNote = { title: string; date: string; text: string };
export type ShareLesson = {
  id: string; date: string; title: string; classId?: string; subject: string; unit?: string; status: string; minutes?: number;
  standards: string[];
  /** Each written part, in teaching order, only the ones filled in. */
  parts: { label: string; text: string; group: "overview" | "flow" | "extra" }[];
  materials: ShareMaterial[];
  /** Taught but not finished: why, and where the class stopped. */
  stopped?: { why: string; at: string };
  reteach?: boolean;
  /** Only when the teacher shows students. */
  students?: ShareStudent[];
  /** Only when the teacher shows notes: their reflection and notes linked to the lesson. */
  notes?: ShareNote[];
};
export type ShareClass = Pick<LessonClass, "id" | "name" | "subject" | "grade" | "color" | "days" | "room" | "teacher" | "rotation">;
/** A/B day schools: each school day's A, B or no school, from the teacher's calendar. */
export type SharePlans = { teacher: string; classes: ShareClass[]; lessons: ShareLesson[]; from: string; to: string; show: ShareShow; ab?: Record<string, AbType> };

export const SHARE_PARTS: [keyof LessonPlan, string, ShareLesson["parts"][number]["group"]][] = [
  ["summary", "The plan", "overview"], ["objective", "Objective", "overview"],
  ["hook", "Warm-up", "flow"], ["iDo", "I do (model)", "flow"], ["weDo", "We do (guided practice)", "flow"],
  ["youDo", "You do (independent practice)", "flow"], ["closure", "Closure / exit ticket", "flow"],
  ["vocabulary", "Vocabulary", "extra"], ["differentiation", "Supports & differentiation", "extra"], ["assessment", "Assessment", "extra"],
  ["homework", "Homework", "extra"], ["materials", "Materials to prep", "extra"],
];
export const SHARE_STATUS: Record<string, string> = { taught: "Taught", partial: "Didn't finish", ready: "Ready", draft: "Planned" };

const isLink = (u?: string) => !!u && /^https?:\/\//i.test(u);
const noteText = (n: any) => String(n?.body || "").trim().slice(0, 4000);

/** Only what the teacher chose to show, for lessons between from and to (YYYY-MM-DD). Ideas (not yet a plan) are left out. */
export function sharePlans(workspace: any, teacher: string, from: string, to: string, show: ShareShow = SHARE_SHOW_NONE): SharePlans {
  const lessons = cleanLessons(workspace?.lessons).filter((l) => l.date && l.date >= from && l.date <= to && l.status !== "idea");
  const cal = cleanAbCalendar(workspace?.lessonCalendar);
  const all = withCalendar(cleanClasses(workspace?.lessonClasses), cal);
  const classes = all.map(({ id, name, subject, grade, color, days, room, teacher: t, rotation }) => ({ id, name, subject, grade, color, days, room, ...(t ? { teacher: t } : {}), ...(rotation && cal?.on ? { rotation } : {}) }));
  const ab: Record<string, AbType> = {};
  if (cal?.on) for (let d = from, n = 0; d <= to && n < 400; d = addDays(d, 1), n++) { const t = abDayOf(cal, d); if (t) ab[d] = t; }
  const used = new Set(lessons.map((l) => l.classId).filter(Boolean));
  const notes: any[] = Array.isArray(workspace?.notes) ? workspace.notes : [];
  return {
    teacher, from, to, show, ...(cal?.on ? { ab } : {}),
    classes: classes.filter((c) => used.has(c.id)),
    lessons: lessons.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)).map((l): ShareLesson => {
      const out: ShareLesson = {
        id: l.id, date: l.date, title: l.title, subject: l.subject, status: SHARE_STATUS[l.status || "draft"] ?? "Planned",
        ...(l.classId ? { classId: l.classId } : {}), ...(l.unit ? { unit: l.unit } : {}), ...(l.minutes ? { minutes: l.minutes } : {}),
        ...(l.reteachOf ? { reteach: true } : {}),
        standards: l.standards ?? [],
        parts: SHARE_PARTS.map(([k, label, group]) => ({ label, group, text: String((l as any)[k] ?? "").trim() })).filter((p) => p.text),
        materials: (l.files ?? []).filter((f) => show.keys || f.kind !== "answerKey").map((f) => ({
          id: f.id, kind: f.kind, kindLabel: MATERIAL_LABEL[f.kind] ?? "File", name: f.name,
          ...(isLink(f.url) ? { url: f.url } : {}), ...(f.path ? { file: true } : {}), ...(f.text ? { text: f.text } : {}),
          ...(f.worksheet ? { worksheet: f.worksheet } : {}), ...(f.slides?.length ? { slides: f.slides } : {}),
        })),
      };
      if (l.status === "partial") out.stopped = { why: l.stopWhy || "", at: l.stopAt || "" };
      if (show.students) {
        const marks = l.marks || {};
        out.students = rosterOf(l, all).map((name) => {
          const m = marks[name] || {};
          return { name, ...(m.status ? { status: CHECK_LABEL[m.status] } : {}), ...(m.score ? { score: m.score } : {}), ...(m.note ? { note: m.note } : {}),
            ...(m.participation ? { participation: PARTICIPATION_LABEL[m.participation] } : {}), ...(m.behavior ? { behavior: BEHAVIOR_LABEL[m.behavior] } : {}) };
        });
      }
      if (show.notes) {
        const linked = notes.filter((n) => !n?.locked && Array.isArray(n?.links) && n.links.some((x: any) => x?.kind === "lesson" && x?.id === l.id) && noteText(n))
          .map((n): ShareNote => ({ title: String(n.title || n.type || "Note").slice(0, 120), date: String(n.date || "").slice(0, 10), text: noteText(n) }));
        out.notes = [...(l.reflection?.trim() ? [{ title: "How it went", date: l.date, text: l.reflection.trim() }] : []), ...linked];
      }
      return out;
    }),
  };
}

/** The stored file a shared lesson's material points at, if the link is allowed to open it. */
export function sharedFilePath(workspace: any, userId: number, lessonId: string, materialId: string, show: ShareShow = SHARE_SHOW_NONE): { path: string; name: string } | null {
  const l = cleanLessons(workspace?.lessons).find((x) => x.id === lessonId && x.status !== "idea");
  const f = l?.files?.find((x) => x.id === materialId && (show.keys || x.kind !== "answerKey"));
  return f?.path && ownedPath(f.path, `${userId}/`) ? { path: f.path, name: f.name } : null;
}
