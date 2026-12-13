// Arise Business Hub (Dec 12, 2026): who can do what in a company's workspace.
//
// Five roles, from the top: Owner, Admin, Manager, Member, Guest. Each role comes with a set of powers
// (BIZ_PERMS), and a person's powers can be changed one by one ("custom permissions"): a power can be added
// to a Member or taken away from a Manager. The server checks every change with these same functions.
//
// The rules that never bend:
//  - The Owner has every power, always; nobody can change the Owner's role or remove them. Ownership moves
//    only when the Owner hands it to someone (transfer).
//  - A Guest has no workspace powers at all, whatever is added: a guest sees only what is shared with them.
//  - Nobody changes their own role or powers.
//  - Below the Owner, people only manage people under them, only give roles under their own, and only
//    hand out powers they have themselves. Billing is the Owner's unless the Owner gives it.

export const BIZ_ROLES = ["owner", "admin", "manager", "member", "guest"] as const;
export type BizRole = (typeof BIZ_ROLES)[number];
export const isBizRole = (v: unknown): v is BizRole => typeof v === "string" && (BIZ_ROLES as readonly string[]).includes(v);

export const ROLE_RANK: Record<BizRole, number> = { owner: 4, admin: 3, manager: 2, member: 1, guest: 0 };
export const ROLE_LABEL: Record<BizRole, string> = { owner: "Owner", admin: "Admin", manager: "Manager", member: "Member", guest: "Guest" };
export const ROLE_BLURB: Record<BizRole, string> = {
  owner: "Everything, including billing and deleting the workspace.",
  admin: "Runs the workspace: people, teams, roles and settings.",
  manager: "Invites people, runs teams and projects, shares outside.",
  member: "Works on projects, docs and chat. Can start projects.",
  guest: "Free. Sees only what's shared with them.",
};

export const BIZ_PERMS = [
  "workspace.manage", "members.invite", "members.manage", "teams.manage", "projects.create",
  "projects.seeAll", "guests.invite", "share.outside", "items.delete", "billing",
] as const;
export type BizPerm = (typeof BIZ_PERMS)[number];
export const isBizPerm = (v: unknown): v is BizPerm => typeof v === "string" && (BIZ_PERMS as readonly string[]).includes(v);

export const PERM_LABEL: Record<BizPerm, string> = {
  "workspace.manage": "Change workspace name and settings",
  "members.invite": "Invite people",
  "members.manage": "Change people's roles, or remove them",
  "teams.manage": "Make and run teams",
  "projects.create": "Start projects",
  "projects.seeAll": "See every project",
  "guests.invite": "Invite guests",
  "share.outside": "Share outside the company (links, other companies)",
  "items.delete": "Delete projects, docs and files",
  billing: "Billing and plan",
};

const ALL: readonly BizPerm[] = BIZ_PERMS;
const ROLE_PERMS: Record<BizRole, readonly BizPerm[]> = {
  owner: ALL,
  admin: ALL.filter((p) => p !== "billing"),
  manager: ["members.invite", "teams.manage", "projects.create", "guests.invite", "share.outside", "items.delete"],
  member: ["projects.create", "guests.invite"],
  guest: [],
};
export const rolePerms = (role: BizRole): BizPerm[] => [...ROLE_PERMS[role]];

/** Powers added to, or taken from, one person's role. */
export type BizPermEdits = { add: BizPerm[]; remove: BizPerm[] };
export const NO_EDITS: BizPermEdits = { add: [], remove: [] };

export function cleanPermEdits(v: unknown): BizPermEdits {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const list = (x: unknown) => [...new Set(Array.isArray(x) ? x.filter(isBizPerm) : [])];
  const add = list(o.add), remove = list(o.remove).filter((p) => !add.includes(p));
  return { add, remove };
}

/** Just what makes this person differ from their role (an added power the role has anyway is dropped). */
export function tidyEdits(role: BizRole, edits: BizPermEdits): BizPermEdits {
  const base = new Set(ROLE_PERMS[role]);
  return { add: edits.add.filter((p) => !base.has(p)), remove: edits.remove.filter((p) => base.has(p)) };
}

/** Someone in a workspace, as far as powers go. */
export type BizActor = { userId: number; role: BizRole; perms?: BizPermEdits | null; status?: string };

const active = (a: BizActor | null | undefined): a is BizActor => !!a && isBizRole(a.role) && (a.status === undefined || a.status === "active");

/** Every power this person has right now. */
export function permsOf(a: BizActor | null | undefined): Set<BizPerm> {
  if (!active(a)) return new Set();
  if (a.role === "owner") return new Set(ALL);
  if (a.role === "guest") return new Set();
  const edits = cleanPermEdits(a.perms);
  const out = new Set(ROLE_PERMS[a.role]);
  for (const p of edits.add) out.add(p);
  for (const p of edits.remove) out.delete(p);
  return out;
}

export const can = (a: BizActor | null | undefined, perm: BizPerm): boolean => permsOf(a).has(perm);

/** Above the other person (the Owner is above everyone). */
const outranks = (a: BizActor, b: BizActor) => a.role === "owner" || ROLE_RANK[a.role] > ROLE_RANK[b.role];

/** May `actor` give `target` the role `next`? */
export function canSetRole(actor: BizActor | null | undefined, target: BizActor | null | undefined, next: unknown): boolean {
  if (!active(actor) || !active(target) || !isBizRole(next)) return false;
  if (actor.userId === target.userId || target.role === "owner" || next === "owner") return false;
  if (!can(actor, "members.manage")) return false;
  if (actor.role === "owner") return true;
  return outranks(actor, target) && ROLE_RANK[next] < ROLE_RANK[actor.role];
}

/** May `actor` change `target`'s own powers to `edits`? */
export function canEditPerms(actor: BizActor | null | undefined, target: BizActor | null | undefined, edits: BizPermEdits): boolean {
  if (!active(actor) || !active(target)) return false;
  if (actor.userId === target.userId || target.role === "owner" || target.role === "guest") return false;
  if (!can(actor, "members.manage") || !outranks(actor, target)) return false;
  if (actor.role === "owner") return true;
  // Only powers they have themselves, and never billing (the Owner's to give).
  const mine = permsOf(actor);
  const touched = [...edits.add, ...edits.remove];
  const before = cleanPermEdits(target.perms);
  const changed = touched.filter((p) => edits.add.includes(p) !== before.add.includes(p) || edits.remove.includes(p) !== before.remove.includes(p));
  return changed.every((p) => p !== "billing" && mine.has(p));
}

/** May `actor` remove `target` (or, when it's themselves, leave)? */
export function canRemove(actor: BizActor | null | undefined, target: BizActor | null | undefined): boolean {
  if (!active(actor) || !active(target) || target.role === "owner") return false;
  if (actor.userId === target.userId) return true; // leaving
  return can(actor, "members.manage") && outranks(actor, target);
}

/** May `actor` invite someone as `role`? */
export function canInvite(actor: BizActor | null | undefined, role: unknown): boolean {
  if (!active(actor) || !isBizRole(role) || role === "owner") return false;
  if (role === "guest") return can(actor, "guests.invite") || can(actor, "members.invite");
  if (!can(actor, "members.invite")) return false;
  return actor.role === "owner" || ROLE_RANK[role] < ROLE_RANK[actor.role];
}

/** Only the Owner hands the workspace to someone else, and never to a guest. */
export function canTransfer(actor: BizActor | null | undefined, target: BizActor | null | undefined): boolean {
  return active(actor) && active(target) && actor.role === "owner" && target.role !== "guest" && actor.userId !== target.userId;
}

/** The roles this person may hand out (for the invite and role pickers). */
export function rolesYouCanGive(actor: BizActor | null | undefined): BizRole[] {
  return BIZ_ROLES.filter((r) => canInvite(actor, r));
}
