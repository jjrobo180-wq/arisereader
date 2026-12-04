// Arise Classroom's calls to the server (server/classPortal.ts): the teacher's, signed in, and a student's, by the
// class code and their own code (kept on their device so they stay signed in).
import { API_BASE } from "@/lib/queryClient";
import type { Course, FileRef, StudentView } from "@shared/classPortal";

export type CourseSummary = { id: string; name: string; section: string; color: string; code: string; students: number; assignments: number; toGrade: number; next: { title: string; due: string } | null; updatedAt: string };

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const BRIEF = new Set([0, 502, 503, 504, 520, 521, 522, 524]);

/** A call, tried again by itself when the site is out of reach for a moment (like Arise Sign's). */
async function call<T>(path: string, init: RequestInit & { headers?: Record<string, string> } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}) };
  let last: { status: number; body: any } = { status: 0, body: {} };
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(attempt * 1200);
    let res: Response;
    try { res = await fetch(`${API_BASE}${path}`, { ...init, headers }); } catch { last = { status: 0, body: {} }; continue; }
    const body = await res.json().catch(() => null);
    if (res.ok && body) return body as T;
    last = { status: res.status, body: body ?? {} };
    if (body?.message || !BRIEF.has(res.status)) break;
  }
  throw Object.assign(new Error(last.body?.message || (BRIEF.has(last.status) ? "Couldn't reach Arise Classroom. Check your connection and try again." : "That didn't work. Try again.")), { status: last.status });
}

export const teacherApi = (token: string | null) => {
  const auth = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});
  return {
    list: () => call<{ courses: CourseSummary[] }>("/api/classroom/courses", { headers: auth() }),
    create: (b: { name: string; section: string; color: string }) => call<{ course: Course }>("/api/classroom/courses", { method: "POST", headers: auth(), body: JSON.stringify(b) }),
    get: (id: string) => call<{ course: Course }>(`/api/classroom/courses/${id}`, { headers: auth() }),
    op: <M = unknown>(id: string, op: Record<string, unknown>) => call<{ course: Course; made: M }>(`/api/classroom/courses/${id}/op`, { method: "POST", headers: auth(), body: JSON.stringify(op) }),
    remove: (id: string) => call<{ ok: true }>(`/api/classroom/courses/${id}`, { method: "DELETE", headers: auth() }),
    upload: (id: string, f: File) => call<{ file: FileRef }>(`/api/classroom/courses/${id}/files`, { method: "POST", headers: { ...auth(), "Content-Type": f.type || "application/octet-stream", "X-File-Name": encodeURIComponent(f.name) }, body: f }),
    fileBlob: async (id: string, fid: string) => { const r = await fetch(`${API_BASE}/api/classroom/courses/${id}/files/${fid}`, { headers: auth() }); if (!r.ok) throw new Error("That file didn't open."); return r.blob(); },
  };
};

export const studentApi = (key: string) => {
  const h = { "X-Class-Key": key };
  return {
    me: () => call<{ view: StudentView }>("/api/class/me", { headers: h }),
    op: (op: Record<string, unknown>) => call<{ view: StudentView; made: unknown }>("/api/class/op", { method: "POST", headers: h, body: JSON.stringify(op) }),
    upload: (f: File) => call<{ file: FileRef }>("/api/class/files", { method: "POST", headers: { ...h, "Content-Type": f.type || "application/octet-stream", "X-File-Name": encodeURIComponent(f.name) }, body: f }),
    fileBlob: async (fid: string) => { const r = await fetch(`${API_BASE}/api/class/files/${fid}`, { headers: h }); if (!r.ok) throw new Error("That file didn't open."); return r.blob(); },
  };
};
export const joinClass = (b: { code: string; studentCode?: string; name?: string }) => call<{ key: string; view: StudentView; newCode?: string }>("/api/class/join", { method: "POST", body: JSON.stringify(b) });

/** The classes a student is signed in to on this device. */
const KEYS = "arise.class.keys";
export const savedKeys = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEYS) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
export const saveKeys = (keys: string[]) => { try { localStorage.setItem(KEYS, JSON.stringify([...new Set(keys)].slice(0, 12))); } catch { /* signed in for this visit only */ } };

export const dueText = (iso: string, withTime = true) => {
  if (!iso) return "No due date";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) });
};
export const agoText = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};
