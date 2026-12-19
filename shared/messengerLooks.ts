// Arise Messenger's looks (Dec 6, 2026): the ten designs from the "Arise Messenger: 10 prototypes in the new themes"
// canvas, each matching one of To Do's menu styles (shared/hubLayout.ts MENU_LOOKS), plus "Original", the look it
// had. Picked from the Look button on the Messenger page (components/TeamChat.tsx) and kept on the device while the
// owner tries them; the owner will name the default. The colors become CSS variables on the Messenger's root, and
// client/src/messengerLooks.css paints the Messenger with them.

export type MessengerLook = "original" | "quiet" | "finder" | "ipad" | "lilac" | "right" | "rail" | "side" | "list" | "night" | "lilacnight";
/** Until the owner picks one. */
/** Arise Messenger's one look, in every hub (the owner, Dec 19, 2026: only Quiet; the Look picker is gone). The other
 *  looks stay listed here because Arise Mail's looks are built from them (shared/mailLooks.ts). */
export const DEFAULT_MESSENGER_LOOK: MessengerLook = "quiet";

export type LookColors = {
  font: string; page: string; rail: string; railText: string; railSel: string; railSelText: string; list: string; card: string;
  line: string; text: string; muted: string; accent: string; accentHover: string; accentInk: string; accentSoft: string;
  sel: string; inBg: string; chip: string; soft: string; dark: boolean;
};

const INTER = '"Inter", system-ui, sans-serif';
const APPLE = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif';
const QUIET: LookColors = {
  font: INTER, page: "#ffffff", rail: "#f7f7f5", railText: "#37352f", railSel: "#ebebea", railSelText: "#37352f", list: "#f7f7f5", card: "#ffffff",
  line: "#ededeb", text: "#37352f", muted: "#6b6a66", accent: "#2383e2", accentHover: "#1d6fc2", accentInk: "#1d6fc2", accentSoft: "#e8f1fb",
  sel: "#ebebea", inBg: "#f1f1ef", chip: "#f1f1ef", soft: "#f7f7f5", dark: false,
};

export const MESSENGER_LOOKS: { id: MessengerLook; label: string; detail: string; colors: LookColors | null }[] = [
  { id: "original", label: "Original", detail: "The violet look Arise Messenger has had.", colors: null },
  { id: "quiet", label: "Quiet", detail: "A soft gray menu, Inter and blue messages, like the Quiet menu.", colors: QUIET },
  { id: "finder", label: "Mac Finder", detail: "Window buttons, small rows and a blue highlight, like a Mac.",
    colors: { ...QUIET, font: APPLE, rail: "#e8e8ec", railText: "#1d1d1f", railSel: "#0a84ff", railSelText: "#ffffff", list: "#ffffff", line: "#e5e5ea", text: "#1d1d1f", muted: "#6e6e73",
      accent: "#0a84ff", accentHover: "#0068d6", accentInk: "#0068d6", accentSoft: "#e6f0ff", sel: "#e6f0ff", inBg: "#e9e9eb", chip: "#f0f0f2", soft: "#f6f6f8" } },
  { id: "ipad", label: "iPad", detail: "A big title and roomy rows on soft gray, like the iPad.",
    colors: { ...QUIET, font: APPLE, page: "#f2f2f7", rail: "#f2f2f7", railText: "#1c1c1e", railSel: "#ffffff", railSelText: "#007aff", list: "#f2f2f7", line: "#e0e0e5", text: "#1c1c1e", muted: "#6e6e73",
      accent: "#007aff", accentHover: "#0062cc", accentInk: "#0062cc", accentSoft: "#e6f0ff", sel: "#ffffff", inBg: "#e9e9eb", chip: "#e5e5ea", soft: "#f2f2f7" } },
  { id: "lilac", label: "Lilac panel", detail: "The chat floats as a white panel on soft gray.",
    colors: { ...QUIET, page: "#f7f7f5", rail: "transparent", railText: "#37352f", railSel: "#ffffff", railSelText: "#37352f", list: "transparent", line: "#e9e9e7", text: "#37352f", muted: "#6b6a66",
      accent: "#6d4ce6", accentHover: "#5a3bd0", accentInk: "#5a3bd0", accentSoft: "#f1f1ef", sel: "#ffffff", inBg: "#f1f1ef", chip: "#f1f1ef", soft: "#f7f7f5" } },
  { id: "right", label: "Menu on the right", detail: "The Quiet look with the menu and chats on the right.", colors: QUIET },
  { id: "rail", label: "Spaces rail", detail: "A strip of tiles down the side, like the Spaces rail.",
    colors: { ...QUIET, rail: "#efefed", railSel: "#2383e2", railSelText: "#ffffff" } },
  { id: "side", label: "Side hubs", detail: "Round buttons down the side and purple messages.",
    colors: { ...QUIET, railSel: "#7c5cff", railSelText: "#ffffff", accent: "#7c5cff", accentHover: "#6343e8", accentInk: "#6343e8", accentSoft: "#f1edff" } },
  { id: "list", label: "Simple list", detail: "Icons only down the side and near-black messages.",
    colors: { ...QUIET, accent: "#37352f", accentHover: "#1f1e1b", accentInk: "#37352f", accentSoft: "#efefed" } },
  { id: "night", label: "Quiet at night", detail: "Quiet, dark.",
    colors: { font: INTER, page: "#191919", rail: "#202020", railText: "#e6e6e4", railSel: "#2f2f2f", railSelText: "#ffffff", list: "#202020", card: "#191919", line: "#2f2f2f",
      text: "#e6e6e4", muted: "#a3a29f", accent: "#3b82f6", accentHover: "#2f6fd6", accentInk: "#8ab4ff", accentSoft: "#1e2633", sel: "#2f2f2f", inBg: "#2a2a2a", chip: "#262626", soft: "#222222", dark: true } },
  { id: "lilacnight", label: "Lilac panel at night", detail: "The panel at night, in charcoal.",
    colors: { font: INTER, page: "#202020", rail: "transparent", railText: "#e3e3e1", railSel: "#2f2f2f", railSelText: "#ffffff", list: "transparent", card: "#191919", line: "#2f2f2f",
      text: "#e3e3e1", muted: "#9b9a97", accent: "#8b6cf6", accentHover: "#7656ee", accentInk: "#c3b3ff", accentSoft: "#2a2a2a", sel: "#2f2f2f", inBg: "#2a2a2a", chip: "#2c2c2c", soft: "#222222", dark: true } },
];

export const isMessengerLook = (v: unknown): v is MessengerLook => MESSENGER_LOOKS.some((l) => l.id === v);
export const lookById = (id: MessengerLook) => MESSENGER_LOOKS.find((l) => l.id === id) ?? MESSENGER_LOOKS[0];

/** The CSS variables a look puts on the Messenger's root ({} for Original: it keeps its own colors). */
export function lookVars(id: MessengerLook): Record<string, string> {
  const c = lookById(id).colors;
  if (!c) return {};
  const v: Record<string, string> = {};
  for (const [k, val] of Object.entries(c)) if (k !== "dark") v[`--m-${k.replace(/[A-Z]/g, (x) => `-${x.toLowerCase()}`)}`] = String(val);
  return v;
}

export const MESSENGER_LOOK_KEY = "arise-messenger-look";
