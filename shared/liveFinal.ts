// The Final Showdown: an optional last round of every live game. The two players at the top of the
// leaderboard each bet some, all or none of their points (like Final Jeopardy), then race the clock
// on a Family Feud-style board: name the most common answers to a question. Whoever uncovers more
// of the board's points wins their bet; the other loses theirs; a tie changes neither. The highest
// score after that wins the game.
//
// The board's points rank how common each answer is (most common first). They are the game's own
// ranking, not a survey of real people, and the screens never say otherwise.

export type FinalAnswer = { text: string; points: number; also?: string[] };
export type FinalQuestion = { id: string; prompt: string; answers: FinalAnswer[] };

export const FINAL_SECONDS = 45;
export const FINAL_MAX_GUESSES = 10;

const a = (text: string, points: number, ...also: string[]): FinalAnswer => ({ text, points, ...(also.length ? { also } : {}) });

export const FINAL_QUESTIONS: FinalQuestion[] = [
  { id: "backpack", prompt: "Name something you'd find in a student's backpack.", answers: [
    a("Pencil", 30, "pencils", "pen", "pens"), a("Notebook", 24, "notebooks", "paper", "binder"), a("Laptop", 16, "chromebook", "computer", "tablet", "ipad"),
    a("Snack", 12, "snacks", "food", "lunch"), a("Water bottle", 10, "water", "bottle"), a("Calculator", 8)] },
  { id: "pizza", prompt: "Name a popular pizza topping.", answers: [
    a("Pepperoni", 38), a("Cheese", 20, "extra cheese", "mozzarella"), a("Sausage", 14), a("Mushrooms", 10, "mushroom"),
    a("Pineapple", 10), a("Olives", 8, "olive", "black olives")] },
  { id: "pet", prompt: "Name an animal people keep as a pet.", answers: [
    a("Dog", 40, "dogs", "puppy"), a("Cat", 30, "cats", "kitten"), a("Fish", 12, "goldfish"), a("Hamster", 8, "hamsters", "guinea pig", "gerbil"),
    a("Bird", 6, "parrot", "birds", "parakeet"), a("Rabbit", 4, "bunny", "rabbits")] },
  { id: "subject", prompt: "Name a subject you study in school.", answers: [
    a("Math", 34, "mathematics", "algebra"), a("Science", 22, "biology", "chemistry"), a("English", 18, "ela", "reading", "language arts"),
    a("History", 12, "social studies"), a("Art", 8, "music"), a("PE", 6, "gym", "physical education")] },
  { id: "breakfast", prompt: "Name a food people eat for breakfast.", answers: [
    a("Eggs", 30, "egg", "omelet", "omelette"), a("Cereal", 24), a("Pancakes", 16, "pancake", "waffles", "waffle"), a("Toast", 12, "bread", "bagel"),
    a("Bacon", 10, "sausage"), a("Oatmeal", 8, "oats", "fruit", "banana")] },
  { id: "sport", prompt: "Name a sport played with a ball.", answers: [
    a("Basketball", 30), a("Soccer", 26, "football (soccer)"), a("Football", 18), a("Baseball", 12, "softball"),
    a("Tennis", 8), a("Volleyball", 6)] },
  { id: "weekend", prompt: "Name something kids like to do on the weekend.", answers: [
    a("Play video games", 32, "video games", "games", "gaming"), a("Sleep in", 22, "sleep", "sleeping"), a("Hang out with friends", 16, "friends", "see friends"),
    a("Play sports", 12, "sports"), a("Watch TV", 10, "tv", "movies", "watch movies"), a("Go to the park", 8, "park", "go outside")] },
  { id: "planet", prompt: "Name a planet in our solar system.", answers: [
    a("Mars", 30), a("Jupiter", 22), a("Saturn", 18), a("Earth", 14), a("Venus", 9), a("Neptune", 7)] },
  { id: "fruit", prompt: "Name a fruit that's red.", answers: [
    a("Apple", 36, "apples"), a("Strawberry", 28, "strawberries"), a("Cherry", 16, "cherries"), a("Raspberry", 10, "raspberries"),
    a("Watermelon", 6), a("Tomato", 4, "tomatoes")] },
  { id: "classroom", prompt: "Name something you see in a classroom.", answers: [
    a("Desk", 30, "desks", "table", "tables"), a("Whiteboard", 24, "board", "chalkboard", "smartboard"), a("Chair", 18, "chairs"),
    a("Clock", 12), a("Books", 10, "book", "bookshelf"), a("Flag", 6)] },
  { id: "summer", prompt: "Name something people do in the summer.", answers: [
    a("Swim", 34, "swimming", "pool", "go to the pool"), a("Go to the beach", 24, "beach"), a("Travel", 14, "vacation", "go on vacation", "trip"),
    a("Camp", 12, "camping", "summer camp"), a("Eat ice cream", 10, "ice cream"), a("Barbecue", 6, "bbq", "cookout")] },
  { id: "ocean", prompt: "Name an animal that lives in the ocean.", answers: [
    a("Shark", 32, "sharks"), a("Whale", 24, "whales"), a("Dolphin", 18, "dolphins"), a("Octopus", 10),
    a("Fish", 8), a("Jellyfish", 8, "sea turtle", "turtle")] },
  { id: "job", prompt: "Name a job that helps people.", answers: [
    a("Doctor", 30, "doctors", "physician"), a("Teacher", 24, "teachers"), a("Nurse", 18, "nurses"), a("Firefighter", 12, "fireman", "firefighters"),
    a("Police officer", 10, "police", "cop"), a("Dentist", 6)] },
  { id: "dessert", prompt: "Name a dessert.", answers: [
    a("Ice cream", 30), a("Cake", 24, "cupcake", "cupcakes"), a("Cookies", 18, "cookie"), a("Pie", 12, "apple pie"),
    a("Brownies", 10, "brownie"), a("Donut", 6, "donuts", "doughnut")] },
  { id: "instrument", prompt: "Name a musical instrument.", answers: [
    a("Piano", 32, "keyboard"), a("Guitar", 28), a("Drums", 16, "drum"), a("Violin", 12, "fiddle"),
    a("Trumpet", 7), a("Flute", 5)] },
  { id: "weather", prompt: "Name a kind of weather.", answers: [
    a("Rain", 32, "rainy", "raining"), a("Snow", 24, "snowy", "snowing"), a("Sunny", 18, "sun", "sunshine"), a("Wind", 10, "windy"),
    a("Thunderstorm", 10, "storm", "thunder", "lightning"), a("Hail", 6, "fog", "cloudy")] },
  { id: "shape", prompt: "Name a shape.", answers: [
    a("Circle", 32), a("Square", 26), a("Triangle", 22), a("Rectangle", 10), a("Star", 6), a("Hexagon", 4, "pentagon", "octagon")] },
  { id: "drink", prompt: "Name something people drink.", answers: [
    a("Water", 38), a("Milk", 18), a("Juice", 16, "orange juice", "apple juice"), a("Soda", 12, "pop", "coke"),
    a("Lemonade", 8), a("Hot chocolate", 8, "cocoa", "tea")] },
  { id: "superpower", prompt: "Name a superpower people wish they had.", answers: [
    a("Flying", 36, "fly", "flight"), a("Invisibility", 22, "invisible", "be invisible"), a("Super strength", 14, "strength", "strong"),
    a("Teleporting", 12, "teleport", "teleportation"), a("Super speed", 10, "speed", "fast"), a("Reading minds", 6, "mind reading", "read minds", "telepathy")] },
  { id: "body", prompt: "Name a part of the body you have two of.", answers: [
    a("Eyes", 30, "eye"), a("Hands", 22, "hand", "arms", "arm"), a("Ears", 18, "ear"), a("Feet", 14, "foot", "legs", "leg"),
    a("Lungs", 10, "lung", "kidneys", "kidney"), a("Knees", 6, "knee", "elbows", "elbow")] },
  { id: "vegetable", prompt: "Name a vegetable.", answers: [
    a("Carrot", 30, "carrots"), a("Broccoli", 26), a("Corn", 14), a("Potato", 12, "potatoes"), a("Lettuce", 10, "spinach"), a("Peas", 8, "green beans", "pea")] },
  { id: "transport", prompt: "Name a way to get to school.", answers: [
    a("Bus", 34, "school bus"), a("Car", 30, "drive", "driving", "ride"), a("Walk", 18, "walking"), a("Bike", 10, "bicycle", "biking", "ride a bike"),
    a("Scooter", 4, "skateboard"), a("Train", 4, "subway")] },
  { id: "holiday", prompt: "Name a holiday people celebrate.", answers: [
    a("Christmas", 30), a("Thanksgiving", 20), a("Halloween", 18), a("New Year's", 14, "new year", "new years", "new year's eve"),
    a("Fourth of July", 10, "4th of july", "independence day", "july 4th"), a("Valentine's Day", 8, "valentines", "valentine's")] },
  { id: "kitchen", prompt: "Name something you find in a kitchen.", answers: [
    a("Refrigerator", 32, "fridge"), a("Stove", 24, "oven"), a("Microwave", 16), a("Sink", 12), a("Toaster", 8), a("Spoon", 8, "fork", "knife", "plates")] },
];

export const finalQuestionById = (id: unknown) => FINAL_QUESTIONS.find(q => q.id === id) || null;

/** A question for a new game, picked by a seed (a session id) so it's spread across the bank. */
export function pickFinalQuestion(seed: string, avoid?: string): FinalQuestion {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool = FINAL_QUESTIONS.filter(q => q.id !== avoid);
  return pool[h % pool.length];
}

/** Lower case, no accents, punctuation or leading "a/an/the", and a plural "s" dropped. */
export function normalizeGuess(text: unknown) {
  return String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(a|an|the|some)\s+/, "")
    .split(" ").map(w => w.length > 3 && /[^s]s$/.test(w) && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w).join(" ");
}

function within1(x: string, y: string) {
  if (Math.abs(x.length - y.length) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (x.length > y.length) i++; else if (y.length > x.length) j++; else { i++; j++; }
  }
  return edits + (x.length - i) + (y.length - j) <= 1;
}

/** The board answer a guess names (its index), or -1. One typo is forgiven in words of 5+ letters. */
export function matchGuess(question: FinalQuestion, guess: unknown): number {
  const g = normalizeGuess(guess);
  if (!g || g.length > 60) return -1;
  const forms = question.answers.flatMap((answer, index) => [answer.text, ...(answer.also || [])].map(f => ({ index, f: normalizeGuess(f) })));
  // The answer itself, or one typo in a longer word, first; then a guess that holds an answer as whole
  // words ("a big dog" names "dog").
  for (const { index, f } of forms) if (g === f || (g.length >= 5 && f.length >= 5 && within1(g, f))) return index;
  for (const { index, f } of forms) if (f.length >= 3 && ` ${g} `.includes(` ${f} `)) return index;
  return -1;
}

/** The most a finalist may bet: all of their points (none if they have none). */
export const maxWager = (score: number) => Math.max(0, Math.floor(Number(score) || 0));
export function cleanWager(value: unknown, score: number): number | null {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value.trim()))) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > maxWager(score)) return null;
  return n;
}

/** What each finalist's bet does: more board points wins the bet, fewer loses it, a tie keeps it. */
export function wagerOutcomes(finalists: { userId: number; wager: number; boardPoints: number }[]) {
  const [one, two] = finalists;
  if (!one || !two) return finalists.map(f => ({ userId: f.userId, change: 0 }));
  const sign = (me: typeof one, them: typeof one) => me.boardPoints > them.boardPoints ? 1 : me.boardPoints < them.boardPoints ? -1 : 0;
  return [{ userId: one.userId, change: sign(one, two) * one.wager }, { userId: two.userId, change: sign(two, one) * two.wager }];
}
