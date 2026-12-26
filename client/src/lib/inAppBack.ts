// Back steps the app takes by itself: a screen that added a step to the browser's history (the Plugin
// Gallery, the Start button's app-on-top step) takes it back off when it closes. Those go through here,
// so code that treats Back as "leave" (the sample accounts sign out on Back, AuthContext) can tell them
// apart from the person pressing Back.

let own = 0;

/** Goes back one step on the app's own account (not the person pressing Back). */
export function inAppBack(): void {
  own = Date.now();
  window.history.back();
}

/** True, once, for the history step inAppBack() just took. */
export function wasInAppBack(): boolean {
  const yes = own > 0 && Date.now() - own < 1500;
  own = 0;
  return yes;
}

// Switching hubs (Dec 12, 2026). The switch replaces the address, and the browser reports that as a "Back" (popstate).
// The Plugin Store closed itself and the hub jumped to its Home on it, so for a moment the old hub's page showed before
// the new hub drew: Family's spinner, Life's notes, then the store again. Screens that treat Back as "close" ask here.
let hubSwitchAt = 0;

/** Goes to another hub (or sub-hub) in place, with no step in history, and without the old hub reacting as if to Back. */
export function replaceHub(hash: string): void {
  hubSwitchAt = Date.now();
  window.location.replace(hash);
}

/** True for the "Back" a hub switch causes (and briefly after it), so nothing closes or jumps Home on it. */
export function isHubSwitch(): boolean {
  return hubSwitchAt > 0 && Date.now() - hubSwitchAt < 1500;
}
