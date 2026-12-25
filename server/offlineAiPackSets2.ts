// More lists for Arise Offline AI (batch 10, Dec 25, 2026): jokes, riddles, fun facts, trivia, would-you-rathers,
// game words, tips, quotes and compliments, joined to the first lists (offlineAiPackSets.ts) with repeats dropped.
// Formats as there: riddles "question|answer"; trivia "question|answer|wrong|wrong|wrong"; the rest one per line.
// Quotes are short and well known, from people long gone or marked "attributed to" where unsure.
const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const JOKES = lines(`
Why did the coffee file a police report? It got mugged.
What do you call a belt made of watches? A waist of time.
What do you call a can opener that doesn't work? A can't opener.
What do you call a lazy kangaroo? A pouch potato.
Why did the banana go to the doctor? It wasn't peeling well.
What do you call a boomerang that won't come back? A stick.
Why did the picture go to jail? It was framed.
What's orange and sounds like a parrot? A carrot.
What do you call an alligator in a vest? An investigator.
Why are frogs so happy? They eat whatever bugs them.
What do you call a snowman with a six-pack? An abdominal snowman.
How do you make a tissue dance? Put a little boogie in it.
Why did the stadium get hot after the game? All the fans left.
What do you call a dinosaur with a huge vocabulary? A thesaurus.
Why did the music teacher need a ladder? To reach the high notes.
What do you call a cow that plays an instrument? A moo-sician.
What did the zero say to the eight? Nice belt.
Why do bees have sticky hair? Because they use honeycombs.
Why did the chicken join a band? Because it had the drumsticks.
What do you call a pig that does karate? A pork chop.
Why did the student eat his homework? The teacher said it was a piece of cake.
What did the big flower say to the little flower? Hi, bud!
Why don't oysters share their pearls? Because they're shellfish.
What did the hat say to the scarf? You hang around, I'll go on ahead.
Why did the cow cross the road? To get to the udder side.
What do you call a deer with no eyes? No idea.
Why did the orange stop rolling? It ran out of juice.
Why are ghosts such good cheerleaders? They have a lot of spirit.
What do you get when you cross a snowman and a vampire? Frostbite.
Why did the man put his money in the freezer? He wanted cold, hard cash.
How do you catch a squirrel? Climb a tree and act like a nut.
Why did the robot go on vacation? It needed to recharge its batteries.
What do you call a fish that wears a bow tie? Sofishticated.
Why did the teddy bear say no to dessert? It was already stuffed.
What do you call a train carrying bubble gum? A chew-chew train.
Why do cows wear bells? Because their horns don't work.
Why did the gym close down? It just didn't work out.
I told my friend she drew her eyebrows too high. She looked surprised.
I'm reading a book about anti-gravity. It's impossible to put down.
I used to hate facial hair, but then it grew on me.
I only know 25 letters of the alphabet. I don't know y.
I'd tell you a joke about construction, but I'm still working on it.
I'm on a seafood diet. I see food and I eat it.
Did you hear about the claustrophobic astronaut? He just needed a little space.
Did you hear about the restaurant on the Moon? Great food, no atmosphere.
I ordered a chicken and an egg online. I'll let you know which comes first.
Parallel lines have so much in common. It's a shame they'll never meet.
I'm afraid of elevators, so I'm taking steps to avoid them.
The shovel was a ground-breaking invention.
I told a chemistry joke, but there was no reaction.
Time flies like an arrow. Fruit flies like a banana.
I couldn't figure out how my seat belt worked. Then it clicked.
I used to be a banker, but I lost interest.
What do you call a factory that makes okay products? A satisfactory.
What's brown and sticky? A stick.
How do trees get online? They log in.
What do you call a bee that can't make up its mind? A maybe.
What do lawyers wear to court? Lawsuits.
Why are skeletons so calm? Because nothing gets under their skin.
How does the Moon cut its hair? Eclipse it.
What did one plate say to the other? Dinner's on me.
What did the fish say when it swam into a wall? Dam.
Why did the man run around his bed? To catch up on his sleep.
How do you make an octopus laugh? With ten-tickles.
What's a vampire's favorite fruit? A neck-tarine.
What did the duck say when it bought lipstick? Put it on my bill.
What do you call a well-dressed lion? A dandy-lion.
Why did the tree go to the dentist? To get a root canal.
What do you call an elephant that doesn't matter? An irrelephant.
What do you call a pony with a cough? A little hoarse.
Why did the gardener plant a light bulb? She wanted to grow a power plant.
What do you call a sheep with no legs? A cloud.
What do you call a nervous javelin thrower? Shakespeare.
What do you call a bear in the rain? A drizzly bear.
What kind of shoes do ninjas wear? Sneakers.
What's a skeleton's least favorite room? The living room.
Why can't you trust an atom? They make up everything.
Why did the pirate go to school? To improve his arrrticulation.
Why did the soccer player bring string to the game? So he could tie the score.
What's a cat's favorite color? Purr-ple.
Why was the baby strawberry crying? Its parents were in a jam.
What did the tree say to autumn? Leaf me alone.
How do you fix a broken pumpkin? With a pumpkin patch.
What did the pumpkin say to the carver? Cut it out.
Why are pirates called pirates? Because they arrr.
What do you call a snowman in summer? A puddle.
What do elves learn in school? The elf-abet.
What did the stamp say to the envelope? Stick with me and we'll go places.
What do you call cheese that isn't yours? Nacho cheese.
How do you make a lemon drop? Just let it fall.
What do you call a fly without wings? A walk.
Why did the dog sit in the shade? It didn't want to be a hot dog.
What do you call a cold puppy? A chili dog.
Why are fish so smart? They live in schools.
What kind of car does an egg drive? A yolkswagen.
Why did the phone wear glasses? It lost its contacts.
What did the volcano say to its sweetheart? I lava you.
Why did the light bulb fail school? It wasn't very bright.
What do you call a sleeping bull? A bulldozer.
What do you get from a pampered cow? Spoiled milk.
Why don't calendars ever get lonely? They have lots of dates.
How do you talk to a giant? Use big words.
What do you call a guy lying on your doorstep? Matt.
What do you call a man with a rubber toe? Roberto.
Why did the cookie cry? Its mother had been a wafer so long.
What do you call a broke Santa? Saint Nickel-less.
What did one toilet say to the other? You look flushed.
Why did the computer keep sneezing? It had a bad case of the bugs.
What do you call a bagel that can fly? A plain bagel.
What do you call a sad cup of coffee? Depresso.
Why did the frog take the bus to work? His car got toad.
What do you call a dog that can tell time? A watch dog.
Why don't ants ever get sick? They have little anty-bodies.
What sound does a witch's car make? Broom broom.
What did the hamburger name its daughter? Patty.
What do you call a cow in an earthquake? A milkshake.
What do you call a crate of ducks? A box of quackers.
Why did the cat sit on the computer? To keep an eye on the mouse.
Why did the moon skip dinner? It was full.
What do you call it when a cat wins a dog show? A cat-astrophe.
`);

const RIDDLES = lines(`
What can you catch but not throw?|A cold.
What has a head and a tail but no body?|A coin.
What goes up but never comes down?|Your age.
What has many teeth but can't bite?|A comb.
What has hands but can't clap?|A clock.
What runs but never walks, and has a mouth but never talks?|A river.
What can travel around the world while staying in a corner?|A stamp.
What has one eye but can't see?|A needle.
What is full of holes but still holds water?|A sponge.
What belongs to you, but other people use it more than you do?|Your name.
What comes once in a minute, twice in a moment, but never in a thousand years?|The letter M.
What has a neck but no head?|A bottle.
The more you take, the more you leave behind. What are they?|Footsteps.
What can you break even if you never pick it up or touch it?|A promise.
What has legs but doesn't walk?|A table.
What has words but never speaks?|A book.
What kind of band never plays music?|A rubber band.
What building has the most stories?|A library.
What month of the year has 28 days?|All of them.
What can fill a room but takes up no space?|Light.
What has a thumb and four fingers but isn't alive?|A glove.
What is black when you buy it, red when you use it, and gray when you throw it away?|Charcoal.
What has 13 hearts but no other organs?|A deck of cards.
What has cities but no houses, forests but no trees, and water but no fish?|A map.
What invention lets you look right through a wall?|A window.
What goes through cities and fields but never moves?|A road.
Where does today come before yesterday?|In the dictionary.
What word is spelled wrong in every dictionary?|Wrong.
What has a bottom at the top?|Your legs.
What has four wheels and flies?|A garbage truck.
What gets bigger the more you take away from it?|A hole.
What is so fragile that saying its name breaks it?|Silence.
What do you call a bear with no ears?|B.
I have no feet, no hands and no wings, but I climb to the sky. What am I?|Smoke.
What two things can you never eat for breakfast?|Lunch and dinner.
What kind of room has no doors or windows?|A mushroom.
What is easy to get into but hard to get out of?|Trouble.
What has many rings but no fingers?|A tree.
Which travels faster, heat or cold?|Heat, because you can catch a cold.
How many months have 31 days?|Seven.
What has a ring but no finger?|A telephone.
What is always coming but never arrives?|Tomorrow.
What has a spine but no bones?|A book.
What runs around a yard without moving?|A fence.
What goes up when rain comes down?|An umbrella.
What has one head, one foot and four legs?|A bed.
What can be cracked, made, told and played?|A joke.
What do you throw out when you want to use it, and take in when you're done?|An anchor.
`);

const FACTS = lines(`
Sea otters hold hands while they sleep so they don't drift apart.
A bolt of lightning is about five times hotter than the surface of the Sun.
Most of an octopus's neurons are in its arms, not its head.
Saturn's average density is lower than water's.
The Moon is slowly moving away from Earth, about 3.8 cm (1.5 in) a year.
Butterflies taste with their feet.
Koalas have fingerprints so like ours that they're hard to tell apart under a microscope.
Oxford University was teaching students before the Aztecs founded their capital, Tenochtitlan, in 1325.
The word "robot" comes from a Czech word for forced labor and was first used in a 1920 play by Karel Čapek.
The dot over a lowercase i or j is called a tittle.
Every part of the tongue can taste all five basic tastes; the "tongue map" is a myth.
Rats make ultrasonic chirps, like laughter, when they're tickled.
The Pacific Ocean is wider than the Moon.
Australia is wider than the Moon.
Crows can remember human faces for years.
Lake Superior holds enough water to cover North and South America about 30 cm (1 ft) deep.
Alaska has more coastline than all the other US states combined.
Maine is the only US state whose name has one syllable.
Russia spans 11 time zones.
Counting its overseas territories, France has 12 time zones, more than any other country.
Antarctica is the coldest, driest and windiest continent.
The deepest point in the ocean is deeper than Mount Everest is tall.
A day on Mars is about 24 hours and 37 minutes long.
Jupiter's Great Red Spot is a storm wider than Earth that has lasted for centuries.
One year on Neptune lasts about 165 Earth years.
Your body has roughly as many bacteria cells as human cells.
An adult human body holds about 5 liters (1.3 gallons) of blood.
Fingernails grow two to three times faster than toenails.
Babies' kneecaps start out as soft cartilage and harden into bone over the first years of life.
Birds can't sense capsaicin, the heat in chili peppers, so spicy peppers don't bother them.
A strawberry has about 200 seeds on the outside.
The first farmed carrots were purple and yellow; orange ones became popular in the 1600s.
Popcorn pops because water inside each kernel turns to steam and bursts the hull.
Chocolate is poisonous to dogs because of a chemical in it called theobromine.
About 70% of the world's fresh water is frozen in Antarctica's ice.
The Sahara was green, with lakes and grasslands, roughly 6,000 to 10,000 years ago.
The longest recorded flight of a chicken lasted 13 seconds.
An ostrich's eye is bigger than its brain.
A group of owls is called a parliament.
A group of crows is called a murder.
Sea stars have no brain and no blood.
Dogs have up to 300 million scent receptors in their noses; people have about 6 million.
Giraffes have seven neck bones, the same number as people.
A shrimp's heart is in its head.
The Galápagos penguin is the only penguin that lives north of the equator.
No two people have the same fingerprints, not even identical twins.
The Statue of Liberty's copper skin turned green from weathering; it was dedicated in 1886.
The streets on the original Monopoly board come from Atlantic City, New Jersey.
In 1947, engineers found a real moth stuck in a Harvard computer and taped it in their log as the first "bug."
Ray Tomlinson sent the first networked email in 1971 and chose the @ sign for addresses.
The QWERTY keyboard layout was designed for typewriters in the 1870s.
The oldest surviving photograph was taken around 1826 and needed hours of exposure.
In Italian, the @ sign is called "chiocciola," which means snail.
The word "alphabet" comes from alpha and beta, the first two letters of the Greek alphabet.
"Dreamt" is one of very few common English words that end in "mt."
The man who designed the Pringles can asked to have some of his ashes buried in one.
Cats spend about 12 to 16 hours a day asleep.
Humans are the only animals known to blush.
A group of flamingos is called a flamboyance.
The heaviest organ inside the human body is the liver.
A sneeze can spray droplets up to about 8 m (26 ft).
Peanuts aren't nuts; they're legumes, like beans and peas.
There are about 7,000 languages spoken in the world.
The longest word in major English dictionaries is pneumonoultramicroscopicsilicovolcanoconiosis, a lung disease.
`);

const TRIVIA = lines(`
How many legs does a spider have?|8|6|10|12
What is the hardest natural substance?|Diamond|Quartz|Iron|Granite
Which planet is known as the Red Planet?|Mars|Venus|Jupiter|Mercury
What is the largest ocean on Earth?|Pacific|Atlantic|Indian|Arctic
Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Raphael|Vincent van Gogh
What is the chemical symbol for gold?|Au|Ag|Gd|Go
How many continents are there?|7|5|6|8
What is the tallest animal?|Giraffe|Elephant|Ostrich|Moose
What gas do plants take in from the air to make food?|Carbon dioxide|Oxygen|Nitrogen|Helium
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
What is the smallest prime number?|2|1|3|0
How many sides does a hexagon have?|6|5|7|8
Which country gave the Statue of Liberty to the United States?|France|England|Spain|Italy
In what year did the Titanic sink?|1912|1905|1915|1920
What language has the most native speakers?|Mandarin Chinese|English|Spanish|Hindi
How many players does a soccer team have on the field?|11|9|10|12
What is the freezing point of water in Fahrenheit?|32°F|0°F|100°F|212°F
Which instrument has 88 keys?|Piano|Violin|Trumpet|Flute
What do honeybees make?|Honey|Milk|Silk|Maple syrup
Who wrote Romeo and Juliet?|William Shakespeare|Charles Dickens|Jane Austen|Mark Twain
What is the main ingredient in guacamole?|Avocado|Tomato|Lime|Onion
How many minutes are in a day?|1,440|1,000|1,200|1,640
What year did World War II end?|1945|1944|1946|1939
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
What is the fastest land animal?|Cheetah|Lion|Pronghorn|Horse
How many bones does an adult human have?|206|201|212|306
Which bird is a symbol of peace?|Dove|Eagle|Owl|Swan
What is the square root of 144?|12|14|11|13
How many hours are in a week?|168|144|172|160
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
What is the national animal of Scotland?|Unicorn|Lion|Red deer|Golden eagle
What is the largest organ of the human body?|Skin|Liver|Brain|Heart
Which country is shaped like a boot?|Italy|Greece|Spain|Portugal
How many strings does a standard guitar have?|6|4|5|8
At sea level, what is the boiling point of water in Celsius?|100°C|90°C|212°C|50°C
What is a group of lions called?|Pride|Pack|Herd|Flock
How many days are in a leap year?|366|365|364|367
Which metal is liquid at room temperature?|Mercury|Lead|Tin|Aluminum
Who received the first US patent for the telephone in 1876?|Alexander Graham Bell|Thomas Edison|Nikola Tesla|Samuel Morse
What is the largest country by area?|Russia|Canada|China|United States
Which vitamin does your skin make in sunlight?|Vitamin D|Vitamin C|Vitamin A|Vitamin B12
What is a shape with eight sides called?|Octagon|Hexagon|Pentagon|Decagon
Which US state is called the Sunshine State?|Florida|California|Arizona|Hawaii
Who discovered penicillin in 1928?|Alexander Fleming|Louis Pasteur|Marie Curie|Jonas Salk
What do giant pandas mostly eat?|Bamboo|Fish|Fruit|Grass
What is a female deer called?|Doe|Mare|Ewe|Hen
What is the hottest planet in the solar system?|Venus|Mercury|Mars|Jupiter
In which country are the pyramids of Giza?|Egypt|Mexico|Peru|Sudan
What color is a ruby?|Red|Blue|Green|Purple
What is 15% of 200?|30|15|20|25
How many centimeters are in a meter?|100|10|1,000|50
Who wrote Pride and Prejudice?|Jane Austen|Charlotte Brontë|Emily Dickinson|Louisa May Alcott
Which sport uses the words "love," "deuce" and "ace"?|Tennis|Golf|Baseball|Cricket
What is the currency of Japan?|Yen|Won|Yuan|Rupee
What tree do acorns come from?|Oak|Maple|Pine|Elm
Which organ pumps blood around the body?|Heart|Lungs|Liver|Kidneys
What is the tallest mountain above sea level?|Mount Everest|K2|Denali|Kilimanjaro
How many zeros are in one million?|6|5|7|9
What is the capital of Italy?|Rome|Milan|Venice|Florence
Which animal is the largest living lizard?|Komodo dragon|Iguana|Gila monster|Chameleon
What does a thermometer measure?|Temperature|Air pressure|Wind speed|Rainfall
What is the closest star to Earth?|The Sun|Proxima Centauri|Sirius|Polaris
Who was the first President of the United States?|George Washington|John Adams|Thomas Jefferson|Abraham Lincoln
How many sides does a triangle have?|3|4|5|6
What is the largest planet in our solar system?|Jupiter|Saturn|Neptune|Earth
What kind of animal is a Komodo dragon?|Lizard|Snake|Crocodile|Dinosaur
What city is known as the Big Apple?|New York City|Chicago|Los Angeles|Boston
What do caterpillars turn into?|Butterflies or moths|Beetles|Dragonflies|Bees
Which famous scientist developed the theory of relativity?|Albert Einstein|Isaac Newton|Galileo Galilei|Nikola Tesla
How many players are on a basketball team on the court?|5|6|7|4
What is the main gas in Earth's air?|Nitrogen|Oxygen|Carbon dioxide|Argon
What is the longest river in Africa?|Nile|Congo|Niger|Zambezi
What is the capital of Spain?|Madrid|Barcelona|Seville|Lisbon
`);

const WYR = lines(`
Would you rather be able to fly or be invisible?
Would you rather live by the beach or in the mountains?
Would you rather have a pet dragon or a pet unicorn?
Would you rather always be 10 minutes early or 10 minutes late?
Would you rather explore outer space or the deep ocean?
Would you rather read minds or see the future?
Would you rather give up social media or TV for a year?
Would you rather have breakfast for dinner or dinner for breakfast?
Would you rather talk to animals or speak every human language?
Would you rather live without music or without movies?
Would you rather be the funniest person in the room or the smartest?
Would you rather travel back in time or into the future?
Would you rather have summer all year or winter all year?
Would you rather be a famous singer or a famous athlete?
Would you rather give up pizza or ice cream forever?
Would you rather live in a treehouse or on a houseboat?
Would you rather be able to teleport or breathe underwater?
Would you rather have unlimited free travel or unlimited free food?
Would you rather be a kid again for a week or see yourself 10 years from now for a day?
Would you rather play every instrument or every sport?
Would you rather have a personal chef or a personal driver?
Would you rather spend a day at a theme park or at the beach?
Would you rather be able to stop time or replay a day?
Would you rather have a huge garden or a huge library?
Would you rather never sit in traffic again or never catch a cold again?
Would you rather camp in a tent or stay in a fancy hotel?
Would you rather have super strength or super speed?
Would you rather eat only sweet foods or only salty foods?
Would you rather visit every country or every planet?
Would you rather have a perfect memory or be able to forget anything you choose?
Would you rather live in a big city or a small town?
Would you rather have hiccups for a day or sneeze every minute for an hour?
Would you rather write a best-selling book or star in a hit movie?
Would you rather have a robot that cleans or one that cooks?
Would you rather know every language or every fact?
Would you rather have a pool or a hot tub in your backyard?
Would you rather ride a horse or ride a camel across a desert?
Would you rather wake up at sunrise or stay up to watch the stars?
Would you rather only whisper or only shout for a day?
Would you rather have a snowball fight or a water balloon fight?
`);

const WORDS = lines(`
anchor,antler,apron,arcade,armchair,atlas,autumn,bakery,balloon,bandana,barnyard,basket,beehive,bicycle,binder,blanket,blossom,bookcase,boulder,bracelet,brownie,bubblegum,buckle,butterfly,cactus,calendar,candle,canoe,carousel,castle,catapult,cereal,chimney,chipmunk,cinnamon,circus,clover,coconut,compass,cookie,cottage,crayon,cricket,crystal,cupcake,curtain,cushion,daisy,dolphin,doughnut,dragonfly,drummer,eagle,easel,eclipse,eggplant,elbow,emerald,engine,envelope,falcon,feather,ferry,fiddle,firefly,flamingo,flashlight,fountain,fox,galaxy,garage,garlic,geyser,giraffe,glacier,goblet,goggles,gorilla,granola,grapefruit,greenhouse,hammock,harbor,harmonica,hedgehog,helmet,hiccup,honey,horizon,hurricane,iceberg,igloo,island,jacket,jellyfish,jigsaw,journal,juggler,kangaroo,kayak,kettle,keyboard,kitchen,kite,koala,ladybug,lantern,lemonade,library,lighthouse,lizard,lobster,locket,magnet,mailbox,mango,maple,marble,meadow,meteor,mitten,monkey,mosaic,muffin,mushroom,napkin,necklace,noodle,notebook,oatmeal,octopus,orchard,ostrich,otter,paddle,pajamas,pancake,panther,parade,parrot,peacock,pebble,pelican,penguin,pepper,piano,pickle,pillow,pinecone,pirate,planet,pocket,popcorn,pretzel,pumpkin,puppet,puzzle,quilt,rabbit,raccoon,radish,rainbow,raisin,reindeer,ribbon,robot,rocket,saddle,sailboat,sandal,satellite,scarecrow,scooter,seashell,shadow,skateboard,snowflake,sparrow,spider,sponge,squirrel,stadium,starfish,sunflower,sweater,teapot,telescope,thunder,tiger,toaster,tornado,tractor,treasure,trumpet,tulip,turtle,umbrella,unicorn,valley,velvet,violin,volcano,waffle,wagon,walnut,walrus,waterfall,whistle,windmill,wizard,yogurt,zebra,zipper
`).join(",").split(",").map((w) => w.trim()).filter((w) => /^[a-z]{4,12}$/.test(w)); // Game words are 4 to 12 letters.

const ADVICE = lines(`
Drink a glass of water first thing in the morning.
Use the two-minute rule: if a task takes less than two minutes, do it now.
Write down three things you're grateful for before bed.
Break a big project into small steps, and do just the first one today.
Carry a reusable water bottle so you drink more during the day.
Lay out tomorrow's clothes the night before to make mornings easier.
Take a short walk after meals; it helps digestion and energy.
When you feel stressed, try box breathing: in for 4 seconds, hold 4, out 4, hold 4.
Batch your errands into one trip to save time and gas.
Unsubscribe from emails you never read.
Prep a few healthy snacks on the weekend so they're ready during the week.
Pick one main goal for the day before you check your messages.
Clean as you cook, so there's less to do after dinner.
Keep a "done" list next to your to-do list to see your progress.
If you sit at a desk, stand up and stretch every hour.
Keep a bowl by the door for keys, wallet and sunglasses.
Before buying something you don't need, wait 24 hours.
Save a little from every paycheck automatically, even if it's small.
For screens, try the 20-20-20 rule: every 20 minutes, look 20 feet away for 20 seconds.
Work in focused 25-minute blocks with 5-minute breaks.
Text one friend you haven't talked to in a while.
Go to bed and wake up at about the same time every day, weekends too.
Leave a little earlier than you think you need to.
Keep a notepad by your bed for thoughts that keep you awake.
Turn off notifications for apps that don't need your attention.
Do your hardest task first, while your energy is high.
Get some daylight outside in the morning to help you sleep better at night.
Plan the week's meals before you shop to save money and time.
Learn one new word, fact or skill each week.
It's okay to say no to things that don't fit your priorities.
Wash your hands with soap for at least 20 seconds.
Back up your phone photos regularly.
Keep a small first aid kit at home and in the car.
Test your smoke alarms once a month.
Take the stairs when you can for a little extra exercise.
Put one thing away every time you leave a room.
Try a screen-free hour before bed.
Ask for help when you need it; most people are glad to help.
Celebrate small wins along the way.
Refill the gas tank before it drops below a quarter.
Keep a list of birthdays where you'll see it.
Take photos of receipts for big purchases and warranties.
Write your goals down; you're more likely to follow through.
`);

const QUOTES = lines(`
"Know thyself." — inscription at the Temple of Apollo at Delphi
"The unexamined life is not worth living." — Socrates
"I think, therefore I am." — René Descartes
"Well done is better than well said." — Benjamin Franklin
"An investment in knowledge pays the best interest." — attributed to Benjamin Franklin
"Be yourself; everyone else is already taken." — commonly attributed to Oscar Wilde
"It does not matter how slowly you go as long as you do not stop." — attributed to Confucius
"Whatever you are, be a good one." — attributed to Abraham Lincoln
"Simplicity is the ultimate sophistication." — commonly attributed to Leonardo da Vinci
"Fortune favors the bold." — Latin proverb
"Do what you can, with what you have, where you are." — attributed to Theodore Roosevelt
"Believe you can and you're halfway there." — attributed to Theodore Roosevelt
"Knowledge is power." — attributed to Francis Bacon
"Happiness depends upon ourselves." — Aristotle
"Little by little, one travels far." — Spanish proverb
"Act as if what you do makes a difference. It does." — William James
"The secret of getting ahead is getting started." — commonly attributed to Mark Twain
"To be prepared is half the victory." — Miguel de Cervantes
"No act of kindness, no matter how small, is ever wasted." — Aesop
"Energy and persistence conquer all things." — Benjamin Franklin
"He who has a why to live can bear almost any how." — Friedrich Nietzsche
"Where there is love there is life." — attributed to Mahatma Gandhi
"In the middle of difficulty lies opportunity." — attributed to Albert Einstein
"The best way out is always through." — Robert Frost
"A journey is best measured in friends rather than miles." — attributed to Tim Cahill
"What we think, we become." — attributed to the Buddha
"Slow and steady wins the race." — Aesop
"Necessity is the mother of invention." — English proverb
"Where there's a will, there's a way." — English proverb
"Tell me and I forget, teach me and I may remember, involve me and I learn." — commonly attributed to Benjamin Franklin
"You miss 100% of the shots you don't take." — Wayne Gretzky
"Change your thoughts and you change your world." — attributed to Norman Vincent Peale
`);

const COMPLIMENTS = lines(`
You make hard things look easy.
Your kindness makes a real difference.
You have a great sense of humor.
You're a wonderful listener.
Your energy brightens the room.
You're stronger than you think.
You bring out the best in the people around you.
You're doing better than you give yourself credit for.
You have great ideas.
You handle challenges with grace.
You're a great friend.
Your hard work shows.
You're more creative than you realize.
The world is better with you in it.
You make people feel heard.
You've got great taste.
Your laugh is contagious.
You're thoughtful in ways people notice.
You keep going, and that's impressive.
You make ordinary days more fun.
You've got a good heart.
You're someone people can count on.
`);

export const MORE_SETS: Record<string, string[]> = {
  jokes: JOKES, riddles: RIDDLES, facts: FACTS, trivia: TRIVIA, wyr: WYR, words: WORDS, advice: ADVICE, quotes: QUOTES, compliments: COMPLIMENTS,
};
