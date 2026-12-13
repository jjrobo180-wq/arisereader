// Sub hubs are their own (the owner, Dec 13, 2026: "sub hubs should have different plugins and data than their main
// hub"). A new sub hub starts empty: Home and Tasks, no plugins or settings copied from the hub it's in, and the
// owner picks its own from the Plugin Store. Sub hubs made before this had copies of their main hub's setup: the
// first time one is opened after this change, its plugins and settings are cleared the same way (server/hubSpaces.ts),
// once; its to-dos, lists and records stay. Top-level hubs of your own still start from the hub they're made from.
import { TOGGLEABLE, cleanFamily, emptyFamily } from "./familyHub";
import { HUB_TABS, emptyWorkspace } from "./teacherHub";
import { LIFE_SETUP, WORK_SETUP, type HubBase } from "./hubSpaces";

const LIFE_LISTS = [{ id: "personal", name: "Personal", color: "#7c3aed" }];

/** LifeHub-like: every plugin off (only what isn't a plugin, like Home, Tasks and Settings, shows). */
function emptyLifeFamily() {
  const f = emptyFamily();
  return { ...f, sections: Object.fromEntries(TOGGLEABLE.map((s) => [s, false])), sectionOrder: [...TOGGLEABLE], fitInstalled: [], kitInstalled: [] } as ReturnType<typeof emptyFamily>;
}

/** WorkHub-like: Home and Tasks. */
function emptyWork() {
  const w = emptyWorkspace() as Record<string, any>;
  w.visibleTabs = Object.fromEntries(HUB_TABS.map((t) => [t, t === "overview" || t === "tasks"]));
  w.goalsStd = true;
  w.prepOwn = true;
  return w;
}

/** A new sub hub's workspace. */
export function emptySubHub(base: HubBase): Record<string, unknown> {
  return base === "life" ? { version: 2, lists: LIFE_LISTS.map((l) => ({ ...l })), tasks: [], family: emptyLifeFamily() } : emptyWork();
}

/** A sub hub made before Dec 13, 2026, with its plugins and settings cleared to a new sub hub's; its things stay. */
export function resetSubHubSetup(base: HubBase, ws: Record<string, any> | null): Record<string, any> | null {
  // Never saved yet: it would open with the usual start (every plugin), so it gets a new sub hub's instead.
  if (!ws || typeof ws !== "object" || !Object.keys(ws).length) return emptySubHub(base);
  if (base === "life") {
    if (!ws.family || typeof ws.family !== "object") return { ...ws, family: emptyLifeFamily() };
    const blank = emptyLifeFamily() as Record<string, unknown>;
    const family = { ...ws.family };
    for (const k of LIFE_SETUP) { if (k in blank) family[k] = blank[k]; else delete family[k]; }
    return { ...ws, family: cleanFamily(family) };
  }
  const blank = emptyWork();
  const out = { ...ws };
  // Their own name, school and lesson plans aren't the main hub's setup to clear.
  for (const k of WORK_SETUP) { if (k === "profile" || k === "version" || k === "lessonState" || k === "lessonCalendar") continue; if (k in blank) out[k] = blank[k]; else delete out[k]; }
  out.goalsStd = true; out.prepOwn = true;
  return out;
}
