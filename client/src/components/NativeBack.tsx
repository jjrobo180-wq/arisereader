// Going back in the two Arise Reader iPhone apps. An app has no browser back button, so every
// screen past the home screen gets one (top left, under the status bar), and a swipe in from the left
// edge goes back too, the way iPhone apps do. With nothing to go back to, it opens the home screen.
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
  const [ownBack, setOwnBack] = useState(false);
  // Arise AAC: every screen has its own big Home or Back, chosen by looking at it, so no floating
  // button goes over it (it used to sit on top of the screen's own one).
  const floating = flavor !== "eyegaze";
  const show = isReaderApp() && !isHomeScreen(path);

  // Many screens already have their own Back at the top (the book, the quiz): then this one stays
  // out of the way (the edge swipe still works).
  useEffect(() => {
    if (!show) return;
    const look = () => setOwnBack(hasOwnBack());
    look();
    const t = window.setInterval(look, 700);
    return () => window.clearInterval(t);
  }, [show, path]);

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

  if (!show || ownBack || !floating) return null;
  return <button type="button" onClick={back} aria-label="Back" data-testid="native-back"
    className="fixed left-2 z-[600] inline-flex h-10 items-center gap-0.5 rounded-full bg-white/95 pl-2 pr-3.5 text-[15px] font-semibold text-[#5b4fe0] shadow-[0_4px_14px_rgba(20,15,60,.18)] ring-1 ring-black/[.06] backdrop-blur active:scale-95"
    style={{ top: "calc(var(--sat,env(safe-area-inset-top, 0px)) + 6px)" }}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
    Back
  </button>;
}

/** Where this component's own Back sits: top left, just under the clock (about 110 by 40). */
function pillBox(): { left: number; top: number; right: number; bottom: number } {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;top:var(--sat,env(safe-area-inset-top,0px));left:0;width:0;height:0;visibility:hidden";
  document.body.appendChild(probe);
  const sat = probe.getBoundingClientRect().top;
  probe.remove();
  return { left: 8, top: sat + 6, right: 8 + 112, bottom: sat + 6 + 40 };
}

/** A Back the screen shows itself near the top (words, a label, or an arrow or chevron pointing left), or anything
 *  the screen would have under this component's Back. Either way the floating Back stays away: it used to sit on
 *  top of a screen's own Back arrow and its header buttons (the owner, Dec 31, 2026: "a fix for all pages"). The
 *  swipe in from the left edge still goes back. */
export function hasOwnBack(): boolean {
  const pill = pillBox();
  const els = document.querySelectorAll<HTMLElement>('button, a, [role="button"], input, select, textarea, [role="tab"]');
  for (const el of Array.from(els)) {
    if (el.dataset.testid === "native-back" || el.closest('[data-testid="native-back"]')) continue;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0) || r.bottom <= 0) continue;
    const css = getComputedStyle(el);
    if (css.visibility === "hidden" || css.display === "none" || Number(css.opacity) === 0) continue;
    // Something of the screen's own would be covered.
    if (r.left < pill.right && r.right > pill.left && r.top < pill.bottom && r.bottom > pill.top) return true;
    if (r.top >= 160) continue;
    const aria = `${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""}`;
    const label = `${aria} ${el.textContent || ""}`.trim();
    // "Back", "Back to games", a screen's own "Home", or an arrow or chevron pointing left.
    if (/^(back|go back|← ?back|back to\b|←|‹|home\b)/i.test(label) || /\b(back|home|return)\b/i.test(aria)) return true;
    if (el.querySelector("svg.lucide-arrow-left, svg.lucide-chevron-left, svg.lucide-move-left, svg.lucide-circle-arrow-left, svg.lucide-undo-2")) return true;
  }
  // Words, a picture or a control of the screen's own right where the Back would go.
  const spots: Array<[number, number]> = [];
  for (const x of [pill.left + 8, (pill.left + pill.right) / 2, pill.right - 6]) for (const y of [pill.top + 6, (pill.top + pill.bottom) / 2, pill.bottom - 6]) spots.push([x, y]);
  for (const [x, y] of spots) {
    const under = document.elementsFromPoint(x, y).find((e) => !(e as HTMLElement).closest?.('[data-testid="native-back"]'));
    if (under && showsSomething(under)) return true;
  }
  return false;
}

/** Whether an element draws something a person would miss if covered: its own words, a picture or a control. */
function showsSomething(el: Element): boolean {
  if (el === document.body || el === document.documentElement || el.id === "root") return false;
  if (el.closest('button, a, [role="button"], input, select, textarea, label')) return true;
  if (/^(IMG|SVG|VIDEO|CANVAS|PICTURE)$/i.test(el.tagName) || el.closest("svg")) return true;
  for (const n of Array.from(el.childNodes)) if (n.nodeType === 3 && (n.textContent || "").trim()) return true;
  return false;
}
