// Day ⇄ night happens at once (the owner, Dec 20, 2026: "I don't want an adjusting, it should be done immediately when
// switching to dark mode"). Many rows, buttons and icons carry a colour transition (Tailwind's `transition`,
// `transition-colors`), so a switch used to fade each of them on its own clock: for a moment the menu showed dark text
// on the dark panel. While night mode, the hub's theme or the Lilac colour changes, <html> takes `theme-instant` for one
// frame, which turns every transition off (index.css), so the new colours are painted in one go and any fade already
// running ends where it was going.
const NIGHT_CLASSES = /(^|\s)(todo-night|hub-night|dark)(\s|$)/;
const WATCHED = ["data-phone-night", "data-quiet-night", "data-hub-night", "data-hub-theme", "data-lilac-off", "data-theme", "class"];

let frame = 0;
/** Turns transitions off until the next frame has been painted with the new colours. */
export function instantTheme(): void {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.classList.add("theme-instant");
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => html.classList.remove("theme-instant")); });
}

/** Whether a change to an element's attribute switched its look (night on or off, another theme, Lilac off). */
export function switchesLook(attr: string | null, before: string | null, after: string | null): boolean {
  if (attr !== "class") return before !== after;
  return NIGHT_CLASSES.test(before ?? "") !== NIGHT_CLASSES.test(after ?? "");
}

let installed = false;
/** Watches the whole page for a switch of look, once (main.tsx). */
export function installInstantTheme(): void {
  if (installed || typeof MutationObserver === "undefined" || typeof document === "undefined") return;
  installed = true;
  new MutationObserver((changes) => {
    for (const c of changes) {
      if (switchesLook(c.attributeName, c.oldValue, (c.target as Element).getAttribute(c.attributeName!))) { instantTheme(); return; }
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: WATCHED });
}
