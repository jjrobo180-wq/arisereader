// The owner, Jan 2, 2027 (a screen recording of Water): "I also can't delete shit". Delete showed 0 oz, then the 160
// oz came back a second later, and the server logs showed the phone never sent the delete: every screen that showed
// health data (Water, Arise Intelligence, the daily check-ins, the food diary, Home's card) kept its own copy, and a
// copy that still had 160 oz saved "nothing new", cleared the shared "changes waiting" flag and made Water reload the
// old total. Now there is one copy for the whole app (client/src/pages/fit/fitStore.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

// A phone's storage, timers and the server, just enough for the store.
const storage = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) };
const listeners = new Map<string, Set<(e: Event) => void>>();
(globalThis as any).window = Object.assign(globalThis, {
  addEventListener: (t: string, f: any) => { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t)!.add(f); },
  removeEventListener: (t: string, f: any) => listeners.get(t)?.delete(f),
  dispatchEvent: (e: Event) => { for (const f of listeners.get(e.type) ?? []) f(e); return true; },
});
(globalThis as any).document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
if (!(globalThis as any).CustomEvent) (globalThis as any).CustomEvent = class extends Event { detail: unknown; constructor(t: string, o?: { detail?: unknown }) { super(t); this.detail = o?.detail; } };

const today = "2027-01-02";
let server: any = { v: 1, profile: { goal: "maintain", activity: 1.45, units: "lb", waterGoalMl: 2514, stepsGoal: 8000 }, workouts: [], routines: [], foods: [], recentFoods: [], water: { [today]: 4732 }, weights: [] };
const puts: number[] = [];
(globalThis as any).fetch = async (url: string, init?: RequestInit) => {
  await new Promise((r) => setTimeout(r, 5));
  if (init?.method === "PUT") { server = JSON.parse(String(init.body)).data; puts.push(server.water[today]); return new Response(JSON.stringify({ ok: true }), { status: 200 }); }
  return new Response(JSON.stringify({ data: server }), { status: 200 });
};

const { fitStoreSteps } = await import("../client/src/pages/fit/fitStore");
const { storeFor, change, push, pull } = fitStoreSteps;

test("every screen gets the same copy of the data", () => {
  assert.equal(storeFor("tok"), storeFor("tok"), "Water and Arise Intelligence read the one copy");
});

test("a delete is sent, even when another screen refreshes while it's waiting to go up", async () => {
  const st = storeFor("tok");
  st.data = JSON.parse(JSON.stringify(server));
  storage.set("arise-fit-base", JSON.stringify(server));
  // Delete in Water: the day's 160 oz taken off.
  change(st, (d) => ({ ...d, water: { ...d.water, [today]: 0 } }));
  assert.equal(st.data.water[today], 0);
  // Another screen asks for a refresh right away (what brought the 160 oz back before): it must wait.
  await pull(st);
  assert.equal(st.data.water[today], 0, "a refresh never reads the old total over a change waiting to go up");
  if (st.timer) { clearTimeout(st.timer); st.timer = null; }
  await push(st);
  assert.deepEqual(puts, [0], "the delete reaches the server");
  assert.equal(server.water[today], 0);
  assert.equal(storage.get("arise-fit-dirty"), undefined, "nothing left waiting");
  // A refresh afterwards keeps it deleted.
  await pull(st);
  assert.equal(st.data.water[today], 0);
});
