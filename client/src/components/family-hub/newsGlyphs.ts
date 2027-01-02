// News's backdrop while a story has no picture yet, or none at all (NewsSwipeFeed.tsx): a dark color and a simple line
// drawing for what the story is about, from words in its headline, else its topic. Not the outlet's big initials.
export type Glyph = { d: string; tint: [string, string] };
const GLYPHS: Record<string, Glyph> = {
  weather: { d: "M6 16a4 4 0 1 1 1-7.9A6 6 0 0 1 18.5 9 3.5 3.5 0 0 1 18 16z M11 14l-2 4h3l-2 4", tint: ["#1b2a4a", "#0b0f1a"] },
  travel: { d: "M2 16l20-8-6 12-3-5z M13 15l-3 5", tint: ["#25466b", "#0d1626"] },
  power: { d: "M13 2 4 14h7l-1 8 9-12h-7z", tint: ["#4a3a12", "#140f05"] },
  tech: { d: "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4", tint: ["#2b1f5c", "#0d0a1f"] },
  health: { d: "M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11z", tint: ["#5c1f33", "#1a0a10"] },
  sports: { d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 3c3 3 3 15 0 18M3 12h18", tint: ["#1f4d2e", "#08150d"] },
  space: { d: "M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z", tint: ["#1a2340", "#05070f"] },
  money: { d: "M3 20h18 M6 16v-4M10 16V8M14 16v-6M18 16V5", tint: ["#3d2c1a", "#120c06"] },
  politics: { d: "M4 10h16v10H4z M9 6l3 3 5-6", tint: ["#4a1d1d", "#150808"] },
  world: { d: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M3.6 9h16.8M3.6 15h16.8 M12 3a14 14 0 0 1 0 18 M12 3a14 14 0 0 0 0 18", tint: ["#13405a", "#05121a"] },
  school: { d: "M2 9l10-5 10 5-10 5z M6 11v5c3 2 9 2 12 0v-5", tint: ["#3b2a55", "#0f0a17"] },
  arts: { d: "M9 18V5l11-2v13 M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M17 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", tint: ["#5a2a13", "#180a04"] },
  safety: { d: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", tint: ["#3a1b4a", "#0e0714"] },
  news: { d: "M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7 9h7M7 13h7M7 16h4", tint: ["#262a36", "#0a0b10"] },
};
const GLYPH_WORDS: [keyof typeof GLYPHS, RegExp][] = [
  ["weather", /\b(storm|snow|rain|flood|tornado|hurricane|blizzard|weather|heat ?wave|wildfire|fire|wind|freeze|cold|drought)/i],
  ["travel", /\b(flight|airport|airline|plane|travel|train|transit|traffic|highway|crash)/i],
  ["power", /\b(power|outage|grid|energy|oil|gas prices|electric)/i],
  ["tech", /\b(ai|tech|chip|apple|google|microsoft|software|app|iphone|robot|cyber|data|openai|meta)\b/i],
  ["health", /\b(health|hospital|virus|covid|flu|vaccine|cancer|study|doctor|medical|disease|sleep|diet)/i],
  ["sports", /\b(game|bowl|nfl|nba|mlb|nhl|soccer|football|basketball|baseball|hockey|coach|playoff|season|team|win|beat|score|olymp|cup)/i],
  ["space", /\b(space|nasa|moon|mars|rocket|launch|planet|astronaut|telescope|science|scientists)/i],
  ["money", /\b(stock|market|economy|price|rate|bank|jobs|inflation|dow|s&p|nasdaq|mortgage|tax|tariff|business|earnings|housing)/i],
  ["politics", /\b(election|vote|voter|senate|congress|president|governor|court|law|bill|trump|biden|democrat|republican|campaign|policy|white house)/i],
  ["world", /\b(war|ukraine|russia|china|israel|gaza|iran|europe|world|un\b|nato|border|minister)/i],
  ["school", /\b(school|student|teacher|college|university|class)/i],
  ["arts", /\b(music|movie|film|concert|album|tv|show|star|award|celebrity|netflix|festival)/i],
  ["safety", /\b(police|shooting|crime|arrest|killed|fire department|rescue|emergency)/i],
];
const TOPIC_GLYPH: Record<string, keyof typeof GLYPHS> = {
  technology: "tech", health: "health", sports: "sports", science: "space", business: "money", entertainment: "arts",
  world: "world", nation: "politics", "u.s.": "politics", local: "news",
};
export function glyphFor(title: string, topic = ""): Glyph {
  for (const [k, re] of GLYPH_WORDS) if (re.test(title)) return GLYPHS[k];
  const t = TOPIC_GLYPH[topic.toLowerCase()];
  return GLYPHS[t || "news"];
}

