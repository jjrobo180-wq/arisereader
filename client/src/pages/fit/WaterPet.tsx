// Water's pet and the full-screen water it lives in (the owner, Jan 1, 2027; approved look: "Soft and clear", canvas
// 35f9eef1). The rules (health, missed days, death on the 3rd missed day in a row, animals opened by streaks) are in
// shared/waterPet.ts; this file draws them:
//  - WaterScene: the whole screen is water up to today's level, with a moving surface, thin light lines (caustics)
//    and a few bubbles. Colors come from the Style theme.
//  - PetAnimal: each animal hand-drawn in layered SVG (gradients, scales, see-through fins), with its tail, fins,
//    wings, bell or arms moving. SwimmingPet moves it around the water; weaker animals swim slower, paler and lower.
//  - PetSheet: pick an animal (locked ones show the streak they need), name it, and the "resting" card after a death.
// Nothing moves for people who turn on Reduce Motion.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useState, type ReactElement, type RefObject } from "react";
import { Lock, X } from "lucide-react";
import {
  PETS, PET_BY_ID, adoptPet, cleanPetState, nextUnlock, petHealth, settlePet, swapPet, unlockedPets,
  type PetHealth, type PetId, type PetState,
} from "@shared/waterPet";

const PET_KEY = "arise-water-pet-v1";

/* ───────────────────────── the pet's kept state ───────────────────────── */

/** The animal, brought up to date with the water totals (best streak, and its death after 3 missed days). */
export function useWaterPet(water: Record<string, number>, goal: number, today: string) {
  const [state, setState] = useState<PetState | null>(() => {
    try { return cleanPetState(JSON.parse(localStorage.getItem(PET_KEY) || "null")); } catch { return null; }
  });
  const save = useCallback((s: PetState | null) => {
    setState(s);
    try { if (s) localStorage.setItem(PET_KEY, JSON.stringify(s)); else localStorage.removeItem(PET_KEY); } catch { /* private mode */ }
  }, []);
  useEffect(() => {
    if (!state) return;
    const next = settlePet(state, water, goal, today);
    if (next !== state) save(next);
  }, [state, water, goal, today, save]);
  const health: PetHealth | null = state ? petHealth(state, water, goal, today) : null;
  return {
    state, health,
    adopt: (id: PetId, name?: string) => save(adoptPet(state, id, today, name)),
    swap: (id: PetId) => state && save(swapPet(state, id)),
    rename: (name: string) => state && save({ ...state, name: name.replace(/\s+/g, " ").trim().slice(0, 20) || PET_BY_ID[state.petId].name }),
  };
}

/* ───────────────────────── room for the hub's menu bar ───────────────────────── */

/** The bar at the bottom of a hub (any look's), the same test as News and the podcast feed use. */
const BAR = '[data-phone-bar], nav[data-duo-chrome][data-testid$="tab-bar"]';
/** How far from the bottom of the screen the hub's menu bar reaches, so the buttons sit above it (0 with no bar).
 *  Also the space from the Water screen's top to the bottom of the screen, so the water fills all of it. */
export function useBarRoom(box: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ bar: 0, height: 0 });
  const measure = useCallback(() => {
    const bar = document.querySelector<HTMLElement>(BAR);
    const shown = !!bar && getComputedStyle(bar).display !== "none" && bar.getClientRects().length > 0;
    const barRoom = shown && bar ? Math.max(0, Math.round(window.innerHeight - bar.getBoundingClientRect().top)) : 0;
    const top = box.current ? Math.max(0, box.current.getBoundingClientRect().top + window.scrollY) : 0;
    const height = Math.max(560, Math.round(window.innerHeight - top));
    setRoom((r) => (r.bar === barRoom && r.height === height ? r : { bar: barRoom, height }));
  }, [box]);
  useLayoutEffect(() => {
    measure();
    const again = window.setTimeout(measure, 450);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.clearTimeout(again); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, [measure]);
  return room;
}

/* ───────────────────────── the water ───────────────────────── */

export const WATER_CSS = `
@keyframes wpSway{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes wpRise{from{transform:translateY(0);opacity:0}10%{opacity:1}to{transform:translateY(-70vh);opacity:0}}
@keyframes wpRing{from{transform:translate(-50%,-50%) scale(.2);opacity:.9}to{transform:translate(-50%,-50%) scale(2.6);opacity:0}}
@keyframes wpTail{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
@keyframes wpFin{from{transform:rotate(-10deg) scaleY(.92)}to{transform:rotate(12deg) scaleY(1.06)}}
@keyframes wpFlap{from{transform:scaleY(1)}to{transform:scaleY(.55)}}
@keyframes wpPulse{0%,100%{transform:scale(1,1)}45%{transform:scale(1.08,.82)}}
@keyframes wpArm{from{transform:rotate(-8deg)}to{transform:rotate(9deg)}}
@keyframes wpSwim{0%{transform:translate(8vw,0) scaleX(1)}46%{transform:translate(62vw,-3vh) scaleX(1)}50%{transform:translate(64vw,-2vh) scaleX(-1)}96%{transform:translate(6vw,2vh) scaleX(-1)}100%{transform:translate(8vw,0) scaleX(1)}}
@keyframes wpBob{from{transform:translateY(-6px)}to{transform:translateY(6px)}}
@keyframes wpCaust{0%{transform:translate(0,0) scale(1)}50%{transform:translate(-3%,1.5%) scale(1.04)}100%{transform:translate(0,0) scale(1)}}
.wp-move{animation-play-state:running}
.wp-still,.wp-still *{animation:none!important}
@media (prefers-reduced-motion: reduce){.wp-move,.wp-move *{animation:none!important;transition:none!important}}
`;

type Theme = { top: string; mid: string; deep: string };
/** The water: fills `level` (0–1) of the screen, with the surface, light lines and bubbles. `ripple` changes on
 *  each drink, for a ring on the surface. */
export type WaterPalette = { stops: readonly [string, string, string, string]; swell: string; swell2: string };
export function WaterScene({ level, theme, ripple, children, palette }: { level: number; theme: Theme; ripple: number; children?: ReactElement | null; palette?: WaterPalette }) {
  const id = useId().replace(/:/g, "");
  const h = `${(Math.max(0.16, Math.min(0.985, level)) * 100).toFixed(1)}%`;
  const fill = palette ? `linear-gradient(180deg, ${palette.stops[0]} 0%, ${palette.stops[1]} 30%, ${palette.stops[2]} 70%, ${palette.stops[3]} 100%)`
    : `linear-gradient(180deg, color-mix(in srgb, ${theme.top} 70%, #ffffff) 0%, ${theme.top} 26%, ${theme.mid} 62%, ${theme.deep} 100%)`;
  const swell = palette ? palette.swell : `color-mix(in srgb, ${theme.top} 62%, #ffffff)`;
  const swell2 = palette ? palette.swell2 : `color-mix(in srgb, ${theme.top} 80%, #ffffff)`;
  return <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 wp-move" style={{ height: h, transition: "height 1.2s cubic-bezier(.22,1.2,.36,1)", zIndex: 2 }}>
    <div className="absolute inset-0" style={{ background: fill }} />
    {/* thin moving light lines, strongest near the surface */}
    <svg className="absolute inset-0 h-full w-full" style={{ mixBlendMode: "overlay", opacity: 0.55, WebkitMaskImage: "linear-gradient(180deg,#000 0%,rgba(0,0,0,.5) 45%,transparent 88%)", maskImage: "linear-gradient(180deg,#000 0%,rgba(0,0,0,.5) 45%,transparent 88%)" }}>
      <filter id={`c${id}`} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.02 0.036" numOctaves="2" seed="5">
          <animate attributeName="baseFrequency" dur="12s" values="0.02 0.036;0.023 0.032;0.02 0.036" repeatCount="indefinite" />
        </feTurbulence>
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0" />
        <feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 0 .9 0 0 0 0 .7 0 0 0 0" /></feComponentTransfer>
        <feGaussianBlur stdDeviation="0.5" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#c${id})`} />
    </svg>
    <div className="absolute inset-0" style={{ background: "linear-gradient(100deg, rgba(255,255,255,0) 16%, rgba(255,255,255,.13) 22%, rgba(255,255,255,0) 30%, rgba(255,255,255,0) 54%, rgba(255,255,255,.08) 60%, rgba(255,255,255,0) 68%)", mixBlendMode: "screen" }} />
    {/* the surface: two slow swells and the bright edge */}
    <div className="absolute inset-x-0 -top-[24px] h-10 overflow-hidden">
      <svg viewBox="0 0 780 40" preserveAspectRatio="none" className="absolute left-0 top-0 h-10 w-[200%]" style={{ animation: "wpSway 9s linear infinite" }}>
        <path d="M0 24 C 65 12 130 12 195 22 S 325 34 390 24 S 520 12 585 22 S 715 34 780 24 V40 H0 Z" fill={swell} />
        <path d="M0 24 C 65 12 130 12 195 22 S 325 34 390 24 S 520 12 585 22 S 715 34 780 24" fill="none" stroke="rgba(255,255,255,.9)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
    <div className="absolute inset-x-0 -top-[8px] h-8 overflow-hidden opacity-60">
      <svg viewBox="0 0 780 30" preserveAspectRatio="none" className="absolute left-0 top-0 h-8 w-[200%]" style={{ animation: "wpSway 14s linear infinite reverse" }}>
        <path d="M0 14 C 97 4 195 24 292 14 S 487 4 585 14 S 700 22 780 14 V30 H0 Z" fill={swell2} />
      </svg>
    </div>
    {ripple > 0 && <span key={ripple} className="absolute left-1/2 top-0 h-6 w-20 rounded-[50%] border-2 border-white/90" style={{ animation: "wpRing 1s ease-out forwards" }} />}
    {[[12, 9, 8], [78, 12, 6], [46, 7, 4], [64, 15, 7], [28, 11, 5]].map(([x, s, r], i) => (
      <span key={i} className="absolute bottom-2 rounded-full border border-white/60" style={{ left: `${x}%`, width: r, height: r, background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.7) 0 18%, rgba(255,255,255,0) 45%)", animation: `wpRise ${s}s linear ${i * 1.7}s infinite` }} />
    ))}
    {children}
  </div>;
}

/* ───────────────────────── the animals ───────────────────────── */

type Draw = (p: string) => ReactElement;
const eye = (cx: number, cy: number, r = 4.2) => <g>
  <circle cx={cx} cy={cy} r={r + 1.4} fill="#f4efe2" />
  <circle cx={cx} cy={cy} r={r} fill="#111" />
  <circle cx={cx - r * 0.35} cy={cy - r * 0.4} r={r * 0.32} fill="#fff" />
</g>;
const anim = (name: string, dur: string, origin: string, extra = "") => ({ animation: `${name} ${dur} ease-in-out infinite alternate${extra}`, transformOrigin: origin, transformBox: "view-box" as const });
const scales = (p: string, c: string) => <pattern id={`${p}s`} width="7" height="6" patternUnits="userSpaceOnUse"><path d="M0 6 A3.5 3.5 0 0 1 7 6" fill="none" stroke={c} strokeWidth=".7" /></pattern>;

/** Each animal faces right in a 160 × 90 box. */
const ANIMALS: Record<PetId, Draw> = {
  goldfish: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e0561b" /><stop offset=".55" stopColor="#f59a2d" /><stop offset="1" stopColor="#ffd59a" /></linearGradient>
      <linearGradient id={`${p}f`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#f08a2c" stopOpacity=".95" /><stop offset="1" stopColor="#ffc27a" stopOpacity=".35" /></linearGradient>
      {scales(p, "rgba(140,40,0,.35)")}
    </defs>
    <g style={anim("wpTail", ".55s", "52px 45px")}><path d="M54 45 C 34 22 12 14 4 22 C 14 34 16 40 12 45 C 16 50 14 58 4 70 C 14 76 34 68 54 45 Z" fill={`url(#${p}f)`} /><path d="M50 45 L10 26 M50 45 L12 45 M50 45 L10 64" stroke="rgba(170,60,0,.35)" strokeWidth=".8" /></g>
    <path d="M86 22 C 92 10 104 10 110 20 L96 26 Z" fill={`url(#${p}f)`} />
    <ellipse cx="96" cy="46" rx="44" ry="24" fill={`url(#${p}b)`} />
    <ellipse cx="96" cy="46" rx="44" ry="24" fill={`url(#${p}s)`} />
    <path d="M60 50 C 80 56 110 56 136 48" stroke="rgba(255,255,255,.35)" strokeWidth="1.4" fill="none" />
    <path d="M118 30 C 124 38 124 54 118 62" stroke="rgba(150,50,0,.45)" strokeWidth="1.6" fill="none" />
    <g style={anim("wpFin", ".7s", "106px 58px")}><path d="M106 58 C 102 70 92 76 86 74 C 90 68 96 62 106 58 Z" fill={`url(#${p}f)`} /></g>
    <ellipse cx="120" cy="33" rx="9" ry="5" fill="rgba(255,255,255,.28)" />
    {eye(128, 41)}
    <path d="M139 50 q3 2 0 4" stroke="#8a2a00" strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </g>,
  reef: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e2510f" /><stop offset=".6" stopColor="#ff7a1f" /><stop offset="1" stopColor="#ffb060" /></linearGradient>
      {scales(p, "rgba(120,30,0,.25)")}
    </defs>
    <g style={anim("wpTail", ".4s", "50px 45px")}><path d="M52 45 C 38 30 24 26 18 30 C 22 40 22 50 18 60 C 24 64 38 60 52 45 Z" fill="#ff7a1f" stroke="#1a1a1a" strokeWidth="2.2" /><path d="M20 31 C 24 40 24 50 20 59" stroke="#fff" strokeWidth="3" fill="none" /></g>
    <path d="M70 24 C 80 12 104 12 112 24 Z" fill="#ff7a1f" stroke="#1a1a1a" strokeWidth="2.2" />
    <ellipse cx="94" cy="46" rx="44" ry="23" fill={`url(#${p}b)`} stroke="#1a1a1a" strokeWidth="1.2" />
    <ellipse cx="94" cy="46" rx="44" ry="23" fill={`url(#${p}s)`} />
    <path d="M118 25 C 112 36 112 56 118 67 C 124 62 126 52 126 46 C 126 38 124 30 118 25 Z" fill="#fff" stroke="#1a1a1a" strokeWidth="2" />
    <path d="M94 23 C 88 34 88 58 94 69 C 102 64 104 54 104 46 C 104 36 102 28 94 23 Z" fill="#fff" stroke="#1a1a1a" strokeWidth="2" />
    <path d="M62 30 C 58 40 58 52 62 62 C 68 58 70 52 70 46 C 70 40 68 34 62 30 Z" fill="#fff" stroke="#1a1a1a" strokeWidth="2" />
    <g style={anim("wpFin", ".5s", "104px 56px")}><path d="M104 56 C 100 66 92 70 86 68 C 92 62 96 58 104 56 Z" fill="#ff8a30" stroke="#1a1a1a" strokeWidth="1.6" /></g>
    {eye(129, 41, 3.8)}
  </g>,
  turtle: (p) => <g>
    <defs>
      <radialGradient id={`${p}sh`} cx=".45" cy=".35" r=".7"><stop offset="0" stopColor="#8a9a4a" /><stop offset=".7" stopColor="#5b6b2c" /><stop offset="1" stopColor="#3a4719" /></radialGradient>
      <linearGradient id={`${p}sk`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7d8f5a" /><stop offset="1" stopColor="#c9c79a" /></linearGradient>
    </defs>
    <g style={anim("wpFin", "1.1s", "98px 56px")}><path d="M98 56 C 108 70 120 82 108 84 C 96 82 88 70 88 60 Z" fill={`url(#${p}sk)`} /></g>
    <g style={anim("wpFin", "1.1s", "60px 56px", "-reverse")}><path d="M60 58 C 52 70 40 76 36 72 C 38 64 46 58 56 54 Z" fill={`url(#${p}sk)`} /></g>
    <path d="M118 42 C 130 34 146 36 150 44 C 146 52 132 54 118 50 Z" fill={`url(#${p}sk)`} />
    {eye(140, 42, 2.6)}
    <ellipse cx="82" cy="46" rx="42" ry="26" fill={`url(#${p}sh)`} />
    <path d="M82 22 L96 32 L94 50 L82 58 L70 50 L68 32 Z M68 32 L50 30 M96 32 L112 30 M70 50 L54 60 M94 50 L110 60 M82 58 L82 70" fill="none" stroke="rgba(30,38,10,.55)" strokeWidth="1.6" />
    <ellipse cx="74" cy="32" rx="14" ry="6" fill="rgba(255,255,255,.18)" />
    <g style={anim("wpFin", "1.1s", "104px 38px", "-reverse")}><path d="M104 36 C 118 20 132 12 128 24 C 124 32 114 38 104 42 Z" fill={`url(#${p}sk)`} /></g>
    <path d="M40 46 L30 48 L40 50 Z" fill={`url(#${p}sk)`} />
  </g>,
  koi: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbf7ef" /><stop offset="1" stopColor="#e9e1d2" /></linearGradient>
      {scales(p, "rgba(90,70,40,.22)")}
    </defs>
    <g style={anim("wpTail", ".7s", "44px 45px")}><path d="M46 45 C 28 26 10 24 4 30 C 12 40 12 50 4 60 C 10 66 28 64 46 45 Z" fill="rgba(255,255,255,.75)" /><path d="M44 45 L8 30 M44 45 L8 60" stroke="rgba(150,130,100,.4)" strokeWidth=".8" /></g>
    <path d="M44 46 C 60 30 110 26 146 44 C 110 64 60 60 44 46 Z" fill={`url(#${p}b)`} />
    <path d="M60 36 C 74 30 86 36 88 44 C 78 48 66 46 60 36 Z M96 32 C 108 28 120 34 118 42 C 108 44 100 40 96 32 Z M118 48 C 126 46 134 48 138 46 C 132 54 122 54 118 48 Z" fill="#d9381e" />
    <path d="M78 52 C 86 50 92 54 90 58 C 84 58 80 56 78 52 Z" fill="#1d1d1d" opacity=".8" />
    <path d="M44 46 C 60 30 110 26 146 44 C 110 64 60 60 44 46 Z" fill={`url(#${p}s)`} />
    <path d="M90 30 C 96 20 110 20 114 30 Z" fill="rgba(255,255,255,.8)" />
    <g style={anim("wpFin", ".8s", "110px 54px")}><path d="M110 54 C 106 66 96 72 90 70 C 94 62 100 58 110 54 Z" fill="rgba(255,255,255,.8)" /></g>
    {eye(134, 42, 3.2)}
    <path d="M146 46 q6 4 10 10 M146 47 q5 1 9 0" stroke="#8a7a60" strokeWidth="1" fill="none" />
  </g>,
  axolotl: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f6b8c8" /><stop offset="1" stopColor="#ffe1e8" /></linearGradient>
    </defs>
    <g style={anim("wpTail", ".9s", "50px 48px")}><path d="M52 46 C 34 40 14 44 4 52 C 16 56 34 58 52 54 Z" fill="#f3a9bd" opacity=".9" /></g>
    <path d="M48 50 C 50 36 90 34 110 40 C 126 44 128 60 112 62 C 90 66 52 66 48 50 Z" fill={`url(#${p}b)`} />
    <g style={anim("wpFin", ".9s", "70px 60px")}><path d="M70 60 C 66 70 60 76 56 74 M72 62 C 72 72 70 78 66 78" stroke="#ef95ad" strokeWidth="4" strokeLinecap="round" fill="none" /></g>
    <g style={anim("wpFin", ".9s", "100px 62px", "-reverse")}><path d="M100 62 C 100 72 98 78 94 78" stroke="#ef95ad" strokeWidth="4" strokeLinecap="round" fill="none" /></g>
    <ellipse cx="124" cy="46" rx="22" ry="18" fill={`url(#${p}b)`} />
    {[[-24, 14], [0, 18], [24, 14]].map(([a, l], i) => <g key={i} style={anim("wpArm", `${0.8 + i * 0.15}s`, "112px 36px")}><path d={`M112 36 l${-6 - i * 2} ${-l + i * 2}`} stroke="#d94f76" strokeWidth="3.2" strokeLinecap="round" /><path d={`M${106 - i * 2} ${36 - l + i * 2 + 4} l-5 -2 M${108 - i * 2} ${36 - l + i * 2 + 8} l-6 -1`} stroke="#e9708f" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${a} 112 36)`} /></g>)}
    <circle cx="130" cy="42" r="2.6" fill="#1a1a1a" /><circle cx="129.2" cy="41.2" r=".8" fill="#fff" />
    <path d="M132 52 q6 4 12 -1" stroke="#c0506f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <circle cx="138" cy="49" r="2.4" fill="#f59ab3" opacity=".7" />
  </g>,
  jelly: (p) => <g>
    <defs>
      <radialGradient id={`${p}b`} cx=".5" cy=".3" r=".75"><stop offset="0" stopColor="#ffffff" stopOpacity=".85" /><stop offset=".6" stopColor="#d9d2ff" stopOpacity=".55" /><stop offset="1" stopColor="#a99bff" stopOpacity=".35" /></radialGradient>
    </defs>
    <g style={{ animation: "wpPulse 1.6s ease-in-out infinite", transformOrigin: "80px 30px", transformBox: "view-box" }}>
      <path d="M44 38 C 44 10 116 10 116 38 C 106 42 96 38 80 40 C 64 38 54 42 44 38 Z" fill={`url(#${p}b)`} stroke="rgba(255,255,255,.7)" strokeWidth="1" />
      <path d="M64 24 q4 -6 8 0 q-4 6 -8 0 Z M84 22 q4 -6 8 0 q-4 6 -8 0 Z" fill="rgba(200,140,255,.55)" />
    </g>
    {[52, 62, 72, 82, 92, 102, 110].map((x, i) => <g key={x} style={anim("wpArm", `${1.2 + (i % 3) * 0.2}s`, `${x}px 40px`)}><path d={`M${x} 40 C ${x - 6} 56 ${x + 6} 70 ${x - 2} 86`} stroke="rgba(235,225,255,.75)" strokeWidth="1.2" fill="none" /></g>)}
    <g style={anim("wpArm", "1.6s", "80px 40px")}><path d="M74 40 C 70 58 86 66 78 88 M86 40 C 92 56 76 70 88 88" stroke="rgba(210,190,255,.8)" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
  </g>,
  seahorse: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffcf4d" /><stop offset="1" stopColor="#e58a12" /></linearGradient>
    </defs>
    <path d="M86 18 C 100 10 114 18 112 30 C 124 30 128 36 118 38 L106 38 C 106 48 100 56 96 64 C 92 74 98 82 92 86 C 84 88 80 80 86 74 C 90 68 80 64 76 58 C 70 48 74 30 86 18 Z" fill={`url(#${p}b)`} />
    {[30, 38, 46, 54, 62].map((y) => <path key={y} d={`M${78 + (y - 30) * 0.1} ${y} q10 3 20 0`} stroke="rgba(150,80,0,.45)" strokeWidth="1.2" fill="none" />)}
    <g style={anim("wpFin", ".25s", "82px 46px")}><path d="M82 40 C 70 38 66 48 72 54 C 76 50 80 46 82 46 Z" fill="rgba(255,235,170,.8)" /></g>
    <path d="M92 14 l2 -6 l3 6 l3 -5 l2 6" fill="#f2b636" />
    <circle cx="104" cy="26" r="3" fill="#1a1a1a" /><circle cx="103" cy="25" r="1" fill="#fff" />
  </g>,
  manta: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2c3e55" /><stop offset="1" stopColor="#56708f" /></linearGradient>
    </defs>
    <path d="M40 48 C 20 50 8 52 2 50" stroke="#2c3e55" strokeWidth="2" fill="none" />
    <g style={{ animation: "wpFlap 1.4s ease-in-out infinite alternate", transformOrigin: "86px 48px", transformBox: "view-box" }}>
      <path d="M40 48 C 60 40 74 14 96 6 C 96 24 112 38 150 46 C 112 54 96 70 96 88 C 74 80 60 56 40 48 Z" fill={`url(#${p}b)`} />
      <path d="M96 16 C 98 30 110 40 136 46" stroke="rgba(255,255,255,.25)" strokeWidth="1.4" fill="none" />
    </g>
    <path d="M138 40 C 146 38 150 42 152 44 M138 52 C 146 54 150 50 152 48" stroke="#2c3e55" strokeWidth="3" strokeLinecap="round" />
    <circle cx="136" cy="42" r="1.8" fill="#0d141d" />
    <path d="M110 44 l6 0 M110 48 l6 0 M110 52 l6 0" stroke="rgba(230,240,255,.35)" strokeWidth="1" />
  </g>,
  narwhal: (p) => <g>
    <defs>
      <linearGradient id={`${p}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7d8c9c" /><stop offset=".6" stopColor="#aab6c2" /><stop offset="1" stopColor="#e3e9ee" /></linearGradient>
    </defs>
    <g style={anim("wpTail", ".9s", "36px 46px")}><path d="M38 46 C 26 36 14 30 6 32 C 12 40 12 44 8 48 C 14 52 14 56 6 62 C 16 64 28 58 38 48 Z" fill="#7d8c9c" /></g>
    <path d="M34 48 C 44 30 96 24 124 34 C 140 40 142 56 124 60 C 96 68 46 66 34 48 Z" fill={`url(#${p}b)`} />
    {[[58, 40], [70, 36], [84, 38], [66, 48], [96, 34], [78, 46]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2 + (i % 3)} fill="rgba(60,72,86,.35)" />)}
    <path d="M136 40 L158 30" stroke="#f1eadb" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M139 38.5 l2 2.5 M144 36 l2 2.5 M149 33.5 l2 2.5 M154 31 l1.5 2" stroke="#c9bfa8" strokeWidth="1" />
    <g style={anim("wpFin", ".9s", "104px 60px")}><path d="M104 60 C 100 70 92 74 86 72 C 90 66 96 62 104 60 Z" fill="#7d8c9c" /></g>
    <circle cx="126" cy="46" r="2.4" fill="#1a1f26" />
    <path d="M128 53 q6 2 10 -2" stroke="#5a6674" strokeWidth="1.4" fill="none" strokeLinecap="round" />
  </g>,
  angler: (p) => <g>
    <defs>
      <radialGradient id={`${p}b`} cx=".6" cy=".4" r=".7"><stop offset="0" stopColor="#5a4a5e" /><stop offset="1" stopColor="#241b28" /></radialGradient>
      <radialGradient id={`${p}l`}><stop offset="0" stopColor="#fffbd0" /><stop offset=".4" stopColor="#ffe666" stopOpacity=".9" /><stop offset="1" stopColor="#ffe666" stopOpacity="0" /></radialGradient>
    </defs>
    <g style={anim("wpTail", ".8s", "46px 48px")}><path d="M48 48 C 34 38 22 36 16 40 C 20 46 20 52 16 58 C 22 62 34 58 48 48 Z" fill="#3a2f3e" /></g>
    <path d="M46 48 C 46 24 90 16 118 26 C 136 32 142 50 134 60 C 120 74 60 74 46 48 Z" fill={`url(#${p}b)`} />
    <path d="M104 64 L134 60 L130 50" fill="#170f19" />
    {[108, 114, 120, 126, 131].map((x, i) => <path key={x} d={`M${x} ${62 - i * 0.6} l2 -6 l2 6`} fill="#f3eee2" />)}
    <path d="M110 24 C 116 8 136 4 146 14" stroke="#3a2f3e" strokeWidth="2" fill="none" />
    <g style={{ animation: "wpBob 1.2s ease-in-out infinite alternate" }}><circle cx="146" cy="16" r="12" fill={`url(#${p}l)`} /><circle cx="146" cy="16" r="3.2" fill="#fffbe0" /></g>
    {eye(118, 38, 3.4)}
    <g style={anim("wpFin", ".7s", "86px 60px")}><path d="M86 60 C 80 70 72 72 68 70 C 72 64 78 62 86 60 Z" fill="#3a2f3e" /></g>
  </g>,
  octopus: (p) => <g>
    <defs>
      <radialGradient id={`${p}b`} cx=".4" cy=".3" r=".8"><stop offset="0" stopColor="#ef8a6a" /><stop offset="1" stopColor="#b8412b" /></radialGradient>
    </defs>
    {[0, 1, 2, 3, 4, 5].map((i) => <g key={i} style={anim("wpArm", `${0.9 + i * 0.13}s`, `${64 + i * 7}px 52px`)}><path d={`M${64 + i * 7} 52 C ${56 + i * 6} 66 ${70 + i * 8} 74 ${58 + i * 9} 86`} stroke="#c9523a" strokeWidth="6" strokeLinecap="round" fill="none" /><path d={`M${64 + i * 7} 56 C ${56 + i * 6} 68 ${70 + i * 8} 76 ${58 + i * 9} 86`} stroke="#f3b19c" strokeWidth="1.6" strokeDasharray="1.5 3" fill="none" /></g>)}
    <path d="M56 50 C 50 24 76 6 96 10 C 116 14 120 36 112 50 C 104 60 64 62 56 50 Z" fill={`url(#${p}b)`} />
    {[[76, 24, 3], [92, 20, 2.4], [100, 34, 2], [70, 38, 2.2]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="rgba(150,40,20,.35)" />)}
    {eye(80, 44, 3.2)}{eye(100, 44, 3.2)}
    <ellipse cx="82" cy="20" rx="10" ry="5" fill="rgba(255,255,255,.22)" />
  </g>,
};

/** One animal, drawn and moving. `faded` makes it pale and still-looking (weak or resting). */
export function PetAnimal({ id, size = 150, faded = 0, still = false }: { id: PetId; size?: number; faded?: number; still?: boolean }) {
  const p = `wp${useId().replace(/:/g, "")}`;
  return <svg viewBox="0 0 160 90" width={size} height={size * 0.5625} role="img" aria-label={PET_BY_ID[id].species} className={still ? "wp-still" : "wp-move"}
    style={{ overflow: "visible", filter: faded ? `saturate(${1 - faded * 0.8}) brightness(${1 + faded * 0.15}) drop-shadow(0 6px 10px rgba(0,30,60,.18))` : "drop-shadow(0 6px 10px rgba(0,30,60,.22))" }}>
    {ANIMALS[id](p)}
  </svg>;
}

/** The animal swimming around the water: slower, paler and lower the weaker it is. */
/** `top`: where it swims, from the surface (px); by default a share of the water's height. */
export function SwimmingPet({ id, health, top }: { id: PetId; health: PetHealth; top?: number }) {
  const slow = health.status === "weak" ? 2.4 : health.status === "thirsty" ? 1.5 : 1;
  const faded = health.status === "weak" ? 0.7 : health.status === "thirsty" ? 0.35 : 0;
  const drifter = id === "jelly" || id === "seahorse" || id === "octopus";
  return <div className="pointer-events-none absolute inset-0 wp-move" data-testid="water-pet">
    <div className="absolute left-0" style={{ top: top !== undefined ? top + (health.status === "weak" ? 26 : 0) : health.status === "weak" ? "58%" : "24%", animation: `wpSwim ${(drifter ? 30 : 20) * slow}s ease-in-out infinite`, willChange: "transform" }}>
      <div style={{ animation: `wpBob ${2.2 * slow}s ease-in-out infinite alternate`, transform: health.status === "weak" ? "rotate(12deg)" : undefined }}>
        <PetAnimal id={id} size={id === "manta" || id === "narwhal" ? 170 : 140} faded={faded} />
      </div>
    </div>
  </div>;
}

/* ───────────────────────── picking an animal, and after one dies ───────────────────────── */

export function PetSheet({ state, best, onAdopt, onSwap, onRename, onClose, ink, bg, line }: {
  state: PetState | null; best: number; onAdopt: (id: PetId, name?: string) => void; onSwap: (id: PetId) => void; onRename: (n: string) => void;
  onClose: () => void; ink: string; bg: string; line: string;
}) {
  const open = useMemo(() => new Set(unlockedPets(best)), [best]);
  const next = nextUnlock(best);
  const [name, setName] = useState(state && !state.died ? state.name : "");
  const alive = state && !state.died;
  return <section role="dialog" aria-modal="true" aria-label="Your water pet" data-testid="water-pet-sheet"
    className="kb-sheet fixed inset-x-0 bottom-0 z-[105] max-h-[86dvh] overflow-y-auto rounded-t-[30px] px-5 pt-3 shadow-2xl"
    style={{ background: bg, color: ink, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)", fontFamily: "Outfit, system-ui, sans-serif" }}>
    <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
    <div className="mb-1 flex items-center justify-between">
      <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{alive ? "Your water pet" : "Choose a water pet"}</h2>
      <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full" style={{ background: line }}><X className="h-4 w-4" /></button>
    </div>
    <p className="mb-4 text-[14.5px] leading-snug opacity-75">It lives on the water you drink. Miss your goal and it gets weaker; three missed days in a row and it dies. Streaks open new animals.</p>
    {alive && <label className="mb-4 flex items-center gap-2 rounded-2xl px-4 py-3 text-[15px]" style={{ background: line }}>
      <span className="font-medium opacity-70">Name</span>
      <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => onRename(name)} maxLength={20} aria-label="Pet's name" className="min-w-0 flex-1 bg-transparent font-semibold outline-none" />
    </label>}
    <div className="grid grid-cols-2 gap-2.5">
      {PETS.map((pet) => {
        const on = open.has(pet.id), mine = alive && state!.petId === pet.id;
        return <button key={pet.id} type="button" disabled={!on} aria-pressed={!!mine} data-testid={`water-pet-${pet.id}`}
          onClick={() => (alive ? onSwap(pet.id) : onAdopt(pet.id))}
          className="relative flex flex-col items-center rounded-2xl px-2 pb-3 pt-2 text-center transition active:scale-[.97] disabled:active:scale-100"
          style={{ background: mine ? "color-mix(in srgb, #2a87bb 16%, transparent)" : line, outline: mine ? "2px solid #2a87bb" : "none" }}>
          <div className="grid h-[84px] w-full place-items-center overflow-hidden rounded-xl" style={{ background: "linear-gradient(180deg,#bfe6f4,#4fb0d8)", opacity: on ? 1 : 0.45 }}>
            <PetAnimal id={pet.id} size={120} still={!on} faded={on ? 0 : 0.9} />
          </div>
          <b className="mt-2 text-[15px] font-semibold">{pet.species}</b>
          <span className="text-[12.5px] opacity-70">{on ? (mine ? "Swimming now" : alive ? "Swap in" : "Adopt") : `${pet.unlock}-day streak`}</span>
          {!on && <Lock className="absolute right-2.5 top-2.5 h-4 w-4 opacity-70" aria-hidden />}
        </button>;
      })}
    </div>
    {next && <p className="mt-4 text-center text-[13.5px] opacity-70">Best streak {best} day{best === 1 ? "" : "s"} · {next.species} opens at {next.unlock}</p>}
  </section>;
}

/** After a death: a quiet card, and a new animal to adopt. */
export function RestCard({ state, onChoose }: { state: PetState; onChoose: () => void }) {
  return <div className="pointer-events-auto mx-auto w-full max-w-[340px] rounded-3xl bg-white/90 p-5 text-center text-[#123247] shadow-xl backdrop-blur" data-testid="water-pet-rest" style={{ fontFamily: "Outfit, system-ui, sans-serif" }}>
    <div className="mx-auto grid h-16 w-40 place-items-center opacity-60"><PetAnimal id={state.petId} size={120} still faded={1} /></div>
    <p className="mt-2 text-[19px] font-semibold">{state.name} is resting now</p>
    <p className="mt-1 text-[14.5px] leading-snug text-[#48677a]">Three days went by without enough water. Thank you for the time together.</p>
    <button type="button" onClick={onChoose} className="mt-4 h-12 w-full rounded-2xl bg-[#123247] text-[16px] font-semibold text-white active:scale-[.98]">Adopt a new pet</button>
  </div>;
}
