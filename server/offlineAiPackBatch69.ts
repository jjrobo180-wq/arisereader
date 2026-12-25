// Knowledge batch 69 for Arise Offline AI (Dec 25, 2026), sent from the server: which foods are safe or dangerous for
// dogs and cats (from veterinary poison-control guidance such as the ASPCA's), everyday pet care, small pets, and
// everyday how-tos for cars, manners and travel. Probed first: "is xylitol safe for dogs", "can dogs have peanut
// butter", "how often should a cat go to the vet" and "how to introduce a new cat" weren't known, and "how to
// parallel park" got parallel lines. ("Can dogs eat …" is taken by the app's animal diets before the pack, so these
// answer "is … safe for dogs", "can dogs have …" and the like.) Rows: "food|other names|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

const VET = "If your pet ate something dangerous, call your vet or the ASPCA Animal Poison Control Center at (888) 426-4435 (a fee may apply).";

/** Foods for dogs. Answers that end in "!" get the poison-control line added. */
export const DOG_FOODS = `
xylitol|sugar free gum,birch sugar,sugar-free gum|Xylitol, a sweetener in sugar-free gum, candy, some peanut butters and baked goods, is extremely dangerous to dogs: even small amounts can cause a sudden drop in blood sugar within 10 to 60 minutes, seizures and liver failure. Check labels for xylitol or "birch sugar." Treat it as an emergency!
onions|onion,garlic,chives,leeks|Onions, garlic, chives and leeks are toxic to dogs and cats in any form, raw, cooked or powdered, as in seasonings and baby food. They damage red blood cells and can cause anemia, sometimes days later. Signs include weakness, pale gums and red or brown urine!
macadamia nuts|macadamia|Macadamia nuts are toxic to dogs, causing weakness (especially in the back legs), vomiting, tremors and fever within about 12 hours. Most dogs recover with care, but nuts in chocolate are even more dangerous. Other nuts are high in fat and best avoided too!
alcohol|beer,wine|Alcohol is dangerous for dogs and cats even in small amounts, from drinks, raw bread dough (which makes alcohol as it rises) or desserts. It can cause vomiting, stumbling, low blood sugar, slow breathing and coma!
caffeine|coffee,tea,energy drinks|Caffeine from coffee, coffee grounds, tea bags, energy drinks and diet pills is toxic to dogs and cats, causing restlessness, a racing heart, tremors and seizures. Even a few coffee beans or a tea bag can harm a small dog!
cooked bones|chicken bones,bones|Cooked bones, especially chicken and pork bones, can splinter and cut a dog's mouth, throat or intestines or cause blockages. Don't give cooked bones. If a dog eats one, watch for vomiting, straining or a swollen belly and call your vet.
avocado|avocados|Avocado contains persin, which is mainly dangerous to birds, rabbits and horses; for dogs, the flesh isn't very toxic, but the large pit can choke them or block the intestines, and the fat can upset the stomach. It's best not to share avocado or guacamole, which often has onion and garlic.
raw dough|bread dough,yeast dough|Raw yeast dough is dangerous for dogs: it keeps rising in the warm stomach, causing painful bloating, and the yeast makes alcohol, which can poison them. Baked plain bread in small amounts is fine!
peanut butter|peanut butter dogs|Plain peanut butter is a safe treat for most dogs in small amounts, but check the label first: some brands contain xylitol (also called birch sugar), which is deadly to dogs. Choose unsalted kinds without added sweeteners, and give it in moderation since it's high in fat.
carrots|carrot,baby carrots|Carrots are a safe, healthy, low-calorie snack for dogs, raw or cooked, and crunchy raw carrots can help clean their teeth. Cut them into small pieces or slices for small dogs to prevent choking.
apples|apple slices|Apple slices are a safe, crunchy treat for dogs, but remove the core and seeds first; the seeds contain a little cyanide-releasing compound, and the core can be a choking hazard. Give them in moderation because of the sugar.
bananas|banana|Bananas are safe for dogs in small amounts, as an occasional treat, since they're high in sugar. Peel them first; the peel is hard to digest. Mashed banana can be frozen in a toy as a treat.
blueberries|strawberries,berries|Blueberries and strawberries are safe, healthy treats for dogs in small amounts, full of fiber and antioxidants. Avoid cherries, whose pits and stems are toxic, and grapes, which can cause kidney failure.
watermelon|melon,cantaloupe|Seedless watermelon is a safe, hydrating treat for dogs in small pieces; remove the seeds and rind, which can upset the stomach or cause a blockage. Cantaloupe is safe too, without the rind.
pumpkin|canned pumpkin|Plain cooked or canned pumpkin, not pumpkin pie filling with sugar and spices, is safe for dogs and is often used in small amounts for mild diarrhea or constipation. Ask your vet how much to give your dog's size.
cheese|dairy,milk|Small amounts of cheese are fine for many dogs, but many adult dogs and cats are lactose intolerant, and milk or too much cheese can cause gas, vomiting or diarrhea. Choose low-fat cheese and avoid kinds with garlic, onion or herbs.
eggs|egg,cooked eggs|Fully cooked eggs, scrambled or hard-boiled without butter or seasoning, are a safe, protein-rich treat for dogs. Avoid raw eggs, which can carry salmonella.
rice|white rice,plain rice|Plain cooked white rice is safe for dogs and is often fed with boiled chicken for an upset stomach, as your vet may suggest. Don't add butter, salt or seasonings.
chicken|cooked chicken,boiled chicken|Plain cooked chicken, without bones, skin or seasoning, is a safe, lean protein for dogs and cats, and is often used with rice for an upset stomach. Never give cooked chicken bones, which can splinter.
ham|bacon,fatty meat|Ham, bacon and fatty meat scraps aren't good for dogs: they're very salty and fatty and can cause an upset stomach or pancreatitis, a painful, serious inflammation. Fat trimmings and turkey skin from holiday meals are common causes.
popcorn|plain popcorn|Plain, air-popped popcorn with no butter or salt is safe for dogs in small amounts. Buttered, salted or flavored popcorn isn't good for them, and unpopped kernels can get stuck in their teeth or be a choking hazard.
ice cream|frozen yogurt|Ice cream isn't a good treat for dogs: most are lactose intolerant, it's high in sugar and fat, and chocolate, grape and some sugar-free flavors are toxic. Dog-safe frozen treats or frozen plain yogurt in small amounts are better choices.
cat food|cat food dogs|Cat food isn't toxic to dogs, but it's richer in protein and fat than dogs need, so eating it regularly can cause stomach upset, weight gain or pancreatitis. Feed pets in separate places if they steal each other's food.
`;

/** Foods for cats. */
export const CAT_FOODS = `
tuna|canned tuna|A little canned tuna in water is fine for cats as a rare treat, but it shouldn't be a regular meal: cats can get hooked on it, it lacks nutrients they need, and too much can expose them to mercury. Choose tuna packed in water without salt.
milk|cow milk,dairy|Despite the image, most adult cats are lactose intolerant, so cow's milk can give them diarrhea and an upset stomach. Water is all they need to drink. Special lactose-free cat milk is available as an occasional treat.
dog food|dog food cats|Dog food isn't toxic to cats, but it doesn't have enough taurine, protein and certain vitamins that cats need, so a cat eating only dog food can become seriously ill. Cats must eat a food made for cats.
raw fish|sushi|Raw fish isn't good for cats as a regular food: it can carry bacteria, and an enzyme in some raw fish destroys thiamine, a vitamin cats need, which can cause nerve problems. Cooked plain fish in small amounts is fine.
catnip|cat nip|Catnip is a mint-family plant that's safe for cats. Its oil, nepetalactone, makes many cats roll, rub and act playful for about 10 minutes, then they ignore it for a while. About a third of cats aren't affected, and kittens usually don't react until about 6 months.
houseplants|plants cats,toxic plants|Many common plants are toxic to cats, including all true lilies (deadly, even pollen or vase water), sago palms, pothos, philodendrons, aloe and dieffenbachia. Safe choices include spider plants, Boston ferns, African violets and calatheas. The ASPCA keeps a full list!
`;

/** asks (";" between, "|" between words that mean the same)|answer */
export const PET_CARE = `
how often cat vet|vets ; cat vet checkup|checkups|visit ; how often take cat vet|Healthy adult cats should see a vet about once a year for a checkup and vaccines, and senior cats, over about 10, about twice a year. Kittens need several visits in their first months for vaccines. Cats hide illness, so see a vet if your cat stops eating, hides or changes litter habits.
how often dog vet|vets ; dog vet checkup|checkups|visit ; how often take dog vet|Healthy adult dogs should see a vet about once a year for a checkup and vaccines, and senior dogs, about 7 and older, about twice a year. Puppies need visits every 3 to 4 weeks until about 16 weeks old for their vaccine series.
introduce new cat ; new cat other cat|cats ; introducing cats|cat|Introduce a new cat slowly: keep it in a separate room with its own litter box, food and water for a few days, swap bedding so they learn each other's scent, then let them see each other through a gate or cracked door before short, supervised visits. It can take weeks; hissing at first is normal.
introduce dog cat ; dog new cat ; cat new dog|Introduce a dog and cat slowly: keep them apart at first, swap scents, then let them meet with the dog on a leash and the cat free to retreat to a high place. Reward calm behavior and never let the dog chase. Keep the cat's food and litter box where the dog can't reach.
how often walk dog ; how much exercise dog|dogs ; dog exercise|walks|Most dogs need at least 30 minutes to 2 hours of activity a day, depending on breed, age and health, often as two or more walks. High-energy breeds like Border Collies and retrievers need more; small, older and short-nosed breeds need less. Avoid hot pavement and midday heat in summer.
dog normal temperature ; normal temperature dog|dogs ; dog fever ; cat normal temperature ; normal temperature cat|A dog's or cat's normal body temperature is about 38.3 to 39.2°C (101 to 102.5°F), higher than a person's. Over about 39.7°C (103.5°F) is a fever, and over 41°C (106°F) is dangerous. Call a vet if your pet's temperature is high or low, or if it seems sick.
dog heatstroke ; heat stroke dog|dogs ; dog too hot ; dog hot car|Heatstroke in dogs is an emergency: signs include heavy panting, drooling, red gums, vomiting, stumbling and collapse. Move the dog to shade, cool it with cool (not ice-cold) water, especially the belly and paws, and get to a vet. Never leave a pet in a parked car; it can get deadly hot in minutes.
dog eat grass ; dogs eat grass ; why dog eating grass|Many dogs eat grass now and then, and it's usually normal; they may like the taste or texture, or be bored. Sometimes they vomit after. See a vet if a dog eats grass constantly, vomits often or seems unwell, and keep it away from lawns treated with chemicals.
why cat purr|purrs ; cats purr ; why cats purr|Cats purr when they're relaxed and content, but also when they're stressed, hurt or giving birth, so purring may also soothe them. The sound comes from fast twitches of muscles in the voice box, about 25 to 150 vibrations a second, and kittens can purr from a few days old.
why cat knead|kneads ; cats knead ; why cats knead|Cats knead, pushing their paws in and out on soft things, from kittenhood, when kneading helps milk flow from their mother. Adult cats knead when they're happy and relaxed, and it may also mark their scent from glands in their paws.
how many litter boxes ; litter box how often clean|scoop ; how often change litter|The usual rule is one litter box per cat, plus one extra, in quiet, separate places. Scoop at least once a day and change all the litter and wash the box every 1 to 2 weeks, or sooner with clumping litter as needed. A dirty box is a top reason cats go elsewhere.
how much cats sleep ; how many hours cat sleep|sleeps ; why cat sleep|sleeps so much|Cats sleep about 12 to 16 hours a day, and kittens and older cats even more, often in short naps. They're most active at dawn and dusk, when their wild relatives hunt.
how long dogs live ; dog lifespan|life span ; how long dog live|Most dogs live about 10 to 13 years. Small breeds like Chihuahuas often live 14 to 16 years or more, while giant breeds like Great Danes average about 7 to 10. Good food, a healthy weight, exercise and regular vet care help them live longer.
how care hamster ; hamster care ; hamster cage|A hamster needs a large cage with deep bedding for burrowing, a solid exercise wheel (about 20 to 28 cm, 8 to 11 in, for Syrian hamsters), a hiding house, hamster food and fresh water. Syrian hamsters must live alone, since they fight. Hamsters are nocturnal and live about 2 to 3 years.
how care guinea pig|pigs ; guinea pig care ; guinea pig diet|Guinea pigs are social and should live in pairs or groups. They need unlimited hay, fresh vegetables, guinea pig pellets and vitamin C every day, since, like people, they can't make their own. They need a roomy cage and live about 5 to 7 years.
how care rabbit|bunny ; rabbit care ; bunny care ; rabbit diet|Rabbits need unlimited fresh hay, which should be most of their diet, plus leafy greens, a few pellets and fresh water. They need lots of space and time out of the cage to exercise, and they're social, so many do best in pairs. Indoor rabbits live about 8 to 12 years.
how care goldfish ; goldfish care ; goldfish tank|bowl|Goldfish need much more room than a bowl: a filtered tank of at least about 75 L (20 gallons) for one fancy goldfish, more for each extra fish. Change about 25% of the water each week with dechlorinated water. Well cared for, goldfish can live 10 to 15 years or more.
`;

/** Everyday how-tos: cars, manners, travel. */
export const HOW_TOS = `
how often replace|change wiper blades|wipers ; wiper blades|wipers replace|replacement|Replace windshield wiper blades about every 6 to 12 months, or when they streak, skip, squeak or leave smears. Sun and ice wear the rubber out fastest. Lift the arm, press the small tab where the blade meets the arm and slide the old blade off.
how defrost|defog windshield ; defrost|defog windshield|windscreen ; foggy|frosty|icy windshield|To defrost a windshield, start the car, turn the defroster to high heat aimed at the windshield, turn on the A/C, which dries the air, and set it to fresh air, not recirculate. Use a plastic scraper, not hot water, which can crack cold glass. Clear all windows before driving.
how parallel park ; parallel parking ; parallel park car|To parallel park, pull up beside the car in front of the space, about 60 cm (2 ft) away, with your rear bumpers lined up. Reverse while turning the wheel fully toward the curb until your car is at about a 45-degree angle, then straighten the wheel, back up, and turn fully away from the curb to swing in. Check mirrors throughout.
how set table ; table setting ; set dinner table|To set a basic table, put the plate in the center, the fork on the left and the knife on the right with its blade facing the plate, then the spoon to the right of the knife. The napkin goes on the left or on the plate, the water glass above the knife, and any bread plate above the fork.
what bring dinner party ; dinner party host gift ; host gift ; hostess gift|Good things to bring a dinner party host are a bottle of wine or sparkling juice, flowers already in a vase, chocolates, a small treat for their breakfast the next day or something homemade. Ask if you can bring a dish. Don't expect the host to serve your gift that night.
how write thank you card|letter ; thank you card|letter what write ; write thank you|To write a thank-you card, greet the person, thank them for the specific gift or kindness, say how you'll use it or what it meant to you, add a personal line about them or a future plan, and close warmly, like "With love" or "Thanks again." Send it within about 2 weeks.
what pack trip ; packing list|checklist ; what pack vacation|A basic packing list: ID or passport, wallet and cards, phone and charger, medicines, glasses or contacts, toothbrush and toiletries, enough clothes plus one extra outfit, pajamas, comfortable shoes, a jacket or layer for the weather, and anything for the trip, like a swimsuit. Roll clothes to save space.
how tie shoes|shoelaces ; tie shoe|shoes laces ; bunny ears shoe|To tie shoes with "bunny ears": cross the laces and tuck one under to make a knot, make a loop with each lace, cross the two loops, tuck one under the other through the hole, and pull both loops tight. Kids often learn it with a rhyme about two bunny ears.
`;

const DOG_ASK = (n: string) => [`is|are ${n} safe|toxic|poisonous|bad|ok|okay|good|dangerous dogs|dog|puppy|puppies`, `dogs|dog|puppy|puppies have|eat ${n}`, `${n} dogs|dog`];
const CAT_ASK = (n: string) => [`is|are ${n} safe|toxic|poisonous|bad|ok|okay|good|dangerous cats|cat|kitten|kittens`, `cats|cat|kitten|kittens have|eat|drink ${n}`, `${n} cats|cat`];

const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));
const alls = (n: string, alts: string) => [n, ...alts.split(",").filter(Boolean)];
const vet = (a: string) => (a.endsWith("!") ? `${a.slice(0, -1)}. ${VET}` : a);
function asksAndAnswer(line: string): [string[], string] {
  const m = line.match(/^(.*?)\|([A-Z0-9][^|]*)$/);
  if (!m) throw new Error(`bad row: ${line.slice(0, 40)}`);
  return [m[1].split(/\s*;\s*/), m[2]];
}

/** The Q&A lines for batch 69. */
export function batch69Lines(): string {
  return [
    ...table(DOG_FOODS).flatMap(([n, alts, a]) => packLines(alls(n, alts).flatMap((x) => DOG_ASK(x).flatMap((k) => spelled(k, "x y"))), vet(a))),
    ...table(CAT_FOODS).flatMap(([n, alts, a]) => packLines(alls(n, alts).flatMap((x) => CAT_ASK(x).flatMap((k) => spelled(k, "x y"))), vet(a))),
    ...[PET_CARE, HOW_TOS].flatMap((t) => t.trim().split("\n").map(asksAndAnswer)).flatMap(([asks, a]) => packLines(asks.flatMap((k) => spelled(k, "x y")), a)),
  ].join("\n");
}
export const BATCH69 = {
  DOG_FOODS: table(DOG_FOODS).map(([n, alts, a]) => [n, alts, vet(a)]),
  CAT_FOODS: table(CAT_FOODS).map(([n, alts, a]) => [n, alts, vet(a)]),
  PET_CARE: PET_CARE.trim().split("\n").map(asksAndAnswer),
  HOW_TOS: HOW_TOS.trim().split("\n").map(asksAndAnswer),
};
export const batch69Count = () => Object.values(BATCH69).reduce((n, t) => n + t.length, 0);
