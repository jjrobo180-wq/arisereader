// The Plugins menu in groups (the owner, Dec 7, 2026: "group plugins in groups to stop it from being overwhelming, so
// make one for health etc, all hubs all accounts all plugins"). Every hub's menu (LifeHub, FamilyHub, your own hubs and
// WorkHub, phone and computer) puts each plugin in one group by its id and name; Home stays on top by itself.

export const MENU_GROUPS = ["Health & fitness", "Money", "Home & family", "Plan & organize", "Messages & mail", "Learn & read", "Work & school", "Games", "Fun", "More"] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

const RULES: [MenuGroup, RegExp][] = [
  ["More", /settings|plugin store|app-store|\bstore\b|password/],
  ["Fun", /quiz/],
  ["Money", /money|bank|budget|bill|subscription|loan|mortgage|\bious?\b|allowance|gift ?card|jars?\b|tip calc|coupon|debt|credit|insurance|no-spend|saving/],
  ["Health & fitness", /health|workout|fitness|\bfit\b|cooked|medicine|\bpills?\b|sleep|meditat|mood|cycle|\bbed\b|screen time|water|food diary|habit|checkup|medical|accountab|mindset|weight|\bsteps?\b|\brun\b|routine|gratitude/],
  ["Messages & mail", /messenger|\bmail\b|chat|notification|inbox|\bfeed\b|message/],
  ["Work & school", /class|student|lesson|teach|grade|school|office|\bdocs?\b|sheet|slides|\bsign\b|buddy|\bpara|sub plan|duty|attendance|seating|rubric|parent/],
  ["Home & family", /family|chore|\bkids?\b|behavior|grocer|kitchen|recipe|\bmeals?\b|\bpets?\b|potty|baby|plant|homehub|\bhome\b|\bcar\b|cleaning|upkeep|birthday|contact|relationship|date|wishlist|warrant|mileage/],
  ["Learn & read", /read|book|bible|wiki|learn|dictionary|news|history|quote|podcast|earshot|podster|inspir|journal|word/],
  ["Plan & organize", /task|calendar|goal|note|plan|countdown|project|\blists?\b|check-?in|life ?score|clock|timer|focus|trip|daily|milestone|link|bucket|poll/],
  ["Fun", /game|quiz|spinner|wartime|random|trending|watch|music|weather|restaurant|convert|city/],
];

/** Which group a plugin goes in, from its id and its name in the menu. */
export function menuGroupOf(id: string, label: string): MenuGroup {
  // Arise Arcade's games (Dec 16, 2026, the owner: "on the menu it should store it under games"): each added game, by
  // its menu id ("game-app-life-game-four", "x:game:…") or the Games folder itself, goes under Games.
  if (/^(x:)?(games$|game[:-])/.test(id)) return "Games";
  // An id's own prefixes ("x:", "sheet-", "pro-", "kit-") say where a plugin is kept, not what it's for.
  const idWords = id.toLowerCase().replace(/[-_:]/g, " ").replace(/\b(x|sheets?|pro|kit|office|app|apps|life|work|plugin)\b/g, " ");
  const words = `${idWords} ${label}`.toLowerCase();
  return RULES.find(([, re]) => re.test(words))?.[0] ?? "More";
}

/** The plugins in their groups, in MENU_GROUPS order; each group keeps the order the plugins came in. Empty groups are left out. */
export function groupMenu<T>(items: T[], idOf: (t: T) => string, labelOf: (t: T) => string): { group: MenuGroup; items: T[] }[] {
  const by = new Map<MenuGroup, T[]>();
  for (const item of items) {
    const g = menuGroupOf(idOf(item), labelOf(item));
    by.set(g, [...(by.get(g) ?? []), item]);
  }
  return MENU_GROUPS.filter((g) => by.has(g)).map((group) => ({ group, items: by.get(group)! }));
}

/** Pinned (the owner, Dec 7, 2026): any plugin can be starred into a Pinned section at the top of the menu, 20 at most. */
export const MAX_PINS = 20;
/** Pins with one plugin starred or unstarred; null when Pinned is full. */
export function togglePin(pins: string[], id: string): string[] | null {
  if (pins.includes(id)) return pins.filter((x) => x !== id);
  return pins.length >= MAX_PINS ? null : [...pins, id];
}

/** Tasks, Calendar and Notes (the owner, Dec 12, 2026: "tasks, calendar and notes need to be in their separate section
 * so it's easily accessible all the time"). Every hub's menu shows them in their own section right under Home, always
 * open, in this order, and leaves them out of Pinned and the folded groups so each shows once. */
export const ESSENTIAL_IDS = ["tasks", "calendar", "notes"] as const;
const essentialRank = (id: string) => (ESSENTIAL_IDS as readonly string[]).indexOf(id.replace(/^x:/, ""));
/** True for Tasks, Calendar and Notes. */
export const isEssential = (id: string) => essentialRank(id) >= 0;
/** The menu split into Tasks, Calendar and Notes (in that order, those the hub has) and everything else. */
export function splitMenuEssentials<T>(items: T[], idOf: (t: T) => string): { essentials: T[]; rest: T[] } {
  const essentials = items.filter((t) => isEssential(idOf(t))).sort((a, b) => essentialRank(idOf(a)) - essentialRank(idOf(b)));
  return { essentials, rest: items.filter((t) => !isEssential(idOf(t))) };
}
