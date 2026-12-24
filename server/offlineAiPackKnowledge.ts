// Arise Offline AI's knowledge pack, batch 1 (Dec 24, 2026): people, words, sayings, inventions and books the app
// doesn't have built in. The server turns each row into Q&A lines (packLines below) for GET /api/offline-ai/pack,
// so it reaches phones with no app build. Only rows the app can't already answer are kept here.

// Name | other names (comma) | who they are. Bios start with the name and years, "(born 1981)" or "(1879–1955)",
// so the app can also work out ages and "who was born first".
export const PACK_PEOPLE = `
Venus Williams||Venus Williams (born 1980) is an American tennis player who won seven Grand Slam singles titles, including five at Wimbledon.
Michael Phelps||Michael Phelps (born 1985) is an American swimmer with 28 Olympic medals (23 gold), the most of any athlete.
Kevin Durant||Kevin Durant (born 1988) is an American basketball player, a two-time NBA champion and four-time Olympic gold medalist.
Giannis Antetokounmpo|Giannis|Giannis Antetokounmpo (born 1994) is a Greek basketball player who led the Milwaukee Bucks to the 2021 NBA title.
Mike Tyson||Mike Tyson (born 1966) is an American boxer who became the youngest heavyweight champion at 20.
Rihanna||Rihanna (born 1988) is a Barbadian singer and businesswoman who founded the beauty brand Fenty Beauty.
Adele||Adele (born 1988) is an English singer known for the albums 19, 21, 25 and 30.
Drake||Drake (born 1986) is a Canadian rapper and singer, one of the best-selling music artists in the world.
Bad Bunny||Bad Bunny (born 1994) is a Puerto Rican singer and rapper whose album DeBÍ TiRAR MáS FOToS won the 2026 Grammy for Album of the Year.
Billie Eilish||Billie Eilish (born 2001) is an American singer-songwriter who has won Oscars for "No Time to Die" and "What Was I Made For?".
Olivia Rodrigo||Olivia Rodrigo (born 2003) is an American singer-songwriter known for "Drivers License" and the albums SOUR and GUTS.
Sabrina Carpenter||Sabrina Carpenter (born 1999) is an American singer known for "Espresso" and "Please Please Please".
Ariana Grande||Ariana Grande (born 1993) is an American singer and actress who played Glinda in the Wicked films.
Ed Sheeran||Ed Sheeran (born 1991) is an English singer-songwriter known for "Shape of You" and "Perfect".
Bruno Mars||Bruno Mars (born 1985) is an American singer known for "Uptown Funk" and "24K Magic".
Lady Gaga||Lady Gaga (born 1986) is an American singer and actress known for "Bad Romance" and "Shallow".
Justin Bieber||Justin Bieber (born 1994) is a Canadian singer discovered on YouTube as a teenager.
The Weeknd|Abel Tesfaye|The Weeknd (born 1990) is a Canadian singer whose "Blinding Lights" is one of the most-streamed songs ever.
Jay-Z|Jay Z|Jay-Z (born 1969) is an American rapper and businessman from Brooklyn.
Eminem||Eminem (born 1972) is an American rapper from Detroit, one of the best-selling artists of all time.
Snoop Dogg||Snoop Dogg (born 1971) is an American rapper from Long Beach, California.
Tom Hanks||Tom Hanks (born 1956) is an American actor who won Oscars for Philadelphia and Forrest Gump.
Meryl Streep||Meryl Streep (born 1949) is an American actress with a record 21 Oscar nominations.
Leonardo DiCaprio||Leonardo DiCaprio (born 1974) is an American actor who won the Oscar for The Revenant.
Dwayne Johnson|The Rock|Dwayne Johnson (born 1972) is an American actor and former wrestler known as The Rock.
Will Smith||Will Smith (born 1968) is an American actor and rapper, star of The Fresh Prince of Bel-Air.
Zendaya||Zendaya (born 1996) is an American actress known for Euphoria, Dune and Spider-Man.
Timothée Chalamet|Timothee Chalamet|Timothée Chalamet (born 1995) is an American actor known for Dune and Wonka.
Morgan Freeman||Morgan Freeman (born 1937) is an American actor known for his voice and for The Shawshank Redemption.
Keanu Reeves||Keanu Reeves (born 1964) is a Canadian actor known for The Matrix and John Wick.
Jennifer Lopez|J.Lo, JLo|Jennifer Lopez (born 1969) is an American singer and actress.
Greta Thunberg||Greta Thunberg (born 2003) is a Swedish climate activist who began school strikes for the climate in 2018.
Princess Diana|Diana, Princess of Wales|Princess Diana (1961–1997) was the first wife of King Charles III and mother of Prince William and Prince Harry.
Pope Francis||Pope Francis (1936–2025), born Jorge Mario Bergoglio in Argentina, was pope from 2013 until his death in April 2025.
Mike Pence||Mike Pence (born 1959) was the 48th US vice president (2017–2021).
`;

// Word | what it means.
export const PACK_WORDS = `
arrogant|proud in an unpleasant way, acting more important than others
plethora|a very large amount of something
cliché|a phrase used so often it has lost its freshness
synonym|a word that means the same as another word
antonym|a word that means the opposite of another word
homophone|words that sound the same but have different meanings ("their" and "there")
acronym|a word made from first letters of other words (NASA)
noun|a word for a person, place, thing or idea
verb|an action or being word ("run", "is")
adverb|a word that describes a verb, adjective or other adverb ("quickly")
pronoun|a word that stands in for a noun ("he", "it", "they")
preposition|a word showing position or relationship ("in", "on", "under")
conjunction|a joining word ("and", "but", "or")
interjection|an exclamation ("wow!", "oops!")
haiku|a short Japanese poem of three lines with 5, 7 and 5 syllables
sonnet|a 14-line poem
genre|a type or category of art, music or writing
biography|a story of a person's life written by someone else
autobiography|a story of a person's life written by that person
memoir|a person's written account of their own memories
fiction|stories that are made up
nonfiction|writing about real facts and events
habitat|the natural home of an animal or plant
predator|an animal that hunts other animals
prey|an animal hunted by another for food
herbivore|an animal that eats only plants
carnivore|an animal that eats meat
omnivore|an animal that eats both plants and meat
mammal|a warm-blooded animal with hair that feeds its young milk
reptile|a cold-blooded animal with scales that usually lays eggs
amphibian|a cold-blooded animal that lives both in water and on land, like frogs
invertebrate|an animal without a backbone
vertebrate|an animal with a backbone
evolution|the change in living things over many generations
molecule|a group of atoms bonded together
element|a pure substance made of only one kind of atom
compound|a substance made of two or more elements bonded together
mixture|two or more substances combined without bonding
solid|matter with a fixed shape
liquid|matter that flows and takes the shape of its container
gas|matter that spreads out to fill any space
evaporation|when a liquid turns into a gas
condensation|when a gas turns into a liquid
precipitation|water falling from clouds as rain, snow, sleet or hail
erosion|wearing away of land by water, wind or ice
fossil|the preserved remains or traces of an ancient living thing
friction|the force that resists things sliding against each other
inertia|the tendency of an object to keep doing what it's doing
acceleration|how quickly speed changes
dictatorship|government by one person with total power
amendment|a change or addition to a law or constitution
legislature|the part of government that makes laws
executive branch|the part of government that carries out laws, led by the president
judicial branch|the courts, which interpret the laws
veto|the power to reject a decision or law
interest|money paid for borrowing money, or earned on savings
stock|a small share of ownership in a company
bond|a loan you make to a company or government that pays you interest
revenue|money a business takes in before costs
profit|money left after costs are paid
software|programs that run on a computer
hardware|the physical parts of a computer
cookie|a small file a website saves in your browser to remember you
phishing|tricking people into giving away passwords or money through fake messages
cloud|computers on the internet that store your files and run apps for you
artificial intelligence|computer systems that can do tasks that usually need human intelligence
machine learning|computers learning patterns from data rather than following written rules
`;

// A saying | what it means.
export const PACK_IDIOMS = `
break the ice|to start a conversation and make people feel relaxed
piece of cake|very easy
hit the sack|to go to bed
under the weather|feeling sick
cost an arm and a leg|very expensive
let the cat out of the bag|to reveal a secret by accident
once in a blue moon|very rarely
bite the bullet|to do something hard or unpleasant that can't be avoided
beat around the bush|to avoid saying what you mean directly
break a leg|good luck (said to performers)
call it a day|to stop working for the day
get out of hand|to get out of control
hang in there|don't give up
hit the nail on the head|to describe exactly what's right
kill two birds with one stone|to get two things done with one action
miss the boat|to lose a chance
no pain, no gain|you have to work hard to get results
speak of the devil|said when the person you were talking about shows up
the best of both worlds|getting the benefits of two different things at once
time flies when you're having fun|time seems to pass quickly when you enjoy yourself
to make a long story short|to tell something briefly
under the radar|unnoticed
we'll cross that bridge when we come to it|we'll deal with it when it happens
wrap your head around|to understand something complicated
your guess is as good as mine|I don't know either
actions speak louder than words|what you do matters more than what you say
add insult to injury|to make a bad situation worse
barking up the wrong tree|looking in the wrong place or blaming the wrong person
back to square one|starting over from the beginning
blessing in disguise|something that seems bad but turns out good
can't judge a book by its cover|don't judge by appearances
cry over spilled milk|to be upset about something that can't be changed
curiosity killed the cat|being too curious can get you into trouble
don't count your chickens before they hatch|don't count on something before it happens
don't put all your eggs in one basket|don't risk everything on one thing
every cloud has a silver lining|something good comes from every bad situation
go the extra mile|to do more than what's expected
in hot water|in trouble
jump on the bandwagon|to join something because it's popular
keep your chin up|stay positive
leave no stone unturned|to try every possible way
let sleeping dogs lie|don't stir up old problems
the last straw|the final problem that makes someone give up or lose patience
on cloud nine|extremely happy
out of the blue|unexpectedly
see eye to eye|to agree
sit on the fence|to avoid choosing a side
spill the beans|to reveal a secret
take it with a grain of salt|to not take something too seriously or literally
the elephant in the room|an obvious problem nobody wants to talk about
throw in the towel|to give up
up in the air|uncertain; not decided
water under the bridge|something in the past that no longer matters
when pigs fly|never
a dime a dozen|very common and of little value
a penny for your thoughts|what are you thinking about?
an apple a day keeps the doctor away|eating healthy keeps you well
born with a silver spoon in your mouth|born into a rich family
cat got your tongue|why aren't you saying anything?
couch potato|someone who sits and watches TV a lot
easy come, easy go|what you get easily you can lose easily
get your act together|to start behaving better or getting organized
go down in flames|to fail badly
hold your horses|wait; be patient
it takes two to tango|both people share responsibility
jack of all trades|someone who can do many things
let off steam|to release stress or anger
not my cup of tea|not something I like
over the moon|very happy
rule of thumb|a general guideline
the early bird catches the worm|those who start early succeed
two heads are better than one|working together is better than working alone
a blessing and a curse|something with good and bad sides
bite off more than you can chew|to take on too much
by the skin of your teeth|just barely
cross your fingers|hope for good luck
draw the line|to set a limit
face the music|to accept the results of what you did
go back to the drawing board|to start planning again after a failure
hit the road|to leave or start a trip
in the same boat|in the same situation
keep an eye on|to watch carefully
let your hair down|to relax and have fun
on thin ice|in a risky situation
play it by ear|to decide as things happen
put a sock in it|be quiet
the whole nine yards|everything, all the way
`;

// Quote | who said it.
export const PACK_QUOTES = `
I have a dream|Martin Luther King Jr., in his 1963 speech at the March on Washington
Ask not what your country can do for you|John F. Kennedy, in his 1961 inaugural address
The only thing we have to fear is fear itself|Franklin D. Roosevelt, in his first inaugural address (1933)
Four score and seven years ago|Abraham Lincoln, opening the Gettysburg Address (1863)
To be, or not to be, that is the question|Hamlet, in William Shakespeare's play
I think, therefore I am|René Descartes (1637)
Give me liberty, or give me death|Patrick Henry (1775)
Be the change you wish to see in the world|a saying usually credited to Mahatma Gandhi, though he isn't known to have said it in those words
In the middle of difficulty lies opportunity|a line usually credited to Albert Einstein
Float like a butterfly, sting like a bee|Muhammad Ali
Houston, we have a problem|the Apollo 13 crew (Jack Swigert first said "Houston, we've had a problem")
We shall fight on the beaches|Winston Churchill (1940)
I came, I saw, I conquered|Julius Caesar ("Veni, vidi, vici")
Knowledge is power|Francis Bacon
The unexamined life is not worth living|Socrates, as written by Plato
An eye for an eye leaves the whole world blind|a saying often credited to Mahatma Gandhi
Stay hungry, stay foolish|Steve Jobs, at Stanford (2005), borrowing from the Whole Earth Catalog
Imagination is more important than knowledge|Albert Einstein (1929)
`;

// Invention | who | year.
export const PACK_INVENTIONS = `
the internet|ARPANET researchers, with TCP/IP by Vint Cerf and Bob Kahn|1969–1983
the world wide web|Tim Berners-Lee|1989
the smartphone (iPhone)|Apple, under Steve Jobs|2007
the microwave oven|Percy Spencer|1945
the refrigerator|Jacob Perkins (first working vapor-compression design)|1834
the air conditioner|Willis Carrier|1902
the washing machine (electric)|Alva J. Fisher, among others|1908
the dishwasher|Josephine Cochrane|1886
the vacuum cleaner (powered)|Hubert Cecil Booth|1901
the zipper|Whitcomb Judson (early version); Gideon Sundback (modern zipper)|1893–1913
velcro|George de Mestral|1955
the ballpoint pen|László Bíró|1938
the pencil (modern graphite)|Nicolas-Jacques Conté (modern lead)|1795
the paper clip|Johan Vaaler and others; the Gem clip design|1890s
the bicycle|Karl Drais (the first, without pedals)|1817
the parachute (modern)|Louis-Sébastien Lenormand; André-Jacques Garnerin made the first jump|1783–1797
the helicopter (practical)|Igor Sikorsky|1939
the jet engine|Frank Whittle and Hans von Ohain|1930s
the seat belt (three-point)|Nils Bohlin at Volvo|1959
the traffic light (electric)|Lester Wire (and Garrett Morgan's three-position signal)|1912–1923
the windshield wiper|Mary Anderson|1903
the GPS|the US Department of Defense (Bradford Parkinson led the design)|1973–1995
the barcode|Norman Joseph Woodland and Bernard Silver|1952
the credit card|Diners Club (the first general-purpose charge card)|1950
the ATM|John Shepherd-Barron|1967
the video game|William Higinbotham (Tennis for Two)|1958
the television (electronic)|Philo Farnsworth|1927
the radio|Guglielmo Marconi (and Nikola Tesla's work)|1895
the camera (photograph)|Joseph Nicéphore Niépce|1826
the movie projector|the Lumière brothers (the Cinématographe)|1895
the phonograph|Thomas Edison|1877
the battery|Alessandro Volta|1800
the steam engine (improved)|James Watt|1769
the printing press|Johannes Gutenberg|about 1440
the compass|ancient China|about 200 BC–1000 AD
the wheel|Mesopotamia|about 3500 BC
the thermometer|Galileo (thermoscope); Daniel Fahrenheit (mercury thermometer)|1593–1714
the stethoscope|René Laennec|1816
the polio vaccine|Jonas Salk|1955
the pacemaker (implanted)|Rune Elmqvist and Åke Senning|1958
the mri|Raymond Damadian and Paul Lauterbur|1970s
the toothbrush (bristle)|William Addis (modern mass-produced)|1780
`;

// Book | author | year.
export const PACK_BOOKS = `
The Very Quiet Cricket|Eric Carle|1990
Hop on Pop|Dr. Seuss|1963
One Fish Two Fish Red Fish Blue Fish|Dr. Seuss|1960
Fox in Socks|Dr. Seuss|1965
Horton Hears a Who!|Dr. Seuss|1954
The Snowy Day|Ezra Jack Keats|1962
Make Way for Ducklings|Robert McCloskey|1941
Madeline|Ludwig Bemelmans|1939
The Tale of Peter Rabbit|Beatrix Potter|1902
Paddington (A Bear Called Paddington)|Michael Bond|1958
Frog and Toad Are Friends|Arnold Lobel|1970
Amelia Bedelia|Peggy Parish|1963
The Kissing Hand|Audrey Penn|1993
Love You Forever|Robert Munsch|1986
The Day the Crayons Quit|Drew Daywalt|2013
Don't Let the Pigeon Drive the Bus!|Mo Willems|2003
Elephant and Piggie|Mo Willems|2007
Fancy Nancy|Jane O'Connor|2006
Pinkalicious|Victoria Kann and Elizabeth Kann|2006
The Wild Robot|Peter Brown|2016
The Tale of Despereaux|Kate DiCamillo|2003
Esperanza Rising|Pam Muñoz Ryan|2000
Walk Two Moons|Sharon Creech|1994
Maniac Magee|Jerry Spinelli|1990
Frindle|Andrew Clements|1996
Sideways Stories from Wayside School|Louis Sachar|1978
Tales of a Fourth Grade Nothing|Judy Blume|1972
Harriet the Spy|Louise Fitzhugh|1964
The Westing Game|Ellen Raskin|1978
The Indian in the Cupboard|Lynne Reid Banks|1980
Coraline|Neil Gaiman|2002
The Graveyard Book|Neil Gaiman|2008
American Gods|Neil Gaiman|2001
Good Omens|Terry Pratchett and Neil Gaiman|1990
Artemis Fowl|Eoin Colfer|2001
The Lightning Thief|Rick Riordan|2005
The Red Pyramid (The Kane Chronicles)|Rick Riordan|2010
Wings of Fire|Tui T. Sutherland|2012
Warriors (Into the Wild)|Erin Hunter|2003
The Mysterious Benedict Society|Trenton Lee Stewart|2007
Smile|Raina Telgemeier|2010
New Kid|Jerry Craft|2019
El Deafo|Cece Bell|2014
The Crossover|Kwame Alexander|2014
Brown Girl Dreaming|Jacqueline Woodson|2014
The House on Mango Street|Sandra Cisneros|1984
A Raisin in the Sun|Lorraine Hansberry|1959
Death of a Salesman|Arthur Miller|1949
The Crucible|Arthur Miller|1953
A Streetcar Named Desire|Tennessee Williams|1947
Our Town|Thornton Wilder|1938
Waiting for Godot|Samuel Beckett|1953
Hamilton: The Revolution|Lin-Manuel Miranda and Jeremy McCarter|2016
The Canterbury Tales|Geoffrey Chaucer|about 1400
Paradise Lost|John Milton|1667
The Divine Comedy|Dante Alighieri|about 1320
Beowulf|an unknown Old English poet|about 700–1000
The Epic of Gilgamesh|unknown ancient Mesopotamian writers|about 2100–1200 BC
Walden|Henry David Thoreau|1854
Leaves of Grass|Walt Whitman|1855
Little House on the Prairie|Laura Ingalls Wilder|1935
The Yearling|Marjorie Kinnan Rawlings|1938
The Age of Innocence|Edith Wharton|1920
The Awakening|Kate Chopin|1899
The Jungle|Upton Sinclair|1906
Main Street|Sinclair Lewis|1920
The Great Alone|Kristin Hannah|2018
The Nightingale|Kristin Hannah|2015
The Women|Kristin Hannah|2024
Little Fires Everywhere|Celeste Ng|2017
Big Little Lies|Liane Moriarty|2014
Verity|Colleen Hoover|2018
Ugly Love|Colleen Hoover|2014
Iron Flame|Rebecca Yarros|2023
Onyx Storm|Rebecca Yarros|2025
Beach Read|Emily Henry|2020
People We Meet on Vacation|Emily Henry|2021
Book Lovers|Emily Henry|2022
Funny Story|Emily Henry|2024
The Silent Patient|Alex Michaelides|2019
The Housemaid|Freida McFadden|2022
The Thursday Murder Club|Richard Osman|2020
The Guest List|Lucy Foley|2020
Before We Were Yours|Lisa Wingate|2017
All the Light We Cannot See|Anthony Doerr|2014
The Goldfinch|Donna Tartt|2013
The Underground Railroad|Colson Whitehead|2016
The Nickel Boys|Colson Whitehead|2019
James|Percival Everett|2024
Demon Copperhead|Barbara Kingsolver|2022
The Covenant of Water|Abraham Verghese|2023
Remarkably Bright Creatures|Shelby Van Pelt|2022
A Man Called Ove|Fredrik Backman|2012
Anxious People|Fredrik Backman|2019
The House in the Cerulean Sea|TJ Klune|2020
Circe|Madeline Miller|2018
The Song of Achilles|Madeline Miller|2011
Babel|R. F. Kuang|2022
Yellowface|R. F. Kuang|2023
The Poppy War|R. F. Kuang|2018
The Hunger Games: The Ballad of Songbirds and Snakes|Suzanne Collins|2020
Sunrise on the Reaping|Suzanne Collins|2025
Shadow and Bone|Leigh Bardugo|2012
Six of Crows|Leigh Bardugo|2015
Throne of Glass|Sarah J. Maas|2012
House of Earth and Blood|Sarah J. Maas|2020
The Cruel Prince|Holly Black|2018
Red Queen|Victoria Aveyard|2015
Legend|Marie Lu|2011
Cinder|Marissa Meyer|2012
Shatter Me|Tahereh Mafi|2011
They Both Die at the End|Adam Silvera|2017
Fangirl|Rainbow Rowell|2013
Thirteen Reasons Why|Jay Asher|2007
The Giver of Stars|Jojo Moyes|2019
Me Before You|Jojo Moyes|2012
A Thousand Splendid Suns|Khaled Hosseini|2007
Lonesome Dove|Larry McMurtry|1985
Blood Meridian|Cormac McCarthy|1985
No Country for Old Men|Cormac McCarthy|2005
The Pelican Brief|John Grisham|1992
The Firm|John Grisham|1991
A Time to Kill|John Grisham|1989
Inferno|Dan Brown|2013
The Secret of Secrets|Dan Brown|2025
The Hunt for Red October|Tom Clancy|1984
Rich People Problems|Kevin Kwan|2017
Crazy Rich Asians|Kevin Kwan|2013
The Joy Luck Club|Amy Tan|1989
The Namesake|Jhumpa Lahiri|2003
Born a Crime|Trevor Noah|2016
I'm Glad My Mom Died|Jennette McCurdy|2022
The Woman in Me|Britney Spears|2023
Spare|Prince Harry|2023
Greenlights|Matthew McConaughey|2020
Can't Hurt Me|David Goggins|2018
The Mountain Is You|Brianna Wiest|2020
The Let Them Theory|Mel Robbins|2024
The 5 Second Rule|Mel Robbins|2017
Grit|Angela Duckworth|2016
Mindset|Carol Dweck|2006
The Power of Habit|Charles Duhigg|2012
Start with Why|Simon Sinek|2009
Dare to Lead|Brené Brown|2018
The Gifts of Imperfection|Brené Brown|2010
The Body Keeps the Score|Bessel van der Kolk|2014
Quiet|Susan Cain|2012
The Five Love Languages|Gary Chapman|1992
Boundaries|Henry Cloud and John Townsend|1992
Jesus Calling|Sarah Young|2004
The Screwtape Letters|C. S. Lewis|1942
Mere Christianity|C. S. Lewis|1952
Steve Jobs (biography)|Walter Isaacson|2011
Elon Musk (biography)|Walter Isaacson|2023
Team of Rivals|Doris Kearns Goodwin|2005
The Immortal Life of Henrietta Lacks|Rebecca Skloot|2010
Into the Wild|Jon Krakauer|1996
Into Thin Air|Jon Krakauer|1997
In Cold Blood|Truman Capote|1966
Hidden Figures|Margot Lee Shetterly|2016
Unbroken|Laura Hillenbrand|2010
Seabiscuit|Laura Hillenbrand|2001
The Boys in the Boat|Daniel James Brown|2013
Killers of the Flower Moon (book)|David Grann|2017
The Wager|David Grann|2023
Guns, Germs, and Steel|Jared Diamond|1997
`;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const rows = (t: string) => t.trim().split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((r) => r.length >= 2 && r[0]);
const plain = (s: string) => s.replace(/\s*\(.*?\)\s*/g, " ").replace(/[^\p{L}\p{N}' &.-]/gu, " ").replace(/\s+/g, " ").trim().toLowerCase();

/** Every row above, as Q&A lines in the app's format ("asks ; other asks => answer"). */
export function packLines(): string {
  const out: string[] = ["# Batch 1 (Dec 24, 2026): people, words, sayings, quotes, inventions and books"];
  for (const [name, other, bio] of rows(PACK_PEOPLE)) {
    const names = [name, ...(other ? other.split(",") : [])].map(plain).filter(Boolean);
    out.push(`${names.map((n) => `who is ${n} ; who was ${n} ; tell me about ${n}`).join(" ; ")} => ${bio}`);
  }
  for (const [word, meaning] of rows(PACK_WORDS)) out.push(`what does ${plain(word)} mean ; define ${plain(word)} ; meaning of ${plain(word)} ; what is ${plain(word)} => ${cap(word)}: ${meaning}.`);
  for (const [saying, meaning] of rows(PACK_IDIOMS)) out.push(`what does ${plain(saying)} mean ; meaning of ${plain(saying)} => "${cap(saying)}" means ${meaning}.`);
  for (const [quote, who] of rows(PACK_QUOTES)) out.push(`who said ${plain(quote)} ; ${plain(quote)} quote => "${quote}" — ${who}.`);
  for (const [thing, who, when] of rows(PACK_INVENTIONS)) out.push(`who invented ${plain(thing)} ; when was ${plain(thing)} invented ; ${plain(thing)} inventor => ${cap(thing)}: ${who}, ${when}.`);
  for (const [title, author, year] of rows(PACK_BOOKS)) out.push(`who wrote ${plain(title)} ; ${plain(title)} author ; when was ${plain(title)} written => ${title.replace(/ \((book|biography)\)/, "")} was written by ${author} (${year}).`);
  return out.join("\n");
}
