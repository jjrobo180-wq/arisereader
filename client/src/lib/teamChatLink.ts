// Opening Arise Chat on one chat or channel (a notification's "?go=teamchat&c=<conv>&m=<message>", or a search result).
// The hub opens the Chat plugin; the plugin reads this and shows that conversation.
import { isConvId } from "@shared/teamChat";

export const TEAM_CHAT_OPEN = "arise-team-chat-open";
let pending: { conv: string; msg?: string } | null = null;

export function openTeamChat(conv: string, msg?: string): void {
  if (!isConvId(conv)) return;
  pending = { conv, ...(msg ? { msg } : {}) };
  window.dispatchEvent(new CustomEvent(TEAM_CHAT_OPEN, { detail: pending }));
}
/** The conversation waiting to be opened (once). */
export function takeTeamChatOpen(): { conv: string; msg?: string } | null {
  const p = pending; pending = null; return p;
}
