// A student's competitions on their home page (shared/customCompetitions.ts): one banner each while it's coming up
// or on (and for 3 days after, with how they did), with their progress toward their goal and their place. Tapping
// one opens its leaderboard page.
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { useAuth } from "@/context/AuthContext";
import { metricText, type CompetitionMetric } from "@shared/customCompetitions";
import { BannerChip, CompetitionBanner, GoalBar, type BannerLook } from "./CompetitionBanner";

type Mine = {
  slug: string; title: string; description: string; prize: string; metric: CompetitionMetric; banner: BannerLook;
  phase: "soon" | "live" | "over"; startText: string; endText: string; endsAt: string;
  mine: { value: number; goal: number; goalReached: boolean; rank: number | null; tied: boolean; of: number };
};

const place = (n: number) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
function endsText(endsAt: string): string {
  const left = Date.parse(endsAt) - Date.now();
  const days = Math.floor(left / 86400000);
  if (left <= 0) return "Ended";
  if (days >= 2) return `${days} days left`;
  const hours = Math.max(1, Math.round(left / 3600000));
  return hours >= 24 ? "1 day left" : `${hours} ${hours === 1 ? "hour" : "hours"} left`;
}

export default function CompetitionBanners({ onOpen }: { onOpen: (slug: string) => void }) {
  const { token } = useAuth();
  const [list, setList] = useState<Mine[]>([]);
  useEffect(() => {
    if (!token) return;
    let current = true;
    fetch(`${API_BASE}/api/competitions/mine`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { competitions: [] }))
      .then((d) => { if (current) setList(Array.isArray(d?.competitions) ? d.competitions : []); })
      .catch(() => {});
    return () => { current = false; };
  }, [token]);
  if (!list.length) return null;
  return (
    <div className="mb-4 space-y-3" data-testid="competition-banners">
      {list.map((c) => {
        const m = c.mine;
        const status = c.phase === "soon" ? `Starts ${c.startText}`
          : c.phase === "live" ? (m.rank ? `You're ${m.tied ? "tied for " : ""}${place(m.rank)} of ${m.of}` : "You're not on the board yet: pass a quiz!")
          : (m.rank ? `You finished ${m.tied ? "tied for " : ""}${place(m.rank)}` : "It's over: see who won");
        return (
          <button key={c.slug} type="button" onClick={() => onOpen(c.slug)} className="block w-full text-left transition-transform hover:scale-[1.005] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" aria-label={`${c.title}: open the leaderboard`}>
            <CompetitionBanner title={c.title} banner={c.banner} chip={<>
              <BannerChip>{c.phase === "soon" ? "Coming up" : c.phase === "live" ? endsText(c.endsAt) : "Final"}</BannerChip>
              {c.prize && <BannerChip>🎁 {c.prize}</BannerChip>}
            </>}>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold opacity-95">{status}<ChevronRight className="h-4 w-4" /></p>
              {m.goal > 0 && c.phase !== "soon" && (
                <div className="mt-2 max-w-md">
                  <div className="mb-1 flex justify-between text-xs font-bold"><span>{m.goalReached ? "🎉 Goal reached!" : "Your goal"}</span><span>{metricText(c.metric, m.value)} / {m.goal}</span></div>
                  <GoalBar value={m.value} goal={m.goal} light />
                </div>
              )}
              {m.goal > 0 && c.phase === "soon" && <p className="mt-1 text-xs font-bold opacity-90">Your goal: {metricText(c.metric, m.goal)}</p>}
            </CompetitionBanner>
          </button>
        );
      })}
    </div>
  );
}
