import { DEFAULT_SETTINGS } from "../../shared/ariseMail";
import { sampleCrm } from "../../shared/ariseCrm";
import { SITE_TEMPLATES, emptySite } from "../../shared/ariseSites";
import { emptyGradebook } from "../../shared/classRecords";
import { emptyClassGoals } from "../../shared/classGoals";
import { emptyLibrary } from "../../shared/coach";
import { defaultSettings as behaviorDefaults } from "../../shared/classBehavior";
import { DEFAULT_SETTINGS as NOTES_DEFAULTS, NOTES_TEMPLATES, newAccount, usageView } from "../../shared/ariseNotes";

// The server's answers for the premium plugins while their screenshots are taken (sampleApi.mjs looks a path up
// here). The mini apps (client/src/components/pro) save through /api/app-data/pro-<app>: { data, updatedAt }.
const pad = (n: number) => String(n).padStart(2, "0");
const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const at = (offset: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(h, m, 0, 0); return d.getTime(); };
let n = 0;
const id = () => `x${(++n).toString(36)}`;
const days = (...o: number[]) => o.map(day);

const PRO: Record<string, unknown> = {
  kanban: { active: "b1", boards: [{ id: "b1", name: "Classroom projects", columns: [
    { id: "c1", name: "To do", cards: [
      { id: id(), title: "Plan the science fair", notes: "", label: "School", due: day(9), checklist: [{ t: "Book the gym", done: false }, { t: "Judge sign-ups", done: false }] },
      { id: id(), title: "Order flexible seating", notes: "", label: "Classroom", due: day(14), checklist: [] },
      { id: id(), title: "Update the reading corner", notes: "", label: "Classroom", due: "", checklist: [] } ] },
    { id: "c2", name: "Doing", cards: [
      { id: id(), title: "Write winter newsletter", notes: "", label: "Families", due: day(2), checklist: [{ t: "Photos", done: true }, { t: "Dates", done: false }] },
      { id: id(), title: "Progress reports", notes: "", label: "IEP", due: day(4), checklist: [] } ] },
    { id: "c3", name: "Done", cards: [
      { id: id(), title: "Parent conference sign-ups", notes: "", label: "Families", due: day(-3), checklist: [] },
      { id: id(), title: "Set up math centers", notes: "", label: "Classroom", due: day(-6), checklist: [] } ] },
  ] }] },
  invoice: { me: { name: "Alex Rivera Tutoring", addr: "1420 Maple Ave, Boulder, CO", email: "alex@example.com", phone: "(303) 555-0101", currency: "USD" }, next: 1046, invoices: [
    { id: id(), num: "1045", date: day(-3), due: day(11), client: "The Kim Family", clientAddr: "1418 Maple Ave", lines: [{ d: "Reading tutoring (4 sessions)", qty: 4, price: 55 }], tax: 0, discount: 0, notes: "Thank you!", paid: false },
    { id: id(), num: "1044", date: day(-20), due: day(-6), client: "Patel Family", clientAddr: "900 Pine St", lines: [{ d: "Math tutoring (6 sessions)", qty: 6, price: 55 }], tax: 0, discount: 20, notes: "", paid: false },
    { id: id(), num: "1043", date: day(-35), due: day(-21), client: "The Kim Family", clientAddr: "1418 Maple Ave", lines: [{ d: "Reading tutoring (4 sessions)", qty: 4, price: 55 }], tax: 0, discount: 0, notes: "", paid: true } ] },
  "time-tracker": { projects: [{ name: "Lesson planning", color: "#2563eb", rate: 0 }, { name: "Grading", color: "#16a34a", rate: 0 }, { name: "Tutoring", color: "#f59e0b", rate: 55 }],
    entries: [[0, 7, 7.75, "Lesson planning", "Fractions unit"], [0, 15.5, 16.5, "Grading", "Spelling tests"], [-1, 16, 17, "Tutoring", "Kim family"], [-2, 7, 8, "Lesson planning", "Reading groups"], [-3, 15.5, 17, "Grading", "Book reports"], [-4, 16, 17, "Tutoring", "Patel family"]]
      .map(([o, s, e, project, task]) => ({ id: id(), project, task, start: at(o as number, Math.floor(s as number), ((s as number) % 1) * 60), end: at(o as number, Math.floor(e as number), ((e as number) % 1) * 60) })) },
  "mind-map": { active: "m1", maps: [{ id: "m1", name: "Science fair", nodes: [
    { id: "r", text: "Science fair", x: 0, y: 0, parent: null, color: "#4f46e5" },
    { id: "a", text: "Projects", x: -190, y: -110, parent: "r", color: "#16a34a" }, { id: "a1", text: "Volcanoes", x: -320, y: -180, parent: "a", color: "#16a34a" }, { id: "a2", text: "Plant growth", x: -330, y: -60, parent: "a", color: "#16a34a" },
    { id: "b", text: "Judges", x: 200, y: -110, parent: "r", color: "#f59e0b" }, { id: "b1", text: "PTA volunteers", x: 330, y: -170, parent: "b", color: "#f59e0b" },
    { id: "c", text: "Schedule", x: -170, y: 140, parent: "r", color: "#db2777" }, { id: "c1", text: "Set up Friday", x: -300, y: 210, parent: "c", color: "#db2777" },
    { id: "d", text: "Supplies", x: 190, y: 140, parent: "r", color: "#0891b2" }, { id: "d1", text: "Tri-fold boards", x: 320, y: 210, parent: "d", color: "#0891b2" },
  ] }] },
  citations: { style: "apa", sources: [
    { id: id(), kind: "book", authors: "Robert Pondiscio", title: "How the Other Half Learns", container: "", publisher: "Avery", city: "New York", date: "2019", accessed: "", url: "", volume: "", issue: "", pages: "", edition: "" },
    { id: id(), kind: "article", authors: "Natalie Wexler", title: "Why American students haven't gotten better at reading in 20 years", container: "MIT Technology Review", publisher: "", city: "", date: "2019-04-13", accessed: "", url: "https://www.technologyreview.com", volume: "", issue: "", pages: "", edition: "" },
    { id: id(), kind: "website", authors: "{National Center for Learning Disabilities}", title: "The State of Learning Disabilities", container: "NCLD", publisher: "", city: "", date: "2017", accessed: day(-2), url: "https://www.ncld.org", volume: "", issue: "", pages: "", edition: "" },
  ] },
  "study-planner": { plans: [
    { id: id(), title: "Biology unit test", subject: "Science", kind: "test", due: day(6), sessions: 4, minutes: 30, created: day(-2), done: [day(-1)] },
    { id: id(), title: "History essay", subject: "Social studies", kind: "assignment", due: day(10), sessions: 5, minutes: 40, created: day(-3), done: [day(-2), day(-1)] },
    { id: id(), title: "Spanish vocab quiz", subject: "Spanish", kind: "test", due: day(3), sessions: 3, minutes: 20, created: day(-1), done: [] } ] },
  poll: { polls: [{ id: id(), q: "Where should we go for the field trip?", choices: ["Science museum", "Zoo", "Planetarium"], votes: [11, 7, 5], hidden: false, date: day(0) },
    { id: id(), q: "Which book should we read next?", choices: ["Wonder", "The Wild Robot", "Holes"], votes: [9, 12, 4], hidden: false, date: day(-2) }] },
  retro: { retros: [{ id: id(), title: "Fall semester retro", date: day(-1), actions: ["Start reading groups 5 minutes earlier", "Share the behavior chart with families"],
    cards: [[0, "Reading groups are working", 4], [0, "Kids love the new class jobs", 3], [1, "Transitions after lunch", 5], [1, "Too many copies", 2], [2, "Try a visual timer", 4], [2, "Weekly parent email", 3]].map(([col, text, votes]) => ({ id: id(), col, text, votes })) }] },
  minutes: { list: [{ id: id(), title: "Grade-level team meeting", date: day(-1), attendees: "Alex, Dana, Marcus, Priya", notes: "Reviewed reading data and planned the testing window.",
    decisions: ["Regroup reading groups after break", "Use the shared testing calendar"], actions: [
      { id: id(), task: "Send accommodations lists", owner: "Alex", due: day(2), done: false }, { id: id(), task: "Book the library for testing", owner: "Priya", due: day(4), done: true }, { id: id(), task: "Pull new fluency probes", owner: "Dana", due: day(5), done: false } ] }] },
  agenda: { agendas: [{ id: id(), title: "IEP meeting: Noah Garcia", goal: "Agree on next year's goals and services", date: day(5), items: [
    { id: id(), topic: "Welcome and introductions", minutes: 5, owner: "Alex", notes: "" }, { id: id(), topic: "Present levels", minutes: 15, owner: "Alex", notes: "" },
    { id: id(), topic: "Speech update", minutes: 10, owner: "Dana", notes: "" }, { id: id(), topic: "Goals and services", minutes: 20, owner: "Team", notes: "" }, { id: id(), topic: "Questions from family", minutes: 10, owner: "Garcia family", notes: "" } ] }] },
  gpa: { sems: [{ id: "s1", name: "Fall", classes: [["English 10", 1, "A", "honors"], ["Algebra II", 1, "B+", "regular"], ["Biology", 1, "A-", "ap"], ["World History", 1, "A", "regular"], ["Spanish II", 1, "B", "regular"]].map(([name, credits, grade, level]) => ({ id: id(), name, credits, grade, level })) },
    { id: "s2", name: "Spring", classes: [["English 10", 1, "A-", "honors"], ["Algebra II", 1, "A-", "regular"], ["Chemistry", 1, "B+", "regular"]].map(([name, credits, grade, level]) => ({ id: id(), name, credits, grade, level })) }] },
  "final-grade": { current: 86.4, weight: 25, target: 90, useCats: false, cats: [] },
  flashcards: { log: Object.fromEntries(days(0, -1, -2, -4).map((d, i) => [d, [18, 12, 20, 9][i]])), decks: [
    { id: id(), name: "Spanish: food", color: "#f59e0b", cards: [["la manzana", "apple"], ["el pan", "bread"], ["la leche", "milk"], ["el queso", "cheese"], ["el pollo", "chicken"]].map(([front, back], i) => ({ id: id(), front, back, box: i % 3 + 1, due: day(i - 2) })) },
    { id: id(), name: "Biology: cells", color: "#16a34a", cards: [["Mitochondria", "Makes energy for the cell"], ["Nucleus", "Holds the DNA"], ["Ribosome", "Makes proteins"]].map(([front, back], i) => ({ id: id(), front, back, box: 1 + i, due: day(i) })) },
    { id: id(), name: "State capitals", color: "#2563eb", cards: [["Colorado", "Denver"], ["Texas", "Austin"], ["New York", "Albany"], ["California", "Sacramento"]].map(([front, back], i) => ({ id: id(), front, back, box: 2, due: day(i + 1) })) } ] },
  vocab: { words: [["persevere", "verb", "To keep trying even when it's hard", "She persevered until she solved the puzzle.", "persist", 4, 1], ["enormous", "adjective", "Very, very big", "An enormous whale swam by.", "huge", 5, 0], ["reluctant", "adjective", "Not wanting to do something", "Leo was reluctant to jump in the pool.", "hesitant", 2, 2], ["observe", "verb", "To watch carefully", "We observed the caterpillar every day.", "notice", 3, 1]]
    .map(([word, pos, meaning, example, synonym, right, wrong]) => ({ id: id(), word, pos, meaning, example, synonym, right, wrong })) },
  habits: { habits: [["Read 20 minutes", "📖", "#7c3aed", [0, 1, 2, 3, 4, 5, 6], [0, -1, -2, -3, -5, -6, -7, -8]], ["Drink 8 glasses", "💧", "#0ea5e9", [0, 1, 2, 3, 4, 5, 6], [0, -1, -3, -4, -5, -7]], ["Walk", "🚶", "#16a34a", [1, 2, 3, 4, 5], [-1, -2, -3, -6, -7]], ["Stretch", "🧘", "#f59e0b", [0, 2, 4, 6], [0, -2, -4]]]
    .map(([name, emoji, color, ds, log]) => ({ id: id(), name, emoji, color, days: ds, log: (log as number[]).map(day) })) },
  goals: { goals: [
    { id: id(), title: "Run a spring 10K", why: "Feel strong and sleep better", due: day(110), color: "#16a34a", krs: [{ id: id(), title: "Longest run", start: 3, target: 10, current: 6.5, unit: "km" }, { id: id(), title: "Runs per week", start: 1, target: 3, current: 3, unit: "runs" }] },
    { id: id(), title: "Save for the beach trip", why: "Family vacation in June", due: day(180), color: "#0ea5e9", krs: [{ id: id(), title: "Saved", start: 0, target: 3000, current: 1250, unit: "$" }] },
    { id: id(), title: "Finish my reading list", why: "", due: day(20), color: "#7c3aed", krs: [{ id: id(), title: "Books read", start: 0, target: 20, current: 17, unit: "books" }] } ] },
  journal: { entries: [
    { id: id(), date: day(0), prompt: "What made you smile today?", text: "Leo read a whole chapter book by himself tonight. He was so proud.", mood: 5 },
    { id: id(), date: day(-1), prompt: "What's one thing you'd do differently?", text: "Start the morning with ten quiet minutes before checking my phone.", mood: 3 },
    { id: id(), date: day(-3), prompt: "Who helped you this week?", text: "Dana covered my recess duty when Maya was sick.", mood: 4 } ] },
  mood: { entries: [0, -1, -2, -3, -4, -5, -6, -7].map((o, i) => ({ id: id(), date: day(o), time: "20:30", mood: [4, 3, 5, 3, 4, 2, 4, 5][i], tags: [["family"], ["work"], ["exercise"], ["tired"], ["friends"], ["stress"], ["outdoors"], ["rest"]][i], note: "" })) },
  "reading-log": { goal: 600, reader: "Maya", books: [
    { id: "bk1", title: "Wings of Fire", author: "Tui T. Sutherland", status: "reading", rating: 0, color: "#ea580c", finished: "" },
    { id: "bk2", title: "The Wild Robot", author: "Peter Brown", status: "done", rating: 5, color: "#16a34a", finished: day(-8) },
    { id: "bk3", title: "Wonder", author: "R. J. Palacio", status: "done", rating: 5, color: "#2563eb", finished: day(-25) },
    { id: "bk4", title: "Front Desk", author: "Kelly Yang", status: "want", rating: 0, color: "#db2777", finished: "" } ],
    reads: [0, -1, -2, -3, -4, -6, -7, -8].map((o, i) => ({ id: id(), day: day(o), minutes: [25, 30, 20, 35, 15, 30, 40, 20][i], pages: [18, 22, 14, 26, 10, 21, 30, 15][i], bookId: o > -5 ? "bk1" : "bk2" })) },
  matrix: { items: [["Finish progress reports", "do", false], ["Reply to Mrs. Thompson", "do", false], ["Plan next unit", "plan", false], ["Exercise 3x a week", "plan", false], ["Book the field trip bus", "delegate", false], ["Laminate center cards", "delegate", true], ["Reorganize the closet", "drop", false]]
    .map(([t, q, done]) => ({ id: id(), t, q, done })) },
  split: { active: "g1", groups: [{ id: "g1", name: "Lake cabin weekend", people: ["Alex", "Jordan", "Sarah", "David"], expenses: [
    { id: id(), what: "Cabin rental", amount: 640, paidBy: "Alex", split: ["Alex", "Jordan", "Sarah", "David"] }, { id: id(), what: "Groceries", amount: 186.4, paidBy: "Sarah", split: ["Alex", "Jordan", "Sarah", "David"] },
    { id: id(), what: "Gas", amount: 72, paidBy: "David", split: ["Alex", "Jordan", "Sarah", "David"] }, { id: id(), what: "Kayak rental", amount: 90, paidBy: "Jordan", split: ["Jordan", "Sarah"] } ] }] },
  meds: { meds: [
    { id: "md1", name: "Vitamin D", dose: "2,000 IU", times: ["08:00"], withFood: true, left: 48, perDose: 1, notes: "", who: "Alex" },
    { id: "md2", name: "Allergy (cetirizine)", dose: "10 mg", times: ["21:00"], withFood: false, left: 9, perDose: 1, notes: "Running low", who: "Alex" },
    { id: "md3", name: "Albuterol inhaler", dose: "2 puffs", times: ["07:30"], withFood: false, left: "", perDose: 2, notes: "Before recess", who: "Leo" } ],
    taken: { [day(0)]: ["md1@08:00"], [day(-1)]: ["md1@08:00", "md2@21:00", "md3@07:30"] } },
  appointments: { visits: [
    { id: id(), date: day(3), time: "09:30", who: "Leo", doctor: "Bright Smiles Dental", reason: "Cleaning", questions: [{ q: "Does he need sealants?", a: "" }], notes: "", followUp: "" },
    { id: id(), date: day(12), time: "14:00", who: "Alex", doctor: "Dr. Chen", reason: "Annual physical", questions: [{ q: "Ask about the knee", a: "" }, { q: "Flu shot?", a: "" }], notes: "", followUp: "" },
    { id: id(), date: day(-20), time: "10:00", who: "Maya", doctor: "Dr. Patel", reason: "Well-child visit", questions: [], notes: "All good, growing well.", followUp: "Next year" } ] },
  worry: { time: "17:00", worries: [
    { id: id(), date: day(0), text: "Progress reports aren't done", status: "act", step: "Do two tonight after dinner" },
    { id: id(), date: day(0), text: "What if the trip gets rained out?", status: "letgo", step: "" },
    { id: id(), date: day(-1), text: "Leo's dentist visit", status: "parked", step: "" } ] },
  thoughts: { records: [{ id: id(), date: day(-1), situation: "Principal asked to talk after school", thought: "I'm in trouble", feelings: "Anxious", before: 7, traps: ["Jumping to conclusions"], forT: "She sounded serious", against: "My observation went well; she often checks in", balanced: "It's probably a normal check-in", after: 3 }] },
  countdowns: { list: [["Winter break", 10, "❄️", "#0ea5e9"], ["Denver trip", 14, "✈️", "#2563eb"], ["Maya's birthday", 23, "🎂", "#db2777"], ["Spring 10K", 110, "🏃", "#16a34a"]].map(([name, o, emoji, color]) => ({ id: id(), name, date: day(o as number), time: "", emoji, color })) },
  challenges: { list: [
    { id: id(), name: "30-day squat challenge", unit: "squats", start: 20, step: 5, restEvery: 4, startDate: day(-11), done: [1, 2, 3, 5, 6, 7, 9, 10, 11], emoji: "🏋️" },
    { id: id(), name: "Plank a day", unit: "seconds", start: 20, step: 5, restEvery: 7, startDate: day(-6), done: [1, 2, 3, 4, 5, 6], emoji: "⏱️" } ] },
  lifts: { exercises: ["Squat", "Bench press", "Deadlift", "Overhead press", "Barbell row", "Pull-ups"],
    sets: [[-1, "Squat", 135, 8], [-1, "Squat", 145, 6], [-3, "Bench press", 105, 8], [-3, "Bench press", 105, 7], [-5, "Deadlift", 185, 5], [-8, "Squat", 135, 8], [-10, "Bench press", 100, 8], [-12, "Deadlift", 175, 5]].map(([o, ex, lb, reps]) => ({ id: id(), date: day(o as number), ex, lb, reps })) },
  gratitude: { days: { [day(0)]: ["Leo's big reading win", "A sunny walk at lunch", "Jordan made dinner"], [day(-1)]: ["Coffee with Dana", "A quiet morning"], [day(-2)]: ["Maya's first goal"] } },
  kindness: { acts: [["Left a thank-you note for the custodian", "Alex", 0], ["Helped a neighbor carry groceries", "Maya", -1], ["Shared his snack with a friend", "Leo", -2]].map(([text, who, o]) => ({ id: id(), date: day(o as number), text, who })) },
  "calm-corner": { checkins: [[0, "10:15", 2, "Liam"], [0, "13:40", 3, "Elijah"], [-1, "09:50", 1, "Ava"], [-1, "14:05", 2, "Liam"]].map(([o, time, zone, name]) => ({ date: day(o as number), time, zone, name })) },
  spelling: { tricky: { necessary: 3, because: 2, friend: 2 }, tests: [{ day: day(-1), list: "sp1", score: 9, total: 10 }, { day: day(-8), list: "sp1", score: 7, total: 10 }], lists: [
    { id: "sp1", name: "Week 14: long a", words: ["train", "plate", "great", "eight", "weigh", "chain", "stay", "break", "neighbor", "afraid"].map((w) => ({ w, s: "" })) },
    { id: "sp2", name: "Tricky words", words: ["because", "friend", "necessary", "Wednesday", "said"].map((w) => ({ w, s: "" })) } ] },
  typing: { level: "medium", misses: { b: 4, y: 3, p: 2 }, history: [0, -1, -2, -4, -6, -8].map((o, i) => ({ day: day(o), wpm: [42, 40, 39, 36, 35, 31][i], acc: [96, 95, 95, 93, 94, 91][i] })) },
  pomodoro: { work: 25, short: 5, long: 15, every: 4, current: "t1", log: Object.fromEntries(days(0, -1, -2, -3).map((d, i) => [d, [3, 5, 4, 2][i]])), tasks: [
    { id: "t1", title: "Write progress reports", est: 4, done: 2, finished: false }, { id: id(), title: "Plan fractions unit", est: 3, done: 3, finished: true }, { id: id(), title: "Reply to parent emails", est: 1, done: 0, finished: false } ] },
  "med-card": { people: [{ id: id(), name: "Leo Rivera", dob: "2019-04-03", blood: "O+", allergies: "Peanuts (severe)", conditions: "Mild asthma", meds: "Albuterol as needed", contact1: "Alex (303) 555-0101", contact2: "Jordan (303) 555-0102", doctor: "Dr. Patel (303) 555-0142", insurance: "Blue Cross PPO", notes: "EpiPen in backpack" }] },
  essay: { list: [{ id: id(), title: "Should school start later?", type: "Argument", hook: "Most teenagers are asleep on their feet at 7:30 AM.", thesis: "Schools should start after 8:30 so students can learn while they're awake.", counter: "Later starts make after-school jobs and sports harder.", conclusion: "A later bell is a small change with a big payoff.", updated: day(-1),
    body: [{ id: id(), point: "Teens' sleep clocks shift later", evidence: "The AAP recommends start times of 8:30 or later.", explain: "Early starts fight biology." }, { id: id(), point: "Grades and attendance improve", evidence: "Districts that moved later saw fewer tardies.", explain: "Rested students show up." }] }] },
  decision: { question: "Which car should we buy?", options: ["Honda CR-V", "Toyota RAV4", "Subaru Forester"], criteria: [{ name: "Price", weight: 3 }, { name: "Safety", weight: 5 }, { name: "Cargo space", weight: 2 }, { name: "Gas mileage", weight: 4 }],
    scores: { "Honda CR-V|Price": 4, "Honda CR-V|Safety": 5, "Honda CR-V|Cargo space": 4, "Honda CR-V|Gas mileage": 4, "Toyota RAV4|Price": 4, "Toyota RAV4|Safety": 5, "Toyota RAV4|Cargo space": 3, "Toyota RAV4|Gas mileage": 5, "Subaru Forester|Price": 3, "Subaru Forester|Safety": 5, "Subaru Forester|Cargo space": 5, "Subaru Forester|Gas mileage": 3 } },
  "find-time": { days: ["Mon", "Tue", "Wed", "Thu", "Fri"], from: 8, to: 17, people: [{ name: "Me", free: ["Mon 15", "Tue 15", "Wed 10", "Thu 15", "Fri 13", "Tue 8", "Thu 8"] }, { name: "Dana", free: ["Tue 15", "Wed 10", "Thu 15", "Tue 8"] }, { name: "Marcus", free: ["Mon 15", "Thu 15", "Fri 13", "Thu 8"] }] },
  "step-challenge": { name: "December step challenge", start: day(-6), end: day(7), people: [{ id: "p1", name: "Alex", team: "Teachers" }, { id: "p2", name: "Dana", team: "Teachers" }, { id: "p3", name: "Marcus", team: "Staff" }, { id: "p4", name: "Priya", team: "Staff" }],
    log: Object.fromEntries(["p1", "p2", "p3", "p4"].flatMap((p, k) => [0, -1, -2, -3, -4, -5].map((o, i) => [`${p}|${day(o)}`, 6000 + ((k * 7 + i * 3) % 9) * 850]))) },
  "math-facts": { ops: ["×"], max: 10, seconds: 60, stats: {}, history: [0, -1, -3, -5].map((o, i) => ({ day: day(o), right: [28, 25, 22, 19][i], total: [30, 28, 26, 24][i], ops: "×" })) },
  workouts: { routines: [], log: [0, -2, -4].map((o, i) => ({ id: id(), date: day(o), name: ["7-minute workout", "Core blast", "7-minute workout"][i], sec: [420, 600, 420][i] })) },
  meditate: { interval: 0, log: [0, -1, -2, -4, -5].map((o, i) => ({ date: day(o), min: [10, 5, 10, 15, 10][i] })) },
  breathe: { log: Object.fromEntries(days(0, -1, -2, -3).map((d, i) => [d, [3, 2, 4, 1][i]])) },
  "eye-break": { every: 20, breakSec: 20, log: Object.fromEntries(days(0, -1, -2).map((d, i) => [d, [6, 9, 7][i]])) },
  toothbrush: { kids: ["Maya", "Leo"], chart: Object.fromEntries(["Maya", "Leo"].flatMap((k) => [0, -1, -2, -3].map((o) => [`${day(o)}|${k}`, o ? ["AM", "PM"] : ["AM"]]))) },
  "self-care": { card: [], done: [0, 4, 7, 12], week: day(-2), mine: [], bingos: 0 },
  icebreakers: { mine: ["What's the best snack of all time?"], used: [] },
  affirmations: { mine: [], favs: ["I can do hard things."], deck: "adult" },
  intervals: { mine: [], log: [-1, -3].map((o) => ({ date: day(o), sec: 1200 })) },
  "couch-5k": { done: ["w1d1", "w1d2", "w1d3", "w2d1", "w2d2"] },
  standup: { teams: [{ id: "t", name: "Grade 4 team", people: ["Alex", "Dana", "Marcus", "Priya", "Tom"] }], sec: 60 },
  scoreboard: { a: "Tigers", b: "Hawks", ca: "#ea580c", cb: "#2563eb", sa: 24, sb: 21, fa: 2, fb: 3, period: 3, clockSec: 312 },
  "meeting-cost": { people: [{ role: "Teachers", count: 6, rate: 38 }, { role: "Administrators", count: 2, rate: 62 }], salary: false },
};

// ── Arise Mail ──
const isoAt = (offset: number, h: number, m = 0) => new Date(at(offset, h, m)).toISOString();
const mail = (o: number, h: number, from: [string, string], subject: string, snippet: string, extra: Record<string, unknown> = {}) => ({
  id: id(), thread: id(), folder: "inbox", from: { name: from[0], email: from[1] }, to: ["alex.rivera@arisetodo.com"], cc: [], subject, snippet, at: isoAt(o, h),
  read: o < 0, starred: false, labels: [], files: 0, category: "primary", size: 4200, ...extra });
const MAIL_LIST = [
  mail(0, 7, ["Jenna Thompson", "jenna.t@example.com"], "Ava's reading at home", "Ava has been so excited about her new chapter book! Any tips for practicing fluency at home?", { read: false }),
  mail(0, 6, ["Tom Rivera", "trivera@maplegrove.example"], "Testing accommodations due Friday", "Please send your accommodations lists by Friday so we can plan rooms and proctors.", { starred: true, pinned: true, read: false }),
  mail(-1, 18, ["Dana Lee", "dlee@maplegrove.example"], "Speech schedule change", "Can we move Elijah's speech session to Tuesdays at 1:30? Let me know what works.", { account: "alex@gmail.example" }),
  mail(-1, 14, ["Maple Grove District", "news@maplegrove.example"], "Winter break reminders", "School will be closed Dec 21 to Jan 5. Here's what families need to know.", { category: "updates" }),
  mail(-1, 9, ["Sarah Kim", "sarah@example.com"], "Carpool next week?", "Hi! Want to swap Wednesdays and Fridays next week? Ella has an early dentist appointment.", { account: "alex@gmail.example" }),
  mail(-2, 16, ["Scholastic Book Clubs", "orders@scholastic.example"], "Your class order has shipped", "Good news! Order #448812 is on its way and should arrive Thursday.", { category: "updates", files: 1 }),
  mail(-2, 11, ["Target", "deals@target.example"], "Up to 40% off holiday decor", "Deck the halls for less. Plus, free shipping on orders over $35.", { category: "promotions" }),
  mail(-3, 19, ["Coach Mike", "coachmike@example.com"], "Soccer: end-of-season party", "We'll celebrate Saturday at 3 at Westside Park. Bring a snack to share!"),
  mail(-4, 8, ["Priya Shah", "pshah@maplegrove.example"], "Re: Liam's reevaluation", "Thanks, Alex. I've finished the cognitive testing and will send the draft report Monday.", { labels: ["IEP"] }),
];
const MAIL = {
  "GET /api/mail": { ready: true, domain: "arisetodo.com", address: "alex.rivera@arisetodo.com", accountEmail: "alex@example.com", admin: false, list: MAIL_LIST,
    settings: { ...DEFAULT_SETTINGS, name: "Alex Rivera", accounts: ["alex@gmail.example"], labels: [{ id: "IEP", name: "IEP", color: "#7c3aed" }, { id: "Families", name: "Families", color: "#16a34a" }] } },
  "GET /api/mail/accounts": { accounts: [], microsoft: false },
};

// ── Arise Classroom ──
const CLASSROOM = {
  "GET /api/classroom/courses": { courses: [
    { id: "c1", name: "4th Grade Reading", section: "Period 2", color: "#4f46e5", code: "RDG-4821", students: 24, assignments: 18, toGrade: 7, next: { title: "Book report: final draft", due: isoAt(2, 23, 59) }, updatedAt: isoAt(0, 8) },
    { id: "c2", name: "Math Intervention", section: "Small group", color: "#16a34a", code: "MTH-1193", students: 8, assignments: 12, toGrade: 2, next: { title: "Fractions exit ticket", due: isoAt(1, 15) }, updatedAt: isoAt(-1, 15) },
    { id: "c3", name: "Writing Workshop", section: "Period 5", color: "#ea580c", code: "WRT-5530", students: 22, assignments: 9, toGrade: 0, next: { title: "Personal narrative: opening", due: isoAt(5, 23, 59) }, updatedAt: isoAt(-2, 10) },
  ] },
};

// ── Arise Sign ──
const rcp = (name: string, email: string, status: string, order: number, extra: Record<string, unknown> = {}) => ({ id: id(), name, email, role: "signer", order, status, ...extra });
const env = (title: string, status: string, o: number, recipients: unknown[], extra: Record<string, unknown> = {}) => ({
  id: id(), ownerId: 4242, senderName: "Alex Rivera", senderEmail: "alex@example.com", title, message: "", status, createdAt: isoAt(o - 1, 9), updatedAt: isoAt(o, 10),
  ...(status !== "draft" ? { sentAt: isoAt(o, 10) } : {}), sequential: false, reminderDays: 3, expireDays: 30, docName: `${title}.pdf`, docType: "pdf", docHash: "", pages: [{ w: 612, h: 792 }],
  recipients, fields: [], audit: [], links: {}, ...extra });
const SIGN = {
  "GET /api/sign/envelopes": { me: { name: "Alex Rivera", email: "alex@example.com" }, inbox: [
    { id: id(), title: "Field trip permission: Science Museum", sender: "Maple Grove Elementary", status: "sent", line: "Waiting for you", at: isoAt(0, 8), url: "#", yourTurn: true } ],
    envelopes: [
      env("Field trip permission slip", "sent", -1, [rcp("Jenna Thompson", "jenna.t@example.com", "signed", 1, { signedAt: isoAt(0, 7) }), rcp("Luis Garcia", "luis@example.com", "viewed", 2), rcp("Wei Chen", "wei@example.com", "sent", 3)]),
      env("Tutoring agreement: Kim family", "completed", -4, [rcp("Sarah Kim", "sarah@example.com", "signed", 1, { signedAt: isoAt(-3, 20) })], { completedAt: isoAt(-3, 20) }),
      env("Classroom volunteer form", "sent", -2, [rcp("Ana Martinez", "ana@example.com", "sent", 1), rcp("Grace Wilson", "grace@example.com", "signed", 2, { signedAt: isoAt(-1, 18) })]),
      env("Lease renewal", "completed", -9, [rcp("Jordan Rivera", "jordan@example.com", "signed", 1, { signedAt: isoAt(-8, 12) }), rcp("Maple Properties", "leasing@maple.example", "signed", 2, { signedAt: isoAt(-7, 9) })], { completedAt: isoAt(-7, 9) }),
      env("Media release form", "draft", 0, []),
    ] },
};

// ── Arise Sites ──
const SITES = {
  "GET /api/sites/mine": { url: "https://arisetodo.com/s/alex-tutoring", linksUrl: "https://arisetodo.com/s/alex-tutoring/links", waiting: 2, problems: [], site: {
    ...emptySite(), published: true, slug: "alex-tutoring", template: SITE_TEMPLATES[0].id, accent: "#4f46e5", name: "Alex Rivera Tutoring", tagline: "Reading and math help for grades K-6",
    about: "I'm a special education teacher with 12 years of experience helping kids love reading and feel confident in math. Sessions are in person in Boulder or online.",
    email: "alex@example.com", phone: "(303) 555-0101", address: "Boulder, CO",
    links: [{ id: "l1", label: "Instagram", url: "https://instagram.com/example" }, { id: "l2", label: "Reviews", url: "https://example.com/reviews" }],
    items: [
      { id: "i1", kind: "book", name: "Reading session", text: "One-on-one reading help: phonics, fluency and comprehension.", price: 55, priceNote: "", minutes: 50, image: "" },
      { id: "i2", kind: "book", name: "Math session", text: "Number sense, facts and problem solving.", price: 55, priceNote: "", minutes: 50, image: "" },
      { id: "i3", kind: "book", name: "Free consultation", text: "A 20-minute call to talk about your child's needs.", price: 0, priceNote: "", minutes: 20, image: "" } ] } },
  "GET /api/sites/mine/inbox": { entries: [
    { id: id(), at: isoAt(0, 7), kind: "booking", status: "new", name: "Priya Patel", email: "priya@example.com", phone: "(303) 555-0177", message: "Owen is in 2nd grade and struggling with reading.", itemId: "i1", itemName: "Reading session", date: day(3), time: "16:00", minutes: 50, total: 55 },
    { id: id(), at: isoAt(-1, 19), kind: "message", status: "new", name: "Mark Lewis", email: "mark@example.com", phone: "", message: "Do you offer summer sessions?" } ] },
};

// ── Arise Notes / Notetaker ──
const notesAcct = newAccount(4242, Date.now());
const NOTES = {
  "GET /api/notes/me": {
    user: { id: 4242, name: "Alex Rivera", role: "teacher", teacher: true, admin: false, workHub: true, email: true },
    plan: "plus", planName: "Plus", usage: { ...usageView({ ...notesAcct, used: 214 } as typeof notesAcct, { ...notesAcct, used: 214 } as typeof notesAcct, "plus") }, settings: NOTES_DEFAULTS,
    features: { speakers: true, iep: true, parent: true, study: true, ask: true, family: true }, templates: NOTES_TEMPLATES.map((t) => ({ id: t.id, label: t.label, emoji: t.emoji, blurb: t.blurb, allowed: true })),
    services: { speech: true, speakers: true, ai: true }, limits: { pieceSecs: 300, pieceBytes: 24 * 1024 * 1024, maxSecs: 7200, memoSecs: 120 }, family: null },
  "GET /api/notes": { notes: [
    ["Noah Garcia: annual IEP meeting", "general", 2840, -1, "Agreed on new reading and math goals; speech moves to Tuesdays.", 5],
    ["Grade-level team meeting", "general", 1920, -2, "Regroup reading groups after break; accommodations lists due Friday.", 3],
    ["Parent conference: Thompson family", "general", 1210, -4, "Ava is reading at level M; practice fluency 10 minutes a night.", 2],
    ["PD: Science of Reading, session 3", "lecture", 3560, -7, "Phonemic awareness drills and decodable text routines.", 1],
  ].map(([title, template, secs, o, gist, actions]) => ({ id: id(), title, template, source: "record", status: "done", durationSecs: secs, createdAt: isoAt(o as number, 15), folder: "", tags: [], familyShared: false, mine: true, gist, actions, minutes: Math.ceil((secs as number) / 60) })) },
};

// ── Docs, Sheets, Slides, Design ──
const doc = (kind: string, name: string, o: number, extra: Record<string, unknown> = {}) => ({ id: id(), kind, name, createdAt: isoAt(o - 3, 9), updatedAt: isoAt(o, 14), size: 18000, ...extra });
const DOCS = {
  "GET /api/docs": { docs: [
    doc("doc", "Winter newsletter", 0, { starred: true }), doc("doc", "Noah: present levels draft", -1), doc("doc", "Field trip letter to families", -3), doc("doc", "Sub plans: Friday", -6),
    doc("sheet", "Reading fluency tracker", 0, { starred: true }), doc("sheet", "Classroom budget 2026", -2), doc("sheet", "Book club sign-ups", -5),
    doc("slides", "Back to school night", -4), doc("slides", "Fractions mini-lesson", -1, { starred: true }), doc("slides", "Science fair kickoff", -8),
    doc("design", "Read-a-thon poster", -2), doc("design", "Classroom jobs chart", -5), doc("design", "Instagram post: book fair", -9),
  ] },
  "GET /api/docs-folders": { folders: [{ id: "f1", name: "IEP" }, { id: "f2", name: "Families" }] },
};

// ── Google, Memories, Para Team ──
const OTHER = {
  "GET /api/google/status": { configured: true, connected: true, email: "alex.rivera@gmail.example", features: ["docs", "calendar", "classroom"] },
  "GET /api/memories": { vault: { photos: [], albums: [], people: [], updatedAt: "" }, space: { kind: "family", name: "Rivera family", members: [{ id: 4242, name: "Alex" }, { id: 4243, name: "Jordan" }], owner: true }, usedBytes: 0, limitBytes: 50 * 1024 ** 3, me: 4242 },
  "GET /api/para-teams": [],
};

// ── WorkHub class records (Gradebook, Attendance, Behavior, Hall passes, Student wall) ──
const KIDS = ["Ava Thompson", "Noah Garcia", "Liam Chen", "Sofia Martinez", "Elijah Brooks", "Mia Johnson", "Lucas Nguyen", "Harper Wilson"].map((name, i) => ({ id: 101 + i, name }));
const short = (n: string) => `${n.split(" ")[0]} ${n.split(" ")[1][0]}.`;
const book = emptyGradebook();
book.assignments = [["Spelling test 12", "tests", 20, -1], ["Fractions exit ticket", "classwork", 10, -2], ["Reading log week 14", "homework", 10, -3], ["Book report", "tests", 50, -6], ["Area model practice", "classwork", 15, -8]]
  .map(([title, categoryId, points, o]) => ({ id: id(), title: title as string, categoryId: categoryId as string, points: points as number, due: day(o as number), published: true, createdAt: isoAt((o as number) - 5, 8) }));
for (const k of KIDS) book.scores[String(k.id)] = Object.fromEntries(book.assignments.map((a, j) => [a.id, (k.id + j) % 9 === 0 ? { missing: true } : { score: Math.round(a.points * (0.64 + (((k.id * 7) + j * 5) % 10) * 0.037)) }]));
const RECORDS = {
  "GET /api/records/setup": { share: { parents: {}, staff: {} }, students: KIDS, links: {} },
  "GET /api/records/grades": { book, students: KIDS },
  "GET /api/records/attendance": { day: day(0), today: day(0), marks: Object.fromEntries(KIDS.map((k, i) => [String(k.id), { status: i === 3 ? "absent" : i === 6 ? "tardy" : "present", ...(i === 6 ? { minutesLate: 7 } : {}) }])),
    students: KIDS.map((k, i) => ({ ...k, present: 58 - (i % 4), tardy: i % 3, absent: i === 3 ? 4 : i % 2, excused: i === 5 ? 1 : 0, days: 60, rate: Math.round((1 - (i === 3 ? 4 : i % 2) / 60) * 1000) / 10, last: [] })) },
  "GET /api/behavior/class": { settings: behaviorDefaults(), serverNow: Date.now(),
    students: KIDS.map((k, i) => ({ id: k.id, name: k.name, short: short(k.name), all: [42, 31, 18, 37, 25, 40, 22, 35][i], week: [8, 5, 2, 7, 4, 9, 3, 6][i], today: [3, 1, -1, 2, 1, 2, 0, 1][i], pos: [44, 33, 24, 38, 27, 41, 25, 36][i], neg: [2, 2, 6, 1, 2, 1, 3, 1][i] })),
    recent: [[101, 2, "On task", 0], [105, 1, "Kindness", 0], [103, -1, "Off task", 0], [104, 2, "Participation", -1], [106, 1, "Teamwork", -1]].map(([studentId, points, label, o]) => ({ id: id(), studentId, points, label, note: "", share: false, at: isoAt(o as number, 10) })),
    passes: [{ id: id(), studentId: 102, place: "restroom", status: "out", limit: 5, askedAt: new Date(Date.now() - 180_000).toISOString(), outAt: new Date(Date.now() - 180_000).toISOString(), backAt: null }, { id: id(), studentId: 105, place: "nurse", status: "back", limit: 10, askedAt: isoAt(0, 9, 30), outAt: isoAt(0, 9, 31), backAt: isoAt(0, 9, 44) }] },
  "GET /api/records/wall": { students: KIDS, inbox: [], posts: [
    { id: id(), teacherId: 4242, kind: "post", title: "Science fair is next Friday!", body: "Projects come home this week. Boards are due Thursday morning. Families are welcome from 1 to 3 PM.", audience: { kind: "class" }, photos: [], pinned: true, createdAt: isoAt(0, 7) },
    { id: id(), teacherId: 4242, kind: "post", title: "Reading log reminder", body: "Please read 20 minutes a night and sign the log. Thank you!", audience: { kind: "class" }, photos: [], pinned: false, createdAt: isoAt(-2, 15) },
  ] },
  "GET /api/google/calendar/events": { events: [] },
  "GET /api/google/classroom/assignments": { items: [], teacherClasses: [], studentClasses: [] },
};

// ── Weather, news, quizzes, forms, Accountability, Family Safety, Chat, class goals ──
const LIFE = {
  // Weather (Dec 30, 2026): snow from 5 PM, so Poster shows its heads-up, with hours, sunrise and sunset, UV and wind.
  "GET /api/lifehub/weather": { place: "Boulder, CO", unit: "F", current: { temp: 41, feels: 36, code: 2, wind: 8, humidity: 46, windDir: 315, isDay: true, time: `${day(0)}T13:00` },
    days: [[0, 71, 47, 28, 70, 1.2, 2], [1, 0, 52, 30, 0, 0, 0], [2, 3, 44, 27, 20, 0, 0], [3, 71, 35, 22, 70, 0.4, 3], [4, 1, 40, 24, 10, 0, 0], [5, 0, 49, 29, 0, 0, 0], [6, 2, 51, 31, 5, 0, 0]]
      .map(([o, code, high, low, rain, amount, snow]) => ({ date: day(o), code, high, low, rain, sunrise: "07:21", sunset: "16:46", uv: 2, windMax: 16, amount, snow })),
    hours: [[13, 2, 41, 5], [14, 2, 43, 5], [15, 3, 44, 10], [16, 3, 42, 30], [17, 71, 38, 60], [18, 73, 35, 80], [19, 73, 33, 80], [20, 71, 32, 70], [21, 71, 31, 50], [22, 3, 30, 30], [23, 3, 29, 20], [0, 3, 29, 10]]
      .map(([h, code, temp, rain]) => ({ time: `${day(h < 13 ? 1 : 0)}T${String(h).padStart(2, "0")}:00`, code, temp, rain })) },
  // News, Today in history and What's trending (Dec 15, 2026): taken with --date 2026-12-15 (capture.mjs), so the
  // history below is that day's. Headlines and outlets are made up; the history is real (Wikipedia, "On this day").
  "GET /api/arise-todo/news": { updatedAt: "2026-12-15T16:20:00.000Z", items: [
    ["City council approves new bike lanes for downtown streets", "Metro Daily", "16:12"],
    ["Snow expected along the Front Range this weekend", "Mile High News", "15:58"],
    ["Lawmakers reach a deal to keep national parks open through winter", "National Wire", "15:31"],
    ["Grocery prices level off for the second month in a row", "Market Watchers", "15:02"],
    ["New phone batteries promise two full days on one charge", "Tech Today", "14:40"],
    ["Schools add free after-school tutoring in January", "Denver Local", "14:05"],
    ["Underdogs win in overtime to reach the conference final", "Sports Desk", "13:20"],
    ["Doctors share five simple ways to sleep better this winter", "Health Weekly", "12:45"],
    ["Astronomers spot a comet that will be visible next month", "Science Now", "11:30"],
    ["Airports brace for a record holiday travel week", "National Wire", "09:10"],
  ].map(([title, source, t], i) => ({ title, source, link: `https://example.com/story-${i + 1}`, published: `2026-12-15T${t}:00.000Z` })) },
  "GET /api/lifehub/history": { month: 12, day: 15,
    selected: [
      [1791, "The Bill of Rights, the first ten amendments to the U.S. Constitution, is ratified.", "United States Bill of Rights"],
      [1965, "Gemini 6A and Gemini 7 carry out the first crewed space rendezvous.", "Gemini 6A"],
      [1970, "The Soviet probe Venera 7 lands on Venus, the first spacecraft to send data from another planet's surface.", "Venera 7"],
      [1939, "Gone with the Wind premieres in Atlanta.", "Gone with the Wind (film)"],
      [2001, "The Leaning Tower of Pisa reopens after eleven years of work to make it safe.", "Leaning Tower of Pisa"],
    ].map(([year, text, title]) => ({ year, text, title, url: `https://en.wikipedia.org/wiki/${String(title).replace(/ /g, "_")}`, image: "" })),
    events: [
      [2001, "The Leaning Tower of Pisa reopens after eleven years of work to make it safe.", "Leaning Tower of Pisa"],
      [1970, "Venera 7 lands on Venus.", "Venera 7"],
      [1965, "Gemini 6A and Gemini 7 meet in orbit.", "Gemini 6A"],
      [1964, "Canada's House of Commons approves the Maple Leaf flag.", "Flag of Canada"],
      [1939, "Gone with the Wind premieres in Atlanta.", "Gone with the Wind (film)"],
      [1890, "Sitting Bull is killed at the Standing Rock Reservation.", "Sitting Bull"],
      [1791, "The Bill of Rights is ratified.", "United States Bill of Rights"],
    ].map(([year, text, title]) => ({ year, text, title, url: `https://en.wikipedia.org/wiki/${String(title).replace(/ /g, "_")}`, image: "" })),
    births: [[1949, "Don Johnson, American actor", "Don Johnson"], [1933, "Tim Conway, American comedian", "Tim Conway"], [1832, "Gustave Eiffel, French engineer who built the Eiffel Tower", "Gustave Eiffel"]]
      .map(([year, text, title]) => ({ year, text, title, url: `https://en.wikipedia.org/wiki/${String(title).replace(/ /g, "_")}`, image: "" })),
    deaths: [[1966, "Walt Disney, American animator and film producer", "Walt Disney"], [1944, "Glenn Miller, American bandleader", "Glenn Miller"]]
      .map(([year, text, title]) => ({ year, text, title, url: `https://en.wikipedia.org/wiki/${String(title).replace(/ /g, "_")}`, image: "" })),
    holidays: [{ year: 0, text: "Bill of Rights Day (United States)", title: "Bill of Rights Day", url: "https://en.wikipedia.org/wiki/Bill_of_Rights_Day", image: "" }] },
  // Made up, like the headlines.
  "GET /api/lifehub/trending": { updatedAt: "2026-12-15T16:00:00.000Z",
    searches: [["Winter storm warning", "1M+"], ["Bowl game schedule", "500K+"], ["Holiday shipping deadline", "200K+"], ["Ugly sweater ideas", "100K+"], ["Hot cocoa recipe", "50K+"], ["Last day of school before break", "50K+"]]
      .map(([title, traffic], i) => ({ title, traffic, image: "", news: [{ title: `What to know about ${String(title).toLowerCase()}`, url: `https://example.com/trend-${i + 1}`, source: ["Metro Daily", "Sports Desk", "National Wire", "Style Desk", "Kitchen Notes", "Denver Local"][i] }] })),
    mostRead: [["Bill of Rights", 412000, "The first ten amendments to the United States Constitution."], ["Winter solstice", 288000, "The day with the shortest daylight of the year."], ["Gingerbread house", 151000, "A house-shaped treat made of gingerbread and icing."]]
      .map(([title, views, extract]) => ({ title, views, extract, url: `https://en.wikipedia.org/wiki/${String(title).replace(/ /g, "_")}`, image: "" })) },
  "GET /api/quizzes": { quizzes: [] },
  "GET /api/hub-forms": { forms: [] },
  "GET /api/google/drive/files": { files: [] },
  "GET /api/accountability": { me: 4242, spaces: [], tasks: [], checkins: [] },
  "GET /api/family-safety": { __status: 404, code: "NO_FAMILY", message: "Family Safety is for families: start or join one first." },
  "GET /api/team-chat/state": { me: { id: 4242, name: "Alex Rivera", status: "", presence: "auto" }, teams: [], chats: [], summaries: {}, muted: [], saved: [], activityUnread: 0, presence: {}, people: [] },
  "GET /api/team-chat/rtc/poll": { signals: [], now: Date.now() },
  "GET /api/class-goals": { state: emptyClassGoals() },
  // Cooked PT: a trainer who's set up, with no clients yet (its clients are real people's own accounts).
  "GET /api/coach/trainer": { listed: false, paidUntil: null, subscribed: false, problems: [], library: emptyLibrary(), clients: [], reviews: [], price: { cents: 1999, trialDays: 14, name: "Listing" }, payments: true,
    profile: { name: "Alex Rivera", headline: "Strength coach for busy parents", bio: "Short, effective workouts that fit around real life.", photo: "", specialties: ["Strength", "Fat loss"], certifications: ["NASM-CPT"], years: 6, languages: ["English", "Spanish"],
      city: "Boulder", state: "CO", zip: "80302", modes: ["online", "inPerson"], prices: [], website: "", instagram: "", email: "alex@example.com", phone: "", bookingUrl: "", payUrl: "", accepting: true, welcome: "Welcome! Let's get you stronger." } },
};

// Audiobooks, Music and Arise Social, their own plugins since Dec 12, 2026 (shared/mediaPlugins.ts). Covers are ""
// (each page draws a designed cover), so nothing is fetched from another site.
const mBook = (id: string, title: string, author: string, downloads: number, rating: number, reader: string) =>
  ({ id, title, author, cover: "", downloads, rating, reviews: Math.round(downloads / 900), about: "", reader, kind: "solo", added: "2024-01-01" });
const album = (id: string, title: string, artist: string, plays: number, year: number) => ({ id, title, artist, cover: "", art: "", plays, year });
const who = (handle: string, name: string, bio: string) => ({ handle, name, bio, avatar: "", verified: false });
const post = (id: string, by: ReturnType<typeof who>, caption: string, at: string, likes: number, comments: number) =>
  ({ id, kind: "text", caption, at, episode: null, clip: null, repost: null, author: by, likes, liked: false, comments, reposts: Math.round(likes / 9), reposted: false, mine: false, media: [], poll: null, saved: false });
const MAYA = who("maya.j", "Maya Johnson", "Mom of 3, runner, coffee first"), SAM = who("samcooks", "Sam Ortiz", "Home cook. Sunday meal prep guy."), PRIYA = who("priya.reads", "Priya Patel", "Teacher, reader, plant collector");
const MEDIA = {
  "/api/podscroll/books*": { books: [
    mBook("pp", "Pride and Prejudice", "Jane Austen", 912000, 4.7, "Karen Savage"), mBook("sh", "The Adventures of Sherlock Holmes", "Arthur Conan Doyle", 845000, 4.8, "David Clarke"),
    mBook("tw", "The Time Machine", "H. G. Wells", 402000, 4.5, "Mark Nelson"), mBook("lw", "Little Women", "Louisa May Alcott", 388000, 4.6, "Kara Shallenberg"),
    mBook("fr", "Frankenstein", "Mary Shelley", 377000, 4.4, "Cori Samuel"), mBook("ts", "Treasure Island", "Robert Louis Stevenson", 341000, 4.6, "Adrian Praetzellis"),
    mBook("ag", "Anne of Green Gables", "L. M. Montgomery", 330000, 4.7, "Karen Savage"), mBook("ww", "The Wonderful Wizard of Oz", "L. Frank Baum", 298000, 4.5, "Phil Chenevert"),
  ] },
  "/api/podscroll/music/artists*": { artists: [] },
  "/api/podscroll/music*": { albums: [
    album("m1", "The Four Seasons", "Antonio Vivaldi", 182000, 1955), album("m2", "Kind of Blue Sessions", "Miles Davis Quintet", 164000, 1956),
    album("m3", "Moonlight Sonata", "Ludwig van Beethoven", 151000, 1951), album("m4", "Delta Blues", "Robert Johnson", 97000, 1937),
    album("m5", "Swing Time", "Count Basie Orchestra", 88000, 1940), album("m6", "Nocturnes", "Frederic Chopin", 84000, 1958),
  ] },
  "/api/podscroll/social/me": { profile: who("alex.rivera", "Alex Rivera", "Teacher and dad. Trying to drink more water.") },
  "/api/podscroll/social/stories": { tray: [] },
  "/api/podscroll/social/counts": { notes: 2, dms: 1, requests: 0 },
  "/api/podscroll/social/explore": { tags: [{ tag: "mealprep", posts: 214 }, { tag: "firstday", posts: 160 }], people: [MAYA, SAM, PRIYA], posts: [] },
  "/api/podscroll/social/feed*": { posts: [
    post("p1", MAYA, "Finished my first 10K this morning! Six months ago I couldn't run a mile. Thank you all for the cheering 🙌", "2026-12-12T15:20:00.000Z", 148, 32),
    post("p2", SAM, "Sunday meal prep done: 5 lunches, 5 breakfasts, under $40. Recipe in the comments. #mealprep", "2026-12-12T13:05:00.000Z", 96, 18),
    post("p3", PRIYA, "Which should we read next in book club?", "2026-12-12T10:40:00.000Z", 61, 24),
    post("p4", MAYA, "Kids built a blanket fort and declared it a no-chores zone. Negotiations are ongoing.", "2026-12-11T19:30:00.000Z", 203, 41),
  ], next: null },
};
const RADIO_STATION = (n: number, name: string, tags: string, state: string) => ({ stationuuid: `s${n}`, name, url_resolved: `https://stream.example.com/${n}.mp3`, favicon: "", tags, country: "United States", countrycode: "US", state, codec: "MP3", bitrate: 128, hls: 0, votes: 900 - n * 40, clickcount: 5000 - n * 300 });
/** Answers for the Radio Browser directory, which Arise Radio asks directly (script/pluginShots/capture.mjs routes it). */
export const SAMPLE_RADIO = [
  RADIO_STATION(1, "KUVO Jazz 89.3", "jazz,public radio", "Colorado"), RADIO_STATION(2, "Hits 96.1", "pop,top 40", "Colorado"),
  RADIO_STATION(3, "Classical KVOD 88.1", "classical", "Colorado"), RADIO_STATION(4, "The Mountain 99.5", "rock,classic rock", "Colorado"),
  RADIO_STATION(5, "Radio 1190", "indie,college", "Colorado"), RADIO_STATION(6, "Country 98.5", "country", "Colorado"),
  RADIO_STATION(7, "Talk 710", "talk,news", "Colorado"), RADIO_STATION(8, "Lo-Fi Beats", "lofi,chill", "Colorado"),
];


// ── Sports, Study and Bible (Dec 16, 2026) ──
const side = (id: string, name: string, short: string, abbr: string, score: string, record: string, winner = false) => ({ id, name, short, abbr, score, winner, record });
const game = (id: string, offset: number, h: number, state: "pre" | "in" | "post", away: ReturnType<typeof side>, home: ReturnType<typeof side>, status: string, period = 0, clock = "", venue = "") =>
  ({ id, league: "nba", start: new Date(at(offset, h)).toISOString(), state, status, detail: status, period, clock, venue, away, home });
const NUGGETS = (score = "", rec = "19-8", w = false) => side("7", "Denver Nuggets", "Nuggets", "DEN", score, rec, w);
const SPORTS_GAMES = [
  game("g1", 0, 19, "in", side("13", "Los Angeles Lakers", "Lakers", "LAL", "77", "16-11"), NUGGETS("84"), "Q3 4:12", 3, "4:12", "Ball Arena"),
  game("g2", 0, 20, "pre", side("17", "Brooklyn Nets", "Nets", "BKN", "", "10-17"), side("25", "Phoenix Suns", "Suns", "PHX", "", "15-12"), "8:00 PM MST"),
  game("g3", 2, 18, "pre", side("2", "Boston Celtics", "Celtics", "BOS", "", "21-6"), NUGGETS(), "6:00 PM MST", 0, "", "Ball Arena"),
  game("g4", 4, 19, "pre", NUGGETS(), side("9", "Golden State Warriors", "Warriors", "GS", "", "14-13"), "7:30 PM MST", 0, "", "Chase Center"),
  game("g5", -2, 19, "post", NUGGETS("118", "19-8", true), side("12", "LA Clippers", "Clippers", "LAC", "109", "12-15"), "Final", 4),
  game("g6", -4, 19, "post", side("24", "Oklahoma City Thunder", "Thunder", "OKC", "121", "22-5", true), NUGGETS("115"), "Final", 4),
];
const STUDY_SET = (sid: string, name: string, subject: string, terms: [string, string][], known: number, test: number | null, studied: number | null) => ({
  id: sid, name, subject, testDate: test === null ? "" : day(test), createdAt: day(-20), studiedAt: studied === null ? "" : day(studied), best: 28400,
  cards: terms.map(([term, def], i) => ({ id: `${sid}c${i}`, term, def, known: i < known, seen: i < known + 2, misses: i === known ? 2 : 0 })),
});
const STUDY = { sets: [
  STUDY_SET("cells", "Cell parts", "Biology", [["Mitochondria", "Makes ATP, the cell's energy, through respiration"], ["Ribosome", "Builds proteins from amino acids"], ["Nucleus", "Holds DNA and controls the cell"], ["Cell membrane", "Controls what enters and leaves the cell"], ["Chloroplast", "Captures light for photosynthesis"], ["Golgi apparatus", "Packages and ships proteins"], ["Lysosome", "Breaks down waste with enzymes"], ["Vacuole", "Stores water and nutrients"]], 5, 2, -1),
  STUDY_SET("spanish", "Spanish verbs, unit 4", "Spanish", [["hablar", "to speak"], ["comer", "to eat"], ["vivir", "to live"], ["tener", "to have"], ["ir", "to go"], ["ser", "to be (lasting)"], ["estar", "to be (for now)"], ["hacer", "to do, to make"]], 3, 1, -2),
  STUDY_SET("history", "The 13 colonies", "US History", [["Jamestown", "First lasting English colony, 1607"], ["Mayflower Compact", "Plymouth's agreement to self-rule, 1620"], ["Salutary neglect", "Britain's loose hold on the colonies"], ["Triangular trade", "Trade between Europe, Africa and the Americas"]], 4, null, -6),
  STUDY_SET("math", "Geometry formulas", "Math", [["Area of a circle", "πr²"], ["Pythagorean theorem", "a² + b² = c²"], ["Area of a triangle", "½ × base × height"], ["Volume of a cylinder", "πr²h"]], 1, null, null),
], todos: [{ id: "st1", title: "Practice test for Spanish", setId: "spanish", day: day(0), done: false }], done: {} };
const BIBLE = { translation: "kjv", custom: [], memoryGoal: 12,
  reads: [-6, -5, -4, -3, -2, -1].map((o, i) => ({ date: day(o), refs: [`Matthew ${i + 7}`], minutes: 8 + (i % 3) * 4 })),
  plans: [{ id: "gospels", start: day(-12), done: 12, last: day(-1) }, { id: "proverbs", start: day(-9), done: 9, last: day(-1) }],
  memory: [{ ref: "Philippians 4:13", text: "I can do all things through Christ which strengtheneth me.", added: day(-10) }, { ref: "Psalm 23:1", text: "The LORD is my shepherd; I shall not want.", added: day(-5) }, { ref: "Proverbs 3:5", text: "Trust in the LORD with all thine heart; and lean not unto thine own understanding.", added: day(-2) }],
};
const DEC16 = {
  "GET /api/arise-todo/sports/games*": { games: SPORTS_GAMES, updatedAt: "2026-12-16T19:30:00.000Z" },
  "GET /api/arise-todo/sports/teams*": { teams: [["2", "Boston Celtics", "Celtics", "BOS"], ["7", "Denver Nuggets", "Nuggets", "DEN"], ["9", "Golden State Warriors", "Warriors", "GS"], ["13", "Los Angeles Lakers", "Lakers", "LAL"]].map(([id, name, short, abbr]) => ({ id, league: "nba", name, short, abbr, color: "" })) },
  "GET /api/app-data/study": { data: STUDY, updatedAt: "2026-12-16T12:00:00.000Z" },
  "GET /api/app-data/bible": { data: BIBLE, updatedAt: "2026-12-16T12:00:00.000Z" },
};

// Arise Reader as a plugin (Dec 22, 2026): a made-up class, its approvals, answers to grade and book requests.
const READER_KIDS: Array<[string, number, number, number]> = [["Maya Chen", 312, 14, 13], ["Jordan Ellis", 268, 12, 11], ["Sofia Ramos", 241, 11, 9], ["Andre Jackson", 190, 9, 8], ["Liam Patel", 96, 5, 4], ["Ava Brooks", 72, 4, 3], ["Noah Kim", 0, 0, 0], ["Zoe Turner", 158, 8, 7]];
const READER: Record<string, unknown> = {
  "GET /api/teacher/students": READER_KIDS.map(([name, pts, taken, passed], i) => ({ id: 900 + i, username: name.toLowerCase().replace(" ", "."), displayName: name, totalPoints: pts, quizzesTaken: taken, quizzesMastered: passed })),
  "GET /api/teacher/pending-students": [{ id: 950, username: "eli.ward", displayName: "Eli Ward", createdAt: new Date(at(-1, 9)).toISOString() }],
  "GET /api/grade-change-requests": { requests: [{ id: 61, displayName: "Ava Brooks", username: "ava.brooks", oldGrade: "4", newGrade: "5", createdAt: new Date(at(-2, 10)).toISOString() }] },
  "GET /api/teacher-admin/book-requests": { requests: [{ id: 71, bookTitle: "Something like Holes", studentName: "Jordan Ellis", message: "", createdAt: new Date(at(0, 8)).toISOString() }, { id: 72, bookTitle: "A survival book", studentName: "Andre Jackson", message: "", createdAt: new Date(at(-1, 13)).toISOString() }] },
  "GET /api/comprehension/review*": { pending: 4, items: [
    { id: 81, studentId: 902, studentName: "Sofia Ramos", bookTitle: "The Giver", status: "pending", createdAt: new Date(at(-1, 11)).toISOString() },
    { id: 82, studentId: 900, studentName: "Maya Chen", bookTitle: "Wonder", status: "pending", createdAt: new Date(at(-1, 12)).toISOString() },
    { id: 83, studentId: 903, studentName: "Andre Jackson", bookTitle: "Hatchet", status: "pending", createdAt: new Date(at(0, 9)).toISOString() },
    { id: 84, studentId: 907, studentName: "Zoe Turner", bookTitle: "Frindle", status: "pending", createdAt: new Date(at(0, 10)).toISOString() } ] },
};

// Arise Forms, Bookings, Read Later and Quit Coach (Dec 20, 2026). Arise PDF and Arise Scan keep files on the device,
// so their screenshots show their own first screens.
const formQ = (qid: string, kind: string, label: string, o: Record<string, unknown> = {}) => ({ id: qid, kind, label, hint: "", required: false, options: [], ...o });
const opt = (...xs: string[]) => xs.map((label) => ({ label, detail: "" }));
const FORM_RESP = (o: number, h: number, a: Record<string, unknown>, status = "new") => ({ id: id(), at: isoAt(o, h), answers: a, status });
const FORMS = [
  { id: "f1", token: "a".repeat(32), title: "Family night RSVP", intro: "Join us for games, pizza and a book fair!", open: true, sortBy: "", createdAt: isoAt(-9, 9),
    settings: { theme: "rose", mode: "one", thanksTitle: "See you there!", thanksText: "Thanks for letting us know.", closesOn: "", limit: 0, notify: true, button: "Send" },
    questions: [formQ("name", "short", "Your name", { required: true }), formQ("coming", "yesno", "Can you come?", { required: true }), formQ("guests", "number", "How many people, including you?"), formQ("food", "checks", "Any food needs?", { options: opt("Vegetarian", "Gluten-free", "Nut allergy", "None") }), formQ("help", "choice", "Can you help with something?", { options: opt("Set up", "Book fair table", "Clean up", "Not this time") })],
    responses: [
      FORM_RESP(-6, 18, { name: "Jenna Thompson", coming: "Yes", guests: "4", food: ["None"], help: "Set up" }, "done"), FORM_RESP(-5, 20, { name: "Sarah Kim", coming: "Yes", guests: "3", food: ["Nut allergy"], help: "Book fair table" }, "done"),
      FORM_RESP(-4, 7, { name: "Marcus Lee", coming: "No" }), FORM_RESP(-3, 19, { name: "Priya Shah", coming: "Yes", guests: "2", food: ["Vegetarian"], help: "Clean up" }),
      FORM_RESP(-2, 21, { name: "Tom Rivera", coming: "Yes", guests: "5", food: ["None"], help: "Not this time" }), FORM_RESP(-1, 8, { name: "Ana Lopez", coming: "Yes", guests: "3", food: ["Gluten-free"], help: "Set up" }),
      FORM_RESP(0, 7, { name: "Dana Lee", coming: "Yes", guests: "2", food: ["None"], help: "Book fair table" }),
    ] },
  { id: "f2", token: "b".repeat(32), title: "Unit feedback", intro: "", open: true, sortBy: "", createdAt: isoAt(-20, 9),
    settings: { theme: "violet", mode: "one", thanksTitle: "Thank you!", thanksText: "", closesOn: "", limit: 0, notify: false, button: "Send" },
    questions: [formQ("stars", "rating", "How much did you enjoy this unit?", { required: true }), formQ("clear", "scale", "How well do you understand it now?", { low: "Lost", high: "I could teach it" }), formQ("change", "long", "One thing I should change")],
    responses: [9, 8, 7, 10, 6, 9, 8].map((s, i) => FORM_RESP(-10 + i, 13, { stars: String(Math.min(5, Math.round(s / 2))), clear: String(s), change: ["More games!", "Slower on the hard parts", "More practice problems"][i % 3] }, "done")) },
  { id: "f3", token: "c".repeat(32), title: "Tutoring sign-up", intro: "", open: true, sortBy: "", createdAt: isoAt(-30, 9), questions: [formQ("name", "short", "Student's name", { required: true })], responses: [FORM_RESP(-12, 10, { name: "Leo" }, "done")] },
];
const bk = (o: number, h: number, name: string, type: string, extra: Record<string, unknown> = {}) => {
  const atMs = at(o, h); const d = new Date(atMs);
  return { id: id(), token: "d".repeat(32), typeId: type === "Parent conference" ? "t1" : "t2", typeName: type, minutes: type === "Parent conference" ? 20 : 30, date: day(o), start: `${pad(h)}:00`, end: `${pad(h)}:${type === "Parent conference" ? "20" : "30"}`, at: d.getTime(),
    name, email: `${name.split(" ")[0].toLowerCase()}@example.com`, phone: "", notes: "", answers: {}, guestZone: "America/Denver", location: { kind: type === "Parent conference" ? "inperson" : "video", detail: type === "Parent conference" ? "Room 214" : "" }, status: "confirmed", createdAt: isoAt(o - 3, 9), inCalendar: true, ...extra };
};
const BOOKINGS = {
  config: { handle: "ms-rivera", name: "Ms. Rivera", about: "4th grade at Maple Grove Elementary. Pick a time that works for you.", timeZone: "America/Denver", calendar: "work",
    weekly: [[], [{ start: "15:15", end: "17:30" }], [{ start: "07:30", end: "08:00" }, { start: "15:15", end: "17:30" }], [{ start: "15:15", end: "17:30" }], [{ start: "15:15", end: "17:30" }], [{ start: "13:00", end: "15:00" }], []],
    overrides: [{ date: day(10), windows: [] }],
    types: [
      { id: "t1", name: "Parent conference", minutes: 20, color: "#4f46e5", description: "Let's talk about how your child is doing and what's next.", active: true, location: { kind: "inperson", detail: "Room 214" }, bufferBefore: 0, bufferAfter: 10, noticeHours: 12, daysAhead: 30, maxPerDay: 6, step: 30, askPhone: false, questions: [{ id: "q1", label: "Anything you'd like to talk about?", required: false }] },
      { id: "t2", name: "Video call", minutes: 30, color: "#0891b2", description: "A quick call from wherever you are.", active: true, location: { kind: "video", detail: "https://meet.google.com/abc-defg-hij" }, bufferBefore: 0, bufferAfter: 0, noticeHours: 4, daysAhead: 30, maxPerDay: 0, step: 30, askPhone: false, questions: [] },
    ],
    confirmMessage: "Thanks! See you then.", paused: false },
  bookings: [bk(1, 15, "Jenna Thompson", "Parent conference", { notes: "Ava's reading progress" }), bk(1, 16, "Sarah Kim", "Video call"), bk(2, 7, "Tom Rivera", "Parent conference"), bk(3, 15, "Priya Shah", "Parent conference"), bk(-2, 15, "Marcus Lee", "Video call")],
  siteUrl: "https://arisetodo.com",
};
const rl = (o: number, title: string, site: string, mins: number, excerpt: string, extra: Record<string, unknown> = {}) => ({ id: `rl${id()}00000000`.slice(0, 14).padEnd(10, "0"), url: `https://${site.toLowerCase().replace(/\s+/g, "")}.example/story`, title, site, byline: "", excerpt, image: "", words: mins * 230, minutes: mins, addedAt: isoAt(o, 9), archived: false, favorite: false, tags: [], progress: 0, highlights: [], ...extra });
const READ = { items: [
  rl(0, "Why kids learn better when they move", "Edutopia", 6, "Short movement breaks help students focus, remember more and behave better. Here's how to fit them into a busy day.", { tags: ["teaching"], progress: 0.4, highlights: [{ id: "h1", start: 40, end: 120, quote: "Even two minutes of movement helps children return to work more focused.", note: "Try before math", color: "yellow", at: isoAt(0, 10) }] }),
  rl(-1, "The 20-minute weeknight dinner plan", "Serious Eats", 8, "Five dinners, one shopping trip, and a plan that actually works on busy school nights.", { tags: ["cooking"], favorite: true }),
  rl(-2, "How to talk to kids about screen time", "Common Sense", 5, "Rules work best when kids help make them. A simple family media plan to start with.", { tags: ["family"] }),
  rl(-3, "The science of a good night's sleep", "Healthline", 9, "What really happens while you sleep, and the small habits that make it better."),
  rl(-5, "Planning a winter break that doesn't break the bank", "NerdWallet", 7, "Fun, cheap ideas for the whole family, from free museum days to backyard camping."),
], look: { size: 19, font: "serif", width: "narrow", theme: "auto", spacing: 1.65 }, reviewedOn: "", reviewed: [] };
const QUIT = { setup: { product: "vape", mode: "quit", quitAt: isoAt(-23, 20), perDay: 1, perPack: 4, packCost: 22 }, reasons: [{ id: "r1", text: "To keep up with my kids at the park" }, { id: "r2", text: "Save for our summer trip" }],
  cravings: [[-20, 9, "Coffee", "resisted"], [-18, 15, "Stress", "resisted"], [-15, 21, "Phone or screen", "slipped"], [-12, 10, "Coffee", "resisted"], [-9, 15, "Work break", "resisted"], [-6, 20, "Stress", "resisted"], [-3, 9, "Coffee", "resisted"], [-1, 15, "Stress", "resisted"]]
    .map(([o, h, trigger, outcome]) => ({ id: id(), at: isoAt(o as number, h as number), strength: 3, trigger, outcome, units: outcome === "slipped" ? 1 : 0, note: "" })),
  journal: [{ id: "j1", at: isoAt(-1, 21), mood: 4, text: "Hard afternoon but I went for a walk instead." }], rewards: [{ id: "w1", name: "New running shoes", cost: 120 }], restarts: [], cutLog: {} };
const DEC20 = {
  "GET /api/hub-forms": { forms: FORMS },
  "GET /api/bookings/me": BOOKINGS,
  "GET /api/bookings/handle": { free: true },
  "GET /api/app-data/readlater": { data: READ, updatedAt: "2026-12-20T12:00:00.000Z" },
  "GET /api/read-later/article/*": { html: "<p>Teachers have long known that kids who sit still for too long start to drift. Now research backs it up. Even two minutes of movement helps children return to work more focused, and the effect is strongest for the youngest students.</p><h2>What counts as a movement break</h2><p>It doesn't need equipment or a gym. Stretching, a quick dance, walking to a different spot to read, or acting out a vocabulary word all work.</p><ul><li>Stand and stretch between subjects.</li><li>Use a two-minute dance song as a transition.</li><li>Let students stand at the back for independent work.</li></ul><p>Start small: one break before math, one after lunch. Watch what changes.</p>", text: "" },
  "GET /api/app-data/quit": { data: QUIT, updatedAt: "2026-12-20T12:00:00.000Z" },
  // Arise CRM (Dec 24, 2026): its own sample deals, on the day the screenshots are taken (capture.mjs --date 2026-12-24).
  "GET /api/app-data/crm": { data: sampleCrm("2026-12-24", "2026-12-24T16:00:00.000Z"), updatedAt: "2026-12-24T16:00:00.000Z" },
};

export const SAMPLE_API: Record<string, unknown> = {
  ...Object.fromEntries(Object.entries(PRO).map(([app, data]) => [`GET /api/app-data/pro-${app}`, { data, updatedAt: "2026-12-11T12:00:00.000Z" }])),
  ...MAIL, ...CLASSROOM, ...SIGN, ...SITES, ...NOTES, ...DOCS, ...OTHER, ...RECORDS, ...LIFE, ...MEDIA, ...DEC16, ...READER, ...DEC20,
  __radio: SAMPLE_RADIO,
};
