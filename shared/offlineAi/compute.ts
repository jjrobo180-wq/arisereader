// Arise Offline AI: answers worked out on the device. A calculator (tips, percents, square roots), unit conversions,
// date math ("how many days until Christmas"), holidays for any year, and world clocks (the device's own time zones).
import { MONTHS, WEEKDAYS, addDays, dayKey, daysBetween, fromKey, niceDay, parseWhen } from "./dates";

const fmt = (n: number, d = 2) => {
  if (!Number.isFinite(n)) return String(n);
  const r = Math.round(n * 10 ** d) / 10 ** d;
  return r.toLocaleString("en-US", { maximumFractionDigits: d });
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// ── Calculator ─────────────────────────────────────────────────────────────────────────────────────────────
/** Evaluates + - * / ^ % and parentheses (no eval). Returns null for anything else. */
export function calc(expr: string): number | null {
  const s = expr.replace(/\s+/g, "");
  if (!/^[\d+\-*/^().%]+$/.test(s) || !/\d/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];
  function num(): number | null {
    if (peek() === "(") { i++; const v = add(); if (peek() !== ")") return null; i++; return v; }
    if (peek() === "-") { i++; const v = factor(); return v === null ? null : -v; }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i)); if (!m) return null;
    i += m[0].length; let v = Number(m[0]);
    if (peek() === "%") { i++; v /= 100; }
    return v;
  }
  function factor(): number | null { const b = num(); if (b === null) return null; if (peek() === "^") { i++; const e = factor(); return e === null ? null : b ** e; } return b; }
  function mul(): number | null {
    let v = factor(); if (v === null) return null;
    while (peek() === "*" || peek() === "/") { const op = s[i++]; const r = factor(); if (r === null) return null; v = op === "*" ? v * r : v / r; }
    return v;
  }
  function add(): number | null {
    let v = mul(); if (v === null) return null;
    while (peek() === "+" || peek() === "-") { const op = s[i++]; const r = mul(); if (r === null) return null; v = op === "+" ? v + r : v - r; }
    return v;
  }
  const v = add();
  return v !== null && i === s.length && Number.isFinite(v) ? v : null;
}

function mathAnswer(q: string): string | null {
  const t = q.toLowerCase().replace(/[,$]/g, "").replace(/\?+$/, "").trim();
  let m: RegExpExecArray | null;
  // Tips: "20% tip on 45", "tip on 60 at 18%", "what's a 15 percent tip on 32.50".
  if ((m = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s*tip\s*(?:on|for)\s*(\d+(?:\.\d+)?)/.exec(t)) || (m = /tip\s*(?:on|for)\s*(\d+(?:\.\d+)?)\s*(?:at|with)\s*(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(t))) {
    const [pct, bill] = /tip\s*(?:on|for)\s*\d/.test(t) && !/%\s*tip|percent tip/.test(t) ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
    const tip = bill * pct / 100;
    return `A ${fmt(pct)}% tip on $${fmt(bill)} is $${fmt(tip)}, so $${fmt(bill + tip)} in all.`;
  }
  if ((m = /split\s*(\d+(?:\.\d+)?)\s*(?:between|among|by|ways|people|in)?\s*(\d+)/.exec(t))) return `$${fmt(Number(m[1]))} split ${m[2]} ways is $${fmt(Number(m[1]) / Number(m[2]))} each.`;
  if ((m = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*(\d+(?:\.\d+)?)/.exec(t))) return `${fmt(Number(m[1]))}% of ${fmt(Number(m[2]))} is ${fmt(Number(m[1]) * Number(m[2]) / 100)}.`;
  if ((m = /(\d+(?:\.\d+)?)\s*(?:%|percent)\s*off\s*(?:of\s*)?(\d+(?:\.\d+)?)/.exec(t))) { const a = Number(m[2]) * (1 - Number(m[1]) / 100); return `${fmt(Number(m[1]))}% off ${fmt(Number(m[2]))} is ${fmt(a)} (you save ${fmt(Number(m[2]) - a)}).`; }
  if ((m = /what\s+percent(?:age)?\s+(?:of\s+(\d+(?:\.\d+)?)\s+is\s+(\d+(?:\.\d+)?)|is\s+(\d+(?:\.\d+)?)\s+of\s+(\d+(?:\.\d+)?))/.exec(t))) { const part = Number(m[2] ?? m[3]), whole = Number(m[1] ?? m[4]); return `${fmt(part)} is ${fmt(part / whole * 100)}% of ${fmt(whole)}.`; }
  if ((m = /square\s*root\s*of\s*(\d+(?:\.\d+)?)/.exec(t)) || (m = /√\s*(\d+(?:\.\d+)?)/.exec(t))) return `The square root of ${fmt(Number(m[1]))} is ${fmt(Math.sqrt(Number(m[1])), 4)}.`;
  if ((m = /(\d+(?:\.\d+)?)\s*squared/.exec(t))) return `${fmt(Number(m[1]))} squared is ${fmt(Number(m[1]) ** 2)}.`;
  if ((m = /(\d+(?:\.\d+)?)\s*cubed/.exec(t))) return `${fmt(Number(m[1]))} cubed is ${fmt(Number(m[1]) ** 3)}.`;
  // Words to symbols, then the calculator: "what is 12 times 7 plus 3".
  const e = t.replace(/^(what('?s| is)|calculate|compute|how much is|solve|figure out)\s+/, "")
    .replace(/\bmultiplied by\b|\btimes\b|\bx\b|×/g, "*").replace(/\bdivided by\b|\bover\b|÷/g, "/").replace(/\bplus\b|\band\b/g, "+").replace(/\bminus\b|\bless\b/g, "-").replace(/\bto the power of\b|\bpower\b/g, "^").replace(/\s+/g, "");
  if (/[+\-*/^]/.test(e.replace(/^-/, ""))) { const v = calc(e); if (v !== null) return `${fmt(v, 6)}`; }
  return null;
}

// ── Units ──────────────────────────────────────────────────────────────────────────────────────────────────
type Unit = { kind: string; to: number; names: string[] };
const UNITS: Unit[] = [
  { kind: "length", to: 0.001, names: ["mm", "millimeter", "millimeters", "millimetre", "millimetres"] },
  { kind: "length", to: 0.01, names: ["cm", "centimeter", "centimeters", "centimetre", "centimetres"] },
  { kind: "length", to: 1, names: ["m", "meter", "meters", "metre", "metres"] },
  { kind: "length", to: 1000, names: ["km", "kilometer", "kilometers", "kilometre", "kilometres", "k"] },
  { kind: "length", to: 0.0254, names: ["in", "inch", "inches", "\""] },
  { kind: "length", to: 0.3048, names: ["ft", "foot", "feet", "'"] },
  { kind: "length", to: 0.9144, names: ["yd", "yard", "yards"] },
  { kind: "length", to: 1609.344, names: ["mi", "mile", "miles"] },
  { kind: "mass", to: 0.001, names: ["g", "gram", "grams", "gr"] },
  { kind: "mass", to: 1, names: ["kg", "kilogram", "kilograms", "kilo", "kilos", "kgs"] },
  { kind: "mass", to: 0.028349523125, names: ["oz", "ounce", "ounces"] },
  { kind: "mass", to: 0.45359237, names: ["lb", "pound", "pounds", "lbs"] },
  { kind: "mass", to: 6.35029318, names: ["st", "stone", "stones"] },
  { kind: "mass", to: 907.18474, names: ["short ton", "ton", "tons"] },
  { kind: "volume", to: 0.001, names: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"] },
  { kind: "volume", to: 1, names: ["l", "liter", "liters", "litre", "litres"] },
  { kind: "volume", to: 0.00492892159, names: ["tsp", "teaspoon", "teaspoons"] },
  { kind: "volume", to: 0.0147867648, names: ["tbsp", "tablespoon", "tablespoons", "tbs"] },
  { kind: "volume", to: 0.0295735296, names: ["fl oz", "fluid ounce", "fluid ounces", "floz"] },
  { kind: "volume", to: 0.2365882365, names: ["c", "cup", "cups"] },
  { kind: "volume", to: 0.473176473, names: ["pt", "pint", "pints"] },
  { kind: "volume", to: 0.946352946, names: ["qt", "quart", "quarts"] },
  { kind: "volume", to: 3.785411784, names: ["gal", "gallon", "gallons"] },
  { kind: "speed", to: 1, names: ["km/h", "kilometer per hour", "kilometers per hour", "kph", "kmh"] },
  { kind: "speed", to: 1.609344, names: ["mph", "mile per hour", "miles per hour"] },
  { kind: "speed", to: 3.6, names: ["m/s", "meter per second", "meters per second"] },
  { kind: "speed", to: 1.852, names: ["kn", "knot", "knots"] },
  { kind: "time", to: 1, names: ["s", "second", "seconds", "sec", "secs"] },
  { kind: "time", to: 60, names: ["min", "minute", "minutes", "mins"] },
  { kind: "time", to: 3600, names: ["h", "hour", "hours", "hr", "hrs"] },
  { kind: "time", to: 86400, names: ["d", "day", "days"] },
  { kind: "time", to: 604800, names: ["wk", "week", "weeks"] },
  { kind: "time", to: 31557600, names: ["yr", "year", "years", "yrs"] },
  { kind: "area", to: 1, names: ["sq ft", "square foot", "square feet", "sqft"] },
  { kind: "area", to: 10.7639104, names: ["sq m", "square meter", "square meters", "m2"] },
  { kind: "area", to: 43560, names: ["ac", "acre", "acres"] },
  { kind: "data", to: 1, names: ["mb", "megabyte", "megabytes"] },
  { kind: "data", to: 1000, names: ["gb", "gigabyte", "gigabytes"] },
  { kind: "data", to: 1_000_000, names: ["tb", "terabyte", "terabytes"] },
];
const unitOf = (s: string) => { const k = s.trim().toLowerCase().replace(/\.$/, ""); return UNITS.find((u) => u.names.includes(k)) ?? null; };
/** Units are written [short, one, many, …]: "1 cup", "2 cups". */
const unitName = (u: Unit, n: number) => (Math.abs(n) === 1 ? u.names[1] : u.names[2]) ?? u.names[0];
const TEMP = /(-?\d+(?:\.\d+)?)\s*°?\s*(f|fahrenheit|c|celsius|centigrade|k|kelvin)\b(?:\s*(?:to|in|into|=)\s*°?\s*(f|fahrenheit|c|celsius|centigrade|k|kelvin)\b)?/i;

function unitAnswer(q: string): string | null {
  const t = q.toLowerCase().replace(/,/g, "").replace(/\?+$/, "").trim();
  const tm = TEMP.exec(t);
  // A lone "k" counts only with a target or a degree sign ("what is a 401k" is a retirement plan, not 401 kelvin).
  if (tm && /\b(to|in|into|convert|=|what is|how (hot|cold|warm)|degrees?)\b|°/.test(t) && !(tm[2] === "k" && !tm[3] && !/°|degrees?|kelvin/.test(t))) {
    const v = Number(tm[1]); const from = tm[2][0], to = (tm[3]?.[0]) ?? (from === "f" ? "c" : "f");
    const c = from === "c" ? v : from === "f" ? (v - 32) * 5 / 9 : v - 273.15;
    const out = to === "c" ? c : to === "f" ? c * 9 / 5 + 32 : c + 273.15;
    const nm = (x: string) => (x === "c" ? "°C" : x === "f" ? "°F" : " K");
    return `${fmt(v, 1)}${nm(from)} is ${fmt(out, 1)}${nm(to)}.`;
  }
  // "how many cups in a gallon", "how many ounces are in a pound".
  let m = /how\s+many\s+([a-z /"']+?)\s+(?:are\s+)?(?:in|per)\s+(?:a|an|one|1)?\s*([a-z /"']+)$/.exec(t);
  if (m) { const a = unitOf(m[1]), b = unitOf(m[2]); if (a && b && a.kind === b.kind) { const n = b.to / a.to; return `There ${n === 1 ? "is" : "are"} ${fmt(n, 4)} ${unitName(a, n)} in a ${unitName(b, 1)}.`; } }
  // "5 miles to km", "convert 2 cups to ml", "what is 70 kg in pounds", "3 ft in inches".
  m = /(-?\d+(?:\.\d+)?)\s*([a-z /"']+?)\s+(?:to|in|into|=|as)\s+([a-z /"']+)$/.exec(t.replace(/^(convert|what('?s| is)|how much is|how many)\s+/, ""));
  if (m) {
    const v = Number(m[1]), a = unitOf(m[2]), b = unitOf(m[3]);
    if (a && b && a.kind === b.kind) { const out = v * a.to / b.to; return `${fmt(v, 4)} ${unitName(a, v)} is ${fmt(out, 4)} ${unitName(b, out)}.`; }
  }
  // "5'10 in cm": feet and inches.
  m = /(\d)\s*(?:'|ft|feet|foot)\s*(\d{1,2})?\s*(?:"|in|inches)?\s+(?:to|in)\s+(cm|centimeters?|m|meters?)/.exec(t);
  if (m) { const inches = Number(m[1]) * 12 + Number(m[2] ?? 0); const cm = inches * 2.54; return `${m[1]}'${m[2] ?? 0}" is ${/^c/.test(m[3]) ? `${fmt(cm, 1)} cm` : `${fmt(cm / 100, 2)} m`}.`; }
  return null;
}

// ── Dates, holidays, clocks ────────────────────────────────────────────────────────────────────────────────
const nth = (y: number, m: number, wd: number, n: number) => { // n-th weekday of a month (n = -1: the last)
  if (n > 0) { const first = new Date(y, m, 1, 12).getDay(); return dayKey(new Date(y, m, 1 + ((wd - first + 7) % 7) + 7 * (n - 1), 12)); }
  const last = new Date(y, m + 1, 0, 12); return dayKey(new Date(y, m, last.getDate() - ((last.getDay() - wd + 7) % 7), 12));
};
function easter(y: number) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayKey(new Date(y, month - 1, day, 12));
}
export const HOLIDAYS: { names: string[]; on: (y: number) => string }[] = [
  { names: ["new year's day", "new years day", "new year's", "new years", "new year"], on: (y) => `${y}-01-01` },
  { names: ["martin luther king jr. day", "mlk day", "martin luther king day"], on: (y) => nth(y, 0, 1, 3) },
  { names: ["valentine's day", "valentines day", "valentines", "valentine's"], on: (y) => `${y}-02-14` },
  { names: ["presidents' day", "presidents day", "president's day"], on: (y) => nth(y, 1, 1, 3) },
  { names: ["st. patrick's day", "st patrick's day", "st patricks day", "saint patrick's day"], on: (y) => `${y}-03-17` },
  { names: ["easter", "easter sunday"], on: easter },
  { names: ["good friday"], on: (y) => addDays(easter(y), -2) },
  { names: ["mother's day", "mothers day"], on: (y) => nth(y, 4, 0, 2) },
  { names: ["memorial day"], on: (y) => nth(y, 4, 1, -1) },
  { names: ["juneteenth"], on: (y) => `${y}-06-19` },
  { names: ["father's day", "fathers day"], on: (y) => nth(y, 5, 0, 3) },
  { names: ["independence day", "fourth of july", "4th of july", "july 4th"], on: (y) => `${y}-07-04` },
  { names: ["labor day"], on: (y) => nth(y, 8, 1, 1) },
  { names: ["columbus day", "indigenous peoples' day", "indigenous peoples day"], on: (y) => nth(y, 9, 1, 2) },
  { names: ["halloween"], on: (y) => `${y}-10-31` },
  { names: ["veterans day", "veterans' day"], on: (y) => `${y}-11-11` },
  { names: ["thanksgiving", "thanksgiving day"], on: (y) => nth(y, 10, 4, 4) },
  { names: ["black friday"], on: (y) => addDays(nth(y, 10, 4, 4), 1) },
  { names: ["christmas eve"], on: (y) => `${y}-12-24` },
  { names: ["christmas", "christmas day", "xmas"], on: (y) => `${y}-12-25` },
  { names: ["new year's eve", "new years eve"], on: (y) => `${y}-12-31` },
];
const holidayIn = (t: string) => { let best: { h: (typeof HOLIDAYS)[number]; n: string } | null = null; for (const h of HOLIDAYS) for (const n of h.names) if (t.includes(n) && (!best || n.length > best.n.length)) best = { h, n }; return best?.h ?? null; };
const longDay = (d: string) => { const x = fromKey(d); return `${cap(WEEKDAYS[x.getDay()])}, ${cap(MONTHS[x.getMonth()])} ${x.getDate()}, ${x.getFullYear()}`; };

export const CITY_ZONES: Record<string, string> = {
  "new york": "America/New_York", nyc: "America/New_York", boston: "America/New_York", miami: "America/New_York", atlanta: "America/New_York", washington: "America/New_York", philadelphia: "America/New_York", detroit: "America/Detroit", toronto: "America/Toronto", montreal: "America/Toronto",
  chicago: "America/Chicago", dallas: "America/Chicago", houston: "America/Chicago", austin: "America/Chicago", "kansas city": "America/Chicago", minneapolis: "America/Chicago", "new orleans": "America/Chicago", "mexico city": "America/Mexico_City",
  denver: "America/Denver", phoenix: "America/Phoenix", "salt lake city": "America/Denver",
  "los angeles": "America/Los_Angeles", la: "America/Los_Angeles", "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles", "las vegas": "America/Los_Angeles", portland: "America/Los_Angeles", vancouver: "America/Vancouver",
  anchorage: "America/Anchorage", alaska: "America/Anchorage", honolulu: "Pacific/Honolulu", hawaii: "Pacific/Honolulu",
  "sao paulo": "America/Sao_Paulo", "rio de janeiro": "America/Sao_Paulo", "buenos aires": "America/Argentina/Buenos_Aires", lima: "America/Lima", bogota: "America/Bogota", santiago: "America/Santiago",
  london: "Europe/London", dublin: "Europe/Dublin", lisbon: "Europe/Lisbon", paris: "Europe/Paris", madrid: "Europe/Madrid", barcelona: "Europe/Madrid", rome: "Europe/Rome", berlin: "Europe/Berlin", amsterdam: "Europe/Amsterdam", brussels: "Europe/Brussels", zurich: "Europe/Zurich", vienna: "Europe/Vienna", stockholm: "Europe/Stockholm", oslo: "Europe/Oslo", copenhagen: "Europe/Copenhagen", warsaw: "Europe/Warsaw", prague: "Europe/Prague", athens: "Europe/Athens", istanbul: "Europe/Istanbul", moscow: "Europe/Moscow", kyiv: "Europe/Kyiv", kiev: "Europe/Kyiv",
  cairo: "Africa/Cairo", lagos: "Africa/Lagos", nairobi: "Africa/Nairobi", johannesburg: "Africa/Johannesburg", "cape town": "Africa/Johannesburg", casablanca: "Africa/Casablanca",
  dubai: "Asia/Dubai", riyadh: "Asia/Riyadh", jerusalem: "Asia/Jerusalem", "tel aviv": "Asia/Jerusalem", tehran: "Asia/Tehran", karachi: "Asia/Karachi", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", mumbai: "Asia/Kolkata", india: "Asia/Kolkata", dhaka: "Asia/Dhaka", bangkok: "Asia/Bangkok", jakarta: "Asia/Jakarta", singapore: "Asia/Singapore", "kuala lumpur": "Asia/Kuala_Lumpur", manila: "Asia/Manila", "hong kong": "Asia/Hong_Kong", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", china: "Asia/Shanghai", taipei: "Asia/Taipei", seoul: "Asia/Seoul", tokyo: "Asia/Tokyo", japan: "Asia/Tokyo",
  sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", brisbane: "Australia/Brisbane", perth: "Australia/Perth", auckland: "Pacific/Auckland", "new zealand": "Pacific/Auckland",
};

function dateAnswer(q: string, now: Date): string | null {
  const t = q.toLowerCase().replace(/\?+$/, "").trim();
  const today = dayKey(now);
  let m: RegExpExecArray | null;
  // World clocks.
  if ((m = /what\s+time\s+is\s+it\s+in\s+([a-z .']+)$|(?:time|clock)\s+in\s+([a-z .']+)$/.exec(t))) {
    const place = (m[1] ?? m[2]).trim(); const zone = CITY_ZONES[place];
    if (zone) { try { const s = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", weekday: "long" }).format(now); return `It's ${s} in ${place.replace(/\b\w/g, (c) => c.toUpperCase())}.`; } catch { return null; } }
  }
  if (/^(what('?s| is) the time|what time is it|current time|time now)(\s+now)?$/.test(t)) return `It's ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}.`;
  if (/^(what('?s| is) (today'?s date|the date( today)?|today)|what day is (it|today)|today'?s date|what is the date)$/.test(t)) return `Today is ${longDay(today)}.`;
  if (/\b(leap year)\b/.test(t)) { const y = Number(/\b(\d{4})\b/.exec(t)?.[1] ?? now.getFullYear()); const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return `${y} ${leap ? "is" : "isn't"} a leap year.`; }
  // Holidays: "when is thanksgiving", "how many days until christmas", "what day is easter 2027".
  // Only a question about when it is: "what is christmas" and "history of halloween" are for the facts.
  const h = holidayIn(t);
  if (h && (/\b(when|what day|which day|what date|date|days|how (many|long|soon)|until|till|til|left|is it|this year|next year|fall|falls|land|lands|weekday)\b/.test(t) || /\b(19|20)\d{2}\b/.test(t) || t.trim().split(/\s+/).length <= 2)) {
    const yr = /\b(20\d{2}|19\d{2})\b/.exec(t)?.[1];
    let d = h.on(yr ? Number(yr) : now.getFullYear());
    if (!yr && d < today) d = h.on(now.getFullYear() + 1);
    const n = daysBetween(today, d);
    if (/how\s+(many|long)|days\s+(until|till|til|to|left)|until|till/.test(t)) return n === 0 ? `${cap(h.names[0])} is today!` : `${n} day${n === 1 ? "" : "s"} until ${cap(h.names[0])} (${longDay(d)}).`;
    return `${cap(h.names[0])}${yr ? ` ${yr}` : ""} is ${longDay(d)}${!yr ? ` (${n === 0 ? "today" : `in ${n} day${n === 1 ? "" : "s"}`})` : ""}.`;
  }
  // "how many days until march 3", "days until my birthday on june 5".
  if ((m = /how\s+(?:many\s+days|long)\s+(?:until|till|til|to|before)\s+(.+)$|days\s+(?:until|till|left until)\s+(.+)$/.exec(t))) {
    const w = parseWhen(m[1] ?? m[2], now);
    if (w.date) { const n = daysBetween(today, w.date); return n === 0 ? "That's today." : n > 0 ? `${n} day${n === 1 ? "" : "s"} until ${longDay(w.date)}.` : `That was ${-n} day${n === -1 ? "" : "s"} ago (${longDay(w.date)}).`; }
  }
  if ((m = /how\s+many\s+days\s+(?:ago\s+was|since)\s+(.+)$/.exec(t))) { const w = parseWhen(m[1], now); if (w.date) { let d = w.date; if (d > today) d = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`; return `${daysBetween(d, today)} days since ${longDay(d)}.`; } }
  // "what day of the week is dec 25 2027", "what day was july 4 1776".
  if ((m = /what\s+day(?:\s+of\s+the\s+week)?\s+(?:is|was|will be|does)\s+(.+?)(?:\s+(?:fall on|land on|be on))?$/.exec(t))) {
    const raw = m[1];
    const full = /(\w+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{3,4})/.exec(raw);
    if (full) { const mo = MONTHS.findIndex((x) => x.startsWith(full[1].slice(0, 3))); if (mo >= 0) { const d = new Date(Number(full[3]), mo, Number(full[2]), 12); d.setFullYear(Number(full[3])); return `${cap(MONTHS[mo])} ${full[2]}, ${full[3]} ${Number(full[3]) < now.getFullYear() ? "was" : "is"} a ${cap(WEEKDAYS[d.getDay()])}.`; } }
    const w = parseWhen(raw, now); if (w.date) return `${longDay(w.date)}.`;
  }
  // "what's the date in 3 weeks", "what date is 90 days from now".
  if ((m = /(\d+)\s+(days?|weeks?|months?)\s+(?:from\s+(?:now|today)|later)/.exec(t)) || (m = /in\s+(\d+)\s+(days?|weeks?|months?)$/.exec(t))) {
    const n = Number(m[1]); const u = m[2];
    let d = u.startsWith("day") ? addDays(today, n) : u.startsWith("week") ? addDays(today, 7 * n) : (() => { const x = new Date(now); x.setMonth(x.getMonth() + n); return dayKey(x); })();
    if (/date|day|when|what/.test(t)) return `${n} ${u} from today is ${longDay(d)}.`;
  }
  void niceDay;
  return null;
}

/** Calculator, units, dates, holidays and clocks: an answer, or null. */
/** When a holiday named in a question falls next ("Easter is Sunday, March 28, 2027 (in 93 days)."), or null. */
export function holidayDate(q: string, now: Date): string | null {
  const h = holidayIn(q.toLowerCase());
  return h ? computeAnswer(`when is ${h.names[0]}`, now) : null;
}
export function computeAnswer(q: string, now: Date): string | null {
  return dateAnswer(q, now) ?? unitAnswer(q) ?? mathAnswer(q);
}
