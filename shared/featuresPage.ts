// arisetodo.com/features/ (the owner, Dec 13, 2026: "a full feature list, everything Todo Super App offers, from the tiny
// features to the huge plugins … and a comparison of 2 of my competitors on that same page … every feature, app
// availability, pricing, literally everything"). Linked from the homepage's footer as "All features".
//
// What's here is the hand-written part: what's built into Todo Super App, the comparison with Notion and ClickUp, the
// prices and the devices. Every plugin and Template is added by the server from the live catalog
// (server/publicStore.ts renderFeaturesPage), so the list never falls behind the Plugin Store.
//
// The competitors' facts come from their own public pages (pricing and downloads), checked on COMPARED_ON. A cell
// says only what those pages say; anything they don't say is left out rather than guessed. Update the date when
// the facts are checked again.

export const COMPARED_ON = "December 13, 2026";

/** y: built in. p: partly, or only with templates or a higher plan. n: not offered. */
export type Mark = "y" | "p" | "n";
export type Cell = [Mark, string?];
export type CompareRow = { feature: string; arise: Cell; notion: Cell; clickup: Cell };
export type CompareGroup = { title: string; rows: CompareRow[] };

export const COMPETITORS = [
  { id: "notion", name: "Notion", site: "notion.com" },
  { id: "clickup", name: "ClickUp", site: "clickup.com" },
] as const;

export const COMPARE: CompareGroup[] = [
  {
    title: "Price",
    rows: [
      { feature: "Free plan", arise: ["y", "Unlimited hubs, tasks, calendars, notes and 3 plugins"], notion: ["y", "For one person; limited blocks with 2+ members"], clickup: ["y", "60 MB of file storage"] },
      { feature: "Cheapest paid plan", arise: ["y", "$10 a month: every plugin and AI"], notion: ["y", "Plus: $10 a seat a month yearly, $12 monthly"], clickup: ["y", "Core: $9 a user a month yearly, $12 monthly"] },
      { feature: "Full AI included", arise: ["y", "In the $10 plan"], notion: ["p", "Business plan ($20–$24 a seat); a trial on Free and Plus"], clickup: ["p", "AI credits by plan (1,000–10,000 a user a month); none on Free"] },
      { feature: "AI meeting notes", arise: ["y", "1,500 minutes a month in the $10 plan"], notion: ["p", "Business plan and up"], clickup: ["y", "AI Notetaker (early access)"] },
      { feature: "Plan for teams", arise: ["y", "$12 a person a month, or $10 yearly (3–50 people)"], notion: ["y", "Business: $20 a seat yearly, $24 monthly"], clickup: ["y", "Business: $17 a user yearly, $25 monthly"] },
      { feature: "Plan for schools", arise: ["y", "Whole school $2,000 a year; district $10,000 a year"], notion: ["p", "Plus is free for one student or educator"], clickup: ["n", "Not on its pricing page"] },
    ],
  },
  {
    title: "Organizing your life and work",
    rows: [
      { feature: "Separate spaces for work, life and family", arise: ["y", "LifeHub, FamilyHub, WorkHub, plus hubs and sub-hubs you make"], notion: ["p", "Workspaces and teamspaces"], clickup: ["p", "Spaces, folders and lists"] },
      { feature: "Made for families", arise: ["y", "FamilyHub: chores, groceries, family calendar, kids' points"], notion: ["p", "With templates"], clickup: ["n", "Made for work teams"] },
      { feature: "Made for teachers and schools", arise: ["y", "WorkHub: attendance, gradebook, IEPs, lessons, para teams"], notion: ["p", "With templates"], clickup: ["p", "With templates"] },
      { feature: "To-do lists", arise: ["y"], notion: ["y"], clickup: ["y"] },
      { feature: "Kanban boards", arise: ["y"], notion: ["y"], clickup: ["y"] },
      { feature: "Calendar", arise: ["y", "In every hub"], notion: ["y", "Notion Calendar app"], clickup: ["y"] },
      { feature: "Notes and documents", arise: ["y", "Notes and Arise Docs"], notion: ["y"], clickup: ["y", "Docs and wikis"] },
      { feature: "Tables with formulas (Notion-style)", arise: ["y", "Templates, plus Arise Sheets"], notion: ["y", "Databases"], clickup: ["y", "Sheets"] },
      { feature: "Ready-made templates", arise: ["y", "Templates and the Marketplace"], notion: ["y", "Template gallery"], clickup: ["y", "Template Center"] },
      { feature: "Gantt charts", arise: ["n", "Not yet"], notion: ["p", "Timeline view"], clickup: ["y"] },
      { feature: "Whiteboards", arise: ["n", "Not yet"], notion: ["n"], clickup: ["y"] },
      { feature: "Mind maps", arise: ["y", "Mind Map plugin"], notion: ["n"], clickup: ["y"] },
      { feature: "Time tracking", arise: ["y", "Time Tracker"], notion: ["p", "With templates"], clickup: ["y"] },
      { feature: "Automations", arise: ["y", "\"When … then …\" rules, no AI needed"], notion: ["p", "Buttons on Free; database automations on paid plans"], clickup: ["y", "100 to 1 million actions a month by plan"] },
      { feature: "Built-in apps you add with one tap", arise: ["y", "PLUGINS plugins in the Plugin Store"], notion: ["p", "Connections to other apps"], clickup: ["p", "Integrations with other apps"] },
    ],
  },
  {
    title: "Office and business tools",
    rows: [
      { feature: "Spreadsheets", arise: ["y", "Arise Sheets"], notion: ["p", "Databases"], clickup: ["y", "Sheets"] },
      { feature: "Slide decks", arise: ["y", "Arise Slides"], notion: ["p", "Present any page"], clickup: ["n"] },
      { feature: "Posters, flyers and social posts", arise: ["y", "Arise Designs"], notion: ["n"], clickup: ["n"] },
      { feature: "Forms and surveys", arise: ["y", "Anyone can fill one in, no account"], notion: ["y"], clickup: ["y"] },
      { feature: "Your own website", arise: ["y", "Arise Website Maker: website, link-in-bio, Book now"], notion: ["y", "Notion Sites"], clickup: ["n"] },
      { feature: "Documents to sign (like DocuSign)", arise: ["y", "Arise Document Sign, with an audit trail"], notion: ["n"], clickup: ["n"] },
      { feature: "Email", arise: ["y", "Your own address, plus Gmail, Outlook, iCloud and Yahoo in one inbox"], notion: ["y", "Notion Mail, for Gmail"], clickup: ["p", "Email from tasks; connect Gmail"] },
      { feature: "Team chat", arise: ["y", "Channels, threads, files, polls and calls"], notion: ["n", "Comments only"], clickup: ["y", "Chat"] },
      { feature: "File storage", arise: ["y", "1 GB free; 50 GB with All Access"], notion: ["y", "5 MB a file on Free; up to 5 GB a file on paid"], clickup: ["y", "60 MB on Free; unlimited on paid"] },
      { feature: "Send a file to another device (AirDrop-style)", arise: ["y", "Drop: a code, a QR code or a link"], notion: ["n"], clickup: ["n"] },
      { feature: "Invoices, clients and a sales pipeline", arise: ["y", "Plugins and Templates"], notion: ["p", "With templates"], clickup: ["p", "CRM and templates"] },
    ],
  },
  {
    title: "Everyday life",
    rows: [
      { feature: "Budget, bills, loans and savings", arise: ["y", "Money"], notion: ["p", "With templates"], clickup: ["n"] },
      { feature: "Connect your bank", arise: ["y", "Balances, spending and subscriptions it finds"], notion: ["n"], clickup: ["n"] },
      { feature: "Meal plans and grocery list", arise: ["y", "Kitchen planner, list by aisle, what it costs"], notion: ["p", "With templates"], clickup: ["n"] },
      { feature: "Food diary, workouts, water, sleep, period and medicine", arise: ["y", "With barcode scanning and Apple Health"], notion: ["p", "With templates"], clickup: ["n"] },
      { feature: "Chores and kids' rewards", arise: ["y", "300 chores, streaks, levels and points"], notion: ["p", "With templates"], clickup: ["n"] },
      { feature: "Family location and safety", arise: ["y", "Location sharing, arrival alerts, SOS"], notion: ["n"], clickup: ["n"] },
      { feature: "Family photo vault", arise: ["y", "Albums, AI photo search, a yearly photo book"], notion: ["n"], clickup: ["n"] },
      { feature: "Podcasts, music, audiobooks and radio", arise: ["y"], notion: ["n"], clickup: ["n"] },
      { feature: "Places near you, reviews and trip plans", arise: ["y", "Arise Local"], notion: ["n"], clickup: ["n"] },
    ],
  },
  {
    title: "Working together",
    rows: [
      { feature: "Share lists, notes, calendars and boards", arise: ["y", "With people or a whole team, to view or to edit"], notion: ["y"], clickup: ["y"] },
      { feature: "Comments with @mentions", arise: ["y", "Team plan"], notion: ["y"], clickup: ["y"] },
      { feature: "Guests with no account", arise: ["y", "Share links, forms and signing links"], notion: ["y", "Guests"], clickup: ["y", "Guests"] },
      { feature: "Single sign-on (SAML SSO)", arise: ["n", "Not yet"], notion: ["p", "Business and Enterprise"], clickup: ["p", "Enterprise"] },
      { feature: "Public API for developers", arise: ["n", "Not yet"], notion: ["y"], clickup: ["y"] },
    ],
  },
];

export type DeviceRow = { device: string; arise: Cell; notion: Cell; clickup: Cell };
export const DEVICES: DeviceRow[] = [
  { device: "iPhone", arise: ["y", "App Store"], notion: ["y"], clickup: ["y"] },
  { device: "iPad", arise: ["y"], notion: ["y"], clickup: ["y"] },
  { device: "Mac", arise: ["y"], notion: ["y"], clickup: ["y"] },
  { device: "Web browser (any computer)", arise: ["y", "arisetodo.com"], notion: ["y"], clickup: ["y"] },
  { device: "Windows", arise: ["p", "In the browser"], notion: ["y"], clickup: ["y"] },
  { device: "Linux and Chromebook", arise: ["p", "In the browser"], notion: ["p", "In the browser"], clickup: ["y", "Linux app"] },
  { device: "Android", arise: ["p", "In the browser; the app comes with Todo Super App 2.0"], notion: ["y"], clickup: ["y"] },
  { device: "Apple Watch", arise: ["y"], notion: ["n"], clickup: ["y"] },
  { device: "Apple TV", arise: ["y"], notion: ["n"], clickup: ["n"] },
  { device: "Apple Vision Pro", arise: ["y", "Its own visionOS app, arriving with the next App Store update"], notion: ["n"], clickup: ["n"] },
  { device: "Home screen widgets", arise: ["y", "iPhone, iPad, Mac and Apple HomeView"], notion: ["y", "Notion Calendar widgets"], clickup: ["n", "Not on its download page"] },
  { device: "iPhone Duo and foldables", arise: ["y", "Made for two screens, plus split screen on any phone"], notion: ["n"], clickup: ["n"] },
  { device: "Siri and Shortcuts", arise: ["y"], notion: ["n", "Not on its download page"], clickup: ["n", "Not on its download page"] },
  { device: "Browser extension", arise: ["n"], notion: ["y", "Web Clipper"], clickup: ["y", "Chrome"] },
  { device: "CarPlay", arise: ["p", "Comes with Todo Super App 2.0"], notion: ["n"], clickup: ["n"] },
];

export type PricePlan = { name: string; price: string; per: string; note?: string; points: string[] };
export const PRICES: { id: "arise" | "notion" | "clickup"; name: string; plans: PricePlan[]; extras: string[] }[] = [
  {
    id: "arise", name: "Todo Super App",
    plans: [
      { name: "Free", price: "$0", per: "forever", points: ["Unlimited hubs: Work, Life, Family and your own", "Tasks, calendars, notes, chores and trackers", "Up to 3 plugins from the Plugin Store", "1 GB of storage", "5 tries of the AI"] },
      { name: "All Access", price: "$10", per: "a month", note: "Subscribe in 2026 and it never goes up", points: ["Every plugin, including the Premium ones", "AI built in, with 1,500 minutes of AI note taking a month", "50 GB of storage", "3 days free when you subscribe in the iPhone app", "Cancel anytime; nothing is deleted"] },
      { name: "Team", price: "$12", per: "a person a month", note: "$10 a person a month paid yearly", points: ["All Access for everyone, 3 to 50 people", "Shared lists, notes, calendars and boards", "Comments, @mentions and an activity feed", "Team Chat with channels, files and calls"] },
      { name: "Enterprise", price: "Custom", per: "", points: ["More than 50 people", "Lower price per person", "Invoice or purchase order"] },
      { name: "Whole school", price: "$2,000", per: "a year", points: ["Arise WorkHub for every teacher", "Up to 1,000 students", "One bill for 12 months"] },
      { name: "Whole district", price: "$10,000", per: "a year", points: ["Every school, up to 8,000 students", "One license and one bill", "Invoice or purchase order"] },
    ],
    extras: ["Teachers and parents use Arise WorkHub and LifeHub free.", "Arise Reader learning programs have plans of their own."],
  },
  {
    id: "notion", name: "Notion",
    plans: [
      { name: "Free", price: "$0", per: "a seat", points: ["For one person; blocks are limited once 2 or more people join", "5 MB a file", "7 days of page history", "A trial of Notion AI"] },
      { name: "Plus", price: "$10", per: "a seat a month, yearly", note: "$12 a seat billed monthly", points: ["Files up to 5 GB", "30 days of page history", "Database automations", "A trial of Notion AI"] },
      { name: "Business", price: "$20", per: "a seat a month, yearly", note: "$24 a seat billed monthly", points: ["Notion AI, Notion Agent and AI meeting notes", "90 days of page history", "SAML single sign-on"] },
      { name: "Enterprise", price: "Custom", per: "", points: ["SCIM, audit log and more security", "Custom page history"] },
    ],
    extras: ["Custom Agents use Notion credits: $10 for 1,000 a month.", "A custom domain for a Notion Site: $8–$10 a month per domain."],
  },
  {
    id: "clickup", name: "ClickUp",
    plans: [
      { name: "Free Forever", price: "$0", per: "a user", points: ["60 MB of storage", "100 automation actions a month", "No AI credits"] },
      { name: "Core", price: "$9", per: "a user a month, yearly", note: "$12 a user billed monthly", points: ["Unlimited storage", "1,000 AI credits a user a month", "1,000 automation actions a month"] },
      { name: "Business", price: "$17", per: "a user a month, yearly", note: "$25 a user billed monthly", points: ["1,500 AI credits a user a month", "Dashboards and unlimited whiteboards", "10,000 automation actions a month"] },
      { name: "Enterprise", price: "Custom", per: "", points: ["3,000 AI credits a user a month", "SSO, SCIM and audit trails"] },
      { name: "Max", price: "$100", per: "a user a month, yearly", note: "$120 a user billed monthly", points: ["10,000 AI credits a user a month", "Premium support"] },
    ],
    extras: ["More AI credits: $10 for 10,000."],
  },
];

/** What a year costs for one person who wants every feature and AI, at each company's cheapest plan that has it (monthly billing). */
export const ONE_PERSON_YEAR = { arise: 10 * 12, notion: 24 * 12, clickup: 25 * 12 };

/** Everything built into Todo Super App, before a single plugin is added. */
export const BUILT_IN: { title: string; items: string[] }[] = [
  { title: "Hubs", items: [
    "LifeHub for your own life, FamilyHub shared with your family, and WorkHub for work and school",
    "Make as many hubs of your own as you like, each with its own name and icon colour",
    "Sub-hubs inside a hub (a team, a location, a class), with a banner that tells you where you are",
    "Share a hub you made with a code",
    "Mirror a sub-hub to your staff or family, live, with edit and view roles, and private things kept out",
    "Arise Link keeps chosen Notes, Journal, plugins and Templates the same in every hub you link",
    "One student list (or client list) that every plugin uses",
    "Switch hubs from the top bar, or from the Hubs sheet on a phone",
  ] },
  { title: "Tasks", items: [
    "To-do lists in every hub and sub-hub",
    "Smart dates: type \"dentist tomorrow 3pm\" or \"pay rent on the 1st\" and the date and time are set for you",
    "Repeating to-dos: daily, weekly, monthly and more",
    "Important, notes, lists, due dates and times",
    "Tag people on a to-do; it shows on their own Tasks screen under \"Tagged you\"",
    "Task designs to pick from, on a computer, an iPad and a phone",
    "Kanban boards",
    "Check a to-do off from the Apple Watch, Apple TV or Vision Pro",
    "Reminders sent from Apple Reminders become to-dos",
    "Forward an email into your hub and it becomes a to-do",
  ] },
  { title: "Calendar", items: [
    "A calendar in every hub, with repeating events",
    "Move, check off or remove one day of a repeating event without touching the rest",
    "A family calendar everyone shares, with each person's colour",
    "Google Calendar connection",
    "Meeting polls: offer times, email the people who need to be there, and see which times work",
    "Your weekly free times, compared against every meeting poll",
    "A heads-up before events, to-dos and meetings",
  ] },
  { title: "Notes and documents", items: [
    "Notes with fonts, sizes, colours, headings, lists and checklists",
    "Note templates for meetings, journals, trips, budgets, IEP meetings, Bible study and more",
    "Notes with recording and Ask AI",
    "Lock a note behind your passcode",
    "Arise Docs: record and transcribe, handwriting and drawing",
    "Docs folders, pinned files, colours and files grouped by date",
    "Lock a document with Face ID in the app",
    "Sticky notes on any page, anywhere in the app, that you can move, resize, recolour and fold",
    "Arise Docs, Sheets, Slides and Designs, saved to your account",
  ] },
  { title: "Your Home and your look", items: [
    "Your own Home screen, menu, folders and order",
    "Menu looks to pick from: Quiet, Lilac panel (with a background colour you choose), Spaces rail, Side hubs and Classic",
    "Day and night modes",
    "A Widgets board on Home",
    "Full screen, with the top bar and the menu hidden",
    "A ⚡ shortcut button that opens whatever you choose",
    "Search everything in a hub in one box, even with typos (⌘K on a computer)",
    "The Daily Brief: today and what's coming up, each morning",
    "Pin up to five to-dos, events or meetings as banners across the top (WorkHub)",
  ] },
  { title: "AI", items: [
    "Add with AI: say or type anything and it lands in the right place",
    "Arise Intelligence: an AI that knows your day, adds tasks, plans your week and makes documents",
    "An AI assistant on every page",
    "1,500 minutes a month of AI note taking with Arise Notetaker",
    "AI calorie and meal estimates",
    "Smart notifications you can see and edit, for food, workouts and tasks",
    "Automations for anyone who'd rather not use AI: \"when … then …\" rules the app follows exactly",
  ] },
  { title: "Sharing and working together", items: [
    "Share a to-do list, a note, a calendar or a Kanban board with people or a whole team, to view or to edit",
    "Comments with @mentions, and an activity feed of who changed what",
    "Arise Chat: channels, 1:1 and group chats, threads, reactions, pins, polls, files, calls and send later",
    "Private share links so family can see one part of your hub, or vote in a poll, without an account",
    "Forms and surveys anyone can fill in from a link",
    "Para teams: a teacher's shared space with the paras and 1:1s who work with them",
  ] },
  { title: "Privacy and safety", items: [
    "A passcode (4 to 8 digits) for any app or note you pick, like the iPhone: unlock once, and it locks again when you leave",
    "Only a salted hash of your passcode is kept, never the passcode",
    "Notes behind a passcode never go to your TV",
    "Family Safety: location sharing, arrival alerts, driving reports and SOS",
    "Cancel anytime; nothing is deleted if you go back to Free",
  ] },
  { title: "On every device", items: [
    "iPhone, iPad and Mac apps from the App Store",
    "Any web browser at arisetodo.com, on Windows, Linux, Chromebook and Android",
    "Apple Watch: Life and Work, check things off on your wrist",
    "Apple TV: your family's day on the big screen, sign in with a code",
    "Apple Vision Pro: windows you place around the room; look and tap to check things off",
    "Widgets for iPhone, iPad, Mac and Apple HomeView: Family today and Groceries",
    "Siri and Shortcuts",
    "Share to Todo Super App from other apps",
    "Made for the iPhone Duo's two screens and other foldables, with split screen on any phone",
    "Everything syncs to your account on every device",
  ] },
  { title: "Connections", items: [
    "Google Classroom, Docs, Calendar and Gmail, from one Google sign-in",
    "Apple Health: steps, active calories and weight",
    "Apple Reminders",
    "Your bank and cards, through Plaid",
    "Email from Gmail, Outlook, iCloud, Yahoo and school or work mail",
  ] },
  { title: "Selling and the Marketplace", items: [
    "Sell your own plugins and templates in the Marketplace",
    "Arise Website Maker: a website, a link-in-bio page and Book now for your business",
    "Invoices, clients, a sales pipeline and shop inventory",
  ] },
];

export const COMING: { name: string; detail: string }[] = [
  { name: "More sellers", detail: "More creators and businesses selling plugins and templates in the Marketplace" },
  { name: "Android app", detail: "Todo Super App as an app on Android phones" },
  { name: "Home view app", detail: "Your household's day at a glance" },
  { name: "CarPlay", detail: "Your day, reminders and messages on the road" },
  { name: "Arise scholarships", detail: "Part of what Arise earns going to students" },
  { name: "Arise Reader worldwide", detail: "Free reading for students everywhere" },
];

export const SOURCES = [
  { name: "Notion pricing", url: "https://www.notion.com/pricing" },
  { name: "Notion downloads", url: "https://www.notion.com/desktop" },
  { name: "Notion Mail downloads", url: "https://www.notion.com/product/mail/download" },
  { name: "ClickUp pricing", url: "https://clickup.com/pricing" },
  { name: "ClickUp downloads", url: "https://clickup.com/download" },
  { name: "ClickUp features", url: "https://clickup.com/features" },
];
