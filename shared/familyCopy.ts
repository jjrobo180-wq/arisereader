// Copy to FamilyHub (the owner, Dec 20, 2026): "switching" an app to FamilyHub asks whether to move it (it leaves
// LifeHub) or copy it, so it stays in both hubs and the two mirror each other.
//
// - A copy is remembered in LifeHub (Family.familyCopies). FamilyHub's copy is the true one: everyone in the
//   family edits it. LifeHub keeps a mirror that follows it, and what you change in LifeHub goes to FamilyHub.
// - Syncing is three-way against the last version both hubs agreed on (`base`): only one side changed → that side
//   wins, both changed → the two are merged (nothing lost), neither → nothing to do.
// - Notifications come once: LifeHub's reminders leave a copied app out (shared/todoReminders.ts), and FamilyHub's
//   copy sends them.
// - Everything moved to FamilyHub before copies existed (by hand or by sharing) becomes a copy once
//   (COPY_VERSION): it comes back to LifeHub with FamilyHub's data, mirrored from then on.
import { applyParts, mergeSlices, pickParts, type AppPart } from "./sharedApps";
import { itemForShare, moveItem, partsFor, type HubItem, type HubWorkspace } from "./hubMove";
import { RETIRED_SECTIONS, TOGGLEABLE, emptyFamily, type Family, type FamilySection } from "./familyHub";
import { movedAlready } from "./familyTransfer";

export const COPY_VERSION = 1;

const toggleable = (s: string): s is FamilySection => (TOGGLEABLE as readonly string[]).includes(s) && !RETIRED_SECTIONS.includes(s as FamilySection);

/** The apps this LifeHub keeps copied in FamilyHub. */
export const copiesOf = (f: Pick<Family, "familyCopies">): FamilySection[] => (f.familyCopies ?? []).filter(toggleable);
export const isCopied = (f: Pick<Family, "familyCopies">, s: FamilySection) => copiesOf(f).includes(s);

const withCopy = (f: Family, s: FamilySection, on: boolean): Family => {
  const list = copiesOf(f).filter((x) => x !== s);
  return { ...f, familyCopies: on ? [...list, s] : list };
};

/** What an app keeps, as one comparable string. */
export const sliceKey = (f: Partial<Family>, parts: AppPart[]) => JSON.stringify(pickParts(f, parts));

/** Copy to FamilyHub from LifeHub: FamilyHub gets it (merged with anything there) and turns it on; LifeHub keeps it on,
 *  takes the merged data, and remembers the copy. */
export function copyToFamily(life: HubWorkspace, fam: HubWorkspace, item: HubItem): { life: HubWorkspace; fam: HubWorkspace } {
  const to = moveItem(life, fam, item).to;
  if (item.kind !== "section") return { life, fam: to };
  const parts = partsFor(item.section);
  const family = withCopy(applyParts(life.family, parts, pickParts(to.family, parts)), item.section, true);
  return { life: { ...life, family: { ...family, sections: { ...family.sections, [item.section]: true } } }, fam: to };
}

/** Copy to LifeHub from FamilyHub (and turning an earlier move into a copy): LifeHub takes FamilyHub's data, turns
 *  the app on and remembers the copy. FamilyHub doesn't change. */
export function copyIntoLife(life: HubWorkspace, fam: HubWorkspace, item: HubItem): HubWorkspace {
  if (item.kind === "tasks") return life;
  if (item.kind === "app") return { ...life, family: { ...life.family, sheetsInstalled: [...new Set([...(life.family.sheetsInstalled ?? []), item.app])] } };
  const parts = partsFor(item.section);
  const family = withCopy(applyParts(life.family, parts, pickParts(fam.family, parts)), item.section, true);
  return { ...life, family: { ...family, sections: { ...family.sections, [item.section]: true } } };
}

/** The copy ends (the app is moved to one hub, or turned off in FamilyHub): LifeHub forgets it. */
export const forgetCopy = (life: HubWorkspace, s: FamilySection): HubWorkspace => ({ ...life, family: withCopy(life.family, s, false) });

export type CopyBase = Record<string, string>;
export type CopySync = { life: HubWorkspace; fam: HubWorkspace; base: CopyBase; lifeChanged: FamilySection[]; famChanged: FamilySection[] };

/** Brings each copied app's two sides together. `base` is the data both hubs last agreed on, per app. */
export function syncCopies(life: HubWorkspace, fam: HubWorkspace, base: CopyBase): CopySync {
  let lf = life.family, ff = fam.family;
  const next: CopyBase = {};
  const lifeChanged: FamilySection[] = [], famChanged: FamilySection[] = [];
  for (const s of copiesOf(lf)) {
    // Turned off (or removed) in either hub: the copy is over and each hub keeps what it has.
    if (!ff.sections[s] || !lf.sections[s]) { lf = withCopy(lf, s, false); lifeChanged.push(s); continue; }
    const parts = partsFor(s);
    if (!parts.length) { next[s] = ""; continue; }
    const l = sliceKey(lf, parts), f = sliceKey(ff, parts), b = base[s];
    if (l === f) { next[s] = l; continue; }
    if (b === f) { ff = applyParts(ff, parts, pickParts(lf, parts)); famChanged.push(s); next[s] = l; continue; }
    if (b === l) { lf = applyParts(lf, parts, pickParts(ff, parts)); lifeChanged.push(s); next[s] = f; continue; }
    // Both changed (or no base yet): merged, so nothing anyone added is lost.
    const merged = mergeSlices(pickParts(ff, parts), pickParts(lf, parts), parts);
    ff = applyParts(ff, parts, merged); lf = applyParts(lf, parts, merged);
    famChanged.push(s); lifeChanged.push(s); next[s] = sliceKey(ff, parts);
  }
  return { life: { ...life, family: lf }, fam: { ...fam, family: ff }, base: next, lifeChanged, famChanged };
}

/** Puts the apps `sections` from a synced LifeHub onto the one that's open now (which may have changed meanwhile). */
export function takeSections(now: HubWorkspace, synced: HubWorkspace, sections: FamilySection[], turnOn: HubItem[] = []): HubWorkspace {
  let f: Family = { ...now.family, familyCopies: synced.family.familyCopies, ...(synced.family.familyCopyV ? { familyCopyV: synced.family.familyCopyV } : {}) };
  for (const s of new Set(sections)) f = applyParts(f, partsFor(s), pickParts(synced.family, partsFor(s)));
  for (const item of turnOn) {
    if (item.kind === "section") f = { ...f, sections: { ...f.sections, [item.section]: true } };
    if (item.kind === "app") f = { ...f, sheetsInstalled: [...new Set([...(f.sheetsInstalled ?? []), item.app])] };
  }
  return { ...now, family: f };
}

/** The apps moved to FamilyHub before copies existed, to bring back as copies: the ones moved by sharing, and the
 *  ones on in FamilyHub that LifeHub turned off while it still has their data (moved by hand). */
export function earlierMoves(life: Family, fam: Family): HubItem[] {
  const out = new Map<string, HubItem>();
  for (const id of movedAlready(life)) {
    const item = itemForShare(id);
    if (item?.kind === "section" && toggleable(item.section) && fam.sections[item.section] && !life.sections[item.section]) out.set(`s:${item.section}`, item);
    if (item?.kind === "app" && (fam.sheetsInstalled ?? []).includes(item.app) && !(life.sheetsInstalled ?? []).includes(item.app)) out.set(`a:${item.app}`, item);
  }
  const blank = emptyFamily();
  for (const s of TOGGLEABLE) {
    if (!toggleable(s) || !fam.sections[s] || life.sections[s] || isCopied(life, s)) continue;
    const parts = partsFor(s);
    if (parts.length && sliceKey(life, parts) !== sliceKey(blank, parts)) out.set(`s:${s}`, { kind: "section", section: s });
  }
  return [...out.values()];
}

/** Every earlier move turned into a copy, once. FamilyHub's data wins (LifeHub's older copy isn't pushed into it). */
export function earlierMovesToCopies(life: HubWorkspace, fam: HubWorkspace): HubWorkspace | null {
  if (life.family.familyCopyV === COPY_VERSION) return null;
  let next = life;
  for (const item of earlierMoves(life.family, fam.family)) next = copyIntoLife(next, fam, item);
  return { ...next, family: { ...next.family, familyCopyV: COPY_VERSION } };
}

/** LifeHub's Family as its reminders see it: copied apps are left out, since FamilyHub's copy reminds. */
export function withoutCopies(f: Family): Family {
  const copies = copiesOf(f);
  if (!copies.length) return f;
  const blank = emptyFamily();
  let out: Family = { ...f, sections: { ...f.sections } };
  for (const s of copies) { out.sections[s] = false; const parts = partsFor(s); out = applyParts(out, parts, pickParts(blank, parts)); }
  return out;
}
