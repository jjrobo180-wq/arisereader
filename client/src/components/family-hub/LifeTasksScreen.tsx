// LifeHub's Tasks screen is WorkHub's, running on LifeHub's own to-dos and lists (shared/hubSwap.ts translates
// each way, keeping what WorkHub's screen has no place for: a family member, low priority, when it was made).
import { useMemo } from "react";
import { Tasks } from "@/components/teacher-hub/HubTasks";
import { applyWorkTasksToLife, workspaceFromLifeTasks, type LifeListShape, type LifeTaskShape } from "@shared/hubSwap";
import type { Workspace } from "@shared/teacherHub";
import type { TaskView } from "@shared/hubTasks";
import type { AriseAsk } from "@shared/ariseAsks";
import type { DailyInput } from "@/components/daily/useDailyCheckins";
import { WithDaily } from "@/components/daily/WithDaily";
import { SHOPPING_LIST, SHOPPING_LIST_ID, applyShoppingTasks, groceryTasks } from "@shared/shoppingTasks";
import type { GroceryItem } from "@shared/familyHub";

type Life = { tasks: LifeTaskShape[]; lists: LifeListShape[]; family?: { groceries: GroceryItem[] } };

export default function LifeTasksScreen<T extends Life>({ data, setData, makeId, say, view, setView, list, setList, arise, extra, daily, riseCard = false, onBack, shared }: {
  /** Someone's shared Kitchen in use (lib/sharedShopping.ts): the Shopping list is theirs. */
  shared?: { groceries: GroceryItem[]; setGroceries: (update: (g: GroceryItem[]) => GroceryItem[]) => void } | null;
  /** Spotlight's Back button (to Home). */
  onBack?: () => void;
  /** The Daily Check-in plugin is added: its card shows at the top of Today. */
  riseCard?: boolean;
  /** The hub's daily check-ins as rows of the list (components/daily/): LifeHub's are yours, FamilyHub's the family's. */
  daily?: DailyInput;
  extra?: import("react").ReactNode;
  data: T;
  setData: (update: (previous: T) => T) => void;
  makeId: () => string;
  say: (message: string) => void;
  view: TaskView; setView: (v: TaskView) => void;
  list: string; setList: (id: string) => void;
  /** Todo Super App's "@arise" asks (lib/ariseAsks.ts), passed on to the Tasks screen. */
  arise?: { asks: AriseAsk[]; loaded: boolean; open: string | null; people: string[] };
}) {
  // The hub's grocery list is a Shopping list here (shared/shoppingTasks.ts, the owner, Jan 1, 2027): always in the list
  // picker, its groceries shown as to-dos while it's picked (so they don't fill up Today and All).
  const shopping = !!data.family;
  const open = shopping && list === SHOPPING_LIST_ID;
  const build = (d: T): Workspace => {
    const w = workspaceFromLifeTasks(d);
    if (!d.family) return w;
    return { ...w, taskLists: [...(w.taskLists ?? []), { ...SHOPPING_LIST }], tasks: open ? [...w.tasks, ...groceryTasks(shared ? shared.groceries : d.family.groceries)] : w.tasks };
  };
  const workspace = useMemo(() => build(data), [data.tasks, data.lists, data.family?.groceries, open, shared?.groceries]); // eslint-disable-line react-hooks/exhaustive-deps
  const setWorkspace = (update: Workspace | ((p: Workspace) => Workspace)) =>
    setData((previous) => {
      const was = build(previous);
      const next = typeof update === "function" ? update(was) : update;
      if (!previous.family) return applyWorkTasksToLife(previous, was, next, new Date().toISOString());
      // The Shopping list's to-dos go to the grocery list; everything else is LifeHub's own to-dos, as before.
      const own = (w: Workspace): Workspace => ({ ...w, tasks: w.tasks.filter((t) => t.listId !== SHOPPING_LIST_ID), taskLists: (w.taskLists ?? []).filter((l) => l.id !== SHOPPING_LIST_ID) });
      const wasOwn = own(was), nextOwn = own(next);
      if (next.taskLists === was.taskLists) nextOwn.taskLists = wasOwn.taskLists; // untouched stays untouched
      if (next.tasks === was.tasks) nextOwn.tasks = wasOwn.tasks;
      let after = applyWorkTasksToLife(previous, wasOwn, nextOwn, new Date().toISOString());
      if (shared) { const g = shared.groceries; const out = applyShoppingTasks(g, was.tasks, next.tasks, makeId, open); if (out !== g) shared.setGroceries(() => out); return after; }
      const groceries = applyShoppingTasks(previous.family.groceries, was.tasks, next.tasks, makeId, open);
      if (groceries !== previous.family.groceries) after = { ...after, family: { ...previous.family, ...(after.family ?? {}), groceries } };
      return after;
    });
  const remove = (key: keyof Workspace, rowId: string) => {
    if (key !== "tasks") return;
    if (rowId.startsWith("g:") && shared) { shared.setGroceries((g) => g.filter((x) => `g:${x.id}` !== rowId)); return; }
    if (rowId.startsWith("g:")) { setData((previous) => (previous.family ? { ...previous, family: { ...previous.family, groceries: previous.family.groceries.filter((g) => `g:${g.id}` !== rowId) } } : previous)); return; }
    setData((previous) => ({ ...previous, tasks: previous.tasks.filter((t) => t.id !== rowId) }));
  };
  const props = { workspace, setWorkspace, remove, makeId, toast: (text: string) => say(text), plain: true, controls: { view, setView, list, setList }, arise, extra, onBack };
  // The check-ins read Cooked, Accountability and the rest, so they're only set up where they're shown.
  return daily ? <WithDaily input={daily}>{(d) => <Tasks {...props} daily={d} riseCard={riseCard} />}</WithDaily> : <Tasks {...props} />;
}
