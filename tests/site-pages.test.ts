// The pages under the Todo Super App home page (Dec 31, 2026, the owner: "Make the features page match the color and
// style of the home page, same with split screen, foldables, update the plugin store to match the new plugin store…
// make about match… update whatever you need to update on the download tab… has the iPhone, Mac link etc", and take
// Teams, Cooked PT, iPhone Duo to-do app, Duo guide, Arise Notes, To-do list with notes and Cooked Fitness out of the
// footer). They share the home page's colors, type, header and footer through client/public/site-kit/.
// Run with: npx tsx --test tests/site-pages.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (p: string) => readFileSync(`client/public/${p}`, "utf8");
const home = read("educator.html");
const footerNav = (h: string) => h.match(/<footer class="site-footer">[\s\S]*?(<nav aria-label="Footer">[\s\S]*?<\/nav>)/)?.[1] ?? "";
const GONE = ["/teams/", "/cooked-pt/", "/iphone-duo-to-do-app/", "/iphone-duo-split-screen-guide/", "/notes/", "/to-do-list-with-notes/", "/cooked/"];
const PAGES = ["features/index.html", "split-screen-to-do-app/index.html", "foldable-phone-to-do-app/index.html", "about/index.html", "download/index.html", "plugin-store/index.html"];

test("the home footer has the eight links the owner kept, and none of the seven he took out", () => {
  const nav = footerNav(home);
  const links = [...nav.matchAll(/<a class="footer-link" href="([^"]+)">([^<]+)<\/a>/g)].map((m) => `${m[2]} ${m[1]}`);
  assert.deepEqual(links, ["All features /features/", "Split screen /split-screen-to-do-app/", "Foldables /foldable-phone-to-do-app/", "Plugin Store /plugin-store/",
    "Download /download/", "About /about/", "Sign in /app#/signin", "Create account /app#/signin?create"]);
  const guides = home.match(/<div class="guides"[\s\S]*?<\/div>/)?.[0] ?? "";
  for (const g of GONE) assert.ok(!guides.includes(`href="${g}"`) && !nav.includes(`href="${g}"`), g);
  assert.ok(!home.includes('href="/iphone-duo-to-do-app/"'), "the FAQ's fold link goes to Foldables");
});

test("every page under the home page has its colors, type, header and footer", () => {
  const css = read("site-kit/site.css"), js = read("site-kit/site.js");
  const tokens = home.match(/:root\{color-scheme:light;--bg:[^}]*\}/)?.[0];
  assert.ok(tokens && css.includes(tokens), "the same color tokens as the home page");
  for (const c of [".top{position:sticky", ".links{display:flex", "footer nav{display:grid", ".btn.acc{", ".store{", ".kick{", ".band{", ".cta{"]) assert.ok(css.includes(c), c);
  assert.match(js, /getElementById\("mtog"\)/); assert.match(js, /fetch\("\/app-links\.json"/); assert.ok(!/innerHTML/.test(js));
  for (const f of PAGES) {
    const h = read(f);
    assert.match(h, /family=Inter:wght@400;500;600;700;800&family=Inter\+Tight:wght@600;700;800/, f);
    assert.match(h, /<link rel="stylesheet" href="\/site-kit\/site\.css\?v=\d+">/, f);
    assert.match(h, /<script src="\/site-kit\/site\.js\?v=\d+" defer><\/script>/, f);
    assert.match(h, /<div class="top site-header" id="nav">[\s\S]*?<a class="logo" href="\/" aria-label="Todo Super App home"><img src="\/home-v2\/img\/app-icon\.png"/, f);
    assert.match(h, /<nav class="links nav-links" id="navLinks" aria-label="Main navigation"><a href="\/plugin-store\/"/, f);
    assert.equal(footerNav(h), footerNav(home), `${f}: the home footer`);
    assert.doesNotMatch(h, /DM\+Sans|Manrope|Poppins|#f59e0b|#0b0b0d/i, `${f}: nothing of the old looks`);
    for (const g of GONE) assert.ok(!h.includes(`href="${g}"`), `${f} links ${g}`);
    assert.ok(!/innerHTML/.test(h), `${f} never writes HTML`);
  }
});

test("Download has the App Store for every Apple device, and the computers' installers", () => {
  const h = read("download/index.html");
  for (const d of ["iphone", "ipad", "mac", "watch", "tv"]) assert.match(h, new RegExp(`data-os="${d}"[\\s\\S]*?<a class="store" data-app-link href="https://apps\\.apple\\.com/us/app/arise-to-do-super-app/id6828284417">`), d);
  for (const n of ["iPhone", "iPad", "Mac", "Apple Watch", "Apple TV", "Windows", "Linux"]) assert.ok(h.includes(`<h3>${n}</h3>`), n);
  assert.match(h, /https:\/\/arisetodo\.com\/download\/desktop\/Arise-To-Duo-Setup\.exe/);
  assert.match(h, /Arise-To-Duo-linux\.AppImage/); assert.match(h, /Arise-To-Duo-linux\.deb/);
  assert.match(h, /<a class="btn" href="\/app">Open Todo Super App<\/a>/);
  assert.match(h, /Windows protected your PC/);
  assert.match(h, /card\.querySelector\("\.tag"\)\.textContent = "Your device"/, "the visitor's device comes first");
});

test("the website's Plugin Store is the app's new one: movie posters, in its Day mode", () => {
  const h = read("plugin-store/index.html"), app = readFileSync("client/src/components/plugin-store/StorePosters.tsx", "utf8");
  assert.ok(existsSync("client/public/site-kit/bebas-neue-latin.woff2"), "the posters' letters");
  assert.match(h, /font-family:"Bebas Neue";src:url\(\/site-kit\/bebas-neue-latin\.woff2\)/);
  // The same poster colors and letter sizes as the app (posterColors, posterType).
  assert.match(app, /ground: mix\(hex, "#000000", 0\.64\), art: light < 62 \? mix\(hex, "#ffffff", 0\.34\) : hex/);
  assert.match(h, /ground: mix\(hex, "#000000", 0\.64\), art: light < 62 \? mix\(hex, "#ffffff", 0\.34\) : hex/);
  assert.match(h, /\(82 \/ \(longest \* 0\.43\)\)\.toFixed\(1\) \+ "cqw\)"/);
  assert.match(h, /cdn\.jsdelivr\.net\/npm\/lucide@0\.453\.0\/dist\/umd\/lucide\.min\.js/, "the app's own icons (lucide-react 0.453)");
  assert.match(readFileSync("package.json", "utf8"), /"lucide-react": "\^0\.453\.0"/);
  assert.match(h, /the first letter of its name until the icons have loaded/, "letters if the icons can't load");
  for (const k of ["haven-city", "checkers", "math-duel"]) assert.ok(h.includes(`"${k}"`) || h.includes(` ${k}:`), k);
  assert.match(h, /\.chip\[aria-pressed=true\]::after/, "the sections in the posters' letters, underlined");
});
