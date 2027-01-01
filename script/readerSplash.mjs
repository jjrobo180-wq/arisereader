// Arise Reader's launch screen picture (reader/ios-app/splash/splash-2732x2732.png), made from the start screen
// markup in client/index.html (between reader-boot:start and reader-boot:end), so the launch screen and the
// start screen the app shows next are the same picture.
//
// The launch screen fills the iPhone's screen with this square picture by height (Capacitor's LaunchScreen
// storyboard, aspect fill), so the design sits in its middle strip, 390 wide for 844 high.
//
//   node script/readerSplash.mjs   (needs Playwright: npx playwright install chromium, or PLAYWRIGHT=<its index.js>
//                                   and CHROME_PATH=<an installed Chrome>)
import { readFileSync, mkdirSync } from "node:fs";

const pw = await import(process.env.PLAYWRIGHT || "playwright");
const chromium = pw.chromium || pw.default?.chromium;
const html = readFileSync("client/index.html", "utf8");
const part = html.split("<!-- reader-boot:start -->")[1]?.split("<!-- reader-boot:end -->")[0];
if (!part) throw new Error("No reader-boot part in client/index.html");
const page = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}</style></head><body>
<div id="root"></div><script>window.__readerBootSplash = true;</script>${part}</body></html>`;

const out = "reader/ios-app/splash";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const tab = await browser.newPage({ viewport: { width: 2732, height: 2732 }, deviceScaleFactor: 1 });
await tab.setContent(page, { waitUntil: "load" });
await tab.evaluate(() => document.fonts.ready);
await tab.screenshot({ path: `${out}/splash-2732x2732.png` });
await browser.close();
console.log(`${out}/splash-2732x2732.png`);
