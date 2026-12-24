// Arise Offline AI: US presidents and famous people. Written Dec 23, 2026; current office-holders checked on the web
// that day (Donald Trump, the 47th president, took office Jan 20, 2025; Vice President JD Vance).
import { findEntity, plainWords } from "./fuzzy";

// Number | name | years | party
const PRESIDENTS = `George Washington|1789–1797|no party
John Adams|1797–1801|Federalist
Thomas Jefferson|1801–1809|Democratic-Republican
James Madison|1809–1817|Democratic-Republican
James Monroe|1817–1825|Democratic-Republican
John Quincy Adams|1825–1829|Democratic-Republican
Andrew Jackson|1829–1837|Democratic
Martin Van Buren|1837–1841|Democratic
William Henry Harrison|1841 (died after 31 days)|Whig
John Tyler|1841–1845|Whig
James K. Polk|1845–1849|Democratic
Zachary Taylor|1849–1850|Whig
Millard Fillmore|1850–1853|Whig
Franklin Pierce|1853–1857|Democratic
James Buchanan|1857–1861|Democratic
Abraham Lincoln|1861–1865|Republican
Andrew Johnson|1865–1869|Democratic (National Union ticket)
Ulysses S. Grant|1869–1877|Republican
Rutherford B. Hayes|1877–1881|Republican
James A. Garfield|1881|Republican
Chester A. Arthur|1881–1885|Republican
Grover Cleveland|1885–1889|Democratic
Benjamin Harrison|1889–1893|Republican
Grover Cleveland|1893–1897|Democratic
William McKinley|1897–1901|Republican
Theodore Roosevelt|1901–1909|Republican
William Howard Taft|1909–1913|Republican
Woodrow Wilson|1913–1921|Democratic
Warren G. Harding|1921–1923|Republican
Calvin Coolidge|1923–1929|Republican
Herbert Hoover|1929–1933|Republican
Franklin D. Roosevelt|1933–1945|Democratic
Harry S. Truman|1945–1953|Democratic
Dwight D. Eisenhower|1953–1961|Republican
John F. Kennedy|1961–1963|Democratic
Lyndon B. Johnson|1963–1969|Democratic
Richard Nixon|1969–1974|Republican
Gerald Ford|1974–1977|Republican
Jimmy Carter|1977–1981|Democratic
Ronald Reagan|1981–1989|Republican
George H. W. Bush|1989–1993|Republican
Bill Clinton|1993–2001|Democratic
George W. Bush|2001–2009|Republican
Barack Obama|2009–2017|Democratic
Donald Trump|2017–2021|Republican
Joe Biden|2021–2025|Democratic
Donald Trump|2025–present|Republican`.split("\n").map((l, i) => { const [name, years, party] = l.split("|"); return { n: i + 1, name, years, party }; });

const ORDS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
// Each president, who was in office each year since 1789, and each one's party.
export const presidentCount = PRESIDENTS.length * 2 + (2026 - 1789 + 1);

// Name | other names | who they are. Facts that don't change.
const PEOPLE_TEXT = `
Albert Einstein|einstein|a German-born physicist (1879–1955) who developed the theory of relativity, including E = mc². He won the 1921 Nobel Prize in Physics.
Isaac Newton|newton|an English scientist (1643–1727) who described gravity and the three laws of motion, and co-invented calculus.
Galileo Galilei|galileo|an Italian astronomer (1564–1642) who improved the telescope, discovered Jupiter's four largest moons, and supported the idea that Earth goes around the Sun.
Nicolaus Copernicus|copernicus|a Polish astronomer (1473–1543) who proposed that the Sun, not Earth, is at the center of the solar system.
Marie Curie|curie|a Polish-French scientist (1867–1934) who pioneered research on radioactivity. She was the first woman to win a Nobel Prize and the only person to win in two sciences (Physics 1903, Chemistry 1911).
Charles Darwin|darwin|an English naturalist (1809–1882) who developed the theory of evolution by natural selection, in "On the Origin of Species" (1859).
Thomas Edison|edison|an American inventor (1847–1931) who developed the phonograph, a long-lasting practical light bulb and the motion picture camera, with more than 1,000 US patents.
Nikola Tesla|tesla inventor|a Serbian-American inventor (1856–1943) known for alternating current (AC) electricity and the induction motor.
Alexander Graham Bell|graham bell|a Scottish-born inventor (1847–1922) credited with patenting the first practical telephone in 1876.
Benjamin Franklin|ben franklin|an American Founding Father (1706–1790), writer, scientist and inventor of the lightning rod and bifocals. He helped write the Declaration of Independence.
Leonardo da Vinci|da vinci|an Italian Renaissance artist and inventor (1452–1519) who painted the Mona Lisa and The Last Supper.
Michelangelo|michelangelo buonarroti|an Italian Renaissance artist (1475–1564) who sculpted David and painted the Sistine Chapel ceiling.
Vincent van Gogh|van gogh|a Dutch painter (1853–1890) known for The Starry Night and Sunflowers. He sold very few paintings in his lifetime.
Pablo Picasso|picasso|a Spanish painter and sculptor (1881–1973) who co-founded Cubism. Famous works include Guernica.
Claude Monet|monet|a French painter (1840–1926) who founded Impressionism, known for his Water Lilies series.
Frida Kahlo|kahlo|a Mexican painter (1907–1954) known for her vivid self-portraits.
William Shakespeare|shakespeare|an English playwright and poet (1564–1616) who wrote about 38 plays, including Romeo and Juliet, Hamlet and Macbeth, and 154 sonnets.
Jane Austen|austen|an English novelist (1775–1817) who wrote Pride and Prejudice, Sense and Sensibility and Emma.
Charles Dickens|dickens|an English novelist (1812–1870) who wrote Oliver Twist, A Christmas Carol and Great Expectations.
Mark Twain|samuel clemens|an American writer (1835–1910), born Samuel Clemens, who wrote The Adventures of Tom Sawyer and Adventures of Huckleberry Finn.
Ernest Hemingway|hemingway|an American writer (1899–1961) who wrote The Old Man and the Sea and won the 1954 Nobel Prize in Literature.
Maya Angelou|angelou|an American poet and author (1928–2014) best known for I Know Why the Caged Bird Sings.
Edgar Allan Poe|poe|an American writer (1809–1849) known for The Raven and dark short stories like The Tell-Tale Heart.
J. K. Rowling|jk rowling|a British author (born 1965) who wrote the Harry Potter series.
Dr. Seuss|theodor geisel|the pen name of Theodor Geisel (1904–1991), an American children's author who wrote The Cat in the Hat and Green Eggs and Ham.
Martin Luther King Jr.|mlk|martin luther king|an American civil rights leader (1929–1968) known for nonviolent protest and his "I Have a Dream" speech (1963). He won the 1964 Nobel Peace Prize.
Rosa Parks|parks|an American civil rights activist (1913–2005) whose refusal to give up her bus seat in Montgomery, Alabama, in 1955 sparked the Montgomery bus boycott.
Harriet Tubman|tubman|an American abolitionist (about 1822–1913) who escaped slavery and led many others to freedom on the Underground Railroad.
Frederick Douglass|douglass|an American abolitionist, writer and speaker (1818–1895) who escaped slavery.
Nelson Mandela|mandela|a South African anti-apartheid leader (1918–2013) who spent 27 years in prison and became South Africa's first Black president (1994–1999).
Mahatma Gandhi|gandhi|an Indian leader (1869–1948) who led India's nonviolent independence movement against British rule.
Mother Teresa|saint teresa|a Catholic nun (1910–1997) who cared for the poor in Kolkata, India. She won the 1979 Nobel Peace Prize.
Malala Yousafzai|malala|a Pakistani activist for girls' education (born 1997) and the youngest Nobel Peace Prize winner (2014, at 17).
Anne Frank|anne frank|a Jewish girl (1929–1945) whose diary, written while hiding from the Nazis in Amsterdam, became one of the most-read books in the world.
Winston Churchill|churchill|the British prime minister (1874–1965) who led the UK through most of World War II.
Napoleon Bonaparte|napoleon|a French military leader and emperor (1769–1821) who conquered much of Europe and was defeated at Waterloo in 1815.
Julius Caesar|caesar|a Roman general and statesman (100–44 BC) who was assassinated on the Ides of March, 44 BC.
Cleopatra|cleopatra vii|the last active ruler of Ptolemaic Egypt (69–30 BC).
Alexander the Great|alexander macedon|a king of Macedonia (356–323 BC) who built one of the largest empires of the ancient world by age 30.
Genghis Khan|chinggis khan|the founder of the Mongol Empire (about 1162–1227), which became the largest connected land empire in history.
Christopher Columbus|columbus|an Italian explorer (1451–1506) whose 1492 voyage, sponsored by Spain, reached the Americas.
Ferdinand Magellan|magellan|a Portuguese explorer (1480–1521) who led the first expedition to sail around the world (finished in 1522 after his death).
Neil Armstrong|armstrong astronaut|an American astronaut (1930–2012) and the first person to walk on the Moon, on July 20, 1969 (Apollo 11).
Buzz Aldrin|aldrin|the second person to walk on the Moon (born 1930), landing with Neil Armstrong on Apollo 11 in July 1969.
Yuri Gagarin|gagarin|a Soviet cosmonaut (1934–1968) and the first human in space, on April 12, 1961.
Sally Ride|sally ride|an American astronaut (1951–2012), the first American woman in space (1983).
Amelia Earhart|earhart|an American aviator (1897–disappeared 1937) and the first woman to fly solo across the Atlantic (1932).
The Wright brothers|wright brothers|orville wright|wilbur wright|American inventors (Orville 1871–1948, Wilbur 1867–1912) who made the first powered airplane flight at Kitty Hawk, North Carolina, on December 17, 1903.
Henry Ford|ford|an American industrialist (1863–1947) who founded Ford Motor Company and popularized the moving assembly line with the Model T.
Steve Jobs|jobs|the co-founder of Apple (1955–2011), who led the launch of the Mac, iPod and iPhone.
Bill Gates|gates|the co-founder of Microsoft (born 1955) and a major philanthropist through the Gates Foundation.
Mark Zuckerberg|zuckerberg|the co-founder and CEO of Meta, the company behind Facebook and Instagram (born 1984). He started Facebook in 2004.
Elon Musk|musk|a businessman (born 1971) who leads Tesla and SpaceX.
Jeff Bezos|bezos|the founder of Amazon (born 1964), which he started in 1994 as an online bookstore. He also founded Blue Origin.
Tim Berners-Lee|berners lee|an English computer scientist (born 1955) who invented the World Wide Web in 1989.
Alan Turing|turing|an English mathematician (1912–1954) who helped break the German Enigma code in World War II and laid the foundations of computer science.
Ada Lovelace|lovelace|an English mathematician (1815–1852) often called the first computer programmer, for her notes on Charles Babbage's Analytical Engine.
Stephen Hawking|hawking|an English physicist (1942–2018) known for his work on black holes and the book A Brief History of Time.
Louis Pasteur|pasteur|a French scientist (1822–1895) who developed pasteurization and vaccines for rabies and anthrax.
Alexander Fleming|fleming|a Scottish scientist (1881–1955) who discovered penicillin, the first antibiotic, in 1928.
Gregor Mendel|mendel|an Austrian monk and scientist (1822–1884) known as the father of genetics, from his pea plant experiments.
Florence Nightingale|nightingale|a British nurse (1820–1910) who founded modern nursing.
Sigmund Freud|freud|an Austrian neurologist (1856–1939) who founded psychoanalysis.
Aristotle|aristotle|an ancient Greek philosopher (384–322 BC), a student of Plato and teacher of Alexander the Great.
Plato|plato|an ancient Greek philosopher (about 428–348 BC), a student of Socrates, who wrote The Republic.
Socrates|socrates|an ancient Greek philosopher (about 470–399 BC) known for the Socratic method of questioning.
Confucius|confucius|a Chinese philosopher (551–479 BC) whose teachings on ethics and family shaped Chinese culture.
Wolfgang Amadeus Mozart|mozart|an Austrian composer (1756–1791) who wrote more than 600 works, including The Magic Flute.
Ludwig van Beethoven|beethoven|a German composer (1770–1827) who wrote nine symphonies and kept composing after going deaf.
Johann Sebastian Bach|bach|a German Baroque composer (1685–1750) known for the Brandenburg Concertos.
Elvis Presley|elvis|an American singer (1935–1977) known as the King of Rock and Roll.
The Beatles|beatles|an English rock band from Liverpool (1960–1970): John Lennon, Paul McCartney, George Harrison and Ringo Starr.
Michael Jackson|michael jackson|an American singer (1958–2009) known as the King of Pop. Thriller (1982) is the best-selling album of all time.
Walt Disney|disney|an American animator and businessman (1901–1966) who co-founded Disney and created Mickey Mouse with Ub Iwerks.
Babe Ruth|babe ruth|an American baseball player (1895–1948), a famous home run hitter for the New York Yankees.
Jackie Robinson|jackie robinson|an American baseball player (1919–1972), the first Black player in modern Major League Baseball, joining the Brooklyn Dodgers in 1947.
Muhammad Ali|ali boxer|an American boxer (1942–2016), a three-time heavyweight champion known as "The Greatest".
Michael Jordan|jordan|an American basketball player (born 1963) who won six NBA championships with the Chicago Bulls.
Serena Williams|serena|an American tennis player (born 1981) who won 23 Grand Slam singles titles.
Pelé|pele|a Brazilian soccer player (1940–2022) who won three World Cups (1958, 1962, 1970).
Usain Bolt|bolt|a Jamaican sprinter (born 1986) who holds the 100 m (9.58 s) and 200 m (19.19 s) world records, both set in 2009.
Oprah Winfrey|oprah|an American TV host, producer and businesswoman (born 1954), host of The Oprah Winfrey Show for 25 seasons.
Queen Elizabeth II|elizabeth ii|queen elizabeth|the queen of the United Kingdom from 1952 until her death in 2022, the longest reign of any British monarch (70 years).
King Charles III|charles iii|king charles|the king of the United Kingdom since September 8, 2022, after his mother Queen Elizabeth II died.
Pope Leo XIV|pope leo|the pope since May 8, 2025, born Robert Francis Prevost in Chicago, the first pope from the United States.
George Washington|washington|the first US president (1789–1797) and commander of the Continental Army in the American Revolution.
Thomas Jefferson|jefferson|the third US president (1801–1809) and main author of the Declaration of Independence.
Abraham Lincoln|lincoln|the 16th US president (1861–1865), who led the Union through the Civil War and issued the Emancipation Proclamation. He was assassinated in 1865.
John F. Kennedy|jfk|the 35th US president (1961–1963), assassinated in Dallas on November 22, 1963.
Barack Obama|obama|the 44th US president (2009–2017), the first African American president.
Donald Trump|trump|the 45th (2017–2021) and 47th (since January 20, 2025) US president, a Republican.
Joe Biden|biden|the 46th US president (2021–2025), a Democrat, and vice president under Barack Obama.
JD Vance|vance|the 50th vice president of the United States, since January 20, 2025, serving under Donald Trump.
Kamala Harris|harris|the 49th US vice president (2021–2025), the first woman to hold the office.
`;
type Person = { name: string; names: string[]; bio: string };
const PEOPLE: Person[] = PEOPLE_TEXT.trim().split("\n").map((l) => { const p = l.split("|"); return { name: p[0], names: [p[0], ...p.slice(1, -1)], bio: p[p.length - 1] }; });
export const peopleCount = PEOPLE.length;

/** "who was the 16th president", "who is the president", "what number president was Lincoln", "who was Einstein". */
/** "What party was Lincoln?" */
export function presidentParty(q: string): string | null {
  const t = q.toLowerCase();
  if (!/\b(what|which) (political )?party\b/.test(t)) return null;
  if (/\btrump\b/.test(t)) return "Donald Trump is a Republican (the 45th and 47th president: 2017–2021 and 2025–present).";
  const who = findEntity(q, PRESIDENTS, (p) => [p.name, p.name.split(" ").slice(-1)[0]].filter((n) => !["Adams", "Harrison", "Johnson", "Roosevelt", "Bush", "Cleveland", "Trump"].includes(n) || n.includes(" ")));
  if (!who) return null;
  return who.party === "no party" ? `${who.name} belonged to no political party (the ${ord(who.n)} president, ${who.years}).` : `${who.name} was a ${who.party} (the ${ord(who.n)} president, ${who.years}).`;
}

export function peopleAnswer(q: string): string | null {
  const t = q.toLowerCase();
  if (/\bpresidents?\b/.test(t)) {
    if (/\b(vice|vp)\b/.test(t) && /\b(current|who is|who's|now|today)\b/.test(t)) return "The vice president of the United States is JD Vance, since January 20, 2025.";
    if (/\b(how many|number of)\b.*\bpresidents\b/.test(t)) return "There have been 47 presidencies but 45 different people: Grover Cleveland (22nd and 24th) and Donald Trump (45th and 47th) each served two terms that weren't back to back. Donald Trump is the 47th president.";
    if (/\b(first|1st)\b/.test(t) && !/\bwoman|black|catholic\b/.test(t)) return "George Washington was the first US president (1789–1797).";
    // "who was president in 1950": everyone in office that year (a year with a handover names both).
    const yr = Number(/\b(17[89]\d|18\d\d|19\d\d|20[0-2]\d)\b/.exec(t)?.[1] ?? NaN);
    if (Number.isFinite(yr) && /\b(who|which)\b/.test(t) && !/\bvice\b/.test(t)) {
      const span = (p: { years: string }) => { const [a, b] = p.years.split("–"); return [Number(a), b === "present" ? 9999 : Number(b)]; };
      const inOffice = PRESIDENTS.filter((p) => { const [a, b] = span(p); return yr >= a && yr <= b; });
      if (yr >= 1789 && inOffice.length) return inOffice.length === 1 ? `${inOffice[0].name} ${inOffice[0].years.endsWith("present") && yr >= 2026 ? "is" : "was"} the US president in ${yr} (the ${ord(inOffice[0].n)}, ${inOffice[0].years}).` : `In ${yr} the presidency changed hands: ${inOffice.map((p) => `${p.name} (${ord(p.n)}, ${p.years})`).join(", then ")}.`;
    }
    const num = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t)?.[1] ?? (ORDS.findIndex((o) => new RegExp(`\\b${o}\\b`).test(t)) + 1 || null);
    if (num) { const p = PRESIDENTS[Number(num) - 1]; if (p) return `The ${ord(p.n)} US president was ${p.name} (${p.years}, ${p.party}).`.replace("was Donald Trump (2025–present", "is Donald Trump (2025–present"); }
    if (/\b(current|who is|who's|now|today|right now)\b/.test(t) && !/\bwas\b/.test(t) && (/\b(us|usa|united states|america|american)\b/.test(t) || !/\bof\b/.test(t))) return "Donald Trump is the president of the United States. He's the 47th president, in office since January 20, 2025 (he was also the 45th, 2017–2021). The vice president is JD Vance.";
    const who = findEntity(q, PRESIDENTS, (p) => [p.name, p.name.split(" ").slice(-1)[0]].filter((n) => !["Adams", "Harrison", "Johnson", "Roosevelt", "Bush", "Cleveland", "Trump"].includes(n) || n.includes(" ")));
    if (who) {
      const all = PRESIDENTS.filter((p) => p.name === who.name);
      return `${who.name} was the ${all.map((p) => ord(p.n)).join(" and ")} US president (${all.map((p) => p.years).join(" and ")}, ${who.party}).`;
    }
    if (/\blast\b|\bprevious\b|\bbefore trump\b/.test(t)) return "Before Donald Trump's current term, Joe Biden was the 46th president (2021–2025).";
    return null;
  }
  const m = /\b(?:who (?:is|was|were)|tell me about|who's|what did|what is .* known for|what was .* known for|facts about)\s+(.+?)(?:\s+known for|\s+famous for|\?|$)/i.exec(q);
  if (!m) return null;
  const person = findEntity(m[1], PEOPLE, (p) => p.names);
  if (!person) {
    const pr = findEntity(m[1], PRESIDENTS, (p) => [p.name]);
    if (!pr) return null;
    const all = PRESIDENTS.filter((p) => p.name === pr.name);
    return `${pr.name} was the ${all.map((p) => ord(p.n)).join(" and ")} US president (${all.map((p) => p.years).join(" and ")}, ${pr.party}).`;
  }
  // Only when most of what they said is the name ("who was einstien"), not "who was the scientist that …".
  if (plainWords(m[1]).filter((w) => !["the", "a", "an", "famous", "really"].includes(w)).length > plainWords(person.names.sort((a, b) => b.length - a.length)[0]).length + 2) return null;
  const bio = person.bio;
  const alive = /\(born|\bsince\b|present|born \d/.test(bio);
  const plural = /^(The Beatles|The Wright brothers)$/.test(person.name);
  const verb = plural ? "were" : alive ? "is" : /\d{4}\)|BC\)|disappeared|death|\d{4}–\d{4}/.test(bio) ? "was" : "is";
  return `${person.name} ${verb} ${bio}`;
}

/** The presidencies a question names ("Lincoln", "the 16th president"), for the extra facts in people2.ts. */
export function presidentsIn(q: string): { n: number; name: string }[] | null {
  const t = q.toLowerCase();
  const num = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t)?.[1] ?? (ORDS.findIndex((o) => new RegExp(`\\b${o}\\b`).test(t)) + 1 || null);
  if (num && /\bpresident\b/.test(t)) { const p = PRESIDENTS[Number(num) - 1]; if (p) return [{ n: p.n, name: p.name }]; }
  const who = findEntity(q, PRESIDENTS, (p) => [p.name, ...(/^(Adams|Harrison|Johnson|Roosevelt|Bush|Cleveland|Trump)$/.test(p.name.split(" ").slice(-1)[0]) ? [] : [p.name.split(" ").slice(-1)[0]])]);
  return who ? PRESIDENTS.filter((p) => p.name === who.name).map((p) => ({ n: p.n, name: p.name })) : null;
}

/** The name of the nth president (1–47). */
export const presidentName = (n: number) => PRESIDENTS[n - 1]?.name;
