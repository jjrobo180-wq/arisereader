// The templates the gallery starts with (shared/hubTemplates.ts). More are added on the server
// (server/hubTemplates.ts) without an app update; one there with the same id replaces the one here.
import type { HubTemplateDef, TCol, TOption } from "./hubTemplates";
import { ARISE_TEMPLATES } from "./hubTemplatesArise";

const opt = (...xs: [string, string][]): TOption[] => xs.map(([name, color]) => ({ name, color }));
const col = (id: string, name: string, type: TCol["type"], extra: Partial<TCol> = {}): TCol => ({ id, name, type, ...extra });
let n = 0;
const row = (cells: Record<string, string | number | boolean>) => ({ id: `r${++n}`, cells });
/** A date this many days from Dec 1, 2026, for sample rows. */
const day = (d: number) => { const t = new Date(Date.UTC(2026, 11, 1 + d)); return t.toISOString().slice(0, 10); };

const FIRST_TEMPLATES: HubTemplateDef[] = [
  {
    id: "monthly-budget", name: "Monthly Budget", tagline: "What you planned, what you spent, what's left", icon: "Wallet", color: "#16a34a", category: "Money & home", hubs: ["life", "family"], version: 1,
    description: "Plan each category for the month and type what you spend. What's left works itself out, line by line and in total, and the board splits needs, wants and savings.",
    columns: [col("cat", "Category", "text"), col("type", "Type", "select", { options: opt(["Need", "#2563eb"], ["Want", "#db2777"], ["Savings", "#16a34a"]) }),
      col("plan", "Budgeted", "money"), col("spent", "Spent", "money"), col("left", "Left", "formula", { formula: "=[Budgeted]-[Spent]", format: "money" }),
      col("used", "Used", "formula", { formula: "=IF([Budgeted]>0,MIN(1,[Spent]/[Budgeted]),0)", format: "bar" }), col("paid", "Paid", "checkbox")],
    rows: [row({ cat: "Rent", type: "Need", plan: 1400, spent: 1400, paid: true }), row({ cat: "Groceries", type: "Need", plan: 600, spent: 412.5 }), row({ cat: "Gas", type: "Need", plan: 180, spent: 96 }),
      row({ cat: "Eating out", type: "Want", plan: 150, spent: 171 }), row({ cat: "Fun money", type: "Want", plan: 100, spent: 35 }), row({ cat: "Emergency fund", type: "Savings", plan: 300, spent: 300, paid: true })],
    views: [{ id: "v-table", name: "Table", kind: "table" }, { id: "v-board", name: "By type", kind: "board", groupBy: "type" }],
    summaries: [{ id: "s1", label: "Budgeted", formula: "=SUM([Budgeted])", format: "money" }, { id: "s2", label: "Spent", formula: "=SUM([Spent])", format: "money" }, { id: "s3", label: "Left", formula: "=SUM([Budgeted])-SUM([Spent])", format: "money" }],
  },
  {
    id: "bills", name: "Bills & Subscriptions", tagline: "Every bill, when it's due and what it costs a month", icon: "Receipt", color: "#0891b2", category: "Money & home", hubs: ["life", "family"], version: 1,
    description: "List each bill and subscription once. Yearly and weekly ones are turned into a monthly cost, so you see what you really pay each month, and what's still unpaid.",
    columns: [col("bill", "Bill", "text"), col("amt", "Amount", "money"), col("rep", "Repeats", "select", { options: opt(["Monthly", "#2563eb"], ["Yearly", "#7c3aed"], ["Weekly", "#d97706"]) }),
      col("due", "Due", "date"), col("mo", "Per month", "formula", { formula: "=IF([Repeats]=\"Yearly\",[Amount]/12,IF([Repeats]=\"Weekly\",[Amount]*52/12,[Amount]))", format: "money" }), col("paid", "Paid", "checkbox")],
    rows: [row({ bill: "Phone", amt: 85, rep: "Monthly", due: day(4) }), row({ bill: "Internet", amt: 60, rep: "Monthly", due: day(9) }), row({ bill: "Streaming", amt: 15.49, rep: "Monthly", due: day(14) }),
      row({ bill: "Car insurance", amt: 1080, rep: "Yearly", due: day(20) }), row({ bill: "Daycare", amt: 240, rep: "Weekly", due: day(2) })],
    views: [{ id: "v-table", name: "Table", kind: "table", sort: { col: "due" } }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "due" }],
    summaries: [{ id: "s1", label: "Each month", formula: "=SUM([Per month])", format: "money" }, { id: "s2", label: "Unpaid", formula: "=SUMIF([Paid],FALSE,[Amount])", format: "money" }],
  },
  {
    id: "savings-goals", name: "Savings Goals", tagline: "How close you are to each goal", icon: "PiggyBank", color: "#db2777", category: "Money & home", hubs: ["life", "family"], version: 1,
    description: "Set a target for each goal and update what you've saved. A bar shows how far along you are and how much is still to go.",
    columns: [col("goal", "Goal", "text"), col("target", "Target", "money"), col("saved", "Saved", "money"), col("bar", "Progress", "formula", { formula: "=IF([Target]>0,MIN(1,[Saved]/[Target]),0)", format: "bar" }),
      col("togo", "To go", "formula", { formula: "=MAX(0,[Target]-[Saved])", format: "money" }), col("by", "By", "date")],
    rows: [row({ goal: "Emergency fund", target: 5000, saved: 2150 }), row({ goal: "Vacation", target: 1800, saved: 640, by: day(180) }), row({ goal: "New laptop", target: 1200, saved: 1200 })],
    views: [{ id: "v-gallery", name: "Cards", kind: "gallery" }, { id: "v-table", name: "Table", kind: "table" }],
    summaries: [{ id: "s1", label: "Saved", formula: "=SUM([Saved])", format: "money" }, { id: "s2", label: "Still to go", formula: "=SUM([To go])", format: "money" }],
  },
  {
    id: "habit-tracker", name: "Habit Tracker", tagline: "Tick off habits each day and see your rate", icon: "CheckCircle2", color: "#7c3aed", category: "Everyday", hubs: ["life", "family", "work"], version: 1,
    description: "One line per habit per day. See how often you did each one, the minutes you put in, and every day on a calendar.",
    columns: [col("date", "Date", "date"), col("habit", "Habit", "select", { options: opt(["Water", "#0891b2"], ["Exercise", "#16a34a"], ["Read", "#7c3aed"], ["Sleep 8h", "#2563eb"]) }),
      col("done", "Done", "checkbox"), col("min", "Minutes", "number")],
    rows: [row({ date: day(0), habit: "Exercise", done: true, min: 30 }), row({ date: day(0), habit: "Read", done: true, min: 20 }), row({ date: day(1), habit: "Exercise", done: false }), row({ date: day(1), habit: "Water", done: true })],
    views: [{ id: "v-table", name: "Table", kind: "table", sort: { col: "date", desc: true } }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "date" }, { id: "v-board", name: "By habit", kind: "board", groupBy: "habit" }],
    summaries: [{ id: "s1", label: "Done", formula: "=COUNTIF([Done],TRUE)" }, { id: "s2", label: "Rate", formula: "=IF(COUNTA([Habit])>0,COUNTIF([Done],TRUE)/COUNTA([Habit]),0)", format: "percent" }, { id: "s3", label: "Minutes", formula: "=SUM([Minutes])" }],
  },
  {
    id: "meal-plan", name: "Meal Plan & Groceries", tagline: "The week's meals by day, with what they cost", icon: "UtensilsCrossed", color: "#ea580c", category: "Kitchen", hubs: ["family", "life"], version: 1,
    description: "Plan breakfast, lunch and dinner for each day, note what you need to buy, and see the week's food cost.",
    columns: [col("day", "Day", "select", { options: opt(["Mon", "#2563eb"], ["Tue", "#7c3aed"], ["Wed", "#db2777"], ["Thu", "#d97706"], ["Fri", "#16a34a"], ["Sat", "#0891b2"], ["Sun", "#dc2626"]) }),
      col("meal", "Meal", "select", { options: opt(["Breakfast", "#d97706"], ["Lunch", "#16a34a"], ["Dinner", "#7c3aed"]) }), col("dish", "Dish", "text"), col("buy", "To buy", "text"), col("cost", "Cost", "money"), col("got", "Bought", "checkbox")],
    rows: [row({ day: "Mon", meal: "Dinner", dish: "Tacos", buy: "Tortillas, ground beef, salsa", cost: 18 }), row({ day: "Tue", meal: "Dinner", dish: "Spaghetti", buy: "Pasta, sauce", cost: 9 }), row({ day: "Wed", meal: "Dinner", dish: "Sheet pan chicken", buy: "Chicken thighs, potatoes", cost: 16 })],
    views: [{ id: "v-board", name: "By day", kind: "board", groupBy: "day" }, { id: "v-table", name: "Table", kind: "table" }],
    summaries: [{ id: "s1", label: "Week's cost", formula: "=SUM([Cost])", format: "money" }, { id: "s2", label: "Still to buy", formula: "=COUNTIF([Bought],FALSE)" }],
  },
  {
    id: "reading-list", name: "Reading List", tagline: "Books to read, reading and finished", icon: "BookOpen", color: "#9333ea", category: "Everyday", hubs: ["life", "family"], version: 1,
    description: "Keep every book in one place. Pages read turn into a progress bar, and the board shows what's next, what you're on and what you've finished.",
    columns: [col("book", "Book", "text"), col("author", "Author", "text"), col("status", "Status", "select", { options: opt(["To read", "#64748b"], ["Reading", "#2563eb"], ["Finished", "#16a34a"]) }),
      col("pages", "Pages", "number"), col("read", "Pages read", "number"), col("bar", "Progress", "formula", { formula: "=IF([Pages]>0,MIN(1,[Pages read]/[Pages]),0)", format: "bar" }), col("rate", "Rating", "select", { options: opt(["★★★★★", "#d97706"], ["★★★★", "#d97706"], ["★★★", "#d97706"], ["★★", "#d97706"], ["★", "#d97706"]) })],
    rows: [row({ book: "Atomic Habits", author: "James Clear", status: "Reading", pages: 320, read: 140 }), row({ book: "Wonder", author: "R. J. Palacio", status: "Finished", pages: 310, read: 310, rate: "★★★★★" }), row({ book: "Project Hail Mary", author: "Andy Weir", status: "To read", pages: 476 })],
    views: [{ id: "v-board", name: "Board", kind: "board", groupBy: "status" }, { id: "v-gallery", name: "Cards", kind: "gallery" }, { id: "v-table", name: "Table", kind: "table" }],
    summaries: [{ id: "s1", label: "Finished", formula: "=COUNTIF([Status],\"Finished\")" }, { id: "s2", label: "Pages read", formula: "=SUM([Pages read])" }],
  },
  {
    id: "project-tracker", name: "Project Tracker", tagline: "Tasks on a board, with owners and due dates", icon: "Columns3", color: "#2563eb", category: "Work & planning", hubs: ["work", "life"], version: 1,
    description: "Move tasks from To do to Done on a board, see them on a calendar by due date, and watch how much of the project is finished.",
    columns: [col("task", "Task", "text"), col("status", "Status", "select", { options: opt(["To do", "#64748b"], ["Doing", "#2563eb"], ["Done", "#16a34a"]) }),
      col("who", "Owner", "text"), col("pri", "Priority", "select", { options: opt(["High", "#dc2626"], ["Medium", "#d97706"], ["Low", "#64748b"]) }), col("due", "Due", "date"),
      col("days", "Days left", "formula", { formula: "=IF(OR([Due]=\"\",[Status]=\"Done\"),\"\",[Due]-TODAY())", format: "number" })],
    rows: [row({ task: "Outline the plan", status: "Done", who: "Me", pri: "High", due: day(-2) }), row({ task: "Gather materials", status: "Doing", who: "Me", pri: "Medium", due: day(3) }), row({ task: "Share with the team", status: "To do", pri: "Low", due: day(8) })],
    views: [{ id: "v-board", name: "Board", kind: "board", groupBy: "status" }, { id: "v-table", name: "Table", kind: "table", sort: { col: "due" } }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "due" }],
    summaries: [{ id: "s1", label: "Done", formula: "=IF(COUNTA([Task])>0,COUNTIF([Status],\"Done\")/COUNTA([Task]),0)", format: "percent" }, { id: "s2", label: "Open", formula: "=COUNTA([Task])-COUNTIF([Status],\"Done\")" }],
  },
  {
    id: "grade-tracker", name: "Grade Tracker", tagline: "Scores turn into percents and letter grades", icon: "GraduationCap", color: "#4f46e5", category: "Teaching", hubs: ["work"], version: 1,
    description: "Type each student's score and what it was out of. The percent and letter grade work themselves out, and the class average and missing work show at the top.",
    columns: [col("stu", "Student", "text"), col("task", "Assignment", "text"), col("score", "Score", "number"), col("outof", "Out of", "number"),
      col("pct", "Percent", "formula", { formula: "=IF(AND([Out of]>0,[Score]<>\"\"),[Score]/[Out of],\"\")", format: "percent" }),
      col("grade", "Grade", "formula", { formula: "=IF([Percent]=\"\",\"Missing\",IF([Percent]>=0.9,\"A\",IF([Percent]>=0.8,\"B\",IF([Percent]>=0.7,\"C\",IF([Percent]>=0.6,\"D\",\"F\")))))", format: "text" }),
      col("due", "Due", "date")],
    rows: [row({ stu: "Student A", task: "Unit 3 quiz", score: 18, outof: 20, due: day(0) }), row({ stu: "Student B", task: "Unit 3 quiz", score: 14, outof: 20, due: day(0) }), row({ stu: "Student C", task: "Unit 3 quiz", outof: 20, due: day(0) })],
    views: [{ id: "v-table", name: "Table", kind: "table" }, { id: "v-board", name: "By grade", kind: "board", groupBy: "grade" }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "due" }],
    summaries: [{ id: "s1", label: "Class average", formula: "=IFERROR(AVERAGE([Percent]),0)", format: "percent" }, { id: "s2", label: "Missing", formula: "=COUNTIF([Grade],\"Missing\")" }],
  },
  {
    id: "iep-goals", name: "IEP Goal Data", tagline: "Trial data that turns into accuracy, goal by goal", icon: "Target", color: "#0d9488", category: "Teaching", hubs: ["work"], version: 1,
    description: "Log each data point: correct out of trials. Accuracy works itself out, the board sorts goals into met and not yet (80% or more), and the calendar shows when you took data.",
    columns: [col("stu", "Student", "text"), col("goal", "Goal", "text"), col("area", "Area", "select", { options: opt(["Reading", "#2563eb"], ["Math", "#16a34a"], ["Writing", "#7c3aed"], ["Behavior", "#d97706"]) }),
      col("date", "Date", "date"), col("right", "Correct", "number"), col("trials", "Trials", "number"),
      col("acc", "Accuracy", "formula", { formula: "=IF([Trials]>0,[Correct]/[Trials],\"\")", format: "percent" }),
      col("met", "Met 80%?", "formula", { formula: "=IF([Accuracy]=\"\",\"No data\",IF([Accuracy]>=0.8,\"Met\",\"Not yet\"))", format: "text" })],
    rows: [row({ stu: "Student A", goal: "Decodes CVC words", area: "Reading", date: day(-1), right: 8, trials: 10 }), row({ stu: "Student A", goal: "Adds within 20", area: "Math", date: day(0), right: 6, trials: 10 })],
    views: [{ id: "v-table", name: "Table", kind: "table", sort: { col: "date", desc: true } }, { id: "v-board", name: "Met or not", kind: "board", groupBy: "met" }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "date" }],
    summaries: [{ id: "s1", label: "Average accuracy", formula: "=IFERROR(AVERAGE([Accuracy]),0)", format: "percent" }, { id: "s2", label: "Data points", formula: "=COUNT([Accuracy])" }],
  },
  {
    id: "behavior-log", name: "Behavior Log", tagline: "What happened, when, and the points that go with it", icon: "ClipboardList", color: "#d97706", category: "Teaching", hubs: ["work", "family"], version: 1,
    description: "Note each behavior as it happens, with points for the good ones and the ones to work on. See the day's total, every entry on a calendar, and a board by kind.",
    columns: [col("date", "Date", "date"), col("who", "Student", "text"), col("kind", "Behavior", "select", { options: opt(["On task", "#16a34a"], ["Helpful", "#2563eb"], ["Off task", "#d97706"], ["Refused work", "#dc2626"]) }),
      col("pts", "Points", "number"), col("note", "Notes", "text")],
    rows: [row({ date: day(0), who: "Student A", kind: "On task", pts: 2, note: "Finished the warm-up on his own" }), row({ date: day(0), who: "Student B", kind: "Refused work", pts: -1, note: "Calmed down after a break" })],
    views: [{ id: "v-table", name: "Table", kind: "table", sort: { col: "date", desc: true } }, { id: "v-board", name: "By behavior", kind: "board", groupBy: "kind" }, { id: "v-cal", name: "Calendar", kind: "calendar", dateCol: "date" }],
    summaries: [{ id: "s1", label: "Points", formula: "=SUM([Points])" }, { id: "s2", label: "Entries", formula: "=COUNTA([Student])" }],
  },
  {
    id: "chore-chart", name: "Chore Chart", tagline: "Who does what, and allowance that adds up", icon: "Sparkles", color: "#0891b2", category: "Family", hubs: ["family", "life"], version: 1,
    description: "Give each chore to someone with what it pays. Tick it off when it's done, and each person's earnings add up.",
    columns: [col("chore", "Chore", "text"), col("who", "Who", "select", { options: opt(["Kid 1", "#2563eb"], ["Kid 2", "#db2777"], ["Kid 3", "#16a34a"]) }), col("day", "Day", "date"),
      col("pay", "Pays", "money"), col("done", "Done", "checkbox"), col("earned", "Earned", "formula", { formula: "=IF([Done],[Pays],0)", format: "money" })],
    rows: [row({ chore: "Dishes", who: "Kid 1", day: day(0), pay: 1 }), row({ chore: "Take out trash", who: "Kid 2", day: day(0), pay: 0.5, done: true }), row({ chore: "Feed the dog", who: "Kid 3", day: day(0), pay: 0.5 })],
    views: [{ id: "v-board", name: "By person", kind: "board", groupBy: "who" }, { id: "v-table", name: "Table", kind: "table" }],
    summaries: [{ id: "s1", label: "Earned", formula: "=SUM([Earned])", format: "money" }, { id: "s2", label: "Left to do", formula: "=COUNTIF([Done],FALSE)" }],
  },
];

/** Every template in the gallery to start with, all made by Arise: the first ten and the 55 added Dec 3, 2026 (shared/hubTemplatesArise.ts). */
export const STARTER_TEMPLATES: HubTemplateDef[] = [...FIRST_TEMPLATES.map((t) => ({ ...t, by: "Arise" })), ...ARISE_TEMPLATES];
