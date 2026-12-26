// Plain captures of Todo Super App for the App Store screenshots (.github/workflows/store-raw-shots.yml): the built
// site's sample profile (lib/sampleMode.ts) at the 6.9" iPhone's screen between its status bar and home indicator
// (440x868 points at 3x: 956 less 54 at the top and 34 at the bottom), one
// picture per screen, for the designed listing pictures to be made from. Output: shots/NN-name.png and shots/log.txt.
import { createServer } from "node:http";
import { readFile, stat, mkdir, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".webmanifest": "application/json" };
const serve = (root, port) => new Promise((ok) => createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  for (const file of [join(root, path), join(root, path, "index.html"), join(root, "index.html")]) {
    try { if ((await stat(file)).isFile()) { res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }); res.end(await readFile(file)); return; } } catch { /* next */ }
  }
  res.writeHead(404); res.end("not found");
}).listen(port, ok));

await serve("dist/public", 4173);
const A = "http://localhost:4173";
const wait = (p, ms) => p.waitForTimeout(ms);
await mkdir("shots", { recursive: true });
const browser = await chromium.launch();
const log = [];

// The account shown: a family's real-looking week (the sample profile's own storage, lib/sampleMode.ts), on a fixed
// Monday morning at 9:41, the time Apple's own screenshots show. Nothing here reaches a server.
const DAY0 = "2027-01-11";
const d = (n) => { const x = new Date(`${DAY0}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const now = `${DAY0}T15:41:00.000Z`;
const T = (id, title, listId, due, extra = {}) => ({ id, title, notes: "", listId, assignee: "", due, time: "", priority: "normal", repeat: "none", done: false, createdAt: now, ...extra });
const E = (id, title, date, time, endTime, calendarId, memberIds = [], location = "") => ({ id, title, date, time, endTime, calendarId, memberIds, location, notes: "", repeat: "none" });
const WORKSPACE = {
  version: 2,
  lists: [
    { id: "personal", name: "Personal", color: "#7566e8" },
    { id: "work", name: "Work", color: "#f59e72" },
    { id: "family", name: "Family", color: "#36b6a5" },
    { id: "home", name: "Home", color: "#3b82f6" },
  ],
  tasks: [
    T("t1", "Send the Q1 plan to the team", "work", d(0), { time: "10:30", priority: "high" }),
    T("t2", "Pick up Maya from piano", "family", d(0), { time: "16:45" }),
    T("t3", "Order Eli's birthday cake", "family", d(0), { time: "12:00", priority: "high" }),
    T("t4", "Pay the electric bill", "home", d(0), { time: "18:00" }),
    T("t5", "30-minute run", "personal", d(0), { time: "06:30", done: true, completedAt: now }),
    T("t6", "Review the budget for February", "home", d(1)),
    T("t7", "Book flights for spring break", "family", d(2), { priority: "high" }),
    T("t8", "Prep slides for Thursday's client call", "work", d(3), { time: "09:00" }),
    T("t9", "Schedule the car's oil change", "home", d(4)),
    T("t10", "Call Grandma", "personal", d(5), { time: "17:00" }),
    T("t11", "Renew library books", "family", d(-1), { done: true, completedAt: now }),
    T("t12", "Answer the school's field trip email", "family", d(0), { done: true, completedAt: now }),
  ],
  family: {
    sections: { "video-editor": true },
    members: [
      { id: "me", name: "Jordan", emoji: "🙂", color: "#6d5ce8", kind: "adult" },
      { id: "sam", name: "Sam", emoji: "😎", color: "#0ea5e9", kind: "adult" },
      { id: "maya", name: "Maya", emoji: "🎹", color: "#ec4899", kind: "kid" },
      { id: "eli", name: "Eli", emoji: "⚽", color: "#22c55e", kind: "kid" },
    ],
    calendars: [
      { id: "family", name: "Family", color: "#36b6a5", show: true },
      { id: "work", name: "Work", color: "#f59e72", show: true },
      { id: "school", name: "School", color: "#6d5ce8", show: true },
    ],
    events: [
      E("e1", "Team stand-up", d(0), "10:00", "10:15", "work", ["me"]),
      E("e2", "Lunch with Priya", d(0), "12:30", "13:30", "work", ["me"], "Green Table Café"),
      E("e3", "Maya's piano lesson", d(0), "16:00", "16:45", "school", ["maya"], "Harmony Music School"),
      E("e4", "Family dinner: tacos", d(0), "18:30", "19:30", "family", ["me", "sam", "maya", "eli"]),
      E("e5", "Eli's soccer practice", d(1), "17:00", "18:00", "school", ["eli"], "Riverside Park"),
      E("e6", "Dentist: Maya", d(2), "08:30", "09:15", "family", ["maya"]),
      E("e7", "Client call", d(3), "09:30", "10:30", "work", ["me"]),
      E("e8", "Parent-teacher night", d(3), "18:00", "19:00", "school", ["me", "sam"]),
      E("e9", "Eli's birthday party", d(5), "14:00", "16:00", "family", ["me", "sam", "maya", "eli"], "Home"),
      E("e10", "Date night", d(4), "19:00", "21:00", "family", ["me", "sam"]),
      E("e11", "Swim lessons", d(6), "10:00", "11:00", "school", ["maya", "eli"]),
      E("e12", "Book club", d(8), "19:00", "20:30", "family", ["me"]),
      E("e13", "Quarterly review", d(9), "13:00", "14:00", "work", ["me"]),
      E("e14", "Science fair", d(11), "18:00", "19:30", "school", ["maya"]),
      E("e15", "Road trip to the lake", d(12), "08:00", "", "family", ["me", "sam", "maya", "eli"]),
      E("e16", "Grocery run", d(-2), "10:00", "11:00", "family", ["sam"]),
      E("e17", "Yoga", d(-4), "07:00", "08:00", "family", ["me"]),
      E("e18", "Haircuts", d(15), "11:00", "12:00", "family", ["maya", "eli"]),
    ],
    notes: [
      { id: "n1", title: "Spring break ideas", body: "Lake house in May\nGrand Canyon road trip\nBeach week with the Carters", color: "blue", pinned: true, updatedAt: now },
      { id: "n2", title: "Wi-Fi for guests", body: "Network: Robinson-Home", color: "yellow", pinned: false, updatedAt: now },
    ],
    groceries: [
      { id: "g1", name: "Tortillas", qty: "2 packs", aisle: "Bakery", checked: false },
      { id: "g2", name: "Avocados", qty: "4", aisle: "Produce", checked: false },
      { id: "g3", name: "Strawberries", qty: "1 lb", aisle: "Produce", checked: true },
      { id: "g4", name: "Greek yogurt", qty: "2", aisle: "Dairy", checked: false },
      { id: "g5", name: "Birthday candles", qty: "1 box", aisle: "Party", checked: false },
    ],
    countdowns: [
      { id: "c1", title: "Eli's birthday", date: d(5), emoji: "🎂", color: "#22c55e" },
      { id: "c2", title: "Spring break", date: "2027-03-15", emoji: "🏖️", color: "#0ea5e9" },
    ],
  },
};
const W = (id, title, dueDate, extra = {}) => ({ id, title, dueDate, recurring: "none", done: false, ...extra });
const HE = (id, title, date, start, end, location = "") => ({ id, title, date, start, end, location, notes: "" });
const WORK = {
  tasks: [
    W("w1", "Finish the Q1 plan", d(0), { dueTime: "10:30", priority: "high" }),
    W("w2", "Reply to Dana about the budget", d(0), { dueTime: "13:00" }),
    W("w3", "Sign the vendor contract", d(0), { priority: "high" }),
    W("w4", "Prep slides for the client call", d(3), { dueTime: "09:00" }),
    W("w5", "Book the team offsite", d(4)),
    W("w6", "Expense report for December", d(-1), { done: true, doneAt: now }),
  ],
  events: [
    HE("we1", "Team stand-up", d(0), "10:00", "10:15", "Zoom"),
    HE("we2", "Lunch with Priya", d(0), "12:30", "13:30", "Green Table Café"),
    HE("we3", "Design review", d(0), "15:00", "16:00", "Room 4B"),
    HE("we4", "Client call", d(3), "09:30", "10:30", "Zoom"),
    HE("we5", "Quarterly review", d(9), "13:00", "14:00", "Board room"),
  ],
  notes: [{ id: "wn1", title: "Q1 goals", body: "Launch the new onboarding\nHire two designers\nCut support replies to 2 hours", createdAt: now, updatedAt: now }],
};
// Arise Bank (made-up banks and shops: App Store guideline 4.1) as a family's accounts look on that Monday: what /api/bank answers (components/bank/BankApp.tsx).
const acct = (id, itemId, name, mask, type, subtype, current, available, limit = null) => ({ id, itemId, name, mask, type, subtype, current, available, limit, currency: "USD" });
const tx = (id, accountId, amount, date, name, category, detailed) => ({ id, accountId, amount, date, name, merchant: name, category, detailed, pending: false, currency: "USD" });
const BANK = {
  ready: true, sandbox: false, admin: false, waiting: false, syncing: false, feedHubs: ["life"],
  items: [
    { id: "i1", institution: "Northfield Bank", added: d(-40), lastSync: now, accounts: [acct("a1", "i1", "Everyday Checking", "4821", "depository", "checking", 4286.42, 4186.42), acct("a2", "i1", "Savings", "1907", "depository", "savings", 12540.18, 12540.18)] },
    { id: "i2", institution: "Summit Card", added: d(-40), lastSync: now, accounts: [acct("a3", "i2", "Rewards Card", "1004", "credit", "credit card", 612.37, 6387.63, 7000)] },
  ],
  tx: [
    tx("x1", "a3", 86.42, d(0), "Green Grocer", "FOOD_AND_DRINK", "FOOD_AND_DRINK_GROCERIES"),
    tx("x2", "a1", 48.1, d(0), "Fuel Stop", "TRANSPORTATION", "TRANSPORTATION_GAS"),
    tx("x3", "a3", 6.25, d(0), "Corner Coffee", "FOOD_AND_DRINK", "FOOD_AND_DRINK_COFFEE"),
    tx("x4", "a1", -2450, d(-1), "Payroll: Northwind Co.", "INCOME", "INCOME_WAGES"),
    tx("x5", "a3", 34.99, d(-1), "Hometown Market", "GENERAL_MERCHANDISE", "GENERAL_MERCHANDISE_SUPERSTORES"),
    tx("x6", "a3", 15.49, d(-2), "StreamBox", "ENTERTAINMENT", "ENTERTAINMENT_TV_AND_MOVIES"),
    tx("x7", "a1", 142.6, d(-3), "City Electric", "RENT_AND_UTILITIES", "RENT_AND_UTILITIES_GAS_AND_ELECTRICITY"),
    tx("x8", "a3", 58.3, d(-3), "Burrito Bar", "FOOD_AND_DRINK", "FOOD_AND_DRINK_FAST_FOOD"),
    tx("x9", "a3", 11.99, d(-5), "Tune Club", "ENTERTAINMENT", "ENTERTAINMENT_MUSIC_AND_AUDIO"),
    tx("x10", "a1", 1850, d(-10), "Maple Court Apartments", "RENT_AND_UTILITIES", "RENT_AND_UTILITIES_RENT"),
    tx("x11", "a3", 39, d(-10), "Peak Gym", "PERSONAL_CARE", "PERSONAL_CARE_GYMS_AND_FITNESS_CENTERS"),
  ],
  subscriptions: [
    { key: "netflix", name: "StreamBox", amount: 15.49, frequency: "monthly", last: d(-2), next: d(29), count: 12, dueDay: 9, category: "ENTERTAINMENT", accountId: "a3" },
    { key: "spotify", name: "Tune Club", amount: 11.99, frequency: "monthly", last: d(-5), next: d(26), count: 12, dueDay: 6, category: "ENTERTAINMENT", accountId: "a3" },
    { key: "planet-fitness", name: "Peak Gym", amount: 39, frequency: "monthly", last: d(-10), next: d(21), count: 8, dueDay: 1, category: "PERSONAL_CARE", accountId: "a3" },
  ],
};
// Plugin Maker with a plugin being made: a teacher's classroom plugin, with real detail (shared/pluginMaker.ts blocks).
const CLASS = {
  v: 1, id: "m-room214", name: "Room 214 Reading", tagline: "Our reading workshop: students, today's lesson and points", icon: "GraduationCap", category: "School",
  theme: { id: "violet", accent: "#6e5ae0", font: "sans", corners: "soft", surface: "white", banner: true }, layout: "stack",
  blocks: [
    { id: "goal", type: "callout", title: "", icon: "Hometown Market", tone: "blue", text: "Today's goal: find the main idea in chapter 6 and back it up with two details." },
    { id: "stats", type: "stats", title: "Today", stats: [{ label: "Students", of: "students", what: "count" }, { label: "Checked in", of: "students", what: "done" }] },
    { id: "students", type: "list", title: "Students", fields: [{ key: "f0", label: "Name", type: "text" }, { key: "f1", label: "Reading level", type: "choice", options: ["Below", "On level", "Above"] }, { key: "f2", label: "Points", type: "number" }], rowAction: { label: "Checked in", kind: "done" }, wide: true },
    { id: "plan", type: "checklist", title: "Lesson plan", items: ["Read-aloud: chapter 6", "Mini lesson: main idea", "Partner reading", "Exit ticket"] },
    { id: "timer", type: "timer", title: "Independent reading", minutes: [10, 15, 20] },
    { id: "teams", type: "counter", title: "Team points", counters: ["Eagles", "Tigers", "Sharks"], unit: "points" },
    { id: "quiz", type: "quiz", title: "Exit ticket", questions: [{ q: "The main idea of a paragraph is", choices: ["Its first word", "What it is mostly about", "Its longest sentence"], answer: 1 }, { q: "A detail should", choices: ["Support the main idea", "Start a new topic", "Be a question"], answer: 0 }] },
  ],
  actions: [{ label: "Add a student", icon: "Plus", kind: "add", block: "students" }, { label: "New day", icon: "RotateCcw", kind: "reset", block: "plan" }],
  from: "class-quiz", createdAt: 1799700000000, updatedAt: 1799700000000,
};
const kid = (id, name, level, pts) => ({ id, b: "students", v: { f0: name, f1: level, f2: pts }, at: 1799700000000 });
const MAKER = { plugins: [CLASS], listed: {}, records: { [CLASS.id]: [kid("s1", "Ava Thompson", "Above", 42), kid("s2", "Marcus Lee", "On level", 35), kid("s3", "Sofia Ramirez", "On level", 38), kid("s4", "Jayden Brooks", "Below", 27), kid("s5", "Emma Nguyen", "Above", 45), kid("s6", "Noah Patel", "On level", 31)] } };
// WorkHub Essentials' recent files (components/office/EssentialsLauncher.tsx reads /api/docs).
const ago = (min) => new Date(Date.parse(now) - min * 60000).toISOString();
const doc = (id, kind, name, min, size) => ({ id, kind, name, createdAt: ago(min + 4000), updatedAt: ago(min), size });
const DOCS = { docs: [
  doc("d1", "doc", "Q1 Plan", 18, 24800), doc("d2", "sheet", "February Budget", 52, 18400), doc("d3", "slides", "Client Kickoff", 95, 61200),
  doc("d4", "doc", "Team Offsite Agenda", 210, 9600), doc("d5", "sheet", "Sales Pipeline", 380, 33100), doc("d6", "design", "Spring Sale Flyer", 900, 74000),
  doc("d7", "slides", "Weekly Update", 1500, 40100),
] };
// The Food Diary (pages/fit, /api/fit/data): Monday's breakfast, lunch and a snack, against a 2,200 calorie goal.
const food = (id, meal, name, kcal, p, c, f, serving) => ({ id, date: DAY0, meal, name, kcal, p, c, f, servings: 1, serving });
const FIT = { data: { v: 1, onboarded: true, profile: { goal: "lose", activity: 1.4, units: "lb", kcalGoal: 2200, waterGoalMl: 2500 }, workouts: [], routines: [], recentFoods: [], weights: [], water: { [DAY0]: 1250 },
  foods: [food("f1", "breakfast", "Greek yogurt with berries", 220, 18, 24, 6, "1 bowl"), food("f2", "breakfast", "Coffee with oat milk", 60, 1, 8, 3, "12 oz"),
    food("f3", "lunch", "Chicken burrito bowl", 640, 42, 68, 20, "1 bowl"), food("f4", "snack", "Apple with almond butter", 250, 6, 28, 14, "1 apple")] } };
// Arise Email's inbox (components/mail/mailApi.ts home: /api/mail).
const mail = (id, name, email, subject, snippet, min, extra = {}) => ({ id, thread: id, folder: "inbox", from: { name, email }, to: ["jordan@arisetodo.com"], cc: [], subject, snippet, at: ago(min), read: false, starred: false, labels: [], files: 0, category: "primary", size: 4000, ...extra });
const MAIL = { ready: true, domain: "arisetodo.com", address: "jordan@arisetodo.com", accountEmail: "jordan@arisetodo.com", admin: false,
  settings: { name: "Jordan", signature: "", accounts: ["jordan.robinson@gmail.com"], labels: [], rules: [], blocked: [], templates: [], vacation: { on: false, subject: "Away", message: "" }, undoSeconds: 10, tabs: true, conversation: true, hidePictures: false, imageSenders: [], notify: { on: true, primary: true, updates: true, promotions: true, vipOnly: false, vips: [], muted: [], preview: true } },
  list: [
    mail("e1", "Priya Shah", "priya@northwind.co", "Lunch today?", "Still good for 12:30 at Green Table? I'll bring the Q1 numbers so we can go over them.", 9, { starred: true }),
    mail("e2", "Dana Wells", "dana@northwind.co", "Budget sign-off", "Can you approve the February budget by end of day? Everything else is ready to go.", 34),
    mail("e3", "Riverside Elementary", "office@riverside.k12.us", "Field trip on Friday", "Permission slips for the science museum trip are due Wednesday. Pack a lunch!", 70, { files: 1 }),
    mail("e4", "Harmony Music School", "hello@harmonymusic.org", "Maya's spring recital", "Save the date: the spring recital is March 6 at 6 PM in the main hall.", 140, { read: true }),
    mail("e5", "Northfield Bank", "statements@northfield.example", "Your statement is ready", "Your January statement for Everyday Checking is ready to view.", 260, { read: true, category: "updates" }),
    mail("e6", "Sam", "sam@family.me", "Tacos tonight", "I'll grab avocados and tortillas on the way home. Need anything else?", 300, { read: true }),
    mail("e7", "SkyWay Air", "deltaairlines@delta.com", "Your trip to Denver", "Check in opens 24 hours before your flight on March 15.", 520, { read: true, category: "updates", files: 1 }),
  ] };
const DEMO_API = { "/api/bank": BANK, "/api/app-data/plugin-maker": { data: MAKER, updatedAt: now }, "/api/docs": DOCS, "/api/fit/data": FIT, "/api/mail": MAIL };
const ME = { id: -4242, username: "jordan", displayName: "Jordan", isAdmin: false, role: "todo", accountApproved: true, approvedByTeacher: true, assessmentPromptShown: true, mustChangePassword: false };
/** Runs in every page and frame before the app: the account above, Jordan's name (lib/sampleMode.ts sampleName), and
 *  the website-only "Get the app" card put away. */
const seed = ({ ws, work, me, at, demo }) => {
  try {
    const k = "arise-sample:workspace:todo";
    if (!sessionStorage.getItem(k)) sessionStorage.setItem(k, JSON.stringify({ workspace: ws, updatedAt: at }));
    const w = "arise-sample:workspace:work";
    if (!sessionStorage.getItem(w)) sessionStorage.setItem(w, JSON.stringify({ workspace: work, updatedAt: at }));
    sessionStorage.setItem("arise-sample:arise-get-todo-app-hidden", "1");
    sessionStorage.setItem("arise-sample:display-name", me.displayName);
    sessionStorage.setItem("arise-sample:demo-api", JSON.stringify(demo));
    sessionStorage.setItem("arise-sample:maker-current", "m-room214");
  } catch { /* not this frame */ }
};
const newCtx = async (options) => {
  const ctx = await browser.newContext({ timezoneId: "America/Chicago", locale: "en-US", ...options });
  await ctx.addInitScript(seed, { ws: WORKSPACE, work: WORK, me: ME, at: now, demo: DEMO_API });
  await ctx.clock.setFixedTime(new Date(now));
  return ctx;
};

const open = async (page, hash, { dark = false } = {}) => {
  await page.goto(`${A}/duo-preview.html?sample=1`, { waitUntil: "domcontentloaded", timeout: 45000 });
  if (dark) await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate((src) => { document.body.innerHTML = `<iframe id="f" src="${src}" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>`; document.body.style.margin = "0"; }, `/#${hash}`);
  await wait(page, 8000);
  const f = page.frameLocator("#f");
  for (const name of ["Close the brief", "Not now", "Close", "Got it", "Skip"]) {
    const b = f.getByRole("button", { name, exact: true });
    if (await b.count().catch(() => 0)) { await b.first().click({ timeout: 2000 }).catch(() => {}); await wait(page, 600); }
  }
};
const click = async (p, testId) => { await p.frameLocator("#f").getByTestId(testId).first().click({ timeout: 8000 }); await wait(p, 1500); };
const text = async (p, t) => { await p.frameLocator("#f").getByText(t, { exact: false }).first().click({ timeout: 8000 }); await wait(p, 1500); };

const SHOTS = [
  ["home", (p) => open(p, "/lifehub?pane=home")],
  ["tasks", (p) => open(p, "/lifehub?pane=tasks")],
  ["calendar", (p) => open(p, "/lifehub?go=calendar")],
  ["store", (p) => open(p, "/lifehub?go=store")],
  ["apps", async (p) => { await open(p, "/lifehub?pane=tasks"); await click(p, "life-tab-apps"); }],
  ["search", (p) => open(p, "/lifehub?go=search")],
  ["grocery", (p) => open(p, "/lifehub?go=grocery")],
  ["countdowns", (p) => open(p, "/lifehub?go=countdowns")],
  ["notes", (p) => open(p, "/lifehub?go=notes")],
  ["arcade", (p) => open(p, "/pro?app=arcade")],
  ["road-mix", (p) => open(p, "/pro?app=game-road-mix")],
  ["road-mix-play", async (p) => { await open(p, "/pro?app=game-road-mix"); await p.frameLocator("#f").locator(".rt-go").click({ timeout: 8000 }); await wait(p, 9000); }],
  ["roadside", (p) => open(p, "/pro?app=game-road-roadside")],
  ["maker", (p) => open(p, "/pro?app=plugin-maker")],
  ["maker-plugs", async (p) => { await open(p, "/pro?app=plugin-maker"); await text(p, "Add a plug"); }],
  ["ai", async (p) => { await open(p, "/lifehub?pane=home"); await p.frameLocator("#f").getByRole("button", { name: "Arise Intelligence" }).first().click({ timeout: 8000 }); await wait(p, 2500); }],
  ["offline-ai", (p) => open(p, "/pro?app=offline-ai")],
  ["bank", (p) => open(p, "/pro?app=bank")],
  ["essentials", (p) => open(p, "/pro?app=essentials")],
  ["mail", (p) => open(p, "/pro?app=mail")],
  ["video-wide", (p) => open(p, "/lifehub?go=video-editor"), { width: 733, height: 627, scale: 1.5 }],
  ["video-tall", (p) => open(p, "/lifehub?go=video-editor")],
  ["video-search", async (p) => { await open(p, "/lifehub?go=search"); await p.frameLocator("#f").getByRole("textbox").first().fill("Video Editor"); await wait(p, 1200); await p.frameLocator("#f").getByText("Arise Video Editor").first().click({ timeout: 8000 }); await wait(p, 3000); }, { width: 733, height: 627, scale: 1.5 }],
  ["video", async (p) => {
    await open(p, "/lifehub?go=store&plugin=life-video-editor");
    const f = p.frameLocator("#f");
    for (const name of [/^Add/, /^Get/, /^Open/]) { const b = f.getByRole("button", { name }).first(); if (await b.count().catch(() => 0)) { await b.click({ timeout: 5000 }).catch(() => {}); await wait(p, 2500); } }
  }],
  ["fit-food", (p) => open(p, "/lifehub?go=cooked&page=food")],
  ["fit-train", (p) => open(p, "/lifehub?go=cooked&page=train")],
  ["money", (p) => open(p, "/lifehub?go=money")],
  ["workhub", (p) => open(p, "/hub")],
  ["split", (p) => open(p, "/duo")],
  ["you", (p) => open(p, "/lifehub?go=you")],
];
let n = 0;
const only = (process.env.ONLY || "").split(",").filter(Boolean);
for (const [name, go, size] of SHOTS) {
  n++;
  if (only.length && !only.includes(name)) continue;
  const ctx = await newCtx(size ? { viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, hasTouch: true } : { viewport: { width: 440, height: 868 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  if (process.env.DEBUG) page.on("console", (m) => log.push(`  [${name}] ${m.type()}: ${m.text().slice(0, 300)}`));
  if (process.env.DEBUG) page.on("pageerror", (e) => log.push(`  [${name}] error: ${String(e).slice(0, 300)}`));
  let note = "ok";
  try { await Promise.race([go(page), new Promise((_, no) => setTimeout(() => no(new Error("timed out after 90s")), 90000))]); } catch (e) { note = `FAIL ${e?.message || e}`.split("\n")[0]; }
  if (process.env.DEBUG) {
    const probe = await page.frames()[1]?.evaluate(async () => {
      const r = await fetch("/api/arise-todo/workspace", { cache: "no-store" }); const t = await r.text();
      return { status: r.status, head: t.slice(0, 300), ss: Object.keys(sessionStorage), now: new Date().toString() };
    }).catch((e) => ({ err: String(e) }));
    log.push(`  [${name}] probe: ${JSON.stringify(probe)}`);
  }
  await page.screenshot({ path: `shots/${String(n).padStart(2, "0")}-${name}.png` });
  log.push(`${name}: ${note}`); console.log(`${name}: ${note}`);
  await ctx.close();
}
await writeFile("shots/log.txt", log.join("\n") + "\n");
await browser.close();
process.exit(0);
