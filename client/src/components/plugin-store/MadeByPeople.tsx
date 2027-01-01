// "Made with Plugin Maker" in the Plugin Store (the owner, Dec 22, 2026: plugins people make go "right in the store",
// mixed in with the regular ones and marked with the maker's name). Plugins people built in Plugin Maker
// (shared/pluginMaker.ts) and Arise approved, newest first. Tapping one opens its page in the Marketplace, where it's
// tried, got or bought, rated and reported like everything else people sell (server/creatorStore.ts).
import { useEffect, useState } from "react";
import { API_BASE } from "@/lib/queryClient";
import { kitIcon } from "@/components/plugin-kit/kitIcons";
import { priceLabel } from "@shared/creatorStore";
import { Poster, PosterRow, ROW_POSTER } from "./StorePosters";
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

/** A row of their posters. Nothing shows when there are none yet. */
export default function MadeByPeople({ token, onOpen, onAll, wide, pinned }: { token: string | null; onOpen: (id: string) => void; onAll: () => void; wide: boolean; pinned?: string[] }) {
  // The ones the admin pinned on the server (shared/storeLayout.ts) come first.
  const list = pinnedFirst(useMadeByPeople(token), pinned);
  if (!list.length) return null;
  return <div data-testid="store-made-by-people"><PosterRow id="made" title="Made with Plugin Maker" wide={wide} seeAll={onAll}>{list.map((p) => <li key={p.id} className="w-[146px] shrink-0 snap-start lg:w-[200px]">
    <Poster name={p.def.name} color={p.def.color} icon={kitIcon(p.def.icon)} onOpen={() => onOpen(p.id)} max={wide ? 44 : 33} className={ROW_POSTER} testId="store-made-item" />
    <p className="mt-2 truncate text-[14.5px] text-[var(--st-sub)] lg:text-[17px]">Made by @{p.handle}</p><p className="text-[14.5px] font-semibold text-[var(--st-text)] lg:text-[17px]">{p.owned ? "Yours" : priceLabel(p.price)}</p></li>)}</PosterRow></div>;
}
