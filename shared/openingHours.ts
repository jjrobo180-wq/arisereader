// "Open now" for Arise Local (Dec 31, 2026): reads the common forms of OpenStreetMap's opening_hours, like
// "Mo-Fr 09:00-17:00; Sa 10:00-14:00", "24/7", "Mo-Su 07:00-22:00", "Tu,Th 11:00-14:00,17:00-21:00" and
// "Fr 18:00-02:00" (past midnight). Anything it can't read says "unknown" rather than guessing.
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const min = (hm: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hm.trim()); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

function daysOf(spec: string): number[] | null {
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const r = /^([A-Z][a-z])(?:-([A-Z][a-z]))?$/.exec(part.trim());
    if (!r) return null;
    const a = DAYS.indexOf(r[1]), b = r[2] ? DAYS.indexOf(r[2]) : a;
    if (a < 0 || b < 0) return null;
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return [...out];
}

/** true (open), false (closed) or null (can't tell) at a local day (0 = Sunday) and minute of the day. */
export function openAt(hours: string | undefined, day: number, minute: number): boolean | null {
  const h = (hours ?? "").trim();
  if (!h) return null;
  if (h === "24/7") return true;
  let known = false, open = false;
  for (const rule of h.split(";").map((x) => x.trim()).filter(Boolean)) {
    const m = /^((?:[A-Z][a-z](?:-[A-Z][a-z])?)(?:,(?:[A-Z][a-z](?:-[A-Z][a-z])?))*)\s+(.+)$/.exec(rule) ?? (/^\d/.test(rule) ? [rule, "Mo-Su", rule] : null);
    if (!m) return null;
    const days = daysOf(m[1]);
    if (!days) return null;
    const times = m[2].trim();
    if (/^off|closed$/i.test(times)) { if (days.includes(day)) { known = true; open = false; } continue; }
    for (const span of times.split(",")) {
      const t = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/.exec(span.trim());
      if (!t) return null;
      const a = min(t[1]), b = min(t[2]);
      if (Number.isNaN(a) || Number.isNaN(b)) return null;
      known = true;
      if (b > a) { if (days.includes(day) && minute >= a && minute < b) open = true; }
      else { // past midnight: the evening of the day, and the early hours of the next
        if (days.includes(day) && minute >= a) open = true;
        if (days.includes((day + 6) % 7) && minute < b) open = true;
      }
    }
  }
  return known ? open : null;
}
export const openNow = (hours: string | undefined, now = new Date()) => openAt(hours, now.getDay(), now.getHours() * 60 + now.getMinutes());
