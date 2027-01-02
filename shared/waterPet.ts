// Water's pet (the owner, Jan 1, 2027: "allow animals to swim in the water that the user chooses ... it basically needs
// water to survive so if you don't want your animal to die you need to drink a certain amount of water, streaks open
// up more fun cuter and weird but cool type animals"). He picked the rule: every missed day (water goal not met) the
// animal gets weaker, and on the third missed day in a row it dies; then a new one can be adopted.
// Everything here is worked out from the day-by-day water totals (FitData.water, the same on every device), so the
// only thing kept on the phone is which animal was adopted and when (client/src/pages/fit/WaterPet.tsx).

export type PetKind = "real" | "cute" | "weird";
export type PetDef = { id: PetId; name: string; species: string; kind: PetKind; unlock: number; blurb: string };
export type PetId =
  | "goldfish" | "reef" | "turtle" | "koi" | "axolotl" | "jelly" | "seahorse" | "manta" | "narwhal" | "angler" | "octopus";

/** The animals, in unlock order: real ones first, then cuter and weirder ones as the best streak grows. */
export const PETS: readonly PetDef[] = [
  { id: "goldfish", name: "Goldie", species: "Goldfish", kind: "real", unlock: 0, blurb: "A classic. Calm, shiny and always hungry for a clean tank." },
  { id: "reef", name: "Coral", species: "Reef fish", kind: "real", unlock: 0, blurb: "Orange with white bands, darting through the water." },
  { id: "turtle", name: "Shelly", species: "Sea turtle", kind: "real", unlock: 3, blurb: "Slow, steady and very patient with you." },
  { id: "koi", name: "Sora", species: "Koi", kind: "real", unlock: 5, blurb: "A long, graceful swimmer with painted scales." },
  { id: "axolotl", name: "Pip", species: "Axolotl", kind: "cute", unlock: 7, blurb: "Always smiling, with frilly pink gills." },
  { id: "jelly", name: "Lumi", species: "Moon jelly", kind: "cute", unlock: 10, blurb: "Glows softly and pulses through the water." },
  { id: "seahorse", name: "Dash", species: "Seahorse", kind: "cute", unlock: 14, blurb: "Tiny, upright and surprisingly brave." },
  { id: "manta", name: "Glide", species: "Manta ray", kind: "weird", unlock: 21, blurb: "Flies through the water on huge wings." },
  { id: "narwhal", name: "Nova", species: "Narwhal", kind: "weird", unlock: 30, blurb: "The unicorn of the sea, with one long spiral tusk." },
  { id: "angler", name: "Bulb", species: "Anglerfish", kind: "weird", unlock: 45, blurb: "From the deep sea, with its own little light." },
  { id: "octopus", name: "Inky", species: "Octopus", kind: "weird", unlock: 60, blurb: "Eight arms, three hearts and very clever." },
];
export const PET_BY_ID: Readonly<Record<PetId, PetDef>> = Object.fromEntries(PETS.map((p) => [p.id, p])) as Record<PetId, PetDef>;
export const isPetId = (v: unknown): v is PetId => typeof v === "string" && v in PET_BY_ID;

/** Missed days in a row that the animal survives; on this many it dies. */
export const DAYS_TO_DIE = 3;

/** What's kept on the phone: the animal adopted, its name, the day it came, and (once it died) the day it did. */
export type PetState = { petId: PetId; name: string; adopted: string; died?: string; best: number; rested?: { petId: PetId; name: string; died: string }[] };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A local day key (YYYY-MM-DD) moved by `n` days. */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
const before = (a: string, b: string) => a < b;

export const dayMet = (water: Record<string, number>, day: string, goal: number) => (water[day] ?? 0) >= goal;

/** Goal days in a row: up to today if today is met, else up to yesterday (today isn't over yet). */
export function waterStreak(water: Record<string, number>, goal: number, today: string): number {
  let day = dayMet(water, today, goal) ? today : shiftDay(today, -1), n = 0;
  while (dayMet(water, day, goal) && n < 3660) { n++; day = shiftDay(day, -1); }
  return n;
}

/** Whole days missed in a row before today, since the animal came (today doesn't count until it's over). */
export function missedInRow(water: Record<string, number>, goal: number, today: string, since: string): number {
  let day = shiftDay(today, -1), n = 0;
  while (!before(day, since) && !dayMet(water, day, goal) && n < 400) { n++; day = shiftDay(day, -1); }
  return n;
}

/** The first day the animal had missed DAYS_TO_DIE days in a row, or "" if it never did (it died that day). */
export function deathDay(water: Record<string, number>, goal: number, today: string, since: string): string {
  let run = 0;
  for (let day = since; before(day, today); day = shiftDay(day, 1)) {
    run = dayMet(water, day, goal) ? 0 : run + 1;
    if (run >= DAYS_TO_DIE) return day;
  }
  return "";
}

export type PetHealth = { status: "thriving" | "happy" | "thirsty" | "weak" | "rest"; health: number; missed: number; line: string };
/** How the animal is doing: each missed day takes a third of its strength; today's water brings it back up. */
export function petHealth(state: PetState, water: Record<string, number>, goal: number, today: string): PetHealth {
  if (state.died) return { status: "rest", health: 0, missed: DAYS_TO_DIE, line: `${state.name} is resting now.` };
  const missed = missedInRow(water, goal, today, state.adopted);
  const todayPart = Math.min(1, (water[today] ?? 0) / Math.max(1, goal));
  if (dayMet(water, today, goal)) return { status: "thriving", health: 1, missed: 0, line: `${state.name} is thriving. Goal met today.` };
  const base = missed === 0 ? 0.7 : missed === 1 ? 0.4 : 0.15;
  const health = Math.min(1, base + todayPart * 0.3);
  if (missed === 0) return { status: health > 0.82 ? "thriving" : "happy", health, missed, line: `${state.name} is happy. Keep drinking.` };
  if (missed === 1) return { status: "thirsty", health, missed, line: `${state.name} is thirsty. Yesterday's goal was missed.` };
  return { status: "weak", health, missed, line: `${state.name} is very weak. Meet today's goal or ${state.name} won't make it.` };
}

/** The animals a best streak has opened. */
export const unlockedPets = (best: number): PetId[] => PETS.filter((p) => p.unlock <= best).map((p) => p.id);
/** The next animal to earn, and how many streak days it needs. */
export function nextUnlock(best: number): PetDef | null { return PETS.find((p) => p.unlock > best) ?? null; }

/** Brings the kept state up to date: the best streak (which opens animals), and the animal's death if it missed
 *  DAYS_TO_DIE days in a row. Returns the same object when nothing changed. */
export function settlePet(state: PetState, water: Record<string, number>, goal: number, today: string): PetState {
  const best = Math.max(state.best, waterStreak(water, goal, today));
  const died = state.died || deathDay(water, goal, today, state.adopted) || undefined;
  if (best === state.best && died === state.died) return state;
  return { ...state, best, ...(died ? { died } : {}) };
}

/** A new animal: one the best streak has opened (else the first). The one that died is remembered. */
export function adoptPet(state: PetState | null, petId: PetId, today: string, name?: string): PetState {
  const best = state?.best ?? 0;
  const id = unlockedPets(best).includes(petId) ? petId : "goldfish";
  const rested = [...(state?.rested ?? []), ...(state?.died ? [{ petId: state.petId, name: state.name, died: state.died }] : [])].slice(-20);
  const nm = (name ?? "").replace(/\s+/g, " ").trim().slice(0, 20) || PET_BY_ID[id].name;
  return { petId: id, name: nm, adopted: today, best, ...(rested.length ? { rested } : {}) };
}

/** Switching to another opened animal while this one is alive keeps its day count (it's the same tank). */
export function swapPet(state: PetState, petId: PetId): PetState {
  if (state.died || !unlockedPets(state.best).includes(petId)) return state;
  return { ...state, petId, name: PET_BY_ID[petId].name };
}

/** The kept state, checked. null when there is none yet. */
export function cleanPetState(raw: unknown): PetState | null {
  const r = raw as Partial<PetState> | null;
  if (!r || typeof r !== "object" || !isPetId(r.petId) || typeof r.adopted !== "string" || !DAY.test(r.adopted)) return null;
  const name = typeof r.name === "string" && r.name.trim() ? r.name.trim().slice(0, 20) : PET_BY_ID[r.petId].name;
  const best = Number.isFinite(Number(r.best)) ? Math.max(0, Math.min(10000, Math.floor(Number(r.best)))) : 0;
  const rested = Array.isArray(r.rested) ? r.rested.filter((x) => x && isPetId(x.petId) && typeof x.died === "string" && DAY.test(x.died)).map((x) => ({ petId: x.petId, name: String(x.name || PET_BY_ID[x.petId].name).slice(0, 20), died: x.died })).slice(-20) : [];
  return { petId: r.petId, name, adopted: r.adopted, best, ...(typeof r.died === "string" && DAY.test(r.died) ? { died: r.died } : {}), ...(rested.length ? { rested } : {}) };
}
