// Plain words for the hubs' games (Dec 16, 2026): see HubGameScreen.tsx.
/** The boards' own lines (hints, what just happened) are written for Reader's kids ("Your turn!", "Hit! 💥",
 *  "Tap one of your glowing pieces."). In the hubs they read plainly: no exclamation marks, no emoji, nothing glowing. */
const PLAIN: [RegExp, string][] = [
  [/Tap one of your glowing pieces\./g, "Tap a piece that can move."],
  [/Tap a glowing dot to move\./g, "Tap a dot to move there."],
  [/Play in the glowing board\./g, "Play in the highlighted board."],
  [/Play a glowing card\./g, "Play a card that matches."],
  [/Your turn!/g, "Your move."],
  // Emoji only: card suits (♠ ♥ ♦ ♣) and the code game's ● ○ stay.
  [/\s*(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/gu, ""],
  [/!/g, "."],
  [/…/g, "."],
  [/\.{2,}/g, "."],
];
export const plainWords = (text: string) => PLAIN.reduce((t, [from, to]) => t.replace(from, to), text);
