// Arise Mail (Dec 4, 2026): an email plugin in every hub (LifeHub, FamilyHub, WorkHub; #/pro?app=mail).
//
// Everyone picks their own Arise address (name@<the site's mail domain>). Mail to it arrives through the email
// service's receiving webhook (server/hubInbox.ts hands Arise addresses to server/ariseMail.ts), and mail goes out
// from it through the same service. Existing accounts (Gmail, Outlook, iCloud, Yahoo, school or work mail) come in
// by forwarding to the Arise address: each forwarded email is marked with the account it was first sent to, so the
// inbox can show every account together or one at a time.
//
// This file is the logic both sides share: addresses, threads, search, rules, categories and the clean-up groups.

export const MAIL_LIMITS = {
  /** Emails kept per person (the oldest in Trash and Spam go first, then the oldest of the rest). */
  keep: 20000,
  /** Words of one email kept, as HTML. */
  html: 400_000,
  text: 200_000,
  /** Files sent with one email, together. */
  sendBytes: 15 * 1024 * 1024,
  recipients: 50,
  /** Trash and Spam empty themselves after this many days. */
  trashDays: 30,
  rules: 100,
  blocked: 2000,
  labels: 60,
  templates: 50,
  accounts: 20,
};

export type MailFolder = "inbox" | "sent" | "drafts" | "scheduled" | "archive" | "spam" | "trash";
export const MAIL_FOLDERS: readonly MailFolder[] = ["inbox", "sent", "drafts", "scheduled", "archive", "spam", "trash"];
export const FOLDER_NAME: Record<MailFolder, string> = { inbox: "Inbox", sent: "Sent", drafts: "Drafts", scheduled: "Scheduled", archive: "Archive", spam: "Spam", trash: "Trash" };
export type MailCategory = "primary" | "updates" | "promotions";
export const CATEGORY_NAME: Record<MailCategory, string> = { primary: "Primary", updates: "Updates", promotions: "Promotions" };

export type MailPerson = { name: string; email: string };
export type MailFile = { id: string; name: string; type: string; size: number; inline?: boolean; /** Shown inside the email ("cid:" pictures). */ cid?: string };

/** One email as the list shows it. */
export type MailSummary = {
  id: string;
  thread: string;
  folder: MailFolder;
  from: MailPerson;
  to: string[];
  cc: string[];
  subject: string;
  snippet: string;
  /** ISO time it arrived, was sent, or was last saved (a draft). */
  at: string;
  read: boolean;
  starred: boolean;
  pinned?: boolean;
  labels: string[];
  /** The address it was first sent to, when it was forwarded in from another account. */
  account?: string;
  files: number;
  category: MailCategory;
  /** Hidden from the inbox until then (ISO). */
  snoozeUntil?: string;
  /** A scheduled email goes out then (ISO). */
  sendAt?: string;
  /** How to unsubscribe: a https link or a mailto address. */
  unsub?: string;
  /** The unsubscribe link takes a one-click POST (RFC 8058). */
  unsubOneClick?: boolean;
  size: number;
  /** Gmail's forwarding confirmation code, when this is that email. */
  confirmCode?: string;
  /** When it went to Trash or Spam (they empty themselves after MAIL_LIMITS.trashDays). */
  movedAt?: string;
  /** The folder it was in before Trash or Spam, to go back to. */
  was?: MailFolder;
  /** Sent (or to be sent) from this logged-in account (its id), not the Arise address. */
  via?: string;
};

/** One email in full. */
export type MailMessage = MailSummary & {
  html: string;
  text: string;
  bcc: string[];
  replyTo: string[];
  messageId: string;
  inReplyTo: string;
  references: string[];
  fileList: MailFile[];
  /** The email service's id for a received email (its files are fetched from there). */
  receivedId?: string;
  /** A link in Gmail's forwarding confirmation email. */
  confirmLink?: string;
};

export type MailRule = {
  id: string;
  field: "from" | "to" | "subject" | "any";
  contains: string;
  action: "label" | "archive" | "trash" | "read" | "star" | "spam" | "category";
  label?: string;
  category?: MailCategory;
};
export type MailLabel = { id: string; name: string; color: string };
export type MailTemplate = { id: string; name: string; subject: string; html: string };
export type MailVacation = { on: boolean; subject: string; message: string; until?: string };

export type MailSettings = {
  /** The name people see on mail you send. */
  name: string;
  /** HTML added under new mail and replies. */
  signature: string;
  /** Other addresses of yours that forward here. */
  accounts: string[];
  labels: MailLabel[];
  rules: MailRule[];
  blocked: string[];
  templates: MailTemplate[];
  vacation: MailVacation;
  /** Seconds to take back a sent email. 0 sends at once. */
  undoSeconds: number;
  /** Split the inbox into Primary, Updates and Promotions. */
  tabs: boolean;
  /** Show a summary line at the top of long emails. */
  conversation: boolean;
  /** Pictures in emails show unless you turn this on (the owner, Dec 22, 2026: hidden pictures were "annoying").
   *  On, pictures from the web wait until you ask (they can tell a sender you opened the email), except from the
   *  senders in imageSenders. The older loadImages setting is gone: everyone starts with pictures showing. */
  hidePictures: boolean;
  imageSenders: string[];
  /** Which new mail rings this phone (Dec 13, 2026). Kept here, with the rest of Mail's settings, so Mail's Settings
   *  and the hub's Notifications page change the same thing. */
  notify: MailNotify;
};

// ─── Notifications ─────────────────────────────────────────────────────────

export type MailNotify = {
  /** Any notifications for new mail at all. */
  on: boolean;
  /** Which inbox tabs ring. Spam and Trash never do. */
  primary: boolean; updates: boolean; promotions: boolean;
  /** Only the people (or @domains) in `vips` ring. */
  vipOnly: boolean;
  vips: string[];
  /** These people (or @domains) never ring. */
  muted: string[];
  /** Show who it's from and the subject; off says only "New email". */
  preview: boolean;
};
export const DEFAULT_MAIL_NOTIFY: MailNotify = { on: true, primary: true, updates: true, promotions: true, vipOnly: false, vips: [], muted: [], preview: true };

/** An address or "@domain", lower-cased, or "" when it's neither. */
export function cleanSenderKey(v: unknown): string {
  const x = String(v ?? "").trim().toLowerCase().replace(/^.*<([^>]+)>.*$/, "$1");
  return isEmail(x) || /^@[a-z0-9.-]+\.[a-z]{2,}$/.test(x) ? x : /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x) ? `@${x}` : "";
}
const senders = (v: unknown, max: number) => Array.from(new Set((Array.isArray(v) ? v : []).map(cleanSenderKey).filter(Boolean))).slice(0, max) as string[];
export function cleanMailNotify(raw: unknown): MailNotify {
  const d: any = raw && typeof raw === "object" ? raw : {};
  const yes = (k: keyof MailNotify) => (typeof d[k] === "boolean" ? d[k] : DEFAULT_MAIL_NOTIFY[k]) as boolean;
  return { on: yes("on"), primary: yes("primary"), updates: yes("updates"), promotions: yes("promotions"), vipOnly: yes("vipOnly"), vips: senders(d.vips, 200), muted: senders(d.muted, 500), preview: yes("preview") };
}
/** Whether this sender is the address or under the "@domain". */
export function senderMatches(list: string[], email: string): boolean {
  const e = email.trim().toLowerCase();
  return list.some((k) => (k.startsWith("@") ? e.endsWith(k) : e === k));
}
/** Whether new mail in the inbox should ring, by the person's choices. */
export function mailShouldNotify(n: MailNotify, mail: { from: string; category?: MailCategory }): boolean {
  if (!n.on) return false;
  const tab = mail.category ?? "primary";
  if (!n[tab]) return false;
  if (senderMatches(n.muted, mail.from)) return false;
  if (n.vipOnly && !senderMatches(n.vips, mail.from)) return false;
  return true;
}

export const LABEL_COLORS = ["#2f6fde", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#64748b"];

// ─── Addresses ─────────────────────────────────────────────────────────────

const EMAIL = /^[^\s@<>()",;:\\[\]]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
export const isEmail = (v: unknown): v is string => typeof v === "string" && v.length <= 254 && EMAIL.test(v.trim());

/** Names nobody can take: they would look like the site itself, or they are kept for its own mail. */
export const RESERVED_LOCALS = new Set([
  "admin", "administrator", "root", "postmaster", "hostmaster", "webmaster", "abuse", "security", "support", "help", "info", "noreply", "no-reply",
  "mailer-daemon", "billing", "privacy", "legal", "arise", "arisetodo", "arisereader", "team", "staff", "official", "contact", "hello", "mail", "email",
  "hub", "workhub", "lifehub", "familyhub", "store", "apple", "review", "appreview", "test", "null", "undefined", "everyone", "all", "dmarc", "bounce",
]);

/** A wanted address name, made plain: "Jane.Doe" → "jane.doe". "" when it can't be one. */
export function cleanLocal(value: unknown): string {
  return String(value ?? "").trim().toLowerCase().replace(/@.*$/, "").replace(/\s+/g, ".").replace(/[^a-z0-9._-]/g, "").slice(0, 40);
}

/** Why an address name can't be used, or "" when it can. */
export function localProblem(local: string): string {
  if (local.length < 3) return "Use at least 3 letters or numbers.";
  if (local.length > 30) return "Use 30 letters or fewer.";
  if (!/^[a-z0-9]/.test(local) || !/[a-z0-9]$/.test(local)) return "Start and end with a letter or number.";
  if (/[._-]{2}/.test(local)) return "Don't put two dots or dashes together.";
  if (local.startsWith("hub-")) return "Addresses can't start with hub-.";
  if (RESERVED_LOCALS.has(local) || RESERVED_LOCALS.has(local.replace(/[._-]/g, ""))) return "That name is kept for the site. Try another.";
  return "";
}

/** "Jane Doe <Jane@School.org>" → { name: "Jane Doe", email: "jane@school.org" }. */
export function parsePerson(value: unknown): MailPerson {
  const raw = String(value ?? "").trim();
  const angle = /^(.*?)<([^<>]+)>\s*$/.exec(raw);
  const email = (angle ? angle[2] : raw).trim().replace(/^mailto:/i, "").toLowerCase();
  const name = (angle ? angle[1] : "").trim().replace(/^"(.*)"$/, "$1").replace(/\\"/g, '"').trim();
  return { name: name.slice(0, 120), email: isEmail(email) ? email : "" };
}

/** A list typed or pasted ("a@x.com, Bo <b@y.org>; c@z.net") → the plain addresses, once each. */
export function splitAddresses(value: unknown): string[] {
  const parts = Array.isArray(value) ? value.map(String) : String(value ?? "").split(/[,;\n]+/);
  const out: string[] = [];
  for (const part of parts) {
    const { email } = parsePerson(part);
    if (email && !out.includes(email)) out.push(email);
  }
  return out;
}

export const personLabel = (p: MailPerson) => p.name || p.email;

// ─── Threads and subjects ──────────────────────────────────────────────────

/** "RE: Fwd: Field trip" → "Field trip". */
export function baseSubject(subject: string): string {
  let s = String(subject || "").trim();
  for (let i = 0; i < 10; i++) {
    const next = s.replace(/^\s*(?:re|fw|fwd|aw|wg|sv|vs|antw|r)\s*(?:\[\d+\])?\s*:\s*/i, "");
    if (next === s) break;
    s = next;
  }
  return s.replace(/\s+/g, " ").trim();
}
export const replySubject = (s: string) => (/^\s*re\s*:/i.test(s) ? s : `Re: ${baseSubject(s) || "(no subject)"}`);
export const forwardSubject = (s: string) => `Fwd: ${baseSubject(s) || "(no subject)"}`;

/** Emails in one conversation share a thread id: the first message id of the chain, or the subject and the people. */
export function threadOf(m: { messageId?: string; inReplyTo?: string; references?: string[]; subject: string }, known: Map<string, string>): string {
  const refs = [...(m.references ?? []), m.inReplyTo ?? ""].filter(Boolean);
  for (const ref of refs) {
    const t = known.get(ref);
    if (t) return t;
  }
  // A reply to something not kept here (or sent from here, where the email service picks the message id) joins by subject.
  if (refs.length || /^\s*(re|fwd?|fw)\s*:/i.test(m.subject)) return subjectThread(m.subject);
  return m.messageId ? `t:${hash(m.messageId)}` : subjectThread(m.subject);
}
export const subjectThread = (subject: string) => `s:${hash(baseSubject(subject).toLowerCase())}`;

/** A short, steady text hash (FNV-1a), for ids. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** People to answer with Reply all: the sender and everyone on the email, without me. */
export function replyAllTo(m: Pick<MailMessage, "from" | "to" | "cc" | "replyTo">, mine: string[]): { to: string[]; cc: string[] } {
  const me = new Set(mine.map((x) => x.toLowerCase()));
  const first = m.replyTo.length ? m.replyTo : [m.from.email];
  const to = splitAddresses(first).filter((x) => !me.has(x));
  const cc = splitAddresses([...m.to, ...m.cc]).filter((x) => !me.has(x) && !to.includes(x));
  return { to: to.length ? to : splitAddresses(m.to).filter((x) => !me.has(x)), cc };
}

// ─── Reading an email ──────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** An email's HTML as plain words. */
export function htmlToText(html: string): string {
  return String(html || "")
    .replace(/<(script|style|head|title)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|tr|h\d|blockquote)>/gi, "\n").replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (all, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? all))
    .replace(/[ \t\f\v ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
/** A list preview people can read (Dec 19, 2026: previews showed "&nbsp;&zwnj;", "=====" and long tracking links).
 *  Decodes the common HTML entities, drops invisible characters, links and lines of =, -, _ or *. Also used on
 *  previews saved before this, when the list shows them. */
export function cleanSnippet(text: string): string {
  const named: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", zwnj: "", zwj: "", shy: "" };
  return String(text || "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      const k = e.toLowerCase();
      if (k in named) return named[k];
      if (k[0] === "#") { const n = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return Number.isFinite(n) && n > 31 ? String.fromCodePoint(n) : " "; }
      return m;
    })
    .replace(/[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/g, "")
    .replace(/[\[(<]?\s*https?:\/\/\S+?\s*[\])>]|https?:\/\/\S+/gi, " ")
    .replace(/([=_*~#-])\1{2,}/g, " ")
    .replace(/\s+/g, " ").trim();
}
export const snippetOf = (text: string) => cleanSnippet(text).slice(0, 160);

export const escapeHtml = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Plain words as simple HTML. */
export const textToHtml = (s: string) => escapeHtml(s).replace(/\r?\n/g, "<br>");

/** A header's value, whatever its case. */
export function headerOf(headers: Record<string, unknown> | null | undefined, name: string): string {
  if (!headers) return "";
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  const v = key ? headers[key] : "";
  return Array.isArray(v) ? String(v[0] ?? "") : String(v ?? "");
}

/** The List-Unsubscribe header: a https link (best) or a mailto address. */
export function unsubscribeOf(headers: Record<string, unknown> | null | undefined): { unsub?: string; unsubOneClick?: boolean } {
  const raw = headerOf(headers, "list-unsubscribe");
  if (!raw) return {};
  const items = Array.from(raw.matchAll(/<([^>]+)>/g), (m) => m[1].trim());
  const web = items.find((x) => /^https:\/\//i.test(x));
  const mail = items.find((x) => /^mailto:/i.test(x));
  const oneClick = /one-click/i.test(headerOf(headers, "list-unsubscribe-post"));
  if (web) return { unsub: web.slice(0, 2000), ...(oneClick ? { unsubOneClick: true } : {}) };
  if (mail) return { unsub: mail.slice(0, 500) };
  return {};
}

/** Primary, Updates or Promotions, from how the email was sent. */
export function categorize(m: { from: MailPerson; subject: string; text: string; headers?: Record<string, unknown> | null; unsub?: string }): MailCategory {
  const from = m.from.email;
  const words = `${m.subject} ${m.text.slice(0, 3000)}`.toLowerCase();
  const bulk = !!m.unsub || /bulk|list/i.test(headerOf(m.headers, "precedence")) || !!headerOf(m.headers, "list-id");
  const promo = /\b(\d{1,2}% off|sale|deal|coupon|promo code|discount|limited time|shop now|free shipping|order now|black friday|cyber monday|exclusive offer|save \$?\d+)\b/.test(words);
  if (bulk && promo) return "promotions";
  if (/^(no-?reply|do-?not-?reply|notifications?|alerts?|updates?|info|news(letter)?|marketing|mailer|hello|team)[@.+-]/i.test(from) || bulk) return promo ? "promotions" : "updates";
  if (/\b(receipt|your order|has shipped|delivery|statement|invoice|verification code|password reset|security alert|sign-?in)\b/.test(words) && /no-?reply|notify|account|service/i.test(from)) return "updates";
  return "primary";
}

/** Gmail's "forwarding confirmation" email: the code and link that turn forwarding on. */
export function gmailConfirmation(from: string, subject: string, text: string): { code: string; link: string } | null {
  if (!/forwarding-noreply@google\.com$/i.test(from) && !/forwarding confirmation/i.test(subject)) return null;
  const code = /confirmation code:\s*(\d{6,12})/i.exec(text)?.[1] || /\(#(\d{6,12})\)/.exec(subject)?.[1] || "";
  const link = /(https:\/\/mail(?:-settings)?\.google\.com\/mail\/[^\s<>"]+)/i.exec(text)?.[1] || "";
  return code || link ? { code, link } : null;
}

// ─── Rules ─────────────────────────────────────────────────────────────────

/** A summary after the person's rules and blocked list. "blocked" when it should not be kept. */
export function applyRules(s: MailSummary, settings: Pick<MailSettings, "rules" | "blocked">): MailSummary | "blocked" {
  const from = s.from.email;
  const domain = from.split("@")[1] || "";
  if (settings.blocked.some((b) => b === from || (b.startsWith("@") ? domain === b.slice(1) || domain.endsWith(`.${b.slice(1)}`) : false))) return "blocked";
  let out = { ...s, labels: [...s.labels] };
  for (const r of settings.rules) {
    const needle = r.contains.toLowerCase();
    if (!needle) continue;
    const hay = r.field === "from" ? `${s.from.name} ${from}` : r.field === "to" ? [...s.to, ...s.cc, s.account ?? ""].join(" ") : r.field === "subject" ? s.subject : `${s.from.name} ${from} ${s.to.join(" ")} ${s.subject} ${s.snippet}`;
    if (!hay.toLowerCase().includes(needle)) continue;
    if (r.action === "label" && r.label && !out.labels.includes(r.label)) out.labels.push(r.label);
    if (r.action === "archive" && out.folder === "inbox") out.folder = "archive";
    if (r.action === "trash") out.folder = "trash";
    if (r.action === "spam") out.folder = "spam";
    if (r.action === "read") out.read = true;
    if (r.action === "star") out.starred = true;
    if (r.action === "category" && r.category) out.category = r.category;
  }
  return out;
}

// ─── Settings ──────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: MailSettings = {
  name: "", signature: "", accounts: [], labels: [], rules: [], blocked: [], templates: [],
  vacation: { on: false, subject: "Away", message: "" }, undoSeconds: 10, tabs: true, conversation: true, hidePictures: false, imageSenders: [],
  notify: DEFAULT_MAIL_NOTIFY,
};

const str = (v: unknown, max: number) => String(v ?? "").slice(0, max);
const id = (v: unknown) => (/^[a-z0-9_-]{1,40}$/i.test(String(v ?? "")) ? String(v) : "");

export function cleanSettings(raw: unknown): MailSettings {
  const d: any = raw && typeof raw === "object" ? raw : {};
  const labels: MailLabel[] = [];
  for (const l of Array.isArray(d.labels) ? d.labels : []) {
    const lid = id(l?.id), name = str(l?.name, 40).trim();
    if (lid && name && !labels.some((x) => x.id === lid)) labels.push({ id: lid, name, color: /^#[0-9a-f]{6}$/i.test(l?.color) ? l.color : LABEL_COLORS[labels.length % LABEL_COLORS.length] });
  }
  const labelIds = new Set(labels.map((l) => l.id));
  const rules: MailRule[] = [];
  for (const r of Array.isArray(d.rules) ? d.rules : []) {
    const rid = id(r?.id), contains = str(r?.contains, 200).trim();
    const field = (["from", "to", "subject", "any"] as const).find((f) => f === r?.field);
    const action = (["label", "archive", "trash", "read", "star", "spam", "category"] as const).find((a) => a === r?.action);
    if (!rid || !contains || !field || !action) continue;
    if (action === "label" && !labelIds.has(r.label)) continue;
    const category = (["primary", "updates", "promotions"] as const).find((c) => c === r?.category);
    if (action === "category" && !category) continue;
    rules.push({ id: rid, field, contains, action, ...(action === "label" ? { label: r.label } : {}), ...(action === "category" ? { category } : {}) });
  }
  const blocked = Array.from(new Set((Array.isArray(d.blocked) ? d.blocked : []).map((b: unknown) => String(b ?? "").trim().toLowerCase())
    .filter((b: string) => isEmail(b) || /^@[a-z0-9.-]+\.[a-z]{2,}$/.test(b)))) as string[];
  const templates: MailTemplate[] = [];
  for (const t of Array.isArray(d.templates) ? d.templates : []) {
    const tid = id(t?.id), name = str(t?.name, 60).trim();
    if (tid && name) templates.push({ id: tid, name, subject: str(t?.subject, 300), html: str(t?.html, 20000) });
  }
  const v = d.vacation || {};
  return {
    name: str(d.name, 80).replace(/[<>"\r\n]/g, "").trim(),
    signature: str(d.signature, 5000),
    accounts: splitAddresses(Array.isArray(d.accounts) ? d.accounts : []).slice(0, MAIL_LIMITS.accounts),
    labels: labels.slice(0, MAIL_LIMITS.labels),
    rules: rules.slice(0, MAIL_LIMITS.rules),
    blocked: blocked.slice(0, MAIL_LIMITS.blocked),
    templates: templates.slice(0, MAIL_LIMITS.templates),
    vacation: { on: v.on === true, subject: str(v.subject, 200) || "Away", message: str(v.message, 5000), ...(v.until && !isNaN(Date.parse(v.until)) ? { until: new Date(v.until).toISOString() } : {}) },
    undoSeconds: [0, 5, 10, 20, 30].includes(Number(d.undoSeconds)) ? Number(d.undoSeconds) : 10,
    tabs: d.tabs !== false,
    conversation: d.conversation !== false,
    hidePictures: d.hidePictures === true,
    imageSenders: splitAddresses(Array.isArray(d.imageSenders) ? d.imageSenders : []).slice(0, 2000),
    notify: cleanMailNotify(d.notify),
  };
}

// ─── Search ────────────────────────────────────────────────────────────────

export type MailQuery = { words: string[]; from: string[]; to: string[]; subject: string[]; label: string[]; is: string[]; has: string[]; in: string[]; before?: number; after?: number; larger?: number; not: string[] };

/** Gmail-style search: words, "quoted phrases", from: to: subject: label: is:unread|read|starred|pinned has:attachment in:folder before:2026-01-01 after: older_than:30d newer_than: larger:5M, -word. */
export function parseQuery(q: string, now = Date.now()): MailQuery {
  const out: MailQuery = { words: [], from: [], to: [], subject: [], label: [], is: [], has: [], in: [], not: [] };
  const tokens = String(q || "").match(/-?\w+:"[^"]*"|-?\w+:\S+|-?"[^"]*"|\S+/g) || [];
  const age = (v: string) => { const m = /^(\d+)([dwmy])$/i.exec(v); if (!m) return NaN; const days = { d: 1, w: 7, m: 30, y: 365 }[m[2].toLowerCase() as "d"] * Number(m[1]); return now - days * 864e5; };
  for (const raw of tokens) {
    const neg = raw.startsWith("-") && raw.length > 1;
    const t = neg ? raw.slice(1) : raw;
    const m = /^(\w+):(.+)$/.exec(t);
    const value = (m ? m[2] : t).replace(/^"|"$/g, "").toLowerCase();
    if (!value) continue;
    if (neg) { out.not.push(value); continue; }
    const key = m?.[1].toLowerCase();
    if (key === "from" || key === "to" || key === "subject" || key === "label" || key === "is" || key === "has" || key === "in") out[key].push(value);
    else if (key === "before" || key === "after") { const d = Date.parse(value); if (!isNaN(d)) out[key] = d; }
    else if (key === "older_than") { const d = age(value); if (!isNaN(d)) out.before = d; }
    else if (key === "newer_than") { const d = age(value); if (!isNaN(d)) out.after = d; }
    else if (key === "larger") { const n = /^(\d+(?:\.\d+)?)([km]?)b?$/i.exec(value); if (n) out.larger = Number(n[1]) * (n[2] === "m" ? 1048576 : n[2] === "k" ? 1024 : 1); }
    else out.words.push(value);
  }
  return out;
}

export function matches(s: MailSummary, q: MailQuery, labels: MailLabel[] = []): boolean {
  const all = `${s.from.name} ${s.from.email} ${s.to.join(" ")} ${s.cc.join(" ")} ${s.subject} ${s.snippet} ${s.account ?? ""}`.toLowerCase();
  if (!q.words.every((w) => all.includes(w))) return false;
  if (q.not.some((w) => all.includes(w))) return false;
  if (!q.from.every((w) => `${s.from.name} ${s.from.email}`.toLowerCase().includes(w))) return false;
  if (!q.to.every((w) => `${s.to.join(" ")} ${s.cc.join(" ")} ${s.account ?? ""}`.toLowerCase().includes(w))) return false;
  if (!q.subject.every((w) => s.subject.toLowerCase().includes(w))) return false;
  for (const l of q.label) { const found = labels.find((x) => x.name.toLowerCase() === l || x.id === l); if (!found || !s.labels.includes(found.id)) return false; }
  for (const i of q.is) {
    if (i === "unread" && s.read) return false;
    if (i === "read" && !s.read) return false;
    if (i === "starred" && !s.starred) return false;
    if (i === "pinned" && !s.pinned) return false;
    if (i === "snoozed" && !s.snoozeUntil) return false;
  }
  if (q.has.some((h) => (h === "attachment" || h === "file") && !s.files)) return false;
  if (q.in.some((f) => f !== "anywhere" && f !== s.folder)) return false;
  const at = Date.parse(s.at);
  if (q.before !== undefined && !(at < q.before)) return false;
  if (q.after !== undefined && !(at >= q.after)) return false;
  if (q.larger !== undefined && !(s.size >= q.larger)) return false;
  return true;
}

// ─── Lists, conversations and clean-up ─────────────────────────────────────

export type MailView = { folder: MailFolder | "starred" | "snoozed" | "all" | "unread"; label?: string; account?: string; category?: MailCategory };

/** Is it snoozed right now? */
export const isSnoozed = (s: MailSummary, now = Date.now()) => !!s.snoozeUntil && Date.parse(s.snoozeUntil) > now;

/** The emails a view shows, newest first (pinned first in the inbox). */
export function inView(all: MailSummary[], view: MailView, now = Date.now()): MailSummary[] {
  const live = (s: MailSummary) => s.folder !== "trash" && s.folder !== "spam";
  const out = all.filter((s) => {
    if (view.account && s.account !== view.account && !(view.account === "arise" && !s.account)) return false;
    if (view.label) return s.labels.includes(view.label) && live(s);
    switch (view.folder) {
      case "starred": return s.starred && live(s);
      case "snoozed": return isSnoozed(s, now) && live(s);
      case "unread": return !s.read && live(s) && s.folder !== "sent" && s.folder !== "drafts" && s.folder !== "scheduled";
      case "all": return live(s) && s.folder !== "drafts" && s.folder !== "scheduled";
      case "inbox": return s.folder === "inbox" && !isSnoozed(s, now) && (!view.category || s.category === view.category);
      default: return s.folder === view.folder;
    }
  });
  return out.sort((a, b) => (view.folder === "inbox" ? Number(!!b.pinned) - Number(!!a.pinned) : 0) || Date.parse(b.at) - Date.parse(a.at));
}

/** Conversations: the newest email of each thread, with how many are in it and whether any is unread. */
export type MailThreadRow = { top: MailSummary; ids: string[]; count: number; unread: boolean; people: string[] };
export function threads(list: MailSummary[]): MailThreadRow[] {
  const by = new Map<string, MailThreadRow>();
  for (const s of list) {
    const row = by.get(s.thread);
    const who = personLabel(s.from).split(" ")[0] || s.from.email;
    if (!row) by.set(s.thread, { top: s, ids: [s.id], count: 1, unread: !s.read, people: [who] });
    else { row.ids.push(s.id); row.count++; row.unread ||= !s.read; if (!row.people.includes(who)) row.people.push(who); }
  }
  return Array.from(by.values());
}

/** Clean up: everyone who sent mail, most first, with how much and what's unread. */
export type SenderGroup = { email: string; name: string; count: number; unread: number; size: number; newest: string; unsub?: string; unsubOneClick?: boolean; ids: string[]; category: MailCategory };
export function senderGroups(all: MailSummary[]): SenderGroup[] {
  const by = new Map<string, SenderGroup>();
  for (const s of all) {
    if (s.folder === "trash" || s.folder === "sent" || s.folder === "drafts" || s.folder === "scheduled" || !s.from.email) continue;
    let g = by.get(s.from.email);
    if (!g) { g = { email: s.from.email, name: s.from.name, count: 0, unread: 0, size: 0, newest: s.at, ids: [], category: s.category }; by.set(s.from.email, g); }
    g.count++; g.size += s.size; g.ids.push(s.id);
    if (!s.read) g.unread++;
    if (Date.parse(s.at) > Date.parse(g.newest)) g.newest = s.at;
    if (s.unsub && !g.unsub) { g.unsub = s.unsub; if (s.unsubOneClick) g.unsubOneClick = true; }
    if (!g.name && s.from.name) g.name = s.from.name;
  }
  return Array.from(by.values()).sort((a, b) => b.count - a.count || b.size - a.size);
}

/** Which emails to keep when there are too many: Trash and Spam go first, then the oldest. */
export function trimToLimit(list: MailSummary[], limit = MAIL_LIMITS.keep): { keep: MailSummary[]; drop: string[] } {
  if (list.length <= limit) return { keep: list, drop: [] };
  const order = [...list].sort((a, b) => Number(b.folder === "trash" || b.folder === "spam") - Number(a.folder === "trash" || a.folder === "spam") || Date.parse(a.at) - Date.parse(b.at));
  const drop = new Set(order.slice(0, list.length - limit).map((s) => s.id));
  return { keep: list.filter((s) => !drop.has(s.id)), drop: Array.from(drop) };
}

export const sizeLabel = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);

/** Setting up forwarding from another account, step by step. */
export const FORWARD_GUIDES: { id: string; name: string; match: RegExp; steps: string[] }[] = [
  { id: "gmail", name: "Gmail", match: /@(gmail|googlemail)\.com$/i, steps: [
    "On a computer, open Gmail and click the gear, then See all settings.",
    "Open the Forwarding and POP/IMAP tab and click Add a forwarding address.",
    "Type your Arise address and click Next, then Proceed.",
    "Google sends a confirmation code. It arrives here in Arise Email: the code shows at the top of your inbox.",
    "Back in Gmail, type the code, click Verify, pick Forward a copy of incoming mail to your Arise address, and Save Changes.",
  ] },
  { id: "outlook", name: "Outlook, Hotmail or Microsoft 365", match: /@(outlook|hotmail|live|msn)\.[a-z.]+$/i, steps: [
    "Open Outlook on the web and click the gear (Settings).",
    "Go to Mail, then Forwarding.",
    "Turn on Enable forwarding and type your Arise address.",
    "Tick Keep a copy of forwarded messages if you want them in Outlook too, then Save.",
  ] },
  { id: "icloud", name: "iCloud Mail", match: /@(icloud|me|mac)\.com$/i, steps: [
    "Go to icloud.com/mail on a computer and click the gear, then Settings.",
    "Click Mail Forwarding (under General).",
    "Tick Forward my email to, type your Arise address and click Save.",
  ] },
  { id: "yahoo", name: "Yahoo Mail", match: /@(yahoo|ymail|rocketmail)\.[a-z.]+$/i, steps: [
    "Open Yahoo Mail, click Settings, then More Settings.",
    "Click Mailboxes and pick your Yahoo address.",
    "Under Forwarding, type your Arise address and click Verify. The email to confirm arrives here.",
    "Open it here, click the link in it, then click Save in Yahoo.",
  ] },
  { id: "other", name: "School, work or other email", match: /./, steps: [
    "Open your email's settings and look for Forwarding (sometimes under Rules or Automatic replies).",
    "Add your Arise address as where to forward mail, and keep a copy if you'd like.",
    "If it asks you to confirm, the email to confirm arrives here in Arise Email.",
    "Some schools and workplaces turn forwarding off. If you can't find it, ask your IT team.",
  ] },
];
export const guideFor = (email: string) => FORWARD_GUIDES.find((g) => g.match.test(email)) ?? FORWARD_GUIDES[FORWARD_GUIDES.length - 1];


// ─── Logging in to other accounts (server/mailAccounts.ts) ─────────────────
// Gmail, iCloud, Yahoo, AOL, Zoho, Fastmail and most school or work email log in with the address and an
// "app password" (a password the email service makes just for one app). Outlook, Hotmail and Microsoft 365 log in
// with Microsoft's own sign-in screen. Mail comes in every few minutes; replies go out from that account.

export type MailServer = { host: string; port: number };
export type MailPreset = { id: string; name: string; match: RegExp; imap: MailServer; smtp: MailServer; appPasswordUrl?: string; steps: string[] };
export const MAIL_PRESETS: MailPreset[] = [
  { id: "gmail", name: "Gmail", match: /@(gmail|googlemail)\.com$/i, imap: { host: "imap.gmail.com", port: 993 }, smtp: { host: "smtp.gmail.com", port: 465 }, appPasswordUrl: "https://myaccount.google.com/apppasswords",
    steps: ["Turn on 2-Step Verification for your Google account, if it isn't on already.", "Open Google's App passwords page (the button below), type Arise Email as the name and click Create.", "Copy the 16-letter password Google shows and paste it here."] },
  { id: "icloud", name: "iCloud Mail", match: /@(icloud|me|mac)\.com$/i, imap: { host: "imap.mail.me.com", port: 993 }, smtp: { host: "smtp.mail.me.com", port: 587 }, appPasswordUrl: "https://account.apple.com/account/manage",
    steps: ["Open your Apple Account page (the button below) and sign in.", "Go to Sign-In and Security, then App-Specific Passwords, and make one called Arise Email.", "Copy the password Apple shows and paste it here."] },
  { id: "yahoo", name: "Yahoo Mail", match: /@(yahoo|ymail|rocketmail)\.[a-z.]+$/i, imap: { host: "imap.mail.yahoo.com", port: 993 }, smtp: { host: "smtp.mail.yahoo.com", port: 465 }, appPasswordUrl: "https://login.yahoo.com/account/security",
    steps: ["Open Yahoo's Account security page (the button below).", "Click Generate app password, type Arise Email and click Generate.", "Copy the password Yahoo shows and paste it here."] },
  { id: "aol", name: "AOL Mail", match: /@(aol|aim)\.com$/i, imap: { host: "imap.aol.com", port: 993 }, smtp: { host: "smtp.aol.com", port: 465 }, appPasswordUrl: "https://login.aol.com/account/security",
    steps: ["Open AOL's Account security page (the button below).", "Click Generate app password, type Arise Email and click Generate.", "Copy the password and paste it here."] },
  { id: "zoho", name: "Zoho Mail", match: /@zoho(mail)?\.[a-z.]+$/i, imap: { host: "imap.zoho.com", port: 993 }, smtp: { host: "smtp.zoho.com", port: 465 }, appPasswordUrl: "https://accounts.zoho.com/home#security/app_password",
    steps: ["In Zoho Mail settings, make sure IMAP access is on.", "Make an app password in your Zoho account's Security page (the button below).", "Paste it here."] },
  { id: "fastmail", name: "Fastmail", match: /@(fastmail\.[a-z]+|fastmail\.fm)$/i, imap: { host: "imap.fastmail.com", port: 993 }, smtp: { host: "smtp.fastmail.com", port: 465 }, appPasswordUrl: "https://app.fastmail.com/settings/security/devicekeys",
    steps: ["In Fastmail, go to Settings, Privacy & Security, then App passwords.", "Make a new one for Mail (IMAP/SMTP) and paste it here."] },
];
export const MICROSOFT_MAIL = /@(outlook|hotmail|live|msn|passport)\.[a-z.]+$/i;
export const presetFor = (email: string) => MAIL_PRESETS.find((p) => p.match.test(email)) ?? null;

/** What the app shows about an account the person logged in to (never its password). */
export type MailAccountView = { id: string; kind: "imap" | "microsoft"; email: string; name: string; added: string; lastSync?: string; error?: string; reconnect?: boolean; canSend: boolean };

/** Whether an email's HTML shows this Content-ID as a picture ("cid:", written as is or with "@" as "%40"). */
export const usesCid = (html: unknown, contentId: string): boolean => {
  if (typeof html !== "string" || !html) return false;
  const id = contentId.replace(/[<>]/g, "").trim().toLowerCase();
  const h = html.toLowerCase();
  return !!id && (h.includes(`cid:${id}`) || h.includes(`cid:${encodeURIComponent(id).toLowerCase()}`));
};
