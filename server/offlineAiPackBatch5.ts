// Knowledge batch 5 for Arise Offline AI (Dec 24, 2026), sent from the server: dog and cat breeds, dinosaurs, myths,
// organs, plants, gems, and tech and money terms the app didn't answer. Same format as batches 3 and 4.
import { entryLines, rows } from "./offlineAiPackBatch3";

export const DOGS = rows(`
golden retriever||The golden retriever is a friendly, gentle Scottish breed, originally bred to retrieve birds for hunters. Goldens are eager to please, great with families and common as guide and therapy dogs. They shed a lot and need daily exercise. They usually live 10 to 12 years.
labrador retriever|labrador|The Labrador retriever is one of the most popular dog breeds in the US and around the world. Labs are outgoing, loyal and easy to train, love water and fetch, and come in black, yellow and chocolate. They need lots of exercise and usually live 10 to 12 years.
german shepherd|german shepherd dog,alsatian|The German shepherd is a smart, loyal, confident working breed, used by police and the military and as service dogs. They need lots of exercise, training and things to do, and they shed heavily. They usually live 9 to 13 years.
poodle||Poodles come in standard, miniature and toy sizes. They're among the smartest breeds, originally water retrievers from Germany (the fancy clip protected joints in cold water). Their curly coat sheds little but needs regular grooming.
bulldog|english bulldog|The English bulldog is a calm, friendly, stubborn breed with a wrinkled face and pushed-in nose. Because of their short snout they can have breathing trouble and overheat easily, so they need care in hot weather.
beagle||Beagles are small, merry hound dogs with an amazing sense of smell, used by airport security to sniff out food. They're friendly and great with kids but can be stubborn, follow their noses and howl ("bay").
chihuahua||The Chihuahua, named after a state in Mexico, is the smallest dog breed, usually under 3 kg (6 lb). They're loyal, bold and often attach strongly to one person, and they can live 14 to 16 years or more.
dachshund|wiener dog,doxie|The dachshund ("badger dog" in German) has a long body and short legs, bred to dig after badgers. They're brave, curious and stubborn. Their long backs make them prone to spine problems, so avoid lots of jumping.
husky|siberian husky|The Siberian husky is a medium sled dog from northeast Asia, with a thick coat and often blue or two-colored eyes. Huskies are friendly, energetic and vocal, love to run and are known escape artists.
corgi|pembroke welsh corgi,welsh corgi|The Pembroke Welsh corgi is a short-legged herding dog from Wales, famously loved by Queen Elizabeth II. Corgis are smart, alert and affectionate, and they still try to herd people by nipping at heels.
pug||Pugs are small, playful companion dogs from China with wrinkled faces and curly tails. They're affectionate and funny but, with their flat faces, can have breathing problems and overheat easily.
rottweiler||The Rottweiler is a powerful German working dog once used to drive cattle and pull carts. Well-trained Rotties are loyal, confident and protective of their families. They need early training and socializing.
boxer dog||The boxer is a playful, energetic German breed, patient with kids and protective of family. Boxers stay puppy-like for years and need lots of exercise.
shih tzu||The Shih Tzu is a small, affectionate lap dog from Tibet and China, bred as a companion for royalty. Its long, silky coat sheds little but needs regular grooming or a short "puppy cut."
great dane||The Great Dane is one of the tallest dog breeds, often over 76 cm (30 in) at the shoulder. Despite their size they're gentle, friendly "gentle giants." Like many giant breeds, they usually live 7 to 10 years.
border collie||The border collie is often called the smartest dog breed. Bred on the border of Scotland and England to herd sheep, they're extremely energetic and need lots of exercise and mental work.
doberman|doberman pinscher|The Doberman pinscher is a sleek, athletic German breed created in the 1890s by a tax collector, Louis Dobermann, for protection. Dobermans are loyal, smart and very trainable.
pit bull|pitbull,american pit bull terrier|"Pit bull" usually refers to the American pit bull terrier and similar breeds. With good training and socializing, many are affectionate, loyal family dogs. They're strong and energetic and need exercise.
yorkshire terrier|yorkie|The Yorkshire terrier is a tiny, feisty terrier from northern England, first bred to catch rats in mills. Yorkies have long, silky coats that shed little, and big personalities.
french bulldog|frenchie|The French bulldog is a small, muscular, affectionate breed with bat-like ears. Frenchies are now among the most popular breeds in the US. Their short snouts mean they can't handle heat or long, hard exercise well.
australian shepherd||The Australian shepherd was actually developed in the western United States to herd livestock. Aussies are smart, energetic and often have striking blue or multi-colored eyes. They need lots of activity.
cocker spaniel||The cocker spaniel is a gentle, cheerful sporting breed with long, silky ears. The American and English cocker spaniels are separate breeds. They need regular grooming and ear cleaning.
bernese mountain dog||The Bernese mountain dog is a large, gentle Swiss farm dog with a tricolor coat (black, white and rust). Berners are calm and affectionate but usually live only 7 to 10 years.
greyhound||The greyhound is the fastest dog breed, reaching about 72 km/h (45 mph). Despite that, retired racing greyhounds are often calm "couch potatoes" who love to nap.
maltese dog||The Maltese is a tiny toy breed with a long, silky white coat, bred as a companion for thousands of years around the Mediterranean. They're playful, gentle and shed little.
`);

export const CATS = rows(`
siamese cat||The Siamese is a sleek cat from Thailand (once Siam) with blue almond-shaped eyes and darker "points" on the face, ears, paws and tail. Siamese are very social and talkative, with loud voices.
persian cat||The Persian cat has a long, thick coat and a flat face. Persians are calm and gentle, enjoy quiet homes, and need daily brushing.
maine coon||The Maine Coon is one of the largest domestic cat breeds, with males often weighing 6 to 8 kg (13 to 18 lb). They have tufted ears, bushy tails and are friendly "gentle giants," Maine's state cat.
ragdoll cat|ragdoll|The Ragdoll is a large, blue-eyed cat named for the way it goes limp when picked up. Ragdolls are calm, affectionate and often follow their people around like dogs.
sphynx cat|sphynx,hairless cat|The Sphynx is a nearly hairless cat breed from Canada. They feel warm and suede-like, are very affectionate and energetic, and need regular baths because skin oils build up without fur to absorb them.
bengal cat||The Bengal is a breed with a spotted or marbled coat like a wild leopard, from crossing domestic cats with Asian leopard cats. Bengals are very active and curious and often love water.
british shorthair||The British Shorthair is a sturdy, round-faced breed with dense fur, best known in "British blue" gray. They're calm, easygoing and independent.
tabby cat|tabby|A tabby isn't a breed but a coat pattern: stripes, swirls, spots or ticked fur, usually with an "M" marking on the forehead. Many breeds and mixed cats are tabbies.
calico cat|calico|A calico cat has a coat of white, orange and black patches. Calico is a color pattern, not a breed, and nearly all calicos are female because the colors are linked to the X chromosome.
scottish fold||The Scottish Fold is known for ears that fold forward, from a natural gene mutation. That same gene affects cartilage throughout the body and can cause painful joint problems.
`);

export const DINOS = rows(`
tyrannosaurus rex|t rex,t-rex,tyrannosaurus|Tyrannosaurus rex lived about 68 to 66 million years ago in western North America. It was up to about 12 m (40 ft) long, weighed around 8 tons, had one of the strongest bites of any land animal, and tiny two-fingered arms.
triceratops||Triceratops was a plant-eating dinosaur with three horns and a large bony frill, living about 68 to 66 million years ago in North America, alongside T. rex. It was about 9 m (30 ft) long.
velociraptor||Velociraptor was a small, feathered meat-eating dinosaur from Mongolia, about the size of a turkey, living about 75 to 71 million years ago. The big "raptors" in Jurassic Park are closer in size to Deinonychus.
stegosaurus||Stegosaurus was a plant-eating dinosaur with two rows of large plates along its back and a spiked tail (the "thagomizer"), living about 155 to 150 million years ago. Its brain was famously small for its size.
brachiosaurus||Brachiosaurus was a giant long-necked plant eater, about 22 m (72 ft) long, whose front legs were longer than its back legs, so it stood like a giraffe. It lived about 154 to 153 million years ago.
pterodactyl|pteranodon,pterosaur|Pterodactyls (pterosaurs) were flying reptiles that lived alongside dinosaurs but weren't dinosaurs. Their wings were skin stretched along a very long fourth finger. Quetzalcoatlus had a wingspan of about 10 to 11 m (33 to 36 ft).
spinosaurus||Spinosaurus was a huge meat-eating dinosaur with a tall sail on its back, possibly longer than T. rex. It lived in North Africa about 100 million years ago and hunted fish, likely spending lots of time in water.
ankylosaurus||Ankylosaurus was a heavily armored plant eater covered in bony plates, with a club at the end of its tail for defense. It lived about 68 to 66 million years ago in North America.
diplodocus||Diplodocus was one of the longest dinosaurs, about 26 m (85 ft), with a very long neck and whip-like tail. It ate plants and lived about 154 to 152 million years ago in North America.
mosasaurus||Mosasaurus was a giant marine reptile, not a dinosaur, that ruled the seas at the end of the Cretaceous. It could reach about 13 to 17 m (43 to 56 ft) and was related to modern monitor lizards and snakes.
dinosaur|dinosaurs|Dinosaurs were reptiles that first appeared about 230 million years ago and dominated land for over 160 million years. A huge asteroid impact 66 million years ago wiped out all except birds, which are living dinosaurs.
`);

export const MYTHS = rows(`
zeus||Zeus is the king of the gods in Greek mythology, god of the sky, thunder and lightning, ruling from Mount Olympus. His Roman name is Jupiter. He's the son of the Titans Cronus and Rhea.
poseidon||Poseidon is the Greek god of the sea, earthquakes and horses, carrying a three-pronged trident. He's a brother of Zeus and Hades. His Roman name is Neptune.
hades||Hades is the Greek god of the underworld and the dead, a brother of Zeus and Poseidon. He took Persephone as his queen. His Roman name is Pluto.
athena||Athena is the Greek goddess of wisdom, warfare strategy and crafts, said to have sprung fully grown from Zeus's head. The city of Athens is named after her, and the owl is her symbol. Her Roman name is Minerva.
apollo god|greek god apollo|Apollo is the Greek god of the sun and light, music, poetry, healing and prophecy, and the twin brother of Artemis. His oracle was at Delphi.
aphrodite||Aphrodite is the Greek goddess of love and beauty, said to have been born from sea foam. Her Roman name is Venus.
hermes||Hermes is the Greek messenger god, with winged sandals, god of travelers, thieves and trade, who guided souls to the underworld. His Roman name is Mercury.
ares||Ares is the Greek god of war, violence and courage, son of Zeus and Hera. His Roman name is Mars.
artemis||Artemis is the Greek goddess of the hunt, the wilderness, the moon and childbirth, and the twin sister of Apollo. Her Roman name is Diana.
hera||Hera is the queen of the Greek gods, wife of Zeus, and goddess of marriage, women and family. Her Roman name is Juno.
thor||Thor is the Norse god of thunder, strength and protection, son of Odin, who wields the hammer Mjölnir. Thursday is named after him.
odin||Odin is the chief god in Norse mythology, god of wisdom, war, poetry and death, who gave up an eye to drink from the well of wisdom. Wednesday ("Woden's day") is named after him.
loki||Loki is a shape-shifting trickster in Norse mythology, sometimes helping the gods and sometimes working against them. Myths say he'll fight against the gods at Ragnarök.
ra god|egyptian god ra,sun god ra|Ra is the ancient Egyptian god of the sun, often shown with a falcon's head topped by a sun disk. Egyptians believed he sailed across the sky by day and through the underworld at night.
anubis||Anubis is the ancient Egyptian god of the dead and mummification, shown with a jackal's head. He was said to weigh the hearts of the dead against the feather of truth.
osiris||Osiris is the ancient Egyptian god of the afterlife, death and rebirth, killed by his brother Set and brought back by his wife Isis. He's usually shown with green skin and wrapped like a mummy.
hercules|heracles|Hercules (Greek Heracles) is a hero of Greek myth, a son of Zeus, famous for his strength and his twelve labors, like slaying the Nemean lion and capturing Cerberus.
`);

export const ORGANS = rows(`
pancreas||The pancreas sits behind the stomach and does two jobs: it makes digestive juices that break down food in the small intestine, and it makes hormones like insulin and glucagon that control blood sugar.
spleen||The spleen, on the upper left side of your belly, filters your blood, removes old red blood cells and helps fight infections. You can live without it, but you're more prone to some infections.
gallbladder|gall bladder|The gallbladder is a small pouch under the liver that stores bile, which helps digest fat. Gallstones can form in it; people can live normally without one.
stomach||The stomach is a muscular bag that churns food and mixes it with acid and enzymes to start breaking down protein, turning it into a thick liquid that moves into the small intestine.
small intestine||The small intestine, about 6 m (20 ft) long, is where most digestion and absorption of nutrients happens. Its walls are covered in tiny finger-like villi that increase the surface area.
large intestine||The large intestine (colon) is about 1.5 m (5 ft) long. It absorbs water and salts from what's left after digestion, holds trillions of helpful bacteria, and forms stool.
brain||The brain controls everything you think, feel and do. It has about 86 billion neurons, weighs about 1.4 kg (3 lb), and uses about 20% of your body's energy even though it's only about 2% of your weight.
thyroid|thyroid gland|The thyroid is a butterfly-shaped gland in the front of your neck. It makes hormones that control your metabolism: how fast your body uses energy, plus your heart rate and body temperature.
skin||The skin is the body's largest organ. It protects you from germs and injury, keeps water in, helps control temperature by sweating, makes vitamin D in sunlight, and lets you feel touch, heat and pain.
bladder||The bladder is a stretchy, balloon-like organ in the lower belly that stores urine from the kidneys until you go to the bathroom. An adult bladder comfortably holds about 400 to 600 ml.
`);

export const PLANTS = rows(`
rose||Roses are flowering shrubs with prickly stems, grown for thousands of years for their beauty and scent. There are over 300 species and thousands of varieties. Red roses traditionally mean love.
tulip||Tulips are spring-flowering bulbs from Central Asia and Turkey, famously grown in the Netherlands. In the 1630s, "tulip mania" made some bulbs cost more than houses.
sunflower||Sunflowers are tall plants native to the Americas that can grow over 3 m (10 ft). Young sunflowers turn to follow the sun across the sky. Their seeds are eaten as snacks and pressed for oil.
daisy||Daisies are simple flowers with white petals around a yellow center. A daisy is actually many tiny flowers in one head. The name comes from "day's eye," because they open in the morning.
lily||Lilies are tall flowering plants grown from bulbs, with large, often fragrant flowers. Many lilies are very toxic to cats, even the pollen.
lavender||Lavender is a fragrant purple-flowered herb from the Mediterranean, used in perfumes, soaps, cooking and relaxing teas and oils. Bees love it.
cactus|cacti|Cacti are plants adapted to dry places, storing water in thick stems. Their spines are modified leaves that protect them and reduce water loss. Nearly all cacti are native to the Americas.
venus flytrap||The Venus flytrap is a meat-eating plant native only to a small area of North and South Carolina. Its leaves snap shut when trigger hairs are touched twice in a row, trapping insects.
bonsai||Bonsai is the Japanese art of growing small trees in containers, shaping them by pruning and wiring to look like full-size trees in miniature. Some bonsai are hundreds of years old.
oak tree|oak|Oak trees are hardwoods that grow acorns. There are about 500 species. They can live hundreds of years, support huge numbers of insects and birds, and their strong wood is used for furniture and barrels.
maple tree|maple|Maple trees are known for their hand-shaped leaves and bright fall colors. Sugar maple sap is boiled down to make maple syrup, about 40 liters of sap for 1 liter of syrup. The maple leaf is on Canada's flag.
pine tree|pine|Pine trees are evergreen conifers with needles in bundles and woody cones. There are over 100 species. Some bristlecone pines are over 4,800 years old.
redwood|sequoia,coast redwood|Coast redwoods in California are the tallest trees on Earth; the tallest, Hyperion, is about 116 m (380 ft). Giant sequoias, their relatives, are the largest trees by volume.
baobab||Baobabs are trees of Africa, Madagascar and Australia with huge, swollen trunks that store water. Some are over 1,000 years old, and their fruit is rich in vitamin C.
`);

export const GEMS = rows(`
diamond||Diamonds are crystals of pure carbon formed under huge heat and pressure deep in the Earth. They're the hardest natural material, used in jewelry and in cutting tools. Diamond is April's birthstone.
ruby||Rubies are red gems, a form of the mineral corundum colored by chromium. They're second only to diamonds in hardness among common gems. Ruby is July's birthstone.
sapphire||Sapphires are gems of the mineral corundum, best known in blue, though they come in many colors (red corundum is ruby). Sapphire is September's birthstone.
emerald||Emeralds are green gems, a variety of the mineral beryl colored by chromium or vanadium. Colombia is famous for them. Emerald is May's birthstone.
amethyst||Amethyst is purple quartz, colored by iron and natural radiation. Its name comes from Greek for "not drunk," as the ancient Greeks thought it prevented drunkenness. It's February's birthstone.
pearl||Pearls are gems made by living oysters and mussels, which coat an irritant with layers of nacre (mother-of-pearl). Most pearls today are cultured on pearl farms. Pearl is a June birthstone.
jade||Jade is a tough green stone, either nephrite or jadeite, carved for thousands of years, especially prized in China and by the Maya and Aztecs.
opal||Opal is a gem made of tiny silica spheres that bend light into flashes of rainbow colors ("play of color"). Australia produces most of the world's opal. It's October's birthstone.
topaz||Topaz is a hard gem that comes in many colors; blue topaz is usually heat-treated, and imperial topaz is golden orange. It's November's birthstone.
turquoise||Turquoise is an opaque blue-green stone made of copper and aluminum, prized for thousands of years in Persia, Egypt and by Native American artists in the Southwest. It's a December birthstone.
`);

const MORE = `
what is wifi ; how does wifi work ; wi fi => Wi-Fi is wireless internet inside a home or building. A router sends and receives data over radio waves (usually 2.4 or 5 GHz, and 6 GHz with Wi-Fi 6E and 7) to your phone and computer, and connects to the internet through your modem.
what is bluetooth ; how does bluetooth work => Bluetooth is short-range wireless that connects devices like headphones, speakers, watches and cars, usually within about 10 m (33 ft). It's named after Harald "Bluetooth," a 10th-century Danish king.
what is 5g => 5G is the fifth generation of cell networks, faster than 4G with less delay. It can carry much more data, which helps crowded places and things like video calls and streaming.
what is javascript => JavaScript is the programming language of the web. It runs in every browser and makes pages interactive. It was created in 1995 by Brendan Eich in about 10 days, and isn't related to Java despite the name.
what is python programming ; what is the python language ; python programming language ; python coding => Python is a popular, beginner-friendly programming language known for readable code. It's used for websites, data science, AI, automation and teaching. It was created by Guido van Rossum and released in 1991, and named after Monty Python.
what is a qr code ; qr code => A QR code is a square barcode that phone cameras can scan to open a link, Wi-Fi details or other info. It was invented in 1994 by Denso Wave in Japan to track car parts. Be careful scanning codes from unknown sources.
what is usb c ; usb c => USB-C is a small, reversible connector used for charging and data on phones, laptops and more. It can carry fast charging, video and data. The European Union requires it on new phones.
what is a router ; router => A router connects your devices to each other and to the internet, sending data to the right device. Most home routers also make your Wi-Fi network.
what is an ip address ; ip address => An IP address is a number that identifies a device on a network or the internet, like a mailing address for data. IPv4 addresses look like 192.168.1.1; newer IPv6 addresses are much longer.
what is the internet ; how does the internet work => The internet is a worldwide network of networks that lets computers share data using common rules (protocols like TCP/IP). It grew from ARPANET in 1969; the World Wide Web, invented by Tim Berners-Lee in 1989, runs on top of it.
what is a mutual fund ; mutual fund => A mutual fund pools money from many investors to buy a mix of stocks, bonds or other investments, managed by professionals. It spreads out risk; index funds are a low-cost type that tracks a market index.
what is supply and demand ; supply and demand => Supply and demand is the basic idea that prices depend on how much of something is available and how much people want it. When demand rises or supply falls, prices tend to go up, and the reverse pushes them down.
what is the federal reserve ; what does the federal reserve do ; the fed => The Federal Reserve ("the Fed") is the central bank of the United States, created in 1913. It sets interest rates to keep prices stable and employment high, supervises banks, and keeps the financial system running.
`;

const ASK_PET = "what|tell|about|describe|whats|breed|like|facts|good|temperament|personality|big";
const ASK_DINO = "what|tell|about|describe|whats|facts|when|big|eat|live|lived";
const ASK_MYTH = "who|what|tell|about|god|goddess|whats|myth|mythology";
const ASK_ORGAN = "do|does|what|function|job|organ|tell|about|whats|purpose";
const ASK_PLANT = "what|tell|about|describe|whats|facts|grow|care|plant|flower|tree";
const ASK_GEM = "what|tell|about|describe|whats|made|gem|gemstone|stone|birthstone|facts";

/** The Q&A lines for batch 5. */
export function batch5Lines(): string {
  return [
    ...entryLines(DOGS, ASK_PET), ...entryLines(CATS, ASK_PET), ...entryLines(DINOS, ASK_DINO), ...entryLines(MYTHS, ASK_MYTH),
    ...entryLines(ORGANS, ASK_ORGAN), ...entryLines(PLANTS, ASK_PLANT), ...entryLines(GEMS, ASK_GEM),
    ...MORE.trim().split("\n").map((l) => { const [asks, a] = l.split(" => "); return `${asks.split(" ; ").map((x) => x.replace(/^what is (a |an |the )?/, "what|tell|explain|about ").replace(/^what does /, "do|does ").replace(/^how does /, "how ")).join(" ; ")} => ${a}`; }),
  ].join("\n");
}
