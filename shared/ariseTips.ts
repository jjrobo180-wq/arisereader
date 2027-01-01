// Arise Tips (the owner picked prototypes 1 and 2 together, Dec 20, 2026): a plugin with a Tip of the day and a
// list of tips, each of which opens full screen like a story. It comes added in every hub for every account
// (Family.tipsOff / workspace.tipsOff, like the Daily Brief) until someone removes it, and is in the Plugin
// Store's Premium section to add back.
//
// The tips are data, served by the server (server/ariseTips.ts, GET /api/tips) so the owner can add or change one
// and it reaches every hub and phone with no app build, like Templates. Only words, a colour, an icon name and a
// place in the app to open: never code. STARTER_TIPS ship in the app and show if the server can't be reached.

export type TipHub = "work" | "life" | "both";
export type ArisTip = {
  id: string;
  /** A short title, like "Ask Ari to add things for you". */
  title: string;
  /** One to three sentences. */
  body: string;
  /** The topic it's filed under (the filters along the top). */
  topic: string;
  /** Which hubs show it. */
  hub: TipHub;
  /** The tile's colour, "#rrggbb". */
  color: string;
  /** One of TIP_ICONS. */
  icon: TipIcon;
  /** Where "Show me" goes: a section or tab of the hub, "store" (the Plugin Store), "ai" (Ari) or "" (no button). */
  opens: string;
  /** Shows a NEW badge until this date (YYYY-MM-DD), or "" for none. */
  newUntil: string;
  /** Goes up each time the owner changes it. */
  version: number;
  /** "tip" (the default), or "soon": an item in the Coming soon section, something the owner is working on
   *  (the owner, Dec 20, 2026). Coming soon items are never the Tip of the day and have no "Show me". */
  kind: "tip" | "soon";
  /** For a Coming soon item: when, in a few words ("January", "Spring 2027"), or "". */
  when: string;
};

export const TIP_ICONS = ["bulb", "spark", "layers", "star", "users", "note", "plus", "bag", "bell", "calendar", "check", "share", "lock", "search", "heart", "book"] as const;
export type TipIcon = (typeof TIP_ICONS)[number];
export const TIP_TOPICS = ["Basics", "Hubs", "Plugins", "AI", "Sharing"] as const;
export const TIP_LIMITS = { tips: 200, title: 80, body: 400, topic: 24, when: 24 } as const;

const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OPENS = /^(|store|ai|[a-z][a-z0-9-]{0,31})$/;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** One tip made safe to keep and show, or null when it has no id, title or body. */
export function cleanTip(raw: unknown): ArisTip | null {
  const r: any = raw && typeof raw === "object" ? raw : {};
  const id = typeof r.id === "string" ? r.id.trim().toLowerCase() : "";
  const title = text(r.title, TIP_LIMITS.title), body = text(r.body, TIP_LIMITS.body);
  if (!ID.test(id) || !title || !body) return null;
  return {
    id, title, body,
    topic: text(r.topic, TIP_LIMITS.topic) || "Basics",
    hub: r.hub === "work" || r.hub === "life" ? r.hub : "both",
    color: typeof r.color === "string" && HEX.test(r.color) ? r.color.toLowerCase() : "#6a55dc",
    icon: (TIP_ICONS as readonly string[]).includes(r.icon) ? r.icon : "bulb",
    opens: typeof r.opens === "string" && OPENS.test(r.opens) ? r.opens : "",
    newUntil: typeof r.newUntil === "string" && DAY.test(r.newUntil) ? r.newUntil : "",
    version: Number.isInteger(r.version) && r.version > 0 ? r.version : 1,
    kind: r.kind === "soon" ? "soon" : "tip",
    when: r.kind === "soon" ? text(r.when, TIP_LIMITS.when) : "",
  };
}
export function cleanTips(raw: unknown): ArisTip[] {
  const seen = new Set<string>();
  const out: ArisTip[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const t = cleanTip(x);
    if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
    if (out.length >= TIP_LIMITS.tips) break;
  }
  return out;
}

/** The tips one hub shows, in order (tips only, not Coming soon). */
export const tipsFor = (tips: readonly ArisTip[], hub: "work" | "life") => tips.filter((t) => t.kind !== "soon" && (t.hub === "both" || t.hub === hub));
/** The Coming soon items one hub shows, in order. */
export const comingSoonFor = (tips: readonly ArisTip[], hub: "work" | "life") => tips.filter((t) => t.kind === "soon" && (t.hub === "both" || t.hub === hub));

/** The Tip of the day: the same one all day, a different one each day, going through the list in turn. */
export function tipOfDay(tips: readonly ArisTip[], day: string): ArisTip | null {
  if (!tips.length) return null;
  const [y, m, d] = day.split("-").map(Number);
  const n = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86_400_000);
  return tips[((n % tips.length) + tips.length) % tips.length];
}

/** Whether a tip still shows its NEW badge on this day. */
export const isNewTip = (t: Pick<ArisTip, "newUntil">, day: string) => !!t.newUntil && day <= t.newUntil;

const tip = (t: Omit<ArisTip, "version" | "newUntil" | "hub" | "kind" | "when"> & Partial<Pick<ArisTip, "newUntil" | "hub">>): ArisTip => ({ hub: "both", newUntil: "", version: 1, kind: "tip", when: "", ...t });

/** The tips the app ships with (the server adds to, changes or hides these). No Coming soon items ship: only the
 *  owner knows what's coming, so he adds them on the Arise Admin page and the section shows once there is one. */
export const STARTER_TIPS: readonly ArisTip[] = [
  tip({ id: "ask-ari", topic: "AI", title: "Ask Ari to add things for you", body: "Type \"remind me to call the dentist Friday\" and Ari adds the to-do. Every change it makes has an Undo, and it asks before removing anything.", color: "#6a55dc", icon: "spark", opens: "ai" }),
  tip({ id: "sub-hub", topic: "Hubs", title: "Give a project its own sub-hub", body: "Open the menu, tap the arrow next to your hub, then New sub-hub. It keeps that project's lists and plugins apart.", color: "#7c3aed", icon: "layers", opens: "" }),
  tip({ id: "star-plugins", topic: "Plugins", title: "Star the plugins you use most", body: "Tap the star next to a plugin in the menu and it stays at the top.", color: "#d97706", icon: "star", opens: "" }),
  tip({ id: "discover", topic: "Plugins", title: "Find something new every day", body: "The Plugin Store opens on Discover, with a Plugin of the day and collections that change with the season.", color: "#c2410c", icon: "bag", opens: "store" }),
  tip({ id: "widgets", topic: "Plugins", title: "Put your day on your Home Screen", body: "There are more than 100 widgets, and every premium plugin comes with its own. On iPhone, touch and hold the Home Screen, tap Edit, then Add Widget.", color: "#6d28d9", icon: "star", opens: "store" }),
  tip({ id: "share-team", topic: "Sharing", title: "Share a list with your team", body: "To-do lists, notes, calendars and boards can be shared with people, or with a team in Chat.", color: "#0891b2", icon: "users", opens: "" }),
  tip({ id: "yellow-note", topic: "Basics", title: "The yellow note is always there", body: "Tap the yellow tab on the right edge to jot something down from any screen, then come back to it later.", color: "#ca8a04", icon: "note", opens: "" }),
  tip({ id: "plus-button", topic: "Basics", title: "Add anything with +", body: "The purple + button at the bottom adds a to-do, an event or a note from wherever you are.", color: "#4f46e5", icon: "plus", opens: "" }),
  tip({ id: "brief", topic: "Basics", title: "Start the day with your Daily Brief", body: "Each morning the Daily Brief shows what today holds. It can read itself aloud, too.", color: "#f29a14", icon: "calendar", opens: "" }),
];
