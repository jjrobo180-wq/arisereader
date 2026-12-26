// Arise Sign (Dec 3, 2026): documents to sign, like DocuSign. A Premium plugin in every hub (shared/pluginStore.ts),
// opened inside the hub (client/src/components/sign/SignApp.tsx); the people who sign open their own private link with
// no account (client/src/pages/SignPage.tsx); the server keeps every envelope and its audit trail (server/ariseSign.ts).
//
// An envelope is one document (a PDF or photos of pages) sent to people. Each person is a signer, someone signing in
// person on the sender's device, or someone who only gets a copy. Fields (signature, initials, date, name, text,
// checkbox…) sit on the pages at fractions of the page's width and height, so they land in the same place however big
// the page is shown. When every signer is done, anyone on it can download the signed PDF with a certificate page: who
// signed, when, from where, and the original document's SHA-256 fingerprint.

export type SignRole = "signer" | "inperson" | "cc";
export const SIGN_ROLES: { id: SignRole; label: string; blurb: string }[] = [
  { id: "signer", label: "Needs to sign", blurb: "Gets an email with their own link" },
  { id: "inperson", label: "Signs in person", blurb: "Signs here on your phone or computer" },
  { id: "cc", label: "Gets a copy", blurb: "Gets the signed document when it's done" },
];

export type FieldType = "signature" | "initials" | "date" | "name" | "email" | "text" | "checkbox" | "company" | "title";
export const FIELD_TYPES: { id: FieldType; label: string; w: number; h: number; auto?: boolean }[] = [
  { id: "signature", label: "Signature", w: 0.26, h: 0.055 },
  { id: "initials", label: "Initials", w: 0.09, h: 0.045 },
  { id: "date", label: "Date signed", w: 0.16, h: 0.03, auto: true },
  { id: "name", label: "Full name", w: 0.24, h: 0.03 },
  { id: "email", label: "Email", w: 0.26, h: 0.03, auto: true },
  { id: "text", label: "Text", w: 0.26, h: 0.03 },
  { id: "checkbox", label: "Checkbox", w: 0.03, h: 0.022 },
  { id: "company", label: "Company", w: 0.24, h: 0.03 },
  { id: "title", label: "Title", w: 0.2, h: 0.03 },
];
export const FIELD_BY_TYPE = new Map(FIELD_TYPES.map((f) => [f.id, f]));

export type SignField = { id: string; recipient: string; type: FieldType; page: number; x: number; y: number; w: number; h: number; required: boolean; label?: string };
export type RecipientStatus = "waiting" | "sent" | "viewed" | "signed" | "declined";
export type SignRecipient = {
  id: string; name: string; email: string; role: SignRole; order: number; status: RecipientStatus;
  sentAt?: string; viewedAt?: string; signedAt?: string; declinedAt?: string; declineReason?: string;
  /** What they filled in, by field id. A signature or initials is a PNG data URL. */
  values?: Record<string, string>;
  /** Where they signed from (kept for the audit trail and certificate). */
  ip?: string; device?: string;
  lastReminded?: string;
};
export type EnvelopeStatus = "draft" | "sent" | "completed" | "declined" | "voided" | "expired" | "template";
export type AuditWhat = "created" | "sent" | "emailed" | "viewed" | "consented" | "signed" | "declined" | "reminded" | "voided" | "expired" | "completed" | "corrected";
export type AuditEvent = { at: string; what: AuditWhat; who: string; detail?: string; ip?: string };
export type SignPage = { w: number; h: number };
export type Envelope = {
  id: string; ownerId: number; senderName: string; senderEmail: string;
  title: string; message: string; status: EnvelopeStatus;
  createdAt: string; updatedAt: string; sentAt?: string; completedAt?: string; expiresAt?: string;
  /** Signers sign one after another, by `order`, instead of all at once. */
  sequential: boolean;
  /** Send a reminder every this many days to anyone who hasn't signed (0: never). */
  reminderDays: number;
  /** Days from sending until it can no longer be signed. */
  expireDays: number;
  docName: string; docType: "pdf" | "images"; docHash: string; pages: SignPage[];
  recipients: SignRecipient[]; fields: SignField[]; audit: AuditEvent[];
  /** A template's name for the roles ("Parent", "Teacher"), kept when a template becomes an envelope. */
  fromTemplate?: string;
  /** What the sender filled in themselves before sending (Dec 3, 2026): their own signature, dates, names…, by field id.
   *  Those fields belong to OWNER and show on the document for everyone. */
  ownerValues?: Record<string, string>;
};

/** The recipient id of fields the sender fills in themselves, in the editor, before it goes out. */
export const OWNER = "owner";

export const SIGN_LIMITS = { title: 120, message: 2000, recipients: 20, fields: 300, pages: 40, name: 80, email: 160, text: 300, signature: 180_000, reasons: 500, docBytes: 25_000_000, pageBytes: 3_000_000 };

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, n) : "");
const frac = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; };
export const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
export const isEmail = (v: unknown) => typeof v === "string" && v.length <= SIGN_LIMITS.email && EMAIL_RE.test(v.trim());
export const signId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** People on an envelope as the sender typed them, made safe. In-person signers need no email. */
export function cleanRecipients(raw: unknown): SignRecipient[] {
  const out: SignRecipient[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    if (!r || typeof r !== "object") continue;
    const role: SignRole = SIGN_ROLES.some((x) => x.id === (r as any).role) ? (r as any).role : "signer";
    const name = str((r as any).name, SIGN_LIMITS.name);
    const email = str((r as any).email, SIGN_LIMITS.email).toLowerCase();
    if (!name && !email) continue;
    const id = str((r as any).id, 40) || signId();
    out.push({ id, name: name || email.split("@")[0], email, role, order: Math.max(1, Math.min(20, Math.round(Number((r as any).order) || out.length + 1))), status: "waiting" });
    if (out.length >= SIGN_LIMITS.recipients) break;
  }
  return out;
}

/** Fields as placed, made safe: on a real page, inside it, for someone on the envelope who signs. */
export function cleanFields(raw: unknown, recipients: Pick<SignRecipient, "id" | "role">[], pages: number): SignField[] {
  const signers = new Set([OWNER, ...recipients.filter((r) => r.role !== "cc").map((r) => r.id)]);
  const out: SignField[] = [];
  for (const f of Array.isArray(raw) ? raw : []) {
    if (!f || typeof f !== "object") continue;
    const type = (f as any).type as FieldType;
    if (!FIELD_BY_TYPE.has(type)) continue;
    const recipient = str((f as any).recipient, 40);
    if (!signers.has(recipient)) continue;
    const page = Math.round(Number((f as any).page));
    if (!(page >= 0 && page < pages)) continue;
    const size = FIELD_BY_TYPE.get(type)!;
    const w = Math.min(1, Math.max(0.02, Number((f as any).w) || size.w)), h = Math.min(0.3, Math.max(0.015, Number((f as any).h) || size.h));
    const label = str((f as any).label, 60);
    out.push({ id: str((f as any).id, 40) || signId(), recipient, type, page, x: Math.min(1 - w, frac((f as any).x)), y: Math.min(1 - h, frac((f as any).y)), w, h,
      required: type === "checkbox" ? (f as any).required === true : (f as any).required !== false, ...(label ? { label } : {}) });
    if (out.length >= SIGN_LIMITS.fields) break;
  }
  return out;
}

/** The people who sign (not copies). */
export const signersOf = (e: Pick<Envelope, "recipients">) => e.recipients.filter((r) => r.role !== "cc");

/** Who can sign now: everyone who hasn't, or (one after another) only the lowest order still to sign. */
export function whoseTurn(e: Pick<Envelope, "recipients" | "sequential" | "status">): SignRecipient[] {
  if (e.status !== "sent") return [];
  const left = signersOf(e).filter((r) => r.status !== "signed");
  if (left.some((r) => r.status === "declined")) return [];
  if (!e.sequential) return left;
  const first = Math.min(...left.map((r) => r.order));
  return left.filter((r) => r.order === first);
}

/** What's wrong before it can be sent, as plain sentences ([] when it's ready). */
export function readyToSend(e: Pick<Envelope, "title" | "recipients" | "fields" | "pages"> & { ownerValues?: Record<string, string> }): string[] {
  const out: string[] = [];
  if (!e.pages.length) out.push("Add the document first.");
  const signers = signersOf(e);
  // Filled in only by the sender (a form they sign and send on as a copy) is fine too.
  if (!signers.length && !e.fields.some((f) => f.recipient === OWNER)) out.push("Add at least one person who signs.");
  for (const r of e.recipients) if (r.role !== "inperson" && !isEmail(r.email)) out.push(`${r.name || "Someone"} needs an email address.`);
  for (const r of signers) if (!e.fields.some((f) => f.recipient === r.id && (f.type === "signature" || f.type === "initials"))) out.push(`Put a signature (or initials) for ${r.name} on the document.`);
  const mine = e.fields.filter((f) => f.recipient === OWNER && f.required && !e.ownerValues?.[f.id]);
  if (mine.length) out.push(`Fill in your own ${mine.length === 1 ? (mine[0].label || FIELD_BY_TYPE.get(mine[0].type)!.label).toLowerCase() : `${mine.length} fields`} (the ones marked "Me").`);
  if (!e.title.trim()) out.push("Give it a name.");
  return out;
}

/** What the sender filled in themselves, made safe: only their own fields, signatures only as pictures. Nothing is
 *  required here; readyToSend says what's still empty. */
export function cleanOwnerValues(fields: SignField[], raw: unknown): Record<string, string> {
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: Record<string, string> = {};
  for (const f of fields.filter((x) => x.recipient === OWNER)) {
    const v = given[f.id];
    let ok = "";
    if (f.type === "signature" || f.type === "initials") ok = typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= SIGN_LIMITS.signature ? v : "";
    else if (f.type === "checkbox") ok = v === true || v === "true" || v === "x" ? "x" : "";
    else ok = str(v, SIGN_LIMITS.text);
    if (ok) out[f.id] = ok;
  }
  return out;
}

/** A signer's answers made safe and checked: their fields only, each filled the right way, every required one there. */
export function checkValues(fields: SignField[], recipientId: string, raw: unknown, ctx: { name: string; email: string; today: string }): { values: Record<string, string>; missing: string[] } {
  const values: Record<string, string> = {};
  const missing: string[] = [];
  const given = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  for (const f of fields.filter((x) => x.recipient === recipientId)) {
    let v = given[f.id];
    // Filled in by Arise, never typed: the date it's signed, and their email.
    if (f.type === "date") v = ctx.today;
    if (f.type === "email") v = ctx.email || (typeof v === "string" ? v : "");
    let ok = "";
    if (f.type === "signature" || f.type === "initials") ok = typeof v === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= SIGN_LIMITS.signature ? v : "";
    else if (f.type === "checkbox") ok = v === true || v === "true" || v === "x" ? "x" : "";
    else ok = str(v, SIGN_LIMITS.text);
    if (ok) values[f.id] = ok;
    else if (f.required) missing.push(f.label || FIELD_BY_TYPE.get(f.type)!.label);
  }
  return { values, missing };
}

/** Where an envelope stands, for its card: "Waiting for Sam", "Completed", "Declined by Pat". */
export function statusLine(e: Pick<Envelope, "status" | "recipients" | "sequential" | "expiresAt">): string {
  if (e.status === "completed") return "Completed";
  if (e.status === "draft") return "Draft";
  if (e.status === "template") return "Template";
  if (e.status === "voided") return "Voided";
  if (e.status === "expired") return "Expired";
  const declined = e.recipients.find((r) => r.status === "declined");
  if (e.status === "declined" || declined) return `Declined by ${declined?.name ?? "a signer"}`;
  const turn = whoseTurn(e);
  const signers = signersOf(e);
  const done = signers.filter((r) => r.status === "signed").length;
  return turn.length ? `Waiting for ${turn.map((r) => r.name).join(", ")} · ${done} of ${signers.length} signed` : "Sent";
}

/** The list an owner sees: which tab each envelope is on. */
export type SignFolder = "action" | "waiting" | "completed" | "drafts" | "templates" | "closed";
export function folderOf(e: Pick<Envelope, "status">): SignFolder {
  switch (e.status) {
    case "draft": return "drafts";
    case "template": return "templates";
    case "completed": return "completed";
    case "sent": return "waiting";
    default: return "closed";
  }
}

/**
 * Signature lines found in a document's words (Dec 3, 2026, "Find the signature lines"): a word like "Signature",
 * "Date", "Name" or "Initials" followed by a line (____) or a colon gets a field right after it (or on the line above
 * the label when the label sits under its line). `items` are the PDF's words with their place, as fractions of the page.
 */
export type PageWord = { page: number; text: string; x: number; y: number; w: number; h: number };
export function suggestFields(items: PageWord[], recipient: string): Omit<SignField, "id">[] {
  const out: Omit<SignField, "id">[] = [];
  const rules: [RegExp, FieldType][] = [
    [/\b(initials?|initial here)\b/i, "initials"],
    [/\bsignature\b|\bsign here\b|\bsigned\b/i, "signature"],
    [/\bdate\b/i, "date"],
    [/\b(printed?|full|your)?\s*name\b/i, "name"],
    [/\be-?mail\b/i, "email"],
    [/\b(title|position|role)\b/i, "title"],
    [/\b(company|organization|school)\b/i, "company"],
  ];
  for (const it of items) {
    const text = it.text.trim();
    if (!text || text.length > 60) continue;
    const rule = rules.find(([re]) => re.test(text));
    if (!rule) continue;
    // A label belongs to a form line: it ends in ":" or "_", or a line of underscores is right next to it.
    const line = /[_:]\s*$|_{3,}/.test(text) || items.some((o) => o.page === it.page && /_{4,}/.test(o.text) && Math.abs(o.y - it.y) < 0.012 && o.x > it.x && o.x - (it.x + it.w) < 0.05);
    const under = items.some((o) => o.page === it.page && /_{6,}/.test(o.text) && it.y - (o.y + o.h) < 0.02 && it.y > o.y && Math.abs(o.x - it.x) < 0.06);
    if (!line && !under) continue;
    const size = FIELD_BY_TYPE.get(rule[1])!;
    const x = under ? it.x : Math.min(1 - size.w, it.x + it.w + 0.01);
    const y = under ? Math.max(0, it.y - size.h - 0.004) : Math.max(0, it.y + it.h - size.h);
    if (out.some((f) => f.page === it.page && Math.abs(f.x - x) < 0.03 && Math.abs(f.y - y) < 0.02)) continue;
    out.push({ recipient, type: rule[1], page: it.page, x, y, w: size.w, h: size.h, required: true });
    if (out.length >= 60) break;
  }
  return out;
}

/** "Mar 3, 2026" in the signer's own words of the date, used for "Date signed". */
export const signDate = (d = new Date()) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
