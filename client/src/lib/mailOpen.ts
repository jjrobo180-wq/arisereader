// Opening one email from its notification (the owner, Dec 16, 2026: "when i click on a email notification coming from
// arisetodo it needs to open up that exact email"). The notification's link carries the email's id
// (#/lifehub?go=pro&app=mail&mail=<id>); the hub keeps it here and opens Mail, and Mail opens that conversation.
const KEY = "arise-mail-open";
const EVENT = "arise-mail-open";

/** An email id as the server makes them (letters, digits, - and _), or "". */
export const cleanMailId = (v: unknown) => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : "");

/** Remember which email to open, and tell Mail if it is already open. */
export function openMailLater(id: string) {
  const clean = cleanMailId(id);
  if (!clean) return;
  try { sessionStorage.setItem(KEY, `${clean}|${Date.now()}`); } catch { /* the event still carries it */ }
  pending = clean;
  try { window.dispatchEvent(new CustomEvent(EVENT, { detail: clean })); } catch { /* old browsers: Mail reads it on open */ }
}
let pending = "";

/** The email waiting to be opened, if any (taken, so it opens once). One left over from minutes ago (Mail never
 *  opened then) is dropped, so Mail doesn't jump to it later. */
export function takeMailToOpen(now = Date.now()): string {
  let id = pending;
  try {
    const [saved, at] = (sessionStorage.getItem(KEY) || "").split("|");
    if (!id && saved && now - Number(at) < 5 * 60_000) id = saved;
    sessionStorage.removeItem(KEY);
  } catch { /* fine */ }
  pending = "";
  return cleanMailId(id);
}

/** Called when a notification asks for an email while Mail is open. */
export function onMailToOpen(run: () => void): () => void {
  const fn = () => run();
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
