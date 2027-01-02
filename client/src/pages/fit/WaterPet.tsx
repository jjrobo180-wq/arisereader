// Water's ocean and the pet that lives in it (the owner, Jan 1–2, 2027: "Allow the user to play with the fish and move
// it touch and make waves with the water ... the user can name their fish, pet it, give it toys and take it swimming
// make the ocean bigger and allow the fish to go and swim all over the place"). The rules (health, missed days, death
// on the 3rd missed day in a row, animals and toys opened by streaks, petting, where it may swim) are in
// shared/waterPet.ts; this file draws them:
//  - Ocean: the water up to today's level, with a surface that really moves (touch it and it waves), light lines,
//    bubbles, and the animal swimming all over the water on its own. Tap the water for ripples (the animal comes to
//    look), drag a finger through it for waves, drag the animal to move it (it swims off when let go), tap it to pet it
//    (hearts and a happy wiggle), and drop a toy in for it to chase.
//  - With WebGL (nearly every phone) WaterScene.ts draws it all in 3D: real water with caustics and light rays, the
//    animal as a 3D model swimming with its own motion (Quaternius, CC0, client/src/assets/water-pets/LICENSE), 3D toys,
//    bubbles and splashes. Without WebGL the flat water below is drawn instead, with stills of the same animals.
//  - PetSheet: name it, pet count, toys, take it swimming, and pick another animal (locked ones show the streak).
// With Reduce Motion on, nothing moves by itself: the animal rests until it's moved, and the surface stays still.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Lock, Pencil, Waves } from "lucide-react";
import {
  PETS, PET_BY_ID, TOYS, TOY_BY_ID, adoptPet, cleanPetState, loveLine, nextUnlock, petRoom, petThePet, petHealth, petsToday, renamePet,
  settlePet, swapPet, unlockedPets, unlockedToys, wanderTarget, clampPoint,
  type Box, type PetDef, type PetHealth, type PetId, type PetState, type ToyId,
} from "@shared/waterPet";
import { assumedBarRoom } from "@shared/waterTide";
// The fish and the toys are pictures of the same 3D fish and toys the water draws (WaterScene.renderStill), so the
// buttons and the pet sheet match what swims; the dolphin, manta and whale are stills of their models.
import fishPng from "./waterArt/fish.png";
import tropicalPng from "./waterArt/tropical.png";
import snapperPng from "./waterArt/snapper.png";
import dolphinPng from "@/assets/water-pets/dolphin.png";
import mantaPng from "@/assets/water-pets/manta.png";
import sharkPng from "./waterArt/shark.png";
import whalePng from "@/assets/water-pets/whale.png";
import ballPng from "./waterArt/toy-ball.png";
import bubblesPng from "./waterArt/toy-bubbles.png";
import ringPng from "./waterArt/toy-ring.png";
import duckPng from "./waterArt/toy-duck.png";
import type { SceneFrame, ScenePet, SceneToy, WaterScene } from "./WaterScene";
import { facing, followSwimmer, newSwimmer, shimmy, startle, stepSwimmer, type SwimGoal } from "./fishSwim";

const PET_KEY = "arise-water-pet-v1";

/** Each animal's and toy's picture (PetDef.art / ToyDef.art): stills of the same 3D animals and toys the water draws. */
export const ART: Record<string, string> = {
  fish: fishPng, tropical: tropicalPng, snapper: snapperPng, dolphin: dolphinPng, manta: mantaPng, shark: sharkPng, whale: whalePng,
  "toy-ball": ballPng, "toy-bubbles": bubblesPng, "toy-ring": ringPng, "toy-duck": duckPng,
};

/** The phone's system letters (the owner, Jan 2, 2027: "the font is horrible"). */
export const WATER_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", Inter, system-ui, sans-serif';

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
    rename: (name: string) => state && save(renamePet(state, name)),
    pet: () => state && save(petThePet(state, today)),
  };
}

/* ───────────────────────── room for the hub's menu bar ───────────────────────── */

/** The bar at the bottom of a hub (any look's), the same test as News and the podcast feed use. */
const BAR = '[data-phone-bar], nav[data-duo-chrome][data-testid$="tab-bar"]';
/** How far from the bottom of the screen the hub's menu bar reaches, so buttons and sheets sit above it (0 with no
 *  bar). Also the space from the Water screen's top to the bottom of the screen.
 *  Jan 2, 2027 (the owner: the Settings sheet was "TOUCHING THE MENU"): every matching bar is looked at and the one
 *  really on screen counts (the first match could be a hidden one), it's measured again every moment (the bar can
 *  slide in after Water opens), and on a phone-size screen where no bar is found yet, room for the hub's usual floating
 *  bar is kept anyway. */
export function useBarRoom(box: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState({ bar: 0, height: 0 });
  const measure = useCallback(() => {
    let barRoom = 0, found = false;
    document.querySelectorAll<HTMLElement>(BAR).forEach((bar) => {
      const cs = getComputedStyle(bar);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0 || !bar.getClientRects().length) return;
      const r = bar.getBoundingClientRect();
      if (r.height < 20 || r.top >= window.innerHeight || r.bottom <= 0) return;
      found = true;
      barRoom = Math.max(barRoom, Math.round(window.innerHeight - r.top));
    });
    if (!found && window.innerWidth < 768 && document.querySelector("[data-duo-chrome]")) barRoom = assumedBarRoom(safeBottom());
    const top = box.current ? Math.max(0, box.current.getBoundingClientRect().top + window.scrollY) : 0;
    const height = Math.max(560, Math.round(window.innerHeight - top));
    setRoom((r) => (r.bar === barRoom && r.height === height ? r : { bar: barRoom, height }));
  }, [box]);
  useLayoutEffect(() => {
    measure();
    const again = window.setInterval(measure, 600);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.clearInterval(again); window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, [measure]);
  return room;
}

/** The bottom safe area (the home indicator), in points. */
function safeBottom(): number {
  try {
    const el = document.createElement("div");
    el.style.cssText = "position:fixed;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none;height:env(safe-area-inset-bottom, 0px)";
    document.body.appendChild(el);
    const h = el.getBoundingClientRect().height || 0;
    el.remove();
    return h;
  } catch { return 0; }
}

export function useReducedMotion(): boolean {
  const [on, setOn] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const f = () => setOn(!!mq?.matches);
    mq?.addEventListener?.("change", f);
    return () => mq?.removeEventListener?.("change", f);
  }, []);
  return on;
}

/* ───────────────────────── the water ───────────────────────── */

// While Water is open: no scroll bars anywhere (the owner: "get rid of the scroll line on the right of the screen").
export const WATER_CSS = `
html,body{scrollbar-width:none!important;overscroll-behavior:none}
html::-webkit-scrollbar,body::-webkit-scrollbar,.wp-noscroll::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
.wp-noscroll{scrollbar-width:none}
@keyframes wpRise{from{transform:translateY(0);opacity:0}10%{opacity:1}to{transform:translateY(-70vh);opacity:0}}
@keyframes wpRing{from{transform:translate(-50%,-50%) scale(.15);opacity:.95}to{transform:translate(-50%,-50%) scale(1);opacity:0}}
@keyframes wpHeart{0%{transform:translate(-50%,-50%) scale(.4);opacity:0}15%{opacity:1;transform:translate(-50%,-60%) scale(1.05)}100%{transform:translate(calc(-50% + var(--dx)),-260%) scale(.9);opacity:0}}
@keyframes wpSwish{from{transform:rotate(-3deg) scaleX(.97)}to{transform:rotate(3deg) scaleX(1.02)}}
@keyframes wpPulse{0%,100%{transform:scale(1,1)}45%{transform:scale(1.05,.9)}}
@keyframes wpScuttle{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes wpCaust{0%{transform:translate(0,0)}50%{transform:translate(-2%,1%)}100%{transform:translate(0,0)}}
@keyframes wpIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.wp-in{animation:wpIn .22s ease-out}
@media (prefers-reduced-motion: reduce){.wp-move,.wp-move *{animation:none!important;transition:none!important}}
`;

/** The water's colors, surface to depth, by day and by night. */
const DAY = { stops: ["#8fd4ea", "#4fb0d8", "#2a87bb", "#1a6a9c"], back: "#b6e4f3" };
const NIGHT = { stops: ["#3c8fb8", "#25729f", "#175579", "#0c3554"], back: "#4f9ec4" };
const COLS = 44;
/** Points along the surface sent to the 3D water (WaterScene's SURF_N). */
const SCENE_N = 64;

type Ripple = { id: number; x: number; y: number; big: boolean };
type Heart = { id: number; x: number; y: number; dx: number; delay: number };
type Drag = { kind: "pet" | "toy" | "water"; id: number; dx: number; dy: number; sx: number; sy: number; t0: number; moved: boolean; hist: { x: number; y: number; t: number }[]; lastRipple: number };

/** The whole ocean: water to `level` (0–1 of the screen), its moving surface, and the animal (and a toy) in it.
 *  `avoidBottom` keeps the animal above the buttons; `avoidTop` keeps it below the surface by that much at least. */
export function Ocean({ level, pet, health, name, toy, swim, avoidBottom, avoidTop = 0, night, reduced, buzz, onPet, pour = 0 }: {
  level: number; pet: PetDef | null; health: PetHealth | null; name: string; toy: ToyId | null; swim: boolean;
  avoidBottom: number; avoidTop?: number; night: boolean; reduced: boolean;
  /** Goes up by one with each pour: the water splashes where it lands. */
  pour?: number;
  buzz: (kind: "selection" | "light" | "medium" | "success") => void; onPet: () => void;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const fizz = useRef<HTMLDivElement | null>(null);
  const surf = useRef<SVGSVGElement | null>(null);
  const front = useRef<SVGPathElement | null>(null);
  const back = useRef<SVGPathElement | null>(null);
  const edge = useRef<SVGPathElement | null>(null);
  const petEl = useRef<HTMLDivElement | null>(null);
  const petTurn = useRef<HTMLDivElement | null>(null);
  const petImg = useRef<HTMLImageElement | null>(null);
  const toyEl = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const scene = useRef<WaterScene | null>(null);
  const [gl, setGl] = useState(false);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const nextId = useRef(1);
  const colors = night ? NIGHT : DAY;

  const petSize = pet ? Math.round(104 * pet.size * (swim ? 1.2 : 1)) : 0;
  const slow = health?.status === "weak" ? 2.4 : health?.status === "thirsty" ? 1.5 : 1;
  const live = useRef({ level, pet, toy, swim, avoidBottom, avoidTop, reduced, petSize, slow, weak: health?.status === "weak", thirsty: health?.status === "thirsty", night, buzz, onPet });
  live.current = { level, pet, toy, swim, avoidBottom, avoidTop, reduced, petSize, slow, weak: health?.status === "weak", thirsty: health?.status === "thirsty", night, buzz, onPet };

  const w = useRef({
    W: 390, H: 844, level: level, surfaceY: 0, t: 0,
    c: new Float32Array(COLS), v: new Float32Array(COLS), d: new Float32Array(COLS), acc: 0,
    p: { x: -1, y: -1, tx: 0, ty: 0, vx: 0, vy: 0, face: -1 as -1 | 1, tilt: 0, rest: 0, glide: 0, curious: 0, cool: 0, scared: 0, lookX: 0, lookY: 0 },
    // the swimming model (fishSwim.ts): heading, tail beat, glides, turns
    sw: newSwimmer(0, 0),
    goal: { x: 0, y: 0, urgency: 0, hover: false } as SwimGoal,
    toy: { id: null as ToyId | null, x: 0, y: 0, vx: 0, vy: 0, inWater: false, spin: 0, rot: 0, tilt: 0 },
    drag: null as Drag | null,
    petSpeed: 0,
    surf: new Float32Array(SCENE_N), back: new Float32Array(SCENE_N),
    // one frame description, filled in place every frame (nothing new is made while the water moves)
    frame: null as SceneFrame | null,
    petFrame: { model: "", x: 0, y: 0, length: 100, yaw: 0, pitch: 0, roll: 0, phase: 0, amp: 0, freq: 1, bend: 0, fin: 0, scull: 1, speed: 0, dragging: false, weak: 0 } as ScenePet,
    toyFrame: { id: "", x: 0, y: 0, rot: 0, tilt: 0 } as SceneToy,
  });
  /** The surface's height at x (points), from this frame's surface. */
  const surfAt = (x: number) => {
    const s = w.current, f = Math.max(0, Math.min(1, x / Math.max(1, s.W))) * (SCENE_N - 1), i = Math.floor(f), t = f - i;
    return s.surf[i] * (1 - t) + s.surf[Math.min(SCENE_N - 1, i + 1)] * t;
  };

  /** A wave in the surface at x (points), strength about 0–3. */
  const splash = useCallback((x: number, strength: number) => {
    const s = w.current, i0 = (x / Math.max(1, s.W)) * (COLS - 1);
    for (let i = 0; i < COLS; i++) { const d = i - i0; s.v[i] += strength * 1.6 * Math.exp(-(d * d) / 8); }
  }, []);
  const ripple = useCallback((x: number, y: number, big = false) => {
    if (live.current.reduced) return;
    if (scene.current) { scene.current.ripple(x, y, big ? 1.1 : 0.7); return; }
    const id = nextId.current++;
    setRipples((r) => [...r.slice(-8), { id, x, y, big }]);
    window.setTimeout(() => setRipples((r) => r.filter((q) => q.id !== id)), 1100);
  }, []);
  const love = useCallback((x: number, y: number) => {
    const base = nextId.current; nextId.current += 3;
    const list = [0, 1, 2].map((i) => ({ id: base + i, x: x + (i - 1) * 14, y, dx: (i - 1) * 22 + (Math.random() * 10 - 5), delay: i * 90 }));
    setHearts((h) => [...h.slice(-9), ...list]);
    window.setTimeout(() => setHearts((h) => h.filter((q) => q.id < base || q.id > base + 2)), 1500);
  }, []);

  // A toy dropped in falls in from above the surface (bubbles start at the bottom); put away, it's gone.
  useEffect(() => {
    const s = w.current;
    s.toy.id = toy;
    if (!toy) return;
    const def = TOY_BY_ID[toy];
    // dropped in to one side, clear of the line under the number
    s.toy.x = s.W * (Math.random() < 0.5 ? 0.12 + Math.random() * 0.12 : 0.76 + Math.random() * 0.12);
    s.toy.vx = 0; s.toy.spin = 0; s.toy.rot = 0;
    if (def.moves === "rise") { s.toy.y = s.H - live.current.avoidBottom - 30; s.toy.vy = -40; s.toy.inWater = true; }
    else { s.toy.y = Math.max(20, s.surfaceY - 70); s.toy.vy = 60; s.toy.inWater = false; }
  }, [toy]);

  // The 3D water, loaded only now (three.js is a big download), when this phone has WebGL. If anything goes wrong the
  // flat water stays.
  useEffect(() => {
    let gone = false;
    let made: WaterScene | null = null;
    const el = canvas.current;
    if (!el) return;
    let ok = false;
    try { ok = !!document.createElement("canvas").getContext("webgl2"); } catch { ok = false; }
    if (!ok) return;
    import("./WaterScene").then(({ WaterScene }) => {
      if (gone) return;
      try { made = new WaterScene(el); scene.current = made; setGl(true); } catch { made = null; }
    }).catch(() => { /* the flat water stays */ });
    const lost = (e: Event) => { e.preventDefault(); scene.current = null; setGl(false); };
    el.addEventListener("webglcontextlost", lost);
    return () => { gone = true; el.removeEventListener("webglcontextlost", lost); scene.current = null; made?.dispose(); };
  }, []);

  // Each pour lands with a splash in the middle of the water.
  const firstPour = useRef(pour);
  useEffect(() => {
    if (pour === firstPour.current) return;
    const s = w.current;
    const x = s.W * (0.42 + Math.random() * 0.16);
    splash(x, 3.2);
    if (!live.current.reduced) scene.current?.splash(x, 1);
  }, [pour, splash]);

  // A new animal starts in the middle of its water.
  useEffect(() => { w.current.p.x = -1; }, [pet?.id]);
  // Reduce Motion: the animal stops where it is.
  useEffect(() => { if (reduced) { const sw = w.current.sw; sw.speed = 0; sw.amp = 0.01; } }, [reduced]);

  useEffect(() => {
    let raf = 0, last = performance.now(), lastDraw = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // at most 60 frames a second (a 120 Hz iPhone would otherwise draw twice as often, for the same look)
      if (now - lastDraw < 15.5) return;
      lastDraw = now;
      const el = box.current; if (!el) return;
      const L = live.current, s = w.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
      s.W = el.clientWidth || 390; s.H = el.clientHeight || 844;
      s.t += dt;
      // the level eases to today's
      s.level += (L.level - s.level) * (L.reduced ? 1 : Math.min(1, dt * 2.2));
      const surfaceY = s.surfaceY = s.H * (1 - s.level);
      if (body.current) body.current.style.transform = `translate3d(0,${(surfaceY + 34).toFixed(1)}px,0)`;
      if (fizz.current) fizz.current.style.clipPath = `inset(${(surfaceY + 14).toFixed(0)}px 0 0 0)`;

      // the surface: slow swells plus the waves a finger makes
      const amp = L.reduced ? 0 : 1;
      // fixed 1/60 s steps, so the waves behave the same at any frame rate
      s.acc = Math.min(s.acc + dt, 4 / 60);
      while (s.acc >= 1 / 60) {
        s.acc -= 1 / 60;
        for (let i = 0; i < COLS; i++) s.v[i] += -0.045 * s.c[i] - 0.05 * s.v[i];
        for (let i = 0; i < COLS; i++) s.d[i] = ((i > 0 ? s.c[i - 1] : s.c[i]) + (i < COLS - 1 ? s.c[i + 1] : s.c[i]) - 2 * s.c[i]) * 0.18;
        for (let i = 0; i < COLS; i++) { s.v[i] += s.d[i]; s.c[i] = Math.max(-22, Math.min(22, s.c[i] + s.v[i])); }
      }
      // the surface at SCENE_N points (the 3D water draws it, and the toy floats on it)
      for (let k = 0; k < SCENE_N; k++) {
        const i = (k / (SCENE_N - 1)) * (COLS - 1), i0 = Math.floor(i), fr = i - i0;
        const c = s.c[i0] * (1 - fr) + s.c[Math.min(COLS - 1, i0 + 1)] * fr;
        s.surf[k] = surfaceY + amp * (3.2 * Math.sin(i * 0.3 + s.t * 1.25) + 2 * Math.sin(i * 0.12 - s.t * 0.7) + 0.7 * Math.sin(i * 0.85 + s.t * 2.1)) + c;
        s.back[k] = surfaceY - 7 + amp * (3.6 * Math.sin(i * 0.22 - s.t * 0.9 + 1.7) + 1.6 * Math.sin(i * 0.5 + s.t * 0.6)) + c * 0.6;
      }
      if (front.current && back.current && edge.current && surf.current && !scene.current) {
        surf.current.style.transform = `translate3d(0,${(surfaceY - 40).toFixed(1)}px,0)`;
        let f = "", b = "";
        for (let i = 0; i < COLS; i++) {
          const y = 40 + amp * (3.2 * Math.sin(i * 0.3 + s.t * 1.25) + 2 * Math.sin(i * 0.12 - s.t * 0.7)) + s.c[i];
          const yb = 33 + amp * (3.6 * Math.sin(i * 0.22 - s.t * 0.9 + 1.7) + 1.6 * Math.sin(i * 0.5 + s.t * 0.6)) + s.c[i] * 0.6;
          f += `${i ? "L" : "M"}${i} ${y.toFixed(2)}`; b += `${i ? "L" : "M"}${i} ${yb.toFixed(2)}`;
        }
        edge.current.setAttribute("d", f);
        front.current.setAttribute("d", `${f}L${COLS - 1} 80L0 80Z`);
        back.current.setAttribute("d", `${b}L${COLS - 1} 80L0 80Z`);
      }

      // where the animal may go: all the water, below the surface and above the buttons
      const pet = L.pet, p = s.p, sw = s.sw, goal = s.goal;
      const waterBox: Box = { left: 6, top: Math.max(surfaceY + 16, L.avoidTop), right: s.W - 6, bottom: s.H - L.avoidBottom - 6 };
      const length = L.petSize * 1.55;
      if (pet && petEl.current && petTurn.current) {
        const size = L.petSize, ph = size * 0.8;
        const roomBox = L.weak ? { ...waterBox, top: waterBox.top + (waterBox.bottom - waterBox.top) * 0.45 } : waterBox;
        // the whole fish stays on screen (the 3D fish is longer than the flat picture)
        const room = petRoom(roomBox, scene.current ? length * 0.92 : size * 0.9, ph * 0.9);
        const drag = s.drag?.kind === "pet" ? s.drag : null;
        if (p.x < 0) {
          p.x = (room.left + room.right) / 2; p.y = (room.top + room.bottom) / 2; p.tx = p.x; p.ty = p.y; p.rest = 0.6;
          const face = sw.yaw >= 0 ? 1 : -1;
          Object.assign(sw, newSwimmer(p.x, p.y, face));
        }
        const cruise = pet.speed / L.slow;
        if (drag) {
          // held: it follows the finger (pointer move sets p.x, p.y) and beats its tail to get free
          followSwimmer(sw, p.x, p.y, length, dt, true);
        } else if (p.glide > 0) {
          // let go with a flick: it glides on, slowing, then swims off
          p.glide -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.pow(0.08, dt); p.vy *= Math.pow(0.08, dt);
          const c = clampPoint(p, room); if (c.x !== p.x) p.vx *= -0.5; if (c.y !== p.y) p.vy *= -0.5; p.x = c.x; p.y = c.y;
          followSwimmer(sw, p.x, p.y, length, dt, false);
          if (p.glide <= 0) p.rest = 0.2;
        } else if (L.reduced && p.curious <= 0) {
          const c = clampPoint(p, room); p.x = c.x; p.y = c.y; sw.x = p.x; sw.y = p.y;
        } else {
          // dart away from a fright, chase a toy, come to look at a ripple, or wander
          const t = s.toy;
          p.cool -= dt;
          let urgency = 0, hover = false;
          if (p.scared > 0) {
            p.scared -= dt; urgency = 1;
            if (p.scared <= 0) { p.tx = p.lookX; p.ty = p.lookY; p.curious = 2.2; p.rest = 0; }
          } else if (t.id && t.inWater && p.cool <= 0 && !(s.drag?.kind === "toy")) {
            // a floating toy is nosed from just below it
            const to = clampPoint({ x: t.x, y: t.y + (TOY_BY_ID[t.id].moves === "float" ? 30 : 0) }, room);
            p.tx = to.x; p.ty = to.y; p.rest = 0; urgency = 0.45;
            const reach = size * 0.42 + 26;
            if (Math.hypot(t.x - p.x, t.y - p.y) < reach || (Math.abs(t.x - p.x) < reach && Math.hypot(to.x - p.x, to.y - p.y) < size * 0.3 + 12)) {
              if (TOY_BY_ID[t.id].moves === "rise") { t.x = s.W * (0.15 + Math.random() * 0.7); t.y = s.H - L.avoidBottom - 30; L.buzz("selection"); }
              else { const dir = t.x >= p.x ? 1 : -1; t.vx += dir * (150 + Math.random() * 90); t.vy -= 50 + Math.random() * 40; t.spin += dir * (5 + Math.random() * 4); L.buzz("light"); }
              p.cool = 0.9;
              const away = wanderTarget(room, pet.moves, p); p.tx = away.x; p.ty = away.y;
            }
          } else if (p.rest > 0) {
            p.rest -= dt; hover = true;
            if (p.rest <= 0) { const to = wanderTarget(room, pet.moves, p); p.tx = to.x; p.ty = to.y; }
          }
          if (p.curious > 0) { p.curious -= dt; urgency = Math.max(urgency, 0.35); hover = true; }
          const to = clampPoint({ x: p.tx, y: p.ty }, room);
          goal.x = to.x; goal.y = to.y; goal.urgency = urgency; goal.hover = hover || p.curious > 0;
          sw.x = p.x; sw.y = p.y;
          stepSwimmer(sw, goal, cruise, length, dt, room);
          p.x = sw.x; p.y = sw.y;
          // there: hover a while, then on to somewhere new
          if (p.rest <= 0 && p.scared <= 0 && !(t.id && t.inWater && p.cool <= 0) && Math.hypot(to.x - p.x, to.y - p.y) < length * 0.3 && sw.speed < cruise * 0.5) {
            p.rest = 0.8 + Math.random() * 2.2; p.curious = 0;
          }
        }
        s.petSpeed = Math.hypot(sw.vx, sw.vy);
        // which way it faces, and its tilt, for the flat water (no WebGL)
        p.face = facing(sw);
        p.tilt = (-sw.pitch * 180 / Math.PI) * p.face + (L.weak ? 12 : 0);
        if (!scene.current) {
          petEl.current.style.transform = `translate3d(${(p.x - size / 2).toFixed(1)}px,${(p.y - ph / 2).toFixed(1)}px,0)`;
          petTurn.current.style.transform = `rotate(${p.tilt.toFixed(1)}deg) scaleX(${pet.faces === "left" && p.face === 1 ? -1 : 1})${drag ? " scale(1.08)" : ""}`;
        }
      }

      // the toy
      const t = s.toy;
      if (t.id && toyEl.current) {
        const def = TOY_BY_ID[t.id], half = 28;
        const bottom = s.H - L.avoidBottom - half;
        const here = surfAt(t.x);
        t.tilt = Math.atan((surfAt(t.x + 12) - surfAt(t.x - 12)) / 24);
        if (s.drag?.kind !== "toy") {
          if (def.moves === "rise") {
            t.vy = -46; t.x += Math.sin(s.t * 2 + t.y * 0.02) * 0.6; t.y += t.vy * dt;
            if (t.y < here + half) { splash(t.x, 0.5); t.x = s.W * (0.15 + Math.random() * 0.7); t.y = bottom; }
          } else {
            const wasIn = t.inWater; t.inWater = t.y > here - (def.moves === "float" ? 20 : 0);
            if (!wasIn && t.inWater) { splash(t.x, 1.6); ripple(t.x, here + 6, true); t.vy *= 0.3; }
            if (!t.inWater) t.vy += 900 * dt;
            else if (def.moves === "float") {
              // buoyancy: a beach ball is mostly air, so it rides high, bobbing on the waves
              const rideY = here - (t.id === "ball" ? 11 : 9);
              t.vy += (rideY - t.y) * 38 * dt; t.vy *= Math.pow(0.02, dt);
            } else { t.vy += 40 * dt; t.vy *= Math.pow(0.35, dt); }
            t.vx *= Math.pow(def.moves === "float" ? 0.5 : 0.3, dt);
            t.x += t.vx * dt; t.y += t.vy * dt;
            if (t.y > bottom) { t.y = bottom; t.vy = -Math.abs(t.vy) * 0.3; }
            // it drifts down the slope of a passing wave
            if (def.moves === "float" && t.inWater && !L.reduced) t.vx += Math.sin(t.tilt) * 60 * dt;
            // while the surface is up by the line under the number, a floating toy drifts to the side, where it's seen
            if (def.moves === "float" && t.inWater && here < L.avoidTop + 8) {
              const edge = Math.max(half + 4, s.W * 0.17 - half - 2);
              if (t.x > edge && t.x < s.W - edge) t.vx += (t.x < s.W / 2 ? -1 : 1) * 140 * dt;
            }
          }
          if (t.x < half) { t.x = half; t.vx = Math.abs(t.vx) * 0.7; }
          if (t.x > s.W - half) { t.x = s.W - half; t.vx = -Math.abs(t.vx) * 0.7; }
          // it rolls as it moves (radians: distance over radius), and a nudge sets it spinning
          const roll = def.moves === "float" ? t.vx / 24 : t.vx / 30;
          t.spin += (roll - t.spin) * Math.min(1, dt * (t.inWater ? 1.6 : 0.2));
          t.rot += t.spin * dt;
        }
        if (!scene.current) toyEl.current.style.transform = `translate3d(${(t.x - half).toFixed(1)}px,${(t.y - half).toFixed(1)}px,0) rotate(${((def.moves === "float" ? t.tilt : t.rot) * 57.3).toFixed(1)}deg)`;
      }

      // the 3D water draws the same surface, animal and toy
      const sc = scene.current;
      if (sc) {
        const f = s.frame ?? (s.frame = { W: 0, H: 0, surf: s.surf, back: s.back, night: false, reduced: false, pet: null, toy: null });
        f.W = s.W; f.H = s.H; f.night = L.night; f.reduced = L.reduced;
        if (L.pet && p.x >= 0) {
          const pf = s.petFrame;
          pf.model = L.pet.model; pf.x = p.x; pf.y = p.y; pf.length = length;
          pf.yaw = sw.yaw; pf.pitch = sw.pitch - (L.weak ? 0.2 : 0); pf.roll = sw.roll; pf.phase = sw.phase; pf.amp = sw.amp; pf.freq = sw.freq;
          pf.bend = sw.bend; pf.fin = sw.fin; pf.scull = sw.scull; pf.speed = s.petSpeed;
          pf.dragging = s.drag?.kind === "pet"; pf.weak = L.weak ? 1 : L.thirsty ? 0.4 : 0;
          f.pet = pf;
        } else f.pet = null;
        if (t.id) {
          const tf = s.toyFrame;
          tf.id = t.id; tf.x = t.x; tf.y = t.y; tf.rot = t.rot; tf.tilt = t.tilt;
          f.toy = tf;
        } else f.toy = null;
        try { sc.frame(f, dt); } catch { scene.current = null; setGl(false); }
      }
    };
    const startLoop = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stopLoop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    // nothing is drawn while the app is in the background or the screen is off
    const vis = () => (document.hidden ? stopLoop() : startLoop());
    document.addEventListener("visibilitychange", vis);
    startLoop();
    return () => { document.removeEventListener("visibilitychange", vis); stopLoop(); };
  }, [ripple, splash]);

  /* ─── touch ─── */
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (w.current.drag) return;
    const s = w.current, q = at(e), L = live.current;
    const t = s.toy, p = s.p;
    const base = { id: e.pointerId, sx: q.x, sy: q.y, t0: performance.now(), moved: false, hist: [{ ...q, t: performance.now() }], lastRipple: 0 };
    if (t.id && Math.hypot(q.x - t.x, q.y - t.y) < 38) {
      s.drag = { kind: "toy", dx: t.x - q.x, dy: t.y - q.y, ...base };
      L.buzz("selection");
    } else if (L.pet && p.x >= 0 && Math.abs(q.x - p.x) < L.petSize * 0.5 + 8 && Math.abs(q.y - p.y) < L.petSize * 0.42 + 8) {
      s.drag = { kind: "pet", dx: p.x - q.x, dy: p.y - q.y, ...base };
      p.glide = 0; p.vx = 0; p.vy = 0;
    } else if (q.y > s.surfaceY - 24) {
      s.drag = { kind: "water", dx: 0, dy: 0, ...base };
      splash(q.x, q.y < s.surfaceY + 70 ? 2.4 : 1.1);
      ripple(q.x, Math.max(q.y, s.surfaceY + 4), q.y < s.surfaceY + 70);
      L.buzz("selection");
      if (L.pet && p.x >= 0) {
        const away = Math.hypot(q.x - p.x, q.y - p.y);
        if (away < L.petSize * 1.25 && !L.reduced) {
          // a tap right next to it: it darts away, then calms and comes back to look
          const dx = p.x - q.x, dy = p.y - q.y, n = Math.max(1, Math.hypot(dx, dy)), reach = 150 + Math.random() * 60;
          p.tx = p.x + (dx / n) * reach; p.ty = p.y + (dy / n) * reach * 0.6;
          if (p.tx < 40 || p.tx > s.W - 40) p.tx = p.x - (dx / n) * reach;
          p.scared = 0.9; p.lookX = q.x; p.lookY = q.y; p.rest = 0; p.glide = 0; p.curious = 0;
          startle(s.sw);
        } else if (!s.toy.id) {
          // it comes to look
          p.tx = q.x; p.ty = q.y; p.rest = 0; p.curious = 2.2; p.glide = 0;
        }
      }
    } else return;
    try { box.current?.setPointerCapture(e.pointerId); } catch { /* fine */ }
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = w.current, d = s.drag; if (!d || d.id !== e.pointerId) return;
    const q = at(e), now = performance.now();
    if (Math.hypot(q.x - d.sx, q.y - d.sy) > 8) d.moved = true;
    d.hist.push({ ...q, t: now }); if (d.hist.length > 6) d.hist.shift();
    const waterTop = s.surfaceY + 10, bottom = s.H - live.current.avoidBottom;
    if (d.kind === "pet" && d.moved) {
      const nx = Math.min(s.W - 10, Math.max(10, q.x + d.dx)), ny = Math.min(bottom - 10, Math.max(waterTop, q.y + d.dy));
      s.p.vx = (nx - s.p.x) / 0.016; s.p.vy = (ny - s.p.y) / 0.016; s.p.vx *= 0.25; s.p.vy *= 0.25;
      s.p.x = nx; s.p.y = ny;
      if (now - d.lastRipple > 140) { d.lastRipple = now; if (Math.abs(ny - s.surfaceY) < 60) splash(nx, 0.6); }
    } else if (d.kind === "toy") {
      s.toy.x = Math.min(s.W - 28, Math.max(28, q.x + d.dx)); s.toy.y = Math.min(bottom - 28, Math.max(s.surfaceY - 120, q.y + d.dy));
    } else if (d.kind === "water" && now - d.lastRipple > 90) {
      d.lastRipple = now;
      splash(q.x, q.y < s.surfaceY + 90 ? 1.4 : 0.5);
      ripple(q.x, Math.max(q.y, s.surfaceY + 4));
    }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = w.current, d = s.drag; if (!d || d.id !== e.pointerId) return;
    s.drag = null;
    const h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000);
    const fx = Math.max(-900, Math.min(900, (b.x - a.x) / dt)), fy = Math.max(-900, Math.min(900, (b.y - a.y) / dt));
    const L = live.current;
    if (d.kind === "pet") {
      if (!d.moved && performance.now() - d.t0 < 450) {
        // a pet: hearts, a happy wiggle and a buzz
        love(s.p.x, s.p.y - L.petSize * 0.35);
        L.buzz("success");
        L.onPet();
        scene.current?.wiggle();
        shimmy(s.sw);
        petImg.current?.animate?.([
          { transform: "rotate(0) scale(1)" }, { transform: "rotate(-9deg) scale(1.1,.94)" }, { transform: "rotate(8deg) scale(.96,1.08)" },
          { transform: "rotate(-5deg) scale(1.05,.97)" }, { transform: "rotate(0) scale(1)" },
        ], { duration: 650, easing: "ease-out" });
        s.p.rest = 0.9;
      } else {
        s.p.vx = fx * 0.7; s.p.vy = fy * 0.7; s.p.glide = Math.hypot(fx, fy) > 120 ? 0.9 : 0; s.p.rest = 0.5;
        L.buzz("light");
      }
    } else if (d.kind === "toy") {
      s.toy.vx = fx * 0.8; s.toy.vy = fy * 0.8; s.toy.inWater = s.toy.y > s.surfaceY; s.toy.spin += fx / 60;
      if (s.toy.y < s.surfaceY - 90 && fy < -300) L.buzz("light");
    }
  };

  const toyDef = toy ? TOY_BY_ID[toy] : null;
  const faded = health?.status === "weak" ? 0.6 : health?.status === "thirsty" ? 0.3 : 0;
  const sway = pet?.moves === "drift" ? "wpPulse 1.7s ease-in-out infinite" : pet?.moves === "walk" ? "wpScuttle .32s ease-in-out infinite alternate" : `wpSwish ${(1.05 * slow).toFixed(2)}s ease-in-out infinite alternate`;

  return <div ref={box} className="absolute inset-0 wp-move" data-testid="water-ocean"
    style={{ touchAction: "none", zIndex: 2, WebkitUserSelect: "none", userSelect: "none" }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    {/* the 3D water (WaterScene.ts); while it's on, the flat water below is hidden */}
    <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ display: gl ? "block" : "none" }} data-testid="water-gl" />
    {/* the water body (moved to the level each frame) */}
    <div ref={body} aria-hidden className="pointer-events-none absolute inset-x-0 top-0" style={{ height: "100%", willChange: "transform", display: gl ? "none" : undefined }}>
      <div className="absolute inset-x-0 top-0" style={{ height: "calc(100% + 40px)", background: `linear-gradient(180deg, ${colors.stops[0]} 0px, ${colors.stops[1]} 140px, ${colors.stops[2]} 55%, ${colors.stops[3]} 100%)` }} />
      {/* thin moving light lines, strongest near the surface, fading in below it */}
      <div className="absolute inset-x-0 top-0 h-[75%]" style={{ WebkitMaskImage: "linear-gradient(180deg,transparent 0,#000 70px,rgba(0,0,0,.5) 45%,transparent 95%)", maskImage: "linear-gradient(180deg,transparent 0,#000 70px,rgba(0,0,0,.5) 45%,transparent 95%)" }}>
        <svg className="absolute inset-0 h-full w-full" style={{ mixBlendMode: "overlay", opacity: 0.34, animation: "wpCaust 14s ease-in-out infinite" }}>
          <filter id="wpCaustics" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.022 0.04" numOctaves="2" seed="5">
              {!reduced && <animate attributeName="baseFrequency" dur="14s" values="0.022 0.04;0.025 0.036;0.022 0.04" repeatCount="indefinite" />}
            </feTurbulence>
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 0 0 0 0" />
            <feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 0 .9 0 0 0 0 .7 0 0 0 0" /></feComponentTransfer>
            <feGaussianBlur stdDeviation="0.6" />
          </filter>
          <rect width="100%" height="100%" filter="url(#wpCaustics)" />
        </svg>
        <div className="absolute inset-0" style={{ background: "linear-gradient(104deg, rgba(255,255,255,0) 14%, rgba(255,255,255,.12) 20%, rgba(255,255,255,0) 29%, rgba(255,255,255,0) 56%, rgba(255,255,255,.07) 62%, rgba(255,255,255,0) 70%)", mixBlendMode: "screen" }} />
      </div>
    </div>
    {/* bubbles rising from the bottom, only under the surface */}
    <div ref={fizz} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ display: gl ? "none" : undefined }}>
      {[[10, 9, 7], [82, 12, 6], [44, 8, 4], [66, 15, 8], [26, 11, 5], [92, 10, 4]].map(([x, s, r], i) => (
        <span key={i} className="absolute rounded-full border border-white/60" style={{ left: `${x}%`, bottom: 30, width: r, height: r, background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,.75) 0 18%, rgba(255,255,255,0) 45%)", animation: `wpRise ${s}s linear ${i * 1.6}s infinite` }} />
      ))}
    </div>
    {/* the surface: two swells and the bright edge, moving each frame */}
    <svg ref={surf} aria-hidden viewBox={`0 0 ${COLS - 1} 80`} preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-20 w-full" style={{ willChange: "transform", display: gl ? "none" : undefined }}>
      <path ref={back} fill={colors.back} opacity={0.75} />
      <path ref={front} fill={colors.stops[0]} />
      <path ref={edge} fill="none" stroke="rgba(255,255,255,.95)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" />
    </svg>

    {ripples.map((r) => <span key={r.id} aria-hidden className="pointer-events-none absolute" style={{ left: r.x, top: r.y }}>
      <span className="absolute rounded-[50%] border-2 border-white/85" style={{ width: r.big ? 150 : 110, height: r.big ? 42 : 34, animation: "wpRing 1s ease-out forwards" }} />
      <span className="absolute rounded-[50%] border border-white/70" style={{ width: r.big ? 150 : 110, height: r.big ? 42 : 34, animation: "wpRing 1s ease-out .16s forwards", opacity: 0 }} />
    </span>)}

    {toyDef && <div ref={toyEl} aria-label={`${toyDef.name} in the water`} role="img" className="pointer-events-none absolute left-0 top-0 h-14 w-14" style={{ willChange: "transform", zIndex: 3, opacity: gl ? 0 : 1 }}>
      <img src={ART[toyDef.art]} alt="" draggable={false} className="h-full w-full" style={{ filter: "drop-shadow(0 6px 8px rgba(0,30,60,.25))" }} />
    </div>}

    {pet && <div ref={petEl} data-testid="water-pet" role="img" aria-label={`${name}, your ${pet.species.toLowerCase()}`} className="pointer-events-none absolute left-0 top-0" style={{ width: petSize, height: petSize * 0.8, willChange: "transform", zIndex: 4, opacity: gl ? 0 : 1 }}>
      <div ref={petTurn} className="h-full w-full" style={{ transformOrigin: "50% 50%" }}>
        <div className="h-full w-full" style={{ animation: reduced ? undefined : sway, transformOrigin: "55% 50%" }}>
          <img ref={petImg} src={ART[pet.art]} alt="" draggable={false} className="h-full w-full object-contain"
            style={{ rotate: pet.turn ? `${pet.turn}deg` : undefined, filter: `drop-shadow(0 10px 12px rgba(0,30,60,.22))${faded ? ` saturate(${1 - faded}) brightness(${1 + faded * 0.12})` : ""}` }} />
        </div>
      </div>
    </div>}

    {hearts.map((h) => <svg key={h.id} aria-hidden viewBox="0 0 24 22" width="30" height="28" className="pointer-events-none absolute" style={{ left: h.x, top: h.y, zIndex: 5, ["--dx" as string]: `${h.dx}px`, animation: `wpHeart 1.3s ease-out ${h.delay}ms forwards`, opacity: 0 }}>
      <path d="M12 21s-8.5-5.3-10.6-10.2C-.2 7 2.1 2 6.6 2 9 2 10.9 3.4 12 5.3 13.1 3.4 15 2 17.4 2c4.5 0 6.8 5 5.2 8.8C20.5 15.7 12 21 12 21z" fill="#ff4f7b" stroke="#fff" strokeWidth="1.6" />
    </svg>)}
  </div>;
}

/* ───────────────────────── a picture of an animal or a toy ───────────────────────── */

export function PetPic({ id, size = 64, dim = false }: { id: PetId; size?: number; dim?: boolean }) {
  const pet = PET_BY_ID[id];
  return <img src={ART[pet.art]} alt={pet.species} width={size} height={size} draggable={false} className="object-contain"
    style={{ width: size, height: size, filter: dim ? "grayscale(1) opacity(.45)" : "drop-shadow(0 4px 6px rgba(0,30,60,.18))" }} />;
}

/* ───────────────────────── the pet sheet ───────────────────────── */

export function PetSheet({ state, health, today, best, onAdopt, onSwap, onRename, onToy, onSwim, ink, sub, line, accent }: {
  state: PetState | null; health: PetHealth | null; today: string; best: number;
  onAdopt: (id: PetId) => void; onSwap: (id: PetId) => void; onRename: (n: string) => void; onToy: (t: ToyId) => void; onSwim: () => void;
  ink: string; sub: string; line: string; accent: string;
}) {
  const open = useMemo(() => new Set(unlockedPets(best)), [best]);
  const toys = useMemo(() => new Set(unlockedToys(best)), [best]);
  const next = nextUnlock(best);
  const alive = !!state && !state.died;
  const [name, setName] = useState(alive ? state!.name : "");
  useEffect(() => { if (alive) setName(state!.name); }, [state?.petId]); // eslint-disable-line react-hooks/exhaustive-deps
  const pets = petsToday(state, today);
  return <div data-testid="water-pet-sheet">
    {alive && <>
      <div className="flex items-center gap-4">
        <div className="grid h-[92px] w-[92px] shrink-0 place-items-center rounded-[24px]" style={{ background: "linear-gradient(180deg,#d7f0f8,#8fd4ea)" }}><PetPic id={state!.petId} size={74} /></div>
        <div className="min-w-0 flex-1">
          <label className="flex items-center gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => onRename(name)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            maxLength={20} aria-label="Your pet's name" data-testid="water-pet-name" placeholder={PET_BY_ID[state!.petId].name}
            className="min-w-0 flex-1 rounded-none border-0 border-b-2 border-dashed bg-transparent p-0 pb-0.5 text-[24px] font-semibold tracking-[-0.02em] outline-none" style={{ color: ink, borderColor: line }} />
          <Pencil className="h-4 w-4 shrink-0" style={{ color: sub }} aria-hidden />
          </label>
          <p className="m-0 text-[14px]" style={{ color: sub }}>{PET_BY_ID[state!.petId].species}</p>
          <p className="m-0 mt-1 text-[14px] font-medium" style={{ color: health?.status === "weak" ? "#b4321f" : health?.status === "thirsty" ? "#9a5b00" : ink }}>
            {health?.line}{pets ? ` Petted ${pets} time${pets === 1 ? "" : "s"} today.` : ""}
          </p>
        </div>
      </div>
      <button type="button" onClick={onSwim} data-testid="water-pet-swim" className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold text-white active:scale-[.98]" style={{ background: accent }}>
        <Waves className="h-5 w-5" strokeWidth={2} />Take {state!.name} swimming
      </button>
      <p className="mb-2 mt-5 text-[13px] font-semibold" style={{ color: sub }}>Toys</p>
      <div className="grid grid-cols-4 gap-2">
        {TOYS.map((t) => {
          const on = toys.has(t.id);
          return <button key={t.id} type="button" disabled={!on} onClick={() => onToy(t.id)} data-testid={`water-toy-${t.id}`}
            className="relative flex flex-col items-center rounded-2xl py-2 active:scale-[.97]" style={{ background: line }}>
            <img src={ART[t.art]} alt="" draggable={false} className="h-11 w-11 object-contain" style={{ filter: on ? undefined : "grayscale(1) opacity(.4)" }} />
            <span className="mt-1 text-[12.5px] font-medium" style={{ color: on ? ink : sub }}>{on ? t.name : `${t.unlock} days`}</span>
            {!on && <Lock className="absolute right-2 top-2 h-3.5 w-3.5" style={{ color: sub }} aria-hidden />}
          </button>;
        })}
      </div>
    </>}
    <p className="mb-2 mt-5 text-[13px] font-semibold" style={{ color: sub }}>{alive ? "Animals" : "Choose a new pet"}</p>
    <div className="grid grid-cols-3 gap-2">
      {PETS.map((pet) => {
        const on = open.has(pet.id), mine = alive && state!.petId === pet.id;
        return <button key={pet.id} type="button" disabled={!on} aria-pressed={!!mine} data-testid={`water-pet-${pet.id}`}
          onClick={() => (alive ? onSwap(pet.id) : onAdopt(pet.id))}
          className="relative flex flex-col items-center rounded-2xl px-1 pb-2 pt-2 text-center active:scale-[.97]"
          style={{ background: mine ? "rgba(42,135,187,.14)" : line, boxShadow: mine ? `inset 0 0 0 2px ${accent}` : "none" }}>
          <PetPic id={pet.id} size={52} dim={!on} />
          <span className="mt-1 text-[13px] font-medium leading-tight" style={{ color: on ? ink : sub }}>{pet.species}</span>
          <span className="text-[11.5px]" style={{ color: sub }}>{on ? (mine ? "Swimming" : alive ? "Swap in" : "Adopt") : `${pet.unlock}-day streak`}</span>
          {!on && <Lock className="absolute right-2 top-2 h-3.5 w-3.5" style={{ color: sub }} aria-hidden />}
        </button>;
      })}
    </div>
    <p className="mb-0 mt-4 text-[13px] leading-snug" style={{ color: sub }}>
      It lives on the water you drink. Miss your goal and it gets weaker; three missed days in a row and it dies.
      {next ? ` Best streak ${best} day${best === 1 ? "" : "s"}; the ${next.species.toLowerCase()} opens at ${next.unlock}.` : ""}
    </p>
  </div>;
}

/** After a death: a quiet card, and a new animal to adopt. */
export function RestCard({ state, onChoose }: { state: PetState; onChoose: () => void }) {
  return <div className="pointer-events-auto mx-auto w-full max-w-[340px] rounded-[26px] bg-white/92 p-5 text-center text-[#123247] shadow-xl" data-testid="water-pet-rest">
    <div className="mx-auto grid place-items-center"><PetPic id={state.petId} size={64} dim /></div>
    <p className="m-0 mt-2 text-[19px] font-semibold">{state.name} is resting now</p>
    <p className="m-0 mt-1 text-[14.5px] leading-snug text-[#48677a]">Three days went by without enough water. Thank you for the time together.</p>
    <button type="button" onClick={onChoose} className="mt-4 h-12 w-full rounded-2xl bg-[#123247] text-[16px] font-semibold text-white active:scale-[.98]">Adopt a new pet</button>
  </div>;
}

export { loveLine };
