// Years said the way people say them (the owner, Dec 22, 2026: the AI voice said "one thousand nine hundred eighty
// three" for 1983). The AI voice reads digits as a number, so text that will be read aloud has its years and decades
// written out first: 1983 → "nineteen eighty-three", 1905 → "nineteen oh five", 1900 → "nineteen hundred",
// 2007 → "two thousand seven", 2024 → "twenty twenty-four", the 1960s → "the nineteen sixties", '80s → "eighties",
// 1969–1972 → "nineteen sixty-nine to nineteen seventy-two". Money, decimals, long numbers ("1,983", "$1983",
// "1983.5", "19830") and percentages are left alone.
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** 0 to 99 in words: "seven", "forty-two". */
export function twoDigitWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)], u = n % 10;
  return u ? `${t}-${ONES[u]}` : t;
}
/** A year as it's said: 1776 "seventeen seventy-six", 2000 "two thousand", 2010 "twenty ten". */
export function yearWords(y: number): string {
  if (y >= 2000 && y <= 2009) return y === 2000 ? "two thousand" : `two thousand ${ONES[y - 2000]}`;
  const hi = Math.floor(y / 100), lo = y % 100;
  if (lo === 0) return `${twoDigitWords(hi)} hundred`;
  if (lo < 10) return `${twoDigitWords(hi)} oh ${ONES[lo]}`;
  return `${twoDigitWords(hi)} ${twoDigitWords(lo)}`;
}
/** A decade as it's said: 1960 → "nineteen sixties", 1900 → "nineteen hundreds", 2000 → "two thousands". */
export function decadeWords(y: number): string {
  const w = yearWords(y);
  return w.endsWith("y") ? `${w.slice(0, -1)}ies` : `${w}s`;
}

const YEAR = "(1[1-9]\\d\\d|20\\d\\d)";
const NOT_BEFORE = "(?<![\\d,.$£€#\\w])";
const NOT_AFTER = "(?![\\d%]|[,.]\\d)";
/** Text to read aloud with its years and decades in words (see the top of this file). */
export function sayYears(text: string): string {
  return String(text ?? "")
    // A span of years: "1969–1972", "1969-72" stays a span ("to").
    .replace(new RegExp(`${NOT_BEFORE}${YEAR}\\s?[–—-]\\s?${YEAR}${NOT_AFTER}`, "g"), (_m, a: string, b: string) => `${yearWords(+a)} to ${yearWords(+b)}`)
    // Decades: "1960s", "1960's".
    .replace(new RegExp(`${NOT_BEFORE}${YEAR}['’]?s\\b`, "g"), (_m, y: string) => (+y % 10 === 0 ? decadeWords(+y) : `${yearWords(+y)}s`))
    // Short decades: "'80s", "’90s", "the 80s".
    .replace(/(^|[\s(“"])['’]?([2-9]0)['’]?s\b/g, (_m, pre: string, d: string) => `${pre}${decadeWords(1900 + +d).replace(/^nineteen /, "")}`)
    // Years on their own.
    .replace(new RegExp(`${NOT_BEFORE}${YEAR}${NOT_AFTER}`, "g"), (_m, y: string) => yearWords(+y));
}
