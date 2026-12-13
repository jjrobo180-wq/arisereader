// Live Sheets, Slides and Designs (the owner, Dec 13, 2026: live typing in all four apps). A file's content (plain
// JSON) is mirrored into a Yjs map: objects become maps and lists become lists, so two people changing different
// cells, slides or elements at the same time both keep their change, and everyone sees each change as it's made.
// Lists of things with an id (sheets, slides, pages, elements) are matched by id, so moving or adding one doesn't
// overwrite the others. Some fields are this screen's own (Sheets' open tab) and are never shared.
import * as Y from "yjs";

type J = unknown;
const isObj = (v: J): v is Record<string, J> => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: J, b: J) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function toY(v: J): J {
  if (Array.isArray(v)) { const a = new Y.Array(); a.push(v.map(toY)); return a; }
  if (isObj(v)) { const m = new Y.Map(); for (const [k, x] of Object.entries(v)) if (x !== undefined) m.set(k, toY(x)); return m; }
  return v === undefined ? null : v;
}
const fromY = (v: J): J => (v instanceof Y.AbstractType ? (v as any).toJSON() : v);

/** Makes the Yjs map hold `obj`, changing only what differs. */
export function syncMap(m: Y.Map<J>, obj: Record<string, J>, skip: readonly string[] = []) {
  for (const k of Array.from(m.keys())) if (!(k in obj) || obj[k] === undefined) { if (!skip.includes(k)) m.delete(k); }
  for (const [k, v] of Object.entries(obj)) {
    if (skip.includes(k) || v === undefined) continue;
    const cur = m.get(k);
    if (isObj(v) && cur instanceof Y.Map) syncMap(cur, v);
    else if (Array.isArray(v) && cur instanceof Y.Array) syncArray(cur, v);
    else if (isObj(v) || Array.isArray(v)) { if (!same(fromY(cur), v)) m.set(k, toY(v)); }
    else if (cur !== v) m.set(k, v);
  }
}
const idOf = (v: J) => (isObj(v) && typeof v.id === "string" ? v.id : null);
/** Makes the Yjs list hold `arr`: the same start and end are left alone; in between, things are matched by id. */
export function syncArray(a: Y.Array<J>, arr: J[]) {
  const cur = a.toArray();
  const curJ = cur.map(fromY);
  let s = 0; while (s < cur.length && s < arr.length && same(curJ[s], arr[s])) s++;
  let e = 0; while (e < cur.length - s && e < arr.length - s && same(curJ[cur.length - 1 - e], arr[arr.length - 1 - e])) e++;
  const oldMid = cur.slice(s, cur.length - e), newMid = arr.slice(s, arr.length - e);
  // Same things in the same order, some changed inside: change them in place.
  if (oldMid.length === newMid.length && oldMid.every((o, i) => { const a1 = idOf(fromY(o)), b1 = idOf(newMid[i]); return a1 === b1 && (o instanceof Y.Map ? isObj(newMid[i]) : o instanceof Y.Array ? Array.isArray(newMid[i]) : false); })) {
    oldMid.forEach((o, i) => { if (o instanceof Y.Map) syncMap(o, newMid[i] as Record<string, J>); else syncArray(o as Y.Array<J>, newMid[i] as J[]); });
    return;
  }
  // Otherwise: keep the ones still there (by id) where they can stay, and replace the rest.
  if (newMid.every((x) => idOf(x)) && oldMid.every((o) => idOf(fromY(o)))) {
    const want = newMid.map(idOf) as string[];
    let i = 0;
    while (i < want.length || s + i < a.length - e) {
      const here = s + i < a.length - e ? a.get(s + i) : undefined;
      const hereId = here !== undefined ? idOf(fromY(here)) : null;
      if (i >= want.length) { a.delete(s + i, 1); continue; }
      if (hereId === want[i]) { if (here instanceof Y.Map) syncMap(here, newMid[i] as Record<string, J>); i++; continue; }
      if (hereId && !want.slice(i).includes(hereId)) { a.delete(s + i, 1); continue; }
      a.insert(s + i, [toY(newMid[i])]); i++;
    }
    return;
  }
  if (oldMid.length) a.delete(s, oldMid.length);
  if (newMid.length) a.insert(s, newMid.map(toY));
}

/** The shared map's content as plain JSON, with this screen's own fields put back. */
export function readShared(m: Y.Map<J>, local: Record<string, J>, skip: readonly string[]): Record<string, J> {
  const out = m.toJSON() as Record<string, J>;
  for (const k of skip) if (k in local) out[k] = local[k];
  return out;
}
