// Pieces shared by Arise Reader's eye gaze screens (gaze.css says how they look).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { sayAI, stopAiVoice } from "@/lib/aiVoice";
import { typeKey } from "@shared/eyeGazeMode";
import "./gaze.css";

export const PAUSE_GAZE = "arise-eye-gaze-pause";
/** Pause: nothing presses by looking until "Keep going" (ReaderEyeGaze shows it). */
export const pauseGaze = () => window.dispatchEvent(new Event(PAUSE_GAZE));

/** A whole screen, edge to edge, under the iPhone's status bar too. */
export function GazeScreen({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    const was = meta?.getAttribute("content");
    meta?.setAttribute("content", "#0f0d19");
    return () => { if (meta && was) meta.setAttribute("content", was); stopAiVoice(); };
  }, []);
  return <div className={"gz-screen " + className} data-gaze-screen role="region" aria-label={label}>{children}</div>;
}

export const Icon = {
  back: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>,
  next: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>,
  up: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>,
  down: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>,
  pause: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>,
  listen: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a4 4 0 0 1 0 6" /></svg>,
  search: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>,
  menu: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>,
};

export function PauseButton() {
  return <button type="button" className="gz-btn white" onClick={pauseGaze}>{Icon.pause}Pause</button>;
}

/** Listen: reads `text` in Arise's AI voice; looking again stops it. */
export function useListen(): [boolean, (text: string) => void] {
  const [on, setOn] = useState(false);
  const run = useRef(0);
  useEffect(() => () => { stopAiVoice(); }, []);
  const toggle = (text: string) => {
    if (on) { stopAiVoice(); setOn(false); return; }
    const id = ++run.current;
    setOn(true);
    void sayAI(text).finally(() => { if (run.current === id) setOn(false); });
  };
  return [on, toggle];
}

export function ListenButton({ text }: { text: string }) {
  const [on, toggle] = useListen();
  useEffect(() => { stopAiVoice(); }, [text]); // a new page stops the last one's reading
  return <button type="button" className="gz-btn listen" onClick={() => toggle(text)}>{Icon.listen}{on ? "Stop" : "Listen"}</button>;
}

/** The big letter keys. */
export function GazeKeys({ value, onChange, max = 1500 }: { value: string; onChange: (v: string) => void; max?: number }) {
  const keys = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", ".", "?", "⌫"];
  return (
    <div className="gz-keys" role="group" aria-label="Letter keys">
      {keys.map((k) => (
        <button key={k} type="button" className={"gz-btn" + (k === "⌫" ? " del" : "")} aria-label={k === "⌫" ? "Delete" : k === "." ? "Full stop" : k === "?" ? "Question mark" : k}
          onClick={() => onChange(typeKey(value, k, max))}>{k}</button>
      ))}
      <button type="button" className="gz-btn space" onClick={() => onChange(typeKey(value, " ", max))}>Space</button>
    </div>
  );
}

/** Progress dots for a quiz. */
export function Dots({ count, at, done }: { count: number; at: number; done: (i: number) => boolean }) {
  return <span className="gz-dots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <span key={i} className={i === at ? "here" : done(i) ? "done" : ""} />)}</span>;
}

/** How many covers fit across: 2 on a phone, 4 on a computer. */
export function usePerRow(): number {
  const get = () => (window.innerWidth >= 1200 ? 4 : window.innerWidth >= 900 ? 3 : 2);
  const [n, setN] = useState(get);
  useEffect(() => { const on = () => setN(get()); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  return n;
}
