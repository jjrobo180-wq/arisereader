// Arise Link in a hub (shared/ariseLink.ts has the rules): keeps linked Notes, Journal, mini plugins and Templates
// the same in the hubs they're linked with, and the screen to link them (⋯ → Arise Link).
//
// Each hub renders <AriseLink /> once it has loaded. It sends this hub's copy of a linked thing up when it changes
// here, takes the account's copy when it changed in another hub (every 20 seconds while open, and on coming back
// to the app), and puts both together the first time this hub joins a link.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link2, X } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import {
  LINK_HUBS, LINK_HUB_NAMES, LINK_INDEX_APP, cleanLinkCopy, cleanLinkIndex, itemsHash, joinItems, linkAppId, linkedHere, setLinked,
  type LinkHub, type LinkIndex, type LinkKey,
} from "@shared/ariseLink";

export const LINK_EVENT = "arise:link-open";

type Items = { id: string }[];
type Props<D> = {
  hub: LinkHub;
  /** The hub has loaded its own data (before that, nothing is sent or taken). */
  ready: boolean;
  doc: D;
  setDoc: (update: (d: D) => D) => void;
  get: (d: D, key: LinkKey) => Items;
  set: (d: D, key: LinkKey, items: Items) => D;
  /** What this hub can link (shared/ariseLink.ts linkables). */
  things: { key: LinkKey; name: string; kind: string }[];
  say: (m: string) => void;
};

const stateKey = (uid: string, hub: LinkHub, key: LinkKey) => `arise-link:${uid}:${hub}:${key}`;
type SyncState = { hash: string; at: string };
const readState = (k: string): SyncState | null => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v && typeof v.hash === "string" ? v : null; } catch { return null; } };
const writeState = (k: string, s: SyncState | null) => { try { if (s) localStorage.setItem(k, JSON.stringify(s)); else localStorage.removeItem(k); } catch { /* kept in memory only */ } };

export function AriseLink<D>({ hub, ready, doc, setDoc, get, set, things, say }: Props<D>) {
  const { token, user } = useAuth();
  const uid = user?.id ? String(user.id) : "";
  const [index, setIndex] = useState<LinkIndex>({ links: {} });
  const [open, setOpen] = useState(false);
  const docRef = useRef(doc); docRef.current = doc;
  // The hub passes new functions on every render; the checks read the latest ones from here.
  const fns = useRef({ get, set, setDoc, things, say }); fns.current = { get, set, setDoc, things, say };
  const busy = useRef(false);

  const api = useCallback(async (app: string, body?: unknown) => {
    const r = await fetch(`${API_BASE}/api/app-data/${app}`, { method: body === undefined ? "GET" : "PUT", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify({ data: body }) }), cache: "no-store" });
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || "Arise Link couldn't reach your account.");
    return r.json() as Promise<{ data: unknown; updatedAt: string | null }>;
  }, [token]);

  /** Put this hub's copy and the account's together (or take the account's), then send up what's new. */
  const syncOne = useCallback(async (key: LinkKey, why: "change" | "check") => {
    const sk = stateKey(uid, hub, key);
    const st = readState(sk);
    const { get, set, setDoc } = fns.current;
    const mine = get(docRef.current, key), mineHash = itemsHash(mine);
    if (why === "change" && st && st.hash === mineHash) return;
    const got = await api(linkAppId(key));
    const copy = cleanLinkCopy(got.data);
    const theirsChanged = !!copy && (!st || copy.at > st.at) && (!st || itemsHash(copy.items) !== st.hash);
    const mineChanged = !st || mineHash !== st.hash;
    let next: Items | null = null;
    if (!st) next = joinItems(copy?.items ?? [], mine); // first time here: both, nothing lost
    else if (theirsChanged && mineChanged) next = joinItems(copy!.items, mine); // both changed: both kept
    else if (theirsChanged) next = copy!.items; // changed in another hub
    else if (mineChanged) next = mine; // changed here
    if (!next) return;
    // What this hub will hold once it takes `next` (notes are reshaped in WorkHub), so a round trip isn't a change.
    const after = get(set(docRef.current, key, next), key);
    if (itemsHash(after) !== mineHash) setDoc((d) => set(d, key, next!));
    // The account's copy is sent only when it differs; `at` is the copy's own time, compared on the next check.
    let at = copy?.at || "";
    if (!copy || itemsHash(after) !== itemsHash(copy.items)) { at = new Date().toISOString(); await api(linkAppId(key), { items: after, at, by: hub }); }
    writeState(sk, { hash: itemsHash(after), at });
  }, [api, hub, uid]);

  const check = useCallback(async () => {
    if (!ready || !token || !uid || busy.current || document.visibilityState !== "visible") return;
    busy.current = true;
    try {
      const idx = cleanLinkIndex((await api(LINK_INDEX_APP)).data);
      setIndex(idx);
      const here = linkedHere(idx, hub);
      // Unlinked here: forget, so linking again later puts the two together again.
      for (const t of fns.current.things) if (!here.includes(t.key)) writeState(stateKey(uid, hub, t.key), null);
      for (const key of here) await syncOne(key, "check").catch(() => {});
    } catch { /* offline: the next check */ } finally { busy.current = false; }
  }, [ready, token, uid, api, hub, syncOne]);

  useEffect(() => {
    void check();
    const t = window.setInterval(() => void check(), 20_000);
    const wake = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", wake);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", wake); };
  }, [check]);
  useEffect(() => { const o = () => setOpen(true); window.addEventListener(LINK_EVENT, o); return () => window.removeEventListener(LINK_EVENT, o); }, []);

  // A change here to something linked goes up a moment later.
  const here = linkedHere(index, hub);
  const sig = ready ? here.map((k) => `${k}=${itemsHash(get(doc, k))}`).join("|") : "";
  useEffect(() => {
    if (!sig) return;
    const t = window.setTimeout(() => { for (const k of linkedHere(index, hub)) void syncOne(k, "change").catch(() => {}); }, 1500);
    return () => window.clearTimeout(t);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = async (key: LinkKey, name: string, other: LinkHub, on: boolean) => {
    try {
      const idx = cleanLinkIndex((await api(LINK_INDEX_APP)).data);
      const next = setLinked(idx, key, name, hub, other, on, new Date().toISOString());
      await api(LINK_INDEX_APP, next);
      setIndex(next);
      if (on) { await syncOne(key, "check"); say(`${name} is linked with ${LINK_HUB_NAMES[other]}. Open ${LINK_HUB_NAMES[other]} once and it's there.`); }
      else say(`${name} is no longer linked with ${LINK_HUB_NAMES[other]}. Each hub keeps what it has.`);
    } catch (e: any) { say(e.message || "That didn't work. Try again."); }
  };

  if (!open) return null;
  return <LinkSheet hub={hub} index={index} things={things} onToggle={toggle} onClose={() => setOpen(false)} />;
}

function LinkSheet({ hub, index, things, onToggle, onClose }: { hub: LinkHub; index: LinkIndex; things: { key: LinkKey; name: string; kind: string }[]; onToggle: (key: LinkKey, name: string, other: LinkHub, on: boolean) => Promise<void>; onClose: () => void }) {
  const others = LINK_HUBS.filter((h) => h !== hub);
  const [busy, setBusy] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return <div className="fixed inset-0 kb-sheet z-[650] flex items-end justify-center bg-slate-950/40 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Arise Link" data-testid="arise-link">
    <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} />
    <div className="relative flex max-h-[90dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
      <div className="flex items-start gap-3 border-b border-slate-100 p-5 pb-4">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm"><Link2 className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold tracking-tight text-slate-950">Arise Link</h2>
          <p className="text-sm leading-snug text-slate-500">Keep something the same in your hubs. Turn on a hub and what's here and what's there are put together, then a change in one shows in the other.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {things.map((t) => {
          const linked = index.links[t.key]?.hubs ?? [];
          return <li key={t.key} className="flex flex-wrap items-center gap-2 py-3" data-testid={`arise-link-row-${t.key}`}>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-slate-900">{t.name}</p><p className="text-xs text-slate-500">{t.kind}{linked.includes(hub) ? ` · linked with ${linked.filter((h) => h !== hub).map((h) => LINK_HUB_NAMES[h]).join(" and ")}` : ""}</p></div>
            <div className="flex gap-1.5">{others.map((h) => {
              const on = linked.includes(hub) && linked.includes(h), b = busy === `${t.key}:${h}`;
              return <button key={h} type="button" disabled={!!busy} aria-pressed={on} onClick={async () => { setBusy(`${t.key}:${h}`); await onToggle(t.key, t.name, h, !on); setBusy(""); }}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition disabled:opacity-60 ${on ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                {on && <Link2 className="h-3.5 w-3.5" />}{b ? "…" : LINK_HUB_NAMES[h]}</button>;
            })}</div>
          </li>;
        })}
      </ul>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Linked things stay the same everywhere: deleting in one hub deletes in the others. Turn a hub off and each keeps what it has. FamilyHub is shared with your family, so what you link there they see too.</p>
    </div>
  </div>;
}
