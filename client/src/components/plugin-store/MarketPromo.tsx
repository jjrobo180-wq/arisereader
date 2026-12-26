// The Marketplace slideshow on the Plugin Store's Today page (the owner, Dec 10, 2026): a big card that fades from one
// slide to the next every few seconds, and a tap anywhere on it opens the Marketplace. It stops while the pointer or
// keyboard focus is on it, and does not move at all for people who asked their device for less motion.
import { useEffect, useState } from "react";

export type MarketSlide = { kicker: string; title: string; text: string; bg: string };

export const MARKET_SLIDES: MarketSlide[] = [
  { kicker: "Marketplace", title: "Templates made by people like you", text: "Google Sheets, Excel, docs and more, checked by Arise.", bg: "#37352f" },
  { kicker: "Sell yours", title: "Make it once. Sell it again and again.", text: "No Arise fees during the founders special.", bg: "#3d3a5c" },
  { kicker: "Every kind of file", title: "Sheets, Excel, Word, PDFs, pictures and custom GPTs", text: "Upload a file or paste a link, and set any price you like.", bg: "#2f4a45" },
];

export const MARKET_SLIDE_MS = 5000;

export default function MarketPromo({ onOpen, slides = MARKET_SLIDES, ms = MARKET_SLIDE_MS, ring = "" }: { onOpen: () => void; slides?: MarketSlide[]; ms?: number; ring?: string }) {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  const still = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (held || still || slides.length < 2) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % slides.length), ms);
    return () => window.clearInterval(t);
  }, [held, still, slides.length, ms, i]);
  return <div className="relative overflow-hidden rounded-[14px] text-white lg:min-h-[180px]" data-testid="market-promo"
    onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
    <button type="button" onClick={onOpen} aria-label="Open the Marketplace" data-testid="market-promo-open"
      className={`grid h-full w-full cursor-pointer text-left [&>*]:col-start-1 [&>*]:row-start-1 ${ring}`}>
      {slides.map((s, n) => <span key={s.kicker} aria-hidden={n !== i} data-testid="market-promo-slide" data-on={n === i ? "true" : "false"}
        className={`flex flex-col items-start justify-end gap-3 p-5 pb-12 transition-opacity duration-700 lg:min-h-[180px] lg:flex-row lg:items-end lg:gap-4 lg:p-6 lg:pb-12 ${n === i ? "opacity-100" : "opacity-0"}`} style={{ background: s.bg }}>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] uppercase tracking-[.12em] text-white/80">{s.kicker}</span>
          <span className="mt-1.5 block text-[24px] font-bold leading-tight lg:text-[30px]">{s.title}</span>
          <span className="mt-1 block text-[15px] text-white/85">{s.text}</span>
        </span>
        <span className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-white px-6 text-[15px] font-bold text-black shadow-md">Open Marketplace</span>
      </span>)}
    </button>
    {slides.length > 1 && <div className="absolute bottom-3.5 left-5 flex gap-2 lg:left-6" role="group" aria-label="Choose a slide">
      {slides.map((s, n) => <button key={s.kicker} type="button" onClick={() => setI(n)} aria-label={`Show slide ${n + 1}: ${s.kicker}`} aria-current={n === i}
        className={`flex h-6 w-6 items-center justify-center rounded-full ${ring}`}><span className={`block h-2 rounded-full transition-all ${n === i ? "w-5" : "w-2"}`} style={{ background: n === i ? "#fff" : "rgba(255,255,255,.45)" }} data-testid="market-promo-dot" /></button>)}
    </div>}
  </div>;
}
