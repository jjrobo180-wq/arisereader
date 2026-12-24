// Arise Offline AI: translate words between English and Spanish, French, German, Italian and Portuguese (Dec 24, 2026).
// "how do you say water in spanish", "what is cat in french", "translate thank you to german",
// "what does gato mean", "what is merci in english".
import { DICT1 } from "./dict1";
import { DICT2 } from "./dict2";
import { DICT3 } from "./dict3";
import { DICT4 } from "./dict4";
import { DICT5 } from "./dict5";
import { DICT6 } from "./dict6";
import { DICT7 } from "./dict7";
import { addVocab } from "./fuzzy";
addVocab(() => DICT1 + DICT2 + DICT3 + DICT4 + DICT5 + DICT6 + DICT7);

const LANGS = ["Spanish", "French", "German", "Italian", "Portuguese"] as const;
const ALIAS: Record<string, number> = { spanish: 0, espanol: 0, español: 0, mexican: 0, french: 1, german: 2, italian: 3, portuguese: 4, brazilian: 4 };
const strip = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿¡!?.,"“”]/g, "").replace(/\s+/g, " ").trim();
const keyOf = (en: string) => strip(en.replace(/\s*\(.*?\)\s*/g, " ").replace(/^to /, ""));

type Row = { en: string; words: string[] };
let ROWS: Row[] | null = null;
let BY_EN: Map<string, Row[]> | null = null;
let BY_FOREIGN: Map<string, { lang: number; row: Row }[]> | null = null;
function load() {
  if (ROWS) return;
  ROWS = (DICT1 + "\n" + DICT2 + "\n" + DICT3 + "\n" + DICT4 + "\n" + DICT5 + "\n" + DICT6 + "\n" + DICT7).split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [en, ...w] = l.split("|"); return { en, words: w }; });
  BY_EN = new Map(); BY_FOREIGN = new Map();
  for (const r of ROWS) {
    for (const k of new Set([keyOf(r.en), strip(r.en.replace(/\s*\(.*?\)\s*/g, " "))])) BY_EN.set(k, [...(BY_EN.get(k) ?? []), r]);
    r.words.forEach((w, lang) => {
      for (const alt of w.split("/")) {
        const k = strip(alt.replace(/\s*\(.*?\)\s*/g, " "));
        if (!k || k === keyOf(r.en)) continue;
        const list = BY_FOREIGN!.get(k) ?? [];
        if (!list.some((x) => x.lang === lang && x.row === r)) list.push({ lang, row: r });
        BY_FOREIGN!.set(k, list);
      }
    });
  }
}

const show = (w: string) => w.split("/").join(" or ");
const enShow = (en: string) => en.replace(/^to /, "to ");

/** Distinct answers: each word in each language, and each foreign word back to English. */
export function dictCount(): number { load(); return new Set(ROWS!.map((r) => r.en)).size * LANGS.length + BY_FOREIGN!.size; }

function langIn(t: string): number | null {
  const m = /\b(spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian)\b/.exec(t);
  return m ? ALIAS[m[1]] : null;
}

function toEnglish(word: string, lang: number | null): string | null {
  const hits = BY_FOREIGN!.get(strip(word));
  if (!hits) return null;
  const use = lang === null ? hits : hits.filter((h) => h.lang === lang);
  if (!use.length) return null;
  const byMeaning = new Map<string, number[]>();
  for (const h of use) byMeaning.set(h.row.en, [...(byMeaning.get(h.row.en) ?? []).filter((x) => x !== h.lang), h.lang]);
  const parts = [...byMeaning].slice(0, 3).map(([en, langs]) => `${langs.map((l) => LANGS[l]).join(" and ")} for "${enShow(en)}"`);
  return `"${word.trim()}" is ${parts.join("; it's also ")}.`;
}

/** English to another language, or back to English when the question names English. */
export function translateAnswer(q: string): string | null {
  load();
  const t = q.toLowerCase().replace(/[?!.]+$/, "").trim();
  // Back to English: "what is merci in english", "translate gato to english", "what does danke mean in german".
  const back = /^(?:what(?:'s| is| does)|translate|how do you say)\s+["']?(.+?)["']?\s+(?:mean\s+)?(?:in|into|to)\s+english$/.exec(t) ?? /^what does\s+["']?(.+?)["']?\s+mean\s+in\s+(?:spanish|french|german|italian|portuguese)$/.exec(t);
  if (back) return toEnglish(back[1], /in english$/.test(t) ? null : langIn(t));
  const lang = langIn(t);
  if (lang === null) return null;
  const m = /^(?:how (?:do|would|can|should) (?:you|i|we) (?:say|spell|write)|what(?:'s| is| are)(?: the word for| the)?|translate|say|tell me)\s+["']?(.+?)["']?\s+(?:in|into|to)\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian)(?:\s+language)?$/.exec(t)
    ?? /^(?:what(?:'s| is) the\s+)?(?:spanish|french|german|italian|portuguese)\s+(?:word\s+)?for\s+["']?(.+?)["']?$/.exec(t)
    ?? /^["']?([a-z' -]{2,30}?)["']?\s+in\s+(?:spanish|french|german|italian|portuguese)$/.exec(t);
  // The whole phrase too: "what's your name in French" asks for "what's your name".
  const whole = t.replace(/\s+(?:in|into|to)\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian)(?:\s+language)?$/, "").replace(/^(?:how (?:do|would|can|should) (?:you|i|we) (?:say|spell|write)|translate|say)\s+/, "").replace(/^["']|["']$/g, "");
  if (!m && !BY_EN!.has(keyOf(whole))) return null;
  const pickWord = (w: string) => w.replace(/^(the|a|an)\s+/, "").replace(/^the word\s+/, "").trim();
  const word = m && (BY_EN!.has(keyOf(pickWord(m[1]))) || BY_EN!.has(keyOf(pickWord(m[1]).replace(/s$/, ""))) || !BY_EN!.has(keyOf(whole))) ? pickWord(m[1]) : whole;
  const found = BY_EN!.get(keyOf(word)) ?? BY_EN!.get(keyOf(word.replace(/s$/, "")));
  if (!found) return null;
  // "to dream" means the verb; "a dream" or "dream" the word as it is listed first.
  const verbs = found.filter((r) => r.en.startsWith("to "));
  const others = found.filter((r) => !r.en.startsWith("to "));
  const rows = /^to /.test(word) && verbs.length ? verbs : others.length ? others : found;
  const said = rows.slice(0, 2).map((r) => `${show(r.words[lang])}${rows.length > 1 && /\(/.test(r.en) ? ` (${/\((.*?)\)/.exec(r.en)![1]})` : ""}`);
  const shown = word.replace(/^i\b/, "I").replace(/\bi'm\b/, "I'm");
  return `"${shown}" in ${LANGS[lang]} is ${said.join(", or ")}${/[?!]$/.test(said[said.length - 1]) ? "" : "."}`;
}

/** "what does gato mean": only for words that aren't English, tried after the English dictionary. */
export function meaningAnswer(q: string): string | null {
  load();
  const t = q.toLowerCase().replace(/[?!.]+$/, "").trim();
  const m = /^(?:what does|what do)\s+["']?(.+?)["']?\s+mean$/.exec(t) ?? /^(?:what is|what's)\s+["']?(.+?)["']?\s+in english$/.exec(t) ?? /^translate\s+["']?(.+?)["']?$/.exec(t);
  if (!m || BY_EN!.has(keyOf(m[1]))) return null;
  return toEnglish(m[1], langIn(t));
}
