// Arise Offline AI: the big news of 2025 and 2026, by month (Dec 24, 2026), checked against year-in-review reporting.
// Offline it can't see today's headlines, so a question about "today's news" says so and offers what it knows.
import { plainWords, addVocab } from "./fuzzy";
import { packNews } from "./pack";

// year | month (1-12) | what happened
const NEWS = `
2025|1|Donald Trump was sworn in for his second term as US president (January 20).
2025|1|Wildfires burned large parts of Los Angeles, including the Palisades and Eaton fires.
2025|2|The Philadelphia Eagles beat the Kansas City Chiefs to win Super Bowl LIX.
2025|4|Pope Francis died on April 21, Easter Monday.
2025|5|Robert Prevost was elected Pope Leo XIV on May 8, the first pope from the United States.
2025|6|The Oklahoma City Thunder won their first NBA championship; the Florida Panthers won the Stanley Cup again.
2025|7|Texas Hill Country floods on July 4 killed more than 130 people.
2025|10|A ceasefire in the Gaza war took effect on October 10.
2025|10|The US federal government shutdown began October 1 and became the longest ever, ending in November.
2025|11|The Los Angeles Dodgers had won the World Series again (beating Toronto in seven games, decided November 1).
2026|1|US forces captured Venezuela's leader Nicolás Maduro in Caracas on January 3 and flew him to New York to face charges.
2026|2|The Seattle Seahawks won Super Bowl LX.
2026|2|The Milan–Cortina Winter Olympics were held in Italy, the first Winter Games officially co-hosted by two cities.
2026|2|Bad Bunny won the Grammy for Album of the Year (February 1), the first mainly Spanish-language album to win.
2026|2|On February 28 US and Israeli strikes on Iran began a war; Iran's supreme leader was killed.
2026|3|One Battle After Another won Best Picture at the Oscars (March 15); Sinners won awards including Best Actor for Michael B. Jordan.
2026|4|NASA's Artemis II flew four astronauts around the Moon, the first crewed lunar flight since 1972.
2026|4|Viktor Orbán lost Hungary's election in a landslide, ending 16 years in power.
2026|5|The WHO declared an Ebola epidemic in Congo and Uganda a public health emergency of international concern.
2026|6|The World Cup began on June 11 in the United States, Canada and Mexico, the first with 48 teams.
2026|7|The United States marked its 250th anniversary on July 4.
2026|7|Spain won the World Cup final on July 19, beating Argentina 1–0 in extra time on a Ferran Torres goal.
2026|11|In the US midterm elections, Democrats won control of Congress.
2026|12|Time named Anthropic's Dario Amodei its Person of the Year.
`.trim().split("\n").map((l) => { const [y, m, what] = l.split("|"); return { y: Number(y), m: Number(m), what }; });

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
addVocab(() => NEWS);
// The built-in news plus any from the server's knowledge pack, oldest first.
const allNews = () => [...NEWS, ...packNews().filter((p) => !NEWS.some((n) => n.what === p.what))].sort((a, b) => a.y - b.y || a.m - b.m);
export const newsCount = () => allNews().length;

export function newsAnswer(q: string, now: Date): string | null {
  const t = plainWords(q).join(" ");
  if (!/\b(news|happened|happening|headlines?|events?|going on)\b/.test(t)) return null;
  if (/\b(today|right now|this morning|tonight|latest|breaking|current)\b/.test(t) && !/\b20[2-9]\d\b/.test(t)) {
    const last = allNews().slice(-3).map((n) => n.what).join(" ");
    return `Offline, I can't see today's headlines; switch to Online for those. The latest I know: ${last}`;
  }
  const y = Number(/\b(20[2-9]\d)\b/.exec(t)?.[1] ?? (/\b(this year)\b/.test(t) ? now.getFullYear() : /\blast year\b/.test(t) ? now.getFullYear() - 1 : NaN));
  if (!Number.isFinite(y) || !allNews().some((n) => n.y === y)) return null;
  const mi = MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`).test(t));
  const hits = allNews().filter((n) => n.y === y && (mi < 0 || n.m === mi + 1));
  if (!hits.length) return mi >= 0 ? `I don't have big news saved for ${MONTHS[mi][0].toUpperCase() + MONTHS[mi].slice(1)} ${y}. Switch to Online for more.` : null;
  if (mi < 0 && !/\b(biggest|big|major|top|main)\b/.test(t) && !/\bwhat happened in\b/.test(t)) return null;
  return `${mi >= 0 ? `${MONTHS[mi][0].toUpperCase() + MONTHS[mi].slice(1)} ${y}` : `Big news of ${y}`}:\n${hits.map((n) => `• ${n.what}`).join("\n")}`;
}
