// Arise Offline AI: stars, constellations, moons and space missions (Dec 24, 2026).
// "what is Sirius", "how far is Betelgeuse", "what is Orion", "how many moons does Saturn have", "what is Titan".
import { findEntity, plainWords, addVocab } from "./fuzzy";

// star | constellation | how far (light-years) | what it is
const STARS = `
Sirius|Canis Major|8.6|the brightest star in the night sky, a white star about twice the Sun's mass, with a white dwarf partner
Canopus|Carina|310|the second-brightest star in the night sky, a white giant
Alpha Centauri|Centaurus|4.37|the nearest star system to the Sun: Alpha Centauri A and B, plus Proxima Centauri at 4.24 light-years
Proxima Centauri|Centaurus|4.24|the closest star to the Sun, a small red dwarf with at least two planets
Arcturus|Boötes|37|an orange giant and the brightest star in the northern sky
Vega|Lyra|25|a bright white star, part of the Summer Triangle; it was the North Star about 12,000 years ago
Capella|Auriga|43|a yellow star system made of two giant stars
Rigel|Orion|about 860|a blue supergiant at Orion's foot
Procyon|Canis Minor|11.5|a white star with a white dwarf companion
Betelgeuse|Orion|about 550|a red supergiant at Orion's shoulder that will one day explode as a supernova
Achernar|Eridanus|139|a blue star that spins so fast it's flattened
Altair|Aquila|16.7|a white star that spins very fast, part of the Summer Triangle
Aldebaran|Taurus|65|an orange giant, the "eye" of the bull
Antares|Scorpius|about 550|a red supergiant, the "heart" of the scorpion
Spica|Virgo|250|a pair of hot blue stars orbiting each other
Pollux|Gemini|34|an orange giant with a known planet
Castor|Gemini|51|a system of six stars that looks like one
Fomalhaut|Piscis Austrinus|25|a white star with a ring of dust around it
Deneb|Cygnus|about 2,600|a very bright white supergiant, part of the Summer Triangle
Regulus|Leo|79|a fast-spinning blue-white star, the heart of the lion
Polaris|Ursa Minor|about 430|the North Star, a yellow supergiant almost directly above Earth's North Pole
Mizar|Ursa Major|83|the middle star of the Big Dipper's handle, famous for its partner Alcor
Algol|Perseus|90|the "Demon Star," which dims every 2.9 days when its partner passes in front
Bellatrix|Orion|250|a blue giant at Orion's other shoulder
Mintaka|Orion|about 1,200|the westernmost star of Orion's Belt
Alnilam|Orion|about 2,000|the middle star of Orion's Belt
Alnitak|Orion|about 1,260|the easternmost star of Orion's Belt
Barnard's Star|Ophiuchus|6|a red dwarf that moves across the sky faster than any other star
Tau Ceti|Cetus|12|a Sun-like star often studied in the search for life
VY Canis Majoris|Canis Major|about 3,900|one of the largest stars known, a red hypergiant
UY Scuti|Scutum|about 5,100|one of the largest stars known by size
Eta Carinae|Carina|about 7,500|a huge, unstable star system that may explode as a supernova
Rigil Kentaurus|Centaurus|4.37|another name for Alpha Centauri A
TRAPPIST-1|Aquarius|40|a cool red dwarf with seven Earth-sized planets
`.trim().split("\n").map((l) => { const [name, con, ly, what] = l.split("|"); return { name, con, ly, what }; });

// constellation | what it shows | best-known stars
const CONSTELLATIONS = `
Orion|the hunter|Betelgeuse, Rigel and the three stars of Orion's Belt
Ursa Major|the great bear; its seven brightest stars form the Big Dipper|Dubhe, Merak and Mizar
Ursa Minor|the little bear, with the Little Dipper|Polaris, the North Star
Cassiopeia|a queen on her throne, shaped like a W|Schedar and Caph
Scorpius|the scorpion|Antares
Leo|the lion|Regulus and Denebola
Taurus|the bull|Aldebaran, plus the Pleiades and Hyades star clusters
Gemini|the twins|Castor and Pollux
Cygnus|the swan, also called the Northern Cross|Deneb
Lyra|the lyre (a harp)|Vega
Aquila|the eagle|Altair
Canis Major|the great dog|Sirius, the brightest star
Canis Minor|the little dog|Procyon
Centaurus|the centaur|Alpha Centauri
Crux|the Southern Cross, the smallest of the 88 constellations|Acrux and Gacrux
Andromeda|a princess chained to a rock|Alpheratz, plus the Andromeda Galaxy
Perseus|the hero who saved Andromeda|Mirfak and Algol
Pegasus|the winged horse, with the Great Square|Markab and Enif
Hydra|a sea serpent, the largest constellation|Alphard
Virgo|the maiden, the second-largest constellation|Spica
Sagittarius|the archer; its brightest stars form a "teapot" and it points toward the center of the Milky Way|Kaus Australis
Capricornus|the sea goat|Deneb Algedi
Aquarius|the water bearer|Sadalsuud and Sadalmelik
Pisces|two fish|Alpherg
Aries|the ram|Hamal
Cancer|the crab|the Beehive Cluster
Libra|the scales|Zubeneschamali and Zubenelgenubi
Boötes|the herdsman|Arcturus
Draco|the dragon|Thuban, the North Star about 4,700 years ago
Auriga|the charioteer|Capella
Carina|the keel of a ship|Canopus
Ophiuchus|the serpent bearer|Rasalhague
Hercules|the hero|Kornephoros, plus the Great Globular Cluster (M13)
Corona Borealis|the northern crown|Alphecca
Delphinus|the dolphin|Rotanev and Sualocin
`.trim().split("\n").map((l) => { const [name, shows, stars] = l.split("|"); return { name, shows, stars }; });

// moon | planet | what it is
const MOONS = `
Moon|Earth|Earth's only natural moon, about 238,900 miles (384,400 km) away and about a quarter of Earth's width
Phobos|Mars|the bigger of Mars's two small moons; it's slowly spiraling in and will break apart in about 50 million years
Deimos|Mars|the smaller of Mars's two moons, only about 7.5 miles (12 km) across
Io|Jupiter|the most volcanic place in the solar system
Europa|Jupiter|an icy moon with a salty ocean under its crust, one of the best places to look for life
Ganymede|Jupiter|the largest moon in the solar system, bigger than the planet Mercury
Callisto|Jupiter|a heavily cratered, icy moon, the third-largest in the solar system
Titan|Saturn|Saturn's largest moon, with a thick atmosphere and lakes of liquid methane; NASA's Dragonfly mission is planned to reach it in 2034
Enceladus|Saturn|a small icy moon that sprays water from an ocean under its crust
Mimas|Saturn|a small moon with a giant crater that makes it look like the Death Star
Iapetus|Saturn|a moon with one bright side and one dark side
Rhea|Saturn|Saturn's second-largest moon
Miranda|Uranus|a small moon with huge cliffs, including Verona Rupes, the tallest known cliff
Titania|Uranus|the largest moon of Uranus
Oberon|Uranus|the second-largest moon of Uranus
Triton|Neptune|Neptune's largest moon; it orbits backward and has nitrogen geysers
Charon|Pluto|Pluto's largest moon, about half Pluto's size
`.trim().split("\n").map((l) => { const [name, planet, what] = l.split("|"); return { name, planet, what }; });

// mission | year | what it did
const MISSIONS = `
Sputnik 1|1957|the first satellite, launched by the Soviet Union on October 4, 1957
Vostok 1|1961|carried Yuri Gagarin, the first person in space, on April 12, 1961
Freedom 7|1961|carried Alan Shepard, the first American in space, on May 5, 1961
Friendship 7|1962|carried John Glenn, the first American to orbit Earth
Apollo 8|1968|the first crewed flight around the Moon, in December 1968
Apollo 11|1969|landed Neil Armstrong and Buzz Aldrin on the Moon on July 20, 1969, with Michael Collins in orbit
Apollo 13|1970|a Moon mission that had to turn back after an oxygen tank exploded; the crew returned safely
Apollo 17|1972|the last time people walked on the Moon, in December 1972
Voyager 1|1977|a probe launched in 1977 that became the first human-made object in interstellar space (2012)
Voyager 2|1977|the only probe to visit Uranus and Neptune
Hubble Space Telescope|1990|a space telescope launched in 1990 that has taken famous pictures of galaxies and nebulas
International Space Station|1998|a space station built from 1998; people have lived aboard continuously since November 2000
Mars Pathfinder|1997|landed the first Mars rover, Sojourner
Spirit and Opportunity|2004|two Mars rovers; Opportunity worked for almost 15 years
Curiosity|2012|a car-sized Mars rover that landed in Gale Crater in 2012
Perseverance|2021|a Mars rover that landed in Jezero Crater in 2021, carrying the Ingenuity helicopter
New Horizons|2015|flew past Pluto in July 2015, sending the first close-up pictures
Cassini|2004|studied Saturn from 2004 until it dove into the planet in 2017
Juno|2016|a spacecraft orbiting Jupiter since 2016
James Webb Space Telescope|2021|the largest space telescope, launched December 25, 2021, which sees in infrared
Artemis I|2022|an uncrewed test flight of NASA's Orion capsule around the Moon in November 2022
Artemis II|2026|flew four astronauts around the Moon in April 2026, the first crewed lunar flight since 1972
Chandrayaan-3|2023|India's mission that landed near the Moon's south pole in August 2023
Challenger|1986|the space shuttle that broke apart 73 seconds after launch on January 28, 1986
Columbia|2003|the space shuttle lost when it broke apart on reentry on February 1, 2003
`.trim().split("\n").map((l) => { const [name, year, what] = l.split("|"); return { name, year, what }; });

const MOON_COUNT: Record<string, string> = { mercury: "Mercury has no moons.", venus: "Venus has no moons.", earth: "Earth has one moon.", mars: "Mars has two small moons, Phobos and Deimos.", jupiter: "Jupiter has 97 known moons; the four biggest are Io, Europa, Ganymede and Callisto.", saturn: "Saturn has 274 known moons, the most of any planet (as of 2025); Titan is the biggest.", uranus: "Uranus has 29 known moons, named after characters from Shakespeare and Alexander Pope.", neptune: "Neptune has 16 known moons; Triton is the biggest.", pluto: "Pluto has five known moons; Charon is the biggest." };

addVocab(() => [STARS, CONSTELLATIONS, MOONS, MISSIONS]);
export const spaceCount = () => STARS.length * 2 + CONSTELLATIONS.length * 2 + MOONS.length + MISSIONS.length * 2 + Object.keys(MOON_COUNT).length;

export function spaceAnswer(q: string): string | null {
  const t = plainWords(q).join(" ");
  const mc = /\bhow many moons\b/.exec(t) && Object.keys(MOON_COUNT).find((p) => new RegExp(`\\b${p}\\b`).test(t));
  if (mc) return MOON_COUNT[mc];
  if (/\b(brightest|most visible) star\b/.test(t) && !/\b(in|of) (orion|the constellation)\b/.test(t)) return "Sirius, in Canis Major, is the brightest star in the night sky, 8.6 light-years away. (The Sun is brighter, of course; it's the closest star.)";
  if (/\bhow many constellations\b/.test(t)) return "There are 88 official constellations, set by the International Astronomical Union in 1922.";
  const mission = findEntity(q, MISSIONS, (x) => [x.name].filter((n) => n.length >= 4), 8);
  const spaceWord = /\b(rover|mission|spacecraft|probe|telescope|launch|launched|space|nasa|shuttle|mars|moon|planet)\b/.test(t);
  if (mission && (spaceWord || !/^(Curiosity|Perseverance|Juno|Challenger|Columbia|Cassini)$/.test(mission.name)) && /\b(what|when|tell me about|who|did|mission|launch|launched|happen|happened)\b/.test(t)) return /\bwhen\b/.test(t) ? `${mission.name} (${mission.year}): ${mission.what}.` : `${mission.name} ${/^(a |the |an )/.test(mission.what) ? "was " : ""}${mission.what}.`;
  const star = findEntity(q, STARS, (x) => [x.name].filter((n) => n.length >= 4), 8);
  if (star && /\b(star|what|how far|distance|where|constellation|tell me about|light years)\b/.test(t)) {
    if (/\b(how far|distance|light years|away)\b/.test(t)) return `${star.name} is about ${star.ly.replace(/^about /, "")} light-years away.`;
    if (/\b(constellation|where)\b/.test(t)) return `${star.name} is in the constellation ${star.con}.`;
    return `${star.name} is ${star.what}. It's in ${star.con}, about ${star.ly.replace(/^about /, "")} light-years away.`;
  }
  const con = findEntity(q, CONSTELLATIONS, (x) => [x.name].filter((n) => n.length >= 3), 8);
  if (con && (/\bconstellation\b/.test(t) || (/\b(stars|sky)\b/.test(t) && !/^(Cancer|Leo|Aries|Libra|Pisces|Virgo|Gemini|Hercules)$/.test(con.name)) || (/\b(what is|tell me about)\b/.test(t) && !/^(Cancer|Leo|Aries|Libra|Pisces|Virgo|Gemini|Hercules|Taurus|Aquarius|Scorpius|Sagittarius|Capricornus|Andromeda|Perseus|Pegasus|Hydra|Draco|Delphinus)$/.test(con.name))) && !/\b(zodiac|sign|horoscope|born)\b/.test(t)) return `${con.name} is a constellation showing ${con.shows}. Its best-known stars: ${con.stars}.`;
  const moon = findEntity(q, MOONS, (x) => [x.name].filter((n) => n.length >= 2), 8);
  if (moon && moon.name !== "Moon" && /\b(moon|what|tell me about|where)\b/.test(t)) return `${moon.name} is a moon of ${moon.planet}: ${moon.what}.`;
  return null;
}
