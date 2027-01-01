// Meal Prep & Grocery List, layout D (the owner's pick on the canvas of 5 layouts per plugin, Dec 31, 2026): prep day
// as a guided timer on top, one step at a time (each planned recipe's own steps, their minutes read from the recipe,
// with a phone notification when a timer ends), and the week in the sheet pulled up under it: Plan, Recipes, Grocery
// and Prep Day. Built on the shared iOS kit; adding food uses Health & Fitness's own sheet. Same data as Health &
// Fitness (pages/fit/fitStore.ts): the plan is data.prep, the list data.grocery, prep day data.prepRun.
import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, ChefHat, Copy, MoreHorizontal, Pause, Play, Plus, Search, Share2, ShoppingCart, Trash2, UtensilsCrossed } from "lucide-react";
import { dayKey, uid, type FitData, type FoodEntry, type Meal } from "@shared/fit";
import { DIET_BY_ID } from "@shared/fitNutrition";
import { dayGoals } from "@shared/fitVacation";
import { RECIPES } from "@shared/fitRecipes";
import { groceryForPlan, groceryText, prepStart, prepSummary, sumFoods, weekDays } from "@shared/fitMealPrep";
import { MEAL_PREP_NAME, PREP_REMINDER_DEFAULT, addPrepMinutes, checkPrepStep, groceryFromPlan, nextPrep, nextPrepReminder, planRecipe, prepClock, prepDishes, prepLength, prepSteps, startPrep, togglePrep, type PrepReminder, type PrepRun } from "@shared/mealPrepPlus";
import { IosBars, IosButton, IosCard, IosCheck, IosCircle, IosEmpty, IosGroup, IosHeader, IosHero, IosMeter, IosNav, IosPage, IosPill, IosRing, IosRow, IosSeg, IosSheet, IosTabs, IosTile } from "@/components/ios/IosKit";
import { AddFood, latestKg } from "./FitFood";
import { schedulePrepReminder, schedulePrepTimer, sendToDuo } from "./FitMealPrep";
import { haptic } from "./fitUi";
import type { Update } from "./fitStore";

export const PREP_ACCENT = { day: "#B45309", night: "#FF9F0A", onNight: "#000000" };
const MEALS: { id: Meal; label: string }[] = [{ id: "breakfast", label: "Breakfast" }, { id: "lunch", label: "Lunch" }, { id: "dinner", label: "Dinner" }, { id: "snack", label: "Snacks" }];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Tab = "plan" | "recipes" | "grocery" | "prepday";
const dayName = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: "short" }) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, opts);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const selectStyle = { height: 36, borderRadius: 10, background: "var(--fill)", border: 0, padding: "0 10px", fontSize: 15 } as const;

export function MealPrepIos({ token, data, update, say, startTab }: { token: string | null; data: FitData; update: Update; say: (m: string) => void; startTab?: Tab }) {
  const prep = data.prep && (weekDays(data.prep.start).includes(dayKey()) || data.prep.start > dayKey()) ? data.prep : null;
  const start = prep?.start ?? prepStart();
  const days = weekDays(start);
  const foods = prep?.foods ?? [];
  const steps = useMemo(() => prepSteps(prep ?? undefined, RECIPES), [prep]);
  const run = data.prepRun;
  // Prep Day first when there's something to cook; picked once the plan has loaded, until a tab is tapped.
  const [picked, setTab] = useState<Tab | null>(startTab ?? null);
  const tab: Tab = picked ?? (run || steps.length ? "prepday" : "plan");
  const [menu, setMenu] = useState(false);
  const [, tick] = useState(0);
  const c = run ? prepClock(run) : null;
  const ticking = !!c && (c.running || (!c.timed && !!run?.since));
  useEffect(() => { if (!ticking) return; const t = window.setInterval(() => tick((n) => n + 1), 1000); return () => window.clearInterval(t); }, [ticking]);
  // The moment a step's timer runs out with the app open: a tap on the wrist, and a line at the bottom.
  const rang = useRef("");
  useEffect(() => { if (c?.over && run && rang.current !== `${run.at}:${run.endsAt}`) { rang.current = `${run.at}:${run.endsAt}`; haptic("success"); say(`Time's up: ${c.step?.text}.`); } });

  const setRun = (fn: (r: PrepRun) => PrepRun | undefined) => update((d) => {
    if (!d.prepRun) return d;
    const next = fn(d.prepRun);
    void schedulePrepTimer(next);
    const { prepRun: _r, ...rest } = d;
    return next ? { ...rest, prepRun: next } : rest;
  });
  const begin = () => { if (!steps.length) return; update((d) => ({ ...d, prepRun: startPrep(steps, dayKey()) })); setTab("prepday"); haptic("medium"); };
  const finish = () => { setRun(() => undefined); say("Prep day's done. Enjoy the week."); };
  const reminder = data.prepReminder ?? PREP_REMINDER_DEFAULT;
  const nextRem = nextPrepReminder(reminder);
  const prepDayName = run ? dayName(run.day, { weekday: "long" }) : reminder.on ? WEEKDAYS[reminder.day] : dayName(dayKey(), { weekday: "long" });
  const sum = useMemo(() => prepSummary({ start, foods }), [start, foods]);
  const dinners = days.filter((d) => foods.some((f) => f.date === d && f.meal === "dinner")).length;

  const hero = (() => {
    if (run && c) {
      const done = run.at >= run.steps.length;
      if (done) return <>
        <div className="mp-kicker">PREP DAY · DONE</div>
        <div style={{ margin: "16px 0 10px" }}><IosRing value={1} size={190} stroke={14}><div><Check size={44} strokeWidth={2.4} color="var(--a)" /><div style={{ fontSize: 15, color: "var(--sec)", marginTop: 4 }}>{run.steps.length} steps</div></div></IosRing></div>
        <div className="mp-pills"><IosPill kind="tint" onClick={finish} testId="mp-finish">Finish</IosPill></div>
      </>;
      const p = c.timed ? (c.total ? 1 - c.secs / c.total : 0) : 0;
      return <>
        <div className="mp-kicker" data-testid="mp-step-of">PREP DAY · STEP {run.at + 1} OF {run.steps.length}</div>
        <div style={{ margin: "16px 0 10px" }}>
          <IosRing value={c.over ? 1 : p} size={190} stroke={14} color={c.over ? "var(--orange)" : "var(--a)"} label={c.timed ? `${clock(c.secs)} left` : `${clock(c.secs)} gone`}>
            <div style={{ maxWidth: 150 }}>
              <div style={{ fontSize: 48, fontWeight: 300, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }} data-testid="mp-clock">{clock(c.secs)}</div>
              <div style={{ fontSize: 15, color: c.over ? "var(--orange)" : "var(--sec)", marginTop: 2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{c.over ? "Time's up" : c.step?.dish || c.step?.text}</div>
            </div>
          </IosRing>
        </div>
        <div className="mp-pills">
          <IosPill onClick={() => setRun((r) => addPrepMinutes(r, c.timed ? 1 : 5))} testId="mp-plus">{c.timed ? "+1 min" : "Timer 5 min"}</IosPill>
          {c.timed && !c.over && <IosPill kind="tint" onClick={() => setRun((r) => togglePrep(r))} testId="mp-pause">{c.running ? <><Pause size={14} fill="currentColor" />Pause</> : <><Play size={14} fill="currentColor" />Start</>}</IosPill>}
          <IosPill onClick={() => setRun((r) => nextPrep(r))} testId="mp-next">{run.at === run.steps.length - 1 ? "Done" : "Next step"}</IosPill>
        </div>
      </>;
    }
    if (steps.length) return <>
      <div className="mp-kicker">PREP DAY{nextRem ? ` · ${nextRem.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase()} ${nextRem.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</div>
      <div style={{ margin: "16px 0 10px" }}><IosRing value={0} size={190} stroke={14}><div><div style={{ fontSize: 48, fontWeight: 300, lineHeight: 1.1 }}>{steps.length}</div><div style={{ fontSize: 15, color: "var(--sec)" }}>steps{prepLength(steps) ? `, ${prepLength(steps)}` : ""}</div></div></IosRing></div>
      <div className="mp-pills"><IosPill kind="tint" onClick={begin} testId="mp-start"><Play size={14} fill="currentColor" />Start Prep</IosPill></div>
    </>;
    return <>
      <div className="mp-kicker">THIS WEEK</div>
      <div style={{ margin: "16px 0 10px" }}><IosRing value={dinners / 7} size={190} stroke={14}><div><div style={{ fontSize: 48, fontWeight: 300, lineHeight: 1.1 }}>{dinners}<span style={{ fontSize: 22, color: "var(--sec)" }}> of 7</span></div><div style={{ fontSize: 15, color: "var(--sec)" }}>dinners planned</div></div></IosRing></div>
      <div className="mp-pills"><IosPill kind="tint" onClick={() => setTab(foods.length ? "plan" : "recipes")} testId="mp-plan-first"><Plus size={15} />Plan a Meal</IosPill></div>
    </>;
  })();

  return <IosPage accent={PREP_ACCENT} testId="meal-prep">
    <style>{`.ios .mp-kicker{font-size:13px;font-weight:600;color:var(--a);letter-spacing:.3px;text-align:center}.ios .mp-pills{display:flex;gap:12px;justify-content:center}.ios .mp-pills .ios-pill{display:inline-flex;align-items:center;gap:6px}`}</style>
    <IosHero height={372}>
      <IosNav title={MEAL_PREP_NAME} right={<div style={{ position: "relative" }}>
        <IosCircle label="More" onClick={() => setMenu((m) => !m)} testId="mp-more"><MoreHorizontal size={19} /></IosCircle>
        {menu && <div role="menu" style={{ position: "absolute", right: 0, top: 40, zIndex: 5, width: 240, background: "var(--card)", borderRadius: 14, boxShadow: "0 10px 30px rgba(0,0,0,.22)", overflow: "hidden", color: "var(--label)", fontWeight: 400 }}>
          {([["Share grocery list", Share2, () => { setTab("grocery"); setMenu(false); void shareList(data, say); }], ["Prep day reminder", Bell, () => { setTab("prepday"); setMenu(false); }],
            ...(run ? [["End prep day", Check, () => { setMenu(false); finish(); }] as const] : []),
            ...(foods.length ? [["Start the week over", Trash2, () => { setMenu(false); if (window.confirm("Clear this week's plan?")) update((d) => { const { prepRun: _r, ...rest } = d; void schedulePrepTimer(undefined); return { ...rest, prep: undefined }; }); }] as const] : [])] as const)
            .map(([l, I, fn], i) => <button key={l} type="button" role="menuitem" onClick={fn} style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", fontSize: 17, borderTop: i ? ".5px solid var(--sep)" : 0, color: l === "Start the week over" ? "var(--red)" : undefined }}>{l}<I size={18} /></button>)}
        </div>}
      </div>} />
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 14 }}>{hero}</div>
    </IosHero>

    <IosSheet testId="mp-sheet">
      <IosTabs value={tab} onChange={setTab} label="Meal prep pages" tabs={[{ id: "plan", label: "Plan", testId: "mp-tab-plan" }, { id: "recipes", label: "Recipes", testId: "mp-tab-recipes" }, { id: "grocery", label: "Grocery", testId: "mp-tab-grocery" }, { id: "prepday", label: "Prep Day", testId: "mp-tab-prepday" }]} />
      {tab === "plan" && <PlanTab token={token} data={data} update={update} say={say} start={start} days={days} foods={foods} sum={sum} />}
      {tab === "recipes" && <RecipesTab data={data} update={update} say={say} start={start} days={days} />}
      {tab === "grocery" && <GroceryTab token={token} data={data} update={update} say={say} hasPlan={foods.length > 0} />}
      {tab === "prepday" && <PrepDayTab update={update} say={say} run={run} steps={steps} dayLabel={prepDayName} onStart={begin} onCheck={(i) => setRun((r) => checkPrepStep(r, i))} onPlan={() => setTab("recipes")} reminder={reminder} />}
    </IosSheet>
  </IosPage>;
}

async function shareList(data: FitData, say: (m: string) => void) {
  if (!data.grocery?.items.length) { say("Make the grocery list first."); return; }
  const text = groceryText(data.grocery.items);
  try { if (navigator.share) { await navigator.share({ title: "Grocery list", text }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(text); say("Copied. Paste it anywhere."); } catch { window.prompt("Copy your list:", text); }
}

function DayStrip({ days, day, onDay, dot }: { days: string[]; day: string; onDay: (d: string) => void; dot: (d: string) => boolean }) {
  return <div role="tablist" aria-label="Day of the week" style={{ display: "flex", gap: 4, padding: "12px 16px 4px", overflowX: "auto" }}>
    {days.map((d) => { const on = d === day, today = d === dayKey();
      return <button key={d} type="button" role="tab" aria-selected={on} onClick={() => { onDay(d); haptic("light"); }} data-testid="mp-day"
        style={{ flex: 1, minWidth: 42, borderRadius: 12, padding: "6px 0 5px", display: "flex", flexDirection: "column", alignItems: "center", background: on ? "var(--a)" : "transparent", color: on ? "var(--ona)" : "var(--label)" }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: on ? "inherit" : today ? "var(--a)" : "var(--sec)" }}>{dayName(d).toUpperCase()}</span>
        <span style={{ fontSize: 20, fontWeight: on || today ? 700 : 400 }}>{new Date(`${d}T12:00:00`).getDate()}</span>
        <span style={{ width: 5, height: 5, borderRadius: 3, marginTop: 2, background: dot(d) ? (on ? "currentColor" : "var(--a)") : "transparent" }} />
      </button>; })}
  </div>;
}

function PlanTab({ token, data, update, say, start, days, foods, sum }: { token: string | null; data: FitData; update: Update; say: (m: string) => void; start: string; days: string[]; foods: FoodEntry[]; sum: ReturnType<typeof prepSummary> }) {
  const [view, setView] = useState<"day" | "week">("day");
  const [day, setDay] = useState(days.includes(dayKey()) ? dayKey() : days[0]);
  const [adding, setAdding] = useState<Meal | null>(null);
  const kg = latestKg(data);
  const g = dayGoals(data, kg, new Date(`${day}T12:00:00`));
  const list = foods.filter((f) => f.date === day);
  const t = sumFoods(list);
  const left = Math.round(g.kcal - t.kcal);
  const set = (fn: (f: FoodEntry[]) => FoodEntry[]) => update((d) => { const cur = d.prep && d.prep.start === start ? d.prep : { start, foods: [] as FoodEntry[] }; return { ...d, prep: { ...cur, foods: fn(cur.foods) } }; });
  const logDay = () => {
    update((d) => ({ ...d, foods: [...d.foods.filter((x) => !(x.date === day && list.some((p) => p.name === x.name && p.meal === x.meal))), ...list.map((x) => ({ ...x, id: uid() }))] }));
    haptic("success"); say(`${dayName(day, { weekday: "long" })}'s plan is in your Food Diary.`);
  };
  const copyTo = (to: string) => { set((f) => [...f.filter((x) => x.date !== to), ...list.map((x) => ({ ...x, id: uid(), date: to }))]); say(`${dayName(day, { weekday: "long" })} copied to ${dayName(to, { weekday: "long" })}.`); };
  const macro = (label: string, v: number, goal: number, color: string) => <div style={{ flex: 1, minWidth: 0 }}>
    <div style={{ fontSize: 13, color: "var(--sec)" }}>{label}</div>
    <div style={{ fontSize: 15, fontWeight: 600, margin: "2px 0 6px" }}>{Math.round(v)}<span style={{ color: "var(--sec)", fontWeight: 400 }}>/{goal}g</span></div>
    <IosMeter value={goal ? v / goal : 0} color={color} /></div>;

  return <div data-testid="mp-plan">
    <div style={{ padding: "12px 16px 0" }}><IosSeg value={view} onChange={setView} label="Day or week" options={[["day", "Day"], ["week", "Week"]]} /></div>
    {view === "week" ? <>
      <div className="ios-stack" style={{ paddingTop: 12 }}>
        <IosCard testId="mp-week">
          <div style={{ fontSize: 13, color: "var(--sec)" }}>{sum.planned} of 7 days planned · daily average</div>
          <div style={{ fontSize: 28, fontWeight: 700, margin: "2px 0 12px" }}>{Math.round(sum.avg.kcal).toLocaleString("en-US")}<span style={{ fontSize: 15, fontWeight: 500, color: "var(--sec)" }}> cal/day</span></div>
          <IosBars values={sum.days.map((d) => Math.round(d.totals.kcal))} labels={sum.days.map((d) => dayName(d.date).slice(0, 1))} goal={g.kcal} hi={sum.days.findIndex((d) => d.date === dayKey())} label="Planned calories by day" />
        </IosCard>
      </div>
      <IosHeader>Each day</IosHeader>
      <IosGroup>{sum.days.map((d) => <IosRow key={d.date} onClick={() => { setDay(d.date); setView("day"); }} title={dayName(d.date, { weekday: "long", month: "short", day: "numeric" })}
        sub={d.count ? `${Math.round(d.totals.kcal)} cal · P ${Math.round(d.totals.p)} · C ${Math.round(d.totals.c)} · F ${Math.round(d.totals.f)}` : "Not planned yet"} />)}</IosGroup>
    </> : <>
      <DayStrip days={days} day={day} onDay={setDay} dot={(d) => foods.some((f) => f.date === d)} />
      <div className="ios-stack" style={{ paddingTop: 8 }}>
        <IosCard testId="mp-day-totals">
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <IosRing value={g.kcal ? t.kcal / g.kcal : 0} size={84} stroke={9} color={left < 0 ? "var(--orange)" : "var(--a)"}><div><div style={{ fontSize: 19, fontWeight: 700 }}>{Math.abs(left).toLocaleString("en-US")}</div><div style={{ fontSize: 11, color: "var(--sec)" }}>{left < 0 ? "over" : "left"}</div></div></IosRing>
            <div style={{ flex: 1, display: "flex", gap: 12 }}>{macro("Protein", t.p, g.p, "#FF375F")}{macro("Carbs", t.c, g.c, "#0A84FF")}{macro("Fat", t.f, g.f, "#FF9F0A")}</div>
          </div>
        </IosCard>
      </div>
      {MEALS.map((m) => { const items = list.filter((f) => f.meal === m.id);
        return <div key={m.id}>
          <IosHeader>{m.label}{items.length ? ` · ${Math.round(sumFoods(items).kcal)} cal` : ""}</IosHeader>
          <IosGroup>
            {items.map((f) => <IosRow key={f.id} chev={false} testId="mp-food" lead={<IosTile color="var(--a)" size={36} radius={10}><UtensilsCrossed size={17} /></IosTile>} title={f.name}
              sub={`${f.servings !== 1 ? `${f.servings} × ` : ""}${f.serving || "1 serving"} · ${Math.round(f.kcal * f.servings)} cal`}
              end={<button type="button" onClick={() => set((x) => x.filter((y) => y.id !== f.id))} aria-label={`Remove ${f.name}`} style={{ color: "var(--sec)", display: "grid", placeItems: "center", width: 32, height: 32 }}><Trash2 size={17} /></button>} />)}
            <IosRow onClick={() => setAdding(m.id)} chev={false} testId={`mp-add-${m.id}`} title={<span style={{ color: "var(--a)", display: "inline-flex", alignItems: "center", gap: 8 }}><Plus size={20} strokeWidth={2.4} />Plan Food</span>} />
          </IosGroup>
        </div>; })}
      {list.length > 0 && <>
        <div style={{ padding: "16px 16px 0" }}><IosButton onClick={logDay} testId="mp-log-day"><Check size={18} />Log This Day in Food Diary</IosButton></div>
        <IosHeader>Copy {dayName(day, { weekday: "long" })} to</IosHeader>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 16px" }}>{days.filter((d) => d !== day).map((d) => <IosPill key={d} onClick={() => copyTo(d)}><span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Copy size={13} />{dayName(d)}</span></IosPill>)}</div>
      </>}
    </>}
    {adding && <AddFood token={token} meal={adding} date={day} data={data} update={update} say={say} verb="Plan for" onClose={() => setAdding(null)}
      sink={(entries) => { set((f) => [...f, ...entries.map((e) => ({ ...e, date: day, meal: adding }))]); say(`Planned for ${dayName(day, { weekday: "long" })}.`); setAdding(null); }} />}
  </div>;
}

function RecipesTab({ data, update, say, start, days }: { data: FitData; update: Update; say: (m: string) => void; start: string; days: string[] }) {
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<(typeof RECIPES)[number] | null>(null);
  const [day, setDay] = useState(days.includes(dayKey()) ? dayKey() : days[0]);
  const [meal, setMeal] = useState<Meal>("dinner");
  const [servings, setServings] = useState(1);
  const list = RECIPES.filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase()) || r.tags.some((t) => t.includes(q.trim().toLowerCase())));
  const planned = new Set((data.prep?.foods ?? []).map((f) => f.name.toLowerCase()));
  const plan = () => {
    if (!pick) return;
    update((d) => planRecipe(d, start, { id: uid(), title: pick.name, kcal: pick.kcal, p: pick.p, c: pick.c, f: pick.f, ingredients: pick.ingredients, date: day, meal, servings }));
    haptic("success"); say(`${pick.name} planned for ${dayName(day, { weekday: "long" })}. Its ingredients go on the grocery list and its steps on prep day.`); setPick(null); setServings(1);
  };
  return <div data-testid="mp-recipes">
    {pick && <div className="ios-stack" style={{ paddingTop: 12 }}><IosCard testId="mp-plan-recipe">
      <div style={{ fontSize: 13, color: "var(--sec)" }}>Plan</div>
      <div style={{ fontSize: 20, fontWeight: 700 }}>{pick.name}</div>
      <div style={{ fontSize: 13, color: "var(--sec)", marginTop: 2 }}>{pick.mins} min · {pick.kcal} cal · {pick.ingredients.length} ingredients · {pick.steps.length} steps</div>
      <DayStrip days={days} day={day} onDay={setDay} dot={() => false} />
      <div style={{ margin: "6px 0 10px" }}><IosSeg value={meal} onChange={setMeal} label="Meal" options={MEALS.map((m) => [m.id, m.label] as [Meal, string])} /></div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 17, margin: "4px 0 12px" }}>Servings
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}><IosPill onClick={() => setServings((s) => Math.max(1, s - 1))} label="Fewer">−</IosPill><b style={{ minWidth: 20, textAlign: "center" }}>{servings}</b><IosPill onClick={() => setServings((s) => Math.min(12, s + 1))} label="More">+</IosPill></span></div>
      <div style={{ display: "flex", gap: 10 }}><IosButton kind="gray" onClick={() => setPick(null)}>Cancel</IosButton><IosButton onClick={plan} testId="mp-plan-it">Plan It</IosButton></div>
    </IosCard></div>}
    <div className="ios-search" style={{ marginTop: 12 }}><Search size={17} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search recipes" aria-label="Search recipes" /></div>
    <IosGroup>{list.map((r) => <IosRow key={r.id} onClick={() => { setPick(r); setMeal(r.tags.includes("breakfast") ? "breakfast" : r.tags.includes("lunch") ? "lunch" : r.tags.includes("snack") ? "snack" : "dinner"); window.scrollTo({ top: 0, behavior: "smooth" }); }} testId="mp-recipe"
      lead={<IosTile color="var(--a)" size={40} radius={10}><ChefHat size={19} /></IosTile>} title={r.name}
      sub={`${r.mins} min · ${r.kcal} cal · P ${r.p} · C ${r.c} · F ${r.f}`} end={planned.has(r.name.toLowerCase()) ? <span style={{ color: "var(--a)", fontSize: 15 }}>Planned</span> : undefined} />)}</IosGroup>
    {!list.length && <IosEmpty title="No recipes match">Try another word, like chicken or quick.</IosEmpty>}
  </div>;
}

function GroceryTab({ token, data, update, say, hasPlan }: { token: string | null; data: FitData; update: Update; say: (m: string) => void; hasPlan: boolean }) {
  const list = data.grocery;
  const [extra, setExtra] = useState("");
  const [sending, setSending] = useState(false);
  const g = dayGoals(data, latestKg(data));
  const diet = DIET_BY_ID.get(data.profile.dietPlan ?? "balanced")!;
  const build = (from: "prep" | "plan") => {
    const items = from === "prep" ? groceryFromPlan(data.prep ?? { foods: [] }) : groceryForPlan(diet.id, g.kcal);
    update((d) => ({ ...d, grocery: { made: new Date().toISOString(), from: from === "prep" ? "Meal prep" : `${diet.name} plan`, items } }));
    haptic("success"); say(`Grocery list made: ${items.length} items.`);
  };
  const edit = (fn: (items: NonNullable<FitData["grocery"]>["items"]) => NonNullable<FitData["grocery"]>["items"]) => update((d) => (d.grocery ? { ...d, grocery: { ...d.grocery, items: fn(d.grocery.items) } } : d));
  if (!list) return <div data-testid="mp-grocery">
    <IosHeader>Make this week's list</IosHeader>
    <IosGroup>
      {hasPlan && <IosRow onClick={() => build("prep")} testId="mp-grocery-from-prep" lead={<IosTile color="var(--a)"><ShoppingCart size={16} /></IosTile>} title="From my meal plan" sub="Every recipe's ingredients and food you planned, by aisle" />}
      <IosRow onClick={() => build("plan")} testId="mp-grocery-from-diet" lead={<IosTile color="#34C759"><ShoppingCart size={16} /></IosTile>} title={`From my ${diet.name} plan`} sub={`Staples for 7 days at about ${g.kcal.toLocaleString("en-US")} cal a day`} />
    </IosGroup>
  </div>;
  const aisles = [...new Set(list.items.map((i) => i.aisle))];
  const checked = list.items.filter((i) => i.done).length;
  const left = list.items.length - checked;
  return <div data-testid="mp-grocery">
    <div style={{ padding: "14px 16px 0", display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 15, color: "var(--sec)" }}>
      <span>{list.items.length} items · {checked} checked</span>
      {checked > 0 && <button type="button" onClick={() => edit((items) => items.filter((i) => !i.done))} style={{ color: "var(--a)", fontSize: 15 }} data-testid="mp-grocery-clear">Clear Checked</button>}
    </div>
    {aisles.map((a) => <div key={a}>
      <IosHeader>{a}</IosHeader>
      <IosGroup>{list.items.filter((i) => i.aisle === a).map((i) => <IosRow key={i.id} testId="mp-grocery-item" chev={false}
        lead={<IosCheck on={i.done} label={i.done ? `Uncheck ${i.name}` : `Check ${i.name}`} onClick={() => { haptic("light"); edit((items) => items.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x))); }} />}
        title={<span style={i.done ? { color: "var(--sec)", textDecoration: "line-through" } : undefined}>{i.name}</span>} sub={i.qty || undefined}
        end={<button type="button" onClick={() => edit((items) => items.filter((x) => x.id !== i.id))} aria-label={`Take ${i.name} off the list`} style={{ color: "var(--ter)", display: "grid", placeItems: "center", width: 30, height: 30 }}><Trash2 size={16} /></button>} />)}</IosGroup>
    </div>)}
    <form onSubmit={(e) => { e.preventDefault(); const n = extra.trim(); if (!n) return; edit((items) => [...items, { id: uid(), name: n.slice(0, 80), qty: "", aisle: "Added by you", done: false }]); setExtra(""); }}
      className="ios-search" style={{ marginTop: 16 }}><Plus size={17} /><input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Add an item" aria-label="Add an item" data-testid="mp-grocery-add" /></form>
    <div style={{ display: "flex", gap: 10, padding: "0 16px" }}>
      <IosButton kind="gray" onClick={() => void shareList(data, say)}><Share2 size={17} />Share</IosButton>
      <IosButton kind="gray" onClick={() => { if (window.confirm("Start a new list?")) update((d) => ({ ...d, grocery: undefined })); }}>New List</IosButton>
    </div>
    {left > 0 && <div style={{ padding: "10px 16px 0" }}><IosButton kind="tint" disabled={sending} testId="mp-grocery-family" onClick={async () => {
      setSending(true);
      try { const r = await sendToDuo(token, list.items.filter((i) => !i.done).map((i) => ({ name: i.name, qty: i.qty, aisle: i.aisle }))); haptic("success"); say(r.added || r.updated ? `On the family grocery list: ${r.added} new${r.updated ? `, ${r.updated} updated` : ""}.` : "Already on the family grocery list."); }
      catch (e: any) { say(e.message); } finally { setSending(false); }
    }}>{sending ? "Sending…" : "Send to the Family Grocery List"}</IosButton></div>}
  </div>;
}

function PrepDayTab({ update, say, run, steps, dayLabel, onStart, onCheck, onPlan, reminder }: {
  update: Update; say: (m: string) => void; run: PrepRun | undefined; steps: ReturnType<typeof prepSteps>; dayLabel: string; onStart: () => void; onCheck: (i: number) => void; onPlan: () => void; reminder: PrepReminder;
}) {
  const shown = run?.steps ?? steps;
  const c = run ? prepClock(run) : null;
  const setRem = (p: Partial<PrepReminder>) => { const next = { ...reminder, ...p }; update((d) => ({ ...d, prepReminder: next })); void schedulePrepReminder(next); if (p.on) say(`You'll get a reminder every ${WEEKDAYS[next.day]}.`); };
  const dishes = prepDishes(shown);
  return <div data-testid="mp-prepday">
    <div style={{ padding: "16px 20px 0" }}>
      <div style={{ fontSize: 22, fontWeight: 700 }}>{dayLabel} prep</div>
      <div style={{ fontSize: 15, color: "var(--sec)", marginBottom: 4 }}>{shown.length ? [dishes.slice(0, 4).join(", ") + (dishes.length > 4 ? ` and ${dishes.length - 4} more` : ""), prepLength(shown)].filter(Boolean).join(" · ") : "Plan recipes for the week and their steps show up here, in order, with their timers."}</div>
      {shown.map((s, i) => { const cur = !!run && i === run.at, done = !!s.done;
        return <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 0", borderBottom: ".5px solid var(--sep)" }} data-testid="mp-step">
          {cur && c?.timed ? <button type="button" onClick={() => onCheck(i)} aria-label={`Done: ${s.text}`} style={{ display: "flex" }}><IosRing value={c.total ? 1 - c.secs / c.total : 0} size={24} stroke={3.5} /></button>
            : <IosCheck on={done} label={done ? `Not done: ${s.text}` : `Done: ${s.text}`} onClick={run ? () => onCheck(i) : undefined} />}
          <span style={{ flex: 1, minWidth: 0, fontSize: 17, color: done ? "var(--sec)" : "var(--label)", fontWeight: cur ? 600 : 400 }}>{s.text}</span>
          <span style={{ fontSize: 15, color: cur ? "var(--a)" : "var(--sec)", whiteSpace: "nowrap" }}>{done ? "Done" : cur && c ? (c.timed ? `${clock(c.secs)} left` : "Now") : run && i === run.steps.findIndex((x, j) => j > run.at && !x.done) ? "Next" : s.mins ? `${s.mins} min` : ""}</span>
        </div>; })}
    </div>
    <div style={{ padding: "16px 16px 0" }}>
      {!run && (steps.length ? <IosButton onClick={onStart} testId="mp-start-2"><Play size={16} fill="currentColor" />Start Prep</IosButton> : <IosButton kind="tint" onClick={onPlan}><ChefHat size={17} />Plan a Recipe</IosButton>)}
    </div>
    <IosHeader>Reminder</IosHeader>
    <IosGroup>
      <IosRow title="Prep day reminder" sub={reminder.on ? `Every ${WEEKDAYS[reminder.day]} at ${new Date(`2000-01-01T${reminder.time}`).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : "A nudge each week to plan, shop and cook"}
        lead={<IosTile color="#FF9500"><Bell size={16} /></IosTile>}
        end={<button type="button" role="switch" aria-checked={reminder.on} aria-label="Prep day reminder" onClick={() => setRem({ on: !reminder.on })} data-testid="mp-reminder"
          style={{ width: 51, height: 31, borderRadius: 16, background: reminder.on ? "#34C759" : "var(--fill)", position: "relative", transition: "background .2s" }}>
          <span style={{ position: "absolute", top: 2, left: reminder.on ? 22 : 2, width: 27, height: 27, borderRadius: 14, background: "#fff", boxShadow: "0 2px 4px rgba(0,0,0,.2)", transition: "left .2s" }} /></button>} />
      {reminder.on && <div className="ios-row"><span className="ios-row-body" style={{ gap: 8 }}>
        <select value={reminder.day} onChange={(e) => setRem({ day: Number(e.target.value) })} aria-label="Day" style={selectStyle}>{WEEKDAYS.map((w, i) => <option key={w} value={i}>{w}</option>)}</select>
        <input type="time" value={reminder.time} onChange={(e) => e.target.value && setRem({ time: e.target.value })} aria-label="Time" style={selectStyle} />
      </span></div>}
    </IosGroup>
    <p style={{ padding: "8px 32px 0", fontSize: 13, color: "var(--sec)" }}>When a step's timer runs out, your phone lets you know, even with the app closed.</p>
  </div>;
}
