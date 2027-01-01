// Calories, protein, carbs and fat for the Recipes library, worked out here from each recipe's own ingredients, with no
// AI and nothing sent anywhere (the owner, Jan 1, 2027: "It shouldn't use ai to figure out the calories … you should
// already have that preloaded with the recipes and the option to change the serving size").
//
// Each ingredient line is read for its amount ("1½ cups", "2 to 3 tbsp", "1 can (28 oz)", "6 large eggs"), its unit and
// its food, and the food's numbers per 100 g (USDA FoodData Central, rounded) are scaled by the grams. Salt, spices,
// herbs and water add nothing. Lines "to serve" or "optional" are left out; oil "for frying" counts what's soaked up.
// The result is for one serving (the whole recipe ÷ its servings), rounded, and can always be changed when logging.

export type Nutrition = { kcal: number; p: number; c: number; f: number };
/** A food: what it matches, its numbers per 100 g, and how many grams a cup, a tablespoon or one of it weighs. */
type Food = [match: RegExp, kcal: number, p: number, c: number, f: number, grams: { cup?: number; each?: number; slice?: number }];

// Longer, more specific names come first (the first match wins).
const FOODS: Food[] = [
  // Names that would otherwise match something else first
  [/\bbroth\b|\bstock\b|\bdashi\b|\bbouillon\b/, 5, 0.6, 0.4, 0.2, { cup: 240 }],
  [/\begg noodles\b/, 384, 14, 71, 4.4, { cup: 45 }],
  // Added with the 1,000 new library recipes (Jan 1, 2027)
  [/\bveal\b/, 172, 24, 0, 8, { each: 170 }],
  [/\btapioca pearls\b|\bboba\b|\bsago\b/, 358, 0.2, 89, 0, { cup: 152 }],
  [/\bcassava\b|\byuca\b/, 160, 1.4, 38, 0.3, { cup: 206, each: 400 }],
  [/\bhummus\b/, 166, 8, 14, 10, { cup: 246 }],
  [/\bred bean paste\b|\banko\b/, 240, 5, 50, 0.5, { cup: 300 }],
  [/\burad dal\b|\bmoong dal\b|\bsplit urad\b|\bmung beans?\b/, 341, 25, 59, 1.6, { cup: 200 }],
  [/\bpopped popcorn\b|\bpopcorn\b/, 387, 13, 78, 4.5, { cup: 8 }],
  [/\bpeanut butter\b|\btahini\b|\balmond butter\b/, 590, 24, 20, 50, { cup: 256 }],
  [/\bice cream\b|\bgelato\b/, 207, 3.5, 24, 11, { cup: 132 }],
  [/\bcorn tortillas?\b/, 218, 5.7, 45, 2.8, { each: 26 }],
  [/\b(flour )?tortillas?\b|\bwraps?\b/, 300, 8, 50, 7, { each: 50 }],
  [/\bdressing\b|\bvinaigrette\b|\baioli\b|\branch\b/, 450, 1, 5, 48, { cup: 240 }],
  [/\bbuttermilk\b/, 40, 3.3, 4.8, 0.9, { cup: 245 }],
  [/\blettuce\b/, 15, 1.4, 2.9, 0.2, { each: 300, cup: 50 }],
  [/\bcroutons\b/, 407, 12, 74, 6.6, { cup: 30 }],
  [/\bempanada discs?\b|\bwonton wrappers?\b|\bdumpling wrappers?\b|\bgyoza wrappers?\b/, 300, 9, 55, 5, { each: 40 }],
  [/\bfresh (wide )?rice noodles\b/, 190, 2, 42, 1, { cup: 175 }],
  [/\blamb (rib |loin )?chops?\b/, 280, 17, 0, 23, { each: 90 }],
  [/\bcoconut milk\b|\bcoconut cream\b/, 197, 2, 2.8, 21, { cup: 240 }],
  [/\bsweet potato(es)?\b|\byams?\b/, 86, 1.6, 20, 0.1, { each: 200, cup: 135 }],
  // Oils and fats
  [/\b(olive|vegetable|canola|sesame|peanut|avocado|coconut|neutral|frying)?\s*oil\b/, 884, 0, 0, 100, { cup: 218 }],
  [/\bghee\b/, 900, 0, 0, 100, { cup: 205 }],
  [/\bbutter\b/, 717, 0.9, 0.1, 81, { cup: 227, each: 113 }],
  [/\blard\b|\bshortening\b/, 900, 0, 0, 100, { cup: 205 }],
  [/\bmayonnaise\b|\bmayo\b/, 680, 1, 0.6, 75, { cup: 220 }],
  // Dairy and eggs
  [/\begg yolks?\b|\byolks?\b/, 322, 16, 3.6, 27, { each: 17 }],
  [/\begg whites?\b/, 52, 11, 0.7, 0.2, { each: 33 }],
  [/\beggs?\b/, 143, 12.6, 0.7, 9.5, { each: 50 }],
  [/\bheavy cream\b|\bwhipping cream\b|\bdouble cream\b|\bwhipped cream\b/, 340, 2.8, 2.7, 36, { cup: 238 }],
  [/\bhalf-and-half\b/, 131, 3, 4.3, 11.5, { cup: 242 }],
  [/\bsour cream\b|\bcrème fraîche\b|\bcreme fraiche\b/, 198, 2.4, 4.6, 19, { cup: 230 }],
  [/\bcream cheese\b|\bmascarpone\b/, 342, 6, 4, 34, { cup: 232 }],
  [/\bsweetened condensed milk\b/, 321, 7.9, 54, 8.7, { cup: 306 }],
  [/\bevaporated milk\b/, 134, 6.8, 10, 7.6, { cup: 252 }],
  [/\bcoconut milk\b|\bcoconut cream\b/, 197, 2, 2.8, 21, { cup: 240 }],
  [/\bcream\b/, 195, 2.7, 3.7, 19, { cup: 240 }],
  [/\bgreek yogurt\b/, 97, 9, 3.6, 5, { cup: 245 }],
  [/\byogh?urt\b/, 61, 3.5, 4.7, 3.3, { cup: 245 }],
  [/\bbuttermilk\b/, 40, 3.3, 4.8, 0.9, { cup: 245 }],
  [/\b(oat|almond|soy) milk\b/, 45, 1, 6, 1.5, { cup: 240 }],
  [/\bmilk\b/, 61, 3.2, 4.8, 3.3, { cup: 244 }],
  [/\bricotta\b|\bcottage cheese\b/, 174, 11, 3, 13, { cup: 246 }],
  [/\bparmesan\b|\bparmigiano\b|\bpecorino\b|\bgrana\b/, 420, 35, 3.2, 28, { cup: 90 }],
  [/\bfeta\b|\bqueso fresco\b|\bcotija\b|\bpaneer\b/, 280, 16, 3, 22, { cup: 150 }],
  [/\bmozzarella\b|\bburrata\b|\bhalloumi\b/, 280, 24, 3, 20, { cup: 112, slice: 28 }],
  [/\bcheddar\b|\bmonterey jack\b|\bjack\b|\bgruy[eè]re\b|\bswiss\b|\bprovolone\b|\bamerican cheese\b|\bcolby\b|\bfontina\b|\bgouda\b|\bemmental\b|\bbrie\b|\bgoat cheese\b|\bblue cheese\b|\bcheeses?\b/, 400, 24, 2, 33, { cup: 113, slice: 21, each: 150 }],
  // Meat, poultry, fish
  [/\bbacon\b|\blardons?\b|\bpancetta\b/, 541, 37, 1.4, 42, { slice: 12, cup: 150 }],
  [/\bchorizo\b|\bsausages?\b|\bkielbasa\b|\bbratwurst\b|\bhot dogs?\b|\bpepperoni\b|\bsalami\b|\bcured meats?\b|\bcharcuterie\b/, 300, 14, 2, 26, { each: 75, slice: 10 }],
  [/\bprosciutto\b|\bham\b/, 180, 22, 1.5, 9, { slice: 15, cup: 140 }],
  [/\bground (beef|chuck)\b|\bbeef mince\b|\bground beef or lamb\b/, 254, 17, 0, 20, { cup: 225 }],
  [/\bground (pork|lamb|turkey|chicken)\b/, 230, 17, 0, 18, { cup: 225 }],
  [/\b(rib-?eye|strip|sirloin|flank|skirt|tenderloin|chuck|brisket|short ribs?|steaks?|beef)\b/, 230, 26, 0, 14, { each: 280, cup: 225 }],
  [/\b(pork shoulder|pork belly|pork butt)\b/, 280, 17, 0, 23, { cup: 225 }],
  [/\b(pork chops?|pork loin|pork tenderloin|pork)\b/, 180, 21, 0, 10, { each: 200, cup: 225 }],
  [/\b(lamb|mutton|goat)\b/, 260, 17, 0, 21, { cup: 225 }],
  [/\bchicken (thighs?|drumsticks?|legs?|wings?)\b|\bthighs?\b|\bdrumsticks?\b|\bwings?\b/, 210, 18, 0, 15, { each: 110, cup: 225 }],
  [/\bwhole chicken\b/, 215, 18.6, 0, 15, { each: 900 }],
  [/\bchicken breasts?\b|\bchicken\b|\bturkey\b/, 165, 31, 0, 3.6, { each: 200, cup: 140 }],
  [/\bsalmon\b|\btrout\b|\bmackerel\b/, 208, 20, 0, 13, { each: 170 }],
  [/\btuna\b/, 130, 28, 0, 1.5, { each: 140, cup: 150 }],
  [/\bshrimp\b|\bprawns?\b|\bscallops?\b|\bcrab\b|\blobster\b|\bsquid\b|\bcalamari\b|\bmussels\b|\bclams\b|\boysters\b/, 100, 20, 1, 1.5, { cup: 150, each: 15 }],
  [/\b(cod|catfish|white fish|tilapia|halibut|haddock|snapper|sea bass|fish)\b/, 90, 20, 0, 1, { each: 170 }],
  [/\banchov(y|ies)\b/, 210, 29, 0, 10, { each: 4 }],
  [/\btofu\b/, 76, 8, 1.9, 4.8, { cup: 250 }],
  // Grains, breads, pasta
  [/\b(all-purpose|bread|cake|whole wheat|self-rising|plain)?\s*flour\b/, 364, 10, 76, 1, { cup: 125 }],
  [/\bcornstarch\b|\bcorn starch\b|\bcornflour\b/, 381, 0.3, 91, 0.1, { cup: 128 }],
  [/\bcornmeal\b|\bpolenta\b|\bmasa\b|\bgrits\b/, 370, 8, 79, 3.6, { cup: 150 }],
  [/\bpanko\b|\bbreadcrumbs?\b|\bcroutons\b/, 395, 13, 72, 5, { cup: 110 }],
  [/\brolled oats\b|\boats\b|\boatmeal\b|\bgranola\b/, 389, 13, 66, 7, { cup: 90 }],
  [/\bcooked (short-grain |long-grain |white |brown |jasmine |basmati )?rice\b|\bday-old rice\b|\bleftover rice\b/, 130, 2.7, 28, 0.3, { cup: 160 }],
  [/\brice noodles\b|\bvermicelli\b|\bglass noodles\b/, 360, 6, 80, 0.6, { cup: 90 }],
  [/\b(arborio|jasmine|basmati|long-grain|short-grain|sushi|brown|wild|white)?\s*rice\b/, 360, 7, 79, 0.6, { cup: 190 }],
  [/\bquinoa\b|\bcouscous\b|\bbulgur\b|\bfarro\b|\bbarley\b/, 365, 13, 70, 3, { cup: 175 }],
  [/\b(spaghetti|linguine|fettuccine|penne|rigatoni|macaroni|pasta|noodles|orzo|lasagna sheets|lasagne|ramen noodles|udon|soba|ziti|farfalle|fusilli|orecchiette|pappardelle|tagliatelle|gnocchi|shells)\b/, 371, 13, 75, 1.5, { cup: 100, each: 15 }],
  [/\bcorn tortillas?\b/, 218, 5.7, 45, 2.8, { each: 26 }],
  [/\btortilla chips\b|\bchips\b/, 490, 7, 63, 23, { cup: 28 }],
  [/\bpita\b|\bnaan\b|\bflatbreads?\b/, 275, 9, 55, 1.2, { each: 60 }],
  [/\b(buns?|rolls?|bagels?|english muffins?|croissants?|brioche|baguette|ciabatta|bread|toast|hoagie)\b/, 270, 9, 49, 3.5, { each: 60, slice: 30 }],
  [/\bpuff pastry\b|\bpie crusts?\b|\bpastry\b|\bempanada discs?\b|\bphyllo\b/, 550, 7, 45, 38, { each: 245 }],
  [/\bcrackers\b|\bgraham\b|\bcookies\b|\bladyfingers\b/, 480, 7, 70, 18, { cup: 90, each: 8 }],
  // Beans, nuts, seeds
  [/\b(black|kidney|pinto|white|cannellini|navy|great northern|borlotti)?\s*beans\b(?! sprouts)|\bchickpeas\b|\bgarbanzo\b|\blentils\b|\bsplit peas\b|\bedamame\b/, 130, 8, 22, 0.6, { cup: 170 }],
  [/\bpeanut butter\b|\btahini\b|\balmond butter\b/, 590, 24, 20, 50, { cup: 256 }],
  [/\b(peanuts?|almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|pine nuts|macadamias?|nuts)\b/, 600, 20, 20, 52, { cup: 140 }],
  [/\b(sesame|chia|pumpkin|sunflower|flax|hemp|poppy) seeds\b/, 560, 20, 25, 45, { cup: 145 }],
  [/\bcoconut\b/, 650, 7, 24, 64, { cup: 85 }],
  // Sugar and sweet
  [/\bpowdered sugar\b|\bicing sugar\b|\bconfectioners/, 389, 0, 100, 0, { cup: 120 }],
  [/\bbrown sugar\b|\bpalm sugar\b|\bpiloncillo\b|\bjaggery\b/, 380, 0, 98, 0, { cup: 220 }],
  [/\bsugar\b/, 387, 0, 100, 0, { cup: 200 }],
  [/\bhoney\b|\bmaple syrup\b|\bagave\b|\bmolasses\b|\bcorn syrup\b|\bgolden syrup\b|\bsyrup\b/, 300, 0.3, 78, 0, { cup: 320 }],
  [/\bchocolate chips\b|\bchocolate\b/, 540, 5, 60, 31, { cup: 170 }],
  [/\bcocoa\b/, 228, 20, 58, 14, { cup: 86 }],
  [/\bjam\b|\bjelly\b|\bpreserves\b|\bmarmalade\b/, 250, 0.4, 65, 0, { cup: 320 }],
  [/\bice cream\b|\bgelato\b/, 207, 3.5, 24, 11, { cup: 132 }],
  // Sauces and broths
  [/\bbroth\b|\bstock\b|\bdashi\b/, 5, 0.6, 0.4, 0.2, { cup: 240 }],
  [/\bmarinara\b|\bpasta sauce\b|\btomato sauce\b|\bpizza sauce\b/, 50, 1.5, 8, 1.5, { cup: 250 }],
  [/\btomato paste\b/, 82, 4.3, 19, 0.5, { cup: 262 }],
  [/\bcrushed tomatoes\b|\bdiced tomatoes\b|\bwhole tomatoes\b|\bcanned tomatoes\b|\bfire-roasted tomatoes\b|\bpeeled tomatoes\b|\bpassata\b|\bsan marzano\b/, 32, 1.6, 7, 0.3, { cup: 245 }],
  [/\bketchup\b|\bbarbecue sauce\b|\bbbq sauce\b|\bhoisin\b|\bsweet chili sauce\b|\btonkatsu sauce\b|\bteriyaki\b/, 150, 1.5, 35, 0.5, { cup: 280 }],
  [/\bpesto\b/, 450, 5, 6, 45, { cup: 250 }],
  [/\bsalsa\b|\bpico de gallo\b/, 30, 1.5, 6, 0.2, { cup: 260 }],
  [/\bcurry paste\b|\bgochujang\b|\bmiso\b/, 200, 8, 30, 5, { cup: 275 }],
  [/\bwine\b|\bsake\b|\bmirin\b|\bbeer\b/, 110, 0.2, 10, 0, { cup: 240 }],
  [/\bjuice\b/, 40, 0.5, 9, 0.2, { cup: 244 }],
  // Fruit and vegetables
  [/\bpotato(es)?\b(?! starch)/, 77, 2, 17, 0.1, { each: 200, cup: 150 }],
  [/\bsweet potato(es)?\b|\byams?\b/, 86, 1.6, 20, 0.1, { each: 200, cup: 135 }],
  [/\bavocados?\b/, 160, 2, 8.5, 15, { each: 150, cup: 150 }],
  [/\bbananas?\b/, 89, 1.1, 23, 0.3, { each: 118, cup: 150 }],
  [/\bapples?\b|\bpears?\b/, 55, 0.3, 14, 0.2, { each: 180, cup: 125 }],
  [/\braisins\b|\bdates\b|\bdried (cranberries|apricots|fruit)\b/, 300, 3, 79, 0.5, { cup: 150, each: 8 }],
  [/\b(berries|blueberries|strawberries|raspberries|blackberries|cherries|grapes|mango|pineapple|peaches|peach|watermelon|melon|oranges?|fruit|plums?|figs?|pomegranate)\b/, 55, 0.8, 13, 0.3, { cup: 150, each: 150 }],
  [/\bcorn\b/, 86, 3.3, 19, 1.4, { cup: 150, each: 100 }],
  [/\bpeas\b/, 81, 5.4, 14, 0.4, { cup: 145 }],
  [/\bonions?\b|\bshallots?\b|\bleeks?\b/, 40, 1.1, 9.3, 0.1, { each: 110, cup: 160 }],
  [/\bolives\b/, 145, 1, 4, 15, { cup: 135, each: 4 }],
  [/\b(tomato(es)?|bell peppers?|peppers?|zucchini|eggplants?|aubergine|carrots?|celery|cucumbers?|mushrooms?|cremini|shiitake|broccoli|cauliflower|cabbage|kale|spinach|lettuce|romaine|arugula|greens|chard|bok choy|green beans|asparagus|squash|pumpkin|beets?|radish(es)?|turnips?|parsnips?|fennel|okra|bean sprouts|snow peas|sugar snap peas|artichokes?|scallions?|jalape[nñ]os?|chiles?|chilies|poblanos?|tomatillos?|vegetables)\b/, 25, 1.3, 5, 0.2, { each: 120, cup: 100 }],
];

// What adds nothing (salt, spices, herbs, water, baking powder) or is only for the table.
const NOTHING = /\b(salt|(?<!(bell|red|green|yellow|orange|sweet|poblano|banana) )pepper(corns)?\b(?!s)|water|ice|baking (powder|soda)|yeast|vanilla|extract|cumin|paprika|cinnamon|nutmeg|turmeric|oregano|thyme|rosemary|basil|parsley|cilantro|coriander|dill|mint|chives|sage|bay lea(f|ves)|cloves\b(?! garlic)|allspice|cardamom|saffron|star anise|five-spice|garam masala|curry powder|chili (flakes|powder)|cayenne|flakes|seasoning|spice|zest|garlic|ginger|lemongrass|lime leaves|curry leaves|vinegar|soy sauce|tamari|fish sauce|worcestershire|hot sauce|sriracha|mustard|capers|gelatin|food coloring|sprinkles)\b/;
const TAIL = /\b(to serve|for serving|to garnish|for garnish|optional|for the pan|for greasing|for dusting)\b/;

const FRACTIONS: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875, "⅕": 0.2 };
const NUM = "(\\d+(?:\\.\\d+)?(?:\\s*[¼½¾⅓⅔⅛⅜⅝⅞⅕])?|[¼½¾⅓⅔⅛⅜⅝⅞⅕]|\\d+\\/\\d+)";
const num = (s: string): number => {
  s = s.trim();
  if (/^\d+\/\d+$/.test(s)) { const [a, b] = s.split("/").map(Number); return b ? a / b : 0; }
  let n = 0;
  for (const ch of s) if (FRACTIONS[ch]) n += FRACTIONS[ch];
  const d = parseFloat(s);
  return (Number.isNaN(d) ? 0 : d) + n;
};

/** The amount at the start of a line: "1½", "2 to 3" (the middle), "1-2", or none. */
export function amountOf(line: string): { qty: number; rest: string } | null {
  const m = new RegExp(`^\\s*${NUM}(?:\\s*(?:to|-|–|or)\\s*${NUM})?\\s*`).exec(line);
  if (!m) return null;
  const a = num(m[1]), b = m[2] ? num(m[2]) : a;
  return { qty: (a + b) / 2, rest: line.slice(m[0].length) };
}

const UNITS: [RegExp, (food: Food | null, paren: number | null) => number][] = [
  [/^(cups?|c\.)\b/, (f) => f?.[5].cup ?? 240],
  [/^(tablespoons?|tbsps?|tbs)\b/, (f) => (f?.[5].cup ?? 240) / 16],
  [/^(teaspoons?|tsps?)\b/, (f) => (f?.[5].cup ?? 240) / 48],
  [/^(pounds?|lbs?)\b/, () => 453.6],
  [/^(ounces?|oz)\b/, () => 28.35],
  [/^(kilograms?|kg)\b/, () => 1000],
  [/^(grams?|g)\b/, () => 1],
  [/^(liters?|litres?|l)\b/, (f) => (f?.[5].cup ?? 240) * 4.2],
  [/^(milliliters?|ml)\b/, (f) => (f?.[5].cup ?? 240) / 240],
  [/^(pints?)\b/, (f) => (f?.[5].cup ?? 240) * 2],
  [/^(quarts?)\b/, (f) => (f?.[5].cup ?? 240) * 4],
  [/^(cans?|tins?|jars?|packages?|pkgs?|bags?|boxes?|blocks?)\b/, (_f, paren) => paren ?? 400],
  [/^(sticks?)\b/, () => 113],
  [/^(slices?|strips?|rashers?)\b/, (f) => f?.[5].slice ?? 30],
  [/^(sheets?)\b/, (f, paren) => paren ?? f?.[5].each ?? 245],
  [/^(cloves?|sprigs?|pinch(es)?|dash(es)?|handfuls?)\b/, () => 0],
  [/^(heads?)\b/, (f) => (f?.[5].each ?? 120) * 5],
  [/^(bunch(es)?)\b/, () => 100],
];

function foodOf(name: string): Food | null {
  for (const f of FOODS) if (f[0].test(name)) return f;
  return null;
}

/** One ingredient line's numbers, for the whole amount written. A line that lists several ("Crust: 1 cup butter,
 *  ½ cup sugar, 2 cups flour") is each of them added up. */
export function lineNutrition(raw: string): Nutrition {
  const lower = raw.toLowerCase().replace(/,?\s*plus (more|extra)\b.*$/, "").trim();
  const label = /^([a-z][a-z ]{1,30}):\s*/.exec(lower);
  if (label) {
    return lower.slice(label[0].length).split(/,\s*(?=[\d¼½¾⅓⅔⅛])/).map(oneLine).reduce((t, n) => ({ kcal: t.kcal + n.kcal, p: t.p + n.p, c: t.c + n.c, f: t.f + n.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  }
  return oneLine(lower);
}

function oneLine(text: string): Nutrition {
  const none = { kcal: 0, p: 0, c: 0, f: 0 };
  let line = text.trim();
  if (TAIL.test(line) && !/\bfor frying\b/.test(line) && !amountOf(line)) return none;
  // "Oil for frying": what's soaked up, about 3 tablespoons for the recipe.
  if (/\bfor (deep-)?frying\b/.test(line) && !amountOf(line)) line = `3 tbsp ${line}`;
  const parenOz = /\((\d+(?:\.\d+)?)\s*(?:-?\s*)(oz|ounce|g|grams?|lb)\b/.exec(line);
  const paren = parenOz ? Number(parenOz[1]) * (parenOz[2] === "oz" || parenOz[2] === "ounce" ? 28.35 : parenOz[2] === "lb" ? 453.6 : 1) : null;
  const amt = amountOf(line);
  if (!amt) return none;
  let rest = amt.rest.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  let unitGrams: ((f: Food | null, p: number | null) => number) | null = null;
  for (const [re, g] of UNITS) { const m = re.exec(rest); if (m) { unitGrams = g; rest = rest.slice(m[0].length).trim(); break; } }
  const name = rest.replace(/^(of|large|medium|small|extra-large|heaping|level|packed|scant)\s+/g, "").split(",")[0].split(" with ")[0];
  const food = foodOf(name);
  if (!food || (NOTHING.test(name) && !/\b(oil|butter|sugar|flour|cream|milk|cheese)\b/.test(name))) return none;
  const grams = amt.qty * (unitGrams ? unitGrams(food, paren) : paren ?? food[5].each ?? food[5].cup ?? 100);
  const k = grams / 100;
  return { kcal: food[1] * k, p: food[2] * k, c: food[3] * k, f: food[4] * k };
}

/** One serving of a recipe: its ingredients added up, divided by the servings it makes. */
export function recipeNutrition(ingredients: readonly string[], servings: number): Nutrition {
  const t = ingredients.reduce((s, l) => { const n = lineNutrition(l); return { kcal: s.kcal + n.kcal, p: s.p + n.p, c: s.c + n.c, f: s.f + n.f }; }, { kcal: 0, p: 0, c: 0, f: 0 });
  const by = Math.max(1, servings || 1);
  return { kcal: Math.round(t.kcal / by), p: Math.round(t.p / by), c: Math.round(t.c / by), f: Math.round(t.f / by) };
}
