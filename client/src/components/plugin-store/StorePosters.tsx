// "Movie posters" (design 22 of 35, the owner, Dec 29, 2026): the Plugin Store's other front page, to try beside
// "Picked collections" (design 15) before one is chosen. One big poster, rows of posters to swipe, then every section
// in tall letters. It's always dark. PluginStore.tsx keeps the switch, the plugins and every button's work.
import type { ReactNode } from "react";
import {
  Bean, Bell, Building2, Calculator, Car, Circle, CircleDot, Contrast, Copy, Crown, Film, Fish, Gem, Grid3x3, Hash, Headphones, KeyRound, Landmark, Layers, MapPin, Mic,
  Moon, PiggyBank, Rocket, Route, Scissors, Ship, Spade, Split, Target, Type, User, type LucideIcon,
} from "lucide-react";
import type { Plugin } from "@shared/pluginStore";

/** Every game has the same controller in the store; on a poster each gets a picture of its own. */
const GAME_ICONS: Readonly<Record<string, LucideIcon>> = {
  "haven-city": Building2, "aurora-racers": Car, "prism-paintball": Target, "skybound-sprint": Rocket, "twinlight-run": Moon, "chime-of-aoren": Bell,
  "road-mix": Route, "road-songs": Headphones, "road-lyrics": Mic, "road-movies": Film, "road-people": User, "road-history": Landmark, "road-facts": Split, "road-roadside": MapPin,
  four: CircleDot, checkers: Crown, reversi: Contrast, mancala: Bean, dots: Grid3x3, gomoku: Circle, tictactoe: Hash, gobble: Layers, rps: Scissors, memory: Copy,
  ultimate: Grid3x3, seabattle: Ship, codebreaker: KeyRound, nim: Gem, fifteen: Calculator, eights: Spade, gofish: Fish, pig: PiggyBank, "word-tiles": Type, "word-rescue": Type,
};
export const posterIcon = (p: Pick<Plugin, "id">, fallback: LucideIcon): LucideIcon => GAME_ICONS[/-game-(.+)$/.exec(p.id)?.[1] ?? ""] ?? fallback;

/** The poster's ground: the plugin's own color, much darker, so white letters always read on it. */
export const posterGround = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * 0.36)).join(" ")})`;
};

export type PosterRow = { id: string; title: string; items: Plugin[]; seeAll?: () => void };
export type PosterSection = { name: string; count: string; go: () => void };

export default function StorePosters({ hero, rows, sections, iconOf, action, onOpen, wide, ring }: {
  hero: Plugin | undefined; rows: PosterRow[]; sections: PosterSection[]; iconOf: (p: Plugin) => LucideIcon; action: (p: Plugin) => ReactNode; onOpen: (id: string) => void; wide: boolean; ring: string;
}) {
  const poster = (p: Plugin) => {
    const Icon = posterIcon(p, iconOf(p));
    return <li key={p.id} className="shrink-0 snap-start">
      <button type="button" onClick={() => onOpen(p.id)} className={`store-poster relative flex flex-col justify-end overflow-hidden p-3.5 text-left text-white ${wide ? "h-[300px] w-[200px]" : "h-[218px] w-[146px]"} ${ring}`}
        style={{ background: posterGround(p.color) }} data-testid={`poster-${p.id}`}>
        <Icon aria-hidden strokeWidth={2.6} className={`pointer-events-none absolute -top-4 ${wide ? "-right-16 h-[260px] w-[260px]" : "-right-11 h-[190px] w-[190px]"}`} style={{ color: p.color }} />
        <span className={`store-poster-type relative ${wide ? "text-[42px]" : "text-[33px]"}`}>{p.name}</span>
      </button>
    </li>;
  };
  const HeroIcon = hero ? posterIcon(hero, iconOf(hero)) : null;
  return <section aria-label="Discover" className="space-y-7 pb-6" data-testid="store-posters">
    {hero && HeroIcon && <div>
      <button type="button" onClick={() => onOpen(hero.id)} className={`relative flex flex-col justify-end overflow-hidden text-left text-white ${wide ? "h-[460px] w-full p-10" : "-mx-5 h-[350px] w-[calc(100%+2.5rem)] p-5"} ${ring}`}
        style={{ background: posterGround(hero.color) }} data-testid="store-posters-hero">
        <HeroIcon aria-hidden strokeWidth={2.4} className={`pointer-events-none absolute ${wide ? "-top-16 right-10 h-[600px] w-[600px]" : "-right-20 -top-8 h-[340px] w-[340px]"}`} style={{ color: hero.color }} />
        <span className={`store-poster-type relative ${wide ? "text-[150px]" : "text-[100px]"}`}>{hero.name}</span>
      </button>
      <div className="flex items-center justify-between gap-4 pt-4">
        <p className="min-w-0 text-[17px] leading-snug text-[var(--s-text)]">{hero.tagline}</p>
        <span className="shrink-0">{action(hero)}</span>
      </div>
    </div>}
    {rows.map((r) => <section key={r.id} aria-labelledby={`sp-${r.id}`} data-testid={`poster-row-${r.id}`}>
      <div className="mb-2 flex items-end justify-between gap-3">
        <h3 id={`sp-${r.id}`} className="store-poster-type text-[30px] text-[var(--s-text)]">{r.title}</h3>
        {r.seeAll && <button type="button" onClick={r.seeAll} className={`-mr-2 inline-flex h-11 items-end rounded-full px-2 pb-1 text-[15px] font-semibold text-[var(--s-text)] ${ring}`}>See all</button>}
      </div>
      <ul className={`flex snap-x gap-2.5 overflow-x-auto [scrollbar-width:none] ${wide ? "" : "-mx-5 scroll-px-5 px-5"}`}>{r.items.map(poster)}</ul>
    </section>)}
    <section aria-labelledby="sp-all" data-testid="store-posters-sections">
      <h3 id="sp-all" className="store-poster-type mb-1 text-[30px] text-[var(--s-text)]">All categories</h3>
      <ul className={wide ? "grid grid-cols-3 gap-x-12" : ""}>{sections.map((s) => <li key={s.name}>
        <button type="button" onClick={s.go} className={`store-poster-type flex min-h-[54px] w-full items-center justify-between gap-3 text-left text-[38px] text-[var(--s-text)] ${ring}`}>
          <span className="min-w-0">{s.name}</span><span className="shrink-0 text-[26px] text-[var(--s-sub)]">{s.count}</span>
        </button></li>)}</ul>
    </section>
  </section>;
}
