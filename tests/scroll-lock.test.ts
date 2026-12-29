import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const css = () => new Proxy({} as Record<string, string>, { get: (t, k: string) => t[k] ?? "" });
const html = { style: css(), clientWidth: 1000 };
const body = { style: css() };
(globalThis as any).document = { documentElement: html, body };
(globalThis as any).window = { innerWidth: 1000, scrollY: 0, scrollTo() {} };

test("overlapping locks: the page scrolls again once the last one lets go, in any order", async () => {
  const { lockPageScroll, pageScrollHolds } = await import("../client/src/lib/scrollLock");
  // Phone-style Home pins the page, the apps grid opens over it, an app is picked: Home closes first, then the grid.
  const home = lockPageScroll({ fixed: true });
  assert.equal(body.style.position, "fixed");
  const grid = lockPageScroll();
  home();
  assert.equal(body.style.overflow, "hidden", "still held by the grid");
  assert.equal(body.style.position, "", "no longer pinned once the full-screen view is gone");
  grid();
  assert.equal(body.style.overflow, "", "the page scrolls again");
  assert.equal(html.style.overflow, "");
  assert.equal(pageScrollHolds(), 0);
  // The other order, and a release called twice.
  const a = lockPageScroll(), b = lockPageScroll({ fixed: true });
  a(); a(); b();
  assert.equal(body.style.overflow, ""); assert.equal(body.style.position, "");
});

test("nothing sets the page's scroll by hand any more: everything goes through lockPageScroll", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n)) files.push(p); } };
  walk(new URL("../client/src", import.meta.url).pathname);
  // Any spelling: html.style.overflow, document.body.style, a style object kept in a variable (body.overflow = ...), and
  // pinning the page by hand (body position fixed). Nine views did one of these on their own (Dec 28, 2026) and could
  // leave the page locked after closing in the wrong order. An email's own frame (d.documentElement) is its own page.
  const byHand = /(?:\b(?:html|body|b|root|doc|page)\.style\.overflow|\bbody\.overflow)\s*=\s*["'](?:hidden|clip)["']|\b(?:body|b)(?:\.style)?\.position\s*=\s*["']fixed["']/;
  const bad = files.filter((f) => !f.endsWith("scrollLock.ts") && (/body\.style\.overflow\s*=(?!=)/.test(readFileSync(f, "utf8")) || byHand.test(readFileSync(f, "utf8"))));
  assert.deepEqual(bad, []);
});

// The owner (Dec 28, 2026): "random freeze scrolling". A page left locked by hand, with nothing holding the lock and
// nothing on screen, is put back the next time someone tries to scroll, where it was.
test("a page left locked by hand with nothing on screen scrolls again, at the same place", async () => {
  const { unstick, pageScrollHolds } = await import("../client/src/lib/scrollLock");
  assert.equal(pageScrollHolds(), 0);
  let went = -1;
  (globalThis as any).window.scrollTo = (_x: number, y: number) => { went = y; };
  (globalThis as any).document.querySelectorAll = () => [];
  html.style.overflow = "hidden"; body.style.overflow = "hidden"; body.style.position = "fixed"; body.style.top = "-300px"; body.style.width = "100%";
  assert.equal(unstick(), true);
  assert.equal(html.style.overflow, ""); assert.equal(body.style.overflow, ""); assert.equal(body.style.position, ""); assert.equal(body.style.top, "");
  assert.equal(went, 300, "back where it was");
  assert.equal(unstick(), false, "nothing to do when the page isn't locked");
  delete (globalThis as any).document.querySelectorAll;
  const src = readFileSync(new URL("../client/src/lib/scrollLock.ts", import.meta.url), "utf8");
  assert.match(src, /for \(const ev of \["touchend", "wheel"\]\) document\.addEventListener\(ev, tryUnstick, \{ passive: true \}\);/, "tried when someone scrolls");
  assert.match(src, /'\[role="dialog"\],\[aria-modal="true"\],dialog\[open\]'/, "pop-ups are found without reading every element's style");
  assert.match(src, /else idle\(sweep\);/, "the sweep waits for the phone's idle time");
});

test("scrolling never waits for the app's JavaScript: no touch listener that can cancel it on the whole page", () => {
  const main = readFileSync(new URL("../client/src/main.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(main, /addEventListener\("touchmove"/);
  assert.match(main, /document\.addEventListener\("gesturestart", stop, \{ passive: false \}\);/, "a pinch is still stopped");
  const strip = readFileSync(new URL("../client/src/lib/clockStrip.ts", import.meta.url), "utf8");
  assert.match(strip, /if \(\(seeThrough \|\| changed\) && last - lastFull > wait && !scrolling\(\)\) \{/, "no full look while scrolling");
  assert.match(strip, /Math\.max\(16, last \+ \(scrolling\(\) \? 250 : 90\) - Date\.now\(\)\)/, "a quick look at most every quarter second while scrolling");
  assert.match(strip, /window\.addEventListener\("scroll", onScroll, \{ capture: true, passive: true \}\);/);
});

// The owner (Dec 6, 2026): "I can't scroll my app at all". A lock left behind by something no longer on screen is let go.
test("a lock with nothing on screen to hold it is let go, so the app can always scroll again", () => {
  const src = readFileSync(new URL("../client/src/lib/scrollLock.ts", import.meta.url), "utf8");
  assert.match(src, /function sweep\(\) \{\n  if \(!holds\.size \|\| overlayShown\(\)\) return;\n  holds\.clear\(\);\n  apply\(\);/);
  assert.match(src, /document\.addEventListener\("visibilitychange"/);
  assert.match(src, /holds\.add\(hold\);\n  apply\(\);\n  watchHolds\(\);/);
});
