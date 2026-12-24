// Arise Offline AI, round 3 logic (Dec 24, 2026): understands more ways of saying things, and thinks questions
// through by putting facts it knows together: "which is bigger, France or Spain", "is Everest taller than K2",
// "which came first, the telephone or the light bulb", "how long ago did the Titanic sink", "how old is Taylor Swift".
// Everything here asks the same knowledge as a plain question would (the `know` it's given), then compares or counts.

type Know = (q: string) => string | null;

// ── Wording ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Texting shorthand and slang, said the long way, so every part of Ari understands it ("wut is the capitol of france").
const SHORT: [RegExp, string][] = [
  [/\b(remind me|need|want|have|got|going|time|like|forgot|remember|try|wanted|has) 2 (?=[a-z]{2,})/g, "$1 to "], [/(?<![\d/.,:-])\b4 (?=(?:you|u|me|us|him|her|them|the|my)\b)/g, "for "],
  [/\bwut\b|\bwat\b|\bwht\b|\bwhut\b/g, "what"], [/\bwhats\b/g, "what's"], [/\bwhos\b/g, "who's"], [/\bwheres\b/g, "where's"],
  [/\bhows\b/g, "how's"], [/\bwhens\b/g, "when's"], [/\bu\b/g, "you"], [/\bur\b/g, "your"], [/\br\b(?= (?:you|u|they|we)\b)/g, "are"],
  [/\bpls\b|\bplz\b|\bpleez\b/g, "please"], [/\bthx\b|\bthnx\b|\bthanx\b/g, "thanks"], [/\bty\b/g, "thank you"],
  [/\bidk\b/g, "i don't know"], [/\bidc\b/g, "i don't care"], [/\bimo\b/g, "in my opinion"], [/\brn\b/g, "right now"],
  [/\bwanna\b/g, "want to"], [/\bgonna\b/g, "going to"], [/\bgotta\b/g, "got to"], [/\bgimme\b/g, "give me"], [/\blemme\b/g, "let me"],
  [/\bkinda\b/g, "kind of"], [/\bsorta\b/g, "sort of"], [/\bdunno\b/g, "don't know"], [/\bya\b(?= know)/g, "you"],
  [/\btmrw\b|\btmr\b|\btmrow\b|\b2morrow\b|\btomoz\b/g, "tomorrow"], [/\b2day\b|\btdy\b/g, "today"], [/\b2nite\b|\btonite\b/g, "tonight"],
  [/\bb4\b/g, "before"], [/\bbday\b|\bb-day\b/g, "birthday"], [/\bxmas\b|\bx-mas\b/g, "christmas"], [/\babt\b/g, "about"],
  [/\bcuz\b|\bcos\b|\bbc\b/g, "because"], [/\bppl\b/g, "people"], [/\bmsg\b/g, "message"], [/\bappt\b/g, "appointment"],
  [/\bmins\b/g, "minutes"], [/\bhrs\b/g, "hours"], [/\bsec\b(?=s?\b)/g, "second"], [/\bdr\b(?= appointment| appt)/g, "doctor"],
  [/\bw\/o\b/g, "without"], [/\bw\/(?=\s)/g, "with"], [/\bnvm\b/g, "never mind"], [/\bbrb\b/g, "be right back"], [/\bomw\b/g, "on my way"],
  [/\btbh\b/g, "to be honest"], [/\bfr\b(?=\s*$)/g, "for real"], [/\bngl\b/g, "not gonna lie"], [/\bsmh\b/g, ""],
  [/\bgud\b/g, "good"], [/\bgr8\b/g, "great"], [/\bl8r\b/g, "later"], [/\bsum1\b/g, "someone"], [/\bno1\b/g, "no one"],
  [/\bwud\b/g, "would"], [/\bcud\b/g, "could"], [/\bshud\b/g, "should"], [/\bwen\b/g, "when"], [/\bwer\b(?= is| are)/g, "where"],
  [/\bhw\b(?= (?:do|does|did|is|are|much|many|long|old|far|big|tall))/g, "how"], [/\bdoin\b/g, "doing"], [/\bnothin\b/g, "nothing"],
  [/\bsomethin\b/g, "something"], [/\bgoin\b/g, "going"], [/\bcomin\b/g, "coming"], [/\bya'll\b|\by'all\b/g, "you all"],
];
// Ways of asking that add nothing: "can you tell me", "any idea", "real quick", "for me".
const ASK_PREFIX = /^(?:yo|hey|hi|ok|okay|so|um+|uh+|hmm+|well|quick q|quick question|question|random question|serious question)[,:!.]?\s+|^(?:can|could|would|will) (?:you|u) (?:please )?(?:tell me(?! (?:about|something|a |an |more|another))|let me know|look up|find out)\s+|^(?:do you|d'you|you) (?:happen to )?know\s+(?:if |whether )?|^(?:any idea|got any idea|have any idea|i'm curious|im curious|i'm wondering|im wondering|i wonder|i was wondering|i've been wondering|tell me(?! (?:about|something|some|a |an |more|another|anything|everything|what you know|facts))|let me know|i need to know|i'd like to know|id like to know)\s+(?:if |whether )?/i;
const ASK_SUFFIX = /(?:(?:\s*,\s*|\s+)(?:please|pls|thanks|thank you|real quick|for me|by any chance|if you know|if you can|right|ok|okay|lol|haha|bro|dude|man)\b)+[?!.]*$/i;

export function normalize(text: string): string {
  let t = text.trim();
  const lowered = t.toLowerCase();
  let changed = lowered;
  for (const [re, to] of SHORT) changed = changed.replace(re, to);
  if (changed !== lowered) t = changed.replace(/\s{2,}/g, " ").trim();
  for (let i = 0; i < 2; i++) t = t.replace(ASK_PREFIX, "");
  const end = /\?\s*$/.test(t) ? "?" : "";
  t = t.replace(ASK_SUFFIX, "").trim();
  return t ? t + (end && !/\?$/.test(t) ? end : "") : text.trim();
}

// ── Numbers inside answers ──────────────────────────────────────────────────────────────────────────────────────
const UNIT: [RegExp, string, number][] = [
  [/^(?:km²|square kilometers?|sq km)/, "km2", 1], [/^(?:square miles?|sq mi|mi²)/, "km2", 2.58999],
  [/^(?:million km|million kilometers)/, "km", 1e6], [/^(?:billion km)/, "km", 1e9], [/^(?:million miles)/, "km", 1.609344e6],
  [/^(?:km|kilometers?)/, "km", 1], [/^(?:miles?|mi)\b/, "km", 1.609344], [/^(?:feet|foot|ft)\b/, "m", 0.3048], [/^(?:m|meters?|metres?)\b/, "m", 1],
  [/^(?:million people|million)/, "n", 1e6], [/^(?:billion people|billion)/, "n", 1e9], [/^(?:thousand)/, "n", 1e3], [/^people/, "n", 1],
  [/^(?:u|amu)\b/, "u", 1], [/^(?:lb|pounds?)\b/, "kg", 0.453592], [/^(?:kg|kilograms?)\b/, "kg", 1], [/^(?:tons?)\b/, "kg", 907.185],
  [/^(?:light-years?|light years?)/, "ly", 1], [/^(?:°f)/, "f", 1], [/^(?:years?)/, "y", 1],
];
/** The first measured amount in an answer, in a common unit: "about 643,801 km²" → { v: 643801, u: "km2" }. */
export function amountIn(answer: string, want?: string): { v: number; u: string } | null {
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(?:–\d[\d,.]*)?\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(answer))) {
    const rest = answer.slice(m.index + m[0].length).toLowerCase();
    for (const [u, name, f] of UNIT) {
      if (u.test(rest) && (!want || want === name)) return { v: Number(m[1].replace(/,/g, "")) * f, u: name };
    }
  }
  return null;
}
const yearIn = (a: string) => { const m = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(a.replace(/\b\d[\d,]*(?:\.\d+)? (?:km|miles|feet|people|m)\b/g, "")); return m ? Number(m[1]) : null; };

// ── People's years ──────────────────────────────────────────────────────────────────────────────────────────────
/** Born and died years from someone's short bios, when they're about the person named. `alive` is only set when a
 *  bio of a living person says so ("(born 1942)" and no death); otherwise an unknown death year stays unknown. */
export function lifeYears(name: string, know: Know): { who: string; born?: number; died?: number; alive?: boolean } | null {
  const words = name.toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !/^(the|a|an|mr|mrs|ms|dr)$/.test(w));
  if (!words.length) return null;
  let found: { who: string; born?: number; died?: number; alive?: boolean } | null = null;
  for (const ask of [`who is ${name}`, `who was ${name}`, `how old was ${name}`, `when was ${name} born`]) {
    const a = know(ask);
    if (!a) continue;
    const who = /^(.+?) (?:is|was|were|lived|died|was born)\b/.exec(a)?.[1] ?? "";
    if (!words.every((w) => who.toLowerCase().includes(w))) continue;
    const lived = /\blived (?:about )?(\d{3,4})[–-](\d{3,4})\b/.exec(a);
    if (lived) return { who, born: Number(lived[1]), died: Number(lived[2]) };
    // The first brackets of the bio, like "a German-born physicist (1879–1955)", but not a president's term.
    const first = /^[^.(]*?\((?:about )?(\d{3,4})[–-](\d{3,4})\)/.exec(a);
    if (first && !/president|term|tour|reign|ruled/i.test(first[0])) return { who, born: Number(first[1]), died: Number(first[2]) };
    const bornBio = /\(born (\d{4})\)/.exec(a);
    if (bornBio && !/\b(died|death)\b/.test(a)) found ??= { who, born: Number(bornBio[1]), alive: true };
    const bornIn = /\bborn(?: in [A-Z][\w .,'-]+?)? \(?(\d{4})\)?/.exec(a);
    if (bornIn) found ??= { who, born: Number(bornIn[1]) };
  }
  return found;
}

// ── Putting facts together ──────────────────────────────────────────────────────────────────────────────────────
const SIDE = (s: string) => s.replace(/^(?:the|a|an)\s+/i, "").replace(/[?.!]+$/, "").trim();
const QUALITY: { re: RegExp; asks: string[]; want: string; more: string; less: string }[] = [
  { re: /\b(bigger|larger|smaller|biggest|largest|smallest)\b/, asks: ["how big is {x}", "area of {x}", "how big is the {x}"], want: "", more: "bigger", less: "smaller" },
  { re: /\b(more people|more populous|less populous|fewer people|most people|populous)\b/, asks: ["population of {x}"], want: "n", more: "has more people", less: "has fewer people" },
  { re: /\b(taller|higher|shorter)\b/, asks: ["how tall is {x}", "how tall is mount {x}", "how high is {x}"], want: "m", more: "taller", less: "shorter" },
  { re: /\b(longer)\b/, asks: ["how long is the {x}", "how long is {x}", "how long is the {x} river"], want: "km", more: "longer", less: "shorter" },
  { re: /\b(heavier|lighter)\b/, asks: ["atomic mass of {x}", "how heavy is {x}", "how big is a {x}"], want: "", more: "heavier", less: "lighter" },
  { re: /\b(farther|further|closer|nearer)\b/, asks: ["how far is {x} from the sun", "how far is {x}", "how far away is {x}"], want: "", more: "farther", less: "closer" },
];

/** Comparisons: "which is bigger, France or Spain?", "is Everest taller than K2?", "Texas or California, which has more people?" */
export function compare(q: string, know: Know): string | null {
  const t = q.toLowerCase().replace(/[?!.]+$/, "");
  const quality = QUALITY.find((x) => x.re.test(t));
  let a: string | undefined, b: string | undefined;
  const which = /\b(?:which|what|who)(?: one)? (?:is|was|has|are|'s)? ?(?:\w+ ){0,2}?(?:bigger|larger|smaller|more people|more populous|less populous|fewer people|taller|higher|shorter|longer|heavier|lighter|farther|further|closer|nearer)(?: \w+)?[,:]? (.+?) or (.+)$/.exec(t)
    ?? /^(.+?) or (.+?)[,:]? (?:which|what|who)(?: one)? (?:is|was|has|'s)/.exec(t);
  const than = /^(?:is|are|was|does|do)\s+(.+?)\s+(?:bigger|larger|smaller|taller|higher|shorter|longer|heavier|lighter|farther|further|closer|nearer|more populous|less populous|have more people|have fewer people)\s+than\s+(.+)$/.exec(t);
  if (which) { a = which[1]; b = which[2]; } else if (than) { a = than[1]; b = than[2]; }
  if (!quality || !a || !b) return null;
  a = SIDE(a.replace(/^(?:which|what) (?:is|was) (?:\w+ )?/, "")); b = SIDE(b);
  const get = (x: string) => {
    for (const ask of quality.asks) {
      const ans = know(ask.replace("{x}", x));
      if (!ans) continue;
      const amt = amountIn(ans, quality.want || undefined);
      if (amt) return { amt, ans };
    }
    return null;
  };
  const A = get(a), B = get(b);
  if (!A || !B || A.amt.u !== B.amt.u || A.amt.v === B.amt.v) return null;
  const [big, small] = A.amt.v > B.amt.v ? [a, b] : [b, a];
  const wantsLess = /\b(smaller|fewer|less populous|shorter|lighter|closer|nearer)\b/.test(t);
  const winner = wantsLess ? small : big;
  const ratio = Math.max(A.amt.v, B.amt.v) / Math.min(A.amt.v, B.amt.v);
  const times = ratio >= 1.95 ? ` (about ${ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10} times as much)` : "";
  const name = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
  const verb = wantsLess ? quality.less : quality.more;
  const lead = than ? `${/^(?:is|are|was)$/.test(/^(\w+)/.exec(t)![1]) ? (winner === a ? "Yes" : "No") : (winner === a ? "Yes" : "No")}: ` : "";
  const isVerb = /^has /.test(verb) ? verb : `is ${verb}`;
  return `${lead}${name(winner)} ${isVerb}${times}. ${A.ans} ${B.ans}`;
}

/** "Which came first, the telephone or the light bulb?", "who was born first, Lincoln or Darwin?" */
export function cameFirst(q: string, know: Know): string | null {
  const t = q.toLowerCase().replace(/[?!.]+$/, "");
  const m = /\b(?:which|what|who)(?: one)? (?:was born|was invented|got invented|was built|is older|was older|came|happened|existed|was)(?: first| earlier| older)?[,:]? (?:the )?(.+?) or (?:the )?(.+)$/.exec(t) ?? /^(?:the )?(.+?) or (?:the )?(.+?)[,:]? which (?:came|was|happened) first$/.exec(t);
  if (!m || !/\b(first|earlier|older|born first)\b/.test(t)) return null;
  const when = (x: string) => {
    const life = lifeYears(x, know);
    if (life?.born) return { y: life.born, say: `${life.who} was born in ${life.born}`, who: life.who };
    for (const ask of [`when was the ${x} invented`, `when was ${x} invented`, `when did the ${x} happen`, `when was ${x}`, `what year was ${x}`, `when was ${x} built`, `when did ${x}`]) {
      const a = know(ask);
      const y = a ? yearIn(a) : null;
      if (a && y) return { y, say: a.replace(/\.$/, ""), who: "" };
    }
    return null;
  };
  const A = when(SIDE(m[1])), B = when(SIDE(m[2]));
  if (!A || !B || A.y === B.y) return null;
  const [first, second] = A.y < B.y ? [A, B] : [B, A];
  const firstName = A.y < B.y ? SIDE(m[1]) : SIDE(m[2]);
  if (first.who && second.who) return `${first.who} was born first, ${second.y - first.y} years before ${second.who}. ${first.say}. ${second.say}.`;
  const said = /^the /.test(m[A.y < B.y ? 1 : 2]) || !lifeYears(firstName, know) ? `The ${firstName}` : firstName;
  return `${said[0].toUpperCase() + said.slice(1)} came first, by ${second.y - first.y} years. ${first.say}. ${second.say}.`;
}

/** "How long ago did the Titanic sink?", "how many years ago was the moon landing?", "how long has it been since 9/11?" */
export function howLongAgo(q: string, now: Date, know: Know): string | null {
  const t = q.toLowerCase().replace(/[?!.]+$/, "");
  const m = /^how (?:long|many years) ago (?:did|was|were|is) (.+)$/.exec(t) ?? /^how long (?:has it been|is it) since (.+)$/.exec(t) ?? /^how many years (?:has it been )?since (.+)$/.exec(t);
  if (!m) return null;
  const what = m[1].trim();
  const verbs = /^(?:the )?(.+?) (sink|sank|happen|end|start|begin|fall|die|land|open|crash)$/.exec(what);
  const asks = [`when did ${what}`, `when was ${what}`, `when was the ${what}`, `what year was ${what}`, verbs ? `when did the ${verbs[1]} ${verbs[2]}` : ""].filter(Boolean);
  for (const ask of asks) {
    const a = know(ask);
    const y = a ? yearIn(a) : null;
    if (a && y && y <= now.getFullYear()) {
      const ago = now.getFullYear() - y;
      return ago === 0 ? `That was this year. ${a}` : `About ${ago} year${ago === 1 ? "" : "s"} ago (${y}). ${a}`;
    }
  }
  return null;
}

/** "How old is Taylor Swift?", "when was Einstein born?", "is Paul McCartney still alive?", "when did Lincoln die?" */
export function ageAnswer(q: string, now: Date, know: Know): string | null {
  const t = q.toLowerCase().replace(/[?!.]+$/, "").trim();
  const m = /^how old was (.+?) when (?:he|she|they) died$/.exec(t) ?? /^how old (?:is|was|would) (.+?)(?: be(?: today| now)?| now| today)?$/.exec(t) ?? /^when (?:was|is) (.+?) born$/.exec(t) ?? /^(?:is|was) (.+?) (?:still )?(?:alive|dead|living)$/.exec(t)
    ?? /^when did (.+?) die$/.exec(t) ?? /^what year was (.+?) born$/.exec(t) ?? /^how old was (.+?) when (?:he|she|they) died$/.exec(t);
  if (!m) return null;
  const life = lifeYears(m[1].trim(), know);
  if (!life?.born) return null;
  const y = now.getFullYear();
  const who = life.who;
  if (/\b(die|died|dead|alive|living)\b/.test(t) || /would/.test(t) || /when (?:he|she|they) died/.test(t)) {
    if (life.died) return /how old/.test(t) && !/would/.test(t) ? `${who} died in ${life.died} at about ${life.died - life.born} (born ${life.born}).` : `${who} died in ${life.died} (born ${life.born}).${/would/.test(t) ? ` Had they lived, they'd be about ${y - life.born} today.` : ""}`;
    if (life.alive) return `As far as my offline notes go (December 2026), ${who} is alive, born in ${life.born}.`;
    return `${who} was born in ${life.born}. I don't have when they died in my offline notes; switch to Online for that.`;
  }
  if (/born/.test(t)) return `${who} was born in ${life.born}${life.died ? ` and died in ${life.died}` : ""}.`;
  if (life.died) return `${who} died in ${life.died} at about ${life.died - life.born} (born ${life.born}).`;
  if (!life.alive) return `${who} was born in ${life.born}.`;
  const age = y - life.born;
  return `${who} was born in ${life.born}, so ${age - 1} or ${age} (it depends on whether their birthday has come yet this year).`;
}

/** "Tell me about Japan", "what do you know about Saturn", "facts about bees": a short overview from what it knows. */
export function overview(q: string, know: Know, isPlace: (x: string) => boolean): string | null {
  const t = q.toLowerCase().replace(/[?!.]+$/, "").trim();
  const m = /^(?:tell me (?:something |some facts |a little |a bit )?about|what do you know about|what can you tell me about|give me (?:some )?facts about|facts? about|info(?:rmation)? (?:on|about)|describe|teach me about|explain)\s+(?:the\s+)?(.+)$/.exec(t);
  if (!m) return null;
  const x = m[1].trim();
  if (isPlace(x)) {
    const parts = [know(`capital of ${x}`), know(`population of ${x}`), know(`how big is ${x}`), know(`what currency does ${x} use`), know(`what language do they speak in ${x}`), know(`what continent is ${x} in`)]
      .filter((a): a is string => !!a && !/don't know|not sure/i.test(a));
    const seen = new Set<string>();
    const uniq = parts.filter((a) => (seen.has(a) ? false : (seen.add(a), true)));
    if (uniq.length >= 2) return uniq.join(" ");
  }
  return know(`who is ${x}`) ?? know(`who was ${x}`) ?? know(`what is ${x}`) ?? know(`what is the ${x}`) ?? know(`what are ${x}`) ?? know(`tell me about the ${x}`) ?? know(x);
}
