// Eye gaze mode for Arise Reader (shared/eyeGazeMode.ts). With it on, on every Reader page:
//  - everything is bigger (eyeGazeMode.css), and rows that scroll sideways wrap instead, so nothing is out of reach;
//  - a button, link, answer or tab presses when the pointer (the eye tracker) rests on it, with a bar that fills to
//    show it is about to; it won't press the same thing again until the eyes leave it. Taps and clicks still work;
//  - big Up and Down buttons move the page (no scrolling), and Pause stops looking from pressing anything;
//  - a text box (search, written answers) gets big letter keys to type with.
// The Library's menu (⋮) opens its settings: on or off, and how long to look. Nothing else about the Reader changes.
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import { useEyeGaze, OPEN_GAZE_SETTINGS } from "@/lib/eyeGazeMode";
import { GAZE_KEYS, GAZE_SPEEDS, dwellMs, resumeMs, typeKey } from "@shared/eyeGazeMode";
import "./eyeGazeMode.css";

const PRESSABLE = "button, a[href], [role=button], [role=radio], [role=tab], [role=option], [role=checkbox], [role=switch], [role=menuitem], [role=link], label, summary, input[type=radio], input[type=checkbox], input:not([type]), input[type=text], input[type=search], textarea";
const TYPABLE = (el: Element | null): el is HTMLInputElement | HTMLTextAreaElement =>
  !!el && (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && ["text", "search", ""].includes(el.type)));

function pressable(target: EventTarget | null): HTMLElement | null {
  const el = target instanceof Element ? (target.closest(PRESSABLE) as HTMLElement | null) : null;
  if (!el || el.closest("[data-gaze-off]")) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return null;
  return el;
}

/** What Up and Down move: the page, or the biggest box on it that scrolls. */
function scroller(): Element | null {
  const doc = document.scrollingElement || document.documentElement;
  if (doc.scrollHeight > window.innerHeight + 8) return doc;
  let best: Element | null = null, size = 0;
  for (const el of Array.from(document.querySelectorAll("main, div, section"))) {
    const st = getComputedStyle(el);
    if (!/(auto|scroll)/.test(st.overflowY) || el.scrollHeight <= el.clientHeight + 8) continue;
    const area = el.clientWidth * el.clientHeight;
    if (area > size) { size = area; best = el; }
  }
  return best;
}

export default function ReaderEyeGaze() {
  const { user } = useAuth();
  const [location] = useLocation();
  const [gaze, setGaze] = useEyeGaze(user?.id, !!user?.is_eye_gaze_user);
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(false);
  const [typing, setTyping] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const ring = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const live = useRef({ on: false, paused: false, ms: 1200, resume: 1800 });
  // The pages made for eye gaze accounts (/eye-gaze-…) have their own look-to-press.
  const ownGaze = /^\/eye-gaze/.test(location);
  const on = gaze.on && !ownGaze;
  live.current = { on, paused, ms: dwellMs(gaze), resume: resumeMs(gaze) };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("eye-gaze", on);
    root.classList.toggle("eye-gaze-typing", on && !!typing);
    return () => { root.classList.remove("eye-gaze", "eye-gaze-typing"); };
  }, [on, typing]);
  useEffect(() => { const open = () => setSettings(true); window.addEventListener(OPEN_GAZE_SETTINGS, open); return () => window.removeEventListener(OPEN_GAZE_SETTINGS, open); }, []);
  // The eye gaze screens' own Pause buttons (gaze/kit.tsx).
  useEffect(() => { const pause = () => setPaused(true); window.addEventListener("arise-eye-gaze-pause", pause); return () => window.removeEventListener("arise-eye-gaze-pause", pause); }, []);
  useEffect(() => { if (!on) { setPaused(false); setTyping(null); } }, [on]);

  // Look to press.
  useEffect(() => {
    if (!on) return;
    let current: HTMLElement | null = null, pressed: HTMLElement | null = null, timer = 0;
    const hide = () => { window.clearTimeout(timer); if (ring.current) ring.current.style.display = "none"; };
    const place = () => {
      const r = ring.current, b = bar.current;
      if (!r || !b || !current) return;
      const box = current.getBoundingClientRect();
      Object.assign(r.style, { display: "block", left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    };
    const arm = (el: HTMLElement) => {
      // "Keep going" and "Hand in my quiz" need a longer look, so they aren't pressed by accident.
      const ms = el.hasAttribute("data-gaze-resume") || el.hasAttribute("data-gaze-long") ? live.current.resume : live.current.ms;
      place();
      const b = bar.current;
      if (b) { b.style.transition = "none"; b.style.width = "0%"; void b.offsetWidth; b.style.transition = `width ${ms}ms linear`; b.style.width = "100%"; }
      timer = window.setTimeout(() => {
        hide();
        pressed = el;
        if (TYPABLE(el)) el.focus();
        else el.click();
      }, ms);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = pressable(e.target);
      if (el === current) return;
      hide();
      current = el;
      if (!el) { pressed = null; return; }
      if (el === pressed) return;           // look away first before it presses again
      pressed = null;
      if (live.current.paused && !el.hasAttribute("data-gaze-resume")) return;
      arm(el);
    };
    const leave = () => { hide(); current = null; pressed = null; };
    const reflow = () => { if (current && ring.current?.style.display === "block") place(); };
    document.addEventListener("pointermove", move, true);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", reflow, true);
    return () => { hide(); document.removeEventListener("pointermove", move, true); document.documentElement.removeEventListener("pointerleave", leave); window.removeEventListener("scroll", reflow, true); };
  }, [on]);

  // Big letter keys for the text box being typed in.
  useEffect(() => {
    if (!on) return;
    const into = (e: FocusEvent) => { if (TYPABLE(e.target as Element)) setTyping(e.target as HTMLInputElement); };
    const out = (e: FocusEvent) => { if (e.target === typing) window.setTimeout(() => { if (document.activeElement !== e.target) setTyping(null); }, 60); };
    document.addEventListener("focusin", into);
    document.addEventListener("focusout", out);
    return () => { document.removeEventListener("focusin", into); document.removeEventListener("focusout", out); };
  }, [on, typing]);
  // The box being typed in goes near the top of the screen, above the letter keys.
  useEffect(() => {
    if (!typing) return;
    const t = window.setTimeout(() => { const top = typing.getBoundingClientRect().top; window.scrollBy({ top: top - 110, behavior: "auto" }); }, 220);
    return () => window.clearTimeout(t);
  }, [typing]);

  const press = useCallback((key: string) => {
    const el = typing;
    if (!el) return;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const max = el.maxLength > 0 ? el.maxLength : 1500;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, typeKey(el.value, key, max));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, [typing]);

  const move = (dir: 1 | -1) => {
    const el = scroller();
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const page = el === document.scrollingElement || el === document.documentElement ? window.innerHeight : el.clientHeight;
    el.scrollBy({ top: dir * Math.max(200, page - 160), behavior: reduce ? "auto" : "smooth" });
  };

  if (!user) return null;
  const keepFocus = (e: React.SyntheticEvent) => e.preventDefault();
  return (
    <>
      {on && (
        <>
          <div ref={ring} className="eg-ring" aria-hidden="true"><div ref={bar} className="eg-ring-bar" /></div>
          <nav className="eg-rail" aria-label="Eye gaze">
            <button type="button" className="eg-rail-btn" onClick={() => move(-1)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6" /></svg>Up</button>
            <button type="button" className="eg-rail-btn eg-pause" onClick={() => setPaused(true)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" /></svg>Pause</button>
            <button type="button" className="eg-rail-btn" onClick={() => move(1)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg>Down</button>
          </nav>
          {typing && (
            <div className="eg-keys" role="group" aria-label="Letter keys" onPointerDown={keepFocus} onMouseDown={keepFocus}>
              {GAZE_KEYS.map((k) => (
                <button key={k} type="button" className={"eg-key" + (k === " " ? " eg-space" : k === "⌫" ? " eg-del" : "")} aria-label={k === " " ? "Space" : k === "⌫" ? "Delete" : k === "." ? "Full stop" : k === "?" ? "Question mark" : k}
                  onClick={() => press(k)}>{k === " " ? "Space" : k}</button>
              ))}
              <button type="button" className="eg-key eg-done" onClick={() => typing.blur()}>Done</button>
            </div>
          )}
          {paused && (
            <div className="eg-cover" role="dialog" aria-modal="true" aria-labelledby="eg-paused">
              <p id="eg-paused" className="eg-cover-title">Paused</p>
              <p className="eg-cover-text">Look anywhere. Nothing will press until you come back.</p>
              <button type="button" data-gaze-resume className="eg-big eg-yellow" onClick={() => setPaused(false)}>Keep going</button>
              <p className="eg-cover-small">Keep going needs a longer look, so it isn't pressed by accident.</p>
            </div>
          )}
        </>
      )}
      {settings && (
        <div className="eg-cover" role="dialog" aria-modal="true" aria-labelledby="eg-settings">
          <div className="eg-sheet">
            <p id="eg-settings" className="eg-cover-title">Eye gaze mode</p>
            <p className="eg-cover-text">For readers who use an eye gaze device. Look at a button to press it. Everything gets bigger, pages move with Up and Down, and each quiz question is on its own page. Your books, quizzes and points stay the same.</p>
            <button type="button" role="switch" aria-checked={gaze.on} data-gaze-resume className={"eg-big " + (gaze.on ? "eg-yellow" : "eg-plain")}
              onClick={() => setGaze({ ...gaze, on: !gaze.on })}>{gaze.on ? "Eye gaze mode is on" : "Turn on eye gaze mode"}</button>
            <p className="eg-label">How long to look before it presses</p>
            <div className="eg-speeds">
              {GAZE_SPEEDS.map((s) => (
                <button key={s.id} type="button" aria-pressed={gaze.speed === s.id} className={"eg-speed" + (gaze.speed === s.id ? " on" : "")}
                  onClick={() => setGaze({ ...gaze, speed: s.id })}>{s.label}<small>{s.ms / 1000} s</small></button>
              ))}
            </div>
            <button type="button" className="eg-big eg-plain" onClick={() => setSettings(false)}>Close</button>
          </div>
        </div>
      )}
    </>
  );
}
