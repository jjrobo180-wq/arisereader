// Knowledge batch 22 for Arise Offline AI (Dec 25, 2026), sent from the server: everyday foods and drinks the app
// surprisingly didn't know (milk, bread, cheese, eggs, sugar, salt, coffee, juice and more). Words with other meanings
// are kept specific: "water" is left out (watering reminders), jam is "fruit jam", and ham radio has its own entry.
// Probed first. Rows: "name|other names, comma separated|answer".
import { entryLines, rows, ASK_FOOD } from "./offlineAiPackBatch3";
import { ANIMALS, FOODS, JOBS } from "./offlineAiPackBatch3";
import * as B4 from "./offlineAiPackBatch4";
import * as B5 from "./offlineAiPackBatch5";
import { BATCH6 } from "./offlineAiPackBatch6";
import { BATCH7 } from "./offlineAiPackBatch7";
import { BATCH8 } from "./offlineAiPackBatch8";
import { BATCH9 } from "./offlineAiPackBatch9";
import { BATCH11 } from "./offlineAiPackBatch11";
import { BATCH12 } from "./offlineAiPackBatch12";
import { BATCH13 } from "./offlineAiPackBatch13";
import { BATCH14 } from "./offlineAiPackBatch14";
import { BATCH15 } from "./offlineAiPackBatch15";
import { BATCH16 } from "./offlineAiPackBatch16";
import { BATCH17 } from "./offlineAiPackBatch17";
import { BATCH18 } from "./offlineAiPackBatch18";
import { HISTORY3 } from "./offlineAiPackBatch19";
import { BATCH20 } from "./offlineAiPackBatch20";
import { BATCH21 } from "./offlineAiPackBatch21";
import { DICT1 } from "../shared/offlineAi/dict1";
import { DICT2 } from "../shared/offlineAi/dict2";
import { DICT3 } from "../shared/offlineAi/dict3";
import { DICT4 } from "../shared/offlineAi/dict4";
import { DICT5 } from "../shared/offlineAi/dict5";
import { DICT6 } from "../shared/offlineAi/dict6";
import { DICT7 } from "../shared/offlineAi/dict7";

export const BASICS: string[][] = rows(`
milk|cows milk|Milk is the white liquid mammals make to feed their young; most people drink cow's milk, which has protein, calcium, vitamin D (added in the US) and potassium. Whole milk has about 3.25% fat, 2% and 1% are reduced fat, and skim has almost none. Plant milks like soy, almond and oat milk are dairy-free.
bread|breads|Bread is a staple food baked from a dough of flour, water and usually yeast, which makes it rise. People have made bread for over 10,000 years. Whole-grain breads keep the bran and germ, so they have more fiber than white bread. Store it at room temperature or freeze it; the fridge makes it stale faster.
cheese|cheeses|Cheese is made by curdling milk with an enzyme (rennet) or acid, separating the solid curds from the liquid whey, then pressing and often aging the curds. There are over a thousand kinds, from soft fresh cheeses like ricotta to hard aged ones like Parmesan. It's high in protein, calcium and fat.
egg|eggs,chicken eggs|Eggs are a cheap, protein-rich food, usually from chickens, with a white (mostly protein) and a yolk (fat, vitamins and minerals). Brown and white eggs are the same inside; shell color depends on the hen's breed. Cook eggs until the whites are firm, and keep them refrigerated in the US.
beef||Beef is meat from cattle. Popular cuts include steaks like ribeye, sirloin and filet mignon, roasts like chuck and brisket, and ground beef. It's high in protein, iron, zinc and vitamin B12. Cook steaks and roasts to at least 145°F (63°C) with a rest, and ground beef to 160°F (71°C).
pork|pork meat|Pork is meat from pigs, the most eaten meat in the world. It includes chops, tenderloin, ribs, shoulder (for pulled pork), ham, bacon and sausage. Cook fresh pork chops and roasts to 145°F (63°C) with a 3-minute rest, and ground pork to 160°F (71°C).
lamb meat|lamb chops,mutton|Lamb is meat from young sheep, usually under a year old; meat from older sheep is called mutton and tastes stronger. Lamb is popular in Middle Eastern, Mediterranean, Indian and British cooking, as roast leg of lamb, chops, kebabs and stews. Cook it to at least 145°F (63°C), or 160°F (71°C) if ground.
sugar|table sugar|Table sugar (sucrose) is made from sugarcane or sugar beets, refined into white crystals. Brown sugar has molasses mixed in. Health groups suggest limiting added sugar; the American Heart Association recommends no more than about 25 g (6 teaspoons) a day for women and 36 g (9 teaspoons) for men.
salt|table salt|Salt is sodium chloride, a mineral used to season and preserve food. The body needs some sodium, but most people eat too much, which can raise blood pressure; US guidelines suggest under 2,300 mg of sodium a day, about one teaspoon of salt. Kosher salt has larger flakes, and iodized salt adds iodine.
flour|all purpose flour|Flour is a powder made by grinding grain, usually wheat. All-purpose flour works for most baking; bread flour has more protein for chewy bread, and cake flour less for tender cakes. Whole wheat flour keeps the whole grain. Don't eat raw flour or dough, since it can carry germs; it's safe once baked.
pasta|pastas|Pasta is an Italian food made from durum wheat semolina and water, sometimes with eggs, shaped into hundreds of forms like spaghetti, penne and ravioli. Dried pasta keeps for a long time, while fresh pasta cooks in a few minutes. Cook it in plenty of salted boiling water until al dente.
coffee|cup of coffee|Coffee is a drink brewed from roasted coffee beans, first used in Ethiopia and Yemen. A typical 8 oz (240 ml) cup has about 80 to 100 mg of caffeine. For most healthy adults, up to about 400 mg of caffeine a day is considered safe; pregnant women are usually advised to have less.
juice|fruit juice|Juice is the liquid pressed or squeezed from fruits or vegetables, like orange, apple, grape and tomato juice. It has vitamins but less fiber than whole fruit and lots of natural sugar, so whole fruit is the better choice. "100% juice" means no added sugar; "juice drink" usually means added sugar.
soda|soft drink,pop|Soda, also called pop or soft drink, is a sweet, fizzy drink made with carbonated water, sweetener and flavorings, like cola, lemon-lime and root beer. A 12 oz (355 ml) can of regular soda has about 39 g of sugar. Diet sodas use zero-calorie sweeteners.
wine|wines|Wine is an alcoholic drink made by fermenting grape juice, usually about 12 to 15% alcohol. Red wine is made with the grape skins, which give color and tannins; white wine without them; rosé with brief skin contact. Sparkling wines like Champagne have bubbles. In the US, the legal drinking age is 21.
beer|beers|Beer is an alcoholic drink brewed from malted grain, usually barley, with hops for bitterness and yeast that turns sugar into alcohol and bubbles. It's one of the oldest drinks in the world. Most beers are about 4 to 6% alcohol; the two main families are lagers and ales.
ice cream||Ice cream is a frozen dessert of cream, milk, sugar and flavorings, churned while freezing so air gets in and it stays smooth. Vanilla is the most popular flavor in the US. Gelato has less air and fat, and sorbet has no dairy.
cake|cakes|Cake is a sweet baked dessert usually made from flour, sugar, eggs and butter or oil, raised with baking powder or soda or beaten eggs. Kinds include layer cakes, sponge cakes, cheesecakes and pound cakes. A toothpick in the center comes out clean when it's done.
pie|pies|A pie is a dish baked in a pastry crust, with a sweet filling like apple, cherry or pumpkin, or a savory one like chicken pot pie. Pies can have a top crust, a lattice or no top. Blind baking, pre-baking the empty crust, keeps the bottom from getting soggy with wet fillings.
sandwich|sandwiches|A sandwich is fillings like meat, cheese or vegetables between slices of bread or in a roll. It's named after John Montagu, the 4th Earl of Sandwich, who in the 1700s reportedly asked for meat between bread so he could eat without stopping a card game.
soup|soups|Soup is a liquid food made by simmering ingredients like vegetables, meat, beans or grains in water or broth. It can be clear, like broth, or thick and creamy, like chowder or bisque. Most soups freeze well for up to about 3 months.
salad|salads|A salad is a dish of mixed pieces of food, often raw leafy greens and vegetables with a dressing, but also pasta, grain, potato, fruit or egg salads. Dark leafy greens add vitamins; dress the salad just before serving so it doesn't wilt.
hamburger|burger,cheeseburger|A hamburger, or burger, is a patty of ground beef, grilled or fried and served in a bun, often with lettuce, tomato, onion, pickles, cheese, ketchup and mustard. It's named after Hamburg, Germany, but was popularized in the US around 1900. Cook beef patties to 160°F (71°C).
hot dog|hot dogs,frankfurter|A hot dog is a cooked sausage, usually beef or pork, served in a split bun with toppings like mustard, ketchup, relish, onions or chili. It's named after German frankfurters, and became an American classic at baseball games. Cut hot dogs into small pieces for young children, who can choke on them.
bacon||Bacon is cured, often smoked pork, usually from the belly, sliced thin and fried until crisp. Canadian bacon comes from the leaner back. It's high in fat and salt. Cooking it in the oven at about 400°F (200°C) on a sheet pan makes evenly crisp strips with less splatter.
ham|ham meat|Ham is pork from the hind leg, cured with salt and often smoked. It can be sold fully cooked and ready to eat, like most spiral hams, or need cooking. Prosciutto is an Italian dry-cured ham sliced paper-thin. Reheat cooked ham to 140°F (60°C).
sausage|sausages|Sausage is ground meat, usually pork, beef or chicken, mixed with fat, salt and spices, often stuffed into a casing. Fresh sausages must be cooked to 160°F (71°C), or 165°F (74°C) for poultry; cured ones like pepperoni and salami are ready to eat.
turkey meat|roast turkey|Turkey meat comes from the large North American bird, roasted whole for Thanksgiving and Christmas and sliced for sandwiches. White breast meat is leaner; dark thigh and leg meat is richer. Cook it to 165°F (74°C) in the thickest part of the thigh and breast.
cereal|breakfast cereal|Breakfast cereal is grain, like corn, wheat, oats or rice, flaked, puffed or shaped and eaten with milk. Ready-to-eat cereal was popularized in the US in the late 1800s by John Harvey Kellogg and C.W. Post. Many are high in added sugar, so check the label for fiber and sugar.
toast|toasted bread|Toast is bread browned by dry heat in a toaster or oven, which makes it crisp and adds flavor through browning (the Maillard reaction). Popular toppings include butter, jam, avocado and eggs. A "toast" is also a short speech before people raise their glasses and drink.
fruit jam|jam and jelly,jams|Jam is fruit cooked with sugar until thick, with pieces of fruit; jelly is made from strained fruit juice, so it's smooth and clear; preserves have larger chunks of fruit. Pectin, found in fruit, helps them set. Refrigerate after opening.
ham radio|amateur radio|Ham radio, or amateur radio, is a hobby of talking with people around the world, and even astronauts, using licensed two-way radios. In the US, operators need an FCC license and get a unique call sign. Ham radio operators also help with communication during disasters when phones are down.
pie chart|pie charts,bar chart,bar graph,line graph|A pie chart is a circle divided into slices that show how parts make up a whole, with each slice sized by its share or percentage. Bar charts compare amounts with bars, and line graphs show how something changes over time. Pie charts work best with just a few categories.
corn dog|corn dogs|A corn dog is a hot dog on a stick, dipped in a thick cornmeal batter and deep-fried until golden. It's a classic at state fairs and carnivals in the US, usually eaten with mustard or ketchup. Cut it off the stick into small pieces for young children.
cold brew|cold brew coffee|Cold brew is coffee made by steeping coarse grounds in cold or room-temperature water for 12 to 24 hours, then straining it. It tastes smooth and less acidic than hot coffee and is often diluted and served over ice. Iced coffee is regular hot coffee chilled instead.
chicken soup|chicken noodle soup|Chicken soup is a broth simmered from chicken with vegetables like carrots, celery and onion, often with noodles or rice. It's a classic comfort food when you're sick; warm fluids can ease a stuffy nose and help you stay hydrated.
bitter taste|bitterness|Bitter is one of the five basic tastes, with sweet, sour, salty and umami. Coffee, dark chocolate, kale and tonic water taste bitter. People are naturally wary of bitterness because many poisonous plants are bitter, but many people learn to enjoy it.
education|schooling|Education is learning knowledge and skills through teaching, study and experience, at home, in schools, colleges and on the job. In the US, school is usually required from about age 6 to 16 or 18, depending on the state.
magazine|magazines|A magazine is a publication that comes out regularly, like weekly or monthly, with articles, photos and ads on topics like news, fashion, sports or hobbies; many are now digital. A magazine is also the part of a firearm that holds ammunition.
reminder|reminders|A reminder is a note or alert that helps you remember something at the right time. In Arise, say something like "remind me to call Mom at 5 pm" or "remind me to take out the trash tomorrow" and Ari will set it, even offline.
screw|screws|A screw is a fastener with a spiral thread that holds materials together when turned with a screwdriver. Wood screws have sharp, tapered tips; machine screws go into nuts or threaded holes. Pre-drilling a small pilot hole keeps wood from splitting.
loudspeaker|speaker device,bluetooth speaker|A speaker, or loudspeaker, turns electrical signals into sound by moving a cone back and forth to push air. Bluetooth speakers connect wirelessly to phones. "Speaker" also means a person giving a talk, or the leader of a lawmaking body, like the Speaker of the House.
nutella||Nutella is a sweet spread of sugar, palm oil, hazelnuts, cocoa and milk, made by the Italian company Ferrero since 1964. It grew from a hazelnut paste invented in Piedmont when cocoa was scarce after World War II. It's spread on toast, crêpes and fruit.
orange juice|oj|Orange juice is the juice squeezed from oranges, high in vitamin C and potassium. Florida and Brazil are huge producers. "Not from concentrate" is pasteurized fresh juice; "from concentrate" has water removed and added back. Like all juice, it's high in natural sugar.
sparkling water|seltzer,club soda,mineral water|Sparkling water is water with carbon dioxide bubbles. Seltzer is plain carbonated water, club soda adds minerals, and sparkling mineral water comes naturally bubbly or carbonated from a spring. Plain sparkling water hydrates like still water, and unflavored kinds have no sugar or calories.
sports drink|sports drinks,electrolyte drink|Sports drinks are drinks with water, sugar and electrolytes like sodium and potassium, made to replace what you lose in sweat during long, hard exercise. For everyday activity, water is enough, since sports drinks add sugar and calories.
protein shake|protein shakes|A protein shake is a drink made by mixing protein powder with water, milk or a plant milk, often with fruit or nut butter, used to add protein after workouts or as a snack. Most people can get enough protein from regular food; a shake is just a convenient option.
protein powder|whey protein|Protein powder is a supplement made from protein extracted from milk (whey and casein), eggs, or plants like soy, pea and rice. It's mixed into shakes and smoothies. Supplements aren't tightly regulated, so look for third-party tested brands, and talk to a doctor if you have kidney problems.
meal replacement|meal replacement shake|Meal replacement shakes and bars are made to stand in for a meal, with set amounts of protein, carbs, fat, vitamins and minerals. They can be handy when you're short on time, but whole foods give more fiber and variety. Talk to a doctor before using them for weight loss.
`);

// Spelling guard. The app treats every word in server knowledge as "known" and corrects an unknown word of five or
// more letters to a known word that is a letter or two away, so each new batch could turn real words into others
// ("reminder" into "reindeer", "speaker" into "sneakers", "starting" into "starling"). These lines make ordinary
// English words known, so they're left as typed; real typos are still fixed. Their first word, "arisespellguard", is
// never in a question, so the lines never answer anything.
const GUARD_EXTRA = "affidavit algorithm alliteration altruism ambiguous ambivert amortization antagonist asset aura benevolent biodiversity bipartisan bitcoin blockchain bussin candid catalyst climate collateral conundrum copay cryptocurrency deductible defendant delulu democracy dichotomy ecosystem eloquent empathy encryption entrepreneur entropy ephemeral epitome equality equity escrow esoteric extrovert facetious felony fiduciary filibuster gaslighting gerrymandering ghosting gyatt highkey hyperbole hypocrite hypothesis idiom inflation integrity introvert irony juxtaposition labubu liability lowkey malevolent metaphor metaverse meticulous mindfulness misdemeanor momentum monarchy mortgage mundane narcissist nostalgia onomatopoeia osmosis oxymoron paradigm periodt photosynthesis plaintiff plot pragmatic premium procrastinate protagonist quantum quintessential receipts recession republic resilience resilient rizz salty sarcasm serendipity simile simp situationship skibidi slay stan subpoena sympathy theme theory ubiquitous velocity verdict vibe weather yeet bitter causing click education magazine reminder reminders screw screws speaker speakers starting staying chart charts reception receptions";
const rowLists = (m: Record<string, unknown>) => Object.values(m).filter((v): v is string[][] => Array.isArray(v) && Array.isArray(v[0]));
export function spellGuardWords(): string[] {
  const out = new Set<string>();
  const add = (text: string) => { for (const w of text.toLowerCase().split(/[^a-z]+/)) if (w.length >= 5 && w.length <= 16) out.add(w); };
  // The English words of the app's dictionary, and the real word forms (plurals, -ing, -ed) used in the answers here.
  for (const d of [DICT1, DICT2, DICT3, DICT4, DICT5, DICT6, DICT7]) for (const line of d.split("\n")) add(line.split("|")[0] ?? "");
  const lists = [ANIMALS, FOODS, JOBS, ...rowLists(B4), ...rowLists(B5), ...[BATCH6, BATCH7, BATCH8, BATCH9, BATCH11, BATCH12, BATCH13, BATCH14, BATCH15, BATCH16, BATCH17, BATCH18, { HISTORY3 }, BATCH20, BATCH21, { BASICS }].flatMap((b) => Object.values(b) as string[][][])];
  for (const list of lists) for (const r of list) add(r[2] ?? "");
  add(GUARD_EXTRA);
  return [...out].sort();
}
/** The guard as Q&A lines under the pack's 1,500-character line limit. */
export function spellGuardLines(): string[] {
  const lines: string[] = []; let cur: string[] = [];
  const flush = () => { if (cur.length) lines.push(`arisespellguard ${cur.join("|")} => (spelling guard)`); cur = []; };
  for (const w of spellGuardWords()) { if (`arisespellguard ${[...cur, w].join("|")} => (spelling guard)`.length > 1400) flush(); cur.push(w); }
  flush();
  return lines;
}

/** The Q&A lines for batch 22. */
export function batch22Lines(): string {
  return [...entryLines(BASICS, ASK_FOOD), ...spellGuardLines()].join("\n");
}
export const BATCH22 = { BASICS };
export const batch22Count = () => BASICS.length;
