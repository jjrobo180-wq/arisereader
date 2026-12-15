// Temporary: shows where the recipe library's photo lookup loses photos (run on a GitHub runner).
import { libraryRecipes, lookupPhotos } from "../shared/recipeLibrary";
const UA = "AriseToDo/1.0 (https://arisetodo.com; recipe photos)";
const log: string[] = [];
const getJson = async (url: string) => {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
  const j: any = await r.json().catch(() => null);
  const pages = j?.query?.pages ?? [];
  log.push(`${r.status} ${url.includes("commons") ? "commons" : "wiki"} pages=${pages.length} thumbs=${pages.filter((p: any) => p.thumbnail).length} ii=${pages.filter((p: any) => p.imageinfo).length} cont=${JSON.stringify(j?.continue ?? null)} warn=${JSON.stringify(j?.warnings ?? null).slice(0, 300)} err=${JSON.stringify(j?.error ?? null).slice(0, 300)}`);
  if (log.length <= 2) console.log("SAMPLE", url.slice(0, 300), "\n", JSON.stringify(j).slice(0, 2500));
  return j;
};
const list = libraryRecipes();
const out = await lookupPhotos(list.map((r) => r.wiki), getJson);
console.log(log.join("\n"));
console.log("FOUND", out.size, "of", new Set(list.map((r) => r.wiki)).size);
