// Arise Intelligence's fact check: nothing it says about someone's own life reaches them unless it's in their data.
// Two layers (server/lifeAssistant.ts runs both before an answer is sent):
//   1. Exact checks on every answer: each dollar amount, clock time and calendar date it says must be in what it was
//      given (their data, what it looked at, their own messages, a web search). Cheap and certain.
//   2. For questions about their own things (tasks, calendar, money, health, plugins, "did I…"), a second AI reads their
//      data and the answer and lists every claim about them the data doesn't back. Catches wrong names, wrong
//      days, wrong counts and "you did X" that never happened.
// Anything flagged sends the answer back to be written again from their data only.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");
const money = (raw: string) => { const n = Number(raw.replace(/[,$\s]/g, "")); return Number.isFinite(n) ? n.toFixed(2) : ""; };

/** Everything an answer may quote, from the text it was given: numbers, clock times (HH:MM) and dates (MM-DD). */
export function knownFacts(text: string, today: string) {
  const numbers = new Set((text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map(money).filter(Boolean));
  const times = new Set<string>();
  for (const m of text.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)) times.add(`${pad(Number(m[1]))}:${m[2]}`);
  for (const m of text.matchAll(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s?([ap])\.?m\.?\b/gi)) times.add(clock(m[1], m[2], m[3]));
  const dates = new Set<string>();
  for (const m of text.matchAll(/\b\d{4}-(\d{2})-(\d{2})\b/g)) dates.add(`${m[1]}-${m[2]}`);
  for (const m of text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/gi)) dates.add(`${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(Number(m[2]))}`);
  // Yesterday, today and the coming week can always be named ("tomorrow, Nov 30"), and so can the 1st of any month.
  const d = new Date(`${today}T12:00:00`);
  for (let k = -1; k <= 7; k++) { const x = new Date(d); x.setDate(d.getDate() + k); dates.add(`${pad(x.getMonth() + 1)}-${pad(x.getDate())}`); }
  for (let mo = 1; mo <= 12; mo++) dates.add(`${pad(mo)}-01`);
  return { numbers, times, dates };
}
const clock = (h: string, m: string | undefined, ap: string) => { let hh = Number(h) % 12; if (ap.toLowerCase() === "p") hh += 12; return `${pad(hh)}:${m ?? "00"}`; };

/** Dollar amounts, clock times and dates in an answer that aren't in what it was given. */
export function madeUpFacts(reply: string, known: ReturnType<typeof knownFacts>): string[] {
  const out = new Set<string>();
  for (const m of reply.match(/\$\s?\d[\d,]*(?:\.\d+)?/g) ?? []) if (!known.numbers.has(money(m))) out.add(m.replace(/\s/g, ""));
  for (const m of reply.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)(\s?[ap]\.?m\.?)?/gi)) {
    const t = m[3] ? clock(m[1], m[2], m[3].trim()[0]) : `${pad(Number(m[1]))}:${m[2]}`;
    if (!known.times.has(t)) out.add(m[0].trim());
  }
  for (const m of reply.matchAll(/\b(1[0-2]|0?[1-9])\s?([ap])\.?m\.?\b/gi)) if (!known.times.has(clock(m[1], undefined, m[2]))) out.add(m[0].trim());
  for (const m of reply.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi)) {
    if (!known.dates.has(`${pad(MONTHS.indexOf(m[1].toLowerCase()) + 1)}-${pad(Number(m[2]))}`)) out.add(m[0].trim());
  }
  for (const m of reply.matchAll(/\b\d{4}-(\d{2})-(\d{2})\b/g)) if (!known.dates.has(`${m[1]}-${m[2]}`)) out.add(m[0]);
  return [...out];
}

/** A question about their own things: the answer gets the second check. */
export const aboutTheirData = (text: string) =>
  /\b(my|mine|i'?m|i'?ve|i'?ll|i (have|had|did|ate|spent|paid|owe|need|got)|we'?re|our|did|do i|have i|am i|when|what'?s|whats|how (much|many|long|often)|today|tonight|tomorrow|yesterday|this (week|month|year)|next (week|month)|last (week|month|night|time)|due|left|schedule|calendar|event|meeting|appointment|task|to-?do|remind|bill|budget|money|spent|paid|owe|calorie|workout|weight|sleep|steps|habit|streak|goal|medicine|pill|mood|grocer|list|note|plugin|chore|kid|family)\b/i.test(text);

export const FACT_CHECK_SYSTEM = `You check an assistant's answer against a person's real data, before they see it.
List every statement in the answer about THIS PERSON's own life or data (their tasks, calendar, bills, money, budget,
health logs, food, workouts, habits, notes, plugins, family, what they did or said) that the data below does NOT clearly
support: a wrong or invented number, amount, date, day, time, name, count or status (paid/unpaid, done/not done), or
something said to have happened that didn't. Also flag answering for the wrong day or month. Ignore general knowledge,
advice, suggestions, opinions, questions back to them and anything about the wider world.
Reply with JSON only: {"ok": true} if nothing is wrong, or {"ok": false, "wrong": ["<the claim> — <what the data says>"]}.`;

/** The second check's verdict: the claims the data doesn't back (empty when the answer is right, or the check couldn't run). */
export function readVerdict(raw: string): string[] {
  try {
    const j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    if (j?.ok === true) return [];
    return Array.isArray(j?.wrong) ? j.wrong.map((x: unknown) => String(x).slice(0, 300)).filter(Boolean).slice(0, 8) : [];
  } catch { return []; }
}
