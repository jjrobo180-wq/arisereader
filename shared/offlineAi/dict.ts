// Arise Offline AI: translate words between English and Spanish, French, German, Italian and Portuguese (Dec 24, 2026),
// and (dictw*.ts) Japanese, Chinese, Korean, Russian, Arabic and Hindi, in their own scripts with how to say them.
// "how do you say water in spanish", "what is cat in french", "translate thank you to german",
// "what does gato mean", "what is merci in english".
import { DICT1 } from "./dict1";
import { DICT2 } from "./dict2";
import { DICT3 } from "./dict3";
import { DICT4 } from "./dict4";
import { DICT5 } from "./dict5";
import { DICT6 } from "./dict6";
import { DICT7 } from "./dict7";
import { DICTW1 } from "./dictw1";
import { DICTW2 } from "./dictw2";
import { DICTW3 } from "./dictw3";
import { DICTW4 } from "./dictw4";
import { DICTW5 } from "./dictw5";
import { DICTW6 } from "./dictw6";
import { DICTW7 } from "./dictw7";
import { DICTE1 } from "./dicte1";
import { DICTE2 } from "./dicte2";
import { DICTE3 } from "./dicte3";
import { addVocab } from "./fuzzy";
addVocab(() => DICT1 + DICT2 + DICT3 + DICT4 + DICT5 + DICT6 + DICT7 + DICTW1 + DICTW2 + DICTW3 + DICTW4 + DICTW5 + DICTW6 + DICTW7 + DICTE1 + DICTE2 + DICTE3);

const LANGS = ["Spanish", "French", "German", "Italian", "Portuguese", "Japanese", "Chinese", "Korean", "Russian", "Arabic", "Hindi", "Dutch", "Swedish", "Polish", "Turkish", "Indonesian", "Vietnamese", "Greek", "Swahili"] as const;
const ALIAS: Record<string, number> = { spanish: 0, espanol: 0, español: 0, mexican: 0, french: 1, german: 2, italian: 3, portuguese: 4, brazilian: 4, japanese: 5, chinese: 6, mandarin: 6, korean: 7, russian: 8, arabic: 9, hindi: 10, dutch: 11, swedish: 12, polish: 13, turkish: 14, indonesian: 15, vietnamese: 16, greek: 17, swahili: 18 };
/** The language names questions can use, for the patterns below (and brain.ts). */
export const LANG_NAMES = "spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili";
const strip = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿¡!?.,"“”]/g, "").replace(/\s+/g, " ").trim();
const keyOf = (en: string) => strip(en.replace(/\s*\(.*?\)\s*/g, " ").replace(/^to /, ""));

type Row = { en: string; words: string[] };
let ROWS: Row[] | null = null;
let BY_EN: Map<string, Row[]> | null = null;
let BY_FOREIGN: Map<string, { lang: number; row: Row }[]> | null = null;
function load() {
  if (ROWS) return;
  const parse = (text: string, at: number) => text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => { const [en, ...w] = l.split("|"); const words = Array(LANGS.length).fill(""); w.forEach((x, i) => (words[at + i] = x)); return { en, words }; });
  // A word in both tables is one row with every language it has.
  const byKey = new Map<string, Row>();
  ROWS = [];
  for (const r of [...parse(DICT1 + "\n" + DICT2 + "\n" + DICT3 + "\n" + DICT4 + "\n" + DICT5 + "\n" + DICT6 + "\n" + DICT7, 0), ...parse(DICTW1 + "\n" + DICTW2 + "\n" + DICTW3 + "\n" + DICTW4 + "\n" + DICTW5 + "\n" + DICTW6 + "\n" + DICTW7, 5), ...parse(DICTE1 + "\n" + DICTE2 + "\n" + DICTE3, 11)]) {
    const had = byKey.get(r.en.toLowerCase());
    if (had && r.words.every((x, i) => !x || !had.words[i])) { r.words.forEach((x, i) => { if (x) had.words[i] = x; }); continue; }
    byKey.set(r.en.toLowerCase(), r); ROWS.push(r);
  }
  BY_EN = new Map(); BY_FOREIGN = new Map();
  for (const r of ROWS) {
    for (const k of new Set([keyOf(r.en), strip(r.en.replace(/\s*\(.*?\)\s*/g, " "))])) BY_EN.set(k, [...(BY_EN.get(k) ?? []), r]);
    r.words.forEach((w, lang) => {
      if (!w) return;
      // "水 (mizu)": the word in its own script, and how it's said.
      const alts = lang >= 5 && lang !== 15 ? [w.replace(/\s*\(.*\)\s*$/, ""), /\(([^)]*)\)\s*$/.exec(w)?.[1] ?? ""] : w.split("/");
      for (const alt of alts) {
        const k = strip(lang >= 5 ? alt : alt.replace(/\s*\(.*?\)\s*/g, " "));
        if (!k || k === keyOf(r.en)) continue;
        const list = BY_FOREIGN!.get(k) ?? [];
        if (!list.some((x) => x.lang === lang && x.row === r)) list.push({ lang, row: r });
        BY_FOREIGN!.set(k, list);
      }
    });
  }
}

const show = (w: string) => (/[^\x00-\u024f]/.test(w) ? w : w.split("/").join(" or "));
const enShow = (en: string) => en.replace(/^to /, "to ");

/** Distinct answers: each word in each language, and each foreign word back to English. */
export function dictCount(): number { load(); return ROWS!.reduce((n, r) => n + r.words.filter(Boolean).length, 0) + BY_FOREIGN!.size; }

function langIn(t: string): number | null {
  const m = new RegExp(`\\b(${LANG_NAMES})\\b`).exec(t);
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
  const back = /^(?:what(?:'s| is| does)|translate|how do you say)\s+["']?(.+?)["']?\s+(?:mean\s+)?(?:in|into|to)\s+english$/.exec(t) ?? /^what does\s+["']?(.+?)["']?\s+mean\s+in\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)$/.exec(t);
  if (back) return toEnglish(back[1], /in english$/.test(t) ? null : langIn(t));
  const lang = langIn(t);
  if (lang === null) return null;
  const m = /^(?:how (?:do|would|can|should) (?:you|i|we) (?:say|spell|write)|what(?:'s| is| are)(?: the word for| the)?|translate|say|tell me)\s+["']?(.+?)["']?\s+(?:in|into|to)\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)(?:\s+language)?$/.exec(t)
    ?? /^(?:what(?:'s| is) the\s+)?(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)\s+(?:word\s+)?for\s+["']?(.+?)["']?$/.exec(t)
    ?? /^["']?([a-z' -]{2,30}?)["']?\s+in\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)$/.exec(t);
  // The whole phrase too: "what's your name in French" asks for "what's your name".
  const whole = t.replace(/\s+(?:in|into|to)\s+(?:spanish|espanol|español|mexican|french|german|italian|portuguese|brazilian|japanese|chinese|mandarin|korean|russian|arabic|hindi|dutch|swedish|polish|turkish|indonesian|vietnamese|greek|swahili)(?:\s+language)?$/, "").replace(/^(?:how (?:do|would|can|should) (?:you|i|we) (?:say|spell|write)|translate|say)\s+/, "").replace(/^["']|["']$/g, "");
  if (!m && !BY_EN!.has(keyOf(whole))) return null;
  const pickWord = (w: string) => w.replace(/^(the|a|an)\s+/, "").replace(/^the word\s+/, "").trim();
  const word = m && (BY_EN!.has(keyOf(pickWord(m[1]))) || BY_EN!.has(keyOf(pickWord(m[1]).replace(/s$/, ""))) || !BY_EN!.has(keyOf(whole))) ? pickWord(m[1]) : whole;
  const found = BY_EN!.get(keyOf(word)) ?? BY_EN!.get(keyOf(word.replace(/s$/, "")));
  if (!found) return null;
  // "to dream" means the verb; "a dream" or "dream" the word as it is listed first.
  const verbs = found.filter((r) => r.en.startsWith("to "));
  const others = found.filter((r) => !r.en.startsWith("to "));
  const rows = /^to /.test(word) && verbs.length ? verbs : others.length ? others : found;
  if (!rows.some((r) => r.words[lang])) return `I don't have "${word}" in ${LANGS[lang]} offline yet. Switch to Online for that one.`;
  const said = rows.filter((r) => r.words[lang]).slice(0, 2).map((r) => `${show(r.words[lang])}${rows.length > 1 && /\(/.test(r.en) ? ` (${/\((.*?)\)/.exec(r.en)![1]})` : ""}`);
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
