// Arise Tips (shared/ariseTips.ts), for every hub: the owner picked prototypes 1 and 2 together (Dec 20, 2026).
// The list (a Tip of the day card, topic filters and every tip) opens first; tapping a tip opens it full screen,
// one after another like a story, with "Show me" to go right there.
//
// The tips come from the server (server/ariseTips.ts) so new ones arrive with no app update. The last list is kept
// on the phone for offline use; the starter tips are there before that.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell, BookOpen, CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Heart, Layers, Lightbulb, Lock, Plus, Search, Share2, ShoppingBag, Sparkles, Star, StickyNote, Users, X, type LucideIcon,
} from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { lockPageScroll } from "@/lib/scrollLock";
import { STARTER_TIPS, cleanTips, comingSoonFor, isNewTip, tipOfDay, tipsFor, type ArisTip, type TipIcon } from "@shared/ariseTips";

const ICONS: Record<TipIcon, LucideIcon> = {
  bulb: Lightbulb, spark: Sparkles, layers: Layers, star: Star, users: Users, note: StickyNote, plus: Plus, bag: ShoppingBag,
  bell: Bell, calendar: CalendarDays, check: CheckSquare, share: Share2, lock: Lock, search: Search, heart: Heart, book: BookOpen,
};

const CACHE = "arise-tips";
const cached = (): ArisTip[] => { try { const v = cleanTips(JSON.parse(localStorage.getItem(CACHE) || "null")); return v.length ? v : [...STARTER_TIPS]; } catch { return [...STARTER_TIPS]; } };
let memo: ArisTip[] | null = null;

/** Every tip: the last list from the server (kept on the phone), refreshed each time Tips opens. */
export function useTips(): ArisTip[] {
  const [list, setList] = useState<ArisTip[]>(() => memo ?? cached());
  useEffect(() => {
    let gone = false;
    fetch(`${API_BASE}/api/tips`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const v = cleanTips(d?.tips);
        if (!v.length || gone) return;
        memo = v;
        setList(v);
        try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch { /* not kept */ }
      })
      .catch(() => { /* the last list, or the starters */ });
    return () => { gone = true; };
  }, []);
  return list;
}

const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16), f = (c: number) => Math.round(c * (1 - k));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
};
const Icon = ({ name, className }: { name: TipIcon; className?: string }) => { const I = ICONS[name] ?? Lightbulb; return <I className={className} aria-hidden />; };

/**
 * Tips, full screen over the hub. `onShow` goes where a tip's "Show me" points (a section or tab of the hub,
 * "store" or "ai"); a tip that points nowhere has no button.
 */
export function AriseTips({ hub, onClose, onShow }: { hub: "work" | "life"; onClose: () => void; onShow: (where: string) => void }) {
  const all = useTips();
  const tips = useMemo(() => tipsFor(all, hub), [all, hub]);
  const soon = useMemo(() => comingSoonFor(all, hub), [all, hub]);
  const day = localDay();
  const daily = tipOfDay(tips, day);
  const topics = useMemo(() => ["All", ...Array.from(new Set(tips.map((t) => t.topic)))], [tips]);
  const [topic, setTopic] = useState("All");
  const shown = topic === "All" ? tips : tips.filter((t) => t.topic === topic);
  // The story: which list it walks through, and where in it.
  const [story, setStory] = useState<{ list: ArisTip[]; at: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setStory((s) => { if (!s) closeRef.current(); return null; });
    };
    document.addEventListener("keydown", esc);
    const unlock = lockPageScroll();
    return () => { document.removeEventListener("keydown", esc); unlock(); };
  }, []);

  const open = (list: ArisTip[], t: ArisTip) => setStory({ list, at: Math.max(0, list.findIndex((x) => x.id === t.id)) });
  const show = (t: ArisTip) => { if (!t.opens) return; onClose(); onShow(t.opens); };

  if (story) {
    const t = story.list[story.at];
    const go = (d: number) => setStory((s) => {
      if (!s) return s;
      const at = s.at + d;
      if (at < 0) return { ...s, at: 0 };
      if (at >= s.list.length) return null; // past the last tip: back to the list
      return { ...s, at };
    });
    return <div role="dialog" aria-modal="true" aria-label={`Tip ${story.at + 1} of ${story.list.length}`} data-testid="tips-story"
      className="fixed inset-0 z-[80] flex flex-col overflow-hidden text-white transition-colors duration-300" style={{ background: shade(t.color, 0.22) }}>
      <div className="flex gap-1.5 px-3.5 pt-[max(1rem,var(--sat,env(safe-area-inset-top)))]" aria-hidden>
        {story.list.map((x, i) => <span key={x.id} className="h-[3px] flex-1 rounded-full" style={{ background: i <= story.at ? "#ffffff" : "rgba(255,255,255,.35)" }} />)}
      </div>
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-white/20"><Lightbulb className="h-[18px] w-[18px]" aria-hidden /></span>
          <span className="leading-tight"><span className="block text-[15px] font-bold">Arise Tips</span><span className="block text-[12.5px] opacity-85">{t.topic}</span></span>
        </span>
        <button type="button" onClick={() => setStory(null)} aria-label="Back to all tips" data-testid="tips-story-close"
          className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><X className="h-6 w-6" aria-hidden /></button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="pointer-events-none mx-auto flex h-full max-w-xl flex-col justify-center gap-5 px-6 pb-10">
          <span className="grid h-[88px] w-[88px] place-items-center rounded-[26px] bg-white/[.18]"><Icon name={t.icon} className="h-11 w-11" /></span>
          <span className="text-[12px] font-extrabold uppercase tracking-[.14em] opacity-85">Tip {story.at + 1} of {story.list.length}</span>
          <h2 className="text-[32px] font-extrabold leading-[1.1] tracking-[-.02em]">{t.title}</h2>
          <p className="text-[17px] leading-relaxed opacity-95">{t.body}</p>
        </div>
        <button type="button" onClick={() => go(-1)} aria-label="Previous tip" className="absolute inset-y-0 left-0 w-[35%]" data-testid="tips-prev" />
        <button type="button" onClick={() => go(1)} aria-label="Next tip" className="absolute inset-y-0 right-0 w-[65%]" data-testid="tips-next" />
      </div>

      <div className="mx-auto flex w-full max-w-xl gap-2.5 px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {t.opens
          ? <button type="button" onClick={() => show(t)} data-testid="tips-show" className="min-h-[52px] flex-1 rounded-2xl bg-white text-[16px] font-bold text-[#18171d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">Show me where</button>
          : <button type="button" onClick={() => setStory(null)} className="min-h-[52px] flex-1 rounded-2xl bg-white text-[16px] font-bold text-[#18171d]">All tips</button>}
        <button type="button" onClick={() => go(1)} aria-label={story.at + 1 < story.list.length ? "Next tip" : "Back to all tips"}
          className="grid min-h-[52px] w-[52px] place-items-center rounded-2xl bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"><ChevronRight className="h-6 w-6" aria-hidden /></button>
      </div>
    </div>;
  }

  return <div role="dialog" aria-modal="true" aria-labelledby="tips-title" data-testid="arise-tips"
    className="fixed inset-0 z-[80] overflow-y-auto bg-[#f6f6f4] text-[#18171d] dark:bg-[#121117] dark:text-[#f3f2f7]">
    <div className="mx-auto w-full max-w-2xl px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,var(--sat,env(safe-area-inset-top)))]">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onClose} data-testid="tips-close" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[17px] hover:bg-black/5 dark:hover:bg-white/10"><ChevronLeft className="h-5 w-5" aria-hidden />Back</button>
      </div>
      <h1 id="tips-title" className="mt-2 text-[32px] font-extrabold leading-none tracking-[-.02em]">Tips</h1>
      <p className="mt-1.5 text-[14.5px] text-[#5d5b68] dark:text-[#b4b1c0]">Small ways to get more out of Arise.</p>

      {daily && <article className="relative mt-5 overflow-hidden rounded-[22px] p-5 text-white" style={{ background: daily.color }} data-testid="tips-daily">
        <span className="pointer-events-none absolute -right-6 -top-5 opacity-[.16]" aria-hidden><Icon name={daily.icon} className="h-36 w-36" /></span>
        <span className="relative block text-[11.5px] font-extrabold uppercase tracking-[.12em] opacity-90">Tip of the day</span>
        <h2 className="relative mt-2 max-w-[17rem] text-[22px] font-extrabold leading-tight">{daily.title}</h2>
        <p className="relative mt-1.5 max-w-[20rem] text-[14.5px] leading-relaxed opacity-95">{daily.body}</p>
        <span className="relative mt-4 flex flex-wrap gap-2.5">
          {/* A white pill on the tip's own colour, day and night: as a bg-white class, night mode turned it dark under
              its dark brown words (the whole-app audit, Jan 2, 2027). */}
          {daily.opens && <button type="button" onClick={() => show(daily)} className="min-h-11 rounded-full px-[18px] text-[14.5px] font-bold" style={{ background: "#ffffff", color: shade(daily.color, 0.45) }}>Try it</button>}
          <button type="button" onClick={() => open(tips, daily)} data-testid="tips-daily-open" className="min-h-11 rounded-full bg-white/20 px-4 text-[14.5px] font-semibold">See all, one by one</button>
        </span>
      </article>}

      {topics.length > 2 && <div role="tablist" aria-label="Tip topics" className="mt-5 flex flex-wrap gap-2">
        {topics.map((x) => <button key={x} type="button" role="tab" aria-selected={topic === x} onClick={() => setTopic(x)}
          className={`min-h-9 rounded-full px-3.5 text-[13.5px] font-semibold ${topic === x ? "bg-[#18171d] text-white dark:bg-white dark:text-[#18171d]" : "border border-[#e2e0e8] bg-white text-[#33313b] dark:border-white/15 dark:bg-white/5 dark:text-[#e4e2ec]"}`}>{x}</button>)}
      </div>}

      <ul className="mt-4 rounded-[20px] bg-white px-4 dark:bg-white/[.06]" data-testid="tips-list">
        {shown.map((t, i) => <li key={t.id} className={i < shown.length - 1 ? "border-b border-[#efeef3] dark:border-white/10" : ""}>
          <button type="button" onClick={() => open(shown, t)} className="flex w-full items-start gap-3 py-3.5 text-left">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] text-white" style={{ background: t.color }}><Icon name={t.icon} className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5"><span className="text-[15px] font-bold">{t.title}</span>
                {isNewTip(t, day) && <span className="rounded-md bg-[#dcfce7] px-1.5 py-0.5 text-[10.5px] font-extrabold tracking-[.06em] text-[#166534]">NEW</span>}</span>
              <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-[#5d5b68] dark:text-[#b4b1c0]">{t.body}</span>
            </span>
            <ChevronRight className="mt-2.5 h-4 w-4 shrink-0 text-[#a3a1ae]" aria-hidden />
          </button>
        </li>)}
      </ul>

      {/* Coming soon (the owner, Dec 20, 2026): what's on its way, added on the Arise Admin page. Shows once there's one. */}
      {soon.length > 0 && <section aria-labelledby="tips-soon" className="mt-7" data-testid="tips-soon">
        <h2 id="tips-soon" className="text-[21px] font-extrabold tracking-[-.01em]">Coming soon</h2>
        <p className="mt-1 text-[13.5px] text-[#5d5b68] dark:text-[#b4b1c0]">What we're working on next.</p>
        <ul className="mt-3 space-y-2.5">
          {soon.map((t) => <li key={t.id} className="flex items-start gap-3 rounded-[18px] border border-dashed border-[#d9d6e3] bg-white/60 p-3.5 dark:border-white/15 dark:bg-white/[.03]">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] text-white opacity-90" style={{ background: t.color }}><Icon name={t.icon} className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-1.5"><span className="text-[15px] font-bold">{t.title}</span>
                <span className="rounded-md bg-[#efedfb] px-1.5 py-0.5 text-[10.5px] font-extrabold uppercase tracking-[.06em] text-[#4433b8] dark:bg-white/10 dark:text-[#d6ceff]">{t.when || "Soon"}</span></span>
              <span className="mt-0.5 block text-[13.5px] leading-snug text-[#5d5b68] dark:text-[#b4b1c0]">{t.body}</span>
            </span>
          </li>)}
        </ul>
      </section>}
    </div>
  </div>;
}
