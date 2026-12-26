// Recipes (a Premium plugin, Dec 14, 2026): the recipe box, cookbooks, a recipe page that scales, cook mode and a
// week of meals, in one app. Recipes, planned meals and the Grocery list live in the family workspace
// (shared/familyHub.ts), so LifeHub and FamilyHub share them and they sync like everything else there.
// This file is the logic, kept apart from the screen (components/family-hub/RecipesApp.tsx) so it is tested.
import type { Family, MealSlot, PlannedMeal, Recipe } from "./familyHub";
import { guessAisle, ingredientToGrocery } from "./lifePlugins";

/** Tags offered when you write a recipe. Any others you type are kept too. */
export const RECIPE_TAGS = ["Breakfast", "Lunch", "Dinner", "Snack", "Dessert", "Baking", "Vegetarian", "Meal prep", "Slow cooker", "Family favorite"];
export const RECIPE_LIMITS = { book: 60, photo: 600, source: 600, notes: 4000, cooked: 60 };

// ── Amounts ──────────────────────────────────────────────────────────────────

const FRAC: Record<string, number> = { "½": 1 / 2, "¼": 1 / 4, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8 };
const QTY = /^(\d+\s+\d+\/\d+|\d+\s*[½¼¾⅓⅔⅛⅜⅝⅞]|\d+\/\d+|\d*\.\d+|\d+|[½¼¾⅓⅔⅛⅜⅝⅞])(\s*(?:-|to)\s*(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+|[½¼¾⅓⅔⅛⅜⅝⅞]))?/;

/** "1 1/2", "1½", "3/4", "0.5", "2" or "½" as a number. Null when it isn't one. */
export function parseQty(s: string): number | null {
  const t = s.trim();
  let m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[3]) ? Number(m[1]) + Number(m[2]) / Number(m[3]) : null;
  m = /^(\d*)\s*([½¼¾⅓⅔⅛⅜⅝⅞])$/.exec(t);
  if (m) return (m[1] ? Number(m[1]) : 0) + FRAC[m[2]];
  m = /^(\d+)\/(\d+)$/.exec(t);
  if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : null;
  return /^\d*\.?\d+$/.test(t) ? Number(t) : null;
}

/** A kitchen amount: whole numbers and the fractions on measuring cups (1½, ⅓, ¾), else one decimal. */
export function niceQty(n: number): string {
  if (!(n > 0)) return "0";
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n), rest = n - whole;
  const marks: [number, string][] = [[0, ""], [1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [2 / 3, "⅔"], [3 / 4, "¾"], [1, ""]];
  let best = marks[0], gap = Infinity;
  for (const mk of marks) { const g = Math.abs(rest - mk[0]); if (g < gap) { gap = g; best = mk; } }
  if (gap > 0.05) return String(Math.round(n * 10) / 10);
  const w = whole + (best[0] === 1 ? 1 : 0);
  return best[1] ? `${w || ""}${best[1]}` : String(w);
}

/** An ingredient line for more or fewer servings: "1 1/2 cups flour" × 2 is "3 cups flour". Lines without an amount
 *  ("salt to taste") stay as they are. */
export function scaleIngredient(line: string, factor: number): string {
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return line;
  const m = QTY.exec(line.trim());
  if (!m) return line;
  const a = parseQty(m[1]);
  if (a == null) return line;
  let out = niceQty(a * factor);
  if (m[2]) { const b = parseQty(m[2].replace(/^\s*(?:-|to)\s*/, "")); if (b != null) out += `–${niceQty(b * factor)}`; }
  return out + line.trim().slice(m[0].length);
}

// ── Steps ────────────────────────────────────────────────────────────────────

/** The steps as a list, one per line, without the "1." or "Step 1:" in front. A single long paragraph is split
 *  at its sentences so cook mode can go one at a time. */
export function stepsOf(steps: string): string[] {
  const lines = steps.split(/\n+/).map((s) => s.replace(/^\s*(?:step\s*\d+\s*[:.)-]?|\d+\s*[.):-]|[-•*])\s*/i, "").trim()).filter(Boolean);
  if (lines.length === 1 && lines[0].length > 240) return lines[0].split(/(?<=[.!?])\s+(?=[A-Z])/).map((s) => s.trim()).filter(Boolean);
  return lines;
}

/** Minutes a step says to wait ("simmer 10 minutes", "bake for 1 hour", "8 to 10 min"): the longer of a range. 0 if none. */
export function stepMinutes(step: string): number {
  const m = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?)\b/i.exec(step);
  if (!m) return 0;
  const n = Number(m[2] ?? m[1]);
  return Math.min(24 * 60, Math.round(/^h/i.test(m[3]) ? n * 60 : n));
}

const SKIP_WORDS = new Set(["chopped", "minced", "diced", "sliced", "fresh", "large", "small", "medium", "ground", "whole", "boneless", "skinless", "cups", "cup", "tablespoons", "teaspoons", "divided", "plus", "more", "about", "into", "finely", "freshly", "optional", "taste", "juice", "with", "from", "pieces", "unsalted", "salted"]);
/** What an ingredient is, when the word before only says which kind: "chicken broth" is broth, not chicken. */
const KIND_WORDS = new Set(["broth", "stock", "sauce", "powder", "paste", "oil", "vinegar", "juice", "flakes", "seasoning", "extract", "cream", "milk", "water", "wine", "sugar", "flour", "zest", "leaves", "seeds"]);
/** The ingredients a step mentions, for "For this step" in cook mode. */
export function ingredientsInStep(ingredients: string[], step: string): string[] {
  const text = ` ${step.toLowerCase().replace(/[^a-z\s]/g, " ")} `;
  const has = (w: string) => text.includes(` ${w} `) || text.includes(` ${w.replace(/s$/, "")} `) || text.includes(` ${w}s `) || text.includes(` ${w}es `);
  return ingredients.filter((line) => {
    const words = ingredientToGrocery(line).name.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/,.*$/, " ").replace(/[^a-z\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !SKIP_WORDS.has(w));
    if (!words.length) return false;
    const head = words[words.length - 1];
    return KIND_WORDS.has(head) ? has(head) : words.some(has);
  });
}

export function minutesText(m: number): string {
  if (!(m > 0)) return "";
  const h = Math.floor(m / 60), r = m % 60;
  return h ? (r ? `${h} hr ${r} min` : `${h} hr`) : `${r} min`;
}

// ── Saving a recipe from a web page ──────────────────────────────────────────

export type RecipeDraft = Omit<Recipe, "id">;

const decode = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;|&#039;|&rsquo;|&lsquo;/g, "'").replace(/&#8217;|&#x27;/gi, "'").replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : ""; })
  .replace(/\s+/g, " ").trim();
/** ISO 8601 durations as recipe pages write them: "PT1H10M" is 70. */
export function isoMinutes(v: unknown): number {
  const m = typeof v === "string" ? /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(v.trim()) : null;
  return m ? Math.min(2000, (Number(m[1] || 0) * 24 + Number(m[2] || 0)) * 60 + Number(m[3] || 0)) : 0;
}
const isRecipe = (o: any) => o && typeof o === "object" && (o["@type"] === "Recipe" || (Array.isArray(o["@type"]) && o["@type"].includes("Recipe")));
function findRecipe(o: any, depth = 0): any {
  if (!o || typeof o !== "object" || depth > 6) return null;
  if (Array.isArray(o)) { for (const x of o) { const r = findRecipe(x, depth + 1); if (r) return r; } return null; }
  if (isRecipe(o)) return o;
  for (const k of ["@graph", "mainEntity", "itemListElement"]) if (o[k]) { const r = findRecipe(o[k], depth + 1); if (r) return r; }
  return null;
}
function instructionLines(v: any, out: string[] = [], depth = 0): string[] {
  if (depth > 5 || out.length > 80) return out;
  if (typeof v === "string") { for (const s of v.split(/\n+|<br\s*\/?>|<\/p>|<\/li>/i)) { const t = decode(s); if (t) out.push(t); } }
  else if (Array.isArray(v)) for (const x of v) instructionLines(x, out, depth + 1);
  else if (v && typeof v === "object") {
    if (v.itemListElement) instructionLines(v.itemListElement, out, depth + 1);
    else if (typeof v.text === "string") instructionLines(v.text, out, depth + 1);
    else if (typeof v.name === "string") instructionLines(v.name, out, depth + 1);
  }
  return out;
}
const firstImage = (v: any): string => {
  const one = Array.isArray(v) ? v[0] : v;
  const url = typeof one === "string" ? one : one && typeof one === "object" ? one.url || one.contentUrl || "" : "";
  return typeof url === "string" && /^https:\/\/[^\s"'<>]+$/i.test(url) && url.length <= RECIPE_LIMITS.photo ? url : "";
};

/** The recipe on a recipe web page, from the schema.org Recipe data most recipe sites include. Null when the page has none. */
export function recipeFromPage(html: string, pageUrl: string): RecipeDraft | null {
  const blocks = html.match(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi) || [];
  let r: any = null;
  for (const b of blocks) {
    const body = b.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    try { r = findRecipe(JSON.parse(body)); } catch { r = null; }
    if (r) break;
  }
  if (!r) return null;
  const title = decode(String(r.name || r.headline || "")).slice(0, 120);
  const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [])
    .filter((x: unknown) => typeof x === "string").map((x: string) => decode(x).slice(0, 120)).filter(Boolean).slice(0, 80);
  if (!title || !ingredients.length) return null;
  const steps = instructionLines(r.recipeInstructions).slice(0, 60).join("\n").slice(0, 8000);
  const yields = Array.isArray(r.recipeYield) ? r.recipeYield : [r.recipeYield];
  const servings = Math.min(100, yields.map((y: unknown) => parseInt(String(y ?? ""), 10)).find((n: number) => n > 0) || 0);
  const minutes = isoMinutes(r.totalTime) || isoMinutes(r.prepTime) + isoMinutes(r.cookTime);
  const words = [r.recipeCategory, r.recipeCuisine].flat().filter((x) => typeof x === "string").map((x: string) => decode(x)).filter(Boolean);
  let source = "";
  try { const u = new URL(pageUrl); if (u.protocol === "https:" || u.protocol === "http:") source = u.toString().slice(0, RECIPE_LIMITS.source); } catch { /* none */ }
  return { title, ingredients, steps, tags: [...new Set(words)].join(", ").slice(0, 120), servings, minutes, photo: firstImage(r.image), source };
}

// ── Cooking, planning and shopping ───────────────────────────────────────────

/** Records that a recipe was cooked today (once a day), newest first. */
export const markCooked = (r: Recipe, date: string): Recipe => ({ ...r, cooked: [date, ...(r.cooked ?? []).filter((d) => d !== date)].slice(0, RECIPE_LIMITS.cooked) });

/** The cookbooks: every name recipes are filed under, biggest first. */
export function cookbooks(recipes: Recipe[]): { name: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of recipes) if (r.book) m.set(r.book, (m.get(r.book) ?? 0) + 1);
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export type RecipeFilter = "all" | "favorites" | "quick" | `book:${string}` | `tag:${string}`;
/** The recipes a search and a filter leave, favorites and the most cooked first, then A to Z. */
export function findRecipes(recipes: Recipe[], query: string, filter: RecipeFilter): Recipe[] {
  const q = query.trim().toLowerCase();
  return recipes.filter((r) => {
    if (q && !`${r.title} ${r.tags} ${r.book ?? ""} ${r.ingredients.join(" ")}`.toLowerCase().includes(q)) return false;
    if (filter === "favorites") return !!r.fav;
    if (filter === "quick") return r.minutes > 0 && r.minutes <= 30;
    if (filter.startsWith("book:")) return (r.book ?? "") === filter.slice(5);
    if (filter.startsWith("tag:")) return tagsOf(r).some((t) => t.toLowerCase() === filter.slice(4).toLowerCase());
    return true;
  }).sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || (b.cooked?.length ?? 0) - (a.cooked?.length ?? 0) || a.title.localeCompare(b.title));
}
export const tagsOf = (r: Recipe) => r.tags.split(",").map((t) => t.trim()).filter(Boolean);

const at = (d: string) => new Date(`${d}T12:00:00Z`);
export const addDays = (d: string, n: number) => { const x = at(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/** The Monday of the week a day is in. */
export const weekOf = (d: string) => addDays(d, -((at(d).getUTCDay() + 6) % 7));
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

/** A dinner for an open day: a recipe tagged Dinner (or any) not cooked or planned in the last two weeks, the least
 *  recently made first. Null when every recipe was. */
export function suggestDinner(f: Family, date: string, avoid: string[] = []): Recipe | null {
  const recent = new Set([...f.meals.filter((m) => m.recipeId && m.date >= addDays(date, -14) && m.date <= addDays(date, 7)).map((m) => m.recipeId), ...avoid]);
  const dinners = f.recipes.filter((r) => tagsOf(r).some((t) => /dinner|main/i.test(t)));
  const pool = (dinners.length ? dinners : f.recipes).filter((r) => !recent.has(r.id) && !(r.cooked ?? []).some((d) => d >= addDays(date, -14)));
  return pool.sort((a, b) => (a.cooked?.[0] ?? "").localeCompare(b.cooked?.[0] ?? "") || Number(!!b.fav) - Number(!!a.fav) || a.title.localeCompare(b.title))[0] ?? null;
}

/** Plans the open dinners of a week from the recipe box. Returns the new meals (none when there's nothing to pick). */
export function fillWeek(f: Family, monday: string, makeId: () => string, from = monday): PlannedMeal[] {
  const out: PlannedMeal[] = [];
  for (const d of weekDays(monday)) {
    if (d < from || f.meals.some((m) => m.date === d && m.slot === "dinner")) continue;
    const r = suggestDinner({ ...f, meals: [...f.meals, ...out] }, d, out.map((m) => m.recipeId));
    if (r) out.push({ id: makeId(), date: d, slot: "dinner", text: "", recipeId: r.id, ...(r.servings ? { serves: r.servings } : {}) });
  }
  return out;
}

/** The ingredient lines a week's planned recipes need, each scaled to the servings it was planned for. */
export function weekLines(f: Family, monday: string): string[] {
  const days = new Set(weekDays(monday));
  const lines: string[] = [];
  for (const m of f.meals) {
    if (!days.has(m.date) || !m.recipeId) continue;
    const r = f.recipes.find((x) => x.id === m.recipeId);
    if (!r) continue;
    const k = m.serves && r.servings ? m.serves / r.servings : 1;
    lines.push(...r.ingredients.map((l) => scaleIngredient(l, k)));
  }
  return combineLines(lines);
}

/** Puts the same ingredient together: "1 cup rice" and "2 cups rice" are "3 cups rice". Different units stay apart. */
export function combineLines(lines: string[]): string[] {
  const out: { key: string; qty: number | null; unit: string; name: string; line: string }[] = [];
  for (const line of lines) {
    const g = ingredientToGrocery(line);
    const m = /^(.*?)\s*([a-z.]+)?$/i.exec(g.qty);
    const qty = g.qty ? parseQty((m?.[1] || g.qty).trim()) : null;
    const unit = (m?.[2] || "").toLowerCase().replace(/s$|\.$/, "");
    const nameKey = g.name.toLowerCase().replace(/\s+/g, " ").trim(), key = `${nameKey}|${unit}`;
    // "rice" on its own adds nothing to "2 cups rice" already on the list.
    if (qty == null && out.some((o) => o.key.startsWith(`${nameKey}|`))) continue;
    const same = out.find((o) => o.key === key && o.qty != null && qty != null);
    if (same) { same.qty! += qty!; same.line = `${niceQty(same.qty!)}${same.unit ? ` ${m?.[2]}` : ""} ${same.name}`; continue; }
    if (out.some((o) => o.key === key && (o.qty == null || qty == null))) continue;
    out.push({ key, qty, unit, name: g.name, line });
  }
  return out.map((o) => o.line);
}

/** Puts ingredient lines on the Grocery list, skipping what's already on it (not yet checked off). */
export function addToGroceries(f: Family, lines: string[], makeId: () => string): { family: Family; added: number } {
  const have = new Set(f.groceries.filter((g) => !g.checked).map((g) => g.name.toLowerCase()));
  const fresh = lines.map(ingredientToGrocery).filter((i) => i.name && !have.has(i.name.toLowerCase()) && (have.add(i.name.toLowerCase()), true));
  return { family: { ...f, groceries: [...f.groceries, ...fresh.map((i) => ({ id: makeId(), name: i.name, qty: i.qty, aisle: guessAisle(i.name), checked: false }))] }, added: fresh.length };
}

/** Plans (or replaces) the meal in one slot of a day. */
export function planMeal(f: Family, date: string, slot: MealSlot, pick: { recipeId?: string; text?: string; serves?: number }, makeId: () => string): Family {
  const rest = f.meals.filter((m) => !(m.date === date && m.slot === slot));
  if (!pick.recipeId && !pick.text?.trim()) return { ...f, meals: rest };
  return { ...f, meals: [...rest, { id: makeId(), date, slot, text: (pick.text ?? "").trim().slice(0, 120), recipeId: pick.recipeId ?? "", ...(pick.serves ? { serves: pick.serves } : {}) }] };
}
