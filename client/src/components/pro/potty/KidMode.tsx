// The two full-screen pages: the sit timer and "Potty time". The owner, Jan 1, 2027: no voice, no stickers, no emoji,
// and the same look as the rest of the plugin (its white page, its ring, its pills and symbols). The old sticker
// celebration is gone: a win shows as a short line on the plugin's page instead (PottyApp's toast).
import { useEffect, useState } from "react";
import { Armchair, Check, Clock, Droplet, Leaf, Square, Timer, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { FullScreen, chime, fmtDuration, useTick, useWakeLock, vibrate } from "../kit";
import { VIDEOS, ytEmbed, type Child } from "@shared/pro/potty";
import { IosRing } from "@/components/ios/IosKit";
import { PottyStyles, notify } from "./theme";

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
/** The child's screens are day or night as the plugin is (its iOS page). */
const kidClass = () => `pt-kidscreen${document.querySelector(".ios.is-night") ? " pt-kidnight" : ""}`;

/** One of the page's buttons: a symbol in its colour and a word, like the plugin's own pills. */
function Choice({ Icon, color, label, onClick, main, testId }: { Icon: LucideIcon; color?: string; label: string; onClick: () => void; main?: boolean; testId?: string }) {
  return <button type="button" onClick={onClick} data-testid={testId} className={main ? "pt-main pt-choice pt-wide" : "pt-soft pt-choice"}>
    <Icon size={20} style={main ? undefined : { color }} />{label}</button>;
}

export function SitTimer({ kid, seconds, videoYt, onEnd, onClose }: { kid: Child; seconds: number; voice?: boolean; videoYt: string; onEnd: (r: "pee" | "poop" | "both" | "try") => void; onClose: () => void }) {
  const [endAt] = useState(() => Date.now() + seconds * 1000); const [over, setOver] = useState(false);
  useTick(!over, 250); useWakeLock(true);
  const left = Math.max(0, (endAt - Date.now()) / 1000);
  useEffect(() => { if (!over && left <= 0) { setOver(true); chime(); } }, [left, over]);
  const video = videoYt ? VIDEOS.find((v) => v.yt === videoYt) || { yt: videoYt } : null;
  return <FullScreen bg="var(--ptk-bg)" className={kidClass()} onClose={onClose}>
    <PottyStyles />
    <div className="potty-kid pt-kidpage" data-testid="potty-sit">
      {!over ? <>
        {video && <div className="pt-video"><iframe title="Potty video" src={ytEmbed(video, true)} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /></div>}
        <IosRing value={1 - left / seconds} size={video ? 150 : 240} stroke={video ? 10 : 14} color="var(--ptk-a)" track="var(--ptk-soft)" label={`${fmtDuration(left)} left`}>
          <div style={{ textAlign: "center", lineHeight: 1.15 }}><div className="pt-sub" style={{ fontSize: 15 }}>Sit and relax</div>
            <div style={{ fontSize: video ? 34 : 56, fontWeight: 300, fontVariantNumeric: "tabular-nums" }}>{fmtDuration(left)}</div></div>
        </IosRing>
        <h1 className="pt-title">{cap(kid.words.potty)} time, {kid.name}</h1>
        <p className="pt-sub pt-line">Slow breaths. Feet flat, knees up.</p>
        <div className="pt-choices"><Choice main Icon={Check} label="Something came out" onClick={() => setOver(true)} testId="potty-sit-done" /></div>
      </> : <>
        <h1 className="pt-title">Did anything come out?</h1>
        <div className="pt-choices">
          <Choice Icon={Droplet} color="#0A84FF" label={cap(kid.words.pee)} onClick={() => onEnd("pee")} />
          <Choice Icon={Leaf} color="#A2845E" label={cap(kid.words.poop)} onClick={() => onEnd("poop")} />
          <Choice Icon={Check} color="#34C759" label="Both" onClick={() => onEnd("both")} />
          <Choice Icon={Armchair} color="#8E8E93" label="Not this time" onClick={() => onEnd("try")} />
        </div>
      </>}
    </div>
  </FullScreen>;
}

export function Alert({ kid, why, onAnswer, onClose }: { kid: Child; voice?: boolean; why?: string; onAnswer: (a: "sit" | "went" | "pooped" | "tried" | "accident" | "snooze" | "stop") => void; onClose: () => void }) {
  useEffect(() => {
    const ring = () => { chime(); vibrate([200, 100, 200]); };
    ring(); notify("Potty time!", `Time for ${kid.name} to try the potty.`);
    const t = window.setInterval(ring, 25_000); return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <FullScreen bg="var(--ptk-bg)" className={kidClass()} onClose={onClose}>
    <PottyStyles />
    <div className="potty-kid pt-kidpage" data-testid="potty-alert">
      <span className="pt-mark" aria-hidden><Timer size={44} /></span>
      <h1 className="pt-title">{cap(kid.words.potty)} time, {kid.name}</h1>
      {why && <p className="pt-sub pt-line">{cap(why)}</p>}
      <div className="pt-choices">
        <Choice main Icon={Timer} label="Start the sit timer" onClick={() => onAnswer("sit")} testId="potty-alert-sit" />
        <Choice Icon={Droplet} color="#0A84FF" label={`Went ${kid.words.pee}`} onClick={() => onAnswer("went")} />
        <Choice Icon={Leaf} color="#A2845E" label={`Went ${kid.words.poop}`} onClick={() => onAnswer("pooped")} />
        <Choice Icon={Armchair} color="#8E8E93" label="Tried" onClick={() => onAnswer("tried")} />
        <Choice Icon={X} color="#FF9500" label="Accident" onClick={() => onAnswer("accident")} />
        <Choice Icon={Clock} color="#8E8E93" label="5 more minutes" onClick={() => onAnswer("snooze")} />
        <Choice Icon={Square} color="#FF3B30" label="Stop the timer" onClick={() => onAnswer("stop")} testId="potty-alert-stop" />
      </div>
    </div>
  </FullScreen>;
}
