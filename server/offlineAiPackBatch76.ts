// Knowledge batch 76 for Arise Offline AI (Dec 25, 2026), sent from the server: yoga poses, hairstyles, classic
// cocktails and drinks, teas, a few martial arts and instruments, and differences people ask about (a lake and a
// pond, a herb and a spice, a president and a prime minister…). Probed first: all were unknown, and "a mullet" got
// millet. Rows: "name|other names, comma separated|answer".
import { packLines, spelled } from "./offlineAiPackBatch63";
import { entryLines, rows } from "./offlineAiPackBatch3";

export const YOGA = rows(`
downward dog|downward facing dog,adho mukha svanasana|Downward-facing dog is one of the best-known yoga poses: hands and feet on the mat with hips raised high, so the body forms an upside-down V. It stretches the hamstrings, calves and shoulders and strengthens the arms. Bend your knees if your hamstrings are tight.
warrior pose|warrior one,warrior two,virabhadrasana|Warrior poses are standing yoga poses with a wide lunge. In Warrior I, the hips face forward and the arms reach overhead; in Warrior II, the hips open to the side and the arms stretch out at shoulder height over the legs. They build leg strength, balance and focus.
childs pose|child pose,balasana|Child's pose is a resting yoga pose: kneel, sit back on your heels and fold forward with your forehead on the mat and arms stretched ahead or by your sides. It gently stretches the back, hips and thighs and is used to rest between harder poses.
tree pose|vrksasana|Tree pose is a standing balance yoga pose: stand on one leg and place the other foot on the inner calf or thigh (not on the knee), with hands at the chest or overhead. It improves balance and strengthens the legs and core; a wall nearby helps beginners.
mountain pose|tadasana|Mountain pose is the basic standing yoga pose: stand tall with feet together or hip-width apart, weight even, arms by your sides, shoulders relaxed and the crown of the head lifting. It builds posture and awareness and is the starting point for many standing poses.
plank pose|yoga plank|Plank pose holds the body in a straight line from head to heels, supported on the hands (or forearms) and toes, like the top of a push-up. It strengthens the core, arms and shoulders. Keep the hips from sagging or lifting, and drop the knees to make it easier.
bridge pose|setu bandhasana|Bridge pose is done lying on your back with knees bent and feet flat, then lifting the hips toward the ceiling while the shoulders stay down. It strengthens the glutes, hamstrings and back and stretches the chest and hip flexors.
corpse pose|savasana,shavasana|Corpse pose (savasana) is the final resting pose of most yoga classes: lie flat on your back, arms and legs relaxed and slightly apart, eyes closed, breathing naturally for several minutes. It lets the body relax and take in the practice.
chair pose|utkatasana|Chair pose is a standing yoga pose where you bend your knees and sit back as if into an invisible chair, arms raised overhead, keeping your weight in your heels. It strengthens the thighs, glutes and core and builds heat in the body.
boat pose|navasana|Boat pose is a seated yoga balance: lean back on your sit bones and lift your legs so your body forms a V, arms reaching forward. It strengthens the abs and hip flexors; keep the knees bent or hold behind your thighs to make it easier.
happy baby pose|happy baby,ananda balasana|Happy baby is a relaxing yoga pose: lie on your back, bring your knees toward your armpits and hold the outsides of your feet, with the soles facing the ceiling, gently rocking if you like. It stretches the hips, groin and lower back.
`);

export const HAIR = rows(`
mohawk|mohawk hairstyle,mohican|A mohawk is a hairstyle with the sides of the head shaved and a strip of longer hair down the middle, often spiked up. It's named after the Mohawk people, though the style is more linked to other nations, and it was popular in 1970s and 1980s punk culture.
mullet hairstyle|mullet haircut,mullet hair|A mullet is a haircut that's short at the front and sides and long at the back, often described as "business in the front, party in the back." It was hugely popular in the 1980s and has made a comeback. A mullet is also a kind of fish.
dreadlocks|dreads,locs|Dreadlocks, or locs, are rope-like strands of hair formed by letting hair mat and twist together, or by twisting it on purpose. They have a long history in many cultures, including in Africa, India and among Rastafarians, and they take months to form.
cornrows|cornrow braids|Cornrows are braids made very close to the scalp in straight or curved rows, like rows of corn in a field, a style with roots in Africa going back thousands of years. They can last weeks and are often used as a protective style.
bob haircut|bob hairstyle,bob cut|A bob is a short haircut, usually cut straight around the head at about jaw or chin level, often with or without bangs. It became famous in the 1920s with flappers and has many versions, like the angled bob and the long bob ("lob").
undercut|undercut hairstyle|An undercut is a haircut where the sides and back are shaved or cut very short, with the hair on top left much longer, so there's a sharp contrast. It can be slicked back, parted or worn loose.
fade haircut|fade,skin fade|A fade is a haircut where the hair on the sides and back gets gradually shorter toward the neck and ears, blending smoothly, sometimes down to the skin. There are low, mid and high fades depending on where the shortest part starts.
bun hairstyle|hair bun,top knot,messy bun|A bun is a hairstyle where the hair is gathered and twisted into a round knot on the head, high, low or at the nape of the neck. A top knot sits on the crown, and a messy bun is loose and casual. Ballet dancers wear tight buns.
ponytail|pony tail|A ponytail is a hairstyle where the hair is pulled back and tied at the back of the head with a hair tie, hanging down like a pony's tail. It can be high or low, sleek or loose.
bangs|fringe hair,fringe|Bangs, called a fringe in British English, are hair cut to fall over the forehead. Styles include blunt bangs, cut straight across, side-swept bangs and curtain bangs, which part in the middle and frame the face.
balayage|balayage hair|Balayage is a hair-coloring technique, from the French word for "sweeping," where color is painted by hand onto sections of hair for a soft, natural, sun-kissed look, without the sharp lines of foil highlights. It grows out gracefully, so it needs fewer touch-ups.
hair highlights|highlights,lowlights|Highlights are strands of hair colored lighter than the rest, usually by wrapping them in foil with bleach or dye, to add brightness and dimension. Lowlights are the opposite: strands colored darker. Touch-ups are usually needed every 6 to 12 weeks.
perm|permanent wave,perm hair|A perm, short for "permanent wave," is a chemical treatment that gives straight hair curls or waves by wrapping it around rods and applying a solution that reshapes the hair's bonds. It lasts about 3 to 6 months until the hair grows out.
`);

export const DRINKS = rows(`
pina colada|piña colada|A piña colada is a sweet tropical cocktail of rum, coconut cream and pineapple juice, blended or shaken with ice. It's the national drink of Puerto Rico, where it's said to have been created in San Juan in the 1950s. A virgin piña colada leaves out the rum.
cosmopolitan|cosmo cocktail,cosmo|A cosmopolitan, or cosmo, is a pink cocktail of vodka, orange liqueur (like Cointreau), cranberry juice and fresh lime juice, shaken with ice and served in a martini glass. It became famous in the 1990s through the TV show Sex and the City.
manhattan cocktail|manhattan drink|A Manhattan is a classic cocktail of whiskey (usually rye or bourbon), sweet vermouth and a dash of bitters, stirred with ice and served with a cherry. It dates to the 1870s or 1880s in New York City.
daiquiri|daiquiri cocktail|A daiquiri is a classic cocktail of white rum, fresh lime juice and sugar, shaken with ice, named after a beach near Santiago de Cuba. Frozen and fruit daiquiris, like strawberry, are blended with ice; Ernest Hemingway loved them.
mai tai|mai tai cocktail|A mai tai is a rum cocktail with lime juice, orange liqueur and orgeat (almond syrup), served over ice. It was created in California in the 1940s, credited to Trader Vic's, and its name comes from the Tahitian word for "good."
bloody mary|bloody mary drink|A Bloody Mary is a cocktail of vodka and tomato juice, spiced with Worcestershire sauce, hot sauce, lemon, salt and pepper, and often celery salt and horseradish, served with a celery stalk. It's a classic brunch drink; without vodka it's a Virgin Mary.
negroni|negroni cocktail|A Negroni is an Italian cocktail of equal parts gin, Campari and sweet vermouth, stirred with ice and garnished with an orange peel. It's bitter and strong, and it's said to have been created in Florence around 1919 for Count Camillo Negroni.
arnold palmer|arnold palmer drink|An Arnold Palmer is a nonalcoholic drink of half iced tea and half lemonade, named after the golfer Arnold Palmer, who often ordered it. With vodka added, it's sometimes called a John Daly.
oolong tea|oolong|Oolong tea is a traditional Chinese tea, partly oxidized, so it's between green and black tea in color and flavor, from light and floral to dark and roasted. It's especially famous from Taiwan and China's Fujian province, and it has caffeine.
chamomile tea|chamomile|Chamomile tea is an herbal tea made from the dried, daisy-like flowers of the chamomile plant. It's caffeine-free, with a mild, apple-like flavor, and many people drink it to relax before bed. People allergic to ragweed may react to it.
white tea|white tea leaves|White tea is the least processed kind of tea, made from young tea leaves and buds that are simply withered and dried. It has a delicate, light, slightly sweet flavor and usually a little less caffeine than black tea.
rooibos|rooibos tea,red bush tea,redbush tea|Rooibos, or red bush tea, is an herbal tea from a shrub that grows only in South Africa's Cederberg region. It's naturally caffeine-free, reddish-brown and mildly sweet and nutty, and it's often drunk with milk.
`);

export const MISC = rows(`
didgeridoo|didjeridu|The didgeridoo is a wind instrument of Aboriginal Australians, traditionally a long wooden tube hollowed out by termites, played by vibrating the lips to make a deep, droning sound. Players use circular breathing, breathing in through the nose while still blowing, to keep the sound going.
aikido|aikido martial art|Aikido is a Japanese martial art founded by Morihei Ueshiba in the early 1900s that uses an attacker's own energy and momentum against them, with throws, joint locks and pins, rather than strikes. Its name means roughly "the way of harmonizing energy."
krav maga|krav maga self defense|Krav Maga is a self-defense system developed for the Israel Defense Forces, based on the work of Imi Lichtenfeld in the 1930s and 1940s. It focuses on practical, fast moves to stop real-world attacks, combining strikes, grabs and escapes.
capoeira|capoeira dance|Capoeira is a Brazilian martial art that mixes fighting with dance, acrobatics and music, created by enslaved Africans in Brazil, possibly disguising combat training as dance. Players move in a circle called a roda to the sound of the berimbau, a bow-shaped instrument.
sumo|sumo wrestling|Sumo is Japan's national sport, a form of wrestling where two large wrestlers try to push each other out of a circular ring or make the other touch the ground with anything but their feet. Matches often last only seconds, and it's full of Shinto rituals, like throwing salt to purify the ring.
`);

/** asks (";" between, "|" between words that mean the same)|answer */
export const DIFFS = `
difference lake pond ; lake vs|versus pond ; lake or pond|There's no strict scientific line, but a lake is usually larger and deeper than a pond, deep enough that sunlight doesn't reach the bottom everywhere, so plants can't root across it, and its water forms temperature layers. A pond is small and shallow enough for plants to grow across the bottom.
difference mountain hill ; mountain vs|versus hill ; mountain or hill|There's no universal rule, but a mountain is generally higher and steeper than a hill, with a clear peak. In the UK, a common definition is that a mountain rises above about 610 m (2,000 ft); in the US, about 300 m (1,000 ft) above its surroundings is often used. Hills are lower and more rounded.
difference bay gulf ; bay vs|versus gulf ; gulf or bay|A bay and a gulf are both bodies of sea water partly surrounded by land. A gulf is usually larger, deeper and more enclosed, with a narrower opening, like the Gulf of Mexico. A bay is usually smaller with a wider mouth, though names don't always follow this, like Hudson Bay, which is huge.
difference river stream ; river vs|versus stream ; river or stream|A river is a large, natural flow of water that runs in a channel toward a sea, lake or another river. A stream, creek or brook is smaller and shallower. Streams join to form rivers, and the naming often depends on local custom rather than a fixed size.
difference sea lake ; sea vs|versus lake ; sea or lake|A sea is a large body of salt water that's part of or connected to an ocean, like the Mediterranean. A lake is a body of water surrounded by land, usually fresh. Some salty lakes are called seas, like the Caspian and Dead Sea, which are really lakes.
difference swamp marsh ; swamp vs|versus marsh ; marsh or swamp|Swamps and marshes are both wetlands. A swamp is a wetland dominated by trees and shrubs, like cypress swamps in Louisiana. A marsh is a wetland dominated by grasses, reeds and other soft plants, with few or no trees. A bog has spongy peat and acidic water.
difference village town ; village vs|versus town ; town or village|A village is a small settlement, a town is larger, and a city is larger still, usually with more services and its own government. The exact lines depend on the country: in the UK, city status is granted by the monarch, while in the US, the terms depend on state law rather than size alone.
difference country state ; country vs|versus state|A country is an independent nation with its own government and borders, like France or Japan. "State" can mean the same thing in international law, a sovereign state, but in the US, Australia, India and Mexico, a state is a region within the country, with its own government under the national one.
difference president prime minister ; president vs|versus prime minister|A president is usually a head of state, elected directly or by a legislature; in the US, the president is also head of government. A prime minister leads the government in a parliamentary system and is usually the leader of the largest party in parliament. Some countries, like France, have both.
difference senator representative ; senator vs|versus representative ; senate vs|versus house|In the US Congress, senators serve 6-year terms, with two per state regardless of population, 100 in all. Representatives serve 2-year terms in the House, with seats divided by population, 435 in all. Both must pass a bill for it to become law.
difference law bill ; law vs|versus bill ; bill become law|A bill is a proposed law introduced in a legislature. It becomes a law only after it's passed by the legislature and, in the US, signed by the president or governor, or passed again over their veto. Once in force, a law must be followed.
difference fruit vegetable ; fruit vs|versus vegetable ; fruit or vegetable|In botany, a fruit is the part of a flowering plant that grows from the flower and contains seeds, so tomatoes, cucumbers and peppers are fruits. A vegetable is any other edible part, like roots, leaves and stems. In cooking, "vegetables" are usually savory and "fruits" sweet.
difference herb spice ; herb vs|versus spice ; herb or spice|Herbs are the leaves of plants, used fresh or dried, like basil, parsley, mint and oregano. Spices come from other parts of plants, like seeds (cumin), bark (cinnamon), roots (ginger), berries (pepper) and flower parts (saffron), and are usually dried. Cilantro leaves are an herb and its seeds, coriander, a spice.
difference jam preserves ; jam vs|versus preserves ; difference preserves jelly|marmalade ; preserves vs|versus jelly|Jelly is made from fruit juice, so it's smooth and clear. Jam is made from crushed or chopped fruit, so it's thicker with bits of fruit. Preserves have whole fruit or large pieces in syrup or jam, and marmalade is made from citrus, with peel.
difference poem song ; poem vs|versus song|A poem is written to be read or spoken, using rhythm, sound and imagery in words alone. A song is written to be sung with music, and its words, called lyrics, often repeat in a chorus. Many poems have been set to music, and some song lyrics are read as poetry.
difference simile metaphor ; simile vs|versus metaphor ; simile or metaphor|A simile compares two things using "like" or "as": "She's as brave as a lion." A metaphor says one thing is another, without "like" or "as": "She's a lion in battle." Both are figures of speech that create vivid images.
`;

const ASK = "what|whats|explain|define|definition|mean|meaning|tell|about|how|made|make|do|does|is|are";
function asksAndAnswer(line: string): [string[], string] {
  const m = line.match(/^(.*?)\|([A-Z0-9][^|]*)$/);
  if (!m) throw new Error(`bad row: ${line.slice(0, 40)}`);
  return [m[1].split(/\s*;\s*/), m[2]];
}

/** The Q&A lines for batch 76. */
export function batch76Lines(): string {
  return [
    ...[YOGA, HAIR, DRINKS, MISC].flatMap((r) => entryLines(r, ASK)),
    ...DIFFS.trim().split("\n").map(asksAndAnswer).flatMap(([asks, a]) => packLines(asks.flatMap((k) => spelled(k, "x y")), a)),
  ].join("\n");
}
export const BATCH76 = { YOGA, HAIR, DRINKS, MISC, DIFFS: DIFFS.trim().split("\n").map(asksAndAnswer) };
export const batch76Count = () => YOGA.length + HAIR.length + DRINKS.length + MISC.length + BATCH76.DIFFS.length;
