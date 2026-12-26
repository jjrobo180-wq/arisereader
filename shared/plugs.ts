// Plugs (the owner, Dec 22, 2026): the pieces a plugin is built from in Plugin Maker, beside the chat with Ari or
// suggested inside it. Hundreds of them, each a ready-made block (shared/pluginMaker.ts) with a name and a drawn icon
// (no emoji). They go on the plugin's page from the "/" menu or the + beside a line (Dec 22, 2026: "notion style
// minimalistic plugs"); once there, one can be dragged up, down or beside another as a column, sized against its
// neighbors and given its own color, background, type and corners. They are data: adding one never needs an app build.
import { allBlocks, cleanBlock, defaultSize, freeToPage, insertAfter, type Block, type BlockType, type MakerSpec } from "./pluginMaker";

export const PLUG_CATS = ["Time", "Calendars", "Words", "Lists", "Tracking", "Goals", "Charts", "Fun", "Tools", "Notes and forms", "Pictures", "Layout"] as const;
export type PlugCat = (typeof PLUG_CATS)[number];
export type PlugDef = { id: string; name: string; cat: PlugCat; icon: string; w: number; h: number; block: Record<string, unknown> & { type: BlockType } };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const out: PlugDef[] = [];
const add = (cat: PlugCat, name: string, icon: string, block: PlugDef["block"], size?: Partial<{ w: number; h: number }>) => {
  const d = defaultSize(block.type);
  let id = slug(`${cat}-${name}`);
  while (out.some((p) => p.id === id)) id += "x";
  out.push({ id, name, cat, icon, w: size?.w ?? d.w, h: size?.h ?? d.h, block: { title: name, ...block } });
};
const F = (key: string, label: string, type = "text", options?: string[]) => ({ key, label, type, ...(options ? { options } : {}) });
const day = (m: number, d: number) => { const now = new Date(); let y = now.getFullYear(); const t = new Date(Date.UTC(y, m - 1, d)); if (t.getTime() < Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) y++; return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };
const soon = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

// ——— Time ———
for (const m of [1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 90]) add("Time", `${m}-minute timer`, "Timer", { type: "timer", minutes: [m] });
for (const [name, mins, icon] of [["Focus timer", [25, 50], "Brain"], ["Break timer", [5, 10, 15], "Coffee"], ["Tea timer", [3, 4, 5], "CupSoda"], ["Egg timer", [6, 9, 12], "ChefHat"],
  ["Nap timer", [20, 30, 90], "Moon"], ["Reading timer", [15, 20, 30], "BookOpen"], ["Homework timer", [20, 30, 45], "Pencil"], ["Meditation timer", [5, 10, 20], "Sparkle"],
  ["Cooking timer", [10, 20, 30, 45], "Utensils"], ["Laundry timer", [30, 45, 60], "Shirt"], ["Toothbrush timer", [2], "Smile"], ["Workout timer", [10, 20, 30], "Dumbbell"],
  ["Practice timer", [15, 30, 45], "Music"], ["Talk timer", [3, 5, 10], "Megaphone"], ["Test timer", [30, 45, 60], "ClipboardCheck"], ["Screen break", [10, 20], "Eye"],
  ["Quiet time", [10, 15, 20], "Sun"], ["Clean-up race", [5, 10], "Sparkles"]] as Array<[string, number[], string]>) add("Time", name, icon, { type: "timer", minutes: mins });
for (const name of ["Stopwatch", "Lap timer", "Run timer", "Speed round"]) add("Time", name, "Timer", { type: "stopwatch" });
add("Time", "Clock", "Clock", { type: "clock", clockStyle: "digital" });
add("Time", "Big clock", "Clock", { type: "clock", clockStyle: "big" }, { w: 6, h: 10 });
add("Time", "Clock and date", "CalendarClock", { type: "clock", clockStyle: "date" });
for (const [city, zone] of [["New York", "America/New_York"], ["Chicago", "America/Chicago"], ["Denver", "America/Denver"], ["Los Angeles", "America/Los_Angeles"], ["Honolulu", "Pacific/Honolulu"],
  ["Toronto", "America/Toronto"], ["Mexico City", "America/Mexico_City"], ["Sao Paulo", "America/Sao_Paulo"], ["London", "Europe/London"], ["Paris", "Europe/Paris"], ["Berlin", "Europe/Berlin"],
  ["Lagos", "Africa/Lagos"], ["Nairobi", "Africa/Nairobi"], ["Dubai", "Asia/Dubai"], ["Mumbai", "Asia/Kolkata"], ["Manila", "Asia/Manila"], ["Beijing", "Asia/Shanghai"], ["Seoul", "Asia/Seoul"],
  ["Tokyo", "Asia/Tokyo"], ["Sydney", "Australia/Sydney"]]) add("Time", `${city} time`, "Globe", { type: "clock", zone, clockStyle: "digital", title: city });
for (const [name, date, icon] of [["New Year countdown", day(1, 1), "PartyPopper"], ["Valentine's Day countdown", day(2, 14), "Heart"], ["Spring break countdown", soon(60), "Sun"],
  ["Summer countdown", day(6, 21), "Sun"], ["Fourth of July countdown", day(7, 4), "Flag"], ["Back to school countdown", day(8, 15), "Backpack"], ["Halloween countdown", day(10, 31), "Moon"],
  ["Thanksgiving countdown", day(11, 26), "Utensils"], ["Christmas countdown", day(12, 25), "Gift"], ["Birthday countdown", soon(90), "Cake"], ["Vacation countdown", soon(45), "Plane"],
  ["Wedding countdown", soon(180), "Heart"], ["Graduation countdown", day(6, 1), "GraduationCap"], ["Due date countdown", soon(120), "Baby"], ["Last day of school", day(5, 29), "School"],
  ["Payday countdown", soon(14), "Wallet"], ["Concert countdown", soon(30), "Music"], ["Game day countdown", soon(7), "Trophy"], ["Move day countdown", soon(30), "Truck"], ["Trip countdown", soon(21), "Luggage"]] as Array<[string, string, string]>)
  add("Time", name, icon, { type: "countdown", events: [{ label: name.replace(/ countdown$/, ""), date }] });

// ——— Calendars ———
for (const [name, icon, extra] of [["Month calendar", "CalendarDays", []], ["Appointments", "CalendarCheck", [F("f2", "Where")]], ["Birthdays", "Cake", [F("f2", "Gift idea")]],
  ["Practices and games", "Trophy", [F("f2", "Where")]], ["Class schedule", "School", [F("f2", "Room")]], ["Bills due", "Receipt", [F("f2", "Amount", "money")]], ["Meal calendar", "ChefHat", [F("f2", "Who's cooking")]],
  ["Workout calendar", "Dumbbell", [F("f2", "Minutes", "number")]], ["Work shifts", "BriefcaseBusiness", [F("f2", "Hours", "number")]], ["Trips", "Plane", [F("f2", "Cost", "money")]],
  ["Family events", "Users", [F("f2", "Who")]], ["Deadlines", "Flag", [F("f2", "For")]], ["Doctor visits", "Stethoscope", [F("f2", "Doctor")]], ["Club meetings", "Users", [F("f2", "Where")]],
  ["Content calendar", "Megaphone", [F("f2", "Where it goes", "choice", ["Instagram", "TikTok", "YouTube", "Blog", "Email"])]], ["Garden calendar", "Sprout", [F("f2", "Plant")]],
  ["Pet care calendar", "PawPrint", [F("f2", "Pet")]], ["Study calendar", "GraduationCap", [F("f2", "Subject")]]] as Array<[string, string, ReturnType<typeof F>[]]>)
  add("Calendars", name, icon, { type: "calendar", fields: [F("f0", "What"), F("f1", "Date", "date"), ...extra], dateField: "f1" });

// ——— Words ———
for (const [name, style, text] of [["Title", "h1", "My plugin"], ["Heading", "h2", "A heading"], ["Small heading", "h3", "A small heading"], ["Word box", "p", "Type anything here."],
  ["Paragraph", "p", "A few sentences about this part."], ["Quote", "quote", "Something worth remembering."], ["Bullet point", "bullet", "A point to make"], ["Numbered step", "number", "The first step"],
  ["To-do line", "todo", "Something to do"], ["Instructions", "p", "How to use this: tap a box, fill it in, and it saves by itself."], ["Welcome message", "h2", "Welcome!"],
  ["Motto", "quote", "Small steps, every day."], ["Label", "h3", "Label"], ["Caption", "p", "A short caption"], ["Rules", "number", "Be kind"], ["House rules", "bullet", "Shoes off at the door"]] as Array<[string, string, string]>)
  add("Words", name, "Type", { type: "text", style, text, title: "" }, { w: style === "h1" || style === "h2" ? 12 : 6, h: style === "p" ? 6 : 4 });
for (const [name, tone, icon, text] of [["Sticky note", "yellow", "PenLine", "Don't forget!"], ["Tip box", "green", "Lightbulb", "A helpful tip."], ["Heads-up box", "red", "AlertTriangle", "Something to watch out for."],
  ["Info box", "blue", "MessageSquareText", "Good to know."], ["Highlight box", "accent", "Sparkles", "The important part."], ["Note to self", "gray", "NotebookPen", "A note to future me."],
  ["Announcement", "accent", "Megaphone", "News for everyone."], ["Goal statement", "green", "Target", "This month I will…"], ["Reminder box", "yellow", "Bell", "Remember to…"], ["Gratitude box", "green", "Heart", "Today I'm thankful for…"]] as Array<[string, string, string, string]>)
  add("Words", name, icon, { type: "callout", tone, icon, text, title: "" }, { w: 6, h: 5 });

// ——— Lists ———
const CHECK: Array<[string, string, string[]]> = [
  ["Grocery list", "ShoppingCart", ["Milk", "Eggs", "Bread", "Fruit", "Vegetables"]], ["Packing list", "Luggage", ["Clothes", "Toothbrush", "Chargers", "Medicine", "Snacks"]],
  ["Morning routine", "Sunrise", ["Make bed", "Brush teeth", "Get dressed", "Breakfast", "Pack bag"]], ["Bedtime routine", "Moon", ["Bath", "Pajamas", "Brush teeth", "Read", "Lights out"]],
  ["Cleaning list", "Sparkles", ["Dishes", "Wipe counters", "Vacuum", "Bathroom", "Trash out"]], ["Homework list", "Pencil", ["Math", "Reading", "Spelling", "Science"]],
  ["Moving list", "Truck", ["Boxes", "Change address", "Utilities", "Movers", "Clean old place"]], ["Party prep", "PartyPopper", ["Invites", "Food", "Drinks", "Decorations", "Music"]],
  ["Camping list", "Tent", ["Tent", "Sleeping bags", "Flashlight", "Water", "First aid"]], ["Road trip list", "Car", ["Gas", "Snacks", "Playlist", "Chargers", "Tire check"]],
  ["Diaper bag", "Baby", ["Diapers", "Wipes", "Bottle", "Change of clothes", "Blanket"]], ["School supplies", "Backpack", ["Pencils", "Notebooks", "Folders", "Glue", "Backpack"]],
  ["Weekly reset", "RotateCcw", ["Laundry", "Meal plan", "Groceries", "Tidy up", "Plan the week"]], ["Self-care list", "Heart", ["Water", "Walk", "Stretch", "Call a friend", "Rest"]],
  ["Gym bag", "Dumbbell", ["Shoes", "Water bottle", "Towel", "Headphones"]], ["Beach day", "Sun", ["Sunscreen", "Towels", "Snacks", "Umbrella", "Water"]],
  ["Holiday prep", "Gift", ["Gifts", "Cards", "Decorations", "Menu", "Travel"]], ["Garden chores", "Sprout", ["Water", "Weed", "Mulch", "Harvest"]],
  ["Car care", "CarFront", ["Oil change", "Tire pressure", "Wash", "Wipers"]], ["Pet care checklist", "PawPrint", ["Feed", "Water", "Walk", "Brush", "Meds"]],
  ["Opening checklist", "DoorOpen", ["Lights on", "Count drawer", "Check messages", "Open door"]], ["Closing checklist", "DoorClosed", ["Clean up", "Count drawer", "Lights off", "Lock up"]],
  ["Class setup", "School", ["Board ready", "Copies made", "Materials out", "Attendance"]], ["Trip day checklist", "Plane", ["Passport", "Tickets", "Bags", "Lock the door"]]];
for (const [name, icon, items] of CHECK) add("Lists", name, icon, { type: "checklist", items });
const LISTS: Array<[string, string, ReturnType<typeof F>[], Record<string, unknown>?]> = [
  ["Contacts", "Users", [F("f0", "Name"), F("f1", "Phone", "phone"), F("f2", "Notes")]], ["Books to read", "BookOpen", [F("f0", "Title"), F("f1", "Author"), F("f2", "Rating", "rating")], { rowAction: { label: "Read it", kind: "done" } }],
  ["Movies to watch", "Film", [F("f0", "Movie"), F("f1", "Where to watch"), F("f2", "Rating", "rating")], { rowAction: { label: "Watched", kind: "done" } }],
  ["Shows to watch", "MonitorPlay", [F("f0", "Show"), F("f1", "Season", "number")]], ["Recipes to try", "ChefHat", [F("f0", "Recipe"), F("f1", "Time (min)", "number")], { rowAction: { label: "Made it", kind: "done" } }],
  ["Gift ideas", "Gift", [F("f0", "Gift"), F("f1", "For"), F("f2", "Price", "money")], { sumField: "f2" }], ["Ideas", "Lightbulb", [F("f0", "Idea"), F("f1", "Notes")]],
  ["Wish list", "Star", [F("f0", "Thing"), F("f1", "Price", "money")], { sumField: "f1" }], ["Places to go", "MapPinned", [F("f0", "Place"), F("f1", "City")], { rowAction: { label: "Been there", kind: "done" } }],
  ["Restaurants to try", "Utensils", [F("f0", "Restaurant"), F("f1", "Food", "choice", ["Pizza", "Mexican", "Asian", "BBQ", "Breakfast", "Other"])], { rowAction: { label: "Tried it", kind: "done" } }],
  ["Podcasts", "Music", [F("f0", "Podcast"), F("f1", "Episode")]], ["Plants", "Sprout", [F("f0", "Plant"), F("f1", "Water every", "days"), F("f2", "Last watered", "date")], { due: { every: "f1", last: "f2" }, rowAction: { label: "Water", kind: "today", field: "f2" } }],
  ["Bills", "Receipt", [F("f0", "Bill"), F("f1", "Amount", "money"), F("f2", "Every", "days"), F("f3", "Last paid", "date")], { due: { every: "f2", last: "f3" }, sumField: "f1", rowAction: { label: "Paid", kind: "today", field: "f3" } }],
  ["Subscriptions", "CreditCard", [F("f0", "Service"), F("f1", "Monthly", "money")], { sumField: "f1" }], ["Passwords hints", "KeyRound", [F("f0", "Site"), F("f1", "Hint")]],
  ["Chores", "House", [F("f0", "Chore"), F("f1", "Every", "days"), F("f2", "Last done", "date")], { due: { every: "f1", last: "f2" }, rowAction: { label: "Done", kind: "today", field: "f2" } }],
  ["Medicine", "Pill", [F("f0", "Medicine"), F("f1", "How much"), F("f2", "When")]], ["Goals list", "Target", [F("f0", "Goal"), F("f1", "By when", "date")], { rowAction: { label: "Done", kind: "done" } }],
  ["Students", "GraduationCap", [F("f0", "Name"), F("f1", "Grade"), F("f2", "Notes")]], ["Clients", "BriefcaseBusiness", [F("f0", "Name"), F("f1", "Phone", "phone"), F("f2", "Owes", "money")], { sumField: "f2" }]];
for (const [name, icon, fields, extra] of LISTS) add("Lists", name, icon, { type: "list", fields, ...(extra ?? {}) });
for (const [name, icon, fields, extra] of [["Budget table", "Wallet", [F("f0", "Item"), F("f1", "Kind", "choice", ["Home", "Food", "Car", "Fun", "Other"]), F("f2", "Cost", "money"), F("f3", "Date", "date")], { sumField: "f2" }],
  ["Inventory", "Boxes", [F("f0", "Item"), F("f1", "How many", "number"), F("f2", "Where")], { sumField: "f1" }], ["Expenses", "Receipt", [F("f0", "What"), F("f1", "Amount", "money"), F("f2", "Date", "date")], { sumField: "f1" }],
  ["Grade book", "ClipboardCheck", [F("f0", "Student"), F("f1", "Score", "number"), F("f2", "Assignment")]], ["Mileage log", "Car", [F("f0", "Trip"), F("f1", "Miles", "number"), F("f2", "Date", "date")], { sumField: "f1" }],
  ["Hours log", "Clock", [F("f0", "Job"), F("f1", "Hours", "number"), F("f2", "Date", "date")], { sumField: "f1" }]] as Array<[string, string, ReturnType<typeof F>[], Record<string, unknown>]>)
  add("Lists", name, icon, { type: "table", fields, ...extra });
for (const [name, icon, statuses] of [["To-do board", "LayoutGrid", ["To do", "Doing", "Done"]], ["Project board", "Rocket", ["Ideas", "Planned", "Doing", "Done"]], ["Job hunt board", "Briefcase", ["Applied", "Interview", "Offer", "No"]],
  ["Chore board", "House", ["To do", "Doing", "Done"]], ["Content board", "Megaphone", ["Idea", "Drafting", "Ready", "Posted"]], ["Orders board", "Package", ["New", "Making", "Shipped"]]] as Array<[string, string, string[]]>)
  add("Lists", name, icon, { type: "board", fields: [F("f0", "Card"), F("f1", "Notes")], statuses });

// ——— Tracking ———
for (const [name, unit, goal, step, icon, lower] of [["Water", "glasses", 8, 1, "GlassWater"], ["Walking", "minutes", 30, 5, "Footprints"], ["Sleep", "hours", 8, 0.5, "Moon"], ["Reading", "pages", 20, 5, "BookOpen"],
  ["Workout", "minutes", 30, 5, "Dumbbell"], ["Meditation", "minutes", 10, 5, "Sparkle"], ["Screen time", "hours", 2, 0.5, "Smartphone", true], ["Coffee", "cups", 2, 1, "Coffee", true],
  ["Vegetables", "servings", 5, 1, "Carrot"], ["Fruit", "servings", 3, 1, "Apple"], ["Practice", "minutes", 20, 5, "Music"], ["Journaling", "minutes", 10, 5, "NotebookPen"], ["Study", "minutes", 45, 15, "GraduationCap"],
  ["Outside time", "minutes", 30, 10, "Trees"], ["Stretching", "minutes", 10, 5, "Activity"], ["Push-ups", "push-ups", 25, 5, "Dumbbell"], ["Running", "miles", 2, 0.5, "Footprints"],
  ["Prayer", "minutes", 10, 5, "Heart"], ["Steps", "thousand steps", 8, 1, "Footprints"], ["Sugar", "treats", 1, 1, "Cake", true], ["Kind acts", "acts", 1, 1, "HandHeart"], ["Calls home", "calls", 1, 1, "PhoneCall"]] as Array<[string, string, number, number, string, boolean?]>)
  add("Tracking", `${name} tracker`, icon, { type: "tracker", unit, goal, step, ...(lower ? { lower: true } : {}) });
for (const [name, counters, icon] of [["Tally counter", ["Count"], "Hash"], ["Score keeper", ["Team 1", "Team 2"], "Trophy"], ["Three-team score", ["Team 1", "Team 2", "Team 3"], "Trophy"],
  ["Lap counter", ["Laps"], "Route"], ["Rep counter", ["Reps"], "Dumbbell"], ["Points board", ["Kid 1", "Kid 2", "Kid 3"], "Star"], ["Visitor count", ["Visitors"], "Users"],
  ["Compliment jar", ["Compliments"], "Heart"], ["Inventory count", ["In stock"], "Boxes"], ["Stitch counter", ["Rows"], "Hash"], ["Golf score", ["Strokes"], "Flag"], ["Pages counter", ["Pages"], "BookOpen"]] as Array<[string, string[], string]>)
  add("Tracking", name, icon, { type: "counter", counters });

// ——— Goals ———
for (const [name, unit, goal, step, icon] of [["Savings goal", "dollars", 1000, 25, "PiggyBank"], ["Vacation fund", "dollars", 2000, 50, "Plane"], ["Emergency fund", "dollars", 3000, 100, "Shield"],
  ["Fundraiser", "dollars", 500, 20, "HandCoins"], ["Debt payoff", "dollars", 5000, 100, "CreditCard"], ["Books this year", "books", 24, 1, "BookOpen"], ["Miles this month", "miles", 50, 1, "Footprints"],
  ["Pages this month", "pages", 600, 20, "BookOpen"], ["Donations", "dollars", 250, 10, "Heart"], ["Workouts this month", "workouts", 16, 1, "Dumbbell"], ["Cans collected", "cans", 200, 10, "Package"],
  ["Volunteer hours", "hours", 40, 1, "HandHeart"], ["New car fund", "dollars", 8000, 100, "Car"], ["Wedding fund", "dollars", 10000, 100, "Heart"]] as Array<[string, string, number, number, string]>)
  add("Goals", name, icon, { type: "goal", unit, goal, step });

// ——— Charts and numbers ———
add("Charts", "Week chart", "BarChart3", { type: "chart" }, { w: 6, h: 10 });
add("Charts", "Bar chart", "BarChart3", { type: "chart" }, { w: 6, h: 10 });
add("Charts", "By kind chart", "BarChart3", { type: "chart" }, { w: 6, h: 10 });
add("Charts", "Big numbers", "Hash", { type: "stats" }, { w: 12, h: 5 });
add("Charts", "Score summary", "Hash", { type: "stats" }, { w: 6, h: 5 });

// ——— Fun ———
for (const [name, sides, count] of [["Die", 6, 1], ["Two dice", 6, 2], ["Three dice", 6, 3], ["D4", 4, 1], ["D8", 8, 1], ["D10", 10, 1], ["D12", 12, 1], ["D20", 20, 1], ["Number 1 to 100", 100, 1]] as Array<[string, number, number]>)
  add("Fun", name, "Dices", { type: "dice", sides, count }, { w: 4, h: 9 });
for (const [name, items, icon] of [["Coin flip", ["Heads", "Tails"], "CircleDollarSign"], ["Yes or no", ["Yes", "No"], "HelpCircle"], ["Dinner decider", ["Pizza", "Tacos", "Pasta", "Burgers", "Stir fry", "Leftovers"], "Utensils"],
  ["Who goes first", ["Player 1", "Player 2", "Player 3", "Player 4"], "Users"], ["Chore wheel", ["Dishes", "Trash", "Laundry", "Sweep", "Pets"], "RefreshCw"], ["Answer ball", ["Yes", "No", "Maybe", "Ask again", "Definitely", "Not now"], "Sparkle"],
  ["Activity picker", ["Walk", "Board game", "Movie", "Bake", "Draw", "Park"], "Gamepad2"], ["Name picker", ["Ana", "Ben", "Cam", "Dee"], "Shuffle"], ["Workout picker", ["Push-ups", "Squats", "Plank", "Jumping jacks", "Lunges"], "Dumbbell"],
  ["Prize wheel", ["Sticker", "Extra recess", "Pick a song", "Line leader", "Homework pass"], "Gift"], ["Color picker game", ["Red", "Blue", "Green", "Yellow", "Purple"], "Palette"]] as Array<[string, string[], string]>)
  add("Fun", name, icon, { type: "picker", items }, { w: 4, h: 10 });
for (const [name, icon, cards] of [["Would you rather", "Laugh", ["Fly or be invisible?", "Live by the beach or in the mountains?", "Always be early or always be late?"]],
  ["Jokes", "Laugh", ["Why did the cookie go to the doctor? It felt crumby.", "What do you call a sleeping bull? A bulldozer.", "Why can't a bike stand up? It's two tired."]],
  ["Fun facts", "Lightbulb", ["Octopuses have three hearts.", "Honey never spoils.", "A group of flamingos is called a flamboyance."]], ["Conversation starters", "MessageCircle", ["What made you smile today?", "What would you do with a free day?", "What's a song you can't stop playing?"]],
  ["Daily affirmations", "Sparkles", ["I can do hard things.", "I am learning every day.", "I choose to be kind."]], ["Riddles", "HelpCircle", ["What has keys but can't open locks?|A piano", "What gets wetter the more it dries?|A towel", "What has hands but can't clap?|A clock"]],
  ["Vocabulary cards", "BookOpenCheck", ["Brave|Ready to face danger", "Curious|Wanting to know more", "Generous|Happy to give"]], ["Spanish words", "Globe", ["Hola|Hello", "Gracias|Thank you", "Amigo|Friend"]],
  ["Writing prompts", "PenLine", ["Write about your best day.", "Describe your dream house.", "What would you invent?"]], ["Kindness ideas", "HandHeart", ["Write a thank-you note.", "Help someone carry something.", "Give a compliment."]]] as Array<[string, string, string[]]>)
  add("Fun", name, icon, { type: "cards", cards: cards.map((c) => { const [t, a] = c.split("|"); return a ? { t, a } : { t }; }) }, { w: 6, h: 12 });
for (const [name, icon, qs] of [["Math facts quiz", "Calculator", [["7 x 8", ["54", "56", "64"], 1], ["9 + 6", ["15", "16", "14"], 0], ["12 - 5", ["6", "7", "8"], 1]]],
  ["Capitals quiz", "Globe", [["Capital of France?", ["Paris", "Rome", "Madrid"], 0], ["Capital of Japan?", ["Seoul", "Tokyo", "Beijing"], 1], ["Capital of Canada?", ["Toronto", "Ottawa", "Vancouver"], 1]]],
  ["Spelling quiz", "PenLine", [["Which is right?", ["Recieve", "Receive"], 1], ["Which is right?", ["Necessary", "Neccessary"], 0]]],
  ["Trivia quiz", "Trophy", [["How many legs does a spider have?", ["6", "8", "10"], 1], ["Which planet is red?", ["Mars", "Venus", "Jupiter"], 0]]],
  ["Science quiz", "Lightbulb", [["Water freezes at?", ["0 C", "10 C", "100 C"], 0], ["Plants make food from?", ["Sunlight", "Soil", "Wind"], 0]]],
  ["Team quiz", "Users", [["Your first question?", ["Yes", "No"], 0]]]] as Array<[string, string, Array<[string, string[], number]>]>)
  add("Fun", name, icon, { type: "quiz", questions: qs.map(([q, choices, answer]) => ({ q, choices, answer })) });

// ——— Tools ———
const CALC: Array<[string, string, Array<[string, string, string?]>, string, string, string?]> = [
  ["Tip calculator", "Receipt", [["b", "Bill", "$"], ["t", "Tip", "%"]], "round(b * t / 100, 2)", "Tip", "$"], ["Split the bill", "Split", [["b", "Bill", "$"], ["t", "Tip", "%"], ["p", "People"]], "round(b * (1 + t / 100) / max(p, 1), 2)", "Each pays", "$"],
  ["Percent of", "Percent", [["p", "Percent", "%"], ["n", "Of"]], "round(n * p / 100, 2)", "Answer"], ["Discount", "Tag", [["c", "Price", "$"], ["d", "Off", "%"]], "round(c * (1 - d / 100), 2)", "You pay", "$"],
  ["Unit price", "Scale", [["c", "Price", "$"], ["n", "How many"]], "round(c / max(n, 1), 2)", "Each", "$"], ["Grade average", "GraduationCap", [["a", "Test 1"], ["b", "Test 2"], ["c", "Test 3"]], "round((a + b + c) / 3, 1)", "Average"],
  ["Trip gas cost", "Car", [["m", "Miles"], ["g", "Miles per gallon"], ["p", "Gas price", "$"]], "round(m / max(g, 1) * p, 2)", "Gas", "$"], ["Paycheck", "Wallet", [["h", "Hours"], ["r", "Pay per hour", "$"]], "round(h * r, 2)", "Pay", "$"],
  ["Save each week", "PiggyBank", [["g", "Goal", "$"], ["w", "Weeks"]], "round(g / max(w, 1), 2)", "Each week", "$"], ["Loan payment", "Landmark", [["p", "Loan", "$"], ["r", "Yearly rate", "%"], ["n", "Months"]], "round(p * (r / 1200) / (1 - (1 + r / 1200) ^ (0 - max(n, 1))), 2)", "Each month", "$"],
  ["Sales tax", "Receipt", [["c", "Price", "$"], ["t", "Tax", "%"]], "round(c * (1 + t / 100), 2)", "With tax", "$"], ["Recipe scaler", "ChefHat", [["a", "Amount"], ["s", "Serves now"], ["w", "Want to serve"]], "round(a * w / max(s, 1), 2)", "Use"],
  ["Paint needed", "PaintRoller", [["w", "Wall width (ft)"], ["h", "Wall height (ft)"], ["c", "Coats"]], "round(w * h * c / 350, 2)", "Gallons"], ["Room area", "House", [["l", "Length (ft)"], ["w", "Width (ft)"]], "round(l * w, 1)", "Square feet"],
  ["Fahrenheit to Celsius", "Thermometer", [["f", "Fahrenheit"]], "round((f - 32) * 5 / 9, 1)", "Celsius"], ["Miles to kilometers", "Route", [["m", "Miles"]], "round(m * 1.609, 2)", "Kilometers"],
  ["Reading time", "BookOpen", [["p", "Pages"], ["m", "Minutes a page"]], "round(p * m, 0)", "Minutes"], ["Age in days", "Cake", [["y", "Years"]], "round(y * 365.25, 0)", "Days"]];
for (const [name, icon, inputs, formula, resultLabel, resultUnit] of CALC) add("Tools", name, icon, { type: "calculator", inputs: inputs.map(([key, label, unit]) => ({ key, label, ...(unit ? { unit } : {}) })), formula, resultLabel, ...(resultUnit ? { resultUnit } : {}) }, { w: 4, h: 13 });
add("Tools", "Links", "Link2", { type: "links", links: [] });

// ——— Notes and forms ———
for (const [name, prompt, icon] of [["Notes", "Write anything", "NotebookPen"], ["Journal", "How was today?", "PenLine"], ["Meeting notes", "What did we decide?", "MessageSquare"], ["Brain dump", "Everything on your mind", "Brain"], ["Lesson notes", "What we learned", "School"]] as Array<[string, string, string]>)
  add("Notes and forms", name, icon, { type: "notes", prompt });
for (const [name, fields, prompt, icon] of [["Daily check-in", [F("f0", "Mood", "choice", ["Great", "Good", "Okay", "Low"]), F("f1", "Energy", "rating"), F("f2", "Note")], "How are you today?", "Smile"],
  ["Feedback form", [F("f0", "Name"), F("f1", "Rating", "rating"), F("f2", "Comments")], "Tell us what you think", "MessageSquareText"], ["Sign-up sheet", [F("f0", "Name"), F("f1", "Phone", "phone"), F("f2", "Bringing")], "Add your name", "UserPlus"],
  ["Symptom log", [F("f0", "Symptom"), F("f1", "How bad", "rating"), F("f2", "Notes")], "How do you feel?", "Stethoscope"], ["Expense form", [F("f0", "What"), F("f1", "Amount", "money"), F("f2", "Kind", "choice", ["Food", "Gas", "Home", "Fun"])], "Log a cost", "Receipt"],
  ["Behavior log", [F("f0", "Student"), F("f1", "What happened"), F("f2", "Good or needs work", "choice", ["Good", "Needs work"])], "Log it", "ClipboardList"], ["Workout log", [F("f0", "Workout"), F("f1", "Minutes", "number")], "What did you do?", "Dumbbell"]] as Array<[string, ReturnType<typeof F>[], string, string]>)
  add("Notes and forms", name, icon, { type: "form", fields, prompt });

// ——— Pictures ———
add("Pictures", "Photo wall", "Camera", { type: "photos", fields: [F("f0", "Caption")] });
add("Pictures", "Mood board", "Palette", { type: "photos", fields: [F("f0", "Caption")] });
add("Pictures", "Recipe photos", "ChefHat", { type: "photos", fields: [F("f0", "Recipe"), F("f1", "Minutes", "number")] });
add("Pictures", "Picture", "Image", { type: "image", title: "" }, { w: 6, h: 12 });

// ——— Layout ———
add("Layout", "Divider", "Minus", { type: "divider", title: "" }, { w: 12, h: 2 });

/** Every plug, in its groups. */
export const PLUGS: readonly PlugDef[] = out;
export const plugById = (id: string) => PLUGS.find((p) => p.id === id);
/** Plugs whose name or group has every word asked for. */
export function searchPlugs(q: string, cat?: PlugCat | "All"): PlugDef[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return PLUGS.filter((p) => (!cat || cat === "All" || p.cat === cat) && words.every((w) => `${p.name} ${p.cat} ${p.block.type}`.toLowerCase().includes(w)));
}

/** A fresh copy of a plug's block, ready to go on a page: a new id, and a chart or big numbers plug pointed at the
 *  first block it can show. */
export function plugBlock(plug: PlugDef, others: readonly Block[]): Block {
  const id = `${plug.block.type.slice(0, 4)}${Math.random().toString(36).slice(2, 9)}`.slice(0, 16);
  const raw: any = JSON.parse(JSON.stringify(plug.block));
  const flat = allBlocks(others as Block[]);
  if (raw.type === "chart") raw.source = flat.find((b) => ["tracker", "counter", "goal", "list", "table", "form"].includes(b.type))?.id;
  if (raw.type === "stats") raw.stats = flat.filter((b) => ["list", "table", "board", "checklist", "tracker", "counter", "goal"].includes(b.type)).slice(0, 3)
    .map((b) => ({ label: b.title.slice(0, 24), of: b.id, what: b.type === "tracker" ? "streak" : b.type === "counter" || b.type === "goal" ? "total" : "count" }));
  return cleanBlock({ ...raw, id }) as Block;
}

/** A plugin with one more plug at the end of its page (a plugin made on the free grid becomes a page first). */
export function addPlug(spec: MakerSpec, plug: PlugDef, afterId?: string | null): { spec: MakerSpec; id: string } {
  const page = spec.layout === "page" ? spec : freeToPage({ ...spec, layout: "free" });
  const b = plugBlock(plug, page.blocks);
  const last = page.blocks[page.blocks.length - 1];
  return { spec: { ...page, blocks: insertAfter(page.blocks, afterId ?? last?.id ?? null, b) }, id: b.id };
}
