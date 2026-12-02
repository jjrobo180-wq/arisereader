import { monthStartMs, nextYearMonth } from "./schoolTime";
import { bookKey } from "../shared/bookIdentity";
import { isSampleAccount } from "../shared/sampleAccounts";
import { supabase, getAdminSupabase } from "./supabase";
import { advisoriesForSchool, advisoryName } from "../shared/advisories";
import bcrypt from "bcryptjs";
import { lookupPages } from "./bookPages";
import { cleanPages, pointsForBook } from "../shared/bookPoints";
import { EYE_GAZE_LESSONS, lessonRows } from "../shared/eyegaze/lessons";
import { lessonsToHide, planQuestions, rowDiffers } from "./eyeGazeLessonSync";

/** Set by the routes: tells a reader's phone about a new message (Arise Reader app notifications). */
let onReaderMessage: ((userId: number, senderType: string, text: string) => void) | null = null;
export function setReaderMessageListener(f: typeof onReaderMessage) { onReaderMessage = f; }

let bookQuizzes: any[] = [];

// Retry wrapper for Supabase queries - handles intermittent connectivity failures
async function withRetry<T>(fn: () => Promise<T>, retries = 5, delayMs = 1000): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const result = await fn();
      return result;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs));
      }
    }
  }
  throw lastError;
}

// Simple in-memory cache with TTL - does NOT cache empty results
const cache = new Map<string, { data: any; expires: number }>();
// The same lookup asked for by several requests at once (a page opening fires a dozen requests,
// each checking the same session) runs once, and they all share its answer.
const inFlight = new Map<string, Promise<unknown>>();
/** Drops every kept session of this user, so the next request reads their account fresh. */
export function forgetUserSessions(userId: number) {
  for (const [key, entry] of cache) if (key.startsWith("session_") && Number(entry.data?.user?.id) === Number(userId)) cache.delete(key);
}
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const cachedEntry = cache.get(key);
  if (cachedEntry && Date.now() < cachedEntry.expires) {
    return cachedEntry.data as T;
  }
  const running = inFlight.get(key);
  if (running) return running as Promise<T>;
  const job = fn();
  inFlight.set(key, job);
  let data: T;
  try { data = await job; } finally { inFlight.delete(key); }
  // Only cache non-empty results to avoid caching failed fetches
  if (Array.isArray(data) ? data.length > 0 : data != null) {
    cache.set(key, { data, expires: Date.now() + ttlMs });
  }
  return data;
}

// Clear cache entries matching a prefix
const inMonth = (iso: unknown, startMs: number, endMs: number) => {
  const t = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isFinite(t) && t >= startMs && t < endMs;
};

/** A student's points between two times: passed book quizzes (worth what the database says),
 *  10 for each passed eye-gaze quiz, plus points a teacher gave (already summed for the window). */
function windowPoints(user: any, startMs: number, endMs: number, manualPoints: number) {
  const attempts = (user.attempts || []).filter((a: any) => Number(a.book_id) > 0 && inMonth(a.completed_at, startMs, endMs));
  const eyeGaze = (user.eye_gaze_attempts || []).filter((a: any) => a.total > 0 && inMonth(a.completed_at, startMs, endMs));
  const customEyeGaze = (user.custom_eye_gaze_attempts || []).filter((a: any) => a.status === "completed" && a.total > 0 && inMonth(a.completed_at, startMs, endMs));
  const passedQuiz = (a: any) => Number(a.total) > 0 && Number(a.score) >= Math.ceil(Number(a.total) * 0.7);
  const points = attempts.reduce((sum: number, a: any) => sum + Number(a.points_earned || 0), 0)
    + eyeGaze.filter(passedQuiz).length * 10 + customEyeGaze.filter(passedQuiz).length * 10 + manualPoints;
  return {
    points,
    quizzesTaken: attempts.length + eyeGaze.length + customEyeGaze.length,
    quizzesPassed: attempts.filter(passedQuiz).length + eyeGaze.filter(passedQuiz).length + customEyeGaze.filter(passedQuiz).length,
  };
}

/** A quiz attempt that was already turned in. */
export class AlreadySubmittedError extends Error {
  constructor() {
    super("This quiz was already turned in.");
    this.name = "AlreadySubmittedError";
  }
}

/** Answers saved on an attempt, as a plain question id -> letter map. */
function lockedAnswers(raw: unknown): Record<string, string> {
  let value = raw;
  if (typeof value === "string") { try { value = JSON.parse(value); } catch { value = null; } }
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) if (typeof v === "string" && v) out[k] = v;
  return out;
}

const answerLocks = new Map<string, { tail: Promise<unknown>; pending: number }>();

export function clearCache(prefix: string) {
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

// Helper to fetch with retry that returns data or null (for .single() queries)
async function fetchSingle(query: any, retries = 5): Promise<any> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data, error } = await query;
      if (error && error.code !== 'PGRST116') {
        // PGRST116 = no rows found, which is a valid result (null)
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, 1000));
          continue;
        }
      }
      return data;
    } catch (err) {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000));
      } else {
        return null;
      }
    }
  }
  return null;
}

/** fetchSingle, but when every try fails it throws (fetchSingle's null would read as "no such row"). */
async function fetchSingleOrThrow(query: any, retries = 3): Promise<any> {
  let last: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data, error } = await query;
      if (!error || error.code === 'PGRST116') return data ?? null;
      last = error;
    } catch (err) { last = err; }
    if (attempt < retries) await new Promise(r => setTimeout(r, 700));
  }
  throw new Error(`database unavailable: ${(last as any)?.message || last}`);
}

// Helper to fetch lists with retry
async function fetchList(query: any, retries = 5): Promise<any[]> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data, error } = await query;
      if (error) {
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, 1000));
          continue;
        }
        return [];
      }
      return data || [];
    } catch (err) {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000));
      } else {
        return [];
      }
    }
  }
  return [];
}

// Map snake_case DB rows to camelCase objects that routes.ts expects
function mapUser(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    username: row.username,
    password: row.password,
    displayName: row.display_name,
    isAdmin: row.is_admin,
    totalPoints: Number(row.total_points || 0),
    createdAt: row.created_at,
    assessment_prompt_seen_at: row.assessment_prompt_seen_at,
    is_eye_gaze_user: row.is_eye_gaze_user,
    role: row.role || 'student',
    teacherId: row.teacher_id || null,
    directoryTeacherName: row.directory_teacher_name || null,
    approvedByTeacher: row.approved_by_teacher !== false,
    accountApproved: row.account_approved !== false,
    email: row.email || null,
    school_id: row.school_id || null,
    archivedAt: row.archived_at || null,
    studentNumber: row.student_number || null,
    mustChangePassword: !!row.must_change_password,
  };
}

function mapBook(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    ageGroup: row.age_group,
    coverUrl: row.cover_url,
    description: row.description,
    pointsValue: Number(row.points_value ?? 0),
    readUrl: row.read_url || null,
  };
}

function mapQuestion(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    bookId: row.book_id,
    questionText: row.question_text,
    optionA: row.option_a,
    optionB: row.option_b,
    optionC: row.option_c,
    optionD: row.option_d,
    correctAnswer: String(row.correct_answer || "").trim().toUpperCase(),
    questionOrder: row.question_order,
  };
}

function mapAttempt(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    userId: row.user_id,
    bookId: row.book_id,
    score: row.score,
    totalQuestions: row.total,
    pointsEarned: Number(row.points_earned || 0),
    completedAt: row.completed_at,
    proctorType: row.proctor_type || null,
    proctorUserId: row.proctor_user_id ?? null,
    proctorName: row.proctor_name || null,
  };
}

function mapMessage(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    userId: row.user_id,
    senderType: row.sender_type,
    messageText: row.message_text,
    linkUrl: row.link_url,
    isRead: row.is_read,
    createdAt: row.created_at,
  };
}

function mapSession(row: any) {
  if (!row) return undefined;
  return {
    id: row.id,
    token: row.token,
    userId: row.user_id,
    createdAt: row.created_at,
  };
}

/** Every row of books (PostgREST returns at most 1000 per request). */
async function allBookRows(columns: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < 200_000; from += 1000) {
    const { data, error } = await supabase.from("books").select(columns).order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** The error a second attempt at the same book gets. */
export function alreadyTaken() { return Object.assign(new Error("You have already taken this quiz"), { code: "ALREADY_TAKEN" }); }

/** Runs one book creation at a time per book, so two at once can't both add it. */
const bookLocks = new Map<string, Promise<unknown>>();
function withBookLock<T>(key: string, work: () => Promise<T>): Promise<T> {
  if (!key) return work();
  const before = bookLocks.get(key) || Promise.resolve();
  const run = before.catch(() => undefined).then(work);
  const tail = run.catch(() => undefined);
  bookLocks.set(key, tail);
  tail.then(() => { if (bookLocks.get(key) === tail) bookLocks.delete(key); });
  return run;
}

export async function seedData() {
  const seedPassword = process.env.ADMIN_SEED_PASSWORD;
  // Load quiz data at call time
  if (bookQuizzes.length === 0) {
    try {
      const { readFileSync } = require("node:fs");
      const { resolve } = require("node:path");
      const jsonPath = resolve(__dirname, "../shared/quizData.json");
      const raw = readFileSync(jsonPath, "utf-8");
      bookQuizzes = JSON.parse(raw);
    } catch (e) {
      console.error("Could not load quiz data:", e);
      return;
    }
  }

  // Check if books already exist
  const { data: existingBooks } = await supabase.from("books").select("id").limit(1);
  if (existingBooks && existingBooks.length > 0) {
    console.log("Seed data already exists, skipping.");
    return;
  }

  if (!seedPassword || seedPassword.length < 12) {
    throw new Error("ADMIN_SEED_PASSWORD (at least 12 characters) is required to seed an empty database");
  }

  // Seed books and questions
  for (let qi = 0; qi < bookQuizzes.length; qi++) {
    const quiz = bookQuizzes[qi];
    const { data: book, error: bookError } = await supabase
      .from("books")
      .insert({
        title: quiz.title,
        author: quiz.author,
        age_group: quiz.ageGroup,
        cover_url: quiz.coverUrl,
        description: quiz.description,
      })
      .select()
      .single();

    if (bookError || !book) {
      console.error(`Failed to insert book ${quiz.title}:`, bookError?.message);
      continue;
    }

    const questionRows = quiz.questions.map((q: any, i: number) => ({
      book_id: book.id,
      question_text: q.question,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      correct_answer: q.correct,
      question_order: i,
    }));

    const { error: qError } = await supabase.from("questions").insert(questionRows);
    if (qError) {
      console.error(`Failed to insert questions for ${quiz.title}:`, qError.message);
    }
  }

  // Create default admin
  const adminPassword = bcrypt.hashSync(seedPassword, 10);
  const { error: adminError } = await supabase.from("users").insert({
    username: "admin",
    password: adminPassword,
    display_name: "Teacher (Admin)",
    is_admin: true,
  });
  if (adminError) {
    console.error("Failed to create admin user:", adminError.message);
  } else {
    console.log("Seed data inserted: books, questions, and admin user created.");
  }
}

export interface IStorage {
  getUser(id: number): Promise<any>;
  getUserByUsername(username: string): Promise<any>;
  createUser(user: { username: string; password: string; displayName: string; schoolId?: number | null; studentNumber?: string | null; mustChangePassword?: boolean }): Promise<any>;
  getUserByStudentNumber(studentNumber: string): Promise<any>;
  setPasswordAndClearMustChange(userId: number, newPassword: string): Promise<void>;
  resetPassword(userId: number, newPassword: string): Promise<void>;
  getAllUsers(): Promise<any[]>;
  createSession(userId: number): Promise<any>;
  getSession(token: string): Promise<{ user: any } | null>;
  getSessionOrThrow(token: string): Promise<{ user: any } | null>;
  deleteSession(token: string): Promise<void>;
  getAllBooks(): Promise<any[]>;
  getBook(id: number): Promise<any>;
  getQuestionsByBook(bookId: number): Promise<any[]>;
  getAttempt(userId: number, bookId: number): Promise<any>;
  getAttemptAnyCopy(userId: number, bookId: number): Promise<any>;
  findSameBook(title: string, author: string): Promise<any>;
  sameBookIds(bookId: number): Promise<number[]>;
  createAttempt(userId: number, bookId: number, score: number, total: number, answers?: Record<string, string>, effectivePoints?: number, proctor?: { type: "parent" | "teacher" | "camera"; userId?: number | null; name: string } | null): Promise<any>;
  getUserAttempts(userId: number): Promise<any[]>;
  setAttemptPoints(attemptId: number, points: number): Promise<{ before: number; after: number } | null>;
  getUserMessages(userId: number): Promise<any[]>;
  createMessage(userId: number, senderType: string, text: string, linkUrl?: string): Promise<any>;
  markMessageRead(id: number): Promise<void>;
  markAllMessagesRead(userId: number): Promise<void>;
  getUnreadMessageCount(userId: number): Promise<number>;
  getUnreadStudentMessageCount(): Promise<number>;
  getAllStudentMessages(): Promise<any[]>;
  getSentMessages(): Promise<any[]>;
  markMessageReadById(id: number, userId: number): Promise<void>;
  getLeaderboard(): Promise<any[]>;
  getStudentDetail(userId: number): Promise<any>;
  createBookWithQuestions(book: any, quizQuestions: any[]): Promise<any>;
  updateBookCover(bookId: number, coverUrl: string): Promise<void>;
  getNotifsSeenAt(): Promise<string>;
  setNotifsSeenAt(): Promise<void>;
  getNotifSeenAt(key: string): Promise<string>;
  setNotifSeenAt(key: string): Promise<void>;
  getAnnouncement(): Promise<string>;
  setAnnouncement(text: string): Promise<void>;
  getSetting(key: string): Promise<string>;
  upsertSetting(key: string, value: string): Promise<void>;
  // Schools & Classes
  createSchool(name: string): Promise<any>;
  getAllSchools(): Promise<any[]>;
  getAllSchoolsOrThrow(): Promise<any[]>;
  createClass(schoolId: number, name: string): Promise<any>;
  getClassesBySchool(schoolId: number): Promise<any[]>;
  getAllClasses(): Promise<any[]>;
  deleteSchool(schoolId: number): Promise<void>;
  deleteClass(classId: number): Promise<void>;
  assignStudentToSchool(userId: number, schoolId: number | null): Promise<void>;
  assignStudentToClass(userId: number, classId: number | null): Promise<void>;
  getSchoolStats(): Promise<any[]>;
  getClassStats(schoolId: number): Promise<any[]>;
  // Monthly leaderboard
  getMonthlyLeaderboard(yearMonth: string): Promise<any[]>;
  /** The board from the first of one month up to (not including) the first of another: a school year is Aug–Aug. */
  getRangeLeaderboard(fromYearMonth: string, toYearMonth: string): Promise<any[]>;
  getPointsBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, number>>;
  getQuizzesBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, number>>;
  getWindowStatsBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, { points: number; quizzesTaken: number; quizzesPassed: number }>>;
  // Advisory leaderboard (grouped by teacher)
  getAdvisoryLeaderboard(): Promise<any[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number) {
    const data = await fetchSingle(supabase.from("users").select("*").eq("id", id).maybeSingle());
    return mapUser(data);
  }

  async getUserByUsername(username: string) {
    const data = await fetchSingle(supabase.from("users").select("*").eq("username", username).maybeSingle());
    if (data) return mapUser(data);
    // Some older accounts were saved with a space after the username. Sign-in trims what's typed, so
    // without this they could never be found, whatever the password.
    const spaced = await fetchSingle(supabase.from("users").select("*").eq("username", `${username} `).maybeSingle());
    return mapUser(spaced);
  }

  async createUser(user: { username: string; password: string; displayName: string; isEyeGazeUser?: boolean; role?: string; teacherId?: number | null; directoryTeacherName?: string | null; approvedByTeacher?: boolean; accountApproved?: boolean; email?: string | null; schoolId?: number | null; studentNumber?: string | null; mustChangePassword?: boolean }) {
    const { data, error } = await supabase
      .from("users")
      .insert({
        username: user.username,
        password: user.password,
        display_name: user.displayName,
        is_admin: false,
        is_eye_gaze_user: user.isEyeGazeUser || false,
        role: user.role || 'student',
        teacher_id: user.teacherId ?? null,
        directory_teacher_name: user.directoryTeacherName ?? null,
        approved_by_teacher: user.approvedByTeacher ?? true,
        account_approved: user.accountApproved ?? true,
        email: user.email || null,
        school_id: user.schoolId ?? null,
        student_number: user.studentNumber ?? null,
        must_change_password: user.mustChangePassword ?? false,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    clearCache('allUsers');
    clearCache('leaderboard');
    clearCache('monthlyLeaderboard');
    return mapUser(data);
  }

  async getUserByStudentNumber(studentNumber: string) {
    const { data } = await supabase.from("users").select("*").eq("student_number", studentNumber).maybeSingle();
    return mapUser(data);
  }

  /** Sets a new password directly, with no current-password check — used for the
   *  forced "set your own password" step after a teacher bulk-adds a student with
   *  a default password (their student number), and also clears the flag. */
  async setPasswordAndClearMustChange(userId: number, newPassword: string) {
    const hashed = await bcrypt.hash(newPassword, 10);
    const { error } = await supabase.from("users").update({ password: hashed, must_change_password: false }).eq("id", userId);
    if (error) throw new Error("Couldn't save your password. Try again.");
    // Their signed-in session is kept for two minutes, still saying "must change password": forget
    // it now, or the app keeps showing "Saving…" until it runs out.
    forgetUserSessions(userId);
  }

  async resetPassword(userId: number, newPassword: string) {
    await supabase.from("users").update({ password: newPassword }).eq("id", userId);
  }

  async getAllUsers() {
    return cached('allUsers', 300000, async () => {
      const data = await fetchList(supabase.from("users").select("*").eq("is_admin", false));
      // Archived profiles are hidden everywhere except the admin's archive list.
      return data.filter((row: any) => !row.archived_at).map(mapUser);
    });
  }

  async createSession(userId: number) {
    const token = crypto.randomUUID();
    const data = await fetchSingle(
      supabase.from("sessions").insert({ token, user_id: userId }).select().maybeSingle()
    );
    if (!data) throw new Error("Failed to create session");
    cache.delete('session_' + token);
    return mapSession(data);
  }

  async getSession(token: string) {
    try { return await this.getSessionOrThrow(token); } catch { return null; }
  }

  /** Like getSession, but a database that can't be reached throws instead of looking like "not signed in". The sign-in
   *  check uses it, so a database hiccup (a deploy, a slow moment) answers "try again" and nobody is signed out of the
   *  iPhone app for it (Dec 2, 2026). */
  async getSessionOrThrow(token: string): Promise<{ user: any } | null> {
    return cached('session_' + token, 120000, async () => {
      const session = await fetchSingleOrThrow(
        supabase.from("sessions").select("*").eq("token", token).maybeSingle()
      );
      if (!session) return null;
      const user = await fetchSingleOrThrow(
        supabase.from("users").select("*").eq("id", session.user_id).maybeSingle()
      );
      // An archived profile is signed out everywhere.
      if (!user || user.archived_at) return null;
      return { user: mapUser(user) };
    });
  }

  async deleteSession(token: string) {
    cache.delete('session_' + token);
    await supabase.from("sessions").delete().eq("token", token);
  }

  async getAllBooks() {
    return cached('allBooks', 300000, async () => {
      // Fetch in chunks of 1000 to bypass Supabase/PostgREST row limit
      let allData: any[] = [];
      let offset = 0;
      const chunkSize = 1000;
      while (true) {
        const { data, error } = await supabase.from("books").select("*").order("id").range(offset, offset + chunkSize - 1);
        if (error || !data || data.length === 0) break;
        allData = allData.concat(data);
        if (data.length < chunkSize) break;
        offset += chunkSize;
      }
      return allData.map(mapBook);
    });
  }

  /** Ids of books that have quiz questions (cached with the book list, so clearing "allBooks" clears it). */
  async getQuizBookIds(): Promise<Set<number>> {
    return cached('allBooks_quizIds', 120000, async () => {
      const ids = new Set<number>();
      for (let offset = 0; offset < 200_000; offset += 1000) {
        const { data, error } = await supabase.from("questions").select("book_id").order("id").range(offset, offset + 999);
        if (error) throw new Error(error.message);
        for (const row of data || []) ids.add(Number(row.book_id));
        if (!data || data.length < 1000) break;
      }
      return ids;
    });
  }

  async getBook(id: number) {
    const data = await fetchSingle(supabase.from("books").select("*").eq("id", id).maybeSingle());
    return mapBook(data);
  }

  async getQuestionsByBook(bookId: number) {
    const data = await fetchList(
      supabase.from("questions").select("*").eq("book_id", bookId).order("question_order", { ascending: true })
    );
    return data.map(mapQuestion).filter((q): q is NonNullable<ReturnType<typeof mapQuestion>> => !!q);
  }

  /** A book already on the shelf that is the same book as this title and author, if any. */
  async findSameBook(title: string, author: string) {
    const key = bookKey(title, author);
    if (!key) return null;
    // Every book, read fresh (a plain select stops at 1000 rows, which hid newer books and let copies in).
    const rows = await allBookRows("*");
    return rows.find((b: any) => bookKey(b.title, b.author) === key) || null;
  }

  /** Every copy of the same book as this one (itself included), so a quiz can't be taken twice under two copies. */
  async sameBookIds(bookId: number): Promise<number[]> {
    const { data: book } = await supabase.from("books").select("title, author").eq("id", bookId).maybeSingle();
    const key = book ? bookKey(book.title, book.author) : "";
    if (!key) return [bookId];
    const data = await allBookRows("id, title, author");
    const ids = data.filter((b: any) => bookKey(b.title, b.author) === key).map((b: any) => Number(b.id));
    return ids.includes(bookId) ? ids : [bookId, ...ids];
  }

  /** This student's attempt at this book, under this copy or any other copy of the same book. */
  async getAttemptAnyCopy(userId: number, bookId: number) {
    const own = await this.getAttempt(userId, bookId);
    if (own) return own;
    const ids = (await this.sameBookIds(bookId)).filter((id) => id !== bookId);
    if (!ids.length) return null;
    const { data } = await supabase.from("attempts").select("*").eq("user_id", userId).in("book_id", ids).limit(1);
    return data && data[0] ? mapAttempt(data[0]) : null;
  }

  async getAttempt(userId: number, bookId: number) {
    const data = await fetchSingle(
      supabase.from("attempts").select("*").eq("user_id", userId).eq("book_id", bookId).maybeSingle()
    );
    return mapAttempt(data);
  }

  async createAttempt(
    userId: number,
    bookId: number,
    score: number,
    total: number,
    answers?: Record<string, string>,
    effectivePoints?: number,
    proctor?: { type: "parent" | "teacher" | "camera"; userId?: number | null; name: string } | null
  ) {
    // A student takes each book's quiz once, ever, on any copy of the book. Checked again right
    // here, one save at a time per student and book, so two taps or two tabs can't both get in.
    const book = await fetchSingle(supabase.from("books").select("title, author").eq("id", bookId).maybeSingle());
    const key = book ? bookKey(book.title, book.author) : "";
    return withBookLock(`attempt:${userId}:${key || bookId}`, async () => {
      if (await this.getAttemptAnyCopy(userId, bookId)) throw alreadyTaken();
      try {
        return await this.saveAttempt(userId, bookId, score, total, answers, effectivePoints, proctor);
      } catch (e: any) {
        // The database refuses a second attempt too (migrations/one_copy_per_book_20261023.sql).
        if (/already_taken_this_book|duplicate key|23505/i.test(String(e?.message || e?.code || "")) || await this.getAttemptAnyCopy(userId, bookId)) throw alreadyTaken();
        throw e;
      }
    });
  }

  private async saveAttempt(
    userId: number,
    bookId: number,
    score: number,
    total: number,
    answers?: Record<string, string>,
    effectivePoints?: number,
    proctor?: { type: "parent" | "teacher" | "camera"; userId?: number | null; name: string } | null
  ) {
    // Get the book's points value (use override if provided)
    let bookPoints: number;
    if (effectivePoints !== undefined && effectivePoints !== null) {
      bookPoints = Number(effectivePoints);
    } else {
      const book = await fetchSingle(supabase.from("books").select("points_value").eq("id", bookId).maybeSingle());
      bookPoints = Number(book?.points_value ?? 0);
    }
    const passingScore = Math.ceil(total * 0.70);
    const passed = score >= passingScore;
    const pointsEarned = passed && total > 0 ? bookPoints : 0;
    const data = await fetchSingle(
      supabase.from("attempts").insert({
        user_id: userId,
        book_id: bookId,
        score,
        total,
        points_earned: pointsEarned,
        answers: answers || null,
        proctor_type: proctor?.type || null,
        proctor_user_id: proctor?.userId ?? null,
        proctor_name: proctor?.name || null,
      }).select().maybeSingle()
    );
    if (!data) throw new Error("Failed to create attempt");
    // Update user's total_points
    if (passed && pointsEarned > 0) {
      const { data: userData } = await supabase.from("users").select("total_points").eq("id", userId).single();
      const currentPoints = Number(userData?.total_points || 0);
      await supabase.from("users").update({ total_points: Math.round((currentPoints + pointsEarned) * 10) / 10 }).eq("id", userId).then(() => {}, () => {});
    }
    clearCache("leaderboard");
    clearCache("allUsers");
    clearCache("monthlyLeaderboard_");
    clearCache("eye_gaze_leaderboard");
    clearCache("session_");
    return { ...mapAttempt(data), passed, passingScore, bookPoints };
  }

  /** Sets one attempt's points (for example when a reviewer removes them) and moves the student's total by the difference. */
  async setAttemptPoints(attemptId: number, points: number) {
    const row = await fetchSingle(supabase.from("attempts").select("user_id, points_earned").eq("id", attemptId).maybeSingle());
    if (!row) return null;
    const before = Number(row.points_earned || 0);
    const after = Math.max(0, Number(points) || 0);
    const delta = after - before;
    if (delta !== 0) {
      const { error } = await supabase.from("attempts").update({ points_earned: after }).eq("id", attemptId);
      if (error) throw new Error(error.message);
      const { data: userData } = await supabase.from("users").select("total_points").eq("id", row.user_id).single();
      const total = Math.max(0, Math.round((Number(userData?.total_points || 0) + delta) * 10) / 10);
      await supabase.from("users").update({ total_points: total }).eq("id", row.user_id);
      clearCache("leaderboard");
      clearCache("allUsers");
      clearCache("monthlyLeaderboard_");
      clearCache("session_");
    }
    return { before, after };
  }

  async getUserAttempts(userId: number) {
    const data = await fetchList(supabase.from("attempts").select("*").eq("user_id", userId));
    return data.map(mapAttempt);
  }

  async getUserMessages(userId: number) {
    const data = await fetchList(
      supabase.from("messages").select("*").eq("user_id", userId).order("created_at", { ascending: true })
    );
    return data.map(mapMessage);
  }

  async createMessage(userId: number, senderType: string, text: string, linkUrl?: string) {
    const data = await fetchSingle(
      supabase.from("messages").insert({
        user_id: userId,
        sender_type: senderType,
        message_text: text,
        link_url: linkUrl || null,
      }).select().maybeSingle()
    );
    if (!data) throw new Error("Failed to create message");
    // A message to a reader (from their teacher, or the app): a notification on their phone too.
    if (senderType !== "student") { try { onReaderMessage?.(userId, senderType, text); } catch { /* the message is saved either way */ } }
    return mapMessage(data);
  }

  async markMessageRead(id: number) {
    await supabase.from("messages").update({ is_read: true }).eq("id", id);
  }

  async markAllMessagesRead(userId: number) {
    await supabase.from("messages").update({ is_read: true }).eq("user_id", userId).eq("sender_type", "teacher").eq("is_read", false);
  }

  async getUnreadMessageCount(userId: number) {
    const { data } = await supabase
      .from("messages")
      .select("id")
      .eq("user_id", userId)
      .eq("sender_type", "teacher")
      .eq("is_read", false);
    return data ? data.length : 0;
  }

  async getUnreadStudentMessageCount() {
    const { data } = await supabase
      .from("messages")
      .select("id")
      .eq("sender_type", "student")
      .eq("is_read", false);
    return data ? data.length : 0;
  }

  // The admin inbox. One query for the messages and one for the people in them; messages saved
  // under an admin's own id are old notes, not mail, and are left out.
  async getAllStudentMessages() {
    const msgs = await fetchList(
      supabase.from("messages").select("*").eq("sender_type", "student").order("created_at", { ascending: false }).limit(1000)
    );
    if (msgs.length === 0) return [];
    const people = await this.peopleById(msgs.map((m: any) => Number(m.user_id)));
    return msgs
      .filter((msg: any) => !people.get(Number(msg.user_id))?.is_admin)
      .map((msg: any) => {
        const person = people.get(Number(msg.user_id));
        return {
          id: msg.id,
          userId: msg.user_id,
          studentName: person?.display_name || "Unknown",
          studentUsername: person?.username || "",
          senderRole: person?.role || "student",
          messageText: msg.message_text,
          linkUrl: msg.link_url,
          isRead: msg.is_read,
          createdAt: msg.created_at,
        };
      });
  }

  async getSentMessages() {
    const msgs = await fetchList(
      supabase.from("messages").select("*").eq("sender_type", "teacher").order("created_at", { ascending: false }).limit(1000)
    );
    if (msgs.length === 0) return [];
    const people = await this.peopleById(msgs.map((m: any) => Number(m.user_id)));
    return msgs.map((msg: any) => {
      const person = people.get(Number(msg.user_id));
      return {
        id: msg.id,
        userId: msg.user_id,
        studentName: person?.display_name || "Unknown",
        studentUsername: person?.username || "",
        messageText: msg.message_text,
        linkUrl: msg.link_url,
        isRead: msg.is_read,
        createdAt: msg.created_at,
      };
    });
  }

  private async peopleById(ids: number[]): Promise<Map<number, any>> {
    const unique = Array.from(new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)));
    const map = new Map<number, any>();
    for (let i = 0; i < unique.length; i += 200) {
      const rows = await fetchList(
        supabase.from("users").select("id, display_name, username, role, is_admin").in("id", unique.slice(i, i + 200))
      );
      for (const row of rows) map.set(Number(row.id), row);
    }
    return map;
  }

  async markMessageReadById(id: number, userId: number) {
    await supabase
      .from("messages")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", userId);
  }

  async getLeaderboard() {
    return cached('leaderboard', 300000, async () => {
      const allUsers = await fetchList(
        supabase.from("users").select(
          "id, username, display_name, role, total_points, " +
          "attempts:attempts!attempts_user_id_fkey(points_earned, book_id, score, total), " +
          "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total), " +
          "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status), " +
          "manual_point_awards:manual_point_awards!manual_point_awards_student_id_fkey(points)"
        ).eq("is_admin", false).is("archived_at", null).not("username", "ilike", "sample%").neq("username", "tutorial-eye")
      );
      const leaderboardUsers = allUsers.filter((user: any) => (!user.role || user.role === "student") && !isSampleAccount(user));
      if (leaderboardUsers.length === 0) return [];

      const allBooks = await fetchList(supabase.from("books").select("id"));
      const totalBooks = allBooks.length;

      const result = leaderboardUsers.map((user: any) => {
        const regularAttempts = (user.attempts || []).filter((a: any) => Number(a.book_id) > 0);
        const eyeGazeAttempts = user.eye_gaze_attempts || [];
        const customAttempts = (user.custom_eye_gaze_attempts || []).filter((a: any) => a.status === "completed" && a.total > 0);
        const manualAwards = user.manual_point_awards || [];

        const regularPoints = regularAttempts.reduce((sum: number, a: any) => sum + Number(a.points_earned || 0), 0);
        const eyeGazePoints = eyeGazeAttempts.reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        const customEyeGazePoints = customAttempts.reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        const manualPoints = manualAwards.reduce((sum: number, a: any) => sum + Number(a.points || 0), 0);

        const calculatedPoints = regularPoints + eyeGazePoints + customEyeGazePoints + manualPoints;
        const totalPoints = Math.max(Number(user.total_points || 0), calculatedPoints);
        const completedEyeGaze = eyeGazeAttempts.filter((a: any) => a.total > 0).length;
        const passedQuiz = (a: any) => Number(a.total) > 0 && Number(a.score) >= Math.ceil(Number(a.total) * 0.7);
        const quizzesPassed = regularAttempts.filter(passedQuiz).length + eyeGazeAttempts.filter(passedQuiz).length + customAttempts.filter(passedQuiz).length;

        return {
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          totalPoints,
          quizzesTaken: regularAttempts.length + completedEyeGaze + customAttempts.length,
          quizzesPassed,
          totalBooks,
        };
      });
      return result.sort((a: any, b: any) => b.totalPoints - a.totalPoints);
    });
  }

  async getEyeGazeLeaderboard() {
    return cached('eye_gaze_leaderboard', 300000, async () => {
      const allUsers = await fetchList(
        supabase.from("users")
          .select(
            "id, username, display_name, " +
            "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total), " +
            "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status)"
          )
          .eq("is_admin", false)
          .eq("is_eye_gaze_user", true)
          .is("archived_at", null)
          .not("username", "ilike", "sample%").neq("username", "tutorial-eye")
      );
      if (allUsers.length === 0) return [];
      const result = allUsers.filter((user: any) => !isSampleAccount(user)).map((user: any) => {
        const standard = (user.eye_gaze_attempts || []).filter((a: any) => a.total > 0);
        const custom = (user.custom_eye_gaze_attempts || []).filter((a: any) => a.status === "completed" && a.total > 0);
        const totalScore = [...standard, ...custom].reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        return {
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          totalPoints: totalScore,
          quizzesTaken: standard.length + custom.length,
        };
      });
      return result.sort((a: any, b: any) => b.totalPoints - a.totalPoints);
    });
  }

  async getMonthlyEyeGazeLeaderboard(yearMonth: string) {
    return cached(`eye_gaze_leaderboard_${yearMonth}`, 300000, async () => {
      const allUsers = await fetchList(
        supabase.from("users")
          .select(
            "id, username, display_name, " +
            "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total, completed_at, created_at), " +
            "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status, completed_at)"
          )
          .eq("is_admin", false)
          .eq("is_eye_gaze_user", true)
          .is("archived_at", null)
          .not("username", "ilike", "sample%").neq("username", "tutorial-eye")
      );
      if (allUsers.length === 0) return [];
      const result = allUsers.filter((user: any) => !isSampleAccount(user)).map((user: any) => {
        const standard = (user.eye_gaze_attempts || []).filter((a: any) => {
          const d = a.completed_at || a.created_at;
          return d && d.startsWith(yearMonth) && a.total > 0;
        });
        const custom = (user.custom_eye_gaze_attempts || []).filter((a: any) => {
          const d = a.completed_at;
          return a.status === "completed" && d && d.startsWith(yearMonth) && a.total > 0;
        });
        const totalScore = [...standard, ...custom].reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        return {
          id: user.id,
          username: user.username,
          displayName: user.display_name,
          totalPoints: totalScore,
          quizzesTaken: standard.length + custom.length,
        };
      });
      return result.sort((a: any, b: any) => b.totalPoints - a.totalPoints);
    });
  }

  async getStudentDetail(userId: number) {
    const user = await fetchSingle(
      supabase.from("users").select("*").eq("id", userId).maybeSingle()
    );
    if (!user) return null;

    const [userAttempts, eyeGazeAttempts, customEyeGazeAttempts, manualAwards] = await Promise.all([
      fetchList(supabase.from("attempts").select("*").eq("user_id", userId).order("completed_at", { ascending: false })),
      fetchList(supabase.from("eye_gaze_attempts").select("score, total").eq("user_id", userId)),
      fetchList(supabase.from("custom_eye_gaze_attempts").select("score, total, status").eq("user_id", userId)),
      fetchList(supabase.from("manual_point_awards").select("points").eq("student_id", userId)),
    ]);

    const regularAttempts = userAttempts.filter((a: any) => Number(a.book_id) > 0);
    const allBooks = await fetchList(supabase.from("books").select("*"));
    const bookMap = new Map(allBooks.map((b) => [b.id, mapBook(b)]));

    const quizHistory = regularAttempts.map((a: any) => {
      const book = bookMap.get(a.book_id);
      return {
        bookId: a.book_id,
        title: book?.title || "Unknown",
        author: book?.author || "",
        coverUrl: book?.coverUrl,
        ageGroup: book?.ageGroup || "",
        pointsValue: book?.pointsValue || 10,
        score: a.score,
        total: a.total,
        pointsEarned: a.points_earned || 0,
        completedAt: a.completed_at,
        proctorType: a.proctor_type || null,
        proctorUserId: a.proctor_user_id ?? null,
        proctorName: a.proctor_name || null,
      };
    });

    const regularPoints = regularAttempts.reduce((sum: number, a: any) => sum + Number(a.points_earned || 0), 0);
    const completedEyeGaze = eyeGazeAttempts.filter((a: any) => a.total > 0);
    const eyeGazePoints = completedEyeGaze.reduce((sum: number, a: any) => sum + (a.score >= Math.ceil(a.total * 0.7) ? 10 : 0), 0);
    const completedCustom = customEyeGazeAttempts.filter((a: any) => a.status === "completed" && a.total > 0);
    const customEyeGazePoints = completedCustom.reduce((sum: number, a: any) => sum + (a.score >= Math.ceil(a.total * 0.7) ? 10 : 0), 0);
    const manualPoints = manualAwards.reduce((sum: number, a: any) => sum + Number(a.points || 0), 0);
    const calculatedPoints = regularPoints + eyeGazePoints + customEyeGazePoints + manualPoints;
    const totalPoints = Math.max(Number(user.total_points || 0), calculatedPoints);
    const quizzesTaken = regularAttempts.length + completedEyeGaze.length + completedCustom.length;

    const userMessages = await fetchList(
      supabase.from("messages").select("*").eq("user_id", userId).order("created_at", { ascending: true })
    );

    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        createdAt: user.created_at,
        schoolId: user.school_id || null,
      },
      totalPoints,
      quizzesTaken,
      totalBooks: allBooks ? allBooks.length : 0,
      schoolId: user.school_id || null,
      quizHistory,
      messages: (userMessages || []).map(mapMessage),
    };
  }

  async createBookWithQuestions(book: any, quizQuestions: any[]) {
    // A.R.I.S.E.'s own points (shared/bookPoints.ts). A value the admin chose
    // (pointsSetByAdmin), or one the caller fixes for the site's own reads, news and
    // lessons (keepPoints), is used as it is. Every other new book quiz is worked out
    // from the book's length and grade band; the page count comes from the caller or,
    // failing that, from Open Library.
    let resolvedPoints = Number(book.pointsValue || 0);
    if (!book.keepPoints && !book.pointsSetByAdmin) {
      let pages = cleanPages(book.pages);
      if (pages === null && book.title && book.author) pages = await lookupPages(book.title, book.author);
      resolvedPoints = pointsForBook({ band: book.gradeBand || book.ageGroup, pages });
    }
    // Two requests for the same book at once (a double tap on Create Quiz) wait their turn, so the
    // second sees the first one's row instead of adding another copy.
    return withBookLock(bookKey(book.title, book.author), () => this.createBookLocked(book, quizQuestions, resolvedPoints));
  }

  private async createBookLocked(book: any, quizQuestions: any[], resolvedPoints: number) {
    // One copy of each book: the same book already here keeps its quiz (or gets this one if it
    // had none) instead of a second copy appearing on the shelf (shared/bookIdentity.ts).
    const twin = await this.findSameBook(book.title, book.author);
    if (twin) {
      const { count } = await supabase.from("questions").select("id", { count: "exact", head: true }).eq("book_id", twin.id);
      if (!count && quizQuestions.length) {
        const rows = quizQuestions.map((q, i) => ({ book_id: twin.id, question_text: q.question, option_a: q.options[0], option_b: q.options[1], option_c: q.options[2], option_d: q.options[3], correct_answer: q.correct, question_order: i }));
        const { error } = await supabase.from("questions").insert(rows);
        if (error) throw new Error(error.message);
      }
      clearCache('allBooks');
      return mapBook(twin);
    }
    const { data: created, error: bookError } = await supabase
      .from("books")
      .insert({
        title: book.title,
        author: book.author,
        age_group: book.ageGroup,
        cover_url: book.coverUrl || null,
        description: book.description || "",
        points_value: resolvedPoints,
        read_url: book.readUrl || null,
      })
      .select()
      .single();
    if (bookError) {
      // The database keeps one row per book (migrations/one_copy_per_book_20261023.sql): use that one.
      if (/duplicate key|books_one_copy_per_book|23505/i.test(`${bookError.message} ${(bookError as any).code || ""}`)) {
        const again = await this.findSameBook(book.title, book.author);
        if (again) { clearCache('allBooks'); return mapBook(again); }
      }
      throw new Error(bookError.message);
    }

    const questionRows = quizQuestions.map((q, i) => ({
      book_id: created.id,
      question_text: q.question,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      correct_answer: q.correct,
      question_order: i,
    }));

    const { error: qError } = await supabase.from("questions").insert(questionRows);
    if (qError) throw new Error(qError.message);

    clearCache('allBooks');
    return mapBook(created);
  }

  async updateBookCover(bookId: number, coverUrl: string) {
    await supabase.from("books").update({ cover_url: coverUrl }).eq("id", bookId);
    clearCache('allBooks');
  }

  // Quiz requests
  async createQuizRequest(userId: number, bookTitle: string, author?: string) {
    const { data, error } = await supabase
      .from("quiz_requests")
      .insert({ user_id: userId, book_title: bookTitle, author: author || null })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getQuizRequests() {
    const { data, error } = await supabase
      .from("quiz_requests")
      .select("*, users!inner(username, display_name)")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      bookTitle: r.book_title,
      author: r.author,
      status: r.status,
      createdAt: r.created_at,
      studentName: r.users?.display_name || r.users?.username || "Unknown",
    }));
  }

  async updateQuizRequestStatus(id: number, status: string) {
    await supabase.from("quiz_requests").update({ status }).eq("id", id);
  }

  // Change password
  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const user = await fetchSingle(supabase.from("users").select("password").eq("id", userId).maybeSingle());
    if (!user) throw new Error("User not found");
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new Error("Current password is incorrect");
    const hashed = await bcrypt.hash(newPassword, 10);
    await supabase.from("users").update({ password: hashed }).eq("id", userId);
  }

  // Update display name
  async updateDisplayName(userId: number, displayName: string) {
    const { data, error } = await supabase
      .from("users")
      .update({ display_name: displayName })
      .eq("id", userId)
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Session entries cache the mapped user for two minutes. Clear every active
    // session for this user so /api/me and the app header immediately see the
    // new display name instead of restoring the old cached name.
    const { data: sessions } = await supabase
      .from("sessions")
      .select("token")
      .eq("user_id", userId);
    for (const session of sessions || []) {
      if (session?.token) cache.delete("session_" + session.token);
    }
    cache.delete("allUsers");
    cache.delete("leaderboard");

    return data;
  }

  // Proctor password
  async getNotifsSeenAt(): Promise<string> {
    const data = await fetchSingle(supabase.from("settings").select("value").eq("key", "notifs_seen_at").maybeSingle());
    return data?.value || "";
  }

  async setNotifsSeenAt(): Promise<void> {
    const { error: updateError } = await supabase.from("settings").update({ value: new Date().toISOString() }).eq("key", "notifs_seen_at");
    if (updateError) {
      const { error: insertError } = await supabase.from("settings").insert({ key: "notifs_seen_at", value: new Date().toISOString() });
      if (insertError) throw new Error(insertError.message);
    }
  }

  async getNotifSeenAt(key: string): Promise<string> {
    const data = await fetchSingle(supabase.from("settings").select("value").eq("key", `${key}_seen_at`).maybeSingle());
    return data?.value || "";
  }

  async setNotifSeenAt(key: string): Promise<void> {
    const settingsKey = `${key}_seen_at`;
    const { error } = await supabase.from("settings").update({ value: new Date().toISOString() }).eq("key", settingsKey);
    if (error) throw new Error(error.message);
    // If update affected 0 rows, insert instead
    const existing = await fetchList(supabase.from("settings").select("id").eq("key", settingsKey).limit(1));
    if (existing.length === 0) {
      await supabase.from("settings").insert({ key: settingsKey, value: new Date().toISOString() });
    }
  }

  async getProctorPassword(): Promise<string> {
    return cached('proctorPassword', 300000, async () => {
      const data = await fetchSingle(supabase.from("settings").select("value").eq("key", "proctor_password").maybeSingle());
      return data?.value || "";
    });
  }

  async setProctorPassword(password: string) {
    // Use update + fallback insert (upsert without onConflict crashes)
    const { error: updateError } = await supabase.from("settings").update({ value: password }).eq("key", "proctor_password");
    if (updateError) {
      // Row might not exist yet, try insert
      const { error: insertError } = await supabase.from("settings").insert({ key: "proctor_password", value: password });
      if (insertError) throw new Error(insertError.message);
    }
    clearCache('proctorPassword');
  }

  async getAnnouncement(): Promise<string> {
    return cached('announcement', 300000, async () => {
      const data = await fetchSingle(supabase.from("settings").select("value").eq("key", "announcement").maybeSingle());
      return data?.value || "";
    });
  }

  async setAnnouncement(text: string): Promise<void> {
    // Use update + fallback insert (upsert without onConflict crashes)
    const { error: updateError } = await supabase.from("settings").update({ value: text }).eq("key", "announcement");
    if (updateError) {
      const { error: insertError } = await supabase.from("settings").insert({ key: "announcement", value: text });
      if (insertError) throw new Error(insertError.message);
    }
    clearCache('announcement');
  }

  async getSetting(key: string): Promise<string> {
    return cached(`setting_${key}`, 300000, async () => {
      const data = await fetchSingle(supabase.from("settings").select("value").eq("key", key).maybeSingle());
      return data?.value || "";
    });
  }

  async upsertSetting(key: string, value: string): Promise<void> {
    const { error } = await supabase.from("settings").upsert({ key, value }, { onConflict: "key" });
    if (error) throw new Error(error.message);
    clearCache(`setting_${key}`);
  }

  // ─── Schools & Classes ────────────────────────────────────────────────

  async createSchool(name: string) {
    const { data, error } = await supabase.from("schools").insert({ name }).select().single();
    if (error) throw new Error(error.message);
    clearCache('allSchools');
    return data;
  }

  // The list grows as schools are picked from the US directory at sign-up, so it is
  // read a page at a time (one request returns at most 1,000 rows) and kept for a minute.
  // A list that was cut short by a failed request is never kept.
  private async loadSchools(): Promise<{ list: any[]; complete: boolean }> {
    const kept = cache.get('allSchools');
    if (kept && Date.now() < kept.expires) return { list: kept.data as any[], complete: true };
    const all: any[] = [];
    for (let from = 0; from < 200000; from += 1000) {
      // ordered by id as well, so two schools with the same name can't swap pages between requests
      const { data, error } = await supabase.from("schools").select("*").order("name", { ascending: true }).order("id", { ascending: true }).range(from, from + 999);
      if (error) return { list: all, complete: false };
      all.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    cache.set('allSchools', { data: all, expires: Date.now() + 60000 });
    return { list: all, complete: true };
  }

  async getAllSchools() {
    // a copy, so a caller that sorts or filters in place can't change the kept list
    return (await this.loadSchools()).list.slice();
  }

  /** The same list, but it throws if it could not be read in full. For code that would make duplicates from a short list. */
  async getAllSchoolsOrThrow() {
    const { list, complete } = await this.loadSchools();
    if (!complete) throw new Error("The list of schools could not be read.");
    return list.slice();
  }

  async createClass(schoolId: number, name: string) {
    const { data, error } = await supabase.from("classes").insert({ school_id: schoolId, name }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getClassesBySchool(schoolId: number) {
    const data = await fetchList(supabase.from("classes").select("*").eq("school_id", schoolId).order("name", { ascending: true }));
    return data;
  }

  async getAllClasses() {
    const data = await fetchList(supabase.from("classes").select("*, schools(id, name)").order("name", { ascending: true }));
    return data;
  }

  async deleteSchool(schoolId: number) {
    // First null out school_id and class_id on any students in this school's classes
    const { data: classes } = await supabase.from("classes").select("id").eq("school_id", schoolId);
    if (classes && classes.length > 0) {
      const classIds = classes.map((c: any) => c.id);
      await supabase.from("users").update({ class_id: null }).in("class_id", classIds);
      await supabase.from("classes").delete().eq("school_id", schoolId);
    }
    // Null out school_id on remaining students
    await supabase.from("users").update({ school_id: null }).eq("school_id", schoolId);
    const { error } = await supabase.from("schools").delete().eq("id", schoolId);
    clearCache('allSchools');
    if (error) throw new Error(error.message);
  }

  async deleteClass(classId: number) {
    // First null out class_id on any students in this class
    await supabase.from("users").update({ class_id: null }).eq("class_id", classId);
    const { error } = await supabase.from("classes").delete().eq("id", classId);
    if (error) throw new Error(error.message);
  }

  async assignStudentToSchool(userId: number, schoolId: number | null) {
    await supabase.from("users").update({ school_id: schoolId }).eq("id", userId);
  }

  async assignStudentToClass(userId: number, classId: number | null) {
    await supabase.from("users").update({ class_id: classId }).eq("id", userId);
  }

  async getSchoolStats() {
    const { data: schools } = await supabase.from("schools").select("*").order("name", { ascending: true });
    if (schools.length === 0) return [];

    const result = [];
    for (const school of schools) {
      const { data: people } = await supabase.from("users").select("id, username, display_name, role, total_points").eq("school_id", school.id).eq("is_admin", false).is("archived_at", null);
      const students = (people || []).filter((u: any) => (!u.role || u.role === "student") && !isSampleAccount(u));
      const studentCount = students ? students.length : 0;
      const totalPoints = students.reduce((sum: number, s: any) => sum + Number(s.total_points || 0), 0);

      const { data: classes } = await supabase.from("classes").select("id, name").eq("school_id", school.id);

      // Get all attempts for students in this school
      let quizzesCompleted = 0;
      if (students && students.length > 0) {
        const studentIds = students.map((s: any) => s.id);
        for (const sid of studentIds) {
          const { count } = await supabase.from("attempts").select("id", { count: "exact" }).eq("user_id", sid);
          quizzesCompleted += count || 0;
        }
      }

      result.push({
        id: school.id,
        name: school.name,
        studentCount,
        totalPoints,
        quizzesCompleted,
        classes: classes || [],
      });
    }
    return result;
  }

  async getClassStats(schoolId: number) {
    const { data: classes } = await supabase.from("classes").select("*").eq("school_id", schoolId).order("name", { ascending: true });
    if (classes.length === 0) return [];

    const result = [];
    for (const cls of classes) {
      const { data: people } = await supabase.from("users").select("id, username, display_name, role, total_points").eq("class_id", cls.id).eq("is_admin", false).is("archived_at", null);
      const students = (people || []).filter((u: any) => (!u.role || u.role === "student") && !isSampleAccount(u));
      const studentCount = students ? students.length : 0;
      const totalPoints = students.reduce((sum: number, s: any) => sum + Number(s.total_points || 0), 0);

      let quizzesCompleted = 0;
      if (students && students.length > 0) {
        for (const s of students) {
          const { count } = await supabase.from("attempts").select("id", { count: "exact" }).eq("user_id", s.id);
          quizzesCompleted += count || 0;
        }
      }

      result.push({
        id: cls.id,
        name: cls.name,
        studentCount,
        totalPoints,
        quizzesCompleted,
      });
    }
    return result;
  }

  // ─── Monthly Leaderboard ──────────────────────────────────────────────

  async getMonthlyLeaderboard(yearMonth: string) {
    return this.getRangeLeaderboard(yearMonth, nextYearMonth(yearMonth));
  }

  async getRangeLeaderboard(yearMonth: string, toYearMonth: string) {
    // Same cache family as the monthly board ("monthlyLeaderboard_"), so a new quiz pass clears both.
    return cached('monthlyLeaderboard_' + yearMonth + (toYearMonth === nextYearMonth(yearMonth) ? "" : `_to_${toYearMonth}`), 300000, async () => {
      // the month runs from midnight Mountain Time on the 1st, not midnight in London
      const startMs = monthStartMs(yearMonth);
      const endMs = monthStartMs(toYearMonth);
      const nextMonth = `${toYearMonth}-01`;

      const allUsers = await fetchList(
        supabase.from("users").select(
          "id, username, display_name, role, " +
          "attempts:attempts!attempts_user_id_fkey(points_earned, completed_at, book_id, score, total), " +
          "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total, completed_at), " +
          "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status, completed_at)"
        ).eq("is_admin", false).is("archived_at", null).not("username", "ilike", "sample%").neq("username", "tutorial-eye")
      );
      const monthlyUsers = allUsers.filter((user: any) => (!user.role || user.role === "student") && !isSampleAccount(user));
      if (monthlyUsers.length === 0) return [];

      const allBooks = await fetchList(supabase.from("books").select("id"));
      const totalBooks = allBooks.length;

      const { data: manualAwards, error: manualAwardsError } = process.env.SUPABASE_SERVICE_ROLE_KEY
        ? await getAdminSupabase().from("manual_point_awards")
          .select("student_id, points").gte("earned_on", yearMonth + "-01").lt("earned_on", nextMonth.slice(0, 10))
        : { data: [], error: null };
      if (manualAwardsError) throw new Error(manualAwardsError.message);
      const manualByStudent = new Map<number, number>();
      for (const award of manualAwards || []) {
        manualByStudent.set(award.student_id, (manualByStudent.get(award.student_id) || 0) + Number(award.points || 0));
      }

      const result = [];
      for (const user of monthlyUsers) {
        const w = windowPoints(user, startMs, endMs, manualByStudent.get(user.id) || 0);
        if (w.quizzesTaken > 0 || (manualByStudent.get(user.id) || 0) > 0) {
          result.push({
            id: user.id,
            username: user.username,
            displayName: user.display_name,
            totalPoints: w.points,
            quizzesTaken: w.quizzesTaken,
            quizzesPassed: w.quizzesPassed,
            totalBooks,
          });
        }
      }
      return result.sort((a, b) => b.totalPoints - a.totalPoints);
    });
  }

  /** Each student's points earned between two times (the Advisory Challenge's window), counted the
   *  same way as the monthly leaderboard: quizzes, eye-gaze quizzes and points a teacher gave. */
  async getPointsBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, number>> {
    const stats = await this.windowStatsBetween(userIds, startMs, endMs, fromDay, endDayExclusive);
    return new Map([...stats].map(([id, w]) => [id, w.points]));
  }

  /** How many quizzes each student took between two times (book quizzes and eye-gaze quizzes,
   *  passed or not): the Advisory Challenge's "books read". */
  async getQuizzesBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, number>> {
    const stats = await this.windowStatsBetween(userIds, startMs, endMs, fromDay, endDayExclusive);
    return new Map([...stats].map(([id, w]) => [id, w.quizzesTaken]));
  }

  /** Points, quizzes taken and quizzes passed for each student between two times (the Top Reader Challenge). */
  async getWindowStatsBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string) {
    return this.windowStatsBetween(userIds, startMs, endMs, fromDay, endDayExclusive);
  }

  private async windowStatsBetween(userIds: number[], startMs: number, endMs: number, fromDay: string, endDayExclusive: string): Promise<Map<number, ReturnType<typeof windowPoints>>> {
    const ids = Array.from(new Set(userIds.filter((n) => Number.isFinite(n) && n > 0)));
    const out = new Map<number, ReturnType<typeof windowPoints>>();
    if (!ids.length) return out;
    return cached(`pointsBetween_${startMs}_${endMs}_${ids.length}_${ids[0]}_${ids[ids.length - 1]}`, 60000, async () => {
      const manual = new Map<number, number>();
      const users: any[] = [];
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        users.push(...await fetchList(
          supabase.from("users").select(
            "id, " +
            "attempts:attempts!attempts_user_id_fkey(points_earned, completed_at, book_id, score, total), " +
            "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total, completed_at), " +
            "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status, completed_at)"
          ).in("id", chunk)
        ));
        if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
          const { data, error } = await getAdminSupabase().from("manual_point_awards")
            .select("student_id, points").in("student_id", chunk).gte("earned_on", fromDay).lt("earned_on", endDayExclusive);
          if (error) throw new Error(error.message);
          for (const a of data || []) manual.set(a.student_id, (manual.get(a.student_id) || 0) + Number(a.points || 0));
        }
      }
      for (const u of users) out.set(Number(u.id), windowPoints(u, startMs, endMs, manual.get(u.id) || 0));
      return out;
    });
  }

  async getAdvisoryLeaderboard() {
    return cached('advisoryLeaderboard', 300000, async () => {
      const teachers = await fetchList(
        supabase.from("users").select("id, display_name, username").eq("role", "teacher").is("archived_at", null)
      );
      if (teachers.length === 0) return [];

      const allStudentAccounts = await fetchList(
        supabase.from("users")
          .select(
            "id, username, display_name, role, total_points, teacher_id, " +
            "attempts:attempts!attempts_user_id_fkey(points_earned, book_id), " +
            "eye_gaze_attempts:eye_gaze_attempts!eye_gaze_attempts_user_id_fkey(score, total), " +
            "custom_eye_gaze_attempts:custom_eye_gaze_attempts!custom_eye_gaze_attempts_user_id_fkey(score, total, status), " +
            "manual_point_awards:manual_point_awards!manual_point_awards_student_id_fkey(points)"
          )
          .eq("is_admin", false)
          .is("archived_at", null)
          .not("username", "ilike", "sample%").neq("username", "tutorial-eye")
      );
      const allStudents = allStudentAccounts.filter((user: any) => (!user.role || user.role === "student") && !isSampleAccount(user));

      const advisoryMap = new Map<number, { teacherId: number; teacherName: string; totalPoints: number; studentCount: number; quizzesCompleted: number }>();
      for (const teacher of teachers) {
        advisoryMap.set(teacher.id, {
          teacherId: teacher.id,
          teacherName: teacher.display_name || teacher.username || `Advisory ${teacher.id}`,
          totalPoints: 0,
          studentCount: 0,
          quizzesCompleted: 0,
        });
      }

      for (const student of allStudents) {
        const teacherId = student.teacher_id;
        if (!teacherId || !advisoryMap.has(teacherId)) continue;

        const regularAttempts = (student.attempts || []).filter((a: any) => Number(a.book_id) > 0);
        const eyeGazeAttempts = student.eye_gaze_attempts || [];
        const customAttempts = (student.custom_eye_gaze_attempts || []).filter((a: any) => a.status === "completed" && a.total > 0);
        const manualAwards = student.manual_point_awards || [];

        const regularPoints = regularAttempts.reduce((sum: number, a: any) => sum + Number(a.points_earned || 0), 0);
        const eyeGazePoints = eyeGazeAttempts.reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        const customEyeGazePoints = customAttempts.reduce((sum: number, a: any) => {
          const passed = a.total > 0 && a.score >= Math.ceil(a.total * 0.7);
          return sum + (passed ? 10 : 0);
        }, 0);
        const manualPoints = manualAwards.reduce((sum: number, a: any) => sum + Number(a.points || 0), 0);

        const calculatedPoints = regularPoints + eyeGazePoints + customEyeGazePoints + manualPoints;
        const totalPoints = Math.max(Number(student.total_points || 0), calculatedPoints);
        const completedEyeGaze = eyeGazeAttempts.filter((a: any) => a.total > 0).length;
        const quizzesTaken = regularAttempts.length + completedEyeGaze + customAttempts.length;

        const advisory = advisoryMap.get(teacherId)!;
        advisory.totalPoints += totalPoints;
        advisory.studentCount += 1;
        advisory.quizzesCompleted += quizzesTaken;
      }

      const result = Array.from(advisoryMap.values()).sort((a, b) => b.totalPoints - a.totalPoints);
      return result.map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
        isWinner: idx === 0 && entry.totalPoints > 0,
      }));
    });
  }

  

  // ─── Reading Assessment ─────────────────────────────────────────────

  async getPassagesByGrade(gradeLevel: number): Promise<any[]> {
    return cached(`passages_${gradeLevel}`, 300000, async () => {
      return fetchList(supabase.from("reading_passages").select("*").eq("grade_level", gradeLevel).eq("is_active", true).order("id"));
    });
  }

  async getPassage(passageId: number): Promise<any | null> {
    return cached(`passage_${passageId}`, 300000, async () => {
      return fetchSingle(supabase.from("reading_passages").select("*").eq("id", passageId).maybeSingle());
    });
  }

  async getPassageQuestions(passageId: number): Promise<any[]> {
    return cached(`passage_questions_${passageId}`, 300000, async () => {
      return fetchList(supabase.from("reading_assessment_questions").select("*").eq("passage_id", passageId).order("question_order"));
    });
  }

  async createAssessmentAttempt(userId: number, passageId: number): Promise<any> {
    const { data, error } = await supabase.from("reading_assessment_attempts").insert({
      user_id: userId,
      passage_id: passageId,
      status: "reading",
      reading_started_at: new Date().toISOString(),
    }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async startAssessmentQuestions(attemptId: number): Promise<any> {
    const { data, error } = await supabase.from("reading_assessment_attempts").update({
      status: "questions",
      questions_started_at: new Date().toISOString(),
    }).eq("id", attemptId).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async submitAssessment(
    attemptId: number,
    answers: any[],
    questions: any[]
  ): Promise<any> {
    let score = 0;
    const skillScores: Record<string, { correct: number; total: number }> = {};

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const userAnswer = answers[i] || "";
      const correct = userAnswer === q.correct_answer;
      if (correct) score++;

      const skill = q.skill_type || "comprehension";
      if (!skillScores[skill]) skillScores[skill] = { correct: 0, total: 0 };
      skillScores[skill].total++;
      if (correct) skillScores[skill].correct++;
    }

    const total = questions.length;
    const passage = await this.getPassage(questions[0]?.passage_id);
    const gradeLevel = passage?.grade_level || 3;
    const pct = total > 0 ? (score / total) * 100 : 0;
    let estimatedLevel = "instructional";
    if (pct >= 80) estimatedLevel = "independent";
    else if (pct >= 70) estimatedLevel = "instructional";
    else if (pct >= 60) estimatedLevel = "needs_support";
    else estimatedLevel = "frustration";

    const { data, error } = await supabase.from("reading_assessment_attempts").update({
      status: "completed",
      answers: answers,
      score,
      total,
      skill_scores: skillScores,
      estimated_grade_level: estimatedLevel,
      completed_at: new Date().toISOString(),
    }).eq("id", attemptId).select().single();
    if (error) throw new Error(error.message);

    // Update reading profile
    await this.updateReadingProfile(data.user_id, gradeLevel, pct, skillScores);
    clearCache(`reading_profile_${data.user_id}`);
    clearCache(`reading_recommendations_${data.user_id}`);
    return data;
  }

  async updateReadingProfile(
    userId: number,
    gradeLevel: number,
    pct: number,
    skillScores: Record<string, { correct: number; total: number }>
  ): Promise<void> {
    // Determine new level based on performance
    let newLevel = gradeLevel;
    if (pct >= 85) newLevel = Math.min(gradeLevel + 1, 8);
    else if (pct < 60) newLevel = Math.max(gradeLevel - 1, 2);

    const vocabPct = skillScores.vocabulary ? (skillScores.vocabulary.correct / skillScores.vocabulary.total) * 100 : 0;
    const compPct = skillScores.comprehension ? (skillScores.comprehension.correct / skillScores.comprehension.total) * 100 : 0;
    const infPct = skillScores.inference ? (skillScores.inference.correct / skillScores.inference.total) * 100 : 0;
    const retPct = skillScores.retention ? (skillScores.retention.correct / skillScores.retention.total) * 100 : 0;

    // Try update first — check if any rows were actually affected
    const { data: updateData, error: updateError } = await supabase.from("reading_profiles").update({
      current_level: newLevel,
      independent_level: pct >= 80 ? gradeLevel : (newLevel > 2 ? newLevel - 1 : 2),
      instructional_level: newLevel,
      vocab_score_avg: Math.round(vocabPct),
      comprehension_score_avg: Math.round(compPct),
      inference_score_avg: Math.round(infPct),
      retention_score_avg: Math.round(retPct),
      next_target_level: Math.min(newLevel + 1, 8),
      last_assessed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq("user_id", userId).select();

    if (updateError || !updateData || updateData.length === 0) {
      // Profile doesn't exist yet, create it
      const { error: insertError } = await supabase.from("reading_profiles").insert({
        user_id: userId,
        current_level: newLevel,
        independent_level: pct >= 80 ? gradeLevel : (newLevel > 2 ? newLevel - 1 : 2),
        instructional_level: newLevel,
        vocab_score_avg: Math.round(vocabPct),
        comprehension_score_avg: Math.round(compPct),
        inference_score_avg: Math.round(infPct),
        retention_score_avg: Math.round(retPct),
        next_target_level: Math.min(newLevel + 1, 8),
        last_assessed_at: new Date().toISOString(),
        total_assessments: 1,
      });
      if (insertError) throw new Error(insertError.message);
    } else {
      // Profile exists, increment total_assessments
      const current = updateData[0];
      await supabase.from("reading_profiles").update({
        total_assessments: (current.total_assessments || 0) + 1,
      }).eq("user_id", userId);
    }
  }

  async getReadingProfile(userId: number): Promise<any | null> {
    return cached(`reading_profile_${userId}`, 120000, async () => {
      return fetchSingle(supabase.from("reading_profiles").select("*").eq("user_id", userId).maybeSingle());
    });
  }

  async getAssessmentHistory(userId: number): Promise<any[]> {
    return fetchList(supabase.from("reading_assessment_attempts").select("id, passage_id, status, score, total, skill_scores, estimated_grade_level, completed_at, proctor_type, proctor_user_id, proctor_name, reading_passages(title, grade_level)").eq("user_id", userId).order("completed_at", { ascending: false }).limit(20));
  }

  async getReadingRecommendations(userId: number): Promise<any> {
    const profile = await this.getReadingProfile(userId);
    const level = profile?.current_level || 3;

    // Map grade level to points
    let startPoints = 10;
    let stretchPoints = 20;
    if (level >= 6) { startPoints = 30; stretchPoints = 30; }
    else if (level >= 4) { startPoints = 20; stretchPoints = 30; }

    // Get books at the right level
    const allBooks = await this.getAllBooks();
    const userAttempts = await this.getUserAttempts(userId);
    const passedBookIds = new Set(userAttempts.filter(a => (a.pointsEarned || 0) > 0).map(a => a.bookId));

    const startHere = allBooks.filter(b => b.pointsValue === startPoints && !passedBookIds.has(b.id)).slice(0, 6);
    const stretch = allBooks.filter(b => b.pointsValue === stretchPoints && !passedBookIds.has(b.id) && b.id !== startHere[0]?.id).slice(0, 4);
    const buildConfidence = allBooks.filter(b => b.pointsValue === 10 && !passedBookIds.has(b.id)).slice(0, 4);

    return {
      currentLevel: level,
      startHere,
      stretch,
      buildConfidence,
      profile,
    };
  }

  async getAllPassages(): Promise<any[]> {
    return cached('allPassages', 300000, async () => {
      return fetchList(supabase.from("reading_passages").select("id, title, body, grade_level, genre, word_count, is_active").order("grade_level"));
    });
  }

  async getAssessmentAttempt(attemptId: number): Promise<any | null> {
    return fetchSingle(supabase.from("reading_assessment_attempts").select("*").eq("id", attemptId).maybeSingle());
  }

  // Set reading level from i-Ready scores (bypasses initial assessment)
  async setIReadyScore(
    userId: number,
    gradeLevel: number,
    scaleScore: number,
    comprehensionPct?: number,
    vocabularyPct?: number
  ): Promise<any> {
    const independentLevel = gradeLevel;
    const instructionalLevel = Math.min(gradeLevel, 8);
    const nextTarget = Math.min(gradeLevel + 1, 8);
    const compScore = comprehensionPct ?? Math.round((scaleScore / 700) * 100);
    const vocabScore = vocabularyPct ?? Math.round((scaleScore / 700) * 100);
    const infScore = Math.round((scaleScore / 700) * 100);
    const retScore = Math.round((scaleScore / 700) * 100);
    const now = new Date().toISOString();

    const profileData = {
      user_id: userId,
      current_level: gradeLevel,
      independent_level: independentLevel,
      instructional_level: instructionalLevel,
      vocab_score_avg: vocabScore,
      comprehension_score_avg: compScore,
      inference_score_avg: infScore,
      retention_score_avg: retScore,
      next_target_level: nextTarget,
      last_assessed_at: now,
      total_assessments: 1,
      updated_at: now,
    };

    // Try update first — check if any rows were actually affected
    const { data: updateData, error: updateError } = await supabase
      .from("reading_profiles")
      .update({
        current_level: gradeLevel,
        independent_level: independentLevel,
        instructional_level: instructionalLevel,
        vocab_score_avg: vocabScore,
        comprehension_score_avg: compScore,
        inference_score_avg: infScore,
        retention_score_avg: retScore,
        next_target_level: nextTarget,
        last_assessed_at: now,
        updated_at: now,
      })
      .eq("user_id", userId)
      .select();

    if (updateError || !updateData || updateData.length === 0) {
      // Profile doesn't exist yet, create it
      const { error: insertError } = await supabase.from("reading_profiles").insert(profileData);
      if (insertError) throw new Error(insertError.message);
    } else {
      // Profile exists, increment total_assessments
      const current = updateData[0];
      await supabase.from("reading_profiles").update({
        total_assessments: (current.total_assessments || 0) + 1,
      }).eq("user_id", userId);
    }

    clearCache(`reading_profile_${userId}`);
    clearCache(`reading_recommendations_${userId}`);
    return { current_level: gradeLevel, scaleScore };
  }

  // i-Ready scale score to grade level mapping (Colorado middle school reading diagnostic ranges)
  ireadyToGrade(scaleScore: number): number {
    if (scaleScore >= 670) return 8;
    if (scaleScore >= 620) return 7;
    if (scaleScore >= 598) return 6;
    if (scaleScore >= 581) return 5;
    if (scaleScore >= 557) return 4;
    if (scaleScore >= 511) return 3;
    if (scaleScore >= 489) return 2;
    if (scaleScore >= 434) return 1;
    if (scaleScore >= 362) return 1;
    return 1;
  }

  // Student self-service i-Ready opt-in (locked once set — admin can override)
  async setIReadyOptIn(
    userId: number,
    scaleScore: number,
    comprehensionPct?: number,
    vocabularyPct?: number
  ): Promise<any> {
    // Check if score already exists — students can't change it once set
    const { data: profile } = await supabase
      .from("reading_profiles")
      .select("iready_scale_score")
      .eq("user_id", userId)
      .single();
    if (profile && profile.iready_scale_score) {
      throw new Error("Your i-Ready score is already saved. Ask your teacher to change it.");
    }
    const gradeLevel = this.ireadyToGrade(scaleScore);
    return this.setIReadyScore(userId, gradeLevel, scaleScore, comprehensionPct, vocabularyPct);
  }

  // Strip correct_answer from questions before sending to client
  stripAnswers(questions: any[]): any[] {
    return questions.map(q => {
      const { correct_answer, ...rest } = q;
      return rest;
    });
  }

  // ─── ASSESSMENT POPUP ────────────────────────────────────────────────

  async markAssessmentPopupSeen(userId: number): Promise<void> {
    const { error } = await supabase
      .from("users")
      .update({ assessment_prompt_seen_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) throw new Error(error.message);
  }

  async hasAssessmentPopupBeenShown(userId: number): Promise<boolean> {
    const { data, error } = await supabase
      .from("users")
      .select("assessment_prompt_seen_at")
      .eq("id", userId)
      .single();
    if (error || !data) return false;
    return !!data.assessment_prompt_seen_at;
  }

  // ─── COMPREHENSIVE ASSESSMENT (Round-based: passage → questions → next) ──

  // Fetch all questions for all passages in a single query (fast)
  private async getAllAssessmentQuestions(): Promise<any[]> {
    const passages = await this.getAllPassages();
    if (!passages || passages.length === 0) return [];
    const passageIds = passages.map((p: any) => p.id);
    const { data, error } = await supabase
      .from("reading_assessment_questions")
      .select("*")
      .in("passage_id", passageIds)
      .order("passage_id", { ascending: true })
      .order("question_order", { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  // Start a comprehensive assessment — returns passages + questions (NO correct_answer)
  async startComprehensiveAssessment(
    userId: number,
    proctor?: { type: "parent" | "teacher"; userId?: number | null; name: string } | null
  ): Promise<any> {
    // Check for existing incomplete comprehensive attempt
    const existing = await fetchSingle(
      supabase.from("reading_assessment_attempts")
        .select("*")
        .eq("user_id", userId)
        .eq("assessment_type", "comprehensive")
        .in("status", ["reading", "questions"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    );
    if (existing) {
      let activeAttempt = existing;
      if (proctor && (!existing.proctor_type || !existing.proctor_name)) {
        const { data: updated } = await supabase.from("reading_assessment_attempts").update({
          proctor_type: proctor.type,
          proctor_user_id: proctor.userId ?? null,
          proctor_name: proctor.name,
        }).eq("id", existing.id).select().single();
        if (updated) activeAttempt = updated;
      }
      const passages = await this.getAllPassages();
      const allQuestions = await this.getAllAssessmentQuestions();
      return { attempt: activeAttempt, passages, questions: this.stripAnswers(allQuestions) };
    }

    // Create new comprehensive attempt
    const { data, error } = await supabase.from("reading_assessment_attempts").insert({
      user_id: userId,
      passage_id: null,
      status: "reading",
      assessment_type: "comprehensive",
      reading_started_at: new Date().toISOString(),
      proctor_type: proctor?.type || null,
      proctor_user_id: proctor?.userId ?? null,
      proctor_name: proctor?.name || null,
    }).select().single();
    if (error) throw new Error(error.message);

    const passages = await this.getAllPassages();
    const allQuestions = await this.getAllAssessmentQuestions();

    return { attempt: data, passages, questions: this.stripAnswers(allQuestions) };
  }

  // Submit comprehensive assessment — re-fetches questions server-side for scoring
  async submitComprehensiveAssessment(
    attemptId: number,
    answersByQuestionId: Record<number, string>,
    timeUsedSeconds: number
  ): Promise<any> {
    // Re-fetch ALL questions from the database (with correct_answer) for server-side scoring
    const passages = await this.getAllPassages();
    const allQuestions = await this.getAllAssessmentQuestions();

    let score = 0;
    const skillScores: Record<string, { correct: number; total: number }> = {};

    for (const q of allQuestions) {
      const userAnswer = answersByQuestionId[q.id] || "";
      const correct = userAnswer === q.correct_answer;
      if (correct) score++;

      const skill = q.skill_type || "comprehension";
      if (!skillScores[skill]) skillScores[skill] = { correct: 0, total: 0 };
      skillScores[skill].total++;
      if (correct) skillScores[skill].correct++;
    }

    const total = allQuestions.length;
    const pct = total > 0 ? (score / total) * 100 : 0;

    let estimatedLevel = "instructional";
    if (pct >= 80) estimatedLevel = "independent";
    else if (pct >= 70) estimatedLevel = "instructional";
    else if (pct >= 60) estimatedLevel = "needs_support";
    else estimatedLevel = "frustration";

    const { data, error } = await supabase.from("reading_assessment_attempts").update({
      status: "completed",
      answers: answersByQuestionId,
      score,
      total,
      skill_scores: skillScores,
      estimated_grade_level: estimatedLevel,
      time_used_seconds: timeUsedSeconds,
      completed_at: new Date().toISOString(),
    }).eq("id", attemptId).select().single();
    if (error) throw new Error(error.message);

    // Calculate composite grade level from performance across passages
    const gradeGroups: Record<number, { correct: number; total: number }> = {};
    for (const q of allQuestions) {
      const pid = q.passage_id;
      if (!gradeGroups[pid]) gradeGroups[pid] = { correct: 0, total: 0 };
      gradeGroups[pid].total++;
      if (answersByQuestionId[q.id] === q.correct_answer) gradeGroups[pid].correct++;
    }

    const passageGradeMap: Record<number, number> = {};
    for (const p of passages) passageGradeMap[p.id] = p.grade_level;

    let highestPassedGrade = 2;
    for (const [pid, scores] of Object.entries(gradeGroups)) {
      const grade = passageGradeMap[Number(pid)] || 3;
      const gradePct = scores.total > 0 ? (scores.correct / scores.total) * 100 : 0;
      if (gradePct >= 70 && grade > highestPassedGrade) {
        highestPassedGrade = grade;
      }
    }

    if (pct >= 80) highestPassedGrade = Math.min(highestPassedGrade + 1, 8);
    if (pct < 40) highestPassedGrade = Math.max(highestPassedGrade - 1, 2);

    await this.updateReadingProfile(data.user_id, highestPassedGrade, pct, skillScores);
    clearCache(`reading_profile_${data.user_id}`);
    clearCache(`reading_recommendations_${data.user_id}`);
    return { ...data, estimated_grade_level: estimatedLevel, grade_level: highestPassedGrade };
  }

  // ─── RETAKE FUNCTIONALITY ────────────────────────────────────────────

  async requestRetake(userId: number, reason?: string): Promise<any> {
    const { data, error } = await supabase.from("reading_retake_requests").insert({
      user_id: userId,
      status: "pending",
      reason: reason || "Student requested retake",
    }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getRetakeRequests(): Promise<any[]> {
    return fetchList(
      supabase.from("reading_retake_requests")
        .select("*, users(username, display_name)")
        .order("created_at", { ascending: false })
    );
  }

  async approveRetake(requestId: number, adminResponse?: string): Promise<any> {
    const { data, error } = await supabase.from("reading_retake_requests")
      .update({
        status: "approved",
        admin_response: adminResponse || "Approved",
        approved_at: new Date().toISOString(),
      }).eq("id", requestId).select().single();
    if (error) throw new Error(error.message);

    // Allow the student to retake - mark their profile as needing reassessment
    clearCache(`reading_profile_${data.user_id}`);
    clearCache(`reading_recommendations_${data.user_id}`);
    return data;
  }

  async denyRetake(requestId: number, adminResponse?: string): Promise<any> {
    const { data, error } = await supabase.from("reading_retake_requests")
      .update({
        status: "denied",
        admin_response: adminResponse || "Denied",
        approved_at: new Date().toISOString(),
      }).eq("id", requestId).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  // Admin sends retake to student (creates approved retake + notification)
  async sendRetakeToStudent(userId: number): Promise<any> {
    const { data, error } = await supabase.from("reading_retake_requests").insert({
      user_id: userId,
      status: "approved",
      reason: "Teacher assigned retake",
      admin_response: "Your teacher has assigned you a retake.",
      approved_at: new Date().toISOString(),
    }).select().single();
    if (error) throw new Error(error.message);

    // Send notification message to student
    await this.createMessage(userId, "system", "You have been assigned a reading assessment retake. Visit the Progress Monitor to take it.").catch(() => {});
    clearCache(`reading_profile_${userId}`);
    clearCache(`reading_recommendations_${userId}`);
    return data;
  }

  // ─── TEACHER MANAGEMENT ────────────────────────────────────────────

  async getAllTeachers(): Promise<any[]> {
    return cached('teachers', 300000, async () => {
      const { data, error } = await supabase
        .from("users")
        .select("id, username, display_name, role, account_approved, email, created_at")
        .eq("role", 'teacher')
        .order("display_name", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    });
  }

  async getApprovedTeachers(): Promise<any[]> {
    const { data, error } = await supabase
      .from("users")
      .select("id, display_name, username, role, email, school_id")
      .or("role.eq.teacher,is_admin.eq.true")
      .eq("account_approved", true)
      .is("archived_at", null)
      .order("display_name", { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  /**
   * School leadership accounts (a principal, an LT login): teacher accounts listed by id in the
   * "school_leader_ids" setting (a JSON array). They act as the teacher of every student at their
   * own school. Returns that school's id, or null for an ordinary account.
   */
  async schoolLeaderSchool(userId: number): Promise<number | null> {
    const scope = await this.schoolStaffScope(userId);
    return scope && !scope.eyeGazeOnly ? scope.schoolId : null;
  }

  /**
   * Shared school-staff accounts and whom they reach. "school_leader_ids": every student at their
   * school. "eye_gaze_staff_ids" (an eye-gaze support team, e.g. the Hive): only the eye-gaze
   * students at their school. Both are JSON arrays of teacher account ids. Null = an ordinary account.
   */
  async schoolStaffScope(userId: number): Promise<{ schoolId: number; eyeGazeOnly: boolean } | null> {
    const idsOf = async (key: string) => {
      try { const raw = JSON.parse((await this.getSetting(key)) || "[]"); return Array.isArray(raw) ? raw.map(Number) : []; } catch { return []; }
    };
    const leader = (await idsOf("school_leader_ids")).includes(Number(userId));
    const eyeGaze = !leader && (await idsOf("eye_gaze_staff_ids")).includes(Number(userId));
    if (!leader && !eyeGaze) return null;
    const user: any = await this.getUser(Number(userId));
    const schoolId = Number(user?.school_id ?? user?.schoolId);
    return user && user.role === "teacher" && !user.archivedAt && schoolId > 0 ? { schoolId, eyeGazeOnly: eyeGaze } : null;
  }

  /**
   * The advisories a teacher co-leads (shared/advisories.ts), as the names stored on students'
   * directory_teacher_name ("Pochette & Vohlers"). Students uploaded into an advisory before
   * their advisors had accounts carry only that name, not a teacher_id, so both co-advisors
   * reach them through it. Matched by last name within the teacher's own school.
   */
  async advisoryScope(teacherId: number): Promise<{ schoolId: number; names: string[] } | null> {
    const t: any = await this.getUser(Number(teacherId));
    const schoolId = Number(t?.school_id ?? t?.schoolId);
    if (!t || t.role !== "teacher" || t.archivedAt || !(schoolId > 0)) return null;
    const words = (n: string) => String(n || "").toLowerCase().split(/[^a-z'-]+/).filter(Boolean);
    const mine = words(t.displayName).filter((w) => !["mr", "mrs", "ms", "miss", "dr", "mx"].includes(w));
    const last = mine[mine.length - 1];
    if (!last || last.length < 2) return null;
    const { data: school } = await supabase.from("schools").select("name").eq("id", schoolId).maybeSingle();
    if (!school?.name) return null;
    const names = advisoriesForSchool(String(school.name))
      .filter((a) => a.teachers.some((full) => { const w = words(full); return w[w.length - 1] === last; }))
      .map(advisoryName);
    return names.length ? { schoolId, names } : null;
  }

  /** True when this student sits in an advisory this teacher co-leads. */
  async inTeachersAdvisory(teacherId: number, student: any): Promise<boolean> {
    const name = String(student?.directoryTeacherName ?? student?.directory_teacher_name ?? "").trim();
    if (!name) return false;
    const scope = await this.advisoryScope(teacherId);
    return !!scope && scope.names.includes(name) && Number(student?.school_id ?? student?.schoolId) === scope.schoolId;
  }

  async getTeacherStudents(teacherId: number): Promise<any[]> {
    const scope = await this.schoolStaffScope(teacherId);
    if (scope) {
      let q = supabase
        .from("users")
        .select("*")
        .eq("school_id", scope.schoolId);
      if (scope.eyeGazeOnly) q = q.eq("is_eye_gaze_user", true);
      const { data, error } = await q
        .eq("is_admin", false)
        .or("role.eq.student,role.is.null")
        .is("archived_at", null)
        .order("display_name", { ascending: true })
        .range(0, 4999);
      if (error) throw new Error(error.message);
      return (data || []).map(mapUser);
    }
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("teacher_id", teacherId)
      .eq("approved_by_teacher", true)
      .is("archived_at", null)
      .order("display_name", { ascending: true });
    if (error) throw new Error(error.message);
    const own = (data || []).map(mapUser);
    // plus the students in an advisory this teacher co-leads
    const adv = await this.advisoryScope(teacherId);
    if (!adv) return own;
    const { data: extra, error: advError } = await supabase
      .from("users")
      .select("*")
      .eq("school_id", adv.schoolId)
      .in("directory_teacher_name", adv.names)
      .eq("is_admin", false)
      .or("role.eq.student,role.is.null")
      .eq("approved_by_teacher", true)
      .is("archived_at", null)
      .order("display_name", { ascending: true });
    if (advError) return own;
    const seen = new Set(own.map((u: any) => Number(u.id)));
    const merged = [...own, ...(extra || []).map(mapUser).filter((u: any) => !seen.has(Number(u.id)))];
    return merged.sort((a: any, b: any) => String(a.displayName || "").localeCompare(String(b.displayName || "")));
  }

  async getPendingStudents(teacherId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("teacher_id", teacherId)
      .eq("approved_by_teacher", false)
      .is("archived_at", null)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data.map(mapUser);
  }

  async approveStudent(studentId: number, teacherId: number): Promise<void> {
    const { error } = await supabase
      .from("users")
      .update({ approved_by_teacher: true })
      .eq("id", studentId)
      .eq("teacher_id", teacherId);
    if (error) throw new Error(error.message);
    clearCache('allUsers');
  }

  async approveTeacherAccount(userId: number): Promise<void> {
    const { error } = await supabase
      .from("users")
      .update({ account_approved: true })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    clearCache('allUsers');
    clearCache('teachers');
  }

  async getStudentDetailForTeacher(studentId: number, teacherId: number): Promise<any> {
    const student = await this.getUser(studentId);
    if (!student) throw new Error("Student not found");
    if (student.teacherId !== teacherId && teacherId !== 1) {
      throw new Error("Not authorized to view this student");
    }
    return student;
  }

  // ─── EYE GAZE TESTING ────────────────────────────────────────────────

  async getAllEyeGazeQuizzes(): Promise<any[]> {
    return cached("eye_gaze_quizzes", 300000, async () => {
      const { data, error } = await supabase
        .from("eye_gaze_quizzes")
        .select("*")
        .eq("is_active", true)
        .order("level", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("id", { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    });
  }

  /** A student's finished Arise AAC lessons: quiz id → the scored (first) try. */
  async getEyeGazeCompletions(userId: number): Promise<Map<number, { score: number; total: number; completedAt: string | null }>> {
    const { data, error } = await supabase
      .from("eye_gaze_attempts")
      .select("quiz_id, score, total, completed_at")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: true });
    if (error) throw new Error(error.message);
    const done = new Map<number, { score: number; total: number; completedAt: string | null }>();
    for (const row of data || []) {
      const quizId = Number(row.quiz_id);
      if (!done.has(quizId)) done.set(quizId, { score: Number(row.score || 0), total: Number(row.total || 0), completedAt: row.completed_at || null });
    }
    return done;
  }

  async getEyeGazeQuiz(quizId: number): Promise<any> {
    if (!Number.isSafeInteger(quizId) || quizId < 1) return null;
    const { data: quiz, error: quizError } = await supabase
      .from("eye_gaze_quizzes")
      .select("*")
      .eq("id", quizId)
      .maybeSingle();
    if (quizError) throw new Error(quizError.message);
    if (!quiz) return null;
    const { data: questions, error: qError } = await supabase
      .from("eye_gaze_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("question_order", { ascending: true });
    if (qError) throw new Error(qError.message);
    const safe = (questions || []).map((q: any) => {
      const { correct_answer, ...rest } = q;
      return { ...rest, correct_answer };
    });
    return { ...quiz, questions: safe };
  }

  async getEyeGazeQuizQuestions(quizId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from("eye_gaze_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("question_order", { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  async startEyeGazeAttempt(userId: number, quizId: number, proctor?: { type: "parent" | "teacher"; userId?: number | null; name: string } | null): Promise<any> {
    const existing = await fetchSingle(
      supabase.from("eye_gaze_attempts")
        .select("*")
        .eq("user_id", userId)
        .eq("quiz_id", quizId)
        .eq("status", "in_progress")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    );
    if (existing) {
      if (proctor && (!existing.proctor_type || !existing.proctor_name)) {
        const { data: updated } = await supabase.from("eye_gaze_attempts").update({
          proctor_type: proctor.type,
          proctor_user_id: proctor.userId ?? null,
          proctor_name: proctor.name,
        }).eq("id", existing.id).select().single();
        return updated || existing;
      }
      return existing;
    }
    const { data, error } = await supabase.from("eye_gaze_attempts").insert({
      user_id: userId,
      quiz_id: quizId,
      status: "in_progress",
      proctor_type: proctor?.type || null,
      proctor_user_id: proctor?.userId ?? null,
      proctor_name: proctor?.name || null,
    }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async submitEyeGazeAttempt(attemptId: number, submitted: Record<number, string>): Promise<any> {
    const { data: attempt, error: attemptError } = await supabase
      .from("eye_gaze_attempts")
      .select("*")
      .eq("id", attemptId)
      .single();
    if (attemptError) throw new Error(attemptError.message);
    if (attempt.status !== "in_progress") throw new AlreadySubmittedError();
    // Answers the student already checked one at a time are kept as they were checked.
    const answersByQuestionId: Record<string, string> = { ...(submitted || {}), ...lockedAnswers(attempt.answers) };
    const questions = await this.getEyeGazeQuizQuestions(attempt.quiz_id);
    let score = 0;
    const skillScores: Record<string, { correct: number; total: number }> = {};
    for (const q of questions) {
      const userAnswer = answersByQuestionId[q.id] || "";
      const correct = userAnswer === q.correct_answer;
      if (correct) score++;
      const skill = q.skill_type || "identification";
      if (!skillScores[skill]) skillScores[skill] = { correct: 0, total: 0 };
      skillScores[skill].total++;
      if (correct) skillScores[skill].correct++;
    }
    const total = questions.length;
    const pct = total > 0 ? (score / total) * 100 : 0;
    const passingScore = Math.ceil(total * 0.7);
    const passed = score >= passingScore;
    const pointsEarned = passed ? 10 : 0;
    // Only the first turn-in counts: the row changes only while it is still in progress.
    const { data, error } = await supabase.from("eye_gaze_attempts").update({
      status: "completed",
      answers: answersByQuestionId,
      score,
      total,
      completed_at: new Date().toISOString(),
    }).eq("id", attemptId).eq("status", "in_progress").select().maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new AlreadySubmittedError();
    // Award points to user's total if passed
    if (passed) {
      const { data: userData } = await supabase.from("users").select("total_points").eq("id", attempt.user_id).single();
      const currentPoints = userData?.total_points || 0;
      await supabase.from("users").update({ total_points: currentPoints + pointsEarned }).eq("id", attempt.user_id).then(() => {}, () => {});
      // Also record in attempts table for leaderboard consistency
      await supabase.from("attempts").insert({
        user_id: attempt.user_id,
        book_id: -attempt.quiz_id, // negative to distinguish eye gaze
        score,
        total,
        points_earned: pointsEarned,
        answers: null,
        proctor_type: attempt.proctor_type || null,
        proctor_user_id: attempt.proctor_user_id ?? null,
        proctor_name: attempt.proctor_name || null,
      }).then(() => {}, () => {});
    }
    await this.updateEyeGazeProfile(attempt.user_id, pct, skillScores);
    clearCache("eye_gaze_quizzes");
    clearCache("leaderboard");
    clearCache("allUsers");
    clearCache("eye_gaze_leaderboard");
    clearCache("monthlyLeaderboard_");
    clearCache("session_");
    return { ...data, skill_scores: skillScores, pct, passed, pointsEarned };
  }

  async getEyeGazeProfile(userId: number): Promise<any> {
    const { data, error } = await supabase
      .from("eye_gaze_profiles")
      .select("*")
      .eq("user_id", userId)
      .single();
    if (error && error.code !== "PGRST116") throw new Error(error.message);
    return data || { user_id: userId, current_level: 1, total_completed: 0, total_score: 0, skill_matching: 0, skill_identification: 0, skill_comprehension: 0 };
  }

  async updateEyeGazeProfile(userId: number, pct: number, skillScores: Record<string, { correct: number; total: number }>): Promise<void> {
    const existing = await this.getEyeGazeProfile(userId);
    const matchingPct = skillScores.matching ? Math.round((skillScores.matching.correct / skillScores.matching.total) * 100) : existing.skill_matching || 0;
    const idPct = skillScores.identification ? Math.round((skillScores.identification.correct / skillScores.identification.total) * 100) : existing.skill_identification || 0;
    const compPct = skillScores.comprehension ? Math.round((skillScores.comprehension.correct / skillScores.comprehension.total) * 100) : existing.skill_comprehension || 0;
    const totalCompleted = (existing.total_completed || 0) + 1;
    const totalScore = (existing.total_score || 0) + Math.round(pct);
    let currentLevel = existing.current_level || 1;
    const avgScore = totalScore / totalCompleted;
    if (avgScore >= 80 && totalCompleted >= 2 && currentLevel < 5) {
      currentLevel = Math.min(currentLevel + 1, 5);
    }
    if (avgScore < 40 && currentLevel > 1) {
      currentLevel = Math.max(currentLevel - 1, 1);
    }
    const { error } = await supabase.from("eye_gaze_profiles").upsert({
      user_id: userId,
      current_level: currentLevel,
      total_completed: totalCompleted,
      total_score: totalScore,
      skill_matching: matchingPct,
      skill_identification: idPct,
      skill_comprehension: compPct,
      last_activity: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) {
      const { error: updateError } = await supabase.from("eye_gaze_profiles").update({
        current_level: currentLevel,
        total_completed: totalCompleted,
        total_score: totalScore,
        skill_matching: matchingPct,
        skill_identification: idPct,
        skill_comprehension: compPct,
        last_activity: new Date().toISOString(),
      }).eq("user_id", userId);
      if (updateError) {
        await supabase.from("eye_gaze_profiles").insert({
          user_id: userId,
          current_level: currentLevel,
          total_completed: totalCompleted,
          total_score: totalScore,
          skill_matching: matchingPct,
          skill_identification: idPct,
          skill_comprehension: compPct,
          last_activity: new Date().toISOString(),
        });
      }
    }
  }

  async getEyeGazeAttemptHistory(userId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from("eye_gaze_attempts")
      .select("*, eye_gaze_quizzes(title, level, cover_visual)")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async hasUserCompletedEyeGazeQuiz(userId: number, quizId: number): Promise<boolean> {
    const { data, error } = await supabase
      .from("eye_gaze_attempts")
      .select("id")
      .eq("user_id", userId)
      .eq("quiz_id", quizId)
      .eq("status", "completed")
      .limit(1);
    if (error) return false;
    return (data || []).length > 0;
  }

  async setEyeGazeUser(userId: number, isEyeGaze: boolean): Promise<void> {
    const { error } = await supabase.from("users").update({
      is_eye_gaze_user: isEyeGaze,
    }).eq("id", userId);
    if (error) throw new Error(error.message);
    clearCache("allUsers");
    clearCache("session_"); // Clear session cache so authMiddleware returns fresh user data
  }

  /**
   * Saves the built-in Arise AAC lessons (shared/eyegaze/lessons.ts) into eye_gaze_quizzes and
   * eye_gaze_questions, matched by lesson_key, and hides every other built-in quiz (the old set).
   * Only rows that changed are written, so a normal restart costs a few reads. Nothing is ever
   * deleted except extra questions of a lesson that got shorter: finished quizzes and points stay.
   */
  async syncEyeGazeLessons(): Promise<{ added: number; changed: number; retired: number }> {
    const wanted = EYE_GAZE_LESSONS.map((lesson, i) => lessonRows(lesson, i + 1));
    const keys = new Set(wanted.map(w => w.quiz.lesson_key));
    const { data: existing, error } = await supabase.from("eye_gaze_quizzes").select("*").not("lesson_key", "is", null);
    if (error) throw new Error(error.message);
    const byKey = new Map((existing || []).map((row: any) => [String(row.lesson_key), row]));
    const ids = (existing || []).map((row: any) => Number(row.id));
    let questions: any[] = [];
    if (ids.length) {
      const res = await supabase.from("eye_gaze_questions").select("*").in("quiz_id", ids);
      if (res.error) throw new Error(res.error.message);
      questions = res.data || [];
    }
    let added = 0, changed = 0;
    for (const { quiz, questions: wantQuestions } of wanted) {
      let row: any = byKey.get(quiz.lesson_key);
      if (!row) {
        const { data, error: insertError } = await supabase.from("eye_gaze_quizzes").insert(quiz).select().single();
        if (insertError) throw new Error(insertError.message);
        row = data; added++;
      } else if (rowDiffers(row, quiz)) {
        // (A lesson put back in the list shows again: its saved row says is_active true.)
        const { error: updateError } = await supabase.from("eye_gaze_quizzes").update(quiz).eq("id", row.id);
        if (updateError) throw new Error(updateError.message);
        changed++;
      }
      const plan = planQuestions(Number(row.id), questions.filter(q => Number(q.quiz_id) === Number(row.id)), wantQuestions);
      if (plan.remove.length) {
        const { error: deleteError } = await supabase.from("eye_gaze_questions").delete().in("id", plan.remove);
        if (deleteError) throw new Error(deleteError.message);
      }
      if (plan.insert.length) {
        const { error: insertError } = await supabase.from("eye_gaze_questions").insert(plan.insert);
        if (insertError) throw new Error(insertError.message);
      }
      for (const { id, values } of plan.update) {
        const { error: updateError } = await supabase.from("eye_gaze_questions").update(values).eq("id", id);
        if (updateError) throw new Error(updateError.message);
      }
      changed += plan.update.length + plan.remove.length;
    }
    // Hide the old built-in quizzes (no lesson_key) and any lesson taken out of the list.
    let retired = 0;
    const old = await supabase.from("eye_gaze_quizzes").update({ is_active: false }).is("lesson_key", null).eq("is_active", true).select("id");
    if (old.error) throw new Error(old.error.message);
    retired += (old.data || []).length;
    const stale = lessonsToHide(existing || [], keys);
    if (stale.length) {
      const res = await supabase.from("eye_gaze_quizzes").update({ is_active: false }).in("id", stale).select("id");
      if (res.error) throw new Error(res.error.message);
      retired += (res.data || []).length;
    }
    if (added || changed || retired) clearCache("eye_gaze_quizzes");
    return { added, changed, retired };
  }

  // ─── CUSTOM EYE GAZE QUIZZES (Teacher/Parent created) ──────────────

  async getAllCustomEyeGazeQuizzes(userId?: number, userRole?: string, teacherId?: number): Promise<any[]> {
    return cached("custom_eye_gaze_quizzes", 60000, async () => {
      const { data, error } = await supabase
        .from("custom_eye_gaze_quizzes")
        .select("*")
        .eq("is_published", true)
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return data || [];
    });
  }

  async getCustomQuizzesForStudent(userId: number, teacherId: number | null): Promise<any[]> {
    // Global quizzes (admin-created) + quizzes from this student's teacher
    const { data: globalQuizzes, error: gErr } = await supabase
      .from("custom_eye_gaze_quizzes")
      .select("*")
      .eq("is_published", true)
      .eq("visibility", "global")
      .order("created_at", { ascending: false });
    if (gErr) throw new Error(gErr.message);
    let teacherQuizzes: any[] = [];
    if (teacherId) {
      const { data: tData, error: tErr } = await supabase
        .from("custom_eye_gaze_quizzes")
        .select("*")
        .eq("is_published", true)
        .eq("visibility", "teacher_students")
        .eq("target_teacher_id", teacherId)
        .order("created_at", { ascending: false });
      if (tErr) throw new Error(tErr.message);
      teacherQuizzes = tData || [];
    }
    return [...(globalQuizzes || []), ...teacherQuizzes];
  }

  async getCustomEyeGazeQuiz(quizId: number): Promise<any> {
    if (!Number.isSafeInteger(quizId) || quizId < 1) return null;
    const { data: quiz, error: quizError } = await supabase
      .from("custom_eye_gaze_quizzes")
      .select("*")
      .eq("id", quizId)
      .maybeSingle();
    if (quizError) throw new Error(quizError.message);
    if (!quiz) return null;
    const { data: questions, error: qError } = await supabase
      .from("custom_eye_gaze_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("question_order", { ascending: true });
    if (qError) throw new Error(qError.message);
    const safe = (questions || []).map((q: any) => {
      const { correct_answer, ...rest } = q;
      return { ...rest, correct_answer };
    });
    return { ...quiz, questions: safe };
  }

  async getCustomEyeGazeQuizQuestions(quizId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from("custom_eye_gaze_questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("question_order", { ascending: true });
    if (error) throw new Error(error.message);
    return data || [];
  }

  async createCustomEyeGazeQuiz(creatorUserId: number, title: string, description: string, level: string, questions: any[], visibility: string = 'global', targetTeacherId: number | null = null, quizType: string = 'eye_gaze'): Promise<any> {
    const { data: quiz, error: quizError } = await supabase
      .from("custom_eye_gaze_quizzes")
      .insert({
        creator_user_id: creatorUserId,
        title,
        description,
        level: level || "Custom",
        is_published: true,
        visibility,
        target_teacher_id: targetTeacherId,
        quiz_type: quizType,
      })
      .select()
      .single();
    if (quizError) throw new Error(quizError.message);
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const { error: qErr } = await supabase
        .from("custom_eye_gaze_questions")
        .insert({
          quiz_id: quiz.id,
          prompt: q.prompt || "",
          question_image: q.question_image || null,
          option_a_text: q.option_a_text || "",
          option_a_image: q.option_a_image || null,
          option_b_text: q.option_b_text || "",
          option_b_image: q.option_b_image || null,
          option_c_text: q.option_c_text || "",
          option_c_image: q.option_c_image || null,
          option_d_text: q.option_d_text || "",
          option_d_image: q.option_d_image || null,
          correct_answer: q.correct_answer || "A",
          question_order: i,
        });
      if (qErr) console.error("Failed to insert question:", qErr.message);
    }
    clearCache("custom_eye_gaze_quizzes");
    return quiz;
  }

  async updateCustomEyeGazeQuiz(quizId: number, userId: number, title: string, description: string, level: string, questions: any[]): Promise<any> {
    const { data: quiz, error: quizError } = await supabase
      .from("custom_eye_gaze_quizzes")
      .select("creator_user_id")
      .eq("id", quizId)
      .single();
    if (quizError) throw new Error("Quiz not found");
    if (quiz.creator_user_id !== userId) throw new Error("Not authorized to edit this quiz");
    const { error: updateErr } = await supabase
      .from("custom_eye_gaze_quizzes")
      .update({ title, description, level, updated_at: new Date().toISOString() })
      .eq("id", quizId);
    if (updateErr) throw new Error(updateErr.message);
    // Delete old questions and re-insert
    await supabase.from("custom_eye_gaze_questions").delete().eq("quiz_id", quizId);
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await supabase.from("custom_eye_gaze_questions").insert({
        quiz_id: quizId,
        prompt: q.prompt || "",
        question_image: q.question_image || null,
        option_a_text: q.option_a_text || "",
        option_a_image: q.option_a_image || null,
        option_b_text: q.option_b_text || "",
        option_b_image: q.option_b_image || null,
        option_c_text: q.option_c_text || "",
        option_c_image: q.option_c_image || null,
        option_d_text: q.option_d_text || "",
        option_d_image: q.option_d_image || null,
        correct_answer: q.correct_answer || "A",
        question_order: i,
      });
    }
    clearCache("custom_eye_gaze_quizzes");
    return { id: quizId, title, description, level };
  }

  async deleteCustomEyeGazeQuiz(quizId: number, userId: number, isAdmin: boolean = false): Promise<void> {
    const { data: quiz, error: quizErr } = await supabase
      .from("custom_eye_gaze_quizzes")
      .select("creator_user_id")
      .eq("id", quizId)
      .single();
    if (quizErr) throw new Error("Quiz not found");
    if (!isAdmin && quiz.creator_user_id !== userId) throw new Error("Not authorized to delete this quiz");
    const { error } = await supabase
      .from("custom_eye_gaze_quizzes")
      .delete()
      .eq("id", quizId);
    if (error) throw new Error(error.message);
    clearCache("custom_eye_gaze_quizzes");
  }

  async startCustomEyeGazeAttempt(
    userId: number,
    quizId: number,
    proctor?: { type: "parent" | "teacher"; userId?: number | null; name: string } | null
  ): Promise<any> {
    const existing = await fetchSingle(
      supabase.from("custom_eye_gaze_attempts")
        .select("*")
        .eq("user_id", userId)
        .eq("quiz_id", quizId)
        .eq("status", "in_progress")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle()
    );
    if (existing) {
      if (proctor && (!existing.proctor_type || !existing.proctor_name)) {
        const { data: updated } = await supabase.from("custom_eye_gaze_attempts").update({
          proctor_type: proctor.type,
          proctor_user_id: proctor.userId ?? null,
          proctor_name: proctor.name,
        }).eq("id", existing.id).select().single();
        return updated || existing;
      }
      return existing;
    }
    const { data, error } = await supabase.from("custom_eye_gaze_attempts").insert({
      user_id: userId,
      quiz_id: quizId,
      status: "in_progress",
      proctor_type: proctor?.type || null,
      proctor_user_id: proctor?.userId ?? null,
      proctor_name: proctor?.name || null,
    }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async submitCustomEyeGazeAttempt(attemptId: number, submitted: Record<number, string>): Promise<any> {
    const { data: attempt, error: attemptError } = await supabase
      .from("custom_eye_gaze_attempts")
      .select("*")
      .eq("id", attemptId)
      .single();
    if (attemptError) throw new Error(attemptError.message);
    if (attempt.status !== "in_progress") throw new AlreadySubmittedError();
    const answersByQuestionId: Record<string, string> = { ...(submitted || {}), ...lockedAnswers(attempt.answers) };
    const questions = await this.getCustomEyeGazeQuizQuestions(attempt.quiz_id);
    let score = 0;
    for (const q of questions) {
      const userAnswer = answersByQuestionId[q.id] || "";
      if (userAnswer === q.correct_answer) score++;
    }
    const total = questions.length;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const passingScore = Math.ceil(total * 0.7);
    const passed = score >= passingScore;
    const pointsEarned = passed ? 10 : 0;
    const { data, error } = await supabase.from("custom_eye_gaze_attempts").update({
      status: "completed",
      answers: answersByQuestionId,
      score,
      total,
      completed_at: new Date().toISOString(),
    }).eq("id", attemptId).eq("status", "in_progress").select().maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new AlreadySubmittedError();
    // Award points to user's total if passed
    if (passed) {
      const { data: userData } = await supabase.from("users").select("total_points").eq("id", attempt.user_id).single();
      const currentPoints = userData?.total_points || 0;
      await supabase.from("users").update({ total_points: currentPoints + pointsEarned }).eq("id", attempt.user_id).then(() => {}, () => {});
      await supabase.from("attempts").insert({
        user_id: attempt.user_id,
        book_id: -attempt.quiz_id,
        score,
        total,
        points_earned: pointsEarned,
        answers: null,
      }).then(() => {}, () => {});
    }
    clearCache("custom_eye_gaze_quizzes");
    clearCache("leaderboard");
    clearCache("allUsers");
    clearCache("eye_gaze_leaderboard");
    clearCache("monthlyLeaderboard_");
    clearCache("session_");
    return { ...data, pct, score, total, passed, pointsEarned };
  }

  /**
   * Saves a student's answer to one question of a quiz in progress and returns the answer that
   * counts: the first one given. Returns null if the attempt isn't theirs or is already finished.
   */
  async recordQuizAnswer(
    table: "eye_gaze_attempts" | "custom_eye_gaze_attempts",
    attemptId: number,
    userId: number,
    questionId: number,
    answer: string,
  ): Promise<{ quizId: number; answer: string } | null> {
    const key = `${table}:${attemptId}`;
    const run = async () => {
      const { data: attempt, error } = await supabase.from(table).select("user_id, quiz_id, status, answers").eq("id", attemptId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!attempt || Number(attempt.user_id) !== Number(userId) || attempt.status !== "in_progress") return null;
      const answers = lockedAnswers(attempt.answers);
      const existing = answers[String(questionId)];
      if (existing) return { quizId: Number(attempt.quiz_id), answer: existing };
      answers[String(questionId)] = answer;
      const { data: saved, error: saveError } = await supabase.from(table).update({ answers })
        .eq("id", attemptId).eq("status", "in_progress").select("id").maybeSingle();
      if (saveError) throw new Error(saveError.message);
      if (!saved) return null;
      return { quizId: Number(attempt.quiz_id), answer };
    };
    // one save at a time per attempt, so two quick answers can't overwrite each other
    const entry = answerLocks.get(key) ?? { tail: Promise.resolve(), pending: 0 };
    entry.pending++;
    answerLocks.set(key, entry);
    const result = entry.tail.then(run, run);
    entry.tail = result.then(() => undefined, () => undefined);
    try {
      return await result;
    } finally {
      entry.pending--;
      if (entry.pending === 0 && answerLocks.get(key) === entry) answerLocks.delete(key);
    }
  }

  async hasUserCompletedCustomQuiz(userId: number, quizId: number): Promise<boolean> {
    const { data, error } = await supabase
      .from("custom_eye_gaze_attempts")
      .select("id")
      .eq("user_id", userId)
      .eq("quiz_id", quizId)
      .eq("status", "completed")
      .limit(1);
    if (error) return false;
    return (data || []).length > 0;
  }

  async getCustomQuizAttemptHistory(userId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from("custom_eye_gaze_attempts")
      .select("*, custom_eye_gaze_quizzes(title, level)")
      .eq("user_id", userId)
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data || [];
  }

  // ─── A.R.I.S.E F.Y.P ───────────────────────────────────────────────

  // Cover URL fixes applied - cache bust
  async getFypFeed(userId: number, userGrade: string | null, teacherBands: Set<string> | null, limit: number = 10, cursor?: number): Promise<any[]> {
    // FYP is a discovery feed — show ALL books regardless of grade band
    // Grade band filtering is for the Library (quizzes), not the FYP feed

    // 1. Fetch ALL active feed cards (no grade band filtering)
    const { data: cards, error: cardError } = await supabase
      .from('book_feed_cards')
      .select('book_id, hook_text, short_summary, expanded_summary, tags, mood')
      .eq('is_active', true)
      .eq('safety_status', 'approved')
      .limit(limit);
    if (cardError || !cards) return [];

    // 2. Fetch book data
    const bookIds = cards.map(c => c.book_id);
    const { data: books } = await supabase
      .from('books')
      .select('id, title, author, points_value, cover_url, read_url')
      .in('id', bookIds);
    const bookMap = new Map((books || []).map((b: any) => [b.id, b]));

    // 3. Fetch like/dislike counts
    const { data: reactionCounts } = await supabase
      .from('book_feed_reactions')
      .select('book_id, reaction')
      .in('book_id', bookIds);
    const likeCounts: Record<number, number> = {};
    const dislikeCounts: Record<number, number> = {};
    for (const r of (reactionCounts || [])) {
      if (r.reaction === 'like') likeCounts[r.book_id] = (likeCounts[r.book_id] || 0) + 1;
      else dislikeCounts[r.book_id] = (dislikeCounts[r.book_id] || 0) + 1;
    }

    // 4. Fetch user's reactions
    const { data: userReactions } = await supabase
      .from('book_feed_reactions')
      .select('book_id, reaction')
      .eq('user_id', userId);
    const userReactionMap: Record<number, string> = {};
    for (const r of (userReactions || [])) {
      userReactionMap[r.book_id] = r.reaction;
    }

    // 4b. Fetch user's saved books
    const { data: userSaves } = await supabase
      .from('book_feed_saves')
      .select('book_id')
      .eq('user_id', userId);
    const savedBookIds = new Set<number>((userSaves || []).map((s: any) => s.book_id));

    // 7. Fetch share counts
    const { data: shareCounts } = await supabase
      .from('book_feed_shares')
      .select('book_id')
      .in('book_id', bookIds);
    const shareCountMap: Record<number, number> = {};
    for (const s of (shareCounts || [])) {
      shareCountMap[s.book_id] = (shareCountMap[s.book_id] || 0) + 1;
    }

    // 8. Fetch user's interaction history for personalization
    const { data: events } = await supabase
      .from('book_feed_events')
      .select('book_id, event_type')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    
    // Build user interest tags from liked/expanded/shared books
    const likedBookIds = new Set<number>();
    const dislikedBookIds = new Set<number>();
    const seenBookIds = new Set<number>();
    const tagScores: Record<string, number> = {};
    
    for (const e of (events || [])) {
      seenBookIds.add(e.book_id);
      if (e.event_type === 'like' || e.event_type === 'expand' || e.event_type === 'share' || e.event_type === 'read_click') {
        const card = cards.find(c => c.book_id === e.book_id);
        if (card && card.tags) {
          for (const tag of card.tags) {
            tagScores[tag] = (tagScores[tag] || 0) + 1;
          }
        }
      }
    }
    
    // Get disliked books
    for (const [bid, reaction] of Object.entries(userReactionMap)) {
      if (reaction === 'like') likedBookIds.add(parseInt(bid));
      if (reaction === 'dislike') dislikedBookIds.add(parseInt(bid));
    }

    // 9. Score and sort books
    const scored = cards.map(card => {
      const book = bookMap.get(card.book_id);
      if (!book) return null;
      
      let score = 40; // Base band fit score
      
      // Personal tag match
      if (card.tags) {
        for (const tag of card.tags) {
          score += (tagScores[tag] || 0) * 5;
        }
      }
      
      // Popularity (likes)
      score += (likeCounts[card.book_id] || 0) * 3;
      
      // Freshness (books with read_url or quizzes get priority)
      if (book.read_url) score += 10;
      if (book.points_value > 0) score += 5;
      
      // Diversity (randomization for cold start)
      score += Math.random() * 10;
      
      // Dislike penalty
      if (dislikedBookIds.has(card.book_id)) score -= 50;
      
      // Already seen penalty (lighter)
      if (seenBookIds.has(card.book_id)) score -= 5;
      
      // Already read/attempted penalty
      if (likedBookIds.has(card.book_id)) score += 2; // Slight boost for liked books
      
      return { card, book, score };
    }).filter(Boolean).sort((a: any, b: any) => b.score - a.score);

    // 10. Return formatted results
    const results = scored.slice(0, limit).map((item: any) => ({
      bookId: item.book.id,
      title: item.book.title,
      author: item.book.author,
      pointsValue: item.book.points_value,
      coverUrl: item.book.cover_url || '',
      readUrl: item.book.read_url || '',
      hookText: item.card.hook_text,
      shortSummary: item.card.short_summary,
      expandedSummary: item.card.expanded_summary,
      tags: item.card.tags || [],
      mood: item.card.mood || 'story',
      likeCount: likeCounts[item.book.id] || 0,
      dislikeCount: dislikeCounts[item.book.id] || 0,
      userReaction: userReactionMap[item.book.id] || null,
      userSaved: savedBookIds.has(item.book.id),
      shareCount: shareCountMap[item.book.id] || 0,
    }));

    return results;
  }

  async setFypReaction(userId: number, bookId: number, reaction: string | null): Promise<any> {
    // Remove existing reaction
    await supabase.from('book_feed_reactions').delete().eq('user_id', userId).eq('book_id', bookId);
    
    if (reaction) {
      const { data, error } = await supabase.from('book_feed_reactions').insert({
        user_id: userId,
        book_id: bookId,
        reaction,
      }).select().single();
      if (error) throw new Error(error.message);
    }
    
    // Return updated counts
    const { data: likes } = await supabase.from('book_feed_reactions').select('user_id').eq('book_id', bookId).eq('reaction', 'like');
    const { data: dislikes } = await supabase.from('book_feed_reactions').select('user_id').eq('book_id', bookId).eq('reaction', 'dislike');
    return {
      likeCount: likes?.length || 0,
      dislikeCount: dislikes?.length || 0,
    };
  }

  async setFypSave(userId: number, bookId: number, saved: boolean): Promise<void> {
    if (saved) {
      const { error } = await supabase.from('book_feed_saves').upsert({
        user_id: userId,
        book_id: bookId,
      });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from('book_feed_saves').delete().eq('user_id', userId).eq('book_id', bookId);
      if (error) throw new Error(error.message);
    }
  }

  async getFypMyBooks(userId: number): Promise<{ savedBooks: any[]; likedBooks: any[] }> {
    // Fetch saved books
    const { data: saves } = await supabase
      .from('book_feed_saves')
      .select('book_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    
    // Fetch liked books
    const { data: likes } = await supabase
      .from('book_feed_reactions')
      .select('book_id')
      .eq('user_id', userId)
      .eq('reaction', 'like');
    
    const saveIds = (saves || []).map((s: any) => s.book_id);
    const likeIds = (likes || []).map((l: any) => l.book_id);
    const allIds = [...new Set([...saveIds, ...likeIds])];
    
    if (allIds.length === 0) return { savedBooks: [], likedBooks: [] };
    
    // Fetch book data
    const { data: books } = await supabase
      .from('books')
      .select('id, title, author, points_value, cover_url, read_url')
      .in('id', allIds);
    
    // Fetch feed cards
    const { data: cards } = await supabase
      .from('book_feed_cards')
      .select('book_id, hook_text, short_summary, expanded_summary, tags, mood')
      .in('book_id', allIds);
    
    const cardMap = new Map((cards || []).map((c: any) => [c.book_id, c]));
    
    const formatBook = (bookId: number) => {
      const book = (books || []).find((b: any) => b.id === bookId);
      const card = cardMap.get(bookId);
      if (!book) return null;
      return {
        bookId: book.id,
        title: book.title,
        author: book.author,
        pointsValue: book.points_value || 0,
        coverUrl: book.cover_url || '',
        readUrl: book.read_url || '',
        hookText: card?.hook_text || '',
        shortSummary: card?.short_summary || '',
        expandedSummary: card?.expanded_summary || '',
        tags: card?.tags || [],
        mood: card?.mood || 'story',
      };
    };
    
    const savedBooks = saveIds.map(formatBook).filter(Boolean);
    const likedBooks = likeIds.map(formatBook).filter(Boolean);
    
    return { savedBooks, likedBooks };
  }

  async logFypEvent(userId: number, bookId: number, eventType: string, dwellMs?: number, feedSessionId?: string, metadata?: any): Promise<void> {
    const { error } = await supabase.from('book_feed_events').insert({
      user_id: userId,
      book_id: bookId,
      event_type: eventType,
      dwell_ms: dwellMs || null,
      feed_session_id: feedSessionId || null,
      metadata: metadata || {},
    });
    if (error) console.error('FYP event log error:', error.message);
  }

  async createFypShareLink(userId: number, bookId: number): Promise<string> {
    const crypto = await import('crypto');
    const token = crypto.randomBytes(12).toString('hex');
    const { error } = await supabase.from('book_feed_shares').insert({
      token,
      book_id: bookId,
      user_id: userId,
    });
    if (error) throw new Error(error.message);
    return token;
  }

  async getFypShareData(token: string): Promise<any> {
    // Increment click count
    await supabase.from('book_feed_shares').update({ click_count: 1, last_clicked_at: new Date().toISOString() }).eq('token', token);
    
    const { data: share } = await supabase.from('book_feed_shares').select('book_id').eq('token', token).single();
    if (!share) return null;
    
    const { data: card } = await supabase.from('book_feed_cards').select('hook_text, short_summary, expanded_summary, tags, mood').eq('book_id', share.book_id).single();
    const { data: book } = await supabase.from('books').select('id, title, author, cover_url, read_url, points_value').eq('id', share.book_id).single();
    
    if (!book) return null;
    return {
      bookId: book.id,
      title: book.title,
      author: book.author,
      coverUrl: book.cover_url || '',
      readUrl: book.read_url || '',
      pointsValue: book.points_value || 0,
      hookText: card?.hook_text || '',
      shortSummary: card?.short_summary || '',
      expandedSummary: card?.expanded_summary || '',
      tags: card?.tags || [],
      mood: card?.mood || 'story',
    };
  }

  private gradeToBand(grade: string): string {
    const g = grade.toUpperCase();
    if (['K', '1', '2'].includes(g)) return 'K-2';
    if (['3', '4', '5'].includes(g)) return '3-5';
    if (['6', '7', '8'].includes(g)) return '6-8';
    if (['9', '10', '11', '12'].includes(g)) return '9-12';
    return 'K-2';
  }

  // ===================== GROWTH CHECK METHODS =====================

  async getActiveGrowthCheckWindow(): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_windows')
      .select('*')
      .eq('is_active', true)
      .single();
    if (error) return null;
    return data;
  }

  async getGrowthCheckForm(gradeBand: string, windowId: number): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_forms')
      .select('*')
      .eq('grade_band', gradeBand)
      .eq('window_id', windowId)
      .eq('is_active', true)
      .single();
    if (error) return null;
    return data;
  }

  async getGrowthCheckFormById(formId: number): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_forms')
      .select('*')
      .eq('id', formId)
      .single();
    if (error) return null;
    return data;
  }

  async getGrowthCheckPassages(formId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_passages')
      .select('*')
      .eq('form_id', formId)
      .order('order_index', { ascending: true });
    if (error || !data) return [];
    return data;
  }

  async getGrowthCheckItems(formId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_items')
      .select('*')
      .eq('form_id', formId)
      .order('order_index', { ascending: true });
    if (error || !data) return [];
    return data;
  }

  async getOrCreateGrowthCheckAttempt(studentId: number, formId: number, windowId: number): Promise<any> {
    // Check for existing attempt
    const { data: existing } = await supabase
      .from('growth_check_attempts')
      .select('*')
      .eq('student_id', studentId)
      .eq('form_id', formId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
    if (existing) return existing;

    // Create new attempt
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .insert({
        student_id: studentId,
        form_id: formId,
        window_id: windowId,
        status: 'not_started',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async startGrowthCheckAttempt(attemptId: number): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .update({
        status: 'in_progress',
        started_at: new Date().toISOString(),
      })
      .eq('id', attemptId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async saveGrowthCheckResponse(attemptId: number, itemId: number, response: any, isCorrect: boolean | null, pointsEarned: number, needsReview: boolean): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_responses')
      .insert({
        attempt_id: attemptId,
        item_id: itemId,
        response_json: response,
        is_correct: isCorrect,
        points_earned: pointsEarned,
        needs_review: needsReview,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getGrowthCheckResponses(attemptId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_responses')
      .select('*')
      .eq('attempt_id', attemptId);
    if (error || !data) return [];
    return data;
  }

  async submitGrowthCheckAttempt(attemptId: number, rawScore: number, maxScore: number, ariseScore: number, skillSummary: any, studentSummary: string, nextSteps: any[]): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .update({
        status: 'completed',
        submitted_at: new Date().toISOString(),
        raw_score: rawScore,
        max_score: maxScore,
        arise_reading_score: ariseScore,
        skill_summary_json: skillSummary,
        student_summary: studentSummary,
        next_steps_json: nextSteps,
      })
      .eq('id', attemptId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getStudentGrowthCheckHistory(studentId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .select('*, growth_check_forms(grade_band, title, pilot_label), growth_check_windows(window_name, school_year)')
      .eq('student_id', studentId)
      .eq('status', 'completed')
      .order('submitted_at', { ascending: true });
    if (error || !data) return [];
    return data;
  }

  async getLatestGrowthCheckAttempt(studentId: number): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .select('*, growth_check_forms(grade_band, title, pilot_label)')
      .eq('student_id', studentId)
      .eq('status', 'completed')
      .order('submitted_at', { ascending: false })
      .limit(1)
      .single();
    if (error) return null;
    return data;
  }

  async getAllGrowthCheckAttempts(): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_attempts')
      .select('*, users!inner(username, display_name), growth_check_forms(grade_band, title), growth_check_windows(window_name, school_year)')
      .eq('status', 'completed')
      .order('submitted_at', { ascending: false });
    if (error || !data) return [];
    return data;
  }

  async assignGrowthCheck(studentId: number, teacherId: number, formId: number, windowId: number, dueAt?: string): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_assignments')
      .insert({
        student_id: studentId,
        teacher_id: teacherId,
        form_id: formId,
        window_id: windowId,
        status: 'assigned',
        due_at: dueAt || null,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getGrowthCheckAssignments(studentId: number): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_assignments')
      .select('*, growth_check_forms(grade_band, title), growth_check_windows(window_name, school_year)')
      .eq('student_id', studentId)
      .order('assigned_at', { ascending: false });
    if (error || !data) return [];
    return data;
  }

  async getAllGrowthCheckForms(): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_forms')
      .select('*')
      .order('grade_band', { ascending: true });
    if (error || !data) return [];
    return data;
  }

  async getAllGrowthCheckWindows(): Promise<any[]> {
    const { data, error } = await supabase
      .from('growth_check_windows')
      .select('*')
      .order('start_date', { ascending: true });
    if (error || !data) return [];
    return data;
  }

  /**
   * Creates a benchmark window or changes one (by id). Only one window is open at a time, so
   * opening one closes the others.
   */
  async saveGrowthCheckWindow(id: number | null, f: { schoolYear?: string; windowName?: string; startDate?: string; endDate?: string; isActive: boolean }): Promise<any> {
    const row: Record<string, unknown> = { is_active: f.isActive };
    if (f.schoolYear) row.school_year = f.schoolYear;
    if (f.windowName) row.window_name = String(f.windowName).toLowerCase();
    if (f.startDate) row.start_date = f.startDate;
    if (f.endDate) row.end_date = f.endDate;
    const query = id
      ? supabase.from('growth_check_windows').update(row).eq('id', id).select().maybeSingle()
      : supabase.from('growth_check_windows').insert(row).select().single();
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (!data) throw new Error("That benchmark window was not found.");
    if (f.isActive) {
      const { error: closeError } = await supabase.from('growth_check_windows').update({ is_active: false }).neq('id', data.id).eq('is_active', true);
      if (closeError) throw new Error(closeError.message);
    }
    return data;
  }

  async upsertGrowthCheckWindow(schoolYear: string, windowName: string, startDate: string, endDate: string, isActive: boolean): Promise<any> {
    const { data, error } = await supabase
      .from('growth_check_windows')
      .upsert({
        school_year: schoolYear,
        window_name: windowName,
        start_date: startDate,
        end_date: endDate,
        is_active: isActive,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  async getStudentGrowthCheckSummary(studentId: number): Promise<any> {
    const attempts = await this.getStudentGrowthCheckHistory(studentId);
    if (attempts.length === 0) return null;

    const latest = attempts[attempts.length - 1];
    const previous = attempts.length > 1 ? attempts[attempts.length - 2] : null;
    const scoreChange = previous ? latest.arise_reading_score - previous.arise_reading_score : 0;

    // Get quiz accuracy trend
    const { data: quizAttempts } = await supabase
      .from('attempts')
      .select('score, total, completed_at')
      .eq('user_id', studentId)
      .order('completed_at', { ascending: true });
    const quizAccuracy = quizAttempts && quizAttempts.length > 0
      ? Math.round((quizAttempts.reduce((sum: number, a: any) => sum + (a.score / a.total), 0) / quizAttempts.length) * 100)
      : 0;

    return {
      latest,
      previous,
      scoreChange,
      skillSummary: latest.skill_summary_json || {},
      quizAccuracy,
      totalAttempts: attempts.length,
      allAttempts: attempts,
    };
  }
}

export const storage = new DatabaseStorage();
// FYP books updated with Amazon covers - cache bust
// Removed non-Amazon books from FYP
