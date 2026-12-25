// Knowledge batch 90 for Arise Offline AI (Dec 25, 2026), sent from the server: fun facts about favorite foods and
// drinks, so a conversation can keep going after "what is pizza" ("fun facts about pizza", "tell me something
// interesting about chocolate"). Probed first: these asks only got each food's short entry.
// Rows: "food|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";

export const FOOD_FACTS = `
pizza|pizzas|Fun facts about pizza: Americans eat about 3 billion pizzas a year; the Margherita is said to have been named in 1889 for Queen Margherita of Italy, with toppings in the colors of the Italian flag; and pepperoni is the most popular US topping, while Hawaiian pizza was invented in Canada.
chocolate|chocolates|Fun facts about chocolate: the Maya and Aztecs drank it as a bitter, spicy drink, and cacao beans were even used as money; white chocolate has no cocoa solids, only cocoa butter; most of the world's cocoa grows in West Africa; and chocolate is toxic to dogs and cats.
coffee|coffees|Fun facts about coffee: legend says an Ethiopian goat herder discovered it when his goats got lively after eating coffee berries; coffee beans are actually seeds of a cherry-like fruit; it's one of the most traded farm products in the world; and Brazil grows about a third of it.
bananas|banana|Fun facts about bananas: they're technically berries, while strawberries aren't; they grow on giant herbs, not trees; nearly all bananas sold in stores are one variety, the Cavendish; and they're slightly radioactive from their natural potassium, though harmlessly so.
honey|raw honey|Fun facts about honey: it never really spoils, and edible honey has been found in ancient Egyptian tombs; bees fly about 88,000 km (55,000 miles), visiting about 2 million flowers, to make about 450 g (1 lb) of it; its color and flavor depend on which flowers the bees visited; and it shouldn't be given to babies under 1.
ice cream|icecream|Fun facts about ice cream: early ice cream in China and Persia was made with snow and ice; vanilla is the most popular flavor in the US; the ice cream cone became famous at the 1904 St. Louis World's Fair; and "brain freeze" is caused by cold changing blood flow in the roof of your mouth.
popcorn|pop corn|Fun facts about popcorn: it pops because water inside each kernel turns to steam and bursts the hard shell; people have eaten popcorn for thousands of years, with ancient remains found in Peru; and Americans eat about 13 billion quarts of it a year.
cheese|cheeses|Fun facts about cheese: there are more than 1,800 kinds; the holes in Swiss cheese come from gas bubbles made by bacteria; cheddar is naturally white, and orange cheddar is colored with annatto; and cheese may have been discovered when milk was carried in animal stomachs, which contain rennet.
apples|apple|Fun facts about apples: there are about 7,500 varieties worldwide; apples float because about a quarter of their volume is air; they're in the rose family; and apple seeds contain a compound that can release cyanide, though swallowing a few is harmless.
strawberries|strawberry|Fun facts about strawberries: they're the only fruit with seeds on the outside, about 200 per berry; technically they aren't true berries; they're members of the rose family; and California grows most of the strawberries sold in the US.
tomatoes|tomato|Fun facts about tomatoes: botanically they're fruits, but a 1893 US Supreme Court case ruled them vegetables for trade taxes; Europeans once feared them as poisonous; there are thousands of varieties; and China grows more tomatoes than any other country.
potatoes|potato|Fun facts about potatoes: they were first farmed in the Andes of Peru and Bolivia about 7,000 to 10,000 years ago; in 1995, potatoes became the first vegetable grown in space; and the Irish Potato Famine of the 1840s changed history.
bread|breads|Fun facts about bread: people baked bread at least 14,000 years ago, before farming began; sliced bread was first sold in 1928 in Chillicothe, Missouri; and sourdough rises with wild yeast and bacteria instead of packaged yeast.
pasta|pastas|Fun facts about pasta: there are more than 350 shapes; Italians eat about 23 kg (51 lb) per person each year; Thomas Jefferson helped popularize macaroni in America; and the story that Marco Polo brought pasta from China is a myth.
rice|rices|Fun facts about rice: it's a staple food for more than half the world's people; there are over 40,000 varieties; China and India grow most of the world's rice; and wild rice isn't true rice but the seed of a different grass.
eggs|egg|Fun facts about eggs: the color of a chicken's egg usually matches the color of her earlobes; brown and white eggs taste the same; a hen lays about 250 to 300 eggs a year; and to tell if an egg is hard-boiled, spin it: cooked eggs spin smoothly, raw ones wobble.
carrots|carrot|Fun facts about carrots: the first carrots were purple and yellow, and orange carrots were bred later in the Netherlands; eating huge amounts can turn skin slightly orange; and the British spread the story that carrots improve night vision to hide their use of radar in World War II.
peanuts|peanut|Fun facts about peanuts: they aren't nuts but legumes, like peas and beans, and grow underground; George Washington Carver found hundreds of uses for them; it takes about 540 peanuts to make a 340-g (12-oz) jar of peanut butter; and peanut allergies can be severe.
avocados|avocado|Fun facts about avocados: they're a fruit, technically a large berry with a single seed; they ripen only after being picked; Mexico grows more avocados than any other country; and their name comes from the Nahuatl (Aztec) word ahuacatl.
watermelon|watermelons|Fun facts about watermelon: it's about 92% water; every part is edible, including the rind and seeds; it's related to cucumbers, pumpkins and squash; and Japanese farmers grow square watermelons in boxes to save space.
lemons|lemon|Fun facts about lemons: a lemon tree can produce hundreds of lemons a year; lemon juice is acidic enough to keep cut fruit from browning; and sailors ate citrus to prevent scurvy, which is why British sailors were nicknamed "limeys."
garlic|garlic cloves|Fun facts about garlic: it's related to onions, leeks and chives; ancient Egyptians fed it to pyramid builders for strength; crushing or chopping it creates allicin, which gives its strong smell; and folklore says it keeps vampires away.
tea|teas|Fun facts about tea: after water, it's the most consumed drink in the world; green, black, oolong and white teas all come from the same plant, Camellia sinensis; the tea bag was popularized by accident around 1908, when a New York merchant sent samples in silk bags; and China grows the most tea.
sushi|sushi rolls|Fun facts about sushi: "sushi" refers to the vinegared rice, not raw fish; it began as a way to preserve fish in fermented rice in Southeast Asia; the California roll was invented in North America; and wasabi served outside Japan is often horseradish dyed green.
hamburgers|hamburger,burgers,burger|Fun facts about hamburgers: they're named after Hamburg, Germany; Americans eat billions of them a year; Louis' Lunch in New Haven, Connecticut, is one of several places that claim to have invented them, in 1900; and the cheeseburger came along in the 1920s.
hot dogs|hot dog|Fun facts about hot dogs: Americans eat about 20 billion a year; they were once nicknamed "dachshund sausages" after German immigrants' sausages; the record at Nathan's Hot Dog Eating Contest on Coney Island is 76 hot dogs and buns in 10 minutes, set by Joey Chestnut in 2021; and July is National Hot Dog Month.
tacos|taco|Fun facts about tacos: they existed in Mexico long before the Spanish arrived, made with corn tortillas; "al pastor" tacos came from Lebanese immigrants' shawarma style; hard-shell tacos were popularized in the US; and "Taco Tuesday" became a popular weekly tradition.
peppers|chili peppers,hot peppers|Fun facts about chili peppers: their heat comes from capsaicin, which birds can't feel, so birds spread their seeds; heat is measured in Scoville units, from 0 for bell peppers to over 2 million for the hottest; and milk calms the burn better than water.
`;

const FUN_ASKS = (n: string) => [`fun|interesting|cool|surprising|random facts|fact|trivia ${n}`, `tell something interesting|cool ${n}`, `${n} fun|interesting|cool facts|fact|trivia`];
const table = (t: string) => t.trim().split("\n").map((l) => l.split("|"));

/** The Q&A lines for batch 90. */
export function batch90Lines(): string {
  return table(FOOD_FACTS).flatMap(([n, alts, a]) => packLines([n, ...alts.split(",").filter(Boolean)].flatMap((x) => FUN_ASKS(x).flatMap((k) => spelled(k, "x y"))), a)).join("\n");
}
export const BATCH90 = { FOOD_FACTS: table(FOOD_FACTS) };
export const batch90Count = () => BATCH90.FOOD_FACTS.length;
