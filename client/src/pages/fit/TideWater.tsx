// Arise Water · Tide — flagship water tracker with 60fps multi-layer liquid physics,
// caustic light rays, splash droplets, native haptics, and Waterllama-style customization
// (10 color themes, 9 companion shapes, 10 drink hydration ratios, sound/haptics/reminders).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell, Check, ChevronDown, Droplets, Fish, History, Minus, Palette, Plus, SlidersHorizontal, Sparkles, Trash2, Undo2, Volume2, VolumeX, Waves, X,
} from "lucide-react";
import { dayKey, type FitData } from "@shared/fit";
import { bottleName, bottleSize, bottlesOf, bottlesToGo, mainBottle, type WaterBottle } from "@shared/waterBottles";
import {
  DRINK_TYPES,
  WATER_SHAPES,
  WATER_THEMES,
  cleanWaterLog,
  cleanWaterPrefs,
  drinkOf,
  effectiveMl,
  waterThemeOf,
  type DrinkId,
  type WaterLogEntry,
  type WaterPrefs,
  type WaterShapeId,
  type WaterThemeId,
} from "@shared/waterTide";
import { haptic as nativeHaptic } from "@/lib/haptics";
import { SHAPE_DEFS } from "./waterShapes";
import { PetSheet, RestCard, SwimmingPet, WATER_CSS, WaterScene, useBarRoom, useWaterPet } from "./WaterPet";
import { PETS, PET_BY_ID } from "@shared/waterPet";
import { fmtNum } from "./fitUi";
import { lockPageScroll } from "@/lib/scrollLock";
// Outfit ships inside the app, so the approved look's letters show even offline (the owner, Jan 1, 2027: "the font").
import outfitUrl from "@/assets/fonts/outfit-variable.ttf?url";

const PREFS_KEY = "arise-water-tide-prefs-v1";
/** The approved prototype's water (Soft and clear) for the default Ocean theme: surface to depth, and the two swells. */
const OCEAN_PALETTE = { stops: ["#8fd4ea", "#4fb0d8", "#2a87bb", "#1a6a9c"] as const, swell: "#a8def0", swell2: "#8fd4ea" };
const LOG_KEY = (day: string) => `arise-water-tide-log-v1:${day}`;

function loadPrefs(): WaterPrefs {
  try {
    return cleanWaterPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) || "null"));
  } catch {
    return cleanWaterPrefs(null);
  }
}
function savePrefs(p: WaterPrefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch { /* storage full / private mode */ }
}
function loadLog(day: string): WaterLogEntry[] {
  try {
    return cleanWaterLog(JSON.parse(localStorage.getItem(LOG_KEY(day)) || "[]"));
  } catch {
    return [];
  }
}
function saveLog(day: string, list: WaterLogEntry[]) {
  try {
    localStorage.setItem(LOG_KEY(day), JSON.stringify(list.slice(0, 40)));
  } catch { /* ignore */ }
}

/** Tactile feedback using native iOS Taptic Engine (via lib/haptics) with gentle vibration fallback on web. */
function feel(enabled: boolean, kind: "selection" | "light" | "medium" | "heavy" | "success") {
  if (!enabled) return;
  try {
    nativeHaptic(kind);
  } catch { /* noop */ }
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      const pattern = kind === "success" ? [14, 40, 24] : kind === "heavy" ? 20 : kind === "medium" ? 13 : kind === "light" ? 8 : 5;
      navigator.vibrate(pattern);
    }
  } catch { /* noop */ }
}

/** Soft synthesized water plop / chime using Web Audio API (no external audio files needed). */
function playPlop(enabled: boolean, celebrate = false) {
  if (!enabled) return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    if (celebrate) {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.28);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.58);
    } else {
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(390, now + 0.16);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }
    window.setTimeout(() => void ctx.close(), 700);
  } catch { /* audio blocked */ }
}

function formatTime(ms: number) {
  try {
    return new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

function useIsDark(): boolean {
  const [dark, setDark] = useState(() => {
    try {
      return document.documentElement.classList.contains("dark") || !!document.querySelector(".todo-night, .hub-night, [data-quiet-night]");
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const check = () => {
      const rootDark = document.documentElement.classList.contains("dark") ||
        document.body.classList.contains("dark") ||
        document.querySelector(".fit-dark") !== null;
      const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
      const bgDark = /^#(0|1|2)/.test(bg);
      const hubNight = !!document.querySelector(".todo-night, .hub-night, [data-quiet-night]");
      setDark(rootDark || bgDark || hubNight);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", check);
    return () => {
      obs.disconnect();
      mq?.removeEventListener?.("change", check);
    };
  }, []);
  return dark;
}

type DropletParticle = { x: number; y: number; vx: number; vy: number; r: number; life: number };
type BubbleParticle = { x: number; y: number; r: number; speed: number; wobble: number; alpha: number };
type SparkParticle = { x: number; y: number; r: number; phase: number; speed: number };

type SheetKind = "none" | "customize" | "history" | "bottles" | "pet";

export function TideWater({
  data,
  addMl,
  removeMl,
  setGoalMl,
  setBottles,
  openPicker,
  onClose,
  inline,
  say,
}: {
  data: FitData;
  addMl: (ml: number, label: string, drinkId: DrinkId) => void;
  removeMl: (ml: number) => void;
  setGoalMl: (g: number) => void;
  setBottles: (list: WaterBottle[], mainId?: string) => void;
  openPicker: () => void;
  onClose: () => void;
  inline?: boolean;
  say: (m: string) => void;
}) {
  const dark = useIsDark();
  const kg = data.profile.units === "kg";
  const today = dayKey();
  const ml = data.water[today] ?? 0;
  const goal = Math.max(500, data.profile.waterGoalMl || 2500);
  const mine = data.bottles?.list ?? [];
  const main = mainBottle(data.bottles);

  const [prefs, setPrefsState] = useState<WaterPrefs>(loadPrefs);
  const [activeDrink, setActiveDrink] = useState<DrinkId>("water");
  const [sheet, setSheet] = useState<SheetKind>("none");
  const [log, setLog] = useState<WaterLogEntry[]>(() => loadLog(today));
  const [pulse, setPulse] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // The pet that lives on the water you drink (WaterPet.tsx, shared/waterPet.ts), and room for the hub's menu bar.
  const pet = useWaterPet(data.water, goal, today);
  // A goldfish swims from the very first visit; the fish button changes it (the owner, Jan 1, 2027).
  useEffect(() => { if (!pet.state) pet.adopt("goldfish"); }, [pet.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const boxRef = useRef<HTMLDivElement | null>(null);
  const room = useBarRoom(boxRef);
  const lastBest = useRef<number | null>(null);
  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((m: string) => {
    setToast(m);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1750);
  }, []);

  const updatePrefs = useCallback((patch: Partial<WaterPrefs>) => {
    setPrefsState((prev) => {
      const next = cleanWaterPrefs({ ...prev, ...patch });
      savePrefs(next);
      return next;
    });
  }, []);

  // A new animal opened by the streak: a buzz and a note (shared/waterPet.ts nextUnlock).
  useEffect(() => {
    const best = pet.state?.best ?? null;
    if (best === null) return;
    const was = lastBest.current;
    lastBest.current = best;
    if (was === null || best <= was) return;
    const opened = PETS.filter((x) => x.unlock > was && x.unlock <= best);
    if (opened.length) { feel(prefs.haptics, "success"); showToast(`New pet unlocked: ${opened[opened.length - 1].species}`); }
  }, [pet.state?.best, prefs.haptics, showToast]);

  const theme = useMemo(() => waterThemeOf(prefs.themeId), [prefs.themeId]);
  const drink = useMemo(() => drinkOf(activeDrink), [activeDrink]);
  const ratio = Math.min(1.06, Math.max(0, ml / goal));
  const pct = Math.round((ml / goal) * 100);
  const goalHit = ml >= goal;
  const show = useCallback(
    (x: number) => (kg ? `${fmtNum(Math.round(x))} ml` : `${fmtNum(Math.round(x / 29.5735))} oz`),
    [kg],
  );
  const showShort = useCallback(
    (x: number) => (kg ? `${Math.round(x)}` : `${Math.round(x / 29.5735)}`),
    [kg],
  );
  const unitLabel = kg ? "ml" : "oz";

  const quickSizes: [string, number][] = kg
    ? [["Glass", 250], ["Can", 355], ["Bottle", 500], ["Big", 1000]]
    : [["Glass", 237], ["Can", 355], ["Bottle", 500], ["Big", 946]];

  // Physics state stored in ref (never triggers React re-renders inside rAF)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wetRef = useRef<HTMLDivElement | null>(null);
  const physRef = useRef({
    displayFrac: Math.min(1, ml / goal),
    targetFrac: Math.min(1, ml / goal),
    phase: 0,
    splash: 0,
    splashVel: 0,
    tintAlpha: 0,
    tintColor: theme.top,
    bubbles: Array.from({ length: 24 }, (): BubbleParticle => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 4.2,
      speed: 0.001 + Math.random() * 0.0024,
      wobble: Math.random() * Math.PI * 2,
      alpha: 0.14 + Math.random() * 0.24,
    })),
    drops: [] as DropletParticle[],
    sparks: Array.from({ length: 14 }, (): SparkParticle => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.5,
      phase: Math.random() * Math.PI * 2,
      speed: 0.02 + Math.random() * 0.025,
    })),
  });

  // Sync latest targets into physics ref
  const liveRef = useRef({ theme, prefs, goalHit, dark });
  liveRef.current = { theme, prefs, goalHit, dark };
  useEffect(() => {
    physRef.current.targetFrac = Math.min(1.06, Math.max(0.02, ml / goal));
  }, [ml, goal]);

  // Spawn splash droplets bursting above the wave surface
  const triggerSplash = useCallback((strength: number, tint: string) => {
    const p = physRef.current;
    p.splashVel += Math.min(34, 10 + strength * 18);
    p.tintColor = tint;
    p.tintAlpha = 0.65;
    const count = Math.min(16, Math.round(6 + strength * 8));
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * (0.2 + Math.random() * 0.6);
      const spd = 2.6 + Math.random() * (3.5 + strength * 2.4);
      p.drops.push({
        x: 0.25 + Math.random() * 0.5,
        y: 0,
        vx: Math.cos(ang) * spd * 0.0045,
        vy: Math.sin(ang) * spd,
        r: 2 + Math.random() * 3.4,
        life: 1,
      });
    }
  }, []);

  // Main 60fps liquid animation loop
  useEffect(() => {
    let raf = 0;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      const canvas = canvasRef.current;
      // Full Tide draws its water in WaterScene now; the canvas is only for the companion shapes.
      if (canvas && canvas.offsetParent !== null) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = canvas.clientWidth || 390;
        const H = canvas.clientHeight || 820;
        if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
          canvas.width = Math.round(W * dpr);
          canvas.height = Math.round(H * dpr);
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const { theme: th, prefs: pr, goalHit: hit, dark: isDark } = liveRef.current;
          const p = physRef.current;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);

          // Ease water height
          p.displayFrac += (p.targetFrac - p.displayFrac) * (reduced ? 0.3 : 0.068);
          const waveOn = pr.waves && !reduced;
          if (waveOn) p.phase += 0.032;
          p.splashVel += -p.splash * 0.14;
          p.splashVel *= 0.85;
          p.splash += p.splashVel;
          if (p.tintAlpha > 0.005) p.tintAlpha *= 0.965;

          const isOcean = pr.shapeId === "ocean";
          const shapeDef = isOcean ? null : SHAPE_DEFS[pr.shapeId];

          if (isOcean) {
            const visual = Math.min(0.86, 0.09 + p.displayFrac * 0.72);
            const surfaceY = H * (1 - visual);
            const amp = waveOn ? 7 + Math.min(20, Math.abs(p.splash) * 0.8) : 1.5;

            const drawWaveLayer = (phaseOff: number, yOff: number, freq: number, ampMul: number, topC: string, midC: string, botC: string) => {
              ctx.beginPath();
              ctx.moveTo(0, H);
              for (let x = 0; x <= W; x += 6) {
                const t = (x / W) * Math.PI * 2;
                const y =
                  surfaceY +
                  yOff +
                  Math.sin(t * freq + p.phase + phaseOff) * (amp * ampMul) +
                  Math.sin(t * (freq * 2.1) - p.phase * 1.45 + phaseOff) * (amp * ampMul * 0.34);
                ctx.lineTo(x, y);
              }
              ctx.lineTo(W, H);
              ctx.closePath();
              const g = ctx.createLinearGradient(0, surfaceY - 18, 0, H);
              g.addColorStop(0, topC);
              g.addColorStop(0.38, midC);
              g.addColorStop(1, botC);
              ctx.fillStyle = g;
              ctx.fill();
            };

            // 1. Distant translucent swell
            drawWaveLayer(2.1, -11, 1.0, 1.15, th.back, th.back, th.deep);
            // 2. Mid rich body
            drawWaveLayer(0.9, -4, 1.25, 0.9, th.top, th.mid, th.deep);
            // 3. Foreground glossy ocean
            drawWaveLayer(0, 0, 1.1, 1.0, th.top, th.mid, th.deep);

            // Drink tint flash blend (Waterllama-style feedback when logging coffee/tea/electrolytes)
            if (p.tintAlpha > 0.02) {
              ctx.save();
              ctx.globalAlpha = p.tintAlpha * 0.28;
              ctx.fillStyle = p.tintColor;
              ctx.fillRect(0, surfaceY - 10, W, H - surfaceY + 10);
              ctx.restore();
            }

            // Underwater caustic light rays
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, surfaceY + 6, W, H - surfaceY);
            ctx.clip();
            for (let i = 0; i < 4; i++) {
              const rx = W * (0.14 + i * 0.25) + Math.sin(p.phase * 0.55 + i * 1.8) * 18;
              const rw = 36 + (i % 2) * 28;
              const rg = ctx.createLinearGradient(rx, surfaceY, rx + 50, Math.min(H, surfaceY + 340));
              rg.addColorStop(0, "rgba(255,255,255,0.14)");
              rg.addColorStop(1, "rgba(255,255,255,0)");
              ctx.fillStyle = rg;
              ctx.beginPath();
              ctx.moveTo(rx, surfaceY);
              ctx.lineTo(rx + rw, surfaceY);
              ctx.lineTo(rx + rw + 68, Math.min(H, surfaceY + 360));
              ctx.lineTo(rx + 28, Math.min(H, surfaceY + 360));
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();

            // Luminous surface foam crest
            ctx.beginPath();
            for (let x = 0; x <= W; x += 6) {
              const t = (x / W) * Math.PI * 2;
              const y =
                surfaceY +
                Math.sin(t * 1.1 + p.phase) * amp +
                Math.sin(t * 2.31 - p.phase * 1.45) * (amp * 0.34);
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = th.foam;
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // Splash droplets flying off crest
            for (let i = p.drops.length - 1; i >= 0; i--) {
              const d = p.drops[i];
              d.x += d.vx;
              d.y += d.vy;
              d.vy += 0.24;
              d.life -= 0.024;
              if (d.life <= 0 || d.y > 24) {
                p.drops.splice(i, 1);
                continue;
              }
              ctx.beginPath();
              ctx.arc(d.x * W, surfaceY + d.y, d.r * d.life, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(255,255,255,${(d.life * 0.85).toFixed(2)})`;
              ctx.fill();
            }

            // Buoyant underwater micro-bubbles
            for (const b of p.bubbles) {
              if (waveOn) b.y -= b.speed;
              if (b.y < 0.01) {
                b.y = 1;
                b.x = Math.random();
              }
              const by = surfaceY + 18 + b.y * Math.max(40, H - surfaceY);
              const bx = b.x * W + Math.sin(p.phase + b.wobble) * 8;
              if (by < H - 12 && by > surfaceY + 10) {
                ctx.beginPath();
                ctx.arc(bx, by, b.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255,255,255,${b.alpha.toFixed(2)})`;
                ctx.fill();
                ctx.strokeStyle = "rgba(255,255,255,0.28)";
                ctx.lineWidth = 0.7;
                ctx.stroke();
              }
            }

            // Goal-reached shimmering luminescence
            if (hit) {
              for (const s of p.sparks) {
                s.phase += s.speed;
                const a = (Math.sin(s.phase) * 0.5 + 0.5) * 0.65;
                const sy = surfaceY + 26 + s.y * Math.max(40, H - surfaceY - 120);
                const sx = 24 + s.x * (W - 48);
                ctx.beginPath();
                ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
                ctx.fill();
              }
            }

            // Invert giant numeral cleanly at exact waterline!
            if (wetRef.current) {
              const clipPct = Math.max(0, Math.min(100, (surfaceY / H) * 100));
              wetRef.current.style.clipPath = `inset(${clipPct.toFixed(2)}% 0 0 0)`;
            }
          } else if (shapeDef) {
            // ── Companion Shape Mode (Llama / Whale / Bear / Cat / Drop / Flask / Tumbler / Cloud) ──
            if (wetRef.current) wetRef.current.style.clipPath = "inset(100% 0 0 0)";
            const size = Math.min(W * 0.76, H * 0.36, 290);
            const scale = size / 240;
            const ox = (W - size) / 2;
            const oy = Math.max(108, H * 0.19);

            // Ambient soft glow halo behind companion
            const glowGrad = ctx.createRadialGradient(W / 2, oy + size * 0.56, 12, W / 2, oy + size * 0.56, size * 0.72);
            glowGrad.addColorStop(0, th.glow);
            glowGrad.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = glowGrad;
            ctx.fillRect(0, oy - 60, W, size + 120);

            const path2d = new Path2D(shapeDef.path);
            ctx.save();
            ctx.translate(ox, oy);
            ctx.scale(scale, scale);

            // Empty vessel body (frosted ceramic/glass)
            ctx.fillStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.88)";
            ctx.shadowColor = isDark ? "rgba(0,0,0,0.45)" : "rgba(15,23,42,0.12)";
            ctx.shadowBlur = 32;
            ctx.shadowOffsetY = 14;
            ctx.fill(path2d);
            ctx.shadowColor = "transparent";

            // Clip liquid waves inside companion silhouette
            ctx.save();
            ctx.clip(path2d);
            const span = shapeDef.bottomY - shapeDef.topY;
            const surfY = shapeDef.bottomY - Math.min(1.04, Math.max(0.03, p.displayFrac)) * span;
            const amp = waveOn ? 4 + Math.min(12, Math.abs(p.splash) * 0.45) : 1;

            // Back wave
            ctx.beginPath();
            ctx.moveTo(0, 240);
            for (let x = 0; x <= 240; x += 6) {
              const y = surfY - 5 + Math.sin((x / 240) * Math.PI * 2 + p.phase + 1.6) * amp;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(240, 240);
            ctx.closePath();
            ctx.fillStyle = th.back;
            ctx.fill();

            // Front liquid wave
            ctx.beginPath();
            ctx.moveTo(0, 240);
            for (let x = 0; x <= 240; x += 6) {
              const y = surfY + Math.sin((x / 240) * Math.PI * 2 + p.phase) * amp;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(240, 240);
            ctx.closePath();
            const wg = ctx.createLinearGradient(0, surfY, 0, shapeDef.bottomY);
            wg.addColorStop(0, th.top);
            wg.addColorStop(0.45, th.mid);
            wg.addColorStop(1, th.deep);
            ctx.fillStyle = wg;
            ctx.fill();

            if (p.tintAlpha > 0.02) {
              ctx.save();
              ctx.globalAlpha = p.tintAlpha * 0.34;
              ctx.fillStyle = p.tintColor;
              ctx.fillRect(0, surfY - 6, 240, 240);
              ctx.restore();
            }

            // Foam crest
            ctx.beginPath();
            for (let x = 0; x <= 240; x += 6) {
              const y = surfY + Math.sin((x / 240) * Math.PI * 2 + p.phase) * amp;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = th.foam;
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // Micro-bubbles inside companion
            for (let i = 0; i < 10; i++) {
              const b = p.bubbles[i];
              if (waveOn) b.y -= b.speed;
              if (b.y < 0.02) { b.y = 1; b.x = 0.15 + Math.random() * 0.7; }
              const by = surfY + 12 + b.y * Math.max(12, shapeDef.bottomY - surfY);
              const bx = b.x * 240 + Math.sin(p.phase + b.wobble) * 4;
              if (by < shapeDef.bottomY && by > surfY + 6) {
                ctx.beginPath();
                ctx.arc(bx, by, b.r * 0.85, 0, Math.PI * 2);
                ctx.fillStyle = "rgba(255,255,255,0.34)";
                ctx.fill();
              }
            }

            // Subtle glass vertical highlight
            ctx.fillStyle = "rgba(255,255,255,0.16)";
            ctx.fillRect(58, 36, 16, 175);
            ctx.restore();

            // Crisp silhouette rim outline
            ctx.strokeStyle = isDark ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.12)";
            ctx.lineWidth = 2.4;
            ctx.stroke(path2d);

            // Inner detail (bottle ticks, collar, smile)
            if (shapeDef.detail) {
              ctx.strokeStyle = isDark ? "rgba(255,255,255,0.36)" : "rgba(15,23,42,0.24)";
              ctx.lineWidth = 2;
              ctx.lineCap = "round";
              ctx.stroke(new Path2D(shapeDef.detail));
            }
            // Expressive minimalist eyes (gentle happy arcs when goal reached!)
            if (shapeDef.eyes) {
              ctx.strokeStyle = isDark ? "rgba(255,255,255,0.85)" : "rgba(15,23,42,0.72)";
              ctx.fillStyle = isDark ? "rgba(255,255,255,0.88)" : "rgba(15,23,42,0.75)";
              for (const eye of shapeDef.eyes) {
                if (hit) {
                  ctx.beginPath();
                  ctx.arc(eye.cx, eye.cy + 2, 5.5, Math.PI * 1.15, Math.PI * 1.85);
                  ctx.lineWidth = 2.6;
                  ctx.lineCap = "round";
                  ctx.stroke();
                } else {
                  ctx.beginPath();
                  ctx.arc(eye.cx, eye.cy, eye.r ?? 4.2, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
            ctx.restore();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Log a drink with real haptics, splash physics, optional plop sound & Waterllama hydration ratio
  const logDrink = useCallback(
    (rawMl: number, label: string, feeling: "light" | "medium" | "heavy", drinkId: DrinkId = activeDrink) => {
      const dr = drinkOf(drinkId);
      const eff = prefs.useRatio ? effectiveMl(rawMl, drinkId) : Math.round(rawMl);
      const crossed = ml < goal && ml + eff >= goal;
      feel(prefs.haptics, crossed ? "success" : feeling);
      playPlop(prefs.sound, crossed);
      triggerSplash(feeling === "heavy" ? 1.15 : feeling === "medium" ? 0.75 : 0.45, dr.tint);
      setPulse((n) => n + 1);

      const entry: WaterLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        at: Date.now(),
        rawMl: Math.round(rawMl),
        ml: eff,
        drinkId,
        label,
      };
      setLog((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        saveLog(today, next);
        return next;
      });
      addMl(eff, label, drinkId);

      if (crossed) {
        showToast(`Goal reached! ${show(ml + eff)}`);
        say("Water goal reached. Nice.");
      } else {
        const ratioNote = prefs.useRatio && dr.ratio !== 1 ? ` (${dr.badge} → +${show(eff)})` : "";
        showToast(`+${show(rawMl)} · ${label}${ratioNote}`);
      }
    },
    [activeDrink, addMl, goal, ml, prefs.haptics, prefs.sound, prefs.useRatio, say, show, showToast, today, triggerSplash],
  );

  const undoEntry = useCallback(
    (entry?: WaterLogEntry) => {
      const target = entry ?? log[0];
      if (!target) return;
      feel(prefs.haptics, "light");
      setLog((prev) => {
        const next = prev.filter((x) => x.id !== target.id);
        saveLog(today, next);
        return next;
      });
      removeMl(target.ml);
      triggerSplash(0.25, theme.top);
      showToast(`Removed ${show(target.ml)}`);
    },
    [log, prefs.haptics, removeMl, show, showToast, theme.top, today, triggerSplash],
  );

  // Weekly data + streak
  const week = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const k = dayKey(d);
      return { k, v: data.water[k] ?? 0, l: d.toLocaleDateString(undefined, { weekday: "narrow" }) };
    });
  }, [data.water]);
  const daysMet = week.filter((d) => d.v >= goal).length;
  const maxWeek = Math.max(goal * 1.15, ...week.map((d) => d.v), 1);

  const isOcean = prefs.shapeId === "ocean";
  // The full-screen water never lets the page behind it scroll.
  useEffect(() => (isOcean ? lockPageScroll() : undefined), [isOcean]);
  const dryTray = !isOcean;
  const sky = dark ? theme.skyNight : theme.skyDay;
  const dryInk = dark ? "#f2f7ff" : "#0b192c";
  const trayDrinks = prefs.drinks.map((id) => drinkOf(id));
  const halfMl = main ? main.ml / 2 : kg ? 250 : 237;
  const fullMl = main ? main.ml : kg ? 500 : 500;
  const sheetBg = dark ? "rgba(13,18,28,0.96)" : "rgba(255,255,255,0.96)";
  const sheetInk = dark ? "#f2f7ff" : "#0b192c";
  const sheetLine = dark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.1)";

  const openSheet = (kind: SheetKind) => {
    feel(prefs.haptics, "selection");
    setSheet(kind);
  };

  // ── Full Tide: exactly the approved "Soft and clear" prototype (canvas 35f9eef1, Soft.dc.html) ──
  // The whole screen is the water, with a light sky above it; the number and its pill in the sky; the bottle, the
  // drink chips and Half / Full bottle in the water, above the hub's menu bar (which stays on top). A goldfish swims
  // from the first visit; the fish button changes it.
  const lightInk = "#123247", lightSub = "#48677a";
  const vh = typeof window !== "undefined" ? window.innerHeight : 844;
  // The water always covers the controls and leaves a band above them for the pet, and stays under the number until
  // the goal is reached; then the glass is full.
  const controlsRoom = (room.bar ? room.bar + 12 : 28) + 172;
  const minLevel = Math.min(0.52, (controlsRoom + 120) / vh);
  const waterLevel = goalHit ? 0.985 : minLevel + Math.min(1, ratio) * Math.max(0.02, 0.6 - minLevel);
  const drowned = goalHit; // the number sits in the water once the glass is full: white letters
  const topInk = drowned || dark ? "#ffffff" : lightInk;
  const topSub = drowned || dark ? "rgba(255,255,255,0.9)" : lightSub;
  const square = "grid h-11 w-11 place-items-center rounded-[14px] active:scale-95 disabled:opacity-40";
  const squareStyle = { background: drowned || dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.7)", color: topInk };
  const oceanScreen = () => (
    <div ref={boxRef} data-testid="fit-water" className="fixed inset-0 z-[44] overflow-hidden"
      style={{ background: dark ? `linear-gradient(180deg, ${theme.skyNight[0]} 0%, ${theme.skyNight[1]} 100%)` : "linear-gradient(180deg, #f2f8fb 0%, #e4f1f7 100%)", color: topInk, fontFamily: "'Water Outfit', Outfit, system-ui, sans-serif" }}>
      <style>{`@font-face{font-family:'Water Outfit';src:url(${outfitUrl}) format('truetype');font-weight:100 900;font-display:swap}${WATER_CSS}`}</style>
      <WaterScene level={waterLevel} theme={theme} ripple={pulse} palette={prefs.themeId === "ocean" ? OCEAN_PALETTE : undefined}>
        {pet.state && pet.health && !pet.state.died ? <SwimmingPet id={pet.state.petId} health={pet.health} top={goalHit ? Math.round(vh * 0.42) : 22} /> : null}
      </WaterScene>

      <div className="relative z-10 flex items-center gap-2.5 px-5" style={{ paddingTop: "calc(var(--sat, env(safe-area-inset-top, 0px)) + 12px)" }}>
        <p className="m-0 flex-1 text-[20px] font-semibold" style={{ textShadow: drowned ? "0 1px 8px rgba(4,30,48,.45)" : undefined }}>Water</p>
        <button type="button" onClick={() => openSheet("history")} aria-label="History" data-testid="tide-open-history" className={square} style={squareStyle}><History className="h-5 w-5" strokeWidth={2} /></button>
        <button type="button" onClick={() => openSheet("pet")} aria-label="Your water pet" data-testid="tide-open-pet" className={square} style={squareStyle}><Fish className="h-5 w-5" strokeWidth={2} /></button>
        <button type="button" onClick={() => undoEntry()} disabled={!log.length} aria-label="Undo last pour" className={square} style={squareStyle}><Undo2 className="h-5 w-5" strokeWidth={2} /></button>
        <button type="button" onClick={() => openSheet("customize")} aria-label="Style" data-testid="tide-open-customize" className={square} style={squareStyle}><SlidersHorizontal className="h-5 w-5" strokeWidth={2} /></button>
      </div>

      <div className="pointer-events-none relative z-10 mt-6 flex flex-col items-center text-center">
        <p className="m-0 text-[14px] font-medium" style={{ color: topSub, textShadow: drowned ? "0 1px 8px rgba(4,30,48,.45)" : undefined }}>Today · goal {show(goal)}</p>
        <p key={pulse} className="m-0 mt-0.5 text-[100px] font-semibold leading-none tracking-[-0.04em] tabular-nums" style={{ textShadow: drowned ? "0 2px 24px rgba(4,30,48,.35)" : undefined }}>
          {showShort(ml)}<span className="ml-1 text-[28px] font-medium tracking-normal" style={{ color: topSub }}>{unitLabel}</span>
        </p>
        <span className="mt-2 inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-1.5 text-[15px] font-medium"
          style={{ background: drowned || dark ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.75)", color: topInk }} data-testid="water-left-line">
          {goalHit && <Check className="h-4 w-4" strokeWidth={2.6} />}
          {goalHit ? `Goal reached · ${show(ml - goal)} over` : main ? `${show(goal - ml)} to go, about ${Math.max(1, Math.round((goal - ml) / main.ml))} more bottle${Math.round((goal - ml) / main.ml) > 1 ? "s" : ""}` : `${show(goal - ml)} to go`}
        </span>
        {pet.state && pet.health && !pet.state.died && (pet.health.status === "thirsty" || pet.health.status === "weak") && (
          <p className="m-0 mt-2 text-[14px] font-medium" data-testid="water-pet-line" style={{ color: drowned ? "#ffffff" : pet.health.status === "weak" ? "#b4321f" : "#9a5b00" }}>{pet.health.line}</p>
        )}
        {pet.state?.died && <div className="pointer-events-auto mt-4 w-full px-4"><RestCard state={pet.state} onChoose={() => openSheet("pet")} /></div>}
      </div>

      {toast && (
        <p aria-live="polite" className="pointer-events-none absolute left-1/2 z-[60] m-0 -translate-x-1/2 whitespace-nowrap rounded-[18px] px-4 py-2 text-[15px] font-medium text-white"
          style={{ top: "calc(var(--sat, env(safe-area-inset-top, 0px)) + 300px)", background: lightInk }}>{toast}</p>
      )}

      <div className="absolute inset-x-4 z-10 flex flex-col gap-2.5" style={{ bottom: (room.bar || 0) + (room.bar ? 12 : 28) }} data-testid="water-controls">
        <div className="flex items-center justify-between px-1 text-white">
          <button type="button" onClick={() => openSheet("bottles")} className="flex h-11 items-center gap-1.5 text-[15px] font-semibold">
            {main ? bottleName(main) : "Pick your bottle"}<ChevronDown className="h-3.5 w-3.5" strokeWidth={2.2} />
          </button>
          <span className="text-[13px]" data-testid="fit-water-bottles">{main ? `${bottlesOf(ml, main.ml)} bottles today` : `${show(ml)} today`}</span>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {trayDrinks.map((d) => {
            const on = d.id === activeDrink;
            return <button key={d.id} type="button" aria-pressed={on} onClick={() => { feel(prefs.haptics, "selection"); setActiveDrink(d.id); }}
              className="h-9 shrink-0 rounded-[18px] px-3.5 text-[14px] font-medium active:scale-95"
              style={{ background: on ? "#ffffff" : "rgba(0,30,50,0.28)", color: on ? lightInk : "#ffffff" }}>{d.short}</button>;
          })}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => logDrink(halfMl, main ? bottleName(main) : drink.name, "medium")} aria-label={main ? `Half of ${bottleName(main)}` : "Add half bottle"}
            className="flex h-[62px] flex-col items-center justify-center rounded-[18px] text-[17px] font-semibold text-white active:scale-95"
            style={{ background: "rgba(0,30,50,0.28)", border: "1px solid rgba(255,255,255,0.35)" }}>
            Half bottle<span className="text-[13px] font-medium opacity-90">+{show(halfMl)}</span>
          </button>
          <button type="button" onClick={() => logDrink(fullMl, main ? bottleName(main) : drink.name, "heavy")} aria-label={main ? `A whole ${bottleName(main)}` : "Add full bottle"}
            className="flex h-[62px] flex-col items-center justify-center rounded-[18px] bg-white text-[17px] font-semibold active:scale-95" style={{ color: lightInk }}>
            Full bottle<span className="text-[13px] font-medium opacity-80">+{show(fullMl)}</span>
          </button>
        </div>
      </div>
      {sheets}
    </div>
  );

  const sheets = (<>
      {/* Backdrop for slide-up sheets */}
      {sheet !== "none" && (
        <div
          className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm"
          onClick={() => { feel(prefs.haptics, "light"); setSheet("none"); }}
        />
      )}

      {/* ── The water pet: pick, swap, name, or adopt a new one ── */}
      {sheet === "pet" && (
        <PetSheet state={pet.state} best={pet.state?.best ?? 0} ink={sheetInk} bg={sheetBg} line={sheetLine}
          onClose={() => setSheet("none")}
          onAdopt={(id) => { feel(prefs.haptics, "success"); pet.adopt(id); setSheet("none"); showToast(`Welcome, ${PET_BY_ID[id].name}!`); }}
          onSwap={(id) => { feel(prefs.haptics, "selection"); pet.swap(id); }}
          onRename={(n) => pet.rename(n)} />
      )}

      {/* ── Sheet 1: Waterllama-style Customize ── */}
      {sheet === "customize" && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Customize Water"
          className="kb-sheet fixed inset-x-0 bottom-0 z-[105] max-h-[82dvh] overflow-y-auto rounded-t-[30px] px-5 pt-3 shadow-2xl"
          style={{ background: sheetBg, color: sheetInk, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)" }}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">Customize Tide</h2>
            <button type="button" onClick={() => setSheet("none")} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full" style={{ background: sheetLine }}><X className="h-4 w-4" /></button>
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Companion Shape</p>
          <div className="mb-5 grid grid-cols-3 gap-2">
            {WATER_SHAPES.map((s) => {
              const on = prefs.shapeId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    feel(prefs.haptics, "selection");
                    updatePrefs({ shapeId: s.id as WaterShapeId });
                  }}
                  aria-pressed={on}
                  className="flex flex-col items-center gap-1.5 rounded-2xl p-2.5 text-center transition-transform active:scale-95"
                  style={{
                    background: on ? `${theme.accent}22` : dark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.04)",
                    border: `1.5px solid ${on ? theme.accent : sheetLine}`,
                  }}
                >
                  <span className="grid h-10 w-10 place-items-center">
                    {s.id === "ocean" ? (
                      <Waves className="h-7 w-7" style={{ color: theme.accent }} />
                    ) : (
                      <svg viewBox="0 0 240 240" className="h-9 w-9">
                        <path d={SHAPE_DEFS[s.id].path} fill={on ? theme.accent : "currentColor"} fillOpacity={on ? 0.9 : 0.25} />
                      </svg>
                    )}
                  </span>
                  <span className="text-[12px] font-bold leading-none">{s.name}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Liquid Theme</p>
          <div className="mb-5 grid grid-cols-5 gap-2">
            {WATER_THEMES.map((t) => {
              const on = prefs.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    feel(prefs.haptics, "selection");
                    updatePrefs({ themeId: t.id as WaterThemeId });
                    triggerSplash(0.5, t.top);
                  }}
                  aria-label={t.name}
                  aria-pressed={on}
                  className="flex flex-col items-center gap-1 active:scale-95"
                >
                  <span
                    className="grid h-11 w-full place-items-center rounded-2xl"
                    style={{
                      background: `linear-gradient(160deg, ${t.top}, ${t.mid} 55%, ${t.deep})`,
                      boxShadow: on ? `0 0 0 2.5px ${sheetBg}, 0 0 0 4.5px ${t.accent}` : "none",
                    }}
                  >
                    {on && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
                  </span>
                  <span className="text-[10px] font-semibold opacity-75">{t.name}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Quick Drinks (max 6)</p>
          <div className="mb-5 flex flex-wrap gap-1.5">
            {DRINK_TYPES.map((d) => {
              const on = prefs.drinks.includes(d.id);
              const locked = d.id === "water";
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    feel(prefs.haptics, "selection");
                    const next = on ? prefs.drinks.filter((x) => x !== d.id) : [...prefs.drinks, d.id].slice(0, 6);
                    updatePrefs({ drinks: next });
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold active:scale-95 disabled:opacity-90"
                  style={{
                    background: on ? `${theme.accent}20` : dark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)",
                    border: `1.5px solid ${on ? theme.accent : sheetLine}`,
                  }}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.tint }} />
                  <span>{d.name}</span>
                  <span className="opacity-60">{d.badge}</span>
                </button>
              );
            })}
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Feel &amp; Feedback</p>
          <div className="mb-5 overflow-hidden rounded-2xl" style={{ border: `1px solid ${sheetLine}` }}>
            {([
              ["haptics", "Haptic feedback", "Light taps on pour & celebratory buzz at goal", Sparkles],
              ["sound", "Water plop sound", "Soft splash tone when you log water", prefs.sound ? Volume2 : VolumeX],
              ["waves", "Live liquid waves", "Smooth animated swell and bubbles", Waves],
              ["useRatio", "Hydration ratios", "Electrolytes count 120%, coffee counts 80%", Droplets],
            ] as const).map(([key, label, sub, Icon], i) => (
              <div key={key} className="flex items-center justify-between gap-3 px-4 py-3" style={{ borderTop: i ? `1px solid ${sheetLine}` : "none" }}>
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" style={{ color: theme.accent }} />
                  <div className="min-w-0">
                    <b className="block text-[13.5px] font-bold">{label}</b>
                    <span className="block text-[11.5px] opacity-60">{sub}</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs[key]}
                  onClick={() => {
                    const nextVal = !prefs[key];
                    updatePrefs({ [key]: nextVal });
                    if (key === "haptics" && nextVal) feel(true, "medium");
                    else if (key === "sound" && nextVal) playPlop(true, false);
                    else feel(prefs.haptics, "selection");
                  }}
                  className="relative h-7 w-12 shrink-0 rounded-full transition-colors"
                  style={{ background: prefs[key] ? theme.accent : sheetLine }}
                >
                  <span
                    className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                    style={{ left: prefs[key] ? 22 : 2 }}
                  />
                </button>
              </div>
            ))}
          </div>

          <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">
            <Bell className="h-3.5 w-3.5" /> Reminder Rhythm
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {[0, 1, 2, 3, 4].map((h) => {
              const on = prefs.reminderHours === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    feel(prefs.haptics, "selection");
                    updatePrefs({ reminderHours: h });
                    showToast(h ? `Reminder set: every ${h}h` : "Reminders turned off");
                  }}
                  className="h-10 rounded-xl text-[12.5px] font-bold active:scale-95"
                  style={{
                    background: on ? theme.accent : dark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.05)",
                    color: on ? "#fff" : "inherit",
                  }}
                >
                  {h === 0 ? "Off" : `${h}h`}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ── Sheet 2: History, Week & Daily Goal ── */}
      {sheet === "history" && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Water History & Goal"
          className="kb-sheet fixed inset-x-0 bottom-0 z-[105] max-h-[82dvh] overflow-y-auto rounded-t-[30px] px-5 pt-3 shadow-2xl"
          style={{ background: sheetBg, color: sheetInk, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)" }}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">This week &amp; goal</h2>
            <button type="button" onClick={() => setSheet("none")} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full" style={{ background: sheetLine }}><X className="h-4 w-4" /></button>
          </div>

          <div className="mb-5 rounded-2xl p-4" style={{ border: `1px solid ${sheetLine}` }}>
            <div className="relative flex h-24 items-end gap-2">
              <div
                className="pointer-events-none absolute inset-x-0 border-t border-dashed opacity-50"
                style={{ bottom: `${Math.min(100, (goal / maxWeek) * 100)}%`, borderColor: theme.accent }}
              />
              {week.map((d) => (
                <div key={d.k} className="relative z-10 flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div
                    className="w-full max-w-[26px] rounded-full transition-all duration-300"
                    style={{
                      height: `${Math.max(8, Math.min(100, (d.v / maxWeek) * 100))}%`,
                      background: d.v >= goal ? `linear-gradient(180deg, ${theme.top}, ${theme.deep})` : d.k === today ? theme.accent : sheetLine,
                    }}
                  />
                  <span className="text-[10.5px] font-bold" style={{ opacity: d.k === today ? 1 : 0.55 }}>{d.l}</span>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[12px] font-semibold opacity-65">{daysMet} of 7 days at goal</p>
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Daily goal</p>
          <div className="mb-5 flex items-center justify-between rounded-2xl px-4 py-3" style={{ border: `1px solid ${sheetLine}` }}>
            <button
              type="button"
              onClick={() => { feel(prefs.haptics, "light"); setGoalMl(goal - (kg ? 250 : 237)); }}
              aria-label="Decrease goal"
              className="grid h-10 w-10 place-items-center rounded-xl active:scale-95"
              style={{ background: sheetLine }}
            >
              <Minus className="h-4 w-4" />
            </button>
            <div className="text-center">
              <b className="block text-[26px] font-extrabold leading-none tabular-nums">{show(goal)}</b>
              <span className="text-[11px] opacity-60">daily target</span>
            </div>
            <button
              type="button"
              onClick={() => { feel(prefs.haptics, "light"); setGoalMl(goal + (kg ? 250 : 237)); }}
              aria-label="Increase goal"
              className="grid h-10 w-10 place-items-center rounded-xl active:scale-95"
              style={{ background: sheetLine }}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.09em] opacity-55">Today&apos;s pours ({log.length})</p>
          {log.length ? (
            <ul className="divide-y rounded-2xl px-3" style={{ border: `1px solid ${sheetLine}` }}>
              {log.map((item) => {
                const d = drinkOf(item.drinkId);
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5" style={{ borderColor: sheetLine }}>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.tint }} />
                      <span className="min-w-0">
                        <b className="block truncate text-[13.5px]">+{show(item.ml)} · {item.label}</b>
                        <span className="text-[11px] opacity-60">
                          {formatTime(item.at)}
                          {item.rawMl !== item.ml ? ` · ${show(item.rawMl)} × ${d.badge}` : ""}
                        </span>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => undoEntry(item)}
                      className="rounded-lg px-2 py-1 text-[11.5px] font-bold text-rose-500 active:scale-95"
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-2xl px-4 py-5 text-center text-[13px] opacity-60" style={{ border: `1px dashed ${sheetLine}` }}>
              No pours logged yet today. Tap a bottle or quick chip to start your tide.
            </p>
          )}
        </section>
      )}

      {/* ── Sheet 3: My Bottles (synced to iOS widgets) ── */}
      {sheet === "bottles" && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="My Bottles"
          data-testid="fit-water-my-bottles"
          className="kb-sheet fixed inset-x-0 bottom-0 z-[105] max-h-[82dvh] overflow-y-auto rounded-t-[30px] px-5 pt-3 shadow-2xl"
          style={{ background: sheetBg, color: sheetInk, paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)" }}
        >
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">My bottles</h2>
            <button type="button" onClick={() => setSheet("none")} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full" style={{ background: sheetLine }}><X className="h-4 w-4" /></button>
          </div>
          {mine.length ? (
            <ul className="mb-4 space-y-2">
              {mine.map((x) => {
                const isMain = x.id === main?.id;
                return (
                  <li key={x.id} className="flex items-center gap-2 rounded-2xl p-3" style={{ border: `1.5px solid ${isMain ? theme.accent : sheetLine}` }}>
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[14px]">{bottleName(x)}</b>
                      <span className="text-[12px] opacity-60">{bottleSize(x.ml, kg ? "ml" : "oz")}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        feel(prefs.haptics, "selection");
                        setBottles(mine, x.id);
                      }}
                      aria-pressed={isMain}
                      className="min-h-9 rounded-xl px-3 text-[12px] font-bold active:scale-95"
                      style={{ background: isMain ? theme.accent : sheetLine, color: isMain ? "#fff" : "inherit" }}
                    >
                      {isMain ? "Main" : "Make main"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        feel(prefs.haptics, "light");
                        setBottles(mine.filter((y) => y.id !== x.id), data.bottles?.main === x.id ? undefined : data.bottles?.main);
                      }}
                      aria-label={`Remove ${bottleName(x)}`}
                      className="grid h-9 w-9 place-items-center opacity-60 active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-4 rounded-2xl px-4 py-4 text-[13px] opacity-70" style={{ border: `1px dashed ${sheetLine}` }}>
              Pick your Stanley, Owala, Hydro Flask, or custom bottle to log half or full in one tap — synced to your Home Screen widget.
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              feel(prefs.haptics, "selection");
              setSheet("none");
              openPicker();
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white active:scale-95"
            style={{ background: theme.accent }}
          >
            <Plus className="h-4 w-4" />
            Add a bottle
          </button>
        </section>
      )}
  </>);

  if (isOcean) return oceanScreen();

  return (
    <div
      ref={boxRef}
      data-testid="fit-water"
      // The whole screen is the water (the owner, Jan 1, 2027), under the hub's own menu bar, which stays on top.
      className={inline ? "relative -mx-4 -mt-2 flex flex-col overflow-hidden sm:mx-0 sm:rounded-[28px]" : "fixed inset-0 z-[44] flex flex-col overflow-hidden"}
      style={{ background: `linear-gradient(180deg, ${sky[0]} 0%, ${sky[1]} 100%)`, color: dryInk, fontFamily: "Outfit, Inter, system-ui, sans-serif", ...(inline ? { minHeight: room.height || undefined } : {}) }}
    >
      <style>{WATER_CSS}</style>
      {/* Companion shapes: the live liquid canvas. Full Tide: the water scene with the pet. */}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 2, display: isOcean ? "none" : undefined }} />
      {isOcean && <WaterScene level={0.18 + Math.min(1, ratio) * 0.66} theme={theme} ripple={pulse}>
        {pet.state && pet.health && !pet.state.died ? <SwimmingPet id={pet.state.petId} health={pet.health} /> : null}
      </WaterScene>}

      {/* Top minimal chrome */}
      <div
        className="relative z-20 flex items-center justify-between gap-2 px-4 pb-2"
        style={{ paddingTop: inline ? 14 : "calc(var(--sat, env(safe-area-inset-top, 0px)) + 12px)" }}
      >
        <div className="flex items-center gap-2">
          {!inline && (
            <button
              type="button"
              onClick={() => { feel(prefs.haptics, "light"); onClose(); }}
              aria-label="Close Water"
              className="grid h-9 w-9 place-items-center rounded-full backdrop-blur-md active:scale-95"
              style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.72)", border: `1px solid ${sheetLine}`, color: dryInk }}
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => openSheet("history")}
            data-testid="tide-open-history"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold backdrop-blur-md active:scale-95"
            style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.74)", border: `1px solid ${sheetLine}`, color: dryInk }}
          >
            <History className="h-3.5 w-3.5" />
            <span>History</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openSheet("pet")}
            data-testid="tide-open-pet"
            aria-label="Your water pet"
            className="inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3 text-[13px] font-semibold backdrop-blur-md active:scale-95"
            style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.74)", border: `1px solid ${sheetLine}`, color: dryInk }}
          >
            <Fish className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => undoEntry()}
            disabled={!log.length}
            aria-label="Undo last pour"
            className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-bold backdrop-blur-md active:scale-95 disabled:opacity-40"
            style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.74)", border: `1px solid ${sheetLine}`, color: dryInk }}
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={() => openSheet("customize")}
            data-testid="tide-open-customize"
            aria-label="Customize Water"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-bold backdrop-blur-md active:scale-95"
            style={{ background: theme.accent, color: "#fff", boxShadow: `0 6px 16px -6px ${theme.deep}` }}
          >
            <Palette className="h-3.5 w-3.5" />
            <span>Style</span>
          </button>
        </div>
      </div>

      {/* Live toast feedback */}
      {toast && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 z-[110] -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-1.5 text-[12.5px] font-bold text-white shadow-xl"
          style={{ top: "calc(var(--sat, env(safe-area-inset-top, 0px)) + 58px)", background: "rgba(15,20,32,0.88)", backdropFilter: "blur(14px)" }}
        >
          {toast}
        </div>
      )}

      {/* The number, above the water, in Outfit; the pet's news under it */}
      {isOcean ? (
        <div className="pointer-events-none relative z-10 flex flex-1 flex-col items-center pt-3 text-center" style={{ color: dryInk }}>
          <p className="text-[14px] font-medium opacity-70">Today · goal {show(goal)}</p>
          <p key={pulse} className="text-[100px] font-semibold leading-none tracking-[-0.04em] tabular-nums">
            {showShort(ml)}<span className="ml-1 text-[28px] font-medium tracking-normal opacity-70">{unitLabel}</span>
          </p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[15px] font-medium" style={{ background: dark ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.78)" }}>
            {goalHit && <Check className="h-4 w-4" strokeWidth={2.6} />}
            {goalHit ? `Goal reached · ${show(ml - goal)} over` : `${show(goal - ml)} to go · ${pct}%`}
          </span>
          {pet.state && pet.health && !pet.state.died && (
            <p className="mt-2 text-[14px] font-medium opacity-80" data-testid="water-pet-line" style={{ color: pet.health.status === "weak" ? "#b4321f" : pet.health.status === "thirsty" ? "#9a5b00" : undefined }}>{pet.health.line}</p>
          )}
          {!pet.state && (
            <button type="button" onClick={() => openSheet("pet")} className="pointer-events-auto mt-3 inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold text-white active:scale-95" style={{ background: theme.deep }} data-testid="water-pet-start">
              <Fish className="h-4 w-4" />Get a water pet
            </button>
          )}
          {pet.state?.died && <div className="mt-4 w-full px-4"><RestCard state={pet.state} onChoose={() => openSheet("pet")} /></div>}
        </div>
      ) : (
        <div className="pointer-events-none relative z-10 flex flex-1 flex-col items-center justify-end pb-4 text-center">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] opacity-60">
            Today · {WATER_SHAPES.find((s) => s.id === prefs.shapeId)?.name}
          </p>
          <p className="text-[64px] font-black leading-[0.9] tracking-[-0.055em] tabular-nums">
            {show(ml)}
          </p>
          <p className="mt-1 text-[13.5px] font-bold opacity-75">
            of {show(goal)} · {pct}%{goalHit ? " · Goal reached" : ""}
          </p>
        </div>
      )}

      {/* Floating Frosted Pour Tray */}
      <div
        className="relative z-20 mx-3 mb-3 rounded-[28px] p-3.5 backdrop-blur-2xl"
        style={{
          marginBottom: room.bar ? room.bar + 12 : inline ? 18 : "calc(env(safe-area-inset-bottom, 0px) + 18px)",
          background: dryTray
            ? dark
              ? "rgba(15,23,38,0.82)"
              : "rgba(255,255,255,0.86)"
            : "rgba(6,24,58,0.28)",
          border: dryTray ? `1px solid ${sheetLine}` : "1px solid rgba(255,255,255,0.28)",
          color: dryTray ? dryInk : "#ffffff",
          boxShadow: dryTray ? "0 18px 40px -20px rgba(15,23,42,0.28)" : "0 20px 44px -16px rgba(0,22,64,0.48)",
        }}
      >
        {/* Active bottle selector */}
        <button
          type="button"
          onClick={() => openSheet("bottles")}
          className="mb-2.5 flex w-full items-center justify-between gap-2 rounded-xl px-1 py-0.5 text-left active:opacity-75"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Droplets className="h-4 w-4 shrink-0" style={{ color: dryTray ? theme.accent : "#fff" }} />
            <b className="truncate text-[13.5px] font-bold">
              {main ? bottleName(main) : "Pick your main bottle"}
            </b>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-65" />
          </span>
          {main ? (
            <span className="shrink-0 text-[11.5px] font-semibold tabular-nums opacity-75" data-testid="fit-water-bottles">
              {bottlesOf(ml, main.ml)}× today{ml < goal ? ` · ${bottlesToGo(ml, goal, main.ml)} left` : ""}
            </span>
          ) : (
            <span className="shrink-0 text-[11.5px] font-semibold opacity-75">Tap to add</span>
          )}
        </button>

        {/* Waterllama-style Drink Type Pills */}
        <div className="no-scrollbar -mx-1 mb-2.5 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {trayDrinks.map((d) => {
            const on = d.id === activeDrink;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  feel(prefs.haptics, "selection");
                  setActiveDrink(d.id);
                }}
                aria-pressed={on}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-bold transition-transform active:scale-95"
                style={{
                  background: on
                    ? dryTray ? theme.accent : "rgba(255,255,255,0.96)"
                    : dryTray ? (dark ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.06)") : "rgba(255,255,255,0.16)",
                  color: on
                    ? dryTray ? "#fff" : theme.deep
                    : "inherit",
                }}
              >
                <span className="h-2 w-2 rounded-full" style={{ background: on && !dryTray ? theme.accent : d.tint }} />
                <span>{d.short}</span>
                {prefs.useRatio && d.ratio !== 1 && <span className="opacity-75">{d.badge}</span>}
              </button>
            );
          })}
        </div>

        {/* Dual primary bottle buttons (+½ and +1) */}
        <div className="mb-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => logDrink(halfMl, main ? bottleName(main) : drink.name, "medium")}
            className="flex h-12 flex-col items-center justify-center rounded-2xl leading-tight transition-transform active:scale-95"
            style={{
              background: dryTray ? (dark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.06)") : "rgba(255,255,255,0.18)",
              border: dryTray ? `1px solid ${sheetLine}` : "1px solid rgba(255,255,255,0.3)",
            }}
            aria-label={main ? `Half of ${bottleName(main)}` : "Add half bottle"}
          >
            <span className="text-[14.5px] font-extrabold">+½ {main ? "bottle" : "pour"}</span>
            <span className="text-[10.5px] font-semibold opacity-75">+{show(halfMl)}</span>
          </button>
          <button
            type="button"
            onClick={() => logDrink(fullMl, main ? bottleName(main) : drink.name, "heavy")}
            className="flex h-12 flex-col items-center justify-center rounded-2xl leading-tight transition-transform active:scale-95"
            style={{
              background: dryTray ? `linear-gradient(135deg, ${theme.top}, ${theme.deep})` : "#ffffff",
              color: dryTray ? "#ffffff" : theme.deep,
              boxShadow: "0 8px 20px -8px rgba(0,0,0,0.32)",
            }}
            aria-label={main ? `A whole ${bottleName(main)}` : "Add full bottle"}
          >
            <span className="text-[14.5px] font-extrabold">+1 full {main ? "bottle" : "pour"}</span>
            <span className="text-[10.5px] font-bold opacity-80">+{show(fullMl)}</span>
          </button>
        </div>

        {/* 4 compact quick-add chips */}
        <div className="grid grid-cols-4 gap-1.5">
          {quickSizes.map(([n, x]) => (
            <button
              key={n}
              type="button"
              data-testid={`fit-water-${n.toLowerCase().replace(/ /g, "-")}`}
              onClick={() => logDrink(x, n, "light")}
              className="flex h-10 flex-col items-center justify-center rounded-xl leading-tight transition-transform active:scale-95"
              style={{
                background: dryTray ? (dark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.04)") : "rgba(255,255,255,0.12)",
                border: dryTray ? `1px solid ${sheetLine}` : "1px solid rgba(255,255,255,0.22)",
              }}
            >
              <span className="text-[12px] font-extrabold">+{showShort(x)}</span>
              <span className="text-[9.5px] font-semibold opacity-70">{n}</span>
            </button>
          ))}
        </div>
      </div>

      {sheets}
    </div>
  );
}
