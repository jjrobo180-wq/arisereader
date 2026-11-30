// Today's built-for-you workout (the Workouts screen's "Today's workout", FitSmart.tsx), as Arise Intelligence sees
// it: the same options, seed and swaps the screen keeps in this browser, without loading the Workouts screen.
import { CATALOG_BY_ID, dayKey, type FitData } from "@shared/fit";
import { generateWorkout, type Equip, type Focus, type GenItem } from "@shared/fitRecovery";

type Opts = { equip: Equip; mins: number; focus: Focus | "auto" };
const read = <T,>(k: string, d: T): T => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? d; } catch { return d; } };

export function smartPlanForAi(data: FitData): { title: string; why: string; mins: number; items: { name: string; sets: number; reps: string }[] } | null {
  try {
    const stored = read<Opts>("arise-fit-smart-options", { equip: data.profile.gym ? "mygym" : "gym", mins: 45, focus: "auto" });
    const opts: Opts = stored.equip === "mygym" && !data.profile.gym ? { ...stored, equip: "gym" } : stored;
    const gear = opts.equip === "mygym" ? data.profile.gym?.gear : undefined;
    const saved = read<{ day: string; seed: number; key: string; items?: GenItem[] } | null>("arise-fit-smart-plan", null);
    const today = dayKey();
    const key = `${opts.equip}|${opts.mins}|${opts.focus}|${data.profile.goal}|${gear?.join(",") ?? ""}`;
    const same = !!saved && saved.day === today && saved.key === key;
    const base = generateWorkout(data, { ...opts, goal: data.profile.goal, seed: same ? saved!.seed : Number(today.replace(/-/g, "")), gear });
    const items = same && saved!.items?.length ? saved!.items : base.items;
    return { title: base.title, why: base.why, mins: base.mins, items: items.map((i) => ({ name: i.name || CATALOG_BY_ID.get(i.exId)?.name || i.exId, sets: i.sets, reps: i.reps })) };
  } catch { return null; }
}
