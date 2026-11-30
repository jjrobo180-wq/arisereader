// More ready-made presentations (Nov 29, 2026): work, school, family and life. Joined onto SLIDE_TEMPLATES.
import { deckFromOutline, type Deck } from "./slidesModel";

type T = { id: string; name: string; blurb: string; emoji: string; color: string; make: () => Deck };
type S = { title: string; bullets: string[]; notes?: string };
const t = (id: string, name: string, emoji: string, color: string, blurb: string, theme: string, title: string, slides: S[]): T => ({ id, name, emoji, color, blurb, make: () => deckFromOutline(theme, title, slides) });
const s = (title: string, ...bullets: string[]): S => ({ title, bullets });

export const MORE_SLIDE_TEMPLATES: T[] = [
  t("startup-pitch", "Startup pitch", "💡", "#7c3aed", "Problem, solution, market, traction and the ask.", "midnight", "Pitch", [
    s("[Company name]", "[One line: what you do]"), s("The problem", "[Who has it]", "[Why it hurts]"), s("Our solution", "[What it is]", "[Why it's better]"),
    s("How it works", "1. …", "2. …", "3. …"), s("Market", "[Who buys]", "[How many]"), s("Traction", "[Users / revenue]", "[Growth]"),
    s("Business model", "[How we make money]"), s("Team", "[Name] — [role]", "[Name] — [role]"), s("The ask", "$[ ] to [do what]"), s("Thank you", "[Email] · [Website]")]),
  t("quarterly-review", "Quarterly review", "📈", "#0284c7", "Wins, numbers, misses, lessons and next quarter.", "simple", "Quarterly review", [
    s("Q[ ] Review", "[Team] · [Date]"), s("Highlights", "…", "…", "…"), s("By the numbers", "[Metric]: [value]", "[Metric]: [value]"), s("What didn't go to plan", "…"),
    s("What we learned", "…"), s("Next quarter's goals", "1. …", "2. …", "3. …"), s("Questions?", "")]),
  t("project-update", "Project update", "🧭", "#0f766e", "Status, done, next, risks and help needed.", "ocean", "Project update", [
    s("[Project] update", "[Date]"), s("Status", "On track / At risk / Off track"), s("Done since last time", "…"), s("Next two weeks", "…"), s("Risks", "…"), s("Help needed", "…")]),
  t("training", "Training session", "🎓", "#ea580c", "Goals, steps, practice and a quick check.", "sunrise", "Training", [
    s("[Training topic]", "[Trainer] · [Date]"), s("By the end you'll be able to", "…", "…"), s("Why this matters", "…"), s("Step 1", "…"), s("Step 2", "…"), s("Step 3", "…"),
    s("Try it", "[Practice task]"), s("Quick check", "[Question]"), s("Resources", "…")]),
  t("onboarding", "New hire welcome", "👋", "#16a34a", "Welcome, the team, the first week and who to ask.", "forest", "Welcome", [
    s("Welcome to [Company]!", "[Name]"), s("Who we are", "[Mission]"), s("Meet the team", "[Name] — [role]"), s("Your first week", "Mon: …", "Tue: …", "Wed–Fri: …"), s("Tools you'll use", "…"), s("Who to ask", "…")]),
  t("all-hands", "All-hands meeting", "🏢", "#334155", "Company news, wins, shout-outs and Q&A.", "simple", "All hands", [
    s("All hands", "[Date]"), s("Big news", "…"), s("Wins", "…"), s("Shout-outs", "…"), s("What's coming", "…"), s("Q&A", "")]),
  t("sales-proposal", "Sales proposal", "🤝", "#b45309", "Their goals, your plan, pricing and next steps.", "paper", "Proposal", [
    s("Proposal for [Client]", "[Your company] · [Date]"), s("Your goals", "…"), s("Our plan", "…"), s("Timeline", "…"), s("Pricing", "[Option A] — $[ ]", "[Option B] — $[ ]"), s("Why us", "…"), s("Next steps", "…")]),
  t("science-fair", "Science fair project", "🔬", "#059669", "Question, hypothesis, experiment, results and conclusion.", "classroom", "Science fair", [
    s("[Project title]", "[Name] · [Grade]"), s("My question", "…"), s("Hypothesis", "If …, then …"), s("Materials", "…"), s("What I did", "1. …", "2. …"), s("Results", "…"), s("Conclusion", "…"), s("What I'd do next", "…")]),
  t("book-talk", "Book talk", "📚", "#7c2d12", "Characters, plot, theme and why you'd recommend it.", "paper", "Book talk", [
    s("[Book title]", "by [Author]"), s("Main characters", "…"), s("The story", "…"), s("Big idea", "…"), s("My favorite part", "…"), s("Would I recommend it?", "…")]),
  t("history-report", "History report", "🏛️", "#a16207", "Who, when, what happened, why it matters.", "paper", "History", [
    s("[Topic]", "[Name] · [Class]"), s("When and where", "…"), s("Who was involved", "…"), s("What happened", "…"), s("Why it matters today", "…"), s("Sources", "…")]),
  t("all-about-me", "All about me", "🌟", "#db2777", "Family, favorites, hobbies and goals.", "coral", "All about me", [
    s("All about [Name]", ""), s("My family", "…"), s("My favorites", "Food: …", "Color: …", "Book: …"), s("What I love to do", "…"), s("When I grow up", "…")]),
  t("class-rules-deck", "Classroom expectations", "📏", "#f59e0b", "Our rules, routines and what happens when.", "classroom", "Expectations", [
    s("Our classroom", "[Teacher] · [Room]"), s("Our rules", "Be kind", "Be safe", "Be ready"), s("Morning routine", "…"), s("When you're done early", "…"), s("If you need help", "…")]),
  t("vocab-deck", "Vocabulary words", "🔤", "#2563eb", "One word a slide: meaning, example and a picture.", "simple", "Vocabulary", [
    s("This week's words", ""), s("[Word 1]", "Means: …", "Example: …"), s("[Word 2]", "Means: …", "Example: …"), s("[Word 3]", "Means: …", "Example: …"), s("[Word 4]", "Means: …", "Example: …"), s("Quick quiz", "…")]),
  t("family-meeting", "Family meeting", "🏡", "#0d9488", "Wins, the week ahead, chores and fun plans.", "forest", "Family meeting", [
    s("Family meeting", "[Date]"), s("High fives", "…"), s("This week", "…"), s("Chores", "…"), s("Something to fix", "…"), s("Fun plan", "…")]),
  t("trip-plan-deck", "Trip plan", "✈️", "#0891b2", "Where, when, budget, the plan and packing.", "ocean", "Trip plan", [
    s("[Destination]!", "[Dates]"), s("Why we're going", "…"), s("Budget", "Travel: $", "Stay: $", "Food & fun: $"), s("Day by day", "…"), s("Packing", "…")]),
  t("birthday-slideshow", "Birthday slideshow", "🎂", "#7c3aed", "A celebration: favorite memories, wishes and photos.", "grape", "Happy birthday", [
    s("Happy birthday, [Name]!", ""), s("Remember when…", "…"), s("Things we love about you", "…"), s("Wishes", "…"), s("Here's to many more!", "")]),
  t("wedding-slideshow", "Wedding slideshow", "💍", "#be185d", "Their story, the proposal and thank-yous.", "coral", "Our story", [
    s("[Name] & [Name]", "[Date]"), s("How we met", "…"), s("The proposal", "…"), s("Our favorite adventures", "…"), s("Thank you", "…")]),
  t("memorial", "Celebration of life", "🕊️", "#64748b", "A gentle tribute: life story, memories and words.", "paper", "In loving memory", [
    s("In loving memory of [Name]", "[Years]"), s("Their story", "…"), s("What we'll remember", "…"), s("In their words", "…"), s("Thank you for being here", "")]),
  t("church-service", "Service slides", "⛪", "#1e3a8a", "Welcome, songs, reading, message and announcements.", "midnight", "Welcome", [
    s("Welcome", "[Church name]"), s("Songs", "…"), s("Reading", "[Passage]"), s("Message", "[Title]"), s("Announcements", "…")]),
  t("workshop", "Workshop", "🧩", "#ea580c", "Agenda, activities, share-outs and takeaways.", "sunrise", "Workshop", [
    s("[Workshop title]", "[Host]"), s("Agenda", "…"), s("Activity 1", "…"), s("Activity 2", "…"), s("Share-out", "…"), s("Takeaways", "…")]),
  t("product-launch", "Product launch", "🚀", "#111827", "What's new, who it's for, features and pricing.", "bold", "Launch", [
    s("Introducing [Product]", ""), s("Who it's for", "…"), s("What's new", "…"), s("Top features", "…", "…", "…"), s("Pricing", "…"), s("Available [date]", "")]),
  t("year-in-review", "Year in review", "🗓️", "#4c1d95", "Highlights by month, numbers and next year's goals.", "grape", "Year in review", [
    s("[Year] in review", ""), s("Biggest moments", "…"), s("By the numbers", "…"), s("What I learned", "…"), s("Next year's goals", "…")]),
  t("fitness-plan-deck", "Fitness plan", "💪", "#dc2626", "Goal, weekly schedule, meals and tracking.", "bold", "Fitness plan", [
    s("My fitness plan", ""), s("Goal", "…"), s("Weekly schedule", "Mon: …", "Wed: …", "Fri: …"), s("Meals", "…"), s("How I'll track it", "…")]),
  t("budget-talk", "Family budget talk", "💰", "#16a34a", "Income, spending, savings goals and changes.", "forest", "Budget", [
    s("Our budget", "[Month]"), s("Money in", "…"), s("Money out", "…"), s("Savings goals", "…"), s("What we'll change", "…")]),
  t("research", "Research presentation", "🔎", "#0369a1", "Question, method, findings and what it means.", "simple", "Research", [
    s("[Research title]", "[Name] · [Date]"), s("Question", "…"), s("Method", "…"), s("Findings", "…"), s("What it means", "…"), s("Sources", "…")]),
];
