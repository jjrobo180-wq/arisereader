// Arise Offline AI: movies, music and TV (Dec 24, 2026). Who directed, who sang, when it came out, and award winners
// (the 2026 Oscars and Grammys were checked on the web). Titles and credits only: never lyrics or scripts.
import { findEntity, plainWords, addVocab } from "./fuzzy";
import { SONGS as SONG_TEXT } from "./songs";

const rows = (s: string) => s.trim().split("\n").filter(Boolean).map((l) => l.split("|").map((x) => x.trim()));

// Best Picture by the year the films came out (the ceremony is early the next year).
const BEST_PICTURE = rows(`1928|Wings
1929|The Broadway Melody
1930|All Quiet on the Western Front
1931|Cimarron
1932|Grand Hotel
1933|Cavalcade
1934|It Happened One Night
1935|Mutiny on the Bounty
1936|The Great Ziegfeld
1937|The Life of Emile Zola
1938|You Can't Take It with You
1939|Gone with the Wind
1940|Rebecca
1941|How Green Was My Valley
1942|Mrs. Miniver
1943|Casablanca
1944|Going My Way
1945|The Lost Weekend
1946|The Best Years of Our Lives
1947|Gentleman's Agreement
1948|Hamlet
1949|All the King's Men
1950|All About Eve
1951|An American in Paris
1952|The Greatest Show on Earth
1953|From Here to Eternity
1954|On the Waterfront
1955|Marty
1956|Around the World in 80 Days
1957|The Bridge on the River Kwai
1958|Gigi
1959|Ben-Hur
1960|The Apartment
1961|West Side Story
1962|Lawrence of Arabia
1963|Tom Jones
1964|My Fair Lady
1965|The Sound of Music
1966|A Man for All Seasons
1967|In the Heat of the Night
1968|Oliver!
1969|Midnight Cowboy
1970|Patton
1971|The French Connection
1972|The Godfather
1973|The Sting
1974|The Godfather Part II
1975|One Flew Over the Cuckoo's Nest
1976|Rocky
1977|Annie Hall
1978|The Deer Hunter
1979|Kramer vs. Kramer
1980|Ordinary People
1981|Chariots of Fire
1982|Gandhi
1983|Terms of Endearment
1984|Amadeus
1985|Out of Africa
1986|Platoon
1987|The Last Emperor
1988|Rain Man
1989|Driving Miss Daisy
1990|Dances with Wolves
1991|The Silence of the Lambs
1992|Unforgiven
1993|Schindler's List
1994|Forrest Gump
1995|Braveheart
1996|The English Patient
1997|Titanic
1998|Shakespeare in Love
1999|American Beauty
2000|Gladiator
2001|A Beautiful Mind
2002|Chicago
2003|The Lord of the Rings: The Return of the King
2004|Million Dollar Baby
2005|Crash
2006|The Departed
2007|No Country for Old Men
2008|Slumdog Millionaire
2009|The Hurt Locker
2010|The King's Speech
2011|The Artist
2012|Argo
2013|12 Years a Slave
2014|Birdman
2015|Spotlight
2016|Moonlight
2017|The Shape of Water
2018|Green Book
2019|Parasite
2020|Nomadland
2021|CODA
2022|Everything Everywhere All at Once
2023|Oppenheimer
2024|Anora
2025|One Battle After Another`);
// Grammy Album of the Year by ceremony year: album | artist
const ALBUM_OF_YEAR = rows(`2000|Supernatural|Santana
2001|Two Against Nature|Steely Dan
2002|O Brother, Where Art Thou? (soundtrack)|various artists
2003|Come Away with Me|Norah Jones
2004|Speakerboxxx/The Love Below|OutKast
2005|Genius Loves Company|Ray Charles
2006|How to Dismantle an Atomic Bomb|U2
2007|Taking the Long Way|the Dixie Chicks (now The Chicks)
2008|River: The Joni Letters|Herbie Hancock
2009|Raising Sand|Robert Plant and Alison Krauss
2010|Fearless|Taylor Swift
2011|The Suburbs|Arcade Fire
2012|21|Adele
2013|Babel|Mumford & Sons
2014|Random Access Memories|Daft Punk
2015|Morning Phase|Beck
2016|1989|Taylor Swift
2017|25|Adele
2018|24K Magic|Bruno Mars
2019|Golden Hour|Kacey Musgraves
2020|When We All Fall Asleep, Where Do We Go?|Billie Eilish
2021|Folklore|Taylor Swift
2022|We Are|Jon Batiste
2023|Harry's House|Harry Styles
2024|Midnights|Taylor Swift
2025|Cowboy Carter|Beyoncé
2026|DeBÍ TiRAR MáS FOToS|Bad Bunny`);
// Movie | year | director
const MOVIES = rows(`Citizen Kane|1941|Orson Welles
The Wizard of Oz|1939|Victor Fleming
Psycho|1960|Alfred Hitchcock
Vertigo|1958|Alfred Hitchcock
Rear Window|1954|Alfred Hitchcock
North by Northwest|1959|Alfred Hitchcock
The Birds|1963|Alfred Hitchcock
Singin' in the Rain|1952|Gene Kelly and Stanley Donen
2001: A Space Odyssey|1968|Stanley Kubrick
The Shining|1980|Stanley Kubrick
Dr. Strangelove|1964|Stanley Kubrick
A Clockwork Orange|1971|Stanley Kubrick
Jaws|1975|Steven Spielberg
E.T. the Extra-Terrestrial|1982|Steven Spielberg
Raiders of the Lost Ark|1981|Steven Spielberg
Jurassic Park|1993|Steven Spielberg
Saving Private Ryan|1998|Steven Spielberg
Close Encounters of the Third Kind|1977|Steven Spielberg
Star Wars|1977|George Lucas
The Empire Strikes Back|1980|Irvin Kershner
Return of the Jedi|1983|Richard Marquand
The Phantom Menace|1999|George Lucas
The Force Awakens|2015|J. J. Abrams
Back to the Future|1985|Robert Zemeckis
Who Framed Roger Rabbit|1988|Robert Zemeckis
Cast Away|2000|Robert Zemeckis
Pulp Fiction|1994|Quentin Tarantino
Kill Bill|2003|Quentin Tarantino
Inglourious Basterds|2009|Quentin Tarantino
Django Unchained|2012|Quentin Tarantino
Once Upon a Time in Hollywood|2019|Quentin Tarantino
Goodfellas|1990|Martin Scorsese
Taxi Driver|1976|Martin Scorsese
Raging Bull|1980|Martin Scorsese
The Wolf of Wall Street|2013|Martin Scorsese
Killers of the Flower Moon|2023|Martin Scorsese
The Dark Knight|2008|Christopher Nolan
Inception|2010|Christopher Nolan
Interstellar|2014|Christopher Nolan
Dunkirk|2017|Christopher Nolan
Memento|2000|Christopher Nolan
Batman Begins|2005|Christopher Nolan
The Prestige|2006|Christopher Nolan
Tenet|2020|Christopher Nolan
Avatar|2009|James Cameron
Avatar: The Way of Water|2022|James Cameron
The Terminator|1984|James Cameron
Terminator 2: Judgment Day|1991|James Cameron
Aliens|1986|James Cameron
Alien|1979|Ridley Scott
Blade Runner|1982|Ridley Scott
The Martian (film)|2015|Ridley Scott
Fight Club|1999|David Fincher
The Social Network|2010|David Fincher
Se7en|1995|David Fincher
Gone Girl (film)|2014|David Fincher
The Matrix|1999|the Wachowskis
The Shawshank Redemption|1994|Frank Darabont
The Green Mile (film)|1999|Frank Darabont
The Lion King|1994|Roger Allers and Rob Minkoff
Toy Story|1995|John Lasseter
Finding Nemo|2003|Andrew Stanton
WALL-E|2008|Andrew Stanton
Up|2009|Pete Docter
Inside Out|2015|Pete Docter
Inside Out 2|2024|Kelsey Mann
Coco|2017|Lee Unkrich
Frozen|2013|Chris Buck and Jennifer Lee
Frozen II|2019|Chris Buck and Jennifer Lee
Moana|2016|Ron Clements and John Musker
Encanto|2021|Byron Howard and Jared Bush
Shrek|2001|Andrew Adamson and Vicky Jenson
Spirited Away|2001|Hayao Miyazaki
My Neighbor Totoro|1988|Hayao Miyazaki
The Boy and the Heron|2023|Hayao Miyazaki
Snow White and the Seven Dwarfs|1937|David Hand (supervising director) for Walt Disney
Beauty and the Beast|1991|Gary Trousdale and Kirk Wise
Aladdin|1992|Ron Clements and John Musker
The Little Mermaid|1989|Ron Clements and John Musker
Home Alone|1990|Chris Columbus
Harry Potter and the Sorcerer's Stone (film)|2001|Chris Columbus
The Fellowship of the Ring (film)|2001|Peter Jackson
The Two Towers (film)|2002|Peter Jackson
The Return of the King (film)|2003|Peter Jackson
Titanic (film)|1997|James Cameron
Forrest Gump (film)|1994|Robert Zemeckis
The Godfather (film)|1972|Francis Ford Coppola
Apocalypse Now|1979|Francis Ford Coppola
Casablanca (film)|1942|Michael Curtiz
Gone with the Wind (film)|1939|Victor Fleming
It's a Wonderful Life|1946|Frank Capra
Rocky (film)|1976|John G. Avildsen
Top Gun|1986|Tony Scott
Top Gun: Maverick|2022|Joseph Kosinski
Ghostbusters|1984|Ivan Reitman
The Breakfast Club|1985|John Hughes
Ferris Bueller's Day Off|1986|John Hughes
Dirty Dancing|1987|Emile Ardolino
Grease|1978|Randal Kleiser
The Sound of Music (film)|1965|Robert Wise
Mary Poppins|1964|Robert Stevenson
Pretty Woman|1990|Garry Marshall
Ghost|1990|Jerry Zucker
Mrs. Doubtfire|1993|Chris Columbus
The Silence of the Lambs (film)|1991|Jonathan Demme
Schindler's List (film)|1993|Steven Spielberg
Gladiator (film)|2000|Ridley Scott
The Departed (film)|2006|Martin Scorsese
Black Panther|2018|Ryan Coogler
Creed|2015|Ryan Coogler
Sinners|2025|Ryan Coogler
Get Out|2017|Jordan Peele
Nope|2022|Jordan Peele
Parasite (film)|2019|Bong Joon Ho
La La Land|2016|Damien Chazelle
Whiplash|2014|Damien Chazelle
Oppenheimer (film)|2023|Christopher Nolan
Barbie|2023|Greta Gerwig
Little Women (film)|2019|Greta Gerwig
Lady Bird|2017|Greta Gerwig
Dune (film)|2021|Denis Villeneuve
Dune: Part Two|2024|Denis Villeneuve
Arrival|2016|Denis Villeneuve
Everything Everywhere All at Once (film)|2022|Daniel Kwan and Daniel Scheinert
The Avengers|2012|Joss Whedon
Avengers: Endgame|2019|Anthony and Joe Russo
Avengers: Infinity War|2018|Anthony and Joe Russo
Iron Man|2008|Jon Favreau
Spider-Man (2002)|2002|Sam Raimi
Spider-Man: No Way Home|2021|Jon Watts
Guardians of the Galaxy|2014|James Gunn
Superman (2025)|2025|James Gunn
Wonder Woman|2017|Patty Jenkins
Joker|2019|Todd Phillips
The Hangover|2009|Todd Phillips
Mean Girls|2004|Mark Waters
Clueless|1995|Amy Heckerling
Legally Blonde|2001|Robert Luketic
Elf|2003|Jon Favreau
Wicked|2024|Jon M. Chu
Wicked: For Good|2025|Jon M. Chu
Crazy Rich Asians|2018|Jon M. Chu
The Notebook (film)|2004|Nick Cassavetes
Twilight (film)|2008|Catherine Hardwicke
The Hunger Games (film)|2012|Gary Ross
Fast & Furious (first film, The Fast and the Furious)|2001|Rob Cohen
Mission: Impossible|1996|Brian De Palma
Die Hard|1988|John McTiernan
Lethal Weapon|1987|Richard Donner
Gremlins|1984|Joe Dante
The Goonies|1985|Richard Donner
Stand by Me|1986|Rob Reiner
The Princess Bride (film)|1987|Rob Reiner
When Harry Met Sally...|1989|Rob Reiner
A Few Good Men|1992|Rob Reiner
Sleepless in Seattle|1993|Nora Ephron
You've Got Mail|1998|Nora Ephron
Good Will Hunting|1997|Gus Van Sant
The Truman Show|1998|Peter Weir
Groundhog Day (film)|1993|Harold Ramis
Caddyshack|1980|Harold Ramis
Office Space|1999|Mike Judge
The Big Lebowski|1998|the Coen brothers
Fargo|1996|the Coen brothers
No Country for Old Men (film)|2007|the Coen brothers
Jumanji|1995|Joe Johnston
Men in Black|1997|Barry Sonnenfeld
Independence Day|1996|Roland Emmerich
Pirates of the Caribbean: The Curse of the Black Pearl|2003|Gore Verbinski
Shrek 2|2004|Andrew Adamson
Despicable Me|2010|Pierre Coffin and Chris Renaud
Minions|2015|Pierre Coffin and Kyle Balda
The Super Mario Bros. Movie|2023|Aaron Horvath and Michael Jelenic
KPop Demon Hunters|2025|Maggie Kang and Chris Appelhans
Zootopia|2016|Byron Howard and Rich Moore
Zootopia 2|2025|Jared Bush and Byron Howard
How to Train Your Dragon|2010|Chris Sanders and Dean DeBlois
Kung Fu Panda|2008|Mark Osborne and John Stevenson
Ratatouille|2007|Brad Bird
The Incredibles|2004|Brad Bird
Monsters, Inc.|2001|Pete Docter
Cars|2006|John Lasseter
A Bug's Life|1998|John Lasseter
Turning Red|2022|Domee Shi
Soul|2020|Pete Docter
Brave|2012|Mark Andrews and Brenda Chapman
Tangled|2010|Nathan Greno and Byron Howard
Mulan|1998|Tony Bancroft and Barry Cook
Pocahontas (film)|1995|Mike Gabriel and Eric Goldberg
Bambi|1942|David Hand (supervising director)
Cinderella|1950|Clyde Geronimi, Hamilton Luske and Wilfred Jackson
Pinocchio|1940|Ben Sharpsteen and Hamilton Luske (supervising directors)
Fantasia|1940|several Disney directors
One Battle After Another|2025|Paul Thomas Anderson
There Will Be Blood|2007|Paul Thomas Anderson
Anora (film)|2024|Sean Baker
Nomadland (film)|2020|Chloé Zhao
The Shape of Water (film)|2017|Guillermo del Toro
Frankenstein (2025)|2025|Guillermo del Toro
Pan's Labyrinth|2006|Guillermo del Toro
Moonlight (film)|2016|Barry Jenkins
12 Years a Slave (film)|2013|Steve McQueen
Slumdog Millionaire (film)|2008|Danny Boyle
Braveheart (film)|1995|Mel Gibson
Dances with Wolves (film)|1990|Kevin Costner
Unforgiven (film)|1992|Clint Eastwood
Million Dollar Baby (film)|2004|Clint Eastwood
Gran Torino|2008|Clint Eastwood
American Sniper|2014|Clint Eastwood`);
// Album | artist | year
const ALBUMS = rows(`Thriller|Michael Jackson|1982
Bad (album)|Michael Jackson|1987
Back in Black|AC/DC|1980
The Dark Side of the Moon|Pink Floyd|1973
The Wall|Pink Floyd|1979
Rumours|Fleetwood Mac|1977
Hotel California (album)|Eagles|1976
Abbey Road|the Beatles|1969
Sgt. Pepper's Lonely Hearts Club Band|the Beatles|1967
The White Album|the Beatles|1968
Revolver|the Beatles|1966
Led Zeppelin IV|Led Zeppelin|1971
Born in the U.S.A.|Bruce Springsteen|1984
Purple Rain|Prince|1984
Like a Virgin|Madonna|1984
Nevermind|Nirvana|1991
Appetite for Destruction|Guns N' Roses|1987
Jagged Little Pill|Alanis Morissette|1995
The Bodyguard (soundtrack)|Whitney Houston and others|1992
Come On Over|Shania Twain|1997
...Baby One More Time (album)|Britney Spears|1999
Millennium|Backstreet Boys|1999
No Strings Attached|NSYNC|2000
The Marshall Mathers LP|Eminem|2000
The Miseducation of Lauryn Hill|Lauryn Hill|1998
Illmatic|Nas|1994
Ready to Die|The Notorious B.I.G.|1994
All Eyez on Me|2Pac|1996
The Blueprint|Jay-Z|2001
Graduation|Kanye West|2007
To Pimp a Butterfly|Kendrick Lamar|2015
DAMN.|Kendrick Lamar|2017
GNX|Kendrick Lamar|2024
21 (album)|Adele|2011
25 (album)|Adele|2015
1989 (album)|Taylor Swift|2014
Folklore (album)|Taylor Swift|2020
Midnights (album)|Taylor Swift|2022
The Tortured Poets Department|Taylor Swift|2024
The Life of a Showgirl|Taylor Swift|2025
Lemonade|Beyoncé|2016
Renaissance|Beyoncé|2022
Cowboy Carter (album)|Beyoncé|2024
Back to Black|Amy Winehouse|2006
Future Nostalgia|Dua Lipa|2020
SOUR|Olivia Rodrigo|2021
GUTS|Olivia Rodrigo|2023
Happier Than Ever|Billie Eilish|2021
Hit Me Hard and Soft|Billie Eilish|2024
Short n' Sweet|Sabrina Carpenter|2024
Man's Best Friend|Sabrina Carpenter|2025
Un Verano Sin Ti|Bad Bunny|2022
DeBÍ TiRAR MáS FOToS (album)|Bad Bunny|2025
After Hours|The Weeknd|2020
Scorpion|Drake|2018
Views|Drake|2016
SOS|SZA|2022
Mayhem|Lady Gaga|2025
The Fame|Lady Gaga|2008
Teenage Dream|Katy Perry|2010
Fearless (album)|Taylor Swift|2008
Kind of Blue|Miles Davis|1959
Pet Sounds|the Beach Boys|1966
Songs in the Key of Life|Stevie Wonder|1976
What's Going On (album)|Marvin Gaye|1971
Tapestry|Carole King|1971
Blue|Joni Mitchell|1971
Highway 61 Revisited|Bob Dylan|1965
Exile on Main St.|the Rolling Stones|1972
OK Computer|Radiohead|1997
The Joshua Tree|U2|1987
Hybrid Theory|Linkin Park|2000
American Idiot|Green Day|2004
Random Access Memories (album)|Daft Punk|2013`);
// TV show | network or service | years
const TV = rows(`Friends|NBC|1994–2004
Seinfeld|NBC|1989–1998
The Office (US)|NBC|2005–2013
Parks and Recreation|NBC|2009–2015
Cheers|NBC|1982–1993
Frasier|NBC|1993–2004
ER|NBC|1994–2009
The West Wing|NBC|1999–2006
This Is Us|NBC|2016–2022
Saturday Night Live|NBC|1975–present
The Simpsons|Fox|1989–present
Family Guy|Fox|1999–present
The X-Files|Fox|1993–2002
Glee|Fox|2009–2015
American Idol|Fox (later ABC)|2002–present
Grey's Anatomy|ABC|2005–present
Lost|ABC|2004–2010
Modern Family|ABC|2009–2020
Abbott Elementary|ABC|2021–present
The Bachelor|ABC|2002–present
Jeopardy!|syndicated|1964 (current version from 1984)
Wheel of Fortune|syndicated|1975–present
The Big Bang Theory|CBS|2007–2019
How I Met Your Mother|CBS|2005–2014
Survivor|CBS|2000–present
NCIS|CBS|2003–present
I Love Lucy|CBS|1951–1957
M*A*S*H|CBS|1972–1983
Everybody Loves Raymond|CBS|1996–2005
Breaking Bad|AMC|2008–2013
Better Call Saul|AMC|2015–2022
The Walking Dead|AMC|2010–2022
Mad Men|AMC|2007–2015
The Sopranos|HBO|1999–2007
Game of Thrones|HBO|2011–2019
House of the Dragon|HBO|2022–present
The Wire|HBO|2002–2008
Sex and the City|HBO|1998–2004
Succession|HBO|2018–2023
The Last of Us|HBO|2023–present
The White Lotus|HBO|2021–present
Euphoria|HBO|2019–present
Stranger Things|Netflix|2016–2025
Squid Game|Netflix|2021–2025
The Crown|Netflix|2016–2023
Wednesday|Netflix|2022–present
Bridgerton|Netflix|2020–present
Orange Is the New Black|Netflix|2013–2019
House of Cards|Netflix|2013–2018
Ozark|Netflix|2017–2022
Cobra Kai|Netflix|2018–2025
Ted Lasso|Apple TV+|2020–present
Severance|Apple TV+|2022–present
The Morning Show|Apple TV+|2019–present
The Mandalorian|Disney+|2019–present
Andor|Disney+|2022–2025
The Bear|FX on Hulu|2022–present
Shōgun|FX on Hulu|2024
The Handmaid's Tale (show)|Hulu|2017–2025
Only Murders in the Building|Hulu|2021–present
The Boys|Prime Video|2019–present
The Marvelous Mrs. Maisel|Prime Video|2017–2023
Reacher|Prime Video|2022–present
Bluey|ABC Kids (Australia), Disney+ elsewhere|2018–present
SpongeBob SquarePants|Nickelodeon|1999–present
Avatar: The Last Airbender|Nickelodeon|2005–2008
Sesame Street|PBS (now also HBO and Netflix)|1969–present
Mister Rogers' Neighborhood|PBS|1968–2001
Doctor Who|BBC|1963–present
Sherlock|BBC|2010–2017
Downton Abbey|ITV (PBS in the US)|2010–2015
Yellowstone|Paramount Network|2018–2024
South Park|Comedy Central|1997–present
The Daily Show|Comedy Central|1996–present`);

const SONGS = rows(SONG_TEXT);
addVocab(() => [BEST_PICTURE, ALBUM_OF_YEAR, MOVIES, ALBUMS, TV, SONGS]);
export const mediaCount = () => SONGS.length * 2 + BEST_PICTURE.length + ALBUM_OF_YEAR.length + MOVIES.length * 2 + ALBUMS.length * 2 + TV.length * 2;
const clean = (n: string) => n.replace(/ \((film|album|show|soundtrack|US|first film.*|\d{4})\)/, "");

export function mediaAnswer(q: string): string | null {
  const t = plainWords(q).join(" ");
  const year = Number(/\b(19[2-9][0-9]|20[0-2][0-9])\b/.exec(t)?.[1] ?? NaN);
  if (/\b(best picture|oscar|academy award)\b/.test(t) && /\b(won|win|winner|best)\b/.test(t)) {
    if (/\b(last|latest|recent|this year|most recent)\b/.test(t) || (!year && /\bwho won\b|\bwhat won\b/.test(t))) return "One Battle After Another, directed by Paul Thomas Anderson, won Best Picture at the 98th Academy Awards on March 15, 2026. It won six Oscars in all.";
    if (year) {
      const asCeremony = BEST_PICTURE.find((x) => Number(x[0]) === year - 1), asFilm = BEST_PICTURE.find((x) => Number(x[0]) === year);
      if (asCeremony && /\b(ceremony|oscars|in)\b/.test(t)) return `${asCeremony[1]} won Best Picture at the ${year} Oscars (for films of ${year - 1}).`;
      if (asFilm) return `${asFilm[1]} won Best Picture for the films of ${year} (awarded in ${year + 1}).`;
    }
  }
  if (/\balbum of the year\b/.test(t)) {
    const r = year ? ALBUM_OF_YEAR.find((x) => Number(x[0]) === year) : ALBUM_OF_YEAR[ALBUM_OF_YEAR.length - 1];
    if (r) return `${r[1]} by ${r[2]} won the Grammy for Album of the Year in ${r[0]}.${r[0] === "2026" ? " It was the first mainly Spanish-language album to win." : ""}`;
  }
  const songWords = /\b(sang|sings|sing|sung|song|singer|band|group|who did|track|hit)\b/.test(t);
  if (songWords || /\b(came out|come out|released|what year)\b/.test(t)) {
    const song = findEntity(q, SONGS, (x) => [x[0], x[0].replace(/ \(.*?\)/g, "").replace(/^\((.*?)\) /, "")].filter((n) => n.length >= 2 && (songWords || n.length >= 9)), 9);
    if (song) {
      const title = song[0].replace(/ \((?:Whitney|Hendrix|Stapleton|Christina|Frozen|Theme).*?\)/, "");
      return /\b(when|year|came out|come out|released|how old)\b/.test(t) ? `"${title}" by ${song[1]} came out in ${song[2]}.` : `"${title}" is by ${song[1]}; it came out in ${song[2]}.`;
    }
  }
  const show = findEntity(q, TV, (x) => [x[0], clean(x[0])].filter((n) => n.length >= 3), 9);
  if (show && /\b(tv|show|series|network|channel|watch|aired|stream|streaming|run|ran)\b/.test(t)) return `${clean(show[0])} ran on ${show[1]}, ${show[2].includes("present") ? `from ${show[2].split("–")[0]} to the present` : show[2]}.`;
  const film = findEntity(q, MOVIES, (x) => [x[0], clean(x[0])].filter((n) => n.length >= 3), 9);
  if (film && /\b(directed|director|direct|movie|film)\b|\b(come out|came out|released)\b/.test(t)) return /\b(when|come out|came out|released|year)\b/.test(t) && !/\bdirect/.test(t) ? `${clean(film[0])} came out in ${film[1]}.` : `${clean(film[0])} (${film[1]}) was directed by ${film[2]}.`;
  const al = findEntity(q, ALBUMS, (x) => [x[0], clean(x[0])].filter((n) => n.length >= 3), 9);
  if (al && /\b(album|record|who made|artist|came out|released)\b/.test(t)) return `${clean(al[0])} is an album by ${al[1]} (${al[2]}).`;
  return null;
}
