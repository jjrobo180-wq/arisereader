// The hubs' game covers (Dec 16, 2026): a flat color tile with one simple drawing of the game, after NYT Games' icons,
// instead of the arcade's glowing spotlight art (the owner: games shouldn't "look too much like AI built it").
// Drawn in SVG, so they're sharp at any size and weigh nothing.
import type { ReactNode } from "react";
import { GAME_INFO, type CategoryId } from "@shared/arcade/catalog";

const INK = "#1d1d1f";
/** Each shelf's tile color, for games without a drawing of their own yet. */
const SHELF_BG: Record<CategoryId, string> = { board: "#c9dcc4", quick: "#b4a8ff", brain: "#f4c7c3", cards: "#f7d4a8", words: "#f7da21", learn: "#a9d6f5" };

type Cover = { bg: string; art: ReactNode };
const tile = (x: number, y: number, ch: string, fill = "#fff") => <g key={`${x}${ch}`}>
  <rect x={x} y={y} width="17" height="17" rx="2.5" fill={fill} stroke={INK} strokeWidth="1.6" />
  <text x={x + 8.5} y={y + 13} textAnchor="middle" fontSize="12" fontWeight="800" fontFamily="Inter, system-ui, sans-serif" fill={INK}>{ch}</text>
</g>;

const COVERS: Record<string, Cover> = {
  // Fourfall (Connect Four): the frame with four in a row.
  four: { bg: "#a9c2f7", art: <g>
    <rect x="31" y="20" width="58" height="50" rx="6" fill="#2f5bd3" />
    {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3, 4].map((c) => {
      const yellow = r + c === 4 && c >= 1, red = (r === 3 && (c === 0 || c === 4)) || (r === 2 && c === 4);
      return <circle key={`${r}${c}`} cx={39 + c * 10.5} cy={28 + r * 11.3} r="4.1" fill={yellow ? "#f2b705" : red ? "#e5484d" : "#fff"} />;
    }))}
  </g> },
  // Kingmaker (checkers): a corner of the board, a red king and a black piece.
  checkers: { bg: "#c9dcc4", art: <g>
    {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={36 + c * 12} y={21 + r * 12} width="12" height="12" fill={(r + c) % 2 ? "#7f9c80" : "#ebe6da"} />))}
    <rect x="36" y="21" width="48" height="48" fill="none" stroke={INK} strokeWidth="1.6" />
    <circle cx="54" cy="51" r="7.5" fill="#d8433b" stroke={INK} strokeWidth="1.6" />
    <path d="M50 53.5 l1-5 2.2 2.6 1.8-3.4 1.8 3.4 2.2-2.6 1 5z" fill="#fff" />
    <circle cx="66" cy="39" r="7.5" fill="#2b2a30" stroke={INK} strokeWidth="1.6" />
  </g> },
  // Wildcard (Crazy Eights): two cards, an eight in front.
  eights: { bg: "#f4c7c3", art: <g>
    <g transform="rotate(-12 54 46)"><rect x="40" y="24" width="28" height="40" rx="4" fill="#fff" stroke={INK} strokeWidth="1.6" /></g>
    <g transform="rotate(8 66 46)"><rect x="52" y="22" width="28" height="40" rx="4" fill="#fff" stroke={INK} strokeWidth="1.6" />
      <text x="66" y="50" textAnchor="middle" fontSize="22" fontWeight="800" fontFamily="Inter, system-ui, sans-serif" fill="#d33b3b">8</text></g>
  </g> },
  // Runeseeker (word tiles): letter tiles.
  word_tiles: { bg: "#f7da21", art: <g>{["R", "U", "N", "E"].map((ch, i) => tile(23 + i * 19, 36, ch, i === 0 ? "#6aaa64" : "#fff"))}</g> },
  // Eclipse (Reversi): four discs on green.
  reversi: { bg: "#9fd0b4", art: <g>
    <rect x="38" y="23" width="44" height="44" rx="4" fill="#2e7b55" />
    <line x1="60" y1="23" x2="60" y2="67" stroke="#25684a" strokeWidth="1.4" /><line x1="38" y1="45" x2="82" y2="45" stroke="#25684a" strokeWidth="1.4" />
    <circle cx="49" cy="34" r="8" fill="#fff" /><circle cx="71" cy="34" r="8" fill={INK} /><circle cx="49" cy="56" r="8" fill={INK} /><circle cx="71" cy="56" r="8" fill="#fff" />
  </g> },
  // Crossfire (tic-tac-toe): the grid, an X and an O.
  tictactoe: { bg: "#b4a8ff", art: <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
    <path d="M52 22v46M68 22v46M37 37h46M37 53h46" />
    <path d="M40 25l8 8M48 25l-8 8" stroke="#e5484d" strokeWidth="3.4" />
    <circle cx="60" cy="45" r="4.6" stroke="#2f5bd3" strokeWidth="3.4" />
    <path d="M72 57l8 8M80 57l-8 8" stroke="#e5484d" strokeWidth="3.4" />
  </g> },
};

export const hasHubCover = (gameId: string) => !!COVERS[gameId];

/** A game's cover: its own drawing, or (for now) its shelf's color with the game's first letter. */
export default function HubCover({ gameId, className }: { gameId: string; className?: string }) {
  const g = GAME_INFO[gameId];
  const c = COVERS[gameId];
  const bg = c?.bg ?? (g ? SHELF_BG[g.category] : "#e6e5e1");
  return <svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" className={className} role="img" aria-label={g ? `${g.title} cover` : "Game cover"} style={{ display: "block", width: "100%", height: "100%", background: bg }}>
    <rect width="120" height="90" fill={bg} />
    {c ? c.art : <text x="60" y="58" textAnchor="middle" fontSize="34" fontWeight="800" fontFamily="Georgia, 'Times New Roman', serif" fill={INK}>{g?.title.slice(0, 1) ?? "?"}</text>}
  </svg>;
}
