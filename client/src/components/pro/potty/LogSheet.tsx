// The full log sheet: anything, at any time, with the details that make predictions and doctor
// visits useful — who started a trip, the stool type, drink size, meal or snack, where, pain, notes.
import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Check, Trash2 } from "lucide-react";
import { NativeSheet } from "@/components/NativeSheet";
import { IosGroup, IosHeader, IosPage } from "@/components/ios/IosKit";
import { POTTY_ACCENT, kindLook } from "./PottyIos";
import { BRISTOL, DRINK_TYPES, KINDS, clockOf, dayOf, drinkTypeOf, hm, isPoopEvent, isSuccess, isAccident, mlToOz, ozToMl, timerAfter, tripInterval, type DrinkType, type Entry, type Kind } from "@shared/pro/potty";
import { usePotty, type LogPrefill } from "./ctx";

// The owner, Jan 1, 2027: simpler, and the same look as the rest of the plugin. The eight things logged most, as
// the plugin's symbols in a grid; the rest behind More. Only the details that matter for what was picked show.
const MAIN: Kind[] = ["pee", "poop", "both", "try", "acc-pee", "food", "drink", "dry"];
const MORE: Kind[] = ["acc-poop", "diaper-wet", "diaper-dirty", "nap-dry", "nap-wet", "night-dry", "night-wet", "note"];
const DRINKS_OZ = [1, 2, 3, 4, 6, 8, 10, 12]; const DRINKS_ML = [30, 60, 90, 120, 180, 240, 300, 360];
const FOOD_TAGS = ["Fruit", "Vegetables", "Whole grains", "Beans", "Dairy", "Meat/fish", "Snack food"];

export function LogSheet({ pre, onClose }: { pre: LogPrefill; onClose: () => void }) {
  const { kid, data, set, log } = usePotty();
  const editing = pre.edit;
  const start = editing || pre;
  const [kind, setKind] = useState<Kind>(start.kind || "pee");
  const [day, setDay] = useState(dayOf(start.at || Date.now()));
  const [time, setTime] = useState(hm(start.at || Date.now()));
  const [init, setInit] = useState<Entry["init"]>(start.init || "");
  const [bristol, setBristol] = useState<number | undefined>(start.bristol);
  const [ml, setMl] = useState<number | undefined>(start.ml);
  const [size, setSize] = useState<Entry["size"]>(start.size || "meal");
  const [where, setWhere] = useState<Entry["where"]>(start.where || "");
  const [pain, setPain] = useState(!!start.pain);
  const [note, setNote] = useState(start.note || "");
  const [drink, setDrink] = useState<DrinkType | undefined>(drinkTypeOf({ kind: start.kind || "", drink: start.drink, note: start.note }));
  const [more, setMore] = useState(MORE.includes(start.kind as Kind));
  const at = (() => { const [y, m, d] = day.split("-").map(Number); const [h, mi] = time.split(":").map(Number); return new Date(y, m - 1, d, h || 0, mi || 0).getTime(); })();
  const units = data.units;
  const save = () => {
    const extra: Partial<Entry> = { at };
    if (isSuccess(kind) || isAccident(kind) || kind === "try") extra.init = init || undefined;
    if (isPoopEvent(kind)) { extra.bristol = bristol; if (pain) extra.pain = true; }
    if (kind === "drink") { if (ml) extra.ml = ml; if (drink) extra.drink = drink; }
    if (kind === "food") extra.size = size;
    if (where) extra.where = where;
    if (note.trim()) extra.note = note.trim();
    if (editing) set((d) => ({ ...d, logs: d.logs.map((x) => (x.id === editing.id ? { id: x.id, kid: x.kid, kind, ...extra, at } as Entry : x)) }));
    else log(kind, extra);
    onClose();
  };
  // What this will do to the timer, said before saving ("The next potty try moves to 3:20 PM, after eating").
  const next = (() => {
    if (!data.autoTimer) return "";
    const t = timerAfter(kind, { kid: kid.id, at, now: Date.now(), interval: tripInterval(data.logs, kid), current: data.timer });
    return t && t !== data.timer ? `The next potty try moves to ${clockOf(t.endAt)}${t.why && t.why !== "since the last trip" ? `, ${t.why}` : ""}.` : "";
  })();
  const addTag = (t: string) => setNote((n) => (n.toLowerCase().includes(t.toLowerCase()) ? n : n ? `${n}, ${t}` : t));
  const pills = (items: readonly (readonly [string, ReactNode, boolean, () => void])[]) => <div className="pt-pills">{items.map(([id, l, on, pick]) => <button key={id} type="button" className={`ios-pill ${on ? "is-fill" : ""}`} aria-pressed={on} onClick={pick}>{l}</button>)}</div>;
  // The owner, Jan 1, 2027: every area of the plugin in its new look. The iOS sheet: Cancel and Save at the top,
  // grouped sections, pills with symbols in place of emoji, and the day and time as rows.
  return <NativeSheet title={editing ? "Edit Entry" : `Log for ${kid.name}`} onClose={onClose} onDone={save} doneLabel={editing ? "Save" : "Add"} testId="potty-log-sheet" zClass="z-[900]" rootClass="pt-sheet">
    <IosPage accent={POTTY_ACCENT} className="pt-form" style={{ paddingBottom: 28, minHeight: "100%" }}>
      <IosHeader>What Happened</IosHeader>
      <div className="pt-kinds">{(more ? [...MAIN, ...MORE] : MAIN).map((k) => { const { Icon, color } = kindLook(k); const on = kind === k;
        return <button key={k} type="button" className="pt-kind" aria-pressed={on} onClick={() => setKind(k)} data-testid={`potty-kind-${k}`}>
          <span className="pt-kind-dot" style={on ? { background: color, color: "#fff" } : { background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}><Icon size={22} /></span>
          <span className="pt-kind-name">{KINDS[k].short}</span></button>; })}</div>
      {!more && <button type="button" className="pt-more" onClick={() => setMore(true)} data-testid="potty-kind-more">More: diapers, naps, nights, a note<ChevronDown size={16} /></button>}
      {!editing && next && <p className="pt-foot" data-testid="potty-log-next">{next}</p>}
      <IosHeader>When</IosHeader>
      <IosGroup>
        <label className="pt-row"><span>Day</span><input type="date" value={day} max={dayOf(Date.now())} onChange={(e) => setDay(e.target.value)} /></label>
        <label className="pt-row"><span>Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      </IosGroup>
      {(isSuccess(kind) || isAccident(kind) || kind === "try") && <><IosHeader>Who started it</IosHeader>
        {pills(([["self", "Your child"], ["prompted", "You asked"], ["schedule", "Timer"], ["", "Not sure"]] as const).map(([v, l]) => [v || "none", l, init === v, () => setInit(v)] as const))}
        <p className="pt-foot">Trips your child starts are the real sign of progress.</p></>}
      {isPoopEvent(kind) && <><IosHeader>What it looked like</IosHeader>
        <IosGroup>{BRISTOL.map((b) => <button key={b.type} type="button" className="pt-row pt-pick" aria-pressed={bristol === b.type} onClick={() => setBristol(bristol === b.type ? undefined : b.type)}>
          <span className="pt-num" style={{ background: b.tone === "ideal" ? "rgba(52,199,89,.18)" : b.tone === "hard" ? "rgba(255,59,48,.15)" : "rgba(255,159,10,.18)" }}>{b.type}</span>
          <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: "block" }}>{b.means}</span><span className="pt-sub">{b.look}</span></span>
          {bristol === b.type && <Check size={18} style={{ color: "var(--a)" }} />}</button>)}
          <label className="pt-row"><span style={{ flex: 1 }}>It seemed to hurt</span><input type="checkbox" className="pt-switch" checked={pain} onChange={(e) => setPain(e.target.checked)} /></label>
        </IosGroup>
        <p className="pt-foot">Types 3 and 4 are ideal. 1 and 2 mean constipation; 6 and 7 are loose.</p></>}
      {kind === "drink" && <><IosHeader>What they drank</IosHeader>{pills(DRINK_TYPES.map((t) => [t.id, t.label, drink === t.id, () => setDrink(drink === t.id ? undefined : t.id)] as const))}
        <IosHeader>{`How much (${units})`}</IosHeader>
        <div className="pt-pills">{(units === "oz" ? DRINKS_OZ : DRINKS_ML).map((v) => { const m = units === "oz" ? ozToMl(v) : v; return <button key={v} type="button" className={`ios-pill ${ml === m ? "is-fill" : ""}`} aria-pressed={ml === m} onClick={() => setMl(m)}>{v} {units}</button>; })}
          <input type="number" min={0} inputMode="decimal" placeholder="Other" value={ml === undefined ? "" : units === "oz" ? mlToOz(ml) : ml} onChange={(e) => setMl(e.target.value === "" ? undefined : units === "oz" ? ozToMl(Number(e.target.value)) : Number(e.target.value))} className="pt-mini" aria-label="Amount" /></div></>}
      {kind === "food" && <><IosHeader>Meal or snack</IosHeader>{pills([["meal", "Meal", size === "meal", () => setSize("meal")], ["snack", "Snack", size === "snack", () => setSize("snack")]] as const)}
        <div style={{ height: 8 }} />{pills(FOOD_TAGS.map((t) => [t, t, note.includes(t), () => addTag(t)] as const))}</>}
      {(isSuccess(kind) || isAccident(kind) || kind === "try" || kind === "food") && <><IosHeader>Where</IosHeader>
        {pills(([["home", "Home"], ["daycare", "Daycare or school"], ["out", "Out"], ["", "Not set"]] as const).map(([v, l]) => [v || "x", l, where === v, () => setWhere(v)] as const))}</>}
      <IosHeader>Note</IosHeader>
      <IosGroup><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "note" ? "A change, a worry, what worked" : "What they ate, their mood, a new place"} className="pt-note" aria-label="Note" /></IosGroup>
      {editing && <div style={{ marginTop: 24 }}><IosGroup><button type="button" className="pt-row" style={{ color: "var(--red)", justifyContent: "center", gap: 8 }} onClick={() => { set((d) => ({ ...d, logs: d.logs.filter((x) => x.id !== editing.id) })); onClose(); }} data-testid="potty-log-delete"><Trash2 size={17} />Delete Entry</button></IosGroup></div>}
      <PottyFormStyles />
    </IosPage>
  </NativeSheet>;
}

/** The iOS form parts the plugin's sheets share: pills in a wrap, rows with a value on the right, a note box. */
export function PottyFormStyles() {
  return <style>{`
.pt-form .ios-header:first-child { padding-top: 8px; }
/* The sheet is the plugin's own plain page, edge to edge: no grey frame around it (the owner, Jan 1, 2027). */
.pt-sheet .arise-sheet { background: #ffffff; }
.pt-sheet .arise-sheet:has(.ios.is-night) { background: #000000; color: #fff; }
.pt-sheet .arise-sheet > .overflow-y-auto { padding-left: 0; padding-right: 0; }
.pt-sheet .pt-form { background: transparent; }
.pt-kinds { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 6px; padding: 4px 12px 0; }
.pt-kind { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 4px 0; background: none; }
.pt-kind-dot { width: 52px; height: 52px; border-radius: 26px; display: grid; place-items: center; transition: background .15s, color .15s; }
.pt-kind-name { font-size: 13px; line-height: 16px; color: var(--label); text-align: center; }
.pt-kind[aria-pressed="true"] .pt-kind-name { font-weight: 600; }
.pt-more { display: flex; align-items: center; justify-content: center; gap: 4px; width: 100%; margin-top: 12px; padding: 8px 16px; font-size: 15px; color: var(--a); background: none; }
.pt-form { overflow-x: hidden; overflow-x: clip; touch-action: pan-y; }
.pt-form * { min-width: 0; max-width: 100%; }
.pt-pills { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px; }
.pt-pills .ios-pill { flex: 0 1 auto; white-space: nowrap; }
.pt-pills .ios-pill { height: 34px; }
.pt-row { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 6px 16px; font-size: 17px; text-align: left; border-bottom: .5px solid var(--sep); background: none; color: var(--label); }
.pt-row:last-child { border-bottom: 0; }
.pt-row > span:first-child { flex: 1; white-space: nowrap; }
.pt-row input[type="date"], .pt-row input[type="time"] { -webkit-appearance: none; appearance: none; width: auto; max-width: 60%; flex: 0 1 auto; border: 0; background: var(--fill); border-radius: 8px; padding: 5px 10px; font-size: 17px; color: var(--label); min-width: 0; text-align: right; }
.pt-sub { display: block; font-size: 13px; color: var(--sec); }
.pt-num { width: 30px; height: 30px; border-radius: 15px; display: grid; place-items: center; font-weight: 600; font-size: 15px; flex: none; }
.pt-foot { margin: 0; padding: 8px 20px 0; font-size: 13px; line-height: 1.45; color: var(--sec); overflow-wrap: break-word; }
.pt-mini { width: 86px; height: 34px; border: 0; border-radius: 17px; padding: 0 12px; background: var(--fill); color: var(--label); font-size: 15px; outline: none; }
.pt-note { display: block; width: 100%; border: 0; background: none; padding: 11px 16px; font-size: 17px; color: var(--label); outline: none; resize: vertical; }
.pt-switch { appearance: none; -webkit-appearance: none; width: 51px; height: 31px; border-radius: 16px; background: var(--fill); position: relative; transition: background .2s; flex: none; cursor: pointer; }
.pt-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 27px; height: 27px; border-radius: 14px; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.2); transition: transform .2s; }
.pt-switch:checked { background: var(--green); }
.pt-switch:checked::after { transform: translateX(20px); }
.pt-field { width: 100%; border: 0; background: none; font-size: 17px; color: var(--label); outline: none; text-align: right; min-width: 0; }
.pt-field::placeholder, .pt-note::placeholder { color: var(--ter); }
.pt-avatar { width: 46px; height: 46px; border-radius: 23px; font-size: 24px; background: var(--fill); display: grid; place-items: center; }
.pt-avatar[aria-pressed="true"] { box-shadow: 0 0 0 2.5px var(--a); background: var(--atint); }
.pt-minus { width: 22px; height: 22px; border-radius: 11px; background: var(--red); color: #fff; display: grid; place-items: center; flex: none; }
.pt-row[aria-pressed] { cursor: pointer; }
.pt-select { border: 0; background: none; font-size: 17px; color: var(--sec); outline: none; text-align: right; max-width: 60%; }
`}</style>;
}
