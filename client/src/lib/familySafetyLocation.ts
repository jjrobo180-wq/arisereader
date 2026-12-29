// Sending this person's location to Family Safety (server/familySafety.ts), only after they turned sharing on.
//  - In the iPhone app with the AriseLocation plugin (native/arise-location): iOS sends it, even while the app is
//    closed. The plugin asks for "Always" location, watches the family's places and posts each reading itself.
//  - On the website (or an older app without the plugin): the browser's location, only while Family Safety is
//    open on screen. Nothing runs in the background there.
import { API_BASE } from "@/lib/queryClient";
import { hasNativePlugin, isNativeApp, nativeCall, webOrigin } from "@/lib/nativeApp";

const PLUGIN = /AriseLocation/;
export type NativeLocationStatus = { available: boolean; permission: "always" | "whenInUse" | "denied" | "notAsked" | "unknown"; running: boolean };

export const hasBackgroundLocation = (): boolean => isNativeApp() && hasNativePlugin(PLUGIN);

/** The plugin's own permission and whether it is sending. */
export async function nativeLocationStatus(): Promise<NativeLocationStatus> {
  if (!hasBackgroundLocation()) return { available: false, permission: "unknown", running: false };
  try {
    const r = await nativeCall(PLUGIN, "AriseLocation", "status");
    const p = r?.permission;
    return { available: true, permission: p === "always" || p === "whenInUse" || p === "denied" || p === "notAsked" ? p : "unknown", running: !!r?.running };
  } catch { return { available: true, permission: "unknown", running: false }; }
}

/** Starts sending from the phone (asks iOS for location the first time). The token lets the phone post on its own;
 *  it's kept in the iPhone's keychain and only sent to this app's own server. */
export async function startNativeSharing(token: string, places: { id: string; lat: number; lng: number; radius: number }[]): Promise<NativeLocationStatus> {
  await nativeCall(PLUGIN, "AriseLocation", "start", { token, url: `${webOrigin()}/api/family-safety/location`, places: places.slice(0, 20) });
  return nativeLocationStatus();
}
export async function stopNativeSharing(): Promise<void> {
  if (!hasBackgroundLocation()) return;
  try { await nativeCall(PLUGIN, "AriseLocation", "stop"); } catch { /* already stopped */ }
}
/** Keeps the phone's list of places to watch in step with the family's. */
export async function updateNativePlaces(places: { id: string; lat: number; lng: number; radius: number }[]): Promise<void> {
  if (!hasBackgroundLocation()) return;
  try { await nativeCall(PLUGIN, "AriseLocation", "setPlaces", { places: places.slice(0, 20) }); } catch { /* not running */ }
}
/** Opens this app's page in the iPhone Settings app, where location can be changed to Always. */
export async function openLocationSettings(): Promise<void> {
  try { await nativeCall(PLUGIN, "AriseLocation", "openSettings"); } catch { /* fine */ }
}

type Fix = { lat: number; lng: number; acc: number; speed: number | null; at: number };
export function fixFrom(p: GeolocationPosition): Fix {
  return { lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.round(p.coords.accuracy || 50), speed: typeof p.coords.speed === "number" && p.coords.speed >= 0 ? p.coords.speed : null, at: p.timestamp || Date.now() };
}

/** One reading from the browser (for SOS and for the website), or null when the person said no or it timed out. */
export function currentFix(timeoutMs = 10_000): Promise<Fix | null> {
  return new Promise((done) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return done(null);
    const t = setTimeout(() => done(null), timeoutMs + 500);
    navigator.geolocation.getCurrentPosition((p) => { clearTimeout(t); done(fixFrom(p)); }, () => { clearTimeout(t); done(null); }, { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 });
  });
}

/** The website's way: watches the browser's location while the page is open and posts a reading at most once a
 *  minute (or sooner after moving 100 m). Returns the function that stops it. */
export function watchWebLocation(token: string, onError: (message: string) => void): () => void {
  if (typeof navigator === "undefined" || !navigator.geolocation) { onError("This browser can't share its location."); return () => {}; }
  let last: Fix | null = null;
  const send = (f: Fix) => {
    if (last && f.at - last.at < 60_000 && Math.hypot((f.lat - last.lat) * 111_000, (f.lng - last.lng) * 85_000) < 100) return;
    last = f;
    void fetch(`${API_BASE}/api/family-safety/location`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(f) }).catch(() => { /* the next reading tries again */ });
  };
  const id = navigator.geolocation.watchPosition((p) => send(fixFrom(p)), (e) => onError(e.code === 1 ? "Location is turned off for this site. Allow it in your browser's settings to share it." : "Your location couldn't be found just now."), { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 });
  return () => navigator.geolocation.clearWatch(id);
}

/** A real Apple Maps picture that fits every point, and where each point is on it (native/arise-location snapshot).
 *  Null where the app can't draw one (the website, or an app from before it could): the map then uses map tiles. */
export async function appleMapPicture(width: number, height: number, points: { lat: number; lng: number }[], dark: boolean): Promise<{ image: string; points: { x: number; y: number }[] } | null> {
  if (!hasBackgroundLocation() || !points.length) return null;
  try {
    const r = await nativeCall(PLUGIN, "AriseLocation", "snapshot", { width: Math.round(width), height: Math.round(height), points, dark });
    return typeof r?.image === "string" && r.image.startsWith("data:image/") && Array.isArray(r.points) && r.points.length === points.length ? { image: r.image, points: r.points } : null;
  } catch { return null; }
}
