// Send a recipe from the Recipe Box to Food Diary (Dec 31, 2026): the two plugins stay separate, and this sheet is the
// bridge. It fills in the numbers for one serving from the recipe itself: the ones written on it (the Healthy ones),
// or worked out from its ingredients on the phone (shared/recipeNutrition.ts), with no AI (the owner, Jan 1, 2027).
// Everything can be changed first, and the servings you ate go up and down in halves. Then: which meal, how many servings, and whether
// it's a daily meal. It writes to the same Health & Fitness data Food Diary reads (pages/fit/fitStore.ts).
import { useState } from "react";
import { Minus, Plus, Repeat } from "lucide-react";
import type { Meal } from "@shared/fit";
import { ALL_DAYS, DAY_LETTERS, addDailyMeal, entryFromRecipe, mealNow, recipeNumbers } from "@shared/foodDiary";
import { planRecipe } from "@shared/mealPrepPlus";
import { prepStart, weekDays } from "@shared/fitMealPrep";
import { dayKey } from "@shared/fit";
import { useFitData } from "@/pages/fit/fitStore";
import { recipeNutrition } from "@shared/recipeNutrition";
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
  const written = recipeNumbers(recipe.tags);
  const worked = recipeNutrition(recipe.ingredients, recipe.servings);
  const known: { kcal?: number; p?: number; c?: number; f?: number } = written.kcal != null ? written : worked.kcal > 0 ? worked : {};
  const [kcal, setKcal] = useState(known.kcal != null ? String(known.kcal) : "");
  const [p, setP] = useState(known.p != null ? String(known.p) : "");
  const [c, setC] = useState(known.c != null ? String(known.c) : "");
  const [f, setF] = useState(known.f != null ? String(known.f) : "");
  const [meal, setMeal] = useState<Meal>(mealNow());
  const [servings, setServings] = useState("1");
  const [daily, setDaily] = useState(false);
  const [days, setDays] = useState<number[]>([...ALL_DAYS]);
  // Log it today, or plan it on a day of this week's Meal Prep (its ingredients go on the grocery list).
  const [mode, setMode] = useState<"log" | "plan">("log");
  const prep = fit.data.prep && (weekDays(fit.data.prep.start).includes(dayKey()) || fit.data.prep.start > dayKey()) ? fit.data.prep : null;
  const start = prep?.start ?? prepStart();
  const week = weekDays(start);
  const [planDay, setPlanDay] = useState(week.includes(dayKey()) ? dayKey() : week[0]);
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
    <div className="ltd-serv" data-testid="log-servings">
      <span><b>Servings you ate</b><span className="qp-muted">The recipe makes {recipe.servings || 1}</span></span>
      <button type="button" aria-label="Fewer servings" onClick={() => setServings(String(Math.max(0.5, (Number(servings) || 1) - 0.5)))} data-testid="log-servings-less"><Minus size={18} /></button>
      <b className="tabular-nums" style={{ minWidth: 34, textAlign: "center", fontSize: 20 }}>{servings}</b>
      <button type="button" aria-label="More servings" onClick={() => setServings(String(Math.min(20, (Number(servings) || 0) + 0.5)))} data-testid="log-servings-more"><Plus size={18} /></button>
    </div>
    <div className="ltd-totals tabular-nums" data-testid="log-totals">
      {([["cal", Number(kcal) || 0], ["protein", Number(p) || 0], ["carbs", Number(c) || 0], ["fat", Number(f) || 0]] as const).map(([l, v]) => <span key={l}><b>{Math.round(v * s)}{l === "cal" ? "" : " g"}</b>{l}</span>)}
    </div>
    <p className="qp-muted" style={{ fontSize: 13, margin: "12px 2px 6px" }}>{written.kcal != null ? "One serving, as the recipe gives it." : worked.kcal > 0 ? "One serving, worked out from the recipe's ingredients. Change anything that looks off." : "Type the numbers for one serving."}</p>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>{field("Calories", kcal, setKcal)}{field("Protein g", p, setP)}{field("Carbs g", c, setC)}{field("Fat g", f, setF)}</div>
    {mode === "log" && <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0 6px" }}>
      <Repeat size={17} aria-hidden /><span style={{ flex: 1 }}><b style={{ display: "block", fontSize: 15 }}>Make it a daily meal</b><span className="qp-muted" style={{ fontSize: 13 }}>Logs itself on the days you pick</span></span>
      <QpSwitch on={daily} onChange={setDaily} label="Make it a daily meal" testId="log-daily" />
    </div>}
    {mode === "log" && daily && <div style={{ margin: "6px 0 10px" }}><Days days={days} onChange={setDays} /></div>}
    <style>{`.ltd-serv{display:flex;align-items:center;gap:10px;margin-top:14px;padding:10px 12px;border-radius:14px;background:var(--q-raised,#f1f1ef)}.ltd-serv>span{flex:1;display:flex;flex-direction:column;font-size:15px}.ltd-serv>span .qp-muted{font-size:13px}.ltd-serv button{width:36px;height:36px;border-radius:18px;display:grid;place-items:center;background:var(--q-bg,#fff);color:inherit;border:0}
.ltd-totals{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px;text-align:center}.ltd-totals span{display:flex;flex-direction:column;font-size:12px;color:var(--q-muted,#8a8a86)}.ltd-totals b{font-size:20px;color:var(--q-strong,#1f1f1d)}`}</style>
    <div style={{ height: 12 }} />
    <QpButton kind="main" big wide onClick={log} disabled={!ok} testId="log-save">{!fit.loaded ? "Opening Food Diary…" : mode === "plan" ? "Plan it" : "Log it"}</QpButton>
  </QpSheet>;
}
