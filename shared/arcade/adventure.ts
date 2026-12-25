// Arise Arcade's Action and adventure shelf (Dec 25, 2026, the owner: "add the other premium games from arise reader
// to arisetodo plugin arcade, like the racing one etc"). Arise Reader's premium games, each its own game plugin in
// LifeHub, FamilyHub and WorkHub, opened full screen (components/adventure/AdventureGame.tsx).
//
// Grown-ups in the hubs never play with Arise Reader's students (the same rule as Haven City, shared/city/hubCity.ts):
// every game here is played alone, against the computer.
//   - Aurora Racers: Grand Prix, Quick Race, Time Trial and the Garage, with computer racers filling the grid. Race
//     online (live races with readers from a school) is left out.
//   - Prism Paintball: practice against computer players in a private room (server/paintballArena.ts lets any
//     account play its own practice room). Play now, open rooms and joining by code are left out.
//   - Skybound Sprint, Twinlight Run and Chime of Aoren: one-player adventures as they are.
// Left out on purpose: Midnight Mystery, Board Quest, Ultimate Chess, Study Squad and Starlight Cinema, which are
// played with other readers.
import type { GameInfo } from "./catalog";

export type AdventureKind = "racing" | "paintball" | "skybound" | "twinlight" | "aoren";

export const ADVENTURE_GAMES: readonly (GameInfo & { kind: AdventureKind })[] = [
  {
    id: "aurora_racers", kind: "racing", name: "Kart racing", title: "Aurora Racers", tagline: "Drift under the northern lights.", emoji: "🏎️",
    category: "action", premium: true, color: "#c026d3", minutes: 10,
    blurb: "3D kart racing on four wild tracks.",
    how: [
      "Race seven computer drivers on four tracks, or win the four-race Grand Prix for the Aurora Cup.",
      "Hold drift while you turn: the sparks give you a mini-turbo.",
      "Grab item boxes and splat your rivals with paint bombs.",
      "Beat your best lap in Time Trial.",
      "Earn coins to buy karts, paint and upgrades in the Garage.",
    ],
  },
  {
    id: "prism_paintball", kind: "paintball", name: "Paintball arena", title: "Prism Paintball", tagline: "Five on five. Every color counts.", emoji: "🎯",
    category: "action", premium: true, color: "#0891b2", minutes: 8,
    blurb: "Third-person team paintball against computer players.",
    how: [
      "Five on five against computer players, on easy, normal or hard.",
      "Sprint between inflatable bunkers, climb the forts and jump crates.",
      "Pick from three paint markers.",
      "First team to the target splats wins. No gore, just paint.",
    ],
  },
  {
    id: "skybound_sprint", kind: "skybound", name: "Sky adventure", title: "Skybound Sprint", tagline: "Run the sky. Topple the Storm King.", emoji: "🪂",
    category: "action", premium: true, color: "#0ea5e9", minutes: 10,
    blurb: "A platform adventure across floating sky islands.",
    how: [
      "Run, jump and glide across a map of sky islands.",
      "Collect gems and the hidden star shards on every level.",
      "Beat your best time on each level.",
      "Face the Storm King at the end.",
    ],
  },
  {
    id: "twinlight_run", kind: "twinlight", name: "Sky road runner", title: "Twinlight Run", tagline: "One road, two worlds. Flip and run straight through.", emoji: "🌗",
    category: "action", premium: true, color: "#6d5dfc", minutes: 5,
    blurb: "An endless runner between day and night.",
    how: [
      "Run the sky road and flip between the day world and the night world.",
      "Each world has its own gaps and walls: flip at the right moment to run straight through.",
      "Go as far as you can and beat your best run.",
    ],
  },
  {
    id: "chime_of_aoren", kind: "aoren", name: "Anime adventure", title: "Chime of Aoren", tagline: "A great bell went silent. One apprentice heard it.", emoji: "🔔",
    category: "action", premium: true, color: "#e0516f", minutes: 25,
    blurb: "A three-chapter anime story adventure.",
    how: [
      "Play a three-chapter story with Rin, Kaito and Pip.",
      "Fight the Hushed with your bell-mallet.",
      "Learn the Tones: Ember, Gale and the Firestorm Chord.",
      "Duel a rival, face the Silent Conductor, and level up as you go.",
    ],
  },
];

export const ADVENTURE_INFO: Readonly<Record<string, (typeof ADVENTURE_GAMES)[number]>> = Object.fromEntries(ADVENTURE_GAMES.map((g) => [g.id, g]));
export const isAdventureGame = (gameId: string) => gameId in ADVENTURE_INFO;
export const adventureKind = (gameId: string): AdventureKind | null => ADVENTURE_INFO[gameId]?.kind ?? null;

/** The self-contained games (client/public/standalone/<file>.html), bundled into the To Do app. */
export const STANDALONE_FILE: Partial<Record<AdventureKind, string>> = { twinlight: "twinlight-run", aoren: "chime-of-aoren" };

/** What each game leaves out in the hubs, so nobody there is ever matched with Arise Reader's students. */
export const HUB_LEFT_OUT: Partial<Record<AdventureKind, string>> = {
  racing: "Race online",
  paintball: "Play now, open rooms and joining by code",
};
