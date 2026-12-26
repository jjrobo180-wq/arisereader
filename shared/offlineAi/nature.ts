// Arise Offline AI: animals, what they eat, where they live and how big they get (Dec 24, 2026).
// "what do pandas eat", "where do penguins live", "is a whale a mammal", "how big is a moose".
import { findEntity, plainWords, addVocab } from "./fuzzy";

// name | plural | kind of animal | eats | lives | size
const ANIMALS = `
aardvark|aardvarks|mammal|ants and termites|grasslands and savannas of Africa south of the Sahara|about 3–4 ft long plus tail, 110–180 lb
albatross|albatrosses|bird|squid, fish and krill|over the open ocean, nesting on remote islands|wingspan up to about 11 ft (wandering albatross), the largest of any bird
alligator|alligators|reptile|fish, turtles, birds and mammals|freshwater swamps, rivers and lakes of the southeastern US (and China's Yangtze)|males about 11–15 ft, up to 1,000 lb
alpaca|alpacas|mammal|grass and hay|the Andes of South America (raised on farms)|about 3 ft at the shoulder, 100–175 lb
anaconda|anacondas|reptile|fish, birds, capybaras, deer and caimans|swamps and rivers of South America|green anacondas reach about 17–20 ft and 200+ lb, the heaviest snakes
anglerfish|anglerfish|fish|smaller fish lured with a glowing "lure"|the deep sea|most are under 1 ft; some reach about 3 ft
ant|ants|insect|almost anything: seeds, nectar, insects, crumbs|every continent except Antarctica|usually 0.1–1 inch
anteater|anteaters|mammal|ants and termites, up to about 30,000 a day|grasslands and forests of Central and South America|giant anteaters are about 6–7 ft long including the tail
antelope|antelopes|mammal|grass and leaves|grasslands and savannas, mostly in Africa|from about 10 inches (royal antelope) to 6 ft tall (eland)
armadillo|armadillos|mammal|insects, grubs and small animals|the Americas, from the southern US to Argentina|nine-banded armadillos are about 2.5 ft long, 8–17 lb
baboon|baboons|mammal|grass, fruit, seeds, insects and small animals|savannas and hills of Africa and Arabia|about 2–3.5 ft long, 30–80 lb
badger|badgers|mammal|earthworms, insects, small animals and roots|woods and fields of Europe, Asia and North America|about 2–3 ft long, 20–35 lb
bald eagle|bald eagles|bird|mostly fish, also birds and carrion|near lakes, rivers and coasts of North America|wingspan about 6–7.5 ft, 7–14 lb
barracuda|barracudas|fish|other fish|warm oceans worldwide|great barracudas reach about 5–6 ft
bat|bats|mammal|most eat insects; some eat fruit or nectar; three species drink blood|everywhere except the polar regions|from about 1 inch (bumblebee bat) to a 5.5 ft wingspan (flying foxes)
beaver|beavers|mammal|bark, twigs, leaves and water plants|rivers, streams and ponds of North America and Europe|about 3–4 ft long including the tail, 35–65 lb
bee|bees|insect|nectar and pollen|flowery places on every continent except Antarctica|honeybees are about half an inch long
beetle|beetles|insect|plants, wood, dung, other insects, depending on the kind|almost everywhere; there are about 400,000 kinds|from under 1 mm to about 6–7 inches
bison|bison|mammal|grass and sedges|prairies and parks of North America (and Europe's wisent in forests)|about 6 ft at the shoulder, males up to 2,000 lb
black bear|black bears|mammal|berries, nuts, plants, insects, fish and some meat|forests of North America|about 5–6 ft long, 200–600 lb for males
blue jay|blue jays|bird|acorns, seeds, insects and sometimes eggs|forests and towns of eastern and central North America|about 10–12 inches long
whale|whales|mammal|krill, fish and squid, depending on the kind|all the world's oceans|from about 9 ft (dwarf sperm whale) to about 100 ft (blue whale)
blue whale|blue whales|mammal|krill, up to about 4 tons a day|all the world's oceans|up to about 100 ft and 150+ tons, the largest animal ever
boa constrictor|boa constrictors|reptile|rodents, birds, lizards and other small animals|tropical forests of Central and South America|usually 6–10 ft long
bobcat|bobcats|mammal|rabbits, rodents and birds|forests, deserts and swamps of North America|about 2–3 ft long, 15–35 lb
brown bear|brown bears|mammal|grass, roots, berries, fish (salmon) and meat|forests and mountains of North America, Europe and Asia|up to about 8 ft standing and 600–1,500 lb (Kodiak bears are biggest)
buffalo (African)|African buffalo|mammal|grass|savannas and swamps of Africa|about 5 ft at the shoulder, up to about 1,900 lb
bull shark|bull sharks|fish|fish, dolphins, turtles and birds|warm coasts, and even rivers and lakes (they can live in fresh water)|about 7–11 ft long
butterfly|butterflies|insect|nectar as adults; caterpillars eat leaves|meadows, gardens and forests on every continent except Antarctica|wingspans from about half an inch to 11 inches
camel|camels|mammal|desert plants, grass and thorny shrubs|deserts of North Africa, the Middle East and Central Asia (Bactrian camels in Mongolia and China)|about 6–7 ft at the hump, 900–1,600 lb
capybara|capybaras|mammal|grass and water plants|wetlands and rivers of South America|about 4 ft long, 75–150 lb, the largest rodent
caribou|caribou|mammal|lichens, grass and leaves|the Arctic tundra and northern forests (called reindeer in Europe)|about 4 ft at the shoulder, 200–400 lb
cardinal|cardinals|bird|seeds, fruit and insects|woodlands, gardens and towns of eastern North America|about 8–9 inches long
cat (house)|cats|mammal|meat (they're obligate carnivores)|homes all over the world|usually 8–11 lb
caterpillar|caterpillars|insect (a butterfly or moth larva)|leaves|wherever its food plants grow|from a few millimeters to about 5 inches
catfish|catfish|fish|almost anything: insects, fish, plants and dead animals|rivers and lakes worldwide|most are small; wels and Mekong giant catfish can top 9 ft
centipede|centipedes|arthropod (myriapod)|insects, spiders and worms|damp places under logs, rocks and leaves worldwide|usually 1–4 inches; the giant centipede reaches about 12 inches
chameleon|chameleons|reptile|insects|forests and savannas of Africa, Madagascar and southern Europe and Asia|from under an inch to about 2 ft
cheetah|cheetahs|mammal|gazelles, impalas and other small antelopes|savannas of Africa, with a few in Iran|about 4 ft long plus tail, 75–140 lb
chicken|chickens|bird|seeds, grain, insects and kitchen scraps|farms worldwide (descended from Asia's red junglefowl)|usually 4–8 lb
chimpanzee|chimpanzees|mammal (ape)|fruit, leaves, insects and sometimes meat|forests and savannas of central and West Africa|about 3–5.5 ft standing, 70–130 lb
chinchilla|chinchillas|mammal|grass, seeds and plants|the Andes mountains of South America|about 10–14 inches plus tail, 1–2 lb
chipmunk|chipmunks|mammal|nuts, seeds, berries and insects|forests of North America (and one kind in Asia)|about 8–10 inches including the tail
clownfish|clownfish|fish|algae, plankton and small crustaceans|coral reefs of the Indian and Pacific Oceans, living in sea anemones|about 3–4 inches
cobra|cobras|reptile|rodents, frogs, birds and other snakes|Africa and southern Asia|king cobras reach about 13–18 ft, the longest venomous snake
cockroach|cockroaches|insect|almost anything, including crumbs, paper and glue|warm places worldwide, often in buildings|usually 0.5–2 inches
condor|condors|bird|carrion (dead animals)|mountains of western South America (Andean) and California (California condor)|wingspan about 9.5–10.5 ft
coral|corals|cnidarian (animal)|plankton, and sugars from algae living in them|warm, shallow, clear seas (reefs); some in the deep sea|individual polyps are tiny; reefs can stretch for miles
cougar|cougars|mammal|deer and smaller animals|mountains and forests from Canada to South America (also called mountain lion, puma)|about 6–8 ft long including the tail, 75–220 lb
cow|cows|mammal|grass and hay|farms worldwide|about 1,000–1,800 lb
coyote|coyotes|mammal|rodents, rabbits, fruit and almost anything|all over North and Central America, even cities|about 3–4.5 ft long including tail, 20–50 lb
crab|crabs|crustacean|algae, worms, clams and dead animals|oceans, shores and some fresh water worldwide|from tiny pea crabs to Japanese spider crabs with a 12 ft leg span
crane|cranes|bird|seeds, roots, insects, frogs and small animals|wetlands and grasslands on every continent except South America and Antarctica|up to about 5 ft tall (sarus crane)
crocodile|crocodiles|reptile|fish, birds and mammals|rivers, lakes and coasts in the tropics of Africa, Asia, Australia and the Americas|saltwater crocodiles reach about 17–20 ft and 2,000+ lb
crow|crows|bird|almost anything: seeds, insects, small animals and garbage|nearly worldwide, often near people|about 16–21 inches long
deer|deer|mammal|grass, leaves, twigs, acorns and fruit|forests and fields on every continent except Australia and Antarctica (introduced there)|white-tailed deer are about 3 ft at the shoulder, 100–300 lb
dingo|dingoes|mammal|kangaroos, rabbits, rodents and birds|Australia|about 4 ft long including tail, 30–45 lb
dog|dogs|mammal|meat and many other foods (they're omnivores)|homes all over the world|from about 2 lb (Chihuahua) to 200+ lb (mastiffs)
dolphin|dolphins|mammal|fish and squid|oceans worldwide, and a few rivers|bottlenose dolphins are about 8–13 ft; orcas are the largest dolphins
donkey|donkeys|mammal|grass, hay and shrubs|farms and dry lands worldwide (wild ancestors from Africa)|about 3–5 ft at the shoulder, 180–1,000 lb
dragonfly|dragonflies|insect|mosquitoes, flies and other flying insects|near ponds, lakes and streams worldwide|usually 1–4 inches long
duck|ducks|bird|water plants, seeds, insects and small fish|ponds, lakes, rivers and wetlands worldwide|mallards are about 2 ft long, 2–3 lb
dugong|dugongs|mammal|seagrass|warm coastal waters of the Indian and western Pacific Oceans|about 8–10 ft, 500–900 lb
eagle|eagles|bird|fish, mammals, birds and reptiles|every continent except Antarctica|wingspans of about 6–8 ft for the largest
earthworm|earthworms|annelid (worm)|soil and rotting plants|moist soil worldwide|usually a few inches; some giant earthworms exceed 6 ft
eel|eels|fish|fish, crustaceans and worms|rivers and oceans worldwide (European and American eels spawn in the Sargasso Sea)|most are 1–4 ft; moray eels up to about 13 ft
elephant|elephants|mammal|grass, leaves, bark and fruit, up to about 300 lb a day|savannas and forests of Africa and Asia|African bush elephants are up to about 13 ft tall and 13,000 lb
elk|elk|mammal|grass, leaves and bark|forests and mountains of North America and Asia|about 5 ft at the shoulder, 500–1,000 lb
emu|emus|bird|plants, seeds, fruit and insects|Australia|about 5–6.5 ft tall, 66–100 lb; it can't fly
falcon|falcons|bird|birds, small mammals and insects|every continent except Antarctica|peregrine falcons are about 1.5 ft long and dive at over 200 mph
ferret|ferrets|mammal|meat|homes (pets); their wild relative is the European polecat|about 1.5–2 ft long including tail, 1–4 lb
firefly|fireflies|insect (a beetle)|larvae eat snails and worms; many adults barely eat|warm, damp fields and woods worldwide|about half an inch to 1 inch
flamingo|flamingos|bird|shrimp, algae and tiny animals filtered from water|salty lakes and lagoons in Africa, the Americas, Asia and Europe|about 3–5 ft tall
fly|flies|insect|sugary liquids, rotting food and other matter|almost everywhere|house flies are about a quarter inch
fox|foxes|mammal|rodents, rabbits, birds, insects, fruit and scraps|forests, fields and cities across the Northern Hemisphere and beyond|red foxes are about 3 ft long including tail, 8–15 lb
frog|frogs|amphibian|insects, worms and other small animals|ponds, wetlands and rainforests on every continent except Antarctica|from under half an inch to about 13 inches (goliath frog)
gazelle|gazelles|mammal|grass and leaves|savannas and deserts of Africa and Asia|about 2–3.5 ft at the shoulder, 30–160 lb
gecko|geckos|reptile|insects|warm places worldwide, including houses|most are 1–6 inches; tokay geckos up to about 1 ft
gerbil|gerbils|mammal|seeds, grains and plants|deserts of Africa and Asia (pets elsewhere)|about 4 inches plus tail
gila monster|gila monsters|reptile|eggs, baby birds and small mammals|deserts of the southwestern US and Mexico|about 1.5–2 ft long; it's venomous
giraffe|giraffes|mammal|acacia and other tree leaves|savannas of Africa|up to about 18 ft tall, the tallest animal
goat|goats|mammal|grass, leaves, shrubs and twigs|farms and mountains worldwide|about 45–300 lb, depending on the breed
goldfish|goldfish|fish|flakes, plants, insects and small animals|ponds and aquariums (wild relatives from East Asia)|usually 1–8 inches; they can grow over 1 ft in ponds
goose|geese|bird|grass, grain and water plants|lakes, rivers and fields, mostly in the Northern Hemisphere|Canada geese are about 2.5–3.5 ft long, 7–14 lb
gorilla|gorillas|mammal (ape)|leaves, stems, fruit and some insects|rainforests of central Africa|males about 5.5 ft standing and 300–500 lb, the largest primate
grasshopper|grasshoppers|insect|grass and leaves|grasslands and fields worldwide|usually 1–3 inches
great white shark|great white sharks|fish|seals, sea lions, fish and dolphins|cool coastal ocean waters worldwide|about 11–20 ft, up to about 5,000 lb
grizzly bear|grizzly bears|mammal|roots, berries, fish, insects and meat|western Canada, Alaska and parts of the northwestern US|about 6.5 ft standing, males 400–800 lb
groundhog|groundhogs|mammal|grass, clover, plants and fruit|fields and woods of North America|about 1.5–2 ft long plus tail, 5–12 lb
guinea pig|guinea pigs|mammal|hay, vegetables and pellets with vitamin C|homes (pets); first kept in the Andes|about 8–10 inches, 1.5–2.5 lb
hammerhead shark|hammerhead sharks|fish|fish, squid and stingrays|warm coastal waters worldwide|great hammerheads reach about 13–20 ft
hamster|hamsters|mammal|seeds, grains, vegetables and insects|homes (pets); wild ones in dry parts of Europe and Asia|about 2–7 inches
hawk|hawks|bird|rodents, rabbits, snakes and birds|almost everywhere|red-tailed hawks are about 1.5–2 ft long with a 4 ft wingspan
hedgehog|hedgehogs|mammal|insects, worms, snails and slugs|gardens, hedges and woods of Europe, Asia and Africa|about 6–12 inches long, 1–2.5 lb
heron|herons|bird|fish, frogs and insects|wetlands, rivers and coasts worldwide|great blue herons are about 3.5–4.5 ft tall
hippopotamus|hippos|mammal|grass, up to about 80 lb a night|rivers and lakes of Africa south of the Sahara|about 10–16 ft long, 3,000–9,900 lb
honey badger|honey badgers|mammal|snakes, rodents, insects, honey and bee larvae|Africa, the Middle East and India|about 2–3 ft long, 20–35 lb
horse|horses|mammal|grass and hay|farms and ranches worldwide|about 4.5–6 ft at the shoulder, 800–2,200 lb
hummingbird|hummingbirds|bird|flower nectar and tiny insects|the Americas|from about 2 inches (bee hummingbird, the smallest bird) to about 9 inches
hyena|hyenas|mammal|hunted prey and carrion|savannas and deserts of Africa and southwest Asia|spotted hyenas are about 4–5.5 ft long, 90–190 lb
iguana|iguanas|reptile|leaves, flowers and fruit|tropical forests of Central and South America and the Caribbean|green iguanas reach about 5–6.5 ft including the tail
impala|impalas|mammal|grass and leaves|savannas of eastern and southern Africa|about 3 ft at the shoulder, 90–150 lb
jackal|jackals|mammal|small animals, carrion and fruit|Africa, southern Asia and southeastern Europe|about 2.5–3.5 ft long, 15–35 lb
jaguar|jaguars|mammal|deer, capybaras, caimans, turtles and fish|rainforests and wetlands of Central and South America|about 5–6 ft long plus tail, 100–250 lb, the largest cat in the Americas
jellyfish|jellyfish|cnidarian|plankton, fish eggs and small fish|oceans worldwide|from tiny to lion's mane jellyfish with tentacles over 100 ft
kangaroo|kangaroos|mammal (marsupial)|grass and leaves|grasslands and open forests of Australia|red kangaroos stand about 5–6 ft, males up to 200 lb
kingfisher|kingfishers|bird|fish, insects and frogs|rivers and forests worldwide|common kingfishers are about 6–7 inches
koala|koalas|mammal (marsupial)|eucalyptus leaves|eucalyptus forests of eastern Australia|about 2–3 ft, 9–30 lb
komodo dragon|komodo dragons|reptile|deer, pigs, water buffalo and carrion|a few Indonesian islands, including Komodo|up to about 10 ft and 150–300 lb, the largest lizard
ladybug|ladybugs|insect (a beetle)|aphids and other small insects|gardens and fields worldwide|about a quarter inch
lemur|lemurs|mammal (primate)|fruit, leaves, flowers and insects|Madagascar only|from about 1 oz (mouse lemur) to about 20 lb (indri)
leopard|leopards|mammal|antelope, monkeys, birds and almost any animal|Africa and Asia, from rainforests to deserts|about 3–6 ft long plus tail, 60–200 lb
lion|lions|mammal|zebras, wildebeest, buffalo and antelope|savannas of Africa, and India's Gir Forest|males about 6–7 ft long plus tail, 330–550 lb
lizard|lizards|reptile|mostly insects; some eat plants|warm places on every continent except Antarctica|from under an inch to about 10 ft (komodo dragon)
llama|llamas|mammal|grass and hay|the Andes of South America (raised on farms)|about 5.5–6 ft tall at the head, 280–450 lb
lobster|lobsters|crustacean|fish, crabs, clams and sea urchins|rocky ocean floors in cold and warm seas|American lobsters are usually 1–2 ft; the record was about 44 lb
lynx|lynxes|mammal|snowshoe hares, rabbits and rodents|northern forests of North America, Europe and Asia|about 2.5–4 ft long, 18–65 lb
macaw|macaws|bird|nuts, seeds, fruit and clay|rainforests of Central and South America|up to about 3.5 ft long including the tail (hyacinth macaw)
manatee|manatees|mammal|sea grass and water plants|warm coastal waters and rivers of the Americas and West Africa|about 10–13 ft, 800–1,200 lb
manta ray|manta rays|fish|plankton|warm oceans worldwide|wingspans up to about 23 ft
meerkat|meerkats|mammal|insects, scorpions, lizards and eggs|deserts and grasslands of southern Africa|about 1 ft tall standing, 1.5–2 lb
mole|moles|mammal|earthworms and insects|underground in fields and woods of Europe, Asia and North America|about 5–7 inches long
monarch butterfly|monarch butterflies|insect|nectar; caterpillars eat only milkweed|North America; eastern monarchs fly up to about 3,000 miles to Mexico each fall|wingspan about 4 inches
mongoose|mongooses|mammal|insects, snakes, rodents, eggs and fruit|Africa, southern Asia and southern Europe|about 1–4 ft long including tail
moose|moose|mammal|leaves, twigs, bark and water plants|northern forests of North America, Europe and Asia|about 6–7 ft at the shoulder, males up to 1,500 lb, the largest deer
mosquito|mosquitoes|insect|females drink blood to make eggs; males drink nectar|everywhere except Antarctica, near still water|about a quarter inch
moth|moths|insect|nectar (many adults don't eat at all); caterpillars eat leaves|almost everywhere|wingspans from a few millimeters to about 12 inches
mountain goat|mountain goats|mammal|grass, mosses and shrubs|steep, rocky mountains of western North America|about 3–3.5 ft at the shoulder, 100–300 lb
mouse|mice|mammal|seeds, grains, fruit and insects|nearly everywhere, including houses|about 3–4 inches plus tail
narwhal|narwhals|mammal|fish, squid and shrimp|Arctic waters around Canada, Greenland and Russia|about 13–18 ft plus a tusk up to about 10 ft
newt|newts|amphibian|insects, worms and tadpoles|ponds and damp woods of North America, Europe and Asia|usually 3–6 inches
octopus|octopuses|mollusk|crabs, clams, shrimp and fish|oceans worldwide|giant Pacific octopuses reach about 16 ft across, 30–110 lb
opossum|opossums|mammal (marsupial)|almost anything: insects, fruit, eggs, carrion and garbage|North and South America (the Virginia opossum is the only marsupial north of Mexico)|about 2–3 ft long including tail, 4–14 lb
orangutan|orangutans|mammal (ape)|fruit, leaves, bark and insects|rainforests of Borneo and Sumatra|males about 4.5 ft standing, 110–200 lb
orca|orcas|mammal (a dolphin)|fish, seals, sea lions, penguins and other whales|all oceans, especially cold ones|about 20–26 ft, up to about 6 tons
ostrich|ostriches|bird|plants, seeds and insects|savannas and deserts of Africa|up to about 9 ft tall and 300 lb, the largest bird; it can't fly
otter|otters|mammal|fish, crabs, frogs and shellfish|rivers, lakes and coasts on every continent except Australia and Antarctica|river otters are about 3–4 ft long, 10–30 lb; sea otters up to 100 lb
owl|owls|bird|rodents, insects, birds and fish|every continent except Antarctica|from about 5 inches (elf owl) to about 2.5 ft (Eurasian eagle-owl)
ox|oxen|mammal|grass and hay|farms worldwide|about 1,000–2,000 lb
panda|pandas|mammal|bamboo, about 26–84 lb a day|mountain forests of central China|about 4–5 ft long, 220–330 lb
panther (black)|black panthers|mammal|deer, monkeys and other prey|a black panther is a black leopard (Africa, Asia) or jaguar (Americas)|same as a leopard or jaguar
parrot|parrots|bird|seeds, nuts, fruit and flowers|warm places in South America, Africa, Asia and Australia|from about 3.5 inches to 3.5 ft
peacock|peafowl|bird|seeds, insects, plants and small reptiles|forests of India and Sri Lanka (and parks worldwide)|males about 7 ft long including the train
pelican|pelicans|bird|fish|coasts, lakes and rivers on every continent except Antarctica|wingspan up to about 10 ft
penguin|penguins|bird|fish, squid and krill|the Southern Hemisphere, from Antarctica to the Galápagos|from about 1 ft (little penguin) to about 4 ft and 90 lb (emperor penguin)
pig|pigs|mammal|grain, vegetables and almost anything|farms worldwide|domestic pigs are often 300–700 lb when grown
pigeon|pigeons|bird|seeds, grain and food scraps|cities and cliffs worldwide|about 11–14 inches long
piranha|piranhas|fish|fish, insects, seeds and dead animals|rivers of South America|usually 6–10 inches; some reach about 1.5 ft
platypus|platypuses|mammal (a monotreme)|worms, insect larvae and shrimp|streams and rivers of eastern Australia and Tasmania|about 1.5–2 ft long, 1.5–5 lb
polar bear|polar bears|mammal|seals, mostly ringed and bearded seals|the Arctic sea ice and coasts|males about 8–10 ft standing, 775–1,500 lb, the largest land carnivore
porcupine|porcupines|mammal|bark, twigs, leaves and plants|forests of North America, Asia, Africa and Europe|about 2–3 ft long, 12–35 lb
prairie dog|prairie dogs|mammal|grass and seeds|grasslands of the western US, Canada and Mexico|about 12–16 inches, 1–3 lb
praying mantis|praying mantises|insect|insects, and sometimes small frogs, lizards or birds|warm places worldwide|usually 2–6 inches
puffin|puffins|bird|small fish like sand eels|North Atlantic coasts and cliffs (and North Pacific)|Atlantic puffins are about 10 inches long
python|pythons|reptile|mammals and birds|Africa, Asia and Australia|reticulated pythons reach over 20 ft, the longest snakes
quail|quail|bird|seeds and insects|grasslands and farmland worldwide|about 4–12 inches long
rabbit|rabbits|mammal|grass, clover, vegetables and hay|meadows, woods and deserts worldwide (pets too)|usually 2–6 lb; some breeds reach 15+ lb
raccoon|raccoons|mammal|almost anything: fruit, nuts, crayfish, frogs, eggs and garbage|forests and cities of North America (introduced in Europe and Japan)|about 2–3 ft long including tail, 10–30 lb
rat|rats|mammal|almost anything|nearly everywhere people live|brown rats are about 9–11 inches plus tail
rattlesnake|rattlesnakes|reptile|rodents, rabbits, lizards and birds|the Americas, from Canada to Argentina|usually 1.5–6 ft; eastern diamondbacks up to about 8 ft
raven|ravens|bird|carrion, small animals, insects, seeds and garbage|across the Northern Hemisphere|about 2 ft long with a 4 ft wingspan, the largest songbird
reindeer|reindeer|mammal|lichens, moss, grass and leaves|the Arctic and northern forests of Europe, Asia and North America (caribou)|about 3–4.5 ft at the shoulder, 175–400 lb
rhinoceros|rhinos|mammal|grass, leaves, shoots and fruit|Africa and southern Asia|white rhinos are about 6 ft tall and up to 5,000+ lb
robin|robins|bird|earthworms, insects and berries|lawns, woods and gardens of North America (American robin)|about 8–11 inches long
salamander|salamanders|amphibian|insects, worms and slugs|damp forests and streams, mostly in the Northern Hemisphere|most are 4–8 inches; Chinese giant salamanders reach about 6 ft
salmon|salmon|fish|insects as young, then fish, squid and shrimp at sea|the North Atlantic and North Pacific, returning to rivers to spawn|usually 2–3 ft; chinook salmon up to about 5 ft
scorpion|scorpions|arachnid|insects, spiders and small animals|deserts and warm places worldwide|usually 1–4 inches; some reach about 8 inches
sea lion|sea lions|mammal|fish and squid|coasts of the Pacific and the Southern Hemisphere|males about 7–8 ft, 600–1,000 lb
sea turtle|sea turtles|reptile|jellyfish, sea grass, sponges or crabs, depending on the kind|warm oceans worldwide; females come ashore to lay eggs|from about 2 ft to about 6 ft and 1,500+ lb (leatherback)
seahorse|seahorses|fish|tiny shrimp and plankton|shallow warm seas, among sea grass and coral|usually 0.6–14 inches; males carry the babies
seal|seals|mammal|fish, squid and shellfish|cold coasts and ice, mostly near the poles|from about 4 ft (ringed seal) to about 20 ft (elephant seal)
shark|sharks|fish|fish, seals, plankton and more, depending on the kind|oceans worldwide|from about 8 inches (dwarf lanternshark) to about 40 ft (whale shark)
sheep|sheep|mammal|grass and hay|farms and hills worldwide|usually 100–350 lb
shrimp|shrimp|crustacean|algae, plankton and dead plants and animals|oceans and fresh water worldwide|usually 1–8 inches
skunk|skunks|mammal|insects, grubs, small animals, fruit and plants|the Americas|about 1.5–2.5 ft long including tail, 6–14 lb
sloth|sloths|mammal|leaves, buds and fruit|rainforests of Central and South America|about 2–2.5 ft long, 8–17 lb
slug|slugs|mollusk|plants, fungi and rotting matter|damp places worldwide|usually 1–4 inches; some reach 10 inches
snail|snails|mollusk|plants, algae and rotting matter|gardens, ponds and oceans worldwide|from tiny to about 1 ft (giant African land snail shells reach about 8 inches)
snake|snakes|reptile|meat: rodents, eggs, birds, frogs, fish, insects|every continent except Antarctica|from about 4 inches to over 20 ft
snow leopard|snow leopards|mammal|wild sheep and goats|high mountains of Central Asia|about 3–4.5 ft long plus a long tail, 60–120 lb
sparrow|sparrows|bird|seeds and insects|nearly worldwide, often near people|about 5–7 inches long
spider|spiders|arachnid|insects and other small animals|everywhere except Antarctica|from tiny to a 1 ft leg span (goliath birdeater)
squid|squid|mollusk|fish, shrimp and other squid|oceans worldwide|most are 1–2 ft; giant and colossal squid can reach about 40–45 ft
squirrel|squirrels|mammal|nuts, seeds, fruit and buds|forests, parks and cities on every continent except Australia and Antarctica|gray squirrels are about 1.5 ft including tail, about 1–1.5 lb
starfish (sea star)|sea stars|echinoderm|clams, mussels, oysters and snails|oceans worldwide, from shores to the deep sea|usually 5–10 inches across
stingray|stingrays|fish|clams, shrimp, crabs and worms|warm coastal waters and some rivers worldwide|from about 1 ft to about 6.5 ft across
stork|storks|bird|frogs, fish, insects and small animals|wetlands and fields in Europe, Africa, Asia and the Americas|white storks are about 3.5 ft tall
swan|swans|bird|water plants and some insects|lakes and rivers in cool regions worldwide|mute swans are about 5 ft long with a 7 ft wingspan, up to about 30 lb
tapir|tapirs|mammal|leaves, fruit and water plants|forests of Central and South America and Southeast Asia|about 6–8 ft long, 330–800 lb
tarantula|tarantulas|arachnid|insects, and sometimes frogs and mice|warm, dry places in the Americas, Africa, Asia and Australia|leg spans of about 4–11 inches
Tasmanian devil|Tasmanian devils|mammal (marsupial)|carrion and small animals|the island of Tasmania, Australia|about 2–2.5 ft long, 9–26 lb
termite|termites|insect|wood, leaves and grass|warm places worldwide|usually about a quarter inch; queens are much bigger
tiger|tigers|mammal|deer, wild pigs and buffalo|forests and grasslands of Asia, from India to Siberia|males about 9–10 ft long including tail, 400–670 lb, the largest cat
toad|toads|amphibian|insects, slugs and worms|gardens, fields and forests on every continent except Antarctica|usually 2–6 inches; cane toads up to 9 inches
toucan|toucans|bird|fruit, insects, eggs and small lizards|rainforests of Central and South America|toco toucans are about 2 ft long with a 7.5 inch bill
tortoise|tortoises|reptile|grass, leaves, flowers and fruit|deserts, grasslands and islands worldwide|from about 4 inches to over 4 ft and 500+ lb (Galápagos and Aldabra giant tortoises)
trout|trout|fish|insects, worms and small fish|cool, clear streams and lakes, mostly in the Northern Hemisphere|usually 1–2 ft
turkey|turkeys|bird|seeds, nuts, berries and insects|forests and fields of North America (and farms worldwide)|wild males about 3.5–4 ft long, 11–24 lb
turtle|turtles|reptile|plants, insects, fish and worms|ponds, rivers and oceans worldwide|from about 4 inches to over 6 ft (leatherback sea turtle)
vulture|vultures|bird|carrion (dead animals)|every continent except Australia and Antarctica|wingspans up to about 10 ft
walrus|walruses|mammal|clams and other shellfish from the sea floor|the Arctic Ocean and nearby seas|males about 10–12 ft and 2,000–4,000 lb, with tusks up to 3 ft
warthog|warthogs|mammal|grass, roots, bulbs and sometimes small animals|savannas of Africa|about 3–5 ft long, 110–330 lb
wasp|wasps|insect|insects and spiders (for their young); nectar and sugar for adults|almost everywhere|usually half an inch to 1.5 inches
weasel|weasels|mammal|mice, voles, rabbits and birds|North America, Europe, Asia and North Africa|least weasels are about 6–10 inches, the smallest carnivores
whale shark|whale sharks|fish|plankton and small fish|warm oceans worldwide|up to about 40 ft, the largest fish
wildebeest|wildebeest|mammal|grass|savannas of eastern and southern Africa|about 4–5 ft at the shoulder, 330–600 lb
wolf|wolves|mammal|deer, elk, moose, bison and smaller animals|forests, tundra and mountains of North America, Europe and Asia|gray wolves are about 4.5–6.5 ft long including tail, 60–145 lb
wolverine|wolverines|mammal|carrion, rodents and sometimes deer|cold northern forests and tundra|about 2.5–3.5 ft long, 20–40 lb
woodpecker|woodpeckers|bird|insects in tree bark, sap, nuts and fruit|forests on every continent except Australia and Antarctica|from about 3 inches to about 1.5 ft
yak|yaks|mammal|grass, mosses and lichens|the Himalayas and Tibetan Plateau|about 5.5–7 ft at the shoulder, up to about 2,200 lb (wild males)
zebra|zebras|mammal|grass|savannas and grasslands of eastern and southern Africa|about 4–5 ft at the shoulder, 450–990 lb
`.trim().split("\n").map((l) => { const [name, plural, kind, eats, lives, size] = l.split("|"); return { name, plural, kind, eats, lives, size }; });

addVocab(() => ANIMALS);
export const natureCount = () => ANIMALS.length * 4;
const bare = (n: string) => n.replace(/ \(.*\)/, "");

export function natureAnswer(q: string): string | null {
  const t = plainWords(q).join(" ");
  if (/\bhow long\b.*\blive\b|\blifespan\b|\bhow old\b/.test(t)) return null;
  // Food questions about the animal, not questions about what it eats: "how long to cook chicken", "can dogs eat
  // grapes" (whether a food is safe for a pet), "is turkey healthy", "chicken recipes".
  if (/\b(cook|cooks|cooking|cooked|bake|baked|roast|roasted|grill|grilled|fry|fried|boil|boiled|smoke|smoked|thaw|defrost|marinate|recipe|recipes|oven|temperature|temp|internal|done|calories|protein|healthy|serve|leftovers?|fridge|freezer|raw|undercooked)\b/.test(t)) return null;
  if (/\b(can|could|should|is it (?:ok|okay|safe|bad)(?: for)?|are|is) (?:my )?(?:a |an |the )?\w+ (?:eat|have|drink)\b|\b(safe|toxic|poisonous|bad|ok|okay) for (?:my )?\w+\b/.test(t)) return null;
  if (!/\b(eat|eats|food|diet|feed on|live|lives|habitat|found|mammal|reptile|bird|fish|insect|amphibian|kind of animal|type of animal|big|large|tall|long|heavy|weigh|size)\b/.test(t)) return null;
  const a = findEntity(q, ANIMALS, (x) => [x.name, x.plural, bare(x.name), x.name.replace(/ \((.*)\)/, " $1"), ...(/\((.*)\)/.exec(x.name) ? [/\((.*)\)/.exec(x.name)![1]] : [])].filter((n) => n.length >= 3), 7);
  if (!a) return null;
  const P = bare(a.plural)[0].toUpperCase() + bare(a.plural).slice(1);
  if (/\b(eat|eats|food|diet|feed on|feed)\b/.test(t)) return `${P} eat ${a.eats}.`;
  if (/\b(live|lives|habitat|found)\b/.test(t)) return `${P} live in ${a.lives}.`;
  const isQ = /\bis (?:a |an |the )?.+ (?:a |an )?(mammal|reptile|bird|fish|insect|amphibian)\b/.exec(t);
  if (isQ || /\b(kind|type) of animal\b/.test(t)) {
    const yes = isQ ? a.kind.startsWith(isQ[1]) || (isQ[1] === "mammal" && /mammal/.test(a.kind)) : true;
    return isQ ? `${yes ? "Yes" : "No"}: the ${bare(a.name)} is ${/^[aeiou]/.test(a.kind) ? "an" : "a"} ${a.kind}.` : `The ${bare(a.name)} is ${/^[aeiou]/.test(a.kind) ? "an" : "a"} ${a.kind}.`;
  }
  if (/\b(big|large|tall|long|heavy|weigh|weight|size)\b/.test(t)) return `Size of the ${bare(a.name)}: ${a.size}.`;
  return null;
}
