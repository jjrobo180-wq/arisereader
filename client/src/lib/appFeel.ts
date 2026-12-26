// How Todo Super App feels to touch, in every hub (LifeHub, FamilyHub and WorkHub): one listener and one style
// sheet, turned on by useAppFeel() in pages/AriseTodo.tsx and pages/TeacherHub.tsx.
//
// Haptics (iPhone app only, lib/haptics.ts):
//   - moving between tabs and segmented options: a selection tick
//   - the + button: a medium bump
//   - checking something off (a checkbox or a switch turning on): success; turning it back off: a light tap
//   - anything marked data-haptic="selection|light|medium|heavy|success|warning|error" (or "none" to skip)
// Ordinary buttons get no tap, the way iPhone apps do it.
//
// Animation (everywhere, and none for people who ask their device for less motion):
//   - the hub's page eases in when you switch to another part of it (the element marked data-feel-pane)
//   - a tab's icon pops when it becomes the current one
//   - a checkbox pops when it's checked
//   - buttons press in slightly under a finger
import { useEffect, useRef } from "react";
import { haptic, type HapticKind } from "@/lib/haptics";

const KINDS = new Set<HapticKind>(["selection", "light", "medium", "heavy", "success", "warning", "error"]);
const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
const isChecked = (el: Element) => el instanceof HTMLInputElement ? el.checked : el.getAttribute("aria-checked") === "true" || el.getAttribute("aria-pressed") === "true";

export const FEEL_CSS = `
@media (prefers-reduced-motion: no-preference) {
  html.duo-feel button:not(:disabled):active, html.duo-feel [role="button"]:active { transition: transform .12s ease; }
  html.duo-feel [data-duo-chrome] [aria-current="page"] svg, html.duo-feel [role="tab"][aria-selected="true"] svg { animation: duoFeelPop .38s cubic-bezier(.3,1.6,.5,1); }
  html.duo-feel input[type="checkbox"]:checked, html.duo-feel [role="checkbox"][aria-checked="true"] { animation: duoFeelCheck .34s cubic-bezier(.3,1.7,.5,1); }
}
@keyframes duoFeelPop { 0% { transform: scale(.82); } 55% { transform: scale(1.14) translateY(-1px); } 100% { transform: none; } }
@keyframes duoFeelCheck { 0% { transform: scale(.7); } 60% { transform: scale(1.18); } 100% { transform: none; } }
`;

let users = 0;
let onClick: ((e: MouseEvent) => void) | null = null;

function install() {
  if (users++ > 0 || typeof document === "undefined") return;
  document.documentElement.classList.add("duo-feel");
  if (!document.getElementById("duo-feel-css")) {
    const style = document.createElement("style"); style.id = "duo-feel-css"; style.textContent = FEEL_CSS; document.head.appendChild(style);
  }
  onClick = (e: MouseEvent) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t) return;
    const marked = t.closest("[data-haptic]");
    if (marked) { const k = marked.getAttribute("data-haptic") as HapticKind; if (KINDS.has(k)) haptic(k); return; }
    const box = t.closest('input[type="checkbox"], [role="checkbox"], [role="switch"]');
    if (box) {
      // Read the new state once the click has been handled (React re-renders first).
      requestAnimationFrame(() => haptic(isChecked(box) ? "success" : "light"));
      return;
    }
    // Task check buttons that aren't checkboxes ("Complete Buy milk" / "Reopen Buy milk").
    const done = t.closest('[aria-label^="Complete "], [aria-label^="Reopen "], [aria-label^="Mark done"]');
    if (done) { haptic(/^Reopen/.test(done.getAttribute("aria-label") || "") ? "light" : "success"); return; }
    if (t.closest("[data-add-toggle]")) { haptic("medium"); return; }
    if (t.closest('[role="tab"], [role="radio"], [data-duo-chrome] button, [aria-current]')) haptic("selection");
  };
  document.addEventListener("click", onClick, true);
}

function uninstall() {
  if (--users > 0 || typeof document === "undefined") return;
  document.documentElement.classList.remove("duo-feel");
  if (onClick) document.removeEventListener("click", onClick, true);
  onClick = null;
}

/** Turns the feel on while a hub is open. `pane` names what the hub shows; when it changes, the element marked
 *  data-feel-pane fades in (opacity only: a transform would move its fixed sheets for a moment; and without being remade, so nothing in it loses its place). */
export function useAppFeel(pane: string): void {
  useEffect(() => { install(); return uninstall; }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced()) return;
    const el = document.querySelector<HTMLElement>("[data-feel-pane]");
    try { el?.animate?.([{ opacity: 0.001 }, { opacity: 1 }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" }); } catch { /* no animation */ }
  }, [pane]);
}
