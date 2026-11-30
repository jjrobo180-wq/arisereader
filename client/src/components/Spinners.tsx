// Fidget Spinners: ten built-in spinners, each full screen, in every hub (LifeHub, FamilyHub, WorkHub).
// Plain on purpose: one dark or light ground, gray and white parts, no color, nothing animated but the spin itself.
// Flick to spin; it keeps its speed and slows on its own bearing (each spinner has its own weight and friction).
// You feel every arm pass (the iPhone's Taptic Engine through look-os/feel.ts, vibration elsewhere), a firmer bump
// when you catch it, and the speed shows as RPM. Each frame turns the drawing with a transform only (no re-render).
import { useEffect, useRef, useState, type PointerEvent as PEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { buzz, setFeel, useFeel, reducedMotion } from "@/components/look-os/feel";

type Spec = { id: string; name: string; note: string; arms: number; /** Slowing per second (lower spins longer). */ drag: number; draw: (ink: string, mid: string, ground: string) => ReactNode };
const C = 200; // the drawing is 400 x 400 around (200, 200)
const at = (deg: number, r: number) => { const a = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(a), C + r * Math.sin(a)] as const; };
const around = (n: number, f: (deg: number, i: number) => ReactNode) => Array.from({ length: n }, (_, i) => f((360 / n) * i, i));
const hub = (ink: string, mid: string, ground: string, r = 34) => <g><circle cx={C} cy={C} r={r} fill={mid} /><circle cx={C} cy={C} r={r * 0.62} fill={ground} /><circle cx={C} cy={C} r={r * 0.36} fill={ink} /></g>;
/** A lobe: a weight on an arm, the bearing ring showing in its middle. */
const lobe = (deg: number, r: number, size: number, ink: string, mid: string, ground: string) => { const [x, y] = at(deg, r); return <g key={deg}><circle cx={x} cy={y} r={size} fill={ink} /><circle cx={x} cy={y} r={size * 0.64} fill={ground} /><circle cx={x} cy={y} r={size * 0.5} fill={mid} /></g>; };

export const SPINNERS: Spec[] = [
  { id: "tri", name: "Tri", note: "The classic. Three weights, long spin.", arms: 3, drag: 0.16,
    draw: (ink, mid, g) => <g><path d={triPath(3, 118, 62)} fill={ink} />{around(3, (d) => lobe(d, 118, 52, ink, mid, g))}{hub(ink, mid, g, 40)}</g> },
  { id: "bar", name: "Bar", note: "Two arms. Fast and steady.", arms: 2, drag: 0.2,
    draw: (ink, mid, g) => <g><rect x={C - 34} y={C - 150} width={68} height={300} rx={34} fill={ink} />{around(2, (d) => lobe(d, 112, 44, ink, mid, g))}{hub(ink, mid, g, 36)}</g> },
  { id: "quad", name: "Quad", note: "Four weights, balanced and smooth.", arms: 4, drag: 0.18,
    draw: (ink, mid, g) => <g><path d={triPath(4, 112, 50)} fill={ink} />{around(4, (d) => lobe(d, 112, 44, ink, mid, g))}{hub(ink, mid, g, 38)}</g> },
  { id: "hex", name: "Hex", note: "Six small weights. Many clicks.", arms: 6, drag: 0.22,
    draw: (ink, mid, g) => <g><circle cx={C} cy={C} r={118} fill="none" stroke={ink} strokeWidth={22} />{around(6, (d) => lobe(d, 118, 32, ink, mid, g))}{around(6, (d) => { const [x1, y1] = at(d, 40), [x2, y2] = at(d, 108); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={16} strokeLinecap="round" />; })}{hub(ink, mid, g, 36)}</g> },
  { id: "ring", name: "Ring", note: "A heavy outer ring. The longest spin.", arms: 3, drag: 0.11,
    draw: (ink, mid, g) => <g><circle cx={C} cy={C} r={150} fill={ink} /><circle cx={C} cy={C} r={124} fill={g} />{around(3, (d) => { const [x1, y1] = at(d, 30), [x2, y2] = at(d, 128); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={26} strokeLinecap="round" />; })}{around(3, (d) => lobe(d + 60, 86, 26, mid, ink, g))}{hub(ink, mid, g, 42)}</g> },
  { id: "blade", name: "Blade", note: "Three swept blades. Quiet and quick.", arms: 3, drag: 0.19,
    draw: (ink, mid, g) => <g>{around(3, (d) => <path key={d} d={`M ${C} ${C} C ${C + 70} ${C - 40}, ${C + 150} ${C - 30}, ${C + 160} ${C + 40} C ${C + 110} ${C + 20}, ${C + 60} ${C + 30}, ${C} ${C} Z`} fill={ink} transform={`rotate(${d} ${C} ${C})`} />)}{hub(ink, mid, g, 40)}</g> },
  { id: "disc", name: "Disc", note: "A knurled disc with eight notches.", arms: 8, drag: 0.15,
    draw: (ink, mid, g) => <g><circle cx={C} cy={C} r={150} fill={ink} />{around(8, (d) => { const [x, y] = at(d, 150); return <circle key={d} cx={x} cy={y} r={16} fill={g} />; })}<circle cx={C} cy={C} r={98} fill="none" stroke={mid} strokeWidth={3} />{around(48, (d) => { const [x1, y1] = at(d, 104), [x2, y2] = at(d, 116); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={mid} strokeWidth={2} />; })}{hub(ink, mid, g, 44)}</g> },
  { id: "star", name: "Star", note: "Five points. A sharp, light spin.", arms: 5, drag: 0.21,
    draw: (ink, mid, g) => <g><path d={starPath(5, 156, 62)} fill={ink} strokeLinejoin="round" />{around(5, (d) => { const [x, y] = at(d, 116); return <circle key={d} cx={x} cy={y} r={12} fill={g} />; })}{hub(ink, mid, g, 38)}</g> },
  { id: "gear", name: "Gear", note: "Twelve teeth. A click for every one.", arms: 12, drag: 0.24,
    draw: (ink, mid, g) => <g><path d={gearPath(12, 150, 128)} fill={ink} /><circle cx={C} cy={C} r={92} fill={g} />{around(6, (d) => { const [x1, y1] = at(d, 40), [x2, y2] = at(d, 96); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={14} strokeLinecap="round" />; })}{hub(ink, mid, g, 40)}</g> },
  { id: "orbit", name: "Orbit", note: "Three rings on thin arms. Feels weightless.", arms: 3, drag: 0.13,
    draw: (ink, mid, g) => <g>{around(3, (d) => { const [x1, y1] = at(d, 36), [x2, y2] = at(d, 96); return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={8} strokeLinecap="round" />; })}{around(3, (d) => { const [x, y] = at(d, 132); return <g key={d}><circle cx={x} cy={y} r={40} fill="none" stroke={ink} strokeWidth={12} /><circle cx={x} cy={y} r={14} fill={mid} /></g>; })}{hub(ink, mid, g, 36)}</g> },
];
function triPath(n: number, r: number, w: number) {
  // A smooth body joining n lobes: each arm a rounded bar from the center out to radius r.
  return Array.from({ length: n }, (_, i) => { const d = (360 / n) * i, [x, y] = at(d, r), [lx, ly] = at(d - 90, w / 2), [rx, ry] = at(d + 90, w / 2); const ox = lx - C, oy = ly - C, px = rx - C, py = ry - C; return `M ${C + ox} ${C + oy} L ${x + ox} ${y + oy} L ${x + px} ${y + py} L ${C + px} ${C + py} Z`; }).join(" ");
}
function starPath(n: number, outer: number, inner: number) { return Array.from({ length: n * 2 }, (_, i) => { const [x, y] = at((180 / n) * i, i % 2 ? inner : outer); return `${i ? "L" : "M"} ${x} ${y}`; }).join(" ") + " Z"; }
function gearPath(n: number, outer: number, inner: number) { const s = 360 / n; return Array.from({ length: n }, (_, i) => { const d = s * i; const p = [at(d - s * 0.25, inner), at(d - s * 0.15, outer), at(d + s * 0.15, outer), at(d + s * 0.25, inner), at(d + s * 0.75, inner)]; return p.map(([x, y], k) => `${i === 0 && k === 0 ? "M" : "L"} ${x} ${y}`).join(" "); }).join(" ") + " Z"; }

const PICK = "arise-spinner-pick", GROUND = "arise-spinner-light";
const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not kept */ } };

/** The plugin's page: the ten spinners; tap one and it opens full screen. */
export default function Spinners() {
  const [open, setOpen] = useState<number | null>(null);
  const [light, setLight] = useState(() => read(GROUND, "0") === "1");
  const feel = useFeel();
  const ink = light ? "#1c1c1e" : "#e9e9eb", mid = light ? "#8e8e93" : "#7c7c80", ground = light ? "#f2f2f4" : "#0b0b0c";
  return <div className="mx-auto max-w-3xl space-y-5" data-testid="spinners">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-bold tracking-tight">Fidget Spinners</h1><p className="text-sm opacity-70">Ten spinners. Tap one, then flick it.</p></div>
      <div className="flex gap-2">
        <button type="button" onClick={() => setFeel("haptics", !feel.haptics)} aria-pressed={feel.haptics} className="min-h-11 rounded-full border border-current/20 px-4 text-sm font-semibold">Haptics {feel.haptics ? "on" : "off"}</button>
        <button type="button" onClick={() => { keep(GROUND, light ? "0" : "1"); setLight(!light); }} className="min-h-11 rounded-full border border-current/20 px-4 text-sm font-semibold">{light ? "Light" : "Dark"}</button>
      </div>
    </header>
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      {SPINNERS.map((s, i) => <li key={s.id}>
        <button type="button" onClick={() => { keep(PICK, s.id); setOpen(i); }} className="flex w-full flex-col items-center gap-2 rounded-2xl p-3 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current" style={{ background: ground, color: ink }} data-testid={`spinner-${s.id}`}>
          <svg viewBox="0 0 400 400" className="h-24 w-24" aria-hidden>{s.draw(ink, mid, ground)}</svg>
          <span className="text-sm font-semibold">{s.name}</span>
        </button>
      </li>)}
    </ul>
    {open !== null && <FullScreen start={open} light={light} onClose={() => setOpen(null)} />}
  </div>;
}

function FullScreen({ start, light, onClose }: { start: number; light: boolean; onClose: () => void }) {
  const [i, setI] = useState(start);
  const s = SPINNERS[i];
  const ink = light ? "#1c1c1e" : "#e9e9eb", mid = light ? "#8e8e93" : "#7c7c80", ground = light ? "#f2f2f4" : "#0b0b0c", soft = light ? "#6e6e73" : "#8e8e93";
  const rotor = useRef<SVGGElement>(null), rpmEl = useRef<HTMLSpanElement>(null), stage = useRef<HTMLDivElement>(null);
  const st = useRef({ angle: 0, w: 0, held: false, lastA: 0, lastT: 0, samples: [] as { t: number; a: number }[], detent: 0, frame: 0, shown: 0 });
  const go = (n: number) => { const k = (n + SPINNERS.length) % SPINNERS.length; keep(PICK, SPINNERS[k].id); st.current.w = 0; setI(k); };

  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowRight") go(i + 1); if (e.key === "ArrowLeft") go(i - 1); };
    window.addEventListener("keydown", key);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", key); };
  });

  // The spin: degrees per second, slowing exponentially on its bearing plus a little rolling friction, so it settles.
  useEffect(() => {
    const r = st.current; r.detent = Math.floor(r.angle / (360 / s.arms));
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!r.held) {
        r.w *= Math.exp(-s.drag * dt);
        const roll = 14 * dt; r.w = Math.abs(r.w) <= roll ? 0 : r.w - Math.sign(r.w) * roll;
        r.angle += r.w * dt;
      }
      const d = Math.floor(r.angle / (360 / s.arms));
      if (d !== r.detent) { r.detent = d; buzz("tick"); }
      if (rotor.current) rotor.current.setAttribute("transform", `rotate(${r.angle % 360} ${C} ${C})`);
      if (now - r.shown > 120 && rpmEl.current) { r.shown = now; rpmEl.current.textContent = String(Math.round(Math.abs(r.w) / 6)); }
      r.frame = requestAnimationFrame(step);
    };
    r.frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(r.frame);
  }, [s]);

  const angleAt = (e: PEvent) => { const b = stage.current!.getBoundingClientRect(); return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) * 180 / Math.PI; };
  const down = (e: PEvent) => {
    const r = st.current; (e.target as Element).setPointerCapture?.(e.pointerId);
    if (Math.abs(r.w) > 120) buzz("medium"); // caught it
    r.held = true; r.w = 0; r.lastA = angleAt(e); r.lastT = performance.now(); r.samples = [{ t: r.lastT, a: r.angle }];
  };
  const move = (e: PEvent) => {
    const r = st.current; if (!r.held) return;
    let d = angleAt(e) - r.lastA; if (d > 180) d -= 360; if (d < -180) d += 360;
    r.angle += d; r.lastA += d; const t = performance.now();
    r.samples.push({ t, a: r.angle }); while (r.samples.length > 2 && t - r.samples[0].t > 90) r.samples.shift();
  };
  const up = () => {
    const r = st.current; if (!r.held) return; r.held = false;
    const a = r.samples[0], b = r.samples[r.samples.length - 1];
    const w = b && a && b.t > a.t ? ((b.a - a.a) / (b.t - a.t)) * 1000 : 0;
    r.w = Math.max(-5400, Math.min(5400, reducedMotion() ? w * 0.4 : w)); // up to 900 RPM
    if (Math.abs(r.w) > 200) buzz("light");
  };

  // On the page itself (a portal), so no hub layout around it can clip or shift the full screen.
  return createPortal(<div className="fixed inset-0 z-[700] flex flex-col" style={{ background: ground, color: ink }} role="dialog" aria-modal="true" aria-label={`${s.name} fidget spinner`} data-testid="spinner-full">
    <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),12px)]">
      <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full" style={{ color: ink }}><X className="h-6 w-6" /></button>
      <p className="text-sm tabular-nums" style={{ color: soft }} aria-live="off"><span ref={rpmEl}>0</span> RPM</p>
      <span className="h-11 w-11" />
    </div>
    <div ref={stage} className="relative flex min-h-0 flex-1 touch-none select-none items-center justify-center" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <svg viewBox="0 0 400 400" className="h-[min(88vw,64vh)] w-[min(88vw,64vh)]" role="img" aria-label={`${s.name}. Flick to spin.`}>
        <g ref={rotor}>{s.draw(ink, mid, ground)}</g>
      </svg>
    </div>
    <div className="flex items-center justify-between gap-3 px-4 pb-[max(env(safe-area-inset-bottom),16px)]">
      <button type="button" onClick={() => go(i - 1)} aria-label="Previous spinner" className="flex h-12 w-12 items-center justify-center rounded-full" style={{ color: ink }}><ChevronLeft className="h-6 w-6" /></button>
      <div className="min-w-0 text-center"><p className="text-lg font-semibold">{s.name}</p><p className="text-sm" style={{ color: soft }}>{s.note}</p><p className="mt-1 text-xs tabular-nums" style={{ color: soft }}>{i + 1} of {SPINNERS.length}</p></div>
      <button type="button" onClick={() => go(i + 1)} aria-label="Next spinner" className="flex h-12 w-12 items-center justify-center rounded-full" style={{ color: ink }}><ChevronRight className="h-6 w-6" /></button>
    </div>
  </div>, document.body);
}
