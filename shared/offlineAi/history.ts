// Arise Offline AI: history by year and by ruler (Dec 24, 2026). "What happened in 1969?", "who was king of England in
// 1600?", "who was the first lady in 1962?". Settled facts.
import { findEntity, addVocab } from "./fuzzy";

// Year | what happened
const YEARS = `
1066|William the Conqueror won the Battle of Hastings (October 14) and became King of England.
1215|King John of England agreed to the Magna Carta.
1347|The Black Death reached Europe; it killed about a third of Europeans by 1351.
1440|Johannes Gutenberg developed his printing press, around this year.
1453|The Ottoman Empire captured Constantinople, ending the Byzantine Empire; the Hundred Years' War ended.
1492|Christopher Columbus reached the Americas; Spain completed the Reconquista by taking Granada.
1498|Vasco da Gama reached India by sea.
1503|Leonardo da Vinci began painting the Mona Lisa.
1517|Martin Luther posted his 95 Theses, starting the Protestant Reformation.
1519|Ferdinand Magellan's expedition set out to sail around the world (finished 1522).
1521|Hernán Cortés conquered the Aztec capital, Tenochtitlan.
1564|William Shakespeare and Galileo Galilei were born.
1588|England defeated the Spanish Armada.
1607|Jamestown, Virginia, was founded, the first permanent English colony in America.
1620|The Pilgrims arrived on the Mayflower and founded Plymouth Colony.
1666|The Great Fire of London burned much of the city.
1687|Isaac Newton published his laws of motion and gravity (the Principia).
1692|The Salem witch trials took place in Massachusetts.
1707|England and Scotland united to form Great Britain.
1754|The French and Indian War began.
1765|Britain passed the Stamp Act, angering the American colonies.
1770|The Boston Massacre happened (March 5).
1773|The Boston Tea Party happened (December 16).
1775|The American Revolution began at Lexington and Concord (April 19); Paul Revere made his midnight ride.
1776|The Declaration of Independence was adopted on July 4.
1781|The British surrendered at Yorktown, effectively ending the Revolutionary War's fighting.
1783|The Treaty of Paris ended the American Revolutionary War.
1787|The US Constitution was signed (September 17).
1789|George Washington became the first US president; the French Revolution began with the storming of the Bastille (July 14).
1791|The Bill of Rights was ratified.
1793|Eli Whitney invented the cotton gin; Louis XVI was executed in France.
1796|Edward Jenner made the first vaccine (smallpox).
1803|The US bought the Louisiana Territory from France.
1804|Lewis and Clark set out west; Napoleon crowned himself emperor; Haiti declared independence.
1812|The War of 1812 began between the US and Britain; Napoleon invaded Russia.
1815|Napoleon was defeated at Waterloo; the War of 1812 ended.
1821|Mexico won independence from Spain.
1830|The Indian Removal Act was signed in the US.
1836|The Battle of the Alamo; Texas won independence from Mexico.
1838|The Cherokee were forced west on the Trail of Tears.
1845|Texas and Florida became US states; the Irish Potato Famine began.
1846|The Mexican–American War began.
1848|Gold was found in California; the Seneca Falls women's rights convention was held; revolutions swept Europe.
1849|The California Gold Rush brought thousands of "forty-niners" west.
1859|Charles Darwin published On the Origin of Species; John Brown raided Harpers Ferry.
1860|Abraham Lincoln was elected president.
1861|The American Civil War began (April 12, at Fort Sumter).
1863|Lincoln issued the Emancipation Proclamation (January 1) and gave the Gettysburg Address (November 19).
1865|The Civil War ended; Lincoln was assassinated; the 13th Amendment abolished slavery.
1867|The US bought Alaska from Russia; Canada became a self-governing country.
1869|The Transcontinental Railroad was finished; the Suez Canal opened.
1876|Alexander Graham Bell patented the telephone; the Battle of the Little Bighorn was fought.
1879|Thomas Edison demonstrated a long-lasting light bulb.
1886|The Statue of Liberty was dedicated; Coca-Cola was invented.
1889|The Eiffel Tower opened in Paris.
1893|New Zealand became the first country to give women the vote.
1896|The first modern Olympic Games were held in Athens.
1898|The Spanish–American War; the US annexed Hawaii.
1900|Max Planck started quantum theory; the Boxer Rebellion took place in China.
1901|President McKinley was assassinated and Theodore Roosevelt became president; Queen Victoria died; the first Nobel Prizes were given.
1903|The Wright brothers made the first powered flight (December 17); the first World Series was played.
1905|Albert Einstein published special relativity and E = mc².
1906|The San Francisco earthquake (April 18).
1908|Ford introduced the Model T.
1912|The Titanic sank (April 15); New Mexico and Arizona became states.
1914|World War I began; the Panama Canal opened.
1917|The US entered World War I; the Russian Revolution took place.
1918|World War I ended (November 11); the flu pandemic swept the world.
1919|The Treaty of Versailles was signed.
1920|US women won the right to vote (19th Amendment); Prohibition began; the first commercial radio broadcast aired.
1922|King Tut's tomb was discovered; the Soviet Union was formed.
1927|Charles Lindbergh flew solo across the Atlantic; the first talking movie, The Jazz Singer, came out.
1928|Alexander Fleming discovered penicillin; Mickey Mouse debuted in Steamboat Willie.
1929|The stock market crashed (October 29), starting the Great Depression.
1931|The Empire State Building opened.
1932|Franklin D. Roosevelt was elected president; Amelia Earhart flew solo across the Atlantic.
1933|Hitler became chancellor of Germany; FDR began the New Deal; Prohibition ended.
1935|Social Security was signed into law.
1936|Jesse Owens won four golds at the Berlin Olympics.
1937|The Golden Gate Bridge opened; the Hindenburg disaster; Amelia Earhart disappeared.
1939|World War II began when Germany invaded Poland (September 1).
1941|Japan attacked Pearl Harbor (December 7), bringing the US into World War II.
1944|D-Day: Allied troops landed in Normandy (June 6).
1945|World War II ended; FDR died; atomic bombs hit Hiroshima and Nagasaki; the United Nations was founded.
1947|India and Pakistan became independent; Jackie Robinson broke baseball's color barrier; Chuck Yeager broke the sound barrier.
1948|Israel was founded; the Berlin Airlift began.
1949|NATO was founded; the People's Republic of China was proclaimed.
1950|The Korean War began.
1953|The Korean War fighting ended; Watson and Crick described DNA's structure; Everest was first climbed; Elizabeth II was crowned.
1954|Brown v. Board of Education ended legal school segregation.
1955|Rosa Parks was arrested, starting the Montgomery bus boycott; Disneyland opened; the polio vaccine was announced.
1957|The Soviet Union launched Sputnik 1, the first satellite.
1959|Alaska and Hawaii became states; Fidel Castro took power in Cuba.
1961|Yuri Gagarin became the first person in space; the Berlin Wall went up; JFK became president.
1962|The Cuban Missile Crisis; John Glenn orbited Earth.
1963|JFK was assassinated (November 22); Martin Luther King Jr. gave his "I Have a Dream" speech.
1964|The Civil Rights Act was signed; the Beatles came to the US.
1965|The Voting Rights Act was signed; US combat troops went to Vietnam; Malcolm X was assassinated.
1966|Star Trek premiered; the Supreme Court decided Miranda v. Arizona; the National Organization for Women was founded.
1967|The first Super Bowl was played (January 15).
1968|Martin Luther King Jr. (April 4) and Robert F. Kennedy (June 5) were assassinated; Apollo 8 orbited the Moon.
1969|Apollo 11 landed on the Moon (July 20); Woodstock was held; the internet's ancestor ARPANET sent its first message.
1970|The first Earth Day; the Beatles broke up; the Kent State shootings.
1971|The voting age was lowered to 18; Walt Disney World opened.
1972|The Watergate break-in; Nixon visited China.
1973|Roe v. Wade was decided; the US left Vietnam; the first handheld cell phone call.
1974|Richard Nixon resigned (August 9); Gerald Ford became president.
1975|Saigon fell, ending the Vietnam War; Microsoft was founded.
1976|The US Bicentennial; Apple was founded.
1977|Star Wars was released; Elvis Presley died; the Apple II came out.
1979|The Iran hostage crisis began; the Soviet Union invaded Afghanistan.
1980|Mount St. Helens erupted; John Lennon was killed; Ronald Reagan was elected.
1981|The first Space Shuttle flew; MTV launched; Sandra Day O'Connor joined the Supreme Court.
1984|Apple introduced the Macintosh.
1986|The Challenger disaster (January 28); the Chernobyl disaster (April 26).
1989|The Berlin Wall fell (November 9); Tiananmen Square protests; Tim Berners-Lee proposed the World Wide Web.
1990|Germany reunified; the Hubble telescope launched; Nelson Mandela was freed.
1991|The Soviet Union dissolved (December 26); the Gulf War.
1992|Bill Clinton was elected; the European Union was created by the Maastricht Treaty.
1994|Nelson Mandela became South Africa's president; the Rwandan genocide; Amazon was founded.
1995|The Oklahoma City bombing; Windows 95 came out.
1997|Princess Diana died; Hong Kong returned to China; the first Harry Potter book was published.
1998|Google was founded.
1999|The euro was introduced (as a digital currency); the Y2K scare.
2000|George W. Bush won the presidential election after the Florida recount.
2001|The September 11 attacks; the US went to war in Afghanistan; the iPod and Wikipedia launched.
2003|The Iraq War began; the Space Shuttle Columbia broke up; the human genome was finished.
2004|Facebook was founded; the Indian Ocean tsunami (December 26).
2005|Hurricane Katrina; YouTube launched.
2006|Twitter launched; Pluto became a dwarf planet.
2007|The iPhone was introduced.
2008|The global financial crisis; Barack Obama was elected the first Black US president.
2009|Barack Obama took office; Bitcoin launched.
2010|The Deepwater Horizon oil spill; the iPad came out; Instagram launched.
2011|Osama bin Laden was killed; the Japan earthquake and tsunami; the Arab Spring.
2012|Curiosity landed on Mars; Hurricane Sandy; London hosted the Olympics.
2013|Pope Francis was elected.
2014|Russia annexed Crimea; the Ebola outbreak in West Africa.
2015|Same-sex marriage became legal across the US; the Paris climate agreement.
2016|The UK voted for Brexit; Donald Trump was elected; the Chicago Cubs won the World Series.
2017|Donald Trump took office; a total solar eclipse crossed the US.
2018|Prince Harry married Meghan Markle; the Eagles won their first Super Bowl.
2019|The first image of a black hole; Notre-Dame caught fire.
2020|The COVID-19 pandemic; Joe Biden was elected; the death of George Floyd sparked worldwide protests.
2021|The January 6 Capitol attack; Joe Biden took office; COVID vaccines rolled out; the Tokyo Olympics.
2022|Russia invaded Ukraine; Queen Elizabeth II died; ChatGPT launched; Roe v. Wade was overturned.
2023|King Charles III was crowned; the Israel–Hamas war began; India landed near the Moon's south pole.
2024|A total solar eclipse crossed North America (April 8); Paris hosted the Olympics; Donald Trump was elected again.
2025|Donald Trump began his second term; Pope Francis died and Pope Leo XIV, the first American pope, was elected (May 8); the Los Angeles wildfires in January.
2026|Spain won the World Cup (July 19); Andy Burnham became UK prime minister (July 20); the Milan–Cortina Winter Olympics; the US marked its 250th anniversary on July 4; the Seahawks, Knicks, Hurricanes and Brewers won titles.
`;

// Monarchs of England (from 1066), Great Britain (1707) and the UK (1801): name | start | end
const MONARCHS = `William I|1066|1087
William II|1087|1100
Henry I|1100|1135
Stephen|1135|1154
Henry II|1154|1189
Richard I (the Lionheart)|1189|1199
John|1199|1216
Henry III|1216|1272
Edward I|1272|1307
Edward II|1307|1327
Edward III|1327|1377
Richard II|1377|1399
Henry IV|1399|1413
Henry V|1413|1422
Henry VI|1422|1461
Edward IV|1461|1483
Richard III|1483|1485
Henry VII|1485|1509
Henry VIII|1509|1547
Edward VI|1547|1553
Mary I|1553|1558
Elizabeth I|1558|1603
James I|1603|1625
Charles I|1625|1649
(no monarch: the Commonwealth under Oliver Cromwell)|1649|1660
Charles II|1660|1685
James II|1685|1689
William III and Mary II|1689|1702
Anne|1702|1714
George I|1714|1727
George II|1727|1760
George III|1760|1820
George IV|1820|1830
William IV|1830|1837
Victoria|1837|1901
Edward VII|1901|1910
George V|1910|1936
Edward VIII|1936|1936
George VI|1936|1952
Elizabeth II|1952|2022
Charles III|2022|now`;
// US First Ladies by president number range: president numbers | first lady
const FIRST_LADIES = `1|Martha Washington
2|Abigail Adams
3|none: Thomas Jefferson was a widower (his daughter Martha often hosted)
4|Dolley Madison
5|Elizabeth Monroe
6|Louisa Catherine Adams
7|none: Rachel Jackson died before he took office
8|none: Van Buren was a widower (daughter-in-law Angelica hosted)
9|Anna Harrison
10|Letitia Tyler, then Julia Tyler
11|Sarah Polk
12|Margaret Taylor
13|Abigail Fillmore
14|Jane Pierce
15|none: James Buchanan never married (niece Harriet Lane hosted)
16|Mary Todd Lincoln
17|Eliza Johnson
18|Julia Grant
19|Lucy Hayes
20|Lucretia Garfield
21|none: Chester Arthur was a widower
22|Frances Cleveland
23|Caroline Harrison
24|Frances Cleveland
25|Ida McKinley
26|Edith Roosevelt
27|Helen Taft
28|Ellen Wilson, then Edith Wilson
29|Florence Harding
30|Grace Coolidge
31|Lou Hoover
32|Eleanor Roosevelt
33|Bess Truman
34|Mamie Eisenhower
35|Jacqueline Kennedy
36|Lady Bird Johnson
37|Pat Nixon
38|Betty Ford
39|Rosalynn Carter
40|Nancy Reagan
41|Barbara Bush
42|Hillary Clinton
43|Laura Bush
44|Michelle Obama
45|Melania Trump
46|Jill Biden
47|Melania Trump`;
// Chief Justices: name | years
const CHIEFS = `John Jay|1789–1795
John Rutledge|1795
Oliver Ellsworth|1796–1800
John Marshall|1801–1835
Roger Taney|1836–1864
Salmon P. Chase|1864–1873
Morrison Waite|1874–1888
Melville Fuller|1888–1910
Edward Douglass White|1910–1921
William Howard Taft|1921–1930
Charles Evans Hughes|1930–1941
Harlan F. Stone|1941–1946
Fred Vinson|1946–1953
Earl Warren|1953–1969
Warren Burger|1969–1986
William Rehnquist|1986–2005
John Roberts|2005–present`;

const Y = YEARS.trim().split("\n").map((l) => { const at = l.indexOf("|"); return { y: Number(l.slice(0, at)), e: l.slice(at + 1) }; });
const M = MONARCHS.split("\n").map((l) => { const [n, a, b] = l.split("|"); return { n, a: Number(a), b: b === "now" ? 9999 : Number(b) }; });
const FL = FIRST_LADIES.split("\n").map((l) => { const at = l.indexOf("|"); return { n: Number(l.slice(0, at)), who: l.slice(at + 1) }; });
const CJ = CHIEFS.split("\n").map((l) => { const [n, yrs] = l.split("|"); return { n, yrs }; });
export const historyCount = () => Y.length + M.length * 2 + FL.length + CJ.length;
addVocab(() => YEARS + MONARCHS + FIRST_LADIES + CHIEFS);
const PRES_YEARS = [1789, 1797, 1801, 1809, 1817, 1825, 1829, 1837, 1841, 1841, 1845, 1849, 1850, 1853, 1857, 1861, 1865, 1869, 1877, 1881, 1881, 1885, 1889, 1893, 1897, 1901, 1909, 1913, 1921, 1923, 1929, 1933, 1945, 1953, 1961, 1963, 1969, 1974, 1977, 1981, 1989, 1993, 2001, 2009, 2017, 2021, 2025];

export function historyAnswer(q: string, presidentName: (n: number) => string | undefined): string | null {
  const t = q.toLowerCase();
  const year = Number(/\b(1[0-9]{3}|20[0-2][0-9])\b/.exec(t)?.[1] ?? NaN);
  if (year && /\bwhat happened\b|\bimportant (events|things)\b|\bhistory of\b|\bevents? (in|of)\b|\bfamous for\b|\bknown for\b/.test(t)) {
    const hit = Y.find((x) => x.y === year);
    if (hit) return `${year}: ${hit.e}`;
    const near = Y.filter((x) => Math.abs(x.y - year) <= 3).map((x) => `${x.y}: ${x.e}`);
    if (near.length) return `I don't have ${year} itself, but nearby: ${near.slice(0, 2).join(" ")}`;
  }
  if (/\b(king|queen|monarch|ruler)\b/.test(t) && /\b(england|britain|uk|united kingdom|british|english)\b/.test(t)) {
    if (year) { const m = M.find((x) => year >= x.a && year < x.b) ?? M.find((x) => year === x.a); if (m) return m.n.startsWith("(") ? `In ${year} England had no monarch: it was ruled as the Commonwealth under Oliver Cromwell (1649–1660).` : `In ${year}, the monarch of England${year >= 1707 ? " (Great Britain)" : ""} was ${m.n} (${m.a}–${m.b === 9999 ? "present" : m.b}).`; }
    const who = findEntity(q, M.filter((x) => !x.n.startsWith("(")), (x) => [x.n.replace(/ \(.*\)/, ""), `king ${x.n.replace(/ \(.*\)/, "")}`, `queen ${x.n.replace(/ \(.*\)/, "")}`]);
    if (who) return `${who.n} reigned from ${who.a} to ${who.b === 9999 ? "the present" : who.b}.`;
  }
  if (/\bfirst lady\b/.test(t)) {
    const now = /\b(current|now|today|who is)\b/.test(t) && !year;
    let n = now ? 47 : NaN;
    if (year) for (let i = PRES_YEARS.length - 1; i >= 0; i--) if (year >= PRES_YEARS[i]) { n = i + 1; break; }
    if (n) { const f = FL.find((x) => x.n === n); const p = presidentName(n); if (f) return `${f.who.startsWith("none") ? `There was no first lady: ${f.who.slice(6)}` : `${f.who} was first lady`}${p ? `, during ${p}'s presidency` : ""}.`; }
  }
  if (/\bchief justice\b/.test(t)) {
    if (/\b(current|now|today|who is)\b/.test(t) && !year) return "John Roberts has been Chief Justice of the United States since 2005.";
    if (/\bfirst\b/.test(t)) return "John Jay was the first Chief Justice of the United States (1789–1795).";
    if (/\bhow many\b/.test(t)) return `There have been 17 Chief Justices of the United States; the current one is John Roberts (since 2005).`;
  }
  return null;
}
