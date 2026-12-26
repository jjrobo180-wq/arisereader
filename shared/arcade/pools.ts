// Arise Arcade in the hubs (Dec 15, 2026): Todo Super App people (LifeHub, FamilyHub, WorkHub) play the same games as
// Arise Reader's students, but the two never meet. A match belongs to one pool:
//   - "reader": Arise Reader's students, as before (open tables, challenges between readers, coins and points).
//   - "hub": grown-ups' hub accounts (To Do, parents, teachers, admins). They play the computer, or challenge someone
//     they already know in Arise (their Chat people, teams and family, server/teamChat.ts chatPeopleOf). No open
//     tables with strangers, no Reader coins or leaderboard points.
// Kept apart so a grown-up and a student can never end up in one match, whatever the request says.

export type ArcadePool = "reader" | "hub";

type UserLike = { role?: unknown; isAdmin?: unknown; is_admin?: unknown; is_eye_gaze_user?: unknown } | null | undefined;

/** Which pool someone plays in, or null if their account has no arcade (Reader's eye-gaze students, unknown roles).
 *  The eye-gaze setting only closes the arcade to Reader's students: a grown-up's hub account plays whatever its
 *  settings (Dec 16, 2026: the owner's admin account has eye-gaze on and got "The arcade isn't open on this account"). */
export function arcadePoolOf(u: UserLike): ArcadePool | null {
  if (!u) return null;
  const admin = !!(u.isAdmin || u.is_admin);
  if (admin || u.role === "todo" || u.role === "parent" || u.role === "teacher") return "hub";
  if (u.role === "student" && !u.is_eye_gaze_user) return "reader";
  return null;
}

/** The pool a stored match was started in (matches from before Dec 15, 2026 are all readers'). */
export const poolOfMatch = (state: { pool?: unknown } | null | undefined): ArcadePool => (state?.pool === "hub" ? "hub" : "reader");

/** May this person take the open seat? Only within their own pool; in the hub pool only when the challenge is theirs. */
export function mayTakeSeat(pool: ArcadePool, state: { pool?: unknown; invitee?: unknown }, userId: number): boolean {
  if (poolOfMatch(state) !== pool) return false;
  if (pool === "hub") return state.invitee === userId;
  return !state.invitee || state.invitee === userId;
}

/** May someone in `pool` challenge this person? Same pool only; in the hub pool, only people they already know. */
export function mayChallenge(pool: ArcadePool, target: UserLike, knowsThem: boolean): boolean {
  const theirs = arcadePoolOf(target);
  if (!theirs || theirs !== pool) return false;
  return pool === "reader" || knowsThem;
}

/** Quick match (join any stranger's open table) is for readers only. */
export const mayQuickMatch = (pool: ArcadePool) => pool === "reader";
