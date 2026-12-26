// Arise Offline AI: inventions, books, art, history and animals, as tables that each answer several questions.
// Written Dec 23, 2026. Only settled facts (who invented, who wrote, when it happened), nothing that changes.
import type { Fact } from "./facts";
import { ANIMALS2, INVENTIONS2, BOOKS2, EVENTS2 } from "./library2";

const lines = (s: string) => s.trim().split("\n").filter((l) => l.trim()).map((l) => l.split("|").map((x) => x.trim()));

// Thing | words that name it | who | when
const INVENTIONS = `
the telephone|telephone|Alexander Graham Bell|1876 (first US patent)
the light bulb|light bulb|lightbulb|Thomas Edison (with others before him, like Joseph Swan)|1879 (practical long-lasting bulb)
the airplane|airplane|aeroplane|plane|the Wright brothers|1903
the printing press|printing press|Johannes Gutenberg|about 1440
the World Wide Web|world wide web|www|Tim Berners-Lee|1989
the internet|internet|many people; Vint Cerf and Bob Kahn designed its core TCP/IP rules|1970s (ARPANET first linked computers in 1969)
the radio|radio|Guglielmo Marconi (building on work by Tesla and others)|1890s
the television|television|tv|Philo Farnsworth (electronic TV) and John Logie Baird (mechanical TV)|1920s
the steam engine|steam engine|James Watt improved it greatly (Thomas Newcomen built an earlier one in 1712)|1769 (Watt's patent)
the car|car|automobile|Karl Benz|1886 (first practical gasoline car)
the phonograph|phonograph|record player|Thomas Edison|1877
the telegraph|telegraph|morse code|Samuel Morse (with Alfred Vail)|1830s–1844
the computer|computer|Charles Babbage designed the first mechanical computer (1830s); the first electronic general-purpose computer, ENIAC, was built by John Mauchly and J. Presper Eckert|1945
the iPhone|iphone|Apple, led by Steve Jobs|2007
the personal computer mouse|computer mouse|mouse|Douglas Engelbart|1964
penicillin|penicillin|Alexander Fleming (discovered it)|1928
the polio vaccine|polio vaccine|Jonas Salk|1955 (announced safe and effective)
the smallpox vaccine|vaccine|smallpox|Edward Jenner|1796
the X-ray|x ray|xray|x-rays|Wilhelm Röntgen (discovered them)|1895
dynamite|dynamite|Alfred Nobel|1867
the cotton gin|cotton gin|Eli Whitney|1793
the sewing machine|sewing machine|Elias Howe (Isaac Singer improved it)|1846
the elevator safety brake|elevator|Elisha Otis|1852
the bicycle|bicycle|bike|Karl Drais built the first two-wheeler (1817); pedals came in the 1860s|1817
the microwave oven|microwave|Percy Spencer|1945
the refrigerator|refrigerator|fridge|Jacob Perkins built the first working one; electric home fridges came in the 1910s–1920s|1834
the battery|battery|Alessandro Volta|1800
the camera|camera|photography|photograph|Joseph Nicéphore Niépce took the first surviving photo; Louis Daguerre made photography practical|1826–1839
the motion picture camera|movie camera|Thomas Edison and William Dickson (Kinetograph); the Lumière brothers showed films to audiences in 1895|1891
the telescope|telescope|Hans Lippershey (first patent application); Galileo improved it|1608
the microscope|microscope|Zacharias Janssen is often credited; Antonie van Leeuwenhoek made it famous|about 1590
the thermometer|thermometer|Galileo (early thermoscope); Daniel Fahrenheit made the mercury thermometer|1714
the Fahrenheit scale|fahrenheit scale|Daniel Gabriel Fahrenheit|1724
the Celsius scale|celsius scale|Anders Celsius|1742
the periodic table|periodic table|Dmitri Mendeleev|1869
the theory of relativity|relativity|Albert Einstein|1905 (special) and 1915 (general)
calculus|calculus|Isaac Newton and Gottfried Leibniz (separately)|1660s–1680s
the lightning rod|lightning rod|Benjamin Franklin|1752
bifocals|bifocals|Benjamin Franklin|1780s
the zipper|zipper|Whitcomb Judson (early version); Gideon Sundback made the modern zipper|1913
Velcro|velcro|George de Mestral|1955
the ballpoint pen|ballpoint pen|pen|László Bíró|1938
the pencil eraser|eraser|Hymen Lipman (pencil with attached eraser)|1858
the paper|paper|Cai Lun in China|about 105 AD
gunpowder|gunpowder|Chinese alchemists|9th century
the compass|compass|China|about 200 BC (as a lodestone), used for navigation by the 11th century
the wheel|wheel|Mesopotamia (in modern Iraq)|about 3500 BC
the GPS|gps|the US Department of Defense|1973 (fully working by 1995)
email|email|e-mail|Ray Tomlinson (first network email, and the @ sign)|1971
the cell phone|cell phone|mobile phone|cellphone|Martin Cooper at Motorola (first handheld call)|1973
the video game|video game|William Higinbotham made "Tennis for Two"; Pong (1972) was the first hit|1958
the jet engine|jet engine|Frank Whittle and Hans von Ohain (separately)|1930s
the helicopter|helicopter|Igor Sikorsky (first practical one)|1939
the parachute|parachute|Louis-Sébastien Lenormand (first modern one); Leonardo da Vinci sketched one earlier|1783
the hot air balloon|hot air balloon|the Montgolfier brothers|1783
the rocket (liquid fuel)|liquid fuel rocket|rocket|Robert Goddard|1926
the nuclear reactor|nuclear reactor|Enrico Fermi|1942
the transistor|transistor|John Bardeen, Walter Brattain and William Shockley at Bell Labs|1947
the laser|laser|Theodore Maiman (first working laser)|1960
the barcode|barcode|bar code|Norman Joseph Woodland and Bernard Silver|1952 (patent)
the QR code|qr code|Masahiro Hara at Denso Wave|1994
the Post-it note|post it|sticky note|Spencer Silver and Art Fry at 3M|1970s (sold from 1980)
the Rubik's Cube|rubiks cube|rubik|Ernő Rubik|1974
LEGO bricks|lego|Ole Kirk Christiansen's company LEGO (the modern brick in 1958)|1949
the frisbee|frisbee|Walter Morrison|1948
basketball|basketball|James Naismith|1891
volleyball|volleyball|William G. Morgan|1895
the potato chip|potato chip|chips|George Crum is the popular story; the recipe appeared in cookbooks earlier|1853 (legend)
the sandwich|sandwich|named after John Montagu, the 4th Earl of Sandwich|1760s
the chocolate chip cookie|chocolate chip cookie|Ruth Wakefield at the Toll House Inn|1938
the ice cream cone|ice cream cone|made popular at the 1904 St. Louis World's Fair|1904
the crossword puzzle|crossword|Arthur Wynne|1913
the traffic light|traffic light|stop light|J. P. Knight (gas-lit, London, 1868); Garrett Morgan patented a three-position signal in 1923|1868
the windshield wiper|windshield wiper|Mary Anderson|1903
the dishwasher|dishwasher|Josephine Cochrane|1886
Kevlar|kevlar|Stephanie Kwolek|1965
the home security system|home security system|Marie Van Brittan Brown|1966
the Super Soaker|super soaker|Lonnie Johnson|1990
the electric guitar|electric guitar|George Beauchamp and Adolph Rickenbacker (first commercial one); Les Paul and Leo Fender made it famous|1931
the piano|piano|Bartolomeo Cristofori|about 1700
the stethoscope|stethoscope|René Laennec|1816
insulin as a treatment|insulin|Frederick Banting and Charles Best|1921–1922
the pacemaker|pacemaker|Wilson Greatbatch (implantable)|1958–1960
`;
// Book | words that name it | author | year
const BOOKS = `
To Kill a Mockingbird|mockingbird|Harper Lee|1960
1984|1984|nineteen eighty four|George Orwell|1949
Animal Farm|animal farm|George Orwell|1945
The Great Gatsby|gatsby|F. Scott Fitzgerald|1925
Pride and Prejudice|pride prejudice|Jane Austen|1813
Romeo and Juliet|romeo juliet|William Shakespeare|about 1595
Hamlet|hamlet|William Shakespeare|about 1600
Macbeth|macbeth|William Shakespeare|about 1606
The Catcher in the Rye|catcher rye|J. D. Salinger|1951
Moby-Dick|moby dick|Herman Melville|1851
The Lord of the Rings|lord rings|J. R. R. Tolkien|1954–1955
The Hobbit|hobbit|J. R. R. Tolkien|1937
Harry Potter (seven books)|harry potter|J. K. Rowling|1997–2007
Harry Potter and the Sorcerer's Stone|sorcerers stone|philosophers stone|J. K. Rowling|1997
The Hunger Games|hunger games|Suzanne Collins|2008
Twilight|twilight|Stephenie Meyer|2005
The Chronicles of Narnia|narnia|C. S. Lewis|1950–1956
Charlotte's Web|charlottes web|E. B. White|1952
The Cat in the Hat|cat hat|Dr. Seuss|1957
Green Eggs and Ham|green eggs ham|Dr. Seuss|1960
Where the Wild Things Are|wild things|Maurice Sendak|1963
The Very Hungry Caterpillar|hungry caterpillar|Eric Carle|1969
Goodnight Moon|goodnight moon|Margaret Wise Brown|1947
Little Women|little women|Louisa May Alcott|1868
Frankenstein|frankenstein|Mary Shelley|1818
Dracula|dracula|Bram Stoker|1897
The Adventures of Tom Sawyer|tom sawyer|Mark Twain|1876
Adventures of Huckleberry Finn|huckleberry finn|huck finn|Mark Twain|1884
Of Mice and Men|mice men|John Steinbeck|1937
The Grapes of Wrath|grapes wrath|John Steinbeck|1939
Lord of the Flies|lord flies|William Golding|1954
Fahrenheit 451|fahrenheit 451|Ray Bradbury|1953
Brave New World|brave new world|Aldous Huxley|1932
The Odyssey|odyssey|Homer|about 700 BC
The Iliad|iliad|Homer|about 750 BC
War and Peace|war peace|Leo Tolstoy|1869
Crime and Punishment|crime punishment|Fyodor Dostoevsky|1866
Don Quixote|don quixote|Miguel de Cervantes|1605–1615
Les Misérables|les miserables|Victor Hugo|1862
A Tale of Two Cities|tale two cities|Charles Dickens|1859
Oliver Twist|oliver twist|Charles Dickens|1838
A Christmas Carol|christmas carol|Charles Dickens|1843
Great Expectations|great expectations|Charles Dickens|1861
Jane Eyre|jane eyre|Charlotte Brontë|1847
Wuthering Heights|wuthering heights|Emily Brontë|1847
The Scarlet Letter|scarlet letter|Nathaniel Hawthorne|1850
The Diary of a Young Girl|diary young girl|anne frank diary|Anne Frank|1947
On the Origin of Species|origin species|Charles Darwin|1859
The Old Man and the Sea|old man sea|Ernest Hemingway|1952
The Outsiders|outsiders|S. E. Hinton|1967
The Giver|giver|Lois Lowry|1993
Wonder|wonder book|R. J. Palacio|2012
Diary of a Wimpy Kid|wimpy kid|Jeff Kinney|2007
Percy Jackson and the Olympians|percy jackson|Rick Riordan|2005–2009
The Alchemist|alchemist|Paulo Coelho|1988
The Little Prince|little prince|Antoine de Saint-Exupéry|1943
Alice's Adventures in Wonderland|alice wonderland|Lewis Carroll|1865
The Wonderful Wizard of Oz|wizard oz|L. Frank Baum|1900
Peter Pan|peter pan|J. M. Barrie|1904 (play), 1911 (novel)
Matilda|matilda|Roald Dahl|1988
Charlie and the Chocolate Factory|chocolate factory|Roald Dahl|1964
The BFG|bfg|Roald Dahl|1982
James and the Giant Peach|giant peach|Roald Dahl|1961
Gone with the Wind|gone wind|Margaret Mitchell|1936
The Color Purple|color purple|Alice Walker|1982
Beloved|beloved|Toni Morrison|1987
I Know Why the Caged Bird Sings|caged bird|Maya Angelou|1969
The Kite Runner|kite runner|Khaled Hosseini|2003
The Da Vinci Code|da vinci code|Dan Brown|2003
The Hitchhiker's Guide to the Galaxy|hitchhikers guide|Douglas Adams|1979
Dune|dune|Frank Herbert|1965
The Shining|shining|Stephen King|1977
It|it novel|Stephen King|1986
Gulliver's Travels|gullivers travels|Jonathan Swift|1726
Robinson Crusoe|robinson crusoe|Daniel Defoe|1719
Treasure Island|treasure island|Robert Louis Stevenson|1883
The Jungle Book|jungle book|Rudyard Kipling|1894
Anne of Green Gables|green gables|L. M. Montgomery|1908
The Secret Garden|secret garden|Frances Hodgson Burnett|1911
Black Beauty|black beauty|Anna Sewell|1877
Where the Red Fern Grows|red fern|Wilson Rawls|1961
Hatchet|hatchet|Gary Paulsen|1987
Holes|holes book|Louis Sachar|1998
Bridge to Terabithia|terabithia|Katherine Paterson|1977
The Art of War|art war|Sun Tzu|about 500 BC
The Prince|the prince machiavelli|Niccolò Machiavelli|1532
The Communist Manifesto|communist manifesto|Karl Marx and Friedrich Engels|1848
The Wealth of Nations|wealth nations|Adam Smith|1776
Common Sense|common sense pamphlet|Thomas Paine|1776
Uncle Tom's Cabin|uncle toms cabin|Harriet Beecher Stowe|1852
The Road|the road mccarthy|Cormac McCarthy|2006
Atomic Habits|atomic habits|James Clear|2018
The 7 Habits of Highly Effective People|7 habits|seven habits|Stephen Covey|1989
How to Win Friends and Influence People|win friends influence|Dale Carnegie|1936
Think and Grow Rich|think grow rich|Napoleon Hill|1937
Rich Dad Poor Dad|rich dad poor dad|Robert Kiyosaki|1997
The Power of Now|power now|Eckhart Tolle|1997
Sapiens|sapiens|Yuval Noah Harari|2011
`;
// Work | words | artist | when | where it is
const ART = `
the Mona Lisa|mona lisa|Leonardo da Vinci|about 1503–1519|the Louvre in Paris
The Last Supper|last supper|Leonardo da Vinci|1495–1498|Santa Maria delle Grazie in Milan
The Starry Night|starry night|Vincent van Gogh|1889|the Museum of Modern Art in New York
Sunflowers|sunflowers painting|Vincent van Gogh|1888|several versions; one is in the National Gallery, London
The Scream|scream painting|Edvard Munch|1893|Oslo, Norway
Girl with a Pearl Earring|pearl earring|Johannes Vermeer|about 1665|the Mauritshuis in The Hague
The Persistence of Memory|persistence memory|melting clocks|Salvador Dalí|1931|the Museum of Modern Art in New York
Guernica|guernica|Pablo Picasso|1937|the Reina Sofía museum in Madrid
the Sistine Chapel ceiling|sistine chapel|Michelangelo|1508–1512|Vatican City
David|statue david|michelangelo david|Michelangelo|1501–1504|the Galleria dell'Accademia in Florence
The Birth of Venus|birth venus|Sandro Botticelli|about 1485|the Uffizi Gallery in Florence
The Night Watch|night watch|Rembrandt|1642|the Rijksmuseum in Amsterdam
American Gothic|american gothic|Grant Wood|1930|the Art Institute of Chicago
The Thinker|thinker statue|Auguste Rodin|1880s|the Musée Rodin in Paris (and many casts)
Water Lilies|water lilies|Claude Monet|1896–1926|many museums, including the Musée de l'Orangerie in Paris
The Great Wave off Kanagawa|great wave|Katsushika Hokusai|about 1831|prints in many museums
Campbell's Soup Cans|soup cans|Andy Warhol|1962|the Museum of Modern Art in New York
The Kiss|the kiss klimt|Gustav Klimt|1907–1908|the Belvedere in Vienna
Nighthawks|nighthawks|Edward Hopper|1942|the Art Institute of Chicago
Washington Crossing the Delaware|crossing delaware|Emanuel Leutze|1851|the Metropolitan Museum of Art in New York
the Statue of Liberty|statue liberty|Frédéric Auguste Bartholdi (design); Gustave Eiffel (inner frame)|dedicated 1886|Liberty Island in New York Harbor
Mount Rushmore|mount rushmore|Gutzon Borglum (finished by his son Lincoln)|1927–1941|the Black Hills of South Dakota
the Eiffel Tower|eiffel tower|Gustave Eiffel's company|1887–1889|Paris
`;
// Event | words | when and what
const EVENTS = `
World War I|world war 1|world war one|ww1|wwi|first world war|was fought from 1914 to 1918, between the Allies (including France, the UK, Russia and, from 1917, the US) and the Central Powers (Germany, Austria-Hungary, the Ottoman Empire and Bulgaria). It ended with the armistice of November 11, 1918.
World War II|world war 2|world war two|ww2|wwii|second world war|was fought from 1939 to 1945. It began when Germany invaded Poland on September 1, 1939, the US joined after Pearl Harbor (December 7, 1941), and it ended in Europe on May 8, 1945 (V-E Day) and in Asia on September 2, 1945, when Japan formally surrendered.
the American Civil War|civil war|was fought from 1861 to 1865 between the Union (North) and the Confederacy (South). It began at Fort Sumter on April 12, 1861 and ended with Lee's surrender at Appomattox on April 9, 1865. Slavery was abolished by the 13th Amendment in 1865.
the American Revolution|american revolution|revolutionary war|was fought from 1775 to 1783. The colonies declared independence on July 4, 1776, and the Treaty of Paris (1783) ended the war.
the Declaration of Independence|declaration independence|was adopted on July 4, 1776, in Philadelphia. Thomas Jefferson was its main author.
the US Constitution|constitution signed|was signed on September 17, 1787, in Philadelphia, and took effect in 1789.
the Bill of Rights|bill rights|— the first 10 amendments to the US Constitution — was ratified on December 15, 1791.
the Moon landing|moon landing|landed moon|land moon|landing moon|walk moon|walked moon|apollo 11|happened on July 20, 1969: Apollo 11's Neil Armstrong and Buzz Aldrin walked on the Moon while Michael Collins orbited.
the sinking of the Titanic|titanic sink|titanic sank|titanic|happened on April 15, 1912, after the ship hit an iceberg on its first voyage. About 1,500 people died.
the attack on Pearl Harbor|pearl harbor|happened on December 7, 1941, when Japan attacked the US naval base in Hawaii, bringing the US into World War II.
the September 11 attacks|9 11|september 11|9/11|twin towers|happened on September 11, 2001, when terrorists hijacked four planes, hitting the World Trade Center and the Pentagon; nearly 3,000 people were killed.
the fall of the Berlin Wall|berlin wall|happened on November 9, 1989. Germany reunified on October 3, 1990.
the end of the Soviet Union|soviet union collapse|ussr end|soviet union end|happened on December 26, 1991.
the Great Depression|great depression|began with the stock market crash of October 1929 and lasted through the 1930s.
the stock market crash of 1929|stock market crash|black tuesday|happened on October 29, 1929 (Black Tuesday).
the French Revolution|french revolution|began in 1789 with the storming of the Bastille on July 14 and lasted until 1799.
the fall of Rome|fall rome|roman empire fall|happened in 476 AD for the Western Roman Empire; the Eastern (Byzantine) Empire lasted until 1453.
the signing of the Magna Carta|magna carta|happened in 1215, in England.
Columbus's first voyage|columbus america|columbus sail|columbus discover|reached the Bahamas on October 12, 1492.
the Mayflower's arrival|mayflower|happened in November 1620, when the Pilgrims landed at Cape Cod and founded Plymouth Colony.
the first Thanksgiving|first thanksgiving|was held in 1621 by the Pilgrims and the Wampanoag people at Plymouth.
the Emancipation Proclamation|emancipation proclamation|was issued by Abraham Lincoln on January 1, 1863.
Lincoln's assassination|lincoln assassinated|lincoln shot|lincoln killed|happened on April 14, 1865 (he died the next morning), at Ford's Theatre in Washington, D.C.
JFK's assassination|kennedy assassinated|kennedy shot|jfk assassinated|jfk shot|happened on November 22, 1963, in Dallas, Texas.
women's right to vote in the US|women vote|19th amendment|women suffrage|came with the 19th Amendment, ratified on August 18, 1920.
the Civil Rights Act|civil rights act|was signed on July 2, 1964, banning discrimination based on race, color, religion, sex or national origin.
the "I Have a Dream" speech|i have a dream|was given by Martin Luther King Jr. on August 28, 1963, at the March on Washington.
Brown v. Board of Education|brown board|was decided on May 17, 1954, ending legal segregation in US public schools.
the Montgomery bus boycott|bus boycott|ran from December 1955 to December 1956, after Rosa Parks was arrested.
the Cold War|cold war|lasted from about 1947 to 1991, between the US and the Soviet Union.
the Korean War|korean war|was fought from 1950 to 1953.
the Vietnam War|vietnam war|lasted from 1955 to 1975; US combat troops left in 1973 and Saigon fell on April 30, 1975.
the Cuban Missile Crisis|cuban missile crisis|lasted 13 days in October 1962.
the Louisiana Purchase|louisiana purchase|happened in 1803, when the US bought about 828,000 square miles from France for $15 million.
the Lewis and Clark expedition|lewis clark|ran from 1804 to 1806, exploring the American West to the Pacific.
the California Gold Rush|gold rush|began in 1848, when gold was found at Sutter's Mill.
the Boston Tea Party|boston tea party|happened on December 16, 1773.
the War of 1812|war 1812|was fought between the US and Britain from 1812 to 1815.
the Battle of Gettysburg|gettysburg|was fought July 1–3, 1863; Lincoln gave the Gettysburg Address there on November 19, 1863.
D-Day|d day|normandy|happened on June 6, 1944, when Allied troops landed in Normandy, France.
the atomic bombings of Hiroshima and Nagasaki|hiroshima|nagasaki|atomic bomb dropped|happened on August 6 and August 9, 1945.
the founding of the United Nations|united nations founded|un founded|happened on October 24, 1945.
India's independence|india independence|came on August 15, 1947, from British rule.
the first powered flight|first flight|happened on December 17, 1903, by the Wright brothers at Kitty Hawk, North Carolina.
Sputnik's launch|sputnik|happened on October 4, 1957: the Soviet Union's Sputnik 1 was the first artificial satellite.
the Chernobyl disaster|chernobyl|happened on April 26, 1986, in Soviet Ukraine.
the COVID-19 pandemic|covid pandemic|covid start|covid 19|was declared a pandemic by the World Health Organization on March 11, 2020; the WHO ended its global health emergency on May 5, 2023.
the 2008 financial crisis|financial crisis|great recession|came to a head in September 2008, when Lehman Brothers collapsed; the US recession lasted from December 2007 to June 2009.
Hurricane Katrina|hurricane katrina|katrina|struck the US Gulf Coast on August 29, 2005.
the Black Death|black death|bubonic plague|swept through Europe from 1347 to 1351, killing roughly a third of its people.
the Renaissance|renaissance|was a cultural rebirth in Europe from about the 14th to the 17th century, beginning in Italy.
the Industrial Revolution|industrial revolution|began in Britain in the late 1700s (about 1760) and spread through the 1800s.
the building of the pyramids of Giza|pyramids built|great pyramid built|pyramids giza|happened around 2600–2500 BC; the Great Pyramid was built for the pharaoh Khufu.
the Statue of Liberty's dedication|statue liberty dedicated|happened on October 28, 1886.
the first iPhone|first iphone|was announced on January 9, 2007, and went on sale June 29, 2007.
the founding of Google|google founded|happened on September 4, 1998, by Larry Page and Sergey Brin.
the founding of Facebook|facebook founded|happened on February 4, 2004, by Mark Zuckerberg and classmates at Harvard.
the founding of Apple|apple founded|happened on April 1, 1976, by Steve Jobs, Steve Wozniak and Ronald Wayne.
the founding of Microsoft|microsoft founded|happened on April 4, 1975, by Bill Gates and Paul Allen.
the founding of Amazon|amazon founded|happened on July 5, 1994, by Jeff Bezos.
the launch of YouTube|youtube founded|youtube started|happened in 2005 (the first video was posted on April 23, 2005).
ChatGPT's release|chatgpt released|chatgpt came out|happened on November 30, 2022, by OpenAI.
the first email|first email|was sent by Ray Tomlinson in 1971.
the end of apartheid|apartheid end|came in the early 1990s; Nelson Mandela was elected president in April 1994.
Hawaii's statehood|hawaii state|hawaii statehood|came on August 21, 1959, as the 50th state.
Alaska's statehood|alaska state|alaska statehood|came on January 3, 1959, as the 49th state.
the New York Stock Exchange's founding|stock exchange founded|nyse founded|dates to the Buttonwood Agreement of May 17, 1792.
the Great Chicago Fire|chicago fire|happened October 8–10, 1871.
the San Francisco earthquake|san francisco earthquake|happened on April 18, 1906.
the eruption of Mount Vesuvius that buried Pompeii|pompeii|vesuvius|happened in 79 AD.
`;
// Animal | plural | baby | group | lifespan | a fact
const ANIMALS = `
dog|dogs|puppy|pack|10 to 13 years on average (small breeds often live longer)|Dogs have about 300 million smell receptors, compared with about 6 million in people.
cat|cats|kitten|clowder|12 to 18 years for indoor cats|Cats sleep 12 to 16 hours a day.
horse|horses|foal|herd|25 to 30 years|Horses can sleep standing up.
cow|cows|calf|herd|about 20 years naturally (much less on farms)|Cows have one stomach with four compartments.
pig|pigs|piglet|sounder|15 to 20 years|Pigs are among the smartest animals, smarter than dogs on some tests.
sheep|sheep|lamb|flock|10 to 12 years|A sheep's wool grows continuously and must be sheared.
goat|goats|kid|herd|15 to 18 years|Goats have rectangular pupils.
chicken|chickens|chick|flock|5 to 10 years|Birds, including chickens, are the closest living relatives of the T. rex.
duck|ducks|duckling|raft|5 to 10 years in the wild|Ducks' feathers are waterproof thanks to an oil gland.
goose|geese|gosling|gaggle|10 to 25 years|A group of flying geese is called a skein.
swan|swans|cygnet|bevy|up to 20 years or more|Swans often pair with one mate for life.
owl|owls|owlet|parliament|5 to 25 years depending on the species|Owls can turn their heads about 270 degrees.
eagle|eagles|eaglet|convocation|20 to 30 years in the wild|Bald eagles' nests can weigh more than a ton.
crow|crows|chick|murder|7 to 8 years in the wild|Crows can recognize human faces.
lion|lions|cub|pride|10 to 14 years in the wild|A lion's roar can be heard up to 5 miles (8 km) away.
tiger|tigers|cub|streak|10 to 15 years in the wild|No two tigers have the same stripes.
bear|bears|cub|sloth|20 to 30 years|Polar bears have black skin under their white-looking fur.
wolf|wolves|pup|pack|6 to 8 years in the wild|Wolves can travel more than 30 miles a day.
fox|foxes|kit|skulk|2 to 5 years in the wild|Red foxes appear to use Earth's magnetic field to aim their pounces.
elephant|elephants|calf|herd|60 to 70 years|Elephants are the largest land animals; a pregnancy lasts about 22 months.
giraffe|giraffes|calf|tower|about 25 years|A giraffe's neck has seven vertebrae, the same number as a human's.
zebra|zebras|foal|dazzle|about 25 years|Every zebra's stripe pattern is unique.
hippo|hippos|calf|bloat|40 to 50 years|Hippos can't really swim; they walk or bounce along the bottom.
rhino|rhinos|calf|crash|35 to 50 years|A rhino's horn is made of keratin, like fingernails.
kangaroo|kangaroos|joey|mob|about 6 to 8 years in the wild|Kangaroos can't walk backward easily.
koala|koalas|joey|population|13 to 18 years|Koalas sleep up to 20 hours a day.
monkey|monkeys|infant|troop|15 to 30 years depending on the species|Most monkeys have tails; apes don't.
gorilla|gorillas|infant|troop|35 to 40 years|Gorillas share about 98% of their DNA with humans.
chimpanzee|chimpanzees|infant|community|about 40 years|Chimpanzees use tools, like sticks to fish for termites.
panda|pandas|cub|embarrassment|about 20 years in the wild|Giant pandas eat 26 to 84 pounds (12 to 38 kg) of bamboo a day.
deer|deer|fawn|herd|about 6 to 14 years|Only male deer grow antlers (except reindeer, where both do).
rabbit|rabbits|kit|colony|8 to 12 years as pets|A rabbit's teeth never stop growing.
squirrel|squirrels|kit|scurry|5 to 10 years|Squirrels forget where they buried many nuts, which helps plant trees.
mouse|mice|pup|mischief|1 to 2 years|Mice can squeeze through a hole the size of a pencil.
bat|bats|pup|colony|up to 20 years or more|Bats are the only mammals that can truly fly.
whale|whales|calf|pod|50 to 100 years; bowhead whales can live over 200|The blue whale is the largest animal ever, up to about 100 feet (30 m).
dolphin|dolphins|calf|pod|20 to 50 years|Dolphins sleep with one half of their brain at a time.
shark|sharks|pup|shiver|20 to 30 years for many species; Greenland sharks can live over 250 years|Sharks have been around longer than trees.
octopus|octopuses|hatchling|consortium|1 to 2 years for most species|An octopus has three hearts and blue blood.
jellyfish|jellyfish|ephyra|smack|a few months to a year (one species can revert to a younger stage)|Jellyfish have no brain, heart or bones.
turtle|turtles|hatchling|bale|decades; some tortoises live over 150 years|A turtle's shell is part of its skeleton.
frog|frogs|tadpole|army|4 to 15 years|Frogs drink water through their skin.
snake|snakes|hatchling|nest|10 to 30 years depending on the species|Snakes smell with their tongues.
crocodile|crocodiles|hatchling|bask|70 years or more|Crocodiles have been around for about 200 million years.
alligator|alligators|hatchling|congregation|30 to 50 years|Alligators live in the US and China; crocodiles live in many more places.
penguin|penguins|chick|colony|15 to 20 years|Emperor penguins can dive deeper than 1,600 feet (500 m).
flamingo|flamingos|chick|flamboyance|20 to 30 years|Flamingos are pink from the pigments in what they eat.
parrot|parrots|chick|pandemonium|20 to 80 years depending on the species|Some parrots can learn hundreds of words.
bee|bees|larva|swarm|a few weeks for worker bees; a queen can live several years|A honeybee colony makes about 30 to 60 pounds of extra honey a year.
ant|ants|larva|colony|weeks to months for workers; queens can live decades|Ants can lift 10 to 50 times their own body weight.
butterfly|butterflies|caterpillar|kaleidoscope|2 to 4 weeks as an adult (monarchs that migrate live up to 9 months)|Butterflies taste with their feet.
camel|camels|calf|caravan|40 to 50 years|A camel's hump stores fat, not water.
llama|llamas|cria|herd|15 to 25 years|Llamas are related to camels.
otter|otters|pup|romp|10 to 15 years|Sea otters hold hands while sleeping so they don't drift apart.
seal|seals|pup|colony|25 to 30 years|Seals can sleep underwater.
cheetah|cheetahs|cub|coalition|10 to 12 years|The cheetah is the fastest land animal, reaching about 70 mph (112 km/h).
leopard|leopards|cub|leap|12 to 17 years|Leopards often drag their prey up into trees.
hedgehog|hedgehogs|hoglet|array|2 to 5 years|A hedgehog has about 5,000 to 7,000 spines.
raccoon|raccoons|kit|gaze|2 to 3 years in the wild|Raccoons have very sensitive front paws.
skunk|skunks|kit|surfeit|about 3 years in the wild|A skunk's spray can reach about 10 feet (3 m).
beaver|beavers|kit|colony|10 to 20 years|Beavers' teeth are orange because they contain iron.
hamster|hamsters|pup|horde|2 to 3 years|Hamsters can carry food in their cheek pouches.
guinea pig|guinea pigs|pup|herd|5 to 7 years|Guinea pigs can't make their own vitamin C.
`;

export function libraryFacts(): Fact[] {
  const out: Fact[] = [];
  const kw = (names: string[]) => names.map((n) => n.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").trim().replace(/\s+/g, " "));
  // A name of several words becomes several required words; alternatives must all be single words, so each name is
  // its own fact.
  const add = (names: string[], tail: string, a: string) => {
    for (const n of kw(names)) out.push({ k: `${n} ${tail}`.trim(), a, g: [...n.split(" ").map((w) => [w]), ...(tail ? [tail.split("|")] : [])] });
  };
  for (const p of lines(INVENTIONS + INVENTIONS2)) {
    const [thing, ...rest] = p; const when = rest.pop()!; const who = rest.pop()!;
    const a = `${cap(thing)}: ${who}, ${when}.`;
    add(rest, "invent|invented|inventor|invention|discover|discovered|create|created|made|who", a);
    add(rest, "when|year", a);
  }
  for (const p of lines(BOOKS + BOOKS2)) {
    const [title, ...rest] = p; const year = rest.pop()!; const author = rest.pop()!;
    add(rest, "wrote|write|author|written|writer|who", `${title} was written by ${author} (${year}).`);
  }
  for (const p of lines(ART)) {
    const [work, ...rest] = p; const where = rest.pop()!; const when = rest.pop()!; const artist = rest.pop()!;
    const a = `${cap(work)} is by ${artist} (${when}). It's in ${where}.`;
    add(rest, "paint|painted|painter|artist|made|created|sculpted|sculptor|designed|built|who|where", a);
  }
  for (const p of lines(EVENTS + EVENTS2)) {
    const [name, ...rest] = p; const what = rest.pop()!;
    add(rest, "when|year|date|happen|happened|start|started|end|ended|begin|began|was|did", `${cap(name)} ${what}`);
  }
  for (const p of lines(ANIMALS + ANIMALS2)) {
    const [one, many, baby, group, life, fact] = p;
    const an = (w: string) => (/^[aeiou]/.test(w) ? `an ${w}` : `a ${w}`);
    add([one, many], "baby|babies", `A baby ${one} is called ${an(baby)}.`);
    add([one, many], "group", `A group of ${many} is called ${an(group)}.`);
    add([one, many], "live|lifespan|old|age", `${cap(many)} live ${life}.`);
    add([one, many], "fact|facts|interesting|fun", fact);
  }
  return out;
}
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
