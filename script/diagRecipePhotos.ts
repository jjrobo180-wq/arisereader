// Temporary: Commons photo candidates for recipes whose article photo isn't the dish (run on a GitHub runner).
import { readFileSync } from "node:fs";
const UA = "AriseToDo/1.0 (https://arisetodo.com; recipe photos)";
const get = async (u: string) => (await fetch(u, { headers: { "User-Agent": UA } })).json() as Promise<any>;
const API = "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2";
const free = /^(cc|public domain|pd|cc0|attribution|no restrictions|copyrighted free use)/i;
for (const line of readFileSync("script/diagQueries.txt", "utf8").trim().split("\n")) {
  const [id, q] = line.split("|");
  const s = await get(`${API}&list=search&srnamespace=6&srlimit=12&srsearch=${encodeURIComponent(q + " filetype:bitmap")}`);
  const titles = (s?.query?.search ?? []).map((r: any) => r.title);
  if (!titles.length) { console.log(`CAND ${id} | NONE`); continue; }
  const ii = await get(`${API}&prop=imageinfo&iiprop=size%7Cextmetadata&iiextmetadatafilter=LicenseShortName&titles=${encodeURIComponent(titles.join("|"))}`);
  const byTitle = new Map((ii?.query?.pages ?? []).map((p: any) => [p.title, p]));
  const ok = titles.map((t: string) => byTitle.get(t) as any).filter((p: any) => p?.imageinfo?.[0] && free.test(String(p.imageinfo[0].extmetadata?.LicenseShortName?.value ?? "")) && p.imageinfo[0].width >= 500);
  console.log(`CAND ${id} | ${ok.slice(0, 8).map((p: any) => `${p.title.replace(/^File:/, "")} (${p.imageinfo[0].width})`).join(" ;; ")}`);
}
