// Arise Offline AI: more things it can do in the app (Dec 23, 2026): spending into the Budget, taking food back off,
// how you feel, several to-dos at once, and Potty Training. Each makes the same changes the full AI makes
// (shared/lifeAssistant.ts), so they show and undo the same way.
import type { Action, Picture, AppInfo } from "../lifeAssistant";
import { parseWhen, dayKey, addDays } from "./dates";

type Out = { actions: Action[]; reply?: string } | null;
type Row = { ref: string; kind: string; label: string };
const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:!?-]+$/g, "").trim();
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ── Spending ──────────────────────────────────────────────────────────────────────────────────────────────
// Which budget category a purchase belongs to, by its words.
const CATEGORY_WORDS: [RegExp, RegExp][] = [
  [/grocer|food shop|supermarket|walmart|costco|aldi|kroger|trader joe|whole foods|safeway|publix|target/, /grocer|food|household/],
  [/lunch|dinner|breakfast|coffee|starbucks|restaurant|takeout|take-out|pizza|burger|mcdonald|chipotle|doordash|uber eats|grubhub|cafe|drinks|bar\b|snack/, /dining|eating out|restaurant|food|coffee|fun/],
  [/\bgas\b|fuel|petrol|parking|toll|uber\b|lyft|taxi|bus|train|metro|car wash|oil change/, /gas|transport|car|auto|travel|fuel/],
  [/rent\b|mortgage/, /rent|mortgage|housing|home/],
  [/electric|power bill|water bill|internet|wifi|phone bill|utilit|cable/, /utilit|bills|internet|phone/],
  [/movie|netflix|spotify|game|concert|tickets|hulu|disney|subscription|streaming|fun/, /entertain|fun|subscri|streaming|leisure/],
  [/doctor|pharmacy|medicine|prescription|dentist|copay|health|gym/, /health|medical|fitness|gym/],
  [/clothes|shoes|shirt|jeans|dress|amazon|shopping|mall/, /shopping|clothes|clothing|personal/],
  [/gift|present|birthday|donation|church|charity/, /gift|giving|charity|donation/],
  [/kid|school|daycare|tuition|books|diapers|toys/, /kid|child|school|education|baby/],
  [/\bpet|vet\b|dog food|cat food/, /pet/],
];
function budgetRows(pic: Picture): { ref: string; name: string }[] {
  const text = pic.more?.money ?? "";
  const part = /Budget categories \(key "budget"\):\n([\s\S]*?)(?:\n\n|$)/.exec(text)?.[1] ?? "";
  const out: { ref: string; name: string }[] = [];
  for (const line of part.split("\n")) {
    const m = /^\[(\$\d+)\]\s*(\{.*)$/.exec(line.trim());
    if (!m) continue;
    let name = "";
    try { const o = JSON.parse(m[2].replace(/…$/, "")); name = String(o.name ?? o.label ?? o.title ?? ""); } catch { name = /"name":"([^"]+)"/.exec(m[2])?.[1] ?? ""; }
    if (name) out.push({ ref: m[1], name });
  }
  return out;
}
/** "spent $12 on lunch", "paid 45 dollars for gas yesterday", "$30 groceries": an expense in the Budget. */
export function expense(q: string, pic: Picture, now: Date): Out {
  const m = /^(?:i\s+)?(?:just\s+)?(?:spent|paid|bought|log|record)?\s*(?:an?\s+expense\s+(?:of\s+)?)?\$\s?(\d+(?:\.\d{1,2})?)\s*(?:on|for|at)?\s*(.*)$|^(?:i\s+)?(?:just\s+)?(?:spent|paid)\s+(\d+(?:\.\d{1,2})?)\s*(?:dollars|bucks|usd)?\s*(?:on|for|at)\s+(.+)$|^(?:i\s+)?bought\s+(.+?)\s+for\s+\$?(\d+(?:\.\d{1,2})?)\s*(?:dollars|bucks)?(.*)$/i.exec(q.trim());
  if (!m || /\b(sav(e|ed|ing|ings)|goal|jar|allowance|owe|owes|lend|lent|tip)\b/i.test(q)) return null;
  const amount = Number(m[1] ?? m[3] ?? m[6]);
  let what = clean(m[2] ?? m[4] ?? `${m[5]} ${m[7] ?? ""}`);
  if (!(amount > 0) || amount > 1_000_000) return null;
  const date = /\byesterday\b/i.test(what) ? addDays(dayKey(now), -1) : dayKey(now);
  what = clean(what.replace(/\b(yesterday|today|just now|this morning|tonight)\b/gi, " "));
  const cats = budgetRows(pic);
  if (!cats.length) return { actions: [], reply: `To track spending, set up the Budget plugin first. Then say "spent $${amount} on ${what || "lunch"}" and I'll log it.` };
  const t = what.toLowerCase();
  let cat = cats.find((c) => t.includes(c.name.toLowerCase()) || c.name.toLowerCase().split(/\s+/).some((w) => w.length > 3 && t.includes(w)));
  if (!cat) for (const [said, catRe] of CATEGORY_WORDS) if (said.test(t)) { cat = cats.find((c) => catRe.test(c.name.toLowerCase())); if (cat) break; }
  cat ??= cats.find((c) => /other|misc|general|everything|spending/i.test(c.name)) ?? cats[0];
  const id = pic.refs?.[cat.ref]?.id;
  if (!id) return null;
  return { actions: [{ type: "data_add", key: "expenses", item: { categoryId: id, amount, date, note: cap(what) || cat.name } }] };
}

// ── Food ──────────────────────────────────────────────────────────────────────────────────────────────────
/** "remove the pizza from my food log", "I didn't eat the cookie": takes a logged food back off. */
export function removeFood(q: string, all: Row[]): Out {
  const m = /^(?:remove|delete|take off|undo|unlog|scratch)\s+(?:the\s+|my\s+)?(.+?)\s+(?:from|off)\s+(?:my\s+|the\s+)?(?:food|meal|calorie|calories|food log|diary|log)(?:\s+log)?$|^i\s+(?:didn'?t|did not)\s+(?:actually\s+)?(?:eat|have)\s+(?:the\s+|that\s+)?(.+)$/i.exec(clean(q));
  if (!m) return null;
  const said = (m[1] ?? m[2]).toLowerCase().replace(/^(a|an|the|my)\s+/, "");
  const hit = all.filter((r) => r.kind === "food").find((r) => r.label.toLowerCase().includes(said) || said.includes(r.label.toLowerCase()) || said.split(/\s+/).some((w) => w.length > 3 && r.label.toLowerCase().includes(w)));
  if (!hit) return { actions: [], reply: `I couldn't find "${said}" in today's food log.` };
  return { actions: [{ type: "remove_food", ref: hit.ref }] };
}

// ── How you feel ──────────────────────────────────────────────────────────────────────────────────────────
const FEEL: [RegExp, number][] = [
  [/\b(amazing|awesome|fantastic|wonderful|great|excellent|ecstatic|thrilled|on top of the world|blessed)\b/, 5],
  [/\b(good|happy|fine and dandy|productive|calm|relaxed|grateful|content|excited|motivated|peaceful|proud|energized)\b/, 4],
  [/\b(ok|okay|fine|alright|meh|so so|so-so|average|neutral|bored)\b/, 3],
  [/\b(tired|stressed|anxious|sad|down|worried|overwhelmed|frustrated|exhausted|lonely|sick|grumpy|annoyed|nervous|drained|irritated|upset|cranky|unmotivated)\b/, 2],
  [/\b(terrible|awful|horrible|miserable|depressed|hopeless|the worst|devastated)\b/, 1],
];
// What Ari says back to a feeling (the check-in is logged either way).
const FEEL_BACK: [RegExp, string][] = [
  [/\b(stressed|overwhelmed)\b/, "Stress is tough. Try a few slow breaths (in for 4, out for 6), then pick just one small thing to do next. Want help breaking your to-dos into steps?"],
  [/\b(anxious|nervous|worried)\b/, "That's a hard feeling. Slow breathing helps: in for 4, hold for 4, out for 6. Naming what's worrying you, or writing it down, can shrink it a little."],
  [/\b(sad|down|upset)\b/, "I'm sorry you're feeling down. Be gentle with yourself today. A short walk, some daylight, or a message to someone you like can help a little."],
  [/\blonely\b/, "I'm sorry you're feeling that way. Reaching out to one person, even with a short text, can help."],
  [/\b(tired|exhausted|drained)\b/, "Rest counts as productive. A glass of water, a short break, or an early night can help."],
  [/\bsick\b/, "Feel better soon. Rest, fluids, and see a doctor if it gets worse or doesn't improve."],
  [/\b(frustrated|annoyed|irritated|grumpy|cranky)\b/, "That's frustrating. A few minutes away from whatever's causing it can reset things."],
  [/\bunmotivated\b/, "Start tiny: pick one task that takes 5 minutes and just do that. Momentum usually follows."],
  [/\bbored\b/, "Want a joke, a riddle, a fun fact, or a quick 10-minute workout idea?"],
  [/\b(grateful|blessed|proud)\b/, "That's wonderful. Moments like that are worth noticing."],
];
/** "I'm feeling stressed", "feeling great today", "mood: tired": into today's mood check-in. */
export function feeling(q: string, now: Date): Out {
  const m = /^(?:i\s*'?\s*a?m\s+(?:feeling\s+|so\s+|really\s+|very\s+|kinda\s+|kind of\s+|pretty\s+)*|i\s+feel\s+(?:so\s+|really\s+|very\s+)?|feeling\s+(?:so\s+|really\s+)?|my mood is\s+|mood\s*[:=-]\s*|log (?:my )?mood\s*(?:as\s+)?[:-]?\s*)(.+)$/i.exec(clean(q));
  if (!m) return null;
  const said = m[1].toLowerCase();
  const hit = FEEL.find(([re]) => re.test(said));
  if (!hit) return null;
  // Someone feeling hopeless or worse gets a kind word as well; the log is still theirs.
  const care = hit[1] === 1 ? " I'm sorry it's so hard right now. If you're struggling, please reach out to someone you trust, or call or text 988 (in the US) to talk to someone any time." : "";
  // A word back, the way a friend would answer, as well as the check-in.
  const word = care || ` ${FEEL_BACK.find(([re]) => re.test(said))?.[1] ?? (hit[1] >= 4 ? "Love to hear that!" : hit[1] === 2 ? "I'm sorry it's a rough one. Want a joke, a fun fact, or help picking one small next step?" : "Thanks for checking in.")}`;
  return { actions: [{ type: "log_day", text: cap(clean(q)), mood: hit[1], date: dayKey(now) }], reply: `Logged how you're feeling.${word}` };
}

// ── Several to-dos at once ────────────────────────────────────────────────────────────────────────────────
/** "add to my to-do list: call mom, pay rent and book flights", "to-dos: x; y; z": one task each. */
export function manyTasks(q: string, now: Date): Out {
  const m = /^(?:add|put)\s+(?:these\s+)?(?:to|on)\s+(?:my\s+)?(?:to-?do|todo|task)s?(?:\s+list)?\s*[:-]?\s*(.+)$|^(?:to-?dos?|tasks?)\s*[:-]\s*(.+)$|^(?:add|create)\s+(?:these\s+)?(?:to-?dos?|tasks)\s*[:-]\s*(.+)$/i.exec(clean(q));
  if (!m) return null;
  const parts = (m[1] ?? m[2] ?? m[3]).split(/\s*(?:,|;|\n|\band\b|&)\s*/i).map(clean).filter((s) => s.length > 1);
  if (!parts.length) return null;
  const actions: Action[] = [];
  for (const p of parts.slice(0, 20)) {
    const w = parseWhen(p, now);
    const title = cap(clean(w.found ? w.rest : p));
    if (title) actions.push({ type: "add_task", title, ...(w.found && w.date ? { due: w.date } : {}) } as Action);
  }
  return actions.length ? { actions } : null;
}

// ── Potty Training ────────────────────────────────────────────────────────────────────────────────────────
/** "she peed on the potty", "log a poop for Leo", "accident", "start the potty timer": when Potty Training is added. */
export function potty(q: string, app: AppInfo | undefined, pic: Picture): Out {
  const has = (app?.apps ?? []).some((a) => /potty/i.test(`${a.id} ${a.label}`)) || /potty training/i.test(pic.text);
  if (!has) return null;
  const t = q.toLowerCase();
  const timer = /\b(start|set)\b.*\b(potty )?timer\b.*?(\d+)?\s*(?:min|minutes)?/.exec(t);
  if (timer && /potty|timer/.test(t)) {
    const mins = Number(/(\d+)\s*(?:min|minute)/.exec(t)?.[1] ?? 0);
    return { actions: [{ type: "app", app: "pro-potty", do: "start_timer", args: mins ? { minutes: mins } : {} } as Action] };
  }
  if (/\bstop\b.*\b(potty )?timer\b/.test(t)) return { actions: [{ type: "app", app: "pro-potty", do: "stop_timer", args: {} } as Action] };
  if (!/\b(pee|peed|pees|wee|tinkle|poop|pooped|poops|poo|pooed|number (one|two)|potty|accident|diaper)\b/.test(t)) return null;
  if (/\b(car|bike|road|traffic|work|kitchen)\b/.test(t) && !/\b(pee|poop|potty)\b/.test(t)) return null;
  const accident = /\baccident|wet (his|her|their) pants|in (his|her|their) pants|on the floor\b/.test(t);
  const pee = /\b(pee|peed|pees|wee|tinkle|number one|#1)\b/.test(t), poo = /\b(poop|pooped|poops|poo|pooed|number two|#2|bm)\b/.test(t);
  let kind = accident ? (poo ? "acc-poop" : "acc-pee") : pee && poo ? "both" : poo ? "poop" : pee ? "pee" : /\b(tried|sat on|try)\b/.test(t) && /\b(potty|toilet)\b/.test(t) ? "try" : "";
  if (/\bdiaper\b/.test(t)) kind = poo || /dirty/.test(t) ? "diaper-dirty" : "diaper-wet";
  if (!kind) return null;
  const child = /\b(?:for|by)\s+([A-Z][a-z]+)\b/.exec(q)?.[1] ?? /^([A-Z][a-z]+)\s+(?:just\s+)?(?:peed|pooped|went|had|tried|sat)\b/.exec(q)?.[1];
  const at = /\bat\s+(\d{1,2}):(\d{2})\b/.exec(t);
  return { actions: [{ type: "app", app: "pro-potty", do: "log", args: { kind, ...(child && child !== "She" && child !== "He" ? { child } : {}), ...(at ? { at: `${at[1].padStart(2, "0")}:${at[2]}` } : {}) } } as Action] };
}
