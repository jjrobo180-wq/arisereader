// Arise Offline AI: more people (Dec 23, 2026): each president's years, home state and vice presidents, and about
// 250 more famous people, settled facts only.
import { findEntity, plainWords, addVocab } from "./fuzzy";

// Number | born–died | born in | vice president(s)
const PRES = `1|1732–1799|Virginia|John Adams
2|1735–1826|Massachusetts|Thomas Jefferson
3|1743–1826|Virginia|Aaron Burr, George Clinton
4|1751–1836|Virginia|George Clinton, Elbridge Gerry
5|1758–1831|Virginia|Daniel D. Tompkins
6|1767–1848|Massachusetts|John C. Calhoun
7|1767–1845|the Carolinas' border region (South Carolina, by his own account)|John C. Calhoun, Martin Van Buren
8|1782–1862|New York|Richard M. Johnson
9|1773–1841|Virginia|John Tyler
10|1790–1862|Virginia|none
11|1795–1849|North Carolina|George M. Dallas
12|1784–1850|Virginia|Millard Fillmore
13|1800–1874|New York|none
14|1804–1869|New Hampshire|William R. King
15|1791–1868|Pennsylvania|John C. Breckinridge
16|1809–1865|Kentucky|Hannibal Hamlin, Andrew Johnson
17|1808–1875|North Carolina|none
18|1822–1885|Ohio|Schuyler Colfax, Henry Wilson
19|1822–1893|Ohio|William A. Wheeler
20|1831–1881|Ohio|Chester A. Arthur
21|1829–1886|Vermont|none
22|1837–1908|New Jersey|Thomas A. Hendricks
23|1833–1901|Ohio|Levi P. Morton
24|1837–1908|New Jersey|Adlai E. Stevenson
25|1843–1901|Ohio|Garret Hobart, Theodore Roosevelt
26|1858–1919|New York|Charles W. Fairbanks
27|1857–1930|Ohio|James S. Sherman
28|1856–1924|Virginia|Thomas R. Marshall
29|1865–1923|Ohio|Calvin Coolidge
30|1872–1933|Vermont|Charles G. Dawes
31|1874–1964|Iowa|Charles Curtis
32|1882–1945|New York|John Nance Garner, Henry A. Wallace, Harry S. Truman
33|1884–1972|Missouri|Alben W. Barkley
34|1890–1969|Texas|Richard Nixon
35|1917–1963|Massachusetts|Lyndon B. Johnson
36|1908–1973|Texas|Hubert Humphrey
37|1913–1994|California|Spiro Agnew, Gerald Ford
38|1913–2006|Nebraska|Nelson Rockefeller
39|1924–2024|Georgia|Walter Mondale
40|1911–2004|Illinois|George H. W. Bush
41|1924–2018|Massachusetts|Dan Quayle
42|born 1946|Arkansas|Al Gore
43|born 1946|Connecticut|Dick Cheney
44|born 1961|Hawaii|Joe Biden
45|born 1946|New York|Mike Pence
46|born 1942|Pennsylvania|Kamala Harris
47|born 1946|New York|JD Vance`.split("\n").map((l) => { const [n, life, state, vp] = l.split("|"); return { n: Number(n), life, state, vp }; });

// Name | other names | who they are
const MORE = `
Johannes Gutenberg|gutenberg|a German inventor (about 1400–1468) who introduced movable-type printing to Europe around 1440.
Archimedes|archimedes|an ancient Greek mathematician and inventor (about 287–212 BC), known for the principle of buoyancy ("Eureka!").
Pythagoras|pythagoras|an ancient Greek philosopher and mathematician (about 570–495 BC), known for the Pythagorean theorem.
Euclid|euclid|an ancient Greek mathematician (around 300 BC), called the father of geometry for his book Elements.
Hippocrates|hippocrates|an ancient Greek physician (about 460–370 BC), called the father of medicine.
Homer|homer poet|the ancient Greek poet credited with the Iliad and the Odyssey (around the 8th century BC).
Johannes Kepler|kepler|a German astronomer (1571–1630) who found the laws of planetary motion.
Tycho Brahe|tycho|a Danish astronomer (1546–1601) known for very accurate observations of the stars and planets.
Edwin Hubble|hubble|an American astronomer (1889–1953) who showed that the universe is expanding; the Hubble Space Telescope is named after him.
Carl Sagan|sagan|an American astronomer and science communicator (1934–1996), host of the TV series Cosmos.
Neil deGrasse Tyson|neil tyson|an American astrophysicist (born 1958) and director of the Hayden Planetarium in New York.
Jane Goodall|goodall|an English primatologist (1934–2025) known for her decades-long study of wild chimpanzees in Tanzania.
Rachel Carson|carson|an American biologist (1907–1964) whose book Silent Spring (1962) launched the modern environmental movement.
James Watson|watson dna|an American biologist (born 1928) who, with Francis Crick, described the double-helix structure of DNA in 1953.
Francis Crick|crick|an English biologist (1916–2004) who, with James Watson, described the double-helix structure of DNA in 1953.
Rosalind Franklin|franklin dna|an English chemist (1920–1958) whose X-ray images of DNA were key to finding its double-helix structure.
Dmitri Mendeleev|mendeleev|a Russian chemist (1834–1907) who created the periodic table of the elements in 1869.
Michael Faraday|faraday|an English scientist (1791–1867) who discovered electromagnetic induction, the principle behind electric generators.
James Clerk Maxwell|maxwell|a Scottish physicist (1831–1879) whose equations describe electricity, magnetism and light.
Max Planck|planck|a German physicist (1858–1947) who founded quantum theory.
Niels Bohr|bohr|a Danish physicist (1885–1962) who modeled the atom with electrons in fixed orbits; Nobel Prize in Physics 1922.
Werner Heisenberg|heisenberg|a German physicist (1901–1976) known for the uncertainty principle of quantum mechanics.
Erwin Schrödinger|schrodinger|an Austrian physicist (1887–1961) known for his wave equation and the "Schrödinger's cat" thought experiment.
Richard Feynman|feynman|an American physicist (1918–1988) known for quantum electrodynamics; Nobel Prize in Physics 1965.
J. Robert Oppenheimer|oppenheimer|an American physicist (1904–1967) who led the Manhattan Project's Los Alamos lab, which built the first atomic bombs.
Enrico Fermi|fermi|an Italian-American physicist (1901–1954) who built the first nuclear reactor in 1942.
Edward Jenner|jenner|an English doctor (1749–1823) who created the first vaccine, against smallpox, in 1796.
Jonas Salk|salk|an American doctor (1914–1995) who developed the first successful polio vaccine, announced in 1955.
Joseph Lister|lister|a British surgeon (1827–1912) who pioneered antiseptic surgery.
Clara Barton|barton|an American nurse (1821–1912) who founded the American Red Cross in 1881.
Elizabeth Blackwell|blackwell|the first woman to earn a medical degree in the United States (1849); she lived 1821–1910.
Mary Jackson|mary jackson|an American mathematician and NASA's first Black female engineer (1921–2005).
Katherine Johnson|katherine johnson|an American NASA mathematician (1918–2020) whose calculations helped send astronauts into orbit and to the Moon.
Grace Hopper|hopper|an American computer scientist and Navy rear admiral (1906–1992) who helped create COBOL and popularized the term "debugging".
Charles Babbage|babbage|an English mathematician (1791–1871) who designed the first mechanical computers.
John von Neumann|von neumann|a Hungarian-American mathematician (1903–1957) whose design is the basis of most modern computers.
Steve Wozniak|wozniak|the co-founder of Apple (born 1950) who designed the Apple I and Apple II computers.
Paul Allen|paul allen|the co-founder of Microsoft (1953–2018), with Bill Gates.
Larry Page|larry page|a co-founder of Google (born 1973), with Sergey Brin, in 1998.
Sergey Brin|brin|a co-founder of Google (born 1973), with Larry Page, in 1998.
Linus Torvalds|torvalds|a Finnish-American engineer (born 1969) who created the Linux kernel and the Git version-control system.
Tim Cook|tim cook|Apple's CEO from 2011 until September 2026, when John Ternus succeeded him.
Satya Nadella|nadella|Microsoft's CEO since 2014.
Sundar Pichai|pichai|the CEO of Google since 2015 and of its parent company Alphabet since 2019.
Jensen Huang|jensen huang|the co-founder and CEO of Nvidia (born 1963).
Sam Altman|altman|the CEO of OpenAI, the company behind ChatGPT.
Dario Amodei|amodei|the co-founder and CEO of Anthropic, the company that makes Claude.
Warren Buffett|buffett|an American investor (born 1930) who led Berkshire Hathaway for about 60 years and is one of the world's richest people.
Andrew Carnegie|carnegie|a Scottish-American steel industrialist (1835–1919) who gave much of his fortune to libraries and education.
John D. Rockefeller|rockefeller|an American oil businessman (1839–1937) who founded Standard Oil and became the richest American of his time.
Cornelius Vanderbilt|vanderbilt|an American shipping and railroad tycoon (1794–1877).
J. P. Morgan|jp morgan|an American banker (1837–1913) who dominated finance in his era.
Coco Chanel|chanel|a French fashion designer (1883–1971) who founded the Chanel brand and created the little black dress and Chanel No. 5.
Martha Stewart|martha stewart|an American businesswoman and TV host (born 1941) known for cooking and home decorating.
Julia Child|julia child|an American chef and TV host (1912–2004) who brought French cooking to American homes.
Colonel Sanders|harland sanders|Harland Sanders (1890–1980), the founder of Kentucky Fried Chicken (KFC).
Ray Kroc|kroc|the businessman (1902–1984) who turned McDonald's into a worldwide chain.
Milton Hershey|hershey founder|the founder of the Hershey chocolate company (1857–1945).
Thomas Paine|paine|an English-born American writer (1737–1809) whose pamphlet Common Sense (1776) urged independence.
Alexander Hamilton|hamilton|a Founding Father (1755 or 1757–1804) and the first US Secretary of the Treasury; he's on the $10 bill.
John Hancock|hancock|a Founding Father (1737–1793) known for his large signature on the Declaration of Independence.
Paul Revere|revere|an American silversmith (1735–1818) famous for his midnight ride on April 18, 1775, warning that British troops were coming.
Samuel Adams|sam adams|a Founding Father (1722–1803) and organizer of the Boston Tea Party protest.
Patrick Henry|patrick henry|a Founding Father (1736–1799) remembered for "Give me liberty, or give me death!" (1775).
John Jay|john jay|a Founding Father (1745–1829) and the first Chief Justice of the United States.
John Marshall|john marshall|the fourth Chief Justice of the United States (1755–1835), who established judicial review in Marbury v. Madison (1803).
Betsy Ross|betsy ross|an American upholsterer (1752–1836) traditionally credited with sewing the first American flag.
Pocahontas|pocahontas|a Powhatan woman (about 1596–1617) known for her contact with the English colonists at Jamestown, Virginia.
Sacagawea|sacagawea|a Lemhi Shoshone woman (about 1788–1812) who guided and interpreted for the Lewis and Clark expedition.
Sitting Bull|sitting bull|a Hunkpapa Lakota leader (about 1831–1890) who led resistance to US government policies.
Crazy Horse|crazy horse|an Oglala Lakota leader (about 1840–1877) who fought at the Battle of the Little Bighorn in 1876.
Geronimo|geronimo|an Apache leader (1829–1909) who resisted US and Mexican forces.
Robert E. Lee|robert lee|the commander of the Confederate Army of Northern Virginia (1807–1870) in the Civil War.
Ulysses S. Grant|grant general|the Union general (1822–1885) who won the Civil War and later became the 18th president.
Sojourner Truth|sojourner truth|an American abolitionist and women's rights activist (about 1797–1883).
Susan B. Anthony|susan anthony|an American women's rights leader (1820–1906) who fought for women's right to vote.
Elizabeth Cady Stanton|stanton|an American women's rights leader (1815–1902) who helped organize the Seneca Falls Convention in 1848.
Eleanor Roosevelt|eleanor roosevelt|the First Lady of the United States from 1933 to 1945 (1884–1962), later a UN delegate who helped write the Universal Declaration of Human Rights.
Booker T. Washington|booker washington|an American educator (1856–1915) who led the Tuskegee Institute.
W. E. B. Du Bois|du bois|an American sociologist and civil rights leader (1868–1963) who co-founded the NAACP.
George Washington Carver|carver|an American scientist (about 1864–1943) who developed hundreds of uses for peanuts and promoted crop rotation.
Thurgood Marshall|thurgood marshall|the first Black justice of the US Supreme Court (1908–1993), serving 1967–1991.
Ruth Bader Ginsburg|rbg|ginsburg|a US Supreme Court justice (1933–2020) who served from 1993 until her death and championed gender equality.
Sandra Day O'Connor|o'connor|the first woman on the US Supreme Court (1930–2023), serving 1981–2006.
Malcolm X|malcolm x|an American civil rights leader (1925–1965) and powerful speaker for Black empowerment.
John Lewis|john lewis|an American civil rights leader and congressman (1940–2020) who marched at Selma in 1965.
Cesar Chavez|chavez|an American labor leader (1927–1993) who co-founded the United Farm Workers union.
Harvey Milk|harvey milk|one of the first openly gay elected officials in the US (1930–1978), on San Francisco's Board of Supervisors.
Helen Keller|keller|an American author and activist (1880–1968) who was deaf and blind and learned to communicate with help from Anne Sullivan.
Mark Antony|mark antony|a Roman general and politician (83–30 BC), an ally of Julius Caesar and partner of Cleopatra.
Augustus|augustus caesar|the first Roman emperor (63 BC–14 AD), who ruled from 27 BC.
Nero|nero|a Roman emperor (37–68 AD), ruling from 54 AD, remembered for the Great Fire of Rome in 64 AD.
Charlemagne|charlemagne|a king of the Franks (about 747–814) crowned Emperor of the Romans in 800.
William the Conqueror|william conqueror|the Norman duke (about 1028–1087) who conquered England in 1066 at the Battle of Hastings.
Joan of Arc|joan arc|a French heroine (about 1412–1431) who led French forces in the Hundred Years' War and was burned at the stake.
King Henry VIII|henry viii|a king of England (1491–1547) who had six wives and broke from the Catholic Church to form the Church of England.
Queen Elizabeth I|elizabeth i|the queen of England from 1558 to 1603 (1533–1603), the last Tudor monarch.
Queen Victoria|victoria queen|the queen of the United Kingdom from 1837 to 1901 (1819–1901).
Marco Polo|marco polo|a Venetian merchant and traveler (1254–1324) whose account of China fascinated Europe.
Vasco da Gama|da gama|a Portuguese explorer (about 1460–1524) who first sailed from Europe to India around Africa (1497–1498).
Hernán Cortés|cortes|a Spanish conquistador (1485–1547) who conquered the Aztec Empire in 1521.
Francisco Pizarro|pizarro|a Spanish conquistador (about 1478–1541) who conquered the Inca Empire in the 1530s.
James Cook|captain cook|a British explorer (1728–1779) who mapped much of the Pacific, including New Zealand and Australia's east coast.
Ernest Shackleton|shackleton|an Irish-born British explorer (1874–1922) known for his Antarctic expeditions.
Roald Amundsen|amundsen|a Norwegian explorer (1872–1928) who led the first expedition to reach the South Pole, in 1911.
Edmund Hillary|hillary everest|a New Zealand mountaineer (1919–2008) who, with Tenzing Norgay, first climbed Mount Everest on May 29, 1953.
Tenzing Norgay|tenzing|a Sherpa mountaineer (1914–1986) who, with Edmund Hillary, first climbed Mount Everest in 1953.
Jacques Cousteau|cousteau|a French ocean explorer (1910–1997) who co-invented the Aqua-Lung scuba system.
Charles Lindbergh|lindbergh|an American aviator (1902–1974) who made the first solo nonstop flight across the Atlantic in 1927.
John Glenn|john glenn|the first American to orbit Earth (1962), later a US senator; he lived 1921–2016.
Alan Shepard|alan shepard|the first American in space (1961), who later walked on the Moon; he lived 1923–1998.
Mae Jemison|jemison|the first Black woman in space (1992), on the Space Shuttle Endeavour.
Valentina Tereshkova|tereshkova|a Soviet cosmonaut (born 1937) and the first woman in space, on June 16, 1963.
Vladimir Lenin|lenin|the Russian revolutionary (1870–1924) who led the Bolsheviks to power in 1917 and founded the Soviet state.
Joseph Stalin|stalin|the leader of the Soviet Union from the mid-1920s until his death (1878–1953).
Adolf Hitler|hitler|the dictator of Nazi Germany from 1933 to 1945 (1889–1945), responsible for World War II in Europe and the Holocaust.
Mao Zedong|mao|the founder of the People's Republic of China in 1949 and its leader until his death (1893–1976).
Fidel Castro|castro|the leader of Cuba from 1959 to 2008 (1926–2016).
Mikhail Gorbachev|gorbachev|the last leader of the Soviet Union (1931–2022), from 1985 to 1991.
Margaret Thatcher|thatcher|the UK's first female prime minister (1925–2013), serving 1979–1990.
Charles de Gaulle|de gaulle|a French general and president (1890–1970) who led Free France in World War II.
Simón Bolívar|bolivar|a Venezuelan leader (1783–1830) who led the independence of much of South America from Spain.
Dalai Lama|dalai lama|the spiritual leader of Tibetan Buddhism; the 14th Dalai Lama, Tenzin Gyatso, was born in 1935.
Martin Luther|martin luther reformation|a German monk (1483–1546) whose 95 Theses (1517) began the Protestant Reformation.
Buddha|siddhartha gautama|Siddhartha Gautama, the founder of Buddhism, who lived in ancient India around the 5th century BC.
Muhammad|prophet muhammad|the prophet of Islam (about 570–632), born in Mecca.
Jesus|jesus christ|the central figure of Christianity, a Jewish teacher from Nazareth who lived in the 1st century AD.
Moses|moses|the prophet who, in the Hebrew Bible, led the Israelites out of Egypt and received the Ten Commandments.
Saint Patrick|saint patrick|a 5th-century Christian missionary and the patron saint of Ireland; Saint Patrick's Day is March 17.
Saint Nicholas|saint nicholas|a 4th-century Christian bishop of Myra (in modern Turkey) whose legend inspired Santa Claus.
Rembrandt|rembrandt|a Dutch painter (1606–1669) known for The Night Watch and his self-portraits.
Raphael|raphael|an Italian Renaissance painter (1483–1520) known for The School of Athens.
Salvador Dalí|dali|a Spanish surrealist painter (1904–1989) known for The Persistence of Memory (the melting clocks).
Andy Warhol|warhol|an American pop artist (1928–1987) known for Campbell's Soup Cans and portraits of Marilyn Monroe.
Georgia O'Keeffe|o'keeffe|an American painter (1887–1986) known for large flowers and New Mexico landscapes.
Henri Matisse|matisse|a French artist (1869–1954) known for bold color and paper cut-outs.
Paul Cézanne|cezanne|a French painter (1839–1906) whose work bridged Impressionism and Cubism.
Edvard Munch|munch|a Norwegian painter (1863–1944) best known for The Scream.
Johannes Vermeer|vermeer|a Dutch painter (1632–1675) known for Girl with a Pearl Earring.
Jackson Pollock|pollock|an American painter (1912–1956) known for drip painting.
Banksy|banksy|an anonymous street artist from England known for political graffiti.
Bob Ross|bob ross|an American painter and TV host (1942–1995) of The Joy of Painting, famous for "happy little trees".
Frederick Law Olmsted|olmsted|an American landscape architect (1822–1903) who co-designed New York's Central Park.
Frank Lloyd Wright|frank lloyd wright|an American architect (1867–1959) known for Fallingwater and the Guggenheim Museum.
Antoni Gaudí|gaudi|a Spanish architect (1852–1926) known for Barcelona's Sagrada Família.
Leo Tolstoy|tolstoy|a Russian novelist (1828–1910) who wrote War and Peace and Anna Karenina.
Fyodor Dostoevsky|dostoevsky|a Russian novelist (1821–1881) who wrote Crime and Punishment and The Brothers Karamazov.
Victor Hugo|victor hugo|a French writer (1802–1885) who wrote Les Misérables and The Hunchback of Notre-Dame.
Miguel de Cervantes|cervantes|a Spanish writer (1547–1616) who wrote Don Quixote.
Dante Alighieri|dante|an Italian poet (about 1265–1321) who wrote the Divine Comedy, including the Inferno.
Geoffrey Chaucer|chaucer|an English poet (about 1343–1400) who wrote The Canterbury Tales.
John Milton|milton|an English poet (1608–1674) who wrote Paradise Lost.
Emily Dickinson|dickinson|an American poet (1830–1886) who wrote nearly 1,800 poems, most published after her death.
Walt Whitman|whitman|an American poet (1819–1892) known for Leaves of Grass.
Robert Frost|frost poet|an American poet (1874–1963) known for "The Road Not Taken" and "Stopping by Woods on a Snowy Evening".
Langston Hughes|langston hughes|an American poet (1901–1967) and a leader of the Harlem Renaissance.
Toni Morrison|morrison|an American novelist (1931–2019) who wrote Beloved; Nobel Prize in Literature 1993.
Harper Lee|harper lee|an American novelist (1926–2016) who wrote To Kill a Mockingbird (1960).
F. Scott Fitzgerald|fitzgerald|an American novelist (1896–1940) who wrote The Great Gatsby (1925).
John Steinbeck|steinbeck|an American novelist (1902–1968) who wrote The Grapes of Wrath and Of Mice and Men; Nobel Prize 1962.
George Orwell|orwell|an English writer (1903–1950) who wrote 1984 and Animal Farm.
J. R. R. Tolkien|tolkien|an English writer and professor (1892–1973) who wrote The Hobbit and The Lord of the Rings.
C. S. Lewis|cs lewis|a British writer (1898–1963) who wrote The Chronicles of Narnia.
Roald Dahl|dahl|a British writer (1916–1990) who wrote Charlie and the Chocolate Factory and Matilda.
Agatha Christie|christie|an English mystery writer (1890–1976) who created Hercule Poirot and Miss Marple; the best-selling novelist ever.
Arthur Conan Doyle|conan doyle|a British writer (1859–1930) who created Sherlock Holmes.
Stephen King|stephen king|an American writer (born 1947) of horror novels like It, The Shining and Carrie.
Lewis Carroll|lewis carroll|the pen name of Charles Dodgson (1832–1898), an English writer who wrote Alice's Adventures in Wonderland.
Louisa May Alcott|alcott|an American novelist (1832–1888) who wrote Little Women.
Mary Shelley|mary shelley|an English novelist (1797–1851) who wrote Frankenstein (1818).
Hans Christian Andersen|andersen|a Danish writer (1805–1875) of fairy tales like The Little Mermaid and The Ugly Duckling.
Brothers Grimm|grimm|Jacob and Wilhelm Grimm, German brothers who collected fairy tales like Cinderella and Hansel and Gretel (first published 1812).
Aesop|aesop|an ancient Greek storyteller (about 620–564 BC) credited with fables like The Tortoise and the Hare.
Beverly Cleary|cleary|an American children's author (1916–2021) who wrote the Ramona books.
Shel Silverstein|silverstein|an American writer (1930–1999) of The Giving Tree and Where the Sidewalk Ends.
Judy Blume|judy blume|an American author (born 1938) of books for kids and teens, like Are You There God? It's Me, Margaret.
Frédéric Chopin|chopin|a Polish composer and pianist (1810–1849) known for his piano music.
Pyotr Ilyich Tchaikovsky|tchaikovsky|a Russian composer (1840–1893) who wrote The Nutcracker and Swan Lake.
Antonio Vivaldi|vivaldi|an Italian composer (1678–1741) known for The Four Seasons.
George Frideric Handel|handel|a German-British composer (1685–1759) who wrote Messiah.
Joseph Haydn|haydn|an Austrian composer (1732–1809) called the father of the symphony.
Richard Wagner|wagner|a German composer (1813–1883) known for his operas, including the Ring cycle.
Giuseppe Verdi|verdi|an Italian opera composer (1813–1901) who wrote Aida and La Traviata.
Louis Armstrong|armstrong jazz|an American jazz trumpeter and singer (1901–1971), nicknamed Satchmo.
Duke Ellington|ellington|an American jazz composer and bandleader (1899–1974).
Frank Sinatra|sinatra|an American singer and actor (1915–1998).
Ray Charles|ray charles|an American singer and pianist (1930–2004) who helped create soul music.
Aretha Franklin|aretha|an American singer (1942–2018) known as the Queen of Soul.
Johnny Cash|johnny cash|an American country singer (1932–2003), the "Man in Black".
Dolly Parton|dolly parton|an American country singer, songwriter and actress (born 1946).
Bob Dylan|dylan|an American singer-songwriter (born 1941); Nobel Prize in Literature 2016.
Jimi Hendrix|hendrix|an American rock guitarist (1942–1970).
Bob Marley|marley|a Jamaican reggae musician (1945–1981).
Freddie Mercury|freddie mercury|the lead singer of the British rock band Queen (1946–1991).
John Lennon|lennon|a member of the Beatles (1940–1980), killed in New York in 1980.
Paul McCartney|mccartney|a member of the Beatles (born 1942).
Prince|prince musician|an American musician (1958–2016) known for Purple Rain.
Whitney Houston|whitney houston|an American singer (1963–2012).
Madonna|madonna|an American singer (born 1958) known as the Queen of Pop.
Tupac Shakur|tupac|an American rapper and actor (1971–1996).
The Notorious B.I.G.|biggie|notorious big|an American rapper (1972–1997), also known as Biggie Smalls.
Beyoncé|beyonce|an American singer (born 1981) who has won more Grammy Awards than anyone else.
Taylor Swift|taylor swift|an American singer-songwriter (born 1989) whose Eras Tour (2023–2024) became the highest-grossing concert tour ever.
Charlie Chaplin|chaplin|an English comic actor and filmmaker (1889–1977) of the silent film era.
Marilyn Monroe|marilyn monroe|an American actress (1926–1962) and one of the most famous film stars ever.
Audrey Hepburn|audrey hepburn|a British actress (1929–1993) known for Breakfast at Tiffany's and Roman Holiday.
Alfred Hitchcock|hitchcock|an English film director (1899–1980) known for suspense films like Psycho.
Steven Spielberg|spielberg|an American film director (born 1946) of Jaws, E.T. and Jurassic Park.
Jim Henson|henson|an American puppeteer (1936–1990) who created the Muppets.
Fred Rogers|mister rogers|mr rogers|an American TV host (1928–2003) of Mister Rogers' Neighborhood.
Lucille Ball|lucille ball|an American comedian and actress (1911–1989), star of I Love Lucy.
Jesse Owens|jesse owens|an American track athlete (1913–1980) who won four gold medals at the 1936 Berlin Olympics.
Jim Thorpe|jim thorpe|an American athlete (1887–1953) who won Olympic gold in the pentathlon and decathlon in 1912.
Lou Gehrig|gehrig|an American baseball player for the Yankees (1903–1941); ALS is often called Lou Gehrig's disease.
Hank Aaron|hank aaron|an American baseball player (1934–2021) who broke Babe Ruth's career home run record in 1974.
Willie Mays|willie mays|an American baseball player (1931–2024), one of the greatest center fielders.
Shohei Ohtani|ohtani|a Japanese baseball player (born 1994) who both pitches and hits, playing for the Los Angeles Dodgers.
Wayne Gretzky|gretzky|a Canadian hockey player (born 1961) known as "The Great One", holder of the NHL's career scoring records.
Tom Brady|brady|an American football quarterback (born 1977) who won seven Super Bowls, the most of any player.
Peyton Manning|peyton manning|an American football quarterback (born 1976) who won two Super Bowls.
Patrick Mahomes|mahomes|an American football quarterback (born 1995) for the Kansas City Chiefs who has won three Super Bowls.
Jerry Rice|jerry rice|an American football receiver (born 1962) who holds the NFL career records for catches and receiving yards.
Walter Payton|walter payton|an American football running back (1954–1999) for the Chicago Bears.
LeBron James|lebron|an American basketball player (born 1984) and the NBA's all-time leading scorer.
Kobe Bryant|kobe|an American basketball player (1978–2020) who won five NBA titles with the Lakers.
Magic Johnson|magic johnson|an American basketball player (born 1959) who won five NBA titles with the Lakers.
Larry Bird|larry bird|an American basketball player (born 1956) who won three NBA titles with the Boston Celtics.
Kareem Abdul-Jabbar|kareem|an American basketball player (born 1947) who won six NBA titles.
Wilt Chamberlain|wilt chamberlain|an American basketball player (1936–1999) who once scored 100 points in an NBA game (1962).
Stephen Curry|steph curry|an American basketball player (born 1988) for the Golden State Warriors, the NBA's career leader in three-pointers.
Caitlin Clark|caitlin clark|an American basketball player (born 2002), NCAA Division I's all-time leading scorer, who plays for the WNBA's Indiana Fever.
Tiger Woods|tiger woods|an American golfer (born 1975) who has won 15 major championships.
Jack Nicklaus|nicklaus|an American golfer (born 1940) who won a record 18 major championships.
Roger Federer|federer|a Swiss tennis player (born 1981) who won 20 Grand Slam singles titles.
Rafael Nadal|nadal|a Spanish tennis player (born 1986) who won 22 Grand Slam singles titles, including a record 14 French Opens.
Novak Djokovic|djokovic|a Serbian tennis player (born 1987) who has won a men's-record 24 Grand Slam singles titles.
Billie Jean King|billie jean king|an American tennis champion (born 1943) and advocate for equality in sports.
Simone Biles|biles|an American gymnast (born 1997), the most decorated gymnast in history.
Lionel Messi|messi|an Argentine soccer player (born 1987) who won the 2022 World Cup and a record eight Ballon d'Or awards.
Cristiano Ronaldo|ronaldo|a Portuguese soccer player (born 1985), the top scorer in men's international soccer.
Diego Maradona|maradona|an Argentine soccer player (1960–2020) who led Argentina to the 1986 World Cup.
Mia Hamm|mia hamm|an American soccer player (born 1972) who won two World Cups and two Olympic golds.
Muhammad Yunus|yunus|a Bangladeshi economist (born 1940) who pioneered microcredit; Nobel Peace Prize 2006.
Alfred Nobel|alfred nobel|a Swedish chemist (1833–1896) who invented dynamite and founded the Nobel Prizes in his will.
Louis Braille|braille|a Frenchman (1809–1852), blind from childhood, who invented the braille writing system.
Noah Webster|noah webster|an American lexicographer (1758–1843) whose dictionary set American English spellings like "color".
Samuel Morse|morse|an American inventor (1791–1872) who helped develop the electric telegraph and Morse code.
Guglielmo Marconi|marconi|an Italian inventor (1874–1937) known for long-distance radio transmission.
Hedy Lamarr|lamarr|an Austrian-American actress and inventor (1914–2000) whose frequency-hopping idea helped lead to Wi-Fi and Bluetooth.
Garrett Morgan|garrett morgan|an American inventor (1877–1963) who patented an early traffic signal and a safety hood (gas mask).
Madam C. J. Walker|cj walker|an American businesswoman (1867–1919) who built a hair-care company and is often called America's first self-made female millionaire.
Levi Strauss|levi strauss|a German-American businessman (1829–1902) who, with Jacob Davis, made the first riveted blue jeans in 1873.
`;
type Person = { name: string; names: string[]; bio: string };
const PEOPLE2: Person[] = MORE.trim().split("\n").map((l) => { const p = l.split("|"); return { name: p[0], names: [p[0], ...p.slice(1, -1)], bio: p[p.length - 1] }; });
export const people2Count = () => PEOPLE2.length + PRES.length * 3;

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** Presidents' vice presidents, birthplaces and years; "who was X" for the people above. */
export function people2Answer(q: string, presidentNumber: (q: string) => { n: number; name: string }[] | null): string | null {
  const t = q.toLowerCase();
  if (/\bpresidents?\b|\bvice\b|\bvp\b/.test(t) || /\b(born|die|died|from|home state|how old)\b/.test(t)) {
    const ps = presidentNumber(q);
    if (ps?.length) {
      const name = ps[0].name, info = ps.map((p) => PRES[p.n - 1]);
      if (/\b(vice|vp|running mate)\b/.test(t)) return `${name}'s vice president${info.map((i) => i.vp).join(", ").includes(",") ? "s were" : " was"} ${[...new Set(info.flatMap((i) => i.vp.split(", ")))].join(", ").replace(/, ([^,]*)$/, " and $1")}.`.replace(/was none\./, "had no vice president: the office was empty after he took over.");
      if (/\bborn\b|\bfrom\b|\bhome state\b|\bwhere\b/.test(t)) return `${name} was born in ${info[0].state}${/born/.test(info[0].life) ? ` (${info[0].life})` : ` (${info[0].life.split("–")[0]})`}.`;
      if (/\b(die|died|death|how old|lived|alive)\b/.test(t)) return /born/.test(info[0].life) ? `${name} was ${info[0].life}.` : `${name} lived ${info[0].life}.`;
    }
  }
  const m = /\b(?:who (?:is|was|were)|tell me about|who's|facts about)\s+(.+?)(?:\?|$)/i.exec(q);
  if (!m) return null;
  const person = findEntity(m[1], PEOPLE2, (p) => p.names);
  if (!person) return null;
  if (plainWords(m[1]).filter((w) => !["the", "a", "an", "famous"].includes(w)).length > plainWords([...person.names].sort((a, b) => b.length - a.length)[0]).length + 2) return null;
  const bio = person.bio;
  const alive = /\(born|\bsince\b|present|born \d/.test(bio);
  const plural = /^(Brothers Grimm)$/.test(person.name);
  const verb = plural ? "were" : /^(Harland Sanders|Siddhartha|Jacob and)/.test(bio) ? "was" : alive ? "is" : /\d{4}\)|BC\)|AD\)|\d{4}–\d{4}|death|until|century|lived/.test(bio) ? "was" : "is";
  return /^(Harland|Siddhartha|Jacob)/.test(bio) ? `${person.name}: ${bio}` : `${person.name} ${verb} ${bio}`;
}
export { ord };
addVocab(() => PRES + MORE);
