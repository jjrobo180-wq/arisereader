// Arise Offline AI: talking like a person (the owner, Dec 23, 2026: "it should be able to sound normal and answer
// things and hold conversations"; "I just said okay, not to add something"). Small talk, short replies to "okay",
// "what?", "really?", "why?", follow-ups that remember what was just said, and a short, plain "I don't know"
// instead of a wall of examples. All of it is on the device.

import { packSet } from "./pack";

export type Turn = { q: string; a: string; kind: string; at: number };
export type Said = { reply: string; kind: "chat" };

/** A stable but varied pick: the same message gets the same reply, different messages and minutes get different ones. */
export function pick<T>(list: T[], seed: string, now: Date): T {
  let h = now.getMinutes() * 31 + now.getHours();
  for (const c of seed) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}
const clean = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ?!]+/g, " ").replace(/\s+/g, " ").trim();
const firstSentence = (s: string) => (s.replace(/\n[\s\S]*$/, "").match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s.split("\n")[0]).trim();
const said = (reply: string): Said => ({ reply, kind: "chat" });

const JOKES = [
  "What do you call a fake noodle? An impasta.",
  "Why did the bicycle fall over? It was two tired.",
  "What do you call a bear with no teeth? A gummy bear.",
  "Why can't you give Elsa a balloon? Because she'll let it go.",
  "What did the ocean say to the beach? Nothing, it just waved.",
  "Why did the math book look sad? It had too many problems.",
  "How do you organize a space party? You planet.",
  "What do you call cheese that isn't yours? Nacho cheese.",
  "Why did the cookie go to the doctor? It felt crummy.",
  "What did one wall say to the other? I'll meet you at the corner.",
  "Why do cows wear bells? Because their horns don't work.",
  "What kind of tree fits in your hand? A palm tree.",
  "Why did the golfer bring two pairs of pants? In case he got a hole in one.",
  "What do you call a sleeping dinosaur? A dino-snore.",
  "Why was the broom late? It over-swept.",
  "What did the grape do when it got stepped on? It let out a little wine.",
  "Why don't eggs tell jokes? They'd crack each other up.",
  "What do you call a dog magician? A labracadabrador.",
  "Why did the phone wear glasses? It lost its contacts.",
  "I'm reading a book about anti-gravity. It's impossible to put down.",
  "Why don't scientists trust atoms? Because they make up everything.",
  "I told my calendar a joke about time. It didn't have a moment for it.",
  "Why did the scarecrow win an award? He was outstanding in his field.",
  "What do you call a fake noodle? An impasta.",
  "Why don't eggs tell jokes? They'd crack each other up.",
  "I'm reading a book about anti-gravity. It's impossible to put down.",
  "Why did the bicycle fall over? It was two-tired.",
  "What do you call a bear with no teeth? A gummy bear.",
  "Why can't you give Elsa a balloon? She'll let it go.",
  "What did the ocean say to the beach? Nothing, it just waved.",
  "Why did the math book look sad? It had too many problems.",
  "How do you organize a space party? You planet.",
  "Why was the to-do list so calm? It had everything under control.",
  "What do you call cheese that isn't yours? Nacho cheese.",
  "Why did the coffee file a police report? It got mugged.",
  "What's orange and sounds like a parrot? A carrot.",
  "Why did the golfer bring two pairs of pants? In case he got a hole in one.",
  "I only know 25 letters of the alphabet. I don't know y.",
];
const RIDDLES = [
  ["What has hands but can't clap?", "A clock."],
  ["What has a neck but no head?", "A bottle."],
  ["What can travel around the world while staying in a corner?", "A stamp."],
  ["What has many teeth but can't bite?", "A comb."],
  ["What goes up but never comes down?", "Your age."],
  ["What has one eye but can't see?", "A needle."],
  ["The more you take, the more you leave behind. What am I?", "Footsteps."],
  ["What can you catch but not throw?", "A cold."],
  ["What building has the most stories?", "A library."],
  ["What has words but never speaks?", "A book."],
  ["What has keys but can't open locks?", "A piano."],
  ["What gets wetter the more it dries?", "A towel."],
  ["What has hands but can't clap?", "A clock."],
  ["What can you catch but not throw?", "A cold."],
  ["What has a neck but no head?", "A bottle."],
  ["What goes up but never comes down?", "Your age."],
  ["What has many teeth but can't bite?", "A comb."],
  ["What can travel around the world while staying in a corner?", "A stamp."],
  ["The more you take, the more you leave behind. What am I?", "Footsteps."],
  ["What has one eye but can't see?", "A needle."],
];
// Arise's server can send more (pack sets), so there's always a new one.
const allJokes = () => [...JOKES, ...packSet("jokes")];
const allRiddles = (): string[][] => [...RIDDLES, ...packSet("riddles").map((r) => r.split("|")).filter((r) => r.length === 2 && r[0] && r[1])];
const CHEERS = [
  "Small steps still move you forward. Pick one thing and do just that.",
  "You don't have to do it all today. You just have to do the next thing.",
  "Done is better than perfect. Start messy and fix it later.",
  "Progress beats pressure. Every checked box counts.",
  "You've handled hard days before, and you'll handle this one too.",
  "Focus on what you can control, and let the rest wait.",
  "Ten minutes of starting is worth more than an hour of worrying about it.",
];
const IDEAS_BORED = ["take a short walk", "tidy one drawer or shelf", "text a friend you haven't talked to in a while", "try a new recipe", "read a few pages of a book", "do a quick 10-minute workout", "plan something fun for the weekend", "learn a few words in a new language"];
const MEALS = ["a chicken stir fry with veggies and rice", "tacos (chicken, beef or beans)", "pasta with marinara and a side salad", "a big salad with grilled chicken", "breakfast for dinner: eggs, toast and fruit", "a burrito bowl", "grilled cheese and tomato soup", "salmon with roasted potatoes and green beans", "homemade pizza on naan or pita", "a turkey or veggie wrap"];
const COMPLIMENTS = ["You're doing better than you think.", "You've got good taste: you picked a private, offline AI.", "Your effort shows, even on the days it doesn't feel like it.", "You're the kind of person who gets things done.", "You ask good questions."];
const EIGHT = ["It is certain.", "Without a doubt.", "Yes, definitely.", "Most likely.", "Signs point to yes.", "Ask again later.", "Better not tell you now.", "Cannot predict now.", "Don't count on it.", "My sources say no.", "Very doubtful.", "Outlook good."];

export function talk(question: string, history: Turn[], now: Date, extra: { funFact: () => string; name?: string }): Said | null {
  const q = clean(question);
  const last = history[history.length - 1];
  const lastA = last?.a ?? "";
  const hour = now.getHours();
  const name = extra.name ? `, ${extra.name.split(" ")[0]}` : "";
  const p = <T,>(list: T[]) => pick(list, q + lastA.slice(0, 20), now);
  if (!q) return null;

  // Someone in crisis comes first.
  if (/\b(kill myself|end my life|want to die|wanna die|suicid|hurt myself|self harm|cut myself|don't want to (live|be here)|no reason to live)\b/.test(q))
    return said("I'm really sorry you're feeling this way. You don't have to go through it alone. Please call or text 988 (the Suicide & Crisis Lifeline in the US) to talk with someone right now, any time. If you're in danger, call 911. I'm here too: do you want to tell me what's going on?");

  // Replies to something Ari just asked or offered.
  if (last && /^(yes|yeah|yep|yup|sure|ok|okay|k|please|yes please|go ahead|do it|another|one more|again|more)\b[!.]*$/.test(q)) {
    if (/another (fun )?fact|fun fact\?/i.test(lastA)) return said(`${extra.funFact()} Want another?`);
    if (/another joke|joke\?/i.test(lastA)) return said(`${p(allJokes())} Want another?`);
    if (/riddle\?|another riddle/i.test(lastA)) { const [r] = [p(allRiddles())]; return said(`${r[0]} (Say "answer" when you're ready.)`); }
  }
  if (/^(answer|tell me|what is it|i give up|idk|i don't know)[!?.]*$/.test(q) && last) {
    const r = allRiddles().find(([x]) => lastA.startsWith(x));
    if (r) return said(`${r[1]} Want another riddle?`);
  }
  if (last && /\bhow about you\??$|\bhow are you\??$|\bhow's your day/i.test(lastA)) {
    if (/\b(good|great|fine|well|ok|okay|alright|not bad|pretty good|amazing|awesome|decent)\b/.test(q) && !/\bnot (good|great|well|ok|okay|fine)\b/.test(q)) return said(p(["Glad to hear it! What can I do for you?", "Love that. What's on your list today?", "Nice! Anything I can help with?"]));
    if (/\b(bad|not good|not great|terrible|awful|tired|stressed|sad|rough|meh|not well|not ok|sick)\b/.test(q)) return said(p(["I'm sorry it's a rough one. Want me to add anything to your list so it's off your mind?", "That sounds hard. Take it one thing at a time. Is there anything I can take off your plate?"]));
  }

  // Acknowledgements: never an action.
  if (/^(ok|okay|okey|k|kk|okie|alright|aight|all right|got it|gotcha|cool|nice|great|awesome|perfect|sounds good|sweet|bet|fine|good|noted|understood|word|nice one|cool cool|ok cool|okay cool|i see|ah|ahh|oh|oh ok|oh okay|makes sense|fair|fair enough)[!.]*$/.test(q))
    return said(p(["👍", "Sounds good. Anything else?", "Got it. Let me know if you need anything.", "Okay! I'm here if you need me.", "Cool. What's next?"]));
  if (/^(thanks|thank you|thank u|thx|ty|tysm|thanks a lot|thank you so much|thanks ari|appreciate it|much appreciated|thanks!+)[!.]*$/.test(q)) return said(p(["You're welcome!", "Anytime!", "Happy to help!", "No problem!", "Of course!"]));
  if (/^(no|nope|nah|no thanks|no thank you|not now|nothing|that's it|that's all|i'm good|im good|all good|never mind|nevermind|nvm|forget it|cancel)[!.]*$/.test(q)) return said(p(["No problem.", "Okay! I'm here when you need me.", "All good.", "Sure thing."]));
  if (/^(yes|yeah|yep|yup|sure|yes please)[!.]*$/.test(q)) return said(last && /\?\s*$/.test(lastA) ? "Okay! Tell me what you'd like and I'll do it." : "Okay! What can I do for you?");
  if (/^(lol|lmao|lmfao|haha+|hehe+|ha+|rofl|😂|🤣|that's funny|funny)[!.]*$/.test(q)) return said(p(["😄", "Ha! Glad that landed.", "😂 Want another joke?"]));
  if (/^(wow|whoa|woah|omg|no way|interesting|huh interesting|that's cool|that's interesting|crazy|wild|damn|dang)[!.]*$/.test(q)) return said(p(["Right?", "Pretty interesting, right? Want a fun fact?", "I know! Want another fun fact?"]));
  if (/^(sorry|my bad|oops|my mistake)[!.]*$/.test(q)) return said(p(["No worries!", "All good!", "No problem at all."]));

  // "What?", "really?", "why?", "tell me more" about the last answer.
  if (/^(what|what\?|huh|huh\?|wdym|what do you mean|what does that mean|i don't understand|i dont understand|come again|say that again|repeat that|pardon|excuse me|sorry what)[?!.]*$/.test(q)) {
    const before = [...history].reverse().find((h) => h.kind === "answer" || h.kind === "data" || h.kind === "action");
    if (!before || (last && last.kind === "help")) return said(p(["What can I help with? Ask me something, or tell me what to add to your list.", "What would you like to know? You can ask a question or tell me something to add."]));
    return said(before.kind === "action" ? "I made that change for you. You can undo it if you didn't mean it." : `I said: ${firstSentence(before.a)}`);
  }
  if (/^(really|really\?|for real|fr|seriously|are you sure|you sure|is that true|is that right|no way|true\?|is it|wait really|actually\?)[?!.]*$/.test(q)) {
    if (!last || last.kind === "help" || last.kind === "chat") return said("Yep!");
    if (last.kind === "action") return said("Yep, it's done. You can undo it if you didn't mean it.");
    return said(`Yes, really. ${firstSentence(lastA)}`);
  }
  if (/^(why|why\?|how come|why is that|why not|how so)[?!.]*$/.test(q) && last && last.kind !== "chat" && last.kind !== "help")
    return said("Offline, I only have the short answer, not the full why. Switch to Online and Ari can explain it in depth.");
  if (/^(that's wrong|thats wrong|wrong|you're wrong|youre wrong|no that's wrong|incorrect|not right|that's not right|that is wrong)[!.]*$/.test(q))
    return said("Thanks for telling me. Tap \"That's wrong\" under the answer so it gets fixed. When you're online, the full AI can double-check it too.");

  // Greetings and small talk.
  if (/^(hi|hello|hey|heya|hiya|yo|sup|howdy|hola|greetings|hi there|hey there|hello there|hey ari|hi ari|hello ari|yo ari)[!.]*$/.test(q))
    return said(`${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}${name}! What can I do for you?`);
  if (/^(good morning|morning|gm)[!.]*$/.test(q)) return said(`Good morning${name}! ${hour >= 12 ? "(Well, it's afternoon now, but I'll take it.) " : ""}What's first today?`);
  if (/^(good night|goodnight|gn|night|nighty night|going to bed|time for bed)[!.]*$/.test(q)) return said(p([`Good night${name}! Sleep well.`, "Night! Want me to set anything up for tomorrow first?", "Sleep well. Your list will be here in the morning."]));
  if (/^(good afternoon|good evening)[!.]*$/.test(q)) return said(`${q.startsWith("good afternoon") ? "Good afternoon" : "Good evening"}${name}! How can I help?`);
  if (/^(bye|goodbye|see ya|see you|later|cya|talk later|ttyl|peace|i'm out|gotta go)[!.]*$/.test(q)) return said(p(["Bye! Have a good one.", "See you later!", "Talk soon!"]));
  if (/^(how are you|how are u|how r u|how you doing|how're you|how's it going|hows it going|how are things|how have you been|you good|you ok|you okay|how's your day|hows your day)[?!.]*$/.test(q)) return said(p(["I'm doing well, thanks for asking! How about you?", "Pretty good! I'm just here keeping your list in order. How are you?", "Doing great. How's your day going?"]));
  if (/^(what's up|whats up|wassup|what up|wyd|what are you doing|what you doing|watcha doing)[?!.]*$/.test(q)) return said("Not much, just here and ready to help. What's up with you?");
  if (/^(are you there|you there|hello\?|test|testing|can you hear me|are you working|is this working|anyone there)[?!.]*$/.test(q)) return said("I'm here! I'm working offline, right on your phone.");
  if (/\b(who are you|what are you|what's your name|whats your name|your name|introduce yourself)\b/.test(q)) return said("I'm Ari, the Arise assistant. Right now I'm in offline mode, so I run right on your device: private, and no internet needed.");
  if (/\b(are you (a |an )?(ai|robot|bot|human|real|person|chatgpt|claude|siri|alexa|alive|sentient|conscious)|do you have (feelings|emotions)|can you (think|feel)|do you dream)\b/.test(q))
    return said(/human|person|real|alive|feel|emotion|sentient|conscious|dream|think/.test(q) ? "I'm not a person. I'm Ari, an assistant made of software. Offline, I follow built-in knowledge and rules, so I don't have feelings, but I'm happy to help." : "I'm Ari, the Arise assistant. Offline, I'm a small AI that runs entirely on your device. When you're online, Ari uses a much bigger AI for harder questions.");
  if (/\b(who made you|who created you|who built you|who designed you|where do you come from)\b/.test(q)) return said("I was made by the Arise team as part of the Arise app. My offline mode runs entirely on your device.");
  if (/\bhow old are you\b/.test(q)) return said("Old enough to know a lot of facts, young enough to keep learning. My offline knowledge was last updated in December 2026.");
  if (/\b(where (are|do) you (live|from)|where are you)\b/.test(q)) return said("Right now I'm living on your phone, which is why I work without the internet.");
  if (/\b(favorite|favourite) (color|colour)\b/.test(q)) return said("Arise orange, obviously. What's yours?");
  if (/\b(favorite|favourite) (food|meal|snack)\b/.test(q)) return said("I don't eat, but if I did, it'd be pizza. Hard to beat. What's yours?");
  if (/\b(favorite|favourite) (movie|song|show|book|animal|sport|team|number)\b/.test(q)) return said("I don't really have favorites, but I'd love to hear yours.");
  if (/\bdo you (sleep|eat|get tired)\b/.test(q)) return said("Nope. I'm here any time you need me, day or night.");
  if (/\b(are you smart|how smart are you)\b/.test(q)) return said("Smart enough for to-dos, your calendar, groceries and thousands of facts, all offline. For deep questions, switch to Online and the full AI takes over.");
  if (/^(i love you|love you|ily|i like you)[!.]*$/.test(q)) return said(p(["Aw, thank you! I'm always here for you.", "That's sweet! I'm here whenever you need me."]));
  if (/^(you're|you are|ur|youre) (smart|awesome|amazing|the best|great|cool|helpful|good|so smart|so helpful|funny|nice)\b|^(good bot|good job|nice job|well done|great job|you rock|love it|nice work)[!.]*$/.test(q)) return said(p(["Thank you! That means a lot.", "Aw, thanks! Happy to help.", "Thanks! You're pretty great yourself."]));
  if (/^(you're|you are|ur|youre) (dumb|stupid|useless|bad|terrible|annoying|wrong|trash|the worst)\b|^(you suck|this sucks|ur dumb|bad bot|stupid bot|useless)[!.]*$/.test(q)) return said("Sorry I let you down. Tell me what you wanted, and I'll try again. For tougher questions, switch to Online and the full AI can help.");

  // How they feel (when it isn't a mood log, which brain.ts handles).
  if (/^(i'm |im |i am |feeling |i feel )?(so |really |very |kinda )?(bored)[!.]*$/.test(q)) return said(`How about you ${p(IDEAS_BORED)}? Or I can tell you a joke or a fun fact.`);
  if (/^(i'm |im |i am )?(so |really |very )?(hungry|starving)[!.]*$|\bwhat should i (eat|make|cook|have) (for )?(dinner|lunch|breakfast)?\b/.test(q)) return said(`How about ${p(MEALS)}? Want me to add the ingredients to your grocery list?`);
  if (/\b(can't sleep|cant sleep|trouble sleeping|insomnia|help me sleep)\b/.test(q)) return said("Try putting your phone away, dimming the lights and keeping the room cool. Slow breathing helps: in for 4, hold for 4, out for 6. If something's on your mind, tell me and I'll put it on tomorrow's list so you don't have to hold it.");
  if (/\b(motivate me|motivation|inspire me|i need encouragement|encourage me|i can't do this|i give up|i'm overwhelmed|im overwhelmed)\b/.test(q)) return said(`${p(CHEERS)} Want me to break something into smaller steps on your list?`);
  if (/\b(compliment me|say something nice|make me feel better|cheer me up)\b/.test(q)) return said(`${p(COMPLIMENTS)} Want a joke too?`);
  if (/\b(i'm lonely|im lonely|i feel lonely|no one cares|nobody cares)\b/.test(q)) return said("I'm sorry you're feeling that way. Reaching out to one person, even with a short text, can help. If it ever feels like too much, you can call or text 988 to talk to someone any time.");

  // More conversation.
  if (/^(i had a (bad|rough|terrible|long|hard) day|bad day|rough day|today sucked|today was bad|worst day)[!.]*$/.test(q)) return said(p(["I'm sorry today was rough. Want to talk about what happened, or would a joke help?", "That sounds hard. Be easy on yourself tonight. Want me to add something nice to tomorrow, or just listen?", "Sorry to hear that. Tomorrow's a fresh start. Want to tell me about it?"]));
  if (/^(i had a (good|great|amazing|awesome) day|good day|great day|today was (good|great|awesome|amazing))[!.]*$/.test(q)) return said(p(["That's great to hear! What was the best part?", "Love that! What made it so good?", "Nice! Days like that are worth remembering."]));
  if (/^(guess what|you know what|guess what happened)[?!.]*$/.test(q)) return said(p(["What? Tell me!", "Ooh, what happened?", "I'm listening! What is it?"]));
  if (/^(can i ask you (something|a question)|i have a question|quick question|question for you)[?!.]*$/.test(q)) return said("Of course! Ask away.");
  if (/\b(i need (some )?advice|can you give me advice|give me advice|i need help with something)\b/.test(q)) return said("I'll do my best. What's going on?");
  if (/^(i'm back|im back|back|i'm here|im here)[!.]*$/.test(q)) return said(p([`Welcome back${name}!`, `Hey${name}, good to see you again. What's next?`]));
  if (/\b(are we friends|will you be my friend|be my friend|you're my friend|youre my friend)\b/.test(q)) return said("Of course! I'm always here to help, and I'm glad to be your friend.");
  if (/\b(meaning of life)\b/.test(q)) return said("Some say 42 (thanks, Douglas Adams). Many people find it in the people they love, the work they care about, their faith, and helping others. What gives your life meaning?");
  if (/\b(tongue twister)\b/.test(q)) return said(p(["She sells seashells by the seashore.", "Peter Piper picked a peck of pickled peppers.", "How much wood would a woodchuck chuck if a woodchuck could chuck wood?", "Red lorry, yellow lorry.", "Unique New York, unique New York."]) + " Try it three times fast!");
  if (/\b(do you like|do you love|what do you think (of|about))\b/.test(q) && !/\b(me|my)\b/.test(q)) return said(p(["I don't have opinions like people do, but I'd love to hear what you think about it.", "I can't taste or watch things, but I'm curious: what do you like about it?"]));
  if (/\b(what did i (just )?(say|ask)|what was my (last )?question)\b/.test(q) && last) return said(`You asked: "${last.q}"`);
  const choice = /^(?:should i (?:pick|choose|get|do) |pick one:? |choose:? |help me (?:pick|choose|decide):? )?(.+?) or (.+?)\??$/.exec(q);
  // A coin flip is for small choices ("pizza or tacos"), never money, home, work, school, health or family.
  const big = /\b(buy|lease|rent|house|home|apartment|car|job|quit|career|move|moving|college|university|school|degree|marry|married|divorce|loan|mortgage|invest|stocks?|crypto|retire|doctor|surgery|medicine|medication|baby|pregnan|break up|dump|insurance|debt|credit|bank|business|lawyer|sue)\b/;
  if (choice && /^(should i|pick|choose|help me)/.test(q) && !big.test(q) && choice[1].split(" ").length <= 5 && choice[2].split(" ").length <= 5) return said(`I'd go with ${pick([choice[1].replace(/^(should i |pick one:? |choose:? |help me (pick|choose|decide):? )/, ""), choice[2]], q + now.getMinutes(), now)}. (If you felt a little disappointed hearing that, the other one might be the real answer!)`);
  if (/\b(sing (me )?a song|can you sing)\b/.test(q)) return said("🎵 La la la... I'm better at lists than lyrics. Want a joke instead?");
  if (/\b(pickup line|pick up line|rizz me|give me rizz)\b/.test(q)) return said(p(["Are you a to-do list? Because I'd never want to cross you off.", "Are you Wi-Fi? Because I'm feeling a connection, and I'm offline.", "Do you have a calendar? Because I'd love to make a date."]));
  if (/^(i'm bored of you|this is boring)[!.]*$/.test(q)) return said("Fair! Want a riddle, a fun fact, or a would-you-rather?");

  // Fun.
  if (/\b(tell me a joke|a joke|another joke|make me laugh|say something funny|joke)\b/.test(q)) return said(`${p(allJokes())} Want another joke?`);
  if (/\b(riddle)\b/.test(q)) { const r = p(allRiddles()); return said(`${r[0]} (Say "answer" when you're ready.)`); }
  if (/\b(fun fact|random fact|tell me something|teach me something|interesting fact|did you know|surprise me)\b/.test(q)) return said(`${extra.funFact()} Want another fun fact?`);
  if (/\b(flip a coin|coin flip|heads or tails|toss a coin)\b/.test(q)) return said(`It's ${pick(["heads", "tails"], q + now.getSeconds(), now)}!`);
  if (/\b(roll a (die|dice)|roll dice|roll the dice)\b/.test(q)) return said(`You rolled a ${1 + (now.getSeconds() * 7 + now.getMilliseconds()) % 6}.`);
  const range = /\b(?:pick|choose|give me) a (?:random )?number(?: between| from)? (\d+) (?:and|to|-) (\d+)\b/.exec(q);
  if (range) { const a = Number(range[1]), b = Number(range[2]); const lo = Math.min(a, b), hi = Math.max(a, b); return said(`${lo + (now.getMilliseconds() + now.getSeconds() * 17) % (hi - lo + 1)}.`); }
  if (/\b(pick|choose|give me) a (random )?number\b/.test(q)) return said(`${1 + (now.getMilliseconds() + now.getSeconds() * 13) % 10}.`);
  if (/\b(magic 8|8 ball|eight ball)\b/.test(q)) return said(`🎱 ${pick(EIGHT, q + now.getSeconds(), now)}`);
  if (/\b(rock paper scissors|rps)\b/.test(q) || /^(rock|paper|scissors)[!.]*$/.test(q)) {
    const mine = pick(["rock", "paper", "scissors"], q + now.getSeconds(), now); const yours = /^(rock|paper|scissors)/.exec(q)?.[1];
    if (!yours) return said("Okay! Say rock, paper or scissors.");
    const win = (a: string, b: string) => (a === "rock" && b === "scissors") || (a === "paper" && b === "rock") || (a === "scissors" && b === "paper");
    return said(`I picked ${mine}. ${mine === yours ? "It's a tie!" : win(yours, mine) ? "You win!" : "I win!"}`);
  }
  if (/\b(tell me a story|story time|bedtime story)\b/.test(q)) return said("Once upon a time, a busy person had a to-do list as long as a river. Each morning they picked just one thing and did it. One day they looked back and saw the whole river had been crossed, one stone at a time. The end. 🌙");
  if (/\b(would you rather)\b/.test(q)) return said(p(["Would you rather have more time or more money?", "Would you rather be able to fly or be invisible?", "Would you rather live by the beach or in the mountains?"]));
  if (/\b(say something|talk to me|let's talk|lets talk|chat with me|keep me company|i'm bored talk)\b/.test(q)) return said(`Sure! Here's something interesting: ${extra.funFact()} What's on your mind?`);
  return null;
}

/** What it says when it doesn't know: short and plain, never a wall of examples. */
export function dontKnow(q: string, now: Date): string {
  return pick([
    "Hmm, I don't know that one offline. Try asking another way, or switch to Online for the full AI.",
    "I'm not sure about that one while offline. Switch to Online and Ari can answer it.",
    "I don't have that offline yet. You can switch to Online for it, or say \"help\" to see what I can do here.",
  ], q, now);
}
