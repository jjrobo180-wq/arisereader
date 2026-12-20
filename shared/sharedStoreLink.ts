// Where a "shared with you" notification opens (the owner, Dec 12, 2026: a shared plugin opened the Arise Apps list).
// It opens the Plugin Store on that plugin, so the person sees what was shared and can add it if they don't have it
// yet. A shared page that isn't its own plugin opens the bundle it belongs to (Grocery → Kitchen); anything else, or
// more than one thing at once, opens Linked profiles, where every share is listed and accepted.
import { pluginsFor } from "./pluginStore";
import { BUNDLE_PARENT } from "./appBundles";
import { sharedAppById } from "./sharedApps";

/** The LifeHub Plugin Store plugin for a shared app id ("life:grocery" → "life-kitchen"), or null. */
export function storePluginForShared(sharedId: string): { id: string; name: string } | null {
  const app = sharedAppById(sharedId);
  if (!app) return null;
  const plugins = pluginsFor("life", { teacher: false });
  const bySection = (s: string) => plugins.find((p) => p.target.kind === "section" && p.target.section === s && !p.retired);
  const p = bySection(app.section) ?? (BUNDLE_PARENT.get(app.section) ? plugins.find((x) => x.id === `life-${BUNDLE_PARENT.get(app.section)}` && !x.retired) : undefined);
  return p ? { id: p.id, name: p.name } : null;
}

/** The link a share notification opens: the store on the one shared plugin, or Linked profiles. */
export function sharedNotifyUrl(sharedIds: string[], ownerName: string): string {
  const one = sharedIds.length === 1 ? storePluginForShared(sharedIds[0]) : null;
  if (!one) return "/#/lifehub?go=linked";
  return `/#/lifehub?go=store&plugin=${encodeURIComponent(one.id)}&by=${encodeURIComponent(ownerName.slice(0, 60))}`;
}

/** Todo Super App on the App Store, for a share invite sent to someone without the app (kept equal to
 *  client/public/app-links.json "todo" by tests/shared-store-link.test.ts). */
export const TODO_APP_STORE_URL = "https://apps.apple.com/us/app/arise-to-do-super-app/id6828284417";
