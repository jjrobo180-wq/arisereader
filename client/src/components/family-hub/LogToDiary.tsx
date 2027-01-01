// Send a recipe from the Recipe Box to Food Diary (Dec 31, 2026): the two plugins stay separate, and this sheet is the
// bridge. It fills in the numbers for one serving when the recipe has them (the Healthy ones do), or the AI works
// them out from the ingredients; everything can be changed first. Then: which meal, how many servings, and whether
// it's a daily meal. It writes to the same Health & Fitness data Food Diary reads (pages/fit/fitStore.ts).
import { useEffect, useState } from "react";
import { Loader2, Repeat, Sparkles } from "lucide-react";
import type { Meal } from "@shared/fit";
import { ALL_DAYS, DAY_LETTERS, addDailyMeal, entryFromRecipe, mealNow, recipeNumbers } from "@shared/foodDiary";
import { planRecipe } from "@shared/mealPrepPlus";
import { prepStart, weekDays } from "@shared/fitMealPrep";
import { dayKey } from "@shared/fit";
import { useFitData } from "@/pages/fit/fitStore";
import { estimateMeal } from "@/lib/foodLookup";
import { aiOffNow } from "@/lib/aiOff";
import { QpButton, QpChips, QpField, QpSheet, QpSwitch } from "../quiet-plugin/QuietKit";

export type DiaryRecipe = { title: string; tags: string[]; ingredients: string[]; servings: number };
const MEALS: [Meal, string][] = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snack"]];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const today = () => new Date().toLocaleDateString("en-CA");

/** The seven days, in the Recipe Box's own look. */
function Days({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return <div style={{ display: "flex", gap: 6 }} role="group" aria-label="Days">{ALL_DAYS.map((d) => {
    const on = days.includes(d);
    return <button key={d} type="button" aria-pressed={on} onClick={() => onChange(on ? days.filter((x) => x !== d) : [...days, d].sort())}
      aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}
      style={{ width: 36, height: 36, borderRadius: 999, fontWeight: 700, fontSize: 13, border: 0, background: on ? "var(--q-strong, #1f1f1d)" : "var(--q-raised, #f1f1ef)", color: on ? "var(--q-bg, #fff)" : "var(--q-muted, #8a8a86)" }}>{DAY_LETTERS[d]}</button>;
  })}</div>;
}

export function LogToDiary({ recipe, token, onClose, say }: { recipe: DiaryRecipe; token: string | null; onClose: () => void; say: (m: string) => void }) {
  const fit = useFitData(token);
  const known = recipeNumbers(recipe.tags);
  const [kcal, setKcal] = useState(known.kcal != null ? String(known.kcal) : "");
  const [p, setP] = useState(known.p != null ? String(known.p) : "");
  const [c, setC] = useState(known.c != null ? String(known.c) : "");
  const [f, setF] = useState(known.f != null ? String(known.f) : "");
  const [meal, setMeal] = useState<Meal>(mealNow());
  const [servings, setServings] = useState("1");
  const [daily, setDaily] = useState(false);
  const [days, setDays] = useState<number[]>([...ALL_DAYS]);
  const [busy, setBusy] = useState(false);
  // Log it today, or plan it on a day of this week's Meal Prep (its ingredients go on the grocery list).
  const [mode, setMode] = useState<"log" | "plan">("log");
  const prep = fit.data.prep && (weekDays(fit.data.prep.start).includes(dayKey()) || fit.data.prep.start > dayKey()) ? fit.data.prep : null;
  const start = prep?.start ?? prepStart();
  const week = weekDays(start);
  const [planDay, setPlanDay] = useState(week.includes(dayKey()) ? dayKey() : week[0]);
  const [note, setNote] = useState("");
  const aiOff = aiOffNow();

  /** The AI's guess for one serving, from the ingredients (per serving = the whole recipe ÷ its servings). */
  const estimate = async () => {
    setBusy(true); setNote("");
    try {
      const foods = await estimateMeal(token, `One serving of ${recipe.title}, a recipe that serves ${recipe.servings || 1}, made with: ${recipe.ingredients.slice(0, 30).join("; ")}`, null);
      const sum = foods.reduce((t, x) => ({ kcal: t.kcal + x.calories, p: t.p + x.protein, c: t.c + x.carbs, f: t.f + x.fat }), { kcal: 0, p: 0, c: 0, f: 0 });
      if (!sum.kcal) { setNote("The AI couldn't work it out. Type the numbers in."); return; }
      setKcal(String(Math.round(sum.kcal))); setP(String(Math.round(sum.p))); setC(String(Math.round(sum.c))); setF(String(Math.round(sum.f)));
      setNote("An estimate from the AI. Change anything that looks off.");
    } catch (e: any) { setNote(e?.message || "The AI couldn't be reached. Type the numbers in."); }
    finally { setBusy(false); }
  };
  // No numbers on the recipe: ask the AI straight away (when it's on), so most people only tap Log.
  useEffect(() => { if (known.kcal == null && !aiOff && token) void estimate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const s = Number(servings) || 0;
  const ok = Number(kcal) > 0 && s > 0 && fit.loaded;
  const log = () => {
    const r = { title: recipe.title, kcal: Number(kcal) || 0, p: Number(p) || 0, c: Number(c) || 0, f: Number(f) || 0 };
    if (mode === "plan") {
      fit.update((d) => planRecipe(d, start, { id: uid(), ...r, ingredients: recipe.ingredients, date: planDay, meal, servings: s }));
      say(`${recipe.title} planned for ${new Date(`${planDay}T12:00:00`).toLocaleDateString(undefined, { weekday: "long" })} in Meal Prep.`);
      onClose(); return;
    }
    const entry = entryFromRecipe(r, { id: uid(), date: today(), meal, servings: s });
    fit.update((d) => {
      let n = { ...d, foods: [...d.foods, entry] };
      if (daily && days.length) n = addDailyMeal(n, { id: uid(), name: recipe.title, meal, days, items: [{ name: entry.name, kcal: entry.kcal, p: entry.p, c: entry.c, f: entry.f, servings: s, serving: "1 serving" }] });
      return n;
    });
    say(daily ? `Logged to Food Diary, and it logs itself ${days.length === 7 ? "every day" : "on the days you picked"}.` : `Logged ${recipe.title} to Food Diary.`);
    onClose();
  };

  const field = (label: string, v: string, set: (x: string) => void) => <QpField label={label}><input className="qp-field" inputMode="decimal" type="number" min={0} value={v} onChange={(e) => set(e.target.value)} aria-label={label} /></QpField>;
  return <QpSheet title={mode === "plan" ? "Plan in Meal Prep" : "Log to Food Diary"} onClose={onClose} testId="log-to-diary">
    <p className="qp-muted" style={{ margin: "0 0 10px" }}>{recipe.title}</p>
    <QpChips value={mode} onChange={setMode} options={[["log", "Log today"], ["plan", "Plan this week"]]} label="Log or plan" />
    {mode === "plan" && <div style={{ margin: "10px 0 0" }}><QpChips scroll value={planDay} onChange={setPlanDay} label="Day" options={week.map((d) => [d, new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })] as [string, string])} /></div>}
    <div style={{ marginTop: 10 }}><QpChips value={meal} onChange={setMeal} options={MEALS} label="Meal" /></div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
      {field("Servings you ate", servings, setServings)}{field("Calories in one serving", kcal, setKcal)}
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>{field("Protein g", p, setP)}{field("Carbs g", c, setC)}{field("Fat g", f, setF)}</div>
    {!aiOff && <QpButton onClick={() => void estimate()} disabled={busy} testId="log-estimate">{busy ? <Loader2 size={15} className="qp-spin" /> : <Sparkles size={15} />}{known.kcal != null ? "Work it out again with AI" : "Work it out with AI"}</QpButton>}
    {note && <p className="qp-muted" style={{ fontSize: 13, margin: "8px 2px" }}>{note}</p>}
    {mode === "log" && <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0 6px" }}>
      <Repeat size={17} aria-hidden /><span style={{ flex: 1 }}><b style={{ display: "block", fontSize: 15 }}>Make it a daily meal</b><span className="qp-muted" style={{ fontSize: 13 }}>Logs itself on the days you pick</span></span>
      <QpSwitch on={daily} onChange={setDaily} label="Make it a daily meal" testId="log-daily" />
    </div>}
    {mode === "log" && daily && <div style={{ margin: "6px 0 10px" }}><Days days={days} onChange={setDays} /></div>}
    <p className="qp-muted tabular-nums" style={{ fontSize: 13, margin: "8px 2px 12px" }}>Total: {Math.round((Number(kcal) || 0) * s)} cal · {Math.round((Number(p) || 0) * s)} g protein</p>
    <QpButton kind="main" big wide onClick={log} disabled={!ok} testId="log-save">{!fit.loaded ? "Opening Food Diary…" : mode === "plan" ? "Plan it" : "Log it"}</QpButton>
  </QpSheet>;
}
