// The call you're in, wherever you are in the app (lib/activeCall.ts). Full screen while you're on it; step away (the
// call screen's "Back to the app" button, or going anywhere else in the app) and the call keeps going behind a green
// "Call in progress" bar at the top of every page, with Return (straight back to the call) and Hang up.
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronUp, Phone, PhoneOff, Video } from "lucide-react";
// Loaded only when a call starts, so the call screen (and the chat's helpers it uses) stays out of the code every
// app loads first (tests/startup-size.test.ts).
const TeamCall = lazy(() => import("@/components/TeamCall"));
import { endCall, shrinkCall, showCall, useActiveCall } from "@/lib/activeCall";
import { useAuth } from "@/context/AuthContext";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
/** The call screen, still running (sound, camera, connections) but moved off the screen while the bar shows. */
const AWAY: CSSProperties = { position: "fixed", inset: 0, transform: "translateX(-300vw)", opacity: 0, pointerEvents: "none" };

export default function CallHost() {
  const call = useActiveCall();
  const { user } = useAuth();
  const away = useRef<HTMLDivElement | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Signed out: the call ends with it.
  useEffect(() => { if (call && !user) endCall(); }, [call, user]);
  // Going anywhere else in the app (a menu, a notification, another hub) keeps the call going behind the bar.
  const full = !!call && !call.small;
  useEffect(() => {
    if (!full) return;
    const go = () => shrinkCall();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [full]);
  // The bar's clock.
  const small = !!call?.small;
  useEffect(() => {
    if (!small) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [small]);
  // The hidden call screen can't be reached with Tab or a screen reader while the bar shows.
  useEffect(() => { const el = away.current; if (!el) return; if (small) el.setAttribute("inert", ""); else el.removeAttribute("inert"); }, [small, call?.conv]);

  if (!call) return null;
  const secs = Math.max(0, Math.floor((now - call.startedAt) / 1000));
  return <>
    <div ref={away} style={call.small ? AWAY : undefined} aria-hidden={call.small || undefined} data-testid="call-host">
      <Suspense fallback={null}><TeamCall key={call.conv} token={call.token} conv={call.conv} title={call.title} me={call.me} video={call.video} isDm={call.isDm}
        onClose={(why) => endCall(why)} onMinimize={shrinkCall} /></Suspense>
    </div>
    {call.small && <div role="status" aria-label={`Call in progress with ${call.title}`} data-testid="call-pill"
      className="fixed left-1/2 top-[max(.5rem,var(--sat,env(safe-area-inset-top)))] z-[695] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1 rounded-full bg-[#16a34a] p-1 text-white shadow-[0_10px_30px_rgba(22,163,74,.35)]">
      <button type="button" onClick={showCall} className="flex min-h-11 min-w-0 items-center gap-2 rounded-full pl-3 pr-3 text-left text-sm font-bold hover:bg-white/10" data-testid="call-pill-return">
        <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/20">
          {call.video ? <Video className="h-4 w-4" aria-hidden /> : <Phone className="h-4 w-4" aria-hidden />}
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 animate-pulse rounded-full bg-white" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[11px] font-semibold text-white/85">Call in progress · <span className="tabular-nums">{clock(secs)}</span></span>
          <span className="truncate">{call.title}</span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-xs font-extrabold text-[#15803d]"><ChevronUp className="h-3.5 w-3.5" aria-hidden />Return</span>
      </button>
      <button type="button" onClick={() => endCall()} aria-label="Hang up" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#e5484d] hover:bg-[#d23c41]" data-testid="call-pill-hangup">
        <PhoneOff className="h-4 w-4" aria-hidden />
      </button>
    </div>}
  </>;
}
