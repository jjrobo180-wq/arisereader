// Knowledge batch 17 for Arise Offline AI (Dec 25, 2026), sent from the server: soups, salads, pasta shapes, sauces
// and dressings, sandwiches, breakfast dishes and a few more desserts and baked goods.
// Probed first: only what the app couldn't answer. Rows: "name|other names, comma separated|answer".
import { entryLines, rows, ASK_FOOD } from "./offlineAiPackBatch3";

export const SOUPS_SALADS = rows(`
minestrone|minestrone soup|Minestrone is a thick Italian vegetable soup, usually with beans, tomatoes, onions, carrots, celery and small pasta or rice. There's no single recipe; cooks use whatever vegetables are in season. A Parmesan rind simmered in the pot adds rich flavor.
tomato soup|cream of tomato soup|Tomato soup is a soup made mainly from tomatoes, often blended smooth with onion, garlic and stock, sometimes with cream. In the US it's a classic comfort food paired with a grilled cheese sandwich for dipping.
split pea soup|pea soup|Split pea soup is a thick soup of dried split peas simmered with onions, carrots and often a ham bone or smoked ham, until the peas break down into a creamy purée. Split peas don't need soaking.
vichyssoise||Vichyssoise is a smooth, creamy soup of leeks, potatoes, onions, cream and chicken stock, traditionally served cold and sprinkled with chives. It was popularized in New York in the early 1900s by French chef Louis Diat.
wedding soup|italian wedding soup|Italian wedding soup is a broth with small meatballs, leafy greens like escarole or spinach, and tiny pasta. The name comes from the Italian minestra maritata, "married soup," meaning the greens and meat go well together, not a soup served at weddings.
egg drop soup||Egg drop soup is a Chinese soup made by slowly drizzling beaten eggs into hot, seasoned chicken broth, forming silky ribbons. It's often thickened slightly with cornstarch and topped with green onions.
hot and sour soup||Hot and sour soup is a Chinese soup that's spicy from white pepper and sour from vinegar, with mushrooms, tofu, bamboo shoots and egg ribbons in a thickened broth. Versions often include pork.
tom yum|tom yum soup|Tom yum is a hot and sour Thai soup flavored with lemongrass, kaffir lime leaves, galangal, lime juice, fish sauce and chilies, usually with shrimp (tom yum goong). Tom yum nam khon adds coconut milk or evaporated milk for a creamy version.
caesar salad||A Caesar salad is romaine lettuce and croutons tossed in a creamy dressing of olive oil, lemon juice, egg, Parmesan, garlic and anchovies or Worcestershire sauce. It's credited to Caesar Cardini, an Italian-born restaurateur in Tijuana, Mexico, in 1924.
cobb salad||A Cobb salad is a main-course salad of chopped lettuce topped with rows of chicken, bacon, hard-boiled egg, avocado, tomato and blue cheese, with a vinaigrette. It was created at the Brown Derby restaurant in Hollywood in the 1930s and named after owner Robert Cobb.
greek salad|horiatiki|A Greek salad (horiatiki) is tomatoes, cucumbers, onions, green peppers and Kalamata olives, topped with a slab of feta cheese, dressed with olive oil and oregano. The traditional version has no lettuce.
waldorf salad||A Waldorf salad is chopped apples, celery and walnuts (and often grapes) mixed with mayonnaise, served on lettuce. It was created at the Waldorf-Astoria hotel in New York City in the 1890s.
caprese salad|insalata caprese|A Caprese salad is slices of fresh mozzarella, tomato and basil, drizzled with olive oil and seasoned with salt. It's from the island of Capri, and its colors match the Italian flag. Some add a balsamic glaze.
nicoise salad|salade nicoise|A Niçoise salad, from Nice, France, is tuna, hard-boiled eggs, tomatoes, black olives, anchovies and often green beans and potatoes, dressed with vinaigrette.
potato salad||Potato salad is boiled, cubed potatoes mixed with a dressing. American-style uses mayonnaise, mustard, celery, onion and often egg; German-style uses a warm vinegar-and-bacon dressing. Keep mayonnaise salads cold, and don't leave them out more than 2 hours.
coleslaw|cole slaw,slaw|Coleslaw is shredded raw cabbage and carrot mixed with a creamy mayonnaise or tangy vinegar dressing, served as a side with barbecue and fried chicken. The name comes from the Dutch koolsla, "cabbage salad."
`);

export const PASTA_SAUCE = rows(`
spaghetti||Spaghetti is long, thin, round Italian pasta, one of the most popular pasta shapes in the world. Classic dishes include spaghetti with tomato sauce, spaghetti carbonara and spaghetti aglio e olio (garlic and olive oil). Its name means "little strings" in Italian.
penne||Penne is short, tube-shaped Italian pasta cut diagonally at the ends, like a quill pen, which is what its name means. Its ridges (penne rigate) hold sauce well, so it's good with chunky sauces like arrabbiata and vodka sauce.
fettuccine|fettucine|Fettuccine is flat, ribbon-shaped Italian egg pasta, wider than linguine, from Rome. It's best known in fettuccine Alfredo, made with butter and Parmesan, and it pairs well with rich, creamy sauces.
linguine|linguini|Linguine is long, flat, narrow Italian pasta, between spaghetti and fettuccine in width. Its name means "little tongues." It's classic with seafood sauces, like linguine with clam sauce, and with pesto.
rigatoni||Rigatoni is large, ridged tube pasta from southern Italy, wider and shorter than penne with square-cut ends. Its big tubes and ridges catch hearty meat sauces and baked dishes.
orzo|risoni|Orzo is small pasta shaped like grains of rice; the word means "barley" in Italian. It's used in soups, salads and side dishes and cooks in about 8 to 10 minutes.
farfalle|bow tie pasta|Farfalle is bow tie or butterfly-shaped pasta; its name means "butterflies" in Italian. It holds up well in pasta salads and with light, creamy or tomato sauces.
macaroni|elbow macaroni|Macaroni is short, curved, tube-shaped dried pasta, often called elbow macaroni. In the US it's the classic pasta for macaroni and cheese and macaroni salad. Thomas Jefferson brought a pasta machine home from Europe and served macaroni at the White House.
tortellini||Tortellini are small, ring-shaped stuffed pasta from the Emilia region of Italy, filled with meat, cheese or both. Legend says their shape was inspired by Venus's belly button. They're served in broth or with cream or butter sauces.
marinara sauce|marinara|Marinara is a simple Italian tomato sauce of tomatoes, garlic, olive oil and herbs like basil and oregano, cooked fairly quickly. In the US it's used on pasta, pizza and as a dip for mozzarella sticks.
alfredo sauce|fettuccine alfredo|Alfredo sauce is a rich, creamy pasta sauce of butter and Parmesan cheese, and in the US version, heavy cream. The original fettuccine Alfredo was created by Alfredo di Lelio in Rome in the early 1900s and was just butter, cheese and pasta.
bechamel|bechamel sauce,white sauce|Béchamel is a classic French white sauce made by whisking milk into a roux of butter and flour until thick and smooth, seasoned with salt and nutmeg. It's the base of lasagna, moussaka, mac and cheese and many other sauces.
hollandaise|hollandaise sauce|Hollandaise is a rich, buttery French sauce made by whisking egg yolks with lemon juice and slowly adding melted butter until creamy. It's the classic topping for eggs Benedict and asparagus. Keep the heat gentle so the eggs don't scramble.
gravy|gravies|Gravy is a sauce made from the juices and fat left after cooking meat, thickened with flour or cornstarch and seasoned. Brown gravy goes with roast beef, turkey gravy with Thanksgiving dinner, and white sausage gravy over biscuits.
chimichurri||Chimichurri is a bright green sauce from Argentina and Uruguay of chopped parsley, garlic, oregano, olive oil, vinegar and red pepper flakes. It's traditionally served with grilled steak and other meats.
pico de gallo|salsa fresca|Pico de gallo, or salsa fresca, is a fresh, chunky Mexican salsa of chopped tomatoes, onions, cilantro, jalapeños, lime juice and salt. Unlike cooked salsas, it's raw and crisp. Its name means "rooster's beak."
ranch dressing|ranch|Ranch dressing is a creamy American salad dressing and dip made with buttermilk, mayonnaise, garlic, onion and herbs like dill and parsley. It was created by Steve Henson at his Hidden Valley Ranch in California in the 1950s and is the most popular dressing in the US.
vinaigrette|vinaigrette dressing|A vinaigrette is a simple dressing of oil and vinegar, usually about 3 parts oil to 1 part vinegar, seasoned with salt, pepper and often mustard, which helps it stay mixed. It's used on salads, vegetables and as a marinade.
hoisin sauce|hoisin|Hoisin sauce is a thick, dark, sweet and salty Chinese sauce made from fermented soybeans, garlic, vinegar, sugar and spices. It's used as a glaze and dipping sauce, with Peking duck and in stir-fries.
`);

export const SANDWICH_BREAKFAST = rows(`
blt sandwich|blt|A BLT is a sandwich of bacon, lettuce and tomato, usually on toasted bread with mayonnaise. It's one of the most popular sandwiches in the US, especially in summer when tomatoes are ripe.
club sandwich||A club sandwich is a stacked sandwich of toasted bread with turkey or chicken, bacon, lettuce, tomato and mayonnaise, often in three layers, cut into triangles and held with toothpicks. It may have started at a gentlemen's club in New York in the 1890s.
reuben sandwich|reuben|A Reuben is a hot sandwich of corned beef, Swiss cheese, sauerkraut and Russian or Thousand Island dressing on grilled rye bread. Both Omaha, Nebraska, and New York City claim to have invented it in the early 1900s.
grilled cheese|grilled cheese sandwich|A grilled cheese is a hot sandwich of melted cheese between two slices of buttered bread, toasted in a pan until golden and crispy. American cheese melts smoothly, but cheddar, Swiss and mozzarella are popular too. It's a classic with tomato soup.
monte cristo|monte cristo sandwich|A Monte Cristo is a ham and cheese sandwich, often with turkey, dipped in egg batter and fried or griddled like French toast, sometimes dusted with powdered sugar and served with jam. It's an American take on the French croque monsieur.
cuban sandwich|cubano|A Cuban sandwich, or Cubano, is roast pork, ham, Swiss cheese, pickles and mustard on Cuban bread, pressed and toasted until crisp. It became famous in Cuban communities in Tampa and Miami, Florida.
sloppy joe|sloppy joes|A sloppy joe is a hamburger bun filled with ground beef cooked in a sweet, tangy tomato sauce with onions and peppers. It's messy to eat, which is how it got its name. It became popular in the US in the 1930s to 1950s.
omelet|omelette|An omelet is beaten eggs cooked quickly in a pan until set, then folded around fillings like cheese, ham, peppers, onions or mushrooms. A French omelet is soft and pale; an American one is cooked a bit longer and browner.
eggs benedict||Eggs Benedict is a brunch dish of a toasted English muffin topped with Canadian bacon or ham, a poached egg and hollandaise sauce. It was created in New York City in the late 1800s. Eggs Florentine swaps the meat for spinach.
frittata|frittatas|A frittata is an Italian egg dish like an open-faced omelet: eggs mixed with vegetables, cheese or meat, cooked slowly in a skillet and finished in the oven. It's served in wedges, warm or at room temperature.
huevos rancheros||Huevos rancheros is a Mexican breakfast of fried eggs on lightly fried corn tortillas, topped with a warm tomato-chili salsa, often served with refried beans, avocado and rice. The name means "ranch-style eggs."
shakshuka|shakshouka|Shakshuka is a North African and Middle Eastern dish of eggs gently poached in a spiced sauce of tomatoes, peppers, onions and garlic, flavored with cumin and paprika. It's cooked and served in the same pan, with bread for dipping.
granola||Granola is a breakfast food and snack of rolled oats mixed with nuts, honey or another sweetener, and sometimes dried fruit, baked until crisp and golden. It's eaten with milk or yogurt or by the handful. Many store-bought granolas are high in sugar.
hash browns|hashbrowns|Hash browns are shredded or diced potatoes fried until crispy and golden, a classic American breakfast side. Squeezing the water out of shredded potatoes before frying helps them crisp.
scones|scone|Scones are small, lightly sweet British baked goods, a bit like American biscuits, made with flour, butter, milk and baking powder. They're traditionally served with clotted cream and jam for afternoon tea. In the UK, people argue whether to put cream or jam on first.
muffins|muffin|Muffins are small, cake-like quick breads baked in a muffin tin, like blueberry, banana nut and corn muffins, raised with baking powder or soda. Mix the batter only until just combined; overmixing makes them tough. An English muffin is a different, yeast-raised griddle bread.
biscotti|biscotto|Biscotti are crunchy Italian cookies, often with almonds, baked twice: first as a loaf, then sliced and baked again until dry and crisp. The name means "twice-cooked." They're traditionally dipped in coffee or the dessert wine vin santo.
gulab jamun||Gulab jamun is an Indian dessert of soft, deep-fried balls made from milk solids and flour, soaked in a sugar syrup flavored with rose water and cardamom. It's popular at festivals like Diwali and at weddings.
trifle dessert|english trifle,trifle|A trifle is a layered English dessert of sponge cake or ladyfingers soaked in sherry or fruit juice, with fruit, custard and whipped cream, served in a clear glass bowl to show the layers. It's popular at Christmas. "Trifle" also means something unimportant.
`);

/** The Q&A lines for batch 17. */
export function batch17Lines(): string {
  return [...entryLines(SOUPS_SALADS, ASK_FOOD), ...entryLines(PASTA_SAUCE, ASK_FOOD), ...entryLines(SANDWICH_BREAKFAST, ASK_FOOD)].join("\n");
}
export const BATCH17 = { SOUPS_SALADS, PASTA_SAUCE, SANDWICH_BREAKFAST };
export const batch17Count = () => Object.values(BATCH17).reduce((n, l) => n + l.length, 0);
