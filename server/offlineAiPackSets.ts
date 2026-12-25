// Lists Arise Offline AI picks from at random, sent from the server (shared/offlineAi/pack.ts PACK_SET_NAMES), so
// jokes, riddles, trivia and more grow with no app update. Builds from Dec 24, 2026 read them.
// Formats: riddles "question|answer"; trivia "question|answer|wrong|wrong|wrong"; the rest one item per line.
import { MORE_SETS } from "./offlineAiPackSets2";

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const JOKES = lines(`
Why did the scarecrow win an award? Because he was outstanding in his field.
Why don't skeletons fight each other? They don't have the guts.
What do you call fake spaghetti? An impasta.
Why did the bicycle fall over? It was two tired.
What do you call a bear with no teeth? A gummy bear.
Why can't you give Elsa a balloon? Because she'll let it go.
What do you call a fish with no eyes? A fsh.
Why did the math book look sad? It had too many problems.
What did one wall say to the other? I'll meet you at the corner.
Why did the cookie go to the doctor? It felt crummy.
What do you call a sleeping dinosaur? A dino-snore.
Why are elevator jokes so good? They work on many levels.
What did the grape do when it got stepped on? It let out a little wine.
How does a penguin build its house? Igloos it together.
Why don't scientists trust stairs? They're always up to something.
What do you call a pile of cats? A meowtain.
Why did the tomato blush? It saw the salad dressing.
What did the left eye say to the right eye? Between you and me, something smells.
What kind of tree fits in your hand? A palm tree.
Why was the broom late? It overswept.
What do you call a cow with no legs? Ground beef.
What do you call a dog magician? A labracadabrador.
Why did the golfer wear two pairs of pants? In case he got a hole in one.
How do you organize a space party? You planet.
Why did the coffee file a police report? It got mugged.
What did the janitor say when he jumped out of the closet? Supplies!
Why can't a nose be 12 inches long? Then it would be a foot.
What do you call a belt made of watches? A waist of time.
Why do cows wear bells? Because their horns don't work.
What do you call an alligator in a vest? An investigator.
Why did the picture go to jail? It was framed.
What's brown and sticky? A stick.
Why did the computer go to the doctor? It had a virus.
What do lawyers wear to court? Lawsuits.
Why did the stadium get hot after the game? All the fans left.
What do you call a can opener that doesn't work? A can't opener.
Why did the banana go to the doctor? It wasn't peeling well.
What has four wheels and flies? A garbage truck.
Why don't oysters share their pearls? Because they're shellfish.
What do you get when you cross a snowman and a vampire? Frostbite.
Why was the math teacher late? She took the rhombus.
What did the ocean say to the shore? Nothing, it just waved.
Why do bees have sticky hair? Because they use honeycombs.
What do you call a dinosaur that crashes his car? Tyrannosaurus wrecks.
Why did the student eat his homework? The teacher said it was a piece of cake.
What's a skeleton's least favorite room? The living room.
Why did the chicken join a band? Because it had the drumsticks.
What do you call a boomerang that won't come back? A stick.
How do you make a tissue dance? Put a little boogie in it.
Why did the orange stop rolling? It ran out of juice.
What did the zero say to the eight? Nice belt.
Why do ducks have feathers? To cover their butt quacks.
What's the best time to go to the dentist? Tooth-hurty.
Why did the man put his money in the freezer? He wanted cold, hard cash.
What do you call a snowman with a six-pack? An abdominal snowman.
Why can't Monday lift Saturday? It's a weak day.
What did the buffalo say when his son left? Bison.
Why did the gym close down? It just didn't work out.
What do you call a lazy kangaroo? A pouch potato.
Why did the barber win the race? He took a shortcut.
What do you call a pig that does karate? A pork chop.
Why do seagulls fly over the ocean? Because if they flew over the bay, they'd be bagels.
What did the policeman say to his belly button? You're under a vest.
Why did the music teacher need a ladder? To reach the high notes.
What do you call a factory that makes okay products? A satisfactory.
Why did the robber take a bath? He wanted a clean getaway.
What kind of music do mummies like? Wrap music.
Why are ghosts bad liars? You can see right through them.
What do you call a sad cup of coffee? Depresso.
How do trees get online? They log in.
What did the baby corn say to the mama corn? Where's popcorn?
Why did the frog take the bus to work? His car got toad.
What do you call a man with a rubber toe? Roberto.
Why did the cow go to outer space? To see the moooon.
What did one hat say to the other? You stay here, I'll go on ahead.
Why are fish so smart? They live in schools.
What do you call a deer with no eyes? No idea.
Why did the pencil get a promotion? It was sharp.
What do you call a train carrying bubblegum? A chew-chew train.
Why don't eggs go to parties? They might crack up.
What's a vampire's favorite fruit? A neck-tarine.
Why did the moon skip dinner? It was full.
What do you get from a pampered cow? Spoiled milk.
Why did the teddy bear say no to dessert? It was already stuffed.
What do you call a fly without wings? A walk.
Why did the duck get a ticket? It was caught quacking the speed limit.
What do you call cheese that isn't yours? Nacho cheese.
Why did the cat sit on the computer? To keep an eye on the mouse.
What do you call a parade of rabbits hopping backwards? A receding hare-line.
Why was the calendar so popular? It had a lot of dates.
What do you call an owl that does magic? Hoo-dini.
Why did the soccer ball quit the team? It was tired of being kicked around.
What do clouds wear under their raincoats? Thunderwear.
Why did the egg hide? It was a little chicken.
What kind of shoes do ninjas wear? Sneakers.
Why couldn't the leopard play hide and seek? It was always spotted.
What did the paper say to the pencil? Write on.
Why did the lettuce win the race? It was a head.
`);

const RIDDLES = lines(`
What has to be broken before you can use it?|An egg.
I'm tall when I'm young and short when I'm old. What am I?|A candle.
What month of the year has 28 days?|All of them.
What is full of holes but still holds water?|A sponge.
What question can you never answer yes to?|Are you asleep yet?
What is always in front of you but can't be seen?|The future.
What can you break, even if you never pick it up or touch it?|A promise.
What goes up but never comes down?|Your age.
What gets wet while drying?|A towel.
What can you keep after giving to someone?|Your word.
I have branches, but no fruit, trunk or leaves. What am I?|A bank.
What can't talk but will reply when spoken to?|An echo.
The more of this there is, the less you see. What is it?|Darkness.
What has many keys but can't open a single lock?|A piano.
What can you catch but not throw?|A cold.
What has one eye but can't see?|A needle.
What has many teeth but can't bite?|A comb.
What has a head and a tail but no body?|A coin.
What building has the most stories?|A library.
What tastes better than it smells?|Your tongue.
What has words but never speaks?|A book.
What runs all around a backyard yet never moves?|A fence.
What can fill a room but takes up no space?|Light.
If you drop me I'm sure to crack, but give me a smile and I'll always smile back. What am I?|A mirror.
The more you take, the more you leave behind. What are they?|Footsteps.
What has legs but doesn't walk?|A table.
What has a thumb and four fingers but isn't alive?|A glove.
What is black when it's clean and white when it's dirty?|A chalkboard.
What kind of band never plays music?|A rubber band.
What has a bottom at the top?|Your legs.
What goes through cities and fields but never moves?|A road.
I shave every day, but my beard stays the same. What am I?|A barber.
You walk into a room with a match, a candle and a lamp. What do you light first?|The match.
What two things can you never eat for breakfast?|Lunch and dinner.
What word is spelled wrong in every dictionary?|Wrong.
Where does today come before yesterday?|In the dictionary.
What invention lets you look right through a wall?|A window.
If you have me, you want to share me. If you share me, you haven't got me. What am I?|A secret.
What can you hold in your right hand but never in your left hand?|Your left elbow.
What is so fragile that saying its name breaks it?|Silence.
What has cities but no houses, forests but no trees, and water but no fish?|A map.
What comes once in a minute, twice in a moment, but never in a thousand years?|The letter M.
What has 13 hearts but no other organs?|A deck of cards.
What gets bigger the more you take away from it?|A hole.
What begins with T, ends with T, and has T in it?|A teapot.
What has an eye but can't see, and is the calmest part of a storm?|A hurricane.
What can go up a chimney down, but can't go down a chimney up?|An umbrella.
Forward I'm heavy, but backward I'm not. What am I?|A ton.
What five-letter word becomes shorter when you add two letters to it?|Short.
What has four legs in the morning, two at noon and three in the evening?|A person (crawling as a baby, walking, then with a cane), the riddle of the Sphinx.
`);

const FACTS = lines(`
Honey never spoils: archaeologists have found honey thousands of years old in Egyptian tombs that was still edible.
Octopuses have three hearts and blue blood.
A day on Venus is longer than its year: it takes about 243 Earth days to spin once and about 225 to orbit the Sun.
Bananas are berries, but strawberries aren't, by the botanical definition.
The Eiffel Tower can grow about 15 cm (6 inches) taller in summer, because the iron expands in the heat.
Sharks existed before trees: sharks appeared over 400 million years ago, trees about 385 million years ago.
A group of flamingos is called a flamboyance.
Wombat poop is cube-shaped.
There are more possible chess games than atoms in the observable universe.
Sea otters hold hands while they sleep so they don't drift apart.
The shortest war in history, between Britain and Zanzibar in 1896, lasted about 38 to 45 minutes.
Your stomach gets a new lining every few days so it doesn't digest itself.
Lightning strikes somewhere on Earth about 40 to 100 times every second.
A bolt of lightning is about five times hotter than the surface of the Sun.
Cows have best friends and get stressed when they're separated.
The Great Wall of China is not visible to the naked eye from space, despite the popular myth.
Butterflies taste with their feet.
A single cloud can weigh more than a million pounds.
Hot water can sometimes freeze faster than cold water; it's called the Mpemba effect.
Koalas sleep up to 20 hours a day.
The heart of a blue whale is about the size of a small car.
Antarctica is the largest desert in the world, because it gets so little precipitation.
Snails can sleep for up to three years.
The unicorn is the national animal of Scotland.
Pineapples take about two years to grow.
There's a basketball court on the top floor of the U.S. Supreme Court building, nicknamed "the highest court in the land."
A jiffy is a real unit of time in physics and computing; in one use it's 1/100 of a second.
Peanuts aren't nuts; they're legumes, like beans and peas.
Venus is the hottest planet in our solar system, even though Mercury is closer to the Sun.
An ostrich's eye is bigger than its brain.
The dot over a lowercase i or j is called a tittle.
Some turtles can breathe through their rear ends, a process called cloacal respiration.
The inventor of the Pringles can, Fredric Baur, had some of his ashes buried in one.
Dolphins sleep with one eye open, resting half of their brain at a time.
It rains diamonds on Neptune and Uranus, according to many scientists' models.
The world's oldest known living tree, a Great Basin bristlecone pine, is over 4,800 years old.
A teaspoon of a neutron star would weigh about a billion tons on Earth.
Hummingbirds are the only birds that can fly backward.
Rats laugh when they're tickled, at a pitch too high for us to hear.
The longest hiccuping spree on record lasted 68 years.
Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid of Giza.
Oxford University is older than the Aztec Empire: teaching there began by 1096, and Tenochtitlan was founded in 1325.
There are more trees on Earth than stars in the Milky Way: roughly 3 trillion trees versus 100 to 400 billion stars.
A crocodile can't stick its tongue out.
The average person walks the equivalent of about five times around the Earth in a lifetime.
Your nose can remember around 50,000 different scents.
The tongue print is unique to each person, like a fingerprint.
Apples float in water because they're about 25% air.
Sloths can hold their breath longer than dolphins, up to about 40 minutes.
A newborn kangaroo is about the size of a lima bean.
The moon has moonquakes.
Polar bears have black skin under their white-looking fur, and the fur itself is see-through.
Water can boil and freeze at the same time at its "triple point."
Some cats are allergic to people.
The first oranges weren't orange; many were green.
The human body has about 37 trillion cells.
Starfish don't have brains.
The shortest complete sentence in English is "I am." (or simply "Go.")
An adult human has 206 bones, but babies are born with around 270 that fuse over time.
The Statue of Liberty was originally a dull copper color; it turned green as the copper oxidized.
A group of crows is called a murder.
The longest English word without a true vowel is "rhythms."
Earth's rotation is slowly getting slower; days were about 22 hours long around 600 million years ago.
Mount Everest grows about 4 millimeters a year as the plates beneath it push together.
There's enough DNA in your body to stretch from the Sun to Pluto and back many times.
Tomatoes were once thought to be poisonous in Europe.
Bees can recognize human faces.
The fingerprints of koalas are so similar to humans' that they could confuse a crime scene.
Blood makes up about 7% of your body weight.
Saturn would float in a bathtub big enough, because it's less dense than water.
A cockroach can live for about a week without its head.
The world's quietest room, at Microsoft, is so quiet you can hear your own heartbeat.
Ketchup was sold as medicine in the 1830s.
Penguins propose to their mates with a pebble.
The longest place name in the world, a hill in New Zealand, has 85 letters.
Owls can't move their eyes, so they turn their heads up to 270 degrees.
`);

const TRIVIA = lines(`
What is the largest bone in the human body?|Femur|Tibia|Humerus|Spine
Which planet is closest to the Sun?|Mercury|Venus|Mars|Earth
How many teeth does an adult human usually have?|32|28|30|36
What is the capital of France?|Paris|Lyon|Marseille|Nice
Which animal is known as the King of the Jungle?|Lion|Tiger|Elephant|Gorilla
What is the largest continent?|Asia|Africa|North America|Europe
What color do you get when you mix blue and yellow?|Green|Purple|Orange|Brown
How many hours are in a day?|24|12|20|36
What is the capital of the United Kingdom?|London|Manchester|Edinburgh|Liverpool
Which gas do humans need to breathe to live?|Oxygen|Carbon dioxide|Nitrogen|Hydrogen
What do you call a baby kangaroo?|Joey|Cub|Kit|Calf
Which country is home to the kangaroo?|Australia|New Zealand|South Africa|Brazil
How many sides does a triangle have?|3|4|5|6
Which planet is famous for its rings?|Saturn|Mars|Venus|Mercury
What is the capital of Mexico?|Mexico City|Cancún|Guadalajara|Monterrey
What is the largest ocean animal by weight?|Blue whale|Whale shark|Giant squid|Orca
Which is the longest river in the world (by most measurements)?|Nile|Amazon|Yangtze|Mississippi
What is the main language spoken in Brazil?|Portuguese|Spanish|French|English
Which country invented pizza as we know it?|Italy|Greece|United States|France
How many states are in the United States?|50|48|52|51
What is the capital of China?|Beijing|Shanghai|Hong Kong|Guangzhou
Who wrote "Harry Potter"?|J.K. Rowling|Roald Dahl|C.S. Lewis|Rick Riordan
What is the biggest planet in the solar system?|Jupiter|Saturn|Uranus|Neptune
Which organ pumps blood around the body?|Heart|Lungs|Liver|Kidneys
What is frozen water called?|Ice|Steam|Dew|Fog
Which is the coldest continent?|Antarctica|Asia|Europe|North America
What is the capital of Egypt?|Cairo|Alexandria|Giza|Luxor
How many years are in a century?|100|10|50|1,000
Which planet do we live on?|Earth|Mars|Venus|Jupiter
What is the national sport of Japan?|Sumo wrestling|Baseball|Karate|Judo
Which country has the largest population as of 2025?|India|China|United States|Indonesia
What is the capital of Russia?|Moscow|Saint Petersburg|Kazan|Sochi
What is the chemical symbol for water?|H2O|CO2|O2|HO
Which animal is the largest land animal?|African elephant|Rhinoceros|Hippopotamus|Giraffe
What is the currency of the United Kingdom?|Pound sterling|Euro|Dollar|Franc
Which famous scientist developed the theory of relativity?|Albert Einstein|Isaac Newton|Galileo Galilei|Nikola Tesla
What is the tallest building in the world as of 2025?|Burj Khalifa|Shanghai Tower|Empire State Building|Taipei 101
Which instrument has black and white keys?|Piano|Guitar|Violin|Drum
How many players are on a basketball team on the court?|5|6|7|11
Which country is shaped like a boot?|Italy|Spain|Greece|Portugal
What is the capital of India?|New Delhi|Mumbai|Bangalore|Kolkata
How many bones are in the human hand?|27|19|32|15
Who was the 16th president of the United States?|Abraham Lincoln|George Washington|Thomas Jefferson|Ulysses S. Grant
What is the hottest planet in our solar system?|Venus|Mercury|Mars|Jupiter
What year did World War II end?|1945|1939|1944|1950
What is the capital of Brazil?|Brasília|Rio de Janeiro|São Paulo|Salvador
Which blood type is known as the universal donor for red blood cells?|O negative|AB positive|A positive|B negative
How many chambers does the human heart have?|4|2|3|5
Which element has the chemical symbol Fe?|Iron|Fluorine|Lead|Francium
What is the largest island in the world?|Greenland|Australia|Borneo|Madagascar
Which country hosted the 2016 Summer Olympics?|Brazil|China|United Kingdom|Japan
What is the capital of South Korea?|Seoul|Busan|Incheon|Daegu
Which ocean lies between Africa and Australia?|Indian|Atlantic|Pacific|Arctic
How many zeros are in one million?|6|5|7|9
What does a thermometer measure?|Temperature|Pressure|Weight|Speed
Which bird is a symbol of peace?|Dove|Eagle|Owl|Swan
What is the capital of Argentina?|Buenos Aires|Córdoba|Rosario|Mendoza
Which country is famous for tulips and windmills?|Netherlands|Denmark|Belgium|Sweden
What is the largest planet's Great Red Spot?|A giant storm|A volcano|A crater|An ocean
Who painted "The Starry Night"?|Vincent van Gogh|Claude Monet|Pablo Picasso|Salvador Dalí
What is the capital of Kenya?|Nairobi|Mombasa|Kisumu|Nakuru
How many cards are in a standard deck (without jokers)?|52|48|54|50
Which is the only mammal that can truly fly?|Bat|Flying squirrel|Sugar glider|Colugo
What is the largest internal organ in the human body?|Liver|Brain|Lungs|Stomach
What is the capital of Turkey?|Ankara|Istanbul|Izmir|Antalya
In what year did the Titanic sink?|1912|1905|1920|1898
What is the smallest planet in our solar system?|Mercury|Mars|Venus|Pluto
Which country gifted the city of London's Trafalgar Square Christmas tree each year?|Norway|Sweden|Finland|Denmark
What is the main ingredient in hummus?|Chickpeas|Lentils|Black beans|Peas
Which sea creature has eight arms?|Octopus|Squid|Starfish|Jellyfish
What is the capital of Thailand?|Bangkok|Chiang Mai|Phuket|Pattaya
How many degrees are in a right angle?|90|45|180|60
What is the speed of light, roughly?|300,000 km per second|30,000 km per second|3,000 km per second|3 million km per second
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
What is the capital of Greece?|Athens|Thessaloniki|Sparta|Patras
What is the largest species of shark?|Whale shark|Great white|Hammerhead|Tiger shark
What metal is the best conductor of electricity?|Silver|Copper|Gold|Aluminum
Which country is the Taj Mahal in?|India|Pakistan|Bangladesh|Nepal
How many minutes are in an hour?|60|100|30|90
What is the capital of Peru?|Lima|Cusco|Arequipa|Quito
Which fruit has its seeds on the outside?|Strawberry|Raspberry|Kiwi|Blueberry
What is a baby cat called?|Kitten|Cub|Pup|Kid
Which famous ship's captain was Edward Smith?|Titanic|Lusitania|Mayflower|Santa María
What is the capital of Norway?|Oslo|Bergen|Stockholm|Copenhagen
Which planet has a day longer than its year?|Venus|Mercury|Mars|Neptune
How many sides does an octagon have?|8|6|10|12
What is the largest rainforest in the world?|Amazon|Congo|Daintree|Borneo
Which vitamin is mostly found in citrus fruits?|Vitamin C|Vitamin D|Vitamin K|Vitamin B12
What is the capital of Portugal?|Lisbon|Porto|Madrid|Faro
Who is known as the father of computers?|Charles Babbage|Alan Turing|Bill Gates|Steve Jobs
What is the hardest working muscle in the body?|Heart|Biceps|Tongue|Glutes
Which continent is Egypt in?|Africa|Asia|Europe|Middle East
What do pandas mostly eat?|Bamboo|Fish|Berries|Grass
What is the capital of Ireland?|Dublin|Cork|Belfast|Galway
`);

const WYR = lines(`
Would you rather have a rewind button or a fast-forward button for your life?
Would you rather always have to sing instead of speak or dance everywhere you walk?
Would you rather live in a world without cheese or without chocolate?
Would you rather be able to breathe underwater or survive in space without a suit?
Would you rather never be cold again or never be hot again?
Would you rather have a photographic memory or be able to forget anything you want?
Would you rather spend a day as a cat or as a dog?
Would you rather have free plane tickets for life or free food for life?
Would you rather know how you'll die or when you'll die?
Would you rather have a third arm or a third eye?
Would you rather be a world-class athlete or a world-class musician?
Would you rather have your dream job or your dream house?
Would you rather go to the past and meet your ancestors or go to the future and meet your descendants?
Would you rather be stuck on an island alone or with someone who talks nonstop?
Would you rather eat only sweet foods or only salty foods forever?
Would you rather live without the internet or without air conditioning and heating?
Would you rather have a dragon or be a dragon?
Would you rather run at 100 miles per hour or fly at 10 miles per hour?
Would you rather have a giant library or a giant pool at home?
Would you rather never have to sleep or never have to eat?
Would you rather speak to animals or understand every language?
Would you rather live in a big city or a tiny town?
Would you rather have a robot that cleans or a robot that cooks?
Would you rather be the best player on a losing team or the worst player on a winning team?
Would you rather get one free coffee a day or one free book a month?
Would you rather have a pause button for the world or a mute button for people?
Would you rather visit the pyramids of Egypt or the Great Wall of China?
Would you rather have perfect pitch or perfect aim?
Would you rather always win at board games or always win at video games?
Would you rather be able to shrink to the size of an ant or grow to the size of a building?
`);

const WORDS = lines(`
acorn,alpaca,anthem,apricot,archer,arrow,artist,attic,avocado,badger,bagel,balcony,bamboo,bandit,banjo,barrel,beacon,beetle,biscuit,blizzard,bonfire,bouquet,bracelet,breakfast,bridge,broccoli,bubble,bucket,buffalo,bulldozer,cabin,camera,campfire,canyon,captain,caramel,carnival,carrot,cartoon,cashew,cathedral,celery,cheetah,cherry,chess,chipmunk,cinnamon,circus,clover,coconut,comet,compass,cookie,coral,cottage,cowboy,crayon,cricket,crystal,cupcake,curtain,daisy,dentist,desert,dolphin,doughnut,dragonfly,drummer,eagle,eclipse,emerald,envelope,escalator,falafel,fountain,fossil,galaxy,garlic,gazebo,geyser,goblin,gondola,gorilla,granola,grapefruit,hamster,harvest,hedgehog,helmet,hiccup,hockey,honey,hotdog,iceberg,iguana,jasmine,jigsaw,juggler,kayak,kiwi,koala,lasagna,lemonade,leopard,lettuce,lizard,lobster,macaroni,mailbox,mango,marble,marshmallow,meteor,mitten,monkey,moose,muffin,mushroom,nectar,nugget,oatmeal,orbit,ostrich,pajamas,pancake,panda,parachute,peacock,peanut,pebble,pelican,pickle,picnic,pillow,pizza,plumber,pretzel,pumpkin,quilt,raccoon,radish,raisin,raspberry,reindeer,ribbon,robot,rooster,sailboat,salmon,sapphire,scarecrow,seahorse,shadow,shamrock,skateboard,skeleton,sneaker,snowman,spaghetti,spider,sponge,stadium,starfish,sunflower,surfboard,swamp,sweater,taco,tadpole,tangerine,teapot,thimble,tiger,toaster,toucan,tractor,trumpet,tulip,turnip,typewriter,vanilla,velvet,waffle,walnut,watermelon,whale,wizard,yogurt,zebra
`).join(",").split(",").map((w) => w.trim()).filter(Boolean);

const ADVICE = lines(`
Put your phone in another room for the first hour of your morning.
Make your bed as soon as you get up: it's a small win to start the day.
Keep a running grocery list so you never have to remember everything at the store.
Set out tomorrow's clothes tonight to make mornings easier.
When a task feels huge, write down just the very next step.
Use the 5-minute rule: start something for five minutes, and you'll often keep going.
Batch similar tasks, like errands or emails, to save time and focus.
Before buying something you don't need, wait 48 hours.
Pay yourself first: move savings out of your paycheck before you spend.
Try to keep an emergency fund for unexpected costs, even if you start with a small amount.
Automate your bills so you never pay a late fee.
Check your subscriptions every few months and cancel the ones you don't use.
Cook a double batch and freeze half for a busy night.
Drink a glass of water when you feel hungry between meals; sometimes it's thirst.
Take a short walk after meals; it helps you feel better and more awake.
Stretch for a few minutes when you wake up.
Get outside in daylight early in the day; it helps your sleep at night.
Keep a regular bedtime, even on weekends.
Write down three things you're grateful for each night.
Say no to things that don't fit your priorities, kindly and clearly.
Reply to messages that take less than two minutes right away.
Clean as you cook so the kitchen isn't a mountain later.
Put things back where they belong right after you use them.
Keep a donation bag in your closet and fill it as you go.
Do a 10-minute tidy before bed so you wake up to a calmer home.
Call someone you love just to say hi.
Listen to understand, not just to reply.
Ask people about themselves; most love to share.
Apologize quickly and sincerely when you're wrong.
Celebrate small wins, not just big ones.
Learn one new thing each week, even something small.
Read a few pages of a book instead of scrolling before bed.
Keep a notebook or note for ideas so they don't slip away.
Plan your week on Sunday: look at what's coming and pick your priorities.
Break your day into focused blocks with short breaks in between.
Turn off notifications you don't need.
Unsubscribe from emails you never read.
Back up your photos and important files regularly.
Use a password manager and different passwords for every account.
Turn on two-step verification for your email and bank.
Never share a one-time code with anyone who calls or texts you.
If a deal seems too good to be true, it usually is.
Keep receipts for big purchases until the return window or warranty ends.
Check your car's tire pressure once a month.
Keep a small first aid kit at home and in your car.
Test your smoke detectors twice a year.
Know where your home's water shut-off valve is.
Take photos of your belongings for insurance records.
Leave 10 minutes earlier than you think you need to.
Write your goals down; you're more likely to follow through.
Compare yourself to who you were yesterday, not to other people.
It's okay to rest; rest is part of getting things done.
When you're overwhelmed, pick one thing and finish it.
Spend money on experiences you'll remember.
Keep a "done" list to see how much you actually get done.
Prepare for meetings by writing down the one thing you want to leave with.
Give compliments when you mean them.
Send thank-you notes; people remember them.
Make time for hobbies that have nothing to do with work.
Drink water before coffee in the morning.
Keep healthy snacks where you'll see them first.
Fill half your plate with vegetables when you can.
Walk or move a little every hour if you sit a lot.
Protect your hearing: keep headphones at a moderate volume.
Wear sunscreen, even on cloudy days.
See a doctor or dentist for checkups even when you feel fine.
Learn to cook five simple meals you love.
Keep a spare phone charger in your bag or car.
Keep important documents in one safe place.
Before a big decision, sleep on it.
Write a quick plan before starting a big project.
Ask for help sooner rather than later.
Forgive yourself for mistakes and learn from them.
Laugh often; it's good for you.
`);

const QUOTES = lines(`
"The journey of a thousand miles begins with one step." — Lao Tzu
"Knowing yourself is the beginning of all wisdom." — Aristotle
"The only true wisdom is in knowing you know nothing." — attributed to Socrates
"In the middle of difficulty lies opportunity." — attributed to Albert Einstein
"Life is really simple, but we insist on making it complicated." — attributed to Confucius
"It does not matter how slowly you go as long as you do not stop." — attributed to Confucius
"Be the change that you wish to see in the world." — commonly attributed to Mahatma Gandhi
"The best way to predict the future is to create it." — commonly attributed to Peter Drucker
"Imagination is more important than knowledge." — Albert Einstein
"Do what you can, with what you have, where you are." — quoted by Theodore Roosevelt
"Believe you can and you're halfway there." — attributed to Theodore Roosevelt
"I have not failed. I've just found 10,000 ways that won't work." — attributed to Thomas Edison
"An investment in knowledge pays the best interest." — attributed to Benjamin Franklin
"Tell me and I forget, teach me and I may remember, involve me and I learn." — commonly attributed to Benjamin Franklin
"The only thing we have to fear is fear itself." — Franklin D. Roosevelt
"Ask not what your country can do for you; ask what you can do for your country." — John F. Kennedy
"Injustice anywhere is a threat to justice everywhere." — Martin Luther King Jr.
"Darkness cannot drive out darkness; only light can do that." — Martin Luther King Jr.
"Education is the most powerful weapon which you can use to change the world." — Nelson Mandela
"Not everything that is faced can be changed, but nothing can be changed until it is faced." — James Baldwin
"Happiness depends upon ourselves." — Aristotle
"We are what we repeatedly do." — Will Durant, summing up Aristotle
"Nothing in life is to be feared, it is only to be understood." — Marie Curie
"Be yourself; everyone else is already taken." — commonly attributed to Oscar Wilde
"To live is the rarest thing in the world. Most people exist, that is all." — Oscar Wilde
"Whatever you are, be a good one." — attributed to Abraham Lincoln
"The best time to plant a tree was 20 years ago. The second best time is now." — proverb
"Fall seven times, stand up eight." — Japanese proverb
"A smooth sea never made a skilled sailor." — proverb
"Where there is love there is life." — attributed to Mahatma Gandhi
"Simplicity is the ultimate sophistication." — commonly attributed to Leonardo da Vinci
"Courage is grace under pressure." — Ernest Hemingway
"Turn your wounds into wisdom." — Oprah Winfrey
"Little by little, one travels far." — proverb
"Not all those who wander are lost." — J.R.R. Tolkien
"It is never too late to be what you might have been." — commonly attributed to George Eliot
"Change your thoughts and you change your world." — Norman Vincent Peale
"What we think, we become." — attributed to the Buddha
`);

const COMPLIMENTS = lines(`
You have a great way of making people feel welcome.
Your curiosity is one of your best qualities.
You handle hard days better than you give yourself credit for.
You're a good listener, and people notice.
Your ideas are worth sharing.
You make the people around you better.
You've grown so much, and it shows.
You bring good energy wherever you go.
Your kindness makes a real difference.
You're stronger than you know.
You have a great sense of humor.
You're really easy to talk to.
You show up, and that matters.
You make ordinary things more fun.
You're doing a great job, even on the days it doesn't feel like it.
`);

// Batch 10 adds more to each list (offlineAiPackSets2.ts). An item already here is left out: for riddles and trivia
// the question decides; for the rest the whole line, ignoring case, spaces and punctuation.
const keyOf = (name: string, x: string) => (name === "riddles" || name === "trivia" ? x.split("|")[0] : x).toLowerCase().replace(/[^a-z0-9]+/g, "");
const join = (name: string, first: string[]) => { const seen = new Set(first.map((x) => keyOf(name, x))); return [...first, ...(MORE_SETS[name] ?? []).filter((x) => { const k = keyOf(name, x); if (seen.has(k)) return false; seen.add(k); return true; })]; };

export const PACK_SETS: Record<string, string[]> = {
  jokes: join("jokes", JOKES),
  riddles: join("riddles", RIDDLES),
  facts: join("facts", FACTS),
  trivia: join("trivia", TRIVIA),
  wyr: join("wyr", WYR),
  words: join("words", WORDS),
  advice: join("advice", ADVICE),
  quotes: join("quotes", QUOTES),
  compliments: join("compliments", COMPLIMENTS),
};
