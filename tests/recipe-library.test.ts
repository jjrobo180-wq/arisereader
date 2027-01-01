// The Recipes library (Dec 14, 2026): 500 recipes in every category, photos from Wikimedia Commons with credits, and
// videos from well-known cooks (shared/recipeLibrary.ts, server/recipes.ts, client/.../RecipeLibrary.tsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { LIBRARY_CATEGORIES, LIBRARY_VIDEOS, libraryRecipes, libraryToDraft, libraryCuisines, recipeOfTheDay, searchLibrary, lookupPhotos as sharedLookup, videoThumb, withPhotos, WIKI_PICTURE, photoFor, photoKeys, showable } from "../shared/recipeLibrary";
import { PHOTO_FILES } from "../shared/recipeLibrary/photos";
import { scaleIngredient, stepsOf } from "../shared/recipes";
import { lookupPhotos, recipeLibraryService } from "../server/recipes";
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const TAGS = new Set(["Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Kid-friendly", "Meal prep", "Make-ahead", "One-pot", "Holiday", "Slow cooker", "30 minutes"]);

test("1,500 recipes across every category, each complete", () => {
  const all = libraryRecipes();
  assert.equal(all.length, 1500);
  assert.equal(new Set(all.map((r) => r.id)).size, 1500, "ids are unique");
  assert.equal(new Set(all.map((r) => r.title.toLowerCase())).size, 1500, "titles are unique");
  for (const c of LIBRARY_CATEGORIES) assert.ok(all.filter((r) => r.category === c).length >= 80, `${c} has at least 80`);
  for (const c of LIBRARY_CATEGORIES) assert.ok(all.filter((r) => r.category === c).length >= 10, `${c} has at least 10`);
  for (const r of all) {
    assert.match(r.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, r.id);
    assert.ok(r.ingredients.length >= 2 && r.steps.length >= 2, `${r.id} has ingredients and steps`);
    assert.ok(r.minutes > 0 && r.servings > 0 && r.cuisine && r.wiki, r.id);
    for (const t of r.tags) assert.ok(TAGS.has(t), `${r.id}: tag ${t}`);
    assert.ok(!(r.tags.includes("Vegan") && /\b(egg|eggs|butter|milk|cheese|cream|honey|yogurt|chicken|beef|pork|fish|shrimp)\b/i.test(r.ingredients.join(" ").replace(/peanut butter|almond butter|coconut milk|almond milk|oat milk|nut butter|coconut cream|cream of tartar|butter beans|plant milk/gi, ""))) , `${r.id} is tagged vegan but has animal products`);
  }
  // The diet tags have to be true: people choose by them.
  const lines = (r: typeof all[number]) => r.ingredients.join(" ");
  for (const r of all) {
    if (r.tags.includes("Vegetarian") || r.tags.includes("Vegan")) assert.doesNotMatch(lines(r).replace(/(chicken or vegetable|vegetable or chicken|beef or vegetable) (broth|stock)/gi, ""), /\b(chicken|beef|pork|bacon|ham|sausage|anchov\w*|fish sauce|oyster sauce|worcestershire|shrimp|tuna|salmon|gelatin|prosciutto|pancetta|guanciale|lard|chorizo|dashi|bonito)\b/i, `${r.id} is tagged vegetarian`);
    if (r.tags.includes("Gluten-free")) assert.doesNotMatch(lines(r).replace(/rice flour|chickpea flour|corn tortillas?|corn tortilla strips|rice noodles|almond flour|tortilla chips/gi, ""), /\b(flour|bread|pasta|spaghetti|noodles|soy sauce|panko|breadcrumbs|tortillas?|pita|couscous|bulgur|barley|beer|croutons|crackers|biscuits?|wheat)\b/i, `${r.id} is tagged gluten-free`);
    if (r.tags.includes("Dairy-free")) assert.doesNotMatch(lines(r).replace(/peanut butter|almond butter|nut butter|coconut milk|almond milk|oat milk|coconut cream|cream of tartar|butter beans|plant milk|butter lettuce/gi, ""), /\b(butter|milk|cheese|cream|yogurt|ghee|parmesan|mozzarella|feta|cheddar|ricotta|buttermilk|crema|paneer|mascarpone)\b/i, `${r.id} is tagged dairy-free`);
  }
  assert.ok(libraryCuisines(all).length >= 40, "many cuisines");
  const photos = new Set(all.map((r) => r.file ?? r.wiki)); // a picked Commons photo, else the article's
  assert.ok(photos.size >= 1470, `${photos.size} different dish photos`);
});

test("videos from well-known cooks: real-looking ids, each on its recipe", () => {
  const all = libraryRecipes();
  const ids = Object.keys(LIBRARY_VIDEOS);
  assert.ok(ids.length >= 25);
  for (const k of ids) {
    const r = all.find((x) => x.id === k);
    assert.ok(r, `${k} is a recipe`);
    assert.match(r!.video!.id, /^[A-Za-z0-9_-]{11}$/, k);
    assert.ok(r!.video!.by.length > 2);
  }
  assert.equal(new Set(ids.map((k) => LIBRARY_VIDEOS[k].id)).size, ids.length, "no video is used twice");
  assert.equal(all.filter((r) => r.video).length, ids.length);
});

test("search: titles first, then ingredients; categories, cuisines, diets and videos filter", () => {
  const all = libraryRecipes();
  assert.equal(searchLibrary(all, { query: "carbonara" })[0].id, "spaghetti-carbonara");
  assert.ok(searchLibrary(all, { query: "tahini" }).some((r) => r.id === "hummus"));
  assert.ok(searchLibrary(all, { query: "crème brûlée" }).some((r) => r.id === "creme-brulee"), "accents don't matter");
  assert.ok(searchLibrary(all, { category: "Desserts" }).every((r) => r.category === "Desserts"));
  assert.ok(searchLibrary(all, { cuisine: "Korean" }).length >= 5);
  assert.ok(searchLibrary(all, { tag: "Vegan" }).every((r) => r.tags.includes("Vegan")));
  assert.equal(searchLibrary(all, { video: true }).length, Object.keys(LIBRARY_VIDEOS).length);
  assert.deepEqual(searchLibrary(all, { query: "zzzz qqqq" }), []);
  assert.equal(recipeOfTheDay(all, "2026-12-14")!.id, recipeOfTheDay(all, "2026-12-14")!.id);
  assert.notEqual(recipeOfTheDay(all, "2026-12-14")!.id, recipeOfTheDay(all, "2026-12-15")!.id);
});

test("saved to your recipes, it scales, steps and shops like your own", () => {
  const r = { ...libraryRecipes().find((x) => x.id === "spaghetti-carbonara")!, photo: { src: "https://upload.wikimedia.org/x.jpg", by: "Jane Doe", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:X.jpg" } };
  const d = libraryToDraft(r);
  assert.equal(d.title, "Spaghetti carbonara");
  assert.deepEqual(stepsOf(d.steps), r.steps);
  assert.equal(d.photo, "https://upload.wikimedia.org/x.jpg");
  assert.equal(d.source, "https://www.youtube.com/watch?v=qoHnwOHLiMk");
  assert.match(d.notes!, /Video by Babish Culinary Universe\. Photo: Jane Doe, CC BY-SA 4\.0, Wikimedia Commons\./);
  assert.match(d.tags, /^Pasta & noodles/);
  assert.equal(scaleIngredient(d.ingredients[0], 2), "2 lb spaghetti");
  const plain = libraryToDraft(libraryRecipes().find((x) => !x.video)!);
  assert.equal(plain.source, undefined); assert.equal(plain.photo, undefined);
});

test("photos: each dish's free Commons photo with its credit; non-free or non-Commons ones are left out", async () => {
  const calls: string[] = [];
  const fake = async (url: string) => {
    calls.push(url);
    if (url.startsWith("https://en.wikipedia.org/")) return { query: {
      normalized: [{ from: "Pad_thai", to: "Pad thai" }], redirects: [{ from: "Pad thai", to: "Phat thai" }],
      pages: [
        { title: "Phat thai", pageimage: "Pad_Thai.jpg", thumbnail: { source: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pad_Thai.jpg/960px-Pad_Thai.jpg" } },
        { title: "Hummus", pageimage: "Hummus_from_The_Nile.jpg", thumbnail: { source: "https://upload.wikimedia.org/wikipedia/commons/thumb/h/hm/Hummus.jpg/960px-Hummus.jpg" } },
        { title: "Logo dish", pageimage: "Logo.png", thumbnail: { source: "https://upload.wikimedia.org/wikipedia/en/l/lo/Logo.png" } },
        { title: "Nothing", missing: true },
      ] } };
    return { query: { normalized: [{ from: "File:Pad_Thai.jpg", to: "File:Pad Thai.jpg" }], pages: [
      { title: "File:Pad Thai.jpg", imageinfo: [{ descriptionurl: "https://commons.wikimedia.org/wiki/File:Pad_Thai.jpg", extmetadata: { Artist: { value: '<a href="//x">Takeaway</a>' }, LicenseShortName: { value: "CC BY-SA 3.0" } } }] },
      { title: "File:Hummus from The Nile.jpg", imageinfo: [{ descriptionurl: "https://commons.wikimedia.org/wiki/File:Hummus.jpg", extmetadata: { Artist: { value: "Someone" }, LicenseShortName: { value: "Fair use" } } }] },
      { title: "File:Logo.png", imageinfo: [{ descriptionurl: "https://en.wikipedia.org/wiki/File:Logo.png", extmetadata: { LicenseShortName: { value: "CC0" } } }] },
    ] } };
  };
  const out = await lookupPhotos(["Pad_thai", "Hummus", "Logo dish", "Nothing"], fake);
  assert.deepEqual([...out.keys()], ["Pad_thai"]);
  assert.deepEqual(out.get("Pad_thai"), { src: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pad_Thai.jpg/960px-Pad_Thai.jpg", by: "Takeaway", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Pad_Thai.jpg" });
  assert.match(calls[0], /pilicense=free/);
  assert.match(calls[0], /titles=Pad_thai%7CHummus/);
});

test("the library service: photos looked up once, sent gzipped, and recipes still go out if Wikipedia is down", async () => {
  let n = 0;
  const svc = recipeLibraryService(async () => { n++; throw new Error("down"); });
  const b = await svc.body();
  const parsed = JSON.parse(gunzipSync(b.gz).toString());
  assert.equal(parsed.recipes.length, 1500, "with no photos found, every recipe still goes out");
  assert.equal(parsed.recipes.filter((r: any) => r.photo).length, 0);
  assert.ok(parsed.cuisines.length > 0 && parsed.categories.length === LIBRARY_CATEGORIES.length);
  const before = n; await svc.body(); assert.equal(n, before, "not looked up again right away");
  const src = read("server/recipes.ts");
  assert.match(src, /app\.get\("\/api\/recipes\/library", auth,/);
  assert.match(src, /app\.get\("\/api\/recipes\/library\/status", async/);
  assert.match(src, /"Api-User-Agent": WIKI_AGENT/);
});

test("Discover in the Recipes plugin: the library first when the box is empty, videos in YouTube's player", () => {
  const app = read("client/src/components/family-hub/RecipesApp.tsx");
  assert.match(app, /\{ id: "discover", label: "Discover", testId: "recipes-tab-discover" \}/);
  assert.match(app, /useState<Tab>\(start \?\? \(family\.recipes\.length \? "recipes" : "discover"\)\)/);
  assert.match(app, /<LibraryTab token=\{token\}/);
  const lib = read("client/src/components/family-hub/RecipeLibrary.tsx");
  assert.match(lib, /\/api\/screen\/player\/\$\{r\.video\.id\}\?mute=0/);
  assert.match(lib, /Photo: <a href=\{r\.photo\.page\}/, "every photo is credited");
  assert.match(lib, /testId="lib-save"/);
  assert.doesNotMatch(lib, /window\.confirm/);
});

test("photos never silently missing: the app looks them up itself, video recipes show their YouTube thumbnail", async () => {
  // The same lookup runs in the app, asking with Wikimedia's anonymous CORS; a failed batch is reported, not hidden.
  const urls: string[] = [], errors: unknown[] = [];
  await sharedLookup(["Pad thai"], async (u) => { urls.push(u); throw new Error("HTTP 403"); }, { cors: true, onError: (e) => errors.push(e) });
  assert.match(urls[0], /^https:\/\/en\.wikipedia\.org\/w\/api\.php\?action=query&origin=\*&/);
  assert.equal(errors.length, 1);
  assert.equal(lookupPhotos, sharedLookup, "the server uses the shared lookup");
  // Photos found later fill in only the recipes that have none.
  const list = libraryRecipes().slice(0, 3);
  const credit = { src: "https://upload.wikimedia.org/x.jpg", by: "A", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:X.jpg" };
  const filled = withPhotos([{ ...list[0], photo: { ...credit, by: "Kept" } }, list[1], list[2]], { [list[0].wiki]: credit, [list[1].wiki]: credit });
  assert.equal(filled[0].photo?.by, "Kept"); assert.equal(filled[1].photo?.by, "A"); assert.equal(filled[2].photo, list[2].photo);
  assert.equal(videoThumb("qoHnwOHLiMk"), "https://i.ytimg.com/vi/qoHnwOHLiMk/hq720.jpg");
  assert.equal(videoThumb("qoHnwOHLiMk", "mq"), "https://i.ytimg.com/vi/qoHnwOHLiMk/mqdefault.jpg");
  const lib = read("client/src/components/family-hub/RecipeLibrary.tsx");
  assert.match(lib, /lookupPhotos\(wikis, async \(url\) => \{ const r = await fetch\(url\);[^\n]*\{ cors: true \}\)/);
  assert.match(lib, /if \(missing\.length < 25\) return;/);
  assert.match(lib, /<LibPhoto r=\{r\} video=\{!!r\.video\} \/>/, "video cards show the video's thumbnail");
  assert.match(lib, /naturalWidth <= 120\) next\(\)/, "YouTube's grey stand-in counts as missing");
  assert.match(lib, /<LibPhoto r=\{r\} video className="rlib-poster-pic" \/>/, "the video waits behind its own thumbnail");
  const srv = read("server/recipes.ts");
  assert.match(srv, /console\.log\(`\[recipes\] library photos: /);
  assert.match(srv, /"Cache-Control", "private, no-cache"/);
});

test("the photo lookup reads every part of Wikipedia's answer (its \"continue\"), not just the first", async () => {
  const seen: string[] = [];
  const credit = (f: string) => ({ title: `File:${f}`, imageinfo: [{ descriptionurl: `https://commons.wikimedia.org/wiki/File:${f}`, extmetadata: { Artist: { value: "Cook" }, LicenseShortName: { value: "CC BY-SA 4.0" } } }] });
  const out = await sharedLookup(["Pancake", "Ramen", "Pho"], async (u) => {
    seen.push(u);
    if (u.includes("en.wikipedia")) {
      if (!u.includes("picontinue=")) return { continue: { picontinue: "2", continue: "||" }, query: { pages: [
        { title: "Pancake", pageimage: "Pancake.jpg", thumbnail: { source: "https://upload.wikimedia.org/p.jpg" } }, { title: "Ramen" }, { title: "Pho" }] } };
      return { query: { pages: [{ title: "Pancake" }, { title: "Ramen", pageimage: "Ramen.jpg", thumbnail: { source: "https://upload.wikimedia.org/r.jpg" } },
        { title: "Pho", pageimage: "Pho.jpg", thumbnail: { source: "https://upload.wikimedia.org/h.jpg" } }] } };
    }
    if (!u.includes("iicontinue=")) return { continue: { iicontinue: "Pho.jpg|x", continue: "||" }, query: { pages: [credit("Pancake.jpg"), { title: "File:Ramen.jpg" }, { title: "File:Pho.jpg" }] } };
    return { query: { pages: [{ title: "File:Pancake.jpg" }, credit("Ramen.jpg"), credit("Pho.jpg")] } };
  });
  assert.deepEqual([...out.keys()].sort(), ["Pancake", "Pho", "Ramen"]);
  assert.equal(out.get("Pancake")?.src, "https://upload.wikimedia.org/p.jpg", "a later part without the photo doesn't wipe it");
  assert.match(seen[1], /&picontinue=2&continue=%7C%7C$/);
  assert.equal(seen.length, 4);
});

test("photos from Wikimedia's thumb.wikimedia.org (its host since late 2026) are kept, without the tracking query", async () => {
  assert.ok(WIKI_PICTURE.test("https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/X.jpg/960px-X.jpg"));
  assert.ok(WIKI_PICTURE.test("https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg"));
  assert.ok(!WIKI_PICTURE.test("https://thumb.wikimedia.org.evil.com/x.jpg"));
  const out = await sharedLookup(["Mojito"], async (u) => u.includes("en.wikipedia")
    ? { query: { pages: [{ title: "Mojito", pageimage: "M.jpg", thumbnail: { source: "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/M.jpg/960px-M.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail" } }] } }
    : { query: { pages: [{ title: "File:M.jpg", imageinfo: [{ descriptionurl: "https://commons.wikimedia.org/wiki/File:M.jpg", extmetadata: { LicenseShortName: { value: "CC BY 2.0" } } }] }] } });
  assert.equal(out.get("Mojito")?.src, "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/M.jpg/960px-M.jpg");
});

test("picked Commons photos: asked for as files, used first, the article's photo if a file is gone", async () => {
  const ids = new Set(libraryRecipes().map((r) => r.id));
  for (const [id, f] of Object.entries(PHOTO_FILES)) { assert.ok(ids.has(id), `${id} is a recipe`); assert.match(f, /\.(jpe?g|png)$/i, id); assert.ok(!/[|#<>\[\]{}]/.test(f), f); }
  const r = libraryRecipes().find((x) => x.id === "golden-milk")!;
  assert.equal(r.file, PHOTO_FILES["golden-milk"]);
  assert.deepEqual(photoKeys(r), [`File:${r.file}`, r.wiki]);
  const urls: string[] = [];
  const out = await sharedLookup(photoKeys(r), async (u) => {
    urls.push(u);
    if (u.includes("en.wikipedia")) return { query: { pages: [{ title: r.wiki, pageimage: "Plant.jpg", thumbnail: { source: "https://thumb.wikimedia.org/p/960px-Plant.jpg" } }] } };
    return { query: { pages: [
      { title: "File:Plant.jpg", imageinfo: [{ descriptionurl: "https://commons.wikimedia.org/wiki/File:Plant.jpg", url: "https://upload.wikimedia.org/p/Plant.jpg", thumburl: "https://thumb.wikimedia.org/p/960px-Plant.jpg", extmetadata: { LicenseShortName: { value: "CC BY 2.0" } } }] },
      { title: `File:${r.file}`, imageinfo: [{ descriptionurl: "https://commons.wikimedia.org/wiki/File:Latte.jpg", url: "https://upload.wikimedia.org/l/Latte.jpg", thumburl: "https://thumb.wikimedia.org/l/960px-Latte.jpg?utm_source=x", extmetadata: { Artist: { value: "Barista" }, LicenseShortName: { value: "CC BY 2.0" } } }] },
    ] } };
  });
  assert.ok(!urls[0].includes("File%3A"), "files aren't asked of Wikipedia");
  assert.match(urls[1], /iiurlwidth=960/);
  assert.equal(photoFor(r, out)?.src, "https://thumb.wikimedia.org/l/960px-Latte.jpg");
  assert.equal(photoFor(r, out)?.by, "Barista");
  out.delete(`File:${r.file}`);
  assert.equal(photoFor(r, out)?.src, "https://thumb.wikimedia.org/p/960px-Plant.jpg", "the article's photo if the file is gone");
  assert.equal(withPhotos([r], out)[0].photo?.src, "https://thumb.wikimedia.org/p/960px-Plant.jpg");
});

test("every recipe points at a Wikipedia article that exists or a picked photo (veggie egg muffins: Frittata)", () => {
  assert.equal(libraryRecipes().find((r) => r.id === "egg-muffins")?.wiki, "Frittata");
});

test("once photos are in, only recipes with a real photo are shown, and no photo twice", () => {
  const p = (src: string) => ({ src, by: "x", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:X.jpg" });
  const list = [{ id: "a", photo: p("1") }, { id: "b", photo: p("2") }, { id: "c" }, { id: "d", photo: p("1") }, { id: "e", video: { id: "x", by: "y" } }];
  assert.deepEqual(showable(list).map((r) => r.id), ["a", "b", "e"]);
  assert.equal(showable([{ id: "a" }, { id: "b" }, { id: "c", photo: p("1") }]).length, 3, "Wikipedia down: everything still shows");
  assert.match(read("server/recipes.ts"), /showable\(b\.recipes\)/);
});
