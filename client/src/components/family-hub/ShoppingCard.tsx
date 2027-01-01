// Home's Shopping card, there from the start in LifeHub and FamilyHub (the owner, Jan 1, 2027: "shows up as a
// preinstalled widget"): what's left to buy, a tap to tick one off, a box to add one, and a way into the whole list in
// Tasks. It's the hub's grocery list (shared/shoppingTasks.ts), so the Kindle fridge screen and Kitchen show the same.
import { useState } from "react";
import { Check, Plus, ShoppingCart } from "lucide-react";
import type { GroceryItem } from "@shared/familyHub";
import { addGrocery } from "@shared/shoppingTasks";
import { Panel } from "./ui";

export default function ShoppingCard({ groceries, setGroceries, makeId, onOpen, kindle = false, owner = null }: {
  /** Whose shared list this is, when it's someone else's Kitchen. */
  owner?: string | null;
  groceries: GroceryItem[];
  setGroceries: (update: (g: GroceryItem[]) => GroceryItem[]) => void;
  makeId: () => string;
  /** Opens Tasks on the Shopping list. */
  onOpen: () => void;
  /** The Kindle fridge screen is set up: says the list is on it too. */
  kindle?: boolean;
}) {
  const [text, setText] = useState("");
  const left = groceries.filter((g) => !g.checked);
  const add = () => { const name = text.trim(); if (!name) return; setGroceries((g) => addGrocery(g, name, makeId)); setText(""); };
  return <Panel eyebrow="Shopping" title={left.length ? `${left.length} to buy` : "Shopping list"} collapseKey="home-shopping"
    right={<button type="button" onClick={onOpen} className="text-xs font-bold text-violet-600" data-testid="home-shopping-open">See all</button>}>
    <div data-testid="home-shopping">
      {left.length ? <ul className="space-y-1">{left.slice(0, 8).map((g) => <li key={g.id}>
        <button type="button" onClick={() => setGroceries((all) => all.map((x) => (x.id === g.id ? { ...x, checked: true } : x)))} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-left transition hover:bg-slate-50" aria-label={`Bought ${g.name}`}>
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-slate-300" aria-hidden><Check size={12} className="opacity-0" /></span>
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{g.name}</span>
          {g.qty && <span className="shrink-0 text-xs text-slate-500">{g.qty}</span>}
        </button></li>)}
        {left.length > 8 && <li><button type="button" onClick={onOpen} className="min-h-11 px-1 text-xs font-bold text-slate-500">{left.length - 8} more</button></li>}
      </ul> : <p className="text-sm text-slate-500"><ShoppingCart size={15} className="mr-1.5 inline align-[-2px]" aria-hidden />Nothing to buy. Add what you need below.</p>}
      <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mt-3 flex gap-2">
        <label className="sr-only" htmlFor="home-shopping-add">Add to the shopping list</label>
        <input id="home-shopping-add" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder="Add milk, eggs…" enterKeyHint="done"
          className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400" data-testid="home-shopping-input" />
        <button type="submit" disabled={!text.trim()} aria-label="Add" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-900 text-white transition active:scale-95 disabled:opacity-40"><Plus size={18} /></button>
      </form>
      {owner && <p className="mt-2 text-[11px] text-slate-500" data-testid="home-shopping-shared">Shared with {owner}: you both see the same list.</p>}
      {kindle && <p className="mt-2 text-[11px] text-slate-500">Shows on your Kindle too.</p>}
    </div>
  </Panel>;
}
