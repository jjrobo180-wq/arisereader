// What a new email or message says in its notification (the owner, Dec 31, 2026: "Add email and message previews, so
// when a user gets a message notification they can see what's in the body of the email"). Like Apple Mail: the
// sender as the title, the subject as the subtitle, then the start of the email itself, with earlier replies quoted
// below it, signatures and links left out. Used by server/ariseMail.ts and server/teamChat.ts.

/** iPhone shows about four lines in a banner and the rest when it's pressed open; Apple allows 4 KB in all. */
export const PREVIEW_MAX = 600;

/** The words someone actually wrote: no quoted replies, no "Sent from my iPhone", no long links. */
export function bodyPreview(text: string, max = PREVIEW_MAX): string {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    // Where the earlier email starts: "On Tue, Dec 30, Sam wrote:", Outlook's header block, or a forwarded one.
    if (/^on\b.{0,200}\bwrote:?$/i.test(line) || /^-{2,}\s*(original|forwarded) message\s*-{2,}$/i.test(line) || /^from:\s.+/i.test(line) && kept.length > 0 || /^_{8,}$/.test(line)) break;
    // The signature line, and the phone's own sign-off.
    if (line === "--" || line === "-- " || /^sent from my (iphone|ipad|android|samsung|phone|mobile)/i.test(line) || /^get outlook for (ios|android)/i.test(line)) break;
    if (line.startsWith(">")) continue;
    kept.push(line);
  }
  const words = kept.join(" ")
    .replace(/<?https?:\/\/\S{40,}>?/g, "(link)")
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, "")
    .replace(/\s+/g, " ").trim();
  if (words.length <= max) return words;
  const cut = words.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.7 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** A new email's notification, when previews are on: sender, subject, and what it says. */
export function mailNotification(m: { fromName?: string; fromEmail: string; subject: string; text: string }): { title: string; subtitle?: string; body: string } {
  const title = (m.fromName || m.fromEmail || "New email").slice(0, 80);
  const subject = m.subject.trim() || "(No subject)";
  const body = bodyPreview(m.text);
  return body ? { title, subtitle: subject.slice(0, 160), body } : { title, body: subject.slice(0, 160) };
}
