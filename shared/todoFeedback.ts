// "Feedback & issues" in Todo Super App (the owner, Dec 13, 2026): anyone can report a problem or send an idea from the
// ⋯ menu or the You sheet in every hub. It goes to the admin Inbox as a problem report (server/routes.ts POST
// /api/messages emails the admin; components/admin/AdminInbox.tsx shows it under Reports), and the admin's replies
// come back in the same sheet.
export const FEEDBACK_KINDS = [
  { id: "bug", label: "Something's broken", short: "Bug" },
  { id: "idea", label: "An idea", short: "Idea" },
  { id: "question", label: "A question", short: "Question" },
  { id: "other", label: "Something else", short: "Other" },
] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number]["id"];
export const FEEDBACK_MAX = 2000;

/** Where it was sent from, so the admin can find the problem. */
export type FeedbackPlace = { hub: string; screen?: string; device?: string };

const PREFIX = /^\[REPORT A PROBLEM - Todo Super App · ([^\]]+)\]\s*/;

/** The message the admin Inbox reads as a problem report (its REPORT pattern). Null when there's nothing to send. */
export function feedbackText(kind: FeedbackKind, body: string, place: FeedbackPlace): string | null {
  const text = String(body || "").trim().slice(0, FEEDBACK_MAX);
  if (!text) return null;
  const k = FEEDBACK_KINDS.find((x) => x.id === kind) ?? FEEDBACK_KINDS[3];
  const where = [place.hub, place.screen, place.device].map((s) => String(s || "").trim().slice(0, 80)).filter(Boolean).join(" · ");
  return `[REPORT A PROBLEM - Todo Super App · ${k.short}]\n${text}${where ? `\n\n— Sent from ${where}` : ""}`;
}

export type FeedbackMessage = { id: number; senderType: string; messageText: string; createdAt: string };
export type FeedbackItem = { id: number; mine: boolean; kind: string | null; text: string; at: string };

/** The conversation with Arise: your To Do reports and the admin's replies, oldest first. */
export function feedbackThread(msgs: FeedbackMessage[]): FeedbackItem[] {
  return (Array.isArray(msgs) ? msgs : []).filter((m) => m && typeof m.messageText === "string").map((m) => {
    const mine = m.senderType !== "admin";
    const hit = PREFIX.exec(m.messageText);
    const text = (hit ? m.messageText.slice(hit[0].length) : m.messageText).replace(/\n\n— Sent from [^\n]*$/, "").trim();
    return { id: m.id, mine, kind: hit ? hit[1] : null, text, at: m.createdAt };
  }).filter((m) => !m.mine || m.kind)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
