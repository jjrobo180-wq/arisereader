// Going back in the two Arise Reader iPhone apps. An app has no browser back button, so every
// screen past the home screen that has no Back of its own gets one, and a swipe in from the left
// edge goes back too, the way iPhone apps do. With nothing to go back to, it opens the home screen.
//
// The Back never lies over the page (the owner, Dec 31, 2026: it covered things, doubled screens that have their own
// Back, and blinked on and off). It has a strip of its own under the clock: while it shows, html.native-back-on makes
// --sat 50px taller (reader-app.css), so every header and page, which all keep clear of --sat, moves down to make
// room. It shows only once the screen has settled with no Back of its own: the same answer twice in a row.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { isReaderApp, nativeFlavor } from "@/lib/nativeApp";

/** Screens that are a home of their own (or sign-in): no back button there. */
// "/subscribe" (an account that needs a plan) is a home too: every other Reader screen sends it back there,
// so a Back button on it went nowhere.
const HOMES = ["/", "/library", "/reader", "/eye-gaze-home", "/eye-gaze-parent", "/signin", "/register", "/teacher-signup", "/parent-signup", "/reset-password", "/subscribe"];
export const isHomeScreen = (path: string) => HOMES.includes(path.split("?")[0].replace(/\/+$/, "") || "/");

export default function NativeBack() {
  const [path, navigate] = useLocation();
  const trail = useRef<string[]>([]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const flavor = nativeFlavor();
  const home = flavor === "educator" ? "/reader" : flavor === "eyegaze" ? "/eye-gaze-home" : "/library";
  // Unknown until the screen settles: nothing shows, so a screen with its own Back never sees this one appear.
  const [ownBack, setOwnBack] = useState(true);
  // Arise AAC: every screen has its own big Home or Back, chosen by looking at it, so no floating
  // button goes over it (it used to sit on top of the screen's own one).
  const floating = flavor !== "eyegaze";
  const show = isReaderApp() && !isHomeScreen(path);

  // Many screens already have their own Back at the top (the book, the quiz): then this one stays
  // out of the way (the edge swipe still works).
  useEffect(() => {
    if (!show) return;
    setOwnBack(true);
    let last: boolean | null = null;
    const look = () => {
      const now = hasOwnBack();
      if (now === last) setOwnBack(now); // the same twice in a row: no blinking while the screen draws
      last = now;
    };
    const first = [window.setTimeout(look, 150), window.setTimeout(look, 450)];
    const t = window.setInterval(look, 800);
    return () => { first.forEach(window.clearTimeout); window.clearInterval(t); };
  }, [show, path]);
  const visible = show && !ownBack && floating;
  // The strip is the color of the page right under it, so the top of the screen stays one color.
  const [strip, setStrip] = useState("");
  useEffect(() => {
    if (!visible) return;
    const paint = () => setStrip(colorUnder());
    const t = [window.setTimeout(paint, 60), window.setTimeout(paint, 400)];
    const i = window.setInterval(paint, 1500);
    return () => { t.forEach(window.clearTimeout); window.clearInterval(i); };
  }, [visible, path]);
  // The strip under the clock (reader-app.css, html.native-back-on).
  useEffect(() => {
    document.documentElement.classList.toggle("native-back-on", visible);
    return () => document.documentElement.classList.remove("native-back-on");
  }, [visible]);

  // The screens visited since the last home screen, so Back goes to the one before and never leaves
  // the app (with nothing behind it, it opens the home screen). Coming back to a screen already on the
  // trail cuts the trail there, so going round in a circle never makes Back go round it again.
  useEffect(() => {
    if (isHomeScreen(path)) { trail.current = [path]; return; }
    const t = trail.current, at = t.indexOf(path);
    if (at >= 0) trail.current = t.slice(0, at + 1);
    else t.push(path);
  }, [path]);
  // Back goes to the screen before by name (replacing this one), never the browser's history, which
  // the screens' own Home buttons add to: that's what sent people back and forth in a loop.
  const back = () => {
    const t = trail.current;
    if (t.length > 1) { t.pop(); navigate(t[t.length - 1], { replace: true }); }
    else { trail.current = [home]; navigate(home, { replace: true }); }
  };

  // Swipe in from the left edge.
  useEffect(() => {
    if (!show) return;
    const down = (e: TouchEvent) => { const t = e.touches[0]; start.current = t && t.clientX < 24 ? { x: t.clientX, y: t.clientY } : null; };
    const up = (e: TouchEvent) => {
      const s = start.current; start.current = null;
      const t = e.changedTouches[0];
      if (s && t && t.clientX - s.x > 80 && Math.abs(t.clientY - s.y) < 60) back();
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchend", up, { passive: true });
    return () => { window.removeEventListener("touchstart", down); window.removeEventListener("touchend", up); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // The strip measures the clock's own room (--sat-clock, reader-app.css), not --sat, which grows by the strip itself.
  if (!visible) return null;
  return <div data-testid="native-back-strip" className="pointer-events-none fixed inset-x-0 top-0 z-[600]"
    style={{ height: "calc(var(--sat-clock, 0px) + 50px)", background: strip || "transparent" }}>
    <button type="button" onClick={back} aria-label="Back" data-testid="native-back"
      className="pointer-events-auto absolute left-2 inline-flex h-10 items-center gap-0.5 rounded-full bg-white/95 pl-2 pr-3.5 text-[15px] font-semibold text-[#5b4fe0] shadow-[0_4px_14px_rgba(20,15,60,.18)] ring-1 ring-black/[.06] backdrop-blur active:scale-95"
      style={{ top: "calc(var(--sat-clock, 0px) + 5px)" }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
      Back
    </button>
  </div>;
}

/** A Back the screen shows itself near its top: the word, a label, or an arrow or chevron pointing left. Measured from
 *  the top of the page, not the screen, so scrolling a header away never brings this Back in. The swipe in from the
 *  left edge works on every screen either way. */
export function hasOwnBack(): boolean {
  const els = document.querySelectorAll<HTMLElement>('button, a, [role="button"]');
  for (const el of Array.from(els)) {
    if (el.dataset.testid === "native-back" || el.closest('[data-testid="native-back"]')) continue;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) continue;
    const fixed = !!el.closest(".fixed, .sticky, [style*='position: fixed'], [style*='position: sticky']");
    const top = fixed ? r.top : r.top + window.scrollY;
    if (top >= 240) continue;
    const css = getComputedStyle(el);
    if (css.visibility === "hidden" || Number(css.opacity) === 0) continue;
    const aria = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
    const label = `${aria} ${el.textContent || ""}`.trim();
    // "Back", "Back to games", a screen's own "Home", or an arrow or chevron pointing left.
    if (/^(back|go back|← ?back|back to\b|←|‹|home\b)/i.test(label) || /\b(back|home|return)\b/i.test(aria)) return true;
    if (el.querySelector("svg.lucide-arrow-left, svg.lucide-chevron-left, svg.lucide-move-left, svg.lucide-circle-arrow-left, svg.lucide-undo-2, svg.lucide-house, svg.lucide-home")) return true;
  }
  return false;
}

/** The color of the page just under the Back's strip: the first background that isn't see-through, or the page's. */
function colorUnder(): string {
  const strip = document.querySelector<HTMLElement>('[data-testid="native-back-strip"]');
  const y = (strip?.getBoundingClientRect().bottom ?? 100) + 3;
  const hit = document.elementsFromPoint(window.innerWidth / 2, y).find((e) => !(e as HTMLElement).closest?.('[data-testid="native-back-strip"]'));
  for (let el: Element | null = hit || null; el; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor;
    if (bg && bg !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(bg)) return bg;
  }
  return getComputedStyle(document.body).backgroundColor || "";
}
