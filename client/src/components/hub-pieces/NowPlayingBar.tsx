// The Now Playing bar (the owner, Dec 30, 2026: "a playing now tab that stays open everywhere in arise todo until user
// closes it"): what's playing in a plugin that plays audio, on every other page of the hub, just above the bottom bar
// on a phone and in the corner on a computer. The picture, the title and the show or artist; back 15 seconds,
// play/pause, ahead 30; a thin line for how far along it is; tap the words to go back to the plugin; X to stop it and
// close the bar. Hidden on the plugin's own page, which has its own player. See lib/nowPlaying.ts.
import { Pause, Play, RotateCcw, RotateCw, X } from "lucide-react";
import { playClock } from "@shared/hubMultitask";
import { closeNowPlaying, nowPlayingSkip, nowPlayingToggle, useNowPlaying } from "@/lib/nowPlaying";
import { haptic } from "@/lib/haptics";
import "./nowPlaying.css";

export function NowPlayingBar({ shown, onOpen, raised = false, tabs = true, hub = "life" }: {
  /** The section open now: the bar hides on the plugin's own page. */ shown: string;
  onOpen: (section: string) => void;
  /** The bottom bar is showing (the bar sits just above it), and raised. */ tabs?: boolean; raised?: boolean; hub?: "life" | "work";
}) {
  const np = useNowPlaying();
  if (!np || np.section === shown) return null;
  const pct = np.duration > 0 ? Math.min(100, (np.position / np.duration) * 100) : 0;
  return <section className={`npb ${!tabs ? "no-tabs" : raised ? "is-raised" : ""} ${hub === "work" ? "is-work" : ""}`} aria-label="Now playing" data-testid="now-playing-bar">
    <button type="button" className="npb-main" onClick={() => { haptic("selection"); onOpen(np.section); }} aria-label={`Open ${np.name}: ${np.title}`} data-testid="now-playing-open">
      {np.art ? <img className="npb-art" src={np.art} alt="" /> : <span className="npb-art npb-art-blank" aria-hidden>♪</span>}
      <span className="npb-words">
        <span className="npb-title">{np.title}</span>
        <span className="npb-sub">{np.live ? <><span className="npb-live">LIVE</span>{np.sub || np.name}</> : [np.sub || np.name, np.duration ? `${playClock(np.position)} / ${playClock(np.duration)}` : ""].filter(Boolean).join(" · ")}</span>
      </span>
    </button>
    {!np.live && <button type="button" className="npb-btn" aria-label="Back 15 seconds" onClick={() => nowPlayingSkip(-15)} data-testid="now-playing-back"><RotateCcw aria-hidden /><span className="npb-n">15</span></button>}
    <button type="button" className="npb-btn npb-play" aria-label={np.playing ? "Pause" : "Play"} onClick={() => { haptic("selection"); nowPlayingToggle(); }} data-testid="now-playing-toggle">
      {np.playing ? <Pause aria-hidden fill="currentColor" /> : <Play aria-hidden fill="currentColor" />}
    </button>
    {!np.live && <button type="button" className="npb-btn" aria-label="Ahead 30 seconds" onClick={() => nowPlayingSkip(30)} data-testid="now-playing-ahead"><RotateCw aria-hidden /><span className="npb-n">30</span></button>}
    <button type="button" className="npb-btn npb-x" aria-label="Stop and close" onClick={() => { haptic("selection"); closeNowPlaying(); }} data-testid="now-playing-close"><X aria-hidden /></button>
    {!np.live && np.duration > 0 && <span className="npb-line" aria-hidden><span style={{ width: `${pct}%` }} /></span>}
  </section>;
}
