// Arise Offline AI: the big food list (Jan 1, 2027, the owner: "make the entire food database available offline for
// Ari offline to use"). USDA FoodData Central's own lists, about 13,000 foods with their household servings: what
// people eat (FNDDS survey foods), the standard reference list with chain restaurant items ("McDonald's, Double
// Cheeseburger") and the foundation foods. The server sends it once (GET /api/offline-ai/foods, from
// server/data/offlineFoods.json, built by script/buildOfflineFoods.py); the phone keeps it in its database storage
// and hands it here. The ~750 foods built in (./foods.ts) still answer first for everyday words ("toast", "oj").
// A line: name|serving|kcal|protein|carbs|fat, per serving.
import type { OfflineFood } from "./foods";

type Row = { name: string; serving: string; kcal: number; p: number; c: number; f: number; tokens: string[] };
let rows: Row[] = [];
let index = new Map<string, number[]>();
let installed = "";

// Words that say nothing about which food it is.
const FILLER = new Set(["a", "an", "the", "of", "some", "my", "i", "from", "at", "in", "on", "and", "just", "me", "for", "order", "piece", "serving"]);
// Sizes people add that the list often doesn't have ("a large fries"): tried without them if nothing matches.
const SIZES = new Set(["large", "small", "medium", "regular", "big", "little", "kids", "kid"]);
// Other ways people say a chain or a food, and the list's own word for it.
const SAME: Record<string, string> = { mcd: "mcdonalds", mcds: "mcdonalds", maccas: "mcdonalds", mickey: "mcdonalds", mcdonald: "mcdonalds",
  bk: "burgerking", wendy: "wendys", starbuck: "starbucks" };

const singular = (w: string) => (w.length > 3 ? w.replace(/ies$/, "y").replace(/oes$/, "o").replace(/([^s])s$/, "$1") : w);
/** "McDonald's, Double Cheeseburger" → mcdonalds double cheeseburger. Chain names made of two words become one. */
export function foodTokens(s: string): string[] {
  const t = ` ${s.toLowerCase().replace(/['’`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ")} `
    .replace(/ burger king /g, " burgerking ").replace(/ taco bell /g, " tacobell ").replace(/ chick fil a /g, " chickfila ").replace(/ pizza hut /g, " pizzahut ")
    .replace(/ dairy queen /g, " dairyqueen ").replace(/ little caesars /g, " littlecaesars ").replace(/ papa johns /g, " papajohns ").replace(/ jack in the box /g, " jackinthebox ");
  return t.split(" ").filter(Boolean).map((w) => SAME[w] ?? w).map((w) => (w === "mcdonalds" || w === "wendys" || w === "starbucks" ? w : singular(w)));
}

/** Puts the big list in place (the same text twice does nothing). Gives how many foods it has. */
export function installFoodList(text: string | null | undefined): number {
  if (!text || typeof text !== "string") return rows.length;
  if (text === installed) return rows.length;
  const next: Row[] = [];
  const idx = new Map<string, number[]>();
  for (const line of text.split("\n")) {
    const [name, serving, kcal, p, c, f] = line.split("|");
    const k = Number(kcal);
    if (!name || !serving || !Number.isFinite(k) || k < 0 || k > 5000) continue;
    const tokens = [...new Set(foodTokens(name))];
    const i = next.push({ name, serving, kcal: k, p: Number(p) || 0, c: Number(c) || 0, f: Number(f) || 0, tokens }) - 1;
    for (const w of tokens) { const l = idx.get(w); if (l) l.push(i); else idx.set(w, [i]); }
  }
  rows = next; index = idx; installed = text;
  return rows.length;
}
export const foodListCount = () => rows.length;

/** How good a list food is for these words: all of them in its name, then the fewest other words, then the plainer
 *  way of making it (fast food over homemade when a chain or "fast food" isn't said, raw last). */
function best(q: string[]): Row | null {
  if (!q.length) return null;
  const lists = q.map((w) => index.get(w) ?? []);
  if (lists.some((l) => !l.length)) return null;
  const [first, ...rest] = [...lists].sort((a, b) => a.length - b.length);
  const sets = rest.map((l) => new Set(l));
  let top: Row | null = null, topScore = Infinity;
  for (const i of first) {
    if (!sets.every((s) => s.has(i))) continue;
    const r = rows[i];
    const extra = r.tokens.length - q.length;
    const score = extra * 10 + (/\braw\b|\bnfs\b|\bns as to\b/i.test(r.name) ? 3 : 0) + (/\bbaby food\b|\binfant\b/i.test(r.name) ? 40 : 0) + r.name.length / 100;
    if (score < topScore) { top = r; topScore = score; }
  }
  return top;
}

/** The big list's food for a phrase, and how many of the phrase's words it matched (for choosing it over the
 *  built-in foods), or null. */
export function searchFoodList(phrase: string): { food: OfflineFood; matched: number } | null {
  if (!rows.length) return null;
  let q = [...new Set(foodTokens(phrase).filter((w) => !FILLER.has(w) && !/^\d+$/.test(w)))];
  let r = best(q);
  if (!r) { q = q.filter((w) => !SIZES.has(w)); r = best(q); }
  if (!r) return null;
  return { food: { name: r.name, serving: r.serving, kcal: r.kcal, p: r.p, c: r.c, f: r.f, words: [] }, matched: q.length };
}
