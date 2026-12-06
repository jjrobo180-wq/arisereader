// Arise Mail's looks (Dec 6, 2026): the ten designs from the "Arise Mail: 10 prototypes in the new themes" canvas,
// the same ten as Arise Messenger's (shared/messengerLooks.ts, same colors), plus "Follow my theme", how Mail looked
// before: it follows the hub's menu style. Picked from Look in Mail's side menu (components/mail/MailApp.tsx) and kept
// on the device while the owner tries them; the owner will name the default. A look sets Mail's own color variables
// (components/mail/mail.css) on its root, and mail.css gives each look its shape ([data-mail-look]).
import { MESSENGER_LOOKS, type MessengerLook } from "./messengerLooks";

export type MailLook = "auto" | Exclude<MessengerLook, "original">;
export const DEFAULT_MAIL_LOOK: MailLook = "auto";
export const MAIL_LOOK_KEY = "arise-mail-look";

export const MAIL_LOOKS: { id: MailLook; label: string; detail: string }[] = [
  { id: "auto", label: "Follow my theme", detail: "Mail follows your hub's menu style, as it always has." },
  ...MESSENGER_LOOKS.filter((l) => l.id !== "original").map((l) => ({ id: l.id as MailLook, label: l.label, detail: l.detail })),
];
export const isMailLook = (v: unknown): v is MailLook => MAIL_LOOKS.some((l) => l.id === v);

/** Mail's own variables for a look ({} for Follow my theme). */
export function mailLookVars(id: MailLook): Record<string, string> {
  const c = id === "auto" ? null : MESSENGER_LOOKS.find((l) => l.id === id)?.colors;
  if (!c) return {};
  return {
    "--m-bg": c.card, "--m-side": c.rail === "transparent" ? c.page : c.rail, "--m-card": c.card, "--m-raised": c.soft,
    "--m-text": c.text, "--m-strong": c.text, "--m-muted": c.muted, "--m-faint": c.muted, "--m-line": c.line,
    "--m-hover": c.chip, "--m-sel": c.accentSoft, "--m-accent": c.accent, "--m-accent-text": "#ffffff", "--m-font": c.font,
    "--m-page": c.page,
  };
}
