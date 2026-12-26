// Knowledge batch 91 for Arise Offline AI (Dec 25, 2026), sent from the server: fun facts about popular sports and
// games, so a conversation can keep going after "what is basketball" ("fun facts about basketball", "tell me
// something interesting about chess"). (Swimming and running are left out: the app logs them as exercise.) Rows: "sport|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

export const SPORT_FACTS = `
soccer|football soccer|Fun facts about soccer: it's the world's most popular sport, with billions of fans; a pro player can run about 10 to 13 km (6 to 8 miles) in a match; the World Cup trophy has been won by only a handful of countries; and the modern rules were written in England in 1863.
basketball|hoops|Fun facts about basketball: James Naismith invented it in 1891 in Springfield, Massachusetts, using peach baskets as hoops; at first, someone had to climb a ladder to get the ball out after each basket; dribbling wasn't part of the original rules; and the NBA was founded in 1946.
baseball|baseball game|Fun facts about baseball: a Major League ball has 108 double stitches; umpires rub new balls with special mud from New Jersey to take off the shine; the seventh-inning stretch is a long tradition; and the longest professional game lasted 33 innings, in 1981.
american football|nfl,football|Fun facts about American football: it grew out of rugby and soccer in the late 1800s; footballs are often called "pigskins," though they're made of cowhide; the Super Bowl is one of the most-watched TV events in the US each year; and NFL referees' penalty flags used to be white, now they're yellow.
tennis|tennis game|Fun facts about tennis: "love" for zero may come from the French "l'œuf," meaning "the egg," for its shape; Wimbledon, first played in 1877, is the oldest tennis tournament; players there must wear almost all white; and the longest match ever, at Wimbledon in 2010, lasted 11 hours 5 minutes over three days.
golf|golfing|Fun facts about golf: it developed in Scotland in the 1400s; a golf ball has about 300 to 500 dimples to help it fly farther; astronaut Alan Shepard hit golf balls on the Moon in 1971; and the odds of a hole in one for an average golfer are about 12,500 to 1.
olympics|olympic games,the olympics|Fun facts about the Olympics: the ancient Games began in Olympia, Greece, in 776 BC; the modern Games started in Athens in 1896; the five rings stand for five regions of the world; and gold medals today are mostly silver, covered in a thin layer of gold.
hockey|ice hockey|Fun facts about ice hockey: hockey pucks are frozen before games so they bounce less; the Stanley Cup has the names of winning players engraved on it, and each player gets to spend a day with it; and the modern game developed in Canada in the 1800s.
chess|chess game|Fun facts about chess: it began in India around the 500s as a game called chaturanga; there are more possible chess games than atoms in the observable universe; the word "checkmate" comes from Persian for "the king is helpless"; and a computer, Deep Blue, beat world champion Garry Kasparov in 1997.
skateboarding|skateboards|Fun facts about skateboarding: it began with California surfers in the 1950s, who wanted to "surf" on land; the ollie, a jump without using hands, was invented by Alan Gelfand in the 1970s; and it became an Olympic sport at the Tokyo 2020 Games.
`;

const FUN_ASKS = (n: string) => [`fun|interesting|cool|surprising|random facts|fact|trivia ${n}`, `tell something interesting|cool ${n}`, `${n} fun|interesting|cool facts|fact|trivia`];
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** The Q&A lines for batch 91. */
export function batch91Lines(): string {
  return table(SPORT_FACTS).flatMap(([n, alts, a]) => packLines([n, ...alts.split(",").filter(Boolean)].flatMap((x) => FUN_ASKS(x).flatMap((k) => spelled(k, "x y"))), a)).join("\n");
}
export const BATCH91 = { SPORT_FACTS: table(SPORT_FACTS) };
export const batch91Count = () => BATCH91.SPORT_FACTS.length;
