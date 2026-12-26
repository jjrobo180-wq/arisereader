// Mirrored sub-hubs (Dec 13, 2026). The owner asked: "a person like a boss can mirror their exact subhub and share
// it with staff or family … updated live … edit permission, view permissions, managers and others with roles … clearly
// show it's mirrored … make sure private info is not shown".
//
// A mirror is one of your own hubs (shared/hubSpaces.ts) with mirroring turned on. Everyone in it sees the same hub,
// live: each save is picked up by everyone within seconds (the hub pages ask every few seconds while a mirror is open).
// What makes it a mirror rather than a plain shared hub:
//   - roles: the person who made it (owner), managers (edit, and invite and set the roles of editors and viewers),
//     editors (edit) and viewers (look only; the server refuses their saves);
//   - private things stay private: the owner's passcode, locked notes, apps behind the passcode and the kinds of
//     things picked under "Keep private" (on by default) are taken out before anyone but the owner is sent the hub,
//     and put back when an editor's or manager's save comes in, so no one else can see, change or delete them;
//   - everyone in it sees that it is a mirror, who made it and what they can do.
// Without mirroring a hub works as before: everyone in it can change everything.

export type MirrorRole = "manager" | "editor" | "viewer";
export type HubRole = "owner" | MirrorRole;
export const MIRROR_ROLES: readonly MirrorRole[] = ["manager", "editor", "viewer"];
export const ROLE_WORDS: Record<HubRole, { name: string; can: string }> = {
  owner: { name: "Owner", can: "Made it. Can change everything, and who sees what." },
  manager: { name: "Manager", can: "Can edit, invite people and set editors and viewers." },
  editor: { name: "Editor", can: "Can edit what's shared." },
  viewer: { name: "Viewer", can: "Can look, not change." },
};
export const isMirrorRole = (v: unknown): v is MirrorRole => v === "manager" || v === "editor" || v === "viewer";

export type HubMirror = {
  /** When mirroring was turned on. */
  since: string;
  /** The role someone gets when they join with the code. */
  joinAs: MirrorRole;
  /** Private groups (PRIVATE_GROUPS ids) kept out of the mirror. */
  hidden: string[];
};

// ─── What can be kept private ────────────────────────────────────────────────
// Each group is a kind of thing in the hub's saved copy: LifeHub-like hubs keep them in workspace.family, WorkHub-like
// hubs at the top of the workspace. All are kept private unless the owner unticks them.
export type PrivateGroup = { id: string; label: string; keys: string[] };
export const PRIVATE_GROUPS: Record<"life" | "work", PrivateGroup[]> = {
  life: [
    { id: "health", label: "Health, pills and sleep", keys: ["health", "cycleLogs", "pills", "pillDoses", "medical", "sleep", "sleepApp", "sleepFinder"] },
    { id: "journal", label: "Journal, moods and gratitude", keys: ["journal", "moods", "gratitude", "mindset"] },
    { id: "money", label: "Money, bills and budget", keys: ["money", "bills", "budget", "expenses", "income", "subscriptions", "giftCards", "jars", "ious", "allowance"] },
    { id: "contacts", label: "Contacts", keys: ["contacts"] },
    { id: "assistant", label: "Chats with Ari", keys: ["assistant"] },
    { id: "links", label: "Saved links and bookmarks", keys: ["browserMarks", "linkPage"] },
  ],
  work: [
    { id: "parents", label: "Parent contact and emails", keys: ["parentLogs", "emails"] },
    { id: "iep", label: "IEP notes and files", keys: ["iepNotes", "pmFiles", "pushInNotes"] },
    { id: "behavior", label: "Behavior and incidents", keys: ["behavior", "incidents"] },
    { id: "grades", label: "Grades and scores", keys: ["gradeScores"] },
    { id: "oneOnOnes", label: "1:1s and coaching", keys: ["oneOnOnes", "coachPreps", "helpLogs"] },
    { id: "assistant", label: "Chats with Ari", keys: ["aiChat"] },
  ],
};
export const defaultHidden = (base: "life" | "work") => PRIVATE_GROUPS[base].map((g) => g.id);

export function cleanMirror(raw: unknown, base: "life" | "work"): HubMirror | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const ids = new Set(PRIVATE_GROUPS[base].map((g) => g.id));
  return {
    since: typeof r.since === "string" ? r.since.slice(0, 40) : "",
    joinAs: isMirrorRole(r.joinAs) ? r.joinAs : "viewer",
    hidden: Array.isArray(r.hidden) ? [...new Set(r.hidden.filter((x): x is string => typeof x === "string" && ids.has(x)))] : defaultHidden(base),
  };
}

/** A member's role in a mirror: the owner is always the owner; anyone without a saved role edits (people who were in
 *  the hub before it became a mirror keep editing until the owner says otherwise). */
export const roleOf = (s: { ownerId: number; members: { id: number; role?: MirrorRole }[] }, u: number): HubRole | null => {
  if (s.ownerId === u) return "owner";
  const m = s.members.find((x) => x.id === u);
  return m ? m.role ?? "editor" : null;
};
export const canEdit = (r: HubRole | null) => r === "owner" || r === "manager" || r === "editor";
export const canManage = (r: HubRole | null) => r === "owner" || r === "manager";
/** Who may give whom which role: the owner any role; a manager makes editors and viewers of anyone but the owner and other managers. */
export function maySetRole(by: HubRole | null, target: HubRole | null, to: MirrorRole): boolean {
  if (target === null || target === "owner") return false;
  if (by === "owner") return true;
  return by === "manager" && target !== "manager" && to !== "manager";
}

// ─── The copy people other than the owner get ─────────────────────────────────
type Obj = Record<string, any>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** The data keys that are private in this hub: the groups kept private, and apps behind the passcode whose id is a
 *  data key or a group. */
export function privateKeys(base: "life" | "work", hidden: string[], lockedApps: string[] = []): Set<string> {
  const out = new Set<string>();
  for (const g of PRIVATE_GROUPS[base]) if (hidden.includes(g.id) || lockedApps.includes(g.id)) g.keys.forEach((k) => out.add(k));
  for (const a of lockedApps) out.add(a);
  return out;
}

const lockedApps = (lock: unknown): string[] => (isObj(lock) && Array.isArray(lock.apps) ? lock.apps.filter((x: unknown): x is string => typeof x === "string") : []);
/** Where this kind of hub keeps its things: LifeHub-like in workspace.family, WorkHub-like at the top. */
const home = (base: "life" | "work", ws: Obj): Obj | null => (base === "life" ? (isObj(ws.family) ? ws.family : null) : ws);
const notesOf = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);

/**
 * The hub as everyone but its owner sees it: private kinds of things emptied (to the blank value the hub starts with,
 * so every screen still opens), locked notes left out and the passcode removed.
 */
export function mirrorView(base: "life" | "work", workspace: unknown, mirror: HubMirror, blank: Obj = {}): unknown {
  if (!isObj(workspace)) return workspace;
  const ws: Obj = { ...workspace };
  const src = home(base, ws);
  if (!src) return ws;
  const place: Obj = { ...src };
  const keys = privateKeys(base, mirror.hidden, lockedApps(place.lock));
  for (const k of keys) {
    if (!(k in place)) continue;
    if (k in blank) place[k] = structuredCloneSafe(blank[k]);
    else if (Array.isArray(place[k])) place[k] = [];
    else delete place[k];
  }
  if ("lock" in place) place.lock = null;
  if (Array.isArray(place.notes)) place.notes = notesOf(place.notes).filter((n) => n.locked !== true);
  if (base === "life") ws.family = place; else return place;
  return ws;
}

/**
 * An editor's or manager's save, with the private things put back as they were: what they can't see they can't
 * change or delete (the passcode, locked notes and every private kind of thing come from the saved copy).
 */
export function mergeMirrorSave(base: "life" | "work", saved: unknown, incoming: Obj, mirror: HubMirror): Obj {
  const out: Obj = { ...incoming };
  const before = isObj(saved) ? home(base, saved) : null;
  const into = base === "life" ? (isObj(out.family) ? (out.family = { ...out.family }) : null) : out;
  if (!into) return out;
  const keys = privateKeys(base, mirror.hidden, lockedApps(before?.lock));
  for (const k of keys) {
    if (before && k in before) into[k] = before[k];
    else delete into[k];
  }
  if (before && "lock" in before) into.lock = before.lock; else delete into.lock;
  // Locked notes: the saved ones stay exactly as they were; a note someone else sends with the same id is ignored.
  const lockedBefore = notesOf(before?.notes).filter((n) => n.locked === true);
  if (lockedBefore.length || Array.isArray(into.notes)) {
    const ids = new Set(lockedBefore.map((n) => n.id));
    into.notes = [...notesOf(into.notes).filter((n) => !ids.has(n.id)), ...lockedBefore];
  }
  return out;
}

function structuredCloneSafe<T>(v: T): T { try { return JSON.parse(JSON.stringify(v)); } catch { return v; } }

/** How often a mirror open on a screen asks for the newest copy (a plain hub asks every 30 to 90 seconds). */
export const MIRROR_LIVE_MS = 4000;

/** The line that says it's a mirror, for the person looking at it. */
export function mirrorLine(role: HubRole, ownerName: string, people: number): string {
  if (role === "owner") return people > 1 ? `You're mirroring this live to ${people - 1} ${people === 2 ? "person" : "people"}.` : "Mirrored. Share the code and people see it live.";
  return `Mirror of ${ownerName || "the owner"}'s hub · ${ROLE_WORDS[role].name}: ${ROLE_WORDS[role].can.toLowerCase().replace(/\.$/, "")}.`;
}
