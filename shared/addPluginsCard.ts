// "Add plugins": a card on Home for a new person's first 3 days, leading to the Plugin Store (the owner, Dec 28, 2026,
// picked it from the prototype: "1 & 4 make it exact like the prototype"). It starts when setup finishes, so people
// who were here before never see it, and its X hides it for good.

export const ADD_PLUGINS_DAYS = 3;

export type AddPluginsHub = "life" | "work";

/** The three plugins the card shows, by hub. LifeHub and FamilyHub use LifeHub's plugins. */
export const ADD_PLUGINS_PICKS: Record<AddPluginsHub, readonly { id: string; label: string }[]> = {
  life: [{ id: "life-fit-workouts", label: "Workouts" }, { id: "life-moneyhub", label: "Money" }, { id: "life-recipes", label: "Recipes" }],
  work: [{ id: "work-crm", label: "CRM" }, { id: "work-forms", label: "Forms" }, { id: "work-sign", label: "Sign" }],
};

export const ADD_PLUGINS_LINE: Record<AddPluginsHub, string> = {
  life: "Make the app yours. Workouts, budgets, recipes and more.",
  work: "Make the app yours. A CRM, forms, e-signing and more.",
};

/** What the phone keeps: the day setup finished, and whether the X was tapped. */
export type AddPluginsState = { from: string; hidden?: boolean };

const day = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };

/** Shown on the day setup finished and the 2 days after it, until it's hidden. */
export function showAddPlugins(state: AddPluginsState | null | undefined, today: string): boolean {
  if (!state?.from || state.hidden || !/^\d{4}-\d{2}-\d{2}$/.test(state.from)) return false;
  const days = Math.round((day(today) - day(state.from)) / 86_400_000);
  return days >= 0 && days < ADD_PLUGINS_DAYS;
}
