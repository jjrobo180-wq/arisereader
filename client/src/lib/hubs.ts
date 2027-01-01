import { isNativeApp, isReaderApp, nativeFlavor, openOutside } from "./nativeApp";
// Where adults live: teachers, parents, LifeHub-only accounts and the administrator all sign in
// with the same screen on either site, and their hub always opens on arisetodo.com
// (their own free Work and Life spaces on Todo Super App).
// Students keep Arise Reader. Signing out of a hub always goes back to the sign-in screen.

type HubUser = { isAdmin?: boolean; role?: string | null } | null | undefined;

export const TODO_APP = "https://arisetodo.com/app";
export const READER_APP = "https://www.arisereader.com/";

export const isTodoHost = () => typeof window !== "undefined" && /^(www\.)?(arisetodo|todosuperapp)\.com$/i.test(window.location.hostname);
/** arisereader.com, or one of the two Arise Reader iPhone apps (they act as that site). */
export const isReaderHost = () => typeof window !== "undefined" && (isReaderApp() || /^(www\.)?arisereader\.com$/i.test(window.location.hostname));

/** Teachers, parents, LifeHub-only accounts and the administrator. */
export function isHubAccount(user: HubUser): boolean {
  return !!user && (user.isAdmin === true || user.role === "teacher" || user.role === "parent" || user.role === "todo");
}

/** The hub an adult opens after signing in. A teacher lands straight in WorkHub, where their
 *  class and all of Arise Reader's teacher tools (overview, live quiz, scenes, students,
 *  approvals, parents, quizzes & grading, game time, prizes) actually live — that's what a
 *  teacher signed up for, not the family to-do list. Every other adult (parent, LifeHub-only,
 *  the administrator) still lands on the to-do list (LifeHub) first; WorkHub is one click away
 *  for anyone who needs it. */
export function hubPathFor(user: HubUser): "/workhub" | "/lifehub" {
  return user?.role === "teacher" ? "/workhub" : "/lifehub";
}

/** Arise Reader for teachers and parents: its own address, not a hash route inside the app.
 *  That is the point of it — opening the Reader must leave the To-Do app behind, shell and all,
 *  the way /math/ is its own page rather than a screen inside something else. Any unknown path
 *  serves the app's index.html (server/static.ts), so this address works on both sites. */
export const READER_PAGE = "/reader";

/** Is the page being shown right now the Reader's own page? */
export const isReaderPage = (): boolean =>
  typeof window !== "undefined" && (isReaderApp() ? window.location.hash.split("?")[0] === "#/reader" : /^\/reader\/?$/.test(window.location.pathname));

/** Opens the Reader's own page. A real navigation, not a hash change: the To-Do app must unload. */
/** The To Do iPhone app has no Arise Reader in it (script/todoBundle.mjs leaves the Reader's page out), so its
 *  /reader was an empty page: the app reloaded onto a blank screen (the owner, Jan 1, 2027, opening the admin console). */
export const readerNotInThisApp = (): boolean => isNativeApp() && nativeFlavor() === "todo";

export function goToReader(): void {
  // The Reader apps are one bundled page: the Reader is a screen in it (#/reader), not another address.
  if (isReaderApp()) { window.location.hash = "#/reader"; return; }
  // In the To Do app the Reader opens on its website, outside the app.
  if (readerNotInThisApp()) { openOutside(READER_APP); return; }
  try { window.location.assign(READER_PAGE); } catch { window.location.href = READER_PAGE; }
}

/** Where the app itself is served on this site: /app on arisetodo.com, the root elsewhere.
 *  Never the current path — from the Reader's own page (/reader) that would point every hub link
 *  back at /reader, and sending a signed-out visitor there would loop forever. */
export function appBase(): string {
  if (isTodoHost()) return "/app";
  if (typeof window === "undefined" || isReaderPage()) return "/";
  return window.location.pathname || "/";
}

/** A page of the app, as an address that works from anywhere — including the Reader's own page,
 *  which is outside the app's router, so a bare "#/workhub" there would change nothing. */
export const appHref = (hashPath: string): string => `${appBase()}#${hashPath}`;

/** The sign-in screen's address on this site. */
export function signInHref(student = false): string {
  return `${appBase()}#/signin${student ? "?as=student" : ""}`;
}

/** After signing out: back to the sign-in screen, on whichever site this is. */
export function goToSignIn(): void {
  if (isReaderApp()) { window.location.hash = "#/signin"; return; }
  try { window.location.replace(signInHref()); } catch { window.location.hash = "/signin"; }
}

/** Which hub tab to open (kept per site in session storage, so it rides along on a handoff). */
export function pendingHubTab(): string {
  try { return sessionStorage.getItem("workhub_tab") || sessionStorage.getItem("lifehub_tab") || ""; } catch { return ""; }
}

/* Which hub the person is in (Nov 30, 2026: "when I'm on LifeHub and press a plugin like AI Apps, it opens WorkHub").
   Pages that open from a hub on their own address (AI Apps, Office, the premium plugins, Math Lessons…) used to send
   a teacher account "back" to WorkHub even when they came from LifeHub. Each hub notes itself here as it opens, and
   those pages go back to it. Kept for this visit (sessionStorage), so a new visit starts from the account's own hub. */
export type HubName = "life" | "family" | "work";
const FROM_HUB_KEY = "arise-from-hub";
export function rememberHub(hub: HubName): void { try { sessionStorage.setItem(FROM_HUB_KEY, hub); } catch { /* fine */ } }
export function lastHub(): HubName | null {
  try { const v = sessionStorage.getItem(FROM_HUB_KEY); return v === "life" || v === "family" || v === "work" ? v : null; } catch { return null; }
}
/** The hub to go back to: the one they came from, else the account's own. */
export function backToHub(user: HubUser): "#/lifehub" | "#/familyhub" | "#/workhub" {
  const h = lastHub();
  if (h) return h === "work" ? "#/workhub" : h === "family" ? "#/familyhub" : "#/lifehub";
  return hubPathFor(user) === "/workhub" ? "#/workhub" : "#/lifehub";
}
export const hubLabel = (hash: string) => (hash === "#/workhub" ? "WorkHub" : hash === "#/familyhub" ? "FamilyHub" : "LifeHub");
