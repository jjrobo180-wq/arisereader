// Food Diary, layout B (the owner's pick on the canvas of 5 layouts per plugin, Dec 31, 2026; "must beat
// MyFitnessPal"): the day at a glance first (calories left as Goal − Food + Exercise, carbs, protein and fat, fiber,
// sodium, water and weight), then the meals. Progress has the week against the goal and the weight trend; Nutrients
// has every nutrient against its daily value; Me has the goals and the tools. Built on the shared iOS kit; the
// sheets that add and edit food are Health & Fitness's own. Same data as Health & Fitness (pages/fit/fitStore.ts).
import { useEffect, useMemo, useState } from "react";
import { Apple, BarChart3, CalendarRange, ChevronLeft, ChevronRight, Droplets, Flame, ListChecks, Plus, Repeat, ScanLine, Scale, Target, Timer, Utensils } from "lucide-react";
import { dayKey, uid, type FitData, type FoodEntry, type Meal } from "@shared/fit";
import { dayGoals } from "@shared/fitVacation";
import { NUTRIENTS, caloriesLeft, dayNutrients, exerciseKcal, logStreak, nutrientText, removeEntry, weekCalories, withDailyMeals } from "@shared/foodDiary";
import { IosBars, IosCard, IosCircle, IosGroup, IosHeader, IosLarge, IosLine, IosMeter, IosPage, IosRow, IosSeg, IosStat, IosTabs, IosTile } from "@/components/ios/IosKit";
import { PhCard, PhHead, PhHero, PhLine, PhRow, PhThumb, PlateArt, usePhotoLook } from "@/components/ios/PhotoKit";
import { pickRecipes, type Recipe as FitRecipe } from "@shared/fitRecipes";
import { Sheet } from "./fitUi";
import { AddFood, PlanSheet, WeekReport, latestKg, totals } from "./FitFood";
import { DailyMealsSheet, EditEntry } from "./FitFoodPlus";
import { FastingSheet } from "./FitFasting";
import { GroceryList, MealPrep } from "./FitMealPrep";
import { FitGrade } from "./FitGrade";
import { EatOutIos } from "./EatOutIos";
import type { Update } from "./fitStore";

export const FOOD_ACCENT = { day: "#1E7F3C", night: "#30D158", onNight: "#000000" };
const MEALS: { id: Meal; label: string }[] = [{ id: "breakfast", label: "Breakfast" }, { id: "lunch", label: "Lunch" }, { id: "dinner", label: "Dinner" }, { id: "snack", label: "Snacks" }];
const OZ = 29.5735;
type Tab = "diary" | "eat" | "progress" | "nutrients" | "me";
const kcalOf = (f: FoodEntry) => f.kcal * f.servings;

export function FoodDiaryIos({ token, data, update, say, startMeal }: { token: string | null; data: FitData; update: Update; say: (m: string) => void; startMeal?: Meal | null }) {
  const [tab, setTab] = useState<Tab>("diary");
  const [date, setDate] = useState(dayKey());
  const [adding, setAdding] = useState<{ meal: Meal; start?: "scan" | "ai" } | null>(() => (startMeal ? { meal: startMeal } : null));
  const [editing, setEditing] = useState<FoodEntry | null>(null);
  const [sheet, setSheet] = useState<"" | "plan" | "daily" | "fasting" | "grade" | "prep" | "grocery" | "report">("");
  const [range, setRange] = useState<"week" | "month">("week");
  usePhotoLook();
  const today = dayKey();
  const isToday = date === today;
  // Daily meals log themselves for today, once (shared/foodDiary.ts).
  const dueDaily = isToday && !!withDailyMeals(data, date);
  useEffect(() => { if (dueDaily) update((d) => withDailyMeals(d, date) ?? d); }, [dueDaily, date]); // eslint-disable-line react-hooks/exhaustive-deps

  const kg = latestKg(data);
  const g = dayGoals(data, kg, new Date(`${date}T12:00:00`));
  const foods = useMemo(() => data.foods.filter((f) => f.date === date), [data.foods, date]);
  const t = totals(foods);
  const exercise = exerciseKcal(data, date, kg ?? 75);
  const left = caloriesLeft(g.kcal, t.kcal, exercise);
  const nut = useMemo(() => dayNutrients(data.foods, date), [data.foods, date]);
  const streak = logStreak(data.foods, today);
  const us = data.profile.units !== "kg";
  const water = data.water[date] || 0;
  const cup = us ? 8 * OZ : 250;
  const weights = data.weights.slice(-30);
  const w0 = weights[0]?.kg, w1 = weights[weights.length - 1]?.kg;
  const wText = (k: number) => (us ? `${(k * 2.20462).toFixed(1)}` : k.toFixed(1));
  const nowMeal: Meal = (() => { const h = new Date().getHours(); return h < 10 ? "breakfast" : h < 15 ? "lunch" : h < 21 ? "dinner" : "snack"; })();
  const shift = (n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); setDate(dayKey(d)); };
  const dayLabel = isToday ? "Today" : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
  const subtitle = `${new Date(`${today}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}${streak > 1 ? ` · ${streak}-day streak` : ""}`;

  const week = weekCalories(data.foods, today);
  const month = useMemo(() => Array.from({ length: 4 }, (_, i) => {
    const end = new Date(`${today}T12:00:00Z`); end.setUTCDate(end.getUTCDate() - 7 * (3 - i));
    const days = weekCalories(data.foods, end.toISOString().slice(0, 10)).filter((d) => d.kcal > 0);
    return days.length ? Math.round(days.reduce((s, d) => s + d.kcal, 0) / days.length) : 0;
  }), [data.foods, today]);
  const logged = week.filter((d) => d.kcal > 0);
  const avg = logged.length ? Math.round(logged.reduce((s, d) => s + d.kcal, 0) / logged.length) : 0;
  const met = NUTRIENTS.filter((n) => { const v = nut.total[n.key]; return v !== undefined && (n.limit ? v <= n.dv : v >= n.dv * .8); }).length;
  const top = useMemo(() => { const c = new Map<string, number>(); for (const f of data.foods) c.set(f.name, (c.get(f.name) ?? 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""; }, [data.foods]);

  const macro = (label: string, v: number, goal: number, color: string) => <div style={{ flex: 1, minWidth: 0 }}>
    <div style={{ fontSize: 13, color: "var(--sec)" }}>{label}</div>
    <div style={{ fontSize: 15, fontWeight: 600, margin: "2px 0 6px" }}>{Math.round(v)}<span style={{ color: "var(--sec)", fontWeight: 400 }}>/{goal}g</span></div>
    <IosMeter value={goal ? v / goal : 0} color={color} /></div>;
  const tile = (label: string, value: string, unit: string, pct: number, note: string, testId: string, onClick?: () => void) =>
    <IosCard tight testId={testId} onClick={onClick}><div style={{ fontSize: 13, color: "var(--sec)" }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, margin: "2px 0 8px" }}>{value}<span style={{ fontSize: 13, fontWeight: 500, color: "var(--sec)" }}> {unit}</span></div>
      <IosMeter value={pct} /><div style={{ fontSize: 12, color: "var(--sec)", marginTop: 6 }}>{note}</div></IosCard>;
  // Food Diary A (the owner's pick, Jan 1, 2027: "look exactly like the prototype… the same theme and style on every
  // page"): the Recipes look (components/ios/PhotoKit.tsx). The day on a picture (calories left), carbs, protein and
  // fat, each meal with what's in it, recipes that fit what's left, then water and weight.
  const fits = useMemo(() => pickRecipes({ kcal: Math.max(0, left), p: Math.max(0, g.p - t.p) }, { hour: new Date().getHours() }).slice(0, 8), [left, g.p, t.p]);
  const [recipe, setRecipe] = useState<FitRecipe | null>(null);
  const logRecipe = (r: FitRecipe, meal: Meal) => {
    update((d) => ({ ...d, foods: [...d.foods, { id: uid(), date, meal, name: r.name, kcal: r.kcal, p: r.p, c: r.c, f: r.f, servings: 1, serving: "1 serving" }] }));
    say(`${r.name} is in ${MEALS.find((m) => m.id === meal)?.label.toLowerCase()}.`); setRecipe(null);
  };
  const fiber = nut.total.fiber, sodium = nut.total.sodium;

  return <IosPage accent={FOOD_ACCENT} testId="food-diary" className="ph">
    <IosLarge title="Food Diary" sub={subtitle} actions={<IosCircle label="Scan a barcode" onClick={() => setAdding({ meal: nowMeal, start: "scan" })} testId="fd-scan"><ScanLine size={19} /></IosCircle>} />
    <IosTabs value={tab} onChange={setTab} label="Food Diary pages" tabs={[{ id: "diary", label: "Diary", testId: "fd-tab-diary" }, { id: "eat", label: "Eat Out", testId: "fd-tab-eat" }, { id: "progress", label: "Progress", testId: "fd-tab-progress" }, { id: "nutrients", label: "Nutrients", testId: "fd-tab-nutrients" }, { id: "me", label: "Me", testId: "fd-tab-me" }]} />

    {tab === "diary" && <div data-testid="fd-summary">
      <PhHero art={<PlateArt name={foods[0]?.name ?? date} big />} height={220} big kicker={dayLabel}
        title={<span data-testid="fd-left">{Math.abs(left).toLocaleString("en-US")} {left < 0 ? "over" : "left"}</span>}
        line={<><span data-testid="fd-goal">{g.kcal.toLocaleString("en-US")}</span> goal · <span data-testid="fd-food">{Math.round(t.kcal).toLocaleString("en-US")}</span> eaten · <span data-testid="fd-exercise">{exercise}</span> from exercise</>}
        label={`${Math.abs(left)} calories ${left < 0 ? "over" : "left"}`} />
      <div className="ph-macros">{([["Carbs", t.c, g.c], ["Protein", t.p, g.p], ["Fat", t.f, g.f]] as const).map(([l, v, goal]) => <div key={l}>
        <p>{l}</p><p><b>{Math.round(v)}</b><span>/{goal}g</span></p><div className="ph-bar"><span style={{ width: `${Math.min(100, goal ? (v / goal) * 100 : 0)}%` }} /></div></div>)}</div>

      <div className="ph-head" style={{ marginTop: 22 }}>
        <button type="button" onClick={() => shift(-1)} aria-label="Day before" style={{ textDecoration: "none", color: "var(--label)" }}><ChevronLeft size={20} strokeWidth={2.4} /></button>
        <h2 style={{ flex: 1, textAlign: "center", fontSize: 15 }}>{dayLabel}</h2>
        <button type="button" onClick={() => shift(1)} disabled={isToday} aria-label="Next day" style={{ textDecoration: "none", color: "var(--label)", opacity: isToday ? .3 : 1 }}><ChevronRight size={20} strokeWidth={2.4} /></button>
      </div>
      {MEALS.map((m) => {
        const list = foods.filter((f) => f.meal === m.id);
        return <div key={m.id} data-testid={`fd-meal-${m.id}`}>
          <div className="ph-head" style={{ marginTop: 18 }}><h2>{m.label}</h2>{list.length > 0 && <span style={{ fontSize: 13.5, color: "var(--sec)" }}>{Math.round(list.reduce((s2, f) => s2 + kcalOf(f), 0))} cal</span>}</div>
          <div className="ph-list" style={{ marginTop: 2 }}>
            {list.map((f) => <PhLine key={f.id} onClick={() => setEditing(f)} testId="fd-entry" lead={<PhThumb name={f.name}>{f.id.startsWith("dm-") ? <Repeat size={18} /> : undefined}</PhThumb>}
              title={f.name} sub={`${f.servings !== 1 ? `${f.servings} × ` : ""}${f.serving || "1 serving"} · ${Math.round(f.c * f.servings)} g carbs · ${Math.round(f.p * f.servings)} g protein`} end={Math.round(kcalOf(f))} />)}
            <button type="button" className="ph-add" onClick={() => setAdding({ meal: m.id })} data-testid={`fd-add-${m.id}`}><Plus size={13} strokeWidth={2.4} />Add to {m.label}</button>
          </div>
        </div>;
      })}
      {foods.length > 0 && <p className="ph-note">Tap a food to change it, move it to another meal or remove it.</p>}

      {fits.length > 0 && <><PhHead title="Recipes that fit what's left" />
        <PhRow testId="fd-fits">{fits.map((r) => <PhCard key={r.id} art={<PlateArt name={r.name} />} title={r.name} meta={`${r.kcal} cal · ${r.p} g protein`} onClick={() => setRecipe(r)} />)}</PhRow></>}

      <div className="ph-list" style={{ marginTop: 24, borderTop: "1px solid var(--sep)" }}>
        <PhLine title="Water" quiet testId="fd-water" end={<span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>{us ? `${Math.round(water / cup)} of ${Math.round(data.profile.waterGoalMl / cup)} cups` : `${(water / 1000).toFixed(1)} of ${(data.profile.waterGoalMl / 1000).toFixed(1)} L`}
          <button type="button" className="ph-plus" aria-label={`Add a ${us ? "cup" : "glass"}`} onClick={() => update((d) => ({ ...d, water: { ...d.water, [date]: Math.round((d.water[date] || 0) + cup) } }))}><Plus size={16} /></button></span>} />
        <PhLine title="Weight" quiet testId="fd-weight" onClick={() => setTab("progress")} end={w1 ? `${wText(w1)} ${us ? "lb" : "kg"}${w0 && weights.length > 1 ? ` · ${w1 <= w0 ? "down" : "up"} ${wText(Math.abs(w1 - w0))} this month` : ""}` : "Log it in Me"} />
        <PhLine title="Fiber" quiet testId="fd-fiber" onClick={() => setTab("nutrients")} end={fiber !== undefined ? `${Math.round(fiber)} of 28 g` : "Log a food with a label"} />
        <PhLine title="Sodium" quiet testId="fd-sodium" onClick={() => setTab("nutrients")} end={sodium !== undefined ? `${Math.round(sodium).toLocaleString("en-US")} of 2,300 mg` : "Log a food with a label"} />
      </div>
      {isToday && <button type="button" className="ph-btn is-main is-wide" onClick={() => setAdding({ meal: nowMeal })} data-testid="fd-log"><Plus size={15} strokeWidth={2.6} />Log food</button>}
      <div style={{ height: 40 }} />
    </div>}

    {/* Eat Out, in the diary's own look (Jan 1, 2027): pages/fit/EatOutIos.tsx. */}
    {tab === "eat" && <EatOutIos data={data} update={update} say={say} />}

    {tab === "progress" && <div className="ios-stack" data-testid="fd-progress">
      <IosSeg value={range} onChange={setRange} label="Range" options={[["week", "Week"], ["month", "Month"]]} />
      <IosCard>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 14 }}>
          <IosStat label={range === "week" ? "Last 7 days, average" : "Last 4 weeks, weekly average"} value={(range === "week" ? avg : Math.round(month.filter(Boolean).reduce((s, v) => s + v, 0) / Math.max(1, month.filter(Boolean).length))).toLocaleString("en-US")} unit="cal/day" />
          {avg > 0 && <span style={{ fontSize: 13, fontWeight: 600, color: avg <= g.kcal ? "var(--a)" : "var(--orange)" }}>{Math.abs(g.kcal - avg).toLocaleString("en-US")} {avg <= g.kcal ? "under" : "over"} goal</span>}
        </div>
        {range === "week"
          ? <IosBars values={week.map((d) => d.kcal)} labels={week.map((d) => new Date(`${d.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "narrow", timeZone: "UTC" }))} height={120} goal={g.kcal} hi={6} label="Calories each day this week" />
          : <IosBars values={month} labels={["3 wk ago", "2 wk ago", "Last wk", "This wk"]} height={120} goal={g.kcal} hi={3} label="Average calories each week" />}
      </IosCard>
      <IosCard>
        <div style={{ fontSize: 13, color: "var(--sec)", marginBottom: 10 }}>Weight{weights.length > 1 ? ` · last ${weights.length} weigh-ins` : ""}</div>
        {weights.length > 1 ? <><IosLine values={weights.map((x) => x.kg)} height={80} label="Weight trend" />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13, color: "var(--sec)" }}><span>{new Date(`${weights[0].date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span><span style={{ color: "var(--label)", fontWeight: 600 }}>{wText(w1!)} {us ? "lb" : "kg"}</span></div></>
          : <div style={{ fontSize: 15, color: "var(--sec)" }}>Log your weight in Me to see the trend here.</div>}
      </IosCard>
      <IosGroup style={{ margin: 0 }}>
        <IosRow title="Weekly report" end={logged.length ? `${logged.length} of 7 days` : "No days yet"} onClick={() => setSheet("report")} testId="fd-report" />
        <IosRow title="Most-logged food" end={top ? top.split(" (")[0].slice(0, 18) : "—"} />
        <IosRow title="Nutrients met today" end={`${met} of ${NUTRIENTS.length}`} onClick={() => setTab("nutrients")} />
      </IosGroup>
    </div>}

    {tab === "nutrients" && <div data-testid="fd-nutrients">
      <div className="ios-stack"><IosCard>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}><span style={{ fontSize: 17, fontWeight: 600 }}>{dayLabel}</span><span style={{ fontSize: 13, color: "var(--sec)" }}>{nut.known} of {nut.of} foods have a label</span></div>
        {NUTRIENTS.map((n) => {
          const v = nut.total[n.key]; const p = v === undefined ? 0 : v / n.dv;
          return <div key={n.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderBottom: ".5px solid var(--sep)" }} data-testid={`fd-nutrient-${n.key}`}>
            <span style={{ width: 118, fontSize: 15 }}>{n.label}</span>
            <div style={{ flex: 1 }}><IosMeter value={p} color={n.limit && p > 1 ? "var(--orange)" : undefined} /></div>
            <span style={{ width: 76, textAlign: "right", fontSize: 15, color: "var(--sec)" }}>{nutrientText(n.key, v)}</span>
          </div>;
        })}
        <p style={{ fontSize: 13, color: "var(--sec)", margin: "10px 0 0" }}>Against the daily values on food labels. Sugar, sodium and saturated fat are limits: stay under them. Foods from a barcode, the food database or a photo bring their nutrients; quick-added calories don't.</p>
      </IosCard></div>
    </div>}

    {tab === "me" && <div data-testid="fd-me">
      <IosHeader>Goals</IosHeader>
      <IosGroup>
        <IosRow title="Calories and macros" end={`${g.kcal.toLocaleString("en-US")} cal`} lead={<IosTile color="#1E7F3C"><Target size={17} /></IosTile>} onClick={() => setSheet("plan")} testId="fd-plan" />
        <IosRow title="Log weight" end={w1 ? `${wText(w1)} ${us ? "lb" : "kg"}` : "Add"} lead={<IosTile color="#5856D6"><Scale size={17} /></IosTile>}
          onClick={() => { const v = window.prompt(`Your weight today (${us ? "lb" : "kg"})`, w1 ? wText(w1) : ""); const num = Number(v); if (!v || !Number.isFinite(num) || num <= 0) return; const k = us ? num / 2.20462 : num;
            update((d) => ({ ...d, weights: [...d.weights.filter((x) => x.date !== today), { date: today, kg: Math.round(k * 10) / 10 }].sort((a, b) => a.date.localeCompare(b.date)) })); say("Weight logged."); }} testId="fd-weigh" />
      </IosGroup>
      <IosHeader>Tools</IosHeader>
      <IosGroup>
        <IosRow title="Daily meals" sub="Food that logs itself on the days you pick" lead={<IosTile color="#0A84FF"><Repeat size={17} /></IosTile>} onClick={() => setSheet("daily")} />
        <IosRow title="Fasting" lead={<IosTile color="#FF9500"><Timer size={17} /></IosTile>} onClick={() => setSheet("fasting")} />
        <IosRow title="Grade a food" sub="Scan a label for its grade" lead={<IosTile color="#AF52DE"><ScanLine size={17} /></IosTile>} onClick={() => setSheet("grade")} />
        <IosRow title="Meal prep" lead={<IosTile color="#B45309"><CalendarRange size={17} /></IosTile>} onClick={() => setSheet("prep")} />
        <IosRow title="Grocery list" lead={<IosTile color="#34C759"><ListChecks size={17} /></IosTile>} onClick={() => setSheet("grocery")} />
        <IosRow title="Weekly report" lead={<IosTile color="#30B0C7"><BarChart3 size={17} /></IosTile>} onClick={() => setSheet("report")} />
        <IosRow title="Water" end={`+1 ${us ? "cup" : "glass"}`} lead={<IosTile color="#0A84FF"><Droplets size={17} /></IosTile>} onClick={() => { update((d) => ({ ...d, water: { ...d.water, [today]: Math.round((d.water[today] || 0) + cup) } })); say("Water added."); }} />
      </IosGroup>
    </div>}

    {adding && <AddFood token={token} meal={adding.meal} start={adding.start} date={date} data={data} update={update} onClose={() => setAdding(null)} say={say} />}
    {editing && <EditEntry entry={editing} update={update} say={say} onClose={() => setEditing(null)} />}
    {sheet === "plan" && <PlanSheet data={data} update={update} onClose={() => setSheet("")} />}
    {sheet === "daily" && <DailyMealsSheet data={data} update={update} onClose={() => setSheet("")} />}
    {sheet === "fasting" && <FastingSheet data={data} update={update} onClose={() => setSheet("")} />}
    {sheet === "grade" && <FitGrade onClose={() => setSheet("")} />}
    {sheet === "prep" && <MealPrep token={token} data={data} update={update} say={say} onClose={() => setSheet("")} onGrocery={() => setSheet("grocery")} />}
    {sheet === "grocery" && <GroceryList token={token} data={data} update={update} say={say} onClose={() => setSheet("")} />}
    {sheet === "report" && <WeekReport data={data} onClose={() => setSheet("")} />}
    {recipe && <Sheet title={recipe.name} onClose={() => setRecipe(null)} testId="fd-recipe">
      <div className="ph-card-pic" style={{ aspectRatio: "16 / 9" }}><PlateArt name={recipe.name} /></div>
      <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--fit-dim)" }}>{recipe.mins} min · serves {recipe.serves} · per serving</p>
      <p style={{ margin: "4px 0 0", fontSize: 15, color: "var(--fit-text)" }}>{recipe.kcal} cal · {recipe.p} g protein · {recipe.c} g carbs · {recipe.f} g fat</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>{MEALS.map((m) => <button key={m.id} type="button" onClick={() => logRecipe(recipe, m.id)} data-testid={`fd-recipe-log-${m.id}`}
        style={{ minHeight: 42, padding: "0 14px", borderRadius: 8, background: m.id === nowMeal ? "var(--fit-accent)" : "var(--fit-card2)", color: m.id === nowMeal ? "var(--fit-on-accent)" : "var(--fit-text)", fontWeight: 600, fontSize: 14.5 }}>Log to {m.label}</button>)}</div>
      <h3 style={{ margin: "20px 0 6px", fontSize: 17, fontWeight: 600, color: "var(--fit-text)" }}>Ingredients</h3>
      <ul style={{ margin: 0, padding: "0 0 0 18px", fontSize: 15, lineHeight: 1.6, color: "var(--fit-text)" }}>{recipe.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul>
      <h3 style={{ margin: "18px 0 6px", fontSize: 17, fontWeight: 600, color: "var(--fit-text)" }}>Steps</h3>
      <ol style={{ margin: 0, padding: "0 0 0 18px", fontSize: 15, lineHeight: 1.6, color: "var(--fit-text)" }}>{recipe.steps.map((x, i) => <li key={i} style={{ marginBottom: 6 }}>{x}</li>)}</ol>
    </Sheet>}
  </IosPage>;
}

export { removeEntry };
