// Food Diary's editing and daily meals (shared/foodDiary.ts, Dec 31, 2026): tap any entry to change its name,
// servings, the numbers for one serving or its meal, or make it a daily meal; Daily meals lists them all, to pause,
// pick days for or delete.
import { useState } from "react";
import { Repeat, Trash2 } from "lucide-react";
import type { FitData, FoodEntry, Meal } from "@shared/fit";
import { ALL_DAYS, DAY_LETTERS, addDailyMeal, editEntry, removeEntry, type DailyMeal } from "@shared/foodDiary";
import type { Update } from "./fitStore";
import { Btn, C, Card, Chips, Sheet, inputCls, inputStyle } from "./fitUi";

const MEALS: { id: Meal; label: string }[] = [{ id: "breakfast", label: "Breakfast" }, { id: "lunch", label: "Lunch" }, { id: "dinner", label: "Dinner" }, { id: "snack", label: "Snacks" }];
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function DaysPick({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return <div className="flex gap-1.5" role="group" aria-label="Days">{ALL_DAYS.map((d) => {
    const on = days.includes(d);
    return <button key={d} type="button" aria-pressed={on} aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]}
      onClick={() => onChange(on ? days.filter((x) => x !== d) : [...days, d].sort())} className="grid h-9 w-9 place-items-center rounded-full text-[13px] font-bold"
      style={on ? { background: C.lime, color: "var(--fit-on-accent)" } : { background: C.card2, color: C.dim }}>{DAY_LETTERS[d]}</button>;
  })}</div>;
}

const Num = ({ label, value, onChange, step = 1 }: { label: string; value: string; onChange: (v: string) => void; step?: number }) =>
  <label className="block"><span className="mb-1 block text-[13px] font-semibold" style={{ color: C.dim }}>{label}</span>
    <input inputMode="decimal" type="number" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} style={inputStyle} aria-label={label} /></label>;

export function EditEntry({ entry, update, onClose, say }: { entry: FoodEntry; update: Update; onClose: () => void; say: (m: string) => void }) {
  const [name, setName] = useState(entry.name);
  const [servings, setServings] = useState(String(entry.servings));
  const [kcal, setKcal] = useState(String(entry.kcal)), [p, setP] = useState(String(entry.p)), [c, setC] = useState(String(entry.c)), [f, setF] = useState(String(entry.f));
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [daily, setDaily] = useState(false);
  const [days, setDays] = useState<number[]>([...ALL_DAYS]);
  const s = Number(servings) || 0;
  const save = () => {
    update((d) => {
      let n = editEntry(d, entry.id, { name, servings: Number(servings), kcal: Number(kcal), p: Number(p), c: Number(c), f: Number(f), meal });
      if (daily && days.length) n = addDailyMeal(n, { id: uid(), name: name.trim() || entry.name, meal, days, items: [{ name: name.trim() || entry.name, kcal: Number(kcal) || 0, p: Number(p) || 0, c: Number(c) || 0, f: Number(f) || 0, servings: Number(servings) || 1, ...(entry.serving ? { serving: entry.serving } : {}) }] });
      return n;
    });
    say(daily ? `Saved. ${name.trim() || entry.name} logs itself every ${days.length === 7 ? "day" : "day you picked"}.` : "Saved.");
    onClose();
  };
  return <Sheet title="Edit food" onClose={onClose} testId="fit-edit-entry">
    <div className="space-y-3">
      <label className="block"><span className="mb-1 block text-[13px] font-semibold" style={{ color: C.dim }}>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={inputCls} style={inputStyle} aria-label="Name" /></label>
      <Chips label="Meal" value={meal} onChange={setMeal} items={MEALS} />
      <div className="grid grid-cols-2 gap-2"><Num label="Servings" value={servings} onChange={setServings} step={0.25} /><Num label="Calories in one" value={kcal} onChange={setKcal} /></div>
      <div className="grid grid-cols-3 gap-2"><Num label="Protein g" value={p} onChange={setP} /><Num label="Carbs g" value={c} onChange={setC} /><Num label="Fat g" value={f} onChange={setF} /></div>
      <p className="text-[14px] tabular-nums" style={{ color: C.dim }} data-testid="fit-edit-total">Total: {Math.round((Number(kcal) || 0) * s)} cal · {Math.round((Number(p) || 0) * s)} g protein · {Math.round((Number(c) || 0) * s)} g carbs · {Math.round((Number(f) || 0) * s)} g fat</p>
      <Card className="!p-3">
        <button type="button" onClick={() => setDaily(!daily)} className="flex w-full items-center gap-3 text-left" aria-pressed={daily} data-testid="fit-make-daily">
          <Repeat className="h-5 w-5 shrink-0" style={{ color: daily ? C.lime : C.dim }} />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">Make it a daily meal</span><span className="block text-[13px]" style={{ color: C.dim }}>Logs itself on the days you pick</span></span>
          <span className="h-6 w-10 rounded-full p-0.5" style={{ background: daily ? C.lime : C.card2 }}><span className="block h-5 w-5 rounded-full bg-white transition-transform" style={{ transform: daily ? "translateX(16px)" : "none" }} /></span>
        </button>
        {daily && <div className="mt-3"><DaysPick days={days} onChange={setDays} /></div>}
      </Card>
      <div className="flex gap-2"><Btn className="flex-1" onClick={save} testId="fit-edit-save">Save</Btn>
        <Btn kind="soft" onClick={() => { update((d) => removeEntry(d, entry.id)); onClose(); }} testId="fit-edit-delete"><Trash2 className="h-4 w-4" />Delete</Btn></div>
    </div>
  </Sheet>;
}

export function DailyMealsSheet({ data, update, onClose }: { data: FitData; update: Update; onClose: () => void }) {
  const list: DailyMeal[] = data.dailyMeals ?? [];
  const set = (id: string, patch: Partial<DailyMeal>) => update((d) => ({ ...d, dailyMeals: (d.dailyMeals ?? []).map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  return <Sheet title="Daily meals" onClose={onClose} testId="fit-daily-meals">
    {list.length ? <div className="space-y-2">{list.map((m) => {
      const kcal = Math.round(m.items.reduce((n, i) => n + i.kcal * i.servings, 0));
      return <Card key={m.id} className="!p-3" testId="fit-daily-meal">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-semibold" style={{ opacity: m.on ? 1 : 0.55 }}>{m.name}</p>
            <p className="text-[13px]" style={{ color: C.dim }}>{MEALS.find((x) => x.id === m.meal)?.label} · {kcal} cal · {m.on ? (m.days.length === 7 ? "every day" : m.days.map((d) => DAY_LETTERS[d]).join(" ")) : "paused"}</p></div>
          <Btn kind="soft" className="!min-h-9 !px-3 !text-[13px]" onClick={() => set(m.id, { on: !m.on })}>{m.on ? "Pause" : "Turn on"}</Btn>
          <button type="button" aria-label={`Delete ${m.name}`} onClick={() => update((d) => ({ ...d, dailyMeals: (d.dailyMeals ?? []).filter((x) => x.id !== m.id) }))} className="grid h-9 w-9 place-items-center" style={{ color: C.dim }}><Trash2 className="h-4 w-4" /></button>
        </div>
        {m.on && <div className="mt-2"><DaysPick days={m.days} onChange={(days) => days.length && set(m.id, { days })} /></div>}
      </Card>; })}</div>
      : <p className="py-6 text-center text-[14px]" style={{ color: C.dim }}>No daily meals yet. Tap any food in your diary and turn on “Make it a daily meal”, or send a recipe from the Recipe Box.</p>}
  </Sheet>;
}
