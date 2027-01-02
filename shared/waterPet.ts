// Water's pet (the owner, Jan 1, 2027: "allow animals to swim in the water that the user chooses ... it basically needs
// water to survive so if you don't want your animal to die you need to drink a certain amount of water, streaks open
// up more fun cuter and weird but cool type animals"). He picked the rule: every missed day (water goal not met) the
// animal gets weaker, and on the third missed day in a row it dies; then a new one can be adopted.
// Jan 2, 2027: "the user can name their fish, pet it, give it toys and take it swimming make the ocean bigger and
// allow the fish to go and swim all over the place". The animals are Microsoft Fluent Emoji 3D pictures (MIT,
// client/src/assets/water-pets/LICENSE); the toys, petting and where it may swim are worked out here too.
// Everything about health is worked out from the day-by-day water totals (FitData.water, the same on every device), so
// the only thing kept on the phone is which animal was adopted, its name, when, and today's pets
// (client/src/pages/fit/WaterPet.tsx).

export type PetKind = "real" | "cute" | "weird";
/** How it gets around: swims anywhere, drifts up and down (jellyfish), or walks along the bottom (crab). */
export type PetMoves = "swim" | "drift" | "walk";
export type PetDef = {
  id: PetId; name: string; species: string; kind: PetKind; unlock: number; blurb: string;
  /** The picture's file in client/src/assets/water-pets/. */
  art: string;
  /** Which way the picture looks: "left" ones are turned round to swim right; "front" ones never turn. */
  faces: "left" | "front";
  moves: PetMoves;
  /** Size next to a fish (1). */
  size: number;
  /** Top speed, in screen points a second. */
  speed: number;
  /** Degrees the picture is turned so it swims level (the dolphin's picture leaps upward). */
  turn?: number;
};
export type PetId =
  | "fish" | "tropical" | "blowfish" | "turtle" | "crab" | "dolphin" | "jellyfish" | "otter" | "seal" | "octopus" | "shark" | "whale";

/** The animals, in unlock order: real ones first, then cuter and weirder ones as the best streak grows. */
export const PETS: readonly PetDef[] = [
  { id: "fish", name: "Finn", species: "Blue fish", kind: "real", unlock: 0, blurb: "Round, calm and always up for a swim.", art: "fish", faces: "left", moves: "swim", size: 1, speed: 70 },
  { id: "tropical", name: "Coral", species: "Tropical fish", kind: "real", unlock: 0, blurb: "Bright, quick and a little nosy.", art: "tropical-fish", faces: "left", moves: "swim", size: 1, speed: 85 },
  { id: "blowfish", name: "Puff", species: "Pufferfish", kind: "cute", unlock: 3, blurb: "Puffs up when it's excited. It's excited a lot.", art: "blowfish", faces: "left", moves: "swim", size: 1, speed: 55 },
  { id: "turtle", name: "Shelly", species: "Sea turtle", kind: "real", unlock: 5, blurb: "Slow, steady and very patient with you.", art: "turtle", faces: "left", moves: "swim", size: 1.15, speed: 45 },
  { id: "crab", name: "Pinch", species: "Crab", kind: "cute", unlock: 7, blurb: "Scuttles sideways along the bottom.", art: "crab", faces: "front", moves: "walk", size: 0.95, speed: 60 },
  { id: "dolphin", name: "Skip", species: "Dolphin", kind: "real", unlock: 10, blurb: "Fast, playful and loves a ball.", art: "dolphin", faces: "left", moves: "swim", size: 1.25, speed: 110, turn: -38 },
  { id: "jellyfish", name: "Lumi", species: "Jellyfish", kind: "weird", unlock: 14, blurb: "Pulses softly up and down the water.", art: "jellyfish", faces: "front", moves: "drift", size: 1, speed: 35 },
  { id: "otter", name: "Mochi", species: "Sea otter", kind: "cute", unlock: 21, blurb: "Floats on its back and holds its snack.", art: "otter", faces: "left", moves: "swim", size: 1.15, speed: 75 },
  { id: "seal", name: "Pebble", species: "Seal", kind: "cute", unlock: 30, blurb: "Round, whiskery and very good at rolling.", art: "seal", faces: "left", moves: "swim", size: 1.2, speed: 80 },
  { id: "octopus", name: "Inky", species: "Octopus", kind: "weird", unlock: 45, blurb: "Eight arms, three hearts and very clever.", art: "octopus", faces: "front", moves: "drift", size: 1.1, speed: 45 },
  { id: "shark", name: "Chomp", species: "Shark", kind: "weird", unlock: 60, blurb: "Looks scary. Is actually a big softie.", art: "shark", faces: "left", moves: "swim", size: 1.35, speed: 95, turn: -14 },
  { id: "whale", name: "Nova", species: "Whale", kind: "weird", unlock: 90, blurb: "The biggest friend in the ocean.", art: "whale", faces: "left", moves: "swim", size: 1.45, speed: 50 },
];
export const PET_BY_ID: Readonly<Record<PetId, PetDef>> = Object.fromEntries(PETS.map((p) => [p.id, p])) as Record<PetId, PetDef>;
export const isPetId = (v: unknown): v is PetId => typeof v === "string" && Object.prototype.hasOwnProperty.call(PET_BY_ID, v);

/** The hand-drawn animals before Jan 2, 2027, and the picture each one became (with its old default name). */
const OLD_PETS: Record<string, [PetId, string]> = {
  goldfish: ["fish", "Goldie"], reef: ["tropical", "Coral"], turtle: ["turtle", "Shelly"], koi: ["blowfish", "Sora"],
  axolotl: ["crab", "Pip"], jelly: ["jellyfish", "Lumi"], seahorse: ["dolphin", "Dash"], manta: ["otter", "Glide"],
  narwhal: ["whale", "Nova"], angler: ["shark", "Bulb"], octopus: ["octopus", "Inky"],
};
/** A kept animal id, today's or from before Jan 2, 2027; null if it isn't one. */
export function petIdOf(v: unknown): PetId | null {
  if (isPetId(v)) return v;
  return typeof v === "string" && OLD_PETS[v] ? OLD_PETS[v][0] : null;
}

/** Missed days in a row that the animal survives; on this many it dies. */
export const DAYS_TO_DIE = 3;

/** What's kept on the phone: the animal adopted, its name, the day it came, and (once it died) the day it did.
 *  `love` counts today's pets. */
export type PetState = {
  petId: PetId; name: string; adopted: string; died?: string; best: number;
  rested?: { petId: PetId; name: string; died: string }[];
  love?: { day: string; n: number };
};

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

const cleanName = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 20).trim();

/** A new animal: one the best streak has opened (else the first). The one that died is remembered. */
export function adoptPet(state: PetState | null, petId: PetId, today: string, name?: string): PetState {
  const best = state?.best ?? 0;
  const id = unlockedPets(best).includes(petId) ? petId : PETS[0].id;
  const rested = [...(state?.rested ?? []), ...(state?.died ? [{ petId: state.petId, name: state.name, died: state.died }] : [])].slice(-20);
  const nm = cleanName(name) || PET_BY_ID[id].name;
  return { petId: id, name: nm, adopted: today, best, ...(rested.length ? { rested } : {}) };
}

/** Switching to another opened animal while this one is alive keeps its day count (it's the same tank). A name the
 *  person gave stays; a default name changes to the new animal's. */
export function swapPet(state: PetState, petId: PetId): PetState {
  if (state.died || !unlockedPets(state.best).includes(petId)) return state;
  const named = state.name !== PET_BY_ID[state.petId].name;
  return { ...state, petId, name: named ? state.name : PET_BY_ID[petId].name };
}

/** A new name (blank puts the animal's own name back). */
export function renamePet(state: PetState, name: string): PetState {
  return { ...state, name: cleanName(name) || PET_BY_ID[state.petId].name };
}

/* ───────────────────────── petting ───────────────────────── */

/** One pet (a tap on the animal). Counted per day, at most 999. */
export function petThePet(state: PetState, today: string): PetState {
  if (state.died) return state;
  const n = state.love?.day === today ? state.love.n : 0;
  return { ...state, love: { day: today, n: Math.min(999, n + 1) } };
}
/** Today's pets. */
export const petsToday = (state: PetState | null, today: string) => (state?.love?.day === today ? state.love.n : 0);
/** What the animal says about being petted today. */
export function loveLine(state: PetState, today: string): string {
  const n = petsToday(state, today);
  if (state.died) return "";
  if (n === 0) return `Tap ${state.name} to pet. Drag to move.`;
  if (n < 5) return `${state.name} loves that.`;
  if (n < 20) return `${state.name} is very happy with you.`;
  return `${state.name} thinks you're the best.`;
}

/* ───────────────────────── toys ───────────────────────── */

export type ToyId = "ball" | "bubbles" | "ring" | "duck";
/** A toy: floats on top (ball, duck), sinks slowly and drifts (ring), or rises from the bottom (bubbles). */
export type ToyDef = { id: ToyId; name: string; unlock: number; art: string; moves: "float" | "sink" | "rise" };
export const TOYS: readonly ToyDef[] = [
  { id: "ball", name: "Ball", unlock: 0, art: "toy-ball", moves: "float" },
  { id: "bubbles", name: "Bubbles", unlock: 0, art: "toy-bubbles", moves: "rise" },
  { id: "ring", name: "Ring", unlock: 3, art: "toy-ring", moves: "sink" },
  { id: "duck", name: "Duck", unlock: 7, art: "toy-duck", moves: "float" },
];
export const TOY_BY_ID: Readonly<Record<ToyId, ToyDef>> = Object.fromEntries(TOYS.map((t) => [t.id, t])) as Record<ToyId, ToyDef>;
/** The toys a best streak has opened (two from the start). */
export const unlockedToys = (best: number): ToyId[] => TOYS.filter((t) => t.unlock <= best).map((t) => t.id);

/* ───────────────────────── where it swims ───────────────────────── */

/** A part of the screen, in points: the water the animal may use (minus the buttons). */
export type Box = { left: number; top: number; right: number; bottom: number };
export type Point = { x: number; y: number };

/** The box the animal's middle may reach, so a w × h animal stays fully inside `box` (a box too small keeps its middle). */
export function petRoom(box: Box, w: number, h: number): Box {
  const cx = (box.left + box.right) / 2, cy = (box.top + box.bottom) / 2;
  const left = box.left + w / 2, right = box.right - w / 2, top = box.top + h / 2, bottom = box.bottom - h / 2;
  return { left: left <= right ? left : cx, right: left <= right ? right : cx, top: top <= bottom ? top : cy, bottom: top <= bottom ? bottom : cy };
}

export const clampPoint = (p: Point, b: Box): Point => ({ x: Math.min(b.right, Math.max(b.left, p.x)), y: Math.min(b.bottom, Math.max(b.top, p.y)) });

/** The next place to swim to, anywhere in `room` (from petRoom): far enough from `from` to cross the water, along the
 *  bottom for walkers, and mostly up or down for drifters. `rand` gives numbers in [0, 1). */
export function wanderTarget(room: Box, moves: PetMoves, from: Point | null, rand: () => number = Math.random): Point {
  const w = room.right - room.left, h = room.bottom - room.top;
  let best: Point = { x: room.left + w / 2, y: room.top + h / 2 }, bestD = -1;
  for (let i = 0; i < 6; i++) {
    let p: Point = { x: room.left + rand() * w, y: room.top + rand() * h };
    if (moves === "walk") p = { x: p.x, y: room.bottom };
    if (moves === "drift" && from) p = { x: from.x + (rand() - 0.5) * Math.min(w, 160), y: p.y };
    p = clampPoint(p, room);
    if (!from) return p;
    const d = Math.hypot(p.x - from.x, (p.y - from.y) * (moves === "drift" ? 2 : 1));
    if (d > bestD) { best = p; bestD = d; }
    if (d > Math.max(w, h) * 0.35) return p;
  }
  return best;
}

/** One step towards `to` at `speed` points a second for `dt` seconds, slowing down near it. `dir` is which way it
 *  heads across (-1 left, 1 right, 0 straight up or down). */
export function swimStep(at: Point, to: Point, speed: number, dt: number): Point & { arrived: boolean; dir: -1 | 0 | 1 } {
  const dx = to.x - at.x, dy = to.y - at.y, d = Math.hypot(dx, dy);
  const dir: -1 | 0 | 1 = Math.abs(dx) < 0.5 ? 0 : dx < 0 ? -1 : 1;
  if (d < 2) return { x: to.x, y: to.y, arrived: true, dir };
  const step = Math.min(d, Math.max(0, speed) * Math.max(0, dt) * Math.min(1, 0.35 + d / 120));
  return { x: at.x + (dx / d) * step, y: at.y + (dy / d) * step, arrived: step >= d - 0.01, dir };
}

/** The kept state, checked (animals from before Jan 2, 2027 become their new picture). null when there is none yet. */
export function cleanPetState(raw: unknown): PetState | null {
  const r = raw as (Partial<PetState> & { petId?: unknown }) | null;
  if (!r || typeof r !== "object") return null;
  const petId = petIdOf(r.petId);
  if (!petId || typeof r.adopted !== "string" || !DAY.test(r.adopted)) return null;
  const oldName = typeof r.petId === "string" && !isPetId(r.petId) ? OLD_PETS[r.petId]?.[1] : undefined;
  const kept = cleanName(r.name);
  const name = kept && kept !== oldName ? kept : PET_BY_ID[petId].name;
  const best = Number.isFinite(Number(r.best)) ? Math.max(0, Math.min(10000, Math.floor(Number(r.best)))) : 0;
  const rested = Array.isArray(r.rested)
    ? r.rested.map((x) => ({ x, id: petIdOf(x?.petId) })).filter(({ x, id }) => id && typeof x.died === "string" && DAY.test(x.died))
      .map(({ x, id }) => ({ petId: id as PetId, name: cleanName(x.name) || PET_BY_ID[id as PetId].name, died: x.died })).slice(-20)
    : [];
  const love = r.love && typeof r.love === "object" && typeof r.love.day === "string" && DAY.test(r.love.day) && Number.isFinite(Number(r.love.n))
    ? { day: r.love.day, n: Math.max(0, Math.min(999, Math.floor(Number(r.love.n)))) } : undefined;
  return {
    petId, name, adopted: r.adopted, best,
    ...(typeof r.died === "string" && DAY.test(r.died) ? { died: r.died } : {}),
    ...(rested.length ? { rested } : {}),
    ...(love ? { love } : {}),
  };
}
