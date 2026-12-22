// The page of a competition the admin made (shared/customCompetitions.ts), at /#/competitions/<slug>: its banner, a
// countdown to its start or end, its goal, and its leaderboard. Like the Fall Break page, anyone with the link can
// open it, so it only ever shows display names and what they earned.
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Award, CheckCircle2, Crown, Medal, RefreshCw, Target, Trophy, Users } from "lucide-react";
import { API_BASE } from "@/lib/queryClient";
import { safeBack } from "@/lib/navigation";
import { timeLeft } from "@shared/schoolMonth";
import { metricInfo, metricText, type CompetitionMetric } from "@shared/customCompetitions";
import { BannerChip, CompetitionBanner, GoalBar, type BannerLook } from "@/components/competitions/CompetitionBanner";

type Entry = { rank: number; tied: boolean; displayName: string; points: number; quizzesPassed: number; value?: number; goal?: number; goalReached?: boolean };
type Board = {
  competition: { slug: string; title: string; prize: string; startsAt: string; endsAt: string; startText: string; endText: string; description?: string; metric?: CompetitionMetric; goal?: number; banner?: BannerLook; who?: "all" | "picked"; participants?: number; goalsReached?: number };
  phase: "soon" | "live" | "over";
  entries: Entry[];
};

const REFRESH_MS = 60_000;
const MEDALS = [Crown, Medal, Award];
const MEDAL_COLORS = ["text-yellow-500", "text-slate-400", "text-orange-500"];

function Countdown({ to, label, onDone }: { to: number; label: string; onDone: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = to - now;
  useEffect(() => { if (left <= 0) onDone(); }, [left <= 0]);
  if (left <= 0) return null;
  const t = timeLeft(left);
  const parts: [string, number][] = [["Days", t.days], ["Hours", t.hours], ["Min", t.minutes], ["Sec", t.seconds]];
  return (
    <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2" role="timer" aria-label={`${label} ${t.days} days, ${t.hours} hours, ${t.minutes} minutes`} data-testid="competition-countdown">
      <span className="w-full text-xs font-bold uppercase tracking-wide opacity-90 sm:w-auto">{label}</span>
      {parts.map(([name, value]) => (
        <div key={name} className="flex flex-col items-center">
          <div className="min-w-[44px] rounded-lg bg-white/20 px-2 py-1 text-center"><span className="text-lg font-black tabular-nums">{String(value).padStart(2, "0")}</span></div>
          <span className="mt-0.5 text-[10px] opacity-80">{name}</span>
        </div>
      ))}
    </div>
  );
}

export default function CompetitionPage({ slug }: { slug: string }) {
  const [, navigate] = useLocation();
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let current = true;
    fetch(`${API_BASE}/api/competitions/${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (r) => { const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(r.status === 404 ? "This competition isn't here. It may have been taken down." : data.message || "The leaderboard could not be loaded."); return data as Board; })
      .then((data) => { if (current) { setBoard(data); setError(""); } })
      .catch((e) => { if (current) setError(e?.message || "The leaderboard could not be loaded."); });
    return () => { current = false; };
  }, [slug, tick]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), REFRESH_MS); return () => clearInterval(t); }, []);
  const reload = () => setTick((n) => n + 1);

  const c = board?.competition;
  const metric: CompetitionMetric = c?.metric ?? "points";
  const banner: BannerLook = c?.banner ?? { theme: "gold", emoji: "🏆", headline: "" };
  const hasGoals = !!board?.entries.some((e) => (e.goal ?? 0) > 0);
  const leaders = board?.entries.filter((e) => e.rank === 1 && (e.value ?? 0) > 0) ?? [];

  return (
    <div className="min-h-screen bg-background" data-testid="competition-page">
      <header className="sticky top-0 z-10 border-b border-border bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <button onClick={() => safeBack(navigate)} className="flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Back</button>
          <div className="text-xl font-bold tracking-wide text-foreground">A.R.I.S.E<span className="text-primary"> Reader</span></div>
          <button onClick={reload} aria-label="Refresh" className="flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted"><RefreshCw className="h-3 w-3" /></button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        {error ? (
          <div className="rounded-2xl border border-border bg-card px-6 py-12 text-center"><Trophy className="mx-auto h-10 w-10 text-muted-foreground" /><p className="mt-3 font-semibold" role="alert">{error}</p></div>
        ) : !board || !c ? (
          <div className="h-48 animate-pulse rounded-2xl bg-muted" />
        ) : (
          <>
            <CompetitionBanner size="lg" title={c.title} banner={banner} chip={<BannerChip>{board.phase === "soon" ? "Coming up" : board.phase === "live" ? "On now" : "Final standings"}</BannerChip>}>
              {c.description && <p className="mt-2 max-w-2xl text-sm opacity-95 sm:text-base">{c.description}</p>}
              {board.phase === "soon" && <Countdown to={Date.parse(c.startsAt)} label="Starts in" onDone={reload} />}
              {board.phase === "live" && <Countdown to={Date.parse(c.endsAt)} label="Ends in" onDone={reload} />}
            </CompetitionBanner>

            <div className="grid gap-3 sm:grid-cols-3">
              <Fact icon={Target} label="What counts" value={metricInfo(metric).label} note={`From ${c.startText} to ${c.endText}`} />
              {c.prize ? <Fact icon={Trophy} label="Prize" value={c.prize} /> : <Fact icon={Users} label="Who's in it" value={c.who === "picked" ? `${c.participants ?? 0} students` : "Every student"} />}
              {(c.goal ?? 0) > 0 || hasGoals
                ? <Fact icon={CheckCircle2} label="Goal" value={(c.goal ?? 0) > 0 ? metricText(metric, c.goal!) : "Each student's own"} note={board.phase === "soon" ? undefined : `${c.goalsReached ?? 0} reached it`} />
                : <Fact icon={Users} label="On the board" value={`${board.entries.length} ${board.entries.length === 1 ? "student" : "students"}`} />}
            </div>

            {board.phase === "over" && leaders.length > 0 && (
              <div className="rounded-2xl border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-center" data-testid="competition-winner">
                <p className="text-sm font-bold text-amber-700 dark:text-amber-300">🏆 {leaders.length === 1 ? "Winner" : "Winners"}: {leaders.map((l) => l.displayName).join(", ")}{c.prize ? ` · ${c.prize}` : ""}</p>
              </div>
            )}

            <section aria-label="Leaderboard" className="overflow-hidden rounded-2xl border border-card-border bg-card">
              <h2 className="border-b border-border px-4 py-3 text-base font-bold">Leaderboard</h2>
              {board.entries.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">{board.phase === "soon" ? `It starts ${c.startText}. Get ready!` : "No one is on the board yet. Pass a quiz to be first!"}</p>
              ) : (
                <ol className="divide-y divide-border" data-testid="competition-list">
                  {board.entries.map((e, i) => {
                    const Medal = (e.value ?? 0) > 0 && e.rank <= 3 ? MEDALS[e.rank - 1] : null;
                    return (
                      <li key={i} className={`flex items-center gap-3 px-4 py-3 ${e.rank === 1 && (e.value ?? 0) > 0 ? "bg-amber-400/5" : ""}`}>
                        <span className="flex w-9 shrink-0 justify-center">{Medal ? <Medal className={`h-6 w-6 ${MEDAL_COLORS[e.rank - 1]}`} aria-label={`Rank ${e.rank}`} /> : <span className="font-bold tabular-nums text-muted-foreground">{e.tied ? "=" : ""}{e.rank}</span>}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="min-w-0 truncate font-semibold">{e.displayName}</p>
                            {e.goalReached && <span className="shrink-0 rounded-full bg-green-500/15 px-2 py-0.5 text-[11px] font-bold text-green-700 dark:text-green-300" title="Goal reached">✓<span className="hidden sm:inline"> Goal reached</span></span>}
                          </div>
                          {(e.goal ?? 0) > 0 && <div className="mt-1.5 max-w-sm"><GoalBar value={e.value ?? 0} goal={e.goal!} /></div>}
                        </div>
                        <span className="whitespace-nowrap text-right text-sm font-bold tabular-nums">{metricText(metric, e.value ?? e.points)}{(e.goal ?? 0) > 0 && <span className="block text-xs font-normal text-muted-foreground">goal {e.goal}</span>}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
            <p className="text-center text-xs text-muted-foreground">Only {metricInfo(metric).label.toLowerCase()} from {c.startText} to {c.endText} count here. The list updates every minute.</p>
          </>
        )}
      </main>
    </div>
  );
}

function Fact({ icon: Icon, label, value, note }: { icon: typeof Trophy; label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-card-border bg-card px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground"><Icon className="h-3.5 w-3.5" /> {label}</p>
      <p className="mt-1 font-bold [overflow-wrap:anywhere]">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
