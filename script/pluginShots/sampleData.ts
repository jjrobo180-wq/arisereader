// The made-up person whose hubs the plugin screenshots show (script/pluginShots/capture.mjs): Alex Rivera, a
// 4th-grade special education teacher with a partner (Jordan) and two kids (Maya, 10, and Leo, 7). Their
// LifeHub, WorkHub and the premium plugins' data are filled in so every plugin opens on something real-looking
// instead of an empty "Nothing here yet". Run: npx tsx script/pluginShots/sampleData.ts → sampleData.json
import { writeFileSync } from "node:fs";
import { emptyFamily, type Family } from "../../shared/familyHub";
import { emptyKitchen } from "../../shared/kitchen";
import { BUNDLES } from "../../shared/appBundles";
import { emptyWorkspace, type Workspace } from "../../shared/teacherHub";
import { emptyFit } from "../../shared/fit";
import { KIT_DEFS, type KitDef, type KitRecord } from "../../shared/pluginKit";
import { KIT_ROWS } from "./kitRows";
import { SAMPLE_API } from "./sampleApiData";

const pad = (n: number) => String(n).padStart(2, "0");
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const iso = (offset: number, h = 9, m = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d.toISOString(); };
let n = 0;
const id = (p = "s") => `${p}${(++n).toString(36)}`;
const now = new Date().toISOString();
const thisMonth = day(0).slice(0, 7);

// ── People ───────────────────────────────────────────────────────────────────
const M = { alex: "m-alex", jordan: "m-jordan", maya: "m-maya", leo: "m-leo" };
const members: Family["members"] = [
  { id: M.alex, name: "Alex", emoji: "🧑", color: "#7566e8", kind: "adult" },
  { id: M.jordan, name: "Jordan", emoji: "👩", color: "#f59e72", kind: "adult" },
  { id: M.maya, name: "Maya", emoji: "👧", color: "#36b6a5", kind: "kid" },
  { id: M.leo, name: "Leo", emoji: "👦", color: "#619ee6", kind: "kid" },
];

// ── LifeHub tasks ────────────────────────────────────────────────────────────
const t = (title: string, listId: string, due: string, extra: Record<string, unknown> = {}) =>
  ({ id: id("t"), title, notes: "", listId, assignee: "", due, time: "", priority: "normal", repeat: "none", done: false, createdAt: now, ...extra });
const lists = [
  { id: "personal", name: "Personal", color: "#7566e8" },
  { id: "work", name: "Work", color: "#f59e72" },
  { id: "family", name: "Family", color: "#36b6a5" },
  { id: "errands", name: "Errands", color: "#619ee6" },
];
const tasks = [
  t("Renew the car registration", "errands", day(-1), { priority: "high" }),
  t("Pick up groceries for dinner", "family", day(0), { time: "17:30", assignee: M.jordan }),
  t("Call the dentist about Leo's cleaning", "family", day(0), { time: "12:15" }),
  t("Send the weekly update to parents", "work", day(0), { time: "15:00" }),
  t("Return library books", "errands", day(1), { assignee: M.maya }),
  t("Book flights for the Denver trip", "personal", day(2), { priority: "high" }),
  t("Order Maya's birthday cake", "family", day(3)),
  t("Plan Saturday's family hike", "family", day(4)),
  t("Change the furnace filter", "personal", day(6), { repeat: "monthly" }),
  t("Finish reading book club pick", "personal", day(8)),
  t("Water the plants", "personal", day(-1), { done: true, completedAt: now }),
  t("Pay the water bill", "errands", day(-2), { done: true, completedAt: now }),
];

// ── LifeHub (family) ─────────────────────────────────────────────────────────
const f: Family = emptyFamily();
f.members = members;
f.chores = [
  { id: id("c"), title: "Feed the dog", memberId: M.maya, rotation: [], days: [0, 1, 2, 3, 4, 5, 6], points: 2, cat: "Pets", icon: "🐶", mins: 5 },
  { id: id("c"), title: "Make your bed", memberId: M.leo, rotation: [], days: [1, 2, 3, 4, 5], points: 1, cat: "Bedroom", icon: "🛏️", mins: 5 },
  { id: id("c"), title: "Unload the dishwasher", memberId: M.maya, rotation: [M.maya, M.leo], days: [1, 3, 5], points: 3, cat: "Kitchen", icon: "🍽️", mins: 10 },
  { id: id("c"), title: "Take out recycling", memberId: M.leo, rotation: [], days: [2], points: 2, cat: "Outside", icon: "♻️", mins: 5 },
  { id: id("c"), title: "Vacuum the living room", memberId: M.jordan, rotation: [], days: [6], points: 4, cat: "Cleaning", icon: "🧹", mins: 20 },
  { id: id("c"), title: "Water the plants", memberId: M.alex, rotation: [], days: [0, 3], points: 2, cat: "Home", icon: "🪴", mins: 10 },
  { id: id("c"), title: "Tidy toys", memberId: M.leo, rotation: [], days: [0, 1, 2, 3, 4, 5, 6], points: 1, cat: "Bedroom", icon: "🧸", mins: 10 },
];
f.choreDone = f.chores.slice(0, 4).flatMap((c, i) => [0, -1, -2].map((o) => ({ id: id("cd"), choreId: c.id, date: day(o - i % 2), memberId: c.memberId, points: c.points })));
f.behavior = [
  { id: id("b"), memberId: M.maya, date: day(0), points: 3, note: "Helped Leo with his reading" },
  { id: id("b"), memberId: M.leo, date: day(0), points: 2, note: "Cleaned up without being asked" },
  { id: id("b"), memberId: M.leo, date: day(-1), points: -1, note: "Screen time went over" },
  { id: id("b"), memberId: M.maya, date: day(-2), points: 2, note: "Finished homework early" },
];
f.events = [
  { id: id("e"), title: "Maya's soccer practice", date: day(0), time: "16:30", endTime: "18:00", calendarId: "activities", memberIds: [M.maya], location: "Westside Park", notes: "", repeat: "weekly" },
  { id: id("e"), title: "Parent-teacher conference", date: day(1), time: "15:45", endTime: "16:15", calendarId: "school", memberIds: [M.alex, M.jordan], location: "Room 12", notes: "Bring Leo's reading log", repeat: "none" },
  { id: id("e"), title: "Leo's swim lesson", date: day(2), time: "17:00", endTime: "17:45", calendarId: "activities", memberIds: [M.leo], location: "Rec Center pool", notes: "", repeat: "weekly" },
  { id: id("e"), title: "Dentist: Leo", date: day(3), time: "09:30", endTime: "10:15", calendarId: "appointments", memberIds: [M.leo], location: "Bright Smiles Dental", notes: "", repeat: "none" },
  { id: id("e"), title: "Family movie night", date: day(4), time: "19:00", endTime: "21:00", calendarId: "family", memberIds: [M.alex, M.jordan, M.maya, M.leo], location: "Home", notes: "Maya picks", repeat: "none" },
  { id: id("e"), title: "Grandma's birthday dinner", date: day(6), time: "18:00", endTime: "20:30", calendarId: "family", memberIds: [M.alex, M.jordan, M.maya, M.leo], location: "Luigi's", notes: "", repeat: "none" },
  { id: id("e"), title: "School picture day", date: day(8), time: "08:15", endTime: "09:00", calendarId: "school", memberIds: [M.maya, M.leo], location: "", notes: "", repeat: "none" },
  { id: id("e"), title: "Yoga", date: day(1), time: "06:30", endTime: "07:15", calendarId: "family", memberIds: [M.alex], location: "CorePower", notes: "", repeat: "weekly" },
];
f.trips = [{
  id: id("tr"), name: "Denver long weekend", destination: "Denver, CO", start: day(14), end: day(17), budget: 1800, notes: "Visit the zoo and Red Rocks",
  stops: [
    { id: id("st"), date: day(14), time: "09:10", title: "Flight out", cost: 640 },
    { id: id("st"), date: day(15), time: "10:00", title: "Denver Zoo", cost: 96 },
    { id: id("st"), date: day(16), time: "16:00", title: "Red Rocks hike", cost: 0 },
  ],
  packing: [
    { id: id("p"), item: "Hiking shoes", memberId: M.alex, packed: true },
    { id: id("p"), item: "Swimsuits", memberId: M.maya, packed: false },
    { id: id("p"), item: "Tablet and charger", memberId: M.leo, packed: false },
    { id: id("p"), item: "Sunscreen", memberId: M.jordan, packed: true },
  ],
}];
f.polls = [
  { id: id("po"), question: "What's for dinner Friday?", kind: "dinner", options: [{ id: "o1", label: "Tacos" }, { id: "o2", label: "Homemade pizza" }, { id: "o3", label: "Sushi takeout" }], votes: { [M.alex]: "o1", [M.maya]: "o2", [M.leo]: "o2" }, closed: false, createdAt: now, closesOn: day(1) },
  { id: id("po"), question: "Saturday plans?", kind: "weekend", options: [{ id: "o1", label: "Hike at Chautauqua" }, { id: "o2", label: "Museum" }, { id: "o3", label: "Pool day" }], votes: { [M.jordan]: "o1", [M.alex]: "o1" }, closed: false, createdAt: now, closesOn: day(2) },
];
f.bulletins = [
  { id: id("bu"), title: "Picture day Thursday", body: "Wear the blue shirts!", color: "blue", important: true, until: day(8), by: M.alex, createdAt: now },
  { id: id("bu"), title: "Wi-Fi password", body: "MapleHouse2026", color: "yellow", important: false, until: "", by: M.jordan, createdAt: now },
];
f.bills = [
  { id: id("bi"), name: "Rent", amount: 1850, dueDay: 1, category: "Housing", autopay: true, paid: [thisMonth] },
  { id: id("bi"), name: "Electric", amount: 96, dueDay: 12, category: "Utilities", autopay: false, paid: [] },
  { id: id("bi"), name: "Internet", amount: 65, dueDay: 15, category: "Utilities", autopay: true, paid: [] },
  { id: id("bi"), name: "Car payment", amount: 342, dueDay: 20, category: "Transportation", autopay: true, paid: [] },
  { id: id("bi"), name: "Phone plan", amount: 120, dueDay: 22, category: "Utilities", autopay: true, paid: [] },
  { id: id("bi"), name: "Car insurance", amount: 138, dueDay: 28, category: "Insurance", autopay: false, paid: [] },
];
f.budget = [
  { id: "b-food", name: "Food", limit: 900 }, { id: "b-gas", name: "Gas", limit: 220 }, { id: "b-shopping", name: "Shopping", limit: 300 },
  { id: "b-kids", name: "Kids & school", limit: 250 }, { id: "b-fun", name: "Fun & activities", limit: 200 },
];
f.expenses = [
  ["b-food", 142.37, 0, "King Soopers"], ["b-gas", 48.2, -1, "Shell"], ["b-fun", 36, -2, "Movie tickets"], ["b-food", 23.5, -2, "Chipotle"],
  ["b-kids", 64.99, -3, "Soccer cleats"], ["b-shopping", 89.12, -4, "Target"], ["b-food", 118.4, -6, "Costco"], ["b-gas", 52.75, -8, "Costco gas"],
].map(([c, a, o, note]) => ({ id: id("x"), categoryId: c as string, amount: a as number, date: day(o as number), note: note as string }));
f.income = 7200;
f.notes = [
  { id: id("n"), title: "Gift ideas for Maya", body: "Art set, Wings of Fire box set, soccer ball, ice skates", color: "#fde8ef", pinned: true, updatedAt: iso(-1) },
  { id: id("n"), title: "Summer camp options", body: "Science camp June 9-13 ($240)\nArt camp July 7-11 ($180)\nSoccer camp: ask coach", color: "#e8f1fd", pinned: false, updatedAt: iso(-2) },
  { id: id("n"), title: "Car maintenance", body: "Oil change due at 48,500 miles. Tires rotated in October.", color: "#e9f7ef", pinned: false, updatedAt: iso(-5) },
  { id: id("n"), title: "Books to read", body: "Tomorrow, and Tomorrow, and Tomorrow\nThe Covenant of Water\nDemon Copperhead", color: "#fff7d6", pinned: false, updatedAt: iso(-9) },
];
f.goals = [
  { id: id("g"), title: "Run a 10K", why: "Feel strong for the spring race", category: "health", memberId: M.alex, due: day(90), kind: "number", target: 10, current: 6.5, unit: "km", milestones: [], done: false, createdAt: iso(-40), doneAt: "" },
  { id: id("g"), title: "Save for the beach trip", why: "Family vacation in June", category: "money", memberId: M.jordan, due: day(180), kind: "number", target: 3000, current: 1250, unit: "$", milestones: [], done: false, createdAt: iso(-60), doneAt: "" },
  { id: id("g"), title: "Read 20 books this year", why: "", category: "learning", memberId: M.maya, due: day(20), kind: "number", target: 20, current: 17, unit: "books", milestones: [], done: false, createdAt: iso(-300), doneAt: "" },
  { id: id("g"), title: "Learn to ride without training wheels", why: "", category: "family", memberId: M.leo, due: day(30), kind: "steps", target: 0, current: 0, unit: "",
    milestones: [{ id: "ms1", title: "Balance bike practice", done: true }, { id: "ms2", title: "Pedal with help", done: true }, { id: "ms3", title: "Ride down the block", done: false }], done: false, createdAt: iso(-20), doneAt: "" },
];
f.journal = [
  { id: id("j"), date: day(0), title: "A good, busy day", body: "Leo read a whole chapter book by himself tonight. Maya scored her first goal at practice.", mood: "😊", createdAt: iso(0, 21) },
  { id: id("j"), date: day(-2), title: "Tired but grateful", body: "Long week at school. Making time for a walk helped.", mood: "😌", createdAt: iso(-2, 21) },
];
f.countdowns = [
  { id: id("cd"), title: "Denver trip", date: day(14), emoji: "✈️", color: "#619ee6" },
  { id: id("cd"), title: "Maya's birthday", date: day(23), emoji: "🎂", color: "#db77ac" },
  { id: id("cd"), title: "Winter break", date: day(10), emoji: "❄️", color: "#36b6a5" },
];
f.groceries = [
  ["Milk (2%)", "1 gal", "Dairy", false, 3.89], ["Bananas", "1 bunch", "Produce", false, 1.49], ["Chicken thighs", "2 lb", "Meat", false, 7.98],
  ["Tortillas", "1 pack", "Bakery", true, 2.99], ["Greek yogurt", "4", "Dairy", false, 5.5], ["Spinach", "1 bag", "Produce", false, 2.99],
  ["Coffee beans", "1 bag", "Pantry", false, 11.99], ["Shredded cheese", "1", "Dairy", true, 3.49], ["Apples", "3 lb", "Produce", false, 4.49],
].map(([name, qty, aisle, checked, price]) => ({ id: id("gr"), name: name as string, qty: qty as string, aisle: aisle as string, checked: checked as boolean, price: price as number }));
f.sports = { teams: [{ id: "7", league: "nba", name: "Denver Nuggets", short: "Nuggets" }], todos: [{ id: id("sp"), title: "Pack the jersey", done: true }, { id: id("sp"), title: "Pick up snacks", done: false }, { id: id("sp"), title: "Leave by 5:15", done: false }], seeded: true };
f.savedVerses = [{ id: id("v"), reference: "Philippians 4:13", text: "I can do all things through Christ which strengtheneth me." }];
f.savedQuotes = ["The secret of getting ahead is getting started. — Mark Twain"];
f.widgets = { stickies: true, board: true };
f.stickies = [{ id: id("sk"), text: "Field trip form due Friday!", color: "#fff7d6", x: 0.05, y: 10 }, { id: id("sk"), text: "Call Grandma Sunday", color: "#e8f1fd", x: 0.55, y: 40 }];
f.randomLists = [{ id: id("rl"), name: "Who does dishes?", items: ["Alex", "Jordan", "Maya", "Leo"] }, { id: id("rl"), name: "Dinner ideas", items: ["Tacos", "Stir fry", "Pasta", "Breakfast for dinner"] }];
f.savedWords = [{ id: id("w"), word: "serendipity", definition: "The chance of finding something good without looking for it." }];
f.linkPage = { title: "Alex Rivera", bio: "Teacher, parent, trail runner.", links: [
  { id: id("l"), title: "Class website", url: "https://example.com/class", emoji: "🍎" },
  { id: id("l"), title: "School calendar", url: "https://example.com/calendar", emoji: "📅" },
  { id: id("l"), title: "Book club picks", url: "https://example.com/books", emoji: "📚" },
] };
f.habits = [
  { id: id("h"), name: "Drink water", emoji: "💧", color: "#619ee6", days: [0, -1, -2, -3, -5, -6].map(day) },
  { id: id("h"), name: "Walk 30 min", emoji: "🚶", color: "#36b6a5", days: [0, -1, -3, -4, -6].map(day) },
  { id: id("h"), name: "Read 20 pages", emoji: "📖", color: "#7566e8", days: [-1, -2, -3, -4].map(day) },
  { id: id("h"), name: "No phone after 9", emoji: "📵", color: "#f59e72", days: [-2, -5].map(day) },
];
f.gratitude = [{ id: id("gt"), date: day(0), items: ["Leo's big reading win", "A sunny walk at lunch", "Jordan made dinner"] }, { id: id("gt"), date: day(-1), items: ["Coffee with a friend", "Quiet morning"] }];
f.focusLog = [0, -1, -2, -3].map((o, i) => ({ id: id("fl"), date: day(o), minutes: [50, 25, 75, 40][i] }));
f.recipes = [
  { id: id("r"), title: "Sheet-pan chicken fajitas", ingredients: ["1.5 lb chicken thighs", "3 bell peppers", "1 onion", "2 tbsp fajita seasoning", "Tortillas"], steps: "Slice everything, toss with oil and seasoning, roast at 425°F for 22 minutes. Serve in warm tortillas.", tags: "dinner, quick", servings: 4, minutes: 30 },
  { id: id("r"), title: "Overnight oats", ingredients: ["1 cup oats", "1 cup milk", "1/2 cup Greek yogurt", "1 tbsp chia seeds", "Berries"], steps: "Stir together, refrigerate overnight, top with berries.", tags: "breakfast", servings: 2, minutes: 5 },
  { id: id("r"), title: "Turkey chili", ingredients: ["1 lb ground turkey", "2 cans beans", "1 can tomatoes", "1 onion", "Chili powder"], steps: "Brown turkey and onion, add everything else, simmer 30 minutes.", tags: "dinner, batch", servings: 6, minutes: 45 },
  { id: id("r"), title: "Banana pancakes", ingredients: ["2 ripe bananas", "2 eggs", "1 cup flour", "1 cup milk", "1 tsp baking powder"], steps: "Mash bananas, whisk in the rest, cook on a buttered griddle.", tags: "breakfast, kids", servings: 4, minutes: 20 },
];
f.meals = [
  { id: id("ml"), date: day(0), slot: "dinner", text: "Sheet-pan chicken fajitas", recipeId: f.recipes[0].id, cost: 14, serves: 4 },
  { id: id("ml"), date: day(1), slot: "dinner", text: "Turkey chili", recipeId: f.recipes[2].id, cost: 12, serves: 6 },
  { id: id("ml"), date: day(1), slot: "breakfast", text: "Overnight oats", recipeId: f.recipes[1].id, cost: 4, serves: 2 },
  { id: id("ml"), date: day(2), slot: "dinner", text: "Pasta night", recipeId: "", cost: 9, serves: 4 },
  { id: id("ml"), date: day(3), slot: "dinner", text: "Tacos", recipeId: "", cost: 13, serves: 4 },
  { id: id("ml"), date: day(4), slot: "breakfast", text: "Banana pancakes", recipeId: f.recipes[3].id, cost: 5, serves: 4 },
];
const care = (kind: Family["care"][number]["kind"], group: string, name: string, everyDays: number, last: number, notes = "") => ({ id: id("ca"), kind, group, name, everyDays, lastDone: day(last), notes });
f.care = [
  care("pets", "Biscuit (dog)", "Flea & tick medicine", 30, -27), care("pets", "Biscuit (dog)", "Heartworm medicine", 30, -12), care("pets", "Biscuit (dog)", "Vet checkup", 365, -200),
  care("pets", "Luna (cat)", "Clean litter box", 14, -13), care("pets", "Luna (cat)", "Nail trim", 21, -9), care("pets", "Biscuit (dog)", "Bath", 30, -31),
  care("plants", "Living room", "Fiddle leaf fig", 7, -6), care("plants", "Kitchen", "Basil", 2, -1), care("plants", "Bedroom", "Snake plant", 14, -3), care("plants", "Office", "Pothos", 7, -8),
  care("upkeep", "House", "Replace furnace filter", 90, -85), care("upkeep", "House", "Test smoke alarms", 180, -100), care("upkeep", "Kitchen", "Clean fridge coils", 365, -300), care("upkeep", "Yard", "Clean gutters", 180, -170),
  care("car", "Honda CR-V", "Oil change", 120, -110, "Synthetic 0W-20"), care("car", "Honda CR-V", "Rotate tires", 180, -60), care("car", "Honda CR-V", "Replace wipers", 365, -320),
  care("cleaning", "Kitchen", "Wipe down appliances", 7, -5), care("cleaning", "Bathroom", "Scrub showers", 7, -8), care("cleaning", "Bedrooms", "Wash sheets", 7, -4), care("cleaning", "Whole house", "Dust baseboards", 30, -25),
  care("checkups", "Alex", "Dentist cleaning", 180, -150), care("checkups", "Maya", "Eye exam", 365, -340), care("checkups", "Leo", "Well-child visit", 365, -120),
];
f.birthdays = [
  { id: id("bd"), name: "Maya", month: Number(day(23).slice(5, 7)), day: Number(day(23).slice(8, 10)), year: 2016, kind: "birthday" },
  { id: id("bd"), name: "Grandma Rose", month: Number(day(6).slice(5, 7)), day: Number(day(6).slice(8, 10)), year: 1956, kind: "birthday" },
  { id: id("bd"), name: "Alex & Jordan", month: 6, day: 14, year: 2012, kind: "anniversary" },
  { id: id("bd"), name: "Leo", month: 4, day: 3, year: 2019, kind: "birthday" },
  { id: id("bd"), name: "Uncle Sam", month: 2, day: 18, year: 1982, kind: "birthday" },
];
f.contacts = [
  { id: id("co"), name: "Dr. Patel", role: "Pediatrician", phone: "(303) 555-0142", email: "office@kidsfirst.example", note: "", emergency: true },
  { id: id("co"), name: "Grandma Rose", role: "Family", phone: "(303) 555-0118", email: "", note: "Can pick up after school", emergency: true },
  { id: id("co"), name: "Sarah Kim", role: "Neighbor", phone: "(303) 555-0190", email: "sarah@example.com", note: "Has a spare key", emergency: false },
  { id: id("co"), name: "Coach Mike", role: "Maya's soccer coach", phone: "(303) 555-0133", email: "", note: "", emergency: false },
];
f.subscriptions = [
  { id: id("sb"), name: "Netflix", amount: 15.49, cycle: "monthly", nextDate: day(5), category: "Streaming" },
  { id: id("sb"), name: "Spotify Family", amount: 16.99, cycle: "monthly", nextDate: day(9), category: "Music" },
  { id: id("sb"), name: "iCloud 200 GB", amount: 2.99, cycle: "monthly", nextDate: day(12), category: "Cloud" },
  { id: id("sb"), name: "Costco membership", amount: 65, cycle: "yearly", nextDate: day(120), category: "Shopping" },
  { id: id("sb"), name: "Disney+", amount: 7.99, cycle: "monthly", nextDate: day(18), category: "Streaming" },
];
f.jars = [
  { id: id("ja"), name: "Beach vacation", emoji: "🏖️", color: "#619ee6", target: 3000, saved: 1250 },
  { id: id("ja"), name: "New bikes", emoji: "🚲", color: "#36b6a5", target: 600, saved: 420 },
  { id: id("ja"), name: "Emergency fund", emoji: "🛟", color: "#7566e8", target: 10000, saved: 6400 },
];
const col = (kind: Family["collections"][number]["kind"], title: string, sub: string, status: string, extra: Partial<Family["collections"][number]> = {}) =>
  ({ id: id("cl"), kind, title, sub, status, rating: 0, note: "", url: "", price: 0, doneOn: "", ...extra });
f.collections = [
  col("reading", "The Covenant of Water", "Abraham Verghese", "Reading"), col("reading", "Tomorrow, and Tomorrow, and Tomorrow", "Gabrielle Zevin", "Read", { rating: 5, doneOn: day(-20) }), col("reading", "Lessons in Chemistry", "Bonnie Garmus", "Want to read"), col("reading", "Atomic Habits", "James Clear", "Read", { rating: 4, doneOn: day(-60) }),
  col("watchlist", "The Bear", "Season 3", "Watching"), col("watchlist", "Inside Out 2", "Movie", "Want to watch"), col("watchlist", "Ted Lasso", "All seasons", "Watched", { rating: 5 }), col("watchlist", "Planet Earth III", "Docuseries", "Want to watch"),
  col("bucket", "See the northern lights", "Iceland or Norway", "Someday"), col("bucket", "Hike Rocky Mountain National Park", "Trail Ridge Road", "Planned"), col("bucket", "Learn to surf", "", "Someday"), col("bucket", "Take the kids to Yellowstone", "", "Done", { doneOn: day(-150) }),
  col("gifts", "Art supply kit", "Maya · birthday", "Bought", { price: 45 }), col("gifts", "LEGO Space Shuttle", "Leo · holidays", "Idea", { price: 60 }), col("gifts", "Cozy robe", "Grandma Rose", "Idea", { price: 55 }), col("gifts", "Hiking daypack", "Jordan", "Wrapped", { price: 80 }),
  col("wishlist", "Standing desk", "For the office", "Want", { price: 349 }), col("wishlist", "Kindle Paperwhite", "", "Want", { price: 149 }), col("wishlist", "Trail running shoes", "Size 9", "Saving", { price: 140 }),
  col("restaurants", "Sushi Den", "Japanese · Denver", "Want to try"), col("restaurants", "Luigi's", "Italian · our usual", "Been", { rating: 4 }), col("restaurants", "Snooze", "Brunch", "Been", { rating: 5 }), col("restaurants", "Tacos Tequila", "Mexican", "Want to try"),
  col("learning", "Spanish on Duolingo", "Unit 4", "In progress"), col("learning", "Watercolor basics", "Online course", "Not started"), col("learning", "Excel pivot tables", "YouTube series", "Done"),
  col("projects", "Paint the guest room", "Sage green", "In progress"), col("projects", "Build garden beds", "Spring", "Planned"), col("projects", "Organize the garage", "", "Done"),
  col("loans", "Camping tent", "Lent to Sarah", "Out", { doneOn: "" }), col("loans", "Circular saw", "Borrowed from Mike", "Borrowed"),
];
f.weather = { place: "Boulder, CO", unit: "F", style: "poster", places: ["Denver, CO", "Austin, TX"] }; // Poster in the store pictures (Dec 30, 2026)
f.sleep = [0, -1, -2, -3, -4, -5, -6].map((o, i) => ({ id: id("sl"), date: day(o), bed: ["22:40", "23:10", "22:30", "23:45", "22:50", "22:20", "23:00"][i], wake: ["06:30", "06:45", "06:20", "07:10", "06:30", "07:30", "08:00"][i], quality: [4, 3, 5, 2, 4, 5, 4][i] }));
f.workouts = [["Squat", 3, 8, 135], ["Bench press", 3, 8, 115], ["Deadlift", 3, 5, 185], ["Overhead press", 3, 10, 65]].map(([e, s, r, w], i) => ({ id: id("wo"), date: day(-i), exercise: e as string, sets: s as number, reps: r as number, weight: w as number, unit: "lb" as const }));
f.routines = [
  { id: id("ro"), name: "Morning", emoji: "☀️", steps: ["Make bed", "Brush teeth", "Breakfast", "Pack backpack", "Shoes on"].map((text) => ({ id: id("rs"), text })), doneDate: day(0), doneSteps: [] },
  { id: id("ro"), name: "Bedtime", emoji: "🌙", steps: ["Bath", "Pajamas", "Brush teeth", "Read a story", "Lights out"].map((text) => ({ id: id("rs"), text })), doneDate: "", doneSteps: [] },
];
f.routines[0].doneSteps = f.routines[0].steps.slice(0, 3).map((s) => s.id);
f.milestones = [
  { id: id("mi"), who: "Leo", title: "Read his first chapter book", date: day(0), note: "Magic Tree House #1!" },
  { id: id("mi"), who: "Maya", title: "Scored her first soccer goal", date: day(-1), note: "" },
  { id: id("mi"), who: "Leo", title: "Lost his first tooth", date: day(-45), note: "" },
];
f.ious = [
  { id: id("io"), person: "Sarah", amount: 24, note: "Pizza night", date: day(-3), settled: false },
  { id: id("io"), person: "Jordan", amount: 60, note: "Concert tickets", date: day(-10), settled: false },
  { id: id("io"), person: "Mike", amount: 15, note: "Coffee run", date: day(-20), settled: true },
];
f.allowance = [
  { id: id("al"), who: "Maya", amount: 10, note: "Weekly allowance", date: day(-1) }, { id: id("al"), who: "Leo", amount: 5, note: "Weekly allowance", date: day(-1) },
  { id: id("al"), who: "Maya", amount: -12, note: "Book fair", date: day(-3) }, { id: id("al"), who: "Leo", amount: 3, note: "Extra chores", date: day(-4) },
];
f.giftCards = [
  { id: id("gc"), store: "Target", balance: 38.5, expires: "", note: "From Grandma" }, { id: id("gc"), store: "Starbucks", balance: 12.25, expires: "", note: "" },
  { id: id("gc"), store: "Home Depot", balance: 75, expires: day(300), note: "Housewarming" },
];
f.warranties = [
  { id: id("wa"), item: "Dishwasher", store: "Best Buy", bought: day(-400), until: day(330), note: "Bosch 300 series" },
  { id: id("wa"), item: "MacBook Air", store: "Apple", bought: day(-200), until: day(165), note: "AppleCare+" },
  { id: id("wa"), item: "Kids' bikes", store: "REI", bought: day(-90), until: day(275), note: "" },
];
f.mileage = [
  { id: id("mg"), date: day(-1), miles: 18.4, purpose: "District training", route: "School → Admin building" },
  { id: id("mg"), date: day(-5), miles: 32.1, purpose: "Home visit", route: "School → Longmont" },
  { id: id("mg"), date: day(-9), miles: 12.7, purpose: "Supply pickup", route: "School → Office Depot" },
];
f.clocks = ["America/New_York", "Europe/London", "Asia/Tokyo"];
f.medical = [
  { id: id("md"), person: "Leo", bloodType: "O+", allergies: "Peanuts (severe)", conditions: "Mild asthma", medications: "Albuterol inhaler as needed", doctor: "Dr. Patel (303) 555-0142", insurance: "Blue Cross PPO", notes: "EpiPen in his backpack" },
  { id: id("md"), person: "Alex", bloodType: "A+", allergies: "Penicillin", conditions: "", medications: "", doctor: "Dr. Chen", insurance: "Blue Cross PPO", notes: "" },
];
f.moods = [0, -1, -2, -3, -4].map((o, i) => ({ id: id("mo"), memberId: M.alex, date: day(o), mood: [4, 3, 5, 3, 4][i], tags: [["family"], ["work"], ["exercise", "friends"], ["tired"], ["outdoors"]][i], note: "" }));
f.meditations = [0, -1, -3].map((o, i) => ({ id: id("me"), date: day(o), minutes: [10, 5, 15][i], kind: "Breathing" }));
f.lifeScore = undefined;
// The "hub" plugins (Journal & Inspiration, Money hub…) show the pages picked in them: the first few of each, picked.
for (const b of BUNDLES) {
  const members = b.groups.flatMap((g) => g.members).map((m) => (typeof m === "string" ? m : (m as { id: string }).id));
  for (const id of members.slice(0, 4)) f.sections[id as keyof Family["sections"]] = true;
  f.bundleSet = { ...(f.bundleSet ?? {}), [b.id]: true };
}
// Kitchen: the family, and a week of meals planned.
{
  const k = emptyKitchen();
  k.setup = true;
  k.people = [{ id: "kp1", name: "Alex", portion: 1 }, { id: "kp2", name: "Jordan", portion: 1 }, { id: "kp3", name: "Maya", portion: 0.75 }, { id: "kp4", name: "Leo", portion: 0.5 }];
  const plan: [string, string, string][] = [
    ["mon", "breakfast", "oatmeal"], ["mon", "lunch", "turkey-sand"], ["mon", "dinner", "tacos"], ["tue", "breakfast", "eggs-toast"], ["tue", "lunch", "pbj"], ["tue", "dinner", "chicken-rice"],
    ["wed", "breakfast", "overnight-oats"], ["wed", "lunch", "quesadilla"], ["wed", "dinner", "spaghetti"], ["thu", "breakfast", "parfait"], ["thu", "lunch", "chicken-wrap"], ["thu", "dinner", "stir-fry"],
    ["fri", "breakfast", "smoothie"], ["fri", "dinner", "pizza"], ["sat", "breakfast", "pancakes"], ["sat", "dinner", "burgers"], ["sun", "breakfast", "french-toast"], ["sun", "dinner", "chili"],
  ];
  for (const [d, slot, dish] of plan) k.week[`${d}:${slot}`] = [{ id: id("km"), dish, people: [] }];
  f.kitchen = k;
}

// Kit plugins (LifeHub): sample rows for every list kit, a fortnight for every log.
const kitRecords = (hub: "life" | "work"): KitRecord[] => {
  const out: KitRecord[] = [];
  // Every kit, not only the hub's own: LifeHub can add WorkHub's kits and the other way round (family.kitInstalled).
  void hub;
  for (const d of KIT_DEFS as readonly KitDef[]) {
    if (d.type === "list") {
      const rows = KIT_ROWS[d.id] ?? [];
      rows.forEach((row, i) => {
        const data: Record<string, string | number | boolean> = {};
        d.fields.forEach((fl, k) => {
          const v = row[k];
          if (v === undefined || v === "") return;
          if (fl.type === "date") data[fl.key] = typeof v === "number" ? day(v) : String(v);
          else if (fl.type === "number" || fl.type === "money") data[fl.key] = Number(v);
          else data[fl.key] = String(v);
        });
        if (d.statuses?.length) data.status = d.statuses[i % Math.min(d.statuses.length, 2)];
        out.push({ id: id("k"), plugin: d.id, date: "", data });
      });
    } else if (d.type === "log") {
      for (let o = 0; o > -12; o--) {
        if (o === -4 || o === -9) continue;
        const goal = d.goal ?? d.max / 2;
        const v = d.binary ? (o % 3 === 0 ? 0 : 1) : Math.max(0, Math.round((goal * (0.6 + ((o * 37) % 7) * 0.09)) / d.step) * d.step);
        out.push({ id: id("k"), plugin: d.id, date: day(o), data: { value: Math.min(d.max, v) } });
      }
    } else if (d.type === "checklist") {
      d.items.slice(0, Math.ceil(d.items.length / 3)).forEach((text) => out.push({ id: id("k"), plugin: d.id, date: "", data: { text, checked: true } }));
    }
  }
  return out;
};
f.kit = kitRecords("life");

// Everything is "on" so each plugin's screen draws with the rest of the hub around it.
const todo = { version: 2, lists, tasks, family: f };

// ── WorkHub ──────────────────────────────────────────────────────────────────
const w: Workspace = emptyWorkspace();
const S = ["Ava Thompson", "Noah Garcia", "Liam Chen", "Sofia Martinez", "Elijah Brooks", "Mia Johnson", "Lucas Nguyen", "Harper Wilson"];
w.profile = { ...w.profile, school: "Maple Grove Elementary", gradeBand: "3-5", subject: "Special education", role: "resource teacher" };
w.students = S.map((name, i) => ({
  id: id("st"), name, grade: ["3", "4", "4", "5", "3", "4", "5", "4"][i],
  accommodations: ["Extended time, read aloud", "Graphic organizers, small group", "Visual schedule, breaks", "Calculator, chunked tasks", "Preferential seating", "Speech-to-text", "Fidget tools, movement breaks", "Word bank, extra time"][i],
  iepDate: day([40, 12, 75, 120, 20, 160, 90, 33][i]), reevalDate: day([400, 300, 520, 610, 250, 700, 380, 450][i]),
  readingLevel: ["M", "J", "P", "N", "H", "Q", "O", "L"][i], mathLevel: ["Grade 3", "Grade 3", "Grade 4", "Grade 4", "Grade 2", "Grade 4", "Grade 5", "Grade 3"][i],
  notes: "", pronouns: ["she", "he", "he", "she", "he", "she", "he", "she"][i],
  disability1: ["Specific learning disability", "Other health impairment", "Autism", "Specific learning disability", "Speech or language impairment", "Specific learning disability", "Other health impairment", "Specific learning disability"][i],
}));
w.meetings = [
  { id: id("mt"), student: S[1], type: "Annual IEP", date: day(5), time: "08:00", end: "09:00", room: "Room 12", notes: "Invite OT and speech", done: false, deadline: day(12) },
  { id: id("mt"), student: S[4], type: "Reevaluation", date: day(9), time: "15:30", end: "16:30", room: "Conference room", notes: "", done: false, deadline: day(20) },
  { id: id("mt"), student: S[7], type: "Annual IEP", date: day(18), time: "14:00", end: "15:00", room: "Room 12", notes: "", done: false, deadline: day(33) },
];
w.lessons = [
  ["Main idea and details", "Reading", "Group A", 0, "Find the main idea in a short passage", "Leveled readers, highlighter"],
  ["Multi-digit multiplication", "Math", "Group B", 0, "Use the area model to multiply 2-digit by 1-digit", "Base-ten blocks, whiteboards"],
  ["Writing a strong opening", "Writing", "Group A", 1, "Write a hook for a personal narrative", "Mentor texts"],
  ["Fractions on a number line", "Math", "Group B", 1, "Place unit fractions on a number line", "Fraction strips"],
  ["Context clues", "Reading", "Group C", 2, "Use context to figure out unknown words", "Vocabulary cards"],
  ["Telling time to 5 minutes", "Math", "Group C", 3, "Read analog clocks to the nearest 5 minutes", "Judy clocks"],
].map(([title, subject, group, o, objective, materials]) => ({ id: id("ls"), title: title as string, subject: subject as string, group: group as string, date: day(o as number), objective: objective as string, materials: materials as string }));
w.tasks = [
  ["Finish Noah's progress report", 0, "high"], ["Email OT about Liam's schedule", 0, ""], ["Copy fluency probes for Friday", 1, ""], ["Update accommodations sheet for testing", 2, "high"],
  ["Order more fraction strips", 4, ""], ["Draft Harper's IEP goals", 6, ""], ["Grade spelling tests", -1, ""],
].map(([title, o, pr]) => ({ id: id("wt"), title: title as string, dueDate: day(o as number), recurring: "", done: false, ...(pr ? { priority: "high" as const } : {}) }));
w.tasks.push({ id: id("wt"), title: "Submit Medicaid billing", dueDate: day(-2), recurring: "", done: true });
w.notes = [
  { id: id("wn"), student: S[0], type: "Observation", body: "Ava used her graphic organizer independently today and finished the reading response early.", date: day(0) },
  { id: id("wn"), student: S[2], type: "Parent contact", body: "Called Liam's mom about the new visual schedule. She'll try it at home too.", date: day(-1) },
  { id: id("wn"), student: "", type: "Staff meeting", body: "Testing window opens in two weeks. Accommodations lists due Friday.", date: day(-2), title: "Staff meeting" },
  { id: id("wn"), student: S[5], type: "Observation", body: "Mia read 92 words per minute on today's probe, up from 81.", date: day(-3) },
];
w.behavior = S.slice(0, 6).flatMap((s, i) => [{ id: id("wb"), student: s, points: [3, 2, -1, 4, 1, 2][i], reason: ["On task all block", "Helped a classmate", "Out of seat", "Great participation", "Used a calm-down strategy", "Finished work"][i], date: day(-(i % 3)) }]);
w.attendance = S.flatMap((s, i) => [0, -1, -2].map((o) => ({ id: id("wa"), student: s, date: day(o), status: (i === 3 && o === -1 ? "Absent" : i === 6 && o === 0 ? "Tardy" : "Present") as "Present" | "Absent" | "Tardy", className: "Reading" })));
w.assignments = [["Spelling test 12", "Tests", 20, -1], ["Fractions exit ticket", "Classwork", 10, -2], ["Book report", "Projects", 50, -6], ["Reading log week 14", "Homework", 10, -3]].map(([title, category, points, o]) => ({ id: id("as"), title: title as string, category: category as string, points: points as number, date: day(o as number) }));
w.gradeScores = w.assignments.flatMap((a, k) => S.map((s, i) => ({ id: id("gs"), assignmentId: a.id, student: s, score: (i + k) % 7 === 3 ? null : Math.round(a.points * (0.62 + ((i * 7 + k * 3) % 10) * 0.04)), missing: (i + k) % 7 === 3, excused: false })));
w.parentLogs = [
  { id: id("pl"), student: S[0], guardian: "Mrs. Thompson", message: "Shared Ava's reading progress", status: "Sent", date: day(-1) },
  { id: id("pl"), student: S[3], guardian: "Mr. Martinez", message: "Asked about missing math homework", status: "Replied", date: day(-2) },
  { id: id("pl"), student: S[6], guardian: "Ms. Nguyen", message: "Scheduled a check-in call", status: "Scheduled", date: day(-4) },
];
w.goals = [
  { id: id("go"), student: S[0], area: "Reading fluency", text: "Read a grade-level passage at 90 words per minute with 95% accuracy", baseline: 62, target: 90, unit: "wpm", direction: "up", startDate: day(-90), targetDate: day(180),
    points: [-84, -70, -56, -42, -28, -14, 0].map((o, i) => ({ id: id("gp"), date: day(o), value: [62, 66, 65, 71, 74, 78, 81][i], note: "" })) },
  { id: id("go"), student: S[1], area: "Math computation", text: "Solve 2-digit addition and subtraction with regrouping with 80% accuracy", baseline: 40, target: 80, unit: "%", direction: "up", startDate: day(-60), targetDate: day(200),
    points: [-56, -42, -28, -14, 0].map((o, i) => ({ id: id("gp"), date: day(o), value: [40, 48, 55, 60, 68][i], note: "" })) },
  { id: id("go"), student: S[2], area: "Behavior", text: "Reduce off-task behavior to fewer than 3 times per block", baseline: 9, target: 3, unit: "times", direction: "down", startDate: day(-60), targetDate: day(200),
    points: [-56, -42, -28, -14, 0].map((o, i) => ({ id: id("gp"), date: day(o), value: [9, 8, 6, 5, 4][i], note: "" })) },
];
w.serviceLogs = S.slice(0, 6).flatMap((s, i) => [0, -1, -2].map((o) => ({ id: id("sv"), student: s, date: day(o), kind: i % 2 ? "Math" : "Reading", minutes: 30, note: "", start: "10:00", end: "10:30" })));
w.sports = { teams: [{ id: "7", league: "nba", name: "Denver Nuggets", short: "Nuggets" }], todos: [{ id: "wsp1", title: "Sign the team permission slips", done: false }, { id: "wsp2", title: "Book the bus for Saturday", done: true }], seeded: true };
w.events = [
  { id: id("we"), title: "Reading group A", date: day(0), start: "09:00", end: "09:45", location: "Room 12", notes: "", repeat: "weekdays" },
  { id: id("we"), title: "Math intervention", date: day(0), start: "10:00", end: "10:45", location: "Room 12", notes: "", repeat: "weekdays" },
  { id: id("we"), title: "Lunch duty", date: day(0), start: "11:30", end: "12:00", location: "Cafeteria", notes: "", repeat: "weekly" },
  { id: id("we"), title: "PLC meeting", date: day(1), start: "15:15", end: "16:00", location: "Library", notes: "Bring data", repeat: "weekly" },
  { id: id("we"), title: "Noah: Annual IEP", date: day(5), start: "08:00", end: "09:00", location: "Room 12", notes: "", meetingId: w.meetings[0].id },
  { id: id("we"), title: "Staff training: new reading curriculum", date: day(3), start: "13:00", end: "15:00", location: "Admin building", notes: "" },
];
w.spedContacts = [
  { id: id("sc"), name: "Dana Lee", role: "Speech pathologist", email: "dlee@maplegrove.example" },
  { id: id("sc"), name: "Marcus Hill", role: "Occupational therapist", email: "mhill@maplegrove.example" },
  { id: id("sc"), name: "Priya Shah", role: "School psychologist", email: "pshah@maplegrove.example" },
  { id: id("sc"), name: "Tom Rivera", role: "Principal", email: "trivera@maplegrove.example" },
];
w.emails = [
  { id: id("em"), from: "Mrs. Thompson", subject: "Ava's reading at home", body: "Ava has been so excited about her new chapter book! Any tips for practicing fluency at home?", action: "Reply", draft: "", date: day(0), unread: true },
  { id: id("em"), from: "Tom Rivera", subject: "Testing accommodations due Friday", body: "Please send your accommodations lists by Friday so we can plan rooms.", action: "To do", draft: "", date: day(-1), flagged: true },
  { id: id("em"), from: "Dana Lee", subject: "Speech schedule change", body: "Can we move Elijah's speech session to Tuesdays at 1:30?", action: "Reply", draft: "", date: day(-2) },
];
(w as Record<string, unknown>).kitRecords = kitRecords("work");
const work = w;

// ── Cooked (the Fit trackers): GET /api/fit/data ──
const set = (reps: number, weight: number) => ({ reps, weight, done: true });
const fit = {
  ...emptyFit(), onboarded: true,
  profile: { ...emptyFit().profile, sex: "f" as const, birthYear: 1989, heightCm: 168, goal: "lose" as const, kcalGoal: 1900, waterGoalMl: 2500, stepsGoal: 9000 },
  workouts: [
    { id: id("fw"), date: iso(-1, 6, 30), name: "Upper body", secs: 2820, exercises: [
      { exId: "bench-press", name: "Bench Press", sets: [set(10, 95), set(8, 105), set(8, 105)] },
      { exId: "barbell-row", name: "Barbell Row", sets: [set(10, 85), set(10, 85), set(9, 85)] },
      { exId: "ohp", name: "Overhead Press", sets: [set(8, 55), set(8, 55), set(7, 55)] } ] },
    { id: id("fw"), date: iso(-3, 6, 30), name: "Lower body", secs: 3100, exercises: [
      { exId: "back-squat", name: "Back Squat", sets: [set(8, 135), set(8, 135), set(6, 145)] },
      { exId: "rdl", name: "Romanian Deadlift", sets: [set(10, 115), set(10, 115), set(10, 115)] },
      { exId: "hip-thrust", name: "Hip Thrust", sets: [set(12, 155), set(12, 155)] } ] },
    { id: id("fw"), date: iso(-5, 6, 30), name: "Full body", secs: 2400, exercises: [
      { exId: "goblet-squat", name: "Goblet Squat", sets: [set(12, 45), set(12, 45)] },
      { exId: "db-bench", name: "Dumbbell Bench Press", sets: [set(10, 35), set(10, 35)] },
      { exId: "lat-pulldown", name: "Lat Pulldown", sets: [set(12, 90), set(12, 90)] } ] },
  ],
  foods: [
    ["breakfast", "Greek yogurt with berries", 220, 18, 28, 4], ["breakfast", "Coffee with oat milk", 60, 1, 8, 3], ["lunch", "Chicken burrito bowl", 640, 42, 68, 18],
    ["snacks", "Apple and peanut butter", 280, 7, 30, 16], ["dinner", "Sheet-pan chicken fajitas", 520, 38, 44, 20],
  ].map(([meal, name, kcal, p, c, fat]) => ({ id: id("ff"), date: day(0), meal: meal as "breakfast", name: name as string, kcal: kcal as number, p: p as number, c: c as number, f: fat as number, servings: 1 })),
  water: Object.fromEntries([0, -1, -2, -3, -4, -5, -6].map((o, i) => [day(o), [1750, 2500, 2250, 2000, 2750, 1500, 2500][i]])),
  weights: [-42, -35, -28, -21, -14, -7, 0].map((o, i) => ({ date: day(o), kg: [74.8, 74.2, 73.9, 73.1, 72.8, 72.3, 71.9][i] })),
  runs: [-2, -6, -9].map((o, i) => ({ id: id("fr"), date: iso(o, 7), kind: (["run", "walk", "run"] as const)[i], secs: [1860, 2700, 1500][i], meters: [5100, 4200, 4000][i],
    path: Array.from({ length: 12 }, (_, k) => [40.015 + Math.sin(k / 2) * 0.004, -105.27 + k * 0.0012] as [number, number]) })),
};

// ── Local storage the app checks on first run (so no welcome tours cover the screens) ──
const local: Record<string, unknown> = {
  "arise-duo-setup-v2:4242": "1", "arise-walkthrough-v1:4242": "1", "arise-guide-v1:4242": { seen: [], off: true },
};
// The premium plugins' own copy on the device (lib/cloudDocs.ts useAppData), so an app that sets itself up on first open
// (Kanban, Mind map) opens on the sample instead of a fresh board.
for (const [k, v] of Object.entries(SAMPLE_API)) {
  const m = /^GET \/api\/app-data\/(pro-[a-z0-9-]+|study|bible|quit|readlater)$/.exec(k);
  if (m) local[`arise-app-data:4242:${m[1]}`] = { data: (v as { data: unknown }).data, at: "2026-12-11T12:00:00.000Z" };
}

writeFileSync(new URL("./sampleData.json", import.meta.url), JSON.stringify({ todo, work, local, api: { "GET /api/fit/data": { data: fit }, ...SAMPLE_API } }));
console.log(`sample data: ${tasks.length} tasks, ${f.events.length} events, ${f.kit.length} LifeHub kit rows, ${((w as Record<string, unknown>).kitRecords as unknown[]).length} WorkHub kit rows, ${Object.keys(SAMPLE_API).length} API answers`);
