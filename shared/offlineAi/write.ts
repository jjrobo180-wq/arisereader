// Arise Offline AI's writing help (Dec 24, 2026), all on the device and honest about it: common messages from
// fill-in templates (thank-you, sick day, apology, RSVP…), spelling and grammar fixes, shortening, and making text
// more formal or more casual. It doesn't invent new writing the way an online AI does: what it can't know is left
// as [brackets] to fill in.
import { dayKey, parseWhen, niceDay } from "./dates";
import type { Turn } from "./talk";

export type WriteReply = { reply: string; kind: string };
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---- Spelling and grammar ----
const MISSPELL: Record<string, string> = Object.fromEntries(`accomodate accommodate|accomodation accommodation|acheive achieve|acknowlege acknowledge|acquaintence acquaintance|adress address|agressive aggressive|alot a lot|allready already|alright all right|amature amateur|apparantly apparently|appearence appearance|arguement argument|athiest atheist|awfull awful|basicly basically|becuase because|beacuse because|becasue because|begining beginning|beleive believe|belive believe|benifit benefit|buisness business|bussiness business|calender calendar|carribean Caribbean|cemetary cemetery|cheif chief|collegue colleague|comming coming|commited committed|comittee committee|completly completely|concious conscious|congradulations congratulations|definately definitely|definatly definitely|defiantly definitely|dilemna dilemma|dissapoint disappoint|dissapointed disappointed|embarass embarrass|embarassed embarrassed|enviroment environment|existance existence|experiance experience|familar familiar|finaly finally|florescent fluorescent|foriegn foreign|foward forward|freind friend|frist first|fourty forty|goverment government|grammer grammar|gaurd guard|happend happened|harrass harass|hieght height|humourous humorous|ignorence ignorance|immediatly immediately|independant independent|interupt interrupt|irrelevent irrelevant|jewelery jewelry|judgement judgment|knowlege knowledge|liason liaison|libary library|lisence license|maintainance maintenance|millenium millennium|mispell misspell|neccessary necessary|necesary necessary|neighbour neighbor|noticable noticeable|occassion occasion|occured occurred|occurence occurrence|ocurred occurred|offical official|oppurtunity opportunity|opertunity opportunity|persistant persistent|posession possession|potatos potatoes|prefered preferred|privelege privilege|probaly probably|probly probably|publically publicly|realy really|recieve receive|recieved received|reccomend recommend|recomend recommend|refered referred|relevent relevant|religous religious|remeber remember|rember remember|resistence resistance|resturant restaurant|rythm rhythm|schedual schedule|sentance sentence|seperate separate|seperately separately|sieze seize|similiar similar|sincerly sincerely|speach speech|succesful successful|successfull successful|suprise surprise|suprised surprised|tatoo tattoo|tendancy tendency|thier their|tomatos tomatoes|tommorow tomorrow|tommorrow tomorrow|tomorow tomorrow|tounge tongue|truely truly|twelth twelfth|tyrany tyranny|untill until|usefull useful|wierd weird|wich which|whith with|wiht with|writting writing|teh the|adn and|taht that|waht what|thnaks thanks|thanx thanks|recieving receiving|beautifull beautiful|beatiful beautiful|bizzare bizarre|calandar calendar|cancelation cancellation|concensus consensus|curiousity curiosity|dosen't doesn't|doesnt doesn't|dont don't|cant can't|wont won't|didnt didn't|isnt isn't|wasnt wasn't|couldnt couldn't|shouldnt shouldn't|wouldnt wouldn't|havent haven't|hasnt hasn't|arent aren't|werent weren't|im I'm|ive I've|youre you're|theyre they're|thats that's|whats what's|lets let's|id I'd|ill I'll`.split("|").map((p) => p.split(" ") as [string, string]));
const GRAMMAR: [RegExp, string, string][] = [
  [/\b(could|should|would|must|might) of\b/gi, "$1 have", "“could of” → “could have”"],
  [/\b(a) ([aeiou]\w+)/gi, "$1n $2", "“a” → “an” before a vowel sound"],
  [/\bthen (i|you|he|she|we|they) (?=(?:will|would|can|could)\b)/gi, "then $1 ", ""],
  [/\b(more|less) (better|worse|easier|harder|faster|bigger|smaller)\b/gi, "$2", "“more better” → “better”"],
  [/\bin regards to\b/gi, "in regard to", "“in regards to” → “in regard to”"],
  [/\birregardless\b/gi, "regardless", "“irregardless” → “regardless”"],
  [/\bfor all intensive purposes\b/gi, "for all intents and purposes", "“intensive purposes” → “intents and purposes”"],
  [/\bsupposably\b/gi, "supposedly", "“supposably” → “supposedly”"],
  [/\bexpresso\b/gi, "espresso", "“expresso” → “espresso”"],
  [/\bwould of\b/gi, "would have", ""],
];
const AN_EXCEPT = /^(uni|use|usu|ure|one|eu|ewe|once)/i;
/** Spelling and grammar fixes, and what changed. */
export function fixText(text: string): { text: string; changes: string[] } {
  const changes: string[] = [];
  let t = text;
  // Words.
  t = t.replace(/\b[\p{L}']+\b/gu, (w) => {
    const fix = MISSPELL[w.toLowerCase()];
    if (!fix || (w.toLowerCase() === "id" && !/\bid\b/.test(w)) || (w.toLowerCase() === "ill" && w !== "ill") || (w.toLowerCase() === "lets" && w !== "lets")) return w;
    const out = w[0] === w[0].toUpperCase() && w.length > 1 && w.slice(1) === w.slice(1).toLowerCase() ? cap(fix) : w === w.toUpperCase() && w.length > 2 ? fix.toUpperCase() : fix;
    if (out !== w) changes.push(`“${w}” → “${out}”`);
    return out;
  });
  // Grammar.
  for (const [re, to, note] of GRAMMAR) t = t.replace(re, (...m) => {
    const whole = m[0] as string;
    if (note.includes("“an”") && AN_EXCEPT.test(m[2] as string)) return whole;
    const out = whole.replace(new RegExp(re.source, re.flags.replace("g", "")), to);
    if (out !== whole && note) changes.push(note);
    return out;
  });
  // Doubled words ("the the").
  t = t.replace(/\b(\w+)\s+\1\b/gi, (m, w) => (/^(had|that|very|ha|no|bye|so)$/i.test(w) ? m : (changes.push(`removed a doubled “${w}”`), w)));
  // "i" on its own, capital letters after a period, spaces.
  t = t.replace(/(^|[^\p{L}'])i(?=[\s',.!?]|$)/gu, (_m, b) => { changes.push("“i” → “I”"); return `${b}I`; });
  t = t.replace(/(^\s*|[.!?]\s+)(\p{Ll})/gu, (_m, a, l) => { changes.push("capital letter to start a sentence"); return a + l.toUpperCase(); });
  const spaced = t.replace(/ {2,}/g, " ").replace(/\s+([,.!?;:])/g, "$1").replace(/([,;:])(?=\p{L})/gu, "$1 ");
  if (spaced !== t) { changes.push("spacing"); t = spaced; }
  if (/\p{L}$/u.test(t.trim()) && t.trim().split(/\s+/).length > 3) { t = `${t.trim()}.`; changes.push("a period at the end"); }
  return { text: t, changes: [...new Set(changes)] };
}

// ---- Shorter ----
const FILLER: [RegExp, string][] = [
  [/\b(I (just )?wanted to|I'?m (just )?|I am (just )?)\s*(reach(ing)? out|writ(e|ing)) (in order )?to (let you know|say|tell you)( that)?\s*/gi, ""],
  [/\bin order to\b/gi, "to"], [/\bdue to the fact that\b/gi, "because"], [/\bat this point in time\b/gi, "now"], [/\bin the event that\b/gi, "if"],
  [/\bfor the purpose of\b/gi, "for"], [/\bin spite of the fact that\b/gi, "although"], [/\bwith regard to\b/gi, "about"], [/\bin regard to\b/gi, "about"],
  [/\bat the present time\b/gi, "now"], [/\bin the near future\b/gi, "soon"], [/\bhas the ability to\b/gi, "can"], [/\bis able to\b/gi, "can"],
  [/\bmake a decision\b/gi, "decide"], [/\ba large number of\b/gi, "many"], [/\ba majority of\b/gi, "most"], [/\bon a daily basis\b/gi, "daily"],
  [/\bI (just )?wanted to (let you know|reach out|say) (that )?/gi, ""], [/\bI (think|believe|feel) (that )?/gi, ""], [/\bplease (do )?feel free to\b/gi, "please"],
  [/\b(really|very|just|basically|actually|literally|totally|definitely|quite|simply|kind of|sort of|pretty much)\s+/gi, ""],
];
export function shorten(text: string): string {
  let t = text;
  for (const [re, to] of FILLER) t = t.replace(re, to);
  t = t.replace(/\s*\([^)]{0,120}\)/g, "").replace(/ {2,}/g, " ").replace(/\s+([,.!?])/g, "$1");
  return t.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_m, a, l) => a + l.toUpperCase()).trim();
}

// ---- Formal and casual ----
const FORMAL: [RegExp, string][] = [
  [/\basap\b/gi, "as soon as possible"], [/\bfyi\b/gi, "for your information"], [/\bbtw\b/gi, "by the way"], [/\bthx\b|\bty\b/gi, "thank you"], [/^(hiya|yo|sup)\b[,!]?\s*/i, "Hello, "],
  [/\bgonna\b/gi, "going to"], [/\bwanna\b/gi, "want to"], [/\bgotta\b/gi, "have to"], [/\bkinda\b/gi, "somewhat"], [/\byeah\b|\byep\b|\byup\b/gi, "yes"], [/\bnope\b/gi, "no"],
  [/\b(tmrw|tmr|tmw|2moro|2morrow)\b/gi, "tomorrow"], [/\s*\b(lol|lmao|haha+|hehe|rofl)\b/gi, ""], [/\bu\b/gi, "you"], [/\bur\b/gi, "your"], [/\b(pls|plz)\b/gi, "please"],
  [/\bidk\b/gi, "I do not know"], [/\brn\b/gi, "right now"], [/\b(bc|cuz|cos)\b/gi, "because"], [/\bw\//gi, "with "], [/\bthru\b/gi, "through"], [/\btho\b/gi, "though"],
  [/(^|[.!?]\s+|,\s+)(can't|cannot|won't|will not) make it\b/gi, "$1I $2 make it"],
  [/\bhey there\b|\bhey\b|\bhiya\b|\byo\b/gi, "Hello"], [/^hi\b/gim, "Hello"], [/\bthanks a lot\b|\bthanks so much\b|\bthx\b|\bthanks\b|\bty\b/gi, "Thank you"],
  [/\bgonna\b/gi, "going to"], [/\bwanna\b/gi, "want to"], [/\bgotta\b/gi, "have to"], [/\bkinda\b/gi, "somewhat"], [/\byeah\b|\byep\b|\byup\b/gi, "yes"], [/\bnope\b|\bnah\b/gi, "no"],
  [/\bok\b|\bokay\b/gi, "all right"], [/\bstuff\b/gi, "things"], [/\bget back to you\b/gi, "respond"], [/\bASAP\b/g, "as soon as possible"], [/\bfyi\b/gi, "for your information"],
  [/\bbtw\b/gi, "by the way"], [/\blmk\b/gi, "please let me know"], [/\bawesome\b|\bcool\b/gi, "great"], [/\bguys\b/gi, "everyone"], [/\bbye\b|\bcheers\b|\bsee ya\b/gi, "Best regards"],
  [/\bcan't\b/gi, "cannot"], [/\bwon't\b/gi, "will not"], [/\bdon't\b/gi, "do not"], [/\bdoesn't\b/gi, "does not"], [/\bdidn't\b/gi, "did not"], [/\bisn't\b/gi, "is not"],
  [/\baren't\b/gi, "are not"], [/\bwasn't\b/gi, "was not"], [/\bweren't\b/gi, "were not"], [/\bhaven't\b/gi, "have not"], [/\bhasn't\b/gi, "has not"], [/\bcouldn't\b/gi, "could not"],
  [/\bshouldn't\b/gi, "should not"], [/\bwouldn't\b/gi, "would not"], [/\bI'm\b/g, "I am"], [/\bI've\b/g, "I have"], [/\bI'll\b/g, "I will"], [/\bI'd\b/g, "I would"],
  [/\byou're\b/gi, "you are"], [/\bwe're\b/gi, "we are"], [/\bthey're\b/gi, "they are"], [/\bit's\b/gi, "it is"], [/\bthat's\b/gi, "that is"], [/\blet's\b/gi, "let us"],
  [/!{2,}/g, "."], [/\s*:\)|\s*:D|\s*;\)|\s*😊|\s*😀|\s*👍/g, ""],
];
const CASUAL: [RegExp, string][] = [
  [/\b(dear|greetings)\s+([\w. ]+?),/gi, "Hi $2,"], [/\bhello\b/gi, "Hi"], [/\bthank you very much\b|\bthank you\b/gi, "Thanks"], [/\bI would like to\b/g, "I'd like to"],
  [/\bplease do not hesitate to contact me\b/gi, "just let me know"], [/\bat your earliest convenience\b/gi, "when you can"], [/\bregarding\b/gi, "about"], [/\bpurchase\b/gi, "buy"],
  [/\bassist\b/gi, "help"], [/\brequire\b/gi, "need"], [/\bapproximately\b/gi, "about"], [/\bhowever,?\b/gi, "but"], [/\btherefore\b/gi, "so"], [/\binform\b/gi, "tell"],
  [/\b(sincerely|best regards|kind regards|respectfully|yours truly),?/gi, "Thanks,"], [/\bcannot\b/gi, "can't"], [/\bwill not\b/gi, "won't"], [/\bdo not\b/gi, "don't"],
  [/\bdoes not\b/gi, "doesn't"], [/\bdid not\b/gi, "didn't"], [/\bis not\b/gi, "isn't"], [/\bare not\b/gi, "aren't"], [/\bI am\b/g, "I'm"], [/\bI have\b(?= \w+ed\b| been| got)/g, "I've"],
  [/\bI will\b/g, "I'll"], [/\bit is\b/gi, "it's"], [/\bthat is\b/gi, "that's"], [/\byou are\b/gi, "you're"], [/\bwe are\b/gi, "we're"],
];
const swap = (t: string, rules: [RegExp, string][]) => rules.reduce((s, [re, to]) => s.replace(re, (m: string) => {
  const out = m.replace(new RegExp(re.source, re.flags.replace("g", "")), to);
  return out && /^\p{Lu}/u.test(m) && /^\p{Ll}/u.test(out) ? cap(out) : out;
}), t).replace(/ {2,}/g, " ").replace(/\s+([,.!?])/g, "$1").replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_m, a, l) => a + l.toUpperCase());
export const formal = (t: string) => fixText(swap(t, FORMAL).replace(/\s*,\s*(Thank you|Best regards)\s*$/i, ". $1.").replace(/([^.!?,\s])\s+(Thank you|Best regards)\s*$/i, "$1. $2.")).text;
export const casual = (t: string) => swap(t, CASUAL);

// ---- Messages from templates ----
type Slots = { to: string; toName: string; about: string; when: string; me: string; kind: "email" | "note" | "text" | "letter" | "card"; /** What it's for: "my birthday party". */ event?: string };
const fill = (s: string, v: Slots) => s.replace(/ on \{when\}/g, v.when && /^(today|tomorrow|yesterday|tonight)$/.test(v.when) ? " {when}" : " on {when}").replace(/\{to\}/g, v.toName || "[Name]").replace(/\{about\}/g, v.about || "[what it's about]").replace(/\{when\}/g, v.when || "[day]").replace(/\{me\}/g, v.me || "[Your name]");
const TEMPLATES: { re: RegExp; title: string; subject?: string; body: (v: Slots) => string }[] = [
  // Before the plain thank-you note: these say more about what's wanted.
  { re: /\b(after (the |my |an |our )?interview|interview thank|thank(s| you)\b.{0,30}\binterview)\b/i, title: "Thank-you after an interview", subject: "Thank you for your time", body: () => `Hi {to},\n\nThank you for taking the time to meet with me about the [job title] role. I enjoyed learning more about [something specific you discussed], and I'm even more excited about the chance to join the team.\n\n[One line on why you're a strong fit.]\n\nPlease let me know if there's anything else I can send. I look forward to hearing from you.\n\nBest regards,\n{me}` },
  { re: /\b(day off|days off|time off|pto|vacation (days?|request|time)|leave request|request(ing)? leave|take (a |the )?day|personal day)\b/i, title: "Time-off request", subject: "Time-off request: {when}", body: () => `Hi {to},\n\nI'd like to request ${"{when}"} off [for a personal matter / for a family event]. I'll make sure [my work is covered / my tasks are finished] before then, and [coworker's name] has agreed to help with anything urgent.\n\nPlease let me know if that works, or if you'd like me to adjust anything.\n\nThank you,\n{me}` },
  { re: /\b(raise|salary increase|pay increase|more money at work|promotion)\b/i, title: "Asking for a raise", subject: "Request to discuss my compensation", body: () => `Hi {to},\n\nCould we find time in the next week or two to talk about my role and compensation?\n\nOver the past [time period], I've [accomplishment, with a number if you can], [second accomplishment], and taken on [new responsibility]. I've also looked at typical pay for similar roles in our area, and I'd like to discuss an adjustment to [amount or range].\n\nI really enjoy working here and want to keep growing with the team. Thank you for considering it.\n\nBest,\n{me}` },
  { re: /\b(extension|more time|extend (the |my )?deadline|deadline extension|late (assignment|homework|paper))\b/i, title: "Asking for an extension", subject: "Request for an extension on {about}", body: () => `Hi {to},\n\nI'm writing to ask for a short extension on [assignment or project], currently due [date]. [Brief, honest reason.] I've already [what you've finished so far], and I can have it to you by [new date].\n\nThank you for considering this, and please let me know if that works.\n\nBest,\n{me}` },
  { re: /\b(landlord|repair request|maintenance request|(something|it|the \w+) (is )?broken|needs? (to be )?(fixed|repaired)|leak|leaking)\b/i, title: "Repair request", subject: "Repair needed at [your address/unit]", body: () => `Hi {to},\n\nI'm writing to let you know that [what's broken, e.g. the kitchen sink is leaking] in [unit/address] since [date]. [How it's affecting you.]\n\nCould you please arrange a repair? I'm available [days/times], and you're welcome to enter with notice if I'm not home.\n\nThank you,\n{me}\n[Phone number]` },
  { re: /\b(invite|invitation|inviting)\b(?!.*\b(decline|accept)\b)/i, title: "Invitation", subject: "You're invited!", body: (v) => `Hi {to},\n\nI'd love for you to come to ${v.event ?? "[event]"}${v.when ? " on {when}" : " on [day and date]"} at [time], at [place]. [What to expect: food, games, dress code.]\n\nPlease let me know by [date] if you can make it. I hope to see you there!\n\n{me}` },
  { re: /\b(gentle reminder|friendly reminder|remind(er)? (email|message|note|text)|reminding (them|him|her|everyone))\b/i, title: "Friendly reminder", subject: "Friendly reminder: {about}", body: (v) => `Hi {to},\n\nJust a friendly reminder about ${v.about ? "{about}" : "[what's coming up]"}${v.when ? " {when}" : " on [date]"}. [Anything they need to bring or do.]\n\nLet me know if you have any questions.\n\nThanks,\n{me}` },
  { re: /\b(favor|ask(ing)? for help|need (your |some )?help with|could you help)\b/i, title: "Asking a favor", subject: "A quick favor", body: () => `Hi {to},\n\nI hope you're doing well. I wanted to ask a small favor: could you [the favor] by [when]? [Why it would help.]\n\nNo pressure at all if you're busy; I completely understand. Thank you either way!\n\n{me}` },
  { re: /\b(love (note|letter|message|text)|anniversary|miss you|romantic)\b/i, title: "Love note", body: () => `{to},\n\nI just wanted to tell you how much I love you. [A favorite memory together.] You make ordinary days feel special, and I'm so grateful you're mine.\n\n[Something you're looking forward to together.]\n\nAll my love,\n{me}` },
  { re: /\b(christmas|holiday|new year'?s?|season'?s) (card|message|greeting|greetings|wishes|letter|text)\b|\bmerry christmas (message|text|card)\b/i, title: "Holiday message", body: () => `Dear {to},\n\nWishing you a merry Christmas and a happy New Year! I hope this season brings you rest, laughter and time with the people you love. [A personal line: a memory from this year, or something you're looking forward to.]\n\nWarmly,\n{me}` },
  { re: /\b(farewell|goodbye|leaving|last day|retir(e|ing|ement)|moving away)\b/i, title: "Farewell message", subject: "Thank you, and goodbye for now", body: () => `Hi {to},\n\n[Today is my last day / You're leaving soon], and I wanted to say thank you. Working with you has meant a lot to me, especially [a specific memory or thing you'll miss].\n\nI'd love to stay in touch: [your email or phone]. Wishing you all the best in what comes next.\n\n{me}` },
  { re: /\b(thank|thanks|thank-you|thank you)\b/i, title: "Thank-you note", subject: "Thank you", body: (v) => `Hi {to},\n\nThank you so much for ${v.about ? "{about}" : "[what they did]"}. It really meant a lot to me, and I'm grateful for your kindness.\n\nThanks again,\n{me}` },
  { re: /\b(absent|absence|excuse|out sick|sick note|miss(ed|ing)? (school|class))\b|\b(note|email|letter) (to|for) (the |my )?(teacher|school)\b/i, title: "Absence note", subject: "Absence on {when}", body: () => `Dear {to},\n\nPlease excuse [child's name] from school on {when}. ${"[He/She/They] [was/will be] absent because of {about}."}\n\nPlease let me know if there's any work [he/she/they] should make up. Thank you for your understanding.\n\nSincerely,\n{me}\n[Phone number]` },
  { re: /\b(sick day|calling (in )?sick|call (in )?sick|not feeling well|can'?t come (in|to work)|out of work|(i'?m|i am|feeling|been|being|got|getting) sick|sick (today|tomorrow))\b/i, title: "Sick day email", subject: "Out sick {when}", body: () => `Hi {to},\n\nI'm not feeling well and won't be able to come in {when}. I'll keep an eye on email for anything urgent, and [coworker's name] can help with [task] while I'm out.\n\nI expect to be back [day]. Thank you for understanding.\n\nBest,\n{me}` },
  { re: /\b(apolog|sorry)\w*/i, title: "Apology", subject: "I'm sorry", body: (v) => `Hi {to},\n\nI'm sorry ${v.about ? "{about}" : "for [what happened]"}. That wasn't fair to you, and I understand why you're upset. [What you'll do to make it right.]\n\nI appreciate you, and I hope we can talk soon.\n\n{me}` },
  { re: /\b(decline|turn down|say no to|can'?t (make|come|go|attend))\b/i, title: "Declining an invitation", subject: "Re: {about}", body: (v) => `Hi {to},\n\nThank you so much for inviting me${v.about ? " to {about}" : ""}. Unfortunately, I won't be able to make it${v.when ? " {when}" : ""}. I hope it's a wonderful time, and I'd love to catch up soon.\n\nBest,\n{me}` },
  { re: /\b(accept|rsvp|say yes to|i'?ll be there|confirm (my )?attendance)\b/i, title: "Accepting an invitation", subject: "Re: {about}", body: (v) => `Hi {to},\n\nThank you for the invitation${v.about ? " to {about}" : ""}! I'd love to come${v.when ? " {when}" : ""}. Please let me know if I can bring anything.\n\nSee you then,\n{me}` },
  { re: /\bfollow[- ]?up\b|\bcheck(ing)? in on\b/i, title: "Follow-up", subject: "Following up on {about}", body: (v) => `Hi {to},\n\nI wanted to follow up on ${v.about ? "{about}" : "[topic]"}. Do you have an update when you get a chance? Happy to help with anything you need from me.\n\nThanks,\n{me}` },
  { re: /\bbirthday\b/i, title: "Birthday message", body: () => `Happy birthday, {to}! 🎉 I hope your day is full of the people and things you love most. Here's to a great year ahead!\n\n{me}` },
  { re: /\bcongrat\w*\b/i, title: "Congratulations", subject: "Congratulations!", body: (v) => `Hi {to},\n\nCongratulations on ${v.about ? "{about}" : "[the news]"}! You worked so hard for this, and it's wonderful to see it pay off. I'm so happy for you.\n\nCheers,\n{me}` },
  { re: /\b(sympathy|condolence|passed away|loss of|lost (his|her|their) )\w*/i, title: "Sympathy message", body: (v) => `Dear {to},\n\nI'm so sorry for your loss${v.about ? " of {about}" : ""}. Please know I'm thinking of you and your family. If there's anything I can do, even something small, I'm here.\n\nWith love,\n{me}` },
  { re: /\bget well\b|\bfeel better\b/i, title: "Get well message", body: () => `Hi {to},\n\nI'm sorry to hear you're not feeling well. Wishing you a quick recovery. Take all the rest you need, and let me know if I can bring you anything.\n\nFeel better soon,\n{me}` },
  { re: /\b(payment|invoice|owe|overdue|pay (me|back))\b/i, title: "Payment reminder", subject: "Friendly reminder: payment due", body: (v) => `Hi {to},\n\nThis is a friendly reminder that payment for ${v.about ? "{about}" : "[invoice/service]"} of [amount] ${v.when ? "is due {when}" : "is now due"}. You can pay by [payment method]. Please let me know if you have any questions.\n\nThank you,\n{me}` },
  { re: /\b(resign|resignation|two weeks'? notice|quit(ting)? my job)\b/i, title: "Resignation letter", subject: "Resignation – {me}", body: () => `Dear {to},\n\nPlease accept this letter as my formal resignation from my position as [job title]. My last day will be [date], two weeks from today.\n\nThank you for the opportunities I've had here. I'll do everything I can to make the handoff smooth.\n\nSincerely,\n{me}` },
  { re: /\b(out of (the )?office|ooo|away message|vacation (reply|message|email)|auto[- ]?reply)\b/i, title: "Out-of-office reply", subject: "Out of office", body: () => `Hello,\n\nThank you for your message. I'm out of the office until [return date] with limited access to email. I'll reply when I'm back. For anything urgent, please contact [name] at [email].\n\nBest,\n{me}` },
  { re: /\b(meeting|meet up|set up a call|schedule a call|schedule a meeting|book a time)\b/i, title: "Meeting request", subject: "Meeting about {about}", body: (v) => `Hi {to},\n\nCould we find time to meet about ${v.about ? "{about}" : "[topic]"}? ${v.when ? "Does {when} work for you?" : "I'm free [days and times]."} It should take about [30 minutes].\n\nThanks,\n{me}` },
  { re: /\b(complain|complaint|refund|return (this|my|an) )\w*/i, title: "Complaint", subject: "Problem with {about}", body: (v) => `Hello,\n\nI'm writing about ${v.about ? "{about}" : "[product or service]"}, [order number], from [date]. [What went wrong.]\n\nI'd like [a refund / a replacement / a fix]. I've attached [receipt or photos]. Thank you for your help.\n\nSincerely,\n{me}\n[Phone or email]` },
  { re: /\b(recommendation|reference) (letter|request)|\bask(ing)? for a (recommendation|reference)\b/i, title: "Asking for a recommendation", subject: "Recommendation request", body: () => `Hi {to},\n\nI'm applying for [program or job] and would be honored if you'd write a recommendation for me. You know my work from [class/job], and I think you could speak to [strengths]. The deadline is [date], and I'm happy to send my resume and any details that help.\n\nThank you for considering it,\n{me}` },
  { re: /\bcover letter\b/i, title: "Cover letter", subject: "Application for [job title]", body: () => `Dear Hiring Manager,\n\nI'm excited to apply for the [job title] position at [company]. In my [X years] as a [role], I've [your biggest accomplishment]. I'm especially drawn to [company] because [reason].\n\nI'd bring [skill 1], [skill 2] and [skill 3] to your team. Thank you for your time; I'd welcome the chance to talk.\n\nSincerely,\n{me}` },
  { re: /\b(introduce|introduction|introducing)\b/i, title: "Introduction", subject: "Introduction", body: () => `Hi {to},\n\nMy name is {me}, and I'm [who you are]. I'm reaching out because [reason]. I'd love to [what you're hoping for] if you're open to it.\n\nThank you,\n{me}` },
  { re: /\bwelcome\b/i, title: "Welcome message", body: () => `Welcome, {to}! We're so glad you're here. If you need anything at all as you settle in, just let me know.\n\n{me}` },
];
const PEOPLE = "boss|manager|teacher|coach|principal|professor|landlord|neighbor|neighbour|mom|dad|mother|father|grandma|grandpa|wife|husband|friend|coworker|co-worker|team|client|customer|doctor|daughter|son|sister|brother|aunt|uncle|cousin|babysitter|nanny";
function slots(q: string, now: Date, me?: string): Slots {
  const kind = (/\b(email|e-mail)\b/i.exec(q) ? "email" : /\b(text|message|dm)\b/i.exec(q) ? "text" : /\bletter\b/i.exec(q) ? "letter" : /\bcard\b/i.exec(q) ? "card" : "note") as Slots["kind"];
  const toM = new RegExp(`\\bto (?:my |our |the )?((?:[Mm](?:rs|r|s|iss)|[Dd]r|[Cc]oach|[Pp]rof(?:essor)?)\\.? [A-Za-z'-]+|${PEOPLE}|[A-Z][a-z'-]+(?: [A-Z][a-z'-]+)?)\\b`).exec(q);
  // "Grandma", "Mom", "Dad" work as names in a greeting; "my boss" or "the teacher" leave [Name] to fill in.
  const toName = toM ? (/^(mom|dad|grandma|grandpa|mother|father)$/i.test(toM[1]) ? cap(toM[1].toLowerCase()) : new RegExp(`^(${PEOPLE})$`, "i").test(toM[1]) ? "" : toM[1].replace(/^(mrs|mr|ms|dr)\b\.?/i, (m) => cap(m.replace(".", "").toLowerCase()) + ".")) : "";
  const w = parseWhen(q, now);
  const aboutM = /\b(?:for|about|regarding|because(?: of)?|since|on)\s+(?!(?:my|the|a)\s+(?:boss|teacher)\b)(.+?)(?:\s+(?:to|for)\s+(?:my|the|our)\s+(?:\w+))?[.?!]*$/i.exec(q.replace(toM?.[0] ?? "\u0000", " "));
  let about = aboutM ? aboutM[1].replace(/\b(today|tomorrow|tonight|yesterday|on \w+day|next \w+|this \w+)\b/gi, "").replace(/\s+/g, " ").trim() : "";
  if (/^(being|me|him|her|it|that|this)$/i.test(about)) about = "";
  const ev = /\b(?:to|for) (?:my |our |the |a |an )?((?:[\w'-]+ ){0,3}(?:party|dinner|lunch|brunch|wedding|shower|bbq|barbecue|cookout|game night|celebration|picnic|meeting|event|graduation|reunion|playdate|sleepover|potluck|gathering))\b/i.exec(q)?.[1];
  return { to: toM?.[1] ?? "", toName, about, when: w.date ? niceDay(w.date, dayKey(now)) : /\btoday\b/i.test(q) ? "today" : "", me: me ?? "", kind, ...(ev ? { event: /^(birthday|wedding|graduation)/i.test(ev) ? `my ${ev}` : `our ${ev}` } : {}) };
}

/** The text to work on: after a colon or in quotes, or else the last thing written in this chat. */
function target(q: string, history: Turn[]): string {
  const quoted = /["“]([\s\S]{3,})["”]\s*$/.exec(q)?.[1];
  const after = /^[^:\n]{0,80}:\s*([\s\S]{3,})$/.exec(q)?.[1];
  if (quoted || after) return (quoted ?? after)!.trim();
  const last = [...history].reverse().find((h) => h.kind === "write");
  return last ? last.a.replace(/^\*\*[^*]+\*\*\n\n?/, "").replace(/^Subject: .*\n\n/, "").replace(/\n\n_[^_]+_$/, "").trim() : "";
}

const SUM_STOP = new Set("the a an and or but of to in on at for with by from is are was were be been being it its this that these those as if then than so not no we you they he she i me my our your their his her them us will would can could should may might must do does did have has had there here about into over after before also just very more most some any all each".split(" "));
/** The main points of a piece of text, picked out of it: the sentences that share the most important words with the
 *  rest, kept in their order (an "extractive" summary, done on the device). */
export function summarize(text: string): { summary: string; points: string[] } {
  const sentences = text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["”')]*|[^.!?]+$/g)?.map((x) => x.trim()).filter((x) => x.length > 2) ?? [];
  if (sentences.length <= 2) return { summary: sentences.join(" "), points: sentences };
  const words = (x: string) => x.toLowerCase().match(/[a-z0-9'’]+/g)?.filter((w) => w.length > 2 && !SUM_STOP.has(w)) ?? [];
  const freq = new Map<string, number>();
  for (const s of sentences) for (const w of new Set(words(s))) freq.set(w, (freq.get(w) ?? 0) + 1);
  const score = sentences.map((s, i) => { const ws = words(s); return ws.reduce((a, w) => a + (freq.get(w) ?? 0), 0) / Math.sqrt(ws.length || 1) + (i === 0 ? 1.5 : 0) + (/\b\d|\b(must|need|please|important|deadline|due|by)\b/i.test(s) ? 0.8 : 0); });
  const keep = Math.max(1, Math.min(4, Math.round(sentences.length / 3)));
  const top = score.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, keep).map(([, i]) => i).sort((a, b) => a - b);
  return { summary: top.map((i) => sentences[i]).join(" "), points: sentences.filter((s) => /\b\d|\b(must|need|please|bring|deadline|due|by|moved|cancel|cancelled|change|changed)\b/i.test(s)).slice(0, 4) };
}
/** Writing help, or null when the message isn't asking for it. */
export function writeAnswer(question: string, now: Date, history: Turn[] = [], me?: string): WriteReply | null {
  const q = question.trim();
  // Fix spelling and grammar.
  if (/^(please )?(fix|correct|proofread|check|clean up|spell ?check|grammar ?check)\b[^:\n"“]{0,60}(spelling|grammar|typos?|mistakes|errors|this|it|that|my (writing|text|message|email|essay|paragraph))?/i.test(q) && /(spelling|grammar|typo|mistake|error|proofread|correct|fix (this|it|that|my)|spell ?check)/i.test(q)) {
    const text = target(q, history);
    if (!text) return { reply: "Paste the text after a colon, like: fix the spelling: i definately recieved it", kind: "write" };
    const r = fixText(text);
    return { reply: r.changes.length ? `**Fixed**\n\n${r.text}\n\n_Changes: ${r.changes.slice(0, 8).join("; ")}${r.changes.length > 8 ? "…" : ""}_` : `I didn't find any spelling or grammar mistakes I know how to fix.\n\n${text}`, kind: "write" };
  }
  // Summarize: the main sentences, and the details to act on.
  if (/^(please )?(summari[sz]e|sum up|tl;?dr|give me (a |the )?(summary|gist|key points|main points)( of)?|what are the (key|main) points( of)?|key points( of)?)\b/i.test(q)) {
    // "Summarize Moby-Dick" is about a book, not text to shorten: only text they gave, or "summarize this".
    const given = /["“][\s\S]{3,}["”]\s*$|^[^:\n]{0,80}:\s*\S/.test(q);
    if (!given && !/^(please )?(summari[sz]e|sum up|tl;?dr|give me (a |the )?(summary|gist|key points|main points)( of)?|key points( of)?)\s*(this|that|it|my \w+|the text|this text|for me)?\s*[.!?]*$/i.test(q)) return null;
    const text = target(q, history);
    if (!text) return { reply: "Paste the text after a colon, like: summarize this: (your text)", kind: "write" };
    const r = summarize(text);
    const pts = r.points.filter((p) => !r.summary.includes(p));
    return { reply: `**Summary**\n\n${r.summary}${pts.length ? `\n\n**Also worth noting**\n${pts.map((p) => `- ${p}`).join("\n")}` : ""}`, kind: "write" };
  }
  // Rewrite: tidy the wording and fix the spelling.
  if (/^(please )?(rewrite|re-?word|rephrase|reword|paraphrase|clean up|improve|polish)( this| it| that| my \w+)?\s*:/i.test(q)) {
    const text = target(q, history);
    const out = fixText(swap(text, FORMAL)).text;
    return { reply: `**Rewritten**\n\n${out}${out === text ? "\n\n_It already reads well; I didn't find anything to change._" : ""}`, kind: "write" };
  }
  if (/^(please )?(make (it|this|that|my \w+) (shorter|more concise|brief(er)?)|shorten|trim|cut down|condense|tighten)\b/i.test(q)) {
    const text = target(q, history);
    if (!text) return { reply: "Paste the text after a colon, like: shorten this: I just wanted to reach out in order to…", kind: "write" };
    const s = shorten(text);
    return { reply: s !== text ? `**Shorter**\n\n${s}` : `It's already about as short as I can make it without changing what it says.\n\n${text}`, kind: "write" };
  }
  const toneM = /^(please )?(make|rewrite|change|turn|say)\b.{0,30}?\b(more |less )?(formal|professional|polite|casual|friendly|relaxed|informal)\b/i.exec(q);
  if (toneM) {
    const text = target(q, history);
    if (!text) return { reply: "Paste the text after a colon, like: make this more formal: hey, can't make it tmrw", kind: "write" };
    const up = /formal|professional|polite/i.test(toneM[4]) !== /less/i.test(toneM[3] ?? "");
    const out = up ? formal(text) : casual(text);
    return { reply: `**${up ? "More formal" : "More casual"}**\n\n${out}${out === text ? "\n\n_I didn't find words to change; it may already be that tone._" : ""}`, kind: "write" };
  }
  // Write a message.
  if (!/^(please )?(help me )?(write|draft|compose|make|create|give me|i need)\b.{0,40}\b(email|e-mail|note|letter|message|text|card|reply|response|dm|invitation|invite|announcement)\b/i.test(q) && !/\b(email|note|letter|message|text|card) (to|for) .{0,40}\b(saying|that says|about|for)\b/i.test(q)) return null;
  const t = TEMPLATES.find((x) => x.re.test(q));
  const v = slots(q, now, me);
  const tip = "_Fill in the [brackets]. Say \"make it more formal\", \"more casual\" or \"shorter\" to change it._";
  if (!t) {
    const body = `Hi ${v.toName || "[Name]"},\n\n${v.about ? `I'm writing about ${v.about}.` : "[Why you're writing.]"} [The details.]\n\n[What you'd like them to do, or what happens next.]\n\nThanks,\n${v.me || "[Your name]"}`;
    const noun = v.kind === "text" ? "message" : v.kind;
    return { reply: `**${/^[aeiou]/.test(noun) ? "An" : "A"} ${noun}**\n\n${v.kind === "email" ? `Subject: ${v.about ? cap(v.about) : "[Subject]"}\n\n` : ""}${body}\n\n${tip}`, kind: "write" };
  }
  const body = fill(t.body(v), v);
  const subject = v.kind === "email" && t.subject ? `Subject: ${fill(t.subject, v)}\n\n` : "";
  return { reply: `**${t.title}**\n\n${subject}${body}\n\n${tip}`, kind: "write" };
}
