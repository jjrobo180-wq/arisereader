// The Plugin Store's Arise Arcade section (Dec 15, 2026): every game, by shelf, drawn like the store's own cards
// (its --s-* colors). Tapping a game opens Arise Arcade on that game's page. Loaded only when the section opens,
// so the cover art doesn't weigh down the rest of the store.
import { useMemo } from "react";
import GameArt, { hasArt } from "@/arcade/covers/Art";
import { CATEGORIES, GAMES, type CategoryId } from "@shared/arcade/catalog";

const SHELF: Record<CategoryId, string> = { board: "Board classics", quick: "Quick games", brain: "Brain battles", cards: "Cards and dice", words: "Word games", learn: "Math and trivia" };

export default function ArcadeShelf({ query, onPlay, ring = "" }: { query: string; onPlay: (gameId: string) => void; ring?: string }) {
  const q = query.trim().toLowerCase();
  const shown = useMemo(() => GAMES.filter((g) => !q || `${g.title} ${g.name} ${g.blurb}`.toLowerCase().includes(q)), [q]);
  if (!shown.length) return <p className="rounded-[1.2rem] bg-[var(--s-surface)] p-10 text-center text-[15px] font-semibold text-[var(--s-sub)] ring-1 ring-[var(--s-line)]">No games match that.</p>;
  return <div className="space-y-7" data-testid="arcade-shelf">
    {CATEGORIES.map((c) => {
      const games = shown.filter((g) => g.category === c.id);
      if (!games.length) return null;
      return <section key={c.id} aria-label={SHELF[c.id]} className="space-y-3">
        <h3 className="text-[17px] font-bold text-[var(--s-text)]">{SHELF[c.id]} <span className="text-[13px] font-medium text-[var(--s-faint)]">{games.length}</span></h3>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {games.map((g) => <li key={g.id}>
            <button type="button" onClick={() => onPlay(g.id)} data-testid={`store-game-${g.id}`}
              className={`flex h-full w-full flex-col overflow-hidden rounded-[1rem] border border-[var(--s-line)] bg-[var(--s-surface)] text-left transition-shadow hover:shadow-[0_10px_24px_-16px_rgba(0,0,0,.35)] ${ring}`}>
              <span className="relative block aspect-[4/3] w-full overflow-hidden" style={{ background: g.color }}>
                {hasArt(g.id) && <span className="absolute inset-0 [&>*]:h-full [&>*]:w-full"><GameArt gameId={g.id} /></span>}
              </span>
              <span className="block px-3 pb-3 pt-2.5">
                <span className="block truncate text-[15px] font-bold text-[var(--s-text)]">{g.title}</span>
                <span className="block truncate text-[13px] text-[var(--s-sub)]">{g.name !== g.title ? g.name : g.blurb}</span>
              </span>
            </button>
          </li>)}
        </ul>
      </section>;
    })}
  </div>;
}
