// Arise Arcade's covers (Dec 20, 2026). The owner asked for covers that "show the games, nothing too ai", saw five
// styles and picked 4, the Poster, with "made by arise" in small letters: the game's name big and bold on its color,
// with the game itself (its board, cards, dice or a real question) sliding in from the corner, mid-play.
// Plain SVG markup for a 400 × 300 view (client/src/components/arcade-hub/HubCover.tsx draws it), so they are sharp at
// any size, weigh nothing and need no pictures.
import { GAME_INFO as ARCADE_INFO } from "./catalog";
import { HAVEN_CITY } from "./hubArcade";
import { ROAD_GAME_INFO } from "./roadTrip";
import { ADVENTURE_INFO } from "./adventure";

/** The arcade's games, the hubs' open worlds, the action games and the Road trip games. */
const GAME_INFO = { ...ARCADE_INFO, [HAVEN_CITY.id]: HAVEN_CITY, ...ADVENTURE_INFO, ...ROAD_GAME_INFO };

const INK = "#1d1d1f";
const FONT = "system-ui, -apple-system, 'Segoe UI', Inter, Roboto, sans-serif";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

type Scene = { w: number; h: number; draw: () => string };

/* ---------- pieces ---------- */
const disc = (x: number, y: number, r: number, fill: string, stroke = INK) => `<circle cx="${x}" cy="${y + 1.6}" r="${r}" fill="rgba(0,0,0,.22)"/><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
const card = (x: number, y: number, rot: number, rank: string, suit: string, red: boolean) => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-26" y="-37" width="52" height="74" rx="6" fill="#fff" stroke="${INK}" stroke-width="1.6"/><text x="-19" y="-20" font-family="${FONT}" font-size="14" font-weight="800" fill="${red ? "#d33b3b" : INK}">${rank}</text><text x="0" y="12" text-anchor="middle" font-size="26" fill="${red ? "#d33b3b" : INK}">${suit}</text></g>`;
const cardBack = (x: number, y: number, rot: number, color = "#2f5bd3") => `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-26" y="-37" width="52" height="74" rx="6" fill="${color}" stroke="${INK}" stroke-width="1.6"/><rect x="-20" y="-31" width="40" height="62" rx="3" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/><path d="M-20 -10 L20 -31 M-20 10 L20 -11 M-20 31 L20 10" stroke="rgba(255,255,255,.55)" stroke-width="1.5"/></g>`;
const letterTile = (x: number, y: number, ch: string, fill = "#fff", ink = INK, size = 40) => `<rect x="${x}" y="${y + 2}" width="${size}" height="${size + 2}" rx="6" fill="rgba(0,0,0,.18)"/><rect x="${x}" y="${y}" width="${size}" height="${size + 2}" rx="6" fill="${fill}" stroke="${INK}" stroke-width="1.8"/><text x="${x + size / 2}" y="${y + size * 0.74}" text-anchor="middle" font-family="${FONT}" font-size="${size * 0.6}" font-weight="900" fill="${ink}">${esc(ch)}</text>`;
const die = (x: number, y: number, n: number, rot: number) => {
  const pips: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  return `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-34" y="-30" width="68" height="68" rx="14" fill="rgba(0,0,0,.2)"/><rect x="-34" y="-34" width="68" height="68" rx="14" fill="#fff" stroke="${INK}" stroke-width="2"/>${pips[n].map(([a, b]) => `<circle cx="${a * 17}" cy="${b * 17}" r="6" fill="${INK}"/>`).join("")}</g>`;
};

/* ---------- a question, as the learning games show it ---------- */
function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    if ((line + " " + w).trim().length > max && line) { out.push(line); line = w; } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}
function quiz(q: string, options: string[], correct: string, accent: string): Scene {
  return { w: 280, h: 214, draw: () => {
    const lines = wrap(q, 26);
    const big = lines.length === 1 && q.length <= 14;
    let s = `<rect width="280" height="214" rx="16" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;
    s += `<text x="16" y="24" font-family="${FONT}" font-size="12" font-weight="800" fill="${INK}">You 3</text><text x="264" y="24" text-anchor="end" font-family="${FONT}" font-size="12" font-weight="800" fill="#8a8a94">2 Computer</text>`;
    s += `<rect x="16" y="32" width="248" height="6" rx="3" fill="#eee"/><rect x="16" y="32" width="160" height="6" rx="3" fill="${accent}"/>`;
    s += big ? `<text x="140" y="90" text-anchor="middle" font-family="${FONT}" font-size="34" font-weight="900" fill="${INK}">${esc(q)}</text>`
      : lines.map((l, i) => `<text x="140" y="${(lines.length === 1 ? 82 : lines.length === 2 ? 70 : 62) + i * 20}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="800" fill="${INK}">${esc(l)}</text>`).join("");
    options.slice(0, 4).forEach((o, i) => {
      const x = 16 + (i % 2) * 128, y = 118 + Math.floor(i / 2) * 44, good = o === correct;
      const fs = o.length > 14 ? 11.5 : o.length > 10 ? 13 : 16;
      s += `<rect x="${x}" y="${y}" width="120" height="36" rx="10" fill="${good ? "#22a05a" : "#f3f3f5"}" stroke="${good ? "#167a42" : "#d9d9de"}" stroke-width="1.5"/><text x="${x + 60}" y="${y + 23}" text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="${good ? "#fff" : INK}">${esc(o)}</text>`;
    });
    return s;
  } };
}

/* ---------- every game, mid-play ---------- */
const BOARD: Record<string, Scene> = {
  haven_city: { w: 300, h: 230, draw: () => {
    const towers = [[0, 44, 46, "#7dd3fc"], [50, 12, 40, "#fde68a"], [96, 30, 52, "#c4b5fd"], [154, 4, 42, "#fca5a5"], [202, 36, 48, "#86efac"], [254, 22, 46, "#fdba74"]] as const;
    let t = `<rect width="300" height="230" rx="16" fill="#1e3a5f" stroke="${INK}" stroke-width="1.6"/>`;
    t += towers.map(([x, y, w, c]) => `<rect x="${x + 4}" y="${y}" width="${w - 6}" height="${112 - y}" fill="${c}" stroke="${INK}" stroke-width="1.5"/>` + Array.from({ length: Math.floor((100 - y) / 20) }, (_, r) => `<rect x="${x + 11}" y="${y + 9 + r * 20}" width="${w - 20}" height="8" rx="2" fill="rgba(255,255,255,.75)"/>`).join("")).join("");
    t += `<rect x="1" y="112" width="298" height="117" rx="0" fill="#3f4655"/><path d="M0 142 H300" stroke="#fde047" stroke-width="4" stroke-dasharray="22 16"/>`;
    t += `<g transform="translate(54 104)"><rect x="0" y="12" width="104" height="30" rx="10" fill="#ef4444" stroke="${INK}" stroke-width="1.8"/><path d="M20 12 L34 -6 H72 L88 12 Z" fill="#fca5a5" stroke="${INK}" stroke-width="1.8"/><path d="M38 -2 H54 V12 H30 Z M58 -2 H70 L80 12 H58 Z" fill="#bae6fd"/>${disc(24, 44, 10, "#1d1d1f", INK)}${disc(82, 44, 10, "#1d1d1f", INK)}</g>`;
    t += `<path d="M196 112 l7 15 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2 z" fill="#facc15" stroke="${INK}" stroke-width="1.6"/>`;
    return t;
  } },
  // Fourfall (Connect Four): yellow has four on the diagonal.
  four: { w: 280, h: 240, draw: () => {
    const rows = [".......", ".......", "...Y...", "..YR...", ".YRR.Y.", "YRRYRY."];
    let s = `<rect width="280" height="240" rx="18" fill="#2f5bd3"/>`;
    rows.forEach((row, r) => [...row].forEach((ch, c) => { s += `<circle cx="${20 + c * 40}" cy="${20 + r * 40}" r="14.5" fill="${ch === "Y" ? "#f2b705" : ch === "R" ? "#e5484d" : "#fff"}"/>`; }));
    return s;
  } },
  // Kingmaker (Checkers): a game well under way, with a red king.
  checkers: { w: 256, h: 256, draw: () => {
    let s = "";
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) s += `<rect x="${c * 32}" y="${r * 32}" width="32" height="32" fill="${(r + c) % 2 ? "#7f9c80" : "#ebe6da"}"/>`;
    const p = (c: number, r: number, red: boolean, king = false) => disc(16 + c * 32, 16 + r * 32, 12.5, red ? "#d8433b" : "#2b2a30") + `<circle cx="${16 + c * 32}" cy="${16 + r * 32}" r="8" fill="none" stroke="${red ? "#f08a84" : "#55545c"}" stroke-width="1.5"/>` + (king ? `<path d="M${9 + c * 32} ${20 + r * 32} l1.5-7 3.5 3.5 2-5 2 5 3.5-3.5 1.5 7z" fill="#ffd34d" stroke="${INK}" stroke-width="1"/>` : "");
    [[0, 5], [2, 5], [1, 6], [5, 6], [2, 7], [3, 4], [7, 6]].forEach(([c, r]) => s += p(c, r, true));
    s += p(1, 2, true, true);
    [[1, 0], [5, 0], [2, 1], [6, 1], [3, 2], [4, 3], [0, 3], [7, 2]].forEach(([c, r]) => s += p(c, r, false));
    return `${s}<rect width="256" height="256" fill="none" stroke="${INK}" stroke-width="2"/>`;
  } },
  // Eclipse (Reversi).
  reversi: { w: 256, h: 256, draw: () => {
    const rows = ["........", "...W....", "..WWBW..", "..BBBW..", "..WBWB..", "...WB...", "....W...", "........"];
    let s = `<rect width="256" height="256" rx="6" fill="#2e7b55"/>`;
    for (let i = 1; i < 8; i++) s += `<line x1="${i * 32}" y1="0" x2="${i * 32}" y2="256" stroke="#25684a" stroke-width="1.4"/><line x1="0" y1="${i * 32}" x2="256" y2="${i * 32}" stroke="#25684a" stroke-width="1.4"/>`;
    rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== ".") s += `<circle cx="${16 + c * 32}" cy="${17.5 + r * 32}" r="12.5" fill="rgba(0,0,0,.25)"/><circle cx="${16 + c * 32}" cy="${16 + r * 32}" r="12.5" fill="${ch === "W" ? "#f7f7f2" : INK}"/>`; }));
    return s;
  } },
  // Stone Harvest (Mancala): pits and stores full of stones.
  mancala: { w: 320, h: 130, draw: () => {
    const cols = ["#e8eefc", "#7dd3fc", "#f9a8d4", "#fde68a", "#86efac", "#c4b5fd"];
    let k = 7; const rnd = () => ((k = (k * 9301 + 49297) % 233280) / 233280);
    const stones = (cx: number, cy: number, n: number, rx: number, ry: number) => { let s = ""; for (let i = 0; i < n; i++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()); s += `<circle cx="${(cx + Math.cos(a) * d * rx).toFixed(1)}" cy="${(cy + Math.sin(a) * d * ry).toFixed(1)}" r="4.2" fill="${cols[i % cols.length]}" stroke="rgba(0,0,0,.35)" stroke-width=".8"/>`; } return s; };
    let s = `<rect width="320" height="130" rx="62" fill="#b77a43"/><rect x="4" y="4" width="312" height="122" rx="58" fill="none" stroke="#8f5b2c" stroke-width="2"/>`;
    s += `<ellipse cx="34" cy="65" rx="20" ry="48" fill="#7a4a22"/><ellipse cx="286" cy="65" rx="20" ry="48" fill="#7a4a22"/>` + stones(34, 65, 9, 11, 36) + stones(286, 65, 13, 11, 36);
    const top = [3, 5, 0, 4, 2, 6], bot = [4, 1, 6, 0, 5, 3];
    for (let i = 0; i < 6; i++) { const x = 80 + i * 32; s += `<circle cx="${x}" cy="38" r="14" fill="#7a4a22"/><circle cx="${x}" cy="92" r="14" fill="#7a4a22"/>` + stones(x, 38, top[i], 7, 7) + stones(x, 92, bot[i], 7, 7); }
    return s;
  } },
  // Gridlock (Dots & Boxes): lines drawn, a few boxes claimed.
  dots: { w: 230, h: 180, draw: () => {
    const X = (c: number) => 15 + c * 50, Y = (r: number) => 15 + r * 50;
    let s = `<rect width="230" height="180" rx="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`;
    const boxes: [number, number, string][] = [[0, 0, "#7c3aed"], [1, 0, "#7c3aed"], [0, 1, "#f97316"], [3, 2, "#f97316"]];
    boxes.forEach(([c, r, col]) => s += `<rect x="${X(c)}" y="${Y(r)}" width="50" height="50" fill="${col}" opacity=".28"/><text x="${X(c) + 25}" y="${Y(r) + 33}" text-anchor="middle" font-family="${FONT}" font-size="20" font-weight="900" fill="${col}">${col === "#7c3aed" ? "Y" : "C"}</text>`);
    const h: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [3, 1], [0, 2], [3, 2], [3, 3], [2, 2]];
    const v: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [3, 2], [4, 2], [4, 1], [2, 2]];
    h.forEach(([c, r]) => s += `<line x1="${X(c)}" y1="${Y(r)}" x2="${X(c + 1)}" y2="${Y(r)}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`);
    v.forEach(([c, r]) => s += `<line x1="${X(c)}" y1="${Y(r)}" x2="${X(c)}" y2="${Y(r + 1)}" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) s += `<circle cx="${X(c)}" cy="${Y(r)}" r="5" fill="${INK}"/>`;
    return s;
  } },
  // Fivefold (Five in a Row): stones on the lines, black one away from five.
  gomoku: { w: 240, h: 240, draw: () => {
    let s = `<rect width="240" height="240" rx="8" fill="#e4b96a"/>`;
    for (let i = 0; i < 9; i++) s += `<line x1="${20 + i * 25}" y1="20" x2="${20 + i * 25}" y2="220" stroke="#8a6326" stroke-width="1.4"/><line x1="20" y1="${20 + i * 25}" x2="220" y2="${20 + i * 25}" stroke="#8a6326" stroke-width="1.4"/>`;
    const st = (c: number, r: number, b: boolean) => `<circle cx="${20 + c * 25}" cy="${21.5 + r * 25}" r="10.5" fill="rgba(0,0,0,.25)"/><circle cx="${20 + c * 25}" cy="${20 + r * 25}" r="10.5" fill="${b ? INK : "#f7f7f2"}"/>`;
    [[2, 6], [3, 5], [4, 4], [5, 3], [3, 3], [5, 5], [6, 4]].forEach(([c, r]) => s += st(c, r, true));
    [[6, 2], [4, 3], [4, 5], [2, 4], [5, 4], [3, 4], [7, 5]].forEach(([c, r]) => s += st(c, r, false));
    return s;
  } },
  // Crossfire (Tic-Tac-Toe).
  tictactoe: { w: 180, h: 180, draw: () => `<rect width="180" height="180" rx="14" fill="#fff" stroke="${INK}" stroke-width="1.6"/><g fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"><path d="M64 18v144M116 18v144M18 64h144M18 116h144"/></g>`
    + [[0, 0], [1, 1], [2, 0]].map(([c, r]) => `<path d="M${24 + c * 52} ${24 + r * 52}l28 28M${52 + c * 52} ${24 + r * 52}l-28 28" stroke="#e5484d" stroke-width="7" stroke-linecap="round"/>`).join("")
    + [[1, 0], [0, 2]].map(([c, r]) => `<circle cx="${38 + c * 52}" cy="${38 + r * 52}" r="15" fill="none" stroke="#2f5bd3" stroke-width="7"/>`).join("") },
  // Colossus (Gobble Tac Toe): big cups swallow little ones.
  gobble: { w: 190, h: 190, draw: () => {
    let s = `<rect width="190" height="190" rx="14" fill="#fff" stroke="${INK}" stroke-width="1.6"/><g stroke="${INK}" stroke-width="4" stroke-linecap="round"><path d="M68 16v158M122 16v158M16 68h158M16 122h158"/></g>`;
    const cup = (c: number, r: number, size: number, col: string) => { const x = 41 + c * 54, y = 41 + r * 54; return `<circle cx="${x}" cy="${y + 2}" r="${size}" fill="rgba(0,0,0,.2)"/><circle cx="${x}" cy="${y}" r="${size}" fill="${col}" stroke="${INK}" stroke-width="1.8"/><circle cx="${x}" cy="${y}" r="${size * 0.55}" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/>`; };
    return s + cup(0, 0, 22, "#ec4899") + cup(1, 1, 15, "#2f5bd3") + cup(2, 2, 22, "#ec4899") + cup(2, 0, 10, "#2f5bd3") + cup(0, 2, 15, "#2f5bd3") + cup(1, 0, 10, "#ec4899");
  } },
  // Showdown (Rock Paper Scissors): paper covers rock.
  rps: { w: 280, h: 160, draw: () => `<rect width="280" height="160" rx="16" fill="#fff" stroke="${INK}" stroke-width="1.6"/>`
    + `<g transform="translate(70 82) rotate(-8)"><rect x="-36" y="-46" width="72" height="92" rx="4" fill="#fdfdfb" stroke="${INK}" stroke-width="2"/><path d="M-24 -28h48M-24 -14h48M-24 0h48M-24 14h36M-24 28h40" stroke="#9fb2d9" stroke-width="2"/></g>`
    + `<text x="140" y="92" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="900" fill="${INK}">vs</text>`
    + `<g transform="translate(212 86)"><path d="M-40 10 C-44 -18 -20 -38 6 -34 C30 -32 46 -12 40 12 C36 30 10 40 -12 36 C-30 34 -38 24 -40 10z" fill="#9ca3af" stroke="${INK}" stroke-width="2"/><path d="M-18 -16 c8-4 16-2 20 4M10 6c6 2 10 6 12 12" fill="none" stroke="#6b7280" stroke-width="2.5" stroke-linecap="round"/></g>` },
  // Mindvault (Memory Match): two cards turned over, a match.
  memory: { w: 250, h: 190, draw: () => {
    let s = "";
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const x = 4 + c * 61, y = 4 + r * 62, up = (r === 0 && c === 1) || (r === 2 && c === 2), done = r === 1 && (c === 0 || c === 3);
      s += `<rect x="${x}" y="${y + 2}" width="54" height="54" rx="8" fill="rgba(0,0,0,.18)"/>`;
      if (up || done) s += `<rect x="${x}" y="${y}" width="54" height="54" rx="8" fill="#fff" stroke="${INK}" stroke-width="1.6" opacity="${done ? 0.55 : 1}"/>` + (up ? `<path d="M${x + 27} ${y + 10} l6 12 13 2 -9 9 2 13 -12-6 -12 6 2-13 -9-9 13-2z" fill="#f2b705" stroke="${INK}" stroke-width="1.4"/>` : `<circle cx="${x + 27}" cy="${y + 27}" r="13" fill="#14b8a6" stroke="${INK}" stroke-width="1.4" opacity=".6"/>`);
      else s += `<rect x="${x}" y="${y}" width="54" height="54" rx="8" fill="#14b8a6" stroke="${INK}" stroke-width="1.6"/><path d="M${x + 12} ${y + 27}h30M${x + 27} ${y + 12}v30" stroke="rgba(255,255,255,.45)" stroke-width="3" stroke-linecap="round"/>`;
    }
    return s;
  } },
  // Nine Realms (Ultimate Tic-Tac-Toe): a board of boards, one already won.
  ultimate: { w: 240, h: 240, draw: () => {
    let s = `<rect width="240" height="240" rx="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/><g stroke="${INK}" stroke-width="4" stroke-linecap="round"><path d="M80 10v220M160 10v220M10 80h220M10 160h220"/></g>`;
    for (let R = 0; R < 3; R++) for (let C = 0; C < 3; C++) {
      const ox = 10 + C * 80, oy = 10 + R * 80;
      s += `<g stroke="#b9b9c4" stroke-width="1.5"><path d="M${ox + 26} ${oy + 8}v44M${ox + 44} ${oy + 8}v44M${ox + 8} ${oy + 26}h44M${ox + 8} ${oy + 44}h44"/></g>`;
      const marks = ["X.O", ".O.", "X..", "O.X", "XXX", ".O.", "..O", "O.X", "X.."][R * 3 + C];
      [...marks].forEach((m, i) => { const x = ox + 17 + i * 18, y = oy + 17 + ((R + C + i) % 3) * 18; if (m === "X") s += `<path d="M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10" stroke="#e5484d" stroke-width="2.6" stroke-linecap="round"/>`; else if (m === "O") s += `<circle cx="${x}" cy="${y}" r="5.5" fill="none" stroke="#6366f1" stroke-width="2.6"/>`; });
    }
    return s + `<path d="M98 98l44 44M142 98l-44 44" stroke="#e5484d" stroke-width="10" stroke-linecap="round" opacity=".9"/>`;
  } },
  // Iron Tide (Sea Battle): ships, hits and misses.
  seabattle: { w: 240, h: 240, draw: () => {
    let s = `<rect width="240" height="240" rx="6" fill="#0b4f8a"/>`;
    for (let i = 1; i < 10; i++) s += `<line x1="${i * 24}" y1="0" x2="${i * 24}" y2="240" stroke="#1f6fb3" stroke-width="1"/><line x1="0" y1="${i * 24}" x2="240" y2="${i * 24}" stroke="#1f6fb3" stroke-width="1"/>`;
    const ship = (c: number, r: number, len: number, v: boolean) => `<rect x="${c * 24 + 3}" y="${r * 24 + 3}" width="${v ? 18 : len * 24 - 6}" height="${v ? len * 24 - 6 : 18}" rx="9" fill="#9aa7b4" stroke="#53606d" stroke-width="1.5"/>`;
    s += ship(1, 1, 4, false) + ship(7, 3, 4, true) + ship(2, 8, 3, false) + ship(0, 4, 2, true);
    const hit = (c: number, r: number) => `<circle cx="${12 + c * 24}" cy="${12 + r * 24}" r="8" fill="#e5484d" stroke="#fff" stroke-width="1.5"/><path d="M${8 + c * 24} ${8 + r * 24}l8 8M${16 + c * 24} ${8 + r * 24}l-8 8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`;
    const miss = (c: number, r: number) => `<circle cx="${12 + c * 24}" cy="${12 + r * 24}" r="4" fill="none" stroke="#cfe6ff" stroke-width="2"/>`;
    [[2, 1], [3, 1], [7, 5], [0, 5]].forEach(([c, r]) => s += hit(c, r));
    [[6, 0], [3, 3], [5, 6], [8, 7], [4, 4], [1, 7], [9, 2]].forEach(([c, r]) => s += miss(c, r));
    return s;
  } },
  // Cipher (Code Breaker): guesses of four colors, with the clue pegs beside them.
  codebreaker: { w: 210, h: 230, draw: () => {
    const C = ["#e5484d", "#2f5bd3", "#f2b705", "#16a34a", "#a855f7", "#f97316"];
    const rows = [[0, 1, 2, 3], [1, 0, 4, 2], [1, 4, 0, 5], [1, 4, 2, 0]];
    const clues = [[1, 2, 0, 0], [2, 1, 1, 0], [2, 2, 1, 0], [2, 2, 2, 2]];
    let s = `<rect width="210" height="230" rx="14" fill="#7a5233"/><rect x="8" y="8" width="194" height="214" rx="10" fill="#946640"/>`;
    rows.forEach((row, r) => {
      const y = 36 + r * 52;
      row.forEach((c, i) => s += disc(30 + i * 34, y, 12, C[c]));
      clues[r].forEach((k, i) => s += `<circle cx="${170 + (i % 2) * 14}" cy="${y - 7 + Math.floor(i / 2) * 14}" r="4.5" fill="${k === 2 ? INK : k === 1 ? "#fff" : "#6e4a2b"}" stroke="${INK}" stroke-width="1"/>`);
    });
    return s;
  } },
  // Monolith (Last Stone): rows of stones; take any from one row, don't take the last.
  nim: { w: 260, h: 180, draw: () => {
    let s = `<rect width="260" height="180" rx="16" fill="#e7e5df" stroke="${INK}" stroke-width="1.6"/>`;
    [1, 3, 4, 6].forEach((n, r) => { for (let i = 0; i < n; i++) { const x = 130 - (n - 1) * 17 + i * 34, y = 30 + r * 40, gone = r === 3 && i >= 4; s += gone ? `<ellipse cx="${x}" cy="${y}" rx="13" ry="10" fill="none" stroke="#a8a49a" stroke-width="1.5" stroke-dasharray="3 3"/>` : `<ellipse cx="${x}" cy="${y + 2}" rx="13" ry="10" fill="rgba(0,0,0,.2)"/><ellipse cx="${x}" cy="${y}" rx="13" ry="10" fill="#64748b" stroke="${INK}" stroke-width="1.5"/><ellipse cx="${x - 4}" cy="${y - 3}" rx="4" ry="2.5" fill="rgba(255,255,255,.35)"/>`; } });
    return s;
  } },
  // Arcane Fifteen (the sliding puzzle): one square left to slide.
  fifteen: { w: 210, h: 210, draw: () => {
    const order = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15];
    let s = `<rect width="210" height="210" rx="14" fill="#3b2a4a"/>`;
    order.forEach((n, i) => { if (!n) return; const x = 9 + (i % 4) * 49, y = 9 + Math.floor(i / 4) * 49; s += `<rect x="${x}" y="${y + 2}" width="45" height="45" rx="8" fill="rgba(0,0,0,.3)"/><rect x="${x}" y="${y}" width="45" height="45" rx="8" fill="${n % 2 ? "#f5d0fe" : "#fff"}" stroke="${INK}" stroke-width="1.4"/><text x="${x + 22.5}" y="${y + 30}" text-anchor="middle" font-family="${FONT}" font-size="19" font-weight="900" fill="${INK}">${n}</text>`; });
    return s;
  } },
  // Wildcard (Crazy Eights): the pile, the deck and your hand.
  eights: { w: 300, h: 230, draw: () => cardBack(70, 70, -8) + card(150, 66, -6, "9", "♥", true) + card(158, 62, 7, "8", "♥", true)
    + [["3", "♠", false], ["K", "♦", true], ["8", "♣", false], ["5", "♥", true], ["J", "♠", false]].map(([r, su, red], i) => card(150 + (i - 2) * 34, 176 + Math.abs(i - 2) * 5 - (i === 2 ? 14 : 0), -24 + i * 12, r as string, su as string, red as boolean)).join("") },
  // Kraken (Go Fish): the pond of face-down cards and a pair laid down.
  gofish: { w: 300, h: 220, draw: () => `<ellipse cx="150" cy="88" rx="140" ry="78" fill="#1e6fbf" opacity=".9"/>`
    + [[90, 70, -20], [130, 52, 15], [175, 66, -8], [210, 100, 24], [120, 110, 40], [165, 118, -30]].map(([x, y, r]) => cardBack(x, y, r, "#0f3f7a")).join("")
    + card(118, 176, -8, "7", "♣", false) + card(160, 178, 6, "7", "♥", true) },
  // Boar Rush (Pig): two dice and the turn so far.
  pig: { w: 260, h: 170, draw: () => `<rect width="260" height="170" rx="16" fill="#fff" stroke="${INK}" stroke-width="1.6"/>` + die(78, 78, 5, -10) + die(176, 82, 3, 12)
    + `<rect x="80" y="134" width="100" height="26" rx="13" fill="${INK}"/><text x="130" y="152" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="800" fill="#fff">Turn: 8</text>` },
  // Runeseeker (Word Tiles): the real word among the scrambles.
  word_tiles: { w: 190, h: 150, draw: () => ["NERU", "RUNE", "UNER"].map((w, r) => [...w].map((ch, c) => letterTile(4 + c * 46, 2 + r * 50, ch, r === 1 ? "#6aaa64" : "#fff", r === 1 ? "#fff" : INK)).join("")).join("") },
  // Lifeline (Word Rescue): the word half found, letters used.
  word_rescue: { w: 280, h: 170, draw: () => {
    let s = `<rect width="280" height="170" rx="16" fill="#fff" stroke="${INK}" stroke-width="1.6"/><text x="16" y="26" font-family="${FONT}" font-size="12" font-weight="800" fill="#6b7280">Hint: you climb it</text>`;
    [..."LADDER"].forEach((ch, i) => { const shown = "LAER".includes(ch) && !(ch === "D"); s += shown ? letterTile(18 + i * 42, 44, ch, "#fff", INK, 36) : `<line x1="${22 + i * 42}" y1="86" x2="${50 + i * 42}" y2="86" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`; });
    [..."QWERTYUIO"].forEach((ch, i) => { const used = "ERTUIO".includes(ch); s += `<rect x="${16 + i * 28}" y="112" width="24" height="30" rx="5" fill="${used ? "#e5e7eb" : "#f9fafb"}" stroke="#d1d5db"/><text x="${28 + i * 28}" y="132" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="800" fill="${used ? "#9ca3af" : INK}">${ch}</text>`; });
    for (let i = 0; i < 5; i++) s += `<circle cx="${204 + i * 14}" cy="22" r="5" fill="${i < 3 ? "#ef4444" : "#e5e7eb"}"/>`;
    return s;
  } },
};

/** The learning and word games: a real question, the way the game asks it, with the right answer picked. */
const QUIZ: Record<string, [string, string[], string]> = {
  math_duel: ["8 × 11 = ?", ["93", "90", "98", "88"], "88"],
  synonym_sprint: ["Which word means the OPPOSITE of SHALLOW?", ["Low", "Deep", "Wet", "Narrow"], "Deep"],
  pattern_power: ["4, 12, 36, 108, ?", ["323", "324", "320", "325"], "324"],
  sentence_fix: ["Pick the sentence written correctly.", ["my dog is fast!", "My dog is fast!", "My dog is fast", "My Dog is fast!"], "My dog is fast!"],
  fact_dash: ["Which bird cannot fly?", ["Parrot", "Ostrich", "Robin", "Eagle"], "Ostrich"],
  spelling: ["Which word is spelled correctly?", ["freind", "friend", "frend", "friand"], "friend"],
  geography: ["Which continent is Kenya in?", ["Africa", "Asia", "Europe", "S. America"], "Africa"],
  letter_forge: ["Tiles: F R I E N D S. Which word uses the most?", ["FIND", "RED", "RIDE", "FRIEND"], "FRIEND"],
  context_clues: ["The trail was STEEP, so we climbed slowly. STEEP means…", ["muddy", "sharply sloped", "flat", "short"], "sharply sloped"],
  roots_affixes: ["The root GEO means…", ["earth", "write", "life", "light"], "earth"],
  syllable_smash: ["How many syllables in BASKETBALL?", ["1", "2", "3", "4"], "3"],
  parts_speech: ["In 'Dogs bark loudly,' BARK is a…", ["verb", "noun", "pronoun", "adjective"], "verb"],
  figurative_language: ["'As cold as ice.' This is a…", ["metaphor", "simile", "idiom", "hyperbole"], "simile"],
  reading_detective: ["Dark clouds filled the sky. Kai packed an umbrella. Why?", ["It may rain", "It's midnight", "It's snowing", "He'll swim"], "It may rain"],
  sequence_story: ["Draft → revise → edit → ?", ["brainstorm", "publish", "erase it", "skip"], "publish"],
  analogy_arena: ["Finger is to HAND as toe is to…", ["foot", "leg", "head", "arm"], "foot"],
  homophone_hunt: ["___ going to the park.", ["There", "Their", "They're", "Thair"], "They're"],
  multiplication_mayhem: ["5 × 12 = ?", ["72", "65", "60", "55"], "60"],
  fraction_frenzy: ["Which fraction is closest to 1?", ["1/8", "3/8", "7/8", "2/8"], "7/8"],
  decimal_dash: ["$1.50 + $0.25 = ?", ["$1.55", "$2.75", "$1.75", "$1.25"], "$1.75"],
  geometry_grid: ["A shape with 8 sides is an…", ["octagon", "triangle", "pentagon", "hexagon"], "octagon"],
  money_math: ["Four quarters equal…", ["$1.00", "$0.40", "$4.00", "$0.25"], "$1.00"],
  time_trial: ["45 minutes after 6:10 is…", ["6:45", "7:05", "6:55", "5:55"], "6:55"],
  estimation_station: ["About how much is 398 ÷ 4?", ["10", "40", "100", "200"], "100"],
  science_lab: ["Which simple machine is a ramp?", ["pulley", "inclined plane", "lever", "wheel"], "inclined plane"],
  states_capitals: ["Capital of Texas?", ["San Antonio", "Dallas", "Austin", "Houston"], "Austin"],
  history_hustle: ["The Civil War ended in…", ["1865", "1776", "1918", "1945"], "1865"],
};

/** Every game's scene, mid-play. */
/* ---------- the Road trip games (Dec 21, 2026): a question being read aloud in the car, mid-game ---------- */
function voiceCard(said: string, answer: string, accent: string, scores = "Maya 7 · Jordan 4"): Scene {
  return { w: 280, h: 214, draw: () => {
    const lines = wrap(said, 27);
    let s = `<rect width="280" height="214" rx="16" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`;
    s += `<g transform="translate(16 14)"><rect width="30" height="30" rx="9" fill="${accent}"/><path d="M9 12h4l5-4v14l-5-4H9z" fill="#fff"/><path d="M21 11c2 2 2 6 0 8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></g>`;
    s += `<text x="54" y="34" font-family="${FONT}" font-size="12" font-weight="800" fill="#8a8a94">${esc(scores)}</text>`;
    s += lines.map((l, i) => `<text x="18" y="${74 + i * 21}" font-family="${FONT}" font-size="16" font-weight="800" fill="${INK}">${esc(l)}</text>`).join("");
    const bars = [10, 22, 14, 30, 18, 26, 12, 20, 8];
    s += bars.map((h, i) => `<rect x="${22 + i * 9}" y="${176 - h / 2}" width="5" height="${h}" rx="2.5" fill="${accent}"/>`).join("");
    s += `<rect x="116" y="158" width="148" height="36" rx="18" fill="#22a05a" stroke="#167a42" stroke-width="1.5"/><text x="190" y="181" text-anchor="middle" font-family="${FONT}" font-size="${answer.length > 13 ? 12.5 : 15}" font-weight="800" fill="#fff">${esc(answer)}</text>`;
    return s;
  } };
}
const ROAD: Record<string, Scene> = {
  road_mix: voiceCard("Clue one: a 1975 summer movie that made people afraid of the ocean.", "Jaws! +3", "#4f46e5"),
  road_songs: voiceCard("Clue two: it's the first rap song to win the Oscar for Best Original Song.", "Lose Yourself", "#db2777"),
  road_lyrics: voiceCard("Finish the line: take me out to the ball game, take me out with the…", "crowd!", "#ea580c", "Sing-along · 6 in a row"),
  road_movies: voiceCard("Clue one: a 1985 comedy about a teenager stuck in 1955.", "Back to the Future", "#0f766e"),
  road_people: voiceCard("Who am I? I commanded Apollo 11.", "Neil Armstrong", "#7c3aed"),
  road_history: voiceCard("Juneteenth marks the day news of freedom reached which state?", "Texas", "#b45309"),
  road_facts: voiceCard("Fact or fiction? Octopuses have three hearts.", "Fact!", "#0284c7"),
  road_roadside: { w: 300, h: 230, draw: () => {
    let t = `<rect width="300" height="230" rx="16" fill="#d9f0dc" stroke="${INK}" stroke-width="1.6"/>`;
    t += `<path d="M0 60 C 70 40, 110 110, 180 90 S 280 40, 300 70" stroke="#7cc4e8" stroke-width="14" fill="none"/>`;
    t += `<path d="M40 230 C 80 170, 120 150, 160 120 S 230 60, 270 0" stroke="#3f4655" stroke-width="30" fill="none" stroke-linecap="round"/><path d="M40 230 C 80 170, 120 150, 160 120 S 230 60, 270 0" stroke="#fde047" stroke-width="3" stroke-dasharray="14 12" fill="none"/>`;
    t += `<g transform="translate(150 54)"><path d="M0 34 C -18 14, -16 -6, 0 -6 S 18 14, 0 34 Z" fill="#e5484d" stroke="${INK}" stroke-width="1.8"/><circle cx="0" cy="6" r="6" fill="#fff"/></g>`;
    t += `<g transform="translate(14 140)"><rect width="196" height="74" rx="12" fill="#fff" stroke="${INK}" stroke-width="1.6"/><text x="12" y="24" font-family="${FONT}" font-size="11" font-weight="800" fill="#166534">NOW PASSING</text><text x="12" y="44" font-family="${FONT}" font-size="15" font-weight="900" fill="${INK}">Selma, Alabama</text><text x="12" y="62" font-family="${FONT}" font-size="11.5" font-weight="700" fill="#5a5a63">The bridge where history marched</text></g>`;
    return t;
  } },
};

/* ---------- the action and adventure games (Dec 25, 2026): each one mid-play, in a screen ---------- */
const screen = (id: string, inner: string, sky: string) => `<defs><clipPath id="ac-${id}"><rect width="300" height="214" rx="16"/></clipPath></defs><rect width="300" height="214" rx="16" fill="${sky}"/><g clip-path="url(#ac-${id})">${inner}</g><rect width="300" height="214" rx="16" fill="none" stroke="${INK}" stroke-width="1.8"/>`;
const ACTION: Record<string, Scene> = {
  aurora_racers: { w: 300, h: 214, draw: () => screen("aurora_racers",
    // northern lights, a track curving away, two karts (yours drifting, sparks behind)
    `<path d="M0 40 C60 10 120 60 180 30 S280 20 300 36 L300 0 L0 0Z" fill="#3ee8b5" opacity=".35"/><path d="M0 62 C70 34 140 80 210 52 S290 46 300 58" stroke="#a78bfa" stroke-width="10" fill="none" opacity=".45"/>` +
    `<path d="M-20 214 C60 150 120 120 170 104 S250 84 320 86 L320 132 C250 128 200 140 160 158 S80 200 40 230Z" fill="#3a3f55" stroke="${INK}" stroke-width="1.6"/>` +
    `<path d="M10 214 C70 166 130 136 175 124 S260 106 320 108" stroke="#fde047" stroke-width="3" stroke-dasharray="12 10" fill="none"/>` +
    `<g transform="translate(212 92) scale(.62)"><rect x="-26" y="-12" width="52" height="24" rx="8" fill="#38bdf8" stroke="${INK}" stroke-width="2"/><circle cx="-16" cy="13" r="7" fill="${INK}"/><circle cx="16" cy="13" r="7" fill="${INK}"/><circle cx="0" cy="-16" r="8" fill="#fff" stroke="${INK}" stroke-width="2"/></g>` +
    `<g transform="translate(118 158) rotate(-14)"><rect x="-36" y="-16" width="72" height="32" rx="10" fill="#e11d48" stroke="${INK}" stroke-width="2.2"/><rect x="-10" y="-30" width="22" height="18" rx="9" fill="#fff" stroke="${INK}" stroke-width="2.2"/><circle cx="-22" cy="18" r="10" fill="${INK}"/><circle cx="22" cy="18" r="10" fill="${INK}"/><text x="0" y="6" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="900" fill="#fff">1</text></g>` +
    `<g fill="#fbbf24"><circle cx="66" cy="182" r="4"/><circle cx="54" cy="174" r="3"/><circle cx="72" cy="196" r="3.4"/><path d="M60 188 l-14 6 l12 -12z"/></g>` +
    `<rect x="14" y="14" width="92" height="28" rx="14" fill="rgba(0,0,0,.45)"/><text x="60" y="33" text-anchor="middle" font-family="${FONT}" font-size="14" font-weight="900" fill="#fff">LAP 2/3</text>`, "#0f1736") },
  prism_paintball: { w: 300, h: 214, draw: () => screen("prism_paintball",
    // an inflatable bunker, a forted tower, paint splats, the crosshair
    `<rect y="150" width="300" height="64" fill="#7cc36a"/><path d="M0 150 L300 150" stroke="${INK}" stroke-width="1.6"/>` +
    `<rect x="206" y="58" width="62" height="96" rx="8" fill="#fb923c" stroke="${INK}" stroke-width="2"/><path d="M206 84 h62 M206 112 h62" stroke="${INK}" stroke-width="1.4" opacity=".5"/>` +
    `<ellipse cx="96" cy="150" rx="70" ry="44" fill="#38bdf8" stroke="${INK}" stroke-width="2"/><path d="M40 132 C80 118 116 118 156 132" stroke="#fff" stroke-width="4" opacity=".6" fill="none"/>` +
    `<g fill="#ec4899" stroke="${INK}" stroke-width="1.4"><path d="M228 92 l8 -10 l4 10 l11 -4 l-6 10 l10 6 l-12 2 l2 12 l-9 -8 l-8 9 l0 -12 l-12 -2z"/></g>` +
    `<g fill="#facc15" stroke="${INK}" stroke-width="1.4"><path d="M84 128 l6 -9 l4 9 l10 -3 l-5 9 l9 5 l-11 2 l1 10 l-8 -7 l-7 8 l0 -10 l-10 -2z"/></g>` +
    `<g stroke="#fff" stroke-width="3" fill="none"><circle cx="236" cy="100" r="22"/><path d="M236 70 v14 M236 116 v14 M206 100 h14 M252 100 h14"/></g>` +
    `<rect x="14" y="14" width="118" height="28" rx="14" fill="rgba(0,0,0,.4)"/><circle cx="32" cy="28" r="7" fill="#22d3ee"/><text x="44" y="33" font-family="${FONT}" font-size="14" font-weight="900" fill="#fff">7 – 5</text><circle cx="114" cy="28" r="7" fill="#f472b6"/>`, "#bfe7ff") },
  skybound_sprint: { w: 300, h: 214, draw: () => screen("skybound_sprint",
    // floating islands, a glider mid-jump, gems in an arc
    `<g fill="#fff" opacity=".9"><ellipse cx="60" cy="40" rx="34" ry="12"/><ellipse cx="236" cy="30" rx="40" ry="13"/></g>` +
    `<path d="M10 150 h96 l-14 30 h-68z" fill="#8b5a2b" stroke="${INK}" stroke-width="2"/><rect x="10" y="140" width="96" height="14" rx="6" fill="#4ade80" stroke="${INK}" stroke-width="2"/>` +
    `<path d="M186 120 h104 l-16 34 h-72z" fill="#8b5a2b" stroke="${INK}" stroke-width="2"/><rect x="186" y="110" width="104" height="14" rx="6" fill="#4ade80" stroke="${INK}" stroke-width="2"/>` +
    `<g fill="#a78bfa" stroke="${INK}" stroke-width="1.4">${[[118, 108], [140, 92], [164, 86], [188, 90]].map(([x, y]) => `<path d="M${x} ${y - 8} l7 8 l-7 8 l-7 -8z"/>`).join("")}</g>` +
    `<g transform="translate(150 60)"><path d="M-40 0 C-20 -26 20 -26 40 0" fill="#f97316" stroke="${INK}" stroke-width="2"/><path d="M-40 0 L-6 34 M40 0 L6 34 M0 -20 L0 34" stroke="${INK}" stroke-width="1.4"/><circle cx="0" cy="40" r="9" fill="#fde68a" stroke="${INK}" stroke-width="2"/><rect x="-7" y="48" width="14" height="16" rx="5" fill="#2563eb" stroke="${INK}" stroke-width="2"/></g>` +
    `<rect x="14" y="174" width="96" height="26" rx="13" fill="rgba(0,0,0,.35)"/><text x="62" y="192" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="900" fill="#fff">◆ 24 · 1:08</text>`, "#7cc4ff") },
  twinlight_run: { w: 300, h: 214, draw: () => screen("twinlight_run",
    // half day, half night: the road runs through both, the runner mid-flip
    `<rect width="150" height="214" fill="#ffd89a"/><rect x="150" width="150" height="214" fill="#2a2468"/><circle cx="70" cy="46" r="20" fill="#fff4c2" stroke="${INK}" stroke-width="1.6"/><path d="M236 34 a18 18 0 1 0 14 28 a14 14 0 1 1 -14 -28z" fill="#e9e6ff"/>` +
    `<g fill="#fff">${[[184, 30], [270, 70], [210, 84], [282, 22]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join("")}</g>` +
    `<path d="M150 214 L118 120 L182 120 Z" fill="${INK}" opacity=".15"/><path d="M60 214 L136 112 L164 112 L240 214Z" fill="#e8e3ff" stroke="${INK}" stroke-width="2"/><path d="M150 214 V112" stroke="${INK}" stroke-width="2" stroke-dasharray="8 8"/>` +
    `<rect x="108" y="150" width="26" height="20" rx="4" fill="#f59e0b" stroke="${INK}" stroke-width="1.8"/><rect x="168" y="132" width="24" height="18" rx="4" fill="#8b5cf6" stroke="${INK}" stroke-width="1.8"/>` +
    `<g transform="translate(150 168) rotate(-12)"><circle cx="0" cy="-30" r="9" fill="#fde68a" stroke="${INK}" stroke-width="2"/><path d="M0 -20 L0 0 M0 -14 L-12 -4 M0 -14 L12 -22 M0 0 L-10 14 M0 0 L12 10" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>` +
    `<text x="286" y="200" text-anchor="end" font-family="${FONT}" font-size="14" font-weight="900" fill="#fff">1,284 m</text>`, "#ffd89a") },
  chime_of_aoren: { w: 300, h: 214, draw: () => screen("chime_of_aoren",
    // the great bell, an apprentice with a mallet, a tone ringing out, a dialogue box
    `<path d="M0 150 C80 130 200 140 300 124 L300 214 L0 214Z" fill="#3b2f5c"/><g fill="#ffd1e3" opacity=".7">${[[30, 30], [90, 60], [250, 40], [200, 80], [140, 24]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2"/>`).join("")}</g>` +
    `<g transform="translate(206 42)"><rect x="-6" y="-14" width="12" height="14" fill="#8a6a3a" stroke="${INK}" stroke-width="1.6"/><path d="M-34 60 C-34 20 -24 0 0 0 S34 20 34 60 Z" fill="#ffcf7a" stroke="${INK}" stroke-width="2"/><rect x="-40" y="58" width="80" height="10" rx="5" fill="#e0a64a" stroke="${INK}" stroke-width="2"/></g>` +
    `<g fill="none" stroke="#ffcf7a" stroke-width="3" opacity=".8"><path d="M250 64 a20 20 0 0 1 0 40"/><path d="M262 54 a32 32 0 0 1 0 60"/></g>` +
    `<g transform="translate(92 112)"><circle cx="0" cy="-22" r="13" fill="#fde2c8" stroke="${INK}" stroke-width="2"/><path d="M-14 -26 C-12 -42 12 -42 14 -26 L8 -32 L2 -24 L-4 -32 L-10 -24Z" fill="#e0516f" stroke="${INK}" stroke-width="1.6"/><path d="M-12 -8 h24 l6 34 h-36z" fill="#4f46e5" stroke="${INK}" stroke-width="2"/><path d="M12 -2 L44 -30" stroke="#8a6a3a" stroke-width="5" stroke-linecap="round"/><rect x="38" y="-40" width="18" height="12" rx="3" fill="#a3a3a3" stroke="${INK}" stroke-width="1.6" transform="rotate(-40 47 -34)"/></g>` +
    `<rect x="14" y="160" width="272" height="42" rx="10" fill="rgba(255,255,255,.94)" stroke="${INK}" stroke-width="1.6"/><text x="26" y="178" font-family="${FONT}" font-size="11" font-weight="900" fill="#e0516f">RIN</text><text x="26" y="194" font-family="${FONT}" font-size="13" font-weight="700" fill="${INK}">Did you hear that? The bell… it rang.</text>`, "#2a1f4a") },
};

export function coverScene(gameId: string): Scene | null {
  if (BOARD[gameId]) return BOARD[gameId];
  if (ROAD[gameId]) return ROAD[gameId];
  if (ACTION[gameId]) return ACTION[gameId];
  const q = QUIZ[gameId], g = GAME_INFO[gameId];
  return q && g ? quiz(q[0], q[1], q[2], g.color) : null;
}

/** White or near-black lettering, whichever reads better on the game's color (3:1 or better for big type). */
function luminance(hex: string): number {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export function coverInk(bg: string): string {
  const L = luminance(bg);
  return (1.05) / (L + 0.05) >= 3 ? "#ffffff" : INK;
}

/** The title's lines and size: as big as fits in the left of the cover (about 330 wide). */
export function titleLines(title: string): { lines: string[]; size: number } {
  const words = title.toUpperCase().split(" ");
  const lines: string[] = [];
  for (const w of words) { const last = lines[lines.length - 1]; if (last && (last + " " + w).length <= 11) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); }
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.max(26, Math.min(50, Math.floor(330 / (longest * 0.68))));
  return { lines: lines.slice(0, 3), size };
}

/** The whole cover, as SVG markup for viewBox="0 0 400 300". `mini`: the game alone, for tiny spots (no words). */
export function posterSvg(gameId: string, opts: { mini?: boolean } = {}): string {
  const g = GAME_INFO[gameId];
  const bg = g?.color ?? "#5b4bd6";
  const sc = coverScene(gameId);
  let s = `<rect width="400" height="300" fill="${bg}"/>`;
  if (sc) {
    if (opts.mini) {
      const k = Math.min(360 / sc.w, 270 / sc.h);
      s += `<g transform="translate(${(200 - sc.w * k / 2).toFixed(1)} ${(150 - sc.h * k / 2).toFixed(1)}) scale(${k.toFixed(3)})">${sc.draw()}</g>`;
      return s;
    }
    // Bottom right, a little past the edges, tilted: the game slides in under the title.
    const k = Math.min(300 / sc.w, 220 / sc.h);
    const tx = 400 - sc.w * k * 0.9, ty = 300 - sc.h * k * 0.78;
    s += `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(-8 ${(sc.w * k / 2).toFixed(1)} ${(sc.h * k / 2).toFixed(1)}) scale(${k.toFixed(3)})">${sc.draw()}</g>`;
  }
  if (!g || opts.mini) return s;
  const ink = coverInk(bg);
  const { lines, size } = titleLines(g.title);
  const lh = size * 0.92;
  s += lines.map((l, i) => `<text x="22" y="${(18 + size * 0.8 + i * lh).toFixed(1)}" font-family="${FONT}" font-size="${size}" font-weight="900" letter-spacing="-1" fill="${ink}">${esc(l)}</text>`).join("");
  const y = 18 + size * 0.8 + (lines.length - 1) * lh;
  if (g.name !== g.title) s += `<text x="24" y="${(y + 22).toFixed(1)}" font-family="${FONT}" font-size="15" font-weight="700" fill="${ink}" opacity=".88">${esc(g.name)}</text>`;
  s += `<text x="24" y="${(y + (g.name !== g.title ? 40 : 22)).toFixed(1)}" font-family="${FONT}" font-size="12.5" font-weight="600" fill="${ink}" opacity=".75" letter-spacing=".3">made by arise</text>`;
  return s;
}
