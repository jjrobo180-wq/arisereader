// Knowledge batch 84 for Arise Offline AI (Dec 25, 2026), sent from the server: fun facts about the planets, the
// Moon, space, the ocean and the human body (questions with "sun" or "sleep" go to the app's sunrise times and sleep log). Probed first: "fun facts about the moon", "Mars", "space", "the
// ocean" and "the human body" weren't known. Rows: "topic|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

export const FACTS = `
moon|the moon,earths moon|Fun facts about the Moon: it's slowly drifting away from Earth, about 3.8 cm (1.5 in) a year; it always shows us the same face because it spins once for each orbit; footprints left by Apollo astronauts can last millions of years, since there's no wind; and 12 people have walked on it, all between 1969 and 1972.
mars|planet mars,red planet|Fun facts about Mars: it's red because its soil is full of rusty iron oxide; it has Olympus Mons, the tallest volcano in the solar system, about 22 km (14 miles) high; a Martian day is about 24 hours 37 minutes; and it has two small moons, Phobos and Deimos.
jupiter|planet jupiter|Fun facts about Jupiter: it's so big that all the other planets could fit inside it; its Great Red Spot is a storm wider than Earth that has raged for centuries; it has the shortest day of any planet, under 10 hours; and it has dozens of moons, including Ganymede, the largest moon in the solar system.
saturn|planet saturn|Fun facts about Saturn: it's less dense than water, so it would float in a big enough bathtub; its rings are mostly chunks of ice, some as small as dust and some as big as houses; and it has the most known moons of any planet, including Titan, which has lakes of liquid methane.
mercury|planet mercury|Fun facts about Mercury: it's the smallest planet and the closest to the Sun; a year there lasts just 88 Earth days; it has almost no air, so temperatures swing from about 430°C (800°F) in the day to −180°C (−290°F) at night; and it has ice in craters that never see sunlight.
venus|planet venus|Fun facts about Venus: it's the hottest planet, about 465°C (870°F), hotter than Mercury, because its thick air traps heat; it spins backward compared with most planets, so the Sun rises in the west; and its day is longer than its year.
uranus|planet uranus|Fun facts about Uranus: it spins on its side, tilted about 98 degrees, probably after a giant collision long ago; so each pole gets about 42 years of sunlight and then 42 years of darkness; and it was the first planet discovered with a telescope, by William Herschel in 1781.
neptune|planet neptune|Fun facts about Neptune: it has the fastest winds in the solar system, over 2,000 km/h (1,200 mph); it was found in 1846 by math, predicted from Uranus's wobbles before anyone saw it; and one Neptune year lasts about 165 Earth years.
pluto|dwarf planet pluto|Fun facts about Pluto: it was called the ninth planet from its discovery in 1930 until 2006, when it was reclassified as a dwarf planet; it's smaller than Earth's Moon; it has a heart-shaped plain of nitrogen ice; and NASA's New Horizons flew past it in 2015.
earth|planet earth,our planet|Fun facts about Earth: it's the only known planet with life and liquid water on its surface; it isn't a perfect sphere but bulges at the equator; a day is slowly getting longer as the Moon's pull slows its spin; and it travels around the Sun at about 107,000 km/h (67,000 mph).
space|outer space|Fun facts about space: it's completely silent, since sound needs air to travel; astronauts can grow up to about 5 cm (2 in) taller in orbit as their spines stretch; there may be more stars in the universe than grains of sand on all of Earth's beaches; and a teaspoon of a neutron star would weigh billions of tons.
ocean|the ocean,oceans|Fun facts about the ocean: it covers about 71% of Earth and holds about 97% of its water; more than 80% of it is unmapped in detail and unexplored; ocean plants like phytoplankton make about half the oxygen we breathe; and its deepest point, the Challenger Deep, is about 11 km (7 miles) down.
human body|the human body,body|Fun facts about the human body: an adult has 206 bones, but a baby is born with about 300 that fuse together; your stomach gets a new lining every few days; all your blood vessels laid end to end would stretch tens of thousands of miles; and you're about a centimeter taller in the morning than at night.
brain|the brain,human brain|Fun facts about the brain: it's about 2% of your body weight but uses about 20% of its energy; it has about 86 billion neurons; it can't feel pain itself, so some brain surgery is done while patients are awake; and it's about 75% water.
heart|the heart,human heart|Fun facts about the heart: it beats about 100,000 times a day and more than 2.5 billion times in a lifetime; it pumps about 7,500 liters (2,000 gallons) of blood a day; it's about the size of your fist; and it has its own electrical system, so it can beat for a while outside the body.
eyes|the eyes,human eye|Fun facts about the eyes: you blink about 15 to 20 times a minute; the eye can tell apart about a million colors; your brain flips the upside-down image your eyes see; and the muscles that move the eyes are the most active muscles in the body.
skin|the skin,human skin|Fun facts about skin: it's the body's largest organ, about 2 square meters (22 square feet) in an adult; you shed about 30,000 to 40,000 dead skin cells every minute, and some household dust is made of them; and its outer layer replaces itself about every month.
blood|human blood|Fun facts about blood: an adult has about 5 liters (1.3 gallons); a red blood cell travels around the whole body in under a minute; your body makes about 2 to 3 million new red blood cells every second; and blood is red because of iron in hemoglobin.
teeth|human teeth,tooth|Fun facts about teeth: enamel is the hardest substance in the body; adults usually have 32 teeth including wisdom teeth, and children have 20 baby teeth; your teeth are as unique as fingerprints; and teeth can't repair themselves the way bones can.
`;

const FUN_ASKS = (n: string) => [`fun|interesting|cool|surprising|random facts|fact|trivia ${n}`, `tell something interesting|cool ${n}`, `${n} fun|interesting|cool facts|fact|trivia`];
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** The Q&A lines for batch 84. */
export function batch84Lines(): string {
  return table(FACTS).flatMap(([n, alts, a]) => packLines([n, ...alts.split(",").filter(Boolean)].flatMap((x) => FUN_ASKS(x).flatMap((k) => spelled(k, "x y"))), a)).join("\n");
}
export const BATCH84 = { FACTS: table(FACTS) };
export const batch84Count = () => BATCH84.FACTS.length;
