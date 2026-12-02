// Arise WorkHub: Academic Recovery Advisory referrals. A teacher shares one private form link with other
// teachers; each sends in a student with missing work and how much the student needs it (1 to 3). The
// referrals land in WorkHub, neediest first. No account is needed to fill in the form: the link is the key.
// The server is server/recoveryReferrals.ts.

export type Severity = 1 | 2 | 3;
export type ReferralStatus = "new" | "scheduled" | "done";
export type Laptop = "Yes" | "No" | "Not sure" | "";

export type Referral = {
  id: string;
  /** The teacher who sent it in. */
  teacher: string;
  student: string;
  grade: string;
  /** The class and what is missing. */
  work: string;
  severity: Severity;
  laptop: Laptop;
  notes: string;
  /** ISO time it came in. */
  createdAt: string;
  status: ReferralStatus;
};

export const REFERRAL_LIMITS = { teacher: 80, student: 80, grade: 20, work: 1500, notes: 1500, max: 500 } as const;

export const REFERRAL_STATUSES: ReferralStatus[] = ["new", "scheduled", "done"];
export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = { new: "New", scheduled: "Scheduled", done: "Done" };

export const SEVERITIES: { level: Severity; label: string; detail: string }[] = [
  { level: 3, label: "Highest need", detail: "The majority of the student's grades are failing." },
  { level: 2, label: "Moderate need", detail: "The student is failing one or two classes, or has many missing assignments that put a passing grade at risk." },
  { level: 1, label: "Some need", detail: "The student is passing but has a few missing assignments and a grade that is slipping." },
];

export const LAPTOP_CHOICES: Exclude<Laptop, "">[] = ["Yes", "No", "Not sure"];

/** What teachers read at the top of the form. */
export const FORM_INTRO = [
  "Thank you for recommending students who have missing work. Academic Recovery Advisory is a quiet room where students can finish missing assignments.",
  "I will do my best to accommodate all students. The goal is to have 5 to 10 students per day, max, so I will schedule students by need, starting with the highest severity.",
];

const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const longText = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

export const isSeverity = (v: unknown): v is Severity => v === 1 || v === 2 || v === 3;

/** A form from the public page, cleaned. Null when something required is missing. */
export function cleanSubmission(raw: any): Omit<Referral, "id" | "createdAt" | "status"> | { error: string } {
  const teacher = text(raw?.teacher, REFERRAL_LIMITS.teacher);
  const student = text(raw?.student, REFERRAL_LIMITS.student);
  const work = longText(raw?.work, REFERRAL_LIMITS.work);
  const severity = Number(raw?.severity);
  if (!teacher) return { error: "Please add your name." };
  if (!student) return { error: "Please add the student's name." };
  if (!work) return { error: "Please say which class and what work is missing." };
  if (!isSeverity(severity)) return { error: "Please pick how much the student needs this (1, 2 or 3)." };
  const laptop = LAPTOP_CHOICES.includes(raw?.laptop) ? (raw.laptop as Laptop) : "";
  return { teacher, student, grade: text(raw?.grade, REFERRAL_LIMITS.grade), work, severity, laptop, notes: longText(raw?.notes, REFERRAL_LIMITS.notes) };
}

/** Saved referrals, cleaned (a bad row is dropped, not fixed up). */
export function cleanReferrals(raw: unknown): Referral[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Referral[] = [];
  for (const r of raw) {
    const id = text(r?.id, 40);
    if (!id || seen.has(id) || !isSeverity(Number(r?.severity))) continue;
    const student = text(r?.student, REFERRAL_LIMITS.student);
    if (!student) continue;
    seen.add(id);
    out.push({
      id, student, teacher: text(r?.teacher, REFERRAL_LIMITS.teacher), grade: text(r?.grade, REFERRAL_LIMITS.grade),
      work: longText(r?.work, REFERRAL_LIMITS.work), severity: Number(r.severity) as Severity,
      laptop: LAPTOP_CHOICES.includes(r?.laptop) ? r.laptop : "", notes: longText(r?.notes, REFERRAL_LIMITS.notes),
      createdAt: text(r?.createdAt, 40), status: REFERRAL_STATUSES.includes(r?.status) ? r.status : "new",
    });
  }
  return out.slice(0, REFERRAL_LIMITS.max);
}

/** Neediest first; done ones last; oldest first within a level (they have waited longest). */
export function sortReferrals(list: Referral[]): Referral[] {
  return [...list].sort((a, b) =>
    Number(a.status === "done") - Number(b.status === "done") || b.severity - a.severity || a.createdAt.localeCompare(b.createdAt));
}

export function countBySeverity(list: Referral[]): Record<Severity, number> {
  const out: Record<Severity, number> = { 1: 0, 2: 0, 3: 0 };
  for (const r of list) if (r.status !== "done") out[r.severity]++;
  return out;
}

const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
/** The referrals as spreadsheet text (comma separated, quoted). */
export function referralsCsv(list: Referral[]): string {
  const head = ["Severity", "Status", "Student", "Grade", "Teacher", "Missing work", "Laptop", "Notes", "Sent"];
  return [head, ...list.map((r) => [r.severity, REFERRAL_STATUS_LABEL[r.status], r.student, r.grade, r.teacher, r.work, r.laptop, r.notes, r.createdAt])]
    .map((row) => row.map(csvCell).join(",")).join("\n");
}

/** A private form link's token: 32 lower-case letters and digits. */
export const FORM_TOKEN = /^[a-f0-9]{32}$/;
