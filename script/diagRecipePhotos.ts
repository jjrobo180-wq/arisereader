// Temporary: checks every picked Commons file exists, is free, and has a 960px picture (run on a GitHub runner).
import { PHOTO_FILES } from "./diagPhotos";
const UA = "AriseToDo/1.0 (https://arisetodo.com; recipe photos)";
const free = /^(cc|public domain|pd|cc0|gfdl|attribution|no restrictions|copyrighted free use)/i;
const entries = Object.entries(PHOTO_FILES);
for (let i = 0; i < entries.length; i += 25) {
  const chunk = entries.slice(i, i + 25);
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=960&iiextmetadatafilter=LicenseShortName&titles=${encodeURIComponent(chunk.map(([, f]) => "File:" + f).join("|"))}`;
  const j: any = await (await fetch(u, { headers: { "User-Agent": UA } })).json();
  const norm = new Map((j.query?.normalized ?? []).map((n: any) => [n.to, n.from]));
  const pages = new Map((j.query?.pages ?? []).map((p: any) => [norm.get(p.title) ?? p.title, p]));
  for (const [id, f] of chunk) {
    const p: any = pages.get("File:" + f); const ii = p?.imageinfo?.[0]; const lic = ii?.extmetadata?.LicenseShortName?.value ?? "";
    console.log(`CHK ${p && !p.missing && ii && free.test(lic) && ii.thumburl ? "OK " : "BAD"} ${id} | ${f} | ${lic} | ${ii?.thumburl ?? (p?.missing ? "missing" : "?")}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}
