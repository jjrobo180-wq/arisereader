// Arise Offline AI (Dec 22, 2026): understanding when, in plain words, on the device with no AI and no internet.
// "tomorrow at 3", "next Friday", "on the 15th", "Dec 25", "12/25", "in 2 weeks", "tonight", "this weekend"…
// Returns the date (YYYY-MM-DD), the time (HH:MM) and the words left once the when is taken out.

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromKey = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s: string, n: number) => { const d = fromKey(s); d.setDate(d.getDate() + n); return dayKey(d); };
export const daysBetween = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WD = "(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?)";
const monthOf = (s: string) => MONTHS.findIndex((m) => m.startsWith(s.slice(0, 3).toLowerCase()));
const weekdayOf = (s: string) => WEEKDAYS.findIndex((w) => w.startsWith(s.slice(0, 3).toLowerCase()));
const NUMWORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, few: 3 };
export const numberOf = (s: string) => (/^\d+(\.\d+)?$/.test(s) ? Number(s) : NUMWORDS[s.toLowerCase()] ?? NaN);

export type When = { date?: string; time?: string; endTime?: string; rest: string; found: boolean };

function validDate(y: number, m: number, d: number) {
  const x = new Date(y, m, d, 12);
  return x.getFullYear() === y && x.getMonth() === m && x.getDate() === d ? dayKey(x) : undefined;
}

/** A clock time in words: "3", "3pm", "3:30 pm", "15:00", "noon", "midnight". Bare 1–6 means afternoon (people mean 3 pm). */
export function parseClock(s: string): string | undefined {
  const t = s.trim().toLowerCase().replace(/\./g, "");
  if (t === "noon" || t === "midday") return "12:00";
  if (t === "midnight") return "00:00";
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/.exec(t);
  if (!m) return undefined;
  let h = Number(m[1]); const min = Number(m[2] ?? 0);
  if (h > 23 || min > 59) return undefined;
  const ap = m[3]?.[0];
  if (ap === "p" && h < 12) h += 12;
  else if (ap === "a" && h === 12) h = 0;
  else if (!ap && !m[2] && h >= 1 && h <= 6) h += 12;
  else if (!ap && m[2] && h >= 1 && h <= 6) h += 12;
  return `${pad(h)}:${pad(min)}`;
}

const TIME_RE = "(\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?|am|pm|a|p)?|noon|midnight|midday)";

/** Finds the when in a sentence. `now` is the device's time. Words used are taken out of `rest`. */
export function parseWhen(text: string, now: Date): When {
  const today = dayKey(now);
  let rest = ` ${text} `;
  let date: string | undefined, time: string | undefined, endTime: string | undefined;
  const take = (re: RegExp, fn: (m: RegExpExecArray) => boolean) => {
    const m = re.exec(rest);
    if (m && fn(m)) { rest = rest.slice(0, m.index) + " " + rest.slice(m.index + m[0].length); return true; }
    return false;
  };
  // A time range: "from 3 to 4pm", "3-4pm", "between 2 and 3".
  take(new RegExp(`\\b(?:from\\s+|between\\s+)?${TIME_RE}\\s*(?:-|–|to|until|till|and)\\s*${TIME_RE}(?=[\\s,.!?]|$)`, "i"), (m) => {
    const endAp = /(am|pm|a|p)\s*$/i.exec(m[2])?.[1];
    const a = parseClock(endAp && !/(am|pm|a|p)\s*$/i.test(m[1]) ? `${m[1]} ${endAp}` : m[1]), b = parseClock(m[2]);
    if (!a || !b || !/\d|noon|midnight/i.test(m[0]) || !/from|between|-|–|am|pm|:|noon/i.test(m[0])) return false;
    time = a; endTime = b; return true;
  });
  // "at 3", "at 3:30pm", "@ 9", "by 5pm".
  if (!time) take(new RegExp(`(?:\\bat|@|\\bby|\\baround)\\s+${TIME_RE}(?=[\\s,.!?]|$)`, "i"), (m) => { const c = parseClock(m[1]); if (c) time = c; return !!c; });
  // A bare time with am/pm or a colon: "3pm", "10:30".
  if (!time) take(new RegExp(`\\b(\\d{1,2}(?::\\d{2})\\s*(?:am|pm|a\\.m\\.|p\\.m\\.)?|\\d{1,2}\\s*(?:am|pm|a\\.m\\.|p\\.m\\.))(?=[\\s,.!?]|$)`, "i"), (m) => { const c = parseClock(m[1]); if (c) time = c; return !!c; });
  if (!time) take(/\b(noon|midnight)\b/i, (m) => { time = parseClock(m[1]); return true; });

  // Day words.
  take(/\b(?:the\s+)?day\s+after\s+tomorrow\b/i, () => { date = addDays(today, 2); return true; });
  if (!date) take(/\btonight\b/i, () => { date = today; if (!time) time = "20:00"; return true; });
  if (!date) take(/\bthis\s+(morning|afternoon|evening)\b/i, (m) => { date = today; if (!time) time = m[1] === "morning" ? "09:00" : m[1] === "afternoon" ? "14:00" : "18:00"; return true; });
  if (!date) take(/\btomorrow\s+(morning|afternoon|evening|night)\b/i, (m) => { date = addDays(today, 1); if (!time) time = m[1] === "morning" ? "09:00" : m[1] === "afternoon" ? "14:00" : m[1] === "evening" ? "18:00" : "20:00"; return true; });
  if (!date) take(/\b(?:tomorrow|tmrw|tmr|tomorow)\b/i, () => { date = addDays(today, 1); return true; });
  if (!date) take(/\btoday\b/i, () => { date = today; return true; });
  if (!date) take(/\byesterday\b/i, () => { date = addDays(today, -1); return true; });
  if (!date) take(/\b(?:this\s+)?weekend\b/i, () => { const wd = now.getDay(); date = wd === 6 || wd === 0 ? today : addDays(today, 6 - wd); return true; });
  if (!date) take(/\bnext\s+week\b/i, () => { const wd = now.getDay(); date = addDays(today, ((8 - wd) % 7) || 7); return true; });
  if (!date) take(/\bnext\s+month\b/i, () => { date = validDate(now.getFullYear() + (now.getMonth() === 11 ? 1 : 0), (now.getMonth() + 1) % 12, 1); return true; });
  // "in 3 days", "in two weeks", "in an hour", "in 30 minutes".
  if (!date) take(/\bin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|a couple of|a few)\s+(minutes?|mins?|hours?|hrs?|days?|weeks?|months?)\b/i, (m) => {
    const n = numberOf(m[1].replace(/\s+of$/, "").replace(/^a (couple|few)$/, "$1")); if (!Number.isFinite(n)) return false;
    const u = m[2].toLowerCase();
    if (/^(min|hour|hr)/.test(u)) { const t = new Date(now.getTime() + n * (u.startsWith("min") ? 60_000 : 3_600_000)); date = dayKey(t); if (!time) time = `${pad(t.getHours())}:${pad(t.getMinutes())}`; }
    else if (u.startsWith("day")) date = addDays(today, n);
    else if (u.startsWith("week")) date = addDays(today, 7 * n);
    else { const d = new Date(now); d.setMonth(d.getMonth() + n); date = dayKey(d); }
    return true;
  });
  // "next friday", "this friday", "on friday", "friday".
  if (!date) take(new RegExp(`\\b(?:(next|this|on|coming)\\s+)?${WD}\\b`, "i"), (m) => {
    const wd = weekdayOf(m[2]); if (wd < 0) return false;
    let diff = (wd - now.getDay() + 7) % 7;
    // "friday" or "next friday" on a Friday means a week from today; "this friday" on a Friday means today.
    if (diff === 0 && m[1]?.toLowerCase() !== "this") diff = 7;
    date = addDays(today, diff); return true;
  });
  // "Dec 25", "December 25th", "25 December", "Dec 25, 2027".
  if (!date) take(new RegExp(`\\b(?:on\\s+)?${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`, "i"), (m) => {
    const mo = monthOf(m[1]); const d = Number(m[2]); let y = m[3] ? Number(m[3]) : now.getFullYear();
    let k = validDate(y, mo, d); if (!k) return false;
    if (!m[3] && k < today) { y++; k = validDate(y, mo, d); }
    date = k; return !!k;
  });
  if (!date) take(new RegExp(`\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}(?:,?\\s+(\\d{4}))?\\b`, "i"), (m) => {
    const mo = monthOf(m[2]); const d = Number(m[1]); let y = m[3] ? Number(m[3]) : now.getFullYear();
    let k = validDate(y, mo, d); if (!k) return false;
    if (!m[3] && k < today) { y++; k = validDate(y, mo, d); }
    date = k; return !!k;
  });
  // "12/25", "12/25/2027", "2027-12-25".
  if (!date) take(/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => { const k = validDate(Number(m[1]), Number(m[2]) - 1, Number(m[3])); if (k) date = k; return !!k; });
  if (!date) take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, (m) => {
    let y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : now.getFullYear();
    let k = validDate(y, Number(m[1]) - 1, Number(m[2])); if (!k) return false;
    if (!m[3] && k < today) { y++; k = validDate(y, Number(m[1]) - 1, Number(m[2])); }
    date = k; return !!k;
  });
  // "on the 15th": this month, or next month once it's passed.
  if (!date) take(/\bon\s+the\s+(\d{1,2})(?:st|nd|rd|th)\b/i, (m) => {
    const d = Number(m[1]); let y = now.getFullYear(), mo = now.getMonth();
    let k = validDate(y, mo, d); if (k && k < today) { mo++; if (mo > 11) { mo = 0; y++; } k = validDate(y, mo, d); }
    if (k) date = k; return !!k;
  });
  // Parts of the day with no day word: "in the morning", "at night".
  if (!time) take(/\b(?:in the\s+)?(morning|afternoon|evening)\b/i, (m) => { time = m[1] === "morning" ? "09:00" : m[1] === "afternoon" ? "14:00" : "18:00"; return true; });
  // A time with no day: today if it's still ahead, else tomorrow.
  if (time && !date) date = time > `${pad(now.getHours())}:${pad(now.getMinutes())}` ? today : addDays(today, 1);
  rest = rest.replace(/\s+(on|at|for|by|from)\s*$/i, " ").replace(/\s{2,}/g, " ").trim();
  return { date, time, endTime, rest, found: !!(date || time) };
}

/** "Fri, Dec 26" style, for replies. */
export function niceDay(d: string, today: string): string {
  if (d === today) return "today";
  if (d === addDays(today, 1)) return "tomorrow";
  if (d === addDays(today, -1)) return "yesterday";
  const x = fromKey(d);
  const diff = daysBetween(today, d);
  const wd = WEEKDAYS[x.getDay()];
  const label = `${wd[0].toUpperCase()}${wd.slice(1, 3)}, ${MONTHS[x.getMonth()][0].toUpperCase()}${MONTHS[x.getMonth()].slice(1, 3)} ${x.getDate()}`;
  return diff > 0 && diff < 7 ? `${wd[0].toUpperCase()}${wd.slice(1)}` : x.getFullYear() === fromKey(today).getFullYear() ? label : `${label}, ${x.getFullYear()}`;
}
export const niceClock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}${m ? `:${pad(m)}` : ""} ${h < 12 ? "AM" : "PM"}`; };
