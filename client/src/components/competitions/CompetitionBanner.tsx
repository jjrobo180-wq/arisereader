// A competition's banner (shared/customCompetitions.ts): its colours, emoji, name and headline. The admin console
// previews it, students see it on their home page, and it heads the competition's own page.
import type { ReactNode } from "react";
import { BANNER_THEMES, type BannerTheme } from "@shared/customCompetitions";

export type BannerLook = { theme: BannerTheme; emoji: string; headline: string };

export function bannerStyle(theme: BannerTheme) {
  const t = BANNER_THEMES[theme] ?? BANNER_THEMES.gold;
  return { background: `linear-gradient(135deg, ${t.from}, ${t.to})`, color: t.text };
}

export function CompetitionBanner({ title, banner, chip, children, size = "md", className = "" }: {
  title: string; banner: BannerLook; chip?: ReactNode; children?: ReactNode; size?: "md" | "lg"; className?: string;
}) {
  const big = size === "lg";
  return (
    <div className={`relative overflow-hidden rounded-2xl shadow-sm ${big ? "px-5 py-6 sm:px-8 sm:py-8" : "px-4 py-3.5 sm:px-5"} ${className}`} style={bannerStyle(banner.theme)} data-testid="competition-banner">
      {/* soft rings behind the emoji */}
      <span aria-hidden className={`pointer-events-none absolute rounded-full bg-white/10 ${big ? "-right-10 -top-10 h-48 w-48" : "-right-6 -top-8 h-28 w-28"}`} />
      <span aria-hidden className={`pointer-events-none absolute rounded-full bg-white/10 ${big ? "-bottom-16 right-24 h-40 w-40" : "-bottom-10 right-16 h-20 w-20"}`} />
      {/* On a phone the big banner puts its emoji above the name, so the words get the whole width. */}
      <div className={`relative flex gap-3 sm:gap-4 ${big ? "flex-col items-start sm:flex-row sm:items-center" : "items-center"}`}>
        <span aria-hidden className={`grid shrink-0 place-items-center rounded-2xl bg-white/20 ${big ? "h-14 w-14 text-3xl sm:h-20 sm:w-20 sm:text-5xl" : "h-11 w-11 text-2xl"}`}>{banner.emoji || "🏆"}</span>
        <div className="min-w-0 flex-1">
          {chip && <div className="mb-1 flex flex-wrap gap-1.5">{chip}</div>}
          <p className={`font-black leading-tight [overflow-wrap:anywhere] ${big ? "text-2xl sm:text-4xl" : "text-base sm:text-lg"}`}>{title || "Your competition"}</p>
          {banner.headline && <p className={`mt-0.5 font-semibold opacity-90 [overflow-wrap:anywhere] ${big ? "text-base sm:text-lg" : "text-sm"}`}>{banner.headline}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** A small label on a banner ("On now", "Ends Friday"). */
export function BannerChip({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide">{children}</span>;
}

/** A progress bar toward a goal, on a banner or a light card. */
export function GoalBar({ value, goal, light = false }: { value: number; goal: number; light?: boolean }) {
  const pct = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full ${light ? "bg-white/30" : "bg-muted"}`} role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-label={`${value} of ${goal}`}>
      <div className={`h-full rounded-full ${light ? "bg-white" : value >= goal ? "bg-green-500" : "bg-primary"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
