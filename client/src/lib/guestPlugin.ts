// The Plugin Store for visitors (client/public/plugin-store/, Dec 8, 2026): a visitor who taps Add on a plugin
// is asked to make a free account, and that plugin is remembered here. Their hub opens the Plugin Store on it
// the first time it loads after they sign in, one tap from added. Kept for 3 days, used once.
export const GUEST_PLUGIN_KEY = "arise-guest-plugin";

/** The plugin a visitor picked before signing up, for this hub ("life" or "work"), taken once. Templates
 *  ("tpl:...") open the store without a plugin page. */
export function takeGuestPlugin(hub: "life" | "work", now = Date.now()): { id: string | null } | null {
  try {
    const j = JSON.parse(localStorage.getItem(GUEST_PLUGIN_KEY) || "null");
    if (!j || typeof j.id !== "string" || typeof j.at !== "number") return null;
    if (now - j.at > 3 * 864e5) { localStorage.removeItem(GUEST_PLUGIN_KEY); return null; }
    if (j.hub !== hub) return null;
    localStorage.removeItem(GUEST_PLUGIN_KEY);
    return { id: j.id.startsWith("tpl:") ? null : j.id.slice(0, 120) };
  } catch { return null; }
}
