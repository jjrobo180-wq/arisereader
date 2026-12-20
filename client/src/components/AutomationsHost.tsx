// Automations (shared/automations.ts) in a hub: the ⋯ menu's "Automations" opens this screen, where people make
// "When … then …" rules from menus, switch them on and off, or add a ready-made one with a tap. One in each hub
// (LifeHub, FamilyHub, WorkHub). It also answers the menu's AI switch (lib/aiOff.ts) and shows the hub's short notes:
// what a rule just did, or why the AI didn't answer.
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Plus, Sparkles, Trash2, Workflow, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { haptic, tapFeel } from "@/lib/haptics";
import { HUB_TOAST_EVENT, aiOffNow, hubToast, setAiOff } from "@/lib/aiOff";
import { OPEN_AUTOMATIONS_EVENT, TOGGLE_AI_EVENT } from "@/components/HubMoreMenu";
import { automationsRoom, openUpgrade, useTodoPlan } from "@/components/hub-pieces/TodoPlan";
import {
  ACTION_KINDS, AUTOMATION_IDEAS, FREE_AUTOMATIONS, MAX_ACTIONS, TRIGGER_KINDS, cleanAutomation, hasTask, newAutomation, thenWords, whenWords,
  type AutoAction, type AutoTrigger, type Automation, type AutomationSet, type Fired,
} from "@shared/automations";

/** A rule ran on this device (the hubs' save steps send this): a short note says what it did. */
export const AUTOMATION_RAN_EVENT = "arise:automation-ran";
export function announceFired(fired: Fired[]) {
  if (!fired.length) return;
  const did = fired.flatMap((f) => f.did);
  queueMicrotask(() => { haptic("success"); hubToast(`Automation: ${did.slice(0, 2).join(", ")}${did.length > 2 ? ` and ${did.length - 2} more` : ""}.`); });
}
/** Today on this device, as "YYYY-MM-DD" (the day change rules use). */
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
let lastAiToggle = 0;

type HubName = "life" | "family" | "work";
const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const input = "h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-[15px] text-[#111018] outline-none focus:border-[#5b4fe0]";
const pill = (on: boolean) => `min-h-10 rounded-full px-3.5 text-[13.5px] font-semibold ${on ? "bg-[#5b4fe0] text-white" : "bg-[#efeef6] text-[#3d3a4d]"}`;

export default function AutomationsHost({ hub, lists, set, onChange }: { hub: HubName; lists: { id: string; name: string }[]; set: AutomationSet | undefined; onChange: (next: AutomationSet | undefined) => void }) {
  const { token } = useAuth();
  const plan = useTodoPlan();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Automation | null>(null);
  const [toast, setToast] = useState("");
  const rules = set?.rules ?? [];
  const onHere = rules.filter((r) => r.on).length;
  const counts = hub !== "family";
  const listName = (id: string) => lists.find((l) => l.id === id)?.name || "a list";

  useEffect(() => {
    const show = () => { setOpen(true); setEditing(null); };
    const note = (e: Event) => { const t = String((e as CustomEvent).detail?.text || ""); if (t) { setToast(t); window.setTimeout(() => setToast((x) => (x === t ? "" : x)), 4200); } };
    const toggleAi = async () => {
      if (Date.now() - lastAiToggle < 800) return; // one menu tap, even with two hubs on screen
      lastAiToggle = Date.now();
      const off = !aiOffNow();
      const ok = await setAiOff(off, token);
      hubToast(!ok ? "Couldn't change the AI setting. Check your connection and try again." : off ? "The AI is off. Automations, templates and the built-in planner still work." : "The AI is on again.");
    };
    window.addEventListener(OPEN_AUTOMATIONS_EVENT, show);
    window.addEventListener(HUB_TOAST_EVENT, note);
    window.addEventListener(TOGGLE_AI_EVENT, toggleAi);
    return () => { window.removeEventListener(OPEN_AUTOMATIONS_EVENT, show); window.removeEventListener(HUB_TOAST_EVENT, note); window.removeEventListener(TOGGLE_AI_EVENT, toggleAi); };
  }, [token]);

  const save = (next: Automation[]) => onChange(next.length ? { rules: next, tz: deviceZone(), ran: set?.ran ?? {} } : undefined);
  /** Room for one more switched on? (Free: FREE_AUTOMATIONS across LifeHub and WorkHub.) */
  const room = (alreadyOn: boolean) => !counts || alreadyOn || automationsRoom(plan, hub === "work" ? "work" : "life", onHere);
  const put = (rule: Automation) => {
    const clean = cleanAutomation(rule);
    if (!clean) return false;
    const was = rules.find((r) => r.id === clean.id);
    if (clean.on && !room(!!was?.on)) { openUpgrade("automations"); return false; }
    save(was ? rules.map((r) => (r.id === clean.id ? clean : r)) : [...rules, clean]);
    haptic("success");
    return true;
  };
  const flip = (r: Automation) => {
    if (!r.on && !room(false)) { openUpgrade("automations"); return; }
    save(rules.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)));
  };

  return <>
    {toast && <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] z-[900] flex justify-center px-4" data-testid="hub-toast">
      <p className="max-w-md rounded-2xl bg-[#111018] px-4 py-3 text-[14px] font-medium leading-snug text-white shadow-xl">{toast}</p>
    </div>}
    {open && <style>{`@keyframes auto-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } } .auto-page { animation: auto-in .35s cubic-bezier(.2,.8,.2,1) both; } @media (prefers-reduced-motion: reduce) { .auto-page { animation: none; } }`}</style>}
    {open && <div onClickCapture={(e) => tapFeel(e.target)} className="fixed inset-0 z-[650] flex flex-col bg-[#f6f5fb] pt-[var(--sat,env(safe-area-inset-top,0px))] text-[#111018] [color-scheme:light]" role="dialog" aria-modal="true" aria-label="Automations" data-light-island data-testid="automations">
      <div className="mx-auto flex w-full max-w-xl min-h-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center justify-between px-3">
          {editing ? <button type="button" onClick={() => setEditing(null)} className="flex h-11 items-center gap-1 px-1 text-[16px] text-[#5b4fe0]"><ArrowLeft className="h-5 w-5" />Automations</button> : <span className="w-11" />}
          <span className="text-[17px] font-semibold">{editing ? (rules.some((r) => r.id === editing.id) ? "Edit automation" : "New automation") : "Automations"}</span>
          <button type="button" data-haptic="light" onClick={() => { setOpen(false); setEditing(null); }} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full text-[#5d5a6b] active:bg-black/5"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(24px,env(safe-area-inset-bottom))]">
          {editing ? <Editor rule={editing} hub={hub} lists={lists} onCancel={() => setEditing(null)} onSave={(r) => { if (put(r)) setEditing(null); }} onDelete={rules.some((r) => r.id === editing.id) ? () => { save(rules.filter((r) => r.id !== editing.id)); setEditing(null); } : undefined} />
            : <List rules={rules} hub={hub} counts={counts} plan={plan} onHere={onHere} listName={listName} onEdit={(r) => setEditing(JSON.parse(JSON.stringify(r)))} onFlip={flip}
                onNew={() => { if (!room(false)) { openUpgrade("automations"); return; } setEditing(newAutomation()); }}
                onIdea={(make) => { const r = { ...make(), id: newAutomation().id }; put(r); }} />}
        </div>
      </div>
    </div>}
  </>;
}

function List({ rules, hub, counts, plan, onHere, listName, onEdit, onFlip, onNew, onIdea }: {
  rules: Automation[]; hub: HubName; counts: boolean; plan: ReturnType<typeof useTodoPlan>; onHere: number; listName: (id: string) => string;
  onEdit: (r: Automation) => void; onFlip: (r: Automation) => void; onNew: () => void; onIdea: (make: () => Omit<Automation, "id">) => void;
}) {
  const other = plan?.automations ? (hub === "work" ? plan.automations.life : plan.automations.work) : 0;
  return <div className="auto-page">
    <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/[.05]">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#ece9ff] text-[#5b4fe0]"><Workflow className="h-6 w-6" /></span>
      <h1 className="mt-3 text-[24px] font-bold leading-tight tracking-[-.02em]">When something happens, do something</h1>
      <p className="mt-1.5 text-[14.5px] leading-snug text-[#5d5a6b]">Set a rule once and Todo Super App follows it, exactly as you wrote it. No AI. Time rules run even when the app is closed.</p>
      {counts && !plan?.unlimited && <p className="mt-3 rounded-xl bg-[#f4f2ff] px-3 py-2 text-[13px] font-medium text-[#3f35c9]" data-testid="automations-free-note">{onHere + other} of {FREE_AUTOMATIONS} free automations on (LifeHub and WorkHub together). Todo Super App Unlimited has no limit.</p>}
      {hub === "family" && <p className="mt-3 text-[13px] text-[#5d5a6b]">FamilyHub's automations are shared with your family, and don't count against anyone's free plan.</p>}
    </div>
    <button type="button" data-haptic="medium" onClick={onNew} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#111018] text-[16px] font-semibold text-white active:opacity-85" data-testid="automations-new"><Plus className="h-5 w-5" />New automation</button>
    {rules.length > 0 && <ul className="mt-4 space-y-2" data-testid="automations-list">{rules.map((r) => <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-black/[.05]">
      <button type="button" onClick={() => onEdit(r)} className="min-w-0 flex-1 text-left" data-testid={`automation-${r.id}`}>
        {r.name && <span className="block truncate text-[15px] font-bold">{r.name}</span>}
        <span className="block text-[13.5px] leading-snug text-[#3d3a4d]"><b className="font-semibold text-[#5b4fe0]">When</b> {whenWords(r.when, listName).replace(/^When /, "").replace(/^./, (c) => c.toLowerCase())}</span>
        <span className="block text-[13.5px] leading-snug text-[#3d3a4d]"><b className="font-semibold text-[#0f8a6a]">Then</b> {r.then.map((a) => thenWords(a, listName)).join(", then ").replace(/^./, (c) => c.toLowerCase())}</span>
      </button>
      <button type="button" role="switch" aria-checked={r.on} aria-label={r.on ? "Switch off" : "Switch on"} onClick={() => onFlip(r)} className={`relative h-8 w-[52px] shrink-0 rounded-full transition ${r.on ? "bg-[#34c759]" : "bg-[#d9d8e2]"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${r.on ? "left-[24px]" : "left-1"}`} />
      </button>
    </li>)}</ul>}
    <p className="mb-2 mt-6 px-1 text-[12px] font-bold uppercase tracking-wide text-[#77748a]">Ideas: add with one tap</p>
    <div className="space-y-2">{AUTOMATION_IDEAS.filter((i) => !rules.some((r) => r.name === i.make().name)).map((i) => <button key={i.label} type="button" onClick={() => onIdea(i.make)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-white px-4 text-left text-[14.5px] font-medium shadow-sm ring-1 ring-black/[.05]">
      <Sparkles className="h-4 w-4 shrink-0 text-[#5b4fe0]" /><span className="flex-1">{i.label}</span><Plus className="h-4 w-4 text-[#77748a]" />
    </button>)}</div>
  </div>;
}

function Editor({ rule, hub, lists, onSave, onCancel, onDelete }: { rule: Automation; hub: HubName; lists: { id: string; name: string }[]; onSave: (r: Automation) => void; onCancel: () => void; onDelete?: () => void }) {
  const [r, setR] = useState<Automation>(rule);
  const [err, setErr] = useState("");
  const triggers = TRIGGER_KINDS.filter((t) => !t.family || hub !== "work");
  const actions = ACTION_KINDS.filter((a) => !a.needsTask || hasTask(r.when));
  const setWhen = (when: AutoTrigger) => setR((x) => ({ ...x, when, then: x.then.filter((a) => hasTask(when) || !ACTION_KINDS.find((k) => k.id === a.kind)?.needsTask) }));
  const setAction = (i: number, a: AutoAction) => setR((x) => ({ ...x, then: x.then.map((y, k) => (k === i ? a : y)) }));
  const blankTrigger = (kind: AutoTrigger["kind"]): AutoTrigger => kind === "daily" ? { kind, at: "08:00", days: [] } : kind === "monthly" ? { kind, at: "09:00", day: 1 } : kind === "overdue" ? { kind, days: 1 } : kind === "taskDone" || kind === "taskAdded" ? { kind, listId: "", contains: "" } : { kind, contains: "" };
  const blankAction = (kind: AutoAction["kind"]): AutoAction => kind === "addTasks" ? { kind, titles: [""], listId: "", due: "today", high: false } : kind === "moveList" ? { kind, listId: lists[0]?.id || "" } : kind === "remind" ? { kind, text: "" } : { kind } as AutoAction;
  const w = r.when;
  const listSelect = (value: string, set: (v: string) => void, any: string) => <select value={value} onChange={(e) => set(e.target.value)} className={input} aria-label="List">
    {any && <option value="">{any}</option>}{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
  </select>;
  const done = () => {
    const clean = cleanAutomation(r);
    if (!clean) { setErr("Finish the rule: give it at least one thing to do (and a title or a message where it asks)."); haptic("warning"); return; }
    onSave(clean);
  };
  return <div className="auto-page pb-6">
    <label className="mb-1.5 mt-1 block px-1 text-[12px] font-bold uppercase tracking-wide text-[#77748a]">Name (optional)</label>
    <input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="Like “Weekly reset”" className={input} maxLength={80} />

    <section className="mt-4 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/[.05]">
      <p className="text-[13px] font-black uppercase tracking-wide text-[#5b4fe0]">When</p>
      <select value={w.kind} onChange={(e) => setWhen(blankTrigger(e.target.value as AutoTrigger["kind"]))} className={`${input} mt-2`} aria-label="When" data-testid="automation-when">
        {triggers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      {w.kind === "daily" && <div className="mt-3 space-y-3">
        <input type="time" value={w.at} onChange={(e) => e.target.value && setWhen({ ...w, at: e.target.value })} className={input} aria-label="Time" />
        <div className="flex justify-between gap-1" role="group" aria-label="Days">{DAYS.map((d, i) => { const on = w.days.includes(i); return <button key={i} type="button" aria-pressed={on} onClick={() => setWhen({ ...w, days: on ? w.days.filter((x) => x !== i) : [...w.days, i].sort() })} className={`h-10 w-10 rounded-full text-[14px] font-bold ${on ? "bg-[#5b4fe0] text-white" : "bg-[#efeef6] text-[#3d3a4d]"}`}>{d}</button>; })}</div>
        <p className="text-[12.5px] text-[#77748a]">{w.days.length ? "On the days picked." : "No days picked: every day."}</p>
      </div>}
      {w.kind === "monthly" && <div className="mt-3 grid grid-cols-2 gap-2">
        <select value={w.day} onChange={(e) => setWhen({ ...w, day: Number(e.target.value) })} className={input} aria-label="Day of the month">{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>Day {i + 1}</option>)}</select>
        <input type="time" value={w.at} onChange={(e) => e.target.value && setWhen({ ...w, at: e.target.value })} className={input} aria-label="Time" />
      </div>}
      {(w.kind === "taskDone" || w.kind === "taskAdded") && <div className="mt-3 space-y-2">
        {listSelect(w.listId, (v) => setWhen({ ...w, listId: v }), "In any list")}
        <input value={w.contains} onChange={(e) => setWhen({ ...w, contains: e.target.value })} placeholder="Only tasks with these words (optional)" className={input} maxLength={60} />
      </div>}
      {w.kind === "overdue" && <div className="mt-3"><select value={w.days} onChange={(e) => setWhen({ ...w, days: Number(e.target.value) })} className={input} aria-label="Days overdue">
        {[1, 2, 3, 5, 7, 14].map((n) => <option key={n} value={n}>{n === 1 ? "1 day late" : `${n} days late`}</option>)}
      </select><p className="mt-2 text-[12.5px] text-[#77748a]">Checked every morning at 8.</p></div>}
      {(w.kind === "eventStart" || w.kind === "eventEnd") && <div className="mt-3"><input value={w.contains} onChange={(e) => setWhen({ ...w, contains: e.target.value })} placeholder="Only events with these words (optional)" className={input} maxLength={60} /><p className="mt-2 text-[12.5px] text-[#77748a]">Events with a time on your calendar.</p></div>}
    </section>

    <section className="mt-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/[.05]">
      <p className="text-[13px] font-black uppercase tracking-wide text-[#0f8a6a]">Then</p>
      {r.then.map((a, i) => <div key={i} className={`${i ? "mt-4 border-t border-black/[.06] pt-4" : "mt-2"}`}>
        <div className="flex gap-2">
          <select value={a.kind} onChange={(e) => setAction(i, blankAction(e.target.value as AutoAction["kind"]))} className={input} aria-label="Then" data-testid={`automation-then-${i}`}>
            {actions.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
          {r.then.length > 1 && <button type="button" onClick={() => setR({ ...r, then: r.then.filter((_, k) => k !== i) })} aria-label="Remove this step" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#efeef6] text-[#5d5a6b]"><X className="h-4 w-4" /></button>}
        </div>
        {a.kind === "addTasks" && <div className="mt-2 space-y-2">
          <textarea value={a.titles.join("\n")} onChange={(e) => setAction(i, { ...a, titles: e.target.value.split("\n").slice(0, 12) })} rows={Math.min(6, Math.max(2, a.titles.length))} placeholder={"One task on each line\nLike: Put groceries away"} className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 text-[15px] outline-none focus:border-[#5b4fe0]" aria-label="Tasks to add" />
          {listSelect(a.listId, (v) => setAction(i, { ...a, listId: v }), hub === "work" ? "No list" : "My first list")}
          <div className="flex flex-wrap gap-2">{(["today", "tomorrow", "week", "none"] as const).map((d) => <button key={d} type="button" onClick={() => setAction(i, { ...a, due: d })} className={pill(a.due === d)}>{d === "today" ? "Today" : d === "tomorrow" ? "Tomorrow" : d === "week" ? "In a week" : "No date"}</button>)}
            <button type="button" onClick={() => setAction(i, { ...a, high: !a.high })} className={pill(a.high)}>Important</button></div>
        </div>}
        {a.kind === "moveList" && <div className="mt-2">{listSelect(a.listId, (v) => setAction(i, { ...a, listId: v }), "")}</div>}
        {a.kind === "remind" && <div className="mt-2"><input value={a.text} onChange={(e) => setAction(i, { ...a, text: e.target.value })} placeholder="What the reminder says" className={input} maxLength={160} />
          <p className="mt-2 text-[12.5px] text-[#77748a]">Sent to your phone{hub === "family" ? " and your family's phones" : ""} when notifications are on. With "when I finish" or "when added", it shows here instead.</p></div>}
      </div>)}
      {r.then.length < MAX_ACTIONS && <button type="button" onClick={() => setR({ ...r, then: [...r.then, blankAction("addTasks")] })} className="mt-3 flex h-10 items-center gap-1.5 rounded-full bg-[#efeef6] px-4 text-[14px] font-semibold text-[#3d3a4d]"><Plus className="h-4 w-4" />Then also…</button>}
    </section>

    {err && <p role="alert" className="mt-3 rounded-xl bg-[#fdecef] px-3 py-2.5 text-[14px] text-[#b4182f]">{err}</p>}
    <button type="button" data-haptic="success" onClick={done} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#5b4fe0] text-[16px] font-semibold text-white active:opacity-85" data-testid="automation-save"><Check className="h-5 w-5" />Save automation</button>
    <button type="button" data-haptic="light" onClick={onCancel} className="mt-2 h-11 w-full text-[15px] font-medium text-[#5d5a6b]">Cancel</button>
    {onDelete && <button type="button" data-haptic="warning" onClick={onDelete} className="mt-1 flex h-11 w-full items-center justify-center gap-1.5 text-[15px] font-medium text-[#c0362c]"><Trash2 className="h-4 w-4" />Delete automation</button>}
  </div>;
}

