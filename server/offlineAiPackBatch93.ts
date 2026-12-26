// Knowledge batch 93 for Arise Offline AI (Dec 25, 2026), sent from the server: everyday questions a probe of 220
// common asks found missing or answered with the wrong thing ("how do I make my battery last longer" got how batteries
// work, "what caused World War 1" got its dates, "is coffee bad for you", "date night ideas", "what is Easter" and
// "how do I get my kid to sleep" weren't known); how big each US state is and where it is; and which countries border
// about 55 countries. Settled facts only. Each entry is keys (space-separated words a question must have, "|" between
// other ways to say one word) and an answer, plus questions it's tested with.
import { packLines, spelled } from "./offlineAiPackBatch63";

export type Row = [keys: string[], answer: string, asks: string[]];

export const EVERYDAY: Row[] = [
  [["coffee bad|healthy|unhealthy|safe", "coffee good for", "much coffee", "coffee day|daily"], "For most healthy adults, up to about 400 mg of caffeine a day, roughly 3 to 4 cups of brewed coffee, is generally considered safe, and moderate coffee drinking is linked with some health benefits. Too much can cause jitters, a racing heart, an upset stomach and poor sleep. People who are pregnant, have heart problems or are sensitive to caffeine should ask a doctor what's right for them.", ["is coffee bad for you", "is coffee healthy", "how much coffee is too much"]],
  [["blood made|consist|contain|composed", "blood ingredients"], "Blood is about 55% plasma, a yellowish liquid that's mostly water with proteins, salts, sugar and hormones, and about 45% cells: red blood cells, which carry oxygen; white blood cells, which fight infection; and platelets, which help it clot. An adult has about 5 liters (about 1.3 gallons) of blood.", ["what is blood made of", "what does blood contain", "what is blood composed of"]],
  [["study better|effectively|smarter|faster", "study tips|habits|techniques", "how study"], "Study tips that work: test yourself instead of rereading (flashcards, practice questions); spread study over several days instead of cramming; work in focused 25 to 50 minute blocks with short breaks; explain the material out loud as if teaching someone; mix different topics or problem types; put your phone in another room; and sleep well, since sleep helps lock in what you learned.", ["how do i study better", "study tips", "how to study effectively"]],
  [["exercises|exercise|workout|workouts beginner|beginners", "beginner workout|workouts|exercises|routine", "start working out", "start exercising"], "Good exercises for beginners: brisk walking, bodyweight squats, push-ups (against a wall or on your knees to start), lunges, glute bridges, planks and step-ups. Try 2 or 3 sessions a week, 1 to 2 sets of 8 to 12 easy reps, and add a little each week. Adults are advised to get about 150 minutes of moderate activity a week plus muscle strengthening twice a week. Check with a doctor first if you have a health condition.", ["best exercises for beginners", "beginner workout", "how do i start working out"]],
  [["healthy breakfast|breakfasts", "breakfast ideas|idea", "good breakfast|breakfasts", "what eat breakfast"], "Healthy breakfast ideas: oatmeal with fruit and nuts; Greek yogurt with berries; eggs with whole-grain toast and vegetables; whole-grain cereal with milk and a banana; peanut butter on whole-wheat toast; a smoothie with fruit, spinach and yogurt; or cottage cheese with fruit. A mix of protein and fiber keeps you full longer.", ["what is a healthy breakfast", "breakfast ideas", "what should i eat for breakfast"]],
  [["skip|skipping breakfast"], "For most healthy adults, skipping breakfast isn't harmful on its own; the quality and amount of food over the whole day matter more. Some people focus and feel better with breakfast, and kids and teens, pregnant people and people with diabetes usually do better with a regular morning meal.", ["is it ok to skip breakfast", "is skipping breakfast bad", "should i skip breakfast"]],
  [["gift|gifts|present|presents mom|mother|mum", "get mom|mother christmas|birthday"], "Gift ideas for mom: a photo book or framed family photo, a handwritten letter, a spa day or massage, a class you take together (cooking, pottery, painting), her favorite flowers or a plant, a cozy robe or slippers, a nice candle, jewelry with the family's birthstones, breakfast in bed, or a day where you handle the chores. The best gift ties to something she loves.", ["what to get my mom for christmas", "gift ideas for mom", "birthday present for my mother"]],
  [["gift|gifts|present|presents wife|girlfriend|husband|boyfriend|partner"], "Gift ideas for a partner: a planned date or weekend away, a photo book of your time together, tickets to a show or game, a class to take together, something for their hobby, a nicer version of something they use every day, a handwritten letter, or their favorite meal cooked at home. Thoughtful beats expensive.", ["gift ideas for my wife", "what should i get my boyfriend", "present for my husband"]],
  [["gift|gifts|present|presents teacher|teachers"], "Teacher gift ideas: a heartfelt note from you and your child (often teachers' favorite), a gift card for coffee, books or school supplies, a nice pen set, a plant, classroom supplies from their wish list, or a small treat. Many schools have rules about gift value, so keep it simple.", ["gift ideas for a teacher", "what to get my kids teacher", "teacher present ideas"]],
  [["gift|gifts|present|presents kid|kids|child|children|boy|girl"], "Gift ideas for kids: building sets like LEGO, art supplies, a board or card game, books, a science or craft kit, outdoor toys (a scooter, ball, kite), dress-up costumes, a puzzle, or an experience such as a zoo trip or movie day. Ask what they're into right now; it changes fast.", ["gift ideas for kids", "what to get a 7 year old boy", "presents for children"]],
  [["rainy day|days", "things rain", "do rain|raining"], "Rainy day ideas: a movie marathon with popcorn, board games or a puzzle, baking cookies, a blanket fort, reading, arts and crafts, an indoor scavenger hunt, trying a new recipe, a video call with a friend, a museum, library or indoor pool, decluttering a closet, or starting a journal.", ["fun things to do on a rainy day", "rainy day ideas", "what to do when it's raining"]],
  [["things|activities|ideas kids|children|toddlers", "kids activities|activity", "fun kids", "entertain kids"], "Things to do with kids: a park or playground, a nature walk or bug hunt, baking together, painting or crafts, building a fort, a backyard picnic, a library story time, the zoo or a children's museum, a dance party, sidewalk chalk, a simple science experiment (baking soda and vinegar volcano), or a board game.", ["things to do with kids", "activities for children", "fun ideas for kids"]],
  [["date night|nights", "date ideas|idea"], "Date night ideas: cook a new recipe together, a picnic or a walk at sunset, a movie night with snacks, try a new restaurant, a game night, stargazing, a cooking or dance class, a museum or concert, bowling or mini golf, or recreate your first date.", ["date night ideas", "date ideas", "fun date ideas"]],
  [["what easter", "easter meaning|mean|history|celebrate|celebrated|why|about"], "Easter is the Christian festival celebrating the resurrection of Jesus, which Christians believe happened on the third day after his crucifixion on Good Friday. In Western churches it falls on a Sunday between March 22 and April 25: the first Sunday after the first full moon on or after the spring equinox. Traditions include church services, Easter eggs and egg hunts, and the Easter Bunny.", ["what is easter", "why do we celebrate easter", "history of easter"]],
  [["what thanksgiving", "thanksgiving meaning|mean|history|celebrate|celebrated|why|about"], "Thanksgiving in the US is on the fourth Thursday of November. It recalls a 1621 harvest feast shared by the Pilgrims of Plymouth Colony and the Wampanoag people, and Abraham Lincoln made it a national holiday in 1863. Traditions include turkey, stuffing and pumpkin pie, parades, football and giving thanks. Canada's Thanksgiving is the second Monday of October.", ["what is thanksgiving", "why do we celebrate thanksgiving", "history of thanksgiving"]],
  [["kid|kids|child|children|toddler|toddlers sleep", "bedtime routine", "kid|kids|child|toddler bed|bedtime"], "To help a child sleep: keep the same bedtime and wake time every day; follow a calm 20 to 30 minute routine (bath, pajamas, teeth, a book); keep the room dark, cool and quiet; turn screens off about an hour before bed; skip sugar and caffeine in the evening; and get plenty of daytime play and outdoor time. Kids 3 to 5 need about 10 to 13 hours of sleep (including naps) and kids 6 to 12 about 9 to 12 hours.", ["how do i get my kid to sleep", "toddler bedtime routine", "how to help my child sleep"]],
  [["healthy relationship|relationships", "good relationship|relationships", "relationship signs"], "A healthy relationship has respect, trust and honest communication; you feel safe disagreeing, you support each other's goals and friendships, you handle conflict fairly and make decisions together, and you can be yourself. Warning signs include controlling behavior, jealousy that limits who you see, put-downs, threats or any violence. In the US, the National Domestic Violence Hotline is 1-800-799-7233.", ["what is a healthy relationship", "signs of a good relationship", "what makes a healthy relationship"]],
  [["best|greatest movie|movies|film|films all time", "best|greatest movie|movies|film|films ever"], "It's a matter of taste, but films that top many critics' and fans' lists include Citizen Kane (1941), The Godfather (1972), Casablanca (1942), Vertigo (1958), 2001: A Space Odyssey (1968), Seven Samurai (1954) and The Shawshank Redemption (1994). The highest-grossing film ever is Avatar (2009).", ["what is the best movie of all time", "greatest film ever", "best movies of all time"]],
  [["best|greatest basketball player|players", "goat basketball|nba", "best|greatest nba player|players"], "There's no single answer, but the players named most often are Michael Jordan (6 NBA titles and 6 Finals MVPs), LeBron James (the NBA's all-time leading scorer, 4 titles), Kareem Abdul-Jabbar (6 titles and 6 MVPs), Bill Russell (11 titles), Magic Johnson and Wilt Chamberlain.", ["who is the best basketball player", "who is the goat of basketball", "greatest nba player"]],
  [["best|greatest soccer|football player|players", "goat soccer"], "Soccer's greatest players are usually said to be Pelé (3 World Cups with Brazil), Diego Maradona (1986 World Cup with Argentina), Lionel Messi (2022 World Cup, a record 8 Ballon d'Or awards) and Cristiano Ronaldo (the top scorer in men's international soccer). Johan Cruyff and Zinedine Zidane are often in the conversation too.", ["who is the best soccer player", "greatest soccer player ever", "goat of soccer"]],
  [["best|greatest tennis player|players", "goat tennis"], "The men's names most often called the greatest are Novak Djokovic, who holds the men's record for Grand Slam singles titles, Roger Federer and Rafael Nadal; Rod Laver and Pete Sampras come up too. On the women's side, Serena Williams (23 Grand Slam singles titles in the Open Era), Steffi Graf, Martina Navratilova and Margaret Court (24 titles, the all-time record).", ["who is the best tennis player", "greatest tennis player of all time", "goat tennis"]],
  [["best|greatest baseball player|players", "goat baseball"], "Babe Ruth is most often called the greatest baseball player; Willie Mays, Hank Aaron, Ted Williams, Barry Bonds and, among recent players, Shohei Ohtani, who both hits and pitches at an elite level, are also named.", ["who is the best baseball player", "greatest baseball player ever", "goat of baseball"]],
  [["computer virus|viruses", "what malware", "malware"], "A computer virus is malicious software that attaches to files or programs and spreads to other computers, often through email attachments, downloads or infected USB drives; it can delete data, steal information or slow a device down. \"Malware\" is the wider term, covering viruses, worms, ransomware and spyware. To stay safe: keep software updated, don't open unexpected attachments or links, use your device's built-in security, and back up your files.", ["what is a computer virus", "what is malware", "how do computer viruses spread"]],
  [["battery last longer", "save battery", "battery drain|draining|dies", "phone battery life|longer|tips|fast"], "To make a phone battery last longer: lower the brightness or use auto-brightness, turn on Low Power Mode, turn off Background App Refresh for apps that don't need it, limit Location Services, use Wi-Fi instead of cellular when you can, keep the software updated, and avoid leaving the phone in heat. On an iPhone, Settings > Battery shows what's using the most power.", ["how do i make my battery last longer", "how to save battery on iphone", "why is my phone battery draining so fast"]],
  [["cause|caused|causes|start|started|why world war 1|i|one"], "World War I (1914 to 1918) was set off when Archduke Franz Ferdinand of Austria-Hungary was assassinated in Sarajevo on June 28, 1914, by Gavrilo Princip, a Bosnian Serb. The deeper causes are often summed up as MAIN: militarism, alliances, imperialism and nationalism. Austria-Hungary declared war on Serbia, and within weeks the alliances pulled in Russia, Germany, France and Britain.", ["what caused world war 1", "why did world war i start", "causes of world war one"]],
  [["cause|caused|causes|start|started|why world war 2|ii|two"], "World War II (1939 to 1945) began when Nazi Germany invaded Poland on September 1, 1939, and Britain and France declared war on Germany. Its causes include the harsh terms of the Treaty of Versailles after World War I, the Great Depression, the rise of Adolf Hitler and other dictators, Germany's, Italy's and Japan's drive to expand, and the failure of appeasement. Japan's attack on Pearl Harbor on December 7, 1941, brought the US into the war.", ["what caused world war 2", "why did world war ii start", "causes of world war two"]],
  [["make eggs cheese", "eggs cheese recipe|recipes|ideas|dinner|breakfast"], "With eggs and cheese you can make an omelet, cheesy scrambled eggs, a frittata (add any vegetables), a quiche, an egg-and-cheese breakfast sandwich or burrito, baked egg muffins, a cheese soufflé, or eggs baked in tomato sauce with feta (shakshuka).", ["what can i make with eggs and cheese", "eggs and cheese recipes", "egg and cheese breakfast ideas"]],
  [["make|cook spaghetti", "spaghetti recipe", "boil spaghetti"], "To make spaghetti: bring a big pot of water to a boil and salt it well, add the spaghetti and stir, and cook 8 to 12 minutes (check the package) until tender but still a little firm. Save a cup of the pasta water, then drain. For a quick sauce, cook chopped garlic in olive oil, add a can of crushed tomatoes (about 800 g or 28 oz), salt, pepper and basil, and simmer 15 to 20 minutes. Toss with the pasta, loosen with a splash of pasta water, and top with Parmesan.", ["how do i make spaghetti", "spaghetti recipe", "how long to boil spaghetti"]],
  [["chicken last|keep|keeps|good fridge|refrigerator", "chicken fridge", "long chicken good"], "In the fridge, raw chicken keeps 1 to 2 days and cooked chicken 3 to 4 days. In the freezer, raw chicken pieces are best within about 9 months and a whole chicken within a year; cooked chicken within 2 to 6 months. Keep the fridge at 4°C (40°F) or below.", ["how long does chicken last in the fridge", "how long is chicken good in the fridge", "how long does chicken keep"]],
  [["moraine|moraines"], "A moraine is a ridge or mound of rocks, gravel, sand and clay that a glacier carried and left behind: along its sides (a lateral moraine), at its farthest point (a terminal moraine), or where two glaciers met (a medial moraine).", ["what is a moraine", "define moraine", "moraines"]],
  [["what yoga", "yoga good|benefits|for", "kinds|types|styles yoga"], "Yoga is a practice from ancient India that combines physical postures (asanas), breathing exercises and meditation. Common styles include Hatha (slower and gentle), Vinyasa (flowing), Yin (long, relaxed holds), Iyengar (precise alignment) and hot yoga. Regular practice can improve flexibility, strength, balance and stress.", ["what is yoga", "benefits of yoga", "types of yoga"]],
  [["babies|baby start walking|walk", "when baby|babies walk"], "Most babies take their first steps between about 9 and 12 months and walk well by about 14 to 15 months; some don't walk until about 18 months. If a child isn't walking by 18 months, mention it to their pediatrician.", ["when do babies start walking", "when do babies walk", "what age does a baby start walking"]],
  [["newborn|newborns eat|feed|feeding|feedings", "often feed newborn|baby"], "Newborns usually eat every 2 to 3 hours, about 8 to 12 times a day, in small amounts that grow over the first weeks; breastfed babies are fed whenever they show hunger cues. Signs they're getting enough: about 6 or more wet diapers a day after the first week and steady weight gain. Your pediatrician can tell you what's right for your baby.", ["how much should a newborn eat", "how often do newborns eat", "how often should i feed my newborn"]],
  [["good habits", "healthy habits", "habits build|start|have"], "Good habits to try: drink a glass of water when you wake up, move for 30 minutes a day, sleep 7 to 9 hours on a regular schedule, write tomorrow's top 3 tasks each night, read 10 pages a day, eat a vegetable at every meal, put your phone away before bed, tidy for 5 minutes, and write down one thing you're grateful for. Start tiny and tie a new habit to one you already have. To track one, say \"start a habit of reading\".", ["what are some good habits", "healthy habits", "good habits to start"]],
  [["set|setting goals|goal", "how goals"], "To set a goal you'll reach, make it SMART: Specific, Measurable, Achievable, Relevant and Time-bound (\"run a 5K by June,\" not \"get fit\"). Write it down, break it into weekly steps, track your progress, and review it every week. To save one here, say \"my goal is to run a 5K by June\".", ["how do i set goals", "how to set goals", "goal setting tips"]],
  [["make|write|organize|start to do list|lists", "to do list tips"], "A to-do list that works: write everything down, pick the top 3 most important tasks for the day, break big tasks into a first small step, give each a day, do the hardest one first, and review the list each evening. To add one here, say \"remind me to call mom tomorrow at 3\".", ["how do i make a to do list", "how to organize a to do list", "to do list tips"]],
  [["plan week", "weekly planning|plan", "plan my week"], "To plan your week: on Sunday, look at your calendar, list everything due, pick 3 big priorities, give each a day and time, add errands and workouts as appointments, leave some empty time for surprises, and check the plan each morning. Ask me \"what's on my calendar this week?\" to see what's already there.", ["how do i plan my week", "weekly planning tips", "help me plan my week"]],
  [["lower|reduce|decrease blood pressure", "blood pressure naturally"], "To help lower blood pressure: eat less salt (sodium), follow a diet rich in fruits, vegetables, whole grains and low-fat dairy (the DASH diet), exercise regularly (about 150 minutes a week), reach a healthy weight, limit alcohol, don't smoke, manage stress and sleep well. See a doctor about your numbers; some people also need medicine.", ["how do i lower my blood pressure", "how to reduce blood pressure", "lower blood pressure naturally"]],
  [["change oil", "need oil change", "oil change|changes often|when|need", "often oil"], "Many newer cars need an oil change every 5,000 to 10,000 miles (about 8,000 to 16,000 km) with synthetic oil; older cars, or hard driving like short trips, towing or extreme heat, may need it every 3,000 to 5,000 miles. Your owner's manual or the car's oil-life monitor gives the right interval.", ["how often should i change my oil", "when do i need an oil change", "how often oil change"]],
  [["won world cup 2022", "2022 world cup"], "Argentina won the 2022 FIFA World Cup in Qatar, beating France on penalties (4–2) after a 3–3 draw in the final on December 18, 2022. Lionel Messi was named the tournament's best player and Kylian Mbappé scored a hat-trick in the final.", ["who won the world cup in 2022", "2022 world cup winner", "who won the 2022 world cup"]],
  [["won world cup 2018", "2018 world cup"], "France won the 2018 FIFA World Cup in Russia, beating Croatia 4–2 in the final on July 15, 2018.", ["who won the world cup in 2018", "2018 world cup winner", "who won the 2018 world cup"]],
  [["won world cup 2014", "2014 world cup"], "Germany won the 2014 FIFA World Cup in Brazil, beating Argentina 1–0 after extra time in the final on July 13, 2014.", ["who won the world cup in 2014", "2014 world cup winner", "who won the 2014 world cup"]],
  [["won world cup 2010", "2010 world cup"], "Spain won the 2010 FIFA World Cup in South Africa, beating the Netherlands 1–0 after extra time, its first World Cup title.", ["who won the world cup in 2010", "2010 world cup winner", "who won the 2010 world cup"]],
  [["what valentine|valentines", "valentine|valentines history|why|meaning"], "Valentine's Day, February 14, is a day for celebrating love and friendship, named for Saint Valentine, an early Christian martyr. Its link with romance dates to the Middle Ages, and today people exchange cards, flowers, chocolates and other gifts.", ["what is valentine's day", "why do we celebrate valentines day", "history of valentine's day"]],
  [["what memorial day", "memorial day meaning|why|history"], "Memorial Day, the last Monday of May in the US, honors the military members who died while serving in the US armed forces. It began after the Civil War as Decoration Day, when people decorated soldiers' graves. (Veterans Day, November 11, honors everyone who served.)", ["what is memorial day", "why do we celebrate memorial day", "memorial day history"]],
  [["what labor day", "labor day meaning|why|history"], "Labor Day, the first Monday of September in the US, honors American workers and the labor movement. It became a federal holiday in 1894, and many people treat it as the unofficial end of summer.", ["what is labor day", "why do we celebrate labor day", "labor day history"]],
  [["what juneteenth", "juneteenth meaning|why|history"], "Juneteenth, June 19, marks the day in 1865 when Union troops arrived in Galveston, Texas, and announced that enslaved people there were free, more than two years after the Emancipation Proclamation. It became a US federal holiday in 2021.", ["what is juneteenth", "why do we celebrate juneteenth", "juneteenth history"]],
  [["what kwanzaa", "kwanzaa meaning|history|celebrate"], "Kwanzaa is a week-long celebration of African American culture and heritage, from December 26 to January 1, created by Maulana Karenga in 1966. Each day honors one of seven principles, such as unity (umoja) and faith (imani), and families light a candle on a kinara each night.", ["what is kwanzaa", "when is kwanzaa celebrated", "kwanzaa history"]],
  [["what diwali", "diwali meaning|celebrate|history"], "Diwali is the Hindu festival of lights, also celebrated by Sikhs and Jains, usually in October or November. It celebrates the victory of light over darkness and good over evil, with oil lamps (diyas), fireworks, sweets, prayers to Lakshmi, the goddess of wealth, and time with family.", ["what is diwali", "why is diwali celebrated", "diwali meaning"]],
  [["what lunar new year", "chinese new year meaning|celebrate|what"], "Lunar New Year, or Chinese New Year, starts the year on the traditional lunar calendar, between January 21 and February 20. Celebrations last up to 15 days and include family reunion dinners, red envelopes of money, fireworks, lion and dragon dances, and the Lantern Festival at the end. Each year is linked to one of 12 zodiac animals.", ["what is chinese new year", "what is lunar new year", "how is chinese new year celebrated"]],
  [["christmas traditions|tradition", "christmas around world"], "Christmas traditions include decorating a tree (popular from Germany), hanging stockings, exchanging gifts, Christmas cards, carols, nativity scenes, church services on Christmas Eve or Day, and a big family meal. Around the world: Mexico's posadas, Sweden's St. Lucia Day, Japan's KFC Christmas dinner, the Philippines' long Simbang Gabi season, and Germany's Christmas markets.", ["what are some christmas traditions", "christmas traditions around the world", "christmas traditions"]],
  [["what christmas", "christmas meaning|history|about|origin"], "Christmas, December 25, is the Christian holiday celebrating the birth of Jesus, and a widely celebrated cultural holiday for people of many backgrounds. The date was set by the 4th century. Customs like Christmas trees, gift-giving, carols, Santa Claus and family feasts grew over centuries from Christian, European and other traditions.", ["what is christmas", "history of christmas", "what does christmas mean"]],
  [["much protein need|eat|day", "protein day|daily"], "A common guide for adults is about 0.8 grams of protein per kilogram of body weight a day (about 0.36 g per pound), so about 55 g for a 70 kg (154 lb) person. Active people, older adults and people building muscle often aim higher, around 1.2 to 1.6 g per kg. Good sources: eggs, fish, chicken, beans, lentils, tofu, Greek yogurt and nuts.", ["how much protein do i need", "how much protein should i eat a day", "daily protein"]],
];

/** Every US state's region (US Census division), total area in square miles, and capital. */
export const STATES = `
Alabama|the Southeast (the East South Central states), on the Gulf of Mexico|52420|Montgomery
Alaska|the far northwest of North America, separated from the lower 48 states by Canada|665384|Juneau
Arizona|the Southwest (the Mountain states), bordering Mexico|113990|Phoenix
Arkansas|the South (the West South Central states)|53179|Little Rock
California|the West Coast (the Pacific states), bordering Mexico|163695|Sacramento
Colorado|the West (the Mountain states), in the Rocky Mountains|104094|Denver
Connecticut|New England, in the northeastern United States|5543|Hartford
Delaware|the Mid-Atlantic coast (the South Atlantic states)|2489|Dover
Florida|the Southeast (the South Atlantic states), a peninsula between the Atlantic and the Gulf of Mexico|65758|Tallahassee
Georgia state|the Southeast (the South Atlantic states)|59425|Atlanta
Hawaii|the Pacific Ocean, a chain of islands about 3,900 km (2,400 miles) southwest of California|10932|Honolulu
Idaho|the Northwest (the Mountain states)|83569|Boise
Illinois|the Midwest (the East North Central states)|57914|Springfield
Indiana|the Midwest (the East North Central states)|36420|Indianapolis
Iowa|the Midwest (the West North Central states)|56273|Des Moines
Kansas|the Midwest (the West North Central states), near the center of the lower 48|82278|Topeka
Kentucky|the South (the East South Central states)|40408|Frankfort
Louisiana|the South (the West South Central states), on the Gulf of Mexico|52378|Baton Rouge
Maine|New England, the northeasternmost state|35380|Augusta
Maryland|the Mid-Atlantic (the South Atlantic states)|12406|Annapolis
Massachusetts|New England, in the northeastern United States|10554|Boston
Michigan|the Midwest (the East North Central states), on the Great Lakes|96714|Lansing
Minnesota|the Midwest (the West North Central states), bordering Canada|86936|Saint Paul
Mississippi|the South (the East South Central states), on the Gulf of Mexico|48432|Jackson
Missouri|the Midwest (the West North Central states)|69707|Jefferson City
Montana|the West (the Mountain states), bordering Canada|147040|Helena
Nebraska|the Midwest (the West North Central states), in the Great Plains|77348|Lincoln
Nevada|the West (the Mountain states)|110572|Carson City
New Hampshire|New England, in the northeastern United States|9349|Concord
New Jersey|the Mid-Atlantic, in the northeastern United States|8723|Trenton
New Mexico|the Southwest (the Mountain states), bordering Mexico|121590|Santa Fe
New York state|the Mid-Atlantic, in the northeastern United States, bordering Canada|54555|Albany
North Carolina|the Southeast (the South Atlantic states)|53819|Raleigh
North Dakota|the Midwest (the West North Central states), bordering Canada|70698|Bismarck
Ohio|the Midwest (the East North Central states)|44826|Columbus
Oklahoma|the South (the West South Central states)|69899|Oklahoma City
Oregon|the Pacific Northwest (the Pacific states)|98379|Salem
Pennsylvania|the Mid-Atlantic, in the northeastern United States|46054|Harrisburg
Rhode Island|New England, in the northeastern United States|1545|Providence
South Carolina|the Southeast (the South Atlantic states)|32020|Columbia
South Dakota|the Midwest (the West North Central states)|77116|Pierre
Tennessee|the South (the East South Central states)|42144|Nashville
Texas|the South (the West South Central states), bordering Mexico|268596|Austin
Utah|the West (the Mountain states)|84897|Salt Lake City
Vermont|New England, in the northeastern United States|9616|Montpelier
Virginia|the Mid-Atlantic and Southeast (the South Atlantic states)|42775|Richmond
Washington state|the Pacific Northwest (the Pacific states), bordering Canada|71298|Olympia
West Virginia|the Appalachian region (the South Atlantic states)|24230|Charleston
Wisconsin|the Midwest (the East North Central states), on the Great Lakes|65496|Madison
Wyoming|the West (the Mountain states), in the Rocky Mountains|97813|Cheyenne
`;

/** Country|other names, comma separated|its neighbors on land. */
export const BORDERS = `
France|french|Belgium, Luxembourg, Germany, Switzerland, Italy, Monaco, Spain and Andorra in Europe; through French Guiana it also borders Brazil and Suriname
Germany|german|Denmark, Poland, the Czech Republic, Austria, Switzerland, France, Luxembourg, Belgium and the Netherlands (nine countries)
Spain|spanish|Portugal, France and Andorra, plus Morocco at its cities of Ceuta and Melilla in North Africa, and the British territory of Gibraltar
Italy|italian|France, Switzerland, Austria and Slovenia, and it surrounds San Marino and Vatican City
Portugal|portuguese|only Spain
United Kingdom|uk,britain,great britain,england|only Ireland, along Northern Ireland's border
Ireland|irish|only the United Kingdom, along the border with Northern Ireland
Netherlands|holland,dutch|Belgium and Germany
Belgium|belgian|France, Luxembourg, Germany and the Netherlands
Switzerland|swiss|Germany, Austria, Liechtenstein, Italy and France
Austria|austrian|Germany, the Czech Republic, Slovakia, Hungary, Slovenia, Italy, Switzerland and Liechtenstein
Poland|polish|Germany, the Czech Republic, Slovakia, Ukraine, Belarus, Lithuania and Russia (its Kaliningrad region)
Ukraine|ukrainian|Russia, Belarus, Poland, Slovakia, Hungary, Romania and Moldova
Russia|russian|14 countries: Norway, Finland, Estonia, Latvia, Lithuania, Poland, Belarus, Ukraine, Georgia, Azerbaijan, Kazakhstan, China, Mongolia and North Korea (tied with China for the most)
China|chinese|14 countries: North Korea, Russia, Mongolia, Kazakhstan, Kyrgyzstan, Tajikistan, Afghanistan, Pakistan, India, Nepal, Bhutan, Myanmar, Laos and Vietnam (tied with Russia for the most)
India|indian|Pakistan, China, Nepal, Bhutan, Bangladesh and Myanmar
Pakistan|pakistani|India, China, Afghanistan and Iran
Afghanistan|afghan|Pakistan, Iran, Turkmenistan, Uzbekistan, Tajikistan and China
Iran|iranian,persia|Iraq, Turkey, Armenia, Azerbaijan, Turkmenistan, Afghanistan and Pakistan
Iraq|iraqi|Turkey, Iran, Kuwait, Saudi Arabia, Jordan and Syria
Saudi Arabia|saudi|Jordan, Iraq, Kuwait, Qatar, the United Arab Emirates, Oman and Yemen
Turkey|turkish,turkiye|Greece, Bulgaria, Georgia, Armenia, Azerbaijan, Iran, Iraq and Syria
Israel|israeli|Lebanon, Syria, Jordan and Egypt, as well as the Palestinian territories of the West Bank and the Gaza Strip
Egypt|egyptian|Libya, Sudan and Israel, and the Gaza Strip
South Africa|south african|Namibia, Botswana, Zimbabwe, Mozambique and Eswatini, and it surrounds Lesotho
Nigeria|nigerian|Benin, Niger, Chad and Cameroon
Kenya|kenyan|Ethiopia, Somalia, South Sudan, Uganda and Tanzania
Ethiopia|ethiopian|Eritrea, Djibouti, Somalia, Kenya, South Sudan and Sudan
Algeria|algerian|Morocco, Western Sahara, Mauritania, Mali, Niger, Libya and Tunisia
United States|us,usa,america,united states of america|Canada and Mexico
Canada|canadian|only the United States (the world's longest border between two countries)
Mexico|mexican|the United States, Guatemala and Belize
Brazil|brazilian|10 countries and territories: every South American country except Chile and Ecuador (Uruguay, Argentina, Paraguay, Bolivia, Peru, Colombia, Venezuela, Guyana, Suriname) plus French Guiana
Argentina|argentine,argentinian|Chile, Bolivia, Paraguay, Brazil and Uruguay
Chile|chilean|Peru, Bolivia and Argentina
Peru|peruvian|Ecuador, Colombia, Brazil, Bolivia and Chile
Colombia|colombian|Panama, Venezuela, Brazil, Peru and Ecuador
Venezuela|venezuelan|Colombia, Brazil and Guyana
Japan|japanese|no countries by land; it's an island nation (its nearest neighbors across the sea are Russia, South Korea, North Korea, China and Taiwan)
Australia|australian|no countries by land; it's an island continent (Papua New Guinea, Indonesia and New Zealand are its nearest neighbors across the sea)
New Zealand|kiwi|no countries by land; it's an island nation (Australia is its nearest big neighbor, about 2,000 km across the Tasman Sea)
South Korea|korea,south korean|only North Korea, across the heavily guarded Demilitarized Zone
North Korea|north korean|China, South Korea and Russia
Vietnam|vietnamese|China, Laos and Cambodia
Thailand|thai|Myanmar, Laos, Cambodia and Malaysia
Greece|greek|Albania, North Macedonia, Bulgaria and Turkey
Sweden|swedish|Norway and Finland
Norway|norwegian|Sweden, Finland and Russia
Finland|finnish|Sweden, Norway and Russia
Denmark|danish|only Germany
Czech Republic|czechia,czech|Germany, Poland, Slovakia and Austria
Hungary|hungarian|Austria, Slovakia, Ukraine, Romania, Serbia, Croatia and Slovenia
Romania|romanian|Ukraine, Moldova, Bulgaria, Serbia and Hungary
Mongolia|mongolian|Russia and China
Kazakhstan|kazakh|Russia, China, Kyrgyzstan, Uzbekistan and Turkmenistan
Indonesia|indonesian|Malaysia (on Borneo), Papua New Guinea (on New Guinea) and Timor-Leste (on Timor)
Philippines|filipino|no countries by land; it's an island nation of more than 7,000 islands
`;

const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));
/** Every way to say a key with its "|" choices ("coffee bad|healthy" → "coffee bad", "coffee healthy"). */
const ways = (k: string) => spelled(k, "x y");

/** Pack lines for rows of keys and an answer (later batches use the same shape). */
export function rowLines(rows: Row[]): string[] {
  return rows.flatMap(([keys, a]) => packLines(keys.flatMap(ways), a));
}
function everydayLines(): string[] {
  return rowLines(EVERYDAY);
}
const fmt = (n: number) => n.toLocaleString("en-US");
function stateLines(): string[] {
  const rows = table(STATES).map(([name, where, area, capital]) => ({ name: name.replace(/ state$/, ""), key: name, where, area: Number(area), capital }));
  const ranked = [...rows].sort((a, b) => b.area - a.area);
  const ord = (n: number) => (n === 1 ? "largest" : `${n}${n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : n % 10 === 1 && n % 100 !== 11 ? "st" : "th"}-largest`);
  return rows.flatMap((s) => {
    const rank = ranked.indexOf(s) + 1;
    const km = Math.round((s.area * 2.58999) / 100) * 100;
    const size = `${s.name} covers about ${fmt(s.area)} square miles (about ${fmt(km)} km²), the ${ord(rank)} US state by area${rank === 50 ? " (the smallest)" : ""}.`;
    const where = `${s.name} is a US state in ${s.where}. Its capital is ${s.capital}.${s.name === "Washington" ? " (Washington, D.C., the nation's capital, is a different place, on the East Coast.)" : ""}`;
    const n = s.key.toLowerCase();
    return [
      ...packLines(["how big|large " + n, "area|size " + n, n + " area|size", "square miles " + n, "big state " + n].flatMap(ways), size),
      ...packLines([`where ${n}`, `${n} located`, `region ${n}`, `what part country ${n}`].flatMap(ways), where),
    ];
  });
}
function borderLines(): string[] {
  return table(BORDERS).flatMap(([name, alts, n]) => {
    const names = [name.toLowerCase(), ...alts.split(",").filter(Boolean)];
    const a = `${THE.has(name) ? "The " : ""}${name} borders ${n}.`;
    return packLines(names.flatMap((x) => [`border|borders|bordering|neighbors|neighbours|neighboring|neighbouring ${x}`, `countries next ${x}`].flatMap(ways)), a);
  });
}
const THE = new Set(["United Kingdom", "Netherlands", "United States", "Czech Republic", "Philippines"]);

/** The Q&A lines for batch 93. */
export function batch93Lines(): string {
  return [...everydayLines(), ...stateLines(), ...borderLines()].join("\n");
}
export const BATCH93 = { EVERYDAY, STATES: table(STATES), BORDERS: table(BORDERS) };
export const batch93Count = () => EVERYDAY.length + BATCH93.STATES.length * 2 + BATCH93.BORDERS.length;
