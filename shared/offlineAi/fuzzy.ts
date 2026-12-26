// Arise Offline AI: misspellings and other ways to say things (the owner, Dec 23, 2026: "able to recognize misspelling
// and different ways to say things"). Command words are fixed before the command is read ("remidn me tomorow" →
// "remind me tomorrow"); names (countries, people, foods, facts) are matched loosely, a letter or two off.

/** How many letters apart two words are (insert, delete, change, or swap two neighbours), stopping past `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array(b.length + 1).fill(0), prev = Array.from({ length: b.length + 1 }, (_, j) => j), cur = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v; if (v < low) low = v;
    }
    if (low > max) return max + 1;
    for (let j = 0; j <= b.length; j++) { prev2[j] = prev[j]; prev[j] = cur[j]; }
  }
  return prev[b.length];
}
/** How far off a word may be and still count: none for short words, one letter from 4 letters, two from 8. */
export const allowed = (w: string) => (w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0);

// Shortcuts and everyday misspellings, said as people type them.
const SHORT: Record<string, string> = {
  tmrw: "tomorrow", tmr: "tomorrow", tmrrw: "tomorrow", "2morrow": "tomorrow", "2moro": "tomorrow", tomoro: "tomorrow", tommorow: "tomorrow", tommorrow: "tomorrow", tomorow: "tomorrow", tomrrow: "tomorrow", tonite: "tonight", "2nite": "tonight", tday: "today", tdy: "today", yday: "yesterday", yest: "yesterday",
  pls: "please", plz: "please", u: "you", ur: "your", r: "are", ya: "you", "w/": "with", "w/o": "without", b4: "before", bc: "because", cuz: "because", thx: "thanks", ty: "thank you", rn: "right now", 
  appt: "appointment", appts: "appointments", mtg: "meeting", dr: "doctor", doc: "doctor", bday: "birthday", "b-day": "birthday", xmas: "christmas", info: "information", min: "minutes", mins: "minutes", hr: "hour", hrs: "hours", sec: "seconds", secs: "seconds", wk: "week", wks: "weeks", mos: "months", yr: "year", yrs: "years",
  mon: "monday", tue: "tuesday", tues: "tuesday", wed: "wednesday", weds: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday", sat: "saturday", sun: "sunday",
  wensday: "wednesday", wendsday: "wednesday", wednsday: "wednesday", thrusday: "thursday", thursay: "thursday", firday: "friday", saterday: "saturday", satarday: "saturday", sundy: "sunday", munday: "monday", teusday: "tuesday", tuseday: "tuesday", febuary: "february", feburary: "february", januray: "january",
  calender: "calendar", calandar: "calendar", calander: "calendar", grocerys: "groceries", grocceries: "groceries", groccery: "grocery", grocey: "grocery", grocries: "groceries", shoping: "shopping", reminde: "remind", remmind: "remind", remid: "remind", remin: "remind", rember: "remember", remeber: "remember", rememebr: "remember",
  apointment: "appointment", appoinment: "appointment", appointmant: "appointment", schedual: "schedule", shedule: "schedule", scedule: "schedule", meating: "meeting", excercise: "exercise", exersize: "exercise", excersise: "exercise", workedout: "worked out", brekfast: "breakfast", breakfest: "breakfast", diner: "dinner", luch: "lunch",
  todo: "to-do", todos: "to-dos", whats: "what's", wats: "what's", wat: "what", whta: "what", hwo: "how", teh: "the", adn: "and", becuase: "because", wierd: "weird", recieve: "receive",
};
// The words commands are made of: a misspelling of one of these is fixed ("remidn" → "remind").
const COMMAND_WORDS = `remind reminder reminders schedule appointment meeting calendar tomorrow tonight today yesterday morning afternoon evening weekend
monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december
grocery groceries shopping list delete remove cancel reschedule move change rename finish finished complete completed check mark done
breakfast lunch dinner snack water drank drink glass bottle ounces cups liters workout worked exercise minutes hours miles walked running jogged
weight weigh pounds kilograms slept sleep bedtime woke note notes goal goals habit habits remember forget open plugin theme night mode
add task tasks priority important urgent every daily weekly monthly spent paid expense dollars budget calories protein what when where
how many much tell show convert calculate capital currency population president temperature degrees fahrenheit celsius distance
spell spelling meaning define definition invented wrote author painted discovered happened born died`.split(/\s+/);
const VOCAB = new Set(COMMAND_WORDS);

/** Fixes shortcuts and misspelled command words; leaves names and everything else as written. */
const DAY_SHORT = new Set(["mon", "tue", "tues", "wed", "weds", "thu", "thur", "thurs", "fri", "sat", "sun"]);
/** Fixes shortcuts and misspelled command words; leaves names and everything else as written. */
export function fixTyping(text: string, known: (w: string) => boolean = () => false): string {
  return text.replace(/[A-Za-z0-9][A-Za-z0-9'/-]*/g, (word, at: number) => {
    const lw = word.toLowerCase();
    const before = text.slice(0, at);
    const fix = SHORT[lw];
    if (fix !== undefined) {
      // "sun", "sat", "wed" are days only after a day word ("on sat", "next wed"); "U" and "R" in capitals are names.
      if (DAY_SHORT.has(lw) && !/\b(on|this|next|every|by|till|until|last|before|after)\s*$/i.test(before)) return word;
      if ((lw === "u" || lw === "r") && word !== lw) return word;
      return /^[A-Z]/.test(word) ? fix[0].toUpperCase() + fix.slice(1) : fix;
    }
    if (lw.length < 5 || VOCAB.has(lw) || /\d/.test(lw) || known(lw)) return word;
    // A capitalized word mid-sentence is a name: leave it.
    if (at > 0 && /^[A-Z]/.test(word) && !/[.!?:]\s*$/.test(before)) return word;
    let best = "", bestD = 9;
    for (const v of COMMAND_WORDS) {
      if (Math.abs(v.length - lw.length) > 2 || v[0] !== lw[0]) continue;
      const d = editDistance(lw, v, allowed(v));
      if (d <= allowed(v) && d < bestD) { best = v; bestD = d; }
    }
    if (!best || bestD === 0) return word;
    return /^[A-Z]/.test(word) ? best[0].toUpperCase() + best.slice(1) : best;
  });
}

/** Words without filler, for comparing. */
export const plainWords = (s: string) => s.toLowerCase().replace(/[’']s\b/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);

/** The entry whose name (any of `names`) is in the question, allowing a letter or two off; an exact name beats a near one, then longest wins.
 *  Names shorter than `exactBelow` letters must be spelled right (so "spain" isn't "sprain"). */
export function findEntity<T>(q: string, list: T[], names: (x: T) => string[], exactBelow = 0): T | null {
  const qw = plainWords(q);
  let best: T | null = null, bestLen = 0, bestD = 9;
  for (const x of list) {
    for (const name of names(x)) {
      const nw = plainWords(name);
      if (!nw.length) continue;
      const joined = nw.join(" ");
      for (let i = 0; i + nw.length <= qw.length; i++) {
        const cand = qw.slice(i, i + nw.length).join(" ");
        // A letter or two off counts ("voltage" isn't "voltaren", "moraine" isn't "migraine"),
        // and never when what they typed is itself a word Ari knows ("ireland" isn't a typo for "iceland").
        // (Two letters off only when what they typed is long too; one letter off by the name's length: "japn" is Japan.)
        const room = allowed(joined);
        let d = cand === joined ? 0 : joined.length < exactBelow || (nw.length === 1 && extraKnown(cand)) ? 9 : editDistance(cand, joined, room);
        // (Two letters off only when the word starts the same: "scratching" isn't "stretching".)
        if (d === 2 && (allowed(cand) < 2 || cand.slice(0, 3) !== joined.slice(0, 3))) d = 9;
        const exact = d === 0, bestExact = bestD === 0;
        if (d <= room && ((exact && !bestExact) || (exact === bestExact && (joined.length > bestLen || (joined.length === bestLen && d < bestD))))) { best = x; bestLen = joined.length; bestD = d; }
      }
    }
  }
  return best;
}

/** Same word, give or take a typo or an ending ("capitol" ≈ "capital", "planets" ≈ "planet"). */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const s = (w: string) => w.replace(/(ies|es|s|ed|ing)$/, "");
  if (s(a) === s(b) && s(a).length >= 3) return true;
  return b.length >= 5 && editDistance(a, b, allowed(b)) <= allowed(b);
}

// Words the newer tables use (names of diseases, medicines, songs, stars...), so the typo fixer leaves them alone
// ("cancer" isn't "cancel"). Each table adds its text when it loads; the words are split out on first use.
const extraText: (() => unknown)[] = [];
let extraWords: Set<string> | null = null;
export function addVocab(data: () => unknown) { extraText.push(data); extraWords = null; }
export function extraKnown(w: string): boolean {
  extraWords ??= new Set(extraText.map((f) => JSON.stringify(f())).join(" ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9']+/).filter((x) => x.length >= 4));
  if (extraWords.has(w) || extraWords.has(w.replace(/s$/, ""))) return true;
  // The same word with an ending ("scratching" is "scratch", "baking" is "bake"), so it isn't "fixed" into another.
  const base = w.replace(/(ing|ed|es|er|ly)$/, "");
  return base.length >= 4 && base !== w && (extraWords.has(base) || extraWords.has(`${base}e`) || (/(.)\1$/.test(base) && extraWords.has(base.slice(0, -1))));
}
