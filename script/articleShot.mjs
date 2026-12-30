// The DSST article about Arise Reader, at the iPhone 6.9" size, for slide 9 of the "Arise Reader App Store
// screenshots" design. The site's header, logo, menus, cookie notice and footer are taken off before the picture.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const URL = "https://blog.dsstpublicschools.org/a-teacher-an-idea-and-a-new-way-to-inspire-reading";
const out = "article-shot";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 440, height: 868 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
});
await page.goto(URL, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(2500);
const report = await page.evaluate(() => {
  const gone = [];
  const kill = (el, why) => { if (el && el.isConnected) { gone.push(`${why}: <${el.tagName.toLowerCase()} class="${el.className}">`); el.remove(); } };
  for (const el of document.querySelectorAll("header, nav, footer, [role=banner], [role=navigation], [role=contentinfo]")) kill(el, "chrome");
  for (const el of document.querySelectorAll("[id*=cookie i], [class*=cookie i], [id*=hs-banner i], [id*=hs-eu i], [class*=popup i], [class*=modal i]")) kill(el, "notice");
  for (const el of document.querySelectorAll("img, svg")) {
    const t = `${el.getAttribute("alt") || ""} ${el.getAttribute("src") || ""} ${el.getAttribute("class") || ""} ${el.closest("a")?.getAttribute("class") || ""}`;
    if (/logo|brand/i.test(t)) kill(el.closest("a") || el, "logo");
  }
  for (const el of document.querySelectorAll("[class*=logo i], [id*=logo i], [class*=share i], [class*=social i], [class*=subscribe i], [class*=breadcrumb i]")) kill(el, "extra");
  // anything still fixed or sticky to the screen
  for (const el of document.querySelectorAll("body *")) {
    const p = getComputedStyle(el).position;
    if (p === "fixed" || p === "sticky") kill(el, "fixed");
  }
  const h1 = document.querySelector("h1");
  const top = h1 ? h1.getBoundingClientRect().top + scrollY : 0;
  return { gone, h1: h1?.textContent?.trim(), top, images: [...document.images].map((i) => i.src).slice(0, 12) };
});
// Start where the article does: the featured picture if it sits just above the title, else the title.
const start = await page.evaluate((h1Top) => {
  const pic = [...document.images].find((i) => /featured|Image%20%2835|Image \(35/i.test(`${i.alt} ${i.src}`));
  const picTop = pic ? pic.getBoundingClientRect().top + scrollY : null;
  const t = picTop !== null && picTop < h1Top ? picTop : h1Top;
  return Math.max(0, t - 28);
}, report.top);
await page.evaluate((y) => window.scrollTo(0, y), start);
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/article.png` });
await page.evaluate((y) => window.scrollTo(0, y), start + 700);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/article-2.png` });
await page.screenshot({ path: `${out}/article-full.png`, fullPage: true, scale: "css" });
writeFileSync(`${out}/report.json`, JSON.stringify({ ...report, start }, null, 2));
console.log(JSON.stringify({ ...report, start }, null, 2));
await browser.close();
