// The pure part of the full-screen quick launch widgets' data (client/src/lib/duoLaunch.ts sends it,
// native/widget-extension/DuoLaunch.swift draws it): what Mail and Messenger know, in the shape the widget reads.
export type LaunchHub = "life" | "family" | "work";
export type LaunchMail = { from: string; subject: string; time: string };
export type LaunchData = {
  /** False when the person has no Arise Mail address yet (the widget then says "Set up Mail"). */
  hasMail: boolean;
  mailUnread: number;
  mail: LaunchMail[];
  chatUnread: number;
};

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** When an email came, the way a widget row has room for: the time today, else the date. */
export function mailTime(at: string, now: Date): string {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  const same = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  return same ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

type MailRow = { folder?: string; read?: boolean; from?: { name?: string; address?: string }; subject?: string; at?: string };
type ChatState = { summaries?: Record<string, { unread?: number } | undefined>; muted?: string[] };

/** What the widgets show from Mail (`GET /api/mail`) and Messenger (`GET /api/team-chat/state`). */
export function launchData(mail: { address?: string | null; list?: MailRow[] } | null, chat: ChatState | null, now: Date): LaunchData {
  const inbox = (Array.isArray(mail?.list) ? mail!.list! : []).filter((m) => m && m.folder === "inbox");
  const newest = [...inbox].sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const muted = new Set(Array.isArray(chat?.muted) ? chat!.muted! : []);
  const chatUnread = Object.entries(chat?.summaries || {}).reduce((n, [conv, s]) => n + (muted.has(conv) ? 0 : Math.max(0, Math.round(Number(s?.unread) || 0))), 0);
  return {
    hasMail: !!mail?.address,
    mailUnread: inbox.filter((m) => !m.read).length,
    mail: newest.slice(0, 5).map((m) => ({
      from: cut(String(m.from?.name || m.from?.address || "Someone").trim(), 30),
      subject: cut(String(m.subject || "(no subject)").replace(/\s+/g, " ").trim(), 60),
      time: mailTime(String(m.at || ""), now),
    })),
    chatUnread,
  };
}

export const launchSlot = (hub: LaunchHub) => (hub === "work" ? "duo.launch.work" : hub === "family" ? "duo.launch.family" : "duo.launch");

