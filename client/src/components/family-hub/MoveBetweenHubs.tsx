// Family & settings → "Move between hubs": every app on in this hub, each with one button that moves it to
// the other hub (LifeHub ⇄ FamilyHub). Its saved data is copied over and merged, it's turned on there and
// off here, and its data here is kept, so moving it back brings everything back (shared/hubMove.ts).
import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Loader2, MoreHorizontal, Search } from "lucide-react";
import { movableItems, itemKey, type HubItem, type HubWorkspace } from "@shared/hubMove";
import type { FamilySection } from "@shared/familyHub";
import { moveToOtherHub } from "@/lib/useFamilyTransfer";
import { API_BASE } from "@/lib/queryClient";
import { Panel, inputClass } from "./ui";
import { SECTION_INFO } from "./Members";

export default function MoveBetweenHubs({ space, token, data, setData, say }: {
  space: "life" | "family"; token: string | null; data: HubWorkspace;
  setData: (fn: (d: HubWorkspace) => HubWorkspace) => void; say: (m: string) => void;
}) {
  // LifeHub can only move things to a FamilyHub that exists (FamilyHub itself always can move things back).
  const [inFamily, setInFamily] = useState<boolean>(space === "family");
  useEffect(() => {
    if (space === "family" || !token) return;
    let alive = true;
    fetch(`${API_BASE}/api/family-space`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setInFamily(!!d?.family); }).catch(() => {});
    return () => { alive = false; };
  }, [space, token]);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const there = space === "life" ? "FamilyHub" : "LifeHub";
  const items = useMemo(() => movableItems(data.family, (s: FamilySection) => SECTION_INFO[s]?.label), [data.family]);
  const shown = q.trim() ? items.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase())) : items;

  const move = async (item: HubItem, name: string) => {
    if (!token || busy) return;
    setBusy(itemKey(item));
    const ok = await moveToOtherHub(space, token, item, setData, data).catch(() => false);
    setBusy(null);
    say(ok ? `${name} moved to ${there}` : `${name} couldn't move right now. Check your connection and try again.`);
  };

  return (
    <Panel eyebrow="Move between hubs" title={`Move apps to ${there}`}>
      <p className="mb-3 text-sm text-slate-500" data-testid="move-hubs-blurb">
        {space === "life"
          ? "Move an app to FamilyHub so everyone in your family has it. Everything in it comes too. Anything you share with your family moves there on its own."
          : "Move an app back to your own LifeHub. Everything in it comes too, and it leaves FamilyHub."}
        {" "}Its saved things stay here as well, so moving it back brings them back.
      </p>
      {space === "life" && !inFamily ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm font-semibold text-slate-600">Start or join a family in FamilyHub first. Then you can move apps there.</p>
      ) : !items.length ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm font-semibold text-slate-600">No apps to move. Add apps from the Plugin Store.</p>
      ) : <>
        {items.length > 8 && <label className="relative mb-3 block">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an app" aria-label="Find an app to move" className={inputClass + " pl-9"} />
        </label>}
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="move-hubs-list">
          {shown.map(({ item, name }) => {
            const key = itemKey(item);
            return <li key={key} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3">
              <span className="min-w-0 flex-1 truncate font-bold text-slate-800">{name}</span>
              <button type="button" onClick={() => void move(item, name)} disabled={!!busy} data-testid={`move-${key}`}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-violet-50 px-3 text-sm font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-60">
                {busy === key ? <Loader2 size={15} className="animate-spin" /> : <ArrowRightLeft size={15} />} Move to {there}
              </button>
            </li>;
          })}
        </ul>
      </>}
    </Panel>
  );
}

/** "Move to FamilyHub" (or "Move to LifeHub") for an app's own page (the owner picked prototype 2, Dec 6, 2026): a quiet
 *  ··· button at the right of the app's heading that opens a small menu with the move in it, in the page's own font
 *  and grays, instead of a violet pill. Shown in LifeHub only once this account is in a family (FamilyHub keeps that
 *  on the device: pages/FamilyHub.tsx). */
export function MoveAppButton({ space, token, userId, section, data, setData, say, onMoved }: {
  space: "life" | "family"; token: string | null; userId: number | undefined; section: FamilySection; data: HubWorkspace;
  setData: (fn: (d: HubWorkspace) => HubWorkspace) => void; say: (m: string) => void; onMoved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const there = space === "life" ? "FamilyHub" : "LifeHub";
  const item = movableItems(data.family, (s) => SECTION_INFO[s]?.label).find((i) => i.item.kind === "section" && i.item.section === section);
  const inFamily = space === "family" || (() => { try { return !!JSON.parse(localStorage.getItem(`arise-family-info-v1:${userId ?? ""}`) || "{}").family; } catch { return false; } })();
  if (!item || !inFamily || !token) return null;
  const go = async () => {
    setOpen(false);
    if (busy) return;
    setBusy(true);
    const ok = await moveToOtherHub(space, token, item.item, setData, data).catch(() => false);
    setBusy(false);
    say(ok ? `${item.name} moved to ${there}` : `${item.name} couldn't move right now. Check your connection and try again.`);
    if (ok) onMoved();
  };
  return (
    <span className="move-app relative inline-flex" data-testid="move-app">
      <button type="button" onClick={() => setOpen((o) => !o)} disabled={busy} data-testid="move-app-button" aria-haspopup="menu" aria-expanded={open}
        aria-label={`More for ${item.name}: move to ${there}`} title={`Move to ${there}`}
        className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60 dark:bg-white/10 dark:text-slate-200">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <MoreHorizontal size={18} />}
      </button>
      {open && <>
        <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-[80] cursor-default" onClick={() => setOpen(false)} />
        <div role="menu" aria-label={item.name} data-light-island className="move-app-menu absolute right-0 top-full z-[81] mt-1.5 w-56 rounded-[14px] bg-white p-1.5 text-left shadow-[0_12px_32px_rgba(15,15,15,.16),0_0_0_1px_rgba(15,15,15,.06)]">
          <button type="button" role="menuitem" onClick={() => void go()} data-testid="move-app-go"
            className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2.5 text-[14.5px] font-medium text-[#37352f] hover:bg-[#efefed]">
            <ArrowRightLeft size={16} /><span className="move-label">Move to {there}</span>
          </button>
        </div>
      </>}
    </span>
  );
}
