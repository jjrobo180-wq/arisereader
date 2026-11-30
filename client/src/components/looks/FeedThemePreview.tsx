// The Arise Feed theme's preview in Customize > Look: what it really looks like. The hub stays as it is (menu, header,
// Arise Intelligence, night mode) and Home is the swipe feed: its tabs along the top, one full card at a time, and an
// Edit button to change the theme. Drawn with the feed's own colors (components/family-hub/AriseFeed.tsx).
export default function FeedThemePreview({ small = false }: { small?: boolean }) {
  const tabs = ["For you", "To-dos", "This week", "Food", "Fitness", "Faith"];
  return <div className="relative w-full select-none overflow-hidden bg-[#f6f7fc] text-left" style={{ aspectRatio: small ? "4 / 3" : "3 / 4", fontFamily: '-apple-system, "Segoe UI", system-ui, sans-serif' }} aria-hidden data-testid="feed-theme-preview">
    {/* The hub's own header */}
    <div className="flex items-center gap-1.5 px-[5%] py-[3.5%]">
      <span className="h-[1.1em] w-[1.1em] rounded-[30%] bg-[#6d28d9]" style={{ fontSize: small ? 9 : 14 }} />
      <span className="font-black text-slate-900" style={{ fontSize: small ? 8 : 12 }}>LifeHub</span>
      <span className="ml-auto h-[1.4em] w-[3.2em] rounded-full bg-white shadow-sm" style={{ fontSize: small ? 8 : 12 }} />
      <span className="h-[1.4em] w-[1.4em] rounded-full bg-white shadow-sm" style={{ fontSize: small ? 8 : 12 }} />
    </div>
    {/* Home: the feed, one card at a time */}
    <div className="absolute inset-x-[4%] bottom-[4%] top-[13%] overflow-hidden rounded-[9%/7%] bg-[#0e0e12]">
      <div className="absolute left-[5%] right-[5%] top-[4%] flex items-center gap-[2.5%]">
        <div className="flex min-w-0 flex-1 gap-[3%] overflow-hidden">
          {tabs.map((t, i) => <span key={t} className={`shrink-0 rounded-full px-[0.7em] py-[0.35em] font-bold ${i === 0 ? "bg-white text-[#0b0b0f]" : "bg-white/10 text-white"}`} style={{ fontSize: small ? 5.5 : 8.5 }}>{t}</span>)}
        </div>
        <span className="shrink-0 rounded-full bg-white/15 px-[0.7em] py-[0.35em] font-bold text-white" style={{ fontSize: small ? 5.5 : 8.5 }}>✎ Edit</span>
      </div>
      <div className={`absolute left-[7%] right-[18%] ${small ? "top-[24%]" : "top-[30%]"}`}>
        <p className="flex items-center gap-[0.4em] font-bold uppercase tracking-[0.08em] text-[#c6f432]" style={{ fontSize: small ? 5 : 8 }}><span className="h-[0.6em] w-[0.6em] rounded-full bg-[#c6f432]" />Sunday, Nov 29</p>
        <p className="mt-[3%] font-[650] leading-[1.05] tracking-[-0.02em] text-white" style={{ fontSize: small ? 12 : 21 }}>Good evening.</p>
        {!small && <p className="mt-[3%] leading-snug text-white/60" style={{ fontSize: 9 }}>Your whole life, one card at a time. Swipe up.</p>}
        <div className={`flex items-center gap-[5%] ${small ? "mt-[3%]" : "mt-[6%]"}`}>
          <span className={`grid aspect-square place-items-center ${small ? "w-[18%]" : "w-[24%]"} rounded-full font-bold text-white`} style={{ background: "conic-gradient(#c6f432 0 54%, rgba(255,255,255,.12) 54% 100%)", fontSize: small ? 7 : 11 }}><span className="grid h-[78%] w-[78%] place-items-center rounded-full bg-[#0e0e12]">54</span></span>
          <span className="font-bold text-white" style={{ fontSize: small ? 6 : 9.5 }}>Life Score</span>
        </div>
      </div>
      {/* The next card peeking up, the way the feed scrolls */}
      <div className="absolute inset-x-0 bottom-0 h-[12%] rounded-t-[14%] bg-[#1c2b55]" />
      {!small && <span className="absolute bottom-[15%] left-[7%] font-semibold text-white/50" style={{ fontSize: 8 }}>Swipe up ↑</span>}
    </div>
    {/* Arise Intelligence stays */}
    <span className="absolute bottom-[7%] right-[7%] grid aspect-square w-[11%] place-items-center rounded-full bg-[#7968e5] text-white shadow-lg" style={{ fontSize: small ? 7 : 11 }}>✦</span>
  </div>;
}
