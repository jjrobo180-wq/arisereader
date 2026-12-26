// Arise Sign's calls to the server (server/ariseSign.ts): the sender's, signed in, and the signer's, by their link.
import { API_BASE } from "@/lib/queryClient";
import type { Envelope, SignField, SignPage, SignRecipient, AuditEvent, EnvelopeStatus } from "@shared/ariseSign";

export type OwnerEnvelope = Envelope & { links: Record<string, string> };
export type InboxItem = { id: string; title: string; sender: string; status: string; line: string; at: string; url: string; yourTurn: boolean };
export type SignerView = {
  id: string; title: string; message: string; senderName: string; senderEmail: string; status: EnvelopeStatus; statusLine: string;
  sentAt?: string; completedAt?: string; expiresAt?: string; pages: SignPage[]; docHash: string; docName: string;
  me: { id: string; name: string; email: string; role: SignRecipient["role"]; status: SignRecipient["status"]; signedAt?: string };
  yourTurn: boolean; fields: SignField[];
  recipients: { id: string; name: string; role: SignRecipient["role"]; status: SignRecipient["status"]; signedAt?: string; values?: Record<string, string> }[];
  audit?: AuditEvent[]; recipientsFull?: Omit<SignRecipient, "values">[];
  /** What the sender filled in before sending. */
  ownerValues?: Record<string, string>;
};

/** A moment's wait between tries. */
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** The server was out of reach for a moment (a phone between networks, or the site restarting for an update): these
 *  are tried again by themselves, so the person doesn't see "That didn't work" and have to tap again (Dec 3, 2026). */
const BRIEF = new Set([0, 502, 503, 504, 520, 521, 522, 524]);

async function call<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, ...rest } = init;
  const headers = { ...(rest.body && typeof rest.body === "string" ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(rest.headers || {}) };
  let last: { status: number; body: any } = { status: 0, body: {} };
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await pause(attempt * 1200);
    let res: Response;
    try { res = await fetch(`${API_BASE}${path}`, { ...rest, headers }); }
    catch { last = { status: 0, body: {} }; continue; }
    const body = await res.json().catch(() => null);
    if (res.ok && body) return body as T;
    last = { status: res.status, body: body ?? {} };
    // An answer from Arise Sign itself (it has a message) is final; only a moment out of reach is tried again.
    if (body?.message || !BRIEF.has(res.status)) break;
  }
  const { status, body } = last;
  const message = body?.message || (status === 0 || BRIEF.has(status) ? "Couldn't reach Arise Document Sign. Check your connection and try again." : "That didn't work. Try again.");
  throw Object.assign(new Error(message), { status, problems: body?.problems as string[] | undefined, missing: body?.missing as string[] | undefined });
}

export const signApi = (token: string | null) => ({
  list: () => call<{ envelopes: OwnerEnvelope[]; inbox: InboxItem[]; me: { name: string; email: string } | null }>("/api/sign/envelopes", { token }),
  create: (b: { title: string; docName: string; docType: "pdf" | "images"; pages: SignPage[] }) => call<{ envelope: OwnerEnvelope }>("/api/sign/envelopes", { token, method: "POST", body: JSON.stringify(b) }),
  uploadDoc: (id: string, pdf: Blob) => call<{ docHash: string }>(`/api/sign/envelopes/${id}/doc`, { token, method: "POST", body: pdf, headers: { "Content-Type": "application/pdf" } }),
  uploadPage: (id: string, n: number, jpeg: Blob) => call<{ ok: true }>(`/api/sign/envelopes/${id}/page/${n}`, { token, method: "POST", body: jpeg, headers: { "Content-Type": "image/jpeg" } }),
  get: (id: string) => call<{ envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}`, { token }),
  save: (id: string, b: Partial<Pick<Envelope, "title" | "message" | "recipients" | "fields" | "sequential" | "reminderDays" | "expireDays" | "ownerValues">>) => call<{ envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}`, { token, method: "PUT", body: JSON.stringify(b) }),
  send: (id: string) => call<{ envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}/send`, { token, method: "POST", body: "{}" }),
  remind: (id: string, recipient?: string) => call<{ reminded: number; envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}/remind`, { token, method: "POST", body: JSON.stringify({ recipient }) }),
  void: (id: string, reason: string) => call<{ envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}/void`, { token, method: "POST", body: JSON.stringify({ reason }) }),
  copy: (id: string, as: "draft" | "template") => call<{ envelope: OwnerEnvelope }>(`/api/sign/envelopes/${id}/copy`, { token, method: "POST", body: JSON.stringify({ as }) }),
  remove: (id: string) => call<{ ok: true }>(`/api/sign/envelopes/${id}`, { token, method: "DELETE" }),
  /** The original PDF (for "Find the signature lines" on a draft opened later). */
  docBlob: async (id: string) => { const r = await fetch(`${API_BASE}/api/sign/envelopes/${id}/doc`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); if (!r.ok) throw new Error("doc"); return r.blob(); },
  pageUrl: (id: string, n: number) => `${API_BASE}/api/sign/envelopes/${id}/page/${n}`,
  /** A page picture as a blob URL (the owner's pages need the sign-in, so an <img> can't fetch them itself). */
  pageBlob: async (id: string, n: number) => { const r = await fetch(`${API_BASE}/api/sign/envelopes/${id}/page/${n}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); if (!r.ok) throw new Error("page"); return r.blob(); },
});

export const signerApi = (link: string) => ({
  get: () => call<{ envelope: SignerView }>(`/api/sign/r/${link}`),
  pageUrl: (n: number) => `${API_BASE}/api/sign/r/${link}/page/${n}`,
  sign: (b: { consent: true; name: string; values: Record<string, string | boolean> }) => call<{ envelope: SignerView }>(`/api/sign/r/${link}/sign`, { method: "POST", body: JSON.stringify(b) }),
  decline: (reason: string) => call<{ envelope: SignerView }>(`/api/sign/r/${link}/decline`, { method: "POST", body: JSON.stringify({ reason }) }),
});

/** A data URL as a Blob (page pictures go to the server as files). */
export function dataUrlBlob(url: string): Blob {
  const [head, b64] = url.split(",");
  const type = /data:([^;]+)/.exec(head)?.[1] || "application/octet-stream";
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return new Blob([out], { type });
}
