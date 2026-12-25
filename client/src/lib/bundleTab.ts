// Opening one page of a bundle plugin (Money's Gift cards, Jars, Tips…; shared/appBundles.ts) from the store, the menu,
// search or a link: the bundle opens on that page, not on its first one (the audit, Dec 25, 2026: a tip calculator
// opened on "Let's build your budget"). The hub says which page; BundleApp picks it up when it draws or while open.
export const BUNDLE_TAB_EVENT = "arise-bundle-tab";
let pending: string | null = null;

/** The hub asks for one page of the bundle now showing. */
export function openBundleTab(id: string): void {
  pending = id;
  try { window.dispatchEvent(new CustomEvent(BUNDLE_TAB_EVENT, { detail: id })); } catch { /* no window (tests) */ }
}

/** The page asked for, if it is one of these pages (and then it is used up). */
export function takeBundleTab(pages: readonly string[]): string | null {
  if (pending && pages.includes(pending)) { const id = pending; pending = null; return id; }
  return null;
}
