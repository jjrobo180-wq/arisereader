// Moving things between LifeHub and FamilyHub from either one (shared/hubMove.ts, shared/familyTransfer.ts).
// The hub that's open changes its own copy as usual; the other hub's saved copy is read, changed and saved
// here, checked against the version it was read at (and tried once more if someone saved it in between).
import { useEffect, useMemo, useRef } from "react";
import { API_BASE } from "@/lib/queryClient";
import { linksApi } from "@/lib/profileLinks";
import { BANK_UPDATED, moveBankFeed } from "@/lib/bankBridge";
import { cleanFamily, emptyFamily } from "@shared/familyHub";
import { moveItem, partsFor, type HubItem, type HubWorkspace } from "@shared/hubMove";
import { intoFamily, outOfLife, pendingMoves } from "@shared/familyTransfer";
import { COPY_VERSION, copiesOf, copyIntoLife, copyToFamily, earlierMovesToCopies, forgetCopy, sliceKey, syncCopies, takeSections, type CopyBase, type CopySync } from "@shared/familyCopy";
import type { FamilySection } from "@shared/familyHub";

type Space = "life" | "family";
const LIFE_API = `${API_BASE}/api/arise-todo/workspace`;
const FAMILY_API = `${API_BASE}/api/family-space/workspace`;
const apiOf = (space: Space) => (space === "family" ? FAMILY_API : LIFE_API);
export const otherHub = (space: Space): Space => (space === "family" ? "life" : "family");

/** A hub's saved copy, with its Family made safe, and when it was saved. Null when it can't be read
 *  (offline, no family) or was never saved. */
async function readHub(space: Space, token: string): Promise<{ ws: HubWorkspace; at: string | null } | null> {
  const got = await fetch(apiOf(space), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ws = got?.workspace;
  if (!ws || typeof ws !== "object" || !Array.isArray(ws.lists) || !Array.isArray(ws.tasks)) return null;
  return { ws: { ...ws, version: 2, family: cleanFamily({ ...emptyFamily(), ...(ws.family || {}) }) }, at: typeof got.updatedAt === "string" ? got.updatedAt : null };
}

/** Reads a hub's saved copy, changes it and saves it. "ok", "none" (nothing to change or no copy) or "failed". */
export async function changeHub(space: Space, token: string, change: (ws: HubWorkspace) => HubWorkspace | null): Promise<"ok" | "none" | "failed"> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const got = await readHub(space, token);
    if (!got) return "failed";
    const next = change(got.ws);
    if (!next) return "none";
    const put = await fetch(apiOf(space), {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ workspace: next, baseUpdatedAt: got.at }),
    }).catch(() => null);
    if (put?.ok) return "ok";
    if (put?.status !== 409) return "failed";
  }
  return "failed";
}

/** Moves one app out of the open hub into the other one. The other hub is saved first; only then is the app
 *  turned off here, so nothing is ever only half moved. */
export async function moveToOtherHub(space: Space, token: string, item: HubItem, setData: (fn: (d: HubWorkspace) => HubWorkspace) => void, current: HubWorkspace): Promise<boolean> {
  // A move ends a copy (shared/familyCopy.ts): the app is in one hub again.
  const s: FamilySection | null = item.kind === "section" ? item.section : null;
  const done = await changeHub(otherHub(space), token, (other) => { const to = moveItem(current, other, item).to; return space === "family" && s ? forgetCopy(to, s) : to; });
  if (done !== "ok") return false;
  setData((d) => { const from = moveItem(d, d, item).from; return space === "life" && s ? forgetCopy(from, s) : from; });
  // Money moved: the bank fills the hub it went to now (lib/bankBridge.tsx, Dec 13, 2026).
  if (item.kind === "section" && item.section === "money") void moveBankFeed(token, null, space, otherHub(space)).then((changed) => { if (changed) window.dispatchEvent(new Event(BANK_UPDATED)); });
  return true;
}

/** Copies one app into the other hub and keeps it here too, the two mirrored (shared/familyCopy.ts). From LifeHub,
 *  FamilyHub is saved first; from FamilyHub, only LifeHub changes. */
export async function copyToOtherHub(space: Space, token: string, item: HubItem, setData: (fn: (d: HubWorkspace) => HubWorkspace) => void, current: HubWorkspace): Promise<boolean> {
  if (space === "family") return (await changeHub("life", token, (life) => copyIntoLife(life, current, item))) === "ok";
  let res: { life: HubWorkspace; fam: HubWorkspace } | null = null;
  const done = await changeHub("family", token, (fam) => { res = copyToFamily(current, fam, item); return res.fam; });
  if (done !== "ok" || !res) return false;
  const got: { life: HubWorkspace } = res;
  setData((d) => takeSections(d, got.life, item.kind === "section" ? [item.section] : [], [item]));
  return true;
}

const BASE_KEY = (me: number) => `arise-family-copy-base:${me}`;
const readBase = (me: number): CopyBase => { try { const v = JSON.parse(localStorage.getItem(BASE_KEY(me)) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const writeBase = (me: number, b: CopyBase) => { try { localStorage.setItem(BASE_KEY(me), JSON.stringify(b)); } catch { /* the next sync merges */ } };

/** LifeHub's copies of FamilyHub's apps kept in step with FamilyHub (shared/familyCopy.ts): a moment after LifeHub opens,
 *  when it comes back to the screen, and a moment after a copied app changes here. The first time, everything moved
 *  to FamilyHub before copies existed comes back as a copy. */
export function useFamilyCopies({ on, token, me, data, setData }: { on: boolean; token: string | null; me: number; data: HubWorkspace; setData: (fn: (d: HubWorkspace) => HubWorkspace) => void }) {
  const dataRef = useRef(data); dataRef.current = data;
  const busy = useRef(false);
  const wanted = on && !!token && !!me && (copiesOf(data.family).length > 0 || data.family.familyCopyV !== COPY_VERSION);
  // What the copied apps hold here: a change to it is sent to FamilyHub.
  const sig = useMemo(() => (wanted ? copiesOf(data.family).map((sec) => `${sec}${data.family.sections[sec] ? 1 : 0}${sliceKey(data.family, partsFor(sec))}`).join("|") : ""), [wanted, data.family]);
  const noFamily = useRef(false);
  const run = useRef<() => Promise<void>>(async () => {});
  run.current = async () => {
    if (!wanted || !token || busy.current || noFamily.current) return;
    busy.current = true;
    try {
      let synced: CopySync | null = null;
      let migrated: HubWorkspace | null = null;
      const base = readBase(me);
      const r = await changeHub("family", token, (fam) => {
        migrated = earlierMovesToCopies(dataRef.current, fam);
        synced = syncCopies(migrated ?? dataRef.current, fam, base);
        return synced.famChanged.length ? synced.fam : null;
      });
      const got = synced as CopySync | null;
      // No FamilyHub (or offline) with nothing copied yet: not asked again until LifeHub opens next time.
      if (r === "failed" || !got) { if (!copiesOf(dataRef.current.family).length) noFamily.current = true; return; }
      const back = migrated as HubWorkspace | null;
      const before = new Set(copiesOf(dataRef.current.family));
      const brought = back ? copiesOf(back.family).filter((x) => !before.has(x)) : [];
      const appsBack = back ? (back.family.sheetsInstalled ?? []).filter((a) => !(dataRef.current.family.sheetsInstalled ?? []).includes(a)) : [];
      if (back || got.lifeChanged.length) {
        setData((d) => takeSections(d, got.life, [...got.lifeChanged, ...brought], [...brought.map((section) => ({ kind: "section" as const, section })), ...appsBack.map((app) => ({ kind: "app" as const, app }))]));
      }
      writeBase(me, got.base);
    } catch { /* tried again next time */ } finally { busy.current = false; }
  };
  useEffect(() => {
    if (!wanted) return;
    const t = window.setTimeout(() => void run.current(), 1500);
    return () => window.clearTimeout(t);
  }, [wanted, sig]);
  useEffect(() => {
    if (!wanted) return;
    const back = () => { if (document.visibilityState === "visible") void run.current(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [wanted]);
}

/** Who is in my family (ids), or null when I have no FamilyHub. A family of one counts: what I share with
 *  someone still moves to my FamilyHub even before they join it. */
async function familyIds(token: string): Promise<number[] | null> {
  const info = await fetch(`${API_BASE}/api/family-space`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const ids: number[] = (info?.family?.members || []).map((m: any) => Number(m.id));
  return ids.length >= 1 ? ids : null;
}
/** Everyone I share with counts as family for moving: shares are household things (Potty Training,
 *  Kitchen, Accountability…), and the person often hasn't joined the FamilyHub yet. */
const withEveryone = (ids: number[], mine: { viewerId?: number | null }[]) => [...new Set([...ids, ...mine.map((l) => Number(l.viewerId)).filter((n) => Number.isSafeInteger(n) && n > 0)])];

/** Moves what I share with my family into FamilyHub, quietly, a moment after LifeHub or FamilyHub opens.
 *  Anything that can't move now (offline, someone saving at the same moment) is tried again next time. */
export function useFamilyTransfer({ space, on, token, me, data, setData }: { space: Space; on: boolean; token: string | null; me: number; data: HubWorkspace; setData: (fn: (d: HubWorkspace) => HubWorkspace) => void }) {
  const ran = useRef(false);
  const dataRef = useRef(data); dataRef.current = data;
  useEffect(() => {
    if (!on || !token || !me || ran.current) return;
    ran.current = true;
    const t = window.setTimeout(async () => {
      try {
        const ids = await familyIds(token);
        if (!ids) return;
        const links = await linksApi(token).list().catch(() => null);
        if (!links) return;
        if (space === "life") {
          // In LifeHub: FamilyHub's saved copy gets everything, then it's turned off here.
          const m = pendingMoves(links.mine, withEveryone(ids, links.mine), me, dataRef.current.family);
          if (!m.ids.length) return;
          const life = dataRef.current;
          if (await changeHub("family", token, (fam) => intoFamily(life, fam, m)) !== "ok") return;
          setData((d) => outOfLife(d, m));
        } else {
          // In FamilyHub: everything comes in here first, then my LifeHub's saved copy turns it off.
          const got = await readHub("life", token);
          if (!got) return;
          const m = pendingMoves(links.mine, withEveryone(ids, links.mine), me, got.ws.family);
          if (!m.ids.length) return;
          setData((d) => intoFamily(got.ws, d, m));
          await changeHub("life", token, (life) => outOfLife(life, m));
        }
      } catch { /* tried again next time a hub opens */ }
    }, 2500);
    return () => window.clearTimeout(t);
  }, [space, on, token, me]); // eslint-disable-line react-hooks/exhaustive-deps
}
