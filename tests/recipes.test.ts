// Recipes (Premium plugin, Dec 14, 2026): scaling, steps, timers, saving from a web page, cookbooks, the week of meals
// and the Grocery list.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanFamily, emptyFamily, type Family, type Recipe } from "../shared/familyHub";
import { addToGroceries, combineLines, cookbooks, fillWeek, findRecipes, ingredientsInStep, isoMinutes, markCooked, minutesText, niceQty, parseQty,
  planMeal, recipeFromPage, scaleIngredient, stepMinutes, stepsOf, suggestDinner, weekDays, weekLines, weekOf } from "../shared/recipes";

let n = 0;
const makeId = () => `id${++n}`;
const recipe = (o: Partial<Recipe>): Recipe => ({ id: makeId(), title: "Dish", ingredients: [], steps: "", tags: "", servings: 4, minutes: 30, ...o });

test("amounts read and scale the way a cook writes them", () => {
  assert.equal(parseQty("1 1/2"), 1.5); assert.equal(parseQty("1½"), 1.5); assert.equal(parseQty("3/4"), 0.75); assert.equal(parseQty("½"), 0.5); assert.equal(parseQty("0.5"), 0.5); assert.equal(parseQty("pinch"), null);
  assert.equal(niceQty(1.5), "1½"); assert.equal(niceQty(0.333), "⅓"); assert.equal(niceQty(2), "2"); assert.equal(niceQty(0.125), "⅛"); assert.equal(niceQty(1.97), "2"); assert.equal(niceQty(0.4), "0.4");
  assert.equal(scaleIngredient("1 1/2 cups flour", 2), "3 cups flour");
  assert.equal(scaleIngredient("2 lemons", 0.5), "1 lemons");
  assert.equal(scaleIngredient("½ tsp pepper", 3), "1½ tsp pepper");
  assert.equal(scaleIngredient("2-3 cloves garlic", 2), "4–6 cloves garlic");
  assert.equal(scaleIngredient("salt to taste", 2), "salt to taste");
  assert.equal(scaleIngredient("1 cup rice", 1), "1 cup rice");
});

test("steps, timers and what each step uses", () => {
  assert.deepEqual(stepsOf("1. Heat the oil.\n2) Add the onion\n\nStep 3: Simmer 10 minutes."), ["Heat the oil.", "Add the onion", "Simmer 10 minutes."]);
  const para = "Heat the oven to 400 degrees and line a sheet pan with parchment paper so nothing sticks. " + "Toss the salmon and the vegetables with oil and salt. ".repeat(3) + "Roast until done.";
  assert.ok(stepsOf(para).length >= 3, "a long paragraph is split into sentences");
  assert.equal(stepMinutes("Simmer for 10 minutes"), 10); assert.equal(stepMinutes("Bake 1 hour"), 60); assert.equal(stepMinutes("Cook 8 to 10 min"), 10); assert.equal(stepMinutes("Serve"), 0);
  const ing = ["1½ lb chicken thighs", "2 lemons", "6 cloves garlic, minced", "2 tbsp olive oil"];
  assert.deepEqual(ingredientsInStep(ing, "Add the garlic and stir until fragrant."), ["6 cloves garlic, minced"]);
  assert.deepEqual(ingredientsInStep(ing, "Season the chicken and squeeze over the lemons."), ["1½ lb chicken thighs", "2 lemons"]);
  assert.deepEqual(ingredientsInStep([...ing, "½ cup chicken broth"], "Sear the chicken in the oil."), ["1½ lb chicken thighs", "2 tbsp olive oil"], "broth isn't chicken");
  assert.deepEqual(ingredientsInStep([...ing, "½ cup chicken broth"], "Pour in the broth."), ["½ cup chicken broth"]);
  assert.equal(minutesText(70), "1 hr 10 min"); assert.equal(minutesText(25), "25 min"); assert.equal(minutesText(0), "");
});

test("a recipe web page's own recipe data is saved, photo included", () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],
    "name":"Lemon Garlic Chicken &amp; Rice","image":[{"@type":"ImageObject","url":"https://example.com/chicken.jpg"}],"recipeYield":["4","4 servings"],
    "totalTime":"PT1H10M","recipeCategory":"Dinner","recipeCuisine":["American"],
    "recipeIngredient":["1 1/2 lb chicken thighs","2 lemons","6 cloves garlic"],
    "recipeInstructions":[{"@type":"HowToSection","name":"Cook","itemListElement":[{"@type":"HowToStep","text":"Sear the chicken."},{"@type":"HowToStep","text":"Add garlic &amp; lemon."}]}]}]}</script></head></html>`;
  const r = recipeFromPage(html, "https://example.com/lemon-chicken")!;
  assert.equal(r.title, "Lemon Garlic Chicken & Rice");
  assert.deepEqual(r.ingredients, ["1 1/2 lb chicken thighs", "2 lemons", "6 cloves garlic"]);
  assert.equal(r.steps, "Sear the chicken.\nAdd garlic & lemon.");
  assert.equal(r.servings, 4); assert.equal(r.minutes, 70); assert.equal(r.tags, "Dinner, American");
  assert.equal(r.photo, "https://example.com/chicken.jpg"); assert.equal(r.source, "https://example.com/lemon-chicken");
  assert.equal(recipeFromPage("<html><body>No recipe</body></html>", "https://x.com"), null);
  assert.equal(recipeFromPage(`<script type="application/ld+json">{"@type":"Recipe","name":"x","image":"http://plain.com/a.jpg","recipeIngredient":["1 egg"]}</script>`, "x")!.photo, "", "only https photos");
  assert.equal(isoMinutes("PT45M"), 45); assert.equal(isoMinutes("P0DT2H"), 120);
});

test("the new fields survive the family workspace's cleaning, and bad ones don't", () => {
  const f = cleanFamily({ ...emptyFamily(), recipes: [
    { id: "r1", title: "Soup", ingredients: ["1 can tomatoes"], steps: "Heat.", tags: "Lunch", servings: 4, minutes: 20, book: "Weeknights", fav: true,
      photo: "https://img.example.com/soup.jpg", source: "https://example.com/soup", notes: "Add basil", cooked: ["2026-12-01", "2026-12-10", "nope", "2026-12-01"] },
    { id: "r2", title: "Bad", ingredients: [], steps: "", tags: "", servings: 1, minutes: 1, photo: "javascript:alert(1)", source: "ftp://x", fav: "yes" } ] } as any);
  const [a, b] = f.recipes;
  assert.deepEqual([a.book, a.fav, a.photo, a.source, a.notes, a.cooked], ["Weeknights", true, "https://img.example.com/soup.jpg", "https://example.com/soup", "Add basil", ["2026-12-10", "2026-12-01"]]);
  assert.deepEqual([b.photo, b.source, b.fav], [undefined, undefined, undefined]);
});

test("cookbooks, search, filters and favorites first", () => {
  const rs = [recipe({ title: "Tacos", book: "Weeknights", tags: "Dinner", minutes: 20 }), recipe({ title: "Pot roast", book: "Sunday", tags: "Dinner", minutes: 210, fav: true }),
    recipe({ title: "Oats", tags: "Breakfast", minutes: 5, ingredients: ["1 cup oats"] }), recipe({ title: "Chili", book: "Weeknights", tags: "Dinner", minutes: 50 })];
  assert.deepEqual(cookbooks(rs), [{ name: "Weeknights", count: 2 }, { name: "Sunday", count: 1 }]);
  assert.deepEqual(findRecipes(rs, "", "all").map((r) => r.title), ["Pot roast", "Chili", "Oats", "Tacos"]);
  assert.deepEqual(findRecipes(rs, "", "quick").map((r) => r.title), ["Oats", "Tacos"]);
  assert.deepEqual(findRecipes(rs, "oats", "all").map((r) => r.title), ["Oats"]);
  assert.deepEqual(findRecipes(rs, "", "book:Weeknights").map((r) => r.title), ["Chili", "Tacos"]);
  assert.deepEqual(findRecipes(rs, "", "tag:breakfast").map((r) => r.title), ["Oats"]);
  assert.deepEqual(findRecipes(rs, "", "favorites").map((r) => r.title), ["Pot roast"]);
  const c = markCooked(markCooked(rs[0], "2026-12-10"), "2026-12-14");
  assert.deepEqual(markCooked(c, "2026-12-14").cooked, ["2026-12-14", "2026-12-10"]);
});

test("a week of meals: planning, filling open dinners and its grocery list", () => {
  assert.equal(weekOf("2026-12-17"), "2026-12-14"); assert.equal(weekOf("2026-12-14"), "2026-12-14"); assert.equal(weekDays("2026-12-14")[6], "2026-12-20");
  const tacos = recipe({ title: "Tacos", tags: "Dinner", servings: 4, ingredients: ["1 lb ground beef", "8 tortillas", "1 cup cheese"] });
  const chili = recipe({ title: "Chili", tags: "Dinner", servings: 4, ingredients: ["1 lb ground beef", "1 can beans"] });
  const oats = recipe({ title: "Oats", tags: "Breakfast", servings: 2, ingredients: ["1 cup oats"] });
  let f: Family = { ...emptyFamily(), recipes: [tacos, chili, oats] };
  f = planMeal(f, "2026-12-14", "dinner", { recipeId: tacos.id, serves: 8 }, makeId);
  f = planMeal(f, "2026-12-15", "dinner", { text: "Leftovers" }, makeId);
  assert.equal(f.meals.length, 2);
  assert.equal(suggestDinner(f, "2026-12-16")!.title, "Chili", "not Tacos, planned this week; Dinner first");
  const filled = fillWeek(f, "2026-12-14", makeId);
  assert.deepEqual(filled.map((m) => [m.date, f.recipes.find((r) => r.id === m.recipeId)!.title]), [["2026-12-16", "Chili"]], "one more dinner, then nothing new to pick");
  f = { ...f, meals: [...f.meals, ...filled] };
  assert.deepEqual(weekLines(f, "2026-12-14"), ["3 lb ground beef", "16 tortillas", "2 cup cheese", "1 can beans"]);
  const g = addToGroceries(f, weekLines(f, "2026-12-14"), makeId);
  assert.equal(g.added, 4);
  assert.equal(addToGroceries(g.family, ["1 can beans"], makeId).added, 0, "already on the list");
  assert.equal(planMeal(f, "2026-12-15", "dinner", {}, makeId).meals.length, 2, "an empty pick clears the slot");
  assert.deepEqual(combineLines(["1 cup rice", "2 cups rice", "rice", "1 tbsp oil"]), ["3 cups rice", "1 tbsp oil"]);
});

test("the server: saving from a link and storing a photo", async () => {
  const { registerRecipeRoutes, PHOTO_MAX_BYTES } = await import("../server/recipes");
  const routes = new Map<string, (req: any, res: any) => Promise<void>>();
  const app: any = { post: (p: string, _a: unknown, h: any) => routes.set(p, h), get: () => {} };
  const fetched: string[] = [], saved: [number, string][] = [];
  registerRecipeRoutes(app, (() => {}) as any, {
    fetchPage: async (u) => { fetched.push(u.toString()); return u.pathname === "/none" ? "<html></html>" : `<script type="application/ld+json">{"@type":"Recipe","name":"Tacos","image":"https://cdn.example.com/t.jpg","recipeIngredient":["1 lb beef"],"recipeInstructions":"Brown the beef."}</script>`; },
    savePhoto: async (b, t) => { saved.push([b.length, t]); return "https://store.example.com/recipe-photos/abc.webp"; },
  });
  const call = async (path: string, body: any, user: any = { id: 3 }) => { let code = 200, out: any; const res: any = { status: (c: number) => { code = c; return res; }, json: (x: any) => { out = x; } }; await routes.get(path)!({ user, body }, res); return { code, out }; };
  const ok = await call("/api/recipes/import", { url: "https://www.example.com/tacos" });
  assert.equal(ok.code, 200); assert.equal(ok.out.recipe.title, "Tacos"); assert.equal(ok.out.recipe.photo, "https://cdn.example.com/t.jpg");
  assert.equal((await call("/api/recipes/import", { url: "https://www.example.com/none" })).code, 422);
  for (const bad of ["http://127.0.0.1/x", "http://localhost/x", "file:///etc/passwd", "https://user:pw@example.com/", "nonsense"]) assert.equal((await call("/api/recipes/import", { url: bad })).code, 400, bad);
  assert.equal(fetched.length, 2, "nothing private or odd was fetched");
  assert.equal((await call("/api/recipes/import", { url: "https://x.com" }, {})).code, 401);
  const tiny = `data:image/webp;base64,${Buffer.from("RIFF....WEBP").toString("base64")}`;
  const p = await call("/api/recipes/photo", { data: tiny });
  assert.equal(p.code, 200); assert.equal(p.out.photo, "https://store.example.com/recipe-photos/abc.webp"); assert.deepEqual(saved[0], [12, "image/webp"]);
  assert.equal((await call("/api/recipes/photo", { data: "data:image/svg+xml;base64,PHN2Zz4=" })).code, 400, "no SVG");
  assert.equal((await call("/api/recipes/photo", { data: `data:image/jpeg;base64,${Buffer.alloc(PHOTO_MAX_BYTES + 1).toString("base64")}` })).code, 413);
});

test("Recipes is one Premium plugin in LifeHub and FamilyHub, and the app is wired in", async () => {
  const { readFileSync } = await import("node:fs");
  const { pluginById, pluginTier, pluginsFor } = await import("../shared/pluginStore");
  const rec = pluginById("life", "life-recipes")!, meals = pluginById("life", "life-meals")!;
  assert.equal(rec.name, "Recipes"); assert.equal(pluginTier(rec), "premium"); assert.ok(meals);
  const store = pluginsFor("life", { teacher: false, arise: true });
  assert.ok(store.some((p) => p.id === "life-recipes"), "Recipes is in the LifeHub store on its own, not inside the Kitchen");
  assert.ok(!pluginsFor("life", { teacher: false, arise: true } as any).some((p) => p.name === "Meal planner"), "the Meal planner is part of Recipes in the store");
  const apps = readFileSync("client/src/components/family-hub/lifeApps.tsx", "utf8");
  assert.match(apps, /recipes: \(p\) => <RecipesApp \{\.\.\.p\} \/>,/); assert.match(apps, /meals: \(p\) => <RecipesApp \{\.\.\.p\} start="week" \/>,/);
  const app = readFileSync("client/src/components/family-hub/RecipesApp.tsx", "utf8");
  assert.ok(!/window\.confirm|\bconfirm\(/.test(app), "delete is confirmed in the page");
  assert.match(app, /referrerPolicy="no-referrer"/);
  assert.match(readFileSync("server/routes.ts", "utf8"), /registerRecipeRoutes\(app, authMiddleware, \{ fetchPage: fetchPublicPage, savePhoto: supabaseRecipePhotos\(\(\) => getAdminSupabase\(\)\) \}\);/);
});
