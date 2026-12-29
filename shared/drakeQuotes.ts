// Drake Quotes (Dec 28, 2026; the owner's pick of the prototypes, "3B · Quiet list"): things Drake has said in
// interviews, speeches and posts, each with where and when, sorted by topic, with the lesson in it written fresh;
// how he came up, in moments; your own quotes; and a quote on your phone every morning (client/src/lib/drakeNotify.ts).
//
// No song lyrics: they are his songwriters' and labels' work, so the plugin quotes only what he said outside his songs,
// and names a song only to say what it was about. Each quote here was checked against the interview, speech or post
// it came from (or a news report quoting it) on Dec 28, 2026. People add their own with "Add a quote".
// Not affiliated with or endorsed by Drake.

export type DrakeTopic = "work" | "comebacks" | "loyalty" | "business" | "critics" | "yourself" | "roots";
export const DRAKE_TOPICS: { id: DrakeTopic; name: string; line: string }[] = [
  { id: "work", name: "Work ethic", line: "How he outworks everyone" },
  { id: "comebacks", name: "Comebacks", line: "Losing, then coming back" },
  { id: "loyalty", name: "Loyalty", line: "His circle, and who he keeps" },
  { id: "business", name: "Business", line: "Owning the thing, not just the job" },
  { id: "critics", name: "Critics", line: "Awards, magazines and doubters" },
  { id: "yourself", name: "Being yourself", line: "Open, honest and on purpose" },
  { id: "roots", name: "Where he came from", line: "Toronto, his mom and Degrassi" },
];

export type DrakeQuote = { id: string; text: string; source: string; year: number; topic: DrakeTopic; lesson: string };

export const DRAKE_QUOTES: DrakeQuote[] = [
  { id: "q-grammy-sport", year: 2019, topic: "critics", source: "Grammy acceptance speech, Best Rap Song", text: "We play in an opinion-based sport, not a factual-based sport.",
    lesson: "Awards are someone's opinion. Don't let a panel decide whether your work counted." },
  { id: "q-grammy-won", year: 2019, topic: "critics", source: "Grammy acceptance speech, Best Rap Song", text: "You've already won if you have people who are singing your songs word for word, if you're a hero in your hometown.",
    lesson: "Measure yourself by the people your work reaches, not by the trophy." },
  { id: "q-grammy-rain", year: 2019, topic: "critics", source: "Grammy acceptance speech, Best Rap Song", text: "If there's people who have regular jobs who are coming out in the rain and snow, spending money to buy tickets to your shows, you don't need this right here. You already won.",
    lesson: "When people give up their time and money for what you make, that's the real verdict." },
  { id: "q-calculated", year: 2012, topic: "yourself", source: "GQ", text: "I've never been reckless, it's always calculated. I'm mischievous, but I'm calculated.",
    lesson: "Confidence looks spontaneous from the outside. Behind it is planning: he picks his moments." },
  { id: "q-poet", year: 2011, topic: "yourself", source: "GQ, as reported by Complex", text: "I just want to be remembered as a poet that was open and honest because I wake up every morning and I'm me.",
    lesson: "He made being open his signature at a time when rap rewarded the opposite. Being yourself can be the edge." },
  { id: "q-honest", year: 2013, topic: "yourself", source: "Interview on Nothing Was the Same", text: "I'm very excited, my life is constantly exciting, it's not some sad depressing story.",
    lesson: "People read your work and decide your mood for you. You get to say what your story is." },
  { id: "q-buttons", year: 2010, topic: "loyalty", source: "AllHipHop interview", text: "My biggest thing was I don't like when you talk about people I love. People that I know for a fact are working very hard and are very respectful people. I don't like that. That pushes my buttons more than anything you can say about me.",
    lesson: "He could take shots himself. What he wouldn't let slide was people coming at his circle." },
  { id: "q-proud", year: 2011, topic: "loyalty", source: "Complex cover story", text: "I've witnessed artists just be demanding and controlling for the sake of their own ego. It's got nothing to do with that man. It's just that I'm proud of these guys man. They're doing good work.",
    lesson: "Being particular about the work isn't ego when it's for the people building it with you." },
  { id: "q-friends", year: 2013, topic: "loyalty", source: "Interview on Nothing Was the Same", text: "I'm 26, working as hard as I possibly can with my friends, that I grew up with, making my family happy.",
    lesson: "He built the biggest career in rap with the same people from before. Who you grow with matters." },
  { id: "q-bone", year: 2011, topic: "business", source: "Twitter, Nov 2, 2011", text: "Throw 'em a bone and they want a steak.",
    lesson: "Give an inch and some people will expect a mile. Decide what you give before you're asked." },
  { id: "q-spark", year: 2015, topic: "business", source: "The FADER cover story", text: "I need, sometimes, individuals to spark an idea so that I can take off running.",
    lesson: "Nobody makes it alone. He was open about leaning on collaborators, and kept the final say." },
  { id: "q-intune", year: 2015, topic: "business", source: "The FADER cover story", text: "I know everything that's being said about you. I know everything that's being said about me. I'm very in tune with this life.",
    lesson: "Pay attention to your field. Knowing the room is half of moving in it." },
  { id: "q-air-mattress", year: 2013, topic: "work", source: "Rolling Stone", text: "I'm literally sleeping in the studio on an air mattress. We're working 24-hour days to make sure the story is done, front to back.",
    lesson: "Even after two number-one albums he worked like he had something to prove." },
  { id: "q-wayne", year: 2013, topic: "work", source: "XXL cover story outtakes", text: "I'm very present in the rap game even when I'm working on an album. That's what my work ethic is about. I get that from Wayne, I think.",
    lesson: "Don't disappear while you build the big thing. Keep showing up." },
  { id: "q-bar", year: 2013, topic: "work", source: "GQ cover story", text: "While I'm here, I'm gonna keep pushing that bar higher and higher up and make you really work for it.",
    lesson: "Set the standard so high that the people chasing you have to grow to reach it." },
  { id: "q-juice", year: 2013, topic: "work", source: "CBC's Q with Jian Ghomeshi", text: "Everybody wants to be the guy with the juice, everybody wants to be the best.",
    lesson: "Wanting to be the best is normal. Doing the work every day is what's rare." },
  { id: "q-weighing", year: 2015, topic: "comebacks", source: "The FADER cover story, on the Meek Mill feud", text: "It was weighing heavy on me.",
    lesson: "Even the people who look untouchable feel it. Admitting that is how you get through it." },
  { id: "q-intact", year: 2019, topic: "comebacks", source: "Rap Radar podcast", text: "I'm just happy that I'm still intact.",
    lesson: "After ten years of fame and two public battles, staying whole was the win he named." },
  { id: "q-learn", year: 2014, topic: "comebacks", source: "Statement after Rolling Stone took him off its cover", text: "I respect Rolling Stone for being willing to give a kid from Toronto a shot at the cover. I guess this is a day to learn and grow.",
    lesson: "He was furious the day before. The next day he took the lesson and moved on." },
  { id: "q-karma", year: 2025, topic: "comebacks", source: "On stage in Amsterdam, $ome $pecial $hows 4 U tour", text: "My karma is straight.",
    lesson: "A year after the hardest loss of his career, he put his staying power down to how he treats people." },
  { id: "q-conversation", year: 2025, topic: "comebacks", source: "On stage in Australia, about Iceman", text: "A one-on-one conversation with y'all that you need to hear.",
    lesson: "He didn't rush an answer. He took his time and promised something worth waiting for." },
  { id: "q-kanye", year: 2014, topic: "critics", source: "Rolling Stone", text: "Kanye's the reason I'm here. I love everything about that guy.",
    lesson: "You can disagree with someone's work and still give them their credit." },
  { id: "q-basement", year: 2013, topic: "roots", source: "CBC's Q with Jian Ghomeshi", text: "We rented someone's basement and the first floor. I didn't have some mansion, I grew up with a mother that was deep in debt because she wanted the best for her family.",
    lesson: "The story people tell about you isn't always the true one. Know yours." },
  { id: "q-broke", year: 2011, topic: "roots", source: "Complex", text: "My mother was very sick. We were very poor, like broke.",
    lesson: "While he was on TV every week, he was holding his home together." },
  { id: "q-canadian-tv", year: 2011, topic: "roots", source: "Complex", text: "The only money I had coming in was off of Canadian TV, which isn't that much money when you break it down.",
    lesson: "A day job that pays the bills while you build the dream is a strategy, not a detour." },
  { id: "q-degrassi", year: 2013, topic: "roots", source: "Interview on Nothing Was the Same", text: "I think I started to find myself when I got on Degrassi.",
    lesson: "The thing people tease you about can be the place you found yourself." },
  { id: "q-area-code", year: 2013, topic: "roots", source: "CBC's Q with Jian Ghomeshi", text: "I always knew there were things here that the world would catch on to. Even the area code always looked cool to me.",
    lesson: "He bet on his city before anyone else did, and made the world care about it." },
  { id: "q-toronto", year: 2010, topic: "roots", source: "Maclean's", text: "I feel like in Toronto, from a rap standpoint, or even from being a young, black kid, I'm the only one to achieve this level of success.",
    lesson: "Being first means nobody can show you the way. You find it, then you leave the door open." },
];

/** How he came up, in moments: facts in fresh words, with the lesson in each. */
export type DrakeMoment = { id: string; year: string; title: string; what: string; lesson: string };
export const DRAKE_STORY: DrakeMoment[] = [
  { id: "m-born", year: "1986", title: "Toronto", what: "Born Aubrey Drake Graham. His parents split when he was five, and he grows up with his mom, first on Weston Road, then renting part of a house in Forest Hill.", lesson: "Where you start doesn't decide where you end up." },
  { id: "m-degrassi", year: "2001", title: "Degrassi", what: "Lands the part of Jimmy Brooks on Degrassi: The Next Generation. For eight years the show pays the bills while his mom is sick.", lesson: "A day job doesn't cancel the dream." },
  { id: "m-mixtape", year: "2009", title: "So Far Gone", what: "A free mixtape takes off and leads to his deal with Lil Wayne's Young Money.", lesson: "Give away your best work to get in the room." },
  { id: "m-number-one", year: "2010", title: "Thank Me Later", what: "His first album opens at number one. Take Care follows in 2011.", lesson: "When the door opens, walk in ready." },
  { id: "m-ovo", year: "2012", title: "OVO", what: "With Oliver El-Khatib and producer 40, the friends from before, he builds OVO into a label and a brand.", lesson: "Own the thing, not just the job." },
  { id: "m-meek", year: "2015", title: "The Meek Mill feud", what: "Accused of using a ghostwriter, he answers with songs and comes out on top.", lesson: "Answer with the work." },
  { id: "m-pusha", year: "2018", title: "The Pusha T loss", what: "A diss reveals he has a son. He later says Pusha T won that round.", lesson: "Tell your own story before someone else does." },
  { id: "m-grammys", year: "2019", title: "The Grammy speech", what: "Winning Best Rap Song, he tells young artists the award isn't the point. The broadcast cuts away mid-speech.", lesson: "Know what really counts as winning." },
  { id: "m-kendrick", year: "2024", title: "The Kendrick loss", what: "A long rivalry with Kendrick Lamar becomes the most watched rap battle in years. Most critics call it for Kendrick.", lesson: "Losing in public isn't the end of the story." },
  { id: "m-quiet", year: "2025", title: "Quiet, then back", what: "He takes his label, Universal, to court, puts out a joint album with PartyNextDoor and starts teasing Iceman.", lesson: "Take the hit, then pick your timing." },
  { id: "m-iceman", year: "2026", title: "Iceman", what: "Iceman arrives with two more albums at once, answering the feud and everything after it.", lesson: "Come back on your own terms." },
];

export type OwnQuote = { id: string; text: string; source: string; topic: DrakeTopic | ""; at: string };
export type DrakeNotify = { on: boolean; hour: number; topic: DrakeTopic | "all" };
export type DrakeData = { saved: string[]; own: OwnQuote[]; notify: DrakeNotify };
export const NOTIFY_HOURS = [7, 8, 9, 12] as const;

export const emptyDrake = (): DrakeData => ({ saved: [], own: [], notify: { on: false, hour: 8, topic: "all" } });
const isTopic = (x: unknown): x is DrakeTopic => DRAKE_TOPICS.some((t) => t.id === x);
const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/** What's saved for the person, cleaned: unknown ids, empty quotes and odd settings dropped. */
export function cleanDrake(raw: unknown): DrakeData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ids = new Set(DRAKE_QUOTES.map((q) => q.id));
  const own: OwnQuote[] = (Array.isArray(r.own) ? r.own : []).slice(0, 500).map((o) => {
    const x = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
    return { id: str(x.id, 60), text: str(x.text, 600), source: str(x.source, 120), topic: isTopic(x.topic) ? x.topic : "", at: str(x.at, 40) } as OwnQuote;
  }).filter((o) => o.id && o.text);
  own.forEach((o) => ids.add(o.id));
  const saved = Array.from(new Set((Array.isArray(r.saved) ? r.saved : []).filter((x): x is string => typeof x === "string" && ids.has(x))));
  const n = (r.notify && typeof r.notify === "object" ? r.notify : {}) as Record<string, unknown>;
  const hour = typeof n.hour === "number" && Number.isInteger(n.hour) && n.hour >= 0 && n.hour <= 23 ? n.hour : 8;
  return { saved, own, notify: { on: n.on === true, hour, topic: isTopic(n.topic) ? n.topic : "all" } };
}

/** Every quote: his, then the person's own. */
export function allQuotes(d: DrakeData): (DrakeQuote & { own?: boolean })[] {
  return [...DRAKE_QUOTES, ...d.own.map((o) => ({ id: o.id, text: o.text, source: o.source || "Added by you", year: 0, topic: (o.topic || "yourself") as DrakeTopic, lesson: "", own: true }))];
}
export const quotesIn = (topic: DrakeTopic) => DRAKE_QUOTES.filter((q) => q.topic === topic);
export const topicCount = (topic: DrakeTopic) => quotesIn(topic).length;

/** A day's number (days since 2000-01-01), so every phone shows the same quote on the same day. */
function dayNumber(day: string): number { const [y, m, d] = day.split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) - 10_957; }
/** The quote of a day, from one topic or all, going through them in a shuffled order that repeats. */
export function quoteOfDay(day: string, topic: DrakeTopic | "all" = "all"): DrakeQuote {
  const pool = topic === "all" ? DRAKE_QUOTES : quotesIn(topic);
  const list = pool.length ? pool : DRAKE_QUOTES;
  // A step that shares no factor with the list's length, so every quote comes round before any repeats.
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let step = 11; while (list.length > 1 && gcd(step, list.length) !== 1) step++;
  const n = ((dayNumber(day) * step + 3) % list.length + list.length) % list.length;
  return list[n];
}
export const fromLabel = (q: DrakeQuote) => (q.year ? `${q.source}, ${q.year}` : q.source);

/** Search his quotes, the moments and your own. */
export function searchDrake(d: DrakeData, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return { quotes: [], moments: [] };
  const hit = (...xs: (string | number)[]) => xs.some((x) => String(x).toLowerCase().includes(s));
  return {
    quotes: allQuotes(d).filter((x) => hit(x.text, x.source, x.year || "", x.lesson, DRAKE_TOPICS.find((t) => t.id === x.topic)?.name ?? "")),
    moments: DRAKE_STORY.filter((m) => hit(m.year, m.title, m.what, m.lesson)),
  };
}

export const toggleSaved = (d: DrakeData, id: string): DrakeData => ({ ...d, saved: d.saved.includes(id) ? d.saved.filter((x) => x !== id) : [id, ...d.saved] });
export function addOwn(d: DrakeData, q: { id: string; text: string; source: string; topic: DrakeTopic | "" }, at: string): DrakeData {
  const text = q.text.trim().slice(0, 600);
  if (!text) return d;
  return { ...d, own: [{ id: q.id, text, source: q.source.trim().slice(0, 120), topic: q.topic, at }, ...d.own] };
}
export const removeOwn = (d: DrakeData, id: string): DrakeData => ({ ...d, own: d.own.filter((o) => o.id !== id), saved: d.saved.filter((x) => x !== id) });

/** "8:00 AM", "12:00 PM". */
export const hourLabel = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;
export const hourShort = (h: number) => (h === 12 ? "Noon" : `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`);

/** The next week of morning notifications: one quote a day at the chosen hour, starting today if it's still ahead. */
export function planDrakeNotifications(n: DrakeNotify, now: Date, days = 7): { at: Date; day: string; quote: DrakeQuote; title: string; body: string }[] {
  if (!n.on) return [];
  const out: { at: Date; day: string; quote: DrakeQuote; title: string; body: string }[] = [];
  for (let i = 0; out.length < days && i < days + 1; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, n.hour, 0, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    const day = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
    const quote = quoteOfDay(day, n.topic);
    const body = `“${quote.text.length > 150 ? `${quote.text.slice(0, 147).trimEnd()}…` : quote.text}” ${fromLabel(quote)}. Tap for the lesson.`;
    out.push({ at, day, quote, title: "Drake Quotes", body });
  }
  return out;
}
