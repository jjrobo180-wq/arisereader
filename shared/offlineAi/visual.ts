// Pictures Arise Offline AI draws in the chat (Dec 24, 2026): bar charts from a spreadsheet and color palettes. They're
// data (labels, numbers, colors) that the chat draws itself, so nothing is downloaded and nothing runs.
export type Visual =
  | { type: "bars"; title: string; items: { label: string; value: number }[] }
  | { type: "palette"; title: string; colors: { hex: string; name: string }[] };

const P = (title: string, list: string) => ({ title, colors: list.split(",").map((c) => { const [hex, name] = c.trim().split(" "); return { hex, name: name.replace(/_/g, " ") }; }) });
// Hand-picked palettes for common themes.
const THEMES: [RegExp, ReturnType<typeof P>][] = [
  [/\b(ocean|sea|beach|coastal|nautical)\b/i, P("Ocean", "#03045E Deep_navy,#0077B6 Ocean_blue,#00B4D8 Bright_aqua,#90E0EF Sea_foam,#CAF0F8 Mist")],
  [/\b(sunset|sunrise|dusk)\b/i, P("Sunset", "#355070 Twilight,#6D597A Dusk_purple,#B56576 Rose,#E56B6F Coral,#EAAC8B Peach")],
  [/\b(forest|woods|nature|jungle)\b/i, P("Forest", "#1B4332 Pine,#2D6A4F Fir,#40916C Moss,#74C69D Fern,#D8F3DC Mint_leaf")],
  [/\b(pastel|soft|baby)\b/i, P("Pastel", "#FFADAD Blush,#FFD6A5 Apricot,#FDFFB6 Butter,#CAFFBF Pistachio,#A0C4FF Sky")],
  [/\b(autumn|fall|harvest|thanksgiving)\b/i, P("Autumn", "#6F1D1B Mahogany,#BB9457 Wheat,#432818 Walnut,#99582A Cinnamon,#FFE6A7 Cream")],
  [/\b(winter|snow|ice|frost)\b/i, P("Winter", "#0B132B Night,#1C2541 Midnight,#3A506B Slate,#5BC0BE Glacier,#E0FBFC Snow")],
  [/\b(spring|floral|garden|easter)\b/i, P("Spring", "#F72585 Peony,#B5179E Orchid,#7209B7 Violet,#4CC9F0 Sky,#B8F2E6 Mint")],
  [/\b(summer|tropical|citrus)\b/i, P("Summer", "#FF595E Watermelon,#FFCA3A Sunshine,#8AC926 Lime,#1982C4 Pool,#6A4C93 Grape")],
  [/\b(neon|cyber|electric|vibrant|bright)\b/i, P("Neon", "#F72585 Hot_pink,#7209B7 Electric_purple,#3A0CA3 Ultraviolet,#4361EE Laser_blue,#4CC9F0 Cyan")],
  [/\b(earth|earthy|boho|terracotta|desert)\b/i, P("Earthy", "#582F0E Umber,#7F4F24 Clay,#936639 Sienna,#A68A64 Sand,#C2C5AA Sage")],
  [/\b(coffee|cafe|mocha|latte|chocolate)\b/i, P("Coffee", "#3C2A21 Espresso,#6F4E37 Mocha,#A67B5B Latte,#D5B895 Cream,#F5EBDC Foam")],
  [/\b(christmas|holiday|festive|xmas)\b/i, P("Holiday", "#BC4749 Cranberry,#386641 Evergreen,#6A994E Pine,#F2E8CF Snow,#D4A017 Gold")],
  [/\b(halloween|spooky)\b/i, P("Halloween", "#0B090A Black_cat,#3D0E61 Witch_purple,#F77F00 Pumpkin,#FCBF49 Candy_corn,#EAE2B7 Bone")],
  [/\b(wedding|elegant|romantic|blush)\b/i, P("Romantic", "#F8EDEB Ivory,#FCD5CE Blush,#F9DCC4 Champagne,#E8A598 Rose_gold,#9D8189 Mauve")],
  [/\b(minimal|modern|clean|neutral|monochrome|gr[ae]y)\b/i, P("Minimal", "#111111 Ink,#3D3D3D Charcoal,#8A8A8A Stone,#D9D9D9 Fog,#F7F7F5 Paper")],
  [/\b(retro|vintage|70s|80s)\b/i, P("Retro", "#264653 Teal,#2A9D8F Jade,#E9C46A Mustard,#F4A261 Tangerine,#E76F51 Burnt_orange")],
  [/\b(lavender|purple|violet)\b/i, P("Lavender", "#2E1A47 Plum,#5A3E85 Grape,#8E7DBE Lavender,#C3B1E1 Lilac,#EDE7F6 Haze")],
  [/\b(galaxy|space|cosmic|night sky)\b/i, P("Galaxy", "#0D0221 Void,#261447 Nebula,#540D6E Cosmic_purple,#EE4266 Supernova,#FFD23F Star")],
  [/\b(candy|sweet|bubblegum)\b/i, P("Candy", "#FF99C8 Bubblegum,#FCF6BD Lemon_drop,#D0F4DE Mint_candy,#A9DEF9 Cotton_blue,#E4C1F9 Grape_soda")],
  [/\b(kids?|playful|rainbow|primary)\b/i, P("Playful", "#E63946 Red,#F1C453 Yellow,#2A9D8F Teal,#457B9D Blue,#9B5DE5 Purple")],
  [/\b(professional|corporate|business|office)\b/i, P("Professional", "#0B2545 Navy,#13315C Deep_blue,#134074 Steel,#8DA9C4 Powder,#EEF4ED Off_white")],
];
const NAMED: Record<string, number> = { red: 0, coral: 8, orange: 28, gold: 45, yellow: 52, lime: 85, green: 130, mint: 150, teal: 175, aqua: 185, cyan: 190, sky: 200, blue: 215, navy: 225, indigo: 245, purple: 275, magenta: 305, pink: 330, rose: 345 };
const hex = (h: number, s: number, l: number) => { const a = s * Math.min(l, 1 - l); const f = (n: number) => { const k = (n + h / 30) % 12; const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(c * 255).toString(16).padStart(2, "0"); }; return `#${f(0)}${f(8)}${f(4)}`.toUpperCase(); };

/** A color palette for a theme ("ocean", "a calm blue palette"), or null when it isn't asked for. */
export function paletteFor(q: string): { visual: Visual; reply: string } | null {
  if (!/\b(colou?r (palette|scheme|combo|combination|ideas?)s?|palette|colou?rs? (for|that go|to use))\b/i.test(q)) return null;
  const theme = THEMES.find(([re]) => re.test(q))?.[1];
  let pal = theme;
  if (!pal) {
    const name = Object.keys(NAMED).find((k) => new RegExp(`\\b${k}\\b`, "i").test(q));
    if (!name) pal = THEMES[THEMES.length - 1][1];
    else { const h = NAMED[name]; pal = { title: name[0].toUpperCase() + name.slice(1), colors: [[0.55, 0.18, "Deep"], [0.6, 0.35, "Dark"], [0.65, 0.5, "Main"], [0.7, 0.7, "Light"], [0.6, 0.9, "Pale"]].map(([s, l, n]) => ({ hex: hex(h, s as number, l as number), name: `${n} ${name}` })) }; }
  }
  return { visual: { type: "palette", title: `${pal.title} palette`, colors: pal.colors }, reply: `Here's a ${pal.title.toLowerCase()} palette:\n${pal.colors.map((c) => `- ${c.name}: ${c.hex}`).join("\n")}` };
}
