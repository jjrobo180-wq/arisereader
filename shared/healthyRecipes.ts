// The Recipe Box's Healthy section (the owner, Dec 31, 2026: "Get rid of healthy recipes plugin everywhere and instead
// add healthy recipes section to recipe box"): the Health & Fitness recipes, each with calories and macros per
// serving, shown the way the library shows a recipe, so they open, cook, shop and save like any other.
import { RECIPES, TAG_NAME, type Recipe as FitRecipe, type RecipeTag } from "./fitRecipes";
import type { LibraryCategory, LibraryRecipe } from "./recipeLibrary";

export const HEALTHY_TAGS: readonly RecipeTag[] = ["high-protein", "low-cal", "quick", "breakfast", "lunch", "dinner", "snack", "post-workout", "vegetarian", "meal-prep"];
export const healthyTagName = (t: RecipeTag) => TAG_NAME[t];

const categoryOf = (r: FitRecipe): LibraryCategory =>
  r.tags.includes("breakfast") ? "Breakfast" : r.tags.includes("lunch") ? "Lunch" : r.tags.includes("snack") ? "Appetizers & snacks" : r.tags.includes("vegetarian") ? "Vegetarian" : "Lunch";

/** "420 cal · 32 g protein · 40 g carbs · 12 g fat", per serving. */
export const macrosOf = (r: Pick<FitRecipe, "kcal" | "p" | "c" | "f">) => `${r.kcal} cal · ${r.p} g protein · ${r.c} g carbs · ${r.f} g fat`;

export function healthyAsLibrary(r: FitRecipe): LibraryRecipe {
  return {
    id: `healthy-${r.id}`, title: r.name, category: categoryOf(r), cuisine: "Healthy", minutes: r.mins, servings: r.serves, wiki: "",
    ingredients: [...r.ingredients], steps: [...r.steps],
    tags: ["Healthy", ...r.tags.map((t) => TAG_NAME[t]), `${r.kcal} cal a serving`, `${r.p} g protein`, `${r.c} g carbs`, `${r.f} g fat`],
  };
}

export const healthyRecipes = (tag?: RecipeTag | ""): FitRecipe[] => (tag ? RECIPES.filter((r) => r.tags.includes(tag)) : RECIPES);
