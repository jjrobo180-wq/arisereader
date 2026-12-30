// Nine front pages for the Plugin Store (designs 36, 39, 40, 41, 42, 43, 45, 51 and 54, the owner, Dec 29, 2026: "add the
// following to the testflight so i can test and see which one i like"). Each one shows the same plugins and the same
// sections; PluginStore.tsx keeps the plugins, the buttons' work, the switch and the colors (frontLooks.ts).
import { useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react";
import type { Plugin } from "@shared/pluginStore";
import { posterIcon, type PosterRow } from "./StorePosters";
import { shades, type StoreFront } from "./frontLooks";

export type FrontSection = { name: string; count: string; go: () => void; icon: LucideIcon; color: string; few: Plugin[] };
type Props = {
  look: StoreFront; top: Plugin[]; rows: PosterRow[]; sections: FrontSection[]; iconOf: (p: Plugin) => LucideIcon;
  action: (p: Plugin) => ReactNode; onOpen: (id: string) => void; wide: boolean; night: boolean; ring: string;
};
/** Add button colors: [ground, words, ground once added, words once added, corner]. */
type Btn = readonly [string, string, string, string, number?];

export default function StoreFronts({ look, top, rows, sections, iconOf, action, onOpen, wide, night, ring }: Props) {
  const [tab, setTab] = useState(0);
  const [card, setCard] = useState(0);
  const icon = (p: Plugin) => posterIcon(p, iconOf(p));
  const Art = ({ p, size, className = "", style, w = 2 }: { p: Plugin; size: number; className?: string; style?: CSSProperties; w?: number }) => { const I = icon(p); return <I aria-hidden width={size} height={size} strokeWidth={w} className={`shrink-0 ${className}`} style={style} />; };
  const add = (p: Plugin, b: Btn, full = false) => <span className={`sf-add shrink-0 ${full ? "sf-add-full" : ""}`} style={{ "--a-bg": b[0], "--a-fg": b[1], "--o-bg": b[2], "--o-fg": b[3], "--a-r": `${b[4] ?? 22}px` } as CSSProperties}>{action(p)}</span>;
  const strip = (children: ReactNode, gap = "gap-3") => <ul className={`flex snap-x overflow-x-auto [scrollbar-width:none] ${gap} ${wide ? "" : "-mx-5 scroll-px-5 px-5"}`}>{children}</ul>;
  const h = (text: string, cls = "text-[24px] font-bold") => <h3 className={`mb-3 leading-tight text-[var(--s-text)] ${cls}`}>{text}</h3>;
  const words = (p: Plugin, name = "text-[18px] font-bold", sub = "var(--s-sub)") => <span className="min-w-0 flex-1"><span className={`block break-words leading-[1.2] ${name}`}>{p.name}</span><span className="mt-0.5 line-clamp-2 text-[15px] leading-snug" style={{ color: sub }}>{p.tagline}</span></span>;
  const open = (p: Plugin) => ({ type: "button" as const, onClick: () => onOpen(p.id), "aria-label": p.name });
  const bleed = wide ? "" : "-mx-5 w-[calc(100%+2.5rem)]";
  const tabs = rows.map((r) => r.title);
  const cur = rows[Math.min(tab, rows.length - 1)];
  /** The sections as one plain list, for the looks that end in words. */
  const list = (cls = "text-[19px] font-semibold", withIcon = false) => <ul className={wide ? "grid grid-cols-3 gap-x-12" : ""}>{sections.map((s) => <li key={s.name}>
    <button type="button" onClick={s.go} className={`flex min-h-[54px] w-full items-center gap-3 border-b border-[var(--s-line)] text-left text-[var(--s-text)] ${cls} ${ring}`}>
      {withIcon && <s.icon aria-hidden className="h-6 w-6 shrink-0" />}<span className="min-w-0 flex-1">{s.name}</span><span className="shrink-0 text-[16px] font-medium text-[var(--s-sub)]">{s.count}</span>
    </button></li>)}</ul>;
  const hero = top[0];
  if (!hero) return null;

  const views: Partial<Record<StoreFront, () => ReactNode>> = {
    // 36: every plugin as a wide cover, its color a big circle behind the picture.
    covers: () => {
      const b: Btn = ["#ffffff", "#0e1428", "#2a3358", "#ffffff"];
      const cover = (p: Plugin, ht: number, size: number) => { const c = shades(p.color); return <button {...open(p)} className={`relative block w-full overflow-hidden rounded-2xl ${ring}`} style={{ height: ht, background: c.deep }}>
        <span aria-hidden className="absolute rounded-full" style={{ width: ht * 1.15, height: ht * 1.15, right: -ht * 0.12, top: -ht * 0.12, background: c.color }} />
        <Art p={p} size={size} w={1.9} className="absolute" style={{ right: ht * 0.2, top: ht * 0.17, color: c.glow }} /></button>; };
      return <>
        <div>{cover(hero, wide ? 380 : 210, wide ? 240 : 130)}<div className="mt-3.5 flex items-center gap-3.5">{words(hero, "text-[26px] font-bold")}{add(hero, b)}</div></div>
        {rows.map((r) => <section key={r.id}>{h(r.title)}{strip(r.items.map((p) => <li key={p.id} className="w-[214px] shrink-0 snap-start">{cover(p, 122, 70)}<div className="mt-2 flex items-center justify-between gap-2"><span className="min-w-0 text-[17px] font-semibold leading-tight">{p.name}</span>{add(p, b)}</div></li>))}</section>)}
        <section>{h("Categories")}<ul className={`grid gap-2.5 ${wide ? "grid-cols-4" : "grid-cols-2"}`}>{sections.map((s) => <li key={s.name}><button type="button" onClick={s.go} className={`flex min-h-16 w-full items-center gap-3 rounded-[14px] bg-[var(--s-surface)] px-3.5 text-left text-[17px] font-semibold leading-tight ${ring}`}><s.icon aria-hidden className="h-[26px] w-[26px] shrink-0" style={{ color: shades(s.color).pale }} />{s.name}</button></li>)}</ul></section>
      </>;
    },
    // 39: one plugin after another, each a full-width block of bright color.
    billboards: () => {
      const paint = ["#ff6b2c", "#7cc6ff", "#ffc93c", "#5bd6a2", "#c9a2ff", "#ff8fb4"];
      return <>
        <ul className={wide ? "grid grid-cols-3" : "-mx-5"}>{top.slice(0, 6).map((p, i) => { const bg = paint[i], ink = shades(bg).deep; return <li key={p.id} className="relative">
          <button {...open(p)} className={`relative block h-[420px] w-full overflow-hidden px-5 pt-6 text-left align-top ${ring}`} style={{ background: bg, color: ink }}>
            <Art p={p} size={290} w={2.3} className="absolute -bottom-14 -right-10" />
            <span className="absolute left-5 right-5 top-6"><span className="block break-words text-[42px] font-extrabold leading-none tracking-[-.035em]">{p.name}</span><span className="mt-2.5 block max-w-[15.5rem] text-[18px] font-semibold leading-snug">{p.tagline}</span></span>
          </button>
          <span className="absolute bottom-6 left-5">{add(p, ["#000000", "#ffffff", "#ffffff", "#000000", 28])}</span></li>; })}</ul>
        <section>{h("All categories", "text-[34px] font-extrabold")}{list("text-[21px] font-bold")}</section>
      </>;
    },
    // 40: the collections as deep jewel-colored cards on black.
    midnight: () => {
      const paint = ["#3a1e8f", "#a8321a", "#0b5e54", "#0b4a86", "#7a4a00"], pale = ["#ffd166", "#8eecf5", "#ffadc6", "#b9fbc0"];
      const box = "rounded-[2rem] px-5 pb-3 pt-6 text-white";
      return <>
        <div className={wide ? "grid grid-cols-3 items-start gap-4" : "space-y-4"}>{rows.map((r, i) => <section key={r.id} className={box} style={{ background: paint[i % paint.length] }}>
          <h3 className="mb-2 text-[34px] font-extrabold leading-tight tracking-[-.025em]">{r.title}</h3>
          <ul>{r.items.slice(0, 4).map((p, j) => <li key={p.id} className="flex items-center gap-3.5 py-2.5"><button {...open(p)} className={`flex min-h-11 min-w-0 flex-1 items-center gap-3.5 text-left ${ring}`}><Art p={p} size={38} w={1.9} style={{ color: pale[j % 4] }} />{words(p, "text-[18px] font-bold", "rgba(255,255,255,.84)")}</button>{add(p, ["rgba(255,255,255,.18)", "#ffffff", "#ffffff", "#111111"])}</li>)}</ul>
        </section>)}</div>
        <section className={box} style={{ background: "var(--s-surface)" }}><h3 className="mb-2 text-[34px] font-extrabold leading-tight tracking-[-.025em]">Browse all</h3>{list("text-[18px] font-bold")}</section>
      </>;
    },
    // 41: posters by daylight, soft grounds with letters in each plugin's own ink.
    daylight: () => {
      const b: Btn = night ? ["#ffffff", "#1b1b1b", "#28282f", "#ffffff", 6] : ["#1b1b1b", "#ffffff", "#e9e9e9", "#1b1b1b", 6];
      const cap = "font-semibold uppercase leading-[1.04] tracking-[-.01em]";
      const poster = (p: Plugin, cls: string, type: string, size: number) => { const c = shades(p.color, night); return <button {...open(p)} className={`relative flex items-end overflow-hidden text-left ${cls} ${ring}`} style={{ background: c.tint, color: c.ink }}>
        <Art p={p} size={size} w={2.6} className="absolute" style={{ right: -size * 0.2, top: -size * 0.1, color: c.color }} /><span className={`relative break-words p-3.5 ${cap} ${type}`}>{p.name}</span></button>; };
      return <>
        <div>{poster(hero, `w-full rounded-[22px] ${wide ? "h-[440px]" : "h-[380px]"}`, wide ? "text-[110px]" : "text-[70px]", wide ? 460 : 340)}<div className="flex items-center justify-between gap-4 pt-3.5"><p className="text-[17px] leading-snug text-[var(--s-text)]" style={{ fontFamily: "Barlow, sans-serif" }}>{hero.tagline}</p>{add(hero, b)}</div></div>
        {rows.map((r) => <section key={r.id}>{h(r.title, `text-[28px] ${cap}`)}{strip(r.items.map((p) => <li key={p.id} className="shrink-0 snap-start">{poster(p, "h-[222px] w-[156px] rounded-[14px]", "text-[27px]", 176)}</li>), "gap-2.5")}</section>)}
        <section>{h("All categories", `text-[28px] ${cap}`)}<ul className={wide ? "grid grid-cols-3 gap-x-12" : ""}>{sections.map((s) => <li key={s.name}><button type="button" onClick={s.go} className={`flex min-h-[54px] w-full items-center justify-between gap-3 text-left text-[32px] ${cap} ${ring}`} style={{ color: shades(s.color, night).ink }}><span>{s.name}</span><span className="shrink-0 text-[21px]">{s.count}</span></button></li>)}</ul></section>
      </>;
    },
    // 42: plugins as tiles of different sizes, fitted together.
    mosaic: () => {
      const size = [[2, 2], [1, 2], [1, 1], [1, 1], [2, 1], [1, 1], [1, 2], [1, 1], [2, 1], [1, 1], [1, 1], [1, 2], [1, 1], [1, 1]];
      const seen = new Set<string>(), all = [...top, ...rows.flatMap((r) => r.items)].filter((p) => !seen.has(p.id) && !!seen.add(p.id)).slice(0, 14);
      return <>
        <ul className={`grid auto-rows-[118px] gap-2 [grid-auto-flow:dense] ${wide ? "grid-cols-6" : "grid-cols-2"}`}>{all.map((p, i) => { const [w, t] = size[i], c = shades(p.color), big = w * t === 4; return <li key={p.id} style={{ gridColumn: `span ${w}`, gridRow: `span ${t}` }}>
          <button {...open(p)} className={`relative flex h-full w-full items-end overflow-hidden rounded-[26px] text-left text-white ${ring}`} style={{ background: c.solid }}>
            <Art p={p} size={big ? 150 : t === 2 ? 104 : w === 2 ? 84 : 42} w={1.7} className="absolute right-3.5 top-3.5" style={{ color: c.glow }} />
            <span className={`relative break-words p-4 font-bold leading-[1.02] tracking-[-.02em] ${big ? "text-[44px]" : w === 2 ? "max-w-[75%] text-[27px]" : "text-[20px]"}`}>{p.name}</span></button></li>; })}</ul>
        <section>{h("Categories", "text-[30px] font-extrabold tracking-[-.025em]")}<div className="rounded-[26px] bg-[var(--s-surface)] px-[18px] py-1.5">{list("text-[19px] font-semibold")}</div></section>
      </>;
    },
    // 43: a deck of cards to flip through, then rows of small cards.
    deck: () => {
      const n = top.length, b: Btn = night ? ["#ffffff", "#111111", "#28282f", "#ffffff", 28] : ["#111111", "#ffffff", "#e2e2e2", "#111111", 28];
      const at = (o: number) => top[(((card + o) % n) + n) % n], mid = at(0);
      const arrow = (dir: 1 | -1) => <button type="button" onClick={() => setCard((v) => (v + dir + n) % n)} aria-label={dir > 0 ? "Next plugin" : "Previous plugin"} className={`grid h-14 w-14 place-items-center rounded-full bg-[var(--s-surface)] text-[var(--s-text)] ${ring}`}>{dir > 0 ? <ChevronRight className="h-6 w-6" strokeWidth={2.4} /> : <ChevronLeft className="h-6 w-6" strokeWidth={2.4} />}</button>;
      return <>
        <div>
          <div className={`relative h-[410px] overflow-hidden ${bleed}`}>{(n >= 5 ? [-2, -1, 0, 1, 2] : [0]).map((o) => { const p = at(o), c = shades(p.color), far = Math.abs(o); return <button key={o} {...open(p)} tabIndex={o ? -1 : 0} aria-hidden={o ? true : undefined} onClick={() => (o ? setCard((v) => (((v + o) % n) + n) % n) : onOpen(p.id))}
            className={`absolute left-1/2 top-3 flex h-[374px] w-[262px] flex-col justify-between rounded-[34px] text-left text-white shadow-[0_14px_34px_rgba(0,0,0,.28)] ${ring}`} style={{ background: c.solid, zIndex: 5 - far, transform: `translateX(-50%) translateX(${o * (wide ? 190 : 104)}px) scale(${far === 0 ? 1 : far === 1 ? 0.86 : 0.72}) rotate(${o * 4}deg)` }}>
            <span className="flex justify-center pt-11"><Art p={p} size={156} w={1.5} style={{ color: c.glow }} /></span><span className="p-[22px]"><span className="block break-words text-[31px] font-extrabold leading-[1.04] tracking-[-.03em]">{p.name}</span><span className="mt-1.5 line-clamp-2 text-[16px] leading-snug">{p.tagline}</span></span></button>; })}</div>
          <div className="mt-1 flex items-center justify-center gap-3.5">{arrow(-1)}{add(mid, b)}{arrow(1)}</div>
        </div>
        {rows.slice(1).map((r) => <section key={r.id}>{h(r.title, "text-[26px] font-extrabold tracking-[-.025em]")}{strip(r.items.map((p) => { const c = shades(p.color); return <li key={p.id} className="shrink-0 snap-start"><button {...open(p)} className={`flex h-[164px] w-[136px] flex-col justify-between rounded-3xl p-4 text-left text-white ${ring}`} style={{ background: c.solid }}><Art p={p} size={54} w={1.7} style={{ color: c.glow }} /><span className="break-words text-[17px] font-bold leading-[1.12]">{p.name}</span></button></li>; }), "gap-2.5")}</section>)}
        <section>{h("Categories", "text-[26px] font-extrabold tracking-[-.025em]")}{list()}</section>
      </>;
    },
    // 45: a list with a wide picture beside each plugin.
    thumbs: () => {
      const b: Btn = ["#4ade80", "#07210f", "#2c313b", "#ffffff", 6];
      const thumb = (color: string, art: ReactNode, cls: string) => { const c = shades(color); return <span className={`relative grid shrink-0 place-items-center overflow-hidden text-white ${cls}`} style={{ background: c.solid }}><span aria-hidden className="absolute -bottom-[46%] -left-[10%] h-[90%] w-[120%] rounded-[50%]" style={{ background: c.deep }} /><span className="relative">{art}</span></span>; };
      return <>
        {strip(top.slice(0, 6).map((p) => <li key={p.id} className={`shrink-0 snap-center ${wide ? "w-[420px]" : "w-[310px]"}`}><button {...open(p)} className={`block w-full ${ring}`}>{thumb(p.color, <Art p={p} size={104} w={1.9} />, "h-[186px] w-full rounded-xl")}</button><div className="mt-2.5 flex items-center gap-2.5"><span className="min-w-0 flex-1"><span className="block text-[22px] font-bold leading-tight">{p.name}</span><span className="block truncate text-[15px] text-[var(--s-sub)]">{p.tagline}</span></span>{add(p, b)}</div></li>))}
        <section>
          <div role="group" aria-label="Lists" className={`mb-2.5 flex gap-2 overflow-x-auto [scrollbar-width:none] ${wide ? "" : "-mx-5 px-5"}`}>{tabs.map((t, i) => <button key={t} type="button" onClick={() => setTab(i)} aria-pressed={tab === i} className={`min-h-[46px] shrink-0 rounded-lg px-[18px] text-[17px] font-bold ${ring} ${tab === i ? "bg-white text-[#14171d]" : "bg-[var(--s-surface)] text-white"}`}>{t}</button>)}</div>
          <ul className={wide ? "grid grid-cols-2 gap-x-10" : ""}>{cur?.items.map((p) => <li key={p.id} className="flex items-center gap-3.5 py-2"><button {...open(p)} className={`flex min-w-0 flex-1 items-center gap-3.5 text-left ${ring}`}>{thumb(p.color, <Art p={p} size={38} w={1.9} />, "h-[70px] w-[112px] rounded-lg")}{words(p)}</button>{add(p, b)}</li>)}</ul>
        </section>
        <section>{h("Categories", "text-[26px] font-extrabold")}<ul className={`grid gap-x-3 gap-y-2 ${wide ? "grid-cols-5" : "grid-cols-2"}`}>{sections.map((s) => <li key={s.name}><button type="button" onClick={s.go} className={`block w-full text-left text-[17px] font-bold ${ring}`}>{thumb(s.color, <s.icon aria-hidden className="h-10 w-10" strokeWidth={1.9} />, "h-[88px] w-full rounded-lg")}<span className="block px-0.5 py-2 leading-tight">{s.name}</span></button></li>)}</ul></section>
      </>;
    },
    // 51: white and one blue. The quietest of them.
    blue: () => {
      const blue = night ? "#8fb2ff" : "#0a53f5", b: Btn = ["transparent", blue, "transparent", "var(--s-sub)", 8];
      return <>
        <div className={`relative overflow-hidden bg-[#0a53f5] px-5 py-8 text-white ${wide ? "rounded-3xl px-10 py-14" : bleed}`}><Art p={hero} size={wide ? 340 : 250} w={1.2} className="absolute -right-14 top-5 opacity-45" /><div className="relative max-w-[250px]"><button {...open(hero)} className={`block text-left ${ring}`}><span className="block break-words text-[48px] font-extrabold leading-none tracking-[-.04em]">{hero.name}</span><span className="mb-5 mt-3 block text-[18px] leading-snug">{hero.tagline}</span></button>{add(hero, ["#ffffff", "#0a53f5", "#ffffff", "#0b1430", 10])}</div></div>
        <section>
          <div role="group" aria-label="Lists" className={`flex gap-6 overflow-x-auto border-b border-[var(--s-line)] [scrollbar-width:none] ${wide ? "" : "-mx-5 px-5"}`}>{tabs.map((t, i) => <button key={t} type="button" onClick={() => setTab(i)} aria-pressed={tab === i} className={`min-h-14 shrink-0 border-b-[3px] text-[17px] font-bold ${ring}`} style={{ color: tab === i ? blue : "var(--s-sub)", borderColor: tab === i ? blue : "transparent" }}>{t}</button>)}</div>
          <ul className={wide ? "grid grid-cols-2 gap-x-12" : ""}>{cur?.items.map((p) => <li key={p.id} className="flex items-center gap-2 border-b border-[var(--s-line)] py-3.5"><button {...open(p)} className={`flex min-w-0 flex-1 items-center gap-4 text-left ${ring}`}><Art p={p} size={34} w={1.6} style={{ color: blue }} />{words(p, "text-[18px] font-bold")}</button>{add(p, b)}</li>)}</ul>
        </section>
        <section>{h("Categories", "text-[26px] font-extrabold")}<ul className={`grid gap-2.5 ${wide ? "grid-cols-5" : "grid-cols-2"}`}>{sections.map((s) => <li key={s.name}><button type="button" onClick={s.go} className={`flex min-h-[92px] w-full flex-col justify-between gap-2 rounded-xl bg-[var(--s-raised)] p-3.5 text-left text-[16.5px] font-bold leading-tight ${ring}`}><s.icon aria-hidden className="h-[26px] w-[26px]" strokeWidth={1.8} style={{ color: blue }} />{s.name}</button></li>)}</ul></section>
      </>;
    },
    // 54: every section of the store with its own big cover and its first three plugins.
    bands: () => {
      const b: Btn = night ? ["#28282f", "#ffffff", "#ffffff", "#111827"] : ["#edeef2", "#111827", "#111827", "#ffffff"];
      const all: FrontSection[] = [{ name: "Top plugins", count: "", go: () => onOpen(hero.id), icon: icon(hero), color: hero.color, few: top.slice(0, 3) }, ...sections];
      return <div className={wide ? "grid grid-cols-3 items-start gap-x-6 gap-y-8" : "space-y-5"}>{all.map((s, i) => { const c = shades(s.color); const inside = <>
          <s.icon aria-hidden width={220} height={220} strokeWidth={1.7} className="absolute -right-3.5 -top-7" style={{ color: c.pale }} />
          <span className="relative px-5 pb-[18px]"><span className="block text-[36px] font-black leading-[1.06] tracking-[-.03em]">{s.name}</span><span className="text-[17px] font-semibold">{i === 0 ? "Start here" : s.count ? `${s.count} to pick from` : "Buy and sell"}</span></span></>;
        const cls = `relative flex h-[164px] items-end overflow-hidden text-left text-white ${wide ? "w-full rounded-2xl" : bleed}`;
        return <section key={s.name}>{i === 0 ? <div className={cls} style={{ background: c.solid }}>{inside}</div> : <button type="button" onClick={s.go} className={`${cls} ${ring}`} style={{ background: c.solid }}>{inside}</button>}
          {s.few.length > 0 && <ul className="pt-2">{s.few.map((p) => <li key={p.id} className="flex items-center gap-3 py-2.5"><button {...open(p)} className={`flex min-h-11 min-w-0 flex-1 items-center gap-3.5 text-left ${ring}`}><span className="flex w-11 shrink-0 justify-center"><Art p={p} size={36} w={1.9} style={{ color: shades(p.color, night).ink }} /></span>{words(p)}</button>{add(p, b)}</li>)}</ul>}</section>; })}</div>;
    },
  };
  return <section aria-label="Discover" className="space-y-8 pb-6 text-[var(--s-text)]" data-testid={`store-front-page-${look}`}>{views[look]?.()}</section>;
}
