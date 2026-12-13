// Water bottles (Dec 13, 2026, the owner: "in water tracker allow user to select bottle size/type/brand database to
// use as a tracker and track, then update that on the widgets"). A list of common bottles by brand and size, plus
// plain glasses, cans and jugs. People pick the ones they drink from (or make their own), choose one as their main
// bottle, and log it in a tap, a half or a whole one. The widgets show the main bottle and how many of it today.

export type BottleKind = "glass" | "cup" | "mug" | "can" | "bottle" | "tumbler" | "jug" | "shaker";
export type WaterBottle = { id: string; name: string; brand?: string; kind: BottleKind; ml: number };

const OZ = 29.5735;
const oz = (n: number) => Math.round(n * OZ);
const b = (id: string, brand: string, name: string, kind: BottleKind, ml: number): WaterBottle => ({ id, brand, name, kind, ml });

/** Common bottles, by brand, then plain ones. Sizes are what the maker says the bottle holds. */
export const BOTTLES: readonly WaterBottle[] = [
  // Plain
  b("glass-8", "", "Glass", "glass", oz(8)), b("glass-12", "", "Tall glass", "glass", oz(12)), b("cup-16", "", "Big cup", "cup", oz(16)),
  b("mug-12", "", "Mug", "mug", oz(12)), b("can-12", "", "Can", "can", oz(12)), b("mason-16", "", "Mason jar", "glass", oz(16)), b("mason-32", "", "Big mason jar", "glass", oz(32)),
  b("plain-500", "", "Water bottle (500 ml)", "bottle", 500), b("plain-750", "", "Water bottle (750 ml)", "bottle", 750), b("plain-1l", "", "Water bottle (1 liter)", "bottle", 1000),
  b("jug-half", "", "Half-gallon jug", "jug", oz(64)), b("jug-gallon", "", "Gallon jug", "jug", oz(128)),
  // Tumblers and reusable bottles
  b("stanley-20", "Stanley", "Quencher 20 oz", "tumbler", oz(20)), b("stanley-30", "Stanley", "Quencher 30 oz", "tumbler", oz(30)), b("stanley-40", "Stanley", "Quencher 40 oz", "tumbler", oz(40)), b("stanley-64", "Stanley", "Quencher 64 oz", "tumbler", oz(64)),
  b("stanley-iceflow-30", "Stanley", "IceFlow 30 oz", "bottle", oz(30)),
  b("owala-24", "Owala", "FreeSip 24 oz", "bottle", oz(24)), b("owala-32", "Owala", "FreeSip 32 oz", "bottle", oz(32)), b("owala-40", "Owala", "FreeSip 40 oz", "bottle", oz(40)),
  b("hydroflask-21", "Hydro Flask", "Standard Mouth 21 oz", "bottle", oz(21)), b("hydroflask-24", "Hydro Flask", "Standard Mouth 24 oz", "bottle", oz(24)), b("hydroflask-32", "Hydro Flask", "Wide Mouth 32 oz", "bottle", oz(32)), b("hydroflask-40", "Hydro Flask", "Wide Mouth 40 oz", "bottle", oz(40)),
  b("yeti-18", "YETI", "Rambler 18 oz", "bottle", oz(18)), b("yeti-26", "YETI", "Rambler 26 oz", "bottle", oz(26)), b("yeti-36", "YETI", "Rambler 36 oz", "bottle", oz(36)), b("yeti-46", "YETI", "Rambler 46 oz", "bottle", oz(46)), b("yeti-64", "YETI", "Rambler 64 oz", "bottle", oz(64)),
  b("yeti-tumbler-30", "YETI", "Rambler Tumbler 30 oz", "tumbler", oz(30)),
  b("simplemodern-24", "Simple Modern", "Summit 24 oz", "bottle", oz(24)), b("simplemodern-32", "Simple Modern", "Summit 32 oz", "bottle", oz(32)), b("simplemodern-40", "Simple Modern", "Trek 40 oz", "tumbler", oz(40)),
  b("nalgene-32", "Nalgene", "Wide Mouth 32 oz", "bottle", oz(32)), b("nalgene-16", "Nalgene", "Wide Mouth 16 oz", "bottle", oz(16)),
  b("camelbak-chute-25", "CamelBak", "Chute Mag 25 oz", "bottle", 750), b("camelbak-chute-32", "CamelBak", "Chute Mag 32 oz", "bottle", 1000), b("camelbak-eddy-20", "CamelBak", "Eddy+ 20 oz", "bottle", 600), b("camelbak-eddy-25", "CamelBak", "Eddy+ 25 oz", "bottle", 750), b("camelbak-eddy-32", "CamelBak", "Eddy+ 32 oz", "bottle", 1000),
  b("contigo-24", "Contigo", "Autoseal 24 oz", "bottle", oz(24)), b("contigo-32", "Contigo", "Autoseal 32 oz", "bottle", oz(32)),
  b("takeya-24", "Takeya", "Actives 24 oz", "bottle", oz(24)), b("takeya-32", "Takeya", "Actives 32 oz", "bottle", oz(32)), b("takeya-40", "Takeya", "Actives 40 oz", "bottle", oz(40)),
  b("ironflask-32", "Iron Flask", "32 oz", "bottle", oz(32)), b("ironflask-40", "Iron Flask", "40 oz", "bottle", oz(40)),
  b("swell-17", "S'well", "17 oz", "bottle", 500), b("swell-25", "S'well", "25 oz", "bottle", 750),
  b("larq-17", "LARQ", "Bottle 17 oz", "bottle", 500), b("larq-25", "LARQ", "Bottle 25 oz", "bottle", 740),
  b("kleankanteen-27", "Klean Kanteen", "Classic 27 oz", "bottle", 800), b("brita-26", "Brita", "Filter bottle 26 oz", "bottle", oz(26)),
  b("tervis-24", "Tervis", "Tumbler 24 oz", "tumbler", oz(24)), b("thermos-24", "Thermos", "Hydration 24 oz", "bottle", oz(24)), b("zojirushi-20", "Zojirushi", "Travel mug 20 oz", "mug", 600),
  b("hidrate-21", "HidrateSpark", "PRO 21 oz", "bottle", oz(21)), b("hidrate-32", "HidrateSpark", "PRO 32 oz", "bottle", oz(32)),
  b("blender-28", "BlenderBottle", "Classic 28 oz", "shaker", oz(28)), b("blender-20", "BlenderBottle", "Classic 20 oz", "shaker", oz(20)),
  // Bottled water and drinks
  b("dasani-169", "Dasani", "16.9 oz", "bottle", 500), b("aquafina-169", "Aquafina", "16.9 oz", "bottle", 500), b("polandspring-169", "Poland Spring", "16.9 oz", "bottle", 500),
  b("smartwater-20", "smartwater", "20 oz", "bottle", oz(20)), b("smartwater-1l", "smartwater", "1 liter", "bottle", 1000), b("smartwater-15l", "smartwater", "1.5 liters", "bottle", 1500),
  b("fiji-500", "FIJI", "500 ml", "bottle", 500), b("fiji-1l", "FIJI", "1 liter", "bottle", 1000), b("evian-500", "Evian", "500 ml", "bottle", 500), b("evian-1l", "Evian", "1 liter", "bottle", 1000),
  b("essentia-1l", "Essentia", "1 liter", "bottle", 1000), b("coreh2o-1l", "CORE", "1 liter", "bottle", 1000), b("liquiddeath-169", "Liquid Death", "16.9 oz can", "can", 500),
  b("kirkland-169", "Kirkland", "16.9 oz", "bottle", 500), b("gatorade-20", "Gatorade", "20 oz", "bottle", oz(20)), b("gatorade-28", "Gatorade", "28 oz", "bottle", oz(28)),
];
export const BOTTLE_BY_ID = new Map(BOTTLES.map((x) => [x.id, x]));
export const BOTTLE_KINDS: readonly BottleKind[] = ["glass", "cup", "mug", "can", "bottle", "tumbler", "jug", "shaker"];

/** What people pick: their bottles (from the list or their own) and which one is their main bottle. */
export type BottlePrefs = { list: WaterBottle[]; main?: string };

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
export function cleanBottles(raw: any): BottlePrefs | undefined {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.list)) return undefined;
  const list: WaterBottle[] = [];
  for (const x of raw.list.slice(0, 12)) {
    const id = clip(x?.id, 40), name = clip(x?.name, 40), ml = Math.round(Number(x?.ml));
    if (!/^[\w-]+$/.test(id) || !name || !(ml >= 30 && ml <= 5000) || list.some((y) => y.id === id)) continue;
    list.push({ id, name, ...(clip(x?.brand, 30) ? { brand: clip(x.brand, 30) } : {}), kind: BOTTLE_KINDS.includes(x?.kind) ? x.kind : "bottle", ml });
  }
  if (!list.length) return undefined;
  return { list, ...(list.some((y) => y.id === raw.main) ? { main: String(raw.main) } : {}) };
}

/** A bottle's name as one line ("Stanley Quencher 40 oz", "Glass"). */
export const bottleName = (x: Pick<WaterBottle, "name" | "brand">) => (x.brand ? `${x.brand} ${x.name}` : x.name);
/** A bottle's size in the person's units ("40 oz", "750 ml"). */
export const bottleSize = (ml: number, units: "oz" | "ml") => (units === "oz" ? `${Math.round((ml / OZ) * 10) / 10} oz` : `${Math.round(ml)} ml`);
/** The main bottle: the one chosen, else the first picked. */
export const mainBottle = (p: BottlePrefs | undefined): WaterBottle | undefined => p?.list.find((x) => x.id === p.main) ?? p?.list[0];
/** How many of a bottle `ml` is, to the nearest tenth (1.5 bottles). */
export const bottlesOf = (ml: number, size: number) => (size > 0 ? Math.round((ml / size) * 10) / 10 : 0);
/** Bottles still to drink to reach the goal, rounded up to a half. */
export const bottlesToGo = (ml: number, goal: number, size: number) => (size > 0 ? Math.max(0, Math.ceil(((goal - ml) / size) * 2) / 2) : 0);

/** Searches the list by brand, name, kind or size ("stanley", "40", "tumbler"). */
export function searchBottles(q: string, list: readonly WaterBottle[] = BOTTLES): WaterBottle[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...list];
  return list.filter((x) => { const hay = `${x.brand ?? ""} ${x.name} ${x.kind} ${Math.round(x.ml)} ml ${Math.round(x.ml / OZ)} oz`.toLowerCase(); return words.every((w) => hay.includes(w)); });
}
/** A bottle someone makes themselves: their name and size. */
export function customBottle(name: string, amount: number, units: "oz" | "ml", kind: BottleKind = "bottle", now = Date.now()): WaterBottle | null {
  const n = clip(name, 40), ml = Math.round(units === "oz" ? amount * OZ : amount);
  return n && ml >= 30 && ml <= 5000 ? { id: `my-${now.toString(36)}`, name: n, kind, ml } : null;
}
