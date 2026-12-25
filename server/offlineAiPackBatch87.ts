// Knowledge batch 87 for Arise Offline AI (Dec 25, 2026), sent from the server: more "on this day in history"
// dates, in the form of batch 81 (no date repeats). Only events whose dates are well settled are listed.
// Rows: "month|day|events".
import { dayAnswer } from "./offlineAiPackBatch81";

export const DAYS2 = `
1|11|1922, 14-year-old Leonard Thompson in Toronto became the first person treated with insulin for diabetes.
1|24|1848, gold was found at Sutter's Mill in California, starting the California Gold Rush.
1|30|1948, Mahatma Gandhi was assassinated in New Delhi.
1|31|1958, the US launched Explorer 1, its first satellite, which discovered the Van Allen radiation belts.
2|2|Groundhog Day, celebrated in Punxsutawney, Pennsylvania, since 1887.
2|6|1952, Elizabeth II became queen of the United Kingdom when her father, King George VI, died.
2|15|1965, Canada first raised its red-and-white maple leaf flag.
2|18|1930, astronomer Clyde Tombaugh discovered Pluto at Lowell Observatory in Arizona.
2|20|1962, John Glenn became the first American to orbit Earth.
2|24|2022, Russia launched a full-scale invasion of Ukraine.
2|28|1953, James Watson and Francis Crick worked out the double-helix structure of DNA, building on Rosalind Franklin's X-ray images.
3|1|1872, Yellowstone became the world's first national park.
3|2|1836, Texas declared independence from Mexico.
3|3|1931, "The Star-Spangled Banner" officially became the US national anthem.
3|7|1965, state troopers attacked civil rights marchers on the Edmund Pettus Bridge in Selma, Alabama, a day remembered as Bloody Sunday.
3|24|1989, the oil tanker Exxon Valdez ran aground in Alaska, spilling millions of gallons of oil.
3|30|1867, the US agreed to buy Alaska from Russia for $7.2 million.
4|2|1982, Argentina invaded the Falkland Islands, starting a war with Britain.
4|6|1896, the first modern Olympic Games opened in Athens; 1917, the US entered World War I.
4|10|1912, the Titanic left Southampton, England, on its first and only voyage.
4|20|2010, the Deepwater Horizon oil rig exploded in the Gulf of Mexico, causing the largest marine oil spill in US history.
4|24|1990, the Hubble Space Telescope was launched aboard the space shuttle Discovery.
4|25|Anzac Day in Australia and New Zealand, marking the 1915 Gallipoli landings in World War I.
5|1|May Day and International Workers' Day; 1931, the Empire State Building opened in New York City.
5|4|1970, Ohio National Guard soldiers shot and killed four students during a protest at Kent State University.
5|10|1869, the golden spike was driven at Promontory Summit, Utah, completing the first transcontinental railroad.
5|18|1980, Mount St. Helens erupted in Washington State, killing 57 people.
5|24|1883, the Brooklyn Bridge opened in New York City.
5|25|1961, President Kennedy asked Congress to land a man on the Moon before the decade ended; 1977, the first Star Wars film came out.
5|27|1937, the Golden Gate Bridge opened in San Francisco.
6|2|1953, Queen Elizabeth II was crowned at Westminster Abbey, one of the first coronations shown on TV.
6|4|1989, the Chinese army violently cleared protesters from Beijing's Tiananmen Square.
6|17|1972, burglars were caught in the Watergate building in Washington, starting the scandal that led to President Nixon's resignation.
6|26|2015, the US Supreme Court ruled in Obergefell v. Hodges that same-sex couples have the right to marry.
7|3|1863, Pickett's Charge failed on the last day of the Battle of Gettysburg, a turning point of the Civil War.
7|5|1996, Dolly the sheep, the first mammal cloned from an adult cell, was born in Scotland.
7|11|1804, Vice President Aaron Burr shot Alexander Hamilton in a duel in New Jersey; Hamilton died the next day.
7|24|1911, explorer Hiram Bingham reached Machu Picchu in Peru and later made it famous worldwide.
7|29|1958, President Eisenhower signed the law creating NASA.
8|3|1492, Christopher Columbus set sail from Spain on his first voyage across the Atlantic.
8|13|1961, East Germany began building the Berlin Wall.
8|14|1935, President Franklin Roosevelt signed the Social Security Act.
8|16|1977, Elvis Presley died at Graceland in Memphis, Tennessee.
8|26|1920, the 19th Amendment, giving US women the right to vote, was certified; it's now Women's Equality Day.
9|8|1966, the TV series Star Trek premiered.
9|15|1963, a bomb planted by Ku Klux Klan members at the 16th Street Baptist Church in Birmingham, Alabama, killed four girls.
9|18|1793, George Washington laid the cornerstone of the US Capitol.
9|22|1862, Abraham Lincoln issued the preliminary Emancipation Proclamation.
9|26|1960, John F. Kennedy and Richard Nixon held the first televised US presidential debate.
10|1|1949, Mao Zedong proclaimed the People's Republic of China; 1908, Ford introduced the Model T.
10|8|1871, the Great Chicago Fire began, burning for about two days.
10|16|1923, Walt and Roy Disney founded the company that became Disney; 1962, the Cuban Missile Crisis began when President Kennedy saw photos of Soviet missiles in Cuba.
10|19|1781, British general Cornwallis surrendered at Yorktown, Virginia, effectively ending the Revolutionary War's fighting.
10|28|1886, the Statue of Liberty was dedicated in New York Harbor.
11|3|1957, the Soviet Union launched Sputnik 2, carrying Laika, the first animal to orbit Earth.
11|10|1775, the US Marine Corps was founded, as the Continental Marines.
11|24|1859, Charles Darwin published On the Origin of Species.
12|2|1942, scientists led by Enrico Fermi created the first self-sustaining nuclear chain reaction, in Chicago.
12|6|1865, the 13th Amendment was ratified, abolishing slavery in the United States.
12|8|1980, John Lennon was shot and killed outside his home in New York City.
12|15|1791, the Bill of Rights, the first 10 amendments to the US Constitution, was ratified.
12|21|1968, Apollo 8 launched, carrying the first people to travel to and orbit the Moon.
12|24|1968, the Apollo 8 crew orbited the Moon and took the famous "Earthrise" photo; 1914, the unofficial Christmas truce began along parts of World War I's Western Front.
12|31|New Year's Eve; 1999, the US handed control of the Panama Canal to Panama.
`;

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const ordinal = (n: number) => `${n}${[11, 12, 13].includes(n) ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** The Q&A lines for batch 87. */
export function batch87Lines(): string {
  return table(DAYS2).map(([m, d, e]) => {
    const mo = MONTHS[+m - 1], day = `${d}|${ordinal(+d)}`;
    return `what happened|happen|happens|occurred ${mo} ${day} ; ${mo} ${day} history|historical|events|event|famous|important|significant ; on this day ${mo} ${day} ; history ${mo} ${day} => ${dayAnswer(+m, +d, e)}`;
  }).join("\n");
}
export const BATCH87 = { DAYS2: table(DAYS2) };
export const batch87Count = () => BATCH87.DAYS2.length;
