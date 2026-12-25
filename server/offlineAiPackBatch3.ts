// Knowledge batch 3 for Arise Offline AI (Dec 24, 2026), sent from the server: animals, foods and dishes, jobs, and a
// few science, history and sports questions the app didn't answer. Rows: "name|other names, comma separated|answer".
export const rows = (s: string) => s.trim().split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((r) => r.length === 3 && r[0] && r[2]);

export const ANIMALS = rows(`
axolotl||The axolotl is a salamander from the lakes around Mexico City that keeps its gills and stays aquatic its whole life. It can regrow lost limbs, parts of its heart and even its spinal cord, and is critically endangered in the wild. It eats worms, insects and small fish.
platypus|duck-billed platypus|The platypus is an Australian mammal that lays eggs. It has a duck-like bill it uses to sense prey by electricity, webbed feet and a beaver-like tail, and males have venomous spurs on their hind legs. It eats worms, shrimp and insect larvae from river bottoms.
capybara||The capybara is the world's largest rodent, about 1.2 m (4 ft) long and up to about 65 kg (140 lb). It lives in groups near rivers and wetlands in South America, swims well, and eats grasses and water plants.
narwhal||The narwhal is an Arctic whale whose males (and some females) have a long spiral tusk, actually a tooth, up to about 3 m (10 ft). It lives in the icy waters around Greenland, Canada and Russia and eats fish, squid and shrimp.
okapi||The okapi is a forest animal from the Democratic Republic of the Congo with zebra-like striped legs, but it's actually the giraffe's closest living relative. It uses its long tongue to strip leaves and buds.
pangolin|scaly anteater|The pangolin is a mammal covered in hard keratin scales that rolls into a ball when threatened. Pangolins live in Africa and Asia, eat ants and termites with a very long sticky tongue, and are among the most trafficked mammals in the world.
quokka||The quokka is a small wallaby from Rottnest Island and southwest Western Australia, famous for looking like it's smiling. It's about the size of a cat, is mostly active at night, and eats grasses and leaves.
tardigrade|water bear,water bears|Tardigrades, or water bears, are tiny eight-legged animals usually under 1 mm long. They live almost everywhere, from moss to the deep sea, and can survive drying out, freezing, radiation and even the vacuum of space by going into a dormant state.
manatee|sea cow|Manatees, or sea cows, are large, slow, plant-eating marine mammals that live in warm coastal waters and rivers in Florida, the Caribbean, West Africa and the Amazon. Adults can weigh 400 to 550 kg (900 to 1,200 lb) and eat a large share of their weight in sea grass every day.
meerkat||The meerkat is a small mongoose from southern Africa that lives in groups called mobs. Members take turns standing upright as sentries to watch for predators. Meerkats eat insects, scorpions, lizards and small animals.
lemur||Lemurs are primates found in the wild only on Madagascar. There are about 100 species, from the tiny mouse lemur to the ring-tailed lemur. Most eat fruit, leaves and flowers, and many are endangered.
armadillo||Armadillos are mammals with a shell of bony plates, living in the Americas. Only the three-banded armadillo can roll fully into a ball. The nine-banded armadillo is common in the southern US. They mostly eat insects and grubs.
wolverine||The wolverine is the largest land member of the weasel family, living in cold northern forests and tundra. It's famous for its strength and toughness for its size, and it scavenges and hunts animals as large as caribou.
hyena||Hyenas are carnivores of Africa and parts of Asia. The spotted hyena lives in clans led by females, hunts much of its own food rather than just scavenging, and has one of the strongest bites of any mammal. Its call sounds like laughter.
komodo dragon||The Komodo dragon is the world's largest lizard, up to about 3 m (10 ft) long and 70 kg (150 lb). It lives on a few Indonesian islands, including Komodo, and hunts deer, pigs and buffalo, with a venomous bite.
chameleon||Chameleons are lizards known for changing color, which they do mostly to communicate and control temperature, not just to blend in. Their eyes move independently, and they catch insects with a tongue that can be longer than their body.
salamander||Salamanders are amphibians with long tails and four legs. Many live in damp places and breathe partly through their skin. Some can regrow lost limbs and tails. They eat insects, worms and other small animals.
jellyfish|jelly fish|Jellyfish are soft, free-swimming sea animals with no brain, heart or bones; they're about 95% water. They catch food with stinging tentacles. Some species have existed for over 500 million years, and one, Turritopsis dohrnii, can revert to an earlier life stage.
seahorse|sea horse|Seahorses are small fish that swim upright and grip seaweed with their curly tails. The male carries the eggs in a pouch and gives birth. They eat tiny shrimp and plankton, sucking them in through their snout.
orca|killer whale|The orca, or killer whale, is actually the largest member of the dolphin family. Orcas live in family groups called pods in every ocean, hunt fish, seals and even other whales, and different groups have their own hunting styles and calls.
walrus||The walrus is a large Arctic marine mammal with long tusks, whiskers and thick blubber. Adult males can weigh over 1,500 kg (3,300 lb). Walruses use their tusks to haul out onto ice and feed mostly on clams on the sea floor.
puffin|atlantic puffin|Puffins are seabirds with colorful bills, nicknamed "sea parrots." The Atlantic puffin nests in burrows on cliffs in the North Atlantic, dives to catch small fish, and can carry many fish crosswise in its bill at once.
albatross||Albatrosses are huge seabirds with the longest wingspan of any living bird: the wandering albatross reaches about 3.5 m (11 ft). They glide over the ocean for hours without flapping and can live over 60 years.
flamingo||Flamingos are wading birds known for their pink color, which comes from pigments in the algae and shrimp they eat. They often stand on one leg and feed with their heads upside down, filtering food from the water.
peacock|peafowl,peahen|Peafowl are pheasants native to South Asia (and Africa, for the Congo peafowl). "Peacock" is the male, with a huge colorful tail train he fans out to attract peahens. They eat seeds, insects and small animals.
toucan||Toucans are tropical birds of Central and South America with huge, colorful bills that are light because they're mostly hollow. The bill helps them reach fruit and release body heat. They eat mostly fruit, plus insects and eggs.
sloth||Sloths are slow tree-dwelling mammals from Central and South America. They hang upside down, sleep a lot, come down only about once a week to go to the bathroom, and have algae growing in their fur that helps hide them. They eat leaves.
koala||Koalas are marsupials from eastern Australia that eat almost only eucalyptus leaves. The leaves give little energy, so koalas sleep or rest up to 20 hours a day. Despite the nickname, they aren't bears.
wombat||Wombats are stocky, burrowing marsupials from Australia. They're famous for cube-shaped poop, which they use to mark territory. Their backward-facing pouch keeps dirt out while they dig. They eat grasses and roots.
red panda|lesser panda|The red panda is a small reddish mammal from the forests of the Himalayas and southwest China, about the size of a house cat with a long ringed tail. It mostly eats bamboo and isn't closely related to the giant panda.
snow leopard||The snow leopard is a big cat of the mountains of Central and South Asia. Its thick smoky-gray fur and very long tail help it survive cold, rocky slopes. It hunts wild sheep and goats and can't roar.
bison|american bison,buffalo|The American bison is North America's heaviest land animal; males can weigh about 900 kg (2,000 lb). Tens of millions once roamed the plains before being hunted to near extinction by the late 1800s. They're grazers that eat grasses.
moose||The moose is the largest member of the deer family; males can stand over 2 m (6.5 ft) at the shoulder and grow huge flat antlers. Moose live in northern forests, swim well, and eat leaves, twigs and water plants.
raccoon||Raccoons are clever North American mammals with a black "mask" and ringed tail. Their front paws are very sensitive, and they often dunk food in water. They eat almost anything, from fruit and nuts to insects, eggs and trash.
opossum|possum,virginia opossum|The Virginia opossum is North America's only marsupial. When threatened it may "play dead," going limp and giving off a bad smell. It eats insects, fruit, carrion and lots of ticks.
porcupine||Porcupines are rodents covered in sharp quills, which detach easily but can't be shot. North American porcupines climb trees and eat bark, twigs and leaves; others live in Africa, Asia and South America.
beaver||Beavers are large rodents that build dams and lodges from branches and mud, creating ponds that support many other species. Their orange teeth never stop growing. They eat bark, leaves and water plants.
otter|sea otter,river otter|Otters are playful, water-loving members of the weasel family. Sea otters have the densest fur of any animal, use rocks as tools to crack shellfish, and hold hands while sleeping. River otters eat fish, frogs and crayfish.
hedgehog||Hedgehogs are small spiny mammals from Europe, Asia and Africa that roll into a ball when threatened. They're mostly active at night and eat insects, worms, snails and other small creatures.
ferret||Ferrets are domesticated relatives of the polecat, kept as pets for over 2,000 years. They're curious, playful and sleep about 14 to 18 hours a day. Ferrets are carnivores and need a meat-based diet.
cheetah||The cheetah is the fastest land animal, reaching about 100 to 120 km/h (60 to 75 mph) in short bursts. It lives mainly in Africa, with a few in Iran, hunts gazelles and impalas by day, and can purr but can't roar.
gorilla||Gorillas are the largest primates, living in the forests of central Africa. Adult males, called silverbacks, can weigh over 180 kg (400 lb). They live in family groups and eat mostly leaves, stems and fruit. All gorillas are endangered.
chimpanzee|chimp|Chimpanzees are great apes from Africa and, with bonobos, our closest living relatives, sharing about 98% of our DNA. They use tools, live in communities, and eat fruit, leaves, insects and sometimes meat.
orangutan||Orangutans are great apes from the rainforests of Borneo and Sumatra, with reddish hair. They spend most of their lives in trees, build a new nest to sleep in each night, and eat mainly fruit. All three species are critically endangered.
hippopotamus|hippo|The hippopotamus is a huge African mammal that spends its days in water and grazes on land at night. Despite looking slow, it's very dangerous and can run about 30 km/h (19 mph) on land. Its closest living relatives are whales.
rhinoceros|rhino|Rhinos are large, thick-skinned plant-eaters with one or two horns made of keratin, like fingernails. There are five species in Africa and Asia; several are critically endangered because of poaching.
zebra||Zebras are African horses with black-and-white stripes, and each zebra's pattern is unique. Stripes may help deter biting flies. Zebras live in herds and graze on grasses.
kangaroo||Kangaroos are Australian marsupials that hop on powerful back legs, reaching over 50 km/h (30 mph). Babies, called joeys, grow in the mother's pouch. They eat grasses and leaves.
polar bear||The polar bear lives around the Arctic and depends on sea ice to hunt seals. It's the largest land carnivore, with males weighing 350 to 700 kg (770 to 1,500 lb). Its fur looks white but the hairs are see-through, over black skin.
panda|giant panda|The giant panda lives in the mountains of central China and eats almost only bamboo, up to about 12 to 38 kg (26 to 84 lb) a day. It has a "pseudo-thumb," an enlarged wrist bone, for holding bamboo. Its status improved from endangered to vulnerable in 2016.
octopus||Octopuses are smart sea animals with eight arms, three hearts, blue blood and no bones. They can change color and texture in a flash, squeeze through tiny gaps, solve puzzles and open jars. Most live only one to two years.
dolphin||Dolphins are intelligent marine mammals that live in groups called pods, use clicks to find food (echolocation), and have names for each other in the form of signature whistles. The bottlenose dolphin is the best known. They eat fish and squid.
shark||Sharks are fish with skeletons made of cartilage, not bone. There are over 500 species, from the 20 cm dwarf lanternshark to the whale shark, the biggest fish. Many lose and replace thousands of teeth in a lifetime.
eagle|bald eagle|Eagles are large birds of prey with powerful talons and sharp eyesight, several times sharper than ours. The bald eagle, the US national bird, lives near water across North America and eats mainly fish.
owl||Owls are mostly nocturnal birds of prey with forward-facing eyes, excellent hearing and soft feathers for silent flight. They can turn their heads about 270 degrees. They hunt rodents, insects, fish and birds.
penguin||Penguins are flightless seabirds that "fly" underwater with their flippers. Almost all live in the Southern Hemisphere. The emperor penguin is the largest, and males keep the egg warm on their feet through the Antarctic winter.
hummingbird||Hummingbirds are tiny birds of the Americas that can hover and fly backward. Their wings beat up to about 80 times a second, and their hearts can beat over 1,000 times a minute. They drink flower nectar and eat small insects.
bat||Bats are the only mammals that can truly fly. There are over 1,400 species. Most eat insects, which many find by echolocation; others eat fruit or nectar and help pollinate plants. Only three species drink blood.
honeybee|honey bee,bees,bee|Honeybees live in colonies with one queen, thousands of female workers and some male drones. Workers collect nectar and pollen and tell each other where flowers are with a "waggle dance." They pollinate many crops.
butterfly||Butterflies are insects that start as caterpillars, form a chrysalis and emerge with scaly wings. They taste with their feet and drink nectar through a coiled tube called a proboscis. Monarchs migrate up to about 4,800 km (3,000 miles).
ant||Ants are social insects living in colonies that can have millions of members. They communicate with chemical scents, and some farm fungus or herd aphids. There are over 12,000 known species.
spider||Spiders are arachnids with eight legs and usually eight eyes. They make silk, which is stronger than steel by weight, to build webs, catch prey and protect eggs. Most are harmless to people and eat lots of insects.
crocodile||Crocodiles are large reptiles living in tropical rivers, lakes and coasts. Saltwater crocodiles are the largest living reptiles, reaching about 6 m (20 ft). They've changed little over millions of years and hunt by ambush.
alligator||Alligators are large reptiles found only in the southeastern US and in China. Compared with crocodiles they have wider, U-shaped snouts, and their lower teeth are hidden when their mouths are closed. They eat fish, turtles, birds and mammals.
turtle|tortoise|Turtles are reptiles with a shell that's part of their skeleton. Tortoises are turtles that live on land. Sea turtles travel thousands of miles and return to the beach where they hatched to lay eggs. Some tortoises live over 150 years.
frog||Frogs are amphibians that start life as tadpoles in water. They absorb water and some oxygen through their skin, which makes them sensitive to pollution. They catch insects with a fast, sticky tongue.
snake||Snakes are legless reptiles that smell with their tongues and swallow prey whole. Of about 4,000 species, roughly 600 are venomous. Some, like pythons and boas, kill by squeezing.
giraffe||The giraffe is the tallest animal, up to about 5.5 m (18 ft). Its neck has seven vertebrae, like ours, just much longer. It eats leaves from tall trees, especially acacias, with a dark tongue about 45 cm (18 in) long.
elephant||Elephants are the largest land animals. African elephants have big ears and both sexes have tusks; Asian elephants are smaller with smaller ears. They live in family herds led by an older female, communicate with low rumbles, and eat grasses, bark and fruit.
lion||Lions are big cats that live in groups called prides, mostly in Africa, with a small population in India. Females do most of the hunting, often together. A lion's roar can be heard about 8 km (5 miles) away.
tiger||Tigers are the largest cats, with striped coats unique to each tiger. They live in Asia, from India to Siberia, hunt alone, and like water and swimming. There are only a few thousand left in the wild.
wolf|gray wolf|Gray wolves live and hunt in family packs across North America, Europe and Asia. They communicate with howls, body language and scent. All dog breeds descend from wolves domesticated thousands of years ago.
fox|red fox|The red fox is the most widespread wild carnivore, found across the Northern Hemisphere and Australia. Foxes are clever, mostly hunt alone at night, and eat rodents, rabbits, birds, fruit and insects.
deer||Deer are hoofed mammals; in most species only males grow antlers, which they shed and regrow every year. Reindeer are the exception, where females have antlers too. Deer eat leaves, grass, twigs and acorns.
squirrel||Squirrels are rodents found on every continent except Australia and Antarctica. Tree squirrels bury nuts for winter and forget many of them, which helps plant new trees. Their front teeth never stop growing.
rabbit|bunny|Rabbits are small mammals with long ears and powerful back legs. They're not rodents but lagomorphs. Their teeth never stop growing, so they chew a lot of hay and grass. Wild rabbits live in burrows called warrens.
horse||Horses were domesticated about 5,500 years ago and changed farming, travel and war. They can sleep standing up thanks to a locking system in their legs. They're grazers that eat grass and hay.
cow|cattle|Cattle were domesticated about 10,000 years ago. Cows have one stomach with four compartments and chew cud to digest grass. They have best friends and nearly 360-degree vision.
pig||Pigs are smart, social animals, often ranked among the most intelligent domesticated animals. They roll in mud to stay cool because they have few sweat glands. They'll eat almost anything.
goat||Goats were among the first animals people domesticated, about 10,000 years ago. They're curious and agile climbers with rectangular pupils that give them wide vision. They browse on leaves, shrubs and weeds.
sheep||Sheep were domesticated about 10,000 years ago for meat, milk and wool. Most breeds grow wool that must be sheared yearly. Sheep can recognize the faces of other sheep and of people.
chicken||Chickens are the most common bird on Earth, descended from the red junglefowl of Southeast Asia. Hens can lay about 250 to 300 eggs a year. Chickens can recognize many individual faces.
parrot||Parrots are colorful, intelligent birds with curved beaks and feet with two toes forward and two back. Many can mimic human speech; African grey parrots can learn hundreds of words. Some live 50 years or more.
crow||Crows are among the smartest birds: they make and use tools, recognize human faces, and can hold grudges against people who threaten them. A group of crows is called a murder.
whale|blue whale|Whales are marine mammals that breathe air through blowholes. The blue whale is the largest animal ever known, up to about 30 m (98 ft) long, and eats tiny shrimp-like krill, several tons a day.
seal||Seals are marine mammals with flippers that spend time both in water and on land or ice. "True" seals have no ear flaps and wriggle on land; sea lions have ear flaps and can walk on their flippers. They eat fish and squid.
starfish|sea star|Starfish, or sea stars, aren't fish but relatives of sea urchins. They have no brain or blood, can regrow lost arms, and some eat by pushing their stomach out of their body over their prey.
`);

export const FOODS = rows(`
sushi||Sushi is a Japanese dish of vinegared rice with toppings or fillings, often raw fish, vegetables or egg. Nigiri is rice topped with a slice of fish, maki is rolled in seaweed, and sashimi is sliced raw fish without rice.
ramen||Ramen is a Japanese noodle soup of wheat noodles in a broth, often flavored with soy sauce (shoyu), salt (shio), miso or pork bone (tonkotsu), topped with sliced pork, a soft egg, green onions and seaweed.
paella||Paella is a rice dish from Valencia, Spain, cooked in a wide shallow pan with saffron. The original has chicken, rabbit and beans; seafood paella is also very popular. The crispy rice at the bottom is called socarrat.
pho|phở|Pho is a Vietnamese soup of rice noodles in a clear, spiced beef or chicken broth (with star anise, cinnamon and charred onion), served with thin meat, herbs, bean sprouts, lime and chili.
tacos|taco|Tacos are a Mexican dish of a small corn or flour tortilla folded around a filling, like grilled meat (carne asada), marinated pork (al pastor), fish or beans, topped with onion, cilantro, salsa and lime.
croissant||A croissant is a flaky, buttery, crescent-shaped pastry made by folding butter into yeast dough many times to make thin layers. It's linked with France but grew from the Austrian kipferl.
kimchi||Kimchi is a Korean staple of salted, fermented vegetables, most often napa cabbage and radish, with chili, garlic, ginger and fish sauce. It's tangy and spicy, and fermentation gives it probiotics.
falafel||Falafel are deep-fried balls or patties of ground chickpeas or fava beans with herbs and spices, popular across the Middle East. They're often served in pita with hummus, tahini, salad and pickles.
hummus||Hummus is a Middle Eastern dip of mashed chickpeas blended with tahini (sesame paste), lemon juice, garlic and olive oil. It's high in protein and fiber.
tiramisu||Tiramisu is an Italian dessert of ladyfinger cookies dipped in espresso, layered with a cream of mascarpone, eggs and sugar, and dusted with cocoa. The name means "pick me up."
pad thai||Pad thai is a Thai stir-fried rice noodle dish with egg, tofu or shrimp, bean sprouts and green onions in a sweet, sour and salty sauce of tamarind, fish sauce and palm sugar, topped with crushed peanuts and lime.
biryani||Biryani is a South Asian rice dish layered with spiced meat (like chicken, mutton or goat) or vegetables, basmati rice, saffron, fried onions and herbs, often cooked slowly in a sealed pot.
gnocchi||Gnocchi are small, soft Italian dumplings usually made from potato, flour and sometimes egg. They're boiled until they float, then served with butter and sage, tomato sauce or pesto.
risotto||Risotto is a creamy Italian rice dish made by slowly adding hot broth to short-grain rice like Arborio while stirring, then finishing with butter and Parmesan. Mushroom and saffron (Milanese) risotto are classics.
dim sum||Dim sum is a Cantonese tradition of small dishes served with tea, often for brunch: dumplings like har gow (shrimp) and siu mai (pork), steamed buns, rice noodle rolls and egg tarts.
baklava||Baklava is a sweet pastry of thin phyllo dough layered with chopped nuts like walnuts or pistachios, baked and soaked in syrup or honey. It's popular in Turkey, Greece and across the Middle East.
churros|churro|Churros are fried dough pastries from Spain and Portugal, ridged from being piped through a star tip, rolled in cinnamon sugar and often dipped in thick hot chocolate.
poutine||Poutine is a dish from Quebec, Canada, of french fries topped with cheese curds and hot brown gravy that softens the curds.
goulash||Goulash is a Hungarian stew or soup of beef, onions and potatoes seasoned heavily with paprika. American goulash is a different dish of macaroni, ground beef and tomato sauce.
ceviche||Ceviche is a dish of raw fish or seafood "cooked" in citrus juice, usually lime, with onion, chili and cilantro. It's especially linked with Peru, where it's the national dish.
gyro|gyros|A gyro is a Greek dish of meat (often pork or chicken, or lamb and beef in the US) cooked on a vertical rotisserie, shaved thin, and wrapped in pita with tomato, onion and tzatziki.
lasagna|lasagne|Lasagna is an Italian baked dish of wide flat pasta sheets layered with sauce (often meat ragù and béchamel, or tomato sauce and ricotta in the US) and cheese.
quiche||Quiche is a savory French tart of pastry crust filled with eggs and cream plus fillings like cheese, ham, bacon or vegetables. Quiche Lorraine, with bacon, is the classic.
tempura||Tempura is a Japanese dish of seafood and vegetables dipped in a light, cold batter and quickly deep-fried, served with a dipping sauce. The style came from Portuguese visitors in the 1500s.
empanada|empanadas|Empanadas are folded, half-moon pastries filled with meat, cheese, vegetables or fruit and baked or fried. They're popular in Spain, Latin America and the Philippines.
pierogi|pierogies|Pierogi are Polish dumplings of unleavened dough filled with potato and cheese, sauerkraut and mushroom, meat or fruit, then boiled and often pan-fried with onions and butter.
curry||Curry is a broad name for dishes with a spiced sauce, from Indian curries like tikka masala and korma to Thai green and red curries made with coconut milk and curry paste, and Japanese curry, which is thick and mild.
naan||Naan is a soft, leavened flatbread from South and Central Asia, traditionally baked on the wall of a clay tandoor oven. Garlic naan and butter naan are popular with curries.
tzatziki||Tzatziki is a Greek sauce of strained yogurt, grated cucumber, garlic, olive oil and dill or mint, served with gyros, souvlaki and pita.
gazpacho||Gazpacho is a cold soup from southern Spain made of blended raw tomatoes, cucumber, peppers, onion, garlic, olive oil, vinegar and bread.
burrito||A burrito is a large flour tortilla wrapped around fillings like rice, beans, meat, cheese and salsa. It comes from northern Mexico, and the big "Mission-style" burrito comes from San Francisco.
enchiladas|enchilada|Enchiladas are a Mexican dish of corn tortillas rolled around a filling like chicken, cheese or beans, covered in chili sauce and baked.
quesadilla||A quesadilla is a tortilla folded or stacked around melted cheese, sometimes with meat or vegetables, and cooked on a griddle until crispy.
guacamole||Guacamole is a Mexican dip of mashed avocado with lime juice, salt, onion, cilantro, chili and sometimes tomato.
salsa||Salsa means "sauce" in Spanish. In Mexican food it usually means a fresh or cooked sauce of tomatoes, chilies, onion and cilantro; salsa verde uses green tomatillos.
pizza||Pizza is a flatbread topped with tomato sauce and cheese, baked hot, from Naples, Italy. Margherita has tomato, mozzarella and basil. New York style is thin and foldable; Chicago deep dish is thick and baked in a pan.
spaghetti carbonara|carbonara|Carbonara is a Roman pasta of spaghetti tossed with eggs, Pecorino Romano, cured pork cheek (guanciale) and black pepper. The traditional recipe has no cream.
pesto||Pesto is a sauce from Genoa, Italy, of crushed basil, garlic, pine nuts, Parmesan or Pecorino and olive oil.
bruschetta||Bruschetta is an Italian appetizer of grilled bread rubbed with garlic and topped with olive oil and often diced tomatoes and basil.
focaccia||Focaccia is a flat Italian bread baked in a pan with lots of olive oil, often dimpled and topped with salt, rosemary or other toppings.
croque monsieur||A croque monsieur is a French hot ham and cheese sandwich, often topped with béchamel sauce and Gruyère and baked or grilled. With a fried egg on top it's a croque madame.
ratatouille||Ratatouille is a stewed vegetable dish from Provence, France, of eggplant, zucchini, peppers, onions and tomatoes with herbs.
crepe|crepes,crêpe|A crêpe is a very thin French pancake, served sweet (with sugar, Nutella or fruit) or savory (as a galette made with buckwheat, with ham, cheese and egg).
macarons|macaron|French macarons are sandwich cookies of two almond-meringue shells with a filling like ganache, buttercream or jam. They're different from coconut macaroons.
schnitzel|wiener schnitzel|Schnitzel is a thin cutlet pounded flat, breaded and fried. Wiener schnitzel, from Vienna, is made with veal; pork and chicken versions are common.
bratwurst||Bratwurst is a German sausage usually made from pork or veal, grilled or pan-fried and served with mustard and sauerkraut or on a bun.
pretzel||Pretzels are knotted breads dipped in an alkaline solution before baking, which gives them their deep brown crust. Soft pretzels are big in Germany and the US; hard pretzels are a crunchy snack.
fish and chips||Fish and chips is a British dish of battered, deep-fried white fish (usually cod or haddock) and thick-cut fries, often with salt, malt vinegar and mushy peas.
shepherd's pie|cottage pie|Shepherd's pie is a British and Irish dish of minced lamb cooked with vegetables and gravy, topped with mashed potato and baked. Made with beef, it's called cottage pie.
haggis||Haggis is Scotland's national dish: sheep's heart, liver and lungs minced with onion, oatmeal, suet and spices, traditionally cooked in a sheep's stomach. It's served with "neeps and tatties" (turnips and potatoes).
borscht||Borscht is a sour soup from Eastern Europe, especially Ukraine, usually made with beets, which give it its deep red color, plus cabbage, potatoes and often meat, served with sour cream.
dumplings|dumpling|Dumplings are pieces of dough wrapped around a filling or cooked on their own. Examples include Chinese jiaozi, Japanese gyoza, Polish pierogi, Nepali momo, Korean mandu and Italian ravioli.
fried rice||Fried rice is cooked rice stir-fried in a wok with egg, vegetables, soy sauce and often meat or shrimp. It works best with day-old rice.
kung pao chicken||Kung pao chicken is a Sichuan dish of diced chicken stir-fried with peanuts, dried chilies and Sichuan peppercorns in a savory, slightly sweet sauce.
peking duck||Peking duck is a Beijing dish of roast duck with thin, crispy skin, carved and served with thin pancakes, sweet bean sauce, cucumber and scallions.
bibimbap||Bibimbap is a Korean dish of rice in a bowl topped with seasoned vegetables, meat, a fried egg and spicy gochujang sauce, all mixed together before eating.
bulgogi||Bulgogi is Korean grilled beef: thin slices marinated in soy sauce, sugar, sesame oil, garlic and pear, then grilled or pan-fried.
miso soup||Miso soup is a Japanese soup of dashi broth with miso (fermented soybean paste), usually with tofu, seaweed and green onions.
udon||Udon are thick, chewy Japanese wheat noodles served hot in broth or cold with a dipping sauce.
teriyaki||Teriyaki is a Japanese cooking style where meat or fish is glazed with a sauce of soy sauce, mirin and sugar while it grills.
tikka masala|chicken tikka masala|Chicken tikka masala is grilled, marinated chicken in a creamy, spiced tomato sauce. It's hugely popular in Britain and is often said to have been created by South Asian cooks there.
samosa|samosas|Samosas are fried or baked pastries with a savory filling like spiced potatoes, peas, onions or meat, popular in South Asia, the Middle East and Africa.
butter chicken|murgh makhani|Butter chicken (murgh makhani) is a North Indian dish of tandoori chicken in a mild, creamy tomato and butter sauce, created in Delhi in the mid-1900s.
dal|daal,dhal|Dal is the name for dried split lentils, peas or beans and the comforting stew made from them, a staple of South Asian food, often seasoned with a tempering of spices fried in ghee.
shawarma||Shawarma is a Middle Eastern dish of meat (chicken, lamb or beef) stacked on a vertical rotisserie, shaved thin and served in flatbread with garlic sauce, pickles and vegetables.
tabbouleh||Tabbouleh is a Levantine salad of finely chopped parsley, mint, tomatoes and onion with bulgur wheat, olive oil and lemon juice.
couscous||Couscous is tiny steamed balls of semolina wheat, a staple of North Africa, often served under stews of meat and vegetables.
jollof rice|jollof|Jollof rice is a West African one-pot dish of rice cooked in a spiced tomato and pepper sauce, beloved (and friendly-rivalry debated) in Nigeria, Ghana and Senegal.
injera||Injera is a spongy, slightly sour Ethiopian and Eritrean flatbread made from teff flour. It's used as a plate and utensil for scooping up stews.
feijoada||Feijoada is Brazil's national dish, a slow-cooked stew of black beans with pork and sausage, served with rice, collard greens, orange slices and farofa.
arepa|arepas|Arepas are round corn cakes from Venezuela and Colombia, grilled or fried and often split and stuffed with cheese, meat, beans or avocado.
mole||Mole is a family of rich Mexican sauces made from chilies, spices, nuts, seeds and sometimes chocolate. Mole poblano, from Puebla, is often served over turkey or chicken.
tamales|tamale|Tamales are a Mexican and Central American dish of corn dough (masa) filled with meat, cheese or chilies, wrapped in a corn husk or banana leaf and steamed.
cheesecake||Cheesecake is a dessert with a rich filling of soft cheese (usually cream cheese), eggs and sugar on a crust of crushed cookies or graham crackers. New York cheesecake is dense and creamy.
brownies|brownie|Brownies are chocolate baked squares that are denser than cake, ranging from fudgy to cakey, first popular in the US around 1900.
pancakes|pancake|Pancakes are flat cakes made from a batter of flour, eggs, milk and a leavening agent, cooked on a griddle. American pancakes are thick and fluffy; French crêpes are thin.
waffles|waffle|Waffles are made from batter cooked between two patterned plates, giving them their grid of pockets. Belgian waffles are thicker with deeper pockets.
bagel||A bagel is a ring-shaped bread that's boiled briefly before baking, which makes it dense and chewy. It came from Jewish communities in Poland and is iconic in New York.
avocado toast||Avocado toast is toasted bread topped with mashed avocado, usually with salt, lemon and chili flakes, and often an egg.
mac and cheese|macaroni and cheese|Mac and cheese is pasta, usually elbow macaroni, in a creamy cheese sauce, often baked with a crunchy topping.
gumbo||Gumbo is a Louisiana stew with a dark roux base, the "holy trinity" of onion, celery and bell pepper, and meat or seafood like sausage, chicken, shrimp or crab, served over rice.
jambalaya||Jambalaya is a Louisiana rice dish cooked with meat and seafood such as sausage, chicken and shrimp, vegetables and spices, similar to Spanish paella.
clam chowder||Clam chowder is a thick soup of clams and potatoes. New England chowder is creamy and white; Manhattan chowder is red and tomato-based.
barbecue|bbq|American barbecue is meat cooked low and slow with smoke. Styles differ by region: Texas is known for beef brisket, the Carolinas for pulled pork with vinegar or mustard sauces, Kansas City for sweet tomato sauce, and Memphis for ribs.
`);

export const JOBS = rows(`
accountant||An accountant prepares and checks financial records, taxes and reports for people or businesses. They track money coming in and going out, make sure records follow the rules, and help with budgeting. Many become Certified Public Accountants (CPAs).
architect||An architect designs buildings and spaces, from houses to skyscrapers. They make plans and drawings, make sure designs are safe and follow building codes, and work with clients, engineers and builders. Architects need a degree and a license.
paralegal|legal assistant|A paralegal helps lawyers by researching laws and cases, drafting documents, organizing files and preparing for trials. Paralegals can't give legal advice or represent clients in court.
pharmacist||A pharmacist fills prescriptions, checks that medicines are safe together, explains how to take them, and answers questions about side effects. In many places they also give vaccines. Pharmacists need a doctorate (PharmD) and a license.
electrician||An electrician installs, maintains and repairs electrical wiring, outlets, lighting and systems in homes and businesses. Most learn through an apprenticeship and need a license.
plumber||A plumber installs and repairs pipes, fixtures, water heaters and drains for water, gas and waste. Most train through an apprenticeship and need a license.
dental hygienist||A dental hygienist cleans teeth, checks for signs of gum disease, takes X-rays, and teaches patients how to care for their teeth. They usually need an associate degree and a license.
actuary||An actuary uses math and statistics to measure financial risk, usually for insurance companies and pension plans, for example to set insurance prices. They pass a series of professional exams.
data scientist||A data scientist collects and analyzes large amounts of data to find patterns and answer questions, using statistics, programming (like Python or SQL) and machine learning, then explains the results.
software engineer|software developer,programmer,coder|A software engineer designs, writes, tests and maintains computer programs, apps and websites. They use programming languages like JavaScript, Python or Swift and often work in teams.
nurse practitioner||A nurse practitioner is an advanced practice registered nurse with a graduate degree who can examine patients, diagnose illnesses, order tests and, in most places, prescribe medicine.
physical therapist|physiotherapist|A physical therapist helps people recover movement and manage pain after injuries, surgeries or illnesses, using exercises, stretching and hands-on treatment. In the US they need a Doctor of Physical Therapy degree and a license.
real estate agent|realtor|A real estate agent helps people buy, sell or rent homes and property: pricing, showing homes, negotiating offers and guiding the paperwork. They need a state license and usually earn a commission.
pilot||A pilot flies aircraft. Airline pilots carry passengers and cargo, check the plane and weather before flights, and work with air traffic control. In the US, airline pilots generally need 1,500 flight hours and an Airline Transport Pilot certificate.
firefighter||A firefighter puts out fires, rescues people, responds to car accidents and medical emergencies, and teaches fire safety. Many are also trained as EMTs.
veterinarian|vet|A veterinarian diagnoses and treats illnesses and injuries in animals, does surgery, gives vaccines and advises owners on care. Vets need a Doctor of Veterinary Medicine degree and a license.
social worker||A social worker helps people cope with challenges like poverty, abuse, illness or family problems, connecting them with resources and services. Clinical social workers can also provide therapy.
graphic designer||A graphic designer creates visuals like logos, websites, ads, packaging and social media graphics, using tools like Adobe Illustrator, Photoshop and Figma to communicate ideas.
project manager||A project manager plans and leads projects from start to finish: setting goals and timelines, managing budgets and people, tracking progress and solving problems.
chef|cook|A chef plans menus, cooks and runs a kitchen team. The head chef (executive chef) leads; a sous chef is second in command; line cooks run individual stations.
teacher||A teacher plans lessons, teaches students, grades work and helps them grow. Public school teachers in the US generally need a bachelor's degree and a state license.
nurse|registered nurse|A registered nurse cares for patients: checking vital signs, giving medicine, treating wounds, teaching patients and families, and working with doctors. RNs need a nursing degree and must pass the NCLEX exam.
doctor|physician|A doctor examines patients, diagnoses illnesses, prescribes treatment and may do surgery. In the US that takes a bachelor's degree, four years of medical school, and three to seven or more years of residency.
lawyer|attorney|A lawyer gives legal advice, writes contracts and documents, and represents clients in court or negotiations. In the US, lawyers need a law degree (JD) and must pass the bar exam.
dentist||A dentist diagnoses and treats problems with teeth, gums and the mouth: fillings, root canals, extractions and checkups. Dentists need a dental degree (DDS or DMD) and a license.
engineer||Engineers use math and science to design and build things. Major types include civil (bridges, roads), mechanical (machines), electrical (power and electronics), chemical and software engineering.
civil engineer||A civil engineer designs and oversees building roads, bridges, tunnels, water systems and buildings, making sure they're safe and last.
mechanical engineer||A mechanical engineer designs and builds machines and mechanical systems, from engines and robots to heating and cooling systems.
electrical engineer||An electrical engineer designs electrical systems and devices, like power grids, motors, circuits and electronics.
pharmacy technician||A pharmacy technician helps a pharmacist count and package medicines, label prescriptions, manage inventory and handle customer and insurance questions.
medical assistant||A medical assistant does clinical and office tasks in a doctor's office: taking vital signs and histories, giving some injections, scheduling and billing.
emt|paramedic|EMTs and paramedics respond to emergency calls, treat patients on the scene and on the way to the hospital. Paramedics have more training than EMTs and can give more medicines and advanced care.
police officer|cop|A police officer enforces laws, responds to emergencies and calls for help, patrols areas, investigates crimes and makes arrests.
mechanic|auto mechanic|A mechanic inspects, maintains and repairs cars and trucks: brakes, engines, transmissions and electronics.
carpenter||A carpenter builds and repairs structures and things made of wood, like frames, stairs, cabinets and furniture.
welder||A welder joins metal parts together using intense heat, in construction, manufacturing, shipbuilding and repair.
hvac technician||An HVAC technician installs, maintains and repairs heating, ventilation, air conditioning and refrigeration systems.
truck driver||A truck driver transports goods over short or long distances. In the US, driving large trucks requires a commercial driver's license (CDL).
cashier||A cashier rings up purchases, takes payments, gives change and receipts, and helps customers.
barista||A barista makes and serves coffee and espresso drinks, takes orders and keeps the café clean.
bartender||A bartender mixes and serves drinks, checks IDs, takes payments and keeps the bar running and stocked.
waiter|server,waitress|A server takes customers' orders, brings food and drinks, checks on them, and handles the bill. Much of their pay in the US often comes from tips.
hairstylist|hairdresser,cosmetologist|A hairstylist cuts, colors and styles hair. In the US, they need cosmetology training and a state license.
journalist|reporter|A journalist researches, investigates and reports news stories through interviews and fact-checking, for newspapers, TV, radio or online.
photographer||A photographer takes and edits pictures, for weddings, portraits, news, products, nature or art.
psychologist||A psychologist studies how people think, feel and behave, and many provide therapy and testing. Clinical psychologists usually have a doctorate. Unlike psychiatrists, most can't prescribe medicine.
psychiatrist||A psychiatrist is a medical doctor who specializes in mental health, diagnosing and treating conditions with therapy and medication.
therapist|counselor|A therapist or counselor helps people work through emotional problems, stress, relationships and mental health conditions by talking, using approaches like CBT. Licensed counselors need a master's degree.
dietitian|nutritionist|A registered dietitian is a licensed food and nutrition expert who creates eating plans for health conditions. "Nutritionist" is a looser title that isn't regulated everywhere.
occupational therapist||An occupational therapist helps people do everyday activities, like dressing, cooking or working, after an injury, illness or disability, or as they age.
speech therapist|speech language pathologist|A speech-language pathologist helps people with speech, language, voice, stuttering and swallowing problems, from children to adults.
radiologist||A radiologist is a doctor who reads medical images like X-rays, CT scans and MRIs to find and diagnose problems.
surgeon||A surgeon is a doctor who operates to treat injuries, diseases and deformities. Surgeons train for many years after medical school in residency.
financial advisor||A financial advisor helps people plan their money: saving, investing, retirement and insurance. Some are fiduciaries, required to act in the client's best interest.
banker|bank teller|Bank tellers handle deposits, withdrawals and other everyday transactions; bankers more broadly manage accounts, loans and investments.
marketing manager||A marketing manager plans how to promote products or services, through ads, social media, email and events, and measures what works.
human resources|hr,hr manager|Human resources (HR) staff hire and onboard employees, manage pay and benefits, handle workplace issues and make sure the company follows employment laws.
web developer||A web developer builds and maintains websites and web apps. Front-end developers work on what users see; back-end developers work on servers and databases.
ux designer||A UX (user experience) designer studies how people use products and designs apps and websites that are easy and pleasant to use.
cybersecurity analyst||A cybersecurity analyst protects an organization's computers and networks from attacks, monitoring for threats, fixing weaknesses and responding to incidents.
it support|help desk|IT support specialists help people with computer problems, set up devices and accounts, and keep systems running.
librarian||A librarian helps people find information and books, runs programs, manages collections and teaches research and digital skills.
scientist||A scientist studies the natural world through observation and experiments. Fields include biology, chemistry, physics, earth science and more.
biologist||A biologist studies living things, from cells and genes to animals, plants and ecosystems.
chemist||A chemist studies substances and how they react, to make new materials, medicines and products.
astronaut||An astronaut is trained to travel to space. NASA astronauts need a STEM degree plus experience, pass tough physical tests, and train for years on spacewalks, robotics and the space station.
farmer||A farmer grows crops or raises animals for food and other products, managing planting, harvesting, animal care, equipment and business.
electric lineman|lineman,line worker|A line worker installs and repairs the power lines that carry electricity, often working high up on poles and towers in all weather.
air traffic controller||An air traffic controller guides planes safely through the sky and on the ground at airports, keeping them spaced apart.
flight attendant||A flight attendant keeps passengers safe and comfortable on flights, giving safety briefings, helping in emergencies and serving food and drinks.
judge||A judge oversees court cases, decides on legal questions, makes sure trials are fair, and in many cases decides the outcome or sentence.
economist||An economist studies how people, businesses and governments use resources and money, and analyzes things like jobs, inflation and trade.
translator|interpreter|Translators convert written text from one language to another; interpreters do it out loud in real time.
social media manager||A social media manager runs a brand's social media accounts: planning posts, creating content, replying to people and tracking results.
`);

const SCIENCE = `
what is a vaccine ; how do vaccines work ; vaccines => A vaccine trains your immune system to recognize a germ without making you sick from the disease. It contains a weakened or inactivated germ, a piece of it, or instructions (like mRNA) for your cells to make a harmless piece. Then, if you meet the real germ, your body can fight it off quickly.
what is a virus ; viruses => A virus is a tiny germ, much smaller than bacteria, that can only multiply inside living cells. It's genetic material (DNA or RNA) in a protein coat. Viruses cause colds, the flu, COVID-19 and chickenpox. Antibiotics don't work on viruses.
what are bacteria ; what is bacteria ; bacteria => Bacteria are tiny single-celled living things found almost everywhere, including in and on your body. Most are harmless or helpful, like the gut bacteria that help digest food, but some cause infections like strep throat, which antibiotics can treat.
what is the immune system ; how does the immune system work => The immune system is your body's defense against germs. It includes white blood cells, antibodies, the lymph nodes, spleen and bone marrow. It spots invaders, attacks them, and remembers them so it can respond faster next time.
what is quantum physics ; what is quantum mechanics => Quantum physics describes how very tiny things like atoms, electrons and light behave. At that scale, energy comes in small packets (quanta), particles can act like waves, and you can only predict probabilities. It's behind lasers, transistors, MRI and solar cells.
what is relativity ; what is the theory of relativity ; what is einstein's theory of relativity => Einstein's special relativity (1905) says the speed of light is the same for everyone and that time and space change with speed: moving clocks run slower. It gives E = mc². General relativity (1915) explains gravity as mass bending space and time. GPS satellites must correct for both.
what is mitosis => Mitosis is how a cell divides to make two identical copies of itself, each with the same DNA. Your body uses it to grow and to replace cells. Meiosis, a different process, makes sperm and egg cells with half the DNA.
what is a cell ; what are cells => A cell is the smallest unit of life. Some living things are one cell, like bacteria; you're made of about 37 trillion. Animal and plant cells have a nucleus holding DNA, a membrane around them, and parts like mitochondria that make energy.
what is diabetes ; diabetes => Diabetes is a condition where blood sugar stays too high because the body doesn't make enough insulin (type 1) or doesn't use it well (type 2, the most common). It's managed with diet, exercise, medicine or insulin, and monitoring. Signs include thirst, frequent urination and tiredness; see a doctor to be tested.
what was the french revolution ; the french revolution => The French Revolution (1789–1799) overthrew France's monarchy. It began with the storming of the Bastille on July 14, 1789, led to the execution of King Louis XVI in 1793 and the violent Reign of Terror, and ended with Napoleon Bonaparte taking power. It spread ideas of liberty, equality and citizens' rights.
what was the boston tea party ; the boston tea party => The Boston Tea Party was a protest on December 16, 1773, when American colonists, some disguised as Mohawk people, dumped 342 chests of British tea into Boston Harbor to protest taxes imposed without colonial representation. It helped lead to the American Revolution.
what was the black death ; the black death ; the bubonic plague => The Black Death was a plague pandemic that swept Europe, Asia and North Africa from about 1346 to 1353, caused by the bacterium Yersinia pestis spread by fleas on rats. It killed roughly a third to half of Europe's population.
what was the roman empire ; the roman empire => The Roman Empire began in 27 BC when Augustus became the first emperor, and at its height around 117 AD stretched from Britain to the Middle East. The western half fell in 476 AD; the eastern half, the Byzantine Empire, lasted until 1453. Rome left a lasting mark on law, language, roads and government.
what was the american revolution ; the american revolution ; the revolutionary war => The American Revolution (1775–1783) was the war in which thirteen British colonies won independence. Fighting began at Lexington and Concord in 1775, the Declaration of Independence followed on July 4, 1776, and the Treaty of Paris in 1783 recognized the United States.
what was the cuban missile crisis ; the cuban missile crisis => The Cuban Missile Crisis was a 13-day standoff in October 1962 after the US found Soviet nuclear missiles in Cuba. President Kennedy ordered a naval "quarantine," and Soviet leader Khrushchev agreed to remove the missiles in exchange for a US promise not to invade Cuba and the quiet removal of US missiles from Turkey. It was the closest the Cold War came to nuclear war.
what was the holocaust ; the holocaust => The Holocaust was the genocide of about six million European Jews by Nazi Germany and its collaborators between 1941 and 1945, along with the murder of millions of others, including Roma, disabled people, Poles and Soviet prisoners. It's remembered on International Holocaust Remembrance Day, January 27.
what was the vietnam war ; the vietnam war => The Vietnam War was fought mainly from 1955 to 1975 between communist North Vietnam and South Vietnam, which was backed by the United States. US combat troops were there in large numbers from 1965 to 1973. It ended when Saigon fell to the North on April 30, 1975, and Vietnam was united under communist rule.
how does football scoring work ; how do you score in football ; football scoring => In American football: a touchdown is 6 points, then the team tries an extra point kick (1) or a two-point conversion (2). A field goal is 3 points, and a safety is 2 points for the defense.
how long is a basketball game ; how long is an nba game => An NBA game has four 12-minute quarters, 48 minutes of play, though with stoppages it usually takes about 2 to 2.5 hours. College men's games have two 20-minute halves, and high school games usually have four 8-minute quarters.
what is a hat trick ; hat trick => A hat trick is when one player scores three goals in a single game, especially in soccer and hockey. In hockey, fans traditionally throw hats onto the ice. The term started in cricket.
what is a birdie in golf ; birdie in golf ; what is an eagle in golf ; what is a bogey in golf => In golf, par is the expected number of strokes for a hole. A birdie is one under par, an eagle two under, an albatross three under, and a hole in one is an ace. A bogey is one over par, and a double bogey two over.
how many sets in tennis ; how does tennis scoring work => Tennis points go 15, 30, 40, then game (with "deuce" at 40–40, where you must win by two). Six games (winning by two, or a tiebreak at 6–6) win a set. Most matches are best of three sets; men's Grand Slam matches are best of five.
what is a strike in bowling ; strike in bowling ; what is a spare in bowling => In bowling, a strike is knocking down all 10 pins with your first ball in a frame; it scores 10 plus your next two balls. A spare is knocking all 10 down with two balls; it scores 10 plus your next ball. A perfect game is 300: twelve strikes in a row.
what is a home run ; home run => In baseball, a home run is a hit that lets the batter circle all the bases and score, usually by hitting the ball over the outfield fence. A grand slam is a home run with the bases loaded, scoring four runs.
`;


// Ari matches knowledge by words, not whole sentences (shared/offlineAi/facts.ts): each key is groups of words that
// must all be in the question, "a|b" meaning either. So a key is the name plus one asking word, and a long or
// unusual name works on its own too ("axolotl").
export const ASK_ANIMAL = "what|tell|facts|fact|eat|eats|live|lives|about|describe|know|weigh|big|kind";
export const ASK_FOOD = "what|tell|made|ingredients|ingredient|about|describe|kind|whats";
export const ASK_JOB = "do|does|become|job|career|what|tell|about|duties|whats";
export const keysFor = (n: string, ask: string) => { const w = n.replace(/[’']s\b/g, "").replace(/[^a-z0-9' -]/gi, " ").replace(/-/g, " ").trim().toLowerCase().replace(/\s+/g, " "); return [`${w} ${ask}`, ...(w.includes(" ") || w.length >= 7 ? [w] : [])]; };
export const names = (name: string, alts: string) => [name, ...alts.split(",").map((x) => x.trim()).filter(Boolean)];

/** The Q&A lines for batch 3. */
export function batch3Lines(): string {
  const out: string[] = [];
  for (const [name, alts, answer] of ANIMALS) out.push(`${names(name, alts).flatMap((n) => keysFor(n, ASK_ANIMAL)).join(" ; ")} => ${answer}`);
  for (const [name, alts, answer] of FOODS) out.push(`${names(name, alts).flatMap((n) => keysFor(n, ASK_FOOD)).join(" ; ")} => ${answer}`);
  for (const [name, alts, answer] of JOBS) out.push(`${names(name, alts).flatMap((n) => keysFor(n, ASK_JOB)).join(" ; ")} => ${answer}`);
  // Science, history and sports: each ask boiled down to the words that matter ("what was the french revolution" → "french revolution").
  const STOPW = /^(what|whats|is|are|was|were|a|an|the|how|do|does|did|in|of|to|work|works)$/;
  for (const l of SCIENCE.trim().split("\n").filter((x) => x.includes(" => "))) {
    const [asks, answer] = l.split(" => ");
    const keys = [...new Set(asks.split(" ; ").map((a) => { const w = a.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter((x) => x && !STOPW.test(x)); return w.length === 1 && w[0].length < 7 ? `what|tell|explain|define|about ${w[0]}` : w.join(" "); }).filter(Boolean))];
    out.push(`${keys.join(" ; ")} => ${answer}`);
  }
  return out.join("\n");
}
export const batch3Count = () => ANIMALS.length + FOODS.length + JOBS.length + SCIENCE.trim().split("\n").length;
/** One Q&A line per row: every name's keys, then the answer. */
export const entryLines = (list: string[][], ask: string) => list.map(([name, alts, answer]) => `${names(name, alts).flatMap((n) => keysFor(n, ask)).join(" ; ")} => ${answer}`);
