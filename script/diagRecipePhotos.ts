// Temporary: lists every recipe's resolved Wikipedia page and photo file (run on a GitHub runner).
import { libraryRecipes, lookupPhotos } from "../shared/recipeLibrary";
const UA = "AriseToDo/1.0 (https://arisetodo.com; recipe photos)";
const hop = new Map<string, string>(), file = new Map<string, string>();
const getJson = async (url: string) => {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
  const j: any = await r.json();
  if (url.includes("en.wikipedia")) {
    for (const n of [...(j?.query?.normalized ?? []), ...(j?.query?.redirects ?? [])]) hop.set(n.from, n.to);
    for (const p of j?.query?.pages ?? []) file.set(p.title, p.missing ? "MISSING-ARTICLE" : p.pageimage ?? "NO-IMAGE");
  }
  return j;
};
const list = libraryRecipes();
const out = await lookupPhotos(list.map((r) => r.wiki), getJson);
for (const r of list) {
  let n = r.wiki; for (let k = 0; k < 4 && hop.has(n); k++) n = hop.get(n)!;
  console.log(`ROW ${out.has(r.wiki) ? "OK  " : "MISS"} ${r.id} | ${r.title} | ${r.wiki}${n !== r.wiki ? " -> " + n : ""} | ${file.get(n) ?? "?"}`);
}
console.log("FOUND", list.filter((r) => out.has(r.wiki)).length, "of", list.length, "recipes");
