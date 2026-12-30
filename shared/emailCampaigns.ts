// Emails to everyone who uses the app (the owner, Dec 30, 2026: "build in a email system where I can use ai to send out
// mass emails about my app make the ai know my app inside & out etc and add this feature to admin page").
//
// Ari writes them (server/emailCampaigns.ts gives it the app's own guide, shared/ariKnowledge.ts), the admin reads, edits,
// sends a test to themselves, and sends. Nothing goes out on its own: only the admin's Send (or the time they picked).
//
// The rules an email to many people has to keep (the US CAN-SPAM Act, and Gmail and Yahoo's rules for bulk senders):
//   who it's from and a subject that says what's inside; a real mailing address; a one-tap way to stop these emails, on
//   every one, which works from then on. So: no address, no sending; and whoever unsubscribed is never in a list.
// Students are never in a list: they are children, and these emails are about buying and using an app.
// Pure rules and the email's own HTML here (tests/email-campaigns.test.ts).

import { TODO_APP_STORE_URL } from "./sharedStoreLink";

export type Audience = {
  /** Which accounts: To Do people, teachers, parents, or all three. */
  who: "todo" | "teacher" | "parent" | "all";
  plan: "any" | "free" | "paying" | "trial";
  /** new: joined in the last 14 days. active: here in the last 14. quiet: not for 14 days or more. */
  seen: "any" | "new" | "active" | "quiet";
  /** Leave out anyone who had one of these emails in this many days (0: nobody left out). */
  restDays: number;
};
export const WHO_LABEL: Record<Audience["who"], string> = { all: "Everyone (not students)", todo: "To Do accounts", teacher: "Teachers", parent: "Parents" };
export const PLAN_LABEL: Record<Audience["plan"], string> = { any: "Any plan", free: "Free plan", paying: "Paying", trial: "Free trial or gift" };
export const SEEN_LABEL: Record<Audience["seen"], string> = { any: "Any time", new: "Joined in the last 2 weeks", active: "Used it in the last 2 weeks", quiet: "Away for 2 weeks or more" };
export const REST_CHOICES = [0, 3, 7, 14, 30] as const;
export const DEFAULT_AUDIENCE: Audience = { who: "all", plan: "any", seen: "any", restDays: 7 };
const oneOf = <T extends string>(v: unknown, list: Record<T, string>, d: T): T => (typeof v === "string" && Object.prototype.hasOwnProperty.call(list, v) ? (v as T) : d);
export function cleanAudience(raw: unknown): Audience {
  const r: any = raw && typeof raw === "object" ? raw : {};
  return { who: oneOf(r.who, WHO_LABEL, "all"), plan: oneOf(r.plan, PLAN_LABEL, "any"), seen: oneOf(r.seen, SEEN_LABEL, "any"), restDays: (REST_CHOICES as readonly number[]).includes(Number(r.restDays)) ? Number(r.restDays) : 7 };
}
export const audienceWords = (a: Audience) => [WHO_LABEL[a.who], a.plan === "any" ? "" : PLAN_LABEL[a.plan].toLowerCase(), a.seen === "any" ? "" : SEEN_LABEL[a.seen].toLowerCase()].filter(Boolean).join(", ");

/** One account, as the lists need it. */
export type Reader = { id: number; name: string; email: string; role: string; enabled: boolean; confirmed: boolean; createdAt: string; lastActiveAt: string | null; tier: string };
const DAY = 86_400_000;
export const looksLikeEmail = (v: string) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>".]{2,}$/.test(v) && v.length <= 254;

/** Who gets it. `stopped`: who unsubscribed. `last`: when each person last had one of these emails. One per address. */
export function recipients(people: readonly Reader[], a: Audience, x: { stopped: ReadonlySet<number>; last: ReadonlyMap<number, number>; now: number }): Reader[] {
  const seen = new Set<string>(), out: Reader[] = [];
  // Someone with two accounts on one address who stopped the emails on either has stopped them.
  const stoppedAt = new Set(people.filter((p) => x.stopped.has(p.id)).map((p) => p.email.trim().toLowerCase()));
  for (const p of people) {
    const at = p.email.trim().toLowerCase();
    if (!["todo", "teacher", "parent"].includes(p.role) || !p.enabled || !p.confirmed || !looksLikeEmail(at) || stoppedAt.has(at) || seen.has(at)) continue;
    if (a.who !== "all" && p.role !== a.who) continue;
    const paying = p.tier === "paid" || p.tier === "past_due", trial = p.tier === "trial" || p.tier === "gift" || p.tier === "vip";
    if (a.plan === "paying" ? !paying : a.plan === "trial" ? !trial : a.plan === "free" ? paying || trial : false) continue;
    const joined = Date.parse(p.createdAt) || 0, here = p.lastActiveAt ? Date.parse(p.lastActiveAt) : 0;
    if (a.seen === "new" ? x.now - joined > 14 * DAY : a.seen === "active" ? x.now - here > 14 * DAY : a.seen === "quiet" ? x.now - Math.max(here, joined) < 14 * DAY : false) continue;
    if (a.restDays && x.now - (x.last.get(p.id) ?? 0) < a.restDays * DAY) continue;
    seen.add(at); out.push(p);
  }
  return out;
}

// ---------- the email ----------
export type EmailContent = {
  subject: string;
  /** The grey words an inbox shows after the subject. */
  preview: string;
  /** Plain words: a blank line between paragraphs, "## " for a heading, "- " for a list, **bold**, [words](https://…). {name}: their first name. */
  body: string;
  button: string;
  /** Where the button goes. */
  url: string;
};
export const LIMITS = { subject: 90, preview: 140, body: 6000, button: 40, url: 500 } as const;
export const SITE = "https://arisetodo.com";
/** Where a button can go without typing an address. */
export const EMAIL_PLACES: readonly { label: string; url: string }[] = [
  { label: "The app", url: `${SITE}/#/lifehub` },
  { label: "The Plugin Store", url: `${SITE}/#/lifehub?go=store` },
  { label: "Widgets, in the Plugin Store", url: `${SITE}/#/lifehub?go=store&plugin=life-widgets` },
  { label: "WorkHub", url: `${SITE}/#/workhub` },
  { label: "FamilyHub", url: `${SITE}/#/familyhub` },
  { label: "Plans and prices", url: `${SITE}/#/billing` },
  { label: "The iPhone app, in the App Store", url: TODO_APP_STORE_URL },
  { label: "The website", url: SITE },
];
export const isLink = (v: string) => /^https:\/\/[^\s"<>\\]{3,}$/i.test(v);
const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export function cleanContent(raw: unknown): EmailContent {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const url = line(r.url, LIMITS.url);
  return {
    subject: line(r.subject, LIMITS.subject), preview: line(r.preview, LIMITS.preview),
    body: (typeof r.body === "string" ? r.body : "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, LIMITS.body),
    button: line(r.button, LIMITS.button), url: isLink(url) ? url : "",
  };
}
/** What still has to be fixed before it can go out ("" when it's ready). */
export function notReady(c: EmailContent, address: string): string {
  if (!c.subject) return "Add a subject.";
  if (!c.body) return "Write the email first.";
  if (c.button && !c.url) return "Choose where the button goes.";
  if (/\{(?!name\})[^}\n]*\}|\[(?:insert|your|link|date|name)[^\]]*\](?!\()/i.test(`${c.subject} ${c.preview} ${c.body}`)) return "There's a blank left to fill in, like [your name].";
  if (address.trim().length < 12) return "Add your mailing address under Settings. The law asks for one on emails like this.";
  return "";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NAME = new RegExp("^[\\p{L}'’.-]{2,30}$", "u");
const firstName = (name: string) => { const f = name.trim().split(/\s+/)[0] || ""; return NAME.test(f) ? f : ""; };
/** "{name}" filled in; with no name, "Hi {name}," is "Hi there," and any other loses it neatly. */
export function withName(text: string, name: string): string {
  const f = firstName(name);
  if (f) return text.replace(/\{name\}/g, f);
  return text.replace(/\b(Hi|Hello|Hey) \{name\}/g, "$1 there").replace(/,? ?\{name\}/g, "").replace(/ +([,.!?])/g, "$1");
}
const inline = (s: string) => esc(s)
  .replace(/\[([^\]\n]{1,200})\]\((https:\/\/[^\s()<>]{3,500})\)/g, '<a href="$2" style="color:#5b3df5;text-decoration:underline;">$1</a>')
  .replace(/\*\*([^*\n]{1,300})\*\*/g, "<strong>$1</strong>");
const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

/** The body as HTML an email app shows the same everywhere (tables and inline styles only; everything typed is escaped). */
export function bodyHtml(body: string): string {
  const out: string[] = [];
  for (const block of body.split(/\n\s*\n/)) {
    let list: string[] = [], words: string[] = [];
    const endList = () => { if (list.length) out.push(`<ul style="margin:0 0 18px;padding:0 0 0 22px;">${list.map((l) => `<li style="margin:0 0 8px;">${inline(l)}</li>`).join("")}</ul>`); list = []; };
    const endWords = () => { if (words.length) out.push(`<p style="margin:0 0 18px;">${words.map(inline).join("<br>")}</p>`); words = []; };
    for (const raw of block.split("\n")) {
      const l = raw.trim(); if (!l) continue;
      const h = /^#{1,3}\s+(.+)$/.exec(l), li = /^[-*•]\s+(.+)$/.exec(l);
      if (h) { endWords(); endList(); out.push(`<h2 style="margin:26px 0 10px;font-size:20px;line-height:1.3;font-weight:700;color:#111113;">${inline(h[1])}</h2>`); }
      else if (li) { endWords(); list.push(li[1]); }
      else { endList(); words.push(l); }
    }
    endWords(); endList();
  }
  return out.join("\n");
}

export type EmailFrame = { name: string; address: string; stopUrl: string; buttonUrl?: string };
/** The whole email. Its footer says who it's from, why they got it, the mailing address, and how to stop. */
export function emailHtml(content: EmailContent, f: EmailFrame): string {
  const c = { ...content, subject: withName(content.subject, f.name), preview: withName(content.preview, f.name), body: withName(content.body, f.name) };
  const to = f.buttonUrl || c.url;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background-color:#f4f4f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(c.preview)}${"&#8199;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:20px;">
<tr><td style="padding:28px 28px 0;${FONT}font-size:15px;font-weight:700;color:#111113;"><img src="${SITE}/app-icons/todo-96.png" width="32" height="32" alt="" style="vertical-align:middle;border-radius:8px;margin-right:10px;">Todo Super App</td></tr>
<tr><td style="padding:24px 28px 8px;${FONT}font-size:16px;line-height:1.6;color:#2c2c33;">
${bodyHtml(c.body)}
${c.button && to ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 24px;"><tr><td style="border-radius:12px;background-color:#5b3df5;"><a href="${esc(to)}" style="display:inline-block;padding:14px 24px;${FONT}font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(c.button)}</a></td></tr></table>` : ""}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;"><tr><td align="center" style="padding:20px 28px;${FONT}font-size:12px;line-height:1.6;color:#5f5f69;">
You got this because you have an account with Todo Super App by Arise.<br>
<a href="${esc(f.stopUrl)}" style="color:#5f5f69;text-decoration:underline;">Unsubscribe from these emails</a><br>
${esc(f.address.trim()).replace(/\n/g, ", ")}
</td></tr></table>
</td></tr></table>
</body></html>`;
}
/** The same email as plain words, for people who read email that way. */
export function emailText(content: EmailContent, f: EmailFrame): string {
  const body = withName(content.body, f.name).replace(/^#{1,3}\s+/gm, "").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/\[([^\]\n]+)\]\((https:\/\/[^\s()]+)\)/g, "$1 ($2)");
  const to = f.buttonUrl || content.url;
  return `${body}\n\n${content.button && to ? `${content.button}: ${to}\n\n` : ""}--\nYou got this because you have an account with Todo Super App by Arise.\nUnsubscribe: ${f.stopUrl}\n${f.address.trim().replace(/\n/g, ", ")}\n`;
}

// ---------- a campaign ----------
/** draft: being written. scheduled: goes at `sendAt`. sending, paused (something stopped it; `note` says what), sent, stopped (by the admin). */
export type CampaignStatus = "draft" | "scheduled" | "sending" | "paused" | "sent" | "stopped";
export type Campaign = {
  id: string; content: EmailContent; audience: Audience; status: CampaignStatus;
  createdAt: string; updatedAt: string; sendAt?: string; startedAt?: string; doneAt?: string; note?: string;
  total: number; sent: number; failed: number; clicks: number; stops: number;
};
export const STATUS_LABEL: Record<CampaignStatus, string> = { draft: "Draft", scheduled: "Scheduled", sending: "Sending", paused: "Paused", sent: "Sent", stopped: "Stopped" };
export const isCampaignId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{8,24}$/.test(v);

/** Ari's words, made safe: links only to Arise's own sites, and never a price or place that isn't a link we know. */
export function readDraft(raw: string): { look: string[]; reply: string; content: EmailContent | null; ideas: { title: string; why: string }[] } {
  let j: any = null;
  try { j = JSON.parse(String(raw || "").replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, "")); } catch { return { look: [], reply: "", content: null, ideas: [] }; }
  const own = (u: string) => /^https:\/\/(?:[a-z0-9-]+\.)*(?:arisetodo\.com|todosuperapp\.com|arisereader\.com)(?:[/?#]|$)/i.test(u) || /^https:\/\/apps\.apple\.com\//i.test(u);
  let content: EmailContent | null = null;
  if (j?.email && typeof j.email === "object") {
    const c = cleanContent(j.email);
    c.body = c.body.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s()]+)\)/g, (hit, words, u) => (own(u) ? hit : words));
    if (c.url && !own(c.url)) c.url = "";
    if (c.button && !c.url) c.url = EMAIL_PLACES[0].url;
    if (c.subject && c.body) content = c;
  }
  return {
    look: (Array.isArray(j?.look) ? j.look : []).filter((x: unknown) => typeof x === "string").map((x: string) => x.replace(/^guide\./, "").slice(0, 60)).slice(0, 12),
    reply: line(j?.reply, 400), content,
    ideas: (Array.isArray(j?.ideas) ? j.ideas : []).map((i: any) => ({ title: line(i?.title, 90), why: line(i?.why, 200) })).filter((i: { title: string }) => i.title).slice(0, 6),
  };
}
