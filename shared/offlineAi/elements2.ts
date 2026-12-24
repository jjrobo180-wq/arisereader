// Arise Offline AI: more about each element (Dec 23, 2026): atomic mass, group and period (worked out from the
// atomic number), block, kind (metal, noble gas …) and whether it's a solid, liquid or gas at room temperature.
import { ELEMENT_LIST } from "./places";
import { findEntity } from "./fuzzy";

// Standard atomic weights (IUPAC), rounded; in brackets, the mass number of the longest-lived isotope.
const MASS = `1.008 4.0026 6.94 9.0122 10.81 12.011 14.007 15.999 18.998 20.180 22.990 24.305 26.982 28.085 30.974 32.06 35.45 39.95 39.098 40.078
44.956 47.867 50.942 51.996 54.938 55.845 58.933 58.693 63.546 65.38 69.723 72.630 74.922 78.971 79.904 83.798 85.468 87.62 88.906 91.224
92.906 95.95 [98] 101.07 102.91 106.42 107.87 112.41 114.82 118.71 121.76 127.60 126.90 131.29 132.91 137.33 138.91 140.12 140.91 144.24
[145] 150.36 151.96 157.25 158.93 162.50 164.93 167.26 168.93 173.05 174.97 178.49 180.95 183.84 186.21 190.23 192.22 195.08 196.97 200.59
204.38 207.2 208.98 [209] [210] [222] [223] [226] [227] 232.04 231.04 238.03 [237] [244] [243] [247] [247] [251] [252] [257]
[258] [259] [266] [267] [268] [269] [270] [269] [278] [281] [282] [285] [286] [289] [290] [293] [294] [294]`.split(/\s+/);

const NOBLE = [2, 10, 18, 36, 54, 86, 118], HALOGEN = [9, 17, 35, 53, 85, 117], ALKALI = [3, 11, 19, 37, 55, 87], EARTH = [4, 12, 20, 38, 56, 88];
const NONMETAL = [1, 6, 7, 8, 15, 16, 34], METALLOID = [5, 14, 32, 33, 51, 52];
const POST = [13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116];
const LIQUID = [35, 80], GAS = [1, 2, 7, 8, 9, 10, 17, 18, 36, 54, 86];

/** Period, group (1–18, or none for the lanthanides and actinides) and block, from the atomic number. */
export function position(n: number): { period: number; group: number | null; block: string } {
  const starts = [1, 3, 11, 19, 37, 55, 87, 119];
  const period = starts.findIndex((s, i) => n >= s && n < starts[i + 1]) + 1;
  if (period === 1) return { period, group: n === 1 ? 1 : 18, block: "s" };
  const k = n - starts[period - 1]; // place in the period, from 0
  if (period <= 3) { const group = k < 2 ? k + 1 : k + 11; return { period, group, block: k < 2 ? "s" : "p" }; }
  if (period <= 5) { const group = k + 1; return { period, group, block: group <= 2 ? "s" : group <= 12 ? "d" : "p" }; }
  // Periods 6 and 7: two s, then 15 lanthanides/actinides (La–Lu, Ac–Lr), then d and p.
  if (k < 2) return { period, group: k + 1, block: "s" };
  if (k < 17) return { period, group: null, block: k === 2 ? "f (often shown in group 3)" : "f" };
  const group = k - 13; return { period, group, block: group <= 12 ? "d" : "p" };
}
export function kind(n: number): string {
  if (NOBLE.includes(n)) return "noble gas";
  if (HALOGEN.includes(n)) return "halogen";
  if (ALKALI.includes(n)) return "alkali metal";
  if (EARTH.includes(n)) return "alkaline earth metal";
  if (NONMETAL.includes(n)) return "nonmetal";
  if (METALLOID.includes(n)) return "metalloid";
  if (n >= 57 && n <= 71) return "lanthanide (rare earth metal)";
  if (n >= 89 && n <= 103) return "actinide";
  if (POST.includes(n)) return "post-transition metal";
  return "transition metal";
}
const state = (n: number) => (LIQUID.includes(n) ? "a liquid" : GAS.includes(n) ? "a gas" : n > 100 ? "unknown (only a few atoms have ever been made), probably a solid" : "a solid");
const radioactive = (n: number) => n === 43 || n === 61 || n >= 84;

export const elements2Count = () => ELEMENT_LIST.length * 6;

/** "atomic mass of gold", "is iron a metal", "what group is sodium in", "is mercury a liquid", "what period is carbon". */
export function elementMoreAnswer(q: string): string | null {
  const t = q.toLowerCase();
  if (!/\b(atomic (mass|weight)|mass|weigh|group|period|block|metal|metalloid|nonmetal|noble gas|halogen|liquid|gas|solid|state|radioactive|kind of element|type of element|category|family)\b/.test(t)) return null;
  const e = ELEMENT_LIST.find((x) => new RegExp(`\\b${x.name.toLowerCase()}\\b`).test(t)) ?? findEntity(q, ELEMENT_LIST.filter((x) => x.name.length >= 5), (x) => [x.name]);
  if (!e) return null;
  const n = e.n, m = MASS[n - 1], p = position(n), k = kind(n);
  if (/\batomic (mass|weight)|\bmass\b|\bweigh/.test(t)) return m.startsWith("[") ? `${e.name} (${e.symbol}) has no stable form; its longest-lived isotope has mass number ${m.slice(1, -1)}.` : `The atomic mass of ${e.name.toLowerCase()} (${e.symbol}) is about ${m} u.`;
  if (/\bgroup\b|\bfamily\b/.test(t)) return p.group ? `${e.name} is in group ${p.group}, period ${p.period} of the periodic table (${k}).` : `${e.name} is a ${k} in period ${p.period}; the ${n < 90 ? "lanthanides" : "actinides"} sit in the separate row below the main table.`;
  if (/\bperiod\b/.test(t)) return `${e.name} is in period ${p.period}${p.group ? `, group ${p.group}` : ""}.`;
  if (/\bblock\b/.test(t)) return `${e.name} is in the ${p.block}-block.`;
  if (/\bradioactive\b/.test(t) && n === 83) return "Technically yes, but bismuth decays so slowly (a half-life of about 20 billion billion years) that it's treated as stable.";
  if (/\bradioactive\b/.test(t)) return radioactive(n) ? `Yes, ${e.name.toLowerCase()} is radioactive: none of its isotopes is stable.` : `No, ${e.name.toLowerCase()} has stable isotopes${[19, 6].includes(n) ? " (though a small share of it is naturally radioactive, like carbon-14 or potassium-40)" : ""}.`;
  if (/\b(liquid|gas|solid|state)\b/.test(t)) return `At room temperature, ${e.name.toLowerCase()} is ${state(n)}.`;
  if (/\bis\b.*\b(a )?metal\b/.test(t) && !/\bmetalloid|nonmetal\b/.test(t)) { const metal = /metal/.test(k) && !/nonmetal/.test(k) || /lanthanide|actinide/.test(k); return `${metal ? "Yes" : "No"}, ${e.name.toLowerCase()} is ${/^[aeiou]/.test(k) ? "an" : "a"} ${k}.`; }
  return `${e.name} (${e.symbol}, atomic number ${n}) is ${/^[aeiou]/.test(k) ? "an" : "a"} ${k}.`;
}
