// Your own hubs (Dec 2, 2026): besides WorkHub, LifeHub and FamilyHub, anyone can make more hubs ("Science Dept",
// "Denver office") with the + in the hub switch, give them a name and a colour, and put hubs inside a hub (a
// sub-hub: a team inside WorkHub, one per location of a company). Each is the same app as the hub it's like
// (WorkHub's or LifeHub's screens, themes, settings and layouts) with its own saved things, and can be shared:
// people join with the hub's code. WorkHub, LifeHub and FamilyHub can be renamed and recoloured too.
// A hub can be mirrored (shared/hubMirror.ts): shared live with roles, and private things left out.
//
// The server keeps each hub (server/hubSpaces.ts); a new one starts with the setup of the hub it's made from
// (menu, layout, theme, plugins, settings) and none of its things (setupOf below).

import { cleanMirror, isMirrorRole, type HubMirror, type MirrorRole } from "./hubMirror";

export type HubBase = "work" | "life";
export type BuiltInHub = "work" | "life" | "family";
export type HubMember = { id: number; name: string; owner: boolean; /** In a mirrored hub (shared/hubMirror.ts): manager, editor or viewer. */ role?: MirrorRole };
export type HubSpace = {
  id: string;
  name: string;
  color: string;
  base: HubBase;
  /** A sub-hub's hub: WorkHub, LifeHub, FamilyHub or one of your own (its id). None for a hub of its own. */
  parent: BuiltInHub | string | null;
  ownerId: number;
  members: HubMember[];
  /** The code people join with (only the owner, and a mirror's managers, are sent it). */
  code?: string;
  createdAt: string;
  /** Mirrored (shared/hubMirror.ts): everyone sees it live, with roles, and private things left out. */
  mirror?: HubMirror;
  /** How many people are in it, when the list sent is cut short (a mirror's editors and viewers see only the owner and themselves). */
  count?: number;
};

export const HUB_COLORS = ["#4f46e5", "#7c3aed", "#db2777", "#e11d48", "#ea580c", "#d97706", "#16a34a", "#0d9488", "#0284c7", "#475569"] as const;
export const HUB_MAX_MEMBERS = 50;
export const HUB_MAX_OWNED = 20;
export const BUILT_IN_NAMES: Record<BuiltInHub, string> = { work: "Work", life: "Life", family: "Family" };

export const isHubSpaceId = (v: unknown): v is string => typeof v === "string" && /^h[a-z0-9]{8,24}$/.test(v);
export const cleanHubName = (v: unknown, fallback = "New hub") => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 40) || fallback;
export const cleanHubColor = (v: unknown, fallback: string = HUB_COLORS[0]) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback);
export const cleanHubCode = (v: unknown) => { const c = String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return c.length === 6 ? c : ""; };
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeHubCode = (rand: () => number = Math.random) => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join("");
export const makeHubId = (rand: () => number = Math.random) => "h" + Array.from({ length: 14 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)]).join("");
export const isParent = (v: unknown): v is BuiltInHub | string => v === "work" || v === "life" || v === "family" || isHubSpaceId(v);

export function cleanHubSpace(raw: unknown): HubSpace | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as any;
  if (!isHubSpaceId(r.id) || (r.base !== "work" && r.base !== "life") || !Number.isSafeInteger(Number(r.ownerId))) return null;
  const members: HubMember[] = Array.isArray(r.members) ? r.members.filter((m: any) => m && Number.isSafeInteger(Number(m.id))).slice(0, HUB_MAX_MEMBERS)
    .map((m: any) => ({ id: Number(m.id), name: String(m.name || "Member").slice(0, 80), owner: Number(m.id) === Number(r.ownerId),
      ...(isMirrorRole(m.role) && Number(m.id) !== Number(r.ownerId) ? { role: m.role } : {}) })) : [];
  const mirror = cleanMirror(r.mirror, r.base);
  return {
    id: r.id, name: cleanHubName(r.name), color: cleanHubColor(r.color), base: r.base, parent: isParent(r.parent) && r.parent !== r.id ? r.parent : null,
    ownerId: Number(r.ownerId), members, ...(typeof r.code === "string" && cleanHubCode(r.code) ? { code: cleanHubCode(r.code) } : {}),
    createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
    ...(mirror ? { mirror } : {}),
    ...(Number.isSafeInteger(r.count) && r.count > 0 ? { count: Math.min(r.count, HUB_MAX_MEMBERS) } : {}),
  };
}

/** WorkHub, LifeHub and FamilyHub as this person named and coloured them. */
export type HubLooks = Partial<Record<BuiltInHub, { name: string; color: string }>>;
export function cleanHubLooks(raw: unknown): HubLooks {
  const out: HubLooks = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["work", "life", "family"] as const) {
    const v = (raw as any)[k];
    if (v && typeof v === "object") out[k] = { name: cleanHubName(v.name, BUILT_IN_NAMES[k]), color: cleanHubColor(v.color, "") };
  }
  return out;
}

/** The hubs inside a hub (its sub-hubs), and the hub a sub-hub is in. */
export const subHubsOf = (all: HubSpace[], parent: BuiltInHub | string) => all.filter((s) => s.parent === parent);
export const topHubs = (all: HubSpace[]) => all.filter((s) => !s.parent || (!["work", "life", "family"].includes(s.parent) && !all.some((p) => p.id === s.parent)));

// ─── A new hub's setup ────────────────────────────────────────────────────────
// Everything that is setup (which plugins, the menu and its order, the layout and theme, notification and
// widget settings) comes along; everything that is your things (tasks, notes, students, lessons, events,
// plugin records, files…) doesn't. Unknown settings come along when they're plain values or lists of names.

export const LIFE_SETUP = new Set(["sections", "sectionOrder", "layers", "chorePointsCount", "notify", "widgets", "news", "weather", "mileageRate", "layout", "theme",
  "kitInstalled", "fitInstalled", "webInstalled", "notesInstalled", "sheetsInstalled", "driveInstalled", "dropInstalled", "briefOff", "tipsOff", "bundleSet", "lock"]);
export const WORK_SETUP = new Set(["version", "profile", "visibleTabs", "tabsV2", "tabsV3", "groupOrder", "layout", "theme",
  "kitInstalled", "webInstalled", "sheetsInstalled", "notesInstalled", "aiChat", "widgetsOn", "briefOff", "tipsOff", "driveInstalled", "dropInstalled", "lessonState", "lessonCalendar"]);
const plain = (v: unknown) => v === null || ["string", "number", "boolean"].includes(typeof v) || (Array.isArray(v) && v.every((x) => typeof x === "string"));

function keep(src: Record<string, unknown>, listed: Set<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(src)) if (listed.has(k) || plain(v)) out[k] = v;
  return out;
}

/** WorkHub's setup without its things. */
export function workSetup(ws: Record<string, unknown>): Record<string, unknown> {
  const out = keep(ws, WORK_SETUP);
  // The lock's passcode is the hub's own: a new hub starts unlocked.
  delete out.lock;
  return out;
}

/** LifeHub's (or FamilyHub's) setup without its things: the version-2 workspace, its lists but no tasks or records. */
export function lifeSetup(data: Record<string, any>, blankFamily: Record<string, unknown>): Record<string, unknown> {
  const fam = data?.family && typeof data.family === "object" ? data.family : {};
  const family = { ...blankFamily, ...keep(fam, LIFE_SETUP) } as Record<string, unknown>;
  delete family.lock;
  // The lists themselves (their names and colours) are setup; the tasks in them aren't.
  const lists = Array.isArray(data?.lists) ? data.lists : [];
  return { version: 2, lists, tasks: [], family };
}
