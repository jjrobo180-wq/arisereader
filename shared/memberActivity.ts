// Member activity: sign-ups, free trials, payments and cancellations, as one list the admin can read
// (arisetodo.com/#/todo-admin) and as a notification on the admin's iPhone the moment each happens.
// The rules and the words are here; server/memberActivity.ts keeps the list and sends the notifications,
// and server/plans.ts reports what Apple says about each Todo Super App Unlimited purchase.

export type MemberEventKind =
  | "signup" | "trial" | "paid" | "converted" | "renewed" | "cancelled" | "resumed" | "payment_failed" | "ended" | "refunded";

export type MemberEvent = {
  id: string;
  /** When it happened (ISO). */
  at: string;
  kind: MemberEventKind;
  userId: number;
  name: string;
  email: string;
  /** One line: "Free until Dec 25, 2026", "To Do", "Stays on until Jan 25, 2027". */
  detail: string;
  /** An Apple test purchase (Sandbox or TestFlight): listed, but no notification. */
  test?: boolean;
};

export const MEMBER_EVENT_KINDS: readonly MemberEventKind[] = ["signup", "trial", "paid", "converted", "renewed", "cancelled", "resumed", "payment_failed", "ended", "refunded"];

export const MEMBER_EVENT_LABEL: Record<MemberEventKind, string> = {
  signup: "Signed up",
  trial: "Started a free trial",
  paid: "Became a paying member",
  converted: "Free trial turned into paid",
  renewed: "Membership renewed",
  cancelled: "Cancelled",
  resumed: "Turned renewal back on",
  payment_failed: "Payment failed",
  ended: "Membership ended",
  refunded: "Refunded",
};

/** The notification's title for one event. */
export const MEMBER_PUSH_TITLE: Record<MemberEventKind, string> = {
  signup: "New sign-up",
  trial: "Free trial started",
  paid: "New paying member",
  converted: "Free trial turned into paid",
  renewed: "Membership renewed",
  cancelled: "Membership cancelled",
  resumed: "Renewal turned back on",
  payment_failed: "Payment failed",
  ended: "Membership ended",
  refunded: "Payment refunded",
};

/** Good news, bad news or neither: the colour of its label on the admin page. */
export const MEMBER_EVENT_TONE: Record<MemberEventKind, "good" | "bad" | "plain"> = {
  signup: "plain", trial: "plain", paid: "good", converted: "good", renewed: "good", resumed: "good",
  cancelled: "bad", payment_failed: "bad", ended: "bad", refunded: "bad",
};

/** How many events the list keeps (newest first). */
export const MEMBER_ACTIVITY_LIMIT = 300;

export const ADMIN_TIME_ZONE = "America/Chicago";

export function dayWords(when: number | string | null | undefined): string {
  const t = typeof when === "number" ? when : when ? Date.parse(when) : NaN;
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: ADMIN_TIME_ZONE });
}

/** What Apple's signed purchase says that matters here. */
export type AppleFacts = {
  originalTransactionId: string;
  expiresDate?: number;
  revocationDate?: number;
  /** 1: an introductory offer (ours is the free trial). */
  offerType?: number;
  offerDiscountType?: string;
  /** In thousandths of the currency (Apple's "milliunits"). */
  price?: number;
  currency?: string;
  environment?: string;
};

/** What was saved before for this account's Apple purchase. */
export type AppleSeen = {
  originalTransactionId?: string;
  endsAt?: string | null;
  status?: string;
  appleTrial?: boolean;
} | null | undefined;

/** The purchase is the free trial (Apple's introductory offer). */
export function isAppleTrial(t: Pick<AppleFacts, "offerType" | "offerDiscountType">): boolean {
  return Number(t.offerType) === 1 && (!t.offerDiscountType || t.offerDiscountType === "FREE_TRIAL");
}

const HOUR = 3_600_000;

/** What changed with a purchase Apple signed, compared with what was saved: null when nothing new
 *  (the app sends the same purchase each time it opens, so only a change counts). */
export function appleChange(prev: AppleSeen, t: AppleFacts, now: number): MemberEventKind | null {
  const same = !!prev && !!prev.originalTransactionId && prev.originalTransactionId === String(t.originalTransactionId);
  if (t.revocationDate) {
    const at = new Date(t.revocationDate).toISOString();
    return same && prev!.status === "canceled" && prev!.endsAt === at ? null : "refunded";
  }
  const ends = Number(t.expiresDate);
  if (!Number.isFinite(ends) || ends <= 0) return null;
  const trial = isAppleTrial(t);
  if (!same) return ends > now ? (trial ? "trial" : "paid") : null;
  const before = prev!.endsAt ? Date.parse(prev!.endsAt) : NaN;
  if (Number.isFinite(before) && ends <= before + HOUR) return null;
  if (trial) return null;
  return prev!.appleTrial ? "converted" : "renewed";
}

/** What an App Store notice says on its own (the ones a purchase doesn't show). */
export function appleNoticeKind(type: unknown, subtype: unknown): MemberEventKind | null {
  if (type === "DID_CHANGE_RENEWAL_STATUS") return subtype === "AUTO_RENEW_DISABLED" ? "cancelled" : subtype === "AUTO_RENEW_ENABLED" ? "resumed" : null;
  if (type === "DID_FAIL_TO_RENEW") return "payment_failed";
  if (type === "EXPIRED" || type === "GRACE_PERIOD_EXPIRED") return "ended";
  return null;
}

function priceWords(t: AppleFacts): string {
  const p = Number(t.price);
  if (!Number.isFinite(p) || p <= 0) return "";
  const amount = p / 1000;
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency: String(t.currency || "USD") }).format(amount); }
  catch { return amount.toFixed(2); }
}

/** The line under an Apple event: the date that matters next. */
export function appleDetail(kind: MemberEventKind, t: AppleFacts | null, endsAt?: string | null): string {
  const ends = dayWords(t?.expiresDate ?? endsAt ?? null);
  const price = t ? priceWords(t) : "";
  switch (kind) {
    case "trial": return ends ? `Free until ${ends}` : "Free trial";
    case "paid": case "converted": case "renewed": return [price ? `Paid ${price}` : "Paid", ends && `renews ${ends}`].filter(Boolean).join(" · ");
    case "cancelled": return ends ? `Stays on until ${ends}, then stops` : "Won't renew";
    case "resumed": return ends ? `Renews ${ends}` : "Will renew";
    case "payment_failed": return "Apple couldn't charge their card";
    case "ended": return "No longer a member";
    case "refunded": return "Apple gave the money back";
    default: return "";
  }
}

/** Which app an account belongs to, for a sign-up's line. */
export function signupDetail(role: unknown): string {
  return role === "todo" ? "Todo Super App" : role === "teacher" ? "Arise Reader · teacher" : role === "parent" ? "Arise Reader · parent" : role === "student" ? "Arise Reader · student" : "Arise";
}

const who = (e: Pick<MemberEvent, "name" | "email">) => e.name || e.email || "Someone";

/** One notification for the events that just happened (several sign-ups at once become one). */
export function memberPush(events: MemberEvent[]): { title: string; body: string } | null {
  const real = events.filter((e) => !e.test);
  if (!real.length) return null;
  if (real.length === 1) {
    const e = real[0];
    return { title: MEMBER_PUSH_TITLE[e.kind], body: [who(e), e.detail].filter(Boolean).join(" · ") };
  }
  const kinds = new Set(real.map((e) => e.kind));
  const names = real.slice(0, 3).map(who).join(", ") + (real.length > 3 ? ` and ${real.length - 3} more` : "");
  if (kinds.size === 1 && kinds.has("signup")) return { title: `${real.length} new sign-ups`, body: names };
  return { title: `${real.length} membership updates`, body: names };
}

/** Adds new events to the list: newest first, no repeats, at most MEMBER_ACTIVITY_LIMIT. */
export function addMemberEvents(list: MemberEvent[], fresh: MemberEvent[]): MemberEvent[] {
  const seen = new Set<string>();
  const out: MemberEvent[] = [];
  for (const e of [...fresh, ...list].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
    if (out.length >= MEMBER_ACTIVITY_LIMIT) break;
  }
  return out;
}

/** A saved list read back safely: anything malformed is dropped. */
export function cleanMemberEvents(raw: unknown): MemberEvent[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<string>(MEMBER_EVENT_KINDS);
  return raw.filter((e: any) => e && typeof e.id === "string" && typeof e.at === "string" && kinds.has(e.kind) && Number.isInteger(e.userId))
    .map((e: any) => ({ id: e.id, at: e.at, kind: e.kind, userId: e.userId, name: String(e.name || ""), email: String(e.email || ""), detail: String(e.detail || ""), ...(e.test ? { test: true } : {}) }))
    .slice(0, MEMBER_ACTIVITY_LIMIT);
}

/** This week's tally for the page's header. */
export function memberTally(list: MemberEvent[], now: number, days = 7) {
  const since = now - days * 86_400_000;
  const t = { signup: 0, trial: 0, paid: 0, cancelled: 0 };
  for (const e of list) {
    if (e.test || Date.parse(e.at) < since) continue;
    if (e.kind === "signup") t.signup++;
    else if (e.kind === "trial") t.trial++;
    else if (e.kind === "paid" || e.kind === "converted") t.paid++;
    else if (e.kind === "cancelled" || e.kind === "refunded") t.cancelled++;
  }
  return t;
}
