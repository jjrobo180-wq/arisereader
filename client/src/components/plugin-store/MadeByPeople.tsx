// "Made with Plugin Maker" in the Plugin Store (the owner, Dec 22, 2026: plugins people make go "right in the store",
// mixed in with the regular ones and marked with the maker's name). Plugins people built in Plugin Maker
// (shared/pluginMaker.ts) and Arise approved, newest first. Tapping one opens its page in the Marketplace, where it's
// tried, got or bought, rated and reported like everything else people sell (server/creatorStore.ts).
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { priceLabel } from "@shared/creatorStore";
import { pinnedFirst } from "@shared/storeLayout";

export type MadeItem = { id: string; handle: string; price: number; owned?: boolean; def: { name: string; tagline: string; icon: string; color: string; kind: string } };
let cache: { token: string; at: number; list: MadeItem[] } | null = null;

export function useMadeByPeople(token: string | null): MadeItem[] {
  const [list, setList] = useState<MadeItem[]>(() => (cache && cache.token === token ? cache.list : []));
  useEffect(() => {
    if (!token) return;
    if (cache && cache.token === token && Date.now() - cache.at < 120_000) { setList(cache.list); return; }
    let live = true;
    fetch(`${API_BASE}/api/creator/gallery?shelf=new`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { plugins: [] }))
      .then((d) => { const made = (Array.isArray(d?.plugins) ? d.plugins : []).filter((p: MadeItem) => p?.def?.kind === "maker").slice(0, 24); cache = { token, at: Date.now(), list: made }; if (live) setList(made); })
      .catch(() => {});
    return () => { live = false; };
  }, [token]);
  return list;
}

/** A row of them, in the store's own colors. Nothing shows when there are none yet. */
export default function MadeByPeople({ token, onOpen, onMake, ring, pinned }: { token: string | null; onOpen: (id: string) => void; onMake?: () => void; ring: string; pinned?: string[] }) {
  // The ones the admin pinned on the server (shared/storeLayout.ts) come first.
  const list = pinnedFirst(useMadeByPeople(token), pinned);
  if (!list.length && !onMake) return null;
  return <section aria-labelledby="ps-made" data-testid="store-made-by-people">
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 id="ps-made" className="text-[19px] font-bold tracking-[-.01em] text-[var(--s-text)]">Made with Plugin Maker</h2>
      {onMake && <button type="button" onClick={onMake} className={`text-[14px] font-semibold text-[var(--s-accent-text)] ${ring}`}>Make your own</button>}
    </div>
    {!list.length ? <p className="rounded-2xl border border-dashed border-[var(--s-line)] px-4 py-4 text-[14px] text-[var(--s-sub)]">Plugins people build in Plugin Maker show up here once Arise approves them. Be the first.</p>
      : <ul className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">{list.map((p) => { const I = kitIcon(p.def.icon); return <li key={p.id} className="w-[15rem] shrink-0 snap-start">
        <button type="button" onClick={() => onOpen(p.id)} className={`flex w-full items-center gap-3 rounded-2xl border border-[var(--s-line)] bg-[var(--s-surface)] p-3 text-left ${ring}`} data-testid="store-made-item">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[0.9rem] text-white" style={{ background: p.def.color }}><I className="h-6 w-6" aria-hidden /></span>
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-[var(--s-text)]">{p.def.name}</span>
            <span className="block truncate text-[12.5px] text-[var(--s-sub)]">Made by @{p.handle}</span>
            <span className="text-[12.5px] font-bold text-[var(--s-accent-text)]">{p.owned ? "Yours" : priceLabel(p.price)}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--s-faint)]" aria-hidden />
        </button></li>; })}</ul>}
  </section>;
}
