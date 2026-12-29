// Mini apps (the owner, Dec 28, 2026: "make any plugin without an update, find a way"): plugins made as HTML5 and
// JavaScript pages, hosted on arisetodo.com and shown in the Plugin Store, so a new one reaches every phone with no
// app update. App Store guideline 4.7 allows exactly this ("HTML5 and JavaScript mini apps and mini games ... and
// plug-ins"), with these rules, which the code keeps:
//   4.7.1  Privacy, and a way to report one: a mini app can't reach the internet (its page allows no connections),
//          sees nothing of the person's data, and every one has "Report a problem". Arise makes them all.
//   4.7.2  No native features: it runs in a sealed frame (sandbox, no same origin) with no app bridge. All it can do
//          is ask the app to keep its own data, show a short message, or set its title (MINI_MESSAGES).
//   4.7.3  No data shared with it: it only gets back what it saved itself.
//   4.7.4  An index of every mini app with universal links: arisetodo.com/mini-apps and /mini-apps/<id>, which open
//          in the app (apple-app-site-association) and run in a browser too.
//   4.7.5  Age: every mini app is rated 4+ (the cleaner refuses anything else), within the app's own rating.
// A mini app is the same for everyone, App Review included, and listed openly as a mini app.
export type MiniApp = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  icon: string;
  color: string;
  version: number;
  age: "4+";
  hubs: ("life" | "work" | "family")[];
  /** When it was added (YYYY-MM-DD), for "new". */
  added: string;
  /** Which part of the Plugin Store it sits in (Dec 29, 2026, the owner: on the Premium shelf like the others): a
   *  Premium plugin (a full app) or a Mini plugin (one small job). Every plugin is free; like every other plugin, adding
   *  one uses one of the free plan's 3, and Unlimited has room for all. */
  tier: "premium" | "mini";
  /** The shelf within that part, one of the store's own (shared/pluginStore.ts PREMIUM_SHELVES and MINI_SHELVES). */
  shelf: string;
  /** Three or four short points for its page in the store. */
  features: string[];
};
/** The store's own shelves, the same names as shared/pluginStore.ts (a test keeps them the same). */
export const WEB_PREMIUM_SHELVES = ["Super apps", "WorkHub Essentials", "Health trackers", "Daily reads", "Sleep & Standby", "Learning apps"] as const;
export const WEB_MINI_SHELVES = ["Everyday tools", "Work & planning", "Health & wellness", "Family", "Kitchen", "Money & home", "School & study", "Checklists", "Fun & inspiration"] as const;
export const MINI_LIMITS = { html: 400_000, data: 500_000, apps: 500 };
export const MINI_CATEGORIES = ["Productivity", "Health", "Money", "Learning", "Games", "Family", "Tools", "Fun"] as const;

const str = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
/** A mini app's listing made safe, or null when it's missing a must-have. */
export function cleanMiniApp(raw: unknown): MiniApp | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const id = str(r.id, 48).toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id)) return null;
  const name = str(r.name, 40), tagline = str(r.tagline, 90);
  if (!name || !tagline) return null;
  if (r.age !== undefined && r.age !== "4+") return null;
  const hubs = (Array.isArray(r.hubs) ? r.hubs : ["life", "work", "family"]).filter((h): h is "life" | "work" | "family" => h === "life" || h === "work" || h === "family");
  const color = /^#[0-9a-f]{6}$/i.test(String(r.color)) ? String(r.color) : "#4f46e5";
  const category = (MINI_CATEGORIES as readonly string[]).includes(String(r.category)) ? String(r.category) : "Tools";
  const added = /^\d{4}-\d{2}-\d{2}$/.test(String(r.added)) ? String(r.added) : "2026-12-28";
  const tier = r.tier === "premium" ? "premium" : "mini";
  const shelves: readonly string[] = tier === "premium" ? WEB_PREMIUM_SHELVES : WEB_MINI_SHELVES;
  const shelf = shelves.includes(String(r.shelf)) ? String(r.shelf) : shelves[0];
  const features = (Array.isArray(r.features) ? r.features : []).map((f) => str(f, 120)).filter(Boolean).slice(0, 5);
  return { tier, shelf, features, id, name, tagline, description: str(r.description, 600) || tagline, category, icon: str(r.icon, 32) || "Sparkles", color, version: Math.max(1, Math.floor(Number(r.version) || 1)), age: "4+", hubs: hubs.length ? [...new Set(hubs)] : ["life", "work", "family"], added };
}

/** What a mini app may ask the app, and nothing else. */
export const MINI_MESSAGES = ["get", "set", "toast", "title"] as const;
export type MiniMessage = { arise: 1; n: number; type: (typeof MINI_MESSAGES)[number]; key?: string; value?: unknown; text?: string };
export function cleanMiniMessage(raw: unknown): MiniMessage | null {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!r || r.arise !== 1 || !(MINI_MESSAGES as readonly string[]).includes(String(r.type))) return null;
  const key = str(r.key, 60);
  if ((r.type === "get" || r.type === "set") && !/^[\w.-]{1,60}$/.test(key)) return null;
  return { arise: 1, n: Number(r.n) || 0, type: r.type as MiniMessage["type"], ...(key ? { key } : {}), ...(r.type === "set" ? { value: r.value } : {}), ...(r.type === "toast" || r.type === "title" ? { text: str(r.text, 140) } : {}) };
}

/** The page's rules: no connections, no other pages, nothing loaded from elsewhere (pictures only as data). */
export const MINI_CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors *";

/** The small helper every mini app gets, as window.arise: its own saved data, a message, its title. */
export const MINI_SDK = `<script>(function(){var n=0,w={};addEventListener("message",function(e){var d=e.data;if(d&&d.arise===1&&w[d.n]){w[d.n](d.value);delete w[d.n];}});
function ask(m){return new Promise(function(r){m.arise=1;m.n=++n;w[m.n]=r;parent.postMessage(m,"*");setTimeout(function(){if(w[m.n]){w[m.n](null);delete w[m.n];}},4000);});}
window.arise={get:function(k){return ask({type:"get",key:k});},set:function(k,v){return ask({type:"set",key:k,value:v});},toast:function(t){return ask({type:"toast",text:String(t)});},title:function(t){return ask({type:"title",text:String(t)});}};})();</script>`;

/** A mini app's page with the helper added at the top of <head> (or the start of the page). */
export function withSdk(html: string): string {
  const h = html.slice(0, MINI_LIMITS.html);
  return /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (m) => `${m}<meta http-equiv="Content-Security-Policy" content="${MINI_CSP}">${MINI_SDK}`) : `<meta http-equiv="Content-Security-Policy" content="${MINI_CSP}">${MINI_SDK}${h}`;
}
