// The Plugin Store's Arise Arcade section (Dec 15, 2026): every game, by shelf, drawn like the store's own cards
// (its --s-* colors). Since Dec 16, 2026 each game is its own plugin (shared/arcade/hubArcade.ts): a card's button
// adds it (or opens it once added), and tapping the card opens its page in the store, like any plugin. Loaded only
// when the section opens, so the cover art doesn't weigh down the rest of the store.
import { useMemo, type ReactNode } from "react";
import HubCover from "./HubCover";
import type { GameInfo } from "@shared/arcade/catalog";
import { GAME_SHELF, HUB_SHELF_ORDER, gameOfPlugin } from "@shared/arcade/hubArcade";
import { searchPlugins, type Plugin } from "@shared/pluginStore";

type Props = {
  /** This hub's game plugins. */
  plugins: readonly Plugin[];
  query: string;
  /** The store's Add / Open button for a plugin. */
  action: (p: Plugin) => ReactNode;
  /** Opens a game's page in the store. */
  onOpen: (p: Plugin) => void;
  ring?: string;
};

export default function ArcadeShelf({ plugins, query, action, onOpen, ring = "" }: Props) {
  const shown = useMemo(() => searchPlugins(plugins, query)
    .map((p) => ({ p, g: gameOfPlugin(p.id) }))
    .filter((x): x is { p: Plugin; g: GameInfo } => !!x.g), [plugins, query]);
  if (!shown.length) return <p className="rounded-[1.2rem] bg-[var(--s-surface)] p-10 text-center text-[15px] font-semibold text-[var(--s-sub)] ring-1 ring-[var(--s-line)]">No games match that.</p>;
  return <div className="space-y-7" data-testid="arcade-shelf">
    {HUB_SHELF_ORDER.map((c) => {
      const games = shown.filter((x) => x.g.category === c);
      if (!games.length) return null;
      return <section key={c} aria-label={GAME_SHELF[c].title} className="space-y-3">
        <h3 className="text-[17px] font-bold text-[var(--s-text)]">{GAME_SHELF[c].title} <span className="text-[13px] font-medium text-[var(--s-faint)]">{games.length}</span></h3>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {games.map(({ p, g }) => <li key={p.id} className="relative flex flex-col overflow-hidden rounded-[1rem] border border-[var(--s-line)] bg-[var(--s-surface)] transition-shadow hover:shadow-[0_10px_24px_-16px_rgba(0,0,0,.35)]" data-testid={`store-game-${g.id}`}>
            <button type="button" onClick={() => onOpen(p)} aria-label={`${p.name}, ${g.name}. See details`} className={`flex flex-1 flex-col text-left ${ring}`} data-testid={`store-game-open-${g.id}`}>
              <span className="relative block aspect-[4/3] w-full overflow-hidden" style={{ background: g.color }}>
                <span className="absolute inset-0"><HubCover gameId={g.id} /></span>
              </span>
              <span className="block px-3 pt-2.5">
                <span className="block truncate text-[15px] font-bold text-[var(--s-text)]">{p.name}</span>
                <span className="block truncate text-[13px] text-[var(--s-sub)]">{g.name !== g.title ? g.name : g.blurb}</span>
              </span>
            </button>
            <span className="flex items-center justify-between gap-2 px-3 pb-3 pt-2">
              <span className="text-[12px] font-medium text-[var(--s-faint)]">{g.category === "worlds" ? "Open world" : g.category === "road" ? "Premium · hands-free" : g.category === "action" ? "Premium · one player" : `${g.minutes} min`}</span>
              {action(p)}
            </span>
          </li>)}
        </ul>
      </section>;
    })}
  </div>;
}
