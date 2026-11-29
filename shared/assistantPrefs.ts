// What Arise AI keeps about the person (shared/lifeAssistant.ts): kept on the LifeHub family, cleaned with it.
// Its own small file so shared/familyHub.ts can clean it without importing the assistant.

export type Area = "tasks" | "calendar" | "goals" | "food" | "fitness" | "health" | "money" | "mind";
export const AREAS: { id: Area; label: string; about: string }[] = [
  { id: "tasks", label: "To-dos and lists", about: "To-dos, groceries and notes" },
  { id: "calendar", label: "Calendar", about: "Events for the next two weeks" },
  { id: "goals", label: "Goals and habits", about: "Goals, habits and chores" },
  { id: "food", label: "Food diary", about: "What you ate, calories, macros and water" },
  { id: "fitness", label: "Workouts and weight", about: "Workouts, weight, goal weight and sleep" },
  { id: "health", label: "Health", about: "Medicines and how you've been feeling" },
  { id: "money", label: "Money", about: "Bills coming up" },
  { id: "mind", label: "Mindset", about: "Your why, vision board and Mindset goals" },
];

/** What the assistant keeps about the person, on the family (synced like the rest of LifeHub). */
export type AssistantPrefs = {
  /** Things they asked it to remember ("I'm vegetarian", "My son is Leo, 7"). Newest last. */
  memory: { id: string; text: string; at: string }[];
  /** Areas it may look at; a missing key means yes. */
  share: Partial<Record<Area, boolean>>;
};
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
  return { memory, share };
}
export const shares = (p: AssistantPrefs | undefined, a: Area) => p?.share?.[a] !== false;

