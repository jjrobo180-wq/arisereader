// Arise Mail's calls to the server (server/ariseMail.ts).
import { API_BASE } from "@/lib/queryClient";
import type { MailAccountView, MailCategory, MailFolder, MailMessage, MailSettings, MailSummary } from "@shared/ariseMail";

export type MailHome = { ready: boolean; domain: string; address: string | null; settings: MailSettings; list: MailSummary[]; accountEmail: string; admin: boolean };
export type MailDraft = { id?: string; via?: string; to: string; cc: string; bcc: string; subject: string; html: string; replyOf?: string; forwardOf?: string; files?: { name: string; type: string; data: string }[]; keep?: string[]; sendAt?: string };
export type MailChange = { read?: boolean; starred?: boolean; pinned?: boolean; folder?: MailFolder; addLabels?: string[]; removeLabels?: string[]; snoozeUntil?: string | null; category?: MailCategory };
export type MailAiSummary = { gist: string; points: string[]; dates: string[]; todo: string[] };

const BRIEF = new Set([0, 502, 503, 504, 520, 521, 522, 524]);
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export class MailError extends Error { constructor(message: string, public status = 0, public body: any = {}) { super(message); } }

export function mailApi(token: string | null) {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = { ...(init.body && typeof init.body === "string" ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(init.headers || {}) };
    let last = { status: 0, body: {} as any };
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await pause(attempt * 1000);
      let res: Response;
      try { res = await fetch(`${API_BASE}${path}`, { ...init, headers }); } catch { last = { status: 0, body: {} }; continue; }
      const body = await res.json().catch(() => null);
      if (res.ok && body) return body as T;
      last = { status: res.status, body: body ?? {} };
      if (body?.message || !BRIEF.has(res.status) || (init.method && init.method !== "GET" && path.endsWith("/send"))) break;
    }
    throw new MailError(last.body?.message || (last.status === 0 || BRIEF.has(last.status) ? "Couldn't reach Arise Email. Check your connection." : "That didn't work. Try again."), last.status, last.body);
  }
  const post = <T,>(path: string, body: unknown, method = "POST") => call<T>(path, { method, body: JSON.stringify(body) });
  return {
    home: () => call<MailHome>("/api/mail"),
    check: (local: string) => call<{ local: string; free: boolean; message: string }>(`/api/mail/check?local=${encodeURIComponent(local)}`),
    claim: (local: string) => post<{ address: string }>("/api/mail/address", { local }),
    open: (id: string) => call<{ message: MailMessage }>(`/api/mail/m/${encodeURIComponent(id)}`),
    update: (ids: string[], change: MailChange) => post<{ changed: number }>("/api/mail/update", { ids, ...change }),
    remove: (ids: string[]) => post<{ deleted: number }>("/api/mail/delete", { ids }),
    empty: (folder: "trash" | "spam") => post<{ deleted: number }>("/api/mail/empty", { folder }),
    draft: (d: MailDraft) => post<{ message: MailMessage }>("/api/mail/draft", d, "PUT"),
    send: (d: MailDraft) => post<{ sent?: boolean; scheduled?: boolean; id?: string; sendAt?: string; summary?: MailSummary }>("/api/mail/send", d),
    unschedule: (id: string) => post<{ ok: true }>("/api/mail/unschedule", { id }),
    settings: (s: MailSettings) => post<{ settings: MailSettings }>("/api/mail/settings", s, "PUT"),
    summarize: (id: string) => post<{ summary: MailAiSummary }>("/api/mail/ai", { id, kind: "summary" }),
    replies: (id: string) => post<{ replies: { label: string; text: string }[] }>("/api/mail/ai", { id, kind: "reply" }),
    unsubscribe: (id: string) => post<{ done?: boolean; open?: string }>("/api/mail/unsubscribe", { id }),
    accounts: () => call<{ accounts: MailAccountView[]; microsoft: boolean }>("/api/mail/accounts"),
    addAccount: (b: { email: string; password: string; imapHost?: string; imapPort?: number; smtpHost?: string; smtpPort?: number; user?: string }) => post<{ account: MailAccountView }>("/api/mail/accounts/imap", b),
    microsoft: () => post<{ url: string }>("/api/mail/accounts/microsoft", {}),
    syncAccount: (id: string) => post<{ kept: number }>(`/api/mail/accounts/${encodeURIComponent(id)}/sync`, {}),
    newPassword: (id: string, password: string) => post<{ ok: true }>(`/api/mail/accounts/${encodeURIComponent(id)}/password`, { password }),
    removeAccount: (id: string) => call<{ ok: true }>(`/api/mail/accounts/${encodeURIComponent(id)}`, { method: "DELETE" }),
    adminGet: () => call<{ domain: string; inboxDomain: string }>("/api/admin/arise-mail"),
    adminSet: (domain: string) => post<{ domain: string; message: string }>("/api/admin/arise-mail", { domain }, "PUT"),
    /** One file of an email, as a blob (it needs the sign-in, so a plain link can't fetch it). */
    async file(id: string, fileId: string): Promise<Blob> {
      const res = await fetch(`${API_BASE}/api/mail/file/${encodeURIComponent(id)}/${encodeURIComponent(fileId)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new MailError("That file couldn't be opened. Try again.", res.status);
      return res.blob();
    },
  };
}
export type MailApi = ReturnType<typeof mailApi>;

/** A picked file as base64. */
export const fileData = (f: File) => new Promise<string>((ok, bad) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ""));
  r.onerror = () => bad(r.error);
  r.readAsDataURL(f);
});
