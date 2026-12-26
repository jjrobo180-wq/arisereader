// Arise Link (Dec 2, 2026): every hub keeps its own things, and Arise Link keeps a chosen one the same in the hubs
// you link it to. Link WorkHub's Notes with LifeHub, and a note written in either shows in both; delete it in one
// and it's gone from both. Notes, Journal, mini plugins (the Plugin Kit) and Templates can be linked.
//
// How: a linked thing has one copy in the account (app data "link-…", server/userDocs.ts), next to the hubs'
// own copies. Each hub sends its copy up when it changes there and takes the account's copy when it changed
// elsewhere (client/src/lib/ariseLink.tsx). The first time a hub joins, its things and the linked ones are put
// together, so nothing anyone wrote is lost. Which things are linked, and with which hubs, is app data
// "arise-link".
import type { Workspace } from "./teacherHub";
import type { Family } from "./familyHub";
import { cleanKit, kitDef, type KitRecord } from "./pluginKit";
import { notesFromFamily, notesToFamily } from "./hubSwap";

export type LinkHub = "work" | "life" | "family";
export const LINK_HUBS: LinkHub[] = ["work", "life", "family"];
export const LINK_HUB_NAMES: Record<LinkHub, string> = { work: "WorkHub", life: "LifeHub", family: "FamilyHub" };

/** "notes", "journal", "kit:<plugin id>" or "table:<table id>". */
export type LinkKey = string;
export type LinkEntry = { hubs: LinkHub[]; name: string; at: string };
export type LinkIndex = { links: Record<LinkKey, LinkEntry> };
/** The account's copy of one linked thing. */
export type LinkCopy = { items: { id: string }[]; at: string; by: LinkHub };

export const LINK_INDEX_APP = "arise-link";
export const isLinkKey = (k: unknown): k is LinkKey => typeof k === "string" && (k === "notes" || k === "journal" || /^kit:[a-z0-9-]{1,40}$/.test(k) || /^table:[\w-]{1,60}$/.test(k));
const hashId = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
/** Where the account keeps a linked thing's copy (an app-data id: lowercase letters, digits and dashes). */
export function linkAppId(key: LinkKey): string {
  if (key === "notes" || key === "journal") return `link-${key}`;
  if (key.startsWith("kit:")) return `link-kit-${key.slice(4)}`;
  return `link-table-${hashId(key.slice(6))}`;
}

export function cleanLinkIndex(raw: unknown): LinkIndex {
  const links: Record<LinkKey, LinkEntry> = {};
  const src = raw && typeof raw === "object" ? (raw as any).links : null;
  if (src && typeof src === "object") {
    for (const [k, v] of Object.entries(src).slice(0, 300)) {
      if (!isLinkKey(k) || !v || typeof v !== "object") continue;
      const hubs = [...new Set(Array.isArray((v as any).hubs) ? (v as any).hubs.filter((h: unknown): h is LinkHub => LINK_HUBS.includes(h as LinkHub)) : [])] as LinkHub[];
      if (hubs.length < 2) continue;
      links[k] = { hubs, name: String((v as any).name || "").slice(0, 80), at: typeof (v as any).at === "string" ? (v as any).at : "" };
    }
  }
  return { links };
}
export function cleanLinkCopy(raw: unknown): LinkCopy | null {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as any).items)) return null;
  const items = (raw as any).items.filter((x: any) => x && typeof x === "object" && typeof x.id === "string").slice(0, 10_000);
  const by = LINK_HUBS.includes((raw as any).by) ? (raw as any).by : "work";
  return { items, at: typeof (raw as any).at === "string" ? (raw as any).at : "", by };
}

/** Link (or unlink) a thing between this hub and another. A link needs two hubs; with fewer it's gone. */
export function setLinked(index: LinkIndex, key: LinkKey, name: string, here: LinkHub, other: LinkHub, on: boolean, at: string): LinkIndex {
  const was = index.links[key];
  const hubs = new Set<LinkHub>(was?.hubs ?? []);
  if (on) { hubs.add(here); hubs.add(other); } else hubs.delete(other);
  const links = { ...index.links };
  if (hubs.size >= 2) links[key] = { hubs: LINK_HUBS.filter((h) => hubs.has(h)), name: name || was?.name || "", at };
  else delete links[key];
  return { links };
}
export const linkedHere = (index: LinkIndex, hub: LinkHub): LinkKey[] => Object.entries(index.links).filter(([, e]) => e.hubs.includes(hub)).map(([k]) => k);

/** Two copies put together the first time a hub joins: everything from both, one of each (by id). For the same
 *  thing in both, the one changed last is kept when it says (updatedAt), else this hub's. */
export function joinItems<T extends { id: string }>(linked: T[], mine: T[]): T[] {
  const at = (x: any) => (typeof x?.updatedAt === "string" ? x.updatedAt : "");
  const out = new Map<string, T>();
  for (const x of linked) out.set(x.id, x);
  for (const x of mine) { const o = out.get(x.id); out.set(x.id, !o || at(x) >= at(o) ? x : o); }
  return [...out.values()];
}

/** A fingerprint of a list, to tell whether it changed since the last time it was sent or taken. */
export const itemsHash = (items: unknown[]): string => hashId(JSON.stringify(items)) + ":" + items.length;

// ─── What a linked thing is in each hub ──────────────────────────────────────
// Notes are kept as LifeHub notes in the account (WorkHub's are turned into those and back: shared/hubSwap.ts,
// so a note's student stays on the WorkHub copy). Journal entries, kit records and tables are the same in every hub.

type WorkDoc = Workspace & { kitRecords?: unknown; kitInstalled?: string[]; tables?: unknown[] };
type LifeDoc = Family;

export function workItems(w: WorkDoc, key: LinkKey): { id: string }[] {
  if (key === "notes") return notesToFamily(w.notes || []);
  if (key === "journal") return w.journal || [];
  if (key.startsWith("kit:")) return cleanKit(w.kitRecords, 8000).filter((r) => r.plugin === key.slice(4));
  const t = (Array.isArray(w.tables) ? w.tables : []).find((x: any) => x?.id === key.slice(6));
  return t ? [t as { id: string }] : [];
}
export function setWorkItems(w: WorkDoc, key: LinkKey, items: { id: string }[], today: string): WorkDoc {
  if (key === "notes") return { ...w, notes: notesFromFamily(w.notes || [], items as any, today) };
  if (key === "journal") return { ...w, journal: items as any };
  if (key.startsWith("kit:")) {
    const id = key.slice(4);
    const kitRecords = [...cleanKit(w.kitRecords, 8000).filter((r) => r.plugin !== id), ...cleanKit(items, 8000).filter((r) => r.plugin === id)].slice(-8000);
    const installed = w.kitInstalled ?? [];
    return { ...w, kitRecords, ...(kitDef(id) && !installed.includes(id) ? { kitInstalled: [...installed, id] } : {}) } as WorkDoc;
  }
  return { ...w, tables: replaceTable(Array.isArray(w.tables) ? w.tables : [], key.slice(6), items[0]) } as WorkDoc;
}
export function lifeItems(f: LifeDoc, key: LinkKey): { id: string }[] {
  if (key === "notes") return f.notes || [];
  if (key === "journal") return f.journal || [];
  if (key.startsWith("kit:")) return (f.kit || []).filter((r) => r.plugin === key.slice(4));
  const t = (f.tables || []).find((x: any) => x?.id === key.slice(6));
  return t ? [t as unknown as { id: string }] : [];
}
export function setLifeItems(f: LifeDoc, key: LinkKey, items: { id: string }[]): LifeDoc {
  if (key === "notes") return { ...f, notes: items as any };
  if (key === "journal") return { ...f, journal: items as any };
  if (key.startsWith("kit:")) {
    const id = key.slice(4);
    const kit = [...(f.kit || []).filter((r) => r.plugin !== id), ...cleanKit(items).filter((r: KitRecord) => r.plugin === id)];
    const installed = f.kitInstalled ?? [];
    return { ...f, kit, ...(kitDef(id) && !installed.includes(id) ? { kitInstalled: [...installed, id] } : {}) };
  }
  return { ...f, tables: replaceTable((f.tables || []) as unknown[], key.slice(6), items[0]) as any };
}
function replaceTable(all: unknown[], id: string, t: unknown): unknown[] {
  const rest = all.filter((x: any) => x?.id !== id);
  return t ? [t, ...rest] : rest;
}

/** What can be linked in a hub: Notes, Journal, its mini plugins and its Templates, with names. */
export function linkables(installedKits: string[], tables: unknown[]): { key: LinkKey; name: string; kind: string }[] {
  return [
    { key: "notes", name: "Notes", kind: "Section" },
    { key: "journal", name: "Journal", kind: "Section" },
    ...installedKits.map((id) => kitDef(id)).filter((d): d is NonNullable<ReturnType<typeof kitDef>> => !!d).map((d) => ({ key: `kit:${d.id}`, name: d.name, kind: "Plugin" })),
    ...(tables as any[]).filter((t) => t && typeof t.id === "string" && /^[\w-]{1,60}$/.test(t.id)).map((t) => ({ key: `table:${t.id}`, name: String(t.name || "Table"), kind: "Template" })),
  ];
}

// ─── Arise Link inside a hub: student names and Send to… ─────────────────────
// Every list plugin with a person in it (Student, Child, Name…) can fill that box from the hub's people (WorkHub:
// students and class rosters; LifeHub and FamilyHub: the family), and any row can be sent to another list plugin,
// its boxes matched by what they hold.

const PERSON = /^(student|students|name|child|kid|person|who|member|camper|player|reader|learner)$/i;
export const isPersonField = (f: { key: string; label: string }) => PERSON.test(f.key) || /\b(student|child|kid)\b/i.test(f.label);

type ListLike = { id: string; fields: { key: string; label: string; type?: string }[] };
/** One row's boxes, for another list plugin: the same box, else a person for a person, the same label, or the
 *  only date for the only date. The first box is never left empty when there's something to put there. */
export function sendRow(from: ListLike, to: ListLike, data: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  const used = new Set<string>();
  const take = (tk: string, fk: string | undefined) => { if (fk && data[fk] !== undefined && data[fk] !== "" && !used.has(fk)) { out[tk] = data[fk]; used.add(fk); } };
  for (const t of to.fields) take(t.key, from.fields.find((f) => f.key === t.key)?.key);
  for (const t of to.fields) if (out[t.key] === undefined && isPersonField(t)) take(t.key, from.fields.find((f) => isPersonField(f) && !used.has(f.key))?.key);
  for (const t of to.fields) if (out[t.key] === undefined) take(t.key, from.fields.find((f) => f.label.toLowerCase() === t.label.toLowerCase())?.key);
  const dates = (l: ListLike) => l.fields.filter((f) => f.type === "date");
  if (dates(to).length === 1 && dates(from).length === 1 && out[dates(to)[0].key] === undefined) take(dates(to)[0].key, dates(from)[0].key);
  const first = to.fields[0];
  if (first && out[first.key] === undefined) { const plain = (f: { type?: string }) => !f.type || f.type === "text" || f.type === "select";
    const any = from.fields.find((f) => !used.has(f.key) && plain(f) && typeof data[f.key] === "string" && data[f.key]); if (any) { out[first.key] = data[any.key]; used.add(any.key); } }
  return out;
}

/** The people a hub offers: names, once each, in order. */
export const hubPeople = (...lists: unknown[][]): string[] => [...new Set(lists.flat().map((x) => (typeof x === "string" ? x : (x as any)?.name)).filter((n): n is string => typeof n === "string" && !!n.trim()).map((n) => n.trim()))].slice(0, 500);
