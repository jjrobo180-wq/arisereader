// The look the four reading plugins share (Dec 15, 2026): News, Today in history, What's trending and Dictionary.
// Three ways to read (Live: a timeline; Swipe: one big card at a time; Digest: grouped, a few of each) and a Saved
// list (read later) that all four share. The owner picked News prototypes 3, 4 and 5 and asked for all four to match.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Bell, Bookmark, BookmarkCheck, Check, ChevronLeft, ChevronRight, ExternalLink, Layers, RotateCcw, Share2, Trash2, X, Zap } from "lucide-react";
import { KIND_NAME, READ_VIEWS, toggleSaved, type ReadKind, type ReadView, type SavedRead } from "@shared/dailyReads";
import type { Family } from "@shared/familyHub";
import { Empty, type SectionProps } from "../ui";

/* ---------- small per-device memory (what's been opened, what was there last time) ---------- */
const store = {
  get<T>(key: string, fallback: T): T { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; } },
  set(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: fine */ } },
};

/** Ids opened on this device (they fade on the timeline). */
export function useOpened(kind: ReadKind) {
  const key = `arise-reads-opened:${kind}`;
  const [opened, setOpened] = useState<string[]>(() => store.get<string[]>(key, []));
  const mark = (id: string) => setOpened((list) => { if (list.includes(id)) return list; const next = [id, ...list].slice(0, 400); store.set(key, next); return next; });
  return { opened: useMemo(() => new Set(opened), [opened]), mark };
}

/** What wasn't there on the last visit (by id). The list seen now becomes "last time" once the page is left. */
export function useNewSinceLastVisit(kind: string, ids: readonly string[]) {
  const key = `arise-reads-last:${kind}`;
  const before = useRef<string[] | null>(store.get<string[] | null>(key, null));
  const latest = useRef<string[]>([]);
  useEffect(() => { if (ids.length) latest.current = [...ids]; }, [ids]);
  useEffect(() => () => { if (latest.current.length) store.set(key, latest.current.slice(0, 300)); }, [key]);
  return useMemo(() => {
    if (!before.current) return new Set<string>();
    const had = new Set(before.current);
    return new Set(ids.filter((id) => !had.has(id)));
  }, [ids]);
}

/* ---------- saving and sharing ---------- */
export type ReadItem = Omit<SavedRead, "savedAt">;
export function useSaved(family: Family, setFamily: SectionProps["setFamily"], say: (m: string) => void) {
  const saved = family.reads?.saved ?? [];
  const ids = useMemo(() => new Set(saved.map((s) => s.id)), [saved]);
  const toggle = (item: ReadItem) => {
    const had = ids.has(item.id);
    setFamily((f) => ({ ...f, reads: toggleSaved(f.reads, item) }));
    say(had ? "Taken off Saved" : "Saved to read later");
  };
  return { saved, isSaved: (id: string) => ids.has(id), toggle };
}

export async function shareRead(title: string, url: string, say: (m: string) => void) {
  const text = url ? `${title}\n${url}` : title;
  try {
    if (typeof navigator !== "undefined" && navigator.share) { await navigator.share({ title, text: title, ...(url ? { url } : {}) }); return; }
  } catch (e: any) { if (e?.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); say("Copied, ready to paste"); } catch { say("Couldn't share from here"); }
}

/** Opens the app's Notifications settings, the same way a tapped reminder opens a page. */
export function openNotificationSettings() {
  const base = (window.location.hash.split("?")[0] || "#/lifehub").replace(/^#/, "");
  window.location.hash = `${base}?go=notifications`;
}

/* ---------- the header and the view switch ---------- */
export function ReadsHead({ kind, eyebrow, title, blurb, view, setView, savedCount, tint, action, live }: {
  kind: ReadKind; eyebrow: string; title: ReactNode; blurb: ReactNode; view: ReadView; setView: (v: ReadView) => void; savedCount: number; tint: string; action?: ReactNode; live?: boolean;
}) {
  return <header className="space-y-4" data-testid={`reads-head-${kind}`}>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[.18em]" style={{ color: tint }}>
          {eyebrow}
          {live && <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] tracking-wider text-rose-600"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500 motion-reduce:animate-none" />Live</span>}
        </p>
        <h1 className="mt-1 text-[28px] font-black leading-tight tracking-tight text-[#232139] sm:text-[34px]">{title}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">{blurb}</p>
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
    <div className="flex rounded-2xl bg-slate-100 p-1" role="tablist" aria-label={`How to read ${KIND_NAME[kind]}`}>
      {READ_VIEWS.map((v) => {
        const on = v.id === view;
        return <button key={v.id} type="button" role="tab" aria-selected={on} onClick={() => setView(v.id)} data-testid={`reads-view-${v.id}`}
          className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${on ? "bg-white text-[#232139] shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>
          {v.id === "live" ? <Zap size={14} /> : v.id === "swipe" ? <Layers size={14} /> : v.id === "digest" ? <Check size={14} /> : <Bookmark size={14} />}
          {v.label}{v.id === "saved" && savedCount > 0 && <span className="rounded-full bg-violet-100 px-1.5 text-[11px] text-violet-700">{savedCount}</span>}
        </button>;
      })}
    </div>
  </header>;
}

/** The view a plugin opens on, remembered with the account. */
export function useReadView(kind: ReadKind, family: Family, setFamily: SectionProps["setFamily"], fallback: ReadView = "live") {
  const view = family.reads?.views?.[kind] ?? fallback;
  const setView = (v: ReadView) => setFamily((f) => ({ ...f, reads: { ...f.reads, views: { ...f.reads.views, [kind]: v } } }));
  return [view, setView] as const;
}

/* ---------- chips ---------- */
export function Chips<T extends string>({ items, value, onChange, label }: { items: readonly { id: T; label: ReactNode; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label={label}>
    {items.map((c) => <button key={c.id} type="button" onClick={() => onChange(c.id)} aria-pressed={value === c.id}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold ring-1 transition ${value === c.id ? "bg-[#232139] text-white ring-[#232139]" : "bg-white text-slate-600 ring-slate-200 hover:text-slate-900"}`}>
      {c.label}{typeof c.count === "number" && <span className={`text-xs ${value === c.id ? "text-white/60" : "text-slate-400"}`}>{c.count}</span>}
    </button>)}
  </div>;
}

/* ---------- Live: the timeline ---------- */
export function NewBanner({ count, onClick, label = "new" }: { count: number; onClick: () => void; label?: string }) {
  if (count <= 0) return null;
  return <div className="sticky top-2 z-10 flex justify-center">
    <button type="button" onClick={onClick} data-testid="reads-new-banner" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#2563eb] px-4 text-sm font-bold text-white shadow-[0_8px_22px_#2563eb55] hover:bg-[#1d4ed8]">
      <ArrowUp size={15} />{count} {label}
    </button>
  </div>;
}

export function Timeline({ groups }: { groups: { group: string; items: ReactNode[] }[] }) {
  return <div className="relative pl-6" data-testid="reads-timeline">
    <span className="absolute bottom-2 left-[7px] top-2 w-0.5 rounded bg-slate-100" aria-hidden />
    {groups.map((g) => <section key={g.group} className="pb-2">
      <h3 className="relative mb-1 mt-4 text-xs font-black uppercase tracking-wider text-slate-500 first:mt-0">
        <span className="absolute -left-[23px] top-0.5 h-3 w-3 rounded-full border-2 border-slate-300 bg-white" aria-hidden />{g.group}
      </h3>
      <ul className="divide-y divide-slate-100">{g.items}</ul>
    </section>)}
  </div>;
}

/** One line on the timeline: tag, source and time, the title, and Save / Share. */
export function TimelineRow({ tag, tagColor, meta, title, detail, image, href, faded, isNew, big, saved, onSave, onShare, onOpen, extra, after }: {
  tag?: string; tagColor?: string; meta?: ReactNode; title: ReactNode; detail?: ReactNode; image?: string; href?: string; faded?: boolean; isNew?: boolean; big?: boolean;
  saved: boolean; onSave: () => void; onShare?: () => void; onOpen?: () => void; extra?: ReactNode; after?: ReactNode;
}) {
  const body = <>
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500">
      {tag && <span className="rounded-md px-1.5 py-0.5 text-[11px] font-bold" style={{ background: `${tagColor || "#6e5ae0"}17`, color: tagColor || "#6e5ae0" }}>{tag}</span>}
      {isNew && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">New</span>}
      {meta}
    </span>
    <span className={`mt-1 block font-bold leading-snug ${big ? "text-lg sm:text-xl" : "text-[15px]"} ${faded ? "text-slate-400" : "text-[#232139]"}`}>{title}</span>
    {detail && <span className={`mt-1 block text-sm leading-6 ${faded ? "text-slate-400" : "text-slate-600"}`}>{detail}</span>}
  </>;
  return <li className="flex items-start gap-2 py-3">
    <div className="min-w-0 flex-1">
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="block hover:[&_span.block:first-of-type]:text-violet-700">{body}</a>
        : <button type="button" onClick={onOpen} className="block w-full text-left">{body}</button>}
      {after}
      {(onShare || extra) && <span className="-mb-1 -ml-2.5 mt-0.5 flex items-center">
        {onShare && <IconButton label="Share" onClick={onShare}><Share2 size={15} /></IconButton>}
        {extra}
      </span>}
    </div>
    {image && <img src={image} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
    <IconButton label={saved ? "Saved" : "Save for later"} onClick={onSave} on={saved}>{saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}</IconButton>
  </li>;
}

export function IconButton({ label, onClick, on, children }: { label: string; onClick: () => void; on?: boolean; children: ReactNode }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={on}
    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${on ? "text-violet-600" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"}`}>{children}</button>;
}

/* ---------- Swipe: one card at a time ---------- */
export type SwipeCard = { id: string; color: string; tag: string; kicker?: ReactNode; title: ReactNode; sub?: ReactNode; image?: string; href?: string; hidden?: ReactNode; hiddenBelow?: boolean; item: ReadItem };

/** Big cards, one at a time: swipe (or ← →) to skip or save, Read to open. Reveal (when a card hides something,
 *  like the year in history's "Guess the year") shows it first. Back undoes the last card. */
export function SwipeDeck({ cards, isSaved, onSave, onOpen, emptyText, footer, say }: {
  cards: SwipeCard[]; isSaved: (id: string) => boolean; onSave: (item: ReadItem) => void; onOpen?: (card: SwipeCard) => void; emptyText: string; footer?: ReactNode; say: (m: string) => void;
}) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [drag, setDrag] = useState(0);
  const [kept, setKept] = useState(0);
  const start = useRef<number | null>(null);
  const card = cards[i];
  useEffect(() => { setShown(false); }, [i]);
  useEffect(() => { if (i > cards.length) setI(0); }, [cards.length, i]);
  const next = (save: boolean) => {
    if (!card) return;
    if (save && !isSaved(card.id)) { onSave(card.item); setKept((k) => k + 1); }
    setDrag(0); setI((n) => n + 1);
  };
  const read = () => { if (!card) return; if (card.hidden && !shown) { setShown(true); return; } onOpen?.(card); if (card.href) window.open(card.href, "_blank", "noopener,noreferrer"); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (e.key === "ArrowLeft") next(false); else if (e.key === "ArrowRight") next(true); else if (e.key === " " && card?.hidden && !shown) { e.preventDefault(); setShown(true); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!cards.length) return <Empty icon={<Layers />} title="Nothing to swipe yet.">{emptyText}</Empty>;
  if (!card) return <div className="rounded-[1.75rem] bg-[#15131f] px-6 py-14 text-center text-white" data-testid="reads-swipe-done">
    <p className="text-2xl font-black">You're all caught up.</p>
    <p className="mt-2 text-sm text-white/70">{kept ? `${kept} saved for later.` : "Nothing saved this time."}</p>
    <button type="button" onClick={() => { setI(0); setKept(0); }} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-[#15131f]"><RotateCcw size={15} />Start over</button>
  </div>;

  const saved = isSaved(card.id);
  return <div className="mx-auto max-w-xl" data-testid="reads-swipe">
    <div className="mb-3 flex items-center gap-1" aria-hidden>{cards.slice(0, 40).map((c, k) => <span key={c.id} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-[#232139]" : "bg-slate-200"}`} />)}</div>
    <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-500">
      <button type="button" onClick={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={15} />Back</button>
      <span aria-live="polite">{i + 1} of {cards.length}</span>
    </div>
    <article
      onPointerDown={(e) => { start.current = e.clientX; }}
      onPointerMove={(e) => { if (start.current !== null) setDrag(e.clientX - start.current); }}
      onPointerUp={() => { const d = drag; start.current = null; if (d > 90) next(true); else if (d < -90) next(false); else setDrag(0); }}
      onPointerCancel={() => { start.current = null; setDrag(0); }}
      style={{ transform: `translateX(${drag}px) rotate(${drag / 30}deg)`, background: `linear-gradient(160deg, ${card.color}, #12101c 135%)`, touchAction: "pan-y" }}
      className="relative flex min-h-[340px] select-none flex-col justify-end overflow-hidden rounded-[1.75rem] p-6 text-white shadow-[0_24px_50px_#12101c40] transition-transform duration-150 sm:min-h-[440px] sm:p-8">
      {card.image && <img src={card.image} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30" draggable={false} />}
      <span className="absolute left-5 top-5 rounded-full bg-white/15 px-3 py-1 text-xs font-black uppercase tracking-wider backdrop-blur">{card.tag}</span>
      {drag > 40 && <span className="absolute right-5 top-5 rounded-full bg-emerald-500 px-3 py-1 text-xs font-black">Save</span>}
      {drag < -40 && <span className="absolute right-5 top-5 rounded-full bg-white/25 px-3 py-1 text-xs font-black">Skip</span>}
      <div className="relative">
        {card.kicker && <p className="text-sm font-bold text-white/80">{card.kicker}</p>}
        {card.hidden && !card.hiddenBelow && <p className="mb-1 text-4xl font-black tracking-tight">{shown ? card.hidden : "????"}</p>}
        <p className="mt-1 text-2xl font-black leading-tight tracking-tight sm:text-[28px]">{card.title}</p>
        {card.sub && <p className="mt-3 text-sm leading-6 text-white/80">{card.sub}</p>}
        {card.hidden && card.hiddenBelow && <div className={`mt-4 rounded-2xl p-4 text-base leading-7 ${shown ? "bg-white/15" : "bg-white/10 text-white/60"}`}>{shown ? card.hidden : "Think of what it means, then tap Reveal."}</div>}
      </div>
    </article>
    <div className="mt-4 grid grid-cols-3 gap-2">
      <button type="button" onClick={() => next(false)} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"><X size={16} />Skip</button>
      <button type="button" onClick={() => next(true)} className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl text-sm font-bold ${saved ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}{saved ? "Saved" : "Save"}</button>
      <button type="button" onClick={read} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#232139] text-sm font-bold text-white hover:bg-[#35315a]">{card.hidden && !shown ? "Reveal" : <>{card.href ? "Read" : "Open"}<ChevronRight size={16} /></>}</button>
    </div>
    <p className="mt-3 text-center text-xs text-slate-400">Swipe left to skip, right to save. On a keyboard: ← and →. <button type="button" onClick={() => shareRead(String(card.item.title), card.item.url, say)} className="font-bold text-slate-500 underline underline-offset-2">Share this one</button></p>
    {footer}
  </div>;
}

/* ---------- Digest: grouped, a few of each ---------- */
export function DigestGroup({ title, count, color, children, more }: { title: ReactNode; count?: number; color?: string; children: ReactNode; more?: ReactNode }) {
  return <section className="rounded-[1.5rem] bg-white p-4 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0] sm:p-5" data-testid="reads-digest-group">
    <h3 className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-slate-500">
      <span className="flex items-center gap-2">{color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />}{title}</span>
      {typeof count === "number" && <span className="normal-case tracking-normal text-slate-400">{count}</span>}
    </h3>
    <ul className="mt-1 divide-y divide-slate-100">{children}</ul>
    {more}
  </section>;
}

/** A source's badge: its first letter on its own color. */
export function Badge({ name }: { name: string }) {
  const colors = ["#0d9488", "#2563eb", "#ca8a04", "#7c3aed", "#db2777", "#ea580c", "#0891b2", "#16a34a"];
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-black text-white" style={{ background: colors[h % colors.length] }} aria-hidden>{(name.trim()[0] || "•").toUpperCase()}</span>;
}

export function DigestRow({ badge, title, meta, href, onOpen, saved, onSave }: { badge: ReactNode; title: ReactNode; meta?: ReactNode; href?: string; onOpen?: () => void; saved: boolean; onSave: () => void }) {
  const body = <><span className="block text-[15px] font-semibold leading-snug text-[#232139]">{title}</span>{meta && <span className="mt-0.5 block text-xs text-slate-500">{meta}</span>}</>;
  return <li className="flex items-start gap-3 py-2.5">
    {badge}
    {href ? <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="min-w-0 flex-1 hover:text-violet-700">{body}</a> : <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">{body}</button>}
    <IconButton label={saved ? "Saved" : "Save for later"} onClick={onSave} on={saved}>{saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}</IconButton>
  </li>;
}

/* ---------- Saved: read later, shared by all four ---------- */
export function SavedList({ kind, family, setFamily, say, onOpen }: { kind: ReadKind; family: Family; setFamily: SectionProps["setFamily"]; say: (m: string) => void; onOpen?: (s: SavedRead) => void }) {
  const [all, setAll] = useState(false);
  const list = (family.reads?.saved ?? []).filter((s) => all || s.kind === kind);
  const others = (family.reads?.saved ?? []).filter((s) => s.kind !== kind).length;
  const remove = (id: string) => setFamily((f) => ({ ...f, reads: { ...f.reads, saved: f.reads.saved.filter((s) => s.id !== id) } }));
  const clear = () => { if (!window.confirm(`Take ${all ? "everything" : `every ${KIND_NAME[kind]} item`} off Saved?`)) return; setFamily((f) => ({ ...f, reads: { ...f.reads, saved: f.reads.saved.filter((s) => !all && s.kind !== kind) } })); say("Saved list cleared"); };
  return <div className="space-y-3" data-testid="reads-saved">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Chips label="Which saved" value={all ? "all" : "this"} onChange={(v) => setAll(v === "all")} items={[{ id: "this", label: KIND_NAME[kind], count: list.length && !all ? list.length : (family.reads?.saved ?? []).filter((s) => s.kind === kind).length }, { id: "all", label: "All reads", count: (family.reads?.saved ?? []).length }]} />
      {list.length > 0 && <button type="button" onClick={clear} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-700"><Trash2 size={14} />Clear</button>}
    </div>
    {list.length ? <ul className="divide-y divide-slate-100 rounded-[1.5rem] bg-white px-4 shadow-[0_3px_16px_#17152b08] ring-1 ring-[#e7e8f0]">
      {list.map((s) => <li key={s.id} className="flex items-start gap-3 py-3">
        <Badge name={s.source || KIND_NAME[s.kind]} />
        <span className="min-w-0 flex-1">
          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="block text-[15px] font-bold leading-snug text-[#232139] hover:text-violet-700">{s.title}<ExternalLink size={12} className="ml-1 inline align-baseline text-slate-400" /></a>
            : <button type="button" onClick={() => onOpen?.(s)} className="block text-left text-[15px] font-bold leading-snug text-[#232139] hover:text-violet-700">{s.title}</button>}
          {s.detail && <span className="mt-0.5 line-clamp-2 block text-sm text-slate-500">{s.detail}</span>}
          <span className="mt-0.5 block text-xs text-slate-400">{all ? `${KIND_NAME[s.kind]} · ` : ""}{s.source ? `${s.source} · ` : ""}Saved {s.savedAt ? new Date(s.savedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : ""}</span>
        </span>
        <IconButton label="Share" onClick={() => shareRead(s.title, s.url, say)}><Share2 size={16} /></IconButton>
        <IconButton label={`Take “${s.title}” off Saved`} onClick={() => remove(s.id)}><X size={16} /></IconButton>
      </li>)}
    </ul> : <Empty icon={<Bookmark />} title="Nothing saved yet.">Tap the bookmark on anything to keep it here. {others > 0 && !all ? `${others} saved in your other reads.` : ""}</Empty>}
  </div>;
}

/** The bell in a header: opens Notifications settings. */
export function AlertsButton({ on, label = "Alerts" }: { on: boolean; label?: string }) {
  return <button type="button" onClick={openNotificationSettings} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ring-1 ${on ? "bg-violet-50 text-violet-700 ring-violet-200" : "bg-white text-slate-600 ring-slate-200 hover:text-slate-900"}`} data-testid="reads-alerts">
    <Bell size={15} />{label}{on ? " on" : ""}
  </button>;
}

/** Loading, error and empty, the same in all four. */
export function Loading({ text }: { text: string }) {
  return <div className="space-y-2" aria-busy="true"><p className="sr-only">{text}</p>{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100 motion-reduce:animate-none" />)}</div>;
}
