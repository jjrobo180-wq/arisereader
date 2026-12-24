// What Arise Offline AI can do, for the ⓘ sheet in Ari's chat (client/src/components/ari/OfflineAriInfo.tsx), so the
// chat doesn't have to explain it in long messages. Honest: "yes" works now, "partly" works with limits, "online"
// needs the internet (a real AI model). Each has examples the person can tap to try.
export type AbilityStatus = "yes" | "partly" | "online";
export type Ability = { id: string; status: AbilityStatus; title: string; line: string; detail: string; tries: string[] };

export const ABILITIES: Ability[] = [
  { id: "questions", status: "yes", title: "Answer questions", line: "Tens of thousands of facts, with more sent from Arise's server.",
    detail: "Ari knows countries, cities, people, history, science, space, sports, health basics, food nutrition, words and more. New knowledge comes from Arise's own server whenever you're online, so it keeps getting smarter without an app update.",
    tries: ["What's the capital of Australia?", "Who invented the light bulb?", "How many calories in an avocado?"] },
  { id: "files", status: "yes", title: "Read your files", line: "Word, Excel, PowerPoint, PDFs, CSV, web pages and text.",
    detail: "Attach a file with the paperclip and Ari reads it right on your phone: what it says, the deadlines, the money and who to contact. It reads most PDFs made from documents; scans and photos of paper need the internet for now.",
    tries: ["Summarize this", "What's due and when?", "Does it mention a fee?"] },
  { id: "ask-files", status: "yes", title: "Questions about a file", line: "Ask anything about what you attached.",
    detail: "After you attach a file, ask about it in plain words. Ari finds the part that answers and shows it to you. It works best when you use words from the file.",
    tries: ["How much does it cost?", "Who do I contact about this?", "Find the word deadline"] },
  { id: "sheets", status: "yes", title: "Spreadsheet math", line: "Totals, averages, highest, lowest and counts.",
    detail: "Attach an Excel or CSV file and ask for the math. Ari adds up columns, finds averages, tells you who has the highest or lowest, and counts the rows that match.",
    tries: ["What's the total amount?", "Who has the highest score?", "How many rows say paid?"] },
  { id: "actions", status: "yes", title: "Turn files into plans", line: "To-dos, calendar events, a grocery list or a note.",
    detail: "Ari can pull the to-dos and dates out of a school notice, add a recipe's ingredients to your grocery list, or save the whole file as a note.",
    tries: ["Make to-dos from this", "Add the dates to my calendar", "Make a grocery list from this recipe"] },
  { id: "commands", status: "yes", title: "Run your day", line: "Add to-dos, events, notes, groceries and reminders.",
    detail: "Tell Ari what you need in everyday words and it does it in your app: to-dos with due dates, calendar events, notes, groceries, habits and more. Say \"undo\" to take it back.",
    tries: ["Remind me to call mom tomorrow at 5", "Add eggs and bread to my grocery list", "What's on my calendar this week?"] },
  { id: "math", status: "yes", title: "Math and conversions", line: "Calculations, percentages, units, time zones and distances.",
    detail: "Ari works out math, tips, percentages, unit conversions, dates and ages, the time in other cities and the distance between them.",
    tries: ["What's 18% of 64?", "How many cups in a liter?", "How far is Chicago from Denver?"] },
  { id: "talk", status: "yes", title: "Conversation and fun", line: "Small talk, jokes, riddles and follow-up questions.",
    detail: "Ari remembers the last few things you said, so you can ask \"what about Spain?\" or \"tell me more\". It also tells jokes and keeps you company.",
    tries: ["Tell me a joke", "How are you?", "Tell me about Japan"] },
  { id: "translate", status: "partly", title: "Translate", line: "Words and phrases in 19 languages.",
    detail: "Ari translates words and common phrases into 19 languages, including Spanish, French, Japanese and Arabic. Whole sentences of any kind need a real AI model, so they need the internet.",
    tries: ["How do you say thank you in Spanish?", "What is water in Japanese?"] },
  { id: "summaries", status: "partly", title: "Summaries", line: "The key sentences and facts, in the file's own words.",
    detail: "Ari picks the sentences that matter most plus the dates, amounts and contacts. It doesn't reword them the way an online AI would.",
    tries: ["Summarize this", "What are the main points?"] },
  { id: "photos", status: "online", title: "Read photos and scans", line: "Words in pictures need the internet for now.",
    detail: "Reading words in photos, receipts and scanned pages uses text recognition that isn't in offline Ari yet. Go online and Ari reads them right away.",
    tries: [] },
  { id: "writing", status: "online", title: "Write and reason freely", line: "Essays, rewrites, explanations and code need a real AI model.",
    detail: "Offline Ari finds and works things out; it doesn't make up new writing. For drafting an email, rewriting in another tone, explaining an idea or writing code, go online.",
    tries: [] },
  { id: "images", status: "online", title: "Make realistic pictures", line: "Image generation needs the internet.",
    detail: "Creating realistic pictures takes a large image model, so it needs the internet.",
    tries: [] },
];

export const STATUS_LABEL: Record<AbilityStatus, string> = { yes: "Works offline", partly: "Works with limits", online: "Needs the internet" };
