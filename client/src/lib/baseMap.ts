// The streets under every map in the apps (Roadside History, Local, Fit's runs). Since Sep 25, 2026 CARTO's map
// pictures need an API key and show "API KEY REQUIRED" without one (the owner saw it on Dec 24, 2026), so the maps
// are drawn from OpenFreeMap instead: free, no key, no limits, commercial use allowed, OpenStreetMap data. It's drawn
// on the phone (MapLibre, with WebGL) under the same Leaflet map, so markers and lines work as before. Both libraries
// are bundled with the app (no code is loaded from the internet).
export type BaseLook = "streets" | "light" | "dark";
const STYLE: Record<BaseLook, string> = {
  streets: "https://tiles.openfreemap.org/styles/liberty",
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
export const BASEMAP_ATTRIBUTION = '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';

/** Leaflet with its styles, from the app's own files. */
export async function loadLeaflet(): Promise<any> {
  const mod: any = await import("leaflet");
  await import("leaflet/dist/leaflet.css");
  return mod.default ?? mod;
}

/** MapLibre draws the streets in a background worker. By default it looks for its worker file next to its own code,
 *  which a bundled app doesn't have, and in the iPhone app (capacitor://) it doesn't look at all, so the map showed
 *  only its background colour and no roads (the owner, Dec 24, 2026: "I want to see the damn roads"). So the worker's
 *  code is bundled as text and started from memory as a plain worker: the same on the website and the iPhone app.
 *  The "#….cjs" ending tells MapLibre it's a plain (not module) worker. */
let worker: Promise<void> | null = null;
export const workerSource = (text: string) => text.replace(/export\s*\{[^}]*\};?\s*(\/\/# sourceMappingURL=\S*\s*)?$/, "");
function mapWorkerReady(): Promise<void> {
  worker ??= (async () => {
    const [gl, raw] = await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?raw")]);
    const url = URL.createObjectURL(new Blob([workerSource((raw as any).default as string)], { type: "text/javascript" }));
    ((gl as any).setWorkerUrl ?? (gl as any).default?.setWorkerUrl)(`${url}#maplibre-worker.cjs`);
  })().catch((e) => { worker = null; throw e; });
  return worker;
}

/** Puts the streets under a Leaflet map (made with the Leaflet from loadLeaflet). Resolves with the layer, or null
 *  when this device can't draw it (no WebGL): the map still shows its markers and lines. */
export async function addBaseMap(map: any, look: BaseLook = "streets"): Promise<any | null> {
  try {
    await mapWorkerReady();
    const [plugin] = await Promise.all([import("@maplibre/maplibre-gl-leaflet"), import("maplibre-gl/dist/maplibre-gl.css")]);
    const make: any = (plugin as any).maplibreGL ?? (plugin as any).default;
    const layer = make({ style: STYLE[look], attributionControl: false });
    layer.addTo(map);
    map.attributionControl?.addAttribution(BASEMAP_ATTRIBUTION);
    return layer;
  } catch {
    return null;
  }
}
