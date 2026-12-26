// What Arise Intelligence keeps about the person (shared/lifeAssistant.ts): kept on the LifeHub family, cleaned with it.
// Its own small file so shared/familyHub.ts can clean it without importing the assistant.

export type Area = "tasks" | "calendar" | "goals" | "food" | "fitness" | "health" | "money" | "mind" | "plugins" | "app" | "students";
export const AREAS: { id: Area; label: string; about: string }[] = [
  { id: "tasks", label: "To-dos and lists", about: "To-dos, groceries and notes" },
  { id: "calendar", label: "Calendar", about: "Events for the next two weeks" },
  { id: "goals", label: "Goals and habits", about: "Goals, habits and chores" },
  { id: "food", label: "Food diary", about: "What you ate, calories, macros and water" },
  { id: "fitness", label: "Workouts and weight", about: "Workouts, weight, goal weight and sleep" },
  { id: "health", label: "Health", about: "Medicines and how you've been feeling" },
  { id: "money", label: "Money", about: "Budget, what's left, bills, spending, income and savings goals" },
  { id: "mind", label: "Mindset", about: "Your why, vision board, Mindset goals and journal" },
  { id: "plugins", label: "Your other plugins", about: "Everything else you keep in your plugins: recipes, trips, contacts, trackers and more" },
  { id: "students", label: "Students (WorkHub)", about: "Students' names, goals, behavior, services and grades. Off unless you turn it on" },
  { id: "app", label: "Change the app", about: "Add or remove plugins, change the theme, day or night, open apps" },
];

/** What the assistant keeps about the person, on the family (synced like the rest of LifeHub). */
export type AssistantPrefs = {
  /** Things they asked it to remember ("I'm vegetarian", "My son is Leo, 7"). Newest last. */
  memory: { id: string; text: string; at: string }[];
  /** Areas it may look at; a missing key means yes. */
  share: Partial<Record<Area, boolean>>;
  /** Answer on the iPhone itself when it can (Apple's on-device model). Missing means yes. */
  local?: boolean;
  /** How their days went, as they told it (Arise Intelligence asks, like a friend would). Newest last. */
  days?: { date: string; text: string; mood?: number }[];
  /** A few friendly check-in notifications a day (iPhone app). Missing means yes. */
  checkins?: boolean;
};
export const DAYS_MAX = 90;
export const MEMORY_MAX = 60;
export const emptyAssistant = (): AssistantPrefs => ({ memory: [], share: {} });
export function cleanAssistant(raw: any): AssistantPrefs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const memory = (Array.isArray(raw.memory) ? raw.memory : [])
    .filter((m: any) => m && typeof m.text === "string" && m.text.trim())
    .slice(-MEMORY_MAX)
    .map((m: any) => ({ id: String(m.id || "").slice(0, 60) || `m${Math.random().toString(36).slice(2, 9)}`, text: m.text.trim().slice(0, 300), at: typeof m.at === "string" ? m.at.slice(0, 30) : "" }));
  const share: Partial<Record<Area, boolean>> = {};
  for (const a of AREAS) if (raw.share && typeof raw.share[a.id] === "boolean") share[a.id] = raw.share[a.id];
  const days = (Array.isArray(raw.days) ? raw.days : [])
    .filter((d: any) => d && typeof d.text === "string" && d.text.trim() && /^\d{4}-\d{2}-\d{2}$/.test(String(d.date)))
    .slice(-DAYS_MAX)
    .map((d: any) => ({ date: String(d.date), text: d.text.trim().slice(0, 400), ...(Number.isInteger(d.mood) && d.mood >= 1 && d.mood <= 5 ? { mood: d.mood } : {}) }));
  return { memory, share, ...(typeof raw.local === "boolean" ? { local: raw.local } : {}), ...(days.length ? { days } : {}), ...(typeof raw.checkins === "boolean" ? { checkins: raw.checkins } : {}) };
}
/** Students' records are off unless turned on; everything else is on unless turned off. */
export const shares = (p: AssistantPrefs | undefined, a: Area) => (a === "students" ? p?.share?.students === true : p?.share?.[a] !== false);

