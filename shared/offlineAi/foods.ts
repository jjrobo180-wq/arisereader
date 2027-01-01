// Arise Offline AI: foods it knows, for "I had 2 eggs and toast for breakfast" with no internet. The app's own list
// (shared/familyHealth.ts COMMON_FOODS) plus more everyday foods, with approximate nutrition per serving (rounded
// USDA-style values). Words people say ("toast", "coffee", "oj") point at the right food.
import { COMMON_FOODS } from "../familyHealth";
import { searchFoodList } from "./foodList";

export type OfflineFood = { name: string; serving: string; kcal: number; p: number; c: number; f: number; words: string[] };

// name | serving | kcal | protein | carbs | fat | words people use (comma-separated)
import { FOODS2, FOODS3 } from "./foods2";

const MORE = `
Toast, white|1 slice|79|2.7|14.7|1|toast
Toast with butter|1 slice|115|2.8|14.7|5.1|buttered toast
English muffin|1 muffin|134|4.4|26|1|english muffin
Waffle|1 waffle|218|5.9|25|10.6|waffle,waffles
French toast|1 slice|229|7.7|25|11|french toast
Croissant|1 medium|231|4.7|26|12|croissant
Blueberry muffin|1 muffin|380|5|55|16|muffin
Donut, glazed|1 donut|269|3.7|31|15|donut,doughnut
Granola|1/2 cup|300|7|33|15|granola
Cereal with milk|1 bowl|210|8|35|4|cereal
Hash browns|1 cup|326|3.2|35|20|hash brown,hash browns
Sausage link|2 links|170|7|1|15|sausage
Breakfast burrito|1 burrito|450|20|40|23|breakfast burrito
Omelet, cheese|2 eggs|320|20|2|25|omelet,omelette
Fried egg|1 egg|90|6.3|0.4|7|fried egg
Hard-boiled egg|1 egg|78|6.3|0.6|5.3|boiled egg,hard boiled egg
Yogurt, flavored|1 cup|230|9|42|3|yogurt,yoghurt
Smoothie, fruit|16 oz|300|4|70|1|smoothie
Pear|1 medium|101|0.6|27|0.2|pear
Peach|1 medium|59|1.4|14|0.4|peach
Pineapple|1 cup|82|0.9|22|0.2|pineapple
Mango|1 cup|99|1.4|25|0.6|mango
Cherries|1 cup|87|1.5|22|0.3|cherries
Raspberries|1 cup|64|1.5|15|0.8|raspberries
Cantaloupe|1 cup|54|1.3|13|0.3|cantaloupe,melon
Raisins|1 small box|129|1.3|34|0.2|raisins
Clementine|1 fruit|35|0.6|9|0.1|clementine,cutie,mandarin
Kiwi|1 fruit|42|0.8|10|0.4|kiwi
Tomato|1 medium|22|1.1|4.8|0.2|tomato
Spinach, raw|1 cup|7|0.9|1.1|0.1|spinach
Lettuce|1 cup|5|0.5|1|0.1|lettuce
Bell pepper|1 medium|24|1|6|0.2|pepper,bell pepper
Onion|1 medium|44|1.2|10|0.1|onion
Mushrooms|1 cup|15|2.2|2.3|0.2|mushrooms
Celery|1 stalk|6|0.3|1.2|0.1|celery
Peas|1 cup|117|8|21|0.6|peas
Cauliflower|1 cup|25|2|5|0.3|cauliflower
Zucchini|1 cup|19|1.4|3.5|0.4|zucchini
Mashed potatoes|1 cup|237|4|35|9|mashed potatoes
Caesar salad|1 bowl|360|10|14|30|caesar salad
Garden salad|1 bowl|100|3|11|5|salad,side salad
Chicken salad|1 cup|400|30|4|29|chicken salad
Grilled chicken|4 oz|187|35|0|4|grilled chicken,chicken
Fried chicken|1 piece|320|23|11|20|fried chicken
Chicken wings|6 wings|430|38|0|30|wings,chicken wings
Chicken thigh|1 thigh|209|26|0|11|chicken thigh
Rotisserie chicken|4 oz|215|28|0|11|rotisserie chicken
Steak|6 oz|414|46|0|24|steak,sirloin,ribeye
Pork chop|1 chop|235|33|0|10|pork chop
Ham|3 oz|139|18|1.5|7|ham
Hot dog|1 hot dog with bun|290|10|24|17|hot dog,hotdog
Hamburger|1 burger|354|20|29|17|hamburger,burger
Meatballs|4 meatballs|280|17|8|20|meatballs
Shrimp|4 oz|112|27|0|0.3|shrimp
Tilapia|4 oz|145|30|0|3|tilapia,fish
Fish sticks|6 sticks|280|12|26|14|fish sticks
Sushi roll|1 roll (8 pieces)|300|9|40|10|sushi,sushi roll
Spaghetti with meat sauce|1 plate|550|25|70|18|spaghetti
Lasagna|1 piece|400|23|35|18|lasagna
Pepperoni pizza|1 slice|298|13|34|12|pepperoni pizza,pepperoni
Burrito|1 burrito|700|30|80|28|burrito
Quesadilla|1 quesadilla|530|22|40|30|quesadilla
Nachos|1 plate|570|15|60|30|nachos
Fried rice|1 cup|238|5.5|45|4|fried rice
Ramen|1 package|380|9|52|14|ramen,instant noodles
Chicken stir fry|1 plate|450|30|45|15|stir fry
Grilled cheese|1 sandwich|370|13|30|22|grilled cheese
BLT sandwich|1 sandwich|340|12|30|19|blt
Ham sandwich|1 sandwich|350|20|35|13|ham sandwich
Tuna sandwich|1 sandwich|380|22|35|16|tuna sandwich
Sub sandwich|6 inch|420|22|47|15|sub,subway
Wrap, chicken|1 wrap|450|28|40|18|wrap
Tomato soup|1 cup|160|3|21|7|tomato soup
Chili|1 cup|260|18|22|11|chili
Beef stew|1 cup|245|17|16|12|stew
Pretzels|1 oz|108|2.9|23|0.8|pretzels
Popcorn|3 cups|93|3|19|1|popcorn
Crackers|5 crackers|80|1|10|4|crackers
Tortilla chips|1 oz|140|2|18|7|tortilla chips,chips and salsa
Salsa|2 tbsp|10|0.5|2|0|salsa
Guacamole|1/4 cup|90|1|5|8|guacamole,guac
Trail mix|1/4 cup|175|5|17|11|trail mix
Cashews|1 oz|157|5.2|8.6|12|cashews
Peanuts|1 oz|161|7.3|4.6|14|peanuts
Walnuts|1 oz|185|4.3|3.9|18|walnuts
Protein bar|1 bar|200|20|22|7|protein bar
Rice cake|1 cake|35|0.7|7.3|0.3|rice cake
Brownie|1 brownie|230|3|30|12|brownie
Cake, frosted|1 slice|350|3|50|15|cake,birthday cake
Cupcake|1 cupcake|240|2|35|10|cupcake
Pie, apple|1 slice|300|2.4|43|14|pie,apple pie
Candy bar|1 bar|250|4|30|13|candy bar,chocolate bar
Dark chocolate|1 oz|170|2|13|12|dark chocolate,chocolate
Gummy candy|1 oz|100|2|23|0|gummies,gummy bears,candy
Frozen yogurt|1/2 cup|110|3|19|3|frozen yogurt,froyo
Milkshake|16 oz|580|15|80|22|milkshake,shake
Soda, diet|12 oz|0|0|0|0|diet soda,diet coke,coke zero
Sweet tea|16 oz|180|0|45|0|sweet tea
Tea, unsweetened|8 oz|2|0|0.5|0|tea,green tea
Coffee with cream and sugar|8 oz|70|1|9|3.5|coffee with cream
Cappuccino|12 oz|110|6|9|5|cappuccino
Iced coffee, sweetened|16 oz|200|3|35|5|iced coffee
Hot chocolate|8 oz|190|8|27|6|hot chocolate,cocoa
Apple juice|8 oz|114|0.2|28|0.3|apple juice
Lemonade|8 oz|99|0.2|26|0.1|lemonade
Sports drink|20 oz|140|0|36|0|gatorade,sports drink,powerade
Energy drink|8 oz|110|0|28|0|energy drink,red bull,monster
Chocolate milk|8 oz|208|8|26|8.5|chocolate milk
Almond milk|1 cup|39|1|3.4|2.5|almond milk
Oat milk|1 cup|120|3|16|5|oat milk
Light beer|12 oz|103|0.9|5.8|0|light beer
Cocktail, margarita|1 drink|274|0|36|0|margarita,cocktail
Spirits|1.5 oz|97|0|0|0|shot,vodka,whiskey,tequila,rum
Big Mac|1 sandwich|590|25|46|34|big mac
Chicken sandwich, fast food|1 sandwich|440|28|41|19|chicken sandwich
Burrito bowl|1 bowl|650|35|70|22|burrito bowl,chipotle bowl
Pad thai|1 plate|650|20|80|25|pad thai
Orange chicken|1 cup|490|14|51|23|orange chicken
Egg roll|1 roll|220|7|24|10|egg roll
Dumplings|6 dumplings|300|12|36|12|dumplings,potstickers
Oatmeal with fruit|1 bowl|250|6|48|4|oatmeal with fruit
Avocado toast|1 slice|240|6|24|14|avocado toast
Jelly|1 tbsp|56|0|14|0|jelly,jam
Honey|1 tbsp|64|0|17|0|honey
Sugar|1 tsp|16|0|4|0|sugar
Mayonnaise|1 tbsp|94|0.1|0.1|10|mayo,mayonnaise
Ketchup|1 tbsp|20|0.2|5|0|ketchup
Cream cheese|2 tbsp|99|1.7|1.6|9.8|cream cheese
Mozzarella|1 oz|85|6.3|0.7|6.3|mozzarella
Sour cream|2 tbsp|57|0.7|1.3|5.6|sour cream
`;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9& ]+/g, " ").split(/\s+/).filter(Boolean);
const own: OfflineFood[] = COMMON_FOODS.map((f) => ({ name: f.name, serving: f.serving, kcal: f.calories, p: f.protein, c: f.carbs, f: f.fat, words: [f.name.toLowerCase().replace(/,.*$/, "").replace(/\s*\(.*\)/, "")] }));
const extra: OfflineFood[] = `${MORE.trim()}\n${FOODS2.trim()}\n${FOODS3.trim()}`.split("\n").map((line) => {
  const [name, serving, kcal, p, c, f, w] = line.split("|");
  return { name, serving, kcal: Number(kcal.replace(/,/g, "")), p: Number(p), c: Number(c), f: Number(f), words: w.split(",").map((x) => x.trim()) };
});
// Plain words for the app's own foods too.
const ALIAS: Record<string, string> = { "Egg, large": "egg,eggs", "Coffee, black": "coffee,black coffee", "Orange juice": "orange juice,oj", "Cola": "cola,coke,pepsi,soda", "Milk, 2%": "milk", "Banana": "banana,bananas", "Apple": "apple,apples", "Orange": "orange,oranges", "Cheese pizza": "pizza,cheese pizza", "French fries": "fries,french fries", "White rice, cooked": "rice,white rice", "Pasta, cooked": "pasta,noodles", "Chicken nuggets": "nuggets,chicken nuggets", "Beer": "beer,beers", "Wine": "wine,glass of wine", "Peanut butter": "peanut butter,pb", "Bagel, plain": "bagel", "Latte, 2% milk": "latte", "Protein shake (whey)": "protein shake", "Vanilla ice cream": "ice cream", "Potato chips": "chips,potato chips", "Chocolate chip cookie": "cookie,cookies", "Strawberries": "strawberries", "Blueberries": "blueberries", "Grapes": "grapes", "Watermelon": "watermelon", "Avocado": "avocado", "Broccoli, cooked": "broccoli", "Carrots, raw": "carrots,baby carrots", "Baked potato": "potato,baked potato", "Cheeseburger": "cheeseburger", "Mac & cheese": "mac and cheese,mac & cheese,macaroni", "Granola bar": "granola bar", "Almonds": "almonds", "Hummus": "hummus", "Salmon, cooked": "salmon", "Bacon": "bacon", "Pancakes": "pancakes,pancake", "Oatmeal, cooked": "oatmeal,oats", "Greek yogurt, plain nonfat": "greek yogurt", "String cheese": "string cheese", "Cheddar cheese": "cheese,cheddar", "Turkey sandwich": "turkey sandwich", "PB&J sandwich": "pb&j,pbj,peanut butter and jelly", "Beef taco, crunchy": "taco,tacos", "Chicken noodle soup": "chicken noodle soup,soup", "Corn on the cob": "corn", "Green beans, cooked": "green beans", "Black beans": "beans,black beans", "Tofu, firm": "tofu", "Brown rice, cooked": "brown rice", "Sweet potato, baked": "sweet potato", "Whole wheat bread": "wheat bread", "White bread": "bread", "Scrambled eggs": "scrambled eggs", "Ground beef 85%, cooked": "ground beef", "Tuna, canned in water": "tuna", "Butter": "butter", "Olive oil": "olive oil", "Cucumber": "cucumber", "Salad greens": "greens", "Ranch dressing": "ranch", "Cottage cheese, 2%": "cottage cheese", "Milk, whole": "whole milk", "Flour tortilla": "tortilla", "Corn tortilla": "corn tortilla", "Turkey deli meat": "turkey", "Chicken breast, cooked": "chicken breast" };
for (const f of own) if (ALIAS[f.name]) f.words = ALIAS[f.name].split(",");
export const OFFLINE_FOODS: OfflineFood[] = [...own, ...extra];

const singular = (w: string) => w.replace(/(ies)$/, "y").replace(/(oes)$/, "o").replace(/([^s])s$/, "$1");
/** The food a phrase means ("two scrambled eggs" → Scrambled eggs), or null. Longest matching word wins. */
export function findFood(phrase: string): OfflineFood | null {
  const p = ` ${words(phrase).map(singular).join(" ")} `;
  let best: OfflineFood | null = null, bestLen = 0, bestWords = 0;
  for (const f of OFFLINE_FOODS) for (const w of f.words) {
    const k = ` ${words(w).map(singular).join(" ")} `;
    if (k.trim() && p.includes(k) && k.length > bestLen) { best = f; bestLen = k.length; bestWords = k.trim().split(" ").length; }
  }
  // The big USDA list (./foodList, once the phone has it): it wins when it matches more of what was said
  // ("McDonald's double cheeseburger" is McDonald's own, not any double cheeseburger), or when nothing built in does.
  const big = searchFoodList(phrase);
  if (big && (!best || big.matched > bestWords)) return big.food;
  return best;
}
