// Arise Offline AI: more math (Roman numerals, primes, factors, factorials, averages, ages, GCD/LCM, fractions)
// and calories of everyday foods. Written Dec 23, 2026.
import { findFood } from "./foods";

const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export function toRoman(n: number): string { let s = ""; for (const [v, r] of ROMAN) while (n >= v) { s += r; n -= v; } return s; }
export function fromRoman(s: string): number | null {
  const v: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  const u = s.toUpperCase(); let n = 0;
  for (let i = 0; i < u.length; i++) { const a = v[u[i]], b = v[u[i + 1]] ?? 0; if (!a) return null; n += a < b ? -a : a; }
  return toRoman(n) === u ? n : null;
}
const isPrime = (n: number) => { if (n < 2 || !Number.isInteger(n)) return false; for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-US") : (Math.round(n * 10000) / 10000).toLocaleString("en-US", { maximumFractionDigits: 4 }));
const nums = (s: string) => (s.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** Everyday money and measuring sums said in words: splitting a bill, saving every month, feet and inches. */
export function wordSums(t: string): string | null {
  // "split a $60 bill 4 ways", "divide $85 between 3 people", "split $120 4 ways with a 20% tip".
  let m = /\b(?:split|divide|share)\s+(?:a |the |our )?\$?(\d+(?:\.\d+)?)\s*(?:dollars?\s*)?(?:bill|check|tab|dinner|meal|cost)?\s*(?:(?:with|plus|and)\s+(?:a\s+)?(\d+(?:\.\d+)?)\s*%\s*tip\s*)?(?:\s*(?:between|among|by|for|into)\s+)?(\d+)\s*(?:ways|people|persons|friends|of us)?(?:\s*(?:with|plus|and)\s+(?:a\s+)?(\d+(?:\.\d+)?)\s*%\s*tip)?\b/.exec(t);
  if (m && Number(m[3]) >= 2) {
    const total = Number(m[1]), tip = Number(m[2] ?? m[4] ?? 0), n = Number(m[3]);
    const all = total * (1 + tip / 100), each = Math.round((all / n) * 100) / 100;
    return tip ? `With a ${tip}% tip the total is ${money(Math.round(all * 100) / 100)}, so each of ${n} people pays ${money(each)}.` : `${money(total)} split ${n} ways is ${money(each)} each.`;
  }
  // "if I save $100 a month, how much will I have in a year".
  m = /\bsave\s+\$?(\d+(?:\.\d+)?)\s*(?:dollars?\s*)?(?:a|per|each|every)\s+(day|week|month|year)\b.*?\b(?:in|after|for|by)\s+(a|an|one|two|three|four|five|six|ten|\d+)\s+(days?|weeks?|months?|years?)\b/.exec(t);
  if (m) {
    const words: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10 };
    const perYear: Record<string, number> = { day: 365, week: 52, month: 12, year: 1 };
    const n = words[m[3]] ?? Number(m[3]), unit = m[4].replace(/s$/, "");
    const periods = Math.round((n / perYear[unit]) * perYear[m[2]] * 100) / 100;
    const total = Math.round(Number(m[1]) * periods * 100) / 100;
    return `Saving ${money(Number(m[1]))} a ${m[2]} for ${n} ${unit}${n === 1 ? "" : "s"} adds up to ${money(total)}, before any interest.`;
  }
  // "5 feet 10 inches in cm", "5'10\" to meters".
  m = /\b(\d+)\s*(?:feet|foot|ft|')\s*(\d+(?:\.\d+)?)\s*(?:inches|inch|in|"|”)?\s*(?:to|in|into|=)\s*(cm|centimeters?|centimetres?|meters?|metres?|m)\b/.exec(t);
  if (m) {
    const cm = (Number(m[1]) * 12 + Number(m[2])) * 2.54;
    return /^c/.test(m[3]) ? `${m[1]} ft ${m[2]} in is about ${Math.round(cm * 10) / 10} cm.` : `${m[1]} ft ${m[2]} in is about ${Math.round(cm) / 100} m.`;
  }
  return null;
}
export function moreMath(q: string, now: Date): string | null {
  const t = q.toLowerCase().replace(/,(?=\d{3}\b)/g, "");
  const said = wordSums(t);
  if (said) return said;
  // Roman numerals both ways.
  const toR = /\b(\d{1,4})\s+(?:in|to|as|into)\s+roman(?: numerals?)?\b|\broman numerals? (?:for|of)\s+(\d{1,4})\b/.exec(t);
  if (toR) { const n = Number(toR[1] ?? toR[2]); if (n >= 1 && n <= 3999) return `${fmt(n)} in Roman numerals is ${toRoman(n)}.`; return "Roman numerals only go from 1 to 3,999."; }
  const fromR = /\b(?:what is|what's|convert)?\s*([mdclxvi]{2,15})\b(?:\s+in (?:numbers|arabic|regular numbers)|\s+roman numeral| in numbers)/i.exec(q) ?? /\broman numeral\s+([mdclxvi]{1,15})\b/i.exec(q);
  if (fromR) { const n = fromRoman(fromR[1]); if (n) return `${fromR[1].toUpperCase()} is ${fmt(n)}.`; }
  // Prime or not.
  const pr = /\bis\s+(\d{1,9})\s+(?:a\s+)?prime\b/.exec(t);
  if (pr) { const n = Number(pr[1]); if (isPrime(n)) return `Yes, ${fmt(n)} is a prime number.`; let f = 2; while (n % f) f++; return n < 2 ? `No, ${n} isn't prime: primes start at 2.` : `No, ${fmt(n)} isn't prime: it's divisible by ${f} (${fmt(n)} = ${f} × ${fmt(n / f)}).`; }
  if (/\b(prime numbers?|primes) (?:up to|under|below|less than|to)\s+(\d{1,4})\b/.test(t)) { const m = Number(/(\d{1,4})\b(?!.*\d)/.exec(t)![1]); const ps: number[] = []; for (let i = 2; i <= Math.min(m, 1000); i++) if (isPrime(i)) ps.push(i); return `Primes up to ${m}: ${ps.join(", ")} (${ps.length} in all).`; }
  if (/\b(even|odd)\b/.test(t)) { const m = /\bis\s+(-?\d+)\s+(?:an?\s+)?(even|odd)\b/.exec(t); if (m) { const n = Number(m[1]); const even = n % 2 === 0; return `${fmt(n)} is ${even ? "even" : "odd"}.`; } }
  // Factors.
  const fa = /\b(?:factors|divisors) of\s+(\d{1,7})\b/.exec(t);
  if (fa) { const n = Number(fa[1]); const out: number[] = []; for (let i = 1; i <= n; i++) if (n % i === 0) out.push(i); return `The factors of ${fmt(n)}: ${out.join(", ")}.`; }
  const pf = /\bprime factori[sz]ation of\s+(\d{1,12})\b/.exec(t);
  if (pf) { let n = Number(pf[1]); const out: number[] = []; for (let f = 2; f * f <= n; f++) while (n % f === 0) { out.push(f); n /= f; } if (n > 1) out.push(n); return `${fmt(Number(pf[1]))} = ${out.join(" × ")}.`; }
  // Factorial.
  const fc = /^\s*(?:what is |what's )?(\d{1,3})\s*!\s*\??\s*$/.exec(t) ?? /\bfactorial (?:of\s+)?(\d{1,3})\b|\b(\d{1,3}) factorial\b/.exec(t);
  if (fc) { const n = Number(fc[1] ?? fc[2] ?? fc[3]); if (n <= 170) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return `${n}! = ${n <= 20 ? r.toLocaleString("en-US") : r.toExponential(6)}.`; } }
  // GCD / LCM.
  const g = /\b(?:gcd|gcf|greatest common (?:factor|divisor)|highest common factor|hcf) of\s+(.+)$/.exec(t);
  if (g) { const ns = nums(g[1]).filter(Number.isInteger); if (ns.length >= 2) return `The greatest common factor of ${ns.join(", ")} is ${ns.reduce(gcd)}.`; }
  const l = /\b(?:lcm|least common multiple|lowest common multiple) of\s+(.+)$/.exec(t);
  if (l) { const ns = nums(l[1]).filter(Number.isInteger); if (ns.length >= 2) return `The least common multiple of ${ns.join(", ")} is ${fmt(ns.reduce((a, b) => (a * b) / gcd(a, b)))}.`; }
  // Average / median.
  const av = /\b(average|mean|median|sum|total) of\s+(.+)$/.exec(t);
  if (av) {
    const ns = nums(av[2]);
    if (ns.length >= 2) {
      const sum = ns.reduce((a, b) => a + b, 0);
      if (av[1] === "median") { const s = [...ns].sort((a, b) => a - b); const m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; return `The median of ${ns.join(", ")} is ${fmt(m)}.`; }
      if (av[1] === "sum" || av[1] === "total") return `${ns.join(" + ")} = ${fmt(sum)}.`;
      return `The average of ${ns.join(", ")} is ${fmt(sum / ns.length)}.`;
    }
  }
  // Fractions: "1/2 + 1/3", "3/4 as a decimal", "0.75 as a fraction".
  const fr = /^\s*(?:what is |what's )?(\d+)\/(\d+)\s*([+\-*x×])\s*(\d+)\/(\d+)\s*\??$/.exec(t);
  if (fr) {
    const [a, b, op, c, d] = [Number(fr[1]), Number(fr[2]), fr[3], Number(fr[4]), Number(fr[5])];
    if (b && d) { let n = 0, m = 1; if (op === "+") { n = a * d + c * b; m = b * d; } else if (op === "-") { n = a * d - c * b; m = b * d; } else { n = a * c; m = b * d; } const k = gcd(n, m) || 1; return `${a}/${b} ${op === "x" || op === "*" ? "×" : op} ${c}/${d} = ${n / k}/${m / k}${m / k !== 1 ? ` (${fmt(n / m)})` : ""}.`; }
  }
  const dec = /\b(\d+)\/(\d+)\s+(?:as a |in |to )?(?:decimal|percent|percentage)\b/.exec(t);
  if (dec && Number(dec[2])) { const v = Number(dec[1]) / Number(dec[2]); return /percent/.test(t) ? `${dec[1]}/${dec[2]} = ${fmt(v * 100)}%.` : `${dec[1]}/${dec[2]} = ${fmt(v)}.`; }
  const asFrac = /\b(0?\.\d{1,4})\s+(?:as a |to a |in )fraction\b/.exec(t);
  if (asFrac) { const s = asFrac[1].split(".")[1]; let n = Number(s), m = 10 ** s.length; const k = gcd(n, m); n /= k; m /= k; return `${asFrac[1]} = ${n}/${m}.`; }
  // Ages and birth years.
  const year = now.getFullYear();
  const born = /\b(?:born in|from|if (?:i was|i'm|you were|he was|she was) born in)\s+(\d{4})\b.*\b(?:how old|age)\b|\bhow old (?:is|am|are|would|will)\b.*\bborn in\s+(\d{4})\b|\bhow old (?:is|am|are|was) (?:someone|a person|i|you|he|she) (?:born )?in\s+(\d{4})\b/.exec(t);
  if (born) { const y = Number(born[1] ?? born[2] ?? born[3]); if (y > 1880 && y <= year) return `Someone born in ${y} turns ${year - y} in ${year} (so they're ${year - y - 1} or ${year - y} right now, depending on their birthday).`; }
  const yrs = /\bhow (?:many years|long) (?:ago )?(?:was|since|until|till|is it (?:until|till))\s+(\d{4})\b|\bhow many years ago was\s+(\d{4})\b/.exec(t);
  if (yrs) { const y = Number(yrs[1] ?? yrs[2]); return y <= year ? `${y} was ${year - y} year${year - y === 1 ? "" : "s"} ago.` : `${y} is ${y - year} year${y - year === 1 ? "" : "s"} from now.`; }
  const dec2 = /\bwhat (?:decade|century) (?:is|was)\s+(\d{3,4})\b/.exec(t);
  if (dec2) { const y = Number(dec2[1]); return /century/.test(t) ? `${y} is in the ${ordinal(Math.floor((y - 1) / 100) + 1)} century.` : `${y} is in the ${Math.floor(y / 10) * 10}s.`; }
  if (/\bwhat century (?:is it|are we in)\b/.test(t)) return `It's the ${ordinal(Math.floor((year - 1) / 100) + 1)} century (${year}).`;
  return null;
}
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** "how many calories in a banana", "calories in 2 eggs", "how much protein is in chicken breast". */
export function calorieAnswer(q: string): string | null {
  const m = /\b(?:how many )?(calories|cals|kcal|protein|carbs|carbohydrates|fat|nutrition|macros)\b.*?\b(?:in|of|does|do|for)\s+(?:an?\s+|one\s+|the\s+)?(\d+(?:\.\d+)?\s+)?(.+?)(?:\s+(?:have|has|contain|contains))?\??$/i.exec(q.trim());
  if (!m) return null;
  const count = m[2] ? Number(m[2]) : 1;
  const f = findFood(m[3]);
  if (!f) return null;
  const per = Number(/^(\d+)/.exec(f.serving)?.[1] ?? 1);
  const mult = m[2] && per > 1 && /^\d+\s+(eggs?|slices?|strips?|cookies?|crackers?|wings?|nuggets?)/i.test(f.serving) ? count / per : count;
  const r = (n: number) => Math.round(n * mult);
  const what = m[1].toLowerCase();
  const size = mult === 1 ? f.serving : `${count} × ${f.serving}`;
  if (/protein/.test(what)) return `${f.name} (${size}) has about ${r(f.p)} g of protein.`;
  if (/carb/.test(what)) return `${f.name} (${size}) has about ${r(f.c)} g of carbs.`;
  if (/^fat$/.test(what)) return `${f.name} (${size}) has about ${r(f.f)} g of fat.`;
  return `${f.name} (${size}): about ${r(f.kcal)} calories, ${r(f.p)} g protein, ${r(f.c)} g carbs, ${r(f.f)} g fat.`;
}
