// Todo Super App Team (shared/teams.ts): a company that started on arisetodo.com/teams/ before signing in comes back
// there once signed in, to pay. Only on the website: the iPhone app never opens the website's checkout.
import { isNativeApp } from "./nativeApp";

export const TEAM_RETURN_KEY = "arise_team_return";
/** Where to send someone back to (only /teams/ pages), taken once, within a day of starting. */
export function takeTeamReturn(now = Date.now()): string | null {
  if (isNativeApp()) return null;
  try {
    const j = JSON.parse(localStorage.getItem(TEAM_RETURN_KEY) || "null");
    localStorage.removeItem(TEAM_RETURN_KEY);
    if (!j || typeof j.url !== "string" || typeof j.at !== "number" || now - j.at > 864e5) return null;
    return /^\/teams\/(\?[A-Za-z0-9=&_-]{0,200})?$/.test(j.url) ? j.url : null;
  } catch { return null; }
}
