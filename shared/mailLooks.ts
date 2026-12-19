// Arise Mail's looks (Dec 6, 2026): the ten designs from the "Arise Mail: 10 prototypes in the new themes" canvas,
// the same ten as Arise Messenger's (shared/messengerLooks.ts, same colors), plus "Follow my theme", how Mail looked
// before: it follows the hub's menu style. Picked from Look in Mail's side menu (components/mail/MailApp.tsx) and kept
// on the device while the owner tries them; the owner will name the default. A look sets Mail's own color variables
// (components/mail/mail.css) on its root, and mail.css gives each look its shape ([data-mail-look]).
import { MESSENGER_LOOKS, type MessengerLook } from "./messengerLooks";

export type MailLook = "auto" | "clean" | Exclude<MessengerLook, "original">;
/** "Clean blue" (Dec 19, 2026): the owner picked design 6 of the "Arise Mail inbox prototypes" canvas, design 1's
 *  layout (a big Inbox title, a pill for the inbox tabs, roomy three-line rows) in design 2's colors (white, near-black
 *  words, blue). It is the default, and the key is new so every device starts on it; the other looks stay in Look. */
export const DEFAULT_MAIL_LOOK: MailLook = "clean";
export const MAIL_LOOK_KEY = "arise-mail-look-2";
/** Clean blue's colors (also its swatch in the Look list). */
export const CLEAN_MAIL_COLORS = { page: "#f5f6f8", side: "#f5f6f8", card: "#ffffff", raised: "#f1f3f6", text: "#111318", muted: "#5b6170", line: "#e6e8ec", hover: "#f1f3f6", sel: "#e8f0fe", accent: "#2563eb" };

export const MAIL_LOOKS: { id: MailLook; label: string; detail: string }[] = [
  { id: "clean", label: "Clean blue", detail: "White, with a big Inbox title and a blue accent." },
  { id: "auto", label: "Follow my theme", detail: "Mail follows your hub's menu style, as it always has." },
  ...MESSENGER_LOOKS.filter((l) => l.id !== "original").map((l) => ({ id: l.id as MailLook, label: l.label, detail: l.detail })),
];
export const isMailLook = (v: unknown): v is MailLook => MAIL_LOOKS.some((l) => l.id === v);

/** Mail's own variables for a look ({} for Follow my theme). */
export function mailLookVars(id: MailLook): Record<string, string> {
  if (id === "clean") {
    const k = CLEAN_MAIL_COLORS;
    return {
      "--m-bg": k.card, "--m-side": k.side, "--m-card": k.card, "--m-raised": k.raised, "--m-text": k.text, "--m-strong": k.text, "--m-muted": k.muted,
      "--m-faint": k.muted, "--m-line": k.line, "--m-hover": k.hover, "--m-sel": k.sel, "--m-accent": k.accent, "--m-accent-text": "#ffffff",
      "--m-font": 'Inter, ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', "--m-page": k.page,
    };
  }
  const c = id === "auto" ? null : MESSENGER_LOOKS.find((l) => l.id === id)?.colors;
  if (!c) return {};
  return {
    "--m-bg": c.card, "--m-side": c.rail === "transparent" ? c.page : c.rail, "--m-card": c.card, "--m-raised": c.soft,
    "--m-text": c.text, "--m-strong": c.text, "--m-muted": c.muted, "--m-faint": c.muted, "--m-line": c.line,
    "--m-hover": c.chip, "--m-sel": c.accentSoft, "--m-accent": c.accent, "--m-accent-text": "#ffffff", "--m-font": c.font,
    "--m-page": c.page,
  };
}
