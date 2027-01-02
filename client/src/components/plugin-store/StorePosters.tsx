// The Plugin Store's look, everywhere in it: "Movie posters" (the owner picked design 22 of 54, Dec 29, 2026: "build it
// as a whole new plugin experience… the entire store needs to match 22"). Every plugin, game, pack, template and section
// is a poster: its own color, very dark, with its picture huge behind tall white letters. This file is how things look;
// PluginStore.tsx has the plugins, the pages and what every button does. Two modes (Dec 31, 2026): Dark, black as it was,
// and Day, white with black type. The store's colors are the --st-* variables in pluginStore.css; posters stay dark in both.
import type { CSSProperties, ReactNode } from "react";
import {
  AlignLeft, Bean, Bell, BookOpen, Brain, Building2, Calculator, Car, Check, Circle, CircleDot, Clock3, Combine, Contrast, Copy, Crown, Divide, Eye, Film, Fish, FlaskConical, Gauge, Gem, Globe2, Grid3x3, Hash,
  Headphones, KeyRound, Landmark, Layers, ListOrdered, Map as MapIcon, MapPin, MessageSquareQuote, Mic, Moon, PiggyBank, Plus, Puzzle, Rocket, Route, Scale, Scissors, Search, Ship, Shapes, Spade, SpellCheck, Split, Sprout, Swords,
  Target, Type, User, Wallet, X, Zap, type LucideIcon,
} from "lucide-react";
import type { Plugin } from "@shared/pluginStore";
import { mix } from "@shared/coachBrand";

/** Games all carry the same controller in the catalog; on a poster each gets a picture of its own. */
const GAME_ICONS: Readonly<Record<string, LucideIcon>> = {
  "haven-city": Building2, "aurora-racers": Car, "prism-paintball": Target, "skybound-sprint": Rocket, "twinlight-run": Moon, "chime-of-aoren": Bell,
  "road-mix": Route, "road-songs": Headphones, "road-lyrics": Mic, "road-movies": Film, "road-people": User, "road-history": Landmark, "road-facts": Split, "road-roadside": MapPin,
  four: CircleDot, checkers: Crown, reversi: Contrast, mancala: Bean, dots: Grid3x3, gomoku: Circle, tictactoe: Hash, gobble: Layers, rps: Scissors, memory: Copy,
  ultimate: Grid3x3, seabattle: Ship, codebreaker: KeyRound, nim: Gem, fifteen: Calculator, eights: Spade, gofish: Fish, pig: PiggyBank,
  "word-tiles": Type, "word-rescue": Puzzle, "synonym-sprint": Zap, "sentence-fix": AlignLeft, spelling: SpellCheck, "letter-forge": Combine, "context-clues": Search, "roots-affixes": Sprout, "syllable-smash": Split,
  "parts-speech": MessageSquareQuote, "figurative-language": BookOpen, "reading-detective": Eye, "sequence-story": ListOrdered, "analogy-arena": Scale,
  "math-duel": Swords, "pattern-power": Shapes, "fact-dash": Gauge, geography: Globe2, "multiplication-mayhem": X, "fraction-frenzy": Divide, "decimal-dash": Hash, "geometry-grid": Shapes, "money-math": Wallet,
  "time-trial": Clock3, "estimation-station": Brain, "science-lab": FlaskConical, "states-capitals": MapIcon, "history-hustle": Landmark,
};
export const posterIcon = (p: Pick<Plugin, "id">, fallback: LucideIcon): LucideIcon => GAME_ICONS[/-game-(.+)$/.exec(p.id)?.[1] ?? ""] ?? fallback;

const HEX = /^#[0-9a-f]{6}$/i;
/** A poster's two colors: its ground, dark enough that white letters always read on it, and its picture. A nearly black
 *  plugin color is lifted, so its picture shows. */
export function posterColors(color: string): { ground: string; art: string } {
  const hex = HEX.test(color) ? color : "#475569", n = parseInt(hex.slice(1), 16);
  const light = (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11;
  return { ground: mix(hex, "#000000", 0.64), art: light < 62 ? mix(hex, "#ffffff", 0.34) : hex };
}
/** The largest size a name's longest word fits at, in a poster this many letters wide; long names step down too. */
export const posterType = (name: string, max: number): string => {
  const longest = Math.max(...name.split(/[\s-]+/).map((w) => w.length), 1);
  return `min(${name.length > 24 ? Math.round(max * 0.8) : max}px, ${(82 / (longest * 0.43)).toFixed(1)}cqw)`;
};

export { STORE_MODE_KEY, readStoreMode, storeModeFor, storeModeValue, type StoreMode } from "./storeMode";

export const storeRing = "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--st-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--st-page)]";
/** The store's buttons: the main color for the one thing to do (white in Dark, black in Day), gray for the rest. */
export const whiteBtn = `inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full store-primary px-6 text-[16px] font-bold transition active:scale-[.97] disabled:opacity-60 ${storeRing}`;
export const grayBtn = `inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-[var(--st-raised)] px-6 text-[16px] font-bold text-[var(--st-text)] transition active:scale-[.97] ${storeRing}`;

type Art = { name: string; color: string; icon: LucideIcon };

/** One poster. `corner` is its round button (Add, or a check once it's added); `note` a short line above the name. */
export function Poster({ name, color, icon: Icon, onOpen, corner, note, max = 36, className = "", testId, label }: Art & { onOpen: () => void; corner?: ReactNode; note?: string; max?: number; className?: string; testId?: string; label?: string }) {
  const c = posterColors(color);
  return <div className={`relative ${className}`} data-testid={testId}>
    <button type="button" onClick={onOpen} aria-label={label ?? name} className={`store-poster relative flex h-full w-full flex-col justify-end overflow-hidden text-left text-white ${storeRing}`} style={{ background: c.ground }}>
      <Icon aria-hidden strokeWidth={2.6} className="pointer-events-none absolute right-[-30%] top-[-7%] h-auto w-[130%]" style={{ color: c.art }} />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5" style={{ background: `linear-gradient(to top, ${c.ground} 12%, transparent)` }} />
      <span className="relative block p-[8.5%]">
        {note && <span className="mb-1 block text-[13px] font-semibold leading-tight">{note}</span>}
        <span className="store-poster-type block" style={{ fontSize: posterType(name, max) }}>{name}</span>
      </span>
    </button>
    {corner && <span className="absolute left-2 top-2">{corner}</span>}
  </div>;
}

/** The round button on a poster: add it, or a check that opens it once it's added. */
export function CornerButton({ on, label, onClick, testId }: { on: boolean; label: string; onClick: () => void; testId: string }) {
  return <button type="button" onClick={onClick} aria-label={label} data-testid={testId}
    className={`grid h-11 w-11 place-items-center rounded-full transition active:scale-90 ${storeRing} ${on ? "bg-black/55 text-white" : "store-white"}`}>
    {on ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> : <Plus className="h-[22px] w-[22px]" strokeWidth={2.8} aria-hidden />}</button>;
}

/** A grid of posters: two across on a phone, as many as fit on a computer. */
export const PosterGrid = ({ children, testId }: { children: ReactNode; testId?: string }) =>
  <ul className="grid grid-cols-2 gap-x-2.5 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(205px,1fr))] lg:gap-x-3.5 lg:gap-y-7" data-testid={testId}>{children}</ul>;

/** A row of posters to swipe, with its title and See all. */
export function PosterRow({ id, title, children, seeAll, wide }: { id: string; title: string; children: ReactNode; seeAll?: () => void; wide: boolean }) {
  return <section aria-labelledby={`sp-${id}`} data-testid={`poster-row-${id}`}>
    <div className="mb-2.5 flex items-end justify-between gap-3">
      <h2 id={`sp-${id}`} className="store-poster-type text-[30px] text-[var(--st-text)] lg:text-[38px]">{title}</h2>
      {seeAll && <button type="button" onClick={seeAll} aria-label={`See all: ${title}`} className={`-mr-2 inline-flex h-11 shrink-0 items-end rounded-full px-2 pb-0.5 text-[15.5px] font-semibold text-[var(--st-text)] lg:text-[18px] ${storeRing}`}>See all</button>}
    </div>
    <ul className={`flex snap-x gap-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:gap-3.5 ${wide ? "" : "-mx-5 scroll-px-5 px-5"}`}>{children}</ul>
  </section>;
}
export const ROW_POSTER = "h-[218px] w-[146px] lg:h-[300px] lg:w-[200px]";

/** The big poster at the top of Home. */
export function Hero({ name, color, icon: Icon, line, action, onOpen, wide }: Art & { line: string; action: ReactNode; onOpen: () => void; wide: boolean }) {
  const c = posterColors(color);
  return <div>
    <button type="button" onClick={onOpen} aria-label={name} className={`relative flex flex-col justify-end overflow-hidden text-left text-white ${storeRing} ${wide ? "h-[470px] w-full p-10" : "-mx-5 h-[370px] w-[calc(100%+2.5rem)] p-5"}`} style={{ background: c.ground, containerType: "inline-size" }} data-testid="store-posters-hero">
      <Icon aria-hidden strokeWidth={2.4} className={`pointer-events-none absolute ${wide ? "-top-16 right-10 h-[600px] w-[600px]" : "-right-20 -top-8 h-[360px] w-[360px]"}`} style={{ color: c.art }} />
      <span className="store-poster-type relative block" style={{ fontSize: posterType(name, wide ? 150 : 104) }}>{name}</span>
    </button>
    <div className="flex items-center justify-between gap-4 pt-4"><p className="min-w-0 text-[17px] leading-snug text-[var(--st-text)] lg:text-[21px]">{line}</p>{action}</div>
  </div>;
}

/** The top of every page but Home: what it is, how many, and its color. */
export function PageBanner({ name, color, icon: Icon, line, wide, children }: Art & { line?: string; wide: boolean; children?: ReactNode }) {
  const c = posterColors(color);
  return <header className={`relative flex flex-col justify-end overflow-hidden text-white ${wide ? "min-h-[280px] px-10 py-8" : "-mx-5 -mt-5 min-h-[196px] px-5 py-5"}`} style={{ background: c.ground, containerType: "inline-size" }} data-testid="store-page-banner">
    <Icon aria-hidden strokeWidth={2.4} className={`pointer-events-none absolute ${wide ? "-top-14 right-12 h-[420px] w-[420px]" : "-right-14 -top-7 h-[250px] w-[250px]"}`} style={{ color: c.art }} />
    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-3/4" style={{ background: `linear-gradient(to right, ${c.ground} 25%, transparent)` }} />
    <h1 className="store-poster-type relative max-w-[86%]" style={{ fontSize: posterType(name, wide ? 116 : 68) }} data-testid="store-page-title">{name}</h1>
    {line && <p className="relative mt-1.5 max-w-[17rem] text-[16px] font-medium leading-snug lg:max-w-[34rem] lg:text-[20px]">{line}</p>}
    {children && <div className="relative mt-4 flex flex-wrap gap-2">{children}</div>}
  </header>;
}

/** The filters under a banner. */
export const FilterRow = ({ items }: { items: { label: string; on: boolean; go: () => void }[] }) => <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] max-lg:-mx-5 max-lg:px-5" role="group" aria-label="Show" data-testid="store-filters">
  {items.map((f) => <button key={f.label} type="button" onClick={f.go} aria-pressed={f.on} className={`inline-flex h-11 shrink-0 items-center rounded-full px-[18px] text-[15.5px] font-semibold ${storeRing} ${f.on ? "store-primary" : "bg-[var(--st-field)] text-[var(--st-text)]"}`}>{f.label}</button>)}
</div>;

/** The store's menu: five places, all on the screen at once, in the posters' letters. */
export function StoreTabs({ tabs, wide }: { tabs: { id: string; label: string; on: boolean; go: () => void }[]; wide: boolean }) {
  return <nav aria-label="Store sections" className={wide ? "flex items-stretch gap-7" : "flex items-stretch justify-between"} data-testid="store-tabs">
    {tabs.map((t) => <button key={t.id} type="button" onClick={t.go} aria-current={t.on ? "page" : undefined} data-testid={`store-tab-${t.id}`}
      className={`store-poster-type relative inline-flex items-center whitespace-nowrap ${storeRing} ${wide ? "h-16 text-[30px]" : "h-[46px] text-[22px]"} ${t.on ? "text-[var(--st-text)]" : "text-[var(--st-muted)]"}`}>
      {t.label}{t.on && <span aria-hidden className={`absolute inset-x-0 bottom-0 store-primary ${wide ? "h-[5px]" : "h-1"}`} />}</button>)}
  </nav>;
}

/** Nothing to show here. */
export const Empty = ({ title, line, children }: { title: string; line: string; children?: ReactNode }) => <div className="flex flex-col items-start gap-2 py-10" data-testid="store-empty">
  <p className="store-poster-type text-[44px] text-[var(--st-text)]">{title}</p><p className="text-[17px] text-[var(--st-sub)]">{line}</p>{children && <div className="mt-3">{children}</div>}</div>;

/** A whole-screen page over the store: a plugin's, or a pack's. A poster across the top on a phone, down the side on a
 *  computer; the buttons stay in view at the bottom of a phone. */
export function PosterPage({ name, color, icon: Icon, kicker, line, wide, onClose, actions, children, testId, actionsTestId }: Art & { kicker: ReactNode; line: string; wide: boolean; onClose: () => void; actions: ReactNode; children: ReactNode; testId: string; actionsTestId?: string }) {
  const c = posterColors(color);
  const close = <button type="button" onClick={onClose} aria-label="Close" className={`grid h-12 w-12 place-items-center rounded-full bg-black/60 text-white ${storeRing}`} data-testid="store-page-close"><X className="h-6 w-6" strokeWidth={2.4} aria-hidden /></button>;
  const title = (max: number, ink = "text-[var(--st-text)]") => <h2 className={`store-poster-type relative ${ink}`} style={{ fontSize: posterType(name, max) }}>{name}</h2>;
  if (wide) return <div role="dialog" aria-modal="true" aria-label={name} className="kb-sheet absolute inset-0 z-[85] overflow-y-auto overscroll-contain bg-[var(--st-page)] text-[var(--st-text)]" style={{ zoom: 0.78 } as CSSProperties} data-testid={testId}>
    <div className="mx-auto grid max-w-[1600px] grid-cols-[minmax(340px,460px)_minmax(0,1fr)] gap-16 px-12 py-12">
      <div className="relative self-start overflow-hidden lg:sticky lg:top-12" style={{ background: c.ground, aspectRatio: "2 / 3" }}><Icon aria-hidden strokeWidth={2.4} className="absolute right-[-30%] top-[-6%] h-auto w-[130%]" style={{ color: c.art }} /></div>
      <div className="min-w-0 pb-16">
        <div className="mb-8 flex justify-end">{close}</div>
        <div style={{ containerType: "inline-size" }}>{title(150)}</div>
        <div className="mt-4 text-[19px] font-medium text-[var(--st-sub)]">{kicker}</div>
        <p className="mt-4 max-w-[46rem] text-[27px] leading-snug">{line}</p>
        <div className="mt-8 flex flex-wrap gap-3 [&_:is(button,a)]:min-h-16 [&_:is(button,a)]:px-9 [&_:is(button,a)]:text-[21px]" data-testid={actionsTestId}>{actions}</div>
        <div className="mt-12 space-y-12 [&_p]:max-w-[52rem]">{children}</div>
      </div>
    </div>
  </div>;
  return <div role="dialog" aria-modal="true" aria-label={name} className="kb-sheet fixed inset-0 z-[85] flex flex-col bg-[var(--st-page)] text-[var(--st-text)]" data-testid={testId}>
    <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
      {/* The poster starts below the clock: its picture ran up under the strip behind the clock, which covers it in the
          poster's own colour, so the top of the picture was cut off flat there (the iPhone screen check, Jan 2, 2027:
          two tones at the top of 20 plugins' pages). --sat is 0 on the web. */}
      <header className="relative flex h-[calc(430px+var(--sat,env(safe-area-inset-top,0px)))] flex-col justify-end overflow-hidden px-5 pb-5" style={{ background: c.ground, containerType: "inline-size" }} data-testid="store-page-poster">
        <Icon aria-hidden strokeWidth={2.4} className="pointer-events-none absolute -right-20 top-[calc(var(--sat,env(safe-area-inset-top,0px))+1.25rem)] h-[370px] w-[370px]" style={{ color: c.art }} />
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2" style={{ background: `linear-gradient(to top, ${c.ground} 15%, transparent)` }} />
        {title(96, "text-white")}
      </header>
      <div className="space-y-8 px-5 pb-8 pt-4"><div><div className="text-[15.5px] font-medium text-[var(--st-sub)]">{kicker}</div><p className="mt-2 text-[21px] leading-snug">{line}</p></div>{children}</div>
    </div>
    <span className="absolute left-3 top-[calc(var(--sat,env(safe-area-inset-top,0px))+.5rem)]">{close}</span>
    <div className="flex shrink-0 gap-2.5 bg-[var(--st-page)] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 [&>*]:flex-1" data-testid={actionsTestId}>{actions}</div>
  </div>;
}
/** A titled part of a poster page. */
export const Part = ({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) => <section data-testid={testId}><h3 className="store-poster-type mb-3 text-[30px] text-[var(--st-text)] lg:text-[40px]">{title}</h3>{children}</section>;
/** Plain lines with a check or a number beside each. */
export const Lines = ({ items, numbered = false }: { items: readonly string[]; numbered?: boolean }) => <ul className="lg:max-w-[52rem]">{items.map((t, i) => <li key={`${i}${t}`} className="flex gap-3.5 border-b border-[var(--st-divider)] py-3 text-[17px] leading-snug last:border-0 lg:text-[21px]">
  {numbered ? <span className="store-poster-type w-6 shrink-0 text-[26px] leading-none">{i + 1}</span> : <Check className="mt-0.5 h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}<span className="min-w-0">{t}</span></li>)}</ul>;
